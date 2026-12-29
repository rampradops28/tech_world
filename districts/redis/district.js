// The Redis district: the Speed Library, with a live, simplified Redis running inside it.
// Readers = the app's requests, the front-desk bookcase = a Redis server (the cache, in memory), books = keys,
// the stone archive = the database (slow, on disk). The look lives in models.js, the words in content.js.
//
// Three levels show more of the library and the Control Room:
//   basic         readers, the desk shelf (8 slots, allkeys-lru), TTL, the archive, cache-aside reads and writes, gauges
//   intermediate  + maxmemory and the eviction policy, delete-on-write off (stale data), stampede with a lock, jittered
//                 TTLs and warm-up, INCR vs GET+SET, a rate limit
//   advanced      + persistence (off / RDB / AOF) and restarts, a replica with Sentinel failover, cluster hash slots,
//                 Pub/Sub and a stream
//
// What is simplified (and said so on the cards where it matters):
//   - every book takes one slot of memory; the other keys (visits, recent, top, the rate counters) are tiny and not
//     counted against maxmemory
//   - time runs about a thousand times slower than real Redis: a hit takes ~0.45 s here (well under 1 ms in reality),
//     a miss ~2.6 s (a database round trip of a few ms), TTLs are 10 or 30 seconds
//   - LRU and LFU are exact here; Redis samples a few keys (maxmemory-samples) to approximate them. LFU here counts uses
//     and halves every count every 20 s; Redis uses a small logarithmic counter that decays over minutes
//   - an expired key leaves the shelf the moment its TTL ends; Redis removes it when touched or in a background sweep
//     (it is never returned after expiry either way)
//   - the RDB snapshot runs every 15 s (real save rules count time and changes); AOF "everysec" is modelled as a copy of
//     the data taken every second, so a crash loses up to about a second of writes
//   - replication sends each write to the replica 1.5 s later; Sentinel needs 2 s to agree and 1.2 s to promote
//   - the rate limit is a fixed window of 10 s; while Redis is down the app skips counting (fails open) and reads the
//     database directly
//   - cluster slots are the real CRC16(key) mod 16384, but only shown as labels: the shelf is still one server
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeBook, makeSlip, buildGround, buildStacks, buildShelf, slotPos, SHELF, BOOK, buildArchive, buildGauge, buildReader,
  buildBoard, buildCabinet, buildSentinel, buildSpeaker,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const READER_X = -21, READER_Z = [-6, -3, 0, 3, 6];
const DESKS = [{ x: -5, z: -3 }, { x: 18, z: 1 }];   // desk A (the primary at first) and desk B (the replica)
const ARCHIVE = { x: 12, z: -17.5 };
const GAUGES = [{ x: 1.4, z: -3 }, { x: 3.2, z: -3 }];
const BOARD = { x: -14, z: -11.5 };
const CABINET = { x: -11.5, z: -4.5 };
const SENTINEL_X = [22.5, 25, 27.5], SENTINEL_Z = -7;
const SPEAKER = { x: -17, z: 9 };
const SLOTS = SHELF.cols * SHELF.rows;              // 12: the most memory the shelf can be given

// ---- timing (seconds of simulated time) ----
const ASK_EVERY = 1.1;          // each reader asks for a book this often
const HIT_FLIGHT = 0.45;
const DB_LEG = 1.3;             // a runner's walk to the archive, and back again
const REPL_LAG = 1.5;
const DOWN_AFTER = 2.0;         // Sentinel's down-after time
const PROMOTE = 1.2;            // from agreeing to the replica being primary
const RESTART = 3.5;
const SNAP_EVERY = 15;
const RATE_WINDOW = 10, RATE_LIMIT = 5;
const GETSET_GAP = 0.35;        // the app's round trip between its GET and its SET in the racy counter
const LFU_HALVE = 20;
const HIT_WINDOW = 40;          // the hit-rate gauge counts the last 40 requests

const NKEYS = 14;
const KEYS = Array.from({ length: NKEYS }, (_, i) => ({
  name: `book:${i + 1}`, color: new THREE.Color().setHSL(i / NKEYS, 0.62, 0.5).getHex(), weight: 1 / (i + 1) ** 1.2,
}));
const KEY = Object.fromEntries(KEYS.map((k) => [k.name, k]));
const WSUM = KEYS.reduce((a, k) => a + k.weight, 0);
const POLICIES = ['noeviction', 'allkeys-lru', 'volatile-lru', 'allkeys-lfu'];
const TTLS = [0, 10, 30];
const PERSIST = ['off', 'rdb', 'aof'];
const READER_COLORS = [0x26a69a, 0xef5350, 0x5c6bc0, 0xffa726, 0xab47bc];

/** CRC16-XMODEM, the one Redis Cluster uses: CLUSTER KEYSLOT somekey = 11058. */
function crc16(str) {
  let crc = 0;
  for (const b of new TextEncoder().encode(str)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
/** The hash slot of a key: only the part inside the first non-empty {...} is hashed, if there is one. */
export function keySlot(key) {
  const s = key.indexOf('{');
  if (s >= 0) {
    const e = key.indexOf('}', s + 1);
    if (e > s + 1) key = key.slice(s + 1, e);
  }
  return crc16(key) % 16384;
}
// the slot ranges redis-cli --cluster create gives three primaries
const shardOf = (slot) => (slot <= 5460 ? 'A' : slot <= 10922 ? 'B' : 'C');

const emptyNode = (i) => ({ i, up: true, data: new Map(), visits: 0, recent: [], top: new Map() });
const cloneNode = (n) => ({
  data: new Map([...n.data].map(([k, e]) => [k, { ...e }])), visits: n.visits, recent: n.recent.slice(), top: new Map(n.top),
});

export default {
  content,
  diagrams,
  build: (ctx) => new RedisDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's; the lab door beside the
  // board opens onto the library
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['⚡ Memory first\n(the database is the truth)', '⏳ Every copy gets a TTL\n(so stale data ends)', '✏️ Update the DB, then DEL\n(cache-aside writes)'],
    labLook: [-5, 1.6, -3],
    // the Try-it actions a practical runs by itself (they only add requests or messages; the switches are left to you)
    autoTry: ['read+', 'ask', 'update', 'stampede', 'warm', 'greedy', 'publish'],
  },
};

class RedisDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.flyers = [];
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildDesks();
    this.buildArchive();
    this.buildReaders();
    this.buildAdvanced();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  /** A label that faces you at (x, y, z); pointing at it opens `card`. */
  label(text, opts, x, y, z, card, parent = this.g) {
    const l = this.ctx.makeLabel(text, opts);
    l.position.set(x, y, z);
    parent.add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  /** Puts a built model (with its `group`) at (x, z). */
  put(m, x, z, parent = this.g) {
    m.group.position.set(x, 0, z);
    parent.add(m.group);
    return m;
  }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    const s = this.static;
    s.add(buildGround(G));
    s.add(buildStacks(G, -28, 28, -23.6));
    ctx.addCollider(-28, -24.2, 28, -23.1);
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    s.add(fence);
    let seed = 60;
    for (const [x, z] of [[-27, 21], [27, 21], [27, 10]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      s.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    // the board of other keys (data types) behind the desk
    this.board = buildBoard(G);
    this.board.group.position.set(BOARD.x, 0, BOARD.z);
    this.g.add(this.board.group);
    ctx.addInteractable(this.board.face, 'types');
    ctx.addCollider(BOARD.x - 3.4, BOARD.z - 0.4, BOARD.x + 3.4, BOARD.z + 0.3);
    // the gauges: memory and hit rate
    this.gauges = GAUGES.map((p, i) => {
      const m = this.put(buildGauge(G, i ? 0x2fb36d : 0x2f7de1), p.x, p.z);
      ctx.noAO(m.glass);
      const label = this.label('', { scale: 0.0068, far: 30 }, p.x, m.top + 0.2, p.z, i ? 'hitrate' : 'maxmemory');
      this.pick(m.group, i ? 'hitrate' : 'maxmemory', 1.3, 4.2, 1.3, 0, G + 2.1, 0);
      ctx.addCollider(p.x - 0.65, p.z - 0.65, p.x + 0.65, p.z + 0.65);
      return { ...m, label };
    });
  }

  buildDesks() {
    const { g, ctx, G } = this;
    this.desks = DESKS.map((p, d) => {
      const group = new THREE.Group();
      group.position.set(p.x, 0, p.z);
      g.add(group);
      const shelf = buildShelf(G, d ? 0x7bd88f : 0xffd23f);
      group.add(shelf.group);
      this.pick(group, d ? 'replication' : 'overview', shelf.width, 3.9, 1.2, 0, G + 1.9, 0);
      const books = [], bars = [], tags = [];
      for (let i = 0; i < SLOTS; i++) {
        const pos = slotPos(i, G);
        const book = makeBook(0xffffff, true);
        book.position.copy(pos);
        book.visible = false;
        group.add(book);
        ctx.addInteractable(book, 'getset');
        // the TTL bar above the book
        const bar = new THREE.Mesh(new THREE.BoxGeometry(BOOK.w, 0.07, 0.07), this.h.ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 0.8 }));
        bar.position.set(pos.x, pos.y + BOOK.h / 2 + 0.1, 0.3);
        bar.visible = false;
        group.add(bar);
        const tag = ctx.makeLabel('', { scale: 0.0042, fontSize: 40, pad: 8, near: 3, far: 13 });
        tag.position.set(pos.x, pos.y, BOOK.d / 2 + 0.25);
        tag.visible = false;
        group.add(tag);
        books.push(book); bars.push(bar); tags.push(tag);
      }
      const title = this.label('', { scale: 0.0085, bg: 'rgba(16,22,40,0.9)', border: d ? '#7bd88f' : '#ffd23f', far: 40 }, 0, G + 4.6, 0, d ? 'replication' : 'overview', group);
      const collider = ctx.addCollider(p.x - shelf.width / 2 - 1, p.z - 0.6, p.x + shelf.width / 2 + 1, p.z + 0.8);
      return { d, ...p, group, shelf, books, bars, tags, title, collider };
    });
    // the cable that carries writes to the replica
    this.replCable = this.h.makeCable(0x7bd88f, 0.05, 1.2);
    g.add(this.replCable);
    this.replCable.setEnds(new THREE.Vector3(DESKS[0].x + 4.5, G + 3.8, DESKS[0].z), new THREE.Vector3(DESKS[1].x - 4.5, G + 3.8, DESKS[1].z), 3);
    this.replPulse = 0;
  }

  buildArchive() {
    const { ctx, G } = this;
    const a = buildArchive(G);
    a.group.position.set(ARCHIVE.x, 0, ARCHIVE.z);
    this.static.add(a.group);
    this.archive = a;
    this.archiveDoor = a.door.clone().add(new THREE.Vector3(ARCHIVE.x, 0, ARCHIVE.z));
    this.pick(this.g, 'cacheaside', 13, 8, 9, ARCHIVE.x, G + 4, ARCHIVE.z);
    this.archiveLabel = this.label('', { scale: 0.0085, bg: 'rgba(60,40,20,0.9)', far: 45 }, ARCHIVE.x, G + 7.4, ARCHIVE.z + 5.2, 'cacheaside');
    ctx.addCollider(ARCHIVE.x - 7.2, ARCHIVE.z - 4.6, ARCHIVE.x + 7.2, ARCHIVE.z + 4.6);
  }

  buildReaders() {
    const { g, ctx, G } = this;
    this.readers = READER_Z.map((z, i) => {
      const m = this.put(buildReader(G, READER_COLORS[i], i), READER_X, z);
      this.pick(m.group, 'cacheaside', 1.8, 2, 1.2, 0.4, G + 1, 0);
      const label = this.label('', { scale: 0.0062, far: 26 }, READER_X, G + 2.5, z, 'cacheaside');
      const collider = ctx.addCollider(READER_X - 0.4, z - 0.6, READER_X + 1.2, z + 0.6);
      return { i, z, ...m, label, collider, hand: m.hand.clone().add(new THREE.Vector3(READER_X, 0, z)), timer: i * 0.37, pulse: 0, deny: 0, win: -1, count: 0, heard: 0 };
    });
  }

  /** What only Advanced shows: the replica desk, the Sentinels, the disk cabinet and the loudspeaker. */
  buildAdvanced() {
    const { ctx, G } = this;
    const A = this.advGroup = new THREE.Group();
    this.g.add(A);
    const col = (x, z, hw, hd) => ctx.addCollider(x - hw, z - hd, x + hw, z + hd);
    this.advColliders = [this.desks[1].collider, col(CABINET.x, CABINET.z, 1, 0.65), col(SPEAKER.x, SPEAKER.z, 0.4, 0.4)];
    this.cabinet = this.put(buildCabinet(G), CABINET.x, CABINET.z, A);
    this.pick(A, 'rdb', 2, 2.6, 1.3, CABINET.x, G + 1.3, CABINET.z);
    this.cabinetLabel = this.label('', { scale: 0.0062, far: 24 }, CABINET.x, G + 3.3, CABINET.z, 'aof', A);
    this.sentinels = SENTINEL_X.map((x) => {
      this.pick(A, 'sentinel', 1, 4, 1, x, G + 2.5, SENTINEL_Z);
      this.advColliders.push(col(x, SENTINEL_Z, 0.5, 0.4));
      return this.put(buildSentinel(G), x, SENTINEL_Z, A);
    });
    this.sentinelLabel = this.label('', { scale: 0.0068, far: 30 }, SENTINEL_X[1], G + 4.8, SENTINEL_Z, 'sentinel', A);
    this.speaker = this.put(buildSpeaker(G), SPEAKER.x, SPEAKER.z, A);
    this.pick(A, 'pubsub', 1.6, 4, 1.6, SPEAKER.x, G + 2.2, SPEAKER.z);
    this.label('📣 Pub/Sub · news', { scale: 0.0062, far: 26 }, SPEAKER.x, G + 4.6, SPEAKER.z, 'pubsub', A);
    this.clusterLabel = this.label('🧩 Cluster view: slot = CRC16(key) mod 16384\nshard A 0–5460 · B 5461–10922 · C 10923–16383',
      { scale: 0.0062, bg: 'rgba(60,30,90,0.9)', far: 30 }, DESKS[0].x, G + 5.6, DESKS[0].z, 'cluster');
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the library to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    const adv = level === 'advanced';
    this.advGroup.visible = adv;
    this.desks[1].group.visible = adv;
    for (const c of this.advColliders) if (c) c.off = !adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Empties the shelves and puts every setting back to its starting value for the level. */
  reset() {
    for (const f of this.flyers) this.g.remove(f.mesh);
    this.flyers = [];
    this.loads = [];
    this.pending = [];        // requests scheduled for later: { at, reader, key, tag }
    this.racy = [];           // GET+SET increments waiting for their SET
    this.repl = [];           // writes on their way to the replica
    this.nodes = [emptyNode(0), emptyNode(1)];
    this.primary = 0;
    this.db = Object.fromEntries(KEYS.map((k) => [k.name, 1]));
    this.speed = 1;
    this.activeReaders = 3;
    this.ttl = 30;
    this.mem = 8;
    this.policy = 'allkeys-lru';
    this.invalidate = true;
    this.lockOn = false;
    this.jitterOn = false;
    this.counterMode = 'INCR';
    this.limitOn = false;
    this.persist = 'rdb';
    this.rdb = null;
    this.aof = null;
    this.snapT = 0;
    this.aofT = 0;
    this.replicaOn = false;
    this.slotsShown = false;
    this.failover = null;
    this.restartAt = 0;
    this.rejoinAt = 0;
    this.stampede = null;
    this.window = [];
    this.expiries = [];
    this.lfuT = 0;
    this.streamLen = 0;
    this.warned = {};
    this.stats = {
      requests: 0, hits: 0, misses: 0, hitRate: 0, dbReads: 0, askHit: 0, expired: 0, updates: 0, evictions: 0,
      evictedLru: 0, evictedLfu: 0, oomErrors: 0, staleServed: 0, stampedeLoads: 0, lockedStampede: false, lostIncrements: 0,
      refused: 0, maxExpireBurst: 0, warmed: 0, jitterWarm: 0, coldRestart: 0, rdbRestore: 0, aofRestore: 0, failovers: 0,
      lostWrites: 0, slotsShown: false, published: 0, cacheDown: 0, visitsTrue: 0, readers: 3,
    };
    this.refreshReaders();
  }

  // =====================================================================
  // the simulation
  // =====================================================================
  /** The primary, or null while it is down (the app then reads the database directly). */
  prim() { const P = this.nodes[this.primary]; return P.up ? P : null; }
  replica() { return this.adv && this.replicaOn ? this.nodes[1 - this.primary] : null; }
  pickKey() {
    let r = Math.random() * WSUM;
    for (const k of KEYS) { r -= k.weight; if (r <= 0) return k.name; }
    return KEYS[0].name;
  }
  ttlFor(base = this.ttl) {
    if (!base) return 0;
    // jitter here is ±25% so it can be seen; ±10% is a common choice in real code
    return this.jitterOn ? base * (0.75 + Math.random() * 0.5) : base;
  }
  /** GET, as Redis sees it: an expired key counts as missing (and is removed now). */
  lookup(P, key) {
    const e = P.data.get(key);
    if (e && e.exp && e.exp <= this.time) { this.expire(P, e); return null; }
    return e ?? null;
  }
  deskPos(nodeIndex, slot) {
    const d = this.desks[nodeIndex];
    return slotPos(slot, this.G).add(new THREE.Vector3(d.x, 0, d.z));
  }

  /** Sends a write on to the replica (asynchronously: it is applied REPL_LAG seconds later). */
  replicate(op) {
    const R = this.replica();
    if (R && R.up) this.repl.push({ t: this.time, op });
  }
  apply(node, op) {
    if (op.op === 'set') node.data.set(op.key, { key: op.key, v: op.v, exp: op.exp, slot: op.slot, lastUse: this.time, freq: 1 });
    else if (op.op === 'del') node.data.delete(op.key);
    else if (op.op === 'count') { node.visits = op.visits; node.recent = op.recent.slice(); node.top = new Map(op.top); }
  }

  /** SET key v EX ttl on node P. Returns false when the write is refused (OOM). */
  setKey(P, key, v, ttl) {
    let e = P.data.get(key);
    if (!e) {
      while (P.data.size >= this.mem) {
        if (!this.evict(P)) {
          this.stats.oomErrors++;
          this.warn('oom', `🚫 (error) OOM command not allowed when used memory > 'maxmemory'. Policy ${this.policy} may not remove anything, so the SET of ${key} failed. Reads still work.`, 'bad');
          return false;
        }
      }
      const used = new Set([...P.data.values()].map((x) => x.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      e = { key, slot, freq: 0 };
      P.data.set(key, e);
    }
    e.v = v;
    e.exp = ttl ? this.time + ttl : 0;
    e.lastUse = this.time;
    e.freq = Math.max(e.freq, 1);
    this.replicate({ op: 'set', key, v, exp: e.exp, slot: e.slot });
    return true;
  }

  del(P, key) {
    if (!P.data.delete(key)) return false;
    this.replicate({ op: 'del', key });
    return true;
  }

  expire(P, e) {
    P.data.delete(e.key);
    this.replicate({ op: 'del', key: e.key });
    this.stats.expired++;
    this.dropBook(this.primary, e, 0x9aa5b1);
    this.expiries.push(this.time);
    this.expiries = this.expiries.filter((t) => this.time - t <= 1);
    this.stats.maxExpireBurst = Math.max(this.stats.maxExpireBurst, this.expiries.length);
  }

  /** Makes room by the policy. Returns false if the policy may not remove anything. */
  evict(P) {
    const all = [...P.data.values()];
    let pool = all;
    if (this.policy === 'noeviction') return false;
    if (this.policy === 'volatile-lru') pool = all.filter((e) => e.exp);
    if (!pool.length) return false;
    const lfu = this.policy === 'allkeys-lfu';
    const victim = pool.reduce((a, b) => (lfu ? (b.freq < a.freq || (b.freq === a.freq && b.lastUse < a.lastUse)) : b.lastUse < a.lastUse) ? b : a);
    P.data.delete(victim.key);
    this.replicate({ op: 'del', key: victim.key });
    this.stats.evictions++;
    if (lfu) this.stats.evictedLfu++; else this.stats.evictedLru++;
    this.dropBook(this.primary, victim, 0xe5484d);
    this.warn('evict', `🗂️ The shelf is full: ${this.policy} evicted ${victim.key} (${lfu ? 'used least often' : 'used least recently'}).`);
    return true;
  }

  /** The app's counting on each request: INCR visits (or the racy GET then SET), LPUSH recent, ZINCRBY top. */
  count(P, key) {
    this.stats.visitsTrue++;
    if (this.counterMode === 'INCR') P.visits++;
    else this.racy.push({ at: this.time + GETSET_GAP, read: P.visits, node: P });
    P.recent = [key, ...P.recent.filter((k) => k !== key)].slice(0, 5);
    P.top.set(key, (P.top.get(key) ?? 0) + 1);
    this.replicate({ op: 'count', visits: P.visits, recent: P.recent, top: [...P.top] });
  }

  /** One reader asks for one book: the cache-aside read. */
  ask(reader, key, tag = '') {
    const s = this.stats;
    if (this.limitOn && this.prim()) {
      // INCR rate:<reader>:<window> + EXPIRE: a fixed window per reader
      const w = Math.floor(this.time / RATE_WINDOW);
      if (reader.win !== w) { reader.win = w; reader.count = 0; }
      reader.count++;
      if (reader.count > RATE_LIMIT) {
        s.refused++;
        reader.deny = 1;
        this.warn('limit', `🚦 Reader ${reader.i + 1} asked ${reader.count} times in this ${RATE_WINDOW}-second window (limit ${RATE_LIMIT}): refused with 429.`, 'warn');
        return;
      }
    }
    s.requests++;
    const P = this.prim();
    if (!P) {
      // Redis is down: the app goes straight to the database and cannot fill the cache
      s.cacheDown++;
      this.record(false);
      this.startLoad(key, reader, false, tag);
      return;
    }
    this.count(P, key);
    const e = this.lookup(P, key);
    if (e) {
      e.lastUse = this.time;
      e.freq++;
      s.hits++;
      this.record(true);
      if (tag === 'ask2') s.askHit++;
      if (e.v < this.db[key]) {
        s.staleServed++;
        this.warn('stale', `🥖 Reader ${reader.i + 1} got ${key} edition ${e.v}, but the archive has edition ${this.db[key]}: stale data.`, 'warn');
      }
      this.fly(this.small(key), this.deskPos(this.primary, e.slot), reader.hand, HIT_FLIGHT, 1.2, () => { reader.pulse = 1; });
      return;
    }
    s.misses++;
    this.record(false);
    if (this.lockOn) {
      // SET lock:<key> NX failed: someone is already loading it, so wait and read the cache afterwards
      const l = this.loads.find((x) => x.key === key && x.fill);
      if (l) { l.waiters.push(reader); return; }
    }
    this.startLoad(key, reader, true, tag);
  }

  record(hit) {
    this.window.push(hit ? 1 : 0);
    if (this.window.length > HIT_WINDOW) this.window.shift();
    this.stats.hitRate = Math.round(100 * this.window.reduce((a, b) => a + b, 0) / this.window.length);
  }

  /** A miss: a runner takes a slip to the archive, brings the book back, puts it on the shelf (fill) and hands it over. */
  startLoad(key, reader, fill, tag) {
    const s = this.stats;
    s.dbReads++;
    const load = { key, reader, fill, tag, waiters: [], node: this.primary };
    this.loads.push(load);
    const same = this.loads.filter((l) => l.key === key).length;
    if (this.stampede && key === this.stampede.key) this.stampede.peak = Math.max(this.stampede.peak, same);
    this.fly(makeSlip(), reader.hand, this.archiveDoor, DB_LEG, 2, () => {
      const v = this.db[key];        // the database answers with what it holds now
      const P = this.prim();
      const toShelf = fill && P && P.i === load.node;
      const target = toShelf ? this.deskPos(P.i, Math.min(SLOTS - 1, P.data.get(key)?.slot ?? 5)) : reader.hand;
      this.fly(this.small(key), this.archiveDoor, target, DB_LEG, 3, () => {
        this.loads.splice(this.loads.indexOf(load), 1);
        const P2 = this.prim();
        let filled = false;
        if (toShelf && P2 && P2.i === load.node) filled = this.setKey(P2, key, v, this.ttlFor());
        const from = target;
        for (const r of [reader, ...load.waiters]) {
          if (r === reader && !toShelf) { r.pulse = 1; continue; }
          this.fly(this.small(key), from, r.hand, HIT_FLIGHT, 1.2, () => { r.pulse = 1; });
        }
      });
    });
  }

  /** A small copy of a book, as it flies to a reader or from the archive. */
  small(key) {
    const m = makeBook(KEY[key].color);
    m.scale.setScalar(0.6);
    return m;
  }

  /** A book leaving the shelf: it drops and shrinks, in red (evicted) or grey (expired). */
  dropBook(nodeIndex, e, color) {
    const from = this.deskPos(nodeIndex, e.slot);
    const m = makeBook(color);
    this.fly(m, from, from.clone().add(new THREE.Vector3(0, -1.2, 1.4)), 0.7, 0.4, null, true);
  }

  fly(mesh, from, to, dur, arc, done, shrink = false) {
    mesh.position.copy(from);
    this.g.add(mesh);
    this.flyers.push({ mesh, from: from.clone(), to: to.clone(), t: 0, dur, arc, done, shrink });
  }

  warn(id, msg, kind) {
    if (this.warned[id] && this.time - this.warned[id] < 6) return;
    this.warned[id] = this.time;
    this.ctx.toast(msg, kind);
  }

  // ---- crashes, restarts and failover (Advanced) ----
  crash() {
    const P = this.nodes[this.primary];
    if (!P.up || this.failover || this.rejoinAt) return;
    P.up = false;
    this.crashVisits = P.visits;
    this.racy = [];
    const R = this.replica();
    if (R && R.up) {
      // what the primary had not yet sent to the replica dies with it
      this.failover = { t: 0, agreed: false, lostOps: this.repl.length };
      this.repl = [];
      this.ctx.toast('💥 The primary crashed. The Sentinels are watching: once 2 of 3 agree it is down, they promote the replica.', 'bad');
    } else {
      this.restartAt = this.time + RESTART;
      this.ctx.toast(`💥 The primary crashed. It restarts in a few seconds and loads ${this.persist === 'off' ? 'nothing (persistence is off)' : this.persist === 'rdb' ? 'the last RDB snapshot' : 'the AOF'}. Meanwhile the app reads the archive directly.`, 'bad');
    }
    this.refreshPanel();
  }

  restart() {
    const P = this.nodes[this.primary];
    const src = this.persist === 'rdb' ? this.rdb : this.persist === 'aof' ? this.aof : null;
    Object.assign(P, src ? cloneNode(src) : { data: new Map(), visits: 0, recent: [], top: new Map() }, { up: true });
    for (const e of [...P.data.values()]) if (e.exp && e.exp <= this.time) P.data.delete(e.key);
    this.restartAt = 0;
    const lost = this.crashVisits - P.visits;
    if (this.persist === 'off') this.stats.coldRestart++;
    else if (this.persist === 'rdb') this.stats.rdbRestore++;
    else this.stats.aofRestore++;
    this.ctx.toast(!src
      ? `🔁 Back up, but empty: ${this.persist === 'off' ? 'persistence was off' : 'there was no snapshot yet'}, so every key is gone and visits starts again from 0 (${lost} counts lost). The cache refills from the archive.`
      : `🔁 Back up from the ${this.persist === 'rdb' ? 'last RDB snapshot' : 'AOF'}: ${P.data.size} books restored, visits ${this.crashVisits} → ${P.visits} (${lost} count${lost === 1 ? '' : 's'} lost).`,
    this.persist === 'aof' ? 'good' : 'warn');
    this.refreshPanel();
  }

  promote() {
    const old = this.nodes[this.primary], R = this.nodes[1 - this.primary];
    const lostOps = this.failover.lostOps;
    this.primary = R.i;
    this.failover = null;
    this.stats.failovers++;
    this.stats.lostWrites += lostOps;
    const lost = this.crashVisits - R.visits;
    this.ctx.toast(`👑 Failover: the replica is the new primary. ${lostOps} write${lostOps === 1 ? ' was' : 's were'} not yet copied and ${lostOps === 1 ? 'is' : 'are'} lost (visits ${this.crashVisits} → ${R.visits}, ${lost} lost).`, lostOps ? 'warn' : 'good');
    this.rejoinAt = this.time + 4;
    old.data = new Map();
    this.refreshPanel();
  }

  rejoin() {
    // the old primary comes back; Sentinel makes it a replica of the new one, and it copies everything (full sync)
    const old = this.nodes[1 - this.primary], P = this.nodes[this.primary];
    Object.assign(old, cloneNode(P), { up: true });
    this.rejoinAt = 0;
    this.ctx.toast('🔁 The old primary is back, as a replica of the new one. It copied the whole dataset.', 'good');
    this.refreshPanel();
  }

  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) this.tick(dt);
    this.animate(dt, dtReal);
  }

  tick(dt) {
    const s = this.stats;
    for (const r of this.readers.slice(0, this.activeReaders)) {
      r.timer += dt;
      if (r.timer >= ASK_EVERY) { r.timer -= ASK_EVERY * (0.85 + Math.random() * 0.3); this.ask(r, this.pickKey()); }
    }
    const due = this.pending.filter((p) => p.at <= this.time);
    this.pending = this.pending.filter((p) => p.at > this.time);
    for (const p of due) this.ask(p.reader, p.key, p.tag);
    // the racy counter: each SET writes back what its GET read, plus one
    const P = this.prim();
    for (const r of this.racy.filter((x) => x.at <= this.time)) {
      if (P !== r.node) continue;
      s.lostIncrements += Math.max(0, P.visits - r.read);
      P.visits = r.read + 1;
      this.replicate({ op: 'count', visits: P.visits, recent: P.recent, top: [...P.top] });
    }
    this.racy = this.racy.filter((x) => x.at > this.time);
    if (P) {
      for (const e of [...P.data.values()]) if (e.exp && e.exp <= this.time) this.expire(P, e);
      this.lfuT += dt;
      if (this.lfuT >= LFU_HALVE) { this.lfuT = 0; for (const e of P.data.values()) e.freq = Math.floor(e.freq / 2); }
      if (this.adv && this.persist === 'rdb') {
        this.snapT += dt;
        if (this.snapT >= SNAP_EVERY) this.snapshot();
      }
      if (this.adv && this.persist === 'aof') {
        this.aofT += dt;
        if (this.aofT >= 1) { this.aofT = 0; this.aof = cloneNode(P); }
      }
    }
    // replication: writes reach the replica REPL_LAG seconds later
    const R = this.replica();
    while (this.repl.length && this.time - this.repl[0].t >= REPL_LAG) {
      const { op } = this.repl.shift();
      if (R && R.up) { this.apply(R, op); this.replPulse = 1; }
    }
    if (this.failover) {
      this.failover.t += dt;
      if (!this.failover.agreed && this.failover.t >= DOWN_AFTER) {
        this.failover.agreed = true;
        this.ctx.toast('🦉 Two Sentinels of three agree: the primary is down (quorum 2). They elect a leader to fail over.', 'warn');
      }
      if (this.failover.t >= DOWN_AFTER + PROMOTE) this.promote();
    }
    if (this.restartAt && this.time >= this.restartAt) this.restart();
    if (this.rejoinAt && this.time >= this.rejoinAt) this.rejoin();
    if (this.stampede && this.time >= this.stampede.until && !this.loads.some((l) => l.key === this.stampede.key)) {
      const st = this.stampede;
      this.stampede = null;
      s.stampedeLoads = Math.max(s.stampedeLoads, st.peak);
      if (st.lock && st.peak <= 1) s.lockedStampede = true;
      this.ctx.toast(st.lock
        ? `🔒 With the lock, ${st.peak} runner went to the archive; the other readers waited and read the shelf.`
        : `🐘 Stampede: ${st.peak} runners went to the archive for ${st.key} at the same time.`, st.lock ? 'good' : 'warn');
    }
  }

  snapshot() {
    const P = this.prim();
    if (!P) return;
    this.snapT = 0;
    this.rdb = cloneNode(P);
    this.flash = 1;
  }

  animate(dt, dtReal) {
    const t = this.clock, G = this.G;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      if (f.shrink) f.mesh.scale.setScalar(Math.max(0.05, 1 - f.t));
      else f.mesh.position.y += Math.sin(f.t * Math.PI) * f.arc;
      f.mesh.rotation.y = f.t * Math.PI * 2;
      if (f.t >= 1) {
        this.g.remove(f.mesh);
        this.flyers.splice(i, 1);
        if (f.done) f.done();
      }
    }
    // the shelves follow the data
    this.nodes.forEach((n, ni) => {
      const desk = this.desks[ni];
      if (!desk.group.visible) return;
      const isPrim = ni === this.primary;
      const live = n.up && (isPrim || this.replicaOn);
      const bySlot = new Map();
      if (live) for (const e of n.data.values()) bySlot.set(e.slot, e);
      for (let i = 0; i < SLOTS; i++) {
        const e = bySlot.get(i), book = desk.books[i], bar = desk.bars[i], tag = desk.tags[i];
        book.visible = !!e;
        bar.visible = !!e && !!e.exp;
        tag.visible = !!e;
        if (!e) continue;
        const left = e.exp ? Math.max(0, e.exp - this.time) : 0;
        const full = this.ttl || 30;
        const k = e.exp ? Math.min(1, left / Math.max(full * 1.25, left)) : 1;
        const stale = e.v < this.db[e.key];
        const c = new THREE.Color(KEY[e.key].color);
        if (e.exp && left < 3) c.lerp(new THREE.Color(0xdddddd), 1 - left / 3);
        book.material.color.copy(c);
        bar.scale.x = Math.max(0.02, k);
        bar.material.color.setHex(left < 3 ? 0xe5484d : left < 8 ? 0xf5b800 : 0x2fb36d);
        bar.material.emissive.copy(bar.material.color);
        const slot = keySlot(e.key);
        tag.setText(`${e.key}${e.v > 1 ? ` v${e.v}` : ''}${stale ? ' ⚠️STALE' : ''}` +
          (isPrim ? `\n${e.exp ? `⏳ ${Math.ceil(left)}s` : 'no TTL'}` : '') +
          (this.adv && this.slotsShown ? `\nslot ${slot} · ${shardOf(slot)}` : ''));
      }
      const down = !n.up;
      desk.shelf.trimMat.emissiveIntensity = down ? (Math.sin(t * 8) > 0 ? 1.5 : 0.1) : 1.4;
      desk.title.setText(down ? '💥 DOWN' : isPrim
        ? `⚡ ${this.adv ? 'Primary' : 'Front desk'} · Redis (in memory)\n${n.data.size}/${this.mem} slots · ${this.policy}`
        : this.replicaOn ? '📗 Replica (read-only copy)' : '📗 Replica: off');
    });
    // gauges
    const P = this.nodes[this.primary];
    const used = P.up ? P.data.size : 0;
    this.gauges[0].set(used / this.mem);
    this.gauges[0].fillMat.color.setHex(used >= this.mem ? 0xe5484d : 0x2f7de1);
    this.gauges[0].fillMat.emissive.copy(this.gauges[0].fillMat.color);
    this.gauges[0].label.setText(`🧠 Memory\n${used}/${this.mem} slots`);
    const hr = this.window.length ? this.stats.hitRate : 0;
    this.gauges[1].set(hr / 100);
    this.gauges[1].label.setText(`🎯 Hit rate\n${this.window.length ? hr + '%' : '—'}`);
    // the archive: busy with runners
    const runners = this.loads.length;
    this.archive.warnMat.emissiveIntensity = runners >= 5 ? (Math.sin(t * 12) > 0 ? 4 : 0.3) : 0.2;
    this.archiveLabel.setText(`🏛️ Archive · the database (slow, on disk)\n🏃 runners here: ${runners}${runners >= 5 ? ' ⚠️ overloaded' : ''} · book:1 edition ${this.db['book:1']}`);
    // readers
    for (const r of this.readers) {
      r.pulse = Math.max(0, r.pulse - dtReal * 2.5);
      r.deny = Math.max(0, r.deny - dtReal * 1.2);
      r.heard = Math.max(0, r.heard - dtReal * 0.6);
      r.body.position.y = Math.sin(r.pulse * Math.PI) * 0.25;
      r.label.setText(`🧑 Reader ${r.i + 1} (app)` + (r.deny > 0 ? '\n✋ 429 Too Many Requests' : r.heard > 0 ? '\n📣 heard: new books!' :
        this.limitOn && this.mid ? `\n🚦 ${r.win === Math.floor(this.time / RATE_WINDOW) ? Math.min(r.count, 99) : 0}/${RATE_LIMIT} this window` : ''));
    }
    // the board of other keys
    const N = this.nodes[this.primary];
    const top = [...N.top].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ');
    const hot = N.data.get('book:1');
    this.board.draw('📋 Other keys on the desk', N.up ? [
      `visits (string)  = ${N.visits}   [${this.counterMode}]`,
      `  requests counted by the app: ${this.stats.visitsTrue}`,
      `book:1 (hash)    = ${hot ? `edition ${hot.v}` : '(nil)'}`,
      `recent (list)    = ${N.recent.join(', ') || '(empty)'}`,
      `top (sorted set) = ${top || '(empty)'}`,
      this.adv ? `news-log (stream) = ${this.streamLen} entries` : `lock:book:1      = ${this.loads.some((l) => l.key === 'book:1') && this.lockOn ? 'held' : '(nil)'}`,
    ] : ['', '  💥 the primary is down', '  the app reads the archive directly']);
    if (this.adv) {
      const R = this.replica();
      this.replCable.visible = !!(R && R.up && P.up);
      if (this.replPulse > 0) this.replPulse = Math.max(0, this.replPulse - dtReal * 3);
      this.replCable.material.emissiveIntensity = 1 + this.replPulse * 2.5;
      const state = this.failover ? (this.failover.agreed ? 'agreed' : 'watch') : 'ok';
      const col = state === 'ok' ? 0x4cff7a : state === 'watch' ? 0xffc107 : 0xff3b30;
      this.sentinels.forEach((sn, i) => {
        sn.eyeMat.color.setHex(state === 'watch' && i === 2 ? 0x4cff7a : col);
        sn.eyeMat.emissive.copy(sn.eyeMat.color);
        sn.eyeMat.emissiveIntensity = ((t + i * 0.7) % 3) < 0.15 ? 0.1 : 1.6;
      });
      this.sentinelLabel.setText(`🦉 Sentinel ×3 · quorum 2\n${state === 'ok' ? (R ? 'watching the primary' : 'no replica to promote') : state === 'watch' ? '❓ primary not answering…' : '❗ primary down: promoting'}`);
      this.flash = Math.max(0, (this.flash ?? 0) - dtReal * 2);
      this.cabinet.flashMat.emissiveIntensity = 0.1 + this.flash * 6;
      const since = this.persist === 'rdb' ? `last snapshot ${this.rdb ? Math.floor(this.snapT) + ' s ago' : 'none yet'}` : this.persist === 'aof' ? 'appendfsync everysec' : 'nothing is saved';
      this.cabinetLabel.setText(`💾 Disk · ${this.persist === 'off' ? 'persistence off' : this.persist.toUpperCase()}\n${since}`);
      this.speaker.horn.scale.setScalar(1 + (this.hornT ?? 0) * 0.3);
      this.hornT = Math.max(0, (this.hornT ?? 0) - dtReal * 1.5);
    } else {
      this.replCable.visible = false;
    }
    this.clusterLabel.visible = this.adv && this.slotsShown;
  }

  refreshReaders() {
    this.readers.forEach((r, i) => {
      const on = i < this.activeReaders;
      r.group.visible = on;
      r.label.visible = on;
      r.collider.off = !on;
    });
    if (this.stats) this.stats.readers = this.activeReaders;
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🧑 Readers (the app)</h4>
      <div class="btns"><button data-a="read-">−</button><span class="count" data-v="readers"></span><button data-a="read+">+</button>
        <button data-a="ask">📖 Ask for a rare book twice</button></div>
      <h4>⏳ TTL on new books · ✏️ writes</h4>
      <div class="btns"><button data-a="ttl" data-v="ttl"></button><button data-a="update">✏️ Update book:1</button>
        ${mid ? '<button data-a="inval" data-v="inval"></button>' : ''}</div>
      ${mid ? `<h4>🧠 maxmemory · eviction policy</h4>
      <div class="btns"><button data-a="mem-">−</button><span class="count" data-v="mem"></span><button data-a="mem+">+</button>
        <button data-a="policy" data-v="policy"></button></div>
      <h4>🐘 Stampedes · 🎲 jitter</h4>
      <div class="btns"><button data-a="stampede">🐘 Cause a stampede</button><button data-a="lock" data-v="lock"></button>
        <button data-a="warm">🔥 Warm the shelf</button><button data-a="jitter" data-v="jitter"></button></div>
      <h4>🧵 Counter · 🚦 rate limit</h4>
      <div class="btns"><button data-a="counter" data-v="counter"></button><button data-a="limit" data-v="limit"></button>
        <button data-a="greedy">🙋 Greedy reader</button></div>`
        : '<div class="note">Shelf: 8 slots · policy allkeys-lru (set for this cache; Redis\'s default is noeviction). Each book takes one slot here.</div>'}
      ${adv ? `<h4>💾 Persistence · 📗 replica</h4>
      <div class="btns"><button data-a="persist" data-v="persist"></button><button data-a="bgsave" data-v="bgsave">📸 BGSAVE</button>
        <button data-a="replica" data-v="replica"></button><button data-a="crash" class="danger">💥 Crash the primary</button></div>
      <h4>🧩 Cluster · 📣 Pub/Sub</h4>
      <div class="btns"><button data-a="slots" data-v="slots"></button><button data-a="publish">📣 Publish</button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Requests</th><th>Hits</th><th>Misses</th><th>DB reads</th><th>${mid ? 'Evicted' : 'Expired'}</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const s = this.stats, P = this.prim();
    switch (a) {
      case 'read+': if (this.activeReaders < READER_Z.length) { this.activeReaders++; this.refreshReaders(); } break;
      case 'read-': if (this.activeReaders > 1) { this.activeReaders--; this.refreshReaders(); } break;
      case 'ask': {
        // the least popular book that is not on the shelf: a miss, then (once it is filled) a hit
        const N = this.nodes[this.primary];
        const key = [...KEYS].reverse().find((k) => !N.data.has(k.name))?.name ?? 'book:14';
        const r = this.readers[0];
        this.pending.push({ at: this.time, reader: r, key, tag: 'ask1' }, { at: this.time + DB_LEG * 2 + 1.2, reader: r, key, tag: 'ask2' });
        this.ctx.toast(`📖 Reader 1 asks for ${key} twice: GET ${key} → (nil), fetched and SET; then GET ${key} → a hit.`);
        break;
      }
      case 'ttl': {
        this.ttl = TTLS[(TTLS.indexOf(this.ttl) + 1) % TTLS.length];
        this.ctx.toast(this.ttl ? `⏳ New books get SET … EX ${this.ttl} (books already on the shelf keep their timers).` : '⏳ No TTL: new books stay until they are evicted or deleted.');
        break;
      }
      case 'update': {
        this.db['book:1']++;
        s.updates++;
        const del = !this.mid || this.invalidate;
        if (del && P) this.del(P, 'book:1');
        this.ctx.toast(del
          ? `✏️ The archive now has book:1 edition ${this.db['book:1']}; then DEL book:1. The next reader misses and gets the new edition.`
          : `✏️ The archive now has book:1 edition ${this.db['book:1']}, but nobody deleted the copy on the shelf: readers get the old one until its TTL ends.`, del ? 'good' : 'warn');
        break;
      }
      case 'inval': this.invalidate = !this.invalidate; this.ctx.toast(this.invalidate ? '🧹 Delete on write ON: an update removes the cached copy.' : '🧹 Delete on write OFF: an update leaves the old copy on the shelf.', this.invalidate ? 'good' : 'warn'); break;
      case 'mem+': if (this.mem < SLOTS) this.mem++; break;
      case 'mem-':
        if (this.mem > 4) {
          this.mem--;
          if (P) while (P.data.size > this.mem && this.evict(P));
          if (P && P.data.size > this.mem) this.ctx.toast(`🧠 maxmemory is below what is used, and ${this.policy} may not evict: nothing is removed, but new SETs fail (OOM).`, 'warn');
        }
        break;
      case 'policy':
        this.policy = POLICIES[(POLICIES.indexOf(this.policy) + 1) % POLICIES.length];
        this.ctx.toast({
          noeviction: '🗂️ noeviction (Redis\'s default): when full, writes that need memory fail with OOM.',
          'allkeys-lru': '🗂️ allkeys-lru: when full, the least recently used book goes.',
          'volatile-lru': '🗂️ volatile-lru: only books with a TTL may be evicted. With the TTL off, it acts like noeviction.',
          'allkeys-lfu': '🗂️ allkeys-lfu: when full, the least often used book goes.',
        }[this.policy]);
        break;
      case 'stampede': {
        if (!P) { this.ctx.toast('The primary is down: there is no cache to stampede.', 'warn'); break; }
        const key = 'book:1';
        this.del(P, key);
        this.stampede = { key, lock: this.lockOn, peak: 0, until: this.time + 1 };
        const rs = this.readers.slice(0, this.activeReaders);
        for (let i = 0; i < 12; i++) this.pending.push({ at: this.time + i * 0.06, reader: rs[i % rs.length], key, tag: 'stampede' });
        this.ctx.toast(`🐘 ${key}'s TTL just ran out, and 12 requests for it arrive at once${this.lockOn ? ' (lock ON: SET lock:book:1 NX)' : ''}.`, 'warn');
        break;
      }
      case 'lock': this.lockOn = !this.lockOn; this.ctx.toast(this.lockOn ? '🔒 Lock ON: on a miss, only the request that gets SET lock:<key> NX loads it; the others wait for the shelf.' : '🔓 Lock OFF: every miss sends its own runner.'); break;
      case 'jitter': this.jitterOn = !this.jitterOn; this.ctx.toast(this.jitterOn ? '🎲 Jitter ON: each TTL is ±25% random.' : '🎲 Jitter OFF: every book gets exactly the same TTL.'); break;
      case 'warm': {
        if (!P) break;
        const base = this.ttl || 30;
        let n = 0;
        for (const k of KEYS.slice(0, 8)) if (this.setKey(P, k.name, this.db[k.name], this.ttlFor(base))) n++;
        s.warmed++;
        if (this.jitterOn) s.jitterWarm++;
        this.ctx.toast(`🔥 A warm-up job SET ${n} books at once with EX ${base}${this.jitterOn ? ' ± jitter: they will fade one by one' : ': watch them all fade together'}.`);
        break;
      }
      case 'counter': this.counterMode = this.counterMode === 'INCR' ? 'GET+SET' : 'INCR'; this.ctx.toast(this.counterMode === 'INCR' ? '🧵 INCR: one atomic command, no count is ever lost.' : '🧵 GET, add 1, SET: two commands; with several readers, some counts get overwritten.', this.counterMode === 'INCR' ? 'good' : 'warn'); break;
      case 'limit': this.limitOn = !this.limitOn; this.ctx.toast(this.limitOn ? `🚦 Rate limit ON: at most ${RATE_LIMIT} requests per reader in each ${RATE_WINDOW}-second window (INCR + EXPIRE).` : '🚦 Rate limit OFF.'); break;
      case 'greedy': {
        const r = this.readers[0];
        for (let i = 0; i < 12; i++) this.pending.push({ at: this.time + i * 0.2, reader: r, key: this.pickKey(), tag: 'greedy' });
        this.ctx.toast(`🙋 Reader 1 sends 12 requests in about 2 seconds${this.limitOn ? '' : ' (no limit is on: all of them get through)'}.`);
        break;
      }
      case 'persist': {
        this.persist = PERSIST[(PERSIST.indexOf(this.persist) + 1) % PERSIST.length];
        // switching modes starts with a fresh file for that mode (CONFIG SET appendonly yes also writes the whole dataset)
        this.rdb = this.persist === 'rdb' && P ? cloneNode(P) : null;
        this.aof = this.persist === 'aof' && P ? cloneNode(P) : null;
        this.snapT = 0;
        this.ctx.toast({ off: '💾 Persistence off: nothing is written to disk. A restart starts empty.', rdb: `💾 RDB: a snapshot every ${SNAP_EVERY} s here (real save rules count time and changes).`, aof: '💾 AOF with appendfsync everysec: every write is logged, forced to disk once a second.' }[this.persist]);
        break;
      }
      case 'bgsave': if (this.persist === 'rdb') { this.snapshot(); this.ctx.toast('📸 BGSAVE: a snapshot of the whole desk was written in the background.'); } break;
      case 'replica': {
        if (this.failover || this.restartAt || this.rejoinAt) { this.ctx.toast('Wait until the desk is back up.', 'warn'); break; }
        this.replicaOn = !this.replicaOn;
        const R = this.nodes[1 - this.primary];
        if (this.replicaOn && P) { Object.assign(R, cloneNode(P), { up: true }); this.repl = []; }
        this.ctx.toast(this.replicaOn ? '📗 REPLICAOF: the replica copied everything (a full sync) and now follows every write, a moment behind.' : '📗 Replica removed.');
        break;
      }
      case 'crash': this.crash(); break;
      case 'slots':
        this.slotsShown = !this.slotsShown;
        if (this.slotsShown) { s.slotsShown = true; this.ctx.toast(`🧩 Each book now shows its hash slot: CRC16(key) mod 16384. For example CLUSTER KEYSLOT book:1 = ${keySlot('book:1')} (shard ${shardOf(keySlot('book:1'))}).`); }
        break;
      case 'publish': {
        const n = this.activeReaders;
        this.streamLen++;
        s.published++;
        this.hornT = 1;
        this.readers.slice(0, n).forEach((r) => { r.heard = 1; });
        this.ctx.toast(`📣 PUBLISH news "new books!" → (integer) ${n}: the ${n} readers in the room heard it; anyone not here missed it. XADD news-log kept a copy (${this.streamLen} entr${this.streamLen === 1 ? 'y' : 'ies'}) for later.`);
        break;
      }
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
    const s = this.stats;
    set('readers', (n) => { n.textContent = this.activeReaders; });
    set('ttl', (n) => toggle(n, this.ttl > 0, this.ttl ? `⏳ TTL: EX ${this.ttl}` : '⏳ TTL: none'));
    set('inval', (n) => toggle(n, this.invalidate, this.invalidate ? '🧹 Delete on write: ON' : '🧹 Delete on write: OFF'));
    set('mem', (n) => { n.textContent = `${this.mem} slots`; });
    set('policy', (n) => { n.textContent = `🗂️ ${this.policy}`; });
    set('lock', (n) => toggle(n, this.lockOn, this.lockOn ? '🔒 Lock: ON' : '🔓 Lock: off'));
    set('jitter', (n) => toggle(n, this.jitterOn, this.jitterOn ? '🎲 Jitter: ON' : '🎲 Jitter: off'));
    set('counter', (n) => toggle(n, this.counterMode === 'INCR', `🧵 Counter: ${this.counterMode}`));
    set('limit', (n) => toggle(n, this.limitOn, this.limitOn ? '🚦 Limit: ON' : '🚦 Limit: off'));
    set('persist', (n) => toggle(n, this.persist !== 'off', `💾 Persistence: ${this.persist === 'off' ? 'off' : this.persist.toUpperCase()}`));
    set('bgsave', (n) => { n.disabled = this.persist !== 'rdb'; });
    set('replica', (n) => toggle(n, this.replicaOn, this.replicaOn ? '📗 Replica: ON' : '📗 Replica: off'));
    set('slots', (n) => toggle(n, this.slotsShown, this.slotsShown ? '🧩 Hash slots: shown' : '🧩 Show hash slots'));
    for (const v of [0, 1, 2]) set('speed' + v, (n) => { n.className = this.speed === v ? 'on' : ''; });
    set('table', (n) => {
      n.innerHTML = `<tr><td>${s.requests}</td><td>${s.hits}</td><td>${s.misses}</td><td>${s.dbReads}</td><td>${this.mid ? s.evictions : s.expired}</td></tr>`;
    });
    set('totals', (n) => {
      const P = this.nodes[this.primary];
      n.innerHTML = `Hit rate (last ${HIT_WINDOW}): <b>${this.window.length ? s.hitRate + '%' : '—'}</b> · shelf <b>${P.up ? P.data.size : 0}/${this.mem}</b>` +
        (this.mid ? ` · OOM errors <b>${s.oomErrors}</b> · stale reads <b>${s.staleServed}</b> · refused <b>${s.refused}</b> · counts lost <b>${s.lostIncrements}</b>` : ` · expired <b>${s.expired}</b>`) +
        (this.adv ? `<br>visits <b>${P.up ? P.visits : '—'}</b> · replica ${this.replica() ? `<b>${this.nodes[1 - this.primary].visits}</b> (${this.repl.length} writes on the way)` : 'off'}` : '');
    });
  }
}
