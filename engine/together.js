// "Together": several people in Tech World at once. One person's browser is the admin node (the host): it makes a
// room, gets a short code to tell the others, and everyone who joins connects straight to it over WebRTC. The host
// passes on where everyone is, ten times a second, and the chat; it refuses people once the room is full.
//
// The room server (/api/room, /api/signal: Vercel functions in api/, or serve.py on your own computer) is used only to
// find the host and swap the two setup messages (an offer and an answer); after that the browsers talk directly.
// There are no accounts and no checks: it is for trying out on one network, not for the open internet.
//
// Messages on the data channel (JSON):
//   guest -> host   { t: 'me', s }            my state, 10 times a second
//                   { t: 'say', text }        a chat line or an emoji
//   host -> guests  { t: 'world', people }    everyone's { id, name, color, s }, 10 times a second
//                   { t: 'say', id, name, text }
//                   { t: 'news', text }       someone joined or left
//                   { t: 'bye', why }         the room ended
// A state `s` is { c: city id or null, x, y, z, r: which way they face, m: 'walk' | 'sit' | 'tour' | 'map', seat }.

const API = '/api';
// Two public STUN servers: each browser asks one "what is my address as the internet sees it?". On one network the
// browsers usually connect by their local addresses; the public one is the fallback when a browser hides its local
// addresses (a privacy setting or extension does that), and it also lets many home networks reach each other. The
// game's messages still go browser to browser; only that one address question goes out. People behind strict routers
// would also need a TURN relay, which is not set up.
const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RATE = 10;                 // state messages a second
const HOST_POLL = 2500;          // how often the host checks for people knocking (ms)
const GUEST_POLL = 1000;         // how often a joining guest checks for the host's answer (ms)
const JOIN_TIMEOUT = 30000;
// a guest silent this long is dropped. Long on purpose: a browser slows the timers of a tab in the background, and a
// guest who really goes away is noticed sooner anyway, when their connection closes or fails
const STALE = 60000;
const COLORS = ['#4f8ef7', '#ff7a59', '#2fbf71', '#b06cf2', '#ffc233', '#ff5c8a', '#14a697', '#e5484d', '#7a5cff', '#f58f00'];

export function colorFor(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

const cleanName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Visitor';
const cleanText = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, body, headers = {}) {
  const r = await fetch(`${API}/${path}`, body === undefined ? { headers } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let data = {};
  try { data = await r.json(); } catch { /* not JSON: the room server is missing */ }
  if (!r.ok) {
    const e = new Error(data.detail ?? (r.status === 404 || r.status === 501 ? 'The room server is not running here (start Tech World with serve.py, or use the Vercel site).' : `The room server answered ${r.status}.`));
    e.code = data.error;
    throw e;
  }
  return data;
}

/** Waits until the browser has listed its addresses, so one offer or answer carries them all (no back-and-forth). */
function gathered(pc, ms = 4000) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(t); resolve(); }
    });
  });
}

const sendTo = (ch, msg) => { if (ch?.readyState === 'open') ch.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); };

export class Together {
  /**
   * `onWorld(people)`: everyone else, 10 times a second. `onSay({ id, name, text, mine })`: a chat line.
   * `onNews(text, kind)`: someone joined or left, the room ended. `onChange()`: the role, room or head count changed.
   */
  constructor({ getState, onWorld, onSay, onNews, onChange } = {}) {
    this.getState = getState ?? (() => null); // where I am now (see the state `s` above)
    this.onWorld = onWorld ?? (() => {});
    this.onSay = onSay ?? (() => {});
    this.onNews = onNews ?? (() => {});
    this.onChange = onChange ?? (() => {});
    this.role = null;           // null · 'host' · 'guest' · 'joining'
    this.code = null;
    this.id = null;
    this.key = null;            // host only: the room's secret, which proves to the room server that we are the host
    this.cap = 0;
    this.name = '';
    this.people = [];           // everyone else, as last heard
    this.count = 0;             // how many are in the room, me included
    this.peers = new Map();     // host only: id -> { pc, ch, name, color, s, heard }
    this.timer = null;
    this.pollTimer = null;
    this.closing = false;
    window.addEventListener('pagehide', () => this.leave(true));
  }

  get connected() { return this.role === 'host' || this.role === 'guest'; }

  /** The names of everyone else in the room. */
  get names() {
    return this.role === 'host'
      ? [...this.peers.values()].filter((p) => p.ch?.readyState === 'open').map((p) => p.name)
      : this.people.map((p) => p.name);
  }

  // ---------------------------------------------------------------- hosting (the admin node)
  async host(name, cap) {
    this.leave(true);
    this.name = cleanName(name);
    const r = await api('room', { op: 'create', cap });
    Object.assign(this, { role: 'host', code: r.code, id: r.id, key: r.key, cap: r.cap, color: colorFor(r.id), count: 1, closing: false });
    this.timer = setInterval(() => this.hostTick(), 1000 / RATE);
    this.pollHost();
    this.onChange();
    return r.code;
  }

  /** Checks the mailbox for people knocking, now and every few seconds while the room is open. */
  async pollHost() {
    if (this.role !== 'host') return;
    try {
      const { msgs } = await api(`signal?code=${this.code}&id=${this.id}`, undefined, { 'X-Room-Key': this.key });
      for (const m of msgs) if (m?.type === 'offer') this.accept(m).catch((e) => console.warn('Together: could not connect a guest', e));
    } catch (e) {
      if (this.role !== 'host') return;
      // the code stopped working (rooms last 6 hours), but everyone here is connected directly: let them carry on
      if (e.code === 'no-room') {
        this.onNews('👥 The room code has expired. People already here can stay; to let new people in, end this room and host another.', 'warn');
        return;
      }
      console.warn('Together: mailbox check failed', e);
    }
    if (this.role === 'host') this.pollTimer = setTimeout(() => this.pollHost(), HOST_POLL);
  }

  async accept(m) {
    const from = String(m.from ?? '');
    if (!from || this.peers.has(from)) return;
    if (this.peers.size + 1 >= this.cap) {
      await api('signal', { code: this.code, to: from, msg: { type: 'full', cap: this.cap } });
      return;
    }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const peer = { pc, ch: null, name: cleanName(m.name), color: colorFor(from), s: null, heard: performance.now() };
    this.peers.set(from, peer);
    pc.ondatachannel = (e) => {
      peer.ch = e.channel;
      peer.ch.onopen = () => {
        peer.heard = performance.now();
        this.count = this.peers.size + 1;
        this.news(`👋 ${peer.name} joined`, from);
        this.onChange();
      };
      peer.ch.onmessage = (ev) => this.fromGuest(from, peer, ev.data);
      peer.ch.onclose = () => this.drop(from);
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(from); };
    await pc.setRemoteDescription(m.sdp);
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    await api('signal', { code: this.code, to: from, msg: { type: 'answer', sdp: pc.localDescription } });
  }

  fromGuest(id, peer, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    peer.heard = performance.now();
    if (m.t === 'me' && m.s && typeof m.s === 'object') peer.s = m.s;
    else if (m.t === 'say') {
      const text = cleanText(m.text);
      if (!text) return;
      const line = { t: 'say', id, name: peer.name, text };
      this.broadcast(line);
      this.onSay({ id, name: peer.name, text, mine: false });
    }
  }

  drop(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    try { peer.pc.close(); } catch { /* already closed */ }
    this.count = this.peers.size + 1;
    if (peer.ch) this.news(`🚪 ${peer.name} left`);
    this.onChange();
  }

  news(text, skip) {
    this.broadcast({ t: 'news', text }, skip);
    this.onNews(text, 'join');
  }

  broadcast(msg, skip) {
    const raw = JSON.stringify(msg);
    for (const [id, p] of this.peers) if (id !== skip) sendTo(p.ch, raw);
  }

  /** Ten times a second: drop the silent, and tell everyone where everyone is. */
  hostTick() {
    const now = performance.now();
    for (const [id, p] of this.peers) if (p.ch?.readyState === 'open' && now - p.heard > STALE) this.drop(id);
    const people = [{ id: this.id, name: this.name, color: this.color, s: this.getState() }];
    for (const [id, p] of this.peers) if (p.ch?.readyState === 'open' && p.s) people.push({ id, name: p.name, color: p.color, s: p.s });
    this.broadcast({ t: 'world', people });
    this.people = people.slice(1);
    this.onWorld(this.people);
  }

  // ---------------------------------------------------------------- joining
  async join(code, name) {
    this.leave(true);
    this.name = cleanName(name);
    this.role = 'joining';
    this.closing = false;
    this.onChange();
    try {
      const room = await api('room', { op: 'join', code });
      this.code = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
      this.id = room.id;
      this.cap = room.cap;
      this.color = colorFor(room.id);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const ch = pc.createDataChannel('tw');
      this.pc = pc;
      this.ch = ch;
      ch.onmessage = (ev) => this.fromHost(ev.data);
      ch.onclose = () => { if (this.role === 'guest') this.end('The host closed the room.'); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.role === 'guest') this.end('Lost the connection to the host.'); };
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      await api('signal', { code: this.code, to: room.host, msg: { type: 'offer', from: this.id, name: this.name, sdp: pc.localDescription } });
      // wait for the host's answer (it checks its mailbox every few seconds)
      const answer = await this.waitForAnswer();
      await pc.setRemoteDescription(answer.sdp);
      await new Promise((resolve, reject) => {
        if (ch.readyState === 'open') { resolve(); return; }
        const none = !/a=candidate/.test(pc.localDescription?.sdp ?? '');
        const t = setTimeout(() => reject(new Error(none
          ? 'Could not reach the host: this browser hid its network addresses. Turn off "hide local IP" in your privacy settings or extensions, or try another browser.'
          : 'Could not reach the host. Are you on the same Wi-Fi?')), 15000);
        ch.onopen = () => { clearTimeout(t); resolve(); };
      });
      if (this.role !== 'joining') throw new Error('cancelled');
      this.role = 'guest';
      this.count = 2;
      this.timer = setInterval(() => sendTo(this.ch, { t: 'me', s: this.getState() }), 1000 / RATE);
      this.onChange();
    } catch (e) {
      this.leave(true);
      throw e;
    }
  }

  async waitForAnswer() {
    const until = performance.now() + JOIN_TIMEOUT;
    while (performance.now() < until) {
      if (this.role !== 'joining') throw new Error('cancelled');
      const { msgs } = await api(`signal?code=${this.code}&id=${this.id}`);
      for (const m of msgs) {
        if (m?.type === 'answer') return m;
        if (m?.type === 'full') throw new Error(`The room is full (${m.cap} people).`);
      }
      await sleep(GUEST_POLL);
    }
    throw new Error('The host did not answer. Is the host\'s page still open?');
  }

  fromHost(raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'world' && Array.isArray(m.people)) {
      this.people = m.people.filter((p) => p.id !== this.id);
      if (this.count !== m.people.length) { this.count = m.people.length; this.onChange(); }
      this.onWorld(this.people);
    } else if (m.t === 'say') this.onSay({ id: m.id, name: cleanName(m.name), text: cleanText(m.text), mine: m.id === this.id });
    else if (m.t === 'news') this.onNews(cleanText(m.text), 'join');
    else if (m.t === 'bye') this.end(m.why === 'host-left' ? 'The host closed the room.' : 'The room ended.');
  }

  // ---------------------------------------------------------------- both
  say(text) {
    text = cleanText(text);
    if (!text || !this.connected) return;
    if (this.role === 'host') {
      this.broadcast({ t: 'say', id: this.id, name: this.name, text });
      this.onSay({ id: this.id, name: this.name, text, mine: true });
    } else sendTo(this.ch, { t: 'say', text });
  }

  /** The room ended under us: tidy up and say why. */
  end(why) {
    if (!this.role) return;
    this.leave(true);
    this.onNews(`👥 ${why}`, 'warn');
  }

  /** Leave the room (as the host, this ends it for everyone). `quiet`: no message. */
  leave(quiet = false) {
    if (!this.role) return;
    const wasHost = this.role === 'host';
    if (wasHost) {
      this.broadcast({ t: 'bye', why: 'host-left' });
      const body = JSON.stringify({ op: 'close', code: this.code, key: this.key });
      // sendBeacon still gets out while the page is closing
      if (!navigator.sendBeacon?.(`${API}/room`, new Blob([body], { type: 'application/json' }))) api('room', JSON.parse(body)).catch(() => {});
      for (const p of this.peers.values()) { try { p.pc.close(); } catch { /* closed */ } }
      this.peers.clear();
    }
    try { this.pc?.close(); } catch { /* closed */ }
    clearInterval(this.timer);
    clearTimeout(this.pollTimer);
    Object.assign(this, { role: null, code: null, id: null, key: null, pc: null, ch: null, people: [], count: 0, timer: null, pollTimer: null });
    this.onWorld([]);
    if (!quiet) this.onNews(wasHost ? '👥 You closed the room.' : '👥 You left the room.', '');
    this.onChange();
  }
}
