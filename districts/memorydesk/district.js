// The Memory Desk: how a chat assistant "remembers", shown with a real context window you can watch fill up.
// The big tilted desk = the context window: every message is a paper card as wide as its tokens, and only what is on
// the desk is sent to the model for its next reply. The giant phone = the chat app, which keeps the whole chat and
// builds the desk afresh for every call. The wastebasket = the cards that fell off the desk. The reading robot = the
// model, which answers only from the desk. The board = the tokens sent per call. The chat, the desk and the answers
// live in memory.js, the look in models.js, the words in content.js.
//
// Three levels show more of the room and the Control Room:
//   basic         send the chat a message at a time, ask about the facts in it, watch the oldest cards fall off,
//                 and see what happens if the app does not resend the chat at all
//   intermediate  + the pinned system prompt, window sizes, the summary pad, cost and speed, lost in the middle
//   advanced      + the memory drawer (save, let the app pick, fetch by matching, see and delete), compaction and
//                 prompt caching
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import { Chat, SCRIPT, FACTS, WINDOWS } from './memory.js';
import {
  buildGround, canvasPlane, DESKB, buildDeskStand, PHONE, buildPhone, buildBin, buildReader, buildBoardStand, PAD,
  buildPad, buildCabinet, makePaper,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const PHONEPOS = { x: -14, z: -3.5, ry: 0.7 };
const BINPOS = [10.5, -2.5];
const READER = { x: -8.6, z: -1.8, ry: 1.0 };
const BOARD = { x: 14, z: -9, w: 7, h: 4.4, y: 3.8, ry: -0.6 };
const PADPOS = [-5, 4.5];
const CABPOS = [5.5, 4.5];
const LEVELS = ['basic', 'intermediate', 'advanced'];

// ---- timing ----
const STEP = 0.65;            // seconds between the steps of a queued run (one message, one question)
const FLIGHT = 0.8;

// ---- price and speed of a call (made-up but in proportion: every token costs, and takes time to read) ----
const COIN_PER_TOKEN = 0.01;
const CACHED_PRICE = 0.1;     // a cached token costs a tenth
const SECONDS = (fresh, cached) => 0.3 + fresh * 0.006 + cached * 0.0008;

const KIND_EMOJI = { system: '📌', user: '🙂', assistant: '🤖', summary: '📝', memory: '🗄️' };
const KIND_FILL = { system: '#ffe08a', user: '#ffffff', assistant: '#dff1ff', summary: '#fff1a8', memory: '#d9f7e3' };
const ANSWER = {
  right: ['✔ Right: the card with that fact is on the desk, so it could read it.', 'good', '#2fbf71'],
  memory: ['🗄️ Right, from the memory drawer: the app found a matching memory and put it on the desk.', 'good', '#2fbf71'],
  summary: ['📝 Right, from the summary note: the old cards are gone, but the note kept the fact.', 'good', '#2fbf71'],
  vague: ['📝 The summary only says "due soon": the exact day and time were lost when the chat was summarised.', 'warn', '#ff9f1c'],
  missed: ['👀 Lost in the middle: the card WAS on the desk, but in the middle of a long desk, and it was overlooked.', 'warn', '#ff9f1c'],
  guess: ['🫥 The card with that fact is not on the desk. It does not know it was ever told, so it guesses, wrongly.', 'warn', '#ff4d5e'],
  unknown: ['🫥 The card with that fact is not on the desk, so it does not know.', 'warn', '#ff4d5e'],
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '"Segoe UI", "Segoe UI Emoji", sans-serif';

// ---- the desk canvas: rows of token space ----
const DW = 1024, DH = 640;
// Basic has only the medium window, so it fills all four rows; from Intermediate the rows fit the large window, so
// the three sizes show as growing areas
const ROW = { x0: 52, w: 920, y0: 132, h: 104, gap: 10 };

export default {
  content,
  diagrams,
  build: (ctx) => new MemoryDesk(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the room with the desk
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🗂️ It reads only\nwhat is on the desk', '🧮 The desk is measured\nin tokens', '🗄️ Long-term memory is\nthe app\'s filing cabinet'],
    labLook: [0, 5, -8],
    // the Try-it actions a practical runs by itself (each sends, asks or shows something); switches are yours to press
    autoTry: ['next', 'fill', 'ask', 'forgot', 'blank', 'unpin', 'summarise', 'vague', 'window', 'big', 'middle', 'recall', 'retrieve', 'pick', 'save', 'privacy', 'compact', 'cache'],
  },
};

class MemoryDesk {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.level = 'basic';
    this.flights = [];
    this.cardPos = {};
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildThings();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  pick(card, w, h, d, x, y, z, parent = this.g) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0068, far: 30, ...opt });
    l.position.set(x, y, z);
    (opt.parent ?? this.g).add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    this.static.add(buildGround(G));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    let seed = 80;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 11]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  /** Places a canvas plane on a tilted board: `tilt` leans its top back. */
  tiltedCanvas(plane, x, y, z, tilt, ry = 0) {
    const m = plane.mesh;
    m.position.set(x, y, z);
    m.rotation.set(-tilt, ry, 0, 'YXZ');
    this.g.add(m);
    return m;
  }

  buildThings() {
    const { ctx, G } = this;
    // the desk (the context window)
    this.static.add(buildDeskStand(G));
    this.desk = canvasPlane(DESKB.w, DESKB.h, DW, DH);
    this.tiltedCanvas(this.desk, 0, G + DESKB.y, DESKB.z, DESKB.tilt);
    ctx.addInteractable(this.desk.mesh, 'window');
    ctx.addCollider(-8.8, DESKB.z - 2.8, 8.8, DESKB.z + 2.6);

    // the chat app (a giant phone)
    const phone = buildPhone(G);
    phone.position.set(PHONEPOS.x, 0, PHONEPOS.z);
    phone.rotation.y = PHONEPOS.ry;
    this.static.add(phone);
    this.chatScreen = canvasPlane(PHONE.w, PHONE.h, 512, 808);
    this.chatScreen.mesh.position.set(PHONEPOS.x, G + PHONE.y, PHONEPOS.z);
    this.chatScreen.mesh.rotation.y = PHONEPOS.ry;
    this.chatScreen.mesh.translateZ(0.01);
    this.g.add(this.chatScreen.mesh);
    ctx.addInteractable(this.chatScreen.mesh, 'resend');
    ctx.addCollider(PHONEPOS.x - 2, PHONEPOS.z - 1.6, PHONEPOS.x + 2, PHONEPOS.z + 1.6);

    // the wastebasket
    const bin = buildBin(G);
    bin.group.position.set(BINPOS[0], 0, BINPOS[1]);
    this.g.add(bin.group);
    this.balls = bin.balls.children;
    ctx.addCollider(BINPOS[0] - 1.3, BINPOS[1] - 1.3, BINPOS[0] + 1.3, BINPOS[1] + 1.3);
    this.pick('falloff', 2.6, 2.2, 2.6, BINPOS[0], G + 1.1, BINPOS[1]);
    this.binLabel = this.label('', BINPOS[0], G + 3.2, BINPOS[1], 'falloff', { scale: 0.006 });

    // the reader (the model)
    const reader = buildReader(G);
    reader.group.position.set(READER.x, 0, READER.z);
    reader.group.rotation.y = READER.ry;
    this.g.add(reader.group);
    this.reader = reader;
    ctx.addCollider(READER.x - 1, READER.z - 1, READER.x + 1, READER.z + 1);
    this.pick('overview', 1.8, 3.6, 1.8, READER.x, G + 1.8, READER.z);
    this.readerLabel = this.label('', READER.x, G + 4.6, READER.z, 'overview', { scale: 0.0056, fg: '#24324a', bg: 'rgba(255,255,255,0.95)', border: '#8f7cf2' });

    // the tokens chart
    const stand = buildBoardStand(G, BOARD.w, BOARD.h, BOARD.y);
    stand.position.set(BOARD.x, 0, BOARD.z);
    stand.rotation.y = BOARD.ry;
    this.static.add(stand);
    this.chart = canvasPlane(BOARD.w, BOARD.h, 1024, 640);
    this.chart.mesh.position.set(BOARD.x, G + BOARD.y, BOARD.z);
    this.chart.mesh.rotation.y = BOARD.ry;
    this.chart.mesh.translateZ(0.02);
    this.g.add(this.chart.mesh);
    ctx.addInteractable(this.chart.mesh, 'tokens');
    ctx.addCollider(BOARD.x - 3.4, BOARD.z - 2, BOARD.x + 3.4, BOARD.z + 1.6);

    // the summary pad (Intermediate)
    this.midGroup = new THREE.Group();
    this.g.add(this.midGroup);
    const pad = buildPad(G);
    pad.position.set(PADPOS[0], 0, PADPOS[1]);
    this.midGroup.add(pad);
    this.pad = canvasPlane(PAD.w, PAD.h, 512, 576);
    this.pad.mesh.position.set(PADPOS[0], G + PAD.y, PADPOS[1] + 0.12);
    this.pad.mesh.rotation.x = -PAD.tilt;
    this.pad.mesh.translateZ(0.01);
    this.midGroup.add(this.pad.mesh);
    ctx.addInteractable(this.pad.mesh, 'summary');
    this.pick('summary', 3.4, 4.6, 1.6, PADPOS[0], G + 2.3, PADPOS[1], this.midGroup);

    // the memory drawer (Advanced)
    this.advGroup = new THREE.Group();
    this.g.add(this.advGroup);
    const cab = buildCabinet(G);
    cab.position.set(CABPOS[0], 0, CABPOS[1]);
    this.advGroup.add(cab);
    this.drawer = canvasPlane(3.6, 2.4, 640, 426);
    this.drawer.mesh.position.set(CABPOS[0], G + 5.3, CABPOS[1]);
    this.advGroup.add(this.drawer.mesh);
    ctx.addInteractable(this.drawer.mesh, 'memory');
    this.pick('memory', 2.8, 4, 2.6, CABPOS[0], G + 2, CABPOS[1] + 0.4, this.advGroup);
    this.midColliders = [ctx.addCollider(PADPOS[0] - 1.8, PADPOS[1] - 1.1, PADPOS[0] + 1.8, PADPOS[1] + 1.1)];
    this.advColliders = [ctx.addCollider(CABPOS[0] - 1.4, CABPOS[1] - 1, CABPOS[0] + 1.4, CABPOS[1] + 2)];
  }

  // =====================================================================
  // levels and settings
  // =====================================================================
  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  setLevel(level) {
    this.level = level;
    this.midGroup.visible = this.mid;
    this.advGroup.visible = this.adv;
    for (const c of this.midColliders) c.off = !this.mid;
    for (const c of this.advColliders) c.off = !this.adv;
    this.window = 'medium';
    this.pinned = true;
    this.resend = true;
    this.useMemory = true;
    this.compact = false;
    this.memory = [];
    this.windowsUsed = new Set();
    this.queue = [];
    this.stats = {
      sent: 0, right: 0, falloffs: 0, forgotten: 0, blank: 0,
      sizes: 0, lostRules: 0, summaries: 0, vague: 0, middle: 0, bigCalls: 0,
      saved: 0, fromMemory: 0, deletes: 0, compactions: 0, cachedHalf: 0, picks: 0,
    };
    this.newChat({ quiet: true });
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  /** A new conversation: the desk, the basket and the chart start empty; the memory drawer stays. */
  newChat({ quiet = false } = {}) {
    this.chat = new Chat(this.memory);
    this.calls = [];
    this.last = null;
    this.answer = null;
    this.binCount = 0;
    this.deskNow = this.chat.desk(this.deskOpts());
    this.readerText = '📖 I can read only\nwhat is on the desk.';
    if (!quiet) this.ctx.toast(`🆕 A new chat. The desk and the basket are empty${this.memory.length ? '; the memory drawer keeps its cards' : ''}.`);
    this.refreshAll();
  }

  deskOpts(ask = null) { return { window: this.window, pinned: this.pinned, useMemory: this.adv && this.useMemory, ask }; }
  told(key) { return this.chat.log.some((m) => m.fact === key); }

  /** The desk for the next call. Without resending, only the newest message (and the pinned instructions) go. */
  buildDesk(ask, { resend = this.resend } = {}) {
    if (!resend) {
      const last = this.chat.log[this.chat.log.length - 1];
      const cards = (this.pinned ? [this.chat.system] : []).concat(last ? [last] : []);
      return { cards, messages: last ? [last] : [], dropped: this.chat.log.slice(0, -1), total: cards.reduce((s, c) => s + c.tokens, 0), room: WINDOWS[this.window], window: this.window, noResend: true };
    }
    let desk = this.chat.desk(this.deskOpts(ask));
    if (this.adv && this.compact && desk.dropped.some((m) => m.kind !== 'system')) {
      // compaction: instead of letting the oldest fall off, fold them into the summary note first
      const before = this.deskNow.cards.map((c) => c.id);
      if (this.chat.summarise(4)) {
        this.stats.compactions++;
        this.flyOld(before, 'pad');
        this.say('🗜️ Compaction: the desk was full, so the older cards were folded into the summary note instead of falling off.');
      }
      desk = this.chat.desk(this.deskOpts(ask));
    }
    return desk;
  }

  /** One call to the model: the desk is built, sent and counted. */
  send(ask = null, opt = {}) {
    const prev = this.deskNow.cards.map((c) => c.id);
    const desk = this.buildDesk(ask, opt);
    const cache = this.chat.cache(desk);
    const cached = this.adv ? cache.cached : 0, fresh = desk.total - cached;
    const call = { sent: desk.total, cached, room: desk.room };
    call.coins = (fresh + cached * CACHED_PRICE) * COIN_PER_TOKEN;
    call.secs = SECONDS(fresh, cached);
    this.calls.push(call);
    this.last = call;
    this.windowsUsed.add(this.window);
    this.stats.sizes = this.windowsUsed.size;
    if (call.sent >= 200) this.stats.bigCalls++;
    if (this.adv && call.cached >= call.sent / 2) this.stats.cachedHalf++;
    // cards that fell off since the last call
    const now = new Set(desk.cards.map((c) => c.id));
    const fellOff = desk.noResend || this.deskNow.noResend ? []
      : prev.filter((id) => !now.has(id) && (id === 'system' || this.chat.log.some((m) => m.id === id && !m.summarised)));
    if (fellOff.length) {
      this.binCount += fellOff.length;
      this.stats.falloffs += fellOff.length;
      if (fellOff.includes('system') && !this.warnedRules) {
        this.warnedRules = true;
        this.say('📌 The instructions (the system prompt) were not pinned, so they fell off with the oldest cards!', 'warn');
      }
    }
    this.deskNow = desk;
    this.drawDesk();
    this.flyNew(prev, fellOff);
    return desk;
  }

  /** The next turn of the scripted chat: the user's message goes in, a call is made, the reply comes back. */
  next() {
    if (this.chat.done) { this.ctx.toast('💬 That is the whole chat. Ask about a fact, or start a new chat.'); return false; }
    const [u, a, fact] = SCRIPT[this.chat.turn++];
    this.chat.add('user', u, fact ? { fact } : {});
    this.send();
    this.chat.add('assistant', a);
    this.stats.sent++;
    this.answer = null;
    this.readerText = this.wrap(a, 30);
    this.talk = 1.2;
    this.refreshAll();
    return true;
  }

  /** The user asks about a fact; the reader answers from the desk alone. */
  ask(key, { resend } = {}) {
    const f = FACTS[key];
    this.chat.add('user', f.q, { ask: key });
    const desk = this.send(key, { resend });
    const r = this.chat.answer(key, desk);
    this.chat.add('assistant', r.text);
    this.answer = { key, kind: r.kind, card: r.card?.id ?? null };
    this.readerText = this.wrap(r.text, 30);
    this.talk = 2.5;
    const [msg, kind] = ANSWER[r.kind];
    const noRules = !desk.cards.some((c) => c.kind === 'system');
    if (r.kind === 'right') this.stats.right++;
    if (r.kind === 'memory') this.stats.fromMemory++;
    if (r.kind === 'vague') this.stats.vague++;
    if (r.kind === 'missed') this.stats.middle++;
    if ((r.kind === 'guess' || r.kind === 'unknown') && this.told(key)) {
      this.stats.forgotten++;
      if (desk.noResend) this.stats.blank++;
    }
    if (noRules) this.stats.lostRules++;
    const tail = desk.noResend ? ' (The app sent only the newest message: the model has no memory of its own.)' : noRules ? ' And no 🎉: its instructions are not on the desk.' : '';
    this.ctx.toast(msg + tail, kind);
    this.refreshAll();
    return r;
  }

  /** Runs steps one after another, STEP seconds apart (a whole chat, a demo). */
  run(steps) {
    this.queue = steps.slice();
    this.queueT = 0;
  }

  /** The turns needed until `key` has been told. */
  turnsUntil(key) {
    const at = SCRIPT.findIndex((t) => t[2] === key);
    return Math.max(0, at + 1 - this.chat.turn);
  }

  say(msg, kind) { this.ctx.toast(msg, kind); }

  wrap(text, n) {
    const words = String(text).split(' ');
    const lines = [''];
    for (const w of words) {
      const l = lines[lines.length - 1];
      if (l && (l + ' ' + w).length > n) lines.push(w); else lines[lines.length - 1] = l ? `${l} ${w}` : w;
    }
    return lines.slice(0, 4).join('\n');
  }

  // =====================================================================
  // paper cards in flight
  // =====================================================================
  /** Where a card sits on the desk, in district coordinates. */
  deskPoint(id) {
    const p = this.cardPos[id] ?? { u: DW / 2, v: DH / 2 };
    const x = (p.u / DW - 0.5) * DESKB.w, y = (0.5 - p.v / DH) * DESKB.h;
    return [x, this.G + DESKB.y + y * Math.cos(DESKB.tilt) + 0.3, DESKB.z - y * Math.sin(DESKB.tilt) + 0.3];
  }

  spot(where) {
    const G = this.G;
    if (where === 'phone') return [PHONEPOS.x + 1.2, G + PHONE.y, PHONEPOS.z + 1];
    if (where === 'bin') return [BINPOS[0], G + 1.2, BINPOS[1]];
    if (where === 'pad') return [PADPOS[0], G + PAD.y, PADPOS[1] + 0.4];
    return [CABPOS[0], G + 3.4, CABPOS[1] + 1.1];
  }

  fly(kind, from, to, delay = 0) {
    if (this.flights.length > 14) return;
    const m = makePaper(kind);
    m.visible = false;
    this.g.add(m);
    this.flights.push({ m, from, to, t: -delay, dur: FLIGHT });
  }

  flyNew(prev, fellOff) {
    const had = new Set(prev);
    let i = 0;
    for (const id of fellOff) this.fly('user', this.deskPoint(id), this.spot('bin'), 0.05 * i++);
    for (const c of this.deskNow.cards) {
      if (had.has(c.id)) continue;
      const from = c.kind === 'summary' ? this.spot('pad') : c.kind === 'memory' ? this.spot('drawer') : this.spot('phone');
      this.fly(c.kind, from, this.deskPoint(c.id), 0.15 + 0.08 * i++);
    }
  }

  flyOld(ids, where) {
    ids.forEach((id, i) => { if (this.chat.log.some((m) => m.id === id && m.summarised)) this.fly('user', this.deskPoint(id), this.spot(where), 0.05 * i); });
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dt) {
    this.clock += dt;
    if (this.queue?.length) {
      this.queueT -= dt;
      if (this.queueT <= 0) {
        this.queueT = STEP;
        const step = this.queue.shift();
        step();
      }
    }
    for (const f of this.flights) {
      f.t += dt;
      if (f.t < 0) continue;
      const p = Math.min(1, f.t / f.dur);
      f.m.visible = true;
      f.m.position.set(
        f.from[0] + (f.to[0] - f.from[0]) * p,
        f.from[1] + (f.to[1] - f.from[1]) * p + Math.sin(Math.PI * p) * 2,
        f.from[2] + (f.to[2] - f.from[2]) * p,
      );
      f.m.rotation.set(Math.sin(p * 6) * 0.5, p * 4, Math.cos(p * 5) * 0.4);
    }
    for (const f of this.flights.filter((x) => x.t >= x.dur)) {
      this.g.remove(f.m);
      f.m.material.dispose();
    }
    this.flights = this.flights.filter((x) => x.t < x.dur);
    this.animate(dt);
  }

  animate(dt) {
    const t = this.clock;
    // the reader: looks about while idle, nods while it talks; its eyes show how the last answer went
    this.talk = Math.max(0, (this.talk ?? 0) - dt);
    const head = this.reader.head;
    head.rotation.y = this.talk > 0 ? Math.sin(t * 3) * 0.08 : Math.sin(t * 0.7) * 0.35;
    head.rotation.x = this.talk > 0 ? Math.sin(t * 9) * 0.08 : 0;
    const col = this.answer ? ANSWER[this.answer.kind][2] : '#7ef9ff';
    this.reader.eyeMat.color.set(col);
    this.reader.eyeMat.emissive.set(col);
    this.reader.eyeMat.emissiveIntensity = 0.8 + Math.sin(t * 4) * 0.2;
    for (const e of this.reader.eyes) e.scale.y = (t % 4) < 0.12 ? 0.15 : 1;
  }

  // =====================================================================
  // the canvases and the labels
  // =====================================================================
  drawDesk() {
    const { g } = this.desk;
    const desk = this.deskNow;
    g.clearRect(0, 0, DW, DH);
    g.fillStyle = '#fdf6e3';
    g.beginPath(); g.roundRect(0, 0, DW, DH, 26); g.fill();
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 8; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#24324a';
    g.font = `800 40px ${FONT}`;
    g.fillText('🗂️ The desk (context window)', 40, 46);
    const full = desk.total / desk.room;
    g.textAlign = 'right';
    g.font = `700 32px ${FONT}`;
    g.fillStyle = full > 0.95 ? '#d63a4a' : full > 0.8 ? '#d9822b' : '#2a8f5a';
    g.fillText(`${desk.total} / ${desk.room} tokens`, DW - 40, 46);
    // the ruler
    const rx = ROW.x0, rw = ROW.w;
    g.fillStyle = '#e8dcc0';
    g.beginPath(); g.roundRect(rx, 84, rw, 24, 12); g.fill();
    g.fillStyle = full > 0.95 ? '#ff6b6b' : full > 0.8 ? '#ffb347' : '#5ccf8f';
    g.beginPath(); g.roundRect(rx, 84, Math.max(12, rw * Math.min(1, full)), 24, 12); g.fill();
    // the rows: token space inside the window, hatched outside it
    const per = this.mid ? 65 : 30;
    const ppt = ROW.w / per;
    const rows = Math.ceil(desk.room / per);
    const rowsShown = Math.max(rows, 2);
    for (let r = 0; r < Math.min(4, rowsShown); r++) {
      const y = ROW.y0 + r * (ROW.h + ROW.gap);
      const inRow = Math.max(0, Math.min(per, desk.room - r * per));
      g.fillStyle = 'rgba(160,140,110,0.16)';
      g.fillRect(ROW.x0 + inRow * ppt, y, ROW.w - inRow * ppt, ROW.h);
      g.strokeStyle = 'rgba(160,140,110,0.35)'; g.lineWidth = 2;
      for (let hx = ROW.x0 + inRow * ppt; hx < ROW.x0 + ROW.w; hx += 22) { g.beginPath(); g.moveTo(hx, y + ROW.h); g.lineTo(Math.min(ROW.x0 + ROW.w, hx + 22), y); g.stroke(); }
      if (inRow > 0) {
        g.setLineDash([10, 8]); g.strokeStyle = '#b08a5a'; g.lineWidth = 3;
        g.strokeRect(ROW.x0, y, inRow * ppt, ROW.h);
        g.setLineDash([]);
      }
    }
    if (desk.room < per * 2) {
      g.fillStyle = '#9a8a70'; g.font = `600 24px ${FONT}`; g.textAlign = 'right';
      g.fillText('outside the window', ROW.x0 + ROW.w - 10, ROW.y0 + ROW.h + ROW.gap + ROW.h - 18);
    }
    // the cards, in reading order, as wide as their tokens (a card can wrap onto the next row)
    this.cardPos = {};
    let at = 0;
    for (const c of desk.cards) {
      const pieces = [];
      let left = c.tokens, pos = at;
      while (left > 0) {
        const r = Math.floor(pos / per), off = pos % per;
        const n = Math.min(left, per - off);
        pieces.push({ r, off, n });
        pos += n; left -= n;
      }
      at += c.tokens;
      const hi = this.answer?.card === c.id ? ANSWER[this.answer.kind][2] : null;
      const main = pieces.reduce((a, b) => (b.n > a.n ? b : a), pieces[0]);
      for (const p of pieces) {
        if (p.r > 3) continue;
        const x = ROW.x0 + p.off * ppt + 3, y = ROW.y0 + p.r * (ROW.h + ROW.gap) + 6, w = p.n * ppt - 6, h = ROW.h - 12;
        g.fillStyle = KIND_FILL[c.kind];
        g.shadowColor = 'rgba(0,0,0,0.18)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
        g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = hi ?? (c.kind === 'system' ? '#d9a400' : '#b9c3d3'); g.lineWidth = hi ? 7 : 2.5; g.stroke();
        if (p === main) {
          this.cardPos[c.id] = { u: x + w / 2, v: y + h / 2 };
          this.cardText(g, c, x, y, w, h);
          if (hi && this.answer.kind === 'missed') {
            g.fillStyle = '#ff9f1c'; g.font = `800 22px ${FONT}`; g.textAlign = 'center';
            g.fillText('👀 overlooked', x + w / 2, y - 2);
          }
        }
      }
    }
    if (desk.noResend) {
      g.fillStyle = 'rgba(214,58,74,0.92)'; g.font = `800 28px ${FONT}`; g.textAlign = 'center';
      g.fillText('Not resent: only the newest message is on the desk', DW / 2, DH - 30);
    } else if (!desk.cards.length || (desk.cards.length === 1 && desk.cards[0].kind === 'system')) {
      g.fillStyle = '#9a8a70'; g.font = `600 28px ${FONT}`; g.textAlign = 'center';
      g.fillText('Send a message: it lands on the desk as a card', DW / 2, DH - 34);
    } else if (desk.dropped.length) {
      g.fillStyle = '#9a8a70'; g.font = `600 26px ${FONT}`; g.textAlign = 'center';
      g.fillText(`${desk.dropped.length} older card${desk.dropped.length > 1 ? 's' : ''} did not fit: not sent`, DW / 2, DH - 30);
    }
    this.desk.redraw();
  }

  cardText(g, c, x, y, w, h) {
    g.textAlign = 'left'; g.textBaseline = 'top';
    const size = w < 130 ? 17 : 20;
    g.font = `600 ${size}px ${FONT}`;
    g.fillStyle = '#24324a';
    const words = `${c.kind === 'system' && !this.pinned ? '⚙️' : KIND_EMOJI[c.kind]} ${c.text}`.split(' ');
    const lines = [''];
    for (const word of words) {
      const t = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (g.measureText(t).width > w - 14 && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = t;
    }
    const max = Math.floor((h - 26) / (size + 3));
    const shown = lines.slice(0, max);
    if (lines.length > max && shown.length) shown[shown.length - 1] = shown[shown.length - 1].replace(/\s*\S*$/, '…');
    shown.forEach((l, i) => g.fillText(l, x + 7, y + 6 + i * (size + 3), w - 12));
    g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.font = `700 16px ${FONT}`; g.fillStyle = '#7a869a';
    g.fillText(`${c.tokens} t`, x + w - 7, y + h - 6);
    g.textBaseline = 'middle';
  }

  drawChat() {
    const { g, canvas } = this.chatScreen;
    const W = canvas.width, H = canvas.height;
    g.fillStyle = '#f3f6fb';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#2f7de1';
    g.fillRect(0, 0, W, 92);
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `800 32px ${FONT}`;
    g.fillText('💬 Chat app', 24, 34);
    g.font = `600 21px ${FONT}`;
    g.fillText(`keeps all ${this.chat.log.length} messages`, 24, 70);
    // a message is "not on the desk" if it is older than the oldest card on it (newer ones came after the last call)
    const onDesk = new Set(this.deskNow.cards.map((c) => c.id));
    const first = this.chat.log.findIndex((m) => onDesk.has(m.id));
    g.font = `500 21px ${FONT}`;
    let y = H - 18;
    for (let i = this.chat.log.length - 1; i >= 0 && y > 110; i--) {
      const m = this.chat.log[i];
      const lines = [];
      for (const word of m.text.split(' ')) {
        const l = lines[lines.length - 1];
        if (l !== undefined && g.measureText(`${l} ${word}`).width <= 300) lines[lines.length - 1] = `${l} ${word}`; else lines.push(word);
      }
      const bh = lines.length * 26 + 18;
      const bw = Math.min(330, Math.max(...lines.map((l) => g.measureText(l).width)) + 28);
      y -= bh;
      const user = m.role === 'user';
      const x = user ? W - bw - 18 : 18;
      const gone = m.summarised || (first > 0 && i < first);
      g.globalAlpha = gone ? 0.38 : 1;
      g.fillStyle = user ? '#cfe3ff' : '#ffffff';
      g.beginPath(); g.roundRect(x, y, bw, bh, 16); g.fill();
      g.strokeStyle = '#c4cfdf'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#24324a';
      lines.forEach((l, k) => g.fillText(l, x + 14, y + 22 + k * 26));
      g.globalAlpha = 1;
      if (gone && this.chat.log.length) {
        // a small pill beside the bubble, kept inside the screen
        const tag = m.summarised ? '📝 in the summary' : '🗑️ not on the desk';
        g.font = `700 17px ${FONT}`;
        const tw = g.measureText(tag).width + 16;
        const tx = user ? Math.max(4, x - tw - 6) : Math.min(W - tw - 4, x + bw + 6);
        g.fillStyle = 'rgba(255,255,255,0.92)';
        g.beginPath(); g.roundRect(tx, y + bh / 2 - 14, tw, 28, 14); g.fill();
        g.fillStyle = m.summarised ? '#b08a00' : '#d63a4a';
        g.fillText(tag, tx + 8, y + bh / 2);
        g.font = `500 21px ${FONT}`;
      }
      y -= 12;
    }
    if (!this.chat.log.length) {
      g.fillStyle = '#7a869a'; g.textAlign = 'center';
      g.fillText('No messages yet', W / 2, H / 2);
    }
    this.chatScreen.redraw();
  }

  drawChart() {
    const { g, canvas } = this.chart;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d2742';
    g.beginPath(); g.roundRect(0, 0, W, H, 32); g.fill();
    g.strokeStyle = '#ffc533'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = `800 44px ${FONT}`;
    g.fillText('📤 Tokens sent per call', 36, 54);
    g.font = `600 29px ${FONT}`;
    g.fillStyle = '#c9d5e6';
    const c = this.last;
    const line = !c ? 'every reply sends the whole desk again'
      : `call ${this.calls.length}: ${c.sent} tokens` + (this.mid ? ` · 🪙 ${c.coins.toFixed(2)} · ⏱️ ${c.secs.toFixed(1)} s` : '') + (this.adv ? ` · ${c.cached} cached` : '');
    g.fillText(line, 36, 102);
    const x0 = 90, x1 = W - 40, y0 = 150, y1 = H - 64;
    const top = Math.max(WINDOWS.large, ...this.calls.map((k) => k.sent));
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y1); g.lineTo(x1, y1); g.stroke();
    const shown = this.calls.slice(-14);
    const bw = (x1 - x0) / 14;
    shown.forEach((k, i) => {
      const x = x0 + i * bw + 8, h = (k.sent / top) * (y1 - y0), hc = (k.cached / top) * (y1 - y0);
      g.fillStyle = '#5aa9ff';
      g.fillRect(x, y1 - h, bw - 16, h);
      if (hc) { g.fillStyle = '#2fe08a'; g.fillRect(x, y1 - hc, bw - 16, hc); }
    });
    // the window's size, as a dashed line
    const room = WINDOWS[this.window], ry = y1 - (room / top) * (y1 - y0);
    g.setLineDash([14, 10]); g.strokeStyle = '#ff9f1c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x0, ry); g.lineTo(x1, ry); g.stroke(); g.setLineDash([]);
    g.font = `600 25px ${FONT}`;
    g.fillStyle = '#ff9f1c'; g.textAlign = 'right'; g.fillText(`window: ${room}`, x1, ry - 18);
    if (this.adv) { g.fillStyle = '#2fe08a'; g.textAlign = 'left'; g.fillText('■ cached', x0 + 10, y0 - 4); g.fillStyle = '#5aa9ff'; g.fillText('■ new', x0 + 150, y0 - 4); }
    g.fillStyle = '#c9d5e6'; g.textAlign = 'center';
    g.fillText('calls (one per reply) →', (x0 + x1) / 2, H - 30);
    g.textAlign = 'right'; g.fillText(String(top), x0 - 10, y0 + 6); g.fillText('0', x0 - 10, y1);
    this.chart.redraw();
  }

  drawPad() {
    const { g, canvas } = this.pad;
    const W = canvas.width, H = canvas.height;
    g.fillStyle = '#fff4a8';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(90,140,220,0.35)'; g.lineWidth = 2;
    for (let y = 120; y < H; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = '#24324a'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 40px ${FONT}`;
    g.fillText('📝 Summary note', 26, 70);
    const s = this.chat.summary;
    g.font = `600 27px ${FONT}`;
    if (!s) {
      g.fillStyle = '#8a7a40';
      g.fillText('No summary yet.', 26, 156);
      g.fillText('Press "Summarise the', 26, 200);
      g.fillText('older messages".', 26, 244);
    } else {
      const lines = [];
      for (const word of s.text.split(' ')) {
        const l = lines[lines.length - 1];
        if (l !== undefined && g.measureText(`${l} ${word}`).width <= W - 52) lines[lines.length - 1] = `${l} ${word}`; else lines.push(word);
      }
      lines.slice(0, 9).forEach((l, i) => g.fillText(l, 26, 156 + i * 44));
      g.fillStyle = '#8a7a40'; g.font = `700 22px ${FONT}`;
      g.fillText(`${s.count} messages → ${s.tokens} tokens`, 26, H - 20);
    }
    this.pad.redraw();
  }

  drawDrawer() {
    const { g, canvas } = this.drawer;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1f5f43';
    g.beginPath(); g.roundRect(0, 0, W, H, 24); g.fill();
    g.strokeStyle = '#ffc533'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `800 36px ${FONT}`;
    g.fillText('🗄️ Memory drawer', 28, 44);
    g.font = `600 26px ${FONT}`;
    if (!this.memory.length) {
      g.fillStyle = '#bfe8d2';
      g.fillText('Empty. It keeps facts', 28, 120);
      g.fillText('between chats when saved.', 28, 160);
    }
    this.memory.slice(0, 6).forEach((m, i) => {
      const y = 96 + i * 52;
      g.fillStyle = '#d9f7e3';
      g.beginPath(); g.roundRect(24, y, W - 48, 44, 10); g.fill();
      g.fillStyle = '#1f3b2e';
      g.fillText(`${FACTS[m.key].emoji} ${m.text}`, 38, y + 23, W - 80);
    });
    g.fillStyle = this.useMemory ? '#bfe8d2' : '#ffb3b3'; g.font = `700 22px ${FONT}`;
    g.fillText(this.useMemory ? 'fetched when a question matches' : 'not used (switched off)', 28, H - 26);
    this.drawer.redraw();
  }

  refreshLabels() {
    this.binLabel.setText(`🗑️ Fell off the desk: ${this.binCount}`);
    this.readerLabel.setText(`🤖 ${this.readerText}`);
    this.balls.forEach((b, i) => { b.visible = i < this.binCount; });
  }

  refreshAll() {
    this.drawDesk();
    this.drawChat();
    this.drawChart();
    if (this.mid) this.drawPad();
    if (this.adv) this.drawDrawer();
    this.refreshLabels();
    this.refreshPanel?.();
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const btn = (a, label, v = '', extra = '') => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}${extra}>${label}</button>`;
    const facts = Object.keys(FACTS);
    el.innerHTML = `
      <h3>🗂️ Control Room</h3>
      <h4>💬 Chat</h4>
      <div class="btns">${btn('next', '💬 Send the next message')}${btn('fill', '⏩ Play the rest of the chat')}${btn('restart', '🆕 New chat')}
        ${btn('resendToggle', '', 'resend')}</div>
      <h4>❓ Ask about something you said</h4>
      <div class="btns">${facts.map((f) => btn('ask', `${FACTS[f].emoji} ${FACTS[f].q}`, '', ` data-f="${f}"`)).join('')}</div>
      ${mid ? `<h4>📏 Window size</h4>
      <div class="btns">${Object.keys(WINDOWS).map((w) => btn('window', `${w} (${WINDOWS[w]} tokens)`, `w-${w}`, ` data-w="${w}"`)).join('')}</div>
      <h4>📌 Instructions and summary</h4>
      <div class="btns">${btn('pinToggle', '', 'pin')}${btn('summarise', '📝 Summarise the older messages')}</div>` : ''}
      ${adv ? `<h4>🗄️ Memory drawer</h4>
      <div class="btns">${btn('pick', '🤖 Let the app pick what to save')}${facts.map((f) => btn('save', `📥 Save: ${FACTS[f].label}`, '', ` data-f="${f}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${btn('memToggle', '', 'mem')}${btn('compactToggle', '', 'compact')}</div>
      <div class="btns" style="margin-top:6px" data-v="mems"></div>` : ''}
      <div class="note" data-v="score"></div>
      <table class="stats"><thead><tr><th>On the desk</th><th>Tokens</th></tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.action(b.dataset.a, b.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const steps = (n, then = []) => [...Array(n)].map(() => () => this.next()).concat(then);
    switch (a) {
      case 'next': this.queue = []; this.next(); break;
      case 'fill':
        this.run(steps(SCRIPT.length - this.chat.turn));
        if (this.chat.done) this.ctx.toast('💬 That is the whole chat. Ask about a fact, or start a new chat.');
        break;
      case 'restart': this.queue = []; this.newChat(); break;
      case 'ask': {
        const key = data.f ?? 'name';
        this.queue = [];
        if (!this.told(key) && !this.chat.done && data.label) { this.run(steps(this.turnsUntil(key), [() => this.ask(key)])); break; }
        this.ask(key);
        break;
      }
      case 'forgot':
        this.window = 'medium';
        this.newChat({ quiet: true });
        this.run(steps(SCRIPT.length, [() => this.ask('allergy')]));
        break;
      case 'resendToggle':
        this.resend = !this.resend;
        this.ctx.toast(this.resend ? '📨 The app resends the chat again: every call carries the whole desk.' : '✉️ Resending off: each call carries only the newest message. Ask it something you told it earlier!', this.resend ? 'good' : 'warn');
        break;
      case 'blank':
        // one call without resending: only the newest message goes
        this.run(steps(this.turnsUntil('name') || 0, [() => { this.ask('name', { resend: false }); }]));
        break;
      case 'window':
        if (!this.needs('intermediate', 'The window size')) break;
        this.window = data.w ?? 'large';
        this.deskNow = { ...this.deskNow, room: WINDOWS[this.window], window: this.window };
        this.ctx.toast(`📏 Window: ${this.window}, ${WINDOWS[this.window]} tokens. It takes effect on the next call.`);
        if (data.label) { this.newChat({ quiet: true }); this.run(steps(SCRIPT.length)); }
        break;
      case 'big':
        if (!this.needs('intermediate', 'A big window')) break;
        this.window = 'large';
        this.newChat({ quiet: true });
        this.ctx.toast('📏 A large window (260 tokens). Watch the tokens per call on the board grow, and the price and time with them.');
        this.run(steps(SCRIPT.length));
        break;
      case 'pinToggle':
        if (!this.needs('intermediate', 'Pinning the instructions')) break;
        this.pinned = !this.pinned;
        this.ctx.toast(this.pinned ? '📌 Instructions pinned: they always go first on the desk.' : '📌 Instructions unpinned: they are treated as the oldest message, so they can fall off.', this.pinned ? 'good' : 'warn');
        break;
      case 'unpin':
        if (!this.needs('intermediate', 'Pinning the instructions')) break;
        this.pinned = false;
        this.window = 'medium';
        this.warnedRules = false;
        this.newChat({ quiet: true });
        this.ctx.toast('📌 Instructions unpinned, in a new chat. Watch the yellow card at the start of the desk.', 'warn');
        this.run(steps(5, [() => this.ask('colour')]));
        break;
      case 'summarise': {
        if (!this.needs('intermediate', 'Summarising')) break;
        if (data.label && this.chat.log.length < 10) { this.run(steps(Math.min(5, SCRIPT.length - this.chat.turn), [() => this.action('summarise')])); break; }
        const before = this.deskNow.cards.map((c) => c.id);
        const s = this.chat.summarise(4);
        if (!s) { this.ctx.toast('📝 Nothing to summarise yet: send a few more messages first.', 'warn'); break; }
        this.stats.summaries++;
        this.flyOld(before, 'pad');
        this.deskNow = this.chat.desk(this.deskOpts());
        this.ctx.toast(`📝 ${s.count} older messages became one note of ${s.tokens} tokens. It goes on the desk from the next call.`, 'good');
        break;
      }
      case 'vague':
        if (!this.needs('intermediate', 'Summarising')) break;
        // a fresh chat if this one cannot go on, or its deadline is already in a summary
        if (this.chat.summary || SCRIPT.length - this.chat.turn < this.turnsUntil('deadline') + 2) this.newChat({ quiet: true });
        // two more turns after the deadline, so its message is among the older ones that get summarised
        this.run(steps(this.turnsUntil('deadline') + 2, [
          () => { this.action('summarise'); },
          () => this.ask('deadline'),
        ]));
        break;
      case 'middle':
        if (!this.needs('intermediate', 'Lost in the middle')) break;
        this.window = 'large';
        this.newChat({ quiet: true });
        this.ctx.toast('📏 A large window, a whole chat, then a question about the project deadline, which ends up in the middle of the desk.');
        this.run(steps(SCRIPT.length, [() => this.ask('deadline')]));
        break;
      case 'save': {
        if (!this.needs('advanced', 'The memory drawer')) break;
        const key = data.f ?? 'name';
        if (!this.told(key)) {
          if (data.label) { this.run(steps(this.turnsUntil(key), [() => this.action('save', { f: key })])); break; }
          this.ctx.toast(`📥 It has not been told that yet in this chat (${FACTS[key].label}).`, 'warn');
          break;
        }
        this.saveFacts([key]);
        break;
      }
      case 'pick': {
        if (!this.needs('advanced', 'The memory drawer')) break;
        if (!this.chat.factsIn(this.chat.log).length) {
          this.run(steps(Math.max(1, this.turnsUntil('deadline')), [() => this.action('pick')]));
          break;
        }
        const facts = this.chat.factsIn(this.chat.log);
        const small = this.chat.log.length - facts.length;
        this.saveFacts(facts);
        this.stats.picks++;
        this.ctx.toast(`🤖 The app read the chat and kept ${facts.length} lasting facts; it skipped ${small} messages of small talk and replies.`, 'good');
        break;
      }
      case 'recall':
        if (!this.needs('advanced', 'The memory drawer')) break;
        this.useMemory = true;
        this.run([
          ...(this.memory.some((m) => m.key === 'name') ? [] : steps(this.turnsUntil('name'), [() => this.saveFacts(['name'])])),
          () => { this.newChat(); },
          () => this.ask('name'),
        ]);
        break;
      case 'retrieve':
        if (!this.needs('advanced', 'The memory drawer')) break;
        this.useMemory = true;
        this.run([
          ...(this.memory.some((m) => m.key === 'allergy') ? [] : steps(this.turnsUntil('allergy'), [() => this.saveFacts(['allergy'])])),
          () => { this.newChat(); },
          () => this.ask('allergy'),
          // then a question about something that was never saved: nothing matches, so nothing is fetched
          () => { const miss = ['colour', 'deadline', 'name'].find((k) => !this.memory.some((m) => m.key === k)); if (miss) this.ask(miss); },
        ]);
        break;
      case 'newchat': this.queue = []; this.newChat(); break;
      case 'memToggle':
        if (!this.needs('advanced', 'The memory drawer')) break;
        this.useMemory = !this.useMemory;
        this.ctx.toast(this.useMemory ? '🗄️ Memories are fetched again when a question matches one.' : '🗄️ Memories are not used: the drawer stays shut.');
        break;
      case 'forget': {
        if (!this.needs('advanced', 'Deleting memories')) break;
        const key = data.f ?? this.memory[0]?.key;
        if (!key || !this.chat.forget(key)) { this.ctx.toast('🗄️ The drawer has no such memory.', 'warn'); break; }
        this.stats.deletes++;
        this.ctx.toast(`🗑️ Deleted from the memory drawer: "${FACTS[key].memo}" It cannot come back in any later chat.`, 'good');
        break;
      }
      case 'privacy':
        if (!this.needs('advanced', 'Deleting memories')) break;
        this.useMemory = true;
        this.run([
          ...(this.memory.some((m) => m.key === 'name') ? [] : steps(this.turnsUntil('name'), [() => this.saveFacts(['name'])])),
          () => { this.newChat(); },
          () => this.ask('name'),
          () => this.action('forget', { f: 'name' }),
          () => { this.newChat({ quiet: true }); },
          () => this.ask('name'),
        ]);
        break;
      case 'compactToggle':
        if (!this.needs('advanced', 'Compaction')) break;
        this.compact = !this.compact;
        this.ctx.toast(this.compact ? '🗜️ Compaction on: when the desk is full, older cards are folded into the summary instead of falling off.' : '🗜️ Compaction off: the oldest cards fall off.');
        break;
      case 'compact':
        if (!this.needs('advanced', 'Compaction')) break;
        this.compact = true;
        this.window = 'medium';
        this.newChat({ quiet: true });
        this.ctx.toast('🗜️ Compaction on, in a new chat. Play it through, then ask about the start.');
        // the question is about a fact not in the memory drawer, so the answer has to come from the summary
        this.run(steps(SCRIPT.length, [() => this.ask(['name', 'allergy', 'colour'].find((k) => !this.memory.some((m) => m.key === k)) ?? 'name')]));
        break;
      case 'cache':
        if (!this.needs('advanced', 'Prompt caching')) break;
        this.window = 'medium';
        this.newChat({ quiet: true });
        this.ctx.toast('💾 Watch the green part of each bar: the start of the desk that is the same as last time, and so cached.');
        this.run(steps(SCRIPT.length));
        break;
      default: break;
    }
    this.refreshAll();
  }

  saveFacts(keys) {
    const added = this.chat.remember(keys);
    this.stats.saved = Math.max(this.stats.saved, this.memory.length);
    for (let i = 0; i < added.length; i++) this.fly('memory', this.spot('phone'), this.spot('drawer'), 0.1 * i);
    if (added.length && keys.length === 1) this.ctx.toast(`📥 Saved to the memory drawer: "${FACTS[added[0]].memo}"`, 'good');
    if (!added.length) this.ctx.toast('📥 Already in the memory drawer.');
    this.refreshAll();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const on = (k, v) => set(k, (n) => { n.className = v ? 'on' : ''; });
    const toggle = (k, v, yes, no) => set(k, (n) => { n.textContent = v ? yes : no; n.className = v ? 'on' : ''; });
    toggle('resend', this.resend, '📨 Resend the chat: ON', '✉️ Resend the chat: OFF');
    for (const w of Object.keys(WINDOWS)) on(`w-${w}`, this.window === w);
    toggle('pin', this.pinned, '📌 Instructions pinned: ON', '📌 Instructions pinned: off');
    toggle('mem', this.useMemory, '🗄️ Use memories: ON', '🗄️ Use memories: off');
    toggle('compact', this.compact, '🗜️ Compaction: ON', '🗜️ Compaction: off');
    set('mems', (n) => {
      const s = this.memory.length ? this.memory.map((m) => `<button data-a="forget" data-f="${m.key}">🗑️ Delete: ${esc(FACTS[m.key].label)}</button>`).join('') : '<i>The drawer is empty.</i>';
      if (n.innerHTML !== s) n.innerHTML = s;
    });
    const d = this.deskNow;
    set('score', (n) => {
      const s = `Desk <b>${d.total} / ${d.room}</b> tokens · <b>${d.cards.length}</b> cards · chat turn <b>${this.chat.turn} / ${SCRIPT.length}</b>` +
        ` · fell off <b>${this.binCount}</b>${this.last ? ` · last call <b>${this.last.sent}</b> tokens` : ''}${this.queue.length ? ' · running…' : ''}`;
      if (n.innerHTML !== s) n.innerHTML = s;
    });
    set('table', (n) => {
      const s = d.cards.slice(-12).map((c) => `<tr><td>${KIND_EMOJI[c.kind]} ${esc(c.text.length > 34 ? `${c.text.slice(0, 33)}…` : c.text)}</td><td>${c.tokens}</td></tr>`).join('');
      if (n.innerHTML !== s) n.innerHTML = s;
    });
  }
}
