// POST /api/room: make, find and close rooms. The admin node (the host's browser) makes a room and gets a short code;
// people join with that code. The host enforces the room's size itself; this only remembers who the host is.
//
//   { op: 'create', cap }       -> { code, id, cap }       id is the host's peer id
//   { op: 'join', code }        -> { id, host, cap }       or 404 { error: 'no-room' }
//   { op: 'close', code, id }   -> { ok: true }            only the host can close its room
const { redis, getRoom, handle, randomCode, randomId, cleanCode, cleanId, ROOM_TTL } = require('./_store');

module.exports = handle(async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'post-only' }); return; }
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {});

  if (body.op === 'create') {
    const cap = Math.max(2, Math.min(50, Number(body.cap) || 30));
    const id = randomId('h');
    for (let i = 0; i < 6; i++) {
      const code = randomCode();
      const [ok] = await redis([['SET', `tw:r:${code}`, JSON.stringify({ host: id, cap, at: Date.now() }), 'NX', 'EX', ROOM_TTL]]);
      if (ok === 'OK') { res.json({ code, id, cap }); return; }
    }
    res.status(503).json({ error: 'busy', detail: 'Could not find a free room code; try again.' });
    return;
  }

  const code = cleanCode(body.code);
  const room = code ? await getRoom(code) : null;
  if (!room) { res.status(404).json({ error: 'no-room', detail: 'No room with that code (it may have ended).' }); return; }

  if (body.op === 'join') { res.json({ id: randomId('p'), host: room.host, cap: room.cap }); return; }
  if (body.op === 'close') {
    if (cleanId(body.id) === room.host) await redis([['DEL', `tw:r:${code}`]]);
    res.json({ ok: true });
    return;
  }
  res.status(400).json({ error: 'bad-op' });
});
