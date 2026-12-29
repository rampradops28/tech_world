// The API Gateway district: a walled town with a live, simplified API gateway running inside it.
// Visitors = requests, the wall and its gate = the gateway (TLS, size limit, CORS, rate limit, token check), the
// signpost = the router, the three streets = three services (orders, users, search), each with three houses =
// instances, the nurse's tower = active health checks, fuse boxes = circuit breakers, the shelf = the edge cache.
// The look lives in models.js, the words in content.js.
//
// Three levels show more of the town and the Control Room:
//   basic         visitors, TLS padlocks, routing by path (404 for unknown paths), round robin, health checks, 502
//   intermediate  + request-id tickets, the token check (401) and service authorization (403), the coin bucket
//                   (token bucket, 429), CORS preflights answered at the gate, the 1 MB body limit (413), /v2 (404)
//   advanced      + a slow instance and the 2 s / 10 s timeout (504), retries for idempotent requests, the orders
//                   database failing (500), circuit breakers (503 fail fast, half-open trial), least connections,
//                   the edge cache (HIT), no healthy instance (503)
//
// What is simplified (and said so on the cards where it matters):
//   - every gateway check happens at two spots: the gate (TLS, size, CORS, rate limit, token) and the signpost
//     (route, cache, breaker, choosing an instance); a real gateway does all of it in one pass, in its own order
//   - one token bucket for everybody (real limits are usually per client); 10 tokens, refilled at 2 a second
//   - health checks every 1.5 s: out after 3 failures in a row, back after 2 successes; a down house refuses
//     connections at once (502), and the health check does not see the database (so a 500-ing service stays "healthy")
//   - the breaker counts 5 failures in a row per service (502, 504 and 500 count; 403 is a healthy answer), stays
//     open 6 s, then lets one trial through; Envoy's similar feature, outlier detection, works per instance
//   - a refused connection is a 502 and no healthy instance a 503 (NGINX answers 502 for both, Envoy 503 for both;
//     Envoy also ignores health checks while fewer than half its instances are healthy: its "panic" mode)
//   - retries: at most one more try, on another house; a refused connection is retried for any method (the request
//     never arrived), a timeout or a 500 only for GET (idempotent)
//   - when a timeout fires the gateway stops waiting; the slow house is shown as done with that visitor too
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeVisitor, makePing, buildGround, buildWall, buildBanner, buildSignpost, buildHouse, buildTower, buildBooth,
  buildBucket, buildDesk, buildFuseBox, buildShelf,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const GATE_X = -15, GATE_Z = -2, GATE_HALF = 2;
const SPAWN_X = -28;
const SIGN_X = -4;
const ROW_Z = [-16, -5, 6];                    // the three streets (orders, users, search)
const LANE_Z = ROW_Z.map((z) => z + 3.3);      // the road in front of each street's houses
const HOUSE_X = [11, 17, 23];
const LANE_X0 = 5;
const TOWER = [-10, -10], BOOTH = [-12.6, -5.7], BUCKET = [-17.8, 1.9], DESK = [-12, 1.7], SHELF = [-6.5, 2.3];
const FUSE_X = 6.6;

// ---- timing and limits (seconds of simulated time) ----
const WALK = 5.5;                  // a visitor's walking speed
const GATE_PAUSE = 0.35;
const HC_EVERY = 1.5, HC_FLIGHT = 0.5, UNHEALTHY_AFTER = 3, HEALTHY_AFTER = 2;
const BUCKET_CAP = 10, REFILL = 2;
const BODY_LIMIT = 1;              // MB
const SLOW_TIME = 3.5;
const BREAK_AFTER = 5, COOL_DOWN = 6;
const CACHE_TTL = 10;
const MAX_VISITORS = 45;
const RATES = [0.5, 1, 1.5, 2, 3, 4];

const SERVICES = [
  { name: 'orders', color: 0xff7043 },
  { name: 'users', color: 0x42a5f5 },
  { name: 'search', color: 0x43a047 },
];
const ALLOWED_ORIGIN = 'https://shop.example.com';
const WORDS = ['books', 'pens', 'maps'];
const GREEN = 0x2fe06d, RED = 0xff3b3b, AMBER = 0xffb300, CYAN = 0x7cf0ff;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const REASON = {
  200: 'OK', 201: 'Created', 204: 'No Content', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  413: 'Content Too Large', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway',
  503: 'Service Unavailable', 504: 'Gateway Timeout',
};
const CODES = [200, 201, 204, 401, 403, 404, 413, 429, 500, 502, 503, 504];
const rid = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');

export default {
  content,
  diagrams,
  build: (ctx) => new GatewayDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the town, just inside the wall
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🚪 One front door\n(many services behind it)', '🪣 Empty bucket = 429\n(come back after Retry-After)', '🔁 Retry only what is safe\n(GET yes, POST no)'],
    labLook: [0, 1.5, -4],
    // the Try-it actions a practical runs by itself (they only add visitors; the switches are left to you)
    autoTry: ['burst', 'stray', 'upload', 'preflight', 'v2'],
  },
};

class GatewayDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.visitors = [];
    this.pings = [];
    this.pingMats = { go: this.h.ownMat(CYAN, { emissive: CYAN, emissiveIntensity: 2 }),
      ok: this.h.ownMat(GREEN, { emissive: GREEN, emissiveIntensity: 2 }), bad: this.h.ownMat(RED, { emissive: RED, emissiveIntensity: 2 }) };

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.midGroup = new THREE.Group();
    this.advGroup = new THREE.Group();
    this.g.add(this.midGroup, this.advGroup);
    this.buildSite();
    this.buildGate();
    this.buildSignpost();
    this.buildStreets();
    this.buildTower();
    this.buildGateHelpers();
    this.buildResilience();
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
    this.static.add(buildGround(G, { gateX: GATE_X, gateZ: GATE_Z, signX: SIGN_X, lanes: LANE_Z, laneX0: LANE_X0, laneX1: HOUSE_X[2] }));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 90;
    for (const [x, z] of [[-27, -22], [-22, -15], [-26, 9], [27, -22], [27, 9]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    this.label('🌍 The internet\n(visitors come from here)', -25, G + 3.2, -2, 'reverseproxy', { scale: 0.008 });
  }

  buildGate() {
    const { ctx, G } = this;
    const zMin = -24, zMax = 11.5;
    this.static.add(buildWall(G, GATE_X, GATE_Z, GATE_HALF, zMin, zMax));
    ctx.addCollider(GATE_X - 0.6, zMin, GATE_X + 0.6, GATE_Z - GATE_HALF);
    ctx.addCollider(GATE_X - 0.6, GATE_Z + GATE_HALF, GATE_X + 0.6, zMax);
    const banner = buildBanner('🏰 API GATEWAY · api.example.com', G, { height: 0.8 });
    banner.position.set(GATE_X, G + 5.25, GATE_Z);
    this.g.add(banner);
    this.pick(this.g, 'overview', 1.6, 1.2, banner.userData.width, GATE_X, G + 5.25, GATE_Z);
    this.pick(this.g, 'tls', 1.2, 1.4, 1.4, GATE_X - 0.8, G + 4.3, GATE_Z);
    this.pick(this.g, 'reverseproxy', 1.6, 5.6, 2, GATE_X, G + 2.8, GATE_Z - GATE_HALF - 0.9);
    this.pick(this.g, 'reverseproxy', 1.6, 5.6, 2, GATE_X, G + 2.8, GATE_Z + GATE_HALF + 0.9);
    this.gateLabel = this.label('🔒 HTTPS ends here', GATE_X - 1.4, G + 6.6, GATE_Z, 'tls', { scale: 0.007 });
  }

  buildSignpost() {
    const { ctx, G } = this;
    const boards = SERVICES.map((s, i) => {
      const dir = [LANE_X0 - SIGN_X, LANE_Z[i] - GATE_Z];
      return { text: `/api/v1/${s.name}/ ▶`, back: `◀ /api/v1/${s.name}/`, dir, color: hex(s.color) };
    });
    const post = buildSignpost(G, boards);
    post.position.set(SIGN_X, 0, GATE_Z + 1.9);
    this.g.add(post);
    ctx.addCollider(SIGN_X - 0.3, GATE_Z + 1.6, SIGN_X + 0.3, GATE_Z + 2.2);
    this.pick(this.g, 'routing', 1, 4.4, 1, SIGN_X, G + 2.2, GATE_Z + 1.9);
    this.signLabel = this.label('🪧 Routes (prefix match, strip /api/v1)', SIGN_X, G + 4.9, GATE_Z + 1.9, 'routing', { scale: 0.0068 });
  }

  buildStreets() {
    const { ctx, G } = this;
    this.services = SERVICES.map((s, si) => {
      const insts = HOUSE_X.map((x, i) => {
        const m = buildHouse(s.color, G);
        m.group.position.set(x, 0, ROW_Z[si]);
        this.g.add(m.group);
        this.pick(m.group, 'loadbalance', 3.6, 3.8, 3.2, 0, G + 1.9, 0);
        ctx.addCollider(x - 1.9, ROW_Z[si] - 1.7, x + 1.9, ROW_Z[si] + 1.7);
        const label = this.label('', x, G + 5.3, ROW_Z[si], 'health', { scale: 0.0062, far: 28 });
        return {
          s: si, i, x, z: ROW_Z[si], ...m, label, lampWorld: m.lampPos.clone().add(new THREE.Vector3(x, 0, ROW_Z[si])),
          door: new THREE.Vector3(x, 0, ROW_Z[si] + 2.0),
          up: true, healthy: true, fails: 0, passes: 0, active: 0,
        };
      });
      const street = this.label(`🏘️ ${s.name} service · 3 instances`, HOUSE_X[1], G + 7, ROW_Z[si] - 1.5, 'loadbalance', { scale: 0.0085, bg: hex(s.color), far: 45 });
      return { ...s, si, prefix: `/api/v1/${s.name}/`, insts, rr: 0, street, ok: 0, err: 0, breaker: { state: 'closed', fails: 0, until: 0, trial: false } };
    });
  }

  buildTower() {
    const { ctx, G } = this;
    const t = buildTower(G);
    t.group.position.set(TOWER[0], 0, TOWER[1]);
    this.static.add(t.group);
    this.towerMat = t.beaconMat;
    this.towerTop = t.top.clone().add(new THREE.Vector3(TOWER[0], 0, TOWER[1]));
    ctx.addCollider(TOWER[0] - 1.2, TOWER[1] - 1.2, TOWER[0] + 1.2, TOWER[1] + 1.2);
    this.pick(this.g, 'health', 2.4, 6.5, 2.4, TOWER[0], G + 3.2, TOWER[1]);
    this.label(`🩺 Health checks · every ${HC_EVERY} s`, TOWER[0], G + 7.3, TOWER[1], 'health', { scale: 0.0068 });
  }

  /** Shown from Intermediate: the guard's booth, the coin bucket, the stamp desk and the size frame. */
  buildGateHelpers() {
    const { ctx, G } = this;
    const mid = this.midGroup;
    const booth = buildBooth(G);
    booth.group.position.set(BOOTH[0], 0, BOOTH[1]);
    mid.add(booth.group);
    this.boothLight = booth.lightMat;
    this.boothCollider = ctx.addCollider(BOOTH[0] - 0.85, BOOTH[1] - 0.85, BOOTH[0] + 0.85, BOOTH[1] + 0.85);
    this.pick(mid, 'authn', 1.8, 2.8, 1.8, BOOTH[0], G + 1.4, BOOTH[1]);
    this.boothLabel = this.label('', BOOTH[0], G + 3.4, BOOTH[1], 'authn', { scale: 0.0062, parent: mid });

    const bucket = buildBucket(G, BUCKET_CAP);
    bucket.group.position.set(BUCKET[0], 0, BUCKET[1]);
    mid.add(bucket.group);
    this.coins = bucket.coins;
    this.pick(mid, 'ratelimit', 1.4, 2.3, 1.4, BUCKET[0], G + 1.2, BUCKET[1]);
    this.bucketLabel = this.label('', BUCKET[0], G + 3.0, BUCKET[1], 'ratelimit', { scale: 0.0062, parent: mid });

    const desk = buildDesk(G);
    desk.group.position.set(DESK[0], 0, DESK[1]);
    mid.add(desk.group);
    this.stamp = desk.stamp;
    this.deskCollider = ctx.addCollider(DESK[0] - 0.95, DESK[1] - 0.5, DESK[0] + 0.95, DESK[1] + 0.5);
    this.pick(mid, 'requestid', 1.9, 1.4, 1, DESK[0], G + 0.7, DESK[1]);
    this.label('🪪 X-Request-ID stamp', DESK[0], G + 2.1, DESK[1], 'requestid', { scale: 0.0062, parent: mid });
    this.label(`📏 body ≤ ${BODY_LIMIT} MB · 🌐 CORS answered here`, GATE_X - 1.3, G + 2.6, GATE_Z - GATE_HALF - 2.1, 'limits', { scale: 0.006, parent: mid });
  }

  /** Shown at Advanced: a fuse box (circuit breaker) at the start of each street, and the answer shelf (cache). */
  buildResilience() {
    const { ctx, G } = this;
    const adv = this.advGroup;
    this.fuses = this.services.map((svc, si) => {
      const f = buildFuseBox(G);
      f.group.position.set(FUSE_X, 0, ROW_Z[si] + 0.6);
      adv.add(f.group);
      this.pick(adv, 'breaker', 1, 2.9, 0.6, FUSE_X, G + 1.5, ROW_Z[si] + 0.6);
      const label = this.label('', FUSE_X, G + 3.4, ROW_Z[si] + 0.6, 'breaker', { scale: 0.006, parent: adv });
      return { ...f, label };
    });
    const shelf = buildShelf(G, WORDS.length + 1);
    shelf.group.position.set(SHELF[0], 0, SHELF[1]);
    shelf.group.rotation.y = Math.PI;
    adv.add(shelf.group);
    this.jars = shelf.jars;
    this.shelfCollider = ctx.addCollider(SHELF[0] - 1.2, SHELF[1] - 0.4, SHELF[0] + 1.2, SHELF[1] + 0.4);
    this.pick(adv, 'cache', 2.4, 2.1, 0.7, SHELF[0], G + 1.05, SHELF[1]);
    this.shelfLabel = this.label('', SHELF[0], G + 2.7, SHELF[1], 'cache', { scale: 0.0062, parent: adv });
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the town to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.midGroup.visible = this.mid;
    this.advGroup.visible = this.adv;
    this.boothCollider.off = !this.mid;
    this.deskCollider.off = !this.mid;
    this.shelfCollider.off = !this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Clears the town of visitors and puts every setting back to its starting value for the level. */
  reset() {
    for (const r of this.visitors) this.removeVisitor(r);
    for (const p of this.pings) this.g.remove(p.mesh);
    this.visitors = [];
    this.pings = [];
    this.speed = 1;
    this.rateIdx = 1;
    this.spawnT = 0;
    this.burstLeft = 0;
    this.burstT = 0;
    this.hcT = 0;
    this.tokens = BUCKET_CAP;
    this.limitOn = this.mid;
    this.authOn = this.mid;
    this.lb = 'rr';
    this.slow = false;
    this.timeout = 2;
    this.retries = false;
    this.broken = false;
    this.breakerOn = this.adv;
    this.cacheOn = false;
    this.cache = new Map();
    this.warned = {};
    this.codes = Object.fromEntries(CODES.map((c) => [c, 0]));
    for (const svc of this.services) {
      svc.rr = 0; svc.ok = 0; svc.err = 0;
      Object.assign(svc.breaker, { state: 'closed', fails: 0, until: 0, trial: false });
      for (const inst of svc.insts) Object.assign(inst, { up: true, healthy: true, fails: 0, passes: 0, active: 0 });
    }
    this.stats = {
      served: 0, burstSent: 0, rps: RATES[this.rateIdx], s401: 0, s403: 0, s404: 0, s413: 0, s429: 0, s500: 0, s502: 0,
      s503: 0, s504: 0, preflights: 0, healthRemoved: 0, healthRestored: 0, retrySaved: 0, breakerOpened: 0,
      breakerClosed: 0, cacheHits: 0, noHealthy503: 0,
    };
    for (const svc of this.services) { for (const inst of svc.insts) this.refreshInst(inst); this.refreshFuse(svc); }
    this.refreshGateHelpers();
  }

  // =====================================================================
  // visitors (requests)
  // =====================================================================
  /** A new visitor at the left edge. `kind`: normal, stray (unknown path), v2, upload (5 MB) or preflight. */
  spawn(kind = 'normal', opts = {}) {
    if (this.visitors.length >= MAX_VISITORS) return null;
    const r = { id: rid(), kind, size: 0.002, token: true, role: 'user', tries: 1, tried: new Set(), retried: false, trial: false };
    const roll = Math.random();
    if (kind === 'stray') Object.assign(r, { method: 'GET', path: '/api/v1/pets/7', color: 0xb0bec5 });
    else if (kind === 'v2') Object.assign(r, { method: 'GET', path: '/api/v2/orders/42', color: 0xb0bec5 });
    else if (kind === 'upload') Object.assign(r, { method: 'POST', path: '/api/v1/orders/import', size: 5, color: SERVICES[0].color });
    else if (kind === 'preflight') Object.assign(r, { method: 'OPTIONS', path: '/api/v1/orders/', origin: opts.origin, color: 0xffffff });
    else {
      const si = roll < 0.4 ? 0 : roll < 0.7 ? 1 : 2;
      const n = 10 + Math.floor(Math.random() * 90);
      const post = si !== 2 && Math.random() < 0.3;
      const path = si === 2 ? `/api/v1/search/?q=${WORDS[Math.floor(Math.random() * WORDS.length)]}`
        : post ? `/api/v1/${SERVICES[si].name}/` : `/api/v1/${SERVICES[si].name}/${n}`;
      Object.assign(r, { method: post ? 'POST' : 'GET', path, color: SERVICES[si].color });
      if (this.mid) { r.token = Math.random() < 0.85; r.role = Math.random() < 0.25 ? 'admin' : 'user'; }
    }
    const mesh = makeVisitor(r.color);
    if (kind === 'upload') mesh.crate.visible = true;
    if (kind === 'preflight') mesh.flag.visible = true;
    const z0 = GATE_Z - 7 + Math.random() * 12;
    mesh.position.set(SPAWN_X, this.G, z0);
    const lbl = this.ctx.makeLabel(this.tagText(r), { scale: 0.0048, fontSize: 40, pad: 10, near: 3, far: 16 });
    lbl.position.y = 2.0;
    mesh.add(lbl);
    this.g.add(mesh);
    this.ctx.addInteractable(mesh, kind === 'preflight' ? 'cors' : kind === 'upload' ? 'limits' : 'overview');
    Object.assign(r, { mesh, lbl, jit: (Math.random() - 0.5) * 1.6, bob: Math.random() * 6, phase: 'in', wait: 0 });
    r.wps = [new THREE.Vector3(GATE_X - 2.2, 0, GATE_Z + r.jit)];
    this.visitors.push(r);
    return r;
  }

  tagText(r, extra = '') {
    const who = r.kind === 'preflight' ? `🌐 ${r.origin.replace('https://', '')}\n` : '';
    const id = r.stamped ? `🪪 ${r.id}\n` : '';
    return `${who}${id}${r.method} ${r.path}${extra}`;
  }

  removeVisitor(r) {
    this.g.remove(r.mesh);
    r.lbl.dispose();
    this.ctx.removeInteractable(r.mesh);
  }

  /** Walks along the waypoints; true once the last one is reached. */
  walk(r, dt) {
    let step = WALK * dt;
    const p = r.mesh.position;
    while (step > 0 && r.wps.length) {
      const t = r.wps[0];
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d <= step) { p.x = t.x; p.z = t.z; r.wps.shift(); step -= d; continue; }
      p.x += dx / d * step;
      p.z += dz / d * step;
      r.mesh.rotation.y = Math.atan2(dx, dz);
      step = 0;
    }
    return r.wps.length === 0;
  }

  /** The way from a house door back out through the gate. */
  wayOut(r, from) {
    const w = [];
    if (from === 'house') {
      const svc = this.services[r.inst.s];
      w.push(new THREE.Vector3(r.inst.x, 0, LANE_Z[svc.si]), new THREE.Vector3(LANE_X0, 0, LANE_Z[svc.si] + r.jit * 0.4));
    }
    if (from !== 'gate') w.push(new THREE.Vector3(SIGN_X - 1, 0, GATE_Z + r.jit), new THREE.Vector3(GATE_X + 2, 0, GATE_Z + r.jit));
    w.push(new THREE.Vector3(GATE_X - 2.5, 0, GATE_Z + r.jit), new THREE.Vector3(SPAWN_X, 0, GATE_Z - 7 + Math.random() * 12));
    return w;
  }

  /** The visitor has an answer: show it above its head and send it home. */
  respond(r, code, note = '', from = 'house') {
    this.codes[code]++;
    const ok = code < 400;
    if (code === 200 || code === 201) {
      this.stats.served++;
      if (r.retried) this.stats.retrySaved++;
    }
    const k = `s${code}`;
    if (k in this.stats) this.stats[k]++;
    if (r.svc) { if (code < 500) r.svc.ok++; else r.svc.err++; }
    // a half-open trial that never reached a house (e.g. no healthy instance) frees the trial slot
    if (r.trial && r.svc && r.svc.breaker.state === 'half') r.svc.breaker.trial = false;
    r.trial = false;
    r.lbl.setText(`${ok ? '✅' : '⛔'} ${code} ${REASON[code]}${note ? `\n${note}` : ''}${r.stamped ? `\n🪪 ${r.id}` : ''}`);
    r.mesh.visible = true;
    r.phase = 'out';
    r.wps = this.wayOut(r, from);
  }

  /** At the gate: the checks of the edge, in this order: CORS preflight, size, rate limit, token. */
  atGate(r) {
    if (r.kind === 'preflight') {
      const allowed = r.origin === ALLOWED_ORIGIN;
      this.stats.preflights++;
      this.respond(r, 204, allowed ? `Access-Control-Allow-Origin: ${ALLOWED_ORIGIN}` : 'no matching Access-Control-Allow-Origin\n→ the browser blocks the call', 'gate');
      if (!allowed) r.lbl.setText(`⛔ 204, no matching Allow-Origin\n${r.origin.replace('https://', '')} is not allowed\n→ the browser blocks the call`);
      return;
    }
    if (r.size > BODY_LIMIT) { this.respond(r, 413, `${r.size} MB > ${BODY_LIMIT} MB limit`, 'gate'); return; }
    if (this.limitOn) {
      if (this.tokens >= 1) this.tokens -= 1;
      else { this.respond(r, 429, 'Retry-After: 1', 'gate'); this.flash('bucket'); return; }
    }
    if (this.authOn && !r.token) { this.respond(r, 401, 'no valid token', 'gate'); this.flash('booth'); return; }
    // accepted: TLS is ended here, and from Intermediate it gets its request id
    r.mesh.lock.visible = false;
    if (this.mid) { r.stamped = true; this.stampT = 0.3; }
    r.lbl.setText(this.tagText(r));
    r.phase = 'toSign';
    r.wps = [new THREE.Vector3(GATE_X + 2, 0, GATE_Z + r.jit), new THREE.Vector3(SIGN_X - 1, 0, GATE_Z + r.jit)];
  }

  /** At the signpost: the router. Route by prefix, then cache, breaker and choosing an instance. */
  atSign(r) {
    const svc = this.services.find((s) => r.path.startsWith(s.prefix));
    if (!svc) { this.respond(r, 404, 'no route matches', 'sign'); return; }
    r.svc = svc;
    const fwd = r.path.replace('/api/v1', '');
    if (this.adv && this.cacheOn && r.method === 'GET' && svc.name === 'search') {
      const exp = this.cache.get(r.path);
      if (exp && exp > this.time) { this.stats.cacheHits++; this.respond(r, 200, '🗄️ X-Cache-Status: HIT', 'sign'); return; }
    }
    if (this.adv && this.breakerOn) {
      const b = svc.breaker;
      if (b.state === 'open' || (b.state === 'half' && b.trial)) { this.respond(r, 503, `🧯 ${svc.name} breaker open: fail fast`, 'sign'); return; }
      if (b.state === 'half') { b.trial = true; r.trial = true; }
    }
    const inst = this.choose(svc, r.tried);
    if (!inst) { this.stats.noHealthy503++; this.respond(r, 503, `no healthy ${svc.name} instance`, 'sign'); return; }
    this.sendTo(r, inst, true);
    r.lbl.setText(this.tagText(r, `\n→ ${svc.name} #${inst.i + 1} ${fwd}`));
  }

  /** Load balancing over the instances the gateway thinks are healthy. */
  choose(svc, tried) {
    const ok = svc.insts.filter((i) => i.healthy && !tried.has(i));
    if (!ok.length) return null;
    if (this.lb === 'least') {
      let best = ok[0];
      for (const i of ok) if (i.active < best.active) best = i;
      return best;
    }
    for (let n = 0; n < 3; n++) {
      const i = svc.insts[(svc.rr + n) % 3];
      if (ok.includes(i)) { svc.rr = (i.i + 1) % 3; return i; }
    }
    return ok[0];
  }

  sendTo(r, inst, fromSign) {
    const si = inst.s;
    r.inst = inst;
    r.tried.add(inst);
    r.phase = 'toHouse';
    r.wps = fromSign
      ? [new THREE.Vector3(LANE_X0, 0, LANE_Z[si] + r.jit * 0.4), new THREE.Vector3(inst.x, 0, LANE_Z[si]), inst.door.clone()]
      : [new THREE.Vector3(r.mesh.position.x, 0, LANE_Z[si]), new THREE.Vector3(inst.x, 0, LANE_Z[si]), inst.door.clone()];
  }

  idempotent(r) { return r.method === 'GET'; }

  /** One more try on another house, if retries are on and it is safe. Returns true if the visitor was sent on. */
  retry(r, safe) {
    if (!(this.adv && this.retries && safe && r.tries < 2)) return false;
    const next = this.choose(r.svc, r.tried);
    if (!next) return false;
    r.tries++;
    r.retried = true;
    r.mesh.visible = true;
    this.sendTo(r, next, false);
    r.lbl.setText(this.tagText(r, `\n🔁 retry → ${r.svc.name} #${next.i + 1}`));
    this.once('retry', `🔁 Retry: ${r.method} ${r.path} is tried again on ${r.svc.name} #${next.i + 1}.`, 'good');
    return true;
  }

  /** At a house door. A down house refuses the connection; otherwise the visitor goes in. */
  atHouse(r) {
    const inst = r.inst;
    if (!inst.up) {
      this.outcome(r, false);
      this.once('502', `🚪 ${r.svc.name} #${inst.i + 1} is down but still in the rotation: the connection is refused (502) until the health check takes it out.`, 'warn');
      if (!this.retry(r, true)) this.respond(r, 502, `${r.svc.name} #${inst.i + 1} refused the connection`);
      return;
    }
    inst.active++;
    r.phase = 'inside';
    r.mesh.visible = false;
    r.wait = 0;
    const svc = r.svc;
    if (svc.name === 'orders' && this.broken) { r.need = 0.3; r.result = 500; } else {
      r.need = this.slow && svc.name === 'orders' && inst.i === 0 ? SLOW_TIME : 0.5 + Math.random() * 0.5;
      r.result = this.mid && svc.name === 'users' && r.method === 'POST' && r.role !== 'admin' ? 403 : r.method === 'POST' ? 201 : 200;
    }
    this.refreshInst(inst);
  }

  inside(r, dt) {
    r.wait += dt;
    const inst = r.inst;
    const limit = this.adv ? this.timeout : Infinity;
    if (r.wait >= limit && r.need > limit) {
      inst.active--;
      this.refreshInst(inst);
      this.outcome(r, false);
      this.once('504', `⏱️ ${r.svc.name} #${inst.i + 1} did not answer within ${this.timeout} s: 504 Gateway Timeout.`, 'warn');
      if (!this.retry(r, this.idempotent(r))) this.respond(r, 504, `no answer within ${this.timeout} s`);
      return;
    }
    if (r.wait < r.need) return;
    inst.active--;
    this.refreshInst(inst);
    if (r.result === 500) {
      this.outcome(r, false);
      if (!this.retry(r, this.idempotent(r))) this.respond(r, 500, `${r.svc.name}'s database is down`);
      return;
    }
    this.outcome(r, true);
    if (this.cacheOn && r.svc.name === 'search' && r.method === 'GET') this.cache.set(r.path, this.time + CACHE_TTL);
    this.respond(r, r.result, r.result === 403 ? 'role "admin" needed (checked by the service)'
      : this.cacheOn && r.svc.name === 'search' ? '🗄️ X-Cache-Status: MISS (now kept 10 s)' : '');
  }

  /** What the circuit breaker learns from a house's answer: ok, or a failure (502, 504, 500). */
  outcome(r, ok) {
    const svc = r.svc, b = svc.breaker;
    if (!(this.adv && this.breakerOn)) return;
    if (r.trial) {
      r.trial = false;
      b.trial = false;
      if (ok) {
        b.state = 'closed';
        b.fails = 0;
        this.stats.breakerClosed++;
        this.ctx.toast(`✅ The half-open trial to ${svc.name} succeeded: the breaker closes and traffic flows again.`, 'good');
      } else {
        b.state = 'open';
        b.until = this.time + COOL_DOWN;
        this.ctx.toast(`🧯 The trial to ${svc.name} failed: the breaker opens again for ${COOL_DOWN} s.`, 'bad');
      }
      this.refreshFuse(svc);
      return;
    }
    if (b.state !== 'closed') return;
    if (ok) { b.fails = 0; return; }
    b.fails++;
    if (b.fails >= BREAK_AFTER) {
      b.state = 'open';
      b.until = this.time + COOL_DOWN;
      this.stats.breakerOpened++;
      this.ctx.toast(`🧯 ${BREAK_AFTER} ${svc.name} failures in a row: the breaker OPENS. For ${COOL_DOWN} s the gate answers 503 at once.`, 'bad');
    }
    this.refreshFuse(svc);
  }

  // =====================================================================
  // health checks
  // =====================================================================
  healthChecks() {
    for (const svc of this.services) {
      for (const inst of svc.insts) {
        const mesh = new THREE.Mesh(this.pingGeo ??= makePing().geometry, this.pingMats.go);
        mesh.position.copy(this.towerTop);
        this.g.add(mesh);
        this.pings.push({ mesh, inst, t: 0, done: false });
      }
    }
  }

  checked(inst, up) {
    const name = `${this.services[inst.s].name} #${inst.i + 1}`;
    if (up) {
      inst.fails = 0;
      inst.passes++;
      if (!inst.healthy && inst.passes >= HEALTHY_AFTER) {
        inst.healthy = true;
        this.stats.healthRestored++;
        this.ctx.toast(`💚 Health check: ${name} answered ${HEALTHY_AFTER} checks in a row. It is back in the rotation.`, 'good');
      }
    } else {
      inst.passes = 0;
      inst.fails++;
      if (inst.healthy && inst.fails >= UNHEALTHY_AFTER) {
        inst.healthy = false;
        this.stats.healthRemoved++;
        this.ctx.toast(`🩺 Health check: ${name} failed ${UNHEALTHY_AFTER} checks in a row. It is taken out of the rotation.`, 'warn');
      }
    }
    this.refreshInst(inst);
  }

  // =====================================================================
  // the simulation
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      // new visitors, at the chosen rate, plus any crowd still to send
      this.spawnT += dt;
      const every = 1 / RATES[this.rateIdx];
      while (this.spawnT >= every) { this.spawnT -= every; this.spawn(); }
      if (this.burstLeft > 0) {
        this.burstT += dt;
        while (this.burstT >= 0.12 && this.burstLeft > 0) { this.burstT -= 0.12; this.burstLeft--; this.spawn(); }
      }
      if (this.limitOn) this.tokens = Math.min(BUCKET_CAP, this.tokens + REFILL * dt);
      this.hcT += dt;
      if (this.hcT >= HC_EVERY) { this.hcT -= HC_EVERY; this.healthChecks(); }
      for (const svc of this.services) {
        const b = svc.breaker;
        if (b.state === 'open' && this.time >= b.until) {
          b.state = 'half';
          b.trial = false;
          this.ctx.toast(`🟠 ${svc.name}'s breaker is HALF-OPEN: the next request is let through as a trial.`, 'warn');
          this.refreshFuse(svc);
        }
      }
      for (const [k, exp] of this.cache) if (exp <= this.time) this.cache.delete(k);
      this.stepVisitors(dt);
    }
    this.animate(dt, dtReal);
  }

  stepVisitors(dt) {
    for (let n = this.visitors.length - 1; n >= 0; n--) {
      const r = this.visitors[n];
      switch (r.phase) {
        case 'in': if (this.walk(r, dt)) { r.phase = 'gate'; r.wait = 0; } break;
        case 'gate': r.wait += dt; if (r.wait >= GATE_PAUSE) this.atGate(r); break;
        case 'toSign': if (this.walk(r, dt)) this.atSign(r); break;
        case 'toHouse': if (this.walk(r, dt)) this.atHouse(r); break;
        case 'inside': this.inside(r, dt); break;
        case 'out':
          if (r.mesh.position.x < GATE_X - 0.5) r.mesh.lock.visible = true;
          if (this.walk(r, dt)) { this.removeVisitor(r); this.visitors.splice(n, 1); }
          break;
        default: break;
      }
    }
  }

  animate(dt, dtReal) {
    const t = this.clock, G = this.G;
    for (const r of this.visitors) {
      const moving = r.phase !== 'gate' && r.phase !== 'inside' && dt > 0;
      if (moving) r.bob += dtReal * 12;
      r.mesh.position.y = G + (moving ? Math.abs(Math.sin(r.bob)) * 0.12 : 0);
    }
    // health-check knocks fly to each house's lamp and turn green (answered) or red (no answer)
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.t += dt / HC_FLIGHT;
      if (!p.done) {
        const k = Math.min(1, p.t);
        p.mesh.position.lerpVectors(this.towerTop, p.inst.lampWorld, k);
        p.mesh.position.y += Math.sin(k * Math.PI) * 2;
        if (k >= 1) { p.done = true; p.mesh.material = p.inst.up ? this.pingMats.ok : this.pingMats.bad; this.checked(p.inst, p.inst.up); }
      } else {
        p.mesh.scale.setScalar(Math.max(0.01, 1 + (p.t - 1) * 2));
        if (p.t >= 1.5) { this.g.remove(p.mesh); this.pings.splice(i, 1); }
      }
    }
    this.towerMat.emissiveIntensity = this.hcT < 0.3 ? 3 : 1.2;
    for (const svc of this.services) {
      for (const inst of svc.insts) {
        inst.smoke.userData.active = !inst.up;
        inst.smoke.update(dtReal);
        // a house the gateway still sends visitors to while it is down blinks amber
        if (!inst.up && inst.healthy) inst.lampMat.emissiveIntensity = Math.sin(t * 10) > 0 ? 2.6 : 0.3;
      }
    }
    if (this.mid) {
      const n = Math.floor(this.tokens);
      this.coins.forEach((c, i) => { c.visible = !this.limitOn || i < n; });
      this.stamp.position.y = this.G + 1.05 + (this.stampT > 0 ? 0.25 : 0);
      if (this.stampT > 0) this.stampT -= dtReal;
      if (this.boothFlash > 0) {
        this.boothFlash -= dtReal;
        this.boothLight.color.setHex(this.boothFlash > 0 ? RED : (this.authOn ? GREEN : 0x8f9aa8));
        this.boothLight.emissive.copy(this.boothLight.color);
      }
      this.refreshGateHelpers(true);
    }
    if (this.adv) {
      this.jars.forEach((j, i) => { j.visible = this.cacheOn && i < this.cache.size; });
      for (const svc of this.services) {
        const f = this.fuses[svc.si];
        if (svc.breaker.state === 'half') f.lampMat.emissiveIntensity = Math.sin(t * 8) > 0 ? 2.6 : 0.4;
      }
    }
  }

  flash(which) {
    if (which === 'booth') this.boothFlash = 0.6;
  }

  once(key, msg, kind) {
    if (this.warned[key]) return;
    this.warned[key] = true;
    this.ctx.toast(msg, kind);
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshInst(inst) {
    const name = `${this.services[inst.s].name} #${inst.i + 1}`;
    const c = inst.healthy ? (inst.up ? GREEN : AMBER) : RED;
    inst.lampMat.color.setHex(c);
    inst.lampMat.emissive.setHex(c);
    inst.lampMat.emissiveIntensity = 2.2;
    inst.wallMat.color.setHex(inst.up ? 0xfff6e8 : 0x7d828c);
    inst.winMat.emissiveIntensity = inst.up ? 0.6 : 0;
    inst.winMat.color.setHex(inst.up ? 0xfff1b8 : 0x3a3f48);
    const busy = inst.active ? ` · 🧍${inst.active}` : '';
    const slow = this.slow && inst.s === 0 && inst.i === 0 ? ' 🐢' : '';
    let state;
    if (inst.up && inst.healthy) state = '🟢 in rotation';
    else if (inst.up) state = `🔴 out · coming back (${inst.passes}/${HEALTHY_AFTER} checks)`;
    else if (inst.healthy) state = `💥 DOWN · still in rotation (${inst.fails}/${UNHEALTHY_AFTER} failed checks)`;
    else state = '💥 DOWN · 🔴 out of rotation';
    inst.label.setText(`${name}${slow}${busy}\n${state}`);
  }

  refreshFuse(svc) {
    const f = this.fuses[svc.si], b = svc.breaker;
    const c = !this.breakerOn ? 0x8f9aa8 : b.state === 'closed' ? GREEN : b.state === 'open' ? RED : AMBER;
    f.lampMat.color.setHex(c);
    f.lampMat.emissive.setHex(c);
    f.lampMat.emissiveIntensity = 2.2;
    f.lever.rotation.x = b.state === 'open' ? 2.4 : 0;
    f.label.setText(!this.breakerOn ? '🧯 breaker off' : b.state === 'closed' ? `🧯 CLOSED · fails ${b.fails}/${BREAK_AFTER}`
      : b.state === 'open' ? '🧯 OPEN · 503 fast' : '🧯 HALF-OPEN · 1 trial');
  }

  refreshGateHelpers(quick = false) {
    if (!this.mid) return;
    this.bucketLabel.setText(this.limitOn ? `🪣 Rate limit · ${Math.floor(this.tokens)}/${BUCKET_CAP} tokens · +${REFILL}/s` : '🪣 Rate limit OFF');
    if (quick) return;
    this.boothLabel.setText(this.authOn ? '🛂 Token check ON\n(no valid token → 401)' : '🛂 Token check OFF');
    this.boothLight.color.setHex(this.authOn ? GREEN : 0x8f9aa8);
    this.boothLight.emissive.copy(this.boothLight.color);
    if (this.adv) this.shelfLabel.setText(this.cacheOn ? `🗄️ Edge cache ON · search answers kept ${CACHE_TTL} s` : '🗄️ Edge cache OFF');
  }

  /** Starts or stops a house. Visitors inside a house that stops lose their connection (502). */
  toggleHouse(si, i) {
    const inst = this.services[si].insts[i];
    inst.up = !inst.up;
    const name = `${this.services[si].name} #${i + 1}`;
    if (!inst.up) {
      for (const r of this.visitors) {
        if (r.phase !== 'inside' || r.inst !== inst) continue;
        inst.active--;
        this.outcome(r, false);
        if (!this.retry(r, this.idempotent(r))) this.respond(r, 502, `${name} reset the connection`);
      }
      this.ctx.toast(`💥 ${name} stopped. Its lamp blinks amber: the gateway does not know yet, and still sends visitors there.`, 'bad');
    } else {
      this.ctx.toast(`🔧 ${name} started again. It is back in the rotation after ${HEALTHY_AFTER} good health checks.`, 'good');
    }
    this.refreshInst(inst);
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const houses = this.services.map((svc) => `<div class="btns"><span class="swatch" style="background:${hex(svc.color)}"></span>${svc.name}
      ${svc.insts.map((inst) => `<button data-a="inst" data-s="${svc.si}" data-i="${inst.i}" data-v="inst${svc.si}${inst.i}"></button>`).join('')}</div>`).join('');
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🧳 Visitors (requests per second)</h4>
      <div class="btns"><button data-a="rate-">−</button><span class="count" data-v="rate"></span><button data-a="rate+">+</button>
        <button data-a="burst">🧳 Send 20 now</button></div>
      <div class="btns"><button data-a="stray">🧭 Lost visitor</button>${mid ? '<button data-a="v2">🔢 /api/v2</button><button data-a="upload">📦 5 MB upload</button><button data-a="preflight">🌐 Preflights</button>' : ''}</div>
      <h4>🏘️ Houses (click to stop or start one)</h4>
      ${houses}
      <div class="note">Lamp: 🟢 in rotation · 🟠 down, but the gateway does not know yet · 🔴 taken out by the health check</div>
      ${mid ? `<h4>🛂 At the gate</h4>
      <div class="btns"><button data-a="limit" data-v="limit"></button><button data-a="auth" data-v="auth"></button></div>` : ''}
      ${adv ? `<h4>🛡️ When services misbehave</h4>
      <div class="btns"><button data-a="slow" data-v="slow"></button><button data-a="timeout" data-v="timeout"></button><button data-a="retry" data-v="retry"></button></div>
      <div class="btns"><button data-a="broken" data-v="broken"></button><button data-a="breaker" data-v="breaker"></button></div>
      <div class="btns"><button data-a="lb" data-v="lb"></button><button data-a="cache" data-v="cache"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Road</th><th>In rotation</th><th>Busy</th><th>OK</th><th>Errors</th>${adv ? '<th>Breaker</th>' : ''}</tr></thead><tbody data-v="table"></tbody></table>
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
      case 'rate+': if (this.rateIdx < RATES.length - 1) this.rateIdx++; this.stats.rps = RATES[this.rateIdx]; break;
      case 'rate-': if (this.rateIdx > 0) this.rateIdx--; this.stats.rps = RATES[this.rateIdx]; break;
      case 'burst': this.burstLeft += 20; this.stats.burstSent += 20; break;
      case 'stray': this.spawn('stray'); this.ctx.toast('🧭 A visitor asks for /api/v1/pets/7. No sign on the signpost matches it.'); break;
      case 'v2': this.spawn('v2'); this.ctx.toast('🔢 A visitor asks for /api/v2/orders/42. Every route here is /api/v1/…'); break;
      case 'upload': this.spawn('upload'); this.ctx.toast(`📦 A visitor brings a 5 MB upload. The gate allows ${BODY_LIMIT} MB.`); break;
      case 'preflight':
        this.spawn('preflight', { origin: ALLOWED_ORIGIN });
        this.spawn('preflight', { origin: 'https://evil.example' });
        this.ctx.toast('🌐 Two browser scouts (OPTIONS preflights): one from the shop, one from an unknown site.');
        break;
      case 'inst': this.toggleHouse(+data.s, +data.i); break;
      case 'limit':
        this.limitOn = !this.limitOn;
        this.tokens = BUCKET_CAP;
        this.ctx.toast(this.limitOn ? `🪣 Rate limit ON: a bucket of ${BUCKET_CAP} tokens, refilled at ${REFILL} a second.` : '🪣 Rate limit OFF: every visitor gets through.');
        this.refreshGateHelpers();
        break;
      case 'auth':
        this.authOn = !this.authOn;
        this.ctx.toast(this.authOn ? '🛂 Token check ON: visitors without a valid token get 401 at the gate.' : '🛂 Token check OFF: the gate lets everyone through (the services would have to check).');
        this.refreshGateHelpers();
        break;
      case 'slow':
        this.slow = !this.slow;
        this.ctx.toast(this.slow ? `🐢 orders #1 now takes ${SLOW_TIME} s to answer.` : '🐇 orders #1 is fast again.');
        this.refreshInst(this.services[0].insts[0]);
        break;
      case 'timeout':
        this.timeout = this.timeout === 2 ? 10 : 2;
        this.ctx.toast(`⏱️ The gateway now waits up to ${this.timeout} s for a house.`);
        break;
      case 'retry':
        this.retries = !this.retries;
        this.warned.retry = false;
        this.ctx.toast(this.retries ? '🔁 Retries ON: one more try on another house (GET after a timeout or 500; any method after a refused connection).' : '🔁 Retries OFF.');
        break;
      case 'broken':
        this.broken = !this.broken;
        this.ctx.toast(this.broken ? '🔥 The orders database is down: every orders request answers 500, but /healthz still says OK.' : '🔧 The orders database is back.', this.broken ? 'bad' : 'good');
        break;
      case 'breaker':
        this.breakerOn = !this.breakerOn;
        for (const svc of this.services) { Object.assign(svc.breaker, { state: 'closed', fails: 0, trial: false }); this.refreshFuse(svc); }
        this.ctx.toast(this.breakerOn ? `🧯 Circuit breakers ON: ${BREAK_AFTER} failures in a row open one for ${COOL_DOWN} s.` : '🧯 Circuit breakers OFF: every request goes to the service, broken or not.');
        break;
      case 'lb':
        this.lb = this.lb === 'rr' ? 'least' : 'rr';
        this.ctx.toast(this.lb === 'rr' ? '⚖️ Round robin: each house in turn.' : '🧮 Least connections: the house with the fewest visitors inside.');
        break;
      case 'cache':
        this.cacheOn = !this.cacheOn;
        this.cache.clear();
        this.ctx.toast(this.cacheOn ? `🗄️ Edge cache ON: search answers are kept ${CACHE_TTL} s at the gate.` : '🗄️ Edge cache OFF.');
        this.refreshGateHelpers();
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshPanel();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('rate', (n) => { n.textContent = `${RATES[this.rateIdx]}/s`; });
    for (const svc of this.services) {
      for (const inst of svc.insts) {
        set(`inst${svc.si}${inst.i}`, (n) => {
          n.textContent = inst.up ? `#${inst.i + 1} ✓ up` : `#${inst.i + 1} 💥 down`;
          n.className = inst.up ? '' : 'danger';
        });
      }
    }
    set('limit', (n) => toggle(n, this.limitOn, this.limitOn ? '🪣 Rate limit: ON' : '🪣 Rate limit: off'));
    set('auth', (n) => toggle(n, this.authOn, this.authOn ? '🛂 Token check: ON' : '🛂 Token check: off'));
    set('slow', (n) => toggle(n, this.slow, this.slow ? '🐢 Slow orders #1: ON' : '🐢 Slow orders #1: off'));
    set('timeout', (n) => toggle(n, this.timeout === 2, `⏱️ Timeout: ${this.timeout} s`));
    set('retry', (n) => toggle(n, this.retries, this.retries ? '🔁 Retries: ON' : '🔁 Retries: off'));
    set('broken', (n) => { n.textContent = this.broken ? '🔥 Orders DB: down' : '🔥 Orders DB: fine'; n.className = this.broken ? 'danger' : ''; });
    set('breaker', (n) => toggle(n, this.breakerOn, this.breakerOn ? '🧯 Breakers: ON' : '🧯 Breakers: off'));
    set('lb', (n) => toggle(n, this.lb === 'least', this.lb === 'rr' ? '⚖️ Round robin' : '🧮 Least connections'));
    set('cache', (n) => toggle(n, this.cacheOn, this.cacheOn ? '🗄️ Cache: ON' : '🗄️ Cache: off'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('table', (n) => {
      n.innerHTML = this.services.map((svc) => {
        const inRot = svc.insts.filter((i) => i.healthy).length;
        const busy = svc.insts.reduce((sum, i) => sum + i.active, 0);
        const b = svc.breaker;
        const br = this.adv ? `<td>${!this.breakerOn ? '—' : b.state === 'closed' ? `🟢 ${b.fails}/${BREAK_AFTER}` : b.state === 'open' ? '🔴 open' : '🟠 half'}</td>` : '';
        return `<tr><td><span class="swatch" style="background:${hex(svc.color)}"></span>${svc.name}</td><td>${inRot}/3</td><td>${busy}</td><td>${svc.ok}</td><td>${svc.err}</td>${br}</tr>`;
      }).join('');
    });
    set('totals', (n) => {
      const shown = CODES.filter((c) => this.codes[c] > 0);
      n.innerHTML = (shown.length ? shown.map((c) => `<b>${c}</b>×${this.codes[c]}`).join(' · ') : 'No answers yet')
        + ` · visitors in town: <b>${this.visitors.length}</b>`;
    });
  }
}
