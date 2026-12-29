// The Outbox · CDC district: a notary's office with a live, simplified outbox pattern running inside it.
// The clerk = the order service, the notebook = its database (orders page + outbox page), the carbon roll = the
// write-ahead log, the courier = the relay (polling) or a Debezium connector (reading the log), the post belts = a
// Kafka topic with two partitions, the warehouse = a consumer. The look lives in models.js, the words in content.js.
//
// Three levels show more of the office and the Control Room:
//   basic         the clerk (outbox or dual write, crash, rollback), the notebook, a polling courier, belts, warehouse
//   intermediate  + the log roll, the courier reading the log (or polling), paying orders, courier crashes, dedupe
//   advanced      + the connector's bookmark and restarts, snapshots, stopping the connector, outbox cleanup
//
// What is simplified (and said so on the cards where it matters):
//   - one log record per committed transaction (a real WAL has a record per row change plus a commit record);
//     rolled-back transactions leave no record here, as log-based CDC never passes them on
//   - the courier saves its place every 4 s (Kafka Connect's default offset flush is 60 s); the polling courier
//     marks the rows it has published as sent in the same 4 s rhythm
//   - in polling mode the log roll only keeps its last records (no replication slot holds it); in log mode it keeps
//     every record after the connector's saved offset, as a PostgreSQL replication slot does
//   - the topic keeps read notes for display only; the consumer is one instance reading both partitions
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeNote, makeSlip, makeTile, buildGround, buildOffice, buildLedger, buildScroll, buildMarker, buildHut, buildBelt,
  buildWarehouse,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const OFFICE = [-22, 2], LEDGER = [-11, 2], HUT = [3, -8], WARE = [25, -0.5];
const PAGE_X = { orders: LEDGER[0] - 1.95, outbox: LEDGER[0] + 1.95 };
const ROWS = 7;                                   // lines shown on each page
const ROW_Z = (i) => LEDGER[1] - 1.45 + i * 0.6;
const WAL_X0 = -16.6, WAL_SLOT = 1.3, WAL_SHOW = 12, WAL_Z = -9.5;
const WAL_X1 = WAL_X0 + WAL_SHOW * WAL_SLOT;
const BELT_X0 = 7, BELT_SLOT = 1.5, BELT_KEEP = 8, BELT_Z = [-3, 2];
const BELT_X1 = BELT_X0 + BELT_KEEP * BELT_SLOT;

// ---- timing (seconds of simulated time) ----
const ORDER_EVERY = 4.5;
const POLL_EVERY = 1.6;
const PUBLISH_GAP = 0.3;
const READ_EVERY = 0.45;
const SAVE_EVERY = 4;
const RESTART_TIME = 2;
const CONSUME_EVERY = 0.7;
const FLIGHT = 1.2;

const COLORS = [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0x8e24aa, 0xfb8c00];
const GREEN = 0x2fb36d, RED = 0xe5484d, AMBER = 0xffb300, GREY = 0x8f9aa8, BLUE = 0x3d9bff;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function hashKey(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export default {
  content,
  diagrams,
  build: (ctx) => new OutboxDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the office
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🤝 The change and its note:\none transaction', '🔁 At least once\n(so dedupe by event id)', '🔑 Aggregate id = key\n(one order stays in order)'],
    labLook: [-4, 1.4, -3],
    // the Try-it actions a practical runs by itself (they only add or replay; the switches are left to you)
    autoTry: ['order', 'burst', 'pay', 'snapshot'],
  },
};

class OutboxDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.flyers = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildOffice();
    this.buildLedger();
    this.buildLog();
    this.buildCourier();
    this.buildTopic();
    this.buildWarehouse();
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
    this.static.add(buildGround(G));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 70;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 9]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildOffice() {
    const { ctx, G } = this;
    const m = buildOffice(G);
    m.group.position.set(OFFICE[0], 0, OFFICE[1]);
    this.g.add(m.group);
    this.office = m;
    this.pick(m.group, 'sametx', 6, 4, 6, 0, G + 2, 0);
    ctx.addCollider(OFFICE[0] - 3, OFFICE[1] - 3, OFFICE[0] + 2.5, OFFICE[1] + 3);
    this.officeLabel = this.label('', OFFICE[0], G + 5.4, OFFICE[1], 'sametx', { scale: 0.0078 });
  }

  buildLedger() {
    const { ctx, G } = this;
    const m = buildLedger(G);
    m.group.position.set(LEDGER[0], 0, LEDGER[1]);
    this.g.add(m.group);
    this.ledger = m;
    this.pick(m.group, 'transaction', 8.6, 1.8, 5.6, 0, G + 0.9, 0);
    ctx.addCollider(LEDGER[0] - 4.3, LEDGER[1] - 2.8, LEDGER[0] + 4.3, LEDGER[1] + 2.8);
    this.slips = {};
    for (const page of ['orders', 'outbox']) {
      this.slips[page] = [];
      for (let i = 0; i < ROWS; i++) {
        const s = makeSlip();
        s.position.set(PAGE_X[page], m.top + 0.02, ROW_Z(i));
        this.g.add(s);
        ctx.addInteractable(s, page === 'orders' ? 'transaction' : 'outboxtable');
        this.slips[page].push(s);
      }
    }
    this.ordersLabel = this.label('', PAGE_X.orders - 1.4, G + 3.3, LEDGER[1] - 0.8, 'transaction', { scale: 0.0052, far: 24 });
    this.outboxLabel = this.label('', PAGE_X.outbox + 1.4, G + 4.3, LEDGER[1] - 0.8, 'outboxtable', { scale: 0.0052, far: 24 });
  }

  buildLog() {
    const { ctx, G } = this;
    // the roll has a group of its own, so it can appear only from Intermediate
    this.logGroup = new THREE.Group();
    this.g.add(this.logGroup);
    const scroll = buildScroll(G, WAL_X0, WAL_X1);
    scroll.position.z = WAL_Z;
    this.logGroup.add(scroll);
    this.pick(this.logGroup, 'wal', WAL_X1 - WAL_X0 + 2, 1.4, 1.8, (WAL_X0 + WAL_X1) / 2, G + 0.8, WAL_Z);
    this.logCollider = ctx.addCollider(WAL_X0 - 1.2, WAL_Z - 0.9, WAL_X1 + 1.2, WAL_Z + 0.9);
    this.tiles = [];
    for (let i = 0; i < WAL_SHOW; i++) {
      const t = makeTile();
      t.position.set(WAL_X0 + (i + 0.5) * WAL_SLOT, G + 1.14, WAL_Z);
      const tag = ctx.makeLabel('', { scale: 0.0045, fontSize: 40, pad: 10, near: 3, far: 14 });
      tag.position.y = 0.55;
      t.add(tag);
      this.logGroup.add(t);
      ctx.addInteractable(t, 'wal');
      this.tiles.push({ mesh: t, tag });
    }
    this.savedFlag = buildMarker(0xff4f8b, 'flag');
    this.readPointer = buildMarker(0x14a697, 'pointer');
    this.savedFlag.position.set(WAL_X0, G + 1.05, WAL_Z + 0.75);
    this.readPointer.position.set(WAL_X0, G + 1.55, WAL_Z);
    this.logGroup.add(this.savedFlag, this.readPointer);
    ctx.addInteractable(this.savedFlag, 'offsets');
    ctx.addInteractable(this.readPointer, 'atleastonce');
    this.walLabel = this.label('', (WAL_X0 + WAL_X1) / 2, G + 3.2, WAL_Z, 'wal', { scale: 0.0065, parent: this.logGroup });
  }

  buildCourier() {
    const { ctx, G } = this;
    const m = buildHut(G);
    m.group.position.set(HUT[0], 0, HUT[1]);
    this.g.add(m.group);
    this.hut = m;
    this.pick(m.group, 'relay', 4, 4, 3.6, 0, G + 2, 0);
    ctx.addCollider(HUT[0] - 2, HUT[1] - 1.8, HUT[0] + 3.1, HUT[1] + 1.6);
    this.hutLabel = this.label('', HUT[0], G + 5.6, HUT[1], 'debezium', { scale: 0.0072 });
    this.via = new THREE.Vector3(HUT[0] - 1, G + 2.6, HUT[1] + 1.8);
  }

  buildTopic() {
    const { ctx, G } = this;
    this.parts = BELT_Z.map((z, i) => {
      const m = buildBelt(z, BELT_X0, BELT_X1, G, BLUE);
      this.static.add(m.group);
      ctx.addCollider(BELT_X0 - 0.4, z - 0.8, BELT_X1 + 0.4, z + 0.8);
      ctx.addInteractable(m.belt, 'ordering');
      this.label(`Partition ${i}`, BELT_X1 + 1.2, G + 2.0, z, 'ordering', { scale: 0.006, far: 20 });
      return { i, z, belt: m.belt, log: [], end: 0, next: 0 };
    });
    // the topic's name comes from the aggregate type, as the outbox router names it by default
    const sign = ctx.makeTextPlane('📮  topic: outbox.event.Order', { height: 0.9, fontSize: 60, bg: '#1f55b8', pad: 22 });
    // it stands behind the belts, so it never hides them from the front
    const SZ = BELT_Z[0] - 1.7, SY = G + 4.2;
    sign.position.set((BELT_X0 + BELT_X1) / 2, SY, SZ + 0.08);
    this.g.add(sign);
    this.static.add(this.h.box(sign.userData.width + 0.25, 1.1, 0.12, this.h.MATS.darkSteel(), sign.position.x, SY, SZ));
    for (const s of [-1, 1]) this.static.add(this.h.box(0.15, SY - G, 0.15, this.h.MATS.darkSteel(), sign.position.x + s * (sign.userData.width / 2), G + (SY - G) / 2, SZ));
    ctx.addInteractable(sign, 'router');
  }

  buildWarehouse() {
    const { ctx, G } = this;
    const m = buildWarehouse(G);
    m.group.position.set(WARE[0], 0, WARE[1]);
    this.g.add(m.group);
    this.ware = m;
    this.pick(m.group, 'idempotent', 7, 5, 8, 0, G + 2.5, 0);
    ctx.addCollider(WARE[0] - 3.7, WARE[1] - 4, WARE[0] + 3.5, WARE[1] + 4);
    this.wareLabel = this.label('', WARE[0], G + 8.2, WARE[1], 'inbox', { scale: 0.0068 });
    this.dock = new THREE.Vector3(WARE[0] - 2.6, G + 1.8, WARE[1]);
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the office to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.logGroup.visible = this.mid;
    this.logCollider.off = !this.mid;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Empties the notebook, the log and the belts and puts every setting back to its starting value for the level. */
  reset() {
    for (const p of this.parts) {
      for (const m of p.log) this.dropMessage(m);
      p.log = []; p.end = 0; p.next = 0;
    }
    for (const f of this.flyers) this.g.remove(f.mesh);
    this.flyers = [];
    this.speed = 1;
    this.mode = 'outbox';             // or 'dual'
    this.relay = this.mid ? 'log' : 'poll';
    this.idem = this.adv;
    this.cleanup = false;
    this.crashArmed = false;
    this.orders = [];
    this.outbox = [];
    this.wal = [];
    this.lsn = 0;
    this.seq = 0;
    this.eseq = 0;
    this.events = new Map();
    this.processed = new Set();
    this.placedSeen = new Set();
    this.autoT = 0;
    this.burst = 0;
    this.burstT = 0;
    this.flash = { t: 0, color: GREEN };
    this.courier = { down: 0, paused: false, queue: [], pollT: 0, readT: 0, saveT: 0, gapT: 0, readLsn: 0, savedLsn: 0, busy: 0 };
    this.consumer = { t: 0, rr: 0, last: '', pulse: 0, color: GREEN };
    this.warned = {};
    this.stats = {
      ordersPlaced: 0, lostEvents: 0, phantomEvents: 0, phantomShipped: 0, safeCrash: 0, safeRollback: 0, delivered: 0,
      published: 0, pollEvents: 0, logEvents: 0, dupsProcessed: 0, dupsSkipped: 0, inOrder: 0, restarts: 0, snapshotRows: 0,
      cleanEvents: 0, cleanKept: false, sawSlot: false, slotCatchUp: false, cleanRestart: false, walKept: 0,
    };
    this.dirty = true;
  }

  // =====================================================================
  // the simulation: the clerk
  // =====================================================================
  /** The clerk writes one change: a new order, or paying one. `fail` makes the transaction roll back. */
  write(kind = 'order', { fail = false } = {}) {
    let order;
    if (kind === 'pay') {
      const open = this.orders.filter((o) => o.status === 'placed' && !o.lost);
      if (!open.length) { this.ctx.toast('No unpaid order to pay yet: take an order first.', 'warn'); return false; }
      order = open[Math.max(0, open.length - 1 - Math.floor(Math.random() * Math.min(3, open.length)))];
    } else {
      const n = ++this.seq;
      order = { n, id: `order-${n}`, status: 'new', color: COLORS[n % COLORS.length], lost: false };
    }
    const type = kind === 'pay' ? 'OrderPaid' : 'OrderPlaced';
    const ev = { eid: `e${++this.eseq}`, agg: order.id, type, color: order.color, crashed: false };
    const crash = this.crashArmed && !fail;
    if (crash) this.crashArmed = false;
    const commit = () => {
      if (kind === 'pay') order.status = 'paid';
      else { order.status = 'placed'; this.orders.push(order); }
    };

    if (this.mode === 'outbox') {
      if (fail) {
        this.stats.safeRollback++;
        this.flashTx(RED);
        this.ctx.toast(`↩️ ${order.id}: ROLLBACK. The ${kind === 'pay' ? 'payment' : 'order'} and its outbox note are both undone: nothing for the courier, no event.`, 'good');
        return true;
      }
      commit();
      this.events.set(ev.eid, ev);
      // the log gets the committed transaction (orders + outbox in one record here)
      const lsn = this.appendLog({ eid: ev.eid, agg: ev.agg, type, color: ev.color, what: '+outbox' });
      // with log-based CDC and cleanup on, the note is deleted again in the same transaction: the log still has it
      if (!(this.cleanup && this.relay === 'log')) this.outbox.push({ eid: ev.eid, agg: ev.agg, type, color: ev.color, lsn, published: false, sent: false });
      if (this.cleanup) this.stats.cleanEvents++;
      this.flashTx(GREEN);
      if (crash) {
        ev.crashed = true;
        this.ctx.toast(`💥 The order service crashed right after COMMIT. ${ev.eid} is safe in the outbox (and the log): the courier will still carry it.`, 'warn');
      }
    } else {
      // dual write: save, then publish straight to the topic (no outbox note)
      if (fail) {
        // this service publishes before its COMMIT; the COMMIT then fails
        this.events.set(ev.eid, { ...ev, phantom: true });
        this.publish(this.events.get(ev.eid), this.counter(), false);
        this.stats.phantomEvents++;
        this.flashTx(RED);
        this.ctx.toast(`👻 Dual write: ${ev.eid} was published first, then the database ROLLED BACK. A phantom event for ${order.id}, which does not exist.`, 'bad');
        return true;
      }
      commit();
      this.appendLog({ eid: null, agg: ev.agg, type, color: ev.color, what: 'orders' });
      this.flashTx(GREEN);
      if (crash) {
        order.lost = true;
        this.stats.lostEvents++;
        this.ctx.toast(`📭 Dual write: ${order.id} was saved, then the service crashed before publishing. Its event is lost: nobody will ship it.`, 'bad');
      } else {
        this.events.set(ev.eid, ev);
        this.publish(ev, this.counter(), false);
      }
    }
    this.dirty = true;
    return true;
  }

  counter() { return new THREE.Vector3(OFFICE[0] + 1.8, this.G + 1.8, OFFICE[1]); }

  flashTx(color) {
    this.flash = { t: 1, color };
    this.ledger.frameMat.color.setHex(color);
    this.ledger.frameMat.emissive.setHex(color);
  }

  appendLog(rec) {
    this.wal.push({ lsn: ++this.lsn, ...rec });
    this.trimLog();
    return this.lsn;
  }

  /** Log records the database may recycle: in log mode those the connector confirmed (its slot); else all but the last. */
  trimLog() {
    if (this.relay === 'log') this.wal = this.wal.filter((r) => r.lsn > this.courier.savedLsn);
    else if (this.wal.length > WAL_SHOW) this.wal = this.wal.slice(-WAL_SHOW);
  }

  // =====================================================================
  // the simulation: the courier
  // =====================================================================
  updateCourier(dt) {
    const c = this.courier;
    if (c.down > 0) {
      c.down -= dt;
      if (c.down <= 0) this.restartCourier();
      return;
    }
    if (c.paused) return;
    c.busy = Math.max(0, c.busy - dt);
    c.saveT += dt;
    if (c.saveT >= SAVE_EVERY) { c.saveT = 0; this.saveCourier(); }
    // notes waiting to go (a poll round, or a snapshot), one at a time
    c.gapT += dt;
    if (c.queue.length) {
      if (c.gapT >= PUBLISH_GAP) { c.gapT = 0; this.emit(c.queue.shift()); }
      return;
    }
    if (this.relay === 'poll') {
      c.pollT += dt;
      if (c.pollT < POLL_EVERY) return;
      c.pollT = 0;
      // SELECT ... WHERE not yet sent ORDER BY created_at
      for (const row of this.outbox) if (!row.published) { row.published = true; c.queue.push({ eid: row.eid, from: 'poll' }); }
    } else {
      c.readT += dt;
      if (c.readT < READ_EVERY || c.readLsn >= this.lsn) return;
      c.readT = 0;
      c.readLsn++;
      const rec = this.wal.find((r) => r.lsn === c.readLsn);
      // only records that inserted an outbox row become events (table.include.list = the outbox)
      if (rec?.eid) this.emit({ eid: rec.eid, from: 'log', lsn: rec.lsn });
      this.dirty = true;
    }
  }

  /** The courier publishes one note: it flies from where it was read, past the hut, onto its belt. */
  emit(item) {
    const ev = this.events.get(item.eid);
    if (!ev) return;
    let from;
    if (item.from === 'log') {
      const i = this.shownLog().findIndex((r) => r.lsn === item.lsn);
      from = new THREE.Vector3(WAL_X0 + (Math.max(0, i) + 0.5) * WAL_SLOT, this.G + 1.3, WAL_Z);
      this.stats.logEvents++;
    } else {
      const rows = this.outbox.slice(-ROWS);
      const i = rows.findIndex((r) => r.eid === item.eid);
      from = new THREE.Vector3(PAGE_X.outbox, this.ledger.top + 0.2, ROW_Z(Math.max(0, i)));
      if (item.from === 'poll') this.stats.pollEvents++;
    }
    this.courier.busy = 0.6;
    this.publish(ev, from, true);
  }

  /** The courier saves its place: polling marks published rows sent; the connector stores its offset (and confirms it to the slot). */
  saveCourier() {
    const c = this.courier;
    if (this.relay === 'poll') {
      for (const row of this.outbox) if (row.published) row.sent = true;
      // the clean-up job: delete the notes that were sent (runs with each save here)
      if (this.cleanup) this.outbox = this.outbox.filter((r) => !r.sent);
    } else {
      c.savedLsn = c.readLsn;
      this.trimLog();
    }
    this.dirty = true;
  }

  crashCourier() {
    const c = this.courier;
    if (c.down > 0) return;
    let again = 0;
    if (this.relay === 'poll') {
      for (const row of this.outbox) if (row.published && !row.sent) { row.published = false; again++; }
    } else {
      again = this.wal.filter((r) => r.eid && r.lsn > c.savedLsn && r.lsn <= c.readLsn).length;
      c.readLsn = c.savedLsn;
    }
    // a snapshot or poll round in progress is lost with it
    for (const item of c.queue) { const row = this.outbox.find((r) => r.eid === item.eid); if (row && !row.sent) row.published = false; }
    c.queue = [];
    c.down = RESTART_TIME;
    c.wasLog = this.relay === 'log';
    c.dupBase = this.stats.dupsProcessed;
    c.skipBase = this.stats.dupsSkipped;
    this.ctx.toast(again
      ? `💥 The courier crashed before saving its place. ${again} note${again > 1 ? 's' : ''} it already published will be published again after the restart.`
      : '💥 The courier crashed, but it had just saved its place: nothing to repeat. Take a few orders and crash it straight away.', again ? 'bad' : 'warn');
    this.dirty = true;
  }

  restartCourier() {
    const c = this.courier;
    c.down = 0;
    c.saveT = 0;
    if (c.wasLog && this.relay === 'log') this.stats.restarts++;
    this.ctx.toast(this.relay === 'log'
      ? `🔖 The connector is back and carries on from its stored offset, log record #${c.savedLsn}.`
      : '🔁 The courier is back. It polls again for the notes not marked sent.', 'good');
    this.dirty = true;
  }

  /** A new connector with no offset: snapshot the rows still in the outbox (op "r"), then stream from that log position. */
  snapshot() {
    if (this.relay !== 'log') { this.ctx.toast('📸 Snapshots belong to log-based CDC: switch the courier to read the log first.', 'warn'); return; }
    const c = this.courier;
    if (c.down > 0) return;
    c.paused = false;
    c.queue = this.outbox.map((r) => ({ eid: r.eid, from: 'snapshot' }));
    c.readLsn = c.savedLsn = this.lsn;
    this.trimLog();
    this.stats.snapshotRows += c.queue.length;
    this.ctx.toast(c.queue.length
      ? `📸 New connector, no offset: it snapshots the ${c.queue.length} rows still in the outbox (op "r") and sends them, then streams from log record #${this.lsn}. Those already published arrive again.`
      : `📸 New connector: the outbox is empty, so the snapshot finds nothing. It streams from log record #${this.lsn}.`, c.queue.length ? 'warn' : 'good');
    this.dirty = true;
  }

  // =====================================================================
  // the simulation: the topic and the consumer
  // =====================================================================
  /** Puts an event on its partition (key = aggregate id) and sends its note flying there. */
  publish(ev, from, via) {
    const p = this.parts[hashKey(ev.agg) % this.parts.length];
    const mesh = makeNote(ev.color);
    mesh.position.copy(from);
    const tag = this.ctx.makeLabel(`${ev.eid} ${ev.type === 'OrderPaid' ? 'paid' : 'placed'}`, { scale: 0.0045, fontSize: 40, pad: 10, near: 3, far: 12 });
    tag.position.y = 0.6;
    mesh.add(tag);
    this.g.add(mesh);
    this.ctx.addInteractable(mesh, 'ordering');
    p.log.push({ ...ev, off: p.end++, mesh, tag, from: from.clone(), via, flight: 0, landed: false, read: false });
    this.stats.published++;
    this.dirty = true;
  }

  dropMessage(m) {
    this.g.remove(m.mesh);
    m.tag.dispose();
    this.ctx.removeInteractable(m.mesh);
  }

  consume(dt) {
    const k = this.consumer;
    k.t += dt;
    if (k.t < CONSUME_EVERY) return;
    k.t = 0;
    for (let n = 0; n < this.parts.length; n++) {
      const p = this.parts[(k.rr + n) % this.parts.length];
      const msg = p.log.find((m) => m.off === p.next);
      if (!msg || !msg.landed) continue;
      k.rr = (p.i + 1) % this.parts.length;
      p.next++;
      msg.read = true;
      this.handle(msg);
      return;
    }
  }

  /** The warehouse handles one event: ships it, skips a repeat (duplicate check on), or ships it twice (off). */
  handle(msg) {
    const s = this.stats, k = this.consumer;
    let color = GREEN, text;
    if (msg.phantom) {
      s.phantomShipped++;
      color = RED;
      text = `👻 ${msg.eid}: shipped ${msg.agg}, which was never saved!`;
    } else if (this.processed.has(msg.eid)) {
      if (this.idem) { s.dupsSkipped++; color = AMBER; text = `🗑️ ${msg.eid} seen before: skipped`; }
      else { s.dupsProcessed++; color = RED; text = `⚠️ ${msg.eid} again: ${msg.agg} shipped TWICE`; }
    } else {
      this.processed.add(msg.eid);
      s.delivered++;
      const ev = this.events.get(msg.eid);
      if (ev?.crashed) { s.safeCrash++; ev.crashed = false; this.ctx.toast(`🛡️ ${msg.eid} for ${msg.agg} arrived although the service crashed after COMMIT: the outbox kept it.`, 'good'); }
      if (msg.type === 'OrderPaid' && this.placedSeen.has(msg.agg)) s.inOrder++;
      if (msg.type === 'OrderPlaced') this.placedSeen.add(msg.agg);
      text = `✓ ${msg.eid}: ${msg.agg} ${msg.type === 'OrderPaid' ? 'paid' : 'placed'}`;
    }
    msg.mesh.seal.color.setHex(color === GREEN ? GREY : color);
    msg.mesh.seal.emissive.setHex(color === GREEN ? GREY : color);
    k.last = text;
    k.pulse = 1;
    k.color = color;
    const f = makeNote(msg.color);
    f.scale.setScalar(0.5);
    this.g.add(f);
    this.flyers.push({ mesh: f, from: msg.mesh.position.clone(), to: this.dock.clone(), t: 0, dur: 0.6, lift: 2 });
    this.dirty = true;
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      this.autoT += dt;
      if (this.autoT >= ORDER_EVERY) {
        this.autoT = 0;
        const canPay = this.mid && this.orders.some((o) => o.status === 'placed' && !o.lost);
        this.write(canPay && Math.random() < 0.35 ? 'pay' : 'order');
      }
      if (this.burst > 0) {
        this.burstT += dt;
        if (this.burstT >= 0.45) { this.burstT = 0; this.burst--; this.write('order'); }
      }
      this.updateCourier(dt);
      this.consume(dt);
      this.updateStats();
    }
    this.animate(dt, dtReal);
    if (this.dirty) { this.dirty = false; this.refreshWorld(); }
  }

  updateStats() {
    const s = this.stats, c = this.courier;
    s.walKept = this.relay === 'log' ? this.lsn - c.savedLsn : 0;
    if (c.paused && s.walKept >= 12) s.sawSlot = true;
    if (s.sawSlot && !c.paused && c.down <= 0 && c.readLsn === this.lsn && c.savedLsn === this.lsn) s.slotCatchUp = true;
    if (this.cleanup && s.cleanEvents >= 10 && this.outbox.length <= 2) s.cleanKept = true;
    if (this.idem && c.skipBase !== undefined && s.dupsSkipped > c.skipBase && s.dupsProcessed === c.dupBase) s.cleanRestart = true;
  }

  animate(dt, dtReal) {
    const t = this.clock, G = this.G;
    for (const p of this.parts) {
      if (dt > 0) p.belt.material.map.offset.x -= dt * 0.3;
      // read notes leave the belt once more than BELT_KEEP are on it (for display only)
      while (p.log.length > BELT_KEEP && p.log[0].read) this.dropMessage(p.log.shift());
      p.log.forEach((m, i) => {
        const target = new THREE.Vector3(BELT_X0 + (i + 0.5) * BELT_SLOT, G + 1.25, p.z);
        if (!m.landed) {
          m.flight = Math.min(1, m.flight + dt / FLIGHT);
          const k = m.flight;
          if (m.via) {
            // past the courier's hut, then onto the belt
            if (k < 0.5) m.mesh.position.lerpVectors(m.from, this.via, k * 2);
            else m.mesh.position.lerpVectors(this.via, target, (k - 0.5) * 2);
            m.mesh.position.y += Math.sin((k < 0.5 ? k * 2 : (k - 0.5) * 2) * Math.PI) * 1.6;
          } else {
            m.mesh.position.lerpVectors(m.from, target, k);
            m.mesh.position.y += Math.sin(k * Math.PI) * 5;
          }
          m.mesh.rotation.y = (1 - k) * Math.PI * 2;
          if (k >= 1) m.landed = true;
        } else {
          m.mesh.position.lerp(target, Math.min(1, dtReal * 6));
          m.mesh.rotation.y = 0;
        }
      });
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * f.lift;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); }
    }
    // the transaction frame fades after a flash
    if (this.flash.t > 0) {
      this.flash.t = Math.max(0, this.flash.t - dtReal * 1.2);
      this.ledger.frameMat.opacity = this.flash.t;
      this.ledger.frameMat.emissiveIntensity = this.flash.t * 2.5;
    }
    // the clerk nods as he writes; the courier bobs while busy; lamps show their state
    this.office.clerk.rotation.z = Math.sin(t * 3) * 0.04;
    const c = this.courier;
    this.hut.courier.position.y = c.busy > 0 || c.queue.length ? Math.abs(Math.sin(t * 9)) * 0.15 : 0;
    this.hut.courier.rotation.z = c.down > 0 ? Math.PI / 2.4 : 0;
    const lamp = c.down > 0 ? (Math.sin(t * 10) > 0 ? RED : 0x330000) : c.paused ? AMBER : this.mode === 'dual' ? GREY : GREEN;
    this.hut.lampMat.color.setHex(lamp);
    this.hut.lampMat.emissive.setHex(lamp);
    const k = this.consumer;
    k.pulse = Math.max(0, k.pulse - dtReal * 1.5);
    this.ware.lampMat.color.setHex(k.color);
    this.ware.lampMat.emissive.setHex(k.color);
    this.ware.lampMat.emissiveIntensity = 1 + k.pulse * 3;
    if (this.mid) {
      // the pointer floats over the record last read; the pennant marks the stored offset (log mode only)
      const shown = this.shownLog(), first = shown.length ? shown[0].lsn : this.lsn + 1;
      const xOf = (lsn) => Math.max(WAL_X0, Math.min(WAL_X1, WAL_X0 + (lsn - first + 1) * WAL_SLOT));
      const log = this.relay === 'log';
      this.savedFlag.visible = log;
      this.readPointer.visible = log;
      if (log) {
        this.savedFlag.position.x += (xOf(c.savedLsn) - this.savedFlag.position.x) * Math.min(1, dtReal * 6);
        this.readPointer.position.x += (xOf(c.readLsn) - WAL_SLOT / 2 - this.readPointer.position.x) * Math.min(1, dtReal * 8);
        this.readPointer.position.y = G + 1.6 + Math.sin(t * 4) * 0.08;
      }
    }
  }

  shownLog() { return this.wal.slice(-WAL_SHOW); }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshWorld() {
    const c = this.courier;
    // the clerk
    this.officeLabel.setText(`🧑‍💼 Order service (the clerk)\n${this.mode === 'outbox' ? '🤝 one transaction: order + outbox note' : '✌️ dual write: save, then publish'}` +
      (this.crashArmed ? '\n💥 will crash after the next save' : ''));
    const lamp = this.mode === 'outbox' ? GREEN : AMBER;
    this.office.lampMat.color.setHex(lamp);
    this.office.lampMat.emissive.setHex(lamp);
    // the notebook pages
    const orders = this.orders.slice(-ROWS);
    this.slips.orders.forEach((s, i) => {
      const o = orders[i];
      s.visible = !!o;
      if (o) s.setColor(o.color, o.lost ? 0xffc9c9 : 0xfffdf6);
    });
    this.ordersLabel.setText(`📒 orders · ${this.orders.length} rows\n` +
      (orders.slice(-4).reverse().map((o) => `${o.id}  ${o.status}${o.lost ? '  📭 no event!' : ''}`).join('\n') || '(empty)'));
    const rows = this.outbox.slice(-ROWS);
    this.slips.outbox.forEach((s, i) => {
      const r = rows[i];
      s.visible = !!r;
      if (r) s.setColor(r.color, r.sent ? 0xdcf5e3 : r.published ? 0xfff1b8 : 0xfffdf6);
    });
    this.outboxLabel.setText(`📋 outbox · ${this.outbox.length} rows${this.cleanup ? ' · 🧹' : ''}\n` +
      (rows.slice(-4).reverse().map((r) => `${r.eid}  Order  ${r.agg}  ${r.type}${r.sent ? '  ✓ sent' : r.published ? '  …' : ''}`).join('\n') ||
        (this.mode === 'dual' ? '(empty: dual write skips it)' : '(empty)')));
    // the log roll
    if (this.mid) {
      const shown = this.shownLog();
      this.tiles.forEach((tile, i) => {
        const r = shown[i];
        tile.mesh.visible = !!r;
        if (!r) return;
        tile.mesh.material.color.setHex(r.eid ? 0xffd2dc : 0xe0e3e8);
        tile.tag.setText(`#${r.lsn} ${r.what}`);
      });
      const kept = this.lsn - c.savedLsn;
      this.walLabel.setText(`📜 Write-ahead log${shown.length ? ` · records #${shown[0].lsn}–#${this.lsn}` : ''}\n` +
        (this.relay === 'log' ? `kept for the connector's slot: ${kept}${this.wal.length > WAL_SHOW ? ` (${this.wal.length - WAL_SHOW} more off the roll)` : ''}` : 'the polling courier does not read it'));
    }
    // the courier
    const who = this.relay === 'log' ? '🚴 Courier · Debezium (reads the log)' : '🚴 Courier · polling relay';
    const state = c.down > 0 ? '💥 down, restarting…' : c.paused ? '⏸ stopped' : c.queue.length ? `📦 sending ${c.queue.length}…`
      : this.mode === 'dual' ? '💤 no notes: the clerk posts directly' : '✓ working';
    this.hutLabel.setText(`${who}\n${state}${this.relay === 'log' && this.mid ? `\n🔖 offset #${c.savedLsn} · read #${c.readLsn}` : ''}`);
    // the warehouse
    const s = this.stats;
    this.wareLabel.setText(`🏭 Warehouse (consumer)\nshipped ${s.delivered}` +
      (this.mid ? ` · 🧾 duplicate check ${this.idem ? 'ON' : 'off'}` : '') +
      (s.dupsSkipped ? ` · skipped ${s.dupsSkipped}` : '') + (s.dupsProcessed ? ` · ⚠️ twice ${s.dupsProcessed}` : '') +
      (s.phantomShipped ? ` · 👻 ${s.phantomShipped}` : '') + (this.consumer.last ? `\n${this.consumer.last}` : ''));
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🧑‍💼 Orders</h4>
      <div class="btns"><button data-a="order">🛒 New order</button><button data-a="burst">🛒 5 orders</button>
        ${mid ? '<button data-a="pay">💳 Pay an order</button>' : ''}</div>
      <h4>✍️ How the clerk writes</h4>
      <div class="btns"><button data-a="mode" data-v="mode"></button></div>
      <h4>💥 Trouble at the clerk's desk</h4>
      <div class="btns"><button data-a="crash" data-v="crash"></button><button data-a="rollback">↩️ Make an order fail</button></div>
      <h4>🚴 The courier</h4>
      <div class="btns">${mid ? '<button data-a="relay" data-v="relay"></button><button data-a="courier">💥 Crash the courier</button>' : '<span class="note">A polling relay: it reads unsent notes every 1.6 s.</span>'}
        ${adv ? '<button data-a="pause" data-v="pause"></button><button data-a="snapshot">📸 New connector: snapshot</button>' : ''}</div>
      ${mid ? `<h4>🏭 The warehouse (consumer)</h4>
      <div class="btns"><button data-a="idem" data-v="idem"></button></div>` : ''}
      ${adv ? `<h4>🧹 Outbox cleanup</h4>
      <div class="btns"><button data-a="cleanup" data-v="cleanup"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>What</th><th>Count</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const c = this.courier;
    switch (a) {
      case 'order': if (this.write('order')) this.stats.ordersPlaced++; break;
      case 'burst': this.burst += 5; this.stats.ordersPlaced += 5; break;
      case 'pay': this.write('pay'); break;
      case 'mode':
        this.mode = this.mode === 'outbox' ? 'dual' : 'outbox';
        this.ctx.toast(this.mode === 'outbox'
          ? '🤝 Outbox: the order and its note are written in one transaction; the courier publishes after the commit.'
          : '✌️ Dual write: the clerk saves the order, then publishes to the topic himself. Two steps, no shared transaction.', this.mode === 'outbox' ? 'good' : 'warn');
        break;
      case 'crash':
        this.crashArmed = !this.crashArmed;
        if (this.crashArmed) this.ctx.toast('💥 Armed: the order service will crash right after its next COMMIT, before anything else.', 'warn');
        break;
      case 'rollback': this.write('order', { fail: true }); break;
      case 'relay':
        // the new courier takes over where the old one stopped, so no note is skipped
        c.paused = false;
        if (this.relay === 'poll') {
          // to the log: first send the notes the poller had not published yet, then read the log from its end
          c.queue = this.outbox.filter((r) => !r.published).map((r) => ({ eid: r.eid, from: 'hand' }));
          for (const row of this.outbox) { row.published = true; row.sent = true; }
          this.relay = 'log';
          c.readLsn = c.savedLsn = this.lsn;
        } else {
          // to polling: rows the connector has read count as sent; log records it has not read whose rows were already
          // deleted (cleanup) are sent first; the poller then picks up every other unsent row
          c.queue = this.wal.filter((r) => r.eid && r.lsn > c.readLsn && !this.outbox.some((o) => o.eid === r.eid)).map((r) => ({ eid: r.eid, from: 'log', lsn: r.lsn }));
          for (const row of this.outbox) row.published = row.sent = row.lsn <= c.readLsn;
          this.relay = 'poll';
        }
        this.trimLog();
        this.ctx.toast(this.relay === 'log'
          ? '📜 The courier now reads the write-ahead log (log-based CDC), from its end.'
          : '🔁 The courier now polls the outbox table for unsent notes every 1.6 s.');
        break;
      case 'courier': this.crashCourier(); break;
      case 'pause':
        if (this.relay !== 'log') { this.ctx.toast('⏸ Stopping matters for log-based CDC: switch the courier to read the log first.', 'warn'); break; }
        c.paused = !c.paused;
        this.ctx.toast(c.paused
          ? '⏸ Connector stopped. Its replication slot makes the database keep every log record it has not confirmed.'
          : '▶ Connector started: it catches up from its stored offset.', c.paused ? 'warn' : 'good');
        break;
      case 'snapshot': this.snapshot(); break;
      case 'idem':
        this.idem = !this.idem;
        this.ctx.toast(this.idem ? '🧾 Duplicate check ON: the warehouse skips any event id it has handled.' : '🧾 Duplicate check off: a repeated event is shipped again.');
        break;
      case 'cleanup':
        this.cleanup = !this.cleanup;
        this.stats.cleanEvents = 0;
        if (this.cleanup && this.relay === 'log') this.outbox = [];
        this.ctx.toast(this.cleanup
          ? (this.relay === 'log' ? '🧹 Cleanup on: each note is deleted in the same transaction that wrote it. The log still has the insert.' : '🧹 Cleanup on: a job deletes notes once they are marked sent.')
          : '🧹 Cleanup off: the outbox keeps every note.');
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
    const c = this.courier, s = this.stats;
    set('mode', (n) => toggle(n, this.mode === 'outbox', this.mode === 'outbox' ? '🤝 Outbox (one transaction)' : '✌️ Dual write (two steps)'));
    set('crash', (n) => { n.textContent = this.crashArmed ? '💥 Crash armed' : '💥 Arm a crash after the save'; n.className = this.crashArmed ? 'danger' : ''; });
    set('relay', (n) => toggle(n, this.relay === 'log', this.relay === 'log' ? '📜 Reads the log (CDC)' : '🔁 Polls the table'));
    set('pause', (n) => toggle(n, c.paused, c.paused ? '▶ Start the connector' : '⏸ Stop the connector'));
    set('idem', (n) => toggle(n, this.idem, this.idem ? '🧾 Duplicate check: ON' : '🧾 Duplicate check: off'));
    set('cleanup', (n) => toggle(n, this.cleanup, this.cleanup ? '🧹 Cleanup: ON' : '🧹 Cleanup: off'));
    for (const sp of [0, 1, 2]) set('speed' + sp, (n) => { n.className = this.speed === sp ? 'on' : ''; });
    const rows = [
      ['📒 Orders saved', this.orders.length],
      ['📋 Notes in the outbox', this.outbox.length],
      ...(this.mid && this.relay === 'log' ? [['📜 Log kept for the connector', this.lsn - c.savedLsn]] : []),
      ['📮 Events published', s.published],
      ['🏭 Shipped', s.delivered],
      ...(this.mid ? [['🗑️ Duplicates skipped', s.dupsSkipped], ['⚠️ Shipped twice', s.dupsProcessed]] : []),
      ['📭 Lost events', s.lostEvents],
      ['👻 Phantom events', s.phantomEvents],
    ];
    set('table', (n) => { n.innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join(''); });
    set('totals', (n) => {
      n.innerHTML = this.mode === 'dual'
        ? 'Dual write: a crash between the save and the publish <b>loses</b> an event; a publish before a failed commit sends a <b>phantom</b>.'
        : `Outbox: every committed order gets its event <b>at least once</b>; a rolled-back one gets none. Seal colour = the order (the key) · <span class="swatch" style="background:${hex(COLORS[1])}"></span> same colour, same belt.`;
    });
  }
}
