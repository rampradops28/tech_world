// The S3 Storage district: a warehouse with a live, simplified S3 bucket running inside it.
// The blue floor = the bucket "photo-app-uploads", shelf racks = key prefixes (aisles), boxes = objects (their tags are
// the keys), visitors = browsers, the desk = your app server (it signs passes: presigned URLs), the blue gate = the S3
// front door that checks every request, the trolley = the server carrying bytes itself, the bench = multipart uploads,
// the icy back room = a colder storage class, the bin = expiry, the hut = a worker fed by event notifications.
// The look lives in models.js, the words in content.js.
//
// Three levels show more of the warehouse and the Control Room:
//   basic         visitors PUT, GET, HEAD and DELETE boxes; LIST with a prefix and the "/" delimiter
//   intermediate  + pass expiry and tampering, upload route (direct or through the server), CORS, no-pass visitors,
//                 a public-read policy and Block Public Access, multipart uploads (complete or abandoned), overwrite+read
//   advanced      + versioning (unversioned / enabled / suspended) with delete markers, a lifecycle clock (transition to
//                 GLACIER_IR at 30 days and expire at 120 for logs/, noncurrent versions after 30 days, abort incomplete
//                 uploads after 7), SSE-S3 or SSE-KMS and the ETags they give, and event notifications to a worker
//
// What is simplified (and said so on the cards where it matters):
//   - a pass is checked once, when the visitor reaches the gate (S3 checks expiry when a request starts; an upload that
//     started in time finishes); the CORS check stands for the browser's preflight and applies to uploads only
//   - the server's trolley carries one box at a time, to make the bottleneck visible; real servers stream many
//   - one simulated day passes every 0.3 s, and the lifecycle rules run on every day (S3 runs them about once a day,
//     in the background); each aisle shows 8 keys, so new uploads often overwrite one
//   - version IDs, ETags and sizes are made up (short and readable); multipart parts are 8 MiB with a 2 MiB last part
//   - only photos/ uploads ring the worker's bell (the event filter), and the worker writes to thumbs/, so no loop
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeBox, makeMarker, makeVisitor, makeTrolley, buildGround, buildRack, buildDesk, buildGate, buildBench,
  buildColdRoom, buildBin, buildHut, buildStreetDoor, buildClock,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const ZONE = [-11, -23, 21, 7];                      // the bucket's blue floor: x0, z0, x1, z1
const SX0 = -5.5, SLOT = 2.2, SLOTS = 8;             // shelf slots along x
const RACK_X0 = SX0 - 1.2, RACK_X1 = SX0 + (SLOTS - 1) * SLOT + 1.2;
const AISLES = [
  { p: 'photos/', z: 2.5, color: 0xe53935, ext: '.jpg', type: 'image/jpeg', mb: [1, 6], names: ['cat', 'dog', 'beach', 'party', 'sunset', 'cake', 'city', 'snow'] },
  { p: 'thumbs/', z: -2, color: 0x14a697, ext: '.jpg', type: 'image/jpeg', mb: [0.05, 0.05], names: ['cat', 'dog', 'beach', 'party', 'sunset', 'cake', 'city', 'snow'] },
  { p: 'videos/', z: -6.5, color: 0x8e24aa, ext: '.mp4', type: 'video/mp4', mb: [20, 90], names: ['holiday', 'birthday', 'concert', 'skate', 'wedding', 'tour', 'match', 'recital'] },
  { p: 'logs/', z: -11, color: 0xfb8c00, ext: '.log', type: 'text/plain', mb: [1, 4], names: ['app-1', 'app-2', 'app-3', 'app-4', 'app-5', 'app-6', 'app-7', 'app-8'] },
];
const PHOTOS = 0, THUMBS = 1, VIDEOS = 2, LOGS = 3;
const COLD = [2.2, -20], COLD_Z = -20.4;              // the back room and its shelf
const DESK = [-20, 3], DESK_X = -17.2;                // the server's desk; visitors stand at DESK_X
const TROLLEY_HOME = [-16.5, 7.4];
const SPAWN = [-29, 8.2];
const GATE = [-11, -2], GATE_OUT = [-13, -2], GATE_IN = [-9.4, -2];
const BENCH_X0 = 13.8, BENCH_SLOT = 1.25, BENCH_Z = 4.6, PARTS = 6, PART_MB = [8, 8, 8, 8, 8, 2];
const BIN = [17, -19.5], HUT = [25.5, 0], CLOCK = [-13.5, -8];

// ---- timing (seconds of simulated time) ----
const WALK = 5, TROLLEY_SPEED = 6;
const SPAWN_EVERY = 6;                                // with one visitor stream; more streams come more often
const PASS_LIFE = 30, SHORT_PASS = 1;
const DAY = 0.3;                                      // one lifecycle day
const MAX_VISITORS = 14;

const VISITOR_COLORS = [0xff7a45, 0x3d9bff, 0x2fb36d, 0xf5b800, 0x8e5cf7, 0xff4f8b];
const GREEN = 0x2fb36d, RED = 0xe5484d;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const hexs = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

export default {
  content,
  diagrams,
  build: (ctx) => new S3District(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the warehouse
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🪣 A bucket is a flat list\n("folders" are key prefixes)', '🎫 A pass for one box\n(presigned, and it expires)', '♻️ Boxes are replaced\nwhole, never edited'],
    labLook: [-4, 1.4, -3],
    // the Try-it actions a practical runs by itself (they only add or replay; the switches are left to you)
    autoTry: ['put', 'get', 'head', 'raw', 'anon', 'mpu'],
  },
};

class S3District {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.visitors = [];
    this.flyers = [];
    this.timers = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildRacks();
    this.buildDesk();
    this.buildGate();
    this.buildBench();
    this.buildBackRoom();
    this.buildHut();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  V(x, z, y = 0) { return new THREE.Vector3(x, this.G + y, z); }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0072, far: 30, ...opt });
    l.position.set(x, y, z);
    this.g.add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    this.static.add(buildGround(G, ZONE));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 90;
    for (const [x, z] of [[-27, -22], [27, -22], [27, 9]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    const door = buildStreetDoor(G);
    door.position.set(SPAWN[0] - 0.4, 0, SPAWN[1]);
    this.static.add(door);
    this.label('🚪 Street door · visitors (browsers) come in here', SPAWN[0] + 0.6, G + 4.4, SPAWN[1], 'overview', { scale: 0.006 });
    // the bucket's name board over the front edge of the blue floor
    const sign = ctx.makeTextPlane('🪣  BUCKET: photo-app-uploads', { height: 1.0, fontSize: 64, bg: '#1f55b8', pad: 24 });
    const SX = 2.2, SY = G + 5.2, SZ = ZONE[3] + 0.3;
    sign.position.set(SX, SY, SZ + 0.08);
    this.g.add(sign);
    ctx.addInteractable(sign, 'bucket');
    this.static.add(h.box(sign.userData.width + 0.25, 1.2, 0.12, h.MATS.darkSteel(), SX, SY, SZ));
    for (const s of [-1, 1]) this.static.add(h.box(0.15, SY - G, 0.15, h.MATS.darkSteel(), SX + s * sign.userData.width / 2, G + (SY - G) / 2, SZ));
    // the lifecycle clock (it only runs at Advanced)
    const clock = buildClock(G);
    clock.group.position.set(CLOCK[0], 0, CLOCK[1]);
    this.g.add(clock.group);
    this.clockHand = clock.hand;
    this.clockGroup = clock.group;
    this.pick(clock.group, 'lifecycle', 2, 5.6, 1, 0, G + 2.8, 0);
    ctx.addCollider(CLOCK[0] - 0.3, CLOCK[1] - 0.3, CLOCK[0] + 0.3, CLOCK[1] + 0.3);
    this.clockLabel = this.label('', CLOCK[0], G + 6.1, CLOCK[1], 'lifecycle', { scale: 0.0065 });
  }

  buildRacks() {
    const { ctx, G } = this;
    this.slots = AISLES.map((A, a) => {
      this.static.add(buildRack(G, RACK_X0, RACK_X1, A.z, A.color));
      this.pick(this.g, 'key', RACK_X1 - RACK_X0, 2.6, 1.2, (RACK_X0 + RACK_X1) / 2, G + 1.3, A.z);
      ctx.addCollider(RACK_X0 - 0.1, A.z - 0.6, RACK_X1 + 0.1, A.z + 0.6);
      // the aisle sign hangs over the rack: it names a shared start of the keys, not a folder
      const sign = ctx.makeTextPlane(`🏷️ prefix  ${A.p}`, { height: 0.62, fontSize: 56, bg: '#' + A.color.toString(16).padStart(6, '0'), pad: 18 });
      sign.position.set((RACK_X0 + RACK_X1) / 2, G + 4.1, A.z + 0.05);
      this.g.add(sign);
      ctx.addInteractable(sign, 'key');
      for (const s of [-1, 1]) this.static.add(this.h.box(0.05, 1.6, 0.05, this.h.MATS.darkSteel(), sign.position.x + s * sign.userData.width * 0.4, G + 3.0, A.z));
      return A.names.map((_, i) => {
        const x = SX0 + i * SLOT;
        const cur = makeBox(A.color);
        cur.position.set(x, G + 1.36, A.z);
        cur.userData.keep = true;
        const old = [-0.3, 0.3].map((dx) => {
          const m = makeBox(A.color);
          m.scale.setScalar(0.55);
          m.position.set(x + dx, G + 2.4, A.z);
          m.userData.keep = true;
          this.g.add(m);
          ctx.addInteractable(m, 'versioning');
          return m;
        });
        const marker = makeMarker();
        marker.position.set(x, G + 1.06, A.z);
        const tag = ctx.makeLabel('', { scale: 0.0042, fontSize: 40, pad: 10, near: 3, far: 13 });
        tag.position.set(x, G + 3.05, A.z + 0.35);
        this.g.add(cur, marker, tag);
        ctx.addInteractable(cur, 'object');
        ctx.addInteractable(marker, 'versioning');
        ctx.addInteractable(tag, 'metadata');
        return { a, i, x, z: A.z, cur, old, marker, tag, pop: 0 };
      });
    });
  }

  buildDesk() {
    const { ctx, G } = this;
    const m = buildDesk(G);
    m.group.position.set(DESK[0], 0, DESK[1]);
    this.g.add(m.group);
    this.desk = m;
    this.pick(m.group, 'presigned', 5, 4, 5, 0, G + 2, 0);
    ctx.addCollider(DESK[0] - 2.5, DESK[1] - 2.5, DESK[0] + 2.2, DESK[1] + 2.5);
    this.deskLabel = this.label('', DESK[0], G + 5.3, DESK[1], 'presigned', { scale: 0.0068 });
    const trolley = makeTrolley();
    trolley.position.copy(this.V(...TROLLEY_HOME));
    this.g.add(trolley);
    ctx.addInteractable(trolley, 'direct');
    this.trolleyLabel = ctx.makeLabel('', { scale: 0.0058, far: 24 });
    this.trolleyLabel.position.y = 2.1;
    trolley.add(this.trolleyLabel);
    ctx.addInteractable(this.trolleyLabel, 'direct');
    this.trolley = { mesh: trolley, queue: [], job: null, legs: [] };
  }

  buildGate() {
    const { ctx, G } = this;
    const m = buildGate(G);
    m.group.position.set(GATE[0], 0, GATE[1]);
    this.g.add(m.group);
    this.gate = { ...m, open: 0, flash: 0, color: GREEN };
    this.pick(m.group, 'private', 0.8, 4.8, 3.8, 0, G + 2.4, 0);
    ctx.addCollider(GATE[0] - 0.3, GATE[1] - 1.9, GATE[0] + 0.3, GATE[1] - 1.3);
    ctx.addCollider(GATE[0] - 0.3, GATE[1] + 1.3, GATE[0] + 0.3, GATE[1] + 1.9);
    this.label('🚧 S3 front door · checks every request', GATE[0], G + 5.5, GATE[1], 'private', { scale: 0.0062 });
    this.corsLabel = this.label('', GATE[0] - 0.4, G + 2.6, GATE[1] + 2.3, 'cors', { scale: 0.0052, far: 20 });
  }

  buildBench() {
    const { ctx, G } = this;
    const b = buildBench(G, BENCH_X0, PARTS, BENCH_SLOT);
    b.position.z = BENCH_Z;
    this.static.add(b);
    this.pick(this.g, 'multipart', PARTS * BENCH_SLOT + 0.6, 1.4, 1.6, BENCH_X0 + (PARTS - 1) * BENCH_SLOT / 2, G + 0.7, BENCH_Z);
    ctx.addCollider(BENCH_X0 - 0.9, BENCH_Z - 0.75, BENCH_X0 + PARTS * BENCH_SLOT - 0.3, BENCH_Z + 0.75);
    for (let n = 0; n < PARTS; n++) {
      const l = ctx.makeLabel(`${n + 1}`, { scale: 0.004, fontSize: 40, pad: 8, near: 3, far: 12, bg: 'rgba(60,60,80,0.7)' });
      l.position.set(BENCH_X0 + n * BENCH_SLOT, G + 1.25, BENCH_Z + 0.62);
      this.g.add(l);
    }
    this.benchLabel = this.label('', BENCH_X0 + (PARTS - 1) * BENCH_SLOT / 2, G + 3.2, BENCH_Z, 'multipart', { scale: 0.0058, far: 26 });
  }

  buildBackRoom() {
    const { ctx, G } = this;
    const room = buildColdRoom(G, 20);
    room.position.set(COLD[0], 0, COLD[1]);
    this.static.add(room);
    this.static.add(buildRack(G, RACK_X0, RACK_X1, COLD_Z, 0x5aa9e6));
    this.pick(this.g, 'classes', 20, 4.4, 5, COLD[0], G + 2.2, COLD[1]);
    ctx.addCollider(COLD[0] - 10, COLD[1] - 2.5, COLD[0] + 10, COLD[1] - 2.1);
    ctx.addCollider(COLD[0] - 10, COLD[1] - 2.5, COLD[0] - 9.6, COLD[1] + 2.5);
    ctx.addCollider(COLD[0] + 9.6, COLD[1] - 2.5, COLD[0] + 10, COLD[1] + 2.5);
    ctx.addCollider(RACK_X0 - 0.1, COLD_Z - 0.6, RACK_X1 + 0.1, COLD_Z + 0.6);
    this.label('❄️ Back room · storage class GLACIER_IR\n(same bucket, same keys: colder and cheaper)', COLD[0], G + 5.4, COLD[1] + 2, 'classes', { scale: 0.0062 });
    this.cold = AISLES[LOGS].names.map((_, i) => {
      const x = SX0 + i * SLOT;
      const cur = makeBox(AISLES[LOGS].color);
      cur.position.set(x, G + 1.36, COLD_Z);
      cur.userData.keep = true;
      const tag = ctx.makeLabel('', { scale: 0.0042, fontSize: 40, pad: 10, near: 3, far: 13 });
      tag.position.set(x, G + 2.9, COLD_Z + 0.35);
      this.g.add(cur, tag);
      ctx.addInteractable(cur, 'classes');
      return { x, cur, tag };
    });
    const bin = buildBin(G);
    bin.position.set(BIN[0], 0, BIN[1]);
    this.g.add(bin);
    ctx.addInteractable(bin, 'lifecycle');
    ctx.addCollider(BIN[0] - 1.2, BIN[1] - 0.9, BIN[0] + 1.2, BIN[1] + 0.9);
    this.label('🗑️ Expired · aborted', BIN[0], G + 2.4, BIN[1], 'lifecycle', { scale: 0.0058, far: 24 });
  }

  buildHut() {
    const { ctx, G } = this;
    const m = buildHut(G);
    m.group.position.set(HUT[0], 0, HUT[1]);
    this.g.add(m.group);
    this.hut = { ...m, ring: 0 };
    this.pick(m.group, 'events', 4, 4, 3.6, 0, G + 2, 0);
    ctx.addCollider(HUT[0] - 2, HUT[1] - 1.8, HUT[0] + 2, HUT[1] + 1.8);
    this.hutLabel = this.label('', HUT[0], G + 5.2, HUT[1], 'events', { scale: 0.0062 });
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the warehouse to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.clockGroup.visible = this.adv;
    this.clockLabel.visible = this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Empties the warehouse, seeds a few boxes per aisle and puts every setting back to its starting value for the level. */
  reset() {
    for (const v of this.visitors) this.dropVisitor(v);
    for (const f of this.flyers) this.dropFlyer(f);
    if (this.mpu) for (const p of this.mpu.parts) this.dropPart(p);
    this.visitors = [];
    this.flyers = [];
    this.timers = [];
    this.mpu = null;
    Object.assign(this.trolley, { queue: [], job: null, legs: [] });
    this.trolley.mesh.position.copy(this.V(...TROLLEY_HOME));
    this.trolley.mesh.load.visible = false;
    this.speed = 1;
    this.streams = 2;
    this.spawnT = 0;
    this.route = 'direct';            // or 'server'
    this.shortPass = false;
    this.cors = true;
    this.bpa = true;
    this.policy = false;
    this.vstate = 'off';              // off (never enabled) · enabled · suspended
    this.lifecycle = true;
    this.sse = 'SSE-S3';
    this.events = false;
    this.listPrefix = '';
    this.listDelim = false;
    this.day = 0;
    this.dayT = 0;
    this.warned = {};
    this.lastPut = null;
    this.objects = new Map();
    this.stats = {
      puts: 0, gets: 0, notFound: 0, heads: 0, deletes: 0, listDelim: false, listPrefix: false, rawChecks: 0, refused: 0,
      expiredRefused: 0, forgedRefused: 0, corsBlocked: 0, anonRefused: 0, anonAllowed: 0, bpaBlocked: 0, directStreak: 0,
      serverMB: 0, directMB: 0, mpuDone: 0, aborted: 0, maxVersions: 1, markers: 0, transitioned: 0, expired: 0,
      noncurrentGone: 0, thumbs: 0, kmsPuts: 0, eventsSent: 0,
    };
    for (let a = 0; a < AISLES.length; a++) {
      const idx = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5).slice(0, 4);
      for (const i of idx) this.putObject(this.keyOf(a, i), { quiet: true, born: this.adv ? -Math.floor(Math.random() * 25) : 0 });
    }
    for (let a = 0; a < AISLES.length; a++) for (let i = 0; i < SLOTS; i++) this.refreshSlot(a, i);
    this.dirty = true;
  }

  // =====================================================================
  // the bucket itself: keys, versions, PUT / GET / HEAD / DELETE / LIST
  // =====================================================================
  keyOf(a, i) { return AISLES[a].p + AISLES[a].names[i] + AISLES[a].ext; }
  where(key) {
    const a = AISLES.findIndex((A) => key.startsWith(A.p));
    return [a, AISLES[a].names.findIndex((n) => key === AISLES[a].p + n + AISLES[a].ext)];
  }
  current(obj) { return obj ? obj.versions[obj.versions.length - 1] : null; }
  newVid() { return hexs(4).toUpperCase() + hexs(4); }
  sizeFor(a) { const [lo, hi] = AISLES[a].mb; return +(lo + Math.random() * (hi - lo)).toFixed(lo < 1 ? 2 : 1); }

  /** The current version stops being current: unversioned replaces it; suspended replaces the "null" version. */
  retire(obj) {
    if (this.vstate === 'off') { obj.versions = []; return; }
    const cur = this.current(obj);
    if (cur && cur.nonSince === null) cur.nonSince = this.day;
    if (this.vstate === 'suspended') obj.versions = obj.versions.filter((v) => v.vid !== 'null');
  }

  /** PUT: a whole new object (or version) under the key, replacing the current one in one step. */
  putObject(key, { size, multipart = false, quiet = false, born = this.day } = {}) {
    const [a, i] = this.where(key);
    let obj = this.objects.get(key);
    if (!obj) { obj = { key, a, i, versions: [] }; this.objects.set(key, obj); }
    const kind = multipart ? 'multipart' : this.sse === 'SSE-KMS' ? 'kms' : 'md5';
    const v = {
      vid: this.vstate === 'enabled' ? this.newVid() : 'null', size: size ?? this.sizeFor(a), type: AISLES[a].type,
      sse: this.sse, cls: 'STANDARD', born, nonSince: null, marker: false, kind, etag: hexs(32) + (multipart ? `-${PARTS}` : ''),
    };
    this.retire(obj);
    obj.versions.push(v);
    this.slots[a][i].pop = 1;
    this.refreshSlot(a, i);
    if (quiet) return v;
    const s = this.stats;
    s.puts++;
    s.maxVersions = Math.max(s.maxVersions, obj.versions.length);
    if (v.sse === 'SSE-KMS') s.kmsPuts++;
    this.lastPut = { key, ...v };
    // the event notification (filter: prefix photos/): a note flies to the worker, who makes a thumbnail in thumbs/
    if (this.events && a === PHOTOS) this.notify(a, i);
    this.dirty = true;
    return v;
  }

  /** GET: the current version, or null for 404 (a missing key, or a delete marker on top). */
  getObject(key) {
    const cur = this.current(this.objects.get(key));
    if (cur && !cur.marker) { this.stats.gets++; return cur; }
    this.stats.notFound++;
    return null;
  }

  /** DELETE: unversioned removes it for good; versioned adds a delete marker on top. A missing key still answers 204. */
  deleteObject(key) {
    this.stats.deletes++;
    const obj = this.objects.get(key);
    if (!obj) return 'nothing';
    if (this.vstate === 'off') this.objects.delete(key);
    else {
      this.retire(obj);
      obj.versions.push({ vid: this.vstate === 'enabled' ? this.newVid() : 'null', marker: true, born: this.day, nonSince: null });
      this.stats.markers++;
    }
    this.refreshSlot(obj.a, obj.i);
    this.dirty = true;
    return obj.versions.length ? 'marker' : 'gone';
  }

  /** LIST (ListObjectsV2): current, non-deleted keys, sorted; with the delimiter, rolled up into CommonPrefixes. */
  list() {
    const keys = [...this.objects.values()].filter((o) => !this.current(o).marker).map((o) => o.key)
      .filter((k) => k.startsWith(this.listPrefix)).sort();
    if (!this.listDelim) return { keys, prefixes: [] };
    const prefixes = new Set(), out = [];
    for (const k of keys) {
      const rest = k.slice(this.listPrefix.length), cut = rest.indexOf('/');
      if (cut >= 0) prefixes.add(this.listPrefix + rest.slice(0, cut + 1)); else out.push(k);
    }
    return { keys: out, prefixes: [...prefixes].sort() };
  }

  existing(aisles = [PHOTOS, VIDEOS, LOGS]) {
    return [...this.objects.values()].filter((o) => aisles.includes(o.a) && !this.current(o).marker).map((o) => o.key);
  }

  randomKey(aisles = [PHOTOS, VIDEOS, LOGS]) {
    const a = pick(aisles);
    return this.keyOf(a, Math.floor(Math.random() * SLOTS));
  }

  // =====================================================================
  // visitors: they walk from the street door, get a pass, pass the gate and do their one request
  // =====================================================================
  spawnVisitor(op, { key, anon = false, forge = false } = {}) {
    if (this.visitors.length >= MAX_VISITORS) { this.ctx.toast('The warehouse is busy: wait for a few visitors to leave.', 'warn'); return; }
    if (!key) {
      const have = this.existing();
      key = op === 'put' ? this.randomKey() : have.length && (op === 'del' || Math.random() < 0.85) ? pick(have) : this.randomKey();
    }
    const mesh = makeVisitor(pick(VISITOR_COLORS));
    mesh.position.copy(this.V(...SPAWN));
    mesh.carry.visible = op === 'put';
    const label = this.ctx.makeLabel('', { scale: 0.0045, fontSize: 40, pad: 10, near: 3, far: 16 });
    label.position.y = 2.2;
    mesh.add(label);
    this.g.add(mesh);
    this.ctx.addInteractable(mesh, anon ? 'private' : 'presigned');
    const [a] = this.where(key);
    const v = { mesh, label, op, key, a, anon, forge, pass: null, legs: [], wait: false, size: op === 'put' ? this.sizeFor(a) : 0, text: '' };
    this.visitors.push(v);
    const verb = { put: 'PUT', get: 'GET', del: 'DELETE' }[op];
    v.text = anon ? `🚶 ${verb} ${key}\n(no pass)` : `${verb} ${key}`;
    if (anon) this.go(v, ...GATE_OUT, () => this.atGate(v));
    else this.go(v, DESK_X, DESK[1] + (Math.random() - 0.5) * 2.6, () => this.atDesk(v));
  }

  go(v, x, z, fn) { v.legs.push({ to: this.V(x, z), fn }); }

  /** At the desk: the server signs a pass, or (through the server) takes the box and does the work itself. */
  atDesk(v) {
    if (this.route === 'server' && v.op !== 'del') {
      this.trolley.queue.push({ op: v.op, key: v.key, size: v.size, v });
      if (v.op === 'put') { v.mesh.carry.visible = false; v.text = `📤 handed ${v.key}\nto the server`; this.leave(v); }
      else { v.wait = true; v.text = `⏳ waiting for the server\nto fetch ${v.key}`; }
      this.dirty = true;
      return;
    }
    v.pass = { exp: this.time + (this.shortPass ? SHORT_PASS : PASS_LIFE) };
    v.toGate = true;
    if (v.forge) {
      const other = AISLES[v.a].p + pick(AISLES[v.a].names.filter((n) => !v.key.includes(n))) + AISLES[v.a].ext;
      v.text = `🕵️ pass edited: ${v.key} → ${other}`;
    }
    this.go(v, ...GATE_OUT, () => this.atGate(v));
  }

  /** The gate checks the request: CORS (the browser's preflight), the signature, the expiry, and anonymous access. */
  refusal(v) {
    if (v.anon) {
      const open = v.op === 'get' && this.policy && !this.bpa && v.key.startsWith('photos/');
      return open ? null : { why: '403 AccessDenied (no credentials)', kind: 'anon' };
    }
    if (v.op === 'put' && !this.cors) return { why: '⛔ CORS: no rule for this origin,\nthe browser blocks the upload', kind: 'cors' };
    if (v.forge) return { why: '403 SignatureDoesNotMatch', kind: 'forged' };
    if (this.time > v.pass.exp) return { why: '403 AccessDenied\nRequest has expired', kind: 'expired' };
    return null;
  }

  atGate(v) {
    v.toGate = false;
    const no = this.refusal(v);
    if (no) {
      const s = this.stats;
      s.refused++;
      if (no.kind === 'anon') s.anonRefused++;
      if (no.kind === 'cors') s.corsBlocked++;
      if (no.kind === 'forged') s.forgedRefused++;
      if (no.kind === 'expired') s.expiredRefused++;
      this.flashGate(RED);
      v.text = no.why;
      if (!this.warned[no.kind]) {
        this.warned[no.kind] = true;
        this.ctx.toast({
          anon: '🚶 No pass, no entry: the bucket is private, so S3 answers 403 AccessDenied.',
          cors: '🌐 The browser asked first (preflight) and the bucket has no CORS rule for this site, so the browser blocked the upload.',
          forged: '🕵️ The visitor changed the key on the pass. The signature no longer matches: 403 SignatureDoesNotMatch.',
          expired: '⏳ The pass ran out before the visitor got to the gate: 403 "Request has expired". Passes are short on purpose.',
        }[no.kind], 'bad');
      }
      this.leave(v);
      return;
    }
    if (v.anon) { this.stats.anonAllowed++; v.text = `🌍 public read allowed\n${v.key}`; }
    this.flashGate(GREEN);
    this.go(v, ...GATE_IN);
    this.toShelf(v, v.key, v.op === 'get', () => this.atShelf(v));
  }

  /** Walks a visitor (or the trolley) from inside the gate to the key's shelf, or to the back room for a cold box. */
  toShelf(who, key, read, fn) {
    const [a, i] = this.where(key);
    const cur = this.current(this.objects.get(key));
    const x = SX0 + i * SLOT;
    if (read && cur && !cur.marker && cur.cls === 'GLACIER_IR') {
      this.go(who, -8.6, -15.5);
      this.go(who, x, -16.5);
      this.go(who, x, COLD_Z + 1.45, fn);
      who.back = [[x, -16.5], [-8.6, -15.5]];
    } else {
      this.go(who, -8.6, AISLES[a].z + 1.5);
      this.go(who, x, AISLES[a].z + 1.4, fn);
      who.back = [[-8.6, AISLES[a].z + 1.5]];
    }
  }

  fromShelf(who, then) {
    for (const [x, z] of who.back) this.go(who, x, z);
    this.go(who, ...GATE_IN);
    this.go(who, ...GATE_OUT, then);
  }

  atShelf(v) {
    if (v.op === 'put') {
      v.mesh.carry.visible = false;
      this.putObject(v.key, { size: v.size });
      this.stats.directMB += v.size;
      this.stats.directStreak++;
      v.text = `✓ 200 stored ${v.key}`;
    } else if (v.op === 'get') {
      const got = this.getObject(v.key);
      v.mesh.carry.visible = !!got;
      if (got) this.stats.directMB += got.size;
      v.text = got ? `✓ 200 got ${v.key}` : `404 NoSuchKey\n${v.key}`;
    } else {
      const r = this.deleteObject(v.key);
      v.text = r === 'marker' ? `🚩 delete marker on ${v.key}` : `✓ 204 deleted ${v.key}`;
    }
    this.fromShelf(v, () => this.leave(v));
  }

  leave(v) { this.go(v, ...SPAWN, () => { v.gone = true; }); }

  dropVisitor(v) {
    this.g.remove(v.mesh);
    v.label.dispose();
    this.ctx.removeInteractable(v.mesh);
  }

  flashGate(color) {
    this.gate.flash = 1;
    this.gate.color = color;
    if (color === GREEN) this.gate.open = 1;
  }

  // =====================================================================
  // the server's trolley: in "through the server" mode it carries every byte itself, one box at a time
  // =====================================================================
  updateTrolley(dt) {
    const t = this.trolley;
    if (!t.job && t.queue.length) {
      const job = t.queue.shift();
      t.job = job;
      this.stats.directStreak = 0;
      this.go(t, DESK_X, DESK[1] + 2.4, () => {
        t.mesh.load.visible = job.op === 'put';
        if (job.op === 'put') this.stats.serverMB += job.size;
      });
      this.go(t, ...GATE_OUT, () => this.flashGate(GREEN));
      this.go(t, ...GATE_IN);
      this.toShelf(t, job.key, job.op === 'get', () => {
        if (job.op === 'put') { this.putObject(job.key, { size: job.size }); t.mesh.load.visible = false; }
        else { job.got = this.getObject(job.key); t.mesh.load.visible = !!job.got; if (job.got) this.stats.serverMB += job.got.size; }
        this.fromShelf(t, () => {});
        this.go(t, DESK_X, DESK[1] + 2.4, () => {
          if (job.op === 'get') {
            t.mesh.load.visible = false;
            job.v.wait = false;
            job.v.mesh.carry.visible = !!job.got;
            job.v.text = job.got ? `✓ got ${job.key}\n(carried by the server)` : `404 NoSuchKey\n${job.key}`;
            this.leave(job.v);
          }
        });
        this.go(t, ...TROLLEY_HOME, () => { t.job = null; this.dirty = true; });
      });
      this.dirty = true;
    }
    this.walk(t, dt, TROLLEY_SPEED);
  }

  /** Moves a walker along its legs; each leg may run a function on arrival. */
  walk(w, dt, speed) {
    let step = speed * dt;
    while (step > 0 && w.legs.length) {
      const leg = w.legs[0], p = w.mesh.position;
      const d = Math.hypot(leg.to.x - p.x, leg.to.z - p.z);
      if (d > 0.001) w.mesh.rotation.y = Math.atan2(leg.to.x - p.x, leg.to.z - p.z);
      if (d <= step) {
        p.x = leg.to.x; p.z = leg.to.z;
        step -= d;
        w.legs.shift();
        if (leg.fn) leg.fn();
      } else {
        p.x += (leg.to.x - p.x) / d * step;
        p.z += (leg.to.z - p.z) / d * step;
        step = 0;
      }
    }
    return w.legs.length > 0;
  }

  // =====================================================================
  // multipart uploads: parts fly to the bench in any order, then are joined into one object
  // =====================================================================
  startMpu(complete) {
    if (this.mpu) { this.ctx.toast(this.mpu.complete ? '🧩 A delivery is already on the bench.' : '🧩 An unfinished upload is on the bench: abort it first.', 'warn'); return; }
    const key = this.keyOf(VIDEOS, Math.floor(Math.random() * SLOTS));
    const numbers = [1, 2, 3, 4, 5, 6].sort(() => Math.random() - 0.5).slice(0, complete ? PARTS : 3);
    this.mpu = { key, complete, started: this.day, parts: [] };
    for (const n of numbers) {
      const mesh = makeBox(AISLES[VIDEOS].color);
      mesh.scale.setScalar(0.62);
      const tag = this.ctx.makeLabel(`part ${n} · ${PART_MB[n - 1]} MiB`, { scale: 0.0038, fontSize: 40, pad: 8, near: 3, far: 14 });
      tag.position.y = 0.9;
      mesh.add(tag);
      const part = { n, mesh, tag, landed: false };
      this.mpu.parts.push(part);
      const mpu = this.mpu;
      this.later(Math.random() * (complete ? 2.4 : 0.9), () => {
        if (this.mpu !== mpu) return;
        this.g.add(mesh);
        this.fly(mesh, this.V(GATE[0], GATE[1], 1.6), this.V(BENCH_X0 + (n - 1) * BENCH_SLOT, BENCH_Z, 1.33), {
          dur: 1.6, lift: 5, keep: true, onLand: () => { part.landed = true; this.partLanded(); },
        });
      });
    }
    this.ctx.toast(complete
      ? `🧩 CreateMultipartUpload for ${key}: 6 parts (5 × 8 MiB + 2 MiB) go up in parallel, in any order.`
      : `🧩 An upload for ${key} starts, sends 3 of its parts and is abandoned. The parts stay (and are billed), hidden from LIST.`, complete ? 'good' : 'warn');
    this.dirty = true;
  }

  partLanded() {
    const m = this.mpu;
    this.dirty = true;
    if (!m || !m.complete || !m.parts.every((p) => p.landed)) return;
    this.later(0.8, () => {
      if (this.mpu !== m) return;
      const centre = this.V(BENCH_X0 + (PARTS - 1) * BENCH_SLOT / 2, BENCH_Z, 1.4);
      for (const p of m.parts) this.fly(p.mesh, p.mesh.position.clone(), centre, { dur: 0.5, lift: 0.6, onLand: () => p.tag.dispose() });
      this.later(0.6, () => {
        const big = makeBox(AISLES[VIDEOS].color);
        big.scale.setScalar(1.25);
        this.g.add(big);
        const [a, i] = this.where(m.key);
        this.fly(big, centre, this.slots[a][i].cur.position.clone(), {
          dur: 1.2, lift: 3, onLand: () => {
            this.putObject(m.key, { size: PART_MB.reduce((x, y) => x + y, 0), multipart: true });
            this.stats.mpuDone++;
            this.ctx.toast(`✅ CompleteMultipartUpload: S3 joined parts 1–6 in part-number order into ${m.key}. Its ETag ends in "-6".`, 'good');
          },
        });
        this.mpu = null;
        this.dirty = true;
      });
    });
  }

  abortMpu(byRule) {
    const m = this.mpu;
    if (!m || m.complete) return;
    if (!m.parts.every((p) => p.landed)) { this.ctx.toast('Wait for the parts to land first.', 'warn'); return; }
    for (const p of m.parts) this.fly(p.mesh, p.mesh.position.clone(), this.V(BIN[0], BIN[1], 1.2), { dur: 1.4, lift: 4, onLand: () => p.tag.dispose() });
    this.mpu = null;
    if (byRule) this.stats.aborted++;
    this.ctx.toast(byRule
      ? '🧹 Lifecycle: the upload was started 7 days ago and never completed, so AbortIncompleteMultipartUpload removed its parts.'
      : '🧹 AbortMultipartUpload: the parts are deleted and stop costing money.', 'good');
    this.dirty = true;
  }

  dropPart(p) { this.g.remove(p.mesh); p.tag.dispose(); }

  // =====================================================================
  // events, lifecycle and the little helpers that move things
  // =====================================================================
  notify(a, i) {
    const note = makeBox(0xffffff);
    note.scale.set(0.5, 0.15, 0.4);
    this.g.add(note);
    this.fly(note, this.slots[a][i].cur.position.clone(), this.V(HUT[0] - 1.8, HUT[1], 2.6), {
      dur: 1.0, lift: 2.5, onLand: () => {
        this.hut.ring = 1;
        this.stats.eventsSent++;
        this.later(1.0, () => {
          const thumb = makeBox(AISLES[THUMBS].color);
          thumb.scale.setScalar(0.6);
          this.g.add(thumb);
          this.fly(thumb, this.V(HUT[0] - 1.8, HUT[1], 1.4), this.slots[THUMBS][i].cur.position.clone(), {
            dur: 1.4, lift: 3, onLand: () => {
              // the worker writes with its own credentials; thumbs/ is outside the event filter, so no new event
              this.putObject(this.keyOf(THUMBS, i), { size: 0.05 });
              this.stats.thumbs++;
            },
          });
        });
      },
    });
    this.dirty = true;
  }

  /** One lifecycle day: transition and expire logs/, drop old noncurrent versions and lone delete markers, abort uploads. */
  lifecycleDay() {
    for (const obj of [...this.objects.values()]) {
      const cur = this.current(obj);
      if (obj.a === LOGS && !cur.marker) {
        const age = this.day - cur.born;
        if (age >= 120) this.expire(obj, cur);
        else if (age >= 30 && cur.cls === 'STANDARD') {
          const from = this.slots[obj.a][obj.i].cur.position.clone();
          cur.cls = 'GLACIER_IR';
          cur.arriving = true;
          this.stats.transitioned++;
          const ghost = makeBox(AISLES[LOGS].color);
          this.g.add(ghost);
          this.fly(ghost, from, this.cold[obj.i].cur.position.clone(), {
            dur: 1.2, lift: 3, onLand: () => { cur.arriving = false; this.refreshSlot(LOGS, obj.i); },
          });
        }
      }
      const n = obj.versions.length, last = obj.versions[n - 1];
      obj.versions = obj.versions.filter((v) => v === last || this.day - v.nonSince < 30);
      this.stats.noncurrentGone += n - obj.versions.length;
      if (obj.versions.length === 1 && obj.versions[0].marker) obj.versions = [];
      if (!obj.versions.length) this.objects.delete(obj.key);
      this.refreshSlot(obj.a, obj.i);
    }
    if (this.mpu && !this.mpu.complete && this.day - this.mpu.started >= 7 && this.mpu.parts.every((p) => p.landed)) this.abortMpu(true);
    this.dirty = true;
  }

  expire(obj, cur) {
    const from = (cur.cls === 'GLACIER_IR' ? this.cold[obj.i].cur : this.slots[obj.a][obj.i].cur).position.clone();
    const ghost = makeBox(AISLES[obj.a].color);
    this.g.add(ghost);
    this.fly(ghost, from, this.V(BIN[0], BIN[1], 1.2), { dur: 1.4, lift: 3, shrink: true });
    this.stats.expired++;
    if (this.vstate === 'off') obj.versions = [];
    else {
      this.retire(obj);
      obj.versions.push({ vid: this.vstate === 'enabled' ? this.newVid() : 'null', marker: true, born: this.day, nonSince: null });
    }
    if (!this.warned.expire) {
      this.warned.expire = true;
      this.ctx.toast(this.vstate === 'off'
        ? `🗑️ ${obj.key} turned 120 days old: the lifecycle rule expired it.`
        : `🗑️ ${obj.key} turned 120 days old. The bucket is versioned, so expiry added a delete marker; the old version is removed 30 days later.`, 'good');
    }
  }

  later(delay, fn) { this.timers.push({ t: delay, fn }); }

  /** Sends a mesh along an arc; `keep` leaves it where it lands, otherwise it is removed. */
  fly(mesh, from, to, { dur = 1, lift = 2, onLand = null, keep = false, shrink = false } = {}) {
    mesh.position.copy(from);
    this.flyers.push({ mesh, from, to, t: 0, dur, lift, onLand, keep, shrink });
  }

  dropFlyer(f) { if (!f.keep) this.g.remove(f.mesh); }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      if (this.streams > 0) {
        this.spawnT += dt;
        if (this.spawnT >= SPAWN_EVERY / this.streams) {
          this.spawnT = 0;
          const r = Math.random();
          this.spawnVisitor(r < 0.62 ? 'put' : r < 0.9 ? 'get' : 'del');
        }
      }
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const tm = this.timers[i];
        tm.t -= dt;
        if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); }
      }
      for (const v of this.visitors) if (!v.wait) this.walk(v, dt, WALK);
      for (const v of this.visitors.filter((x) => x.gone)) this.dropVisitor(v);
      this.visitors = this.visitors.filter((x) => !x.gone);
      this.updateTrolley(dt);
      if (this.adv) {
        this.dayT += dt;
        while (this.dayT >= DAY) {
          this.dayT -= DAY;
          this.day++;
          if (this.lifecycle) this.lifecycleDay();
          if (this.day % 5 === 0) this.dirty = true;
        }
      }
    }
    this.animate(dt, dtReal);
    if (this.dirty) { this.dirty = false; this.refreshWorld(); }
  }

  animate(dt, dtReal) {
    const t = this.clock;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * f.lift;
      if (f.shrink) f.mesh.scale.setScalar(Math.max(0.05, 1 - f.t * 0.9));
      if (f.t >= 1) {
        this.flyers.splice(i, 1);
        if (f.onLand) f.onLand();
        this.dropFlyer(f);
      }
    }
    // visitors bob as they walk; their labels count down the pass
    for (const v of this.visitors) {
      const moving = v.legs.length && !v.wait;
      v.mesh.position.y = this.G + (moving ? Math.abs(Math.sin(t * 9 + v.mesh.id)) * 0.12 : 0);
      const left = v.toGate ? Math.ceil(v.pass.exp - this.time) : null;
      v.label.setText(v.text + (left !== null ? `\n🎫 pass: ${left > 0 ? left + ' s left' : 'expired'}` : ''));
    }
    for (const row of this.slots) for (const s of row) {
      if (s.pop <= 0) continue;
      s.pop = Math.max(0, s.pop - dtReal * 2.5);
      s.cur.scale.setScalar(1 + Math.sin(s.pop * Math.PI) * 0.25);
    }
    const gt = this.gate;
    gt.open = Math.max(0, gt.open - dtReal * 0.8);
    gt.arm.rotation.x = -Math.min(1, gt.open * 2) * 1.35;
    gt.flash = Math.max(0, gt.flash - dtReal * 1.2);
    gt.lampMat.color.setHex(gt.color);
    gt.lampMat.emissive.setHex(gt.color);
    gt.lampMat.emissiveIntensity = 0.6 + gt.flash * 3;
    this.hut.ring = Math.max(0, this.hut.ring - dtReal * 1.2);
    this.hut.bell.rotation.z = Math.sin(t * 22) * this.hut.ring * 0.5;
    this.hut.bellMat.emissiveIntensity = 0.4 + this.hut.ring * 2.5;
    this.desk.clerk.rotation.z = Math.sin(t * 3) * 0.04;
    const busy = !!this.trolley.job;
    this.desk.lampMat.color.setHex(busy ? 0xffb300 : GREEN);
    this.desk.lampMat.emissive.setHex(busy ? 0xffb300 : GREEN);
    if (this.adv) this.clockHand.rotation.z = -((this.day + this.dayT / DAY) % 30) / 30 * Math.PI * 2;
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshSlot(a, i) {
    const s = this.slots[a][i], obj = this.objects.get(this.keyOf(a, i));
    const vs = obj ? obj.versions : [], cur = vs[vs.length - 1];
    const inCold = !!cur && !cur.marker && cur.cls === 'GLACIER_IR';
    s.cur.visible = !!cur && !cur.marker && !inCold;
    s.marker.visible = !!cur && cur.marker;
    s.old.forEach((m, k) => { m.visible = vs.length - 1 > k; });
    s.tag.visible = !!cur;
    const A = AISLES[a], name = A.names[i] + A.ext;
    if (cur) {
      const what = cur.marker ? '🚩 delete marker' : inCold ? '❄️ in the back room' : `${cur.size} MB${cur.sse === 'SSE-KMS' ? ' · 🔐 KMS' : ''}`;
      s.tag.setText(`${A.p}${name}\n${what}${vs.length > 1 ? ` · ${vs.length} versions` : ''}`);
    }
    if (a === LOGS) {
      const c = this.cold[i];
      c.cur.visible = inCold && !cur.arriving;
      c.tag.visible = inCold && !cur.arriving;
      if (inCold) c.tag.setText(`${A.p}${name}\n❄️ GLACIER_IR · day ${this.day - cur.born}`);
    }
  }

  refreshWorld() {
    const t = this.trolley;
    const waiting = t.queue.length + (t.job ? 1 : 0);
    this.deskLabel.setText(`🧑‍💼 Your app server (the desk)\n${this.route === 'direct' ? '🎫 signs passes: visitors carry their own boxes' : `🛒 carries every box itself · ${waiting} waiting`}`);
    this.trolleyLabel.setText(t.job ? `🛒 Server's trolley · ${t.job.op === 'put' ? 'storing' : 'fetching'} ${t.job.key}` : '🛒 Server\'s trolley · parked');
    this.corsLabel.setText(this.cors ? '🌐 CORS: https://app.example.com ✓' : '🌐 CORS: no rule');
    const m = this.mpu;
    this.benchLabel.setText(m
      ? `🧩 Multipart: ${m.key}\n${m.parts.filter((p) => p.landed).length}/${m.complete ? PARTS : `${PARTS} (3 sent, then abandoned)`} parts here` +
        (m.complete ? '' : `\n⏸ incomplete: billed, not in LIST${this.adv && this.lifecycle ? ` · aborted at day ${m.started + 7}` : ''}`)
      : '🧩 Multipart bench (empty)');
    this.hutLabel.setText(`🧑‍🔧 Thumbnail worker\n${this.events ? `🔔 s3:ObjectCreated:* on photos/ · ${this.stats.thumbs} made` : '🔕 no event notifications'}`);
    if (this.adv) this.clockLabel.setText(`📅 Day ${this.day}\nlifecycle rules ${this.lifecycle ? 'ON' : 'off'}`);
    for (let i = 0; i < SLOTS; i++) if (this.cold[i].cur.visible) this.refreshSlot(LOGS, i);
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>👥 Visitors (browsers) arriving</h4>
      <div class="btns"><button data-a="vis-">−</button><span class="count" data-v="vis"></span><button data-a="vis+">+</button></div>
      <div class="btns"><button data-a="put">📦 Upload (PUT)</button><button data-a="get">📥 Fetch (GET)</button><button data-a="head">🏷️ HEAD</button><button data-a="del">🗑️ Delete</button></div>
      <h4>📋 LIST</h4>
      <div class="btns"><button data-a="prefix" data-v="prefix"></button><button data-a="delim" data-v="delim"></button></div>
      ${mid ? `<h4>🎫 Passes and the upload route</h4>
      <div class="btns"><button data-a="route" data-v="route"></button><button data-a="short" data-v="short"></button><button data-a="forge">🕵️ Edit a pass</button><button data-a="raw">⚡ Overwrite, then read</button></div>
      <h4>🚧 The gate</h4>
      <div class="btns"><button data-a="cors" data-v="cors"></button><button data-a="anon">🚶 No pass</button><button data-a="bpa" data-v="bpa"></button><button data-a="policy" data-v="policy"></button></div>
      <h4>🧩 Multipart upload</h4>
      <div class="btns"><button data-a="mpu">🧩 Big delivery</button><button data-a="abandon" data-v="abandon"></button></div>` : ''}
      ${adv ? `<h4>🗂️ Versioning · 📅 Lifecycle</h4>
      <div class="btns"><button data-a="versioning" data-v="versioning"></button><button data-a="lifecycle" data-v="lifecycle"></button></div>
      <h4>🔐 Encryption · 🔔 Events</h4>
      <div class="btns"><button data-a="sse" data-v="sse"></button><button data-a="events" data-v="events"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>What</th><th>Count</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="list"></div>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const s = this.stats;
    switch (a) {
      case 'vis+': if (this.streams < 4) this.streams++; break;
      case 'vis-': if (this.streams > 0) this.streams--; break;
      case 'put': case 'get': case 'del': this.spawnVisitor(a); break;
      case 'head': {
        const have = this.existing([PHOTOS, VIDEOS, LOGS, THUMBS]);
        s.heads++;
        if (!have.length) { this.ctx.toast('🏷️ HEAD → 404 (and no body): the bucket is empty.'); break; }
        const key = pick(have), v = this.current(this.objects.get(key));
        this.ctx.toast(`🏷️ HEAD ${key} → 200, no bytes. Content-Type: ${v.type} · Content-Length: ${Math.round(v.size * 1048576)} · ETag: "${v.etag.slice(0, 8)}…${v.kind === 'multipart' ? `-${PARTS}` : ''}" · StorageClass: ${v.cls} · x-amz-meta-uploaded-by: user-42${v.vid !== 'null' ? ` · VersionId: ${v.vid}` : ''}`);
        break;
      }
      case 'prefix': {
        const all = ['', ...AISLES.map((A) => A.p)];
        this.listPrefix = all[(all.indexOf(this.listPrefix) + 1) % all.length];
        if (this.listPrefix) s.listPrefix = true;
        if (this.listDelim) s.listDelim = true;
        break;
      }
      case 'delim':
        this.listDelim = !this.listDelim;
        if (this.listDelim) s.listDelim = true;
        if (this.listPrefix) s.listPrefix = true;
        break;
      case 'route':
        this.route = this.route === 'direct' ? 'server' : 'direct';
        this.ctx.toast(this.route === 'direct'
          ? '🎫 Direct: the desk signs a pass and each visitor carries their own box. The trolley parks.'
          : '🛒 Through the server: every box goes visitor → desk → trolley → shelf. Watch the queue at the desk.', this.route === 'direct' ? 'good' : 'warn');
        break;
      case 'short':
        this.shortPass = !this.shortPass;
        this.ctx.toast(this.shortPass ? `⏳ Passes now last ${SHORT_PASS} s: visitors reach the gate too late.` : `⏳ Passes last ${PASS_LIFE} s again (think ExpiresIn=900, 15 minutes).`);
        break;
      case 'forge': this.spawnVisitor('get', { forge: true }); break;
      case 'anon': this.spawnVisitor('get', { anon: true, key: this.existing([PHOTOS])[0] ?? this.keyOf(PHOTOS, 0) }); break;
      case 'raw': {
        // always the same key, so with versioning on its versions pile up
        const key = this.keyOf(PHOTOS, 0);
        const put = this.putObject(key, {});
        const got = this.getObject(key);
        s.rawChecks++;
        this.ctx.toast(`⚡ PUT ${key} (ETag "${put.etag.slice(0, 8)}…") then GET straight away → ETag "${got.etag.slice(0, 8)}…": the new object, whole. Strong read-after-write.`, 'good');
        break;
      }
      case 'cors':
        this.cors = !this.cors;
        this.ctx.toast(this.cors ? '🌐 CORS rule added: the browser may PUT from https://app.example.com.' : '🌐 CORS rule removed: browsers will block uploads from the web page.', this.cors ? 'good' : 'warn');
        break;
      case 'bpa':
        this.bpa = !this.bpa;
        this.ctx.toast(this.bpa ? '🛡️ Block Public Access ON: public policies are ignored and new ones refused.' : '🛡️ Block Public Access off: a public policy can now take effect. Careful!', this.bpa ? 'good' : 'warn');
        break;
      case 'policy':
        if (!this.policy && this.bpa) { s.bpaBlocked++; this.ctx.toast('🛡️ PutBucketPolicy refused: Block Public Access (BlockPublicPolicy) is on, so a "Principal": "*" policy cannot be added.', 'bad'); break; }
        this.policy = !this.policy;
        this.ctx.toast(this.policy ? '🌍 Bucket policy: anyone may GET photos/*. Try "No pass" now.' : '🔒 Public policy removed: the bucket is private again.', this.policy ? 'warn' : 'good');
        break;
      case 'mpu': this.startMpu(true); break;
      case 'abandon': if (this.mpu && !this.mpu.complete) this.abortMpu(false); else this.startMpu(false); break;
      case 'versioning':
        this.vstate = this.vstate === 'enabled' ? 'suspended' : 'enabled';
        this.ctx.toast(this.vstate === 'enabled'
          ? '🗂️ Versioning ENABLED: every overwrite keeps the old box (top shelf), and a delete plants a red delete marker.'
          : '🗂️ Versioning SUSPENDED: old versions stay, new writes get version "null" and replace each other. It can never go back to unversioned.', 'good');
        break;
      case 'lifecycle':
        this.lifecycle = !this.lifecycle;
        this.ctx.toast(this.lifecycle ? '📅 Lifecycle rules ON: logs/ go cold at 30 days and expire at 120; old versions go 30 days after being replaced; unfinished uploads are aborted after 7.' : '📅 Lifecycle rules off: nothing moves or expires by itself.');
        break;
      case 'sse':
        this.sse = this.sse === 'SSE-S3' ? 'SSE-KMS' : 'SSE-S3';
        this.ctx.toast(this.sse === 'SSE-KMS' ? '🔐 New uploads use SSE-KMS (alias/photo-app). Their ETags are no longer MD5s.' : '🔐 New uploads use SSE-S3, the default since January 2023.');
        break;
      case 'events':
        this.events = !this.events;
        this.ctx.toast(this.events ? '🔔 Events ON: every new photos/ object sends s3:ObjectCreated to the worker\'s queue.' : '🔕 Events off.');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.dirty = true;
    this.refreshPanel();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    const s = this.stats;
    set('vis', (n) => { n.textContent = this.streams; });
    set('prefix', (n) => toggle(n, !!this.listPrefix, `prefix: ${this.listPrefix || '(none)'}`));
    set('delim', (n) => toggle(n, this.listDelim, this.listDelim ? 'delimiter: /' : 'delimiter: none'));
    set('route', (n) => toggle(n, this.route === 'direct', this.route === 'direct' ? '🎫 Route: direct (pass)' : '🛒 Route: through server'));
    set('short', (n) => toggle(n, this.shortPass, this.shortPass ? `⏳ Short passes (${SHORT_PASS} s)` : `⏳ Passes ${PASS_LIFE} s`));
    set('cors', (n) => toggle(n, this.cors, this.cors ? '🌐 CORS rule: ON' : '🌐 CORS rule: none'));
    set('bpa', (n) => toggle(n, this.bpa, this.bpa ? '🛡️ Block Public Access: ON' : '🛡️ Block Public Access: off'));
    set('policy', (n) => toggle(n, this.policy, this.policy ? '🌍 Public-read policy: ON' : '🌍 Add public-read policy'));
    set('abandon', (n) => { n.textContent = this.mpu && !this.mpu.complete ? '🧹 Abort it' : '⏸ Abandon a delivery'; });
    set('versioning', (n) => toggle(n, this.vstate === 'enabled', { off: '🗂️ Versioning: never enabled', enabled: '🗂️ Versioning: ENABLED', suspended: '🗂️ Versioning: suspended' }[this.vstate]));
    set('lifecycle', (n) => toggle(n, this.lifecycle, this.lifecycle ? '📅 Lifecycle: ON' : '📅 Lifecycle: off'));
    set('sse', (n) => toggle(n, this.sse === 'SSE-KMS', `🔐 ${this.sse}`));
    set('events', (n) => toggle(n, this.events, this.events ? '🔔 Events: ON' : '🔔 Events: off'));
    for (const sp of [0, 1, 2]) set('speed' + sp, (n) => { n.className = this.speed === sp ? 'on' : ''; });
    const objs = [...this.objects.values()];
    const live = objs.filter((o) => !this.current(o).marker).length;
    const lp = this.lastPut;
    const rows = [
      ['📦 Objects (current)', live],
      ...(this.adv ? [['🗂️ Versions stored', objs.reduce((n, o) => n + o.versions.filter((v) => !v.marker).length, 0)], ['🚩 Delete markers on top', objs.length - live], ['📅 Day', this.day]] : []),
      ['📦 PUT', s.puts], ['📥 GET ok · 404', `${s.gets} · ${s.notFound}`], ['🏷️ HEAD', s.heads], ['🗑️ DELETE', s.deletes],
      ...(this.mid ? [['⛔ Refused at the gate', s.refused], ['🛒 MB the server carried', s.serverMB.toFixed(1)], ['🎫 MB carried by visitors', s.directMB.toFixed(1)]] : []),
      ...(this.mid && lp ? [['🔖 Last upload ETag', `"${lp.etag.slice(0, 6)}…${lp.kind === 'multipart' ? `-${PARTS}` : ''}" · ${{ md5: 'MD5 of bytes', kms: 'not MD5 (KMS)', multipart: 'not MD5 (multipart)' }[lp.kind]}`]] : []),
    ];
    set('table', (n) => { n.innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join(''); });
    set('list', (n) => {
      const r = this.list();
      const items = [...r.prefixes.map((p) => `📁 ${p}`), ...r.keys];
      const shown = items.slice(0, 8).join('<br>') + (items.length > 8 ? `<br>… and ${items.length - 8} more` : '');
      n.innerHTML = `<b>LIST</b> prefix=<b>${this.listPrefix || '""'}</b>${this.listDelim ? ' delimiter=<b>/</b>' : ''}:<br>${shown || '(nothing)'}` +
        (r.prefixes.length ? '<br><i>📁 = CommonPrefixes: just shared starts of keys</i>' : '');
    });
    set('totals', (n) => {
      n.innerHTML = this.adv
        ? `Versioning <b>${this.vstate === 'off' ? 'never enabled' : this.vstate}</b> · ${this.sse} · old boxes sit on the top shelf, 🚩 = delete marker.`
        : this.mid
          ? (this.route === 'direct' ? 'Direct: the server only signs passes; <b>it never touches the bytes</b>.' : 'Through the server: <b>every byte</b> passes through the server, one trolley-load at a time.')
          : 'A box\'s label is its <b>key</b>. Aisles are shared <b>prefixes</b>, not folders: the bucket is one flat list.';
    });
  }
}
