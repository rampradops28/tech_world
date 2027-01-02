// /api/signal: a mailbox per peer, used only while two browsers set up their WebRTC connection (an offer one way, an
// answer back). After that the browsers talk directly and this is not used.
//
//   POST { code, to, msg }   -> { ok: true }        leaves msg (any JSON) for peer `to` in room `code`
//   GET  ?code=..&id=..      -> { msgs: [...] }     takes every message waiting for peer `id`, or 404 { error: 'no-room' }
//        (the host also sends its key in the X-Room-Key header, or gets 403: everyone who joins knows the host's id)
const { redis, getRoom, handle, isHostKey, cleanCode, cleanId, MAIL_TTL, MAX_MSG } = require('./_store');

module.exports = handle(async (req, res) => {
  if (req.method === 'GET') {
    const code = cleanCode(req.query.code), id = cleanId(req.query.id);
    if (!code || !id) { res.status(400).json({ error: 'bad-request' }); return; }
    const room = await getRoom(code);
    if (!room) { res.status(404).json({ error: 'no-room', detail: 'The room has ended.' }); return; }
    if (id === room.host && !isHostKey(room, req.headers['x-room-key'])) { res.status(403).json({ error: 'not-host' }); return; }
    const key = `tw:m:${code}:${id}`;
    const [list] = await redis([['LRANGE', key, 0, -1], ['DEL', key]], true);
    res.json({ msgs: (list ?? []).map((s) => JSON.parse(s)) });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {});
  const code = cleanCode(body.code), to = cleanId(body.to);
  const text = JSON.stringify(body.msg ?? null);
  if (!code || !to || text.length > MAX_MSG) { res.status(400).json({ error: 'bad-request' }); return; }
  if (!(await getRoom(code))) { res.status(404).json({ error: 'no-room', detail: 'The room has ended.' }); return; }
  const key = `tw:m:${code}:${to}`;
  await redis([['RPUSH', key, text], ['LTRIM', key, -50, -1], ['EXPIRE', key, MAIL_TTL]]);
  res.json({ ok: true });
});
