// The Temporal district: Mission Control, with a live, simplified Temporal running inside it.
// The board = the Temporal Service's view of each workflow: a row of step squares per mission (workflow execution),
// a game piece for where it is, and a scroll behind it for its event history. The job chute = a task queue, the
// stations = workers, the kiosk = a client that starts workflows, the archive = the Temporal Service's store.
// The look lives in models.js, the words in content.js.
//
// Three levels show more of Mission Control and the Control Room:
//   basic         missions (flight, hotel, charge, 3-day timer, email), workers, crashes and replay
//   intermediate  + a signal step, flaky card and retry policy, heartbeats, idempotency key, queries, updates,
//                 starting a workflow id twice
//   advanced      + card declined with saga compensations, deploying v2 (with or without a patch), a child workflow
//                 for Notify, subscription mode with continue-as-new
//
// What is simplified (and said so on the cards where it matters):
//   - one "decided" chip stands for a workflow task's three events (Scheduled, Started, Completed), and one
//     "done" chip for an activity's Started and Completed events; retry attempts add no chips, as in Temporal
//   - times are squeezed: 3 days = 6 s, start-to-close = 5 s, heartbeat timeout = 2 s, a crashed workflow task is
//     given back after 2 s (Temporal's default workflow task timeout is 10 s); retry gaps are real (1 s, 2 s, 4 s…)
//   - one queue holds both kinds of task (Temporal keeps workflow and activity tasks apart), each worker does one
//     task at a time, and a worker keeps the missions it ran in its cache (a simple sticky queue)
//   - a child workflow's own workflow tasks are not drawn; only its activities go through the chute
//   - an update runs at once if any worker is up (in Temporal a worker runs the handler)
//   - removing a worker is a graceful shutdown: it finishes its task first; crashing one loses the task
//   - the board has three rows, so at most three missions are on it at once (Temporal has no such limit)
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  buildGround, buildBoard, makeTile, makePawn, buildScroll, SCROLL_CHIPS, buildChute, makeToken, buildWorker,
  buildKiosk, buildArchive, makeHourglass, makeMailbox,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const LANE_Z = [-9, -3.5, 2];
const MAXSTEPS = 7;
const STEP_X = (i) => -10.5 + i * 3.1;
const START_X = -14.4;
const BOARD_X0 = -16, BOARD_X1 = 10.2;
const SCROLL_DZ = -2.05, SCROLL_W = 24, SCROLL_H = 1.5, SCROLL_X = -3;
const CHUTE_X = 14.5, CHUTE_Z0 = -12, CHUTE_Z1 = 4, QSLOT = 1.2, QMAX = 13;
const WORKER_X = 21.5, WORKER_Z = [-10, -4, 2];
const KIOSK = [-23, -3.5], ARCHIVE = [-3, -19.5];

// ---- timing (seconds of simulated time) ----
const TIMER_SECS = 6;          // "3 days"
const START_TO_CLOSE = 5;      // a lost attempt is noticed after this…
const HEARTBEAT = 2;           // …or after this with heartbeats on
const WFT_TIMEOUT = 2;         // a workflow task lost in a crash is given back after this
const WFT_TIME = 0.5;
const NDE_RETRY = 3;
const AUTO_EVERY = 8;
const CAN_AT = 30;             // chips on a scroll before a subscription continues as new
const CHARGED_AT = 0.6;        // how far into "Charge card" the money actually moves

const STEPS = {
  flight: { key: 'flight', kind: 'act', icon: '✈️', name: 'Book flight', fn: 'book_flight', comp: 'cancel_flight', dur: 1.6 },
  hotel: { key: 'hotel', kind: 'act', icon: '🏨', name: 'Book hotel', fn: 'book_hotel', comp: 'cancel_hotel', dur: 1.6 },
  insurance: { key: 'insurance', kind: 'act', icon: '🛡️', name: 'Insurance', fn: 'buy_insurance', comp: 'cancel_insurance', dur: 1.4 },
  charge: { key: 'charge', kind: 'act', icon: '💳', name: 'Charge card', fn: 'charge_card', dur: 2.2 },
  approve: { key: 'approve', kind: 'signal', icon: '📬', name: 'Wait: approve' },
  timer: { key: 'timer', kind: 'timer', icon: '⏳', name: 'Wait 3 days' },
  email: { key: 'email', kind: 'act', icon: '📧', name: 'Send email', fn: 'send_email', dur: 1.4 },
  notify: { key: 'notify', kind: 'child', icon: '👶', name: 'Notify (child)' },
};
const CHILD_STEPS = [{ fn: 'send_email', icon: '📧', dur: 1.2 }, { fn: 'send_sms', icon: '📱', dur: 1.2 }];

const COL = { wft: 0x2f7de1, act: 0xff9f1c, comp: 0x8e5cf7, child: 0x14a697, ok: 0x2fb36d };
const TILE = { todo: 0xcfd6df, run: 0xffc83d, done: 0x2fb36d, fail: 0xe5484d, undo: 0x9b6cf7, wait: 0x4f9cf0 };
const CHIP = { start: '#2f7de1', wft: '#6b7a90', sched: '#ff9f1c', done: '#2fb36d', fail: '#e5484d', timer: '#4f9cf0',
  signal: '#14a697', update: '#8e5cf7', marker: '#b8860b', child: '#14a697', undo: '#9b6cf7', end: '#24324a' };
const MISSION_COLORS = [0xff4f8b, 0x2f7de1, 0xff9f1c, 0x8e5cf7, 0x14a697, 0xe5484d];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export default {
  content,
  diagrams,
  build: (ctx) => new TemporalDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into Mission Control
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['📜 Every step is written down\n(the event history)', '🛠️ Side effects go in activities\n(workflow code only decides)', '🔁 Activities retry by default\n(workflows do not)'],
    labLook: [-2, 1, -4],
    // the Try-it actions a practical runs by itself (they only add or ask; the switches and crashes are left to you)
    autoTry: ['start', 'burst', 'work+', 'signal', 'query', 'update', 'dup'],
  },
};

class TemporalDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.missions = [];
    this.queue = [];
    this.tasks = new Set();
    this.sparks = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildBoard();
    this.buildChute();
    this.buildWorkers();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0075, far: 30, ...opt });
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
    const s = this.static;
    s.add(buildGround(G));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    s.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 90;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 9]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      s.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    // the archive: the Temporal Service, which keeps every history
    const arch = buildArchive(G);
    arch.position.set(ARCHIVE[0], 0, ARCHIVE[1]);
    s.add(arch);
    this.pick(this.g, 'overview', 16, 7, 5, ARCHIVE[0], G + 3.5, ARCHIVE[1]);
    ctx.addCollider(ARCHIVE[0] - 8, ARCHIVE[1] - 2.5, ARCHIVE[0] + 8, ARCHIVE[1] + 2.5);
    this.label('🏛️ Temporal Service\nkeeps every mission\'s history', ARCHIVE[0], G + 8.2, ARCHIVE[1] + 1, 'overview', { scale: 0.0095, far: 60 });
    // the kiosk: a client that starts workflows
    const kiosk = buildKiosk(G);
    kiosk.position.set(KIOSK[0], 0, KIOSK[1]);
    s.add(kiosk);
    this.pick(this.g, 'workflowid', 2.4, 3, 2.4, KIOSK[0], G + 1.5, KIOSK[1]);
    ctx.addCollider(KIOSK[0] - 1.5, KIOSK[1] - 1.5, KIOSK[0] + 1.5, KIOSK[1] + 1.5);
    this.kioskLabel = this.label('', KIOSK[0], G + 4.1, KIOSK[1], 'workflowid', { scale: 0.0078 });
    this.kioskPos = new THREE.Vector3(KIOSK[0], G + 2.2, KIOSK[1] + 0.8);
  }

  buildBoard() {
    const { g, ctx, G } = this;
    this.static.add(buildBoard(G, LANE_Z, BOARD_X0, BOARD_X1));
    const zMin = LANE_Z[0] - 2.9, zMax = LANE_Z[2] + 1.9;
    ctx.addCollider(BOARD_X0, zMin, BOARD_X1, zMax);
    this.label('🎯 Mission board · one row per workflow', -3, G + 3.6, zMax + 0.2, 'workflow', { scale: 0.0085, far: 40 });
    this.lanes = LANE_Z.map((z, li) => {
      const tiles = [], tileLabels = [];
      for (let i = 0; i < MAXSTEPS; i++) {
        const t = makeTile();
        t.position.set(STEP_X(i), G + 0.45, z);
        g.add(t);
        ctx.addInteractable(t, 'activity');
        tiles.push(t);
        const l = this.label('', STEP_X(i), G + 1.0, z + 0.95, null, { scale: 0.0052, far: 16, near: 4 });
        tileLabels.push(l);
      }
      const pawn = makePawn(MISSION_COLORS[li]);
      pawn.position.set(START_X, G + 0.45, z);
      g.add(pawn);
      ctx.addInteractable(pawn, 'workflow');
      const pawnLabel = this.label('', START_X, G + 2.5, z, 'workflow', { scale: 0.0062, far: 24 });
      const scroll = buildScroll(SCROLL_W, SCROLL_H);
      scroll.position.set(SCROLL_X, G + 1.25, z + SCROLL_DZ);
      scroll.rotation.x = -0.35;
      g.add(scroll);
      ctx.addInteractable(scroll.children[0], 'history');
      const hourglass = makeHourglass();
      hourglass.scale.setScalar(0.7);
      g.add(hourglass);
      ctx.addInteractable(hourglass, 'timer');
      const mailbox = makeMailbox();
      g.add(mailbox);
      ctx.addInteractable(mailbox, 'signal');
      return { i: li, z, tiles, tileLabels, pawn, pawnLabel, scroll, hourglass, mailbox, mission: null, drawn: -1 };
    });
  }

  buildChute() {
    const { ctx, G } = this;
    const c = buildChute(G, CHUTE_X, CHUTE_Z0, CHUTE_Z1);
    this.static.add(c.group);
    this.chuteBelt = c.belt;
    ctx.addCollider(CHUTE_X - 0.9, CHUTE_Z0, CHUTE_X + 0.9, CHUTE_Z1);
    this.pick(this.g, 'taskqueue', 2, 1.5, CHUTE_Z1 - CHUTE_Z0, CHUTE_X, G + 0.8, (CHUTE_Z0 + CHUTE_Z1) / 2);
    this.queueLabel = this.label('', CHUTE_X, G + 4.1, CHUTE_Z0 + 0.4, 'taskqueue', { scale: 0.0078 });
  }

  buildWorkers() {
    const { g, ctx, G } = this;
    this.workers = WORKER_Z.map((z, i) => {
      const m = buildWorker(G);
      m.group.position.set(WORKER_X, 0, z);
      g.add(m.group);
      this.pick(m.group, 'worker', 4.2, 3.6, 4.4, 0, G + 1.8, 0);
      const label = this.label('', WORKER_X, G + 5, z, 'worker', { scale: 0.0068, far: 30 });
      const collider = ctx.addCollider(WORKER_X - 2.1, z - 2.2, WORKER_X + 2.1, z + 2.2);
      return { i, z, ...m, label, collider, up: true, task: null, cache: new Set(), leaving: false,
        deskPos: m.desk.clone().add(new THREE.Vector3(WORKER_X, 0, z)) };
    });
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches Mission Control to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Clears the board and puts every setting back to its starting value for the level. */
  reset() {
    for (const t of this.tasks) this.g.remove(t.token);
    for (const s of this.sparks) this.g.remove(s.mesh);
    this.tasks.clear();
    this.queue = [];
    this.sparks = [];
    this.missions = [];
    for (const lane of this.lanes) { lane.mission = null; lane.drawn = -1; lane.pawn.position.set(START_X, this.G + 0.45, lane.z); }
    this.speed = 1;
    this.activeWorkers = 2;
    this.auto = true;
    this.autoT = AUTO_EVERY - 1;
    this.nextId = 1;
    this.runs = {};
    this.lastId = null;
    this.flaky = false;
    this.maxAttempts = 0;          // 0 = unlimited, as in Temporal's default retry policy
    this.hb = false;
    this.idem = false;
    this.autoOk = this.adv;
    this.declined = false;
    this.saga = true;
    this.code = 'v1';
    this.loop = false;
    this.starved = null;
    this.warned = {};
    for (const w of this.workers) Object.assign(w, { up: true, task: null, leaving: false, cache: new Set() });
    this.stats = {
      started: 0, completed: 0, workers: 2, crashes: 0, replays: 0, resumedAfterCrash: 0, timersFired: 0, waitedForWorker: 0,
      retriedOk: 0, gaveUp: 0, signals: 0, queries: 0, updates: 0, dupRefused: 0, idemSaved: 0, doubleCharges: 0,
      heartbeatCatch: 0, timeouts: 0, compensated: 0, nondeterminism: 0, patchedReplay: 0, childDone: 0, continuedAsNew: 0,
    };
    this.refreshWorkers();
    this.refreshLanes();
  }

  // =====================================================================
  // the simulation: missions (workflow executions)
  // =====================================================================
  stepsOf(m) {
    const S = STEPS;
    if (m.level === 'basic') return [S.flight, S.hotel, S.charge, S.timer, S.email];
    if (m.level === 'intermediate') return [S.flight, S.hotel, S.charge, S.approve, S.timer, S.email];
    const ins = m.pathV2 ?? (this.code !== 'v1');
    return [S.flight, S.hotel, ...(ins ? [S.insurance] : []), S.charge, S.approve, S.timer, S.notify];
  }

  chip(m, icon, text, color) {
    m.hist.push({ icon, text, color });
    m.histVer++;
  }

  freeLane() {
    const empty = this.lanes.find((l) => !l.mission);
    if (empty) return empty;
    const closed = this.lanes.filter((l) => l.mission.status !== 'running').sort((a, b) => a.mission.closedAt - b.mission.closedAt);
    return closed[0] ?? null;
  }

  running(id) { return this.missions.find((m) => m.id === id && m.status === 'running'); }

  startMission(id = `trip-${this.nextId}`, quiet = false) {
    if (this.running(id)) {
      this.stats.dupRefused++;
      this.ctx.toast(`✋ WorkflowAlreadyStartedError: "${id}" is still running, so a second one is refused. A double-click cannot book the same trip twice.`, 'warn');
      return null;
    }
    const lane = this.freeLane();
    if (!lane) {
      if (!quiet) this.ctx.toast('🎯 All three rows are busy. (Temporal itself has no such limit; this board has three rows.)', 'warn');
      return null;
    }
    if (id === `trip-${this.nextId}`) this.nextId++;
    this.runs[id] = (this.runs[id] ?? 0) + 1;
    if (lane.mission) this.missions.splice(this.missions.indexOf(lane.mission), 1);
    const m = {
      id, run: this.runs[id], lane, level: this.level, idx: 0, phase: 'wft', status: 'running', hist: [], histVer: 0,
      approved: false, guests: 1, pathV2: null, charges: 0, failedIdx: -1, failure: false, comps: null, undone: new Set(),
      child: null, timerEnd: 0, waitSince: 0, stuck: false, resumeFlag: false, ndeCounted: false, patchCounted: false,
      closedAt: 0, sweep: null, loops: 0,
    };
    lane.mission = m;
    lane.drawn = -1;
    lane.pawn.position.copy(this.kioskPos);
    this.missions.push(m);
    this.lastId = id;
    this.stats.started++;
    this.chip(m, '▶', m.run > 1 ? `run ${m.run}` : 'started', CHIP.start);
    this.enqueue({ type: 'wft', m });
    if (m.run > 1 && !quiet) this.ctx.toast(`🆔 "${id}" had finished, so the default id reuse policy allows a new run (run ${m.run}, a new run id).`);
    return m;
  }

  enqueue(t) {
    t.state = 'queued';
    t.attempt ??= 1;
    t.token ??= makeToken(t.type === 'wft' ? COL.wft : COL[t.kind]);
    if (!t.token.parent) {
      t.token.position.copy(this.tilePos(t.m.lane, t.m.idx).add(new THREE.Vector3(0, 0.6, 0)));
      this.g.add(t.token);
    }
    this.tasks.add(t);
    this.queue.push(t);
    if (t.type === 'wft') t.m.phase = 'wft';
  }

  dropTask(t) {
    this.g.remove(t.token);
    this.tasks.delete(t);
    const qi = this.queue.indexOf(t);
    if (qi >= 0) this.queue.splice(qi, 1);
  }

  tilePos(lane, i) {
    const x = i < 0 ? START_X : STEP_X(Math.min(i, MAXSTEPS - 1));
    return new THREE.Vector3(x, this.G + 0.56, lane.z);
  }

  /**
   * A workflow task has run the workflow code: it decides the next command from where the history says it is.
   * Signals already received let a wait pass straight away; failures start compensations (saga) or fail the run.
   */
  decide(m) {
    this.chip(m, '🧠', 'decided', CHIP.wft);
    if (m.failure) return this.decideFailure(m);
    for (let guard = 0; guard < 12; guard++) {
      const steps = this.stepsOf(m);
      // advanced: the code point where v2 adds "insurance" after the hotel; patched() records a marker
      if (m.level === 'advanced' && m.pathV2 === null && m.idx === 2) {
        m.pathV2 = this.code !== 'v1';
        if (this.code === 'v2p') this.chip(m, '🔖', 'patch', CHIP.marker);
        continue;
      }
      if (m.idx >= steps.length) return this.finish(m);
      const s = steps[m.idx];
      if (s.kind === 'act') {
        this.chip(m, '📋', s.key, CHIP.sched);
        m.phase = 'act';
        return this.enqueue({ type: 'act', kind: 'act', m, step: s, fn: s.fn, dur: s.dur });
      }
      if (s.kind === 'timer') {
        this.chip(m, '⏳', m.loops ? '30 days' : '3 days', CHIP.timer);
        m.phase = 'timer';
        m.timerEnd = this.time + TIMER_SECS;
        return;
      }
      if (s.kind === 'signal') {
        if (m.approved) { m.idx++; continue; }
        m.phase = 'wait';
        m.waitSince = this.time;
        return;
      }
      if (s.kind === 'child') {
        this.chip(m, '👶', 'child', CHIP.child);
        m.phase = 'child';
        m.child = { id: `notify-${m.id}`, i: 0, events: 2 };
        return this.enqueue({ type: 'act', kind: 'child', m, fn: CHILD_STEPS[0].fn, dur: CHILD_STEPS[0].dur });
      }
    }
  }

  decideFailure(m) {
    const steps = this.stepsOf(m);
    if (m.level === 'advanced' && this.saga) {
      if (!m.comps) {
        m.comps = steps.slice(0, m.failedIdx).filter((s) => s.comp && !m.undone.has(s.key)).reverse();
        if (m.comps.length) this.ctx.toast(`↩️ ${m.id}: the card was refused, so the saga undoes the earlier steps in reverse: ${m.comps.map((s) => s.comp).join(', ')}.`, 'warn');
      }
      const next = m.comps.find((s) => !m.undone.has(s.key));
      if (next) {
        m.phase = 'comp';
        return this.enqueue({ type: 'act', kind: 'comp', m, step: next, fn: next.comp, dur: 1.2 });
      }
      if (m.comps.length) this.stats.compensated++;
    } else if (steps.slice(0, m.failedIdx).some((s) => s.comp)) {
      this.warnOnce('nosaga', `💥 ${m.id} failed, but its flight and hotel are still booked: nothing undid them.${this.adv ? ' Turn the saga on.' : ' Advanced shows sagas.'}`, 'bad');
    }
    this.close(m, 'failed');
  }

  finish(m) {
    if (m.level === 'advanced' && this.loop) {
      const steps = this.stepsOf(m);
      const loopAt = steps.indexOf(STEPS.timer);
      if (m.hist.length >= CAN_AT) {
        // continue-as-new: this run closes, a new run with the same id starts with the state passed in
        this.chip(m, '↪', 'continued', CHIP.end);
        this.stats.continuedAsNew++;
        this.runs[m.id]++;
        this.ctx.toast(`↪️ ${m.id}: the history reached ${m.hist.length} events, so it continued as new: same workflow id, run ${this.runs[m.id]}, an empty history.`, 'good');
        m.run = this.runs[m.id];
        m.hist = [];
        this.chip(m, '▶', `run ${m.run}`, CHIP.start);
        m.idx = loopAt;
        m.loops++;
        return this.enqueue({ type: 'wft', m });
      }
      m.idx = loopAt;
      m.loops++;
      m.child = null;
      return this.decideLoop(m);
    }
    this.close(m, 'completed');
  }

  decideLoop(m) {
    this.chip(m, '⏳', '30 days', CHIP.timer);
    m.phase = 'timer';
    m.timerEnd = this.time + TIMER_SECS;
  }

  close(m, status) {
    m.status = status;
    m.phase = 'closed';
    m.closedAt = this.time;
    if (status === 'completed') { this.chip(m, '🏁', 'completed', CHIP.done); this.stats.completed++; }
    else this.chip(m, '💥', 'failed', CHIP.fail);
    for (const w of this.workers) w.cache.delete(m);
  }

  nde(m) {
    if (m.level !== 'advanced' || m.pathV2 === null) return false;
    if (this.code === 'v1') return m.pathV2;
    if (this.code === 'v2') return !m.pathV2;
    return false;
  }

  // =====================================================================
  // the simulation: workers taking tasks
  // =====================================================================
  upWorkers() { return this.workers.filter((w, i) => i < this.activeWorkers && w.up); }
  /** Workers that still run tasks: the ones up, plus a removed one finishing its last task. */
  busyOrUp() { return this.workers.filter((w, i) => (i < this.activeWorkers || w.leaving) && w.up); }

  take(w, t) {
    this.queue.splice(this.queue.indexOf(t), 1);
    w.task = t;
    t.worker = w;
    t.state = 'flying';
    t.t = 0;
    if (this.starved !== null && this.time - this.starved >= 3) {
      this.stats.waitedForWorker++;
      this.ctx.toast('👷 A worker is back: the tasks that waited in the queue are picked up. Nothing was lost.', 'good');
    }
    this.starved = null;
  }

  begin(w, t) {
    t.state = 'running';
    t.t = 0;
    const m = t.m;
    if (t.type === 'wft') {
      t.replay = !w.cache.has(m);
      const done = Math.max(0, m.idx);
      t.dur = WFT_TIME + (t.replay ? 0.4 + 0.12 * done : 0);
      if (t.replay && m.hist.length > 2) {
        this.stats.replays++;
        m.sweep = { t: 0, dur: t.dur, to: m.idx };
      }
      t.fails = t.replay && this.nde(m);
    } else {
      const charge = t.fn === 'charge_card';
      t.nonRetry = charge && t.kind === 'act' && this.declined;
      t.willFail = t.nonRetry || (charge && t.kind === 'act' && this.flaky && t.attempt <= 3);
      t.charged = false;
    }
  }

  /** A task finished on a worker. */
  complete(w, t) {
    w.task = null;
    this.dropTask(t);
    const m = t.m;
    if (m.status !== 'running') return;
    this.spark(w.deskPos, this.tilePos(m.lane, m.idx), t.type === 'wft' ? COL.wft : (t.willFail ? 0xe5484d : COL.ok));
    if (t.type === 'wft') {
      if (t.fails) {
        // the replayed code asked for a different command than the history holds
        m.stuck = true;
        if (!m.ndeCounted) {
          m.ndeCounted = true;
          this.stats.nondeterminism++;
          this.ctx.toast(`⚠️ ${m.id}: NondeterminismError on replay: the new code schedules ${m.pathV2 ? 'Charge card' : 'Insurance'} where the history has ${m.pathV2 ? 'Insurance' : 'Charge card'}. Its workflow task keeps failing until the code is fixed.`, 'bad');
        }
        m.phase = 'stuck';
        m.retryAt = this.time + NDE_RETRY;
        return;
      }
      for (const o of this.workers) o.cache.delete(m);
      w.cache.add(m);
      if (m.stuck) { m.stuck = false; this.ctx.toast(`✅ ${m.id} replays cleanly with the new code and carries on.`, 'good'); }
      if (t.replay && this.code === 'v2p' && m.pathV2 === false && !m.patchCounted) {
        m.patchCounted = true;
        this.stats.patchedReplay++;
        this.ctx.toast(`🔖 ${m.id} started before the change: on replay workflow.patched() returns False, so it keeps the old path (no insurance).`, 'good');
      }
      if (m.resumeFlag && t.replay) {
        m.resumeFlag = false;
        this.stats.resumedAfterCrash++;
        this.ctx.toast(`🔁 Worker ${w.i + 1} replayed ${m.id}'s history: completed steps were not run again, and the mission carries on from the same step.`, 'good');
      }
      return this.decide(m);
    }
    // an activity, a compensation or a child's activity
    if (t.willFail) return this.failAttempt(t, t.nonRetry ? 'declined (non-retryable)' : 'error');
    if (t.attempt >= 3 && t.kind === 'act') {
      this.stats.retriedOk++;
      this.ctx.toast(`🔁 ${t.fn} worked on attempt ${t.attempt}. The history records the final attempt, not each try.`, 'good');
    }
    if (t.kind === 'child') {
      const c = m.child;
      c.events += 4;
      c.i++;
      if (c.i < CHILD_STEPS.length) return this.enqueue({ type: 'act', kind: 'child', m, fn: CHILD_STEPS[c.i].fn, dur: CHILD_STEPS[c.i].dur });
      c.events += 1;
      this.chip(m, '👶', 'child done', CHIP.done);
      this.stats.childDone++;
      m.idx++;
      return this.enqueue({ type: 'wft', m });
    }
    if (t.kind === 'comp') {
      m.undone.add(t.step.key);
      this.chip(m, '↩', t.step.key, CHIP.undo);
      return this.enqueue({ type: 'wft', m });
    }
    this.chip(m, '✅', t.step.key, CHIP.done);
    m.idx++;
    this.enqueue({ type: 'wft', m });
  }

  /** An attempt failed (an error, or a timeout): retry after a growing gap, or give up. */
  failAttempt(t, why) {
    const m = t.m;
    const out = t.nonRetry || (this.maxAttempts && t.attempt >= this.maxAttempts);
    if (!out) {
      const gap = Math.min(2 ** (t.attempt - 1), 100);
      t.state = 'backoff';
      t.nextAt = this.time + gap;
      t.why = why;
      t.attempt++;
      this.tasks.add(t);
      if (!t.token.parent) this.g.add(t.token);
      return;
    }
    if (t.token.parent) this.dropTask(t);
    if (!t.nonRetry) {
      this.stats.gaveUp++;
      this.ctx.toast(`❌ ${t.fn} failed ${t.attempt} times: maximum_attempts reached, so the activity fails and the workflow code gets an ActivityError.`, 'bad');
    }
    this.chip(m, '❌', t.step?.key ?? t.fn, CHIP.fail);
    m.failure = true;
    m.failedIdx = m.idx;
    this.enqueue({ type: 'wft', m });
  }

  crash(w) {
    w.up = false;
    this.stats.crashes++;
    for (const m of w.cache) if (m.status === 'running') m.resumeFlag = true;
    w.cache.clear();
    const t = w.task;
    w.task = null;
    w.leaving = false;
    if (t) {
      if (t.state === 'flying') { t.state = 'queued'; this.queue.unshift(t); }
      else if (t.type === 'wft') {
        t.state = 'lost';
        t.timeoutAt = this.time + WFT_TIMEOUT;
        t.m.resumeFlag = true;
      } else {
        t.state = 'lost';
        t.lostAt = this.time;
        t.timeoutAt = this.time + (this.hb ? HEARTBEAT : START_TO_CLOSE);
        t.hbCatch = this.hb;
      }
    }
    this.ctx.toast(`💥 Worker ${w.i + 1} crashed${t ? ` in the middle of ${t.type === 'wft' ? `deciding ${t.m.id}` : t.fn}` : ''}.${t && t.type !== 'wft' ? ` The service notices when the ${this.hb ? 'heartbeat' : 'start-to-close'} timeout passes (${this.hb ? HEARTBEAT : START_TO_CLOSE} s here).` : ''}`, 'bad');
    this.refreshWorkers();
  }

  restart(w) {
    w.up = true;
    this.ctx.toast(`✅ Worker ${w.i + 1} is back. Its cache is empty, so any mission it picks up is replayed first.`, 'good');
    this.refreshWorkers();
  }

  spark(from, to, color) {
    const mesh = makeToken(color);
    mesh.scale.setScalar(0.6);
    mesh.position.copy(from);
    this.g.add(mesh);
    this.sparks.push({ mesh, from: from.clone(), to: to.clone().add(new THREE.Vector3(0, 0.6, 0)), t: 0 });
  }

  warnOnce(k, msg, kind = 'warn') {
    if (this.warned[k]) return;
    this.warned[k] = true;
    this.ctx.toast(msg, kind);
  }

  signal(m, manual) {
    this.chip(m, '✉️', 'approve', CHIP.signal);
    m.approved = true;
    if (manual) this.stats.signals++;
    if (m.phase === 'wait') { m.idx++; this.enqueue({ type: 'wft', m }); }
  }

  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) this.step(dt);
    this.animate(dt, dtReal);
    this.laneT = (this.laneT ?? 0) + dtReal;
    if (this.laneT > 0.2) { this.laneT = 0; this.refreshLanes(); this.refreshWorkers(); }
  }

  step(dt) {
    // auto-start a mission when a row is free
    if (this.auto) {
      this.autoT += dt;
      if (this.autoT >= AUTO_EVERY) { this.autoT = 0; this.startMission(undefined, true); }
    }
    for (const m of this.missions) {
      if (m.status !== 'running') continue;
      if (m.phase === 'timer' && this.time >= m.timerEnd) {
        this.chip(m, '⏰', 'fired', CHIP.timer);
        this.stats.timersFired++;
        m.idx++;
        this.enqueue({ type: 'wft', m });
      }
      if (m.phase === 'wait' && this.autoOk && this.time - m.waitSince > 2) this.signal(m, false);
      if (m.phase === 'stuck' && this.time >= m.retryAt) this.enqueue({ type: 'wft', m });
    }
    for (const t of [...this.tasks]) {
      if (t.state === 'backoff' && this.time >= t.nextAt) this.enqueue(t);
      if (t.state === 'lost' && this.time >= t.timeoutAt) {
        if (t.type === 'wft') { this.enqueue(t); continue; }
        this.stats.timeouts++;
        if (t.hbCatch) this.stats.heartbeatCatch++;
        this.ctx.toast(`⌛ ${t.m.id}: ${t.fn} timed out (${t.hbCatch ? `no heartbeat for ${HEARTBEAT} s` : `start-to-close ${START_TO_CLOSE} s`}), so it is retried as attempt ${t.attempt + 1}.`, 'warn');
        this.failAttempt(t, 'timeout');
      }
    }
    if (this.queue.length && !this.upWorkers().length && this.starved === null) this.starved = this.time;
    for (const w of this.busyOrUp()) {
      if (!w.task && !w.leaving && this.queue.length) {
        // a worker with the mission in its cache takes that mission's workflow task first (sticky)
        const t = this.queue.find((q) => q.type === 'wft' && w.cache.has(q.m)) ?? this.queue[0];
        this.take(w, t);
      }
      const t = w.task;
      if (!t) continue;
      t.t += dt;
      if (t.state === 'flying' && t.t >= 0.5) this.begin(w, t);
      else if (t.state === 'running') {
        if (t.type === 'act' && t.fn === 'charge_card' && !t.willFail && !t.charged && t.t >= t.dur * CHARGED_AT) this.charge(t);
        if (t.t >= t.dur) this.complete(w, t);
      }
    }
    // a worker that was removed leaves once its task is done (graceful shutdown)
    this.workers.forEach((w, i) => {
      if (w.leaving && !w.task) { w.leaving = false; w.cache.clear(); this.refreshWorkers(); }
    });
    this.stats.workers = this.upWorkers().length;
  }

  /** The money moves at the payment service; a second time if a retry repeats it without an idempotency key. */
  charge(t) {
    t.charged = true;
    const m = t.m;
    if (m.charges === 0) { m.charges = 1; return; }
    if (this.idem) {
      this.stats.idemSaved++;
      this.ctx.toast(`🔑 ${m.id}: the payment service saw the same idempotency key (${m.id}-charge) again and did not charge a second time.`, 'good');
    } else {
      m.charges++;
      this.stats.doubleCharges++;
      this.ctx.toast(`💸 ${m.id} was charged ${m.charges} times! The first attempt took the money, then crashed before saying so. An idempotency key prevents this.`, 'bad');
    }
  }

  // =====================================================================
  // animation
  // =====================================================================
  animate(dt, dtReal) {
    const t = this.clock, G = this.G;
    const k = Math.min(1, dtReal * 5);
    if (dt > 0 && this.queue.length) this.chuteBelt.material.map.offset.y += dt * 0.3;
    // tokens: in the chute, flying to a worker, on its desk, waiting beside a tile, or stranded on a dead worker
    this.queue.forEach((q, i) => {
      const target = new THREE.Vector3(CHUTE_X, G + 1.05, CHUTE_Z0 + 0.8 + Math.min(i, QMAX - 1) * QSLOT);
      q.token.position.lerp(target, k);
    });
    for (const task of this.tasks) {
      if (task.state === 'queued') continue;
      let target;
      if (task.state === 'flying' || task.state === 'running') {
        target = task.worker.deskPos.clone();
        if (task.state === 'running') target.y += 0.1 + Math.abs(Math.sin(t * 6)) * 0.12;
      } else if (task.state === 'backoff') {
        target = this.tilePos(task.m.lane, task.m.idx).add(new THREE.Vector3(0.9, 1.4 + Math.sin(t * 3) * 0.1, 0.5));
      } else if (task.state === 'lost') {
        target = task.token.position.clone();
        task.token.visible = Math.sin(t * 10) > -0.3;
      }
      if (target) task.token.position.lerp(target, task.state === 'flying' ? Math.min(1, dtReal * 8) : k);
      if (task.state !== 'lost') task.token.visible = true;
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.t = Math.min(1, s.t + dtReal / 0.7);
      s.mesh.position.lerpVectors(s.from, s.to, s.t);
      s.mesh.position.y += Math.sin(s.t * Math.PI) * 2.5;
      if (s.t >= 1) { this.g.remove(s.mesh); this.sparks.splice(i, 1); }
    }
    for (const lane of this.lanes) {
      const m = lane.mission;
      let target = new THREE.Vector3(START_X, G + 0.45, lane.z);
      if (m) {
        const steps = this.stepsOf(m);
        let at = Math.min(m.idx, steps.length - 1);
        if (m.phase === 'comp') {
          const next = m.comps.find((s) => !m.undone.has(s.key));
          if (next) at = steps.indexOf(next);
        }
        if (m.sweep) {
          // replay: the piece slides quickly over the steps already done, without doing them again
          m.sweep.t += dt;
          const f = Math.min(1, m.sweep.t / m.sweep.dur);
          at = f * m.sweep.to - 1 + f;
          if (f >= 1) m.sweep = null;
        }
        const x = at < 0 ? START_X + (STEP_X(0) - START_X) * (at + 1) : STEP_X(0) + at * 3.1;
        target = new THREE.Vector3(x, G + 0.56, lane.z);
        lane.pawn.position.lerp(target, m.sweep ? 1 : k);
        lane.pawn.position.y = G + 0.56 + (m.status === 'running' && m.phase !== 'wait' && m.phase !== 'timer' ? Math.abs(Math.sin(t * 4 + lane.i)) * 0.15 : 0);
        lane.pawn.rotation.y = m.status === 'completed' ? t * 2 : 0;
        // the props on the timer and mailbox steps
        const ti = steps.findIndex((s) => s.kind === 'timer');
        lane.hourglass.visible = ti >= 0;
        if (ti >= 0) {
          lane.hourglass.position.set(STEP_X(ti) + 0.8, G + 0.56, lane.z - 0.55);
          const waiting = m.phase === 'timer' && m.idx === ti && m.status === 'running';
          lane.hourglass.setSand(waiting ? 1 - (m.timerEnd - this.time) / TIMER_SECS : (m.idx > ti ? 1 : 0));
        }
        const si = steps.findIndex((s) => s.kind === 'signal');
        lane.mailbox.visible = si >= 0;
        if (si >= 0) {
          lane.mailbox.position.set(STEP_X(si) + 0.8, G + 0.56, lane.z - 0.55);
          lane.mailbox.flag.rotation.x = m.approved ? 0 : -Math.PI / 2;
        }
      } else {
        lane.pawn.position.lerp(target, k);
        lane.hourglass.visible = false;
        lane.mailbox.visible = false;
      }
      lane.pawnLabel.position.set(lane.pawn.position.x, G + 2.6, lane.z);
    }
    this.workers.forEach((w, i) => {
      w.smoke.userData.active = i < this.activeWorkers && !w.up;
      w.smoke.update(dtReal);
      if (w.up && w.task?.state === 'running') w.eyeMat.emissiveIntensity = 1 + Math.sin(t * 12) * 0.8;
    });
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshLanes() {
    for (const lane of this.lanes) {
      const m = lane.mission;
      const steps = m ? this.stepsOf(m) : [];
      lane.tiles.forEach((tile, i) => {
        const s = steps[i];
        tile.visible = !!s;
        lane.tileLabels[i].visible = !!s;
        if (!s) return;
        let st = 'todo', extra = '';
        if (m.undone.has(s.key)) st = 'undo';
        else if (i === m.failedIdx) st = 'fail';
        else if (i < m.idx) st = 'done';
        else if (i === m.idx && m.status === 'running') {
          st = m.phase === 'timer' || m.phase === 'wait' ? 'wait' : 'run';
          if (m.phase === 'timer') extra = `\n${Math.max(0, m.timerEnd - this.time).toFixed(1)} s left`;
          if (m.phase === 'wait') extra = '\nwaiting for signal';
          if (m.phase === 'child') extra = `\n${m.child.id}: ${m.child.events} events`;
          const bt = [...this.tasks].find((q) => q.m === m && q.type === 'act' && (q.state === 'backoff' || q.state === 'lost'));
          if (bt?.state === 'backoff') extra = `\n🔁 retry in ${Math.max(0, bt.nextAt - this.time).toFixed(1)} s · attempt ${bt.attempt}`;
          if (bt?.state === 'lost') extra = `\n⌛ timeout in ${Math.max(0, bt.timeoutAt - this.time).toFixed(1)} s`;
        } else if (i === m.idx && m.status === 'completed') st = 'done';
        tile.material.color.setHex(TILE[st]);
        lane.tileLabels[i].setText(`${s.icon} ${s.name}${extra}`);
      });
      if (!m) {
        lane.pawnLabel.setText('(free row)');
        if (lane.drawn !== 0) { lane.scroll.draw([], 0); lane.drawn = 0; }
        lane.pawn.userData.mat.color.setHex(0x9aa5b4);
        continue;
      }
      lane.pawn.userData.mat.color.setHex(m.status === 'failed' ? 0xe5484d : MISSION_COLORS[lane.i]);
      const state = m.status === 'completed' ? '🏁 completed' : m.status === 'failed' ? (m.undone.size ? '↩ failed, compensated' : '💥 failed')
        : m.sweep ? '🔁 replaying history…' : m.stuck ? '⚠️ stuck: NondeterminismError' : m.phase === 'timer' ? '⏳ timer running'
          : m.phase === 'wait' ? '📬 waiting for "approve"' : m.phase === 'comp' ? '↩ compensating…' : m.phase === 'wft' ? '🧠 deciding…' : '🛠️ activity';
      lane.pawnLabel.setText(`${m.id} · run ${m.run}\n${state}`);
      if (lane.drawn !== m.histVer + m.hist.length * 1000) {
        lane.drawn = m.histVer + m.hist.length * 1000;
        const room = SCROLL_CHIPS - 3;
        const hidden = Math.max(0, m.hist.length - room);
        lane.scroll.draw(m.hist.slice(hidden), hidden, `${m.hist.length} events`);
      }
    }
    const waiting = this.queue.length;
    this.queueLabel.setText(`📥 Task queue "trips"\n${waiting ? `${waiting} task${waiting > 1 ? 's' : ''} waiting` : 'empty'}`);
    this.kioskLabel.setText(`🚀 Client · start_workflow\nnext id: trip-${this.nextId}`);
  }

  refreshWorkers() {
    this.workers.forEach((w, i) => {
      const on = i < this.activeWorkers || w.leaving;
      w.group.visible = on;
      w.label.visible = on;
      if (w.collider) w.collider.off = !on;
      if (!on) return;
      const t = w.task;
      let text = `👷 Worker ${i + 1}`, c = 0x2fb36d;
      if (!w.up) { text = `💥 Worker ${i + 1} DOWN`; c = 0xe5484d; }
      else if (t?.type === 'wft') { text += t.replay ? `\n🔁 replaying ${t.m.id}` : `\n🧠 deciding ${t.m.id}`; c = 0x2f7de1; }
      else if (t) { text += `\n🛠️ ${t.fn}${t.attempt > 1 ? ` · try ${t.attempt}` : ''}`; c = 0xffc83d; }
      else text += '\n💤 polling…';
      if (w.leaving) text += '\n(stopping after this task)';
      w.label.setText(text);
      w.screenMat.color.setHex(w.up ? c : 0x22262e);
      w.screenMat.emissive.setHex(w.up ? c : 0x000000);
      w.lampMat.color.setHex(w.up ? c : 0x22262e);
      w.lampMat.emissive.setHex(w.up ? c : 0x000000);
      w.eyeMat.emissiveIntensity = w.up ? 1.5 : 0;
    });
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🚀 Missions (workflows)</h4>
      <div class="btns"><button data-a="start">🚀 Start a mission</button><button data-a="auto" data-v="auto"></button>
        ${mid ? '<button data-a="dup" data-v="dup"></button>' : ''}</div>
      <h4>👷 Workers (click one to crash or restart it)</h4>
      <div class="btns"><button data-a="work-">−</button><span class="count" data-v="work"></span><button data-a="work+">+</button></div>
      <div class="btns">${[0, 1, 2].map((b) => `<button data-a="worker" data-b="${b}" data-v="worker${b}"></button>`).join('')}</div>
      ${mid ? `<h4>🔁 Activities: retries and timeouts</h4>
      <div class="btns"><button data-a="flaky" data-v="flaky"></button><button data-a="attempts" data-v="attempts"></button></div>
      <div class="btns"><button data-a="hb" data-v="hb"></button><button data-a="idem" data-v="idem"></button></div>
      <h4>✉️ Talk to a running mission</h4>
      <div class="btns"><button data-a="signal">✉️ Signal "approve"</button><button data-a="autook" data-v="autook"></button></div>
      <div class="btns"><button data-a="query">❓ Query status</button><button data-a="update">✏️ Update: add a guest</button></div>` : ''}
      ${adv ? `<h4>↩️ Saga</h4>
      <div class="btns"><button data-a="declined" data-v="declined"></button><button data-a="saga" data-v="saga"></button></div>
      <h4>🔖 Deploy workflow code (restarts the workers)</h4>
      <div class="btns"><button data-a="deploy" data-b="v1" data-v="code-v1">v1</button><button data-a="deploy" data-b="v2" data-v="code-v2">v2 (no patch)</button><button data-a="deploy" data-b="v2p" data-v="code-v2p">v2 + patched()</button></div>
      <h4>↪️ Long-running</h4>
      <div class="btns"><button data-a="loop" data-v="loop"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Mission</th><th>Step</th><th>State</th><th>Events</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    switch (a) {
      case 'start': this.startMission(); break;
      case 'burst': { let n = 0; for (let i = 0; i < 3; i++) if (this.startMission(undefined, true)) n++; this.ctx.toast(n ? `🚀 Started ${n} mission${n > 1 ? 's' : ''}: watch their cards line up in the chute.` : '🎯 All three rows are busy.'); break; }
      case 'auto': this.auto = !this.auto; break;
      case 'dup':
        if (!this.lastId) { this.ctx.toast('Start a mission first.'); break; }
        this.startMission(this.lastId);
        break;
      case 'work+':
        if (this.activeWorkers < 3) {
          const w = this.workers[this.activeWorkers];
          Object.assign(w, { up: true, task: null, leaving: false });
          w.cache.clear();
          this.activeWorkers++;
        } else this.ctx.toast('Mission Control has room for three worker stations.');
        break;
      case 'work-':
        if (this.activeWorkers > 0) {
          const w = this.workers[--this.activeWorkers];
          if (w.task && w.up) { w.leaving = true; this.ctx.toast(`👋 Worker ${w.i + 1} is shutting down gracefully: it finishes its task first.`); }
          else { w.task = null; w.cache.clear(); }
        }
        break;
      case 'worker': {
        const w = this.workers[+data.b];
        if (w.i >= this.activeWorkers) { this.ctx.toast(`Worker ${w.i + 1} is not running. Press + to add it.`); break; }
        if (w.up) this.crash(w); else this.restart(w);
        break;
      }
      case 'crash': {
        const up = this.upWorkers();
        const w = up.find((x) => x.task?.state === 'running') ?? up.find((x) => x.task) ?? up[0];
        if (!w) { this.ctx.toast('No worker is up to crash.'); break; }
        this.crash(w);
        break;
      }
      case 'flaky':
        this.flaky = !this.flaky;
        this.ctx.toast(this.flaky ? '💳 Flaky card machine: Charge card fails on its first 3 attempts, then works.' : '💳 The card machine works first time again.');
        break;
      case 'attempts':
        this.maxAttempts = this.maxAttempts ? 0 : 3;
        this.ctx.toast(this.maxAttempts ? '🔢 maximum_attempts=3: after the third failure the activity fails for good.' : '🔢 maximum_attempts=0 (the default): retry until it works.');
        break;
      case 'hb':
        this.hb = !this.hb;
        this.ctx.toast(this.hb ? `💓 Heartbeats on (heartbeat_timeout=${HEARTBEAT} s here): a dead worker is noticed quickly.` : `💓 Heartbeats off: a dead worker is only noticed after start_to_close (${START_TO_CLOSE} s here).`);
        break;
      case 'idem':
        this.idem = !this.idem;
        this.ctx.toast(this.idem ? '🔑 Charge card sends an idempotency key (workflow id + activity id), the same on every retry.' : '🔑 No idempotency key: a repeated charge takes the money again.');
        break;
      case 'signal': {
        const run = this.missions.filter((m) => m.status === 'running' && !m.approved);
        const m = run.find((x) => x.phase === 'wait') ?? run[0];
        if (!m) { this.ctx.toast('No running mission needs approving. Start one first.'); break; }
        this.signal(m, true);
        this.ctx.toast(m.phase === 'wft' ? `✉️ ${m.id} got "approve" at its mailbox and walks on.` : `✉️ ${m.id} got "approve" early. The handler set approved=True, so the wait will pass at once.`, 'good');
        break;
      }
      case 'autook': this.autoOk = !this.autoOk; break;
      case 'query': {
        if (!this.missions.length) { this.ctx.toast('Start a mission first.'); break; }
        if (!this.upWorkers().length) { this.ctx.toast('❓ A query needs a worker to run its handler: the caller waits until one is up.', 'warn'); break; }
        this.stats.queries++;
        const lines = this.missions.map((m) => `${m.id}: ${m.status === 'running' ? (this.stepsOf(m)[m.idx]?.name ?? 'finishing') : m.status}`).join(' · ');
        this.ctx.toast(`❓ status → ${lines}. (No scroll grew a chip: queries are not recorded.)`);
        break;
      }
      case 'update': {
        const m = [...this.missions].reverse().find((x) => x.status === 'running' && !x.stuck);
        if (!m) { this.ctx.toast('No running mission to update. Start one first.'); break; }
        if (!this.upWorkers().length) { this.ctx.toast('✏️ The caller waits: an update needs a worker to run its handler.', 'warn'); break; }
        m.guests++;
        this.stats.updates++;
        this.chip(m, '✏️', 'update', CHIP.update);
        this.ctx.toast(`✏️ add_guest → ${m.id} now has ${m.guests} guests. The accepted update is recorded on its scroll.`, 'good');
        break;
      }
      case 'declined':
        this.declined = !this.declined;
        this.ctx.toast(this.declined ? '🚫 Cards are declined: Charge card raises a non-retryable error.' : '💳 Cards are accepted again.');
        break;
      case 'saga':
        this.saga = !this.saga;
        this.ctx.toast(this.saga ? '↩️ Saga on: on failure, the workflow runs its compensations in reverse.' : '↩️ Saga off: a failure just fails the workflow, and earlier bookings stay.');
        break;
      case 'deploy': {
        if (this.code === data.b) break;
        this.code = data.b;
        for (const w of this.workers) w.cache.clear();
        for (const m of this.missions) if (m.status === 'running') m.resumeFlag = false;
        this.ctx.toast({ v1: '🔖 Deployed v1: no insurance step.', v2: '🆕 Deployed v2 without a patch: insurance after the hotel. Workers restarted, so each running mission replays on its next task.', v2p: '🔖 Deployed v2 guarded by workflow.patched("add-insurance"): new missions buy insurance, old histories keep the old path.' }[data.b], data.b === 'v2' ? 'warn' : 'good');
        break;
      }
      case 'loop':
        this.loop = !this.loop;
        this.ctx.toast(this.loop ? '🔁 Subscription mode: missions loop (wait 30 days, notify) instead of finishing, and continue as new when the scroll passes 30 chips.' : '🔁 Subscription mode off: missions finish after Notify.');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshWorkers();
    this.refreshLanes();
    this.refreshPanel();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('auto', (n) => toggle(n, this.auto, this.auto ? '🔄 Auto-start: ON' : '🔄 Auto-start: off'));
    set('dup', (n) => { n.textContent = `♻️ Start ${this.lastId ?? 'trip-1'} again`; });
    set('work', (n) => { n.textContent = this.activeWorkers; });
    for (let b = 0; b < 3; b++) {
      set('worker' + b, (n) => {
        const w = this.workers[b];
        n.textContent = b >= this.activeWorkers ? `W${b + 1} off` : w.up ? `W${b + 1} ✓ up` : `W${b + 1} 💥 down`;
        n.className = b < this.activeWorkers && !w.up ? 'danger' : '';
      });
    }
    set('flaky', (n) => toggle(n, this.flaky, this.flaky ? '💳 Flaky card: ON' : '💳 Flaky card: off'));
    set('attempts', (n) => toggle(n, !!this.maxAttempts, `max attempts: ${this.maxAttempts || '∞'}`));
    set('hb', (n) => toggle(n, this.hb, this.hb ? '💓 Heartbeats: ON' : '💓 Heartbeats: off'));
    set('idem', (n) => toggle(n, this.idem, this.idem ? '🔑 Idempotency key: ON' : '🔑 Idempotency key: off'));
    set('autook', (n) => toggle(n, this.autoOk, this.autoOk ? '📬 Auto-approve: ON' : '📬 Auto-approve: off'));
    set('declined', (n) => { n.textContent = this.declined ? '🚫 Card declined: ON' : '🚫 Card declined: off'; n.className = this.declined ? 'danger' : ''; });
    set('saga', (n) => toggle(n, this.saga, this.saga ? '↩️ Saga: ON' : '↩️ Saga: off'));
    for (const v of ['v1', 'v2', 'v2p']) set('code-' + v, (n) => { n.className = this.code === v ? 'on' : ''; });
    set('loop', (n) => toggle(n, this.loop, this.loop ? '🔁 Subscription mode: ON' : '🔁 Subscription mode: off'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('table', (n) => {
      n.innerHTML = this.lanes.map((lane) => {
        const m = lane.mission;
        if (!m) return '<tr><td>—</td><td>—</td><td>free row</td><td>—</td></tr>';
        const s = this.stepsOf(m)[m.idx];
        const st = m.status !== 'running' ? m.status : m.stuck ? '⚠️ stuck' : m.phase;
        return `<tr><td><span class="swatch" style="background:${hex(MISSION_COLORS[lane.i])}"></span>${m.id}${m.run > 1 ? ` (run ${m.run})` : ''}</td><td>${s ? `${s.icon} ${s.name}` : '—'}</td><td>${st}</td><td>${m.hist.length}</td></tr>`;
      }).join('');
    });
    set('totals', (n) => {
      const busy = this.upWorkers().filter((w) => w.task).length;
      let s = `Queue: <b>${this.queue.length}</b> waiting · workers busy <b>${busy}/${this.upWorkers().length}</b> · done <b>${this.stats.completed}</b> · replays <b>${this.stats.replays}</b>`;
      if (this.mid) s += ` · double charges <b>${this.stats.doubleCharges}</b>`;
      if (this.adv) s += ` · code <b>${{ v1: 'v1', v2: 'v2', v2p: 'v2 + patch' }[this.code]}</b>`;
      n.innerHTML = s;
    });
  }
}
