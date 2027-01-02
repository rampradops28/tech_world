// Runs the same checks against both room servers: the Vercel functions in api/ (with a small stand-in for Redis) and
// serve.py. No packages needed:  node --test tests/rooms.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

process.env.KV_REST_API_URL = 'http://redis.test';
process.env.KV_REST_API_TOKEN = 'test';
const db = new Map();
const COMMANDS = {
  GET: (k) => db.get(k) ?? null,
  SET: (k, v, ...o) => (o.includes('NX') && db.has(k) ? null : (db.set(k, String(v)), 'OK')),
  INCR: (k) => { const n = Number(db.get(k) ?? 0) + 1; db.set(k, String(n)); return n; },
  DEL: (k) => Number(db.delete(k)),
  RPUSH: (k, v) => db.set(k, [...(db.get(k) ?? []), v]).get(k).length,
  LRANGE: (k) => db.get(k) ?? [],
  LTRIM: () => 'OK',
  EXPIRE: () => 1,
};
global.fetch = async (_url, { body }) => ({ ok: true, json: async () => JSON.parse(body).map(([c, ...a]) => ({ result: COMMANDS[c](...a) })) });

async function run(handler, req) {
  const out = { status: 200 };
  const res = { setHeader() {}, status(s) { out.status = s; return res; }, json(b) { out.body = b; } };
  await handler({ headers: {}, query: {}, ...req }, res);
  return out;
}
const room = require('../api/room'), signal = require('../api/signal');
const vercel = {
  room: (body, headers) => run(room, { method: 'POST', body, headers }),
  post: (body) => run(signal, { method: 'POST', body }),
  get: (code, id, key) => run(signal, { method: 'GET', query: { code, id }, headers: key ? { 'x-room-key': key } : {} }),
};

// serve.py's answers are plain functions: one Python process makes the calls and prints what came back
const PY = `
import json, sys
sys.path.insert(0, sys.argv[1])
import serve
r = serve.room_call({'op': 'create', 'cap': 10})[1]
c, h, k = r['code'], r['id'], r['key']
j = serve.room_call({'op': 'join', 'code': c})[1]
get = lambda i, key=None: serve.signal_get({'code': [c], 'id': [i]}, key)
out = {'joinKeys': sorted(j)}
out['post'] = serve.signal_post({'code': c, 'to': h, 'msg': {'type': 'offer'}})[0]
out['steal'] = get(h)[0]
out['stealWrong'] = get(h, 'é')[0]
out['host'] = get(h, k)
out['guest'] = get(j['id'])
out['closeById'] = serve.room_call({'op': 'close', 'code': c, 'id': h})[0]
out['stillOpen'] = serve.room_call({'op': 'join', 'code': c})[0]
serve.rooms[c]['at'] -= serve.ROOM_TTL + 1
out['expired'] = get(h, k)
r = serve.room_call({'op': 'create'})[1]
out['close'] = serve.room_call({'op': 'close', 'code': r['code'], 'key': r['key']})[0]
out['left'] = len(serve.rooms)
print(json.dumps(out))
`;

test('api: only the host reads its mailbox and closes the room', async () => {
  const { body: r } = await vercel.room({ op: 'create', cap: 10 });
  const { body: j } = await vercel.room({ op: 'join', code: r.code });
  assert.deepEqual(Object.keys(j).sort(), ['cap', 'host', 'id']); // the key is never given to a guest
  await vercel.post({ code: r.code, to: j.host, msg: { type: 'offer' } });
  assert.equal((await vercel.get(r.code, j.host)).status, 403);
  assert.equal((await vercel.get(r.code, j.host, 'wrong')).status, 403);
  assert.deepEqual((await vercel.get(r.code, r.id, r.key)).body, { msgs: [{ type: 'offer' }] });
  assert.deepEqual((await vercel.get(r.code, j.id)).body, { msgs: [] });
  assert.equal((await vercel.room({ op: 'close', code: r.code, id: j.host })).status, 403);
  assert.equal((await vercel.room({ op: 'join', code: r.code })).status, 200);
  assert.equal((await vercel.room({ op: 'close', code: r.code, key: r.key })).status, 200);
  const gone = await vercel.get(r.code, r.id, r.key);
  assert.equal(gone.status, 404);
  assert.equal(gone.body.error, 'no-room');
});

test('api: one address can make 30 rooms an hour', async () => {
  const from = (ip) => vercel.room({ op: 'create' }, { 'x-real-ip': ip });
  for (let i = 0; i < 30; i++) assert.equal((await from('1.1.1.1')).status, 200);
  assert.equal((await from('1.1.1.1')).status, 429);
  assert.equal((await from('2.2.2.2')).status, 200);
});

test('serve.py follows the same rules', () => {
  const p = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', PY, path.join(__dirname, '..')], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const o = JSON.parse(p.stdout);
  assert.deepEqual(o.joinKeys, ['cap', 'host', 'id']);
  assert.deepEqual([o.post, o.steal, o.stealWrong, o.closeById, o.stillOpen, o.close, o.left], [200, 403, 403, 403, 200, 200, 0]);
  assert.deepEqual(o.host, [200, { msgs: [{ type: 'offer' }] }]);
  assert.deepEqual(o.guest, [200, { msgs: [] }]);
  assert.equal(o.expired[0], 404);
  assert.equal(o.expired[1].error, 'no-room');
});
