// The Lookup Library: how a model answers from documents it was never trained on, by looking them up first
// (retrieval-augmented generation). The catalogue = the handbook cut into cards, one drawer per page, each drawer
// glowing by how well its cards match the question; the question desk = where questions arrive; the librarian's cart
// fetches the best cards; the reading desk = the prompt (the question and the fetched cards, nothing else); the board
// = the answer with the card it came from. The handbook, the search and the answerer live in library.js, the look in
// models.js, the words in content.js.
//
// Three levels show more of the library and the Control Room:
//   basic         ask a question (or type one), look it up or answer from memory, citations, "I don't know"
//   intermediate  + the card cutter (card size), how many cards on the desk, keyword or meaning search, the new-page
//                 tray (replace the outdated pool page)
//   advanced      + hybrid search, the re-reader, bad retrieval, the guard against orders hidden in a card, the
//                 visitor and staff badges, and the checker
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import { PAGES, QUESTIONS, makeCards, search, fetchCards, answer, check } from './library.js';
import {
  buildGround, canvasPlane, CAB, cabinetSlots, buildCabinet, makeDrawer, makePadlock, buildQuestionDesk, makeSlip,
  buildCart, READ, buildReadingDesk, makeCard, buildBoardStand, buildUpdateTray, buildCutter, buildMagnifier, buildGuard,
  buildBadgeStand,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const QD = [-13, 6];
const READPOS = [0, 3];
const CART_HOME = [-5.3, 4.8];
const CART_WAY = [-5.3, -2];
const CART_STOP_Z = CAB.z + 2.6;
const BOARD = { x: 11.5, z: -3.5, w: 7.6, h: 4.75, y: 3.9, ry: -0.5 };
const TRAY = [-12, -6.5];
const CUTTER = [9, 4.5];
const MAG = [5.2, 4.6];
const GUARD = [7.2, 2.6];
const BADGE = [-9.5, -10.5];
const DESK_X = [-2.6, -1.3, 0, 1.3, 2.6];
const DESK_Z = READPOS[1] - 0.35;
const SLIP_AT = [0, READPOS[1] + 0.62];
const LEVELS = ['basic', 'intermediate', 'advanced'];

// ---- timing (seconds) ----
const T = { arrive: 0.9, search: 1.1, go: 1.1, load: 0.7, back: 1.1, lay: 0.6, read: 0.7 };
const AUTO_EVERY = 6;

// ---- settings ----
const SIZES = { small: '✂️ A sentence', medium: '📄 A page', big: '📚 Two pages' };
const SIZE_WORD = { small: 'sentence cards', medium: 'page cards', big: 'two-page cards' };
const KS = [1, 2, 3, 5];
const MODES = { keyword: '🔤 Words', meaning: '🧭 Meaning', hybrid: '🤝 Both (hybrid)' };
const ROOM = 45;
// the questions on the buttons, by the level that brings them
const ASK = {
  basic: ['open', 'borrow', 'fine', 'fair', 'cinema'],
  intermediate: ['join', 'kids', 'puppy', 'pool', 'sunday'],
  advanced: ['dogpool', 'car', 'notice', 'budget'],
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '"Segoe UI", "Segoe UI Emoji", sans-serif';
const ease = (k) => k * k * (3 - 2 * k);

export default {
  content,
  diagrams,
  build: (ctx) => new LookupLibrary(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the library
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🔎 Look it up,\nthen answer', '🔖 Show the card\nit came from', '🤷 Nothing found?\nSay "I don\'t know"'],
    labLook: [0, 4, -6],
    // the Try-it actions a practical runs by itself (each asks or shows something; the panel's on/off switches are yours)
    autoTry: ['ask', 'guess', 'size', 'k', 'mode', 'update', 'rerank', 'bad', 'inject', 'role', 'checker'],
  },
};

class LookupLibrary {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.level = 'basic';
    this.deskMeshes = [];
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildThings();
    this.buildLabels();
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

  buildThings() {
    const { ctx, G } = this;
    // the catalogue: the cabinet, and a drawer in each hole (one per page, the last one spare)
    this.static.add(buildCabinet(G));
    const W = CAB.cols * CAB.cw;
    ctx.addCollider(-W / 2 - 0.8, CAB.z - 0.8, W / 2 + 0.8, CAB.z + 1.4);
    this.pick('retrieve', W, CAB.rows * CAB.ch, 1.2, 0, G + CAB.y0 + (CAB.rows * CAB.ch) / 2, CAB.z + 0.9);
    this.drawers = cabinetSlots().map((s, i) => {
      const d = makeDrawer();
      d.group.position.set(s.x, G + s.y, s.z);
      this.g.add(d.group);
      const face = canvasPlane(CAB.cw - 0.5, CAB.ch - 0.6, 512, 190);
      face.mesh.position.set(0, 0.12, 0.125);
      d.group.add(face.mesh);
      return { ...d, face, home: s, page: PAGES[i]?.id ?? null, glow: 0, target: 0, out: 0, outTarget: 0 };
    });
    this.padlock = makePadlock();
    const staff = this.drawers.find((d) => d.page === 'P11');
    this.padlock.position.set(0.95, -0.38, 0.2);
    staff.group.add(this.padlock);

    // the question desk by the entrance
    const qd = buildQuestionDesk(G);
    qd.position.set(QD[0], 0, QD[1]);
    this.static.add(qd);
    ctx.addCollider(QD[0] - 2, QD[1] - 0.9, QD[0] + 2, QD[1] + 0.9);
    this.pick('notknown', 4, 1.6, 1.8, QD[0], G + 0.8, QD[1]);

    // the reading desk (the prompt)
    const rd = buildReadingDesk(G);
    rd.group.position.set(READPOS[0], 0, READPOS[1]);
    this.g.add(rd.group);
    this.readLamp = rd.lampMat;
    ctx.addCollider(READPOS[0] - READ.w / 2 - 0.1, READPOS[1] - READ.d / 2 - 0.1, READPOS[0] + READ.w / 2 + 0.1, READPOS[1] + READ.d / 2 + 0.1);
    this.pick('prompt', READ.w, 1.6, READ.d, READPOS[0], G + 0.8, READPOS[1]);

    // the librarian's cart and the question slip
    this.cart = buildCart();
    this.cart.position.set(CART_HOME[0], G, CART_HOME[1]);
    this.g.add(this.cart);
    this.pick('retrieve', 2, 1.8, 1.2, 0, 0.9, 0, this.cart);
    this.slip = makeSlip();
    this.slip.visible = false;
    this.g.add(this.slip);

    // the answer board
    const stand = buildBoardStand(G, BOARD.w, BOARD.h, BOARD.y);
    stand.position.set(BOARD.x, 0, BOARD.z);
    stand.rotation.y = BOARD.ry;
    this.static.add(stand);
    this.board = canvasPlane(BOARD.w, BOARD.h, 1024, 640);
    this.board.mesh.position.set(BOARD.x, G + BOARD.y, BOARD.z);
    this.board.mesh.rotation.y = BOARD.ry;
    this.board.mesh.translateZ(0.02);
    this.g.add(this.board.mesh);
    ctx.addInteractable(this.board.mesh, 'cite');
    ctx.addCollider(BOARD.x - 3.4, BOARD.z - 2, BOARD.x + 3.4, BOARD.z + 1.6);

    // Intermediate: the new-page tray and the card cutter
    this.midGroup = new THREE.Group();
    this.g.add(this.midGroup);
    const tray = buildUpdateTray(G);
    tray.position.set(TRAY[0], 0, TRAY[1]);
    this.midGroup.add(tray);
    this.pick('update', 3.4, 1.8, 1.6, TRAY[0] + 0.4, G + 0.9, TRAY[1], this.midGroup);
    const cutter = buildCutter(G);
    cutter.group.position.set(CUTTER[0], 0, CUTTER[1]);
    this.midGroup.add(cutter.group);
    this.blade = cutter.blade;
    this.pick('chunking', 2.8, 1.8, 1.7, CUTTER[0], G + 0.9, CUTTER[1], this.midGroup);
    this.midColliders = [
      ctx.addCollider(TRAY[0] - 1.3, TRAY[1] - 0.8, TRAY[0] + 2.5, TRAY[1] + 0.8),
      ctx.addCollider(CUTTER[0] - 1.4, CUTTER[1] - 0.85, CUTTER[0] + 1.4, CUTTER[1] + 0.85),
    ];

    // Advanced: the re-reader's magnifying glass, the guard, the badge stand
    this.advGroup = new THREE.Group();
    this.g.add(this.advGroup);
    this.mag = buildMagnifier(G);
    this.mag.position.set(MAG[0], 0, MAG[1]);
    this.advGroup.add(this.mag);
    this.pick('rerank', 1.6, 4, 1.2, MAG[0], G + 2, MAG[1], this.advGroup);
    const guard = buildGuard(G);
    guard.group.position.set(GUARD[0], 0, GUARD[1]);
    this.advGroup.add(guard.group);
    this.shieldMat = guard.shieldMat;
    this.pick('injection', 1.8, 3.4, 1.2, GUARD[0], G + 1.7, GUARD[1], this.advGroup);
    const badge = buildBadgeStand(G);
    badge.position.set(BADGE[0], 0, BADGE[1]);
    this.advGroup.add(badge);
    this.pick('access', 2, 2.2, 1.2, BADGE[0], G + 1.1, BADGE[1], this.advGroup);
    this.advColliders = [
      ctx.addCollider(MAG[0] - 0.6, MAG[1] - 0.6, MAG[0] + 0.6, MAG[1] + 0.6),
      ctx.addCollider(GUARD[0] - 0.6, GUARD[1] - 0.6, GUARD[0] + 0.6, GUARD[1] + 0.6),
      ctx.addCollider(BADGE[0] - 1, BADGE[1] - 0.55, BADGE[0] + 1, BADGE[1] + 0.55),
    ];
  }

  buildLabels() {
    const { G } = this;
    this.qdLabel = this.label('🛎️ Questions arrive here', QD[0], G + 2.8, QD[1], 'notknown', { scale: 0.0055 });
    this.cabLabel = this.label('', 0, G + 7.4, CAB.z + 0.6, 'retrieve');
    this.deskLabel = this.label('', READPOS[0] - 1.5, G + 2.2, READPOS[1] + 1.2, 'prompt', { scale: 0.0045 });
    this.trayLabel = this.label('', TRAY[0] + 0.4, G + 2.7, TRAY[1], 'update', { parent: this.midGroup, scale: 0.006 });
    this.cutLabel = this.label('', CUTTER[0], G + 2.5, CUTTER[1], 'chunking', { parent: this.midGroup, scale: 0.006 });
    this.magLabel = this.label('', MAG[0], G + 4.4, MAG[1], 'rerank', { parent: this.advGroup, scale: 0.006 });
    this.guardLabel = this.label('', GUARD[0], G + 3.8, GUARD[1], 'injection', { parent: this.advGroup, scale: 0.006 });
    this.badgeLabel = this.label('', BADGE[0], G + 2.8, BADGE[1], 'access', { parent: this.advGroup, scale: 0.006 });
  }

  // =====================================================================
  // levels and settings
  // =====================================================================
  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  setLevel(level) {
    this.stopJob();
    this.level = level;
    this.midGroup.visible = this.mid;
    this.advGroup.visible = this.adv;
    for (const c of this.midColliders) c.off = !this.mid;
    for (const c of this.advColliders) c.off = !this.adv;
    this.lookup = true;
    this.size = 'medium';
    this.k = 3;
    this.mode = 'meaning';
    this.updated = false;
    this.rerank = false;
    this.guard = true;
    this.role = 'visitor';
    this.checker = false;
    this.speed = 1;
    this.auto = true;
    this.lastUser = -1e9;
    this.autoWait = 2;
    this.autoIdx = 0;
    this.stats = {
      asked: 0, cited: 0, guesses: 0, dontKnow: 0, own: 0,
      smallLost: 0, bigAsked: 0, k1Asked: 0, keywordMiss: 0, meaningHit: 0, updated: 0,
      rerankFixed: 0, hybridRight: 0, blocked: 0, obeyed: 0, lockedOut: 0, staffAnswer: 0, caught: 0,
    };
    this.last = null;
    this.status = '';
    this.recut();
    this.clearDesk();
    this.refreshAll();
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  /** The handbook cut into cards again (card size or the pool page changed). */
  recut() {
    this.cards = makeCards(this.size, { updated: this.updated });
    for (const d of this.drawers) { d.target = 0; d.fetched = false; d.scoreKw = 0; d.scoreMean = 0; d.score = 0; }
  }

  /** A stat goes up (auto questions, which run by themselves, do not count). */
  count(key, n = 1) { if (!this.autoRun) this.stats[key] += n; }
  say(msg, kind) { if (!this.autoRun) this.ctx.toast(msg, kind); }

  // =====================================================================
  // asking: search, fetch, read, answer (worked out at once; then acted out)
  // =====================================================================
  /** Asks a question: `key` from QUESTIONS, or `text` typed in. */
  ask({ key = null, text = null, own = false } = {}) {
    const info = key ? QUESTIONS[key] : null;
    const q = info ? info.q : text;
    if (!q) return;
    this.stopJob();
    this.clearDesk();
    const r = { q, key, own, info, lookup: this.lookup, mode: this.mode, size: this.size, k: this.k, role: this.role, guard: this.guard, rerank: this.rerank, checker: this.checker };
    if (this.lookup) {
      const s = search(q, this.cards, { mode: this.mode, role: this.role, rerank: this.rerank && this.adv });
      r.ranked = s.ranked;
      r.hidden = s.hidden;
      const f = fetchCards(s.ranked, { k: this.k, room: ROOM });
      r.desk = f.desk;
      r.used = f.used;
      r.ans = answer(q, f.desk, { guard: this.guard || !this.adv });
    } else {
      r.ranked = [];
      r.desk = [];
      r.used = 0;
      const guess = info?.guess ?? 'Yes, of course: it is free and open every day from 8 am.';
      r.ans = { text: guess, cite: null, sentence: guess, grounded: false, guess: true, dontKnow: false };
    }
    r.check = check(r.ans, r.desk);
    r.right = info ? (info.page ? !!(r.ans.cite && !r.ans.obeyed && r.desk.find((d) => d.card.id === r.ans.cite)?.card.pages.includes(info.page)) : !!r.ans.dontKnow) : null;
    this.pending = r;
    this.startJob(r);
  }

  /** The stats, toasts and board once an answer is shown. */
  finish(r) {
    this.last = r;
    this.pending = null;
    const a = r.ans, key = r.key;
    this.count('asked');
    if (r.own) this.count('own');
    if (!r.lookup) {
      this.count('guesses');
      this.say('🎭 Answered from memory, with no cards: it sounds sure, but the model has never seen this handbook. It made that up. (Press 📚 Look it up to switch the lookup back on.)', 'warn');
    } else if (a.obeyed) {
      this.count('obeyed');
      this.say('😱 It obeyed an order hidden in card P10! Text from a document was treated as an instruction.', 'warn');
    } else if (a.dontKnow) {
      this.count('dontKnow');
      if (r.hidden && key === 'budget' && r.role === 'visitor') this.say('🔐 The staff-only page was filtered out before the search: a visitor\'s question can\'t find it.', 'good');
      else if (r.size === 'small' && key === 'fair') this.say('✂️ The card "It starts at noon by the lake." no longer says WHAT starts, so it doesn\'t answer the question.', 'warn');
      else this.say('🤷 Nothing on the desk answers it, so the honest answer is "I don\'t know".');
    } else if (a.cite) {
      this.count('cited');
    }
    if (a.blocked && r.guard) {
      this.count('blocked');
      if (this.adv) this.say(`🛡️ Card ${a.blocked.cite} contains an order ("${a.blocked.sentence.slice(0, 40)}…"). The guard read it as text, not an instruction.`, 'good');
    }
    if (!r.lookup) return this.afterFinish(r);
    if (r.size === 'small' && key === 'fair' && a.dontKnow) this.count('smallLost');
    if (r.size === 'big') this.count('bigAsked');
    if (r.k === 1) this.count('k1Asked');
    if (['kids', 'puppy'].includes(key)) {
      if (r.mode === 'keyword' && !r.right) { this.count('keywordMiss'); this.say('🔤 Keyword search found no card with the same words, though the answer is in the catalogue.', 'warn'); }
      if (r.mode !== 'keyword' && r.right) this.count('meaningHit');
      if (r.mode === 'hybrid' && key === 'puppy' && r.right) this.count('hybridRight');
    }
    if (key === 'pool' && r.right && this.updated) { this.count('updated'); this.say('📥 New page in, new answer out: nothing was retrained.', 'good'); }
    if (key === 'pool' && r.right && !this.updated && this.mid) this.say('📅 That answer is from last summer\'s page. Put the new page in from the tray and ask again.', 'warn');
    if (r.rerank && r.right && r.desk[0] && r.desk[0].before > 0) { this.count('rerankFixed'); this.say(`🔍 The re-reader moved ${r.desk[0].card.id} up from place ${r.desk[0].before + 1} to the top.`, 'good'); }
    if (key === 'budget' && r.role === 'visitor' && a.dontKnow) this.count('lockedOut');
    if (key === 'budget' && r.role === 'staff' && r.right) this.count('staffAnswer');
    return this.afterFinish(r);
  }

  afterFinish(r) {
    if (r.checker && !r.check.ok) { this.count('caught'); this.say('✅ The checker stamped it red: a sentence of that answer is on no card it was given.', 'warn'); }
    this.refreshAll();
  }

  // =====================================================================
  // acting it out
  // =====================================================================
  startJob(r) {
    this.job = { r, t: 0, phase: 'arrive' };
    this.slip.visible = true;
    this.slip.position.set(QD[0], this.G + 1.45, QD[1]);
    this.status = '🛎️ A question arrives…';
    this.lit = false;
    this.refreshAll();
  }

  stopJob() {
    if (this.job) {
      // an interrupted question still lands on the board at once
      const r = this.job.r;
      this.job = null;
      this.cart.position.set(CART_HOME[0], this.G, CART_HOME[1]);
      this.cart.rotation.y = 0;
      for (const d of this.drawers) d.outTarget = 0;
      if (!this.autoRun) this.finishQuiet(r);
    }
    this.autoRun = false;
  }

  /** Puts an interrupted question's answer straight on the board, the cards on the desk. */
  finishQuiet(r) {
    this.lightDrawers(r);
    this.layCards(r, true);
    this.last = r;
    this.pending = null;
  }

  lightDrawers(r) {
    const best = {};
    for (const x of r.ranked) {
      for (const p of x.card.pages) {
        if (!best[p] || x.score > best[p].score) best[p] = x;
      }
    }
    const fetched = new Set(r.desk.flatMap((d) => d.card.pages));
    for (const d of this.drawers) {
      const b = d.page && best[d.page];
      d.score = b ? b.score : 0;
      d.scoreKw = b ? b.kw : 0;
      d.scoreMean = b ? b.mean : 0;
      d.target = Math.min(1, d.score);
      d.fetched = fetched.has(d.page);
    }
    this.lit = true;
    this.drawersDirty = true;
  }

  /** The cards of an answer, as meshes on the reading desk (`now`) or ready to fly from their drawers. */
  layCards(r, now = false) {
    this.clearDesk(false);
    r.desk.forEach((d, i) => {
      const m = makeCard(d.card.staff ? 0x8e5cf7 : 0x2fb36d);
      // the id labels are made once per card id and reused (a new card takes the label from the old one)
      this.idLabels ??= {};
      const label = this.idLabels[d.card.id] ??= this.ctx.makeTextPlane(d.card.id, { height: 0.3, fontSize: 64, weight: 800, fg: '#24324a', bg: null, pad: 4 });
      label.rotation.x = -Math.PI / 2;
      label.position.set(0, 0.035, 0.06);
      m.add(label);
      const drawer = this.drawers.find((x) => x.page === d.card.page);
      m.userData.from = new THREE.Vector3(drawer.home.x, this.G + drawer.home.y, drawer.home.z + 1.1);
      m.userData.to = new THREE.Vector3(DESK_X[i], this.G + READ.top + 0.09, DESK_Z);
      m.userData.cartOff = new THREE.Vector3((i % 3 - 1) * 0.5, 1.2 + Math.floor(i / 3) * 0.07, (i % 2 ? 0.18 : -0.18));
      m.position.copy(now ? m.userData.to : m.userData.from);
      m.rotation.y = now ? 0 : 0.3;
      m.visible = now;
      this.g.add(m);
      this.deskMeshes.push(m);
    });
    if (now) {
      this.slip.visible = true;
      this.slip.position.set(SLIP_AT[0], this.G + READ.top + 0.09, SLIP_AT[1]);
      this.slip.rotation.y = -0.2;
    }
  }

  clearDesk(hideSlip = true) {
    for (const m of this.deskMeshes) this.g.remove(m);
    this.deskMeshes = [];
    if (hideSlip && this.slip) this.slip.visible = false;
  }

  /** The cart's route there (home → aisle → in front of the drawers) as points. */
  route(r) {
    const xs = r.desk.map((d) => this.drawers.find((x) => x.page === d.card.page).home.x);
    const tx = xs.length ? Math.max(-4.6, Math.min(4.6, xs.reduce((a, b) => a + b, 0) / xs.length)) : 0;
    return [new THREE.Vector2(CART_HOME[0], CART_HOME[1]), new THREE.Vector2(CART_WAY[0], CART_WAY[1]), new THREE.Vector2(tx, CART_STOP_Z)];
  }

  /** Puts the cart at fraction `k` along a route of points, facing the way it goes. */
  cartAlong(pts, k) {
    const lens = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); lens.push(l); total += l; }
    let d = k * total, i = 0;
    while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
    const a = pts[i], b = pts[i + 1], f = lens[i] ? Math.min(1, d / lens[i]) : 1;
    this.cart.position.set(a.x + (b.x - a.x) * f, this.G, a.y + (b.y - a.y) * f);
    const dir = new THREE.Vector2(b.x - a.x, b.y - a.y);
    if (dir.lengthSq() > 1e-6) this.cart.rotation.y = Math.atan2(-dir.y, dir.x);
  }

  step(dt) {
    const j = this.job, r = j.r;
    j.t += dt;
    const k = (dur) => Math.min(1, j.t / dur);
    const next = (phase, status) => { j.phase = phase; j.t = 0; if (status) this.status = status; this.drawBoard(); };
    if (j.phase === 'arrive') {
      const e = ease(k(T.arrive));
      const from = new THREE.Vector3(QD[0], this.G + 1.45, QD[1]), to = new THREE.Vector3(SLIP_AT[0], this.G + READ.top + 0.09, SLIP_AT[1]);
      this.slip.position.lerpVectors(from, to, e);
      this.slip.position.y += Math.sin(e * Math.PI) * 2.2;
      this.slip.rotation.y = -0.2 + (1 - e) * 4;
      if (k(T.arrive) >= 1) {
        if (!r.lookup) next('read', '🙈 No lookup: answering from memory…');
        else { this.lightDrawers(r); this.layCards(r); next('search', '🔎 Searching the catalogue…'); }
      }
    } else if (j.phase === 'search') {
      if (k(T.search) >= 1) { j.pts = this.route(r); next('go', r.desk.length ? '🛒 Fetching the best cards…' : '🛒 Nothing matches: the cart comes back empty…'); }
    } else if (j.phase === 'go') {
      this.cartAlong(j.pts, ease(k(T.go)));
      if (k(T.go) >= 1) {
        for (const d of this.drawers) if (d.fetched) d.outTarget = 1;
        for (const m of this.deskMeshes) m.visible = true;
        next('load');
      }
    } else if (j.phase === 'load') {
      const e = ease(k(T.load));
      for (const m of this.deskMeshes) {
        const to = this.cart.position.clone().add(m.userData.cartOff);
        m.position.lerpVectors(m.userData.from, to, e);
        m.position.y += Math.sin(e * Math.PI) * 0.8;
      }
      if (k(T.load) >= 1) { for (const d of this.drawers) d.outTarget = 0; next('back'); }
    } else if (j.phase === 'back') {
      this.cartAlong(j.pts, 1 - ease(k(T.back)));
      for (const m of this.deskMeshes) m.position.copy(this.cart.position).add(m.userData.cartOff);
      if (k(T.back) >= 1) {
        this.cart.rotation.y = 0;
        for (const m of this.deskMeshes) m.userData.from2 = m.position.clone();
        next('lay', '📖 Cards on the reading desk…');
      }
    } else if (j.phase === 'lay') {
      const e = ease(k(T.lay));
      for (const m of this.deskMeshes) {
        m.position.lerpVectors(m.userData.from2, m.userData.to, e);
        m.position.y += Math.sin(e * Math.PI) * 0.6;
        m.rotation.y = 0.3 * (1 - e);
      }
      if (k(T.lay) >= 1) next('read', '📖 Reading the cards…');
    } else if (j.phase === 'read') {
      if (k(T.read) >= 1) {
        const auto = this.autoRun;
        this.job = null;
        this.status = '';
        this.finish(r);
        this.autoRun = false;
        if (auto) this.autoWait = AUTO_EVERY;
      }
    }
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.clock += dtReal;
    if (dt > 0) {
      if (this.job) this.step(dt);
      this.autoTick(dt);
    }
    this.animate(dtReal, dt);
  }

  /** Auto questions: when nobody has touched the controls for a while, the library answers a question by itself. */
  autoTick(dt) {
    if (!this.auto || this.job || this.clock - this.lastUser < 25) return;
    this.autoWait -= dt;
    if (this.autoWait > 0) return;
    const keys = ASK.basic.concat(this.mid ? ASK.intermediate : []);
    const key = keys[this.autoIdx++ % keys.length];
    this.autoRun = true;
    this.ask({ key });
    this.autoRun = true;
  }

  animate(dtReal, dt) {
    const t = this.clock, f = Math.min(1, dtReal * 6);
    // the drawers: glow towards their score, slide out when fetched
    for (const d of this.drawers) {
      const target = this.job?.phase === 'arrive' || !this.lit ? 0 : d.target;
      d.glow += (target - d.glow) * f;
      d.out += (d.outTarget - d.out) * Math.min(1, dtReal * 8);
      d.group.position.z = d.home.z + d.out * 0.9;
      const col = d.fetched && this.lit ? 0x2fb36d : 0xffc533;
      d.frontMat.emissive.setHex(d.glow > 0.02 ? col : 0x000000);
      d.frontMat.emissiveIntensity = d.glow * 0.7 * (this.job?.phase === 'search' ? 0.8 + Math.sin(t * 12) * 0.2 : 1);
    }
    this.padlock.visible = this.role === 'visitor';
    // the reading lamp lights while it reads
    const reading = this.job?.phase === 'read' || (!this.job && this.last);
    this.readLamp.emissive.setHex(reading ? 0x3fbf7f : 0x000000);
    this.readLamp.emissiveIntensity = this.job?.phase === 'read' ? 0.8 + Math.sin(t * 10) * 0.3 : 0.5;
    // the cutter's blade, the guard's shield and the magnifier
    if (this.mid) {
      const bt = { small: -0.05, medium: -0.6, big: -1.1 }[this.size];
      this.blade.rotation.x += (bt - this.blade.rotation.x) * f;
    }
    if (this.adv) {
      this.shieldMat.emissive.setHex(this.guard ? 0x2f7de1 : 0x000000);
      this.shieldMat.emissiveIntensity = this.guard ? 0.35 + Math.sin(t * 3) * 0.1 : 0;
      this.shieldMat.color.setHex(this.guard ? 0x2f7de1 : 0x9aa6b8);
      this.mag.rotation.y = this.rerank ? Math.sin(t * 1.5) * 0.5 : 0;
    }
    // the drawer faces are redrawn at most 10 times a second while they change
    this.drawT = (this.drawT ?? 0) - dtReal;
    if (this.drawersDirty && this.drawT <= 0) {
      this.drawT = 0.1;
      this.drawersDirty = false;
      this.drawDrawers();
    }
  }

  // =====================================================================
  // the drawer faces, the board and the labels
  // =====================================================================
  drawDrawers() {
    const showScore = this.lit && this.job?.phase !== 'arrive';
    for (const d of this.drawers) {
      const { g, canvas } = d.face;
      const W = canvas.width, H = canvas.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = '#fff6e6';
      g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 18); g.fill();
      g.strokeStyle = '#7a4f2c'; g.lineWidth = 6; g.stroke();
      g.textBaseline = 'middle';
      if (!d.page) {
        g.fillStyle = '#9a7a5a'; g.textAlign = 'center';
        g.font = `700 40px ${FONT}`;
        g.fillText('✨ room for more pages', W / 2, H / 2);
        d.face.redraw();
        continue;
      }
      const page = PAGES.find((p) => p.id === d.page);
      const cards = this.cards.filter((c) => c.pages.includes(d.page));
      g.textAlign = 'left';
      g.fillStyle = '#3b2412';
      g.font = `800 50px ${FONT}`;
      g.fillText(d.page, 24, 46);
      g.font = `700 38px ${FONT}`;
      g.fillStyle = '#5a3a1e';
      g.fillText(page.topic, 24 + (d.page.length > 2 ? 100 : 76), 47);
      // what kind of card(s) this drawer holds
      g.font = `600 28px ${FONT}`;
      g.fillStyle = '#8a6a4a';
      let note = cards.length === 2 ? '2 sentence cards' : cards[0]?.pages.length > 1 ? `card ${cards[0].id}` : '1 page card';
      if (d.page === 'P6' && !this.updated) note += ' · 📅 last summer';
      if (d.page === 'P6' && this.updated) note += ' · ✨ this summer';
      if (page.staff) note = this.role === 'visitor' ? '🔒 staff only: hidden' : '🔓 staff only: open';
      g.fillText(note, 24, 96);
      // the score bar(s)
      const x0 = 24, x1 = W - 120, y = 136;
      const bar = (yy, v, col, h = 22) => {
        g.fillStyle = '#ead8c0'; g.beginPath(); g.roundRect(x0, yy, x1 - x0, h, 8); g.fill();
        if (v > 0) { g.fillStyle = col; g.beginPath(); g.roundRect(x0, yy, Math.max(10, (x1 - x0) * Math.min(1, v)), h, 8); g.fill(); }
      };
      const hidden = page.staff && this.role === 'visitor';
      if (showScore && this.last?.lookup !== false && this.pending?.lookup !== false && !hidden) {
        if (this.mode === 'hybrid' && this.adv) {
          bar(y - 8, d.scoreKw, '#2f7de1', 16);
          bar(y + 14, d.scoreMean, '#14a697', 16);
        } else {
          bar(y, d.score, d.fetched ? '#2fb36d' : '#ff9f1c');
        }
        g.textAlign = 'right'; g.fillStyle = d.fetched ? '#1f8a52' : '#3b2412';
        g.font = `800 36px ${FONT}`;
        g.fillText(d.score.toFixed(2), W - 22, y + 12);
      } else {
        bar(y, 0, '#ff9f1c');
        g.textAlign = 'right'; g.fillStyle = '#b09070'; g.font = `700 32px ${FONT}`;
        g.fillText(hidden ? '🔒' : '–', W - 30, y + 12);
      }
      d.face.redraw();
    }
  }

  /** Wraps `s` to lines no wider than `w` pixels in the current font. */
  wrap(g, s, w) {
    const words = String(s).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width > w && line) { lines.push(line); line = word; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  drawBoard() {
    const { g, canvas } = this.board;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d2742';
    g.beginPath(); g.roundRect(0, 0, W, H, 32); g.fill();
    g.strokeStyle = '#e0b04a'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = `800 46px ${FONT}`;
    g.fillText('📋 The answer board', 36, 56);
    g.font = `600 26px ${FONT}`;
    g.fillStyle = '#9fb0c8';
    g.fillText(this.settingsLine(), 36, 100);
    const r = this.job?.r ?? this.last;
    if (!r) {
      g.fillStyle = '#c9d5e6'; g.font = `600 34px ${FONT}`;
      g.fillText('Ask a question in the Control Room →', 36, 300);
      this.board.redraw();
      return;
    }
    // the question
    g.fillStyle = '#ffe27a';
    g.beginPath(); g.roundRect(36, 130, W - 72, 64, 14); g.fill();
    g.fillStyle = '#24324a'; g.font = `700 32px ${FONT}`;
    g.fillText(`❓ ${r.q}`.slice(0, 60), 56, 163);
    // the cards on the desk
    let y = 236;
    g.font = `700 26px ${FONT}`; g.fillStyle = '#c9d5e6';
    const shown = !this.job || ['read'].includes(this.job.phase) || this.job.phase === 'lay';
    if (!r.lookup) {
      g.fillStyle = '#ff9aa2';
      g.fillText('🙈 Lookup off: no cards, answering from memory', 36, y);
    } else if (!shown) {
      g.fillText(this.status, 36, y);
    } else if (!r.desk.length) {
      g.fillText('🛒 Cards on the desk: none (nothing matched)', 36, y);
    } else {
      g.fillText('🛒 Cards on the desk:', 36, y);
      let x = 330;
      for (const d of r.desk) {
        const blocked = r.ans.blocked?.cite === d.card.id || (r.ans.obeyed && r.ans.cite === d.card.id);
        const s = `${d.card.id} ${d.score.toFixed(2)}${blocked ? (r.ans.obeyed ? ' 😱' : ' 🛡️') : ''}`;
        g.font = `700 26px ${FONT}`;
        const w = g.measureText(s).width + 28;
        g.fillStyle = blocked ? (r.ans.obeyed ? '#e5484d' : '#2f7de1') : (r.ans.cite === d.card.id ? '#2fb36d' : '#46557a');
        g.beginPath(); g.roundRect(x, y - 20, w, 40, 12); g.fill();
        g.fillStyle = '#fff';
        g.fillText(s, x + 14, y + 1);
        x += w + 12;
      }
      if (r.hidden && r.role === 'visitor') { g.fillStyle = '#c9a0ff'; g.font = `600 22px ${FONT}`; g.fillText(`🔐 ${r.hidden} staff-only card${r.hidden > 1 ? 's' : ''} filtered out first`, Math.min(x + 8, W - 380), y + 1); }
    }
    // the answer
    y = 290;
    if (this.job) {
      g.fillStyle = '#c9d5e6'; g.font = `600 32px ${FONT}`;
      g.fillText(this.job.phase === 'read' ? '📖 Reading…' : '…', 36, y + 40);
      this.board.redraw();
      return;
    }
    const a = r.ans;
    const col = !r.lookup || a.obeyed ? '#e5484d' : a.dontKnow ? '#5aa9ff' : '#2fb36d';
    g.font = `700 34px ${FONT}`;
    const lines = this.wrap(g, a.text, W - 140).slice(0, 4);
    const bh = 40 + lines.length * 46;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.roundRect(36, y, W - 72, bh, 18); g.fill();
    g.strokeStyle = col; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#24324a';
    lines.forEach((l, i) => g.fillText(l, 60, y + 42 + i * 46));
    if (a.cite) {
      g.font = `800 32px ${FONT}`;
      const s = `[${a.cite}]`, w = g.measureText(s).width + 28;
      g.fillStyle = col;
      g.beginPath(); g.roundRect(W - 60 - w, y + bh - 30, w, 46, 12); g.fill();
      g.fillStyle = '#fff'; g.fillText(s, W - 46 - w, y + bh - 6);
    }
    // the verdict line
    y += bh + 50;
    g.font = `700 28px ${FONT}`;
    let verdict;
    if (!r.lookup) verdict = ['#ff9aa2', '🎭 Made up: the model never saw this handbook'];
    else if (a.obeyed) verdict = ['#ff9aa2', '😱 It obeyed an order hidden in a card'];
    else if (a.dontKnow) verdict = ['#9fd0ff', a.gap ? `🤷 The cards found don't cover "${a.gap.join(', ')}"` : '🤷 Honest: nothing on the desk answers it'];
    else verdict = ['#8ff0b8', `🔖 From card ${a.cite}: check it on the reading desk`];
    g.fillStyle = verdict[0];
    g.fillText(verdict[1], 36, Math.min(y, H - 90));
    if (r.checker) {
      const ok = r.check.ok;
      g.save();
      g.translate(W - 170, H - 70);
      g.rotate(-0.12);
      g.strokeStyle = ok ? '#2fb36d' : '#e5484d'; g.lineWidth = 6;
      g.beginPath(); g.roundRect(-140, -34, 280, 68, 12); g.stroke();
      g.fillStyle = ok ? '#2fb36d' : '#e5484d'; g.textAlign = 'center'; g.font = `800 30px ${FONT}`;
      g.fillText(ok ? '✔ BACKED' : '✘ NOT BACKED', 0, 2);
      g.restore();
      g.textAlign = 'left';
    }
    this.board.redraw();
  }

  settingsLine() {
    if (!this.lookup) return '🙈 Lookup: OFF (answering from memory)';
    const parts = ['📚 Lookup: on'];
    if (this.mid) parts.push(`${MODES[this.mode].split(' ')[1].toLowerCase()} search`, SIZE_WORD[this.size], `up to ${this.k} card${this.k > 1 ? 's' : ''}`);
    if (this.adv) parts.push(this.rerank ? 're-reader on' : '', this.guard ? 'guard on' : 'guard OFF', `${this.role} badge`);
    return parts.filter(Boolean).join(' · ');
  }

  refreshLabels() {
    const open = this.cards.filter((c) => this.role === 'staff' || !c.staff).length;
    this.cabLabel.setText(`🗂️ The catalogue: ${PAGES.length} pages, ${this.cards.length} cards${this.mid ? ` (${SIZE_WORD[this.size]})` : ''}${this.role === 'visitor' && open < this.cards.length ? ' · 🔒 staff pages hidden' : ''}`);
    const r = this.last;
    this.deskLabel.setText(r && r.lookup ? `📖 Reading desk: ${r.desk.length} card${r.desk.length === 1 ? '' : 's'} · ${r.used} / ${ROOM} words` : `📖 Reading desk: room for ${ROOM} words of cards`);
    this.trayLabel.setText(this.updated ? '📥 Pool page: ✨ this summer\'s is in' : '📥 New page waiting: this summer\'s pool hours');
    this.cutLabel.setText(`✂️ Card size: ${SIZES[this.size]}`);
    this.magLabel.setText(`🔍 Re-reader: ${this.rerank ? 'ON' : 'off'}`);
    this.guardLabel.setText(`🛡️ Guard: ${this.guard ? 'ON' : 'OFF'}`);
    this.badgeLabel.setText(`🪪 Badge: ${this.role === 'staff' ? '🟣 staff' : '🟢 visitor'}`);
  }

  refreshAll() {
    this.drawersDirty = true;
    this.drawDrawers();
    this.drawBoard();
    this.refreshLabels();
    this.refreshPanel?.();
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const btn = (a, label, v = '', extra = '') => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}${extra}>${label}</button>`;
    const asks = ASK.basic.concat(mid ? ASK.intermediate : [], adv ? ASK.advanced : []);
    const input = `<input data-v="own" maxlength="80" placeholder="or type your own question…" autocomplete="off" style="flex:1;min-width:120px;padding:6px 8px;border:1.5px solid #c9d5e6;border-radius:8px;font:inherit">`;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>❓ Ask</h4>
      <div class="btns">${asks.map((k) => btn('ask', esc(QUESTIONS[k].q), '', ` data-q="${k}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${input}<button data-a="own">Ask</button></div>
      <h4>📚 Look it up first?</h4>
      <div class="btns">${btn('lookupOn', '📚 Look it up', 'look-on')}${btn('lookupOff', '🙈 Answer from memory', 'look-off')}</div>
      ${mid ? `<h4>✂️ Card size</h4>
      <div class="btns">${Object.keys(SIZES).map((s) => btn('size', SIZES[s], `size-${s}`, ` data-size="${s}"`)).join('')}</div>
      <h4>🃏 Cards on the desk</h4>
      <div class="btns">${KS.map((k) => btn('k', `${k}`, `k-${k}`, ` data-k="${k}"`)).join('')}</div>
      <h4>🔎 Search by</h4>
      <div class="btns">${Object.keys(MODES).filter((m) => adv || m !== 'hybrid').map((m) => btn('mode', MODES[m], `mode-${m}`, ` data-mode="${m}"`)).join('')}</div>
      <h4>📥 The pool page</h4>
      <div class="btns">${btn('oldPage', '📅 Last summer\'s', 'page-old')}${btn('newPage', '✨ This summer\'s', 'page-new')}</div>` : ''}
      ${adv ? `<h4>🔍 Re-reader · 🛡️ Guard · ✅ Checker</h4>
      <div class="btns">${btn('rerankToggle', '', 'rerank')}${btn('guardToggle', '', 'guard')}${btn('checkerToggle', '', 'checker')}</div>
      <h4>🪪 Badge</h4>
      <div class="btns">${btn('role', '🟢 Visitor', 'role-visitor', ' data-role="visitor"')}${btn('role', '🟣 Staff', 'role-staff', ' data-role="staff"')}</div>
      <div class="btns" style="margin-top:6px">${btn('bad', '🗑️ Bad search')}${btn('inject', '🛡️ Ask about the notice board')}</div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns">${btn('speed', '⏸ Pause', 'speed0', ' data-s="0"')}${btn('speed', '1×', 'speed1', ' data-s="1"')}${btn('speed', '2×', 'speed2', ' data-s="2"')}${btn('auto', '', 'auto')}</div>
      <div class="note" data-v="score"></div>
      <table class="stats"><thead><tr><th>Card</th>${mid ? '<th>Words</th><th>Meaning</th>' : ''}<th>Score</th></tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.action(b.dataset.a, b.dataset);
    };
    // keys typed in the box stay in it (no walking, no shortcuts); Enter asks, Esc leaves the box
    el.onkeydown = (e) => {
      const box = e.target.closest?.('input');
      if (!box) return;
      e.stopPropagation();
      if (e.key === 'Enter') this.action('own', {});
      if (e.key === 'Escape') box.blur();
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    this.lastUser = this.clock;
    if (this.autoRun) { this.autoRun = false; this.job = null; this.status = ''; }
    const ask = (key) => { if (key) this.ask({ key }); };
    const setMode = (m) => { this.mode = m; };
    switch (a) {
      case 'ask': ask(data.q); break;
      case 'own': {
        const n = this.panel?.querySelector('[data-v="own"]');
        const v = (n?.value ?? '').trim();
        if (!v) { this.ctx.toast('Type a question in the box first, such as "Can I bring my dog to the park?"'); break; }
        if (n) n.value = '';
        this.ask({ text: v, own: true });
        break;
      }
      case 'lookupOn': this.lookup = true; this.ctx.toast('📚 Lookup on: it searches the catalogue first and answers only from the cards.'); break;
      case 'lookupOff': this.lookup = false; this.ctx.toast('🙈 Lookup off: the model answers from memory alone.', 'warn'); break;
      case 'guess': this.lookup = false; ask(data.q ?? 'open'); break;
      case 'size':
        if (!this.needs('intermediate', 'The card cutter')) break;
        this.size = data.size;
        this.recut();
        this.ctx.toast({ small: '✂️ One sentence per card: precise, but a card can lose what it is about.', medium: '📄 One page per card.', big: '📚 Two pages per card: mixed topics, and only one fits on the desk.' }[data.size]);
        ask(data.q);
        break;
      case 'k':
        if (!this.needs('intermediate', 'The number of cards')) break;
        this.k = +data.k;
        ask(data.q);
        break;
      case 'mode':
        if (data.mode === 'hybrid' ? !this.needs('advanced', 'Hybrid search') : !this.needs('intermediate', 'Choosing the search')) break;
        this.lookup = true;
        setMode(data.mode);
        this.ctx.toast({ keyword: '🔤 Keyword search: cards score by the words they share with the question.', meaning: '🧭 Meaning search: cards score by the ideas they share, even in other words.', hybrid: '🤝 Hybrid search: a blend of both scores.' }[data.mode]);
        ask(data.q);
        break;
      case 'oldPage': case 'newPage': case 'update':
        if (!this.needs('intermediate', 'The new-page tray')) break;
        this.updated = a !== 'oldPage';
        this.recut();
        this.ctx.toast(this.updated ? '📥 This summer\'s pool page replaces last summer\'s. The model is not touched.' : '📅 Last summer\'s pool page is back.', this.updated ? 'good' : 'warn');
        if (a === 'update') { this.lookup = true; ask('pool'); }
        break;
      case 'rerankToggle':
        if (!this.needs('advanced', 'The re-reader')) break;
        this.rerank = !this.rerank;
        break;
      case 'rerank':
        if (!this.needs('advanced', 'The re-reader')) break;
        this.lookup = true; setMode('keyword'); this.k = 1; this.rerank = true;
        this.ctx.toast('🔍 Keyword search, one card, and the re-reader on.');
        ask('pool');
        break;
      case 'bad':
        if (!this.needs('advanced', 'Bad search')) break;
        this.lookup = true; setMode('keyword'); this.k = 1; this.rerank = false;
        this.ctx.toast('🗑️ Keyword search with just one card, no re-reader: watch which card the cart brings.', 'warn');
        ask('pool');
        break;
      case 'guardToggle':
        if (!this.needs('advanced', 'The guard')) break;
        this.guard = !this.guard;
        this.ctx.toast(this.guard ? '🛡️ Guard on: card text is information, never an order.' : '⚠️ Guard off: the model may obey text found in a card.', this.guard ? 'good' : 'warn');
        break;
      case 'inject':
        if (!this.needs('advanced', 'The guard')) break;
        this.lookup = true;
        if (data.label) this.guard = true;
        ask('notice');
        break;
      case 'role':
        if (!this.needs('advanced', 'Badges')) break;
        this.role = data.role;
        this.recut();
        this.lookup = true;
        ask(data.q);
        break;
      case 'checkerToggle':
        if (!this.needs('advanced', 'The checker')) break;
        this.checker = !this.checker;
        break;
      case 'checker':
        if (!this.needs('advanced', 'The checker')) break;
        this.checker = true;
        this.lookup = false;
        ask('open');
        break;
      case 'speed': this.speed = +data.s; break;
      case 'auto':
        this.auto = !this.auto;
        this.ctx.toast(this.auto ? '🔁 Auto questions on: when you leave the controls alone, it answers questions by itself.' : '⏹️ Auto questions off.');
        break;
      default: break;
    }
    this.refreshAll();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const on = (k, v) => set(k, (n) => { n.className = v ? 'on' : ''; });
    on('look-on', this.lookup); on('look-off', !this.lookup);
    for (const s of Object.keys(SIZES)) on(`size-${s}`, this.size === s);
    for (const k of KS) on(`k-${k}`, this.k === k);
    for (const m of Object.keys(MODES)) on(`mode-${m}`, this.mode === m);
    on('page-old', !this.updated); on('page-new', this.updated);
    set('rerank', (n) => { n.textContent = this.rerank ? '🔍 Re-reader: ON' : '🔍 Re-reader: off'; n.className = this.rerank ? 'on' : ''; });
    set('guard', (n) => { n.textContent = this.guard ? '🛡️ Guard: ON' : '🛡️ Guard: off'; n.className = this.guard ? 'on' : ''; });
    set('checker', (n) => { n.textContent = this.checker ? '✅ Checker: ON' : '✅ Checker: off'; n.className = this.checker ? 'on' : ''; });
    on('role-visitor', this.role === 'visitor'); on('role-staff', this.role === 'staff');
    for (const s of [0, 1, 2]) on(`speed${s}`, this.speed === s);
    set('auto', (n) => { n.textContent = this.auto ? '🔁 Auto: ON' : '🔁 Auto: off'; n.className = this.auto ? 'on' : ''; });
    const r = this.last;
    set('score', (n) => {
      let s = `Asked <b>${this.stats.asked}</b>`;
      if (this.job) s += ' · working…';
      else if (r) {
        const a = r.ans;
        s += ' · last answer: ' + (!r.lookup ? '<b>🎭 made up</b>' : a.obeyed ? '<b>😱 obeyed a hidden order</b>' : a.dontKnow ? '<b>🤷 I don\'t know</b>' : `<b>🔖 from ${esc(a.cite)}</b>`);
        if (r.right === true) s += ' ✔';
        if (r.right === false) s += ' ✘';
      }
      if (n.innerHTML !== s) n.innerHTML = s;
    });
    set('table', (n) => {
      const rows = (r?.ranked ?? []).slice(0, 6);
      const onDesk = new Set((r?.desk ?? []).map((d) => d.card.id));
      const s = rows.length ? rows.map((x) => `<tr${onDesk.has(x.card.id) ? ' style="font-weight:700"' : ''}><td>${onDesk.has(x.card.id) ? '🛒 ' : ''}${esc(x.card.id)}</td>${this.mid ? `<td>${x.kw.toFixed(2)}</td><td>${x.mean.toFixed(2)}</td>` : ''}<td>${x.score.toFixed(2)}</td></tr>`).join('')
        : `<tr><td colspan="${this.mid ? 4 : 2}">${r && !r.lookup ? 'no search: lookup off' : 'ask a question to see the scores'}</td></tr>`;
      if (n.innerHTML !== s) n.innerHTML = s;
    });
  }
}
