// The OpenTelemetry district: a little shopping street watched from a lighthouse, with a live, simplified tracing,
// metrics and logging setup running inside it.
// Visitors = requests, the shops = services (frontend → checkout → inventory and payment, inventory → its database),
// coloured footprints = a trace (one colour per trace id), the recorder on each roof = the SDK, the sorting house =
// the OpenTelemetry Collector, the watchtower (the lighthouse's tower, rising through the middle of the hall) and the
// three screens on it = the backends (a trace waterfall, gauges, a diary of logs). The look lives in models.js, the words in content.js.
//
// Three levels show more of the street and the Control Room:
//   basic         visitors, shops, slow payment and payment errors, the waterfall, gauges, diary (trace ids on/off)
//   intermediate  + context propagation on/off (the traceparent each call sends), a manual span in inventory
//   advanced      + the Collector (batch processor, tail sampling), head sampling rate, user.id label, service.name
//
// What is simplified (and said so on the cards where it matters):
//   - time is scaled: one lab second is shown as 50 ms on the screens, and walking stands in for network time
//   - a span is sent when it ends, one card per span: the SDK's own batching (BatchSpanProcessor) is not drawn; before
//     Advanced the cards go straight to the backends over OTLP (which Jaeger and Tempo accept), at Advanced through
//     the Collector
//   - the Collector's batch: 8 spans or 3 lab seconds (the real defaults are 8192 items or 200ms)
//   - the head sampler decides from the trace id's last 8 hex digits (real ratio samplers use more of its bits)
//   - tail sampling decides 14 lab seconds after a trace's first span reaches the one Collector (so no routing by trace
//     id is needed): keep errors, traces over 1 s and 10% of the rest; late spans follow the decision already made
//   - the gauges are built from frontend's request durations only (http.server.request.duration for GET /checkout):
//     rate and errors over the last 30 lab seconds, the histogram over the last 60; percentiles are estimated from the
//     buckets as Prometheus's histogram_quantile does
//   - one diary holds every shop's logs; a failure is passed up as a 5xx by every caller, so the whole chain turns red
//   - the backend keeps the last 40 traces
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  buildGround, buildService, buildGate, buildDatabase, buildCollector, buildTowerBase, buildScreenFrame, makeScreen,
  makeWalker, makeFootprints, makeCard, drawWaterfall, drawGauges, drawDiary,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
// The lighthouse's tower stands in the middle of the hall (centre 0,-8, radius about 9): it is the watchtower, the three
// screens hang round its front, and the shops stand in a ring round it. rot turns a shop (0 = its door faces +z).
const SVC = {
  frontend: { pos: [-20, -14], rot: 0, color: 0x3d7be0, icon: '🛍️', card: 'span' },
  checkout: { pos: [-19, 6], rot: Math.PI / 2, color: 0x8e5cf7, icon: '🧾', card: 'resource' },
  inventory: { pos: [18, 6], rot: -Math.PI / 2, color: 0x14a697, icon: '📦', card: 'autoinstr' },
  payment: { pos: [20, -12], rot: -Math.PI / 2, color: 0xff9f1c, icon: '💳', card: 'span' },
};
// corners a visitor walks round between two shops' porches (the way back is the same, reversed)
const VIA = { 'frontend>checkout': [[-16, 1]], 'checkout>payment': [[12, 5]] };
const GATE = [-27, -10], START = [-29.5, -10];
const DB = [13.5, 10.2], DB_STOP = [14.4, 8.4];
const COLLECTOR = [19, -20];
const TOWER = [0, -8];
const SCREEN_R = 9.35, SCREEN_H = 6.2, SCREEN_Y = 5;
const DEG = Math.PI / 180;
const SCREENS = {
  waterfall: { a: 0, w: 12, px: 1400, card: 'trace' },
  gauges: { a: -66 * DEG, w: 9, px: 1050, card: 'metrics' },
  diary: { a: 66 * DEG, w: 7.5, px: 800, card: 'logs' },
};

// ---- timing (seconds of simulated time) ----
const MS = 50;                        // one lab second is shown as 50 ms
const WALK = 15;                      // walking speed, units per second
const STEP = 0.85;                    // a footprint every STEP units
const FOOT_N = 700, FOOT_LIFE = 6;
const SPAWN = [3.2, 2.0, 1.3, 0.8];   // seconds between visitors, per rate setting
const WORK = { frontend: 0.4, checkout: 0.3, rules: 0.5, db: 0.3, payment: 0.6, slow: 16 };
const FLY = 1.1;
const BATCH_SIZE = 8, BATCH_TIMEOUT = 3;
const DECISION_WAIT = 14, TAIL_SHARE = 0.1;
const BUCKETS = [100, 250, 500, 750, 1000, 2500, Infinity]; // ms
const WINDOW = 30, HIST_WINDOW = 60;
const RATIOS = [1, 0.5, 0.25, 0.1];
const WALKERS = 18;

// the on/off switches of the Control Room: [property, button when on, button when off, toast when switched on,
// toast when switched off, toast kinds (on, off)]
const SWITCHES = {
  slow: ['slow', '🐢 Slow payment: ON', '🐢 Slow payment: off', `🐢 The payment shop now takes ${WORK.slow * MS} ms: watch its span grow long.`, '🐇 Payment is quick again.', 'warn', ''],
  errors: ['errors', '💥 Payment errors: ON', '💥 Payment errors: off', '💥 Half the payments now fail: their spans turn red, with an "exception" event.', '✅ Payments work again.', 'warn', 'good'],
  logids: ['logIds', '🆔 Trace ids in logs: ON', '🆔 Trace ids in logs: OFF', '🆔 Log lines carry the trace id and span id again.', '🚫 New log lines have no trace id: you cannot follow them to a trace.', 'good', 'warn'],
  prop: ['propagate', '🔗 traceparent: ON', '✂️ traceparent: OFF', '🔗 Calls carry traceparent again: one request, one trace.', '✂️ No traceparent: each shop starts a new trace, so a request falls into pieces.', 'good', 'warn'],
  manual: ['manual', '✍️ Manual span: ON', '✍️ Manual span: off', '✍️ Inventory adds a manual INTERNAL span, "check stock rules", inside its SERVER span.', '🧩 Only the automatic spans now.', '', ''],
  tail: ['tail', '🎯 Tail sampling: ON', '🎯 Tail sampling: off', `🎯 Tail sampling: the Collector holds each trace for ${DECISION_WAIT * MS} ms (decision_wait), then keeps errors, traces over 1 s and 10% of the rest.`, '🎯 Tail sampling off: every span is passed on.', 'warn', ''],
  batch: ['batchOn', '🧺 Batch: ON', '🧺 Batch: off', `🧺 Batch processor on: a crate goes when it holds ${BATCH_SIZE} spans or after ${BATCH_TIMEOUT * MS} ms.`, '🏃 Batch processor off: every span is its own export.', '', ''],
  userid: ['userLabel', '👤 user.id label: ON', '👤 user.id label: off', '👤 user.id is now a metric attribute: every new visitor makes a new time series.', '✅ user.id is off the metric. (The series already made stay until they go stale.)', 'warn', 'good'],
  noname: ['noName', '🏷️ service.name: missing', '🏷️ service.name: set', '🏷️ checkout lost its service.name: its spans arrive as unknown_service.', '🏷️ checkout has OTEL_SERVICE_NAME=checkout again.', 'warn', 'good'],
};

const TRACE_COLORS = [0x2f7de1, 0x14a697, 0x8e5cf7, 0xff9f1c, 0xf06292, 0x43a047, 0x00acc1, 0xfdd835, 0x7e57c2, 0xff7043];
const GREY = 0xb0b8c4;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const rnd = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
const short = (id) => (id ? id.slice(0, 8) + '…' : '—');

function hashKey(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** A percentile estimated from bucket counts, as histogram_quantile does: linear inside the bucket it falls in. */
function quantile(q, counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const rank = q * total;
  let cum = 0;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] && cum + counts[i] >= rank) {
      const lo = i ? BUCKETS[i - 1] : 0, hi = BUCKETS[i];
      return hi === Infinity ? lo : lo + (hi - lo) * (rank - cum) / counts[i];
    }
    cum += counts[i];
  }
  return BUCKETS[BUCKETS.length - 2];
}

export default {
  content,
  diagrams,
  build: (ctx) => new WatchtowerDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens onto the shopping street
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['👣 One request = one trace\n(a tree of spans)', '🔗 Pass traceparent on\n(or the trace breaks)', '🏷️ Ids go on spans and logs,\nnot on metric labels'],
    labLook: [0, 2, -10],
    // the Try-it actions a practical runs by itself (they only add; the switches are left to you)
    autoTry: ['burst', 'rate+'],
  },
};

class WatchtowerDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.requests = [];
    this.flyers = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    for (const s of Object.values(SVC)) {
      const r = 2.7;
      s.porch = [s.pos[0] + Math.sin(s.rot) * r, s.pos[1] + Math.cos(s.rot) * r];
    }
    this.buildSite();
    this.buildServices();
    this.buildCollector();
    this.buildTower();
    this.buildScreens();
    this.buildMovers();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    this.g.add(p);
    this.ctx.addInteractable(p, card);
    return p;
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0078, far: 34, ...opt });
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
    const P = (n) => SVC[n].porch;
    const segs = [[START, P('frontend')], [P('inventory'), DB_STOP]];
    for (const [a, b] of [['frontend', 'checkout'], ['checkout', 'inventory'], ['checkout', 'payment']]) {
      const pts = [P(a), ...(VIA[`${a}>${b}`] ?? []), P(b)];
      for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
    }
    this.static.add(buildGround(G, segs));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 90;
    for (const [x, z] of [[-27, -23], [-21, 20], [21, 20], [27, 12], [-6, -22]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    const gate = buildGate(G);
    gate.rotation.y = Math.PI / 2;
    gate.position.set(GATE[0], 0, GATE[1]);
    this.static.add(gate);
    for (const s of [-1, 1]) ctx.addCollider(GATE[0] - 0.3, GATE[1] + s * 2.2 - 0.3, GATE[0] + 0.3, GATE[1] + s * 2.2 + 0.3);
    this.pick('headsampling', 1, 4.6, 5.2, GATE[0], G + 2.3, GATE[1]);
    this.gateLabel = this.label('', GATE[0], G + 5.6, GATE[1], 'headsampling');
    const db = buildDatabase(G);
    db.position.set(DB[0], 0, DB[1]);
    this.static.add(db);
    ctx.addCollider(DB[0] - 1.1, DB[1] - 1.1, DB[0] + 1.1, DB[1] + 1.1);
    this.pick('spankind', 2.3, 2.8, 2.3, DB[0], G + 1.4, DB[1]);
    this.label('🗄️ stock database', DB[0], G + 3.6, DB[1], 'spankind');
  }

  buildServices() {
    const { ctx, G } = this;
    this.svc = {};
    for (const [name, cfg] of Object.entries(SVC)) {
      const m = buildService(G, cfg.color, `${cfg.icon} ${name}`);
      m.group.position.set(cfg.pos[0], 0, cfg.pos[1]);
      m.group.rotation.y = cfg.rot;
      this.static.add(m.group);
      const turned = Math.abs(Math.sin(cfg.rot)) > 0.5;
      const [w, d] = turned ? [4.4, 5.4] : [5.4, 4.4];
      ctx.addCollider(cfg.pos[0] - w / 2, cfg.pos[1] - d / 2, cfg.pos[0] + w / 2, cfg.pos[1] + d / 2);
      this.pick(cfg.card, w, 5, d, cfg.pos[0], G + 2.5, cfg.pos[1]);
      const sdk = m.sdk.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), cfg.rot).add(new THREE.Vector3(cfg.pos[0], 0, cfg.pos[1]));
      this.pick('sdk', 1.2, 1.6, 1.2, sdk.x, sdk.y - 0.6, sdk.z);
      const label = this.label('', cfg.pos[0], G + 6.9, cfg.pos[1], cfg.card);
      this.svc[name] = { name, ...cfg, lampMat: m.lampMat, sdk, label, flash: 0 };
    }
  }

  buildCollector() {
    const { ctx, G } = this;
    // the sorting house has a group of its own, so it can appear only at Advanced
    this.collectorGroup = new THREE.Group();
    this.g.add(this.collectorGroup);
    const m = buildCollector(G);
    m.group.position.set(COLLECTOR[0], 0, COLLECTOR[1]);
    this.collectorGroup.add(m.group);
    const at = (v) => v.clone().add(new THREE.Vector3(COLLECTOR[0], 0, COLLECTOR[1]));
    this.col = { lampMat: m.lampMat, inPoint: at(m.inPoint), trayPoint: at(m.trayPoint), outPoint: at(m.outPoint), flash: 0 };
    this.collectorCollider = ctx.addCollider(COLLECTOR[0] - 3.2, COLLECTOR[1] - 2.7, COLLECTOR[0] + 3.2, COLLECTOR[1] + 2.7);
    const p = this.h.proxy(6.4, 4.4, 5.4, COLLECTOR[0], G + 2.2, COLLECTOR[1]);
    this.collectorGroup.add(p);
    ctx.addInteractable(p, 'collector');
    const tray = this.h.proxy(2.4, 0.8, 1.8, this.col.trayPoint.x, this.col.trayPoint.y, this.col.trayPoint.z);
    this.collectorGroup.add(tray);
    ctx.addInteractable(tray, 'batch');
    this.collectorLabel = this.label('', COLLECTOR[0], G + 7.2, COLLECTOR[1], 'collector', { parent: this.collectorGroup });
    [['📥 receivers', -2], ['⚙️ processors', 0], ['📤 exporters', 2]].forEach(([t, dx]) =>
      this.label(t, COLLECTOR[0] + dx, G + 3.2, COLLECTOR[1] + 2.8, 'collector', { parent: this.collectorGroup, scale: 0.005, far: 18 }));
    this.trayLabel = this.label('', this.col.trayPoint.x, G + 5.6, this.col.trayPoint.z, 'batch', { parent: this.collectorGroup, scale: 0.006, far: 22 });
  }

  buildTower() {
    const { ctx, G } = this;
    const t = buildTowerBase(G);
    t.position.set(TOWER[0], 0, TOWER[1]);
    this.static.add(t);
    // the spans fly to the tower's front, above the waterfall
    this.towerIn = new THREE.Vector3(TOWER[0], G + 10.5, TOWER[1] + 9);
    const [x, z] = TOWER;
    for (const [hw, z0, z1] of [[6.3, -6.3, 6.3], [8.6, -2.3, 2.3], [3.5, -8.6, 8.6]]) ctx.addCollider(x - hw, z + z0, x + hw, z + z1);
    this.pick('backend', 17, 16, 17, x, G + 8, z);
    this.label('🔭 The watchtower · backends that keep the telemetry', x, G + 13.5, z + 8.6, 'backend', { scale: 0.009, far: 16 }); // near the tower only, so it does not float over the classroom board
  }

  /** The three screens round the tower's front, each facing out from the tower at its angle. */
  buildScreens() {
    const { ctx, G } = this;
    this.screens = {};
    for (const [name, sc] of Object.entries(SCREENS)) {
      const x = TOWER[0] + Math.sin(sc.a) * SCREEN_R, z = TOWER[1] + Math.cos(sc.a) * SCREEN_R;
      const frame = buildScreenFrame(sc.w, SCREEN_H);
      frame.position.set(x, G + SCREEN_Y, z);
      frame.rotation.y = sc.a;
      this.static.add(frame);
      const s = makeScreen(sc.w, SCREEN_H, sc.px);
      s.mesh.position.set(x + Math.sin(sc.a) * 0.02, G + SCREEN_Y, z + Math.cos(sc.a) * 0.02);
      s.mesh.rotation.y = sc.a;
      this.g.add(s.mesh);
      ctx.addInteractable(s.mesh, sc.card);
      this.screens[name] = s;
    }
  }

  buildMovers() {
    this.walkers = Array.from({ length: WALKERS }, () => {
      const mesh = makeWalker();
      mesh.visible = false;
      this.g.add(mesh);
      this.ctx.addInteractable(mesh, 'trace');
      return { mesh, busy: false, walking: false, path: [START, START], len: 0, k: 0, dur: 1, span: null, dist: 0, side: 1 };
    });
    this.footMesh = makeFootprints(FOOT_N);
    this.g.add(this.footMesh);
    this.feet = Array.from({ length: FOOT_N }, () => ({ t: -1, x: 0, z: 0, a: 0 }));
    this.footNext = 0;
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the street to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.collectorGroup.visible = this.adv;
    this.collectorCollider.off = !this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Sends every visitor home, empties the backends and puts every setting back to its starting value. */
  reset() {
    for (const w of this.walkers) { w.busy = false; w.walking = false; w.mesh.visible = false; }
    for (const f of this.flyers) this.g.remove(f.mesh);
    for (const f of this.feet) f.t = -1;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < FOOT_N; i++) this.footMesh.setMatrixAt(i, zero);
    this.footMesh.instanceMatrix.needsUpdate = true;
    this.requests = [];
    this.flyers = [];
    Object.assign(this, {
      speed: 1, rateIdx: 1, spawnT: 1.5, burst: 0, burstT: 0, histT: 0,
      slow: false, errors: false, logIds: true, propagate: true, manual: false,
      ratioIdx: 0, tail: false, batchOn: true, userLabel: false, noName: false,
      selected: null, follow: true, lastTraceparent: '', reqSeq: 0, logSeq: 0, inflight: 0, levelStart: this.time,
    });
    this.backend = new Map();
    this.order = [];
    this.traceInfo = new Map();
    this.logs = [];
    this.metric = [];
    this.series = new Set();
    this.rateHist = [];
    this.errHist = [];
    this.tray = [];
    this.trayFirst = 0;
    this.pendingTail = new Map();
    this.decisions = new Map();
    this.stats = {
      requests: 0, burstSent: 0, tracesStored: 0, slowSeen: false, errorTraces: 0, jumped: 0,
      brokenTraces: 0, mended: false, manualSpans: 0, maxErrorRate: 0, p99Peak: 0,
      headDropped: 0, tailKeptErrors: 0, tailDropped: 0, bigBatch: 0, exports: 0, spansSent: 0,
      series: 0, seriesPeak: 0, unknownSeen: false,
    };
    this.gd = this.gaugeData();
    this.diaryKey = '';
    this.dirty = true;
    this.drawT = 99;
    this.refreshLabels();
  }

  get ratio() { return RATIOS[this.ratioIdx]; }

  // =====================================================================
  // the simulation: visitors walk the street; each step is a span
  // =====================================================================
  colorOf(traceId) { return TRACE_COLORS[hashKey(traceId) % TRACE_COLORS.length]; }

  /** Head sampling at the root: keep a share of traces, decided from the trace id (so every service agrees). */
  headSample(traceId) {
    if (this.ratio >= 1) return true;
    return parseInt(traceId.slice(-8), 16) / 0x100000000 < this.ratio;
  }

  /** Starts a span. `parent` is a span in the same service, or the context a traceparent header brought in. */
  startSpan(req, svc, name, kind, parent, attrs = {}) {
    let traceId, sampled, parentId = null;
    if (parent) {
      traceId = parent.traceId;
      sampled = parent.sampled;    // ParentBased: follow the parent's decision
      parentId = parent.spanId;
    } else {
      traceId = rnd(32);
      sampled = this.headSample(traceId);
      if (svc === 'frontend' && !sampled) this.stats.headDropped++;
    }
    if (!this.traceInfo.has(traceId)) {
      this.traceInfo.set(traceId, { sampled, fate: sampled ? 'sent' : 'unsampled' });
      if (this.traceInfo.size > 300) this.traceInfo.delete(this.traceInfo.keys().next().value);
    }
    return {
      traceId, spanId: rnd(16), parentId, name, svc, kind, attrs, events: [], sampled,
      // the resource: who sent it (checkout can "forget" its service.name at Advanced)
      service: svc === 'checkout' && this.noName ? 'unknown_service' : svc,
      start: this.time, end: this.time, status: 'UNSET',
    };
  }

  /** Ends a span; the SDK sends it (if it was sampled) as soon as it ends. */
  endSpan(span, status) {
    span.end = this.time;
    span.status = status;
    if (!span.sampled) return;
    const s = this.svc[span.svc];
    s.flash = 1;
    this.stats.spansSent++;
    if (this.adv) this.fly(s.sdk, this.col.inPoint, [span], false, () => this.collectorReceive(span));
    else this.fly(s.sdk, this.towerIn, [span], false, () => this.store([span]));
  }

  spawn() {
    const w = this.walkers.find((x) => !x.busy);
    if (!w) return false;
    w.busy = true;
    w.mesh.visible = true;
    w.mesh.position.set(START[0], this.G, START[1]);
    w.span = null;
    const n = ++this.reqSeq;
    const req = { walker: w, wait: 0, done: false, user: `u-${1000 + Math.floor(Math.random() * 9000)}`, sku: `sku-${1 + (n % 9)}`, order: 1040 + n };
    req.gen = this.visit(req);
    this.requests.push(req);
    return true;
  }

  /** Runs a visitor's script until it waits (a generator yields how many seconds to wait). */
  step(req, dt) {
    req.wait -= dt;
    while (req.wait <= 0 && !req.done) {
      const r = req.gen.next();
      if (r.done) {
        req.done = true;
        req.walker.busy = false;
        req.walker.mesh.visible = false;
      } else req.wait += r.value;
    }
  }

  /** The visitor walks along `pts` ([x, z] points); `span` is the span the walk belongs to (its footprints' colour). */
  *walk(req, pts, span) {
    const w = req.walker;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    Object.assign(w, { path: pts, len, k: 0, dur: Math.max(0.05, len / WALK), span, walking: true });
    yield w.dur;
    w.walking = false;
    const end = pts[pts.length - 1];
    w.mesh.position.set(end[0], this.G, end[1]);
  }

  /** Where along a walker's path distance `d` is: [x, z, dx, dz] (dx, dz: the direction of that stretch). */
  along(w, d) {
    for (let i = 1; i < w.path.length; i++) {
      const a = w.path[i - 1], b = w.path[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (d <= l || i === w.path.length - 1) { const k = l ? Math.min(1, d / l) : 1; return [a[0] + dx * k, a[1] + dz * k, dx, dz]; }
      d -= l;
    }
    const e = w.path[w.path.length - 1];
    return [e[0], e[1], 0, 1];
  }

  /** One visit: in through the gate, the frontend handles GET /checkout, out again. */
  *visit(req) {
    const fe = this.svc.frontend;
    yield* this.walk(req, [START, fe.porch], null);
    this.inflight++;
    const t0 = this.time;
    const status = yield* this.serve(req, 'frontend', 'GET', '/checkout', '/checkout', null, this.frontendWork);
    this.inflight--;
    this.recordRequest((this.time - t0) * MS, status, req.user);
    req.walker.span = null;
    yield* this.walk(req, [fe.porch, START], null);
  }

  /** A shop handles a request: a SERVER span, continuing the caller's trace if a traceparent came with it. */
  *serve(req, svc, method, route, path, ctx, handler) {
    const span = this.startSpan(req, svc, `${method} ${route}`, 'SERVER', ctx, { 'http.request.method': method, 'http.route': route, 'url.path': path });
    req.walker.span = span;
    const status = yield* handler.call(this, req, span);
    span.attrs['http.response.status_code'] = status;
    this.endSpan(span, status >= 500 ? 'ERROR' : 'UNSET');
    return status;
  }

  /** A shop calls another: a CLIENT span here, the visitor walks over, and the traceparent goes with it (if on). */
  *call(req, parent, from, to, method, url, [m, route, path, handler]) {
    const span = this.startSpan(req, from, method, 'CLIENT', parent, { 'http.request.method': method, 'url.full': url, 'server.address': to });
    const ctx = this.propagate ? { traceId: span.traceId, spanId: span.spanId, sampled: span.sampled } : null;
    if (ctx) this.lastTraceparent = `00-${ctx.traceId}-${ctx.spanId}-${ctx.sampled ? '01' : '00'}`;
    const pts = [this.svc[from].porch, ...(VIA[`${from}>${to}`] ?? []), this.svc[to].porch];
    yield* this.walk(req, pts, span);
    const status = yield* this.serve(req, to, m, route, path, ctx, handler);
    yield* this.walk(req, pts.slice().reverse(), span);
    span.attrs['http.response.status_code'] = status;
    this.endSpan(span, status >= 400 ? 'ERROR' : 'UNSET');
    req.walker.span = parent;
    return status;
  }

  *frontendWork(req, span) {
    this.log(span, 'INFO', `GET /checkout user=${req.user}`);
    yield WORK.frontend;
    const st = yield* this.call(req, span, 'frontend', 'checkout', 'POST', 'http://checkout/orders', ['POST', '/orders', '/orders', this.checkoutWork]);
    if (st >= 500) {
      this.log(span, 'ERROR', `checkout failed (${st}): error page shown`);
      yield 0.15;
      return 502;
    }
    yield 0.2;
    return 200;
  }

  *checkoutWork(req, span) {
    yield WORK.checkout;
    yield* this.call(req, span, 'checkout', 'inventory', 'GET', `http://inventory/stock/${req.sku}`, ['GET', '/stock/{sku}', `/stock/${req.sku}`, this.inventoryWork]);
    const pay = yield* this.call(req, span, 'checkout', 'payment', 'POST', 'http://payment/pay', ['POST', '/pay', '/pay', this.paymentWork]);
    if (pay >= 500) {
      this.log(span, 'ERROR', `order ${req.order} failed: payment said ${pay}`);
      return 502;
    }
    this.log(span, 'INFO', `order ${req.order} created`);
    yield 0.1;
    return 201;
  }

  *inventoryWork(req, span) {
    if (Math.random() < 0.3) span.events.push({ name: 'cache miss', t: this.time });
    if (this.manual) {
      // a span added by hand inside the automatic SERVER span
      const rules = this.startSpan(req, 'inventory', 'check stock rules', 'INTERNAL', span, { 'app.sku': req.sku });
      req.walker.span = rules;
      yield WORK.rules;
      this.endSpan(rules, 'UNSET');
      req.walker.span = span;
    } else yield WORK.rules;
    // the database call: a CLIENT span while the visitor goes down to the cellar and back
    const db = this.startSpan(req, 'inventory', 'SELECT stock', 'CLIENT', span,
      { 'db.system.name': 'postgresql', 'db.operation.name': 'SELECT', 'db.collection.name': 'stock' });
    yield* this.walk(req, [this.svc.inventory.porch, DB_STOP], db);
    yield WORK.db;
    yield* this.walk(req, [DB_STOP, this.svc.inventory.porch], db);
    this.endSpan(db, 'UNSET');
    req.walker.span = span;
    this.log(span, 'INFO', `stock ok for ${req.sku}`);
    return 200;
  }

  *paymentWork(req, span) {
    span.attrs['app.order'] = req.order;
    yield this.slow ? WORK.slow : WORK.payment;
    if (this.slow) this.log(span, 'WARN', `bank answered slowly (${WORK.slow * MS} ms)`);
    if (this.errors && Math.random() < 0.5) {
      span.events.push({ name: 'exception', t: this.time, attrs: { 'exception.type': 'CardDeclinedError', 'exception.message': 'card declined' } });
      this.log(span, 'ERROR', 'payment declined: CardDeclinedError');
      return 500;
    }
    this.log(span, 'INFO', `charged 49.90 for order ${req.order}`);
    return 200;
  }

  /** A diary line, written inside a span: it carries the span's trace id and span id (if log correlation is on). */
  log(span, level, msg) {
    this.logs.push({ id: ++this.logSeq, t: this.time, level, svc: span.svc, msg, traceId: this.logIds ? span.traceId : null, spanId: this.logIds ? span.spanId : null });
    if (this.logs.length > 40) this.logs.shift();
    this.dirty = true;
  }

  /** The frontend's request-duration histogram (and the counter inside it): every request, sampled or not. */
  recordRequest(ms, status, user) {
    this.metric.push({ t: this.time, ms, err: status >= 500 });
    while (this.metric.length && this.time - this.metric[0].t > HIST_WINDOW) this.metric.shift();
    // one time series per distinct set of attribute values
    this.series.add(`GET /checkout ${status}${this.userLabel ? ` user.id=${user}` : ''}`);
    this.stats.series = this.series.size;
    this.stats.seriesPeak = Math.max(this.stats.seriesPeak, this.series.size);
    this.stats.requests++;
  }

  // ---- the Collector (Advanced) ----
  collectorReceive(span) {
    this.col.flash = 1;
    if (this.tail) {
      const decided = this.decisions.get(span.traceId);
      if (decided === undefined) {
        let p = this.pendingTail.get(span.traceId);
        if (!p) { p = { first: this.time, spans: [] }; this.pendingTail.set(span.traceId, p); }
        p.spans.push(span);
        return;
      }
      if (!decided) return;   // a late span of a dropped trace is dropped too
    }
    this.toBatch(span);
  }

  /** Tail sampling: once decision_wait has passed, keep errors, slow traces and a share of the rest. */
  tickTail() {
    for (const [id, p] of this.pendingTail) {
      if (this.time - p.first < DECISION_WAIT) continue;
      const err = p.spans.some((s) => s.status === 'ERROR');
      const dur = (Math.max(...p.spans.map((s) => s.end)) - Math.min(...p.spans.map((s) => s.start))) * MS;
      const keep = err || dur >= 1000 || Math.random() < TAIL_SHARE;
      this.decisions.set(id, keep);
      if (this.decisions.size > 300) this.decisions.delete(this.decisions.keys().next().value);
      this.pendingTail.delete(id);
      if (keep) {
        if (err) this.stats.tailKeptErrors++;
        for (const s of p.spans) this.toBatch(s);
      } else {
        this.stats.tailDropped++;
        const info = this.traceInfo.get(id);
        if (info) info.fate = 'dropped';
      }
    }
  }

  toBatch(span) {
    if (!this.batchOn) { this.sendBatch([span]); return; }
    if (!this.tray.length) this.trayFirst = this.time;
    this.tray.push(span);
    if (this.tray.length >= BATCH_SIZE) this.flushTray();
  }

  flushTray() {
    const spans = this.tray;
    this.tray = [];
    if (spans.length) this.sendBatch(spans);
  }

  sendBatch(spans) {
    this.stats.exports++;
    this.stats.bigBatch = Math.max(this.stats.bigBatch, spans.length);
    this.fly(this.col.outPoint, this.towerIn, spans, spans.length > 1, () => this.store(spans));
  }

  // ---- the backends ----
  store(spans) {
    for (const s of spans) {
      let t = this.backend.get(s.traceId);
      if (!t) {
        t = { id: s.traceId, color: this.colorOf(s.traceId), spans: [] };
        this.backend.set(s.traceId, t);
        this.order.push(s.traceId);
        while (this.order.length > 40) {
          const old = this.order.shift();
          this.backend.delete(old);
          if (this.selected === old) this.selected = null;
        }
      }
      t.spans.push(s);
      const info = this.traceInfo.get(s.traceId);
      if (info) info.fate = 'stored';
      if (s.name === 'check stock rules') this.stats.manualSpans++;
      // a span with no parent is a root: it ends last, so its trace is complete now
      if (!s.parentId) this.traceDone(t, s);
    }
    this.dirty = true;
  }

  traceDone(t, root) {
    const st = this.stats;
    st.tracesStored++;
    if (this.follow) this.selected = t.id;
    if (root.svc !== 'frontend') st.brokenTraces++;
    else if (st.brokenTraces && this.propagate && t.spans.length >= 7) st.mended = true;
    if (t.spans.some((x) => x.status === 'ERROR')) st.errorTraces++;
    if (t.spans.some((x) => x.svc === 'payment' && x.kind === 'SERVER' && (x.end - x.start) * MS >= 500)) st.slowSeen = true;
    if (t.spans.some((x) => x.service === 'unknown_service')) st.unknownSeen = true;
  }

  fly(from, to, spans, crate, done) {
    const mesh = makeCard(this.colorOf(spans[0].traceId), crate);
    mesh.position.copy(from);
    this.g.add(mesh);
    this.flyers.push({ mesh, from: from.clone(), to: to.clone(), t: 0, dur: crate ? 1.7 : FLY, done });
  }

  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      this.spawnT += dt;
      if (this.spawnT >= SPAWN[this.rateIdx]) { this.spawnT = 0; this.spawn(); }
      if (this.burst > 0) {
        this.burstT += dt;
        if (this.burstT >= 0.3) { this.burstT = 0; if (this.spawn()) this.burst--; }
      }
      for (const r of this.requests) this.step(r, dt);
      this.requests = this.requests.filter((r) => !r.done);
      if (this.pendingTail.size) this.tickTail();
      if (this.tray.length && this.time - this.trayFirst >= BATCH_TIMEOUT) this.flushTray();
      this.histT += dt;
      if (this.histT >= 1) {
        this.histT = 0;
        this.gd = this.gaugeData();
        this.rateHist.push(this.gd.rate);
        this.errHist.push(this.gd.errPct);
        if (this.rateHist.length > 40) { this.rateHist.shift(); this.errHist.shift(); }
      }
    }
    this.animate(dt, dtReal);
    // the screens are drawn on canvases: only when someone can see them, a few times a second
    this.drawT += dtReal;
    if (this.g.visible && this.drawT > 0.4) { this.drawT = 0; this.drawScreens(); }
  }

  animate(dt, dtReal) {
    const t = this.clock;
    const col = new THREE.Color();
    for (const w of this.walkers) {
      if (!w.busy) continue;
      const sp = w.span;
      w.mesh.setColor(!sp ? 0xffffff : sp.sampled ? this.colorOf(sp.traceId) : GREY);
      if (!w.walking) { w.mesh.position.y = this.G; continue; }
      const prev = w.k;
      w.k = Math.min(1, w.k + dt / w.dur);
      const [x, z, dx, dz] = this.along(w, w.k * w.len);
      w.mesh.position.set(x, this.G + Math.abs(Math.sin(t * 14)) * 0.12, z);
      w.mesh.rotation.y = Math.atan2(dx, dz);
      // footprints in the trace's colour; a visitor whose trace is not sampled leaves none
      w.dist += (w.k - prev) * w.len;
      while (w.dist >= STEP) {
        w.dist -= STEP;
        if (!sp?.sampled) continue;
        const a = Math.atan2(dx, dz), len = Math.hypot(dx, dz) || 1;
        w.side = -w.side;
        const f = this.feet[this.footNext];
        Object.assign(f, { t: 0, a, x: w.mesh.position.x + (dz / len) * 0.2 * w.side, z: w.mesh.position.z - (dx / len) * 0.2 * w.side });
        this.footMesh.setColorAt(this.footNext, col.setHex(this.colorOf(sp.traceId)));
        this.footMesh.instanceColor.needsUpdate = true;
        this.footNext = (this.footNext + 1) % FOOT_N;
      }
    }
    // footprints fade (shrink) with time
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let changed = false;
    this.feet.forEach((f, i) => {
      if (f.t < 0) return;
      f.t += dt;
      changed = true;
      const k = 1 - f.t / FOOT_LIFE;
      if (k <= 0) { f.t = -1; m.makeScale(0, 0, 0); } else m.compose(p.set(f.x, this.G + 0.035, f.z), q.setFromAxisAngle(up, f.a), s.set(k, 1, k));
      this.footMesh.setMatrixAt(i, m);
    });
    if (changed) this.footMesh.instanceMatrix.needsUpdate = true;
    // span cards and crates fly in an arc
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 3;
      f.mesh.rotation.y = f.t * 6;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); f.done(); }
    }
    for (const sv of Object.values(this.svc)) {
      sv.flash = Math.max(0, sv.flash - dtReal * 3);
      sv.lampMat.emissiveIntensity = 0.4 + sv.flash * 3.5;
    }
    this.col.flash = Math.max(0, this.col.flash - dtReal * 3);
    this.col.lampMat.emissiveIntensity = 0.5 + this.col.flash * 3;
  }

  // =====================================================================
  // the screens and labels
  // =====================================================================
  gaugeData() {
    const now = this.time;
    const win = this.metric.filter((x) => now - x.t <= WINDOW);
    const seconds = Math.max(1, Math.min(WINDOW, now - this.levelStart));
    const hist = this.metric.filter((x) => now - x.t <= HIST_WINDOW);
    const counts = BUCKETS.map(() => 0);
    for (const x of hist) counts[BUCKETS.findIndex((le) => x.ms <= le)]++;
    const d = {
      rate: win.length / (seconds * MS / 1000),
      errPct: win.length ? 100 * win.filter((x) => x.err).length / win.length : 0,
      inflight: this.inflight,
      buckets: BUCKETS.map((le, i) => ({ le, n: counts[i] })),
      p50: quantile(0.5, counts), p95: quantile(0.95, counts), p99: quantile(0.99, counts),
    };
    if (win.length >= 5) this.stats.maxErrorRate = Math.max(this.stats.maxErrorRate, d.errPct);
    if (hist.length >= 5 && d.p99 != null) this.stats.p99Peak = Math.max(this.stats.p99Peak, d.p99);
    return d;
  }

  /** The span whose attributes go under the waterfall: the deepest failed one, else inventory's, else the root. */
  focusOf(t) {
    const errs = t.spans.filter((x) => x.status === 'ERROR').sort((a, b) => b.start - a.start);
    return errs[0] ?? t.spans.find((x) => x.svc === 'inventory' && x.kind === 'SERVER') ?? t.spans.find((x) => !x.parentId) ?? t.spans[0];
  }

  drawScreens() {
    const svcColors = Object.fromEntries(Object.entries(SVC).map(([k, s]) => [k, s.color]));
    if (this.dirty) {
      const t = this.selected ? this.backend.get(this.selected) : null;
      let note = '';
      if (t) {
        const root = t.spans.find((x) => !x.parentId);
        if (!root) note = 'spans still arriving: the root span ends (and arrives) last';
        else if (root.svc !== 'frontend') note = `only a piece: this trace starts in ${root.service} (no traceparent came in)`;
      } else if (this.tail) note = 'tail sampling: traces appear after decision_wait';
      drawWaterfall(this.screens.waterfall, { trace: t, live: this.follow, note, focus: t ? this.focusOf(t) : null, svcColors, ms: MS });
      drawDiary(this.screens.diary, { lines: this.logs.map((l) => ({ ...l, time: this.wallClock(l.t) })), selected: this.selected, ids: this.logIds });
      this.dirty = false;
    }
    drawGauges(this.screens.gauges, { ...this.gd, inflight: this.inflight, rateHist: this.rateHist, errHist: this.errHist, series: this.adv ? this.series.size : null, ms: MS });
  }

  /** The time a diary line shows: a made-up morning clock, in the screens' scaled milliseconds. */
  wallClock(t) {
    const ms = 10 * 3600000 + 42 * 60000 + Math.round(t * MS);
    const p = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');
    return `${p(ms / 3600000 % 24)}:${p(ms / 60000 % 60)}:${p(ms / 1000 % 60)}.${p(ms % 1000, 3)}`;
  }

  refreshLabels() {
    for (const s of Object.values(this.svc)) {
      let text = `${s.icon} ${s.name}`;
      if (s.name === 'checkout' && this.noName) text += '\n🏷️ service.name missing → unknown_service';
      if (s.name === 'inventory' && this.mid) text += this.manual ? '\n✍️ manual span: ON' : '\n🧩 auto-instrumented';
      if (s.name === 'payment' && (this.slow || this.errors)) text += `\n${this.slow ? '🐢 slow ' : ''}${this.errors ? '💥 failing' : ''}`;
      s.label.setText(text);
    }
    this.gateLabel.setText(this.adv ? `👥 Visitors · 🎲 head sampling ${Math.round(this.ratio * 100)}%` : '👥 Visitors');
    this.collectorLabel.setText(`🏭 OTel Collector${this.tail ? '\n🎯 tail sampling ON' : ''}`);
    this.trayLabel.setText(this.batchOn ? `🧺 batch: ${this.tray.length}/${BATCH_SIZE}` : '🧺 batch: OFF');
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🚶 Visitors (requests)</h4>
      <div class="btns"><button data-a="rate-">−</button><span class="count" data-v="rate"></span><button data-a="rate+">+</button>
        <button data-a="burst">🚶 Send 10 now</button></div>
      <h4>💳 Trouble at the payment shop</h4>
      <div class="btns"><button data-a="slow" data-v="slow"></button><button data-a="errors" data-v="errors"></button></div>
      ${mid ? `<h4>🔗 Context propagation · ✍️ instrumentation</h4>
      <div class="btns"><button data-a="prop" data-v="prop"></button><button data-a="manual" data-v="manual"></button></div>
      <div class="note" data-v="tp"></div>` : ''}
      ${adv ? `<h4>🎲 Sampling</h4>
      <div class="btns"><button data-a="ratio" data-v="ratio"></button><button data-a="tail" data-v="tail"></button></div>
      <h4>🏭 Collector · 🏷️ attributes</h4>
      <div class="btns"><button data-a="batch" data-v="batch"></button><button data-a="userid" data-v="userid"></button><button data-a="noname" data-v="noname"></button></div>` : ''}
      <h4>📒 Diary: click a line to see its trace</h4>
      <div class="btns"><button data-a="logids" data-v="logids"></button><button data-a="live" data-v="live"></button></div>
      <div data-v="diary"></div>
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>What</th><th>Now</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note">Times are scaled: one lab second shows as ${MS} ms.</div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.diaryKey = '';
    this.refreshPanel();
  }

  action(a, data = {}) {
    const toast = this.ctx.toast;
    if (SWITCHES[a]) {
      const [key, , , onToast, offToast, onKind, offKind] = SWITCHES[a];
      this[key] = !this[key];
      toast(this[key] ? onToast : offToast, this[key] ? onKind : offKind);
    }
    switch (a) {
      case 'rate+': if (this.rateIdx < SPAWN.length - 1) this.rateIdx++; break;
      case 'rate-': if (this.rateIdx > 0) this.rateIdx--; break;
      case 'burst': this.burst += 10; this.stats.burstSent += 10; break;
      case 'live':
        this.follow = !this.follow;
        if (this.follow) this.selected = this.order.slice().reverse().find((id) => this.backend.get(id).spans.some((s) => !s.parentId)) ?? null;
        break;
      case 'jump': this.jump(data.t); break;
      case 'ratio':
        this.ratioIdx = (this.ratioIdx + 1) % RATIOS.length;
        toast(`🎲 Head sampling: ParentBased(TraceIdRatioBased(${this.ratio})). ${this.ratio < 1 ? 'Unsampled visitors walk without footprints; the gauges still count them.' : 'Every trace is kept.'}`);
        break;
      case 'tail':
        if (!this.tail) {
          // hand on what was waiting, as if every pending trace were kept
          for (const p of this.pendingTail.values()) for (const s of p.spans) this.toBatch(s);
          this.pendingTail.clear();
        } else if (this.ratio < 1) toast('Tip: tail sampling sees only what head sampling kept. Set head sampling back to 100%.', 'warn');
        break;
      case 'batch': if (!this.batchOn) this.flushTray(); break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    if (['batch', 'tail'].includes(a) && !this.adv) toast('The Collector appears at the Advanced level.');
    this.refreshLabels();
    this.dirty = true;
    this.refreshPanel();
  }

  /** A diary line was clicked: show its trace, or say why it cannot be shown. */
  jump(id) {
    const toast = this.ctx.toast;
    if (!id) { toast('🚫 This line has no trace id (trace ids in logs were off), so it cannot lead to a trace.', 'warn'); return; }
    if (this.backend.has(id)) {
      this.selected = id;
      this.follow = false;
      this.stats.jumped++;
      toast(`🔭 The wall shows trace ${short(id)} now (pinned). Press "Follow live" to go back.`, 'good');
      return;
    }
    const info = this.traceInfo.get(id);
    if (info && !info.sampled) toast('🎲 That trace was not sampled: no spans were kept, but the log line still knows its trace id.', 'warn');
    else if (info?.fate === 'dropped') toast('🎯 Tail sampling dropped that trace, so the backend never got it.', 'warn');
    else if (info?.fate === 'stored') toast('🗄️ That trace is older than the 40 the backend keeps here.', 'warn');
    else toast('⏳ That trace is still on its way: spans are sent when they end.');
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    if (this.tray.length !== this.trayShown) { this.trayShown = this.tray.length; this.refreshLabels(); }
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('rate', (n) => { n.textContent = `${(1 / SPAWN[this.rateIdx]).toFixed(1)}/s`; });
    for (const [a, [key, on, off]] of Object.entries(SWITCHES)) set(a, (n) => toggle(n, this[key], this[key] ? on : off));
    set('tp', (n) => { n.textContent = this.propagate ? `Last traceparent sent: ${this.lastTraceparent || '(none yet)'}` : 'No traceparent is sent: every shop starts its own trace.'; });
    set('ratio', (n) => toggle(n, this.ratio < 1, `🎲 Head sampling: ${Math.round(this.ratio * 100)}%`));
    set('live', (n) => toggle(n, this.follow, this.follow ? '● Following live' : '▶ Follow live'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    // the diary: rebuilt only when it changes, so a click is never lost to a redraw
    const key = `${this.logSeq}|${this.selected}`;
    if (key !== this.diaryKey) {
      this.diaryKey = key;
      set('diary', (n) => {
        n.innerHTML = this.logs.slice(-7).reverse().map((l) => {
          const color = l.level === 'ERROR' ? '#e5484d' : l.level === 'WARN' ? '#e07b00' : '#2fb36d';
          const sel = l.traceId && l.traceId === this.selected ? 'background:#fff3c4;' : '';
          return `<button data-a="jump" data-t="${l.traceId ?? ''}" style="display:block;width:100%;margin:2px 0;text-align:left;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${sel}">` +
            `<b style="color:${color}">${l.level}</b> ${l.svc}: ${l.msg} · <span style="color:#2f7de1">${l.traceId ? short(l.traceId) : 'no trace id'}</span></button>`;
        }).join('') || '<div class="note">No log lines yet.</div>';
      });
    }
    const gd = this.gd, st = this.stats;
    const fmt = (v) => (v == null ? '—' : Math.round(v));
    const rows = [
      ['🚶 Requests done', st.requests],
      ['👣 Traces on the wall', st.tracesStored],
      ['📊 Rate · errors', `${gd.rate.toFixed(1)}/s · ${Math.round(gd.errPct)}%`],
      ['⏱️ p50 · p95 · p99 (ms)', `${fmt(gd.p50)} · ${fmt(gd.p95)} · ${fmt(gd.p99)}`],
    ];
    if (this.mid) rows.push(['✂️ Trace pieces (broken)', st.brokenTraces]);
    if (this.adv) {
      rows.push(['📤 Spans sent · exports', `${st.spansSent} · ${st.exports}`]);
      rows.push(['🎲 Requests not sampled', st.headDropped]);
      rows.push(['🎯 Tail: errors kept · dropped', `${st.tailKeptErrors} · ${st.tailDropped}`]);
      rows.push(['📈 Metric time series', st.series]);
    }
    set('table', (n) => { n.innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join(''); });
  }
}
