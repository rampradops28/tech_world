// The PostgreSQL district: a bank vault with a live, simplified PostgreSQL running inside it.
// The cabinet = table "accounts", drawers = rows (painted in their tenant's colour), clerks = connections, the card
// catalogue = an index, the tray on the counter = a transaction, the glass screen = row-level security, padlocks =
// row locks, the small cabinet at the back = a streaming replica, the safe and its shelf = base backup and WAL archive,
// the gate = a connection pooler. The look lives in models.js, the words in content.js.
//
// Three levels show more of the vault and the Control Room:
//   basic         the table, rows, SELECT/INSERT/UPDATE/DELETE, tenants, seq scan vs the index
//   intermediate  + transactions on the tray, MVCC dead versions and VACUUM, isolation levels, row-level security
//   advanced      + the table owner and FORCE, row locks and deadlocks, the pooler, WAL, the replica, backups and PITR
//
// What is simplified (the rules that matter are kept):
//   - 16 rows; a "row read" is a clerk opening a drawer. A seq scan reads every row; an index scan reads the
//     catalogue, then one row. Times are the clerk's walk, not real query times. (On a table this small real
//     PostgreSQL would usually choose a seq scan anyway: the card says so.)
//   - UPDATE leaves one dead version (a grey ghost on top); DELETE leaves the row dead (grey) until VACUUM. A
//     rolled-back transaction's new versions are dead too. Autovacuum is left out so you can see them. Basic hides
//     dead versions: a deleted row's space is free at once there.
//   - RLS: the clerk still walks past every drawer (the scan), but the policy keeps other tenants' drawers shut.
//     Every clerk's session has app.tenant_id set to its tenant; the owner's is acme.
//   - Isolation, locks and deadlocks are scripted two-clerk stories that follow PostgreSQL's rules (deadlock_timeout
//     1 s; the cancelled transaction gets "deadlock detected"). The stories commit their changes at once.
//   - This toy vault allows 6 connections (the real default max_connections is 100, a few kept for superusers);
//     the pooler's pool is the 4 app clerks.
//   - The replica replays WAL records in order after a delay (0.5 s, or 6 s with a slow network). PITR restores
//     the vault in place; for real you restore into a fresh data directory and start it with recovery settings.
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  buildGround, buildCabinet, makeDrawer, makeGhost, buildClerk, buildCounter, buildTray, makeTrayItem, buildCatalogue,
  buildPolicyScreen, buildPadlock, buildSafe, buildGate, buildClient, makeWalPage,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const COLS = 8, NSLOT = 16, PITCH = 3.2;
const CAB_Z = -6.4;                 // the cabinet (table); its drawers face +z
const AISLE_Z = -3.9;               // where clerks walk along the drawers
const HOME_Z = 2.4, COUNTER_Z = 3.8;
const CLERK_X = [-11, -7, -3.5, 3.5, 7, 11];
const CAT = { x: 0, z: -1.6, stop: -2.8 };   // the card catalogue (index) and where a clerk reads it
const REPLICA = { x: 7, z: -18.5 }, SAFE = { x: -16, z: -18.5 }, GATE = { x: 14.5, z: 7.2 };
const colX = (c) => -((COLS - 1) * PITCH) / 2 + c * PITCH;

// ---- timing and limits ----
const SPEED = 5.5;                  // a clerk's walking speed
const AUTO_EVERY = 4.5;             // background traffic: an idle clerk runs a search
const MAX_CONN = 6, BASE_CLERKS = { basic: 3, intermediate: 4, advanced: 4 };
const DEADLOCK_TIMEOUT = 1.0;
const REPL_DELAY = 0.5, REPL_SLOW = 6;

const TENANTS = { acme: 0xe53935, birch: 0x1e88e5, cedar: 0x43a047 };
const CLERK_TENANT = ['acme', 'birch', 'cedar', 'acme', 'birch', 'cedar'];
const NAMES = ['Ada', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo', 'Jade', 'Kim', 'Leo', 'Mia', 'Ned', 'Ola', 'Pia'];
const DEAD = 0x6b7280, EMPTY = 0x2a2f3a, OK = 0x2fb36d, LEAK = 0xff1744, HIDDEN = 0x9aa3ad, SEEN = 0xffd24d;
const ISO = ['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const rowColor = (r) => (r.state === 'live' ? TENANTS[r.tenant] : r.state === 'dead' ? DEAD : EMPTY);

// the Control Room's switches: [state key, toast when on, toast when off]
const SWITCHES = {
  index: ['indexOn', '📇 CREATE INDEX accounts_owner_idx ON accounts (owner): the catalogue is built.', '📇 DROP INDEX accounts_owner_idx: a search by owner must read every row again.'],
  rls: ['rls', '🛡️ ALTER TABLE accounts ENABLE ROW LEVEL SECURITY, with the policy tenant_isolation.', '⚠️ ALTER TABLE accounts DISABLE ROW LEVEL SECURITY: only the app\'s WHERE protects the tenants now.'],
  force: ['force', '💪 ALTER TABLE accounts FORCE ROW LEVEL SECURITY: the owner obeys the policy too.', 'ALTER TABLE accounts NO FORCE ROW LEVEL SECURITY: the owner skips the policy again.'],
  pooler: ['pooler', '🚧 Pooler ON: customers share the 4 app connections, one transaction at a time.', '🚧 Pooler OFF: each customer opens a connection of its own.'],
  slownet: ['slownet', '🐢 Slow network: WAL takes 6 s to reach the replica.', '🐇 Network back to normal: about half a second.'],
};

export default {
  content,
  diagrams,
  build: (ctx) => new PostgresDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the vault hall
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🔢 Every row has a key\n(unique, never NULL)', '🧾 All or nothing\n(BEGIN … COMMIT)', '🛡️ Each tenant sees\nonly their own rows'],
    labLook: [0, 1.6, -5],
    // the Try-it actions a practical runs by itself (they only add a query or a story; the switches are left to you)
    autoTry: ['insert', 'update', 'seek', 'transfer', 'abort', 'peek', 'vacuum', 'race', 'list', 'owner', 'lockwait', 'deadlock', 'rush', 'replread', 'pitrdemo'],
  },
};

class PostgresDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    // everything that never moves or hides goes into this group, merged at the end into a few meshes
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildVault();
    this.buildClerks();
    this.buildAdvanced();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged model. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  /** A label at (x, y, z) in `parent` that opens `card` when you point at it. */
  label(text, opt, [x, y, z], card, parent = this.g) {
    const l = this.ctx.makeLabel(text, opt);
    l.position.set(x, y, z);
    parent.add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  /** Puts a model at (x, 0, z) in `parent`. */
  place(obj, x, z, parent = this.g) { obj.position.set(x, 0, z); parent.add(obj); return obj; }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildVault() {
    const { g, h, ctx, G } = this;
    const s = this.static;
    s.add(buildGround(G));
    const fence = h.makeFence(60, 50, 0x8a7a5c);
    fence.position.y = G;
    s.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    // the cabinet: the table "accounts"
    const cab = buildCabinet(G);
    this.place(cab.group, 0, CAB_Z, s);
    this.cabTop = cab.top;
    ctx.addCollider(-13.4, CAB_Z - 1.0, 13.4, CAB_Z + 1.0);
    this.pick(g, 'table', 26.5, 4, 1.8, 0, G + 2, CAB_Z);
    const sign = ctx.makeTextPlane('🗄️  TABLE: accounts', { height: 1.0, fontSize: 64, bg: '#7a5a1c', pad: 24 });
    sign.position.set(0, G + 4.9, CAB_Z + 0.2);
    g.add(sign);
    s.add(h.box(sign.userData.width + 0.25, 1.2, 0.12, h.MATS.darkSteel(), 0, G + 4.9, CAB_Z + 0.1));
    ctx.addInteractable(sign, 'table');
    this.label('🎨 Tenants\n🟥 acme  🟦 birch  🟩 cedar', { scale: 0.0075, far: 30 }, [-15.6, G + 2.6, CAB_Z], 'tenant');
    // the drawers (rows), each with its card
    this.drawers = cab.slots.map((p, i) => {
      const d = makeDrawer();
      d.group.position.set(p.x, p.y, CAB_Z + p.z);
      g.add(d.group);
      ctx.addInteractable(d.group, 'pkey');
      const label = this.label('', { scale: 0.0042, fontSize: 40, pad: 10, near: 4, far: 15 }, [p.x, p.y + 0.05, CAB_Z + p.z + 0.5], 'pkey');
      return { ...d, label, base: d.group.position.clone(), open: 0, flash: 0, flashColor: OK, ghosts: [], i };
    });
    // the counter, where clerks wait, and the transaction tray on it (from Intermediate)
    this.place(buildCounter(G), 0, COUNTER_Z, s);
    ctx.addCollider(-13.2, COUNTER_Z - 0.6, 13.2, COUNTER_Z + 0.6);
    this.pick(g, 'sql', 26, 1.2, 1.2, 0, G + 0.6, COUNTER_Z);
    this.tray = buildTray();
    this.tray.position.set(0, G + 1.13, COUNTER_Z);
    g.add(this.tray);
    ctx.addInteractable(this.tray, 'transaction');
    this.trayLabel = this.label('', { scale: 0.0065, far: 22 }, [0, G + 2.4, COUNTER_Z], 'transaction');
    // the catalogue (index) faces the aisle; shown while the index exists
    this.catalogue = buildCatalogue(G);
    this.place(this.catalogue.group, CAT.x, CAT.z).rotation.y = Math.PI;
    this.pick(this.catalogue.group, 'index', 2.4, 3, 1.2, 0, G + 1.5, 0);
    this.catLabel = this.label('📇 Index: accounts_owner_idx (B-tree)', { scale: 0.0062, far: 22 }, [CAT.x, G + 3.5, CAT.z], 'index');
    this.catCollider = ctx.addCollider(CAT.x - 1.2, CAT.z - 0.6, CAT.x + 1.2, CAT.z + 0.6);
    // the guard's glass screen (row-level security)
    this.screen = buildPolicyScreen(G, 27);
    this.place(this.screen.group, 0, -4.6);
    ctx.addInteractable(this.screen.glass, 'rls');
    this.screenLabel = this.label('', { scale: 0.0068, bg: 'rgba(122,90,28,0.92)', far: 30 }, [0, G + 4.0, -4.6], 'rls');
    let seed = 60;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 21], [27, 21]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      s.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildClerks() {
    const { g, ctx, G } = this;
    const mk = (color, x, i, tenant, owner = false) => {
      const m = buildClerk(color, i, G);
      this.place(m.group, x, HOME_Z);
      ctx.addInteractable(m.group, owner ? 'rlsbypass' : 'sql');
      const label = this.label('', { scale: 0.0055, far: 24 }, [0, G + 2.75, 0], null, m.group);
      return { i, tenant, owner, group: m.group, label, home: m.group.position.clone(), path: [], busy: false, bob: 0 };
    };
    this.clerks = CLERK_X.map((x, i) => mk(TENANTS[CLERK_TENANT[i]], x, i, CLERK_TENANT[i]));
    this.ownerClerk = mk(0xf2c14e, -14.6, 6, 'acme', true);
    // padlocks (row locks): two for T1, one for T2; and the red "waits for" cable of a deadlock
    this.padlocks = [0xf2c14e, 0xf2c14e, 0x8e5cf7].map((c) => {
      const p = buildPadlock(c);
      g.add(p.group);
      ctx.addInteractable(p.group, 'locks');
      return { ...p, slot: -1 };
    });
    this.waitCable = this.h.makeCable(0xff1744, 0.05, 2);
    g.add(this.waitCable);
    ctx.addInteractable(this.waitCable, 'deadlock');
  }

  buildAdvanced() {
    const { ctx, G, h } = this;
    // shown only at Advanced: merged on its own
    const a = this.adv3d = new THREE.Group();
    this.g.add(a);
    const rep = buildCabinet(G, { pitch: 1.7, dw: 1.4, dh: 0.6, depth: 1.0, color: 0x7d6b5e });
    this.place(rep.group, REPLICA.x, REPLICA.z, a);
    this.replicaDrawers = rep.slots.map((p) => {
      const d = makeDrawer(1.4, 0.6);
      d.group.position.set(REPLICA.x + p.x, p.y, REPLICA.z + p.z);
      a.add(d.group);
      return d;
    });
    this.pick(a, 'replica', 14.5, 3, 1.4, REPLICA.x, G + 1.5, REPLICA.z);
    this.replicaLabel = this.label('', { scale: 0.0075, border: '#1e88e5', far: 40 }, [REPLICA.x, rep.top + 1.0, REPLICA.z], 'replica', a);
    // the WAL pipes: to the replica (right) and to the archive shelf (left); pages travel along the same curves
    const pipe = (from, to) => {
      const cable = h.makeCable(0xc9a13a, 0.12, 0.4);
      cable.setEnds(from, to, 2.5);
      a.add(cable);
      ctx.addInteractable(cable, 'wal');
      const mid = from.clone().lerp(to, 0.5);
      mid.y = Math.max(from.y, to.y) + 2.5;
      return new THREE.QuadraticBezierCurve3(from, mid, to);
    };
    this.replPipe = pipe(new THREE.Vector3(13.6, G + 3.0, CAB_Z), new THREE.Vector3(REPLICA.x + 7.5, rep.top - 0.4, REPLICA.z));
    this.archPipe = pipe(new THREE.Vector3(-13.6, G + 3.0, CAB_Z), new THREE.Vector3(SAFE.x + 3.4, G + 2.4, SAFE.z));
    this.label('📒 WAL → replica', { scale: 0.0065, far: 30 }, this.replPipe.getPoint(0.5).add(new THREE.Vector3(0, 0.8, 0)).toArray(), 'wal', a);
    this.label('📒 WAL → archive', { scale: 0.0065, far: 30 }, this.archPipe.getPoint(0.5).add(new THREE.Vector3(0, 0.8, 0)).toArray(), 'wal', a);
    // the backup safe with the WAL archive shelf, and the pooler's gate with its queue rope along +x
    this.place(buildSafe(G), SAFE.x, SAFE.z, a);
    this.pick(a, 'backup', 7, 3.2, 2.6, SAFE.x + 1.8, G + 1.6, SAFE.z);
    this.safeLabel = this.label('', { scale: 0.0068, far: 34 }, [SAFE.x + 1.5, G + 4.2, SAFE.z], 'backup', a);
    this.gate = buildGate(G);
    this.place(this.gate.group, GATE.x, GATE.z, a);
    this.pick(a, 'pooling', 1, 3, 3.6, GATE.x, G + 1.5, GATE.z);
    this.gateLabel = this.label('', { scale: 0.0068, far: 30 }, [GATE.x, G + 3.6, GATE.z], 'pooling', a);
    this.advColliders = [
      [REPLICA.x - 7.4, REPLICA.z - 0.8, REPLICA.x + 7.4, REPLICA.z + 0.8], [SAFE.x - 1.7, SAFE.z - 1.3, SAFE.x + 5.3, SAFE.z + 1.3],
      [GATE.x - 0.3, GATE.z - 1.9, GATE.x + 0.3, GATE.z - 1.3], [GATE.x - 0.3, GATE.z + 1.3, GATE.x + 0.3, GATE.z + 1.9],
    ].map((b) => ctx.addCollider(...b));
    h.bake(a);
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the vault to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Fills the cabinet with its first ten rows and puts every setting back to its starting value for the level. */
  reset() {
    for (const x of [...(this.flyers ?? []), ...(this.dying ?? []), ...(this.pages ?? [])]) this.g.remove(x.mesh);
    for (const cl of this.clients ?? []) this.g.remove(cl.group);
    for (const d of this.drawers) { for (const m of d.ghosts) { this.g.remove(m); this.ctx.removeInteractable(m); } d.ghosts = []; d.open = 0; d.flash = 0; }
    if (this.tx) for (const m of this.tx.items) this.g.remove(m);
    Object.assign(this, { flyers: [], dying: [], pages: [], clients: [], events: [], tx: null, wal: [], lsn: 0, lastArrive: 0 });
    this.rows = Array.from({ length: NSLOT }, (_, s) => (s < 10
      ? { s, id: s + 1, tenant: Object.keys(TENANTS)[s % 3], owner: NAMES[s], balance: ((s * 37) % 25 + 5) * 10, state: 'live', ghosts: 0 }
      : { s, id: 0, tenant: '', owner: '', balance: 0, state: 'empty', ghosts: 0 }));
    this.replica = this.rows.map((r) => ({ ...r }));
    Object.assign(this, {
      nextId: 11, speed: 1, indexOn: this.mid, rls: this.adv, force: false, iso: 0, pooler: false, slownet: false,
      backup: null, oopsAt: null, demo: false, autoT: 0, refusedWarned: false, lastSearch: null,
    });
    this.clerks.forEach((c, i) => this.connect(c, i < BASE_CLERKS[this.level]));
    this.connect(this.ownerClerk, this.adv);
    for (const p of this.padlocks) this.lock(p, -1);
    this.waitCable.visible = false;
    this.stats = {
      inserted: 0, updated: 0, deleted: 0, seqScans: 0, indexScans: 0, lastSeq: 0, lastIdx: 0, indexOn: this.indexOn,
      commits: 0, rollbacks: 0, mvccReads: 0, vacuumed: 0, nonRepeatable: 0, serializationFailures: 0, retries: 0,
      leaked: 0, filtered: 0, rlsOn: this.rls, ownerBypass: 0, forcedFiltered: 0, lockWaits: 0, deadlocks: 0,
      refused: 0, pooled: 0, staleReads: 0, freshReads: 0, backups: 0, restored: 0,
    };
    this.rows.forEach((_, s) => { this.refreshDrawer(s); this.refreshReplica(s); });
    this.trayLabel.setText('🧾 Transaction tray');
    this.refreshScene();
  }

  /** Shows what the level and the switches need. */
  refreshScene() {
    const mid = this.mid, adv = this.adv, guard = mid && this.rls;
    this.catalogue.group.visible = this.catLabel.visible = this.indexOn;
    this.catCollider.off = !this.indexOn;
    this.tray.visible = this.trayLabel.visible = mid;
    this.screen.group.visible = this.screenLabel.visible = guard;
    this.screenLabel.setText(`🛡️ RLS ON · policy tenant_isolation${this.force ? '\n💪 FORCE: the owner obeys too' : ''}`);
    this.adv3d.visible = adv;
    for (const c of this.advColliders) c.off = !adv;
    this.gate.armMat.color.setHex(this.pooler ? OK : HIDDEN);
    this.gate.armMat.emissive.setHex(this.pooler ? OK : 0x000000);
    this.gateLabel.setText(this.pooler ? '🚧 Pooler ON · pool of 4' : `🚧 Pooler OFF · max ${MAX_CONN} connections`);
    this.safeLabel.setText(this.backup ? `🧰 Base backup at t=${this.backup.t.toFixed(0)} s\n📒 WAL archive: ${this.wal.length - this.backup.wal} records since` : '🧰 Safe: no base backup yet');
    if (this.stats) Object.assign(this.stats, { indexOn: this.indexOn, rlsOn: this.rls });
  }

  connect(c, on) {
    Object.assign(c, { connected: on, path: [], busy: false, script: false, held: false, done: null });
    c.group.visible = on;
    c.group.position.copy(c.home);
    c.group.rotation.y = 0;
    this.status(c, '');
  }

  status(c, s) {
    const who = c.owner ? '👑 owner · app.tenant_id=acme' : `C${c.i + 1} · ${c.tenant}`;
    c.label.setText(s ? `${who}\n${s}` : who);
  }

  // =====================================================================
  // rows, drawers and the WAL
  // =====================================================================
  live(tenant) { return this.rows.filter((r) => r.state === 'live' && (!tenant || r.tenant === tenant)); }
  aisle(s, dx = 0) { return { x: colX(s % COLS) + dx, z: AISLE_Z }; }

  refreshDrawer(s) {
    const r = this.rows[s], d = this.drawers[s];
    d.frontMat.color.setHex(rowColor(r));
    d.label.setText(r.state === 'live' ? `#${r.id} ${r.owner}\n${r.balance}` : r.state === 'dead' ? `#${r.id} ✝ dead` : 'free');
    // dead versions (from Intermediate): grey ghosts on top of the cabinet, up to four per row
    const want = this.mid ? Math.min(4, r.ghosts) : 0;
    while (d.ghosts.length < want) {
      const m = makeGhost();
      m.position.set(colX(s % COLS) + (s >= COLS ? 0.55 : -0.55), this.cabTop + 0.2 + d.ghosts.length * 0.4, CAB_Z);
      this.g.add(m);
      this.ctx.addInteractable(m, 'vacuum');
      d.ghosts.push(m);
    }
    while (d.ghosts.length > want) { const m = d.ghosts.pop(); this.ctx.removeInteractable(m); this.dying.push({ mesh: m, t: 0, up: true }); }
  }

  refreshReplica(s) { this.replicaDrawers[s].frontMat.color.setHex(rowColor(this.replica[s])); }

  openDrawer(s, color = OK) { Object.assign(this.drawers[s], { open: 1, flash: 1, flashColor: color }); }

  /** Changes a row and writes the change to the WAL (which the replica and the archive receive). */
  setRow(s, patch) {
    Object.assign(this.rows[s], patch);
    this.refreshDrawer(s);
    const { ghosts, ...row } = this.rows[s];
    // WAL is replayed in order, so a record never arrives before the one written before it
    const arrive = this.lastArrive = Math.max(this.time + (this.slownet ? REPL_SLOW : REPL_DELAY), this.lastArrive);
    this.wal.push({ lsn: ++this.lsn, t: this.time, s, row, arrive, applied: false });
    if (!this.adv) return;
    for (const [curve, t1] of [[this.replPipe, arrive], [this.archPipe, this.time + 1.2]]) {
      const mesh = makeWalPage();
      this.g.add(mesh);
      this.pages.push({ mesh, curve, t0: this.time, t1 });
    }
  }

  /** An UPDATE writes a new version; the old one is dead (shown from Intermediate). */
  update1(s, delta) { const r = this.rows[s]; this.setRow(s, { balance: r.balance + delta, ghosts: r.ghosts + 1 }); }

  // =====================================================================
  // clerks walking (and customers too)
  // =====================================================================
  /** Sends a walker along `stops` ({ x, z, pause, at }); a clerk goes by the aisle and, by default, back home. */
  go(w, stops, { home = true, done = null } = {}) {
    const clerk = !!w.home, last = stops[stops.length - 1];
    w.path = [...(clerk && w.group.position.z > AISLE_Z + 0.5 ? [{ x: w.group.position.x, z: AISLE_Z }] : []), ...stops];
    if (home && clerk) w.path.push({ x: last ? last.x : w.group.position.x, z: AISLE_Z }, { x: w.home.x, z: AISLE_Z }, { x: w.home.x, z: w.home.z });
    w.busy = true;
    w.done = done;
  }

  step(w, dt) {
    const p = w.path[0], pos = w.group.position;
    if (!p) {
      if (w.busy) { w.busy = false; const f = w.done; w.done = null; f?.(); }
      if (w.home && pos.distanceTo(w.home) < 0.01) w.group.rotation.y = 0;
      pos.y = 0;
      return;
    }
    if (p.arrived) {
      p.pause = (p.pause ?? 0) - dt;
      if (p.pause <= 0) w.path.shift();
      return;
    }
    const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz), v = SPEED * dt;
    if (d <= v) {
      pos.x = p.x; pos.z = p.z; p.arrived = true;
      if (w.home && p.z === AISLE_Z) w.group.rotation.y = 0;   // face the drawers
      p.at?.();
      return;
    }
    pos.x += (dx / d) * v; pos.z += (dz / d) * v;
    w.group.rotation.y = Math.atan2(-dx, -dz);
    w.bob += dt * 12;
    pos.y = Math.abs(Math.sin(w.bob)) * 0.07;
  }

  /** An idle app clerk (of `tenant`, if given), or one called away from what it was doing. */
  pickClerk(tenant) {
    const ok = (c) => c.connected && !c.script && !c.held && c.i < 4 && (!tenant || c.tenant === tenant);
    const free = this.clerks.filter((c) => ok(c) && !c.busy);
    if (free.length) return pick(free);
    const c = this.clerks.find(ok) ?? this.clerks[0];
    Object.assign(c, { path: [], busy: false, done: null });
    return c;
  }

  later(dt, fn) { this.events.push({ t: this.time + dt, fn }); }

  // =====================================================================
  // the queries
  // =====================================================================
  /** SELECT * FROM accounts WHERE owner = '…': a seq scan past every drawer, or the catalogue and one drawer. */
  seek(c = this.pickClerk(), { quiet = false, then = null } = {}) {
    const rows = this.live(c.tenant).length ? this.live(c.tenant) : this.live();
    if (!rows.length) return;
    const target = pick(rows), idx = this.indexOn;
    let t0 = 0;
    const finish = (n) => {
      const secs = this.time - t0;
      this.stats[idx ? 'indexScans' : 'seqScans']++;
      this.stats[idx ? 'lastIdx' : 'lastSeq'] = secs;
      this.lastSearch = { owner: target.owner, idx, n, secs };
      this.status(c, `${idx ? '📇 Index Scan' : '🚶 Seq Scan'}: ${n} row${n > 1 ? 's' : ''} read · ${secs.toFixed(1)} s`);
      if (!quiet) this.ctx.toast(idx ? `📇 Index Scan using accounts_owner_idx: the catalogue, then 1 row, in ${secs.toFixed(1)} s.` : `🚶 Seq Scan on accounts: read all ${n} rows to find ${target.owner}, in ${secs.toFixed(1)} s.`, 'good');
    };
    this.status(c, `🔎 WHERE owner = '${target.owner}'`);
    const stops = idx
      ? [{ x: CAT.x, z: CAT.stop, pause: 0.35, at: () => { t0 = this.time; this.catFlash = 1; } },
        { ...this.aisle(target.s), pause: 0.5, at: () => { this.openDrawer(target.s); finish(1); } }]
      : Array.from({ length: COLS }, (_, col) => ({
        x: colX(col), z: AISLE_Z, pause: 0.25,
        at: () => {
          if (col === 0) t0 = this.time;
          for (const s of [col, col + COLS]) if (this.rows[s].state !== 'empty') this.openDrawer(s, s === target.s ? OK : SEEN);
          if (col === COLS - 1) finish(NSLOT);
        },
      }));
    this.go(c, stops, { done: then });
  }

  insert(c = this.pickClerk()) {
    const free = this.rows.find((r) => r.state === 'empty');
    if (!free) { this.ctx.toast(this.mid ? '🗄️ No free bay: dead rows still hold their space. VACUUM makes it reusable. (Real PostgreSQL would grow the table instead.)' : '🗄️ This cabinet is full. Delete a row first.', 'warn'); return; }
    const id = this.nextId++;
    this.status(c, `➕ INSERT id ${id}`);
    this.go(c, [{ ...this.aisle(free.s), pause: 0.5, at: () => {
      // another clerk may have filed into this bay first: take the other bay in the same column, if it is free
      const bay = [free, this.rows[(free.s + COLS) % NSLOT]].find((r) => r.state === 'empty');
      if (!bay) { this.ctx.toast(`Bay taken meanwhile: INSERT id ${id} found no room here. Try again.`, 'warn'); return; }
      this.setRow(bay.s, { id, tenant: c.tenant, owner: NAMES[(id - 1) % NAMES.length], balance: 100, state: 'live', ghosts: 0 });
      this.openDrawer(bay.s);
      this.stats.inserted++;
    } }]);
  }

  /** UPDATE or DELETE one of the clerk's tenant's rows, found by its primary key. */
  change(kind, c = this.pickClerk()) {
    const rows = this.live(c.tenant);
    if (kind === 'delete' && rows.length < 2) { this.ctx.toast(`Tenant ${c.tenant} has only one row left; keep it.`, 'warn'); return; }
    const r = pick(rows.length ? rows : this.live());
    if (!r) return;
    this.status(c, `${kind === 'update' ? '✏️ UPDATE' : '🗑️ DELETE'} … WHERE id = ${r.id}`);
    this.go(c, [{ ...this.aisle(r.s), pause: 0.5, at: () => {
      if (r.state !== 'live') return;
      if (kind === 'update') { this.update1(r.s, 25); this.stats.updated++; this.openDrawer(r.s, SEEN); return; }
      // from Intermediate the row stays as a dead version until VACUUM; Basic frees the space at once
      this.setRow(r.s, this.mid ? { state: 'dead' } : { state: 'empty', ghosts: 0 });
      this.stats.deleted++;
      this.openDrawer(r.s, LEAK);
    } }]);
  }

  // ---- transactions on the tray ----
  begin(kind = 'manual') {
    if (this.tx) { this.ctx.toast('🧾 A transaction is already on the tray: COMMIT or ROLLBACK it first.', 'warn'); return null; }
    const tenant = this.live('acme').length >= 2 ? 'acme' : Object.keys(TENANTS).find((t) => this.live(t).length >= 2);
    if (!tenant) return null;
    const [a, b] = shuffle(this.live(tenant));
    const amount = kind === 'abort' ? a.balance + 500 : 10;
    const items = [[a, -amount, -0.6], [b, amount, 0.6]].map(([r, d, x]) => {
      const m = makeTrayItem(TENANTS[r.tenant]);
      m.position.set(x, this.G + 1.38, COUNTER_Z);
      const tag = this.ctx.makeLabel(`#${r.id} ${d > 0 ? '+' : '−'}${Math.abs(d)}`, { scale: 0.0045, fontSize: 40, pad: 8, far: 14 });
      tag.position.y = 0.45;
      m.add(tag);
      this.g.add(m);
      return m;
    });
    this.tx = { a, b, amount, items, bad: kind === 'abort' };
    this.status(this.clerks[0], '🧾 BEGIN … (on the tray)');
    this.trayLabel.setText(`🧾 BEGIN · UPDATE #${a.id} −${amount} · UPDATE #${b.id} +${amount}`);
    return this.tx;
  }

  commit() {
    const tx = this.tx;
    if (!tx) { this.ctx.toast('No transaction is open. Press BEGIN first.', 'warn'); return; }
    if (tx.bad || tx.a.state !== 'live' || tx.b.state !== 'live') {
      if (tx.bad) this.ctx.toast(`💥 ERROR: new row for relation "accounts" violates check constraint "accounts_balance_check" (#${tx.a.id} would go below 0). The transaction is aborted: it can only roll back.`, 'bad');
      this.rollback(true);
      return;
    }
    this.update1(tx.a.s, -tx.amount);
    this.update1(tx.b.s, tx.amount);
    tx.items.forEach((m, k) => {
      const r = k ? tx.b : tx.a;
      this.flyers.push({ mesh: m, from: m.position.clone(), to: this.drawers[r.s].base.clone().add(new THREE.Vector3(0, 0, 0.6)), t: 0 });
      this.openDrawer(r.s, OK);
    });
    this.endTx('✅ COMMIT', 'commits');
    this.ctx.toast(`✅ COMMIT: #${tx.a.id} −${tx.amount} and #${tx.b.id} +${tx.amount} were filed together.${this.mid ? ' Their old versions are dead now (grey ghosts).' : ''}`, 'good');
  }

  rollback(failed = false) {
    const tx = this.tx;
    if (!tx) { this.ctx.toast('No transaction is open.', 'warn'); return; }
    for (const m of tx.items) this.dying.push({ mesh: m, t: 0 });
    // the versions the transaction wrote are dead now (VACUUM cleans them); the rows keep their committed values
    for (const r of [tx.a, tx.b]) { r.ghosts++; this.refreshDrawer(r.s); }
    this.endTx('↩️ ROLLBACK', 'rollbacks');
    this.ctx.toast(failed ? '↩️ ROLLBACK: nothing from the tray was filed, not even the change that was fine.' : '↩️ ROLLBACK: both changes were thrown away. No drawer changed.', 'warn');
  }

  endTx(text, stat) {
    this.tx = null;
    this.stats[stat]++;
    this.status(this.clerks[0], text);
    this.trayLabel.setText('🧾 Transaction tray');
  }

  /** MVCC: while a transfer is on the tray, another clerk reads the same row, and does not wait. */
  peek() {
    const opened = !this.tx && this.begin('transfer');
    const tx = this.tx;
    if (!tx) return;
    const reader = this.clerks.find((c) => c.connected && c.i !== 0 && c.tenant === tx.a.tenant && !c.script && !c.held) ?? this.pickClerk();
    this.status(reader, `👀 SELECT balance … WHERE id = ${tx.a.id}`);
    this.go(reader, [{ ...this.aisle(tx.a.s), pause: 0.8, at: () => {
      this.openDrawer(tx.a.s, OK);
      if (this.tx !== tx) { this.ctx.toast('The transaction had already finished before the reader got there. Try again.', 'warn'); return; }
      this.stats.mvccReads++;
      this.ctx.toast(`👀 The reader saw ${tx.a.balance}, the committed version, not the ${tx.a.balance - tx.amount} still on the tray, and it did not wait. (MVCC)`, 'good');
      if (opened) this.later(1.2, () => { if (this.tx === tx) this.commit(); });
    } }]);
  }

  vacuum() {
    let n = 0;
    for (const r of this.rows) {
      n += r.ghosts;
      r.ghosts = 0;
      // a deleted row's space becomes free (VACUUM is WAL-logged too, so the replica follows)
      if (r.state === 'dead') { n++; this.setRow(r.s, { state: 'empty', id: 0, owner: '', tenant: '', balance: 0 }); }
      else this.refreshDrawer(r.s);
    }
    this.stats.vacuumed += n;
    this.ctx.toast(n ? `🧹 VACUUM removed ${n} dead row version${n > 1 ? 's' : ''}: their space can be reused (the file does not shrink).` : '🧹 Nothing to clean: update or delete some rows first.', n ? 'good' : 'warn');
  }

  // ---- scripted two-clerk stories (isolation, locks, deadlock): T1 is clerk C1, T2 is clerk C4, both acme ----
  story() {
    if (this.demo) { this.ctx.toast('⏳ Wait for the current story to finish.', 'warn'); return null; }
    const rows = this.live('acme');
    if (rows.length < 2) { this.ctx.toast('acme needs two rows for this. Insert one.', 'warn'); return null; }
    this.demo = true;
    const [t1, t2] = [this.clerks[0], this.clerks[3]];
    for (const c of [t1, t2]) Object.assign(c, { script: true, path: [], busy: false, done: null });
    return { t1, t2, rows: shuffle(rows) };
  }

  /** Sends both story clerks to their spots; `fn` runs once both are there. */
  meet(t1, at1, t2, at2, fn) {
    let n = 0;
    const there = () => { if (++n === 2) fn(); };
    this.go(t1, [{ ...at1, at: there }], { home: false });
    this.go(t2, [{ ...at2, at: there }], { home: false });
  }

  endStory(...cs) {
    for (const c of cs) { c.script = false; this.go(c, []); }
    for (const p of this.padlocks) this.lock(p, -1);
    this.waitCable.visible = false;
    this.demo = false;
  }

  race() {
    const st = this.story();
    if (!st) return;
    const { t1, t2, rows: [r] } = st, lvl = ISO[this.iso], rc = this.iso === 0;
    this.status(t1, `T1 · BEGIN ISOLATION LEVEL ${lvl}`);
    this.meet(t1, this.aisle(r.s, -0.8), t2, this.aisle(r.s, 0.8), () => {
      const first = r.balance;
      this.openDrawer(r.s);
      this.status(t1, `T1 · read #${r.id} → ${first}`);
      this.later(2, () => { this.update1(r.s, 50); this.openDrawer(r.s, SEEN); this.status(t2, `T2 · +50 → ${r.balance} · COMMIT`); });
      this.later(4, () => {
        this.openDrawer(r.s);
        if (rc) { this.stats.nonRepeatable++; this.status(t1, `T1 · read again → ${r.balance} (changed!)`); this.ctx.toast(`📸 READ COMMITTED: T1 read #${r.id} twice and got ${first}, then ${r.balance}: each statement sees the latest committed data.`, 'warn'); }
        else { this.status(t1, `T1 · read again → ${first} (snapshot)`); this.ctx.toast(`📸 ${lvl}: T1 still sees ${first}. Its snapshot was taken at its first read.`, 'good'); }
      });
      this.later(6, () => {
        if (rc) {
          this.update1(r.s, -10);
          this.openDrawer(r.s, OK);
          this.status(t1, `T1 · −10 → ${r.balance} · COMMIT`);
          this.ctx.toast(`✅ READ COMMITTED: T1's UPDATE worked on the latest version (${r.balance + 10} − 10), so T2's change was kept.`, 'good');
          this.later(1.5, () => this.endStory(t1, t2));
          return;
        }
        this.stats.serializationFailures++;
        this.openDrawer(r.s, LEAK);
        this.status(t1, 'T1 · ERROR · ROLLBACK');
        this.ctx.toast('💥 ERROR: could not serialize access due to concurrent update. T1 rolls back, and the app runs it again.', 'bad');
        this.later(2, () => {
          this.update1(r.s, -10);
          this.openDrawer(r.s, OK);
          this.stats.retries++;
          this.status(t1, `T1 (retry) · read ${r.balance + 10} · −10 → ${r.balance} · COMMIT`);
          this.ctx.toast('🔁 The retry took a new snapshot, saw T2\'s change, and committed.', 'good');
          this.later(1.5, () => this.endStory(t1, t2));
        });
      });
    });
  }

  lock(p, s) {
    p.slot = s;
    p.group.visible = s >= 0;
    if (s >= 0) p.group.position.copy(this.drawers[s].base).add(new THREE.Vector3(p === this.padlocks[1] ? -0.95 : 0.95, 0.15, 0.55));
  }

  lockwait() {
    const st = this.story();
    if (!st) return;
    const { t1, t2, rows: [r] } = st;
    this.status(t1, `T1 · BEGIN · UPDATE #${r.id}`);
    this.go(t1, [{ ...this.aisle(r.s, -0.8), at: () => {
      this.lock(this.padlocks[0], r.s);
      this.openDrawer(r.s, SEEN);
      this.status(t1, `T1 · 🔒 #${r.id} locked (not committed yet)`);
      this.status(t2, `T2 · BEGIN · UPDATE #${r.id}`);
      this.go(t2, [{ ...this.aisle(r.s, 0.8), at: () => {
        this.stats.lockWaits++;
        this.status(t2, `T2 · ⏳ waits for T1's lock on #${r.id}`);
        this.ctx.toast(`🔒 T2 wants to change #${r.id} too, and waits: T1 holds its row lock until it commits.`, 'warn');
        this.later(3, () => {
          this.update1(r.s, -10);
          this.lock(this.padlocks[0], -1);
          this.lock(this.padlocks[2], r.s);
          this.status(t1, 'T1 · COMMIT · lock released');
          this.status(t2, `T2 · 🔒 got #${r.id}`);
          this.later(1.5, () => {
            this.update1(r.s, 10);
            this.openDrawer(r.s, OK);
            this.status(t2, 'T2 · COMMIT');
            this.ctx.toast('✅ T1 committed, its lock went, and T2 carried on with the new version.', 'good');
            this.endStory(t1, t2);
          });
        });
      } }], { home: false });
    } }], { home: false });
  }

  deadlock() {
    const st = this.story();
    if (!st) return;
    const { t1, t2, rows: [r1, r2] } = st;
    this.status(t1, `T1 · BEGIN · UPDATE #${r1.id}`);
    this.status(t2, `T2 · BEGIN · UPDATE #${r2.id}`);
    this.meet(t1, this.aisle(r1.s, -0.6), t2, this.aisle(r2.s, 0.6), () => {
      this.lock(this.padlocks[0], r1.s);
      this.lock(this.padlocks[2], r2.s);
      this.status(t1, `T1 · 🔒#${r1.id} · now UPDATE #${r2.id}…`);
      this.status(t2, `T2 · 🔒#${r2.id} · now UPDATE #${r1.id}…`);
      // each walks to the row the other has locked: a circle of waits
      this.meet(t1, this.aisle(r2.s, -0.6), t2, this.aisle(r1.s, 0.6), () => {
        this.waitCable.visible = true;
        this.status(t1, `T1 · ⏳ waits for T2 (#${r2.id})`);
        this.status(t2, `T2 · ⏳ waits for T1 (#${r1.id})`);
        this.ctx.toast('🔁 T1 waits for T2 and T2 waits for T1: neither can ever go on.', 'warn');
        this.later(DEADLOCK_TIMEOUT, () => {
          this.stats.deadlocks++;
          this.waitCable.visible = false;
          this.lock(this.padlocks[2], -1);
          this.lock(this.padlocks[1], r2.s);
          t2.script = false;
          this.go(t2, []);
          this.status(t2, 'T2 · ERROR: deadlock detected · retry');
          this.status(t1, `T1 · 🔒 got #${r2.id}`);
          this.ctx.toast('💥 After deadlock_timeout (1 s) PostgreSQL found the circle and cancelled T2: "ERROR: deadlock detected". T1 carries on.', 'bad');
          this.later(2, () => {
            this.update1(r1.s, -10);
            this.update1(r2.s, 10);
            this.status(t1, 'T1 · COMMIT');
            this.endStory(t1, t2);
          });
        });
      });
    });
  }

  // ---- row-level security ----
  rlsApplies(c) { return this.mid && this.rls && !(c.owner && !this.force); }

  /** SELECT * FROM accounts with no WHERE: the clerk passes every drawer; RLS decides which ones open. */
  list(c = this.pickClerk('acme')) {
    if (c.script) return;
    Object.assign(c, { script: true, path: [] });
    const applies = this.rlsApplies(c);
    let own = 0, other = 0, hidden = 0;
    this.status(c, `📋 SELECT * FROM accounts${applies ? ' · 🛡️ policy applies' : ''}`);
    const stops = Array.from({ length: COLS }, (_, col) => ({
      x: colX(col), z: AISLE_Z, pause: 0.3,
      at: () => {
        for (const s of [col, col + COLS]) {
          const r = this.rows[s];
          if (r.state !== 'live') continue;
          if (applies && r.tenant !== c.tenant) { hidden++; Object.assign(this.drawers[s], { flash: 1, flashColor: HIDDEN }); continue; }
          if (r.tenant === c.tenant) own++; else other++;
          this.openDrawer(s, r.tenant === c.tenant ? OK : LEAK);
        }
        if (col === COLS - 1) this.listDone(c, applies, own, other, hidden);
      },
    }));
    this.go(c, stops, { done: () => { c.script = false; } });
  }

  listDone(c, applies, own, other, hidden) {
    const who = c.owner ? 'The owner' : `Clerk C${c.i + 1} (${c.tenant})`;
    this.status(c, `📋 ${own + other} rows: ${own} own${other ? ` · ${other} other tenants'!` : ''}${hidden ? ` · ${hidden} hidden` : ''}`);
    if (c.owner && this.rls && !this.force) {
      this.stats.ownerBypass++;
      this.ctx.toast(`👑 RLS is on, but the table's owner skips it: it saw all ${own + other} rows. FORCE ROW LEVEL SECURITY would stop that.`, 'warn');
    } else if (c.owner && this.rls) {
      this.stats.forcedFiltered++;
      this.ctx.toast(`💪 FORCE is on: even the owner only saw acme's ${own} rows (${hidden} hidden). Superusers and BYPASSRLS roles would still see all.`, 'good');
    } else if (other) {
      this.stats.leaked += other;
      this.ctx.toast(`🚨 Leak! ${who} forgot WHERE tenant_id and saw ${other} rows of other tenants. Nothing in the database stopped it.`, 'bad');
    } else if (applies) {
      this.stats.filtered += hidden;
      this.ctx.toast(`🛡️ ${who} asked for every row, but the policy only let its own ${own} through (${hidden} hidden).`, 'good');
    }
  }

  // ---- connections and the pooler ----
  rush() {
    if (this.clients.some((k) => k.state !== 'gone')) { this.ctx.toast('⏳ The last rush is still being served.', 'warn'); return; }
    this.clients = [];
    this.refusedWarned = false;
    for (let k = 0; k < 10; k++) {
      const group = this.place(buildClient(k, this.G), GATE.x + 2 + k, GATE.z + (k % 2 ? 0.35 : -0.35));
      group.rotation.y = Math.PI / 2;
      this.clients.push({ group, path: [], busy: false, bob: 0, state: 'queue', k, at: this.time + k * 0.5 });
    }
    this.ctx.toast(this.pooler ? '🏃 10 customers queue at the pooler. It lends each a free connection for one transaction.' : `🏃 10 customers each open their own connection. This vault allows ${MAX_CONN}.`);
  }

  /** Serves the queue: through the pooler, onto the 4 app clerks; without it, each customer needs a new connection. */
  serveClients() {
    for (const cl of this.clients) {
      if (cl.state !== 'queue' || this.time < cl.at) continue;
      let clerk = null;
      if (this.pooler) {
        if (this.clients.some((o) => o.state === 'walk')) break;   // one through the gate at a time
        clerk = this.clerks.find((c) => c.connected && !c.busy && !c.script && !c.held && c.i < 4);
        if (!clerk) break;
      } else {
        const used = this.clerks.filter((c) => c.connected).length + (this.adv ? 1 : 0);
        clerk = used < MAX_CONN ? this.clerks.find((c) => !c.connected && c.i >= 4) : null;
        if (!clerk) {
          cl.state = 'gone';
          this.stats.refused++;
          this.dying.push({ mesh: cl.group, t: 0, red: true });
          if (!this.refusedWarned) { this.refusedWarned = true; this.ctx.toast('⛔ FATAL: sorry, too many clients already. Every connection slot is taken.', 'bad'); }
          continue;
        }
        this.connect(clerk, true);
      }
      cl.state = 'walk';
      clerk.held = true;   // kept for this customer
      this.gateOpen = 1;
      this.go(cl, [{ x: GATE.x - 1, z: GATE.z }, { x: clerk.home.x, z: COUNTER_Z + 1.1, at: () => {
        cl.state = 'served';
        clerk.held = false;
        this.seek(clerk, { quiet: true, then: () => {
          cl.state = 'gone';
          this.dying.push({ mesh: cl.group, t: 0 });
          if (this.pooler) this.stats.pooled++;
          else this.connect(clerk, false);   // the customer leaves and its connection closes
        } });
      } }], { home: false });
    }
  }

  // ---- the replica, backups and point-in-time recovery ----
  replread() {
    const r = pick(this.live());
    if (!r) return;
    this.update1(r.s, 25);
    this.openDrawer(r.s, SEEN);
    this.stats.updated++;
    this.later(0.9, () => {
      const rep = this.replica[r.s];
      if (rep.balance !== r.balance || rep.state !== r.state) { this.stats.staleReads++; this.ctx.toast(`🪞 Stale read: the replica still says #${r.id} = ${rep.balance}; the primary has ${r.balance}. That WAL has not been replayed there yet.`, 'warn'); }
      else { this.stats.freshReads++; this.ctx.toast(`🪞 The replica already had #${r.id} = ${r.balance}: its lag was shorter than the wait. Try with the slow network.`, 'good'); }
    });
  }

  takeBackup() {
    this.backup = { t: this.time, rows: this.rows.map((r) => ({ ...r, ghosts: 0 })), wal: this.wal.length, nextId: this.nextId };
    this.stats.backups++;
    this.ctx.toast('📸 pg_basebackup: a copy of the whole vault is in the safe. From now on every WAL file goes to the archive shelf too.', 'good');
  }

  oops() {
    for (const r of this.live('birch')) this.setRow(r.s, { state: this.mid ? 'dead' : 'empty' });
    this.oopsAt = this.time;
    this.ctx.toast('💥 Someone ran DELETE FROM accounts WHERE tenant_id = \'birch\', meaning to delete one row. Every birch row is gone.', 'bad');
  }

  restore() {
    if (!this.backup || this.oopsAt === null || this.backup.t > this.oopsAt) { this.ctx.toast('🧰 You need a base backup taken before the mistake, then the mistake. Take a backup first.', 'warn'); return; }
    if (this.tx) { for (const m of this.tx.items) this.g.remove(m); this.tx = null; }
    this.rows = this.backup.rows.map((r) => ({ ...r }));
    // replay every archived WAL record after the backup and strictly before the bad DELETE
    const recs = this.wal.slice(this.backup.wal).filter((w) => w.t < this.oopsAt);
    for (const w of recs) Object.assign(this.rows[w.s], w.row);
    this.nextId = Math.max(this.backup.nextId, ...this.rows.map((r) => r.id + 1));
    // the replica is rebuilt from the restored primary
    this.replica = this.rows.map((r) => ({ ...r }));
    for (const w of this.wal) w.applied = true;
    this.rows.forEach((_, s) => { this.refreshDrawer(s); this.refreshReplica(s); this.openDrawer(s, OK); });
    this.oopsAt = null;
    this.stats.restored++;
    this.ctx.toast(`🧰 Restored the base backup and replayed ${recs.length} archived WAL record${recs.length === 1 ? '' : 's'} up to just before the DELETE. The birch rows are back.`, 'good');
  }

  pitrdemo() {
    if (this.demo) { this.ctx.toast('⏳ Wait for the current story to finish.', 'warn'); return; }
    this.demo = true;
    this.takeBackup();
    this.later(2, () => { for (const r of this.live().slice(0, 2)) { this.update1(r.s, 25); this.openDrawer(r.s, SEEN); } this.ctx.toast('✏️ Two more updates after the backup: their WAL goes to the archive.'); });
    this.later(4.5, () => this.oops());
    this.later(8, () => { this.restore(); this.demo = false; });
  }

  // =====================================================================
  // the frame loop
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      for (const e of this.events.filter((x) => this.time >= x.t)) { this.events.splice(this.events.indexOf(e), 1); e.fn(); }
      for (const c of [...this.clerks, this.ownerClerk]) if (c.connected) this.step(c, dt);
      for (const cl of this.clients) if (cl.state === 'walk') this.step(cl, dt);
      if (this.adv) this.serveClients();
      // background traffic: an idle clerk looks someone up (not while customers are queuing)
      this.autoT += dt;
      if (this.autoT >= AUTO_EVERY && !this.clients.some((k) => k.state === 'queue')) {
        this.autoT = 0;
        const free = this.clerks.filter((c) => c.connected && !c.busy && !c.script && !c.held && c.i < 4);
        if (free.length) this.seek(pick(free), { quiet: true });
      }
      // the replica replays WAL records in order once they arrive
      for (const w of this.wal) {
        if (w.applied) continue;
        if (this.time < w.arrive) break;
        w.applied = true;
        Object.assign(this.replica[w.s], w.row);
        this.refreshReplica(w.s);
      }
    }
    this.animate(dt, dtReal);
  }

  replLag() { const w = this.wal.find((x) => !x.applied); return w ? this.time - w.t : 0; }

  animate(dt, dtReal) {
    const t = this.clock;
    for (const d of this.drawers) {
      d.open = Math.max(0, d.open - dtReal * 0.9);
      d.flash = Math.max(0, d.flash - dtReal * 0.8);
      d.group.position.z = d.base.z + Math.min(1, d.open * 1.6) * 0.6;
      d.frontMat.emissive.setHex(d.flashColor);
      d.frontMat.emissiveIntensity = d.flash * 0.9;
    }
    this.catFlash = Math.max(0, (this.catFlash ?? 0) - dtReal * 1.2);
    this.catalogue.nodeMat.emissiveIntensity = 0.4 + this.catFlash * 2;
    if (this.screen.group.visible) this.screen.glassMat.emissiveIntensity = 0.2 + Math.sin(t * 2) * 0.08 + (this.force ? 0.15 : 0);
    if (this.waitCable.visible) {
      const [a, b] = [this.clerks[0], this.clerks[3]].map((c) => c.group.position.clone().add(new THREE.Vector3(0, this.G + 2.1, 0)));
      this.waitCable.setEnds(a, b, 1.2);
      this.waitCable.material.emissiveIntensity = Math.sin(t * 8) > 0 ? 2.5 : 0.6;
    }
    for (const p of this.padlocks) if (p.group.visible) p.group.rotation.z = Math.sin(t * 3 + p.slot) * 0.12;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / 0.8);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 2;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); }
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t += dtReal / 0.8;
      d.mesh.position.y += (d.up ? 1.5 : -1.2) * dtReal;
      d.mesh.scale.setScalar(Math.max(0.01, 1 - d.t * 0.9));
      if (d.red) d.mesh.rotation.z = d.t * 1.2;
      if (d.t >= 1) { this.g.remove(d.mesh); this.dying.splice(i, 1); }
    }
    for (let i = this.pages.length - 1; i >= 0; i--) {
      const p = this.pages[i];
      const k = Math.min(1, (this.time - p.t0) / Math.max(0.05, p.t1 - p.t0));
      p.mesh.position.copy(p.curve.getPoint(k));
      p.mesh.rotation.y = t * 3;
      if (k >= 1) { this.g.remove(p.mesh); this.pages.splice(i, 1); }
    }
    if (this.adv) {
      this.gateOpen = Math.max(0, (this.gateOpen ?? 0) - dtReal * 1.5);
      this.gate.arm.rotation.y = (this.pooler ? Math.min(1, this.gateOpen * 2) : 1) * -Math.PI / 2;
      this.replicaLabel.setText(`🪞 Replica (read-only)\nreplay lag ${this.replLag().toFixed(1)} s${this.slownet ? ' · 🐢 slow network' : ''}`);
    }
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const swatches = Object.entries(TENANTS).map(([n, c]) => `<span class="swatch" style="background:${hex(c)}"></span>${n}`).join(' ');
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>📝 SQL on table "accounts"</h4>
      <div class="btns"><button data-a="insert">➕ INSERT</button><button data-a="update">✏️ UPDATE</button><button data-a="delete">🗑️ DELETE</button>
        <button data-a="seek">🔎 SELECT by owner</button></div>
      <div class="btns"><button data-a="index" data-v="index"></button></div>
      <div class="note">Drawer colour = tenant: ${swatches}</div>
      ${mid ? `<h4>🧾 Transactions</h4>
      <div class="btns"><button data-a="begin">BEGIN</button><button data-a="commit">✅ COMMIT</button><button data-a="rollback">↩️ ROLLBACK</button></div>
      <div class="btns"><button data-a="transfer">🧾 Transfer 10</button><button data-a="abort">💥 Failing transfer</button><button data-a="peek">👀 Read during a write</button></div>
      <h4>🧹 MVCC · 📸 isolation</h4>
      <div class="btns"><button data-a="vacuum">🧹 VACUUM</button><button data-a="iso" data-v="iso"></button><button data-a="race">🏁 Race</button></div>
      <h4>🛡️ Row-level security</h4>
      <div class="btns"><button data-a="rls" data-v="rls"></button>${adv ? '<button data-a="force" data-v="force"></button>' : ''}<button data-a="list">📋 List all (no WHERE)</button>${adv ? '<button data-a="owner">👑 Owner lists all</button>' : ''}</div>` : ''}
      ${adv ? `<h4>🔒 Locks</h4>
      <div class="btns"><button data-a="lockwait">🔒 Two writers, one row</button><button data-a="deadlock">🔁 Deadlock</button></div>
      <h4>🚧 Connections</h4>
      <div class="btns"><button data-a="pooler" data-v="pooler"></button><button data-a="rush">🏃 Rush of 10</button></div>
      <h4>🪞 Replica · 🧰 backups</h4>
      <div class="btns"><button data-a="slownet" data-v="slownet"></button><button data-a="replread">🪞 Write, read replica</button></div>
      <div class="btns"><button data-a="backup">📸 Base backup</button><button data-a="oops">💥 Bad DELETE</button><button data-a="restore">🧰 Restore to before it</button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <div class="note" data-v="status"></div>
      <table class="stats"><thead><tr><th>id</th><th>tenant</th><th>owner</th><th>balance</th>${mid ? '<th>dead</th>' : ''}</tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const mid = this.mid, adv = this.adv;
    if (SWITCHES[a]) {
      const [key, on, off] = SWITCHES[a];
      this[key] = !this[key];
      this.ctx.toast(this[key] ? on : off, a === 'rls' && !this.rls ? 'warn' : undefined);
    }
    switch (a) {
      case 'insert': this.insert(); break;
      case 'update': case 'delete': this.change(a); break;
      case 'seek': this.seek(); break;
      case 'begin': if (mid) this.begin(); break;
      case 'commit': this.commit(); break;
      case 'rollback': this.rollback(); break;
      case 'transfer': if (mid && this.begin('transfer')) this.later(2.5, () => { if (this.tx && !this.tx.bad) this.commit(); }); break;
      case 'abort': if (mid && this.begin('abort')) this.later(2.5, () => { if (this.tx?.bad) this.commit(); }); break;
      case 'peek': if (mid) this.peek(); break;
      case 'vacuum': this.vacuum(); break;
      case 'iso':
        this.iso = (this.iso + 1) % ISO.length;
        this.ctx.toast(`📸 The next transactions run at ${ISO[this.iso]}${this.iso === 0 ? ' (the default)' : ''}.`);
        break;
      case 'race': if (mid) this.race(); break;
      case 'list': if (mid) this.list(); break;
      case 'owner': if (adv) this.list(this.ownerClerk); break;
      case 'lockwait': if (adv) this.lockwait(); break;
      case 'deadlock': if (adv) this.deadlock(); break;
      case 'rush': if (adv) this.rush(); break;
      case 'replread': if (adv) this.replread(); break;
      case 'backup': this.takeBackup(); break;
      case 'oops': this.oops(); break;
      case 'restore': this.restore(); break;
      case 'pitrdemo': if (adv) this.pitrdemo(); break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshScene();
    this.refreshPanel();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    this.refreshScene();
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('index', (n) => toggle(n, this.indexOn, this.indexOn ? '📇 Index on owner: ON' : '📇 Index on owner: none'));
    set('iso', (n) => toggle(n, this.iso > 0, `📸 ${ISO[this.iso]}`));
    set('rls', (n) => toggle(n, this.rls, this.rls ? '🛡️ RLS: ON' : '🛡️ RLS: off'));
    set('force', (n) => toggle(n, this.force, this.force ? '💪 FORCE: ON' : '💪 FORCE: off'));
    set('pooler', (n) => toggle(n, this.pooler, this.pooler ? '🚧 Pooler: ON' : '🚧 Pooler: off'));
    set('slownet', (n) => toggle(n, this.slownet, this.slownet ? '🐢 Slow network: ON' : '🐢 Slow network: off'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    const st = this.stats, ls = this.lastSearch;
    const lines = [
      ls ? `Last search: <b>WHERE owner = '${ls.owner}'</b> · ${ls.idx ? 'Index Scan' : 'Seq Scan'} · ${ls.n} row${ls.n > 1 ? 's' : ''} read · ${ls.secs.toFixed(1)} s` : 'Press 🔎 SELECT to find a row by owner.',
      `Seq scan ${st.lastSeq ? st.lastSeq.toFixed(1) + ' s' : '—'} · Index scan ${st.lastIdx ? st.lastIdx.toFixed(1) + ' s' : '—'}`,
    ];
    if (this.mid) {
      const dead = this.rows.reduce((n, r) => n + r.ghosts + (r.state === 'dead' ? 1 : 0), 0);
      lines.push(`Tray: ${this.tx ? `<b>open</b> (#${this.tx.a.id} −${this.tx.amount}, #${this.tx.b.id} +${this.tx.amount})` : 'empty'} · dead versions <b>${dead}</b> · ${ISO[this.iso]}`);
      lines.push(`Commits ${st.commits} · rollbacks ${st.rollbacks} · leaked rows ${st.leaked} · hidden by RLS ${st.filtered}`);
    }
    if (this.adv) {
      const conns = this.clerks.filter((c) => c.connected).length + 1;
      lines.push(`Connections <b>${conns}/${MAX_CONN}</b> · refused ${st.refused} · served via pooler ${st.pooled}`);
      lines.push(`WAL records ${this.wal.length} · replica lag <b>${this.replLag().toFixed(1)} s</b> · stale reads ${st.staleReads}${this.backup ? ` · backup at t=${this.backup.t.toFixed(0)} s` : ''}`);
    }
    set('status', (n) => { n.innerHTML = lines.join('<br>'); });
    set('table', (n) => {
      n.innerHTML = this.rows.filter((r) => r.state !== 'empty').map((r) => {
        const tenant = r.state === 'live' ? `<span class="swatch" style="background:${hex(TENANTS[r.tenant])}"></span>${r.tenant}` : '✝ dead';
        return `<tr><td>${r.id}</td><td>${tenant}</td><td>${r.owner}</td><td>${r.state === 'live' ? r.balance : '—'}</td>${this.mid ? `<td>${r.ghosts || ''}</td>` : ''}</tr>`;
      }).join('');
    });
  }
}
