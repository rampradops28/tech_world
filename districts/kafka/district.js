// The Kafka district: a post-office city with a live, simplified Kafka running inside it.
// Factories = producers, the hall = topic "orders", conveyors = partitions,
// towers = brokers, box trucks = consumers. The look lives in models.js, the words in content.js.
//
// Three levels show more of the city and the Control Room:
//   basic         producers, belts, one fleet of trucks (no keys, no flags, no towers)
//   intermediate  + message keys, committed-offset flags, lag, rewind, a second group
//   advanced      + brokers with leader/follower cables, crashes, more partitions, acks, min.insync.replicas
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeParcel, parcelMaterial, buildGround, buildHall, buildConveyor, buildFactory, buildBroker,
  buildTruck, buildFlag,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const SLOT = 1.5;                  // space per message on a belt
const RETAIN = 12;                 // messages kept per partition (retention)
const BX0 = -8;                    // belt start (oldest end)
const BX1 = BX0 + RETAIN * SLOT;   // belt end (newest end)
const MAXP = 4;
const BELT_Z = (i) => -7.5 + i * 5;
const PX = -21, PRODUCER_Z = [-6.5, 0, 6.5];
const SHIP_X = 18.5, SHIP_Z = [-8, -4, 0, 4, 8];
const ANA_X = 25.5, ANA_Z = [-3, 3];
const BROKER_X = [-7, 2, 11], BROKER_Z = -19.5;

// ---- timing (seconds of simulated time) ----
const PRODUCE_EVERY = 1.2;
const READ_EVERY = 0.5;
const READ_SLOW = 1.8;
const REBALANCE_TIME = 1.2;
const FLIGHT = 0.9;
const REPL_LAG = 2.0;              // with acks=1, how long a new message lives only on the leader

const KEYS = [
  { name: 'customer-1', color: 0xe53935 }, { name: 'customer-2', color: 0x1e88e5 },
  { name: 'customer-3', color: 0x43a047 }, { name: 'customer-4', color: 0xfdd835 },
  { name: 'customer-5', color: 0x8e24aa }, { name: 'customer-6', color: 0xfb8c00 },
];
const NOKEY = 0xf3ede0;
const BELT_COLOR = 0x3d9bff;       // belt lights before brokers are shown
const BROKER_COLORS = [0x1de9b6, 0xff9100, 0xd500f9];
const GROUP_COLORS = { shipping: 0x00b8d4, analytics: 0xff4081 };
const OFFLINE = 0xff1744;
const BLOCKED = 0xffb300;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function hashKey(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export default {
  content,
  diagrams,
  build: (ctx) => new KafkaDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js): you come in from the big door, the board is on
  // the back wall, and the lab door beside it opens into the hall
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['📮 Messages never change\n(Kafka only appends)', '📚 Reading does not delete\n(retention does)', '🔑 Same key, same partition\n(so it stays in order)'],
    labLook: [1, 1.2, -2],
    // the Try-it actions a practical runs by itself (they only add or replay; the switches are left to you)
    autoTry: ['prod+', 'burst', 'ship+', 'rewind', 'part+'],
  },
};

class KafkaDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.flyers = [];
    this.dying = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildHall();
    this.buildBrokers();
    this.buildPartitions();
    this.buildProducers();
    this.buildGroups();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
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
    // (the front, where the gate was, is Rambo's classroom: see `classroom` below)
    // a few trees in the corners: enough for life, not enough to clutter
    const decor = new THREE.Group();
    let seed = 40;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 21], [27, 21]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      decor.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    s.add(decor);
  }

  buildHall() {
    const { g, ctx, G } = this;
    const hall = buildHall(G);
    this.static.add(hall.group);
    for (const [x, z] of hall.columns) ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    const topicSign = ctx.makeTextPlane('🏢  TOPIC: orders', { height: 1.1, fontSize: 64, bg: '#1f55b8', pad: 24 });
    topicSign.position.set(1, G + 6.75, 11.32);
    g.add(topicSign);
    this.static.add(this.h.box(topicSign.userData.width + 0.25, 1.3, 0.12, this.h.MATS.darkSteel(), 1, G + 6.75, 11.22));
    ctx.addInteractable(topicSign, 'topic');
    const binLabel = ctx.makeLabel('🗑️ Retention · keeps the last 12', { scale: 0.0075, far: 18 });
    binLabel.position.set(BX0 - 1.15, G + 2.2, 11.2);
    g.add(binLabel);
    ctx.addInteractable(binLabel, 'retention');
  }

  buildBrokers() {
    const { ctx, G } = this;
    // the towers have a group of their own, merged on their own, so they can appear only at Advanced
    this.brokerGroup = new THREE.Group();
    this.g.add(this.brokerGroup);
    this.brokerColliders = [];
    this.brokers = BROKER_X.map((x, b) => {
      const m = buildBroker(BROKER_COLORS[b], b + 1, G);
      m.group.position.set(x, 0, BROKER_Z);
      this.brokerGroup.add(m.group);
      const label = ctx.makeLabel(`🗼 Broker ${b + 1}`, { scale: 0.009, bg: 'rgba(16,22,40,0.9)', border: hex(BROKER_COLORS[b]), far: 40 });
      label.position.set(x, m.height + 0.9, BROKER_Z);
      this.brokerGroup.add(label);
      this.brokerColliders.push(ctx.addCollider(x - 2.3, BROKER_Z - 2.3, x + 2.3, BROKER_Z + 2.7));
      this.pick(this.brokerGroup, 'broker', 4.6, 10, 4.6, x, G + 5, BROKER_Z);
      ctx.addInteractable(label, 'broker');
      return { up: true, ...m, label, roof: m.roofPoint.clone().add(new THREE.Vector3(x, 0, BROKER_Z)) };
    });
    this.h.bake(this.brokerGroup);
  }

  buildPartitions() {
    const { g, ctx, G, h } = this;
    this.partitions = [];
    for (let i = 0; i < MAXP; i++) {
      const z = BELT_Z(i);
      const conv = buildConveyor(z, BX0, BX1, G, BELT_COLOR);
      const belt = conv.group;
      const leaderLabel = ctx.makeLabel('', { scale: 0.0058, far: 16 });
      leaderLabel.position.set(BX1 + 0.75, G + 2.75, z + 0.55);
      belt.add(leaderLabel);
      // cables to the leader (bright) and follower (thin) towers, shown at Advanced
      const leaderCable = h.makeCable(0xffffff, 0.05, 1.2);
      const followerCable = h.makeCable(0xffffff, 0.03, 0.5);
      belt.add(leaderCable, followerCable);
      // the committed-offset flags of each group, shown from Intermediate
      const flags = {};
      for (const [name, color] of Object.entries(GROUP_COLORS)) {
        const flag = buildFlag(color);
        flag.position.set(BX0, G + 1.15, z + (name === 'shipping' ? 0.86 : -0.86));
        belt.add(flag);
        ctx.addInteractable(flag, 'commit');
        flags[name] = flag;
      }
      // the first three belts are always there; the fourth appears when a partition is added
      (i < 3 ? this.static : g).add(belt);
      ctx.addCollider(BX0 - 1.9, z - 0.85, BX1 + 0.3, z + 0.85);
      ctx.addCollider(BX1 + 0.5, z + 0.35, BX1 + 1.0, z + 0.75);
      ctx.addInteractable(conv.belt, 'partition');
      ctx.addInteractable(belt.children[0], 'partition');
      ctx.addInteractable(conv.shredder, 'retention');
      ctx.addInteractable(leaderLabel, 'partition');
      this.partitions.push({
        // conv brings group (the whole conveyor), belt (its moving surface), ledMat, beaconMat, shredder, beaconPos
        i, z, leaderLabel, leaderCable, followerCable, flags, ...conv,
        log: [], start: 0, end: 0,
        replicas: [i % 3, (i + 1) % 3], leader: i % 3,
      });
    }
  }

  buildProducers() {
    const { g, ctx, G } = this;
    this.producers = PRODUCER_Z.map((z, i) => {
      const m = buildFactory(G);
      m.group.position.set(PX, 0, z);
      // there is always at least one producer
      (i === 0 ? this.static : g).add(m.group);
      this.pick(m.group, 'producer', 5.6, 5, 4.6, 0, G + 2.5, 0);
      const label = ctx.makeLabel(`🏭 Producer ${i + 1}`, { scale: 0.008, far: 30 });
      label.position.set(PX + 0.5, G + 5.6, z);
      g.add(label);
      ctx.addCollider(PX - 4.1, z - 2.3, PX + 3.8, z + 2.3);
      ctx.addInteractable(label, 'producer');
      return {
        i, z, f: m.group, label, smoke: m.smoke, out: m.outfeed.clone().add(new THREE.Vector3(PX, 0, z)),
        timer: i * 0.5, sticky: i % 3, stickyLeft: 3, buffer: [], burst: 0, burstT: 0,
      };
    });
  }

  buildGroups() {
    const { g, ctx, G, h } = this;
    const mk = (name, X, Zs, company) => {
      const color = GROUP_COLORS[name];
      const consumers = Zs.map((z, i) => {
        const truck = buildTruck(color, company, G);
        truck.position.set(X, 0, z);
        g.add(truck);
        const label = ctx.makeLabel('', { scale: 0.0068, far: 22 });
        label.position.set(X + 0.6, G + 3.55, z);
        g.add(label);
        const cables = [0, 1, 2, 3].map(() => { const c = h.makeCable(color, 0.04, 1); g.add(c); return c; });
        ctx.addCollider(X - 2.7, z - 1.05, X + 2.3, z + 1.05);
        ctx.addInteractable(truck, 'consumer');
        ctx.addInteractable(label, 'consumer');
        return { i, x: X, z, truck, label, cables, assigned: [], timer: i * 0.2, rr: 0, pulse: 0 };
      });
      const yard = ctx.makeLabel(name === 'shipping' ? '🚚 group "shipping"' : '📊 group "analytics"', { scale: 0.0095, bg: hex(color), far: 40 });
      yard.position.set(X, G + 5.0, name === 'shipping' ? -11 : -6);
      g.add(yard);
      ctx.addInteractable(yard, 'group');
      return { name, color, consumers, count: 0, committed: new Array(MAXP).fill(0), rebalanceUntil: 0, pending: false, yard };
    };
    this.groups = {
      shipping: mk('shipping', SHIP_X, SHIP_Z, 'SHIPPING CO.'),
      analytics: mk('analytics', ANA_X, ANA_Z, 'ANALYTICS'),
    };
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the city to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    const adv = level === 'advanced';
    this.brokerGroup.visible = adv;
    for (const c of this.brokerColliders) if (c) c.off = !adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Empties the belts and puts every setting back to its starting value for the level. */
  reset() {
    for (const p of this.partitions) {
      for (const m of p.log) { this.g.remove(m.mesh); m.tag.dispose(); this.ctx.removeInteractable(m.mesh); }
      p.log = []; p.start = 0; p.end = 0; p.leader = p.i % 3;
    }
    for (const f of this.flyers) this.g.remove(f.mesh);
    for (const d of this.dying) { this.g.remove(d.mesh); d.tag.dispose(); }
    this.flyers = [];
    this.dying = [];
    this.speed = 1;
    this.keysOn = this.mid;
    this.slow = false;
    this.activeP = 3;
    this.activeProducers = 2;
    this.acks = 'all';
    this.minISR = 1;
    this.lostWarned = { shipping: false, analytics: false };
    this.blockWarned = false;
    for (const prod of this.producers) Object.assign(prod, { timer: prod.i * 0.5, buffer: [], burst: 0, burstT: 0, stickyLeft: 3 });
    for (const group of Object.values(this.groups)) {
      group.committed.fill(0);
      group.rebalanceUntil = 0;
      group.pending = false;
      group.count = group.name === 'shipping' ? 2 : 0;
    }
    this.stats = {
      keysOn: this.keysOn, keyedProduced: 0, partitions: 3, shippingConsumers: 2, producers: 2, analyticsConsumed: 0,
      leaderChanges: 0, replayed: 0, lagBeaten: false, sawHighLag: false, shippingLag: 0, burstSent: 0, shippingRead: 0,
      offlineSeen: false, lostAcks1: 0, safeCrash: 0, minIsrBlocked: 0, lostToRetention: 0,
    };
    this.brokers.forEach((br, b) => { br.up = true; this.refreshBroker(b); });
    this.refreshProducers();
    this.refreshAllPartitions();
    this.assign(this.groups.shipping);
    this.refreshGroup(this.groups.analytics);
  }

  // =====================================================================
  // the simulation
  // =====================================================================
  viewStart(p) { return Math.max(0, p.end - RETAIN); }
  slotX(p, offset) { return BX0 + (offset - this.viewStart(p)) * SLOT + SLOT / 2; }
  online(p) { return p.leader >= 0; }
  inSync(p) { return p.replicas.filter((r) => this.brokers[r].up).length; }
  /** A partition takes writes when its leader is up and, with acks=all, enough copies are in sync. */
  canWrite(p) { return this.online(p) && !(this.acks === 'all' && this.inSync(p) < this.minISR); }

  choosePartition(prod, key) {
    if (key) return hashKey(key) % this.activeP;
    // no key: stick to one partition for a few messages (a "batch"), then move on, skipping ones that cannot take writes
    if (prod.stickyLeft <= 0 || prod.sticky >= this.activeP || !this.canWrite(this.partitions[prod.sticky])) {
      for (let n = 1; n <= this.activeP; n++) {
        const c = (prod.sticky + n) % this.activeP;
        if (this.canWrite(this.partitions[c])) { prod.sticky = c; break; }
      }
      prod.stickyLeft = 3;
    }
    prod.stickyLeft--;
    return prod.sticky;
  }

  produce(prod, key = this.keysOn ? KEYS[Math.floor(Math.random() * KEYS.length)].name : null) {
    const p = this.partitions[this.choosePartition(prod, key)];
    if (!this.canWrite(p)) {
      if (this.online(p)) {
        // the leader is up but too few copies are in sync: the write is refused
        this.stats.minIsrBlocked++;
        if (!this.blockWarned) {
          this.blockWarned = true;
          this.ctx.toast(`✋ Partition ${p.i} refused a write: NotEnoughReplicas (only ${this.inSync(p)} in sync, min.insync.replicas=${this.minISR}). The producer keeps it and retries.`, 'warn');
        }
      }
      // the producer keeps the message and retries
      if (prod.buffer.length < 30) prod.buffer.push(key);
      this.refreshProducers();
      return;
    }
    this.append(p, key, prod);
  }

  append(p, key, prod) {
    const color = key ? KEYS.find((k) => k.name === key).color : NOKEY;
    const offset = p.end++;
    const mesh = makeParcel(color);
    const start = prod.out.clone();
    mesh.position.copy(start);
    const tag = this.ctx.makeLabel(`#${offset}`, { scale: 0.005, fontSize: 40, pad: 10, near: 3, far: 10 });
    tag.position.y = 0.8;
    mesh.add(tag);
    this.g.add(mesh);
    this.ctx.addInteractable(mesh, 'message');
    p.log.push({ offset, key, color, mesh, tag, start, at: this.time, flight: 0, landed: false, readBy: new Set() });
    if (key) this.stats.keyedProduced++;
    // retention: the oldest drops into the compactor, read or not
    while (p.log.length > RETAIN) {
      const old = p.log.shift();
      this.ctx.removeInteractable(old.mesh);
      this.dying.push({ mesh: old.mesh, tag: old.tag, t: 0, target: new THREE.Vector3(BX0 - 1.15, this.G + 0.9, p.z) });
    }
    p.start = p.log.length ? p.log[0].offset : p.end;
  }

  consume(group, c, dt) {
    c.timer += dt;
    const every = this.slow && group.name === 'shipping' ? READ_SLOW : READ_EVERY;
    if (c.timer < every) return;
    c.timer = 0;
    if (!c.assigned.length || this.time < group.rebalanceUntil) return;
    for (let n = 0; n < c.assigned.length; n++) {
      const pIdx = c.assigned[(c.rr + n) % c.assigned.length];
      const p = this.partitions[pIdx];
      if (!this.online(p)) continue;
      if (group.committed[pIdx] < p.start) {
        // fell behind retention: those messages are gone
        this.stats.lostToRetention += p.start - group.committed[pIdx];
        group.committed[pIdx] = p.start;
        if (!this.lostWarned[group.name]) {
          this.lostWarned[group.name] = true;
          this.ctx.toast(`⚠️ "${group.name}" fell behind retention: some messages were deleted before it read them.`, 'warn');
        }
      }
      if (group.committed[pIdx] >= p.end) continue;
      const msg = p.log[group.committed[pIdx] - p.start];
      if (!msg || !msg.landed) continue;
      c.rr = (c.rr + n + 1) % c.assigned.length;
      group.committed[pIdx]++;
      if (group.name === 'shipping') this.stats.shippingRead++;
      if (msg.readBy.has(group.name)) { if (group.name === 'shipping') this.stats.replayed++; }
      else {
        msg.readBy.add(group.name);
        const stamps = ['shipping', 'analytics'].filter((n) => msg.readBy.has(n)).map((n) => GROUP_COLORS[n]);
        msg.mesh.material = parcelMaterial(msg.color, stamps);
      }
      if (group.name === 'analytics') this.stats.analyticsConsumed++;
      // a small copy rides to the truck
      const f = makeParcel(msg.color);
      f.scale.setScalar(0.45);
      f.position.copy(msg.mesh.position);
      this.g.add(f);
      this.flyers.push({ mesh: f, from: msg.mesh.position.clone(), to: new THREE.Vector3(c.x + 0.8, this.G + 3.2, c.z), t: 0 });
      c.pulse = 1;
      return;
    }
  }

  // range assignment: partitions in order, split as evenly as possible over the consumers in order
  assign(group) {
    const cs = group.consumers.slice(0, group.count);
    group.consumers.forEach((c) => { c.assigned = []; });
    if (cs.length) {
      const per = Math.floor(this.activeP / cs.length), extra = this.activeP % cs.length;
      let next = 0;
      cs.forEach((c, i) => {
        const n = per + (i < extra ? 1 : 0);
        for (let k = 0; k < n; k++) c.assigned.push(next++);
      });
    }
    group.pending = false;
    this.refreshGroup(group);
  }

  rebalance(group) {
    group.rebalanceUntil = this.time + REBALANCE_TIME;
    group.pending = true;
    group.consumers.forEach((c) => { c.assigned = []; });
    this.refreshGroup(group);
  }

  /** With acks=1, the newest messages on a crashed leader were never copied: they are lost. */
  dropUnreplicated(p) {
    let n = 0;
    while (p.log.length && this.time - p.log[p.log.length - 1].at < REPL_LAG) {
      const m = p.log.pop();
      n++;
      p.end--;
      this.ctx.removeInteractable(m.mesh);
      m.mesh.material = parcelMaterial(OFFLINE);
      this.dying.push({ mesh: m.mesh, tag: m.tag, t: 0, target: m.mesh.position.clone().add(new THREE.Vector3(0, -1.4, 0)) });
    }
    for (const group of Object.values(this.groups)) group.committed[p.i] = Math.min(group.committed[p.i], p.end);
    p.start = p.log.length ? p.log[0].offset : p.end;
    return n;
  }

  crash(b) {
    this.brokers[b].up = false;
    this.ctx.toast(`💥 Broker ${b + 1} crashed.`, 'bad');
    let lost = 0, moved = 0;
    for (const p of this.partitions) {
      if (p.leader !== b) continue;
      const other = p.replicas.find((r) => r !== b && this.brokers[r].up);
      const active = p.i < this.activeP;
      if (other !== undefined) {
        if (this.acks === '1' && active) lost += this.dropUnreplicated(p);
        p.leader = other;
        if (active) {
          moved++;
          this.stats.leaderChanges++;
          this.ctx.toast(`👑 Partition ${p.i}: leader moved from Broker ${b + 1} to Broker ${other + 1} (an in-sync follower took over).`, 'good');
        }
      } else {
        p.leader = -1;
        if (active) {
          this.stats.offlineSeen = true;
          this.ctx.toast(`⛔ Partition ${p.i} is OFFLINE: both of its copies are down. Producers keep its messages and retry.`, 'bad');
        }
      }
    }
    if (moved && this.acks === '1') {
      this.stats.lostAcks1 += lost;
      this.ctx.toast(lost
        ? `🔥 acks=1: ${lost} parcel${lost > 1 ? 's were' : ' was'} only on Broker ${b + 1}, not yet copied, and ${lost > 1 ? 'are' : 'is'} lost (the red ones).`
        : '🍀 acks=1: by luck nothing was waiting to be copied. Send a burst and crash again straight away.', lost ? 'bad' : 'warn');
    }
    if (moved && this.acks === 'all') {
      this.stats.safeCrash++;
      this.ctx.toast('🛡️ acks=all: every acknowledged parcel was already on the follower, so nothing was lost.', 'good');
    }
    this.refreshBroker(b);
    this.refreshAllPartitions();
  }

  restart(b) {
    this.brokers[b].up = true;
    let led = false;
    for (const p of this.partitions) {
      if (p.leader === -1 && p.replicas.includes(b)) { p.leader = b; led = true; }
    }
    this.blockWarned = false;
    this.ctx.toast(led
      ? `✅ Broker ${b + 1} is back and leads its offline partitions again.`
      : `✅ Broker ${b + 1} is back as a follower. It copies what it missed, then rejoins the in-sync replicas.`, 'good');
    this.refreshBroker(b);
    this.refreshAllPartitions();
  }

  // messages kept but not yet read; anything already deleted by retention cannot be read any more
  lagOf(group, i) {
    const p = this.partitions[i];
    return p.end - Math.max(group.committed[i], p.start);
  }

  lag(group) {
    let sum = 0;
    for (let i = 0; i < this.activeP; i++) sum += this.lagOf(group, i);
    return sum;
  }

  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      for (const prod of this.producers.slice(0, this.activeProducers)) {
        prod.timer += dt;
        if (prod.timer >= PRODUCE_EVERY) {
          prod.timer -= PRODUCE_EVERY;
          if (prod.buffer.length) {
            // retry kept messages whose partition takes writes again
            const keep = [];
            for (const key of prod.buffer) {
              const p = this.partitions[this.choosePartition(prod, key)];
              if (this.canWrite(p)) this.append(p, key, prod); else keep.push(key);
            }
            prod.buffer = keep;
            this.refreshProducers();
          }
          this.produce(prod);
        }
        if (prod.burst > 0) {
          prod.burstT += dt;
          while (prod.burstT >= 0.12 && prod.burst > 0) { prod.burstT -= 0.12; prod.burst--; this.produce(prod); }
        }
      }
      for (const group of Object.values(this.groups)) {
        if (group.pending && this.time >= group.rebalanceUntil) this.assign(group);
        for (const c of group.consumers.slice(0, group.count)) this.consume(group, c, dt);
      }
      const lag = this.lag(this.groups.shipping);
      this.stats.shippingLag = lag;
      if (this.slow && lag >= 15) this.stats.sawHighLag = true;
      if (this.slow && this.stats.sawHighLag && lag <= 3) this.stats.lagBeaten = true;
    }
    this.animate(dt, dtReal);
  }

  animate(dt, dtReal) {
    const t = this.clock;
    for (const p of this.partitions) {
      // the belt runs while its partition is online
      if (this.online(p) && dt > 0) p.belt.material.map.offset.x -= dt * 0.35;
      if (!this.canWrite(p)) {
        const on = Math.sin(t * 10) > 0;
        p.ledMat.emissiveIntensity = on ? 2 : 0.2;
        p.beaconMat.emissiveIntensity = on ? 2.6 : 0.2;
      }
      // parcels: fly from the factory, then slide along the belt as newer ones arrive
      for (const m of p.log) {
        const target = new THREE.Vector3(this.slotX(p, m.offset), this.G + 1.5, p.z);
        if (!m.landed) {
          m.flight = Math.min(1, m.flight + dt / FLIGHT);
          const k = m.flight;
          m.mesh.position.lerpVectors(m.start, target, k);
          m.mesh.position.y += Math.sin(k * Math.PI) * 3.2;
          m.mesh.rotation.y = (1 - k) * Math.PI;
          if (k >= 1) m.landed = true;
        } else {
          m.mesh.position.lerp(target, Math.min(1, dtReal * 6));
          m.mesh.rotation.y = 0;
        }
      }
      // flags (from Intermediate) sit just before the next message the group will read
      for (const [name, flag] of Object.entries(p.flags)) {
        const group = this.groups[name];
        const show = this.mid && p.i < this.activeP && group.count > 0;
        flag.visible = show;
        if (!show) continue;
        const x = Math.max(BX0, Math.min(BX1, this.slotX(p, Math.max(group.committed[p.i], p.start)) - SLOT / 2));
        flag.position.x += (x - flag.position.x) * Math.min(1, dtReal * 8);
        flag.wave(t, p.i + (name === 'shipping' ? 0 : 1.7));
      }
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / 0.6);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 2.2;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); }
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t += dtReal / 0.7;
      d.mesh.position.lerp(d.target, Math.min(1, dtReal * 5));
      d.mesh.position.y -= d.t * dtReal * 1.5;
      d.mesh.scale.setScalar(Math.max(0.01, 1 - d.t * 0.9));
      if (d.t >= 1) { this.g.remove(d.mesh); d.tag.dispose(); this.dying.splice(i, 1); }
    }
    this.producers.forEach((prod, i) => {
      prod.smoke.userData.active = i < this.activeProducers;
      prod.smoke.update(dtReal);
    });
    if (this.adv) {
      this.brokers.forEach((br, b) => {
        br.antennaMat.emissiveIntensity = br.up && ((t + b * 0.4) % 1.6) < 0.25 ? 3 : 0.3;
        br.warn.material.emissiveIntensity = Math.sin(t * 8) > 0 ? 4 : 0.5;
        br.warn.rotation.y = t * 4;
        br.smoke.update(dtReal);
      });
    }
    for (const group of Object.values(this.groups)) {
      for (const c of group.consumers) {
        if (c.pulse <= 0) continue;
        c.pulse = Math.max(0, c.pulse - dtReal * 2.5);
        for (const cable of c.cables) cable.material.emissiveIntensity = 1 + c.pulse * 2.5;
      }
    }
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshAllPartitions() {
    const adv = this.adv;
    for (const p of this.partitions) {
      p.group.visible = p.i < this.activeP;
      const follower = p.replicas.find((r) => r !== p.leader);
      const setLights = (c) => {
        p.ledMat.color.setHex(c); p.ledMat.emissive.setHex(c); p.ledMat.emissiveIntensity = 1.6;
        p.beaconMat.color.setHex(c); p.beaconMat.emissive.setHex(c); p.beaconMat.emissiveIntensity = 2;
      };
      p.leaderCable.visible = false;
      p.followerCable.visible = false;
      if (!adv) {
        setLights(BELT_COLOR);
        p.leaderLabel.setText(`Partition ${p.i}`);
        continue;
      }
      if (!this.online(p)) {
        setLights(OFFLINE);
        p.leaderLabel.setText(`Partition ${p.i}\n⛔ OFFLINE`);
        continue;
      }
      const c = BROKER_COLORS[p.leader];
      setLights(this.canWrite(p) ? c : BLOCKED);
      const fUp = this.brokers[follower].up;
      p.leaderLabel.setText(`Partition ${p.i}\n👑 leader B${p.leader + 1} · follower B${follower + 1}${fUp ? '' : ' ✖'}` +
        (this.canWrite(p) ? '' : '\n✋ needs 2 in-sync copies'));
      p.leaderCable.visible = true;
      p.leaderCable.material.color.setHex(c);
      p.leaderCable.material.emissive.setHex(c);
      p.leaderCable.setEnds(p.beaconPos.clone(), this.brokers[p.leader].roof.clone(), 3);
      if (follower !== undefined && fUp) {
        const fc = BROKER_COLORS[follower];
        p.followerCable.visible = true;
        p.followerCable.material.color.setHex(fc);
        p.followerCable.material.emissive.setHex(fc);
        p.followerCable.setEnds(p.beaconPos.clone().add(new THREE.Vector3(0, -0.4, 0)), this.brokers[follower].roof.clone().add(new THREE.Vector3(0.6, -1.2, 0)), 2);
      }
    }
  }

  refreshBroker(b) {
    const br = this.brokers[b];
    br.facadeMat.emissiveIntensity = br.up ? 0.6 : 0;
    br.facadeMat.color.setHex(br.up ? 0xffffff : 0x55585e);
    br.crownMat.emissiveIntensity = br.up ? 1.8 : 0;
    br.crownMat.color.setHex(br.up ? BROKER_COLORS[b] : 0x1a1a1a);
    br.warn.visible = !br.up;
    br.smoke.userData.active = !br.up;
    br.label.setText(br.up ? `🗼 Broker ${b + 1}` : `💥 Broker ${b + 1} DOWN`);
  }

  refreshProducers() {
    this.producers.forEach((prod, i) => {
      const on = i < this.activeProducers;
      prod.f.visible = on;
      prod.label.visible = on;
      prod.label.setText(`🏭 Producer ${i + 1}${prod.buffer.length ? `\n⏳ retrying ${prod.buffer.length}` : ''}`);
    });
    if (this.stats) this.stats.producers = this.activeProducers;
  }

  refreshGroup(group) {
    const rebalancing = group.pending;
    group.consumers.forEach((c, i) => {
      const on = i < group.count;
      c.truck.visible = on;
      c.label.visible = on;
      c.cables.forEach((cable) => { cable.visible = false; });
      if (!on) return;
      let text = `C${i + 1}`;
      if (rebalancing) text += ' · 🔄 rebalancing…';
      else if (c.assigned.length) text += ` → P${c.assigned.join(', P')}`;
      else text += ' · 💤 idle';
      c.label.setText(text);
      c.assigned.forEach((pi, k) => {
        const cable = c.cables[k];
        cable.visible = true;
        cable.setEnds(new THREE.Vector3(c.x - 2.6, this.G + 1.2, c.z), new THREE.Vector3(BX1 + 0.4, this.G + 1.2, BELT_Z(pi)), 1.6);
      });
    });
    group.yard.visible = group.count > 0;
    if (group.name === 'shipping' && this.stats) this.stats.shippingConsumers = group.count;
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const swatches = KEYS.map((k) => `<span class="swatch" style="background:${hex(k.color)}"></span>${k.name.replace('customer-', 'c')}`).join(' ');
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🏭 Producers</h4>
      <div class="btns"><button data-a="prod-">−</button><span class="count" data-v="prod"></span><button data-a="prod+">+</button>
        <button data-a="burst">📦 Send 10 now</button></div>
      ${mid ? `<h4>🔑 Message keys</h4>
      <div class="btns"><button data-a="keys" data-v="keys"></button></div>
      <div class="note">Tape colour = key: ${swatches} <span class="swatch" style="background:${hex(NOKEY)}"></span>no key</div>` : ''}
      ${adv ? `<h4>🏢 Topic "orders": partitions</h4>
      <div class="btns"><button data-a="part-">−</button><span class="count" data-v="part"></span><button data-a="part+">+</button></div>` : ''}
      <h4>🚚 ${mid ? 'Group "shipping": consumers' : 'Consumers (trucks)'}</h4>
      <div class="btns"><button data-a="ship-">−</button><span class="count" data-v="ship"></span><button data-a="ship+">+</button>
        ${mid ? '<button data-a="slow" data-v="slow"></button><button data-a="rewind">⏪ Rewind to earliest</button>' : ''}</div>
      ${mid ? `<h4>📊 Group "analytics"</h4>
      <div class="btns"><button data-a="ana" data-v="ana"></button></div>` : ''}
      ${adv ? `<h4>🗼 Brokers (click to crash or restart)</h4>
      <div class="btns">${[0, 1, 2].map((b) => `<button data-a="broker" data-b="${b}" data-v="broker${b}"></button>`).join('')}</div>
      <h4>✅ Producer acks · 🛡️ min.insync.replicas</h4>
      <div class="btns"><button data-a="acks" data-v="acks"></button><button data-a="minisr" data-v="minisr"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Part.</th>${adv ? '<th>Leader</th>' : ''}<th>Kept</th><th>${mid ? 'shipping' : 'read up to'}</th>${mid ? '<th>analytics</th>' : ''}</tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const ship = this.groups.shipping, ana = this.groups.analytics;
    switch (a) {
      case 'prod+': if (this.activeProducers < 3) { this.activeProducers++; this.refreshProducers(); } break;
      case 'prod-': if (this.activeProducers > 1) { this.activeProducers--; this.refreshProducers(); } break;
      case 'burst': this.producers[0].burst += 10; this.stats.burstSent += 10; break;
      case 'keys':
        this.keysOn = !this.keysOn;
        this.stats.keysOn = this.keysOn;
        this.ctx.toast(this.keysOn ? '🔑 Keys ON: each tape colour (customer) always goes to the same belt.' : '⚪ Keys OFF: plain parcels are spread over the belts, with no order between them.');
        break;
      case 'part+':
        if (this.activeP >= MAXP) { this.ctx.toast('This hall has room for 4 belts.'); break; }
        this.activeP++;
        this.stats.partitions = this.activeP;
        this.refreshAllPartitions();
        this.rebalance(ship);
        if (ana.count) this.rebalance(ana);
        this.ctx.toast(`➕ Partition ${this.activeP - 1} added. Keys now map with hash(key) % ${this.activeP}, so some customers move to a different belt.`, 'warn');
        break;
      case 'part-':
        this.ctx.toast('🚫 Kafka cannot remove partitions from a topic. You would make a new topic and move the data.', 'warn');
        break;
      case 'ship+': if (ship.count < SHIP_Z.length) { ship.count++; this.rebalance(ship); } break;
      case 'ship-': if (ship.count > 0) { ship.count--; this.rebalance(ship); } break;
      case 'slow':
        this.slow = !this.slow;
        if (this.slow) this.stats.sawHighLag = false;
        this.ctx.toast(this.slow ? '🐢 Shipping trucks are slow now. Watch the lag grow.' : '🐇 Shipping trucks are back to normal speed.');
        break;
      case 'rewind':
        for (let i = 0; i < MAXP; i++) ship.committed[i] = this.partitions[i].start;
        this.lostWarned.shipping = false;
        this.ctx.toast('⏪ Shipping\'s offsets moved back to the earliest kept message. It reads them all again.');
        break;
      case 'ana':
        if (ana.count) { ana.count = 0; this.refreshGroup(ana); this.ctx.toast('Analytics group removed.'); }
        else {
          ana.count = 2;
          for (let i = 0; i < MAXP; i++) ana.committed[i] = this.partitions[i].start;
          this.lostWarned.analytics = false;
          this.rebalance(ana);
          this.ctx.toast('📊 Analytics joined with its own group.id. It reads every message too, from the earliest kept one (auto.offset.reset=earliest).');
        }
        break;
      case 'broker': { const b = +data.b; if (this.brokers[b].up) this.crash(b); else this.restart(b); break; }
      case 'acks':
        this.acks = this.acks === 'all' ? '1' : 'all';
        this.ctx.toast(this.acks === '1' ? '✅ acks=1: the leader says "got it" straight away. Fast, but not yet copied.' : '✅ acks=all: "got it" only once every in-sync copy has the message.');
        this.refreshAllPartitions();
        break;
      case 'minisr':
        this.minISR = this.minISR === 1 ? 2 : 1;
        this.blockWarned = false;
        this.ctx.toast(this.minISR === 2 ? '🛡️ min.insync.replicas=2: with acks=all, a write needs both copies in sync.' : '🛡️ min.insync.replicas=1: one copy in sync is enough.');
        this.refreshAllPartitions();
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
    const ship = this.groups.shipping, ana = this.groups.analytics;
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('prod', (n) => { n.textContent = this.activeProducers; });
    set('part', (n) => { n.textContent = this.activeP; });
    set('ship', (n) => { n.textContent = ship.count; });
    set('keys', (n) => toggle(n, this.keysOn, this.keysOn ? '🔑 Keys: ON' : '⚪ Keys: OFF'));
    set('slow', (n) => toggle(n, this.slow, this.slow ? '🐢 Slow: ON' : '🐢 Slow: off'));
    set('ana', (n) => { n.textContent = ana.count ? '− Remove analytics group' : '+ Add analytics group'; });
    set('acks', (n) => toggle(n, this.acks === 'all', `acks = ${this.acks}`));
    set('minisr', (n) => toggle(n, this.minISR === 2, `min.insync = ${this.minISR}`));
    for (let b = 0; b < 3; b++) {
      set('broker' + b, (n) => {
        n.textContent = this.brokers[b].up ? `B${b + 1} ✓ up` : `B${b + 1} 💥 down`;
        n.className = this.brokers[b].up ? '' : 'danger';
      });
    }
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    const cell = (group, i) => (group.count ? `@${group.committed[i]} · lag ${this.lagOf(group, i)}` : '—');
    set('table', (n) => {
      n.innerHTML = this.partitions.slice(0, this.activeP).map((p) => {
        const leader = this.adv ? `<td>${this.online(p) ? `<span class="swatch" style="background:${hex(BROKER_COLORS[p.leader])}"></span>B${p.leader + 1}` : '⛔'}</td>` : '';
        const kept = `<td>${p.log.length ? `${p.start}–${p.end - 1}` : '—'}</td>`;
        const shipCell = this.mid ? cell(ship, p.i) : (ship.count ? `#${ship.committed[p.i]}` : '—');
        return `<tr><td>P${p.i}</td>${leader}${kept}<td>${shipCell}</td>${this.mid ? `<td>${cell(ana, p.i)}</td>` : ''}</tr>`;
      }).join('');
    });
    set('totals', (n) => {
      n.innerHTML = this.mid
        ? `Total lag: shipping <b>${ship.count ? this.lag(ship) : '—'}</b>${ana.count ? ` · analytics <b>${this.lag(ana)}</b>` : ''} · lag = log end offset − committed offset`
        : `Delivered: <b>${this.stats.shippingRead}</b> parcels · the number is the next offset each belt's truck will read`;
    });
  }
}
