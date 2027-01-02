// The room server's memory on Vercel: a small Redis store (Upstash, added to the project from Vercel's marketplace),
// spoken to over its REST API, so no packages are needed. Vercel functions forget everything between requests, so
// the rooms and the waiting messages live here. Files starting with _ are not routes.
//
// Keys: tw:r:<CODE> is a room ({ host, key, cap, at }); tw:m:<CODE>:<ID> is the list of messages waiting for one peer;
// tw:l:<HASH> counts the rooms one address has made this hour. Everything expires by itself: rooms after 6 hours,
// unread messages after 10 minutes.
const crypto = require('node:crypto');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const ROOM_TTL = 6 * 3600;
const MAIL_TTL = 600;
const MAKE_WINDOW = 3600;
const MAKE_LIMIT = 30; // rooms one address may make in an hour (a whole class can share one address)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to mix up when read out loud
const MAX_MSG = 16 * 1024;

const configured = () => !!(URL_ && TOKEN);

/** Runs Redis commands in one request; `atomic` runs them as one transaction. */
async function redis(cmds, atomic = false) {
  const r = await fetch(`${URL_}/${atomic ? 'multi-exec' : 'pipeline'}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`store answered ${r.status}`);
  return (await r.json()).map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

const randomCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
const randomId = (prefix) => `${prefix}${crypto.randomBytes(8).toString('hex')}`;
const randomKey = () => crypto.randomBytes(24).toString('hex');
const cleanCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const cleanId = (c) => String(c ?? '').replace(/[^a-z0-9-]/g, '').slice(0, 24);

async function getRoom(code) {
  const [raw] = await redis([['GET', `tw:r:${code}`]]);
  return raw ? JSON.parse(raw) : null;
}

/** Is this the room's secret key? Only the host has it: the host's id is no proof, since everyone who joins is told it. */
function isHostKey(room, key) {
  const a = Buffer.from(String(room.key ?? '')), b = Buffer.from(String(key ?? ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Counts a new room against the caller's address; false once it has made too many this hour. */
async function mayMakeRoom(req) {
  const ip = String(req.headers?.['x-real-ip'] ?? 'unknown');
  const key = `tw:l:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;
  const [, n] = await redis([['SET', key, 0, 'NX', 'EX', MAKE_WINDOW], ['INCR', key]], true);
  return n <= MAKE_LIMIT;
}

/** Answers with JSON; every handler goes through this so a store failure is a clear error, not a crash. */
function handle(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!configured()) {
      res.status(503).json({ error: 'no-store', detail: 'The room server has no store: add Upstash Redis to this Vercel project.' });
      return;
    }
    try {
      await fn(req, res);
    } catch (e) {
      res.status(502).json({ error: 'store', detail: String(e.message ?? e) });
    }
  };
}

module.exports = { redis, getRoom, handle, isHostKey, mayMakeRoom, randomCode, randomId, randomKey, cleanCode, cleanId, ROOM_TTL, MAIL_TTL, MAX_MSG };
