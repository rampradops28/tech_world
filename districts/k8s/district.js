// The Kubernetes district: a beehive with a live, simplified Kubernetes cluster running inside it.
// Combs = nodes (8 cells each), bees = pods, the hive office = the control plane, the landing pad = Pending pods,
// the dial = the web Deployment, the signpost = its Service, baskets = Jobs, the queue gates = Kueue ClusterQueues,
// the two fenced yards = the namespaces "shop" and "lab". The look lives in models.js, the words in content.js.
//
// Three levels show more of the hive and the Control Room:
//   basic         the web Deployment: scale, delete pods (self-healing), remove a label, the Service sending traffic
//   intermediate  + CPU requests and the scheduler, cordon, memory leak (OOM), readiness and liveness probes,
//                   rolling updates (good and broken) and undo, Jobs (and a failing Job with backoffLimit)
//   advanced      + the lab namespace's ResourceQuota, Kueue (LocalQueue, ClusterQueue, admission by unsuspending,
//                   cohort borrowing) and the Horizontal Pod Autoscaler
//
// What is simplified (and said so on the cards where it matters):
//   - every cell of a comb is 500m CPU of requests; a node has 8 cells (4 CPU). Memory is not scheduled here, only
//     the memory limit of the web pods is shown; pods take whole cells and sit where the free cells are
//   - times are shortened: containers start in about a second, probes check every second, liveness restarts after
//     3 failures, container restarts back off from 0.8 s doubling to 5 s (real: 10 s doubling to 5 minutes), the
//     HPA syncs every 2 s and its scale-down window is 8 s (real: 15 s and 5 minutes), Jobs' retry backoff is
//     1 s doubling (real: 10 s doubling, capped at 6 minutes), pods terminate in 1 s (real grace period: 30 s)
//   - the Deployment uses maxSurge 1 and maxUnavailable 0 (set so in the example YAML); the scheduler scores nodes
//     by free cells only (like the default LeastAllocated); traffic picks a random ready endpoint
//   - finished Jobs leave the yard after a few seconds (a real Job object stays until it is deleted or a
//     ttlSecondsAfterFinished removes it); Kueue releases a Job's quota when the whole Job finishes
//     (real Kueue can hand back the share of pods a Job no longer needs a little earlier)
//   - "Kueue on/off" clears the lab's Jobs: in a real cluster Kueue is installed, not switched
//   - each ClusterQueue has a nominal quota of 3 CPU, with a borrowingLimit of 3 CPU when borrowing is on; there is no
//     preemption (Kueue's default)
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  buildGround, buildYardFence, buildComb, makeBee, buildOffice, OFFICE_BAYS, buildPad, buildDial,
  buildSignpost, buildBoard, buildGate, makeBasket,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const NODE_X = [-13, 0, 13], NODE_Z = -5, CELLS = 8, CELL_M = 500;
const OFFICE_Z = -18.5;
const PAD_Z = -12.2, PAD_N = 10;
const SPAWN = new THREE.Vector3(7.5, 2.6, OFFICE_Z + 3);   // the controllers' bay: new pods come from there
const DIAL = [-22.5, 3.5], GAUGE = [-18.5, 3.5], SIGN = [-14, 3], BOARD = [-24.5, 6.2];
const YARDS = { shop: { x: -19, z: 5.75, w: 14, d: 8.5, open: 'right' }, lab: { x: 16, z: 5.75, w: 20, d: 8.5, open: 'left' } };
const GATES = { lab: { x: 9.5, z: 8.3, dir: 1 }, shop: { x: -13.4, z: 8.6, dir: -1 } };
const SHELF = { lab: (i) => [10 + i * 3.2, 4.2], shop: (i) => [-17.5 + i * 1.7, 5.6] };
const QUOTA_STAND = [24.5, 3];

// ---- timing (seconds of simulated time) ----
const SCHED_EVERY = 0.4, CTRL_EVERY = 0.5, PROBE_EVERY = 1, HPA_EVERY = 2, HPA_DOWN_WINDOW = 8;
const START_TIME = 1.0, READY_DELAY = 1.2, TERM_TIME = 1.0, JOB_POD_TIME = [3.5, 5.5], FAIL_TIME = 1.6;
const MEM_LIMIT = 256, LEAK_RATE = 45;
const NOMINAL = 6, BORROW_LIMIT = 6;          // per ClusterQueue, in cells (6 cells = 3 CPU)
const QUOTA = 6;                              // the lab ResourceQuota, in cells (requests.cpu: "3")
const JOB = { completions: 6, parallelism: 3, backoffLimit: 2 };
const DEMAND = { quiet: 600, busy: 2400 };    // total CPU the web pods need, in millicores
const RATE = { quiet: 2, busy: 5 };           // requests a second through the Service

const VERSION_COLOR = { v1: 0xf5b800, v2: 0x3fa9f5, v3: 0xe5484d };
const JOB_COLOR = 0xff8a1c;
const NS_COLOR = { shop: 0xff4f8b, lab: 0x14a697 };
const ORPHAN = 0x9aa4b2, GREEN = 0x2fb36d, RED = 0xe5484d, AMBER = 0xffb300, GREY = 0x8f9aa8;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const SIZE_SCALE = { 1: 1, 2: 1.25, 4: 1.55 }, BEE_SCALE = 1.15;
const ALPHA = 'bcdfghjklmnpqrstvwxz2456789';

function hashKey(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
/** A pod-template-hash-like string for a template, and random pod suffixes, from the alphabet Kubernetes uses. */
function tplHash(key) {
  let h = hashKey(key), s = '';
  for (let i = 0; i < 9; i++) { s += ALPHA[h % ALPHA.length]; h = Math.floor(h / ALPHA.length) || hashKey(s); }
  return s;
}
const suffix = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');

export default {
  content,
  diagrams,
  build: (ctx) => new HiveDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the hive
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🎯 Say what you want\n(controllers make it so)', '🐝 Pods are disposable\n(never fix one, replace it)', '🏷️ Labels, not names\n(selectors find the pods)'],
    labLook: [0, 1.6, -5],
    // the Try-it actions a practical runs by itself (they only add or replay; the switches are left to you)
    autoTry: ['scale+', 'kill', 'unlabel', 'leak', 'unready', 'job', 'jobs3', 'decode'],
  },
};

class HiveDistrict {
  constructor(ctx) {
    Object.assign(this, { ctx, g: ctx.group, h: ctx.helpers, G: ctx.groundY, time: 0, clock: 0, level: 'basic', pods: [], jobs: [], flyers: [] });
    // the static group is merged into a few meshes at the end; the other two hold what only Intermediate and Advanced show
    this.static = new THREE.Group();
    this.midGroup = new THREE.Group();
    this.advGroup = new THREE.Group();
    this.g.add(this.static, this.midGroup, this.advGroup);
    this.buildSite();
    this.buildNodes();
    this.buildOffice();
    this.buildYards();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opts = {}, parent = this.g) {
    const l = this.ctx.makeLabel(text, { scale: 0.008, far: 30, ...opts });
    l.position.set(x, y, z);
    parent.add(l);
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
    let seed = 70;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 21], [27, 21]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      s.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildNodes() {
    const { ctx, G } = this;
    this.nodes = NODE_X.map((x, i) => {
      const m = buildComb(G);
      m.group.position.set(x, 0, NODE_Z);
      this.static.add(m.group);
      this.pick(this.g, 'cluster', 9, 2, 4.2, x, G + 1, NODE_Z);
      ctx.addCollider(x - 4.4, NODE_Z - 2.1, x + 5.6, NODE_Z + 2.1);
      const label = this.label('', x, G + 3.6, NODE_Z - 1.6, 'scheduler', { scale: 0.0075 });
      return { i, x, cells: m.cells.map((c) => c.clone().add(new THREE.Vector3(x, 0, NODE_Z))), used: new Array(CELLS).fill(null), lampMat: m.lampMat, label, cordoned: false };
    });
    const pad = buildPad(G, PAD_N);
    pad.position.z = PAD_Z;
    this.static.add(pad);
    this.pick(this.g, 'scheduler', PAD_N * 1.25, 1, 1.6, 0, G + 0.5, PAD_Z);
    this.label('🛬 Landing pad · Pending pods wait here', 0, G + 1.1, PAD_Z + 1.1, 'scheduler', { scale: 0.0062, far: 22 });
  }

  buildOffice() {
    const { ctx, G } = this;
    const office = buildOffice(G);
    office.position.z = OFFICE_Z;
    this.static.add(office);
    ctx.addCollider(-10.5, OFFICE_Z - 2.7, 10.5, OFFICE_Z + 3.2);
    const cards = ['kubectl', 'desired', 'scheduler', 'desired'];
    OFFICE_BAYS.forEach((b, i) => this.pick(this.g, cards[i], 4.2, 4, 1.2, b.x, G + 2, OFFICE_Z + 2.2));
    this.label('🏛️ Control plane (the hive office)', 0, G + 7.6, OFFICE_Z, 'cluster', { scale: 0.01, bg: 'rgba(36,50,74,0.92)', far: 50 });
  }

  buildYards() {
    const { ctx, G } = this;
    for (const [ns, y] of Object.entries(YARDS)) {
      const f = buildYardFence(y.w, y.d, NS_COLOR[ns], y.open);
      f.position.set(y.x, G, y.z);
      this.g.add(f);
      this.label(`🚧 namespace: ${ns}`, y.x, G + 1.5, y.z + y.d / 2, 'namespace', { scale: 0.0062, bg: hex(NS_COLOR[ns]), near: 10, far: 40 });
    }
    // shop: the Deployment dial, the Service signpost
    const dial = buildDial(G, { label: 'replicas' });
    dial.group.position.set(DIAL[0], 0, DIAL[1]);
    this.static.add(dial.group);
    this.dialNeedle = dial.needle;
    this.g.add(dial.needle);
    dial.needle.position.add(new THREE.Vector3(DIAL[0], 0, DIAL[1]));
    this.pick(this.g, 'deployment', 3.2, 4.4, 0.8, DIAL[0], G + 2.4, DIAL[1]);
    ctx.addCollider(DIAL[0] - 0.6, DIAL[1] - 0.8, DIAL[0] + 0.6, DIAL[1] + 0.5);
    this.dialLabel = this.label('', DIAL[0], G + 4.8, DIAL[1], 'deployment', { scale: 0.0075 });
    const sign = buildSignpost(G, '🪧 Service: web', 'web.shop.svc.cluster.local');
    sign.group.position.set(SIGN[0], 0, SIGN[1]);
    this.static.add(sign.group);
    this.signTop = sign.top.clone().add(new THREE.Vector3(SIGN[0], 0, SIGN[1]));
    this.pick(this.g, 'service', 2.6, 4.5, 0.6, SIGN[0] + 0.2, G + 2.6, SIGN[1]);
    ctx.addCollider(SIGN[0] - 0.3, SIGN[1] - 0.3, SIGN[0] + 0.3, SIGN[1] + 0.3);
    this.signLabel = this.label('', SIGN[0], G + 5.2, SIGN[1], 'service', { scale: 0.0068 });
    this.cables = Array.from({ length: 14 }, () => { const c = this.h.makeCable(0x7fd3ff, 0.035, 1.2); c.visible = false; this.g.add(c); return c; });
    this.cableKey = '';
    // intermediate: the notice board (ConfigMap and Secret)
    const board = buildBoard(G, '🗒️ ConfigMap web-config\nGREETING=hello\n\n🔒 Secret db-pass\npassword: czNjcmV0   (base64)', { height: 1.5 });
    board.position.set(BOARD[0], 0, BOARD[1]);
    this.midGroup.add(board);
    this.pick(this.midGroup, 'config', 3, 3, 0.4, BOARD[0], G + 1.8, BOARD[1]);
    // advanced: the autoscaler gauge, the two queue gates and the quota stand
    const gauge = buildDial(G, { r: 0.9, max: 10, height: 2.0, color: 0x2fb36d, label: 'CPU ×10%' });
    gauge.group.position.set(GAUGE[0], 0, GAUGE[1]);
    this.advGroup.add(gauge.group);
    this.gaugeNeedle = gauge.needle;
    this.advGroup.add(gauge.needle);
    gauge.needle.position.add(new THREE.Vector3(GAUGE[0], 0, GAUGE[1]));
    this.pick(this.advGroup, 'hpa', 2, 3, 0.6, GAUGE[0], G + 1.8, GAUGE[1]);
    this.hpaLabel = this.label('', GAUGE[0], G + 3.4, GAUGE[1], 'hpa', { scale: 0.0065 }, this.advGroup);
    this.gates = {};
    for (const [ns, p] of Object.entries(GATES)) {
      const gate = buildGate(G, NS_COLOR[ns]);
      gate.group.position.set(p.x, 0, p.z);
      if (p.dir < 0) gate.group.rotation.y = Math.PI;
      this.advGroup.add(gate.group);
      this.pick(this.advGroup, 'queues', 0.8, 3, 2.4, p.x, G + 1.5, p.z);
      const label = this.label('', p.x, G + 3.9, p.z, 'queues', { scale: 0.0068, border: hex(NS_COLOR[ns]) }, this.advGroup);
      this.label(`🚏 LocalQueue ${ns}-queue`, p.x + p.dir * 6, G + 1.6, p.z + 1.2, 'queues', { scale: 0.0058, far: 22 }, this.advGroup);
      this.gates[ns] = { ...gate, label };
    }
    this.h.bake(this.midGroup);
    this.quotaLabel = this.label('', QUOTA_STAND[0], G + 2.4, QUOTA_STAND[1], 'namespace', { scale: 0.0068, bg: 'rgba(36,50,74,0.92)' }, this.advGroup);
    this.advGroup.add(this.h.box(0.12, 1.8, 0.12, this.h.MATS.darkSteel(), QUOTA_STAND[0], G + 0.9, QUOTA_STAND[1]));
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the hive to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.midGroup.visible = this.mid;
    this.advGroup.visible = this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Clears every pod and Job and puts every setting back to its starting value; three web pods start ready. */
  reset() {
    for (const p of [...this.pods]) this.removePod(p);
    for (const j of [...this.jobs]) this.removeJob(j);
    for (const f of this.flyers) this.g.remove(f.mesh);
    Object.assign(this, {
      flyers: [], speed: 1, timers: { sched: 0, ctrl: 0, probe: 0, hpa: 0, req: 0 }, kueue: false, borrow: false, hpa: false,
      load: 'quiet', hpaRecs: [], jobSeq: 0, warned: {}, killedOwned: 0, rollout: null, size: 1, cableKey: '',
    });
    for (const n of this.nodes) { n.cordoned = false; n.used.fill(null); }
    this.deploy = { replicas: 3, tpl: 'v1:1', prev: null, rs: new Map() };
    this.rsOf('v1:1').replicas = 3;
    this.stats = {
      replicas: 3, ready: 0, endpoints: 0, served: 0, failedRequests: 0, killed: 0, replaced: 0, orphaned: 0, scaledToOne: false,
      pendingSeen: false, oomKills: 0, unreadySeen: false, livenessRestarts: 0, rollouts: 0, rescued: 0, jobsDone: 0, jobsFailed: 0,
      quotaRefused: 0, queuedSeen: false, admitted: 0, borrowed: 0, hpaMax: 0, utilization: 0,
    };
    // a warm start: three web pods already running on the combs
    for (let k = 0; k < 3; k++) {
      const p = this.createPod('web', 'shop', 'v1:1');
      this.bind(p, this.nodes[k]);
      Object.assign(p, { phase: 'Running', since: -10, readyAt: -10, flight: 1 });
      p.bee.group.position.copy(p.target);
    }
    this.refreshNodes();
  }

  // =====================================================================
  // pods
  // =====================================================================
  version(tpl) { return tpl.split(':')[0]; }
  sizeOf(tpl) { return +tpl.split(':')[1]; }
  rsOf(tpl) {
    if (!this.deploy.rs.has(tpl)) this.deploy.rs.set(tpl, { tpl, replicas: 0, hash: tplHash(tpl) });
    return this.deploy.rs.get(tpl);
  }

  createPod(kind, ns, tpl = null, job = null) {
    const web = kind === 'web';
    const size = web ? this.sizeOf(tpl) : 1;
    const color = web ? VERSION_COLOR[this.version(tpl)] : JOB_COLOR;
    const bee = makeBee(color, NS_COLOR[ns]);
    bee.group.scale.setScalar(SIZE_SCALE[size] * BEE_SCALE);
    bee.group.position.copy(SPAWN);
    bee.group.rotation.y = 0.6;   // a three-quarter view: head to the left, turned a little towards you
    this.g.add(bee.group);
    const name = web ? `web-${this.rsOf(tpl).hash}-${suffix()}` : `${job.name}-${suffix()}`;
    const label = this.ctx.makeLabel(name, { scale: 0.0042, fontSize: 40, pad: 10, near: 4, far: 13 });
    label.position.y = 0.85;
    bee.group.add(label);
    this.ctx.addInteractable(bee.body, web ? 'pod' : 'job');
    const p = {
      kind, ns, tpl, job, size, name, bee, label, phase: 'Pending', node: null, slots: [], born: this.time, since: this.time,
      readyAt: Infinity, labelled: true, restarts: 0, mem: 110 + Math.random() * 50, leak: false, hung: false, fails: 0,
      unreadyUntil: 0, reason: '', flight: 1, target: SPAWN.clone(), from: SPAWN.clone(), unschedulable: '',
      runFor: JOB_POD_TIME[0] + Math.random() * (JOB_POD_TIME[1] - JOB_POD_TIME[0]), afterKill: web && this.killedOwned > 0,
    };
    if (p.afterKill) this.killedOwned--;
    this.pods.push(p);
    return p;
  }

  removePod(p) {
    this.release(p);
    this.g.remove(p.bee.group);
    p.label.dispose();
    p.bee.collarMat.dispose();
    p.bee.lightMat.dispose();
    this.ctx.removeInteractable(p.bee.body);
    const i = this.pods.indexOf(p);
    if (i >= 0) this.pods.splice(i, 1);
  }

  release(p) {
    if (p.node) for (const s of p.slots) p.node.used[s] = null;
    p.slots = [];
  }

  bind(p, node) {
    const free = node.used.map((u, i) => (u ? -1 : i)).filter((i) => i >= 0).slice(0, p.size);
    for (const s of free) node.used[s] = p;
    p.node = node;
    p.slots = free;
    const pos = new THREE.Vector3();
    for (const s of free) pos.add(node.cells[s]);
    pos.divideScalar(free.length);
    pos.y += 0.55 * SIZE_SCALE[p.size] * BEE_SCALE;
    this.flyTo(p, pos);
    p.phase = 'Creating';
    p.since = this.time;
    p.unschedulable = '';
  }

  flyTo(p, pos) {
    p.from = p.bee.group.position.clone();
    p.target = pos;
    p.flight = 0;
  }

  /** Ready = running, started, passing readiness (v3 never passes), not hung. */
  ready(p) {
    return p.phase === 'Running' && !p.hung && this.time >= p.readyAt && this.time >= p.unreadyUntil && !(p.tpl && this.version(p.tpl) === 'v3');
  }
  /** The Service's endpoints: ready pods that carry its selector's label. */
  endpoints() { return this.pods.filter((p) => p.kind === 'web' && p.labelled && this.ready(p)); }
  webPods(tpl) { return this.pods.filter((p) => p.kind === 'web' && p.labelled && p.phase !== 'Terminating' && (tpl === undefined || p.tpl === tpl)); }

  terminate(p) {
    if (p.phase === 'Terminating') return;
    p.phase = 'Terminating';
    p.since = this.time;
  }

  /** The container exits and the kubelet restarts it in the same pod, after a back-off that grows each time. */
  restartContainer(p, reason) {
    p.restarts++;
    p.phase = 'Restarting';
    p.reason = reason;
    p.since = this.time;
    p.restartAt = this.time + Math.min(5, 0.8 * 2 ** (p.restarts - 1));
    p.hung = false;
    p.leak = false;
    p.fails = 0;
    p.mem = 110 + Math.random() * 50;
  }

  // =====================================================================
  // the control loops
  // =====================================================================
  /** The scheduler: each Pending pod goes to the node with the most free cells that has room for its request. */
  schedule() {
    let placed = 0;
    for (const p of this.pods.filter((q) => q.phase === 'Pending')) {
      if (placed >= 2) break;
      const fits = this.nodes.filter((n) => !n.cordoned && n.used.filter((u) => !u).length >= p.size);
      if (!fits.length) {
        const cordoned = this.nodes.filter((n) => n.cordoned).length;
        const short = this.nodes.length - cordoned;
        p.unschedulable = `0/3 nodes are available:${short ? ` ${short} Insufficient cpu` : ''}${short && cordoned ? ',' : ''}${cordoned ? ` ${cordoned} unschedulable` : ''}`;
        if (this.time - p.born > 2) {
          if (!this.stats.pendingSeen) this.ctx.toast(`⏳ ${p.name} is Pending: ${p.unschedulable}. It waits on the landing pad until room frees up.`, 'warn');
          this.stats.pendingSeen = true;
        }
        continue;
      }
      fits.sort((a, b) => b.used.filter((u) => !u).length - a.used.filter((u) => !u).length);
      this.bind(p, fits[0]);
      placed++;
    }
  }

  /** The Deployment controller (rolling update, maxSurge 1, maxUnavailable 0) and the ReplicaSet controllers. */
  reconcileWeb() {
    const d = this.deploy;
    const cur = this.rsOf(d.tpl);
    const olds = [...d.rs.values()].filter((r) => r !== cur && r.replicas > 0);
    if (!olds.length) cur.replicas = d.replicas;
    else {
      // old pods that are not ready count for nothing: remove them first (as the real controller does)
      for (const o of olds) {
        const unhealthy = this.webPods(o.tpl).filter((p) => !this.ready(p)).length;
        o.replicas = Math.max(0, o.replicas - unhealthy);
      }
      const total = [...d.rs.values()].reduce((s, r) => s + r.replicas, 0);
      if (cur.replicas < d.replicas && total < d.replicas + 1) cur.replicas++;
      if (cur.replicas > d.replicas) cur.replicas = d.replicas;
      const available = this.webPods().filter((p) => this.ready(p)).length;
      const o = olds.find((r) => r.replicas > 0);
      if (o && available > d.replicas) o.replicas--;
    }
    // each ReplicaSet makes or removes pods to match its count
    for (const rs of d.rs.values()) {
      const pods = this.webPods(rs.tpl);
      for (let k = pods.length; k < rs.replicas; k++) this.createPod('web', 'shop', rs.tpl);
      if (pods.length > rs.replicas) {
        // like a real ReplicaSet: delete Pending pods first, then not-ready ones, then the newest
        const rank = (p) => (p.phase === 'Pending' ? 0 : this.ready(p) ? 2 : 1);
        pods.sort((a, b) => rank(a) - rank(b) || b.born - a.born);
        pods.slice(0, pods.length - rs.replicas).forEach((p) => this.terminate(p));
      }
    }
    // has the rollout finished?
    if (this.rollout) {
      const left = [...d.rs.values()].some((r) => r !== cur && (r.replicas > 0 || this.webPods(r.tpl).length));
      if (!left && this.webPods(d.tpl).filter((p) => this.ready(p)).length >= d.replicas) {
        this.stats.rollouts++;
        if (this.rollout.rescue) this.stats.rescued++;
        this.ctx.toast(this.rollout.rescue ? '↩️ Rollback finished: the broken v3 pods are gone and every pod is a working one again.'
          : `✅ Rollout finished: every pod runs ${this.version(d.tpl)} with requests ${this.size * CELL_M}m.`, 'good');
        this.rollout = null;
      } else if (this.version(d.tpl) === 'v3' && this.time - this.rollout.at > 5 && !this.warned.stall) {
        this.warned.stall = true;
        this.ctx.toast('🧱 The rollout is stuck: the v3 pod never gets ready, so no old pod is removed (maxUnavailable 0). Press Undo.', 'warn');
      }
    }
  }

  /** The Job controller: keeps up to `parallelism` pods running until `completions` have succeeded. */
  reconcileJobs() {
    for (const j of this.jobs) {
      if (j.state !== 'running') continue;
      j.active = j.active.filter((p) => this.pods.includes(p) && p.phase !== 'Terminating');
      if (j.succeeded >= JOB.completions) {
        j.state = 'complete';
        j.doneAt = this.time;
        this.stats.jobsDone++;
        this.ctx.toast(`✅ Job ${j.name} complete: ${JOB.completions}/${JOB.completions} succeeded.${j.admitted ? ' Its quota goes back to the ClusterQueue.' : ''}`, 'good');
        continue;
      }
      const want = Math.min(JOB.parallelism, JOB.completions - j.succeeded) - j.active.length;
      for (let k = 0; k < want && this.time >= j.nextAt; k++) {
        if (this.adv && !this.kueue && j.ns === 'lab' && this.nsRequested('lab') + 1 > QUOTA) {
          this.stats.quotaRefused++;
          j.refused = true;
          if (!j.warned) {
            j.warned = true;
            this.ctx.toast(`⛔ ${j.name}: pod creation forbidden, exceeded quota lab-quota (requests.cpu 3). The Job controller keeps retrying.`, 'warn');
          }
          break;
        }
        j.refused = false;
        j.active.push(this.createPod('job', j.ns, null, j));
      }
    }
  }

  /** CPU requested by a namespace's pods (terminating ones have finished and no longer count), in cells. */
  nsRequested(ns) { return this.pods.filter((p) => p.ns === ns && p.phase !== 'Terminating').reduce((s, p) => s + p.size, 0); }
  cqUsage(ns) { return this.jobs.filter((j) => j.ns === ns && j.admitted && j.state === 'running').reduce((s, j) => s + j.cells, 0); }

  /** Kueue: admits the queued Jobs of each ClusterQueue whose quota (and the cohort's, when borrowing) has room. */
  admit() {
    for (const ns of ['lab', 'shop']) {
      for (const j of this.jobs.filter((q) => q.ns === ns && q.state === 'queued')) {
        const use = this.cqUsage(ns), total = this.cqUsage('lab') + this.cqUsage('shop');
        let ok, borrowed = false;
        if (this.borrow) {
          ok = use + j.cells <= NOMINAL + BORROW_LIMIT && total + j.cells <= NOMINAL * 2;
          borrowed = use + j.cells > NOMINAL;
        } else ok = use + j.cells <= NOMINAL;
        if (!ok) continue;   // BestEffortFIFO: a later Job may still fit
        Object.assign(j, { state: 'running', admitted: true, borrowed, nextAt: this.time });
        this.stats.admitted++;
        if (borrowed) this.stats.borrowed++;
        this.ctx.toast(`🎟️ Kueue admitted ${j.name} (1.5 CPU${borrowed ? ', borrowed from the cohort' : ''}): spec.suspend is now false, so the Job creates its pods.`, borrowed ? 'win' : 'good');
      }
    }
  }

  /** The HPA: desired = ceil(replicas × utilization / 50%), between 2 and 8; scale-down waits out a window. */
  autoscale() {
    const d = this.deploy;
    const ready = this.endpoints().length;
    const util = DEMAND[this.load] / (Math.max(1, ready) * this.size * CELL_M);
    this.stats.utilization = util;
    const ratio = util / 0.5;
    let rec = Math.abs(ratio - 1) <= 0.1 ? d.replicas : Math.ceil(d.replicas * ratio);
    rec = Math.max(2, Math.min(8, rec));
    this.hpaRecs.push({ t: this.time, rec });
    this.hpaRecs = this.hpaRecs.filter((r) => this.time - r.t <= HPA_DOWN_WINDOW);
    const want = rec > d.replicas ? rec : Math.max(...this.hpaRecs.map((r) => r.rec));
    if (want !== d.replicas) {
      this.ctx.toast(`📈 HPA: CPU at ${Math.round(util * 100)}% of requests (target 50%) → replicas ${d.replicas} → ${want}.`, want > d.replicas ? 'good' : '');
      d.replicas = want;
      this.stats.hpaMax = Math.max(this.stats.hpaMax, want);
    }
  }

  /** The kubelet's probes, once a second: liveness counts failures of hung containers. */
  probe() {
    for (const p of this.pods) {
      if (p.phase !== 'Running' || !p.hung) continue;
      p.fails++;
      if (p.fails >= 3) {
        this.restartContainer(p, 'Liveness probe failed');
        this.stats.livenessRestarts++;
        this.ctx.toast(`❤️ ${p.name} failed its liveness probe 3 times: the kubelet restarted its container (RESTARTS ${p.restarts}).`, 'warn');
      }
    }
  }

  sendRequest() {
    const eps = this.endpoints();
    if (!eps.length) {
      this.stats.failedRequests++;
      if (!this.warned.noEp) { this.warned.noEp = true; this.ctx.toast('🚫 The Service has no ready endpoints: requests fail until a pod is ready.', 'bad'); }
      return;
    }
    this.warned.noEp = false;
    const p = eps[Math.floor(Math.random() * eps.length)];
    this.stats.served++;
    const m = new THREE.Mesh(this.ballGeo ??= new THREE.SphereGeometry(0.12, 10, 8), this.ballMat ??= this.h.MATS.glow(0x7fd3ff, 2));
    m.position.copy(this.signTop);
    this.g.add(m);
    this.flyers.push({ mesh: m, from: this.signTop.clone(), to: p.bee.group.position.clone(), t: 0 });
  }

  // =====================================================================
  // the simulation
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      const tick = (k, every, f) => { this.timers[k] += dt; if (this.timers[k] >= every) { this.timers[k] -= every; f(); } };
      tick('ctrl', CTRL_EVERY, () => { this.reconcileWeb(); this.reconcileJobs(); if (this.adv && this.kueue) this.admit(); });
      tick('sched', SCHED_EVERY, () => this.schedule());
      tick('probe', PROBE_EVERY, () => this.probe());
      if (this.adv && this.hpa) tick('hpa', HPA_EVERY, () => this.autoscale());
      tick('req', 1 / RATE[this.load], () => this.sendRequest());
      this.stepPods(dt);
      this.stepJobs();
      const s = this.stats;
      s.replicas = this.deploy.replicas;
      s.ready = this.webPods().filter((p) => this.ready(p)).length;
      s.endpoints = this.endpoints().length;
      if (s.replicas === 1 && s.ready === 1 && this.webPods().length === 1) s.scaledToOne = true;
    }
    this.animate(dt, dtReal);
  }

  stepPods(dt) {
    for (const p of [...this.pods]) {
      const age = this.time - p.since;
      if (p.phase === 'Creating' && p.flight >= 1 && age >= START_TIME) {
        p.phase = 'Running';
        p.since = this.time;
        p.readyAt = this.time + READY_DELAY;
      } else if (p.phase === 'Restarting' && this.time >= p.restartAt) {
        p.phase = 'Running';
        p.since = this.time;
        p.readyAt = this.time + READY_DELAY;
      } else if (p.phase === 'Terminating' && age >= TERM_TIME) {
        this.removePod(p);
        continue;
      }
      if (p.phase !== 'Running') continue;
      if (p.kind === 'web') {
        if (p.afterKill && this.ready(p)) { p.afterKill = false; this.stats.replaced++; }
        if (p.leak) {
          p.mem += LEAK_RATE * dt;
          if (p.mem > MEM_LIMIT) {
            this.restartContainer(p, 'OOMKilled');
            this.stats.oomKills++;
            this.ctx.toast(`💥 ${p.name} went over its 256Mi memory limit: OOMKilled (exit code 137). The kubelet restarts the container in the same pod.`, 'bad');
          }
        }
      } else {
        // a Job's pod: finishes after a while, or fails if its Job is a failing one
        const j = p.job;
        if (j.failing && age >= FAIL_TIME) {
          p.reason = 'Error';
          this.terminate(p);
          j.failed++;
          if (j.failed > JOB.backoffLimit) {
            j.state = 'failed';
            j.doneAt = this.time;
            this.stats.jobsFailed++;
            j.active.forEach((q) => this.terminate(q));
            this.ctx.toast(`❌ Job ${j.name} failed: ${j.failed} pod failures, more than backoffLimit ${JOB.backoffLimit}. No more retries.`, 'bad');
          } else j.nextAt = this.time + 2 ** (j.failed - 1);
        } else if (!j.failing && age >= p.runFor) {
          p.reason = 'Completed';
          this.terminate(p);
          j.succeeded++;
        }
      }
    }
  }

  stepJobs() {
    for (const j of [...this.jobs]) {
      if ((j.state === 'complete' || j.state === 'failed') && this.time - j.doneAt > 5) { this.removeJob(j); continue; }
      if (j.state === 'queued' && this.time - j.at > 1.5 && !this.stats.queuedSeen) {
        this.stats.queuedSeen = true;
        this.ctx.toast(`⏳ ${j.name} waits in lab-queue: lab-cq has no room for its 1.5 CPU. It stays suspended, with no pods.`, 'warn');
      }
    }
  }

  submitJob(ns, failing = false) {
    const active = this.jobs.filter((j) => j.ns === ns && j.state !== 'complete' && j.state !== 'failed');
    if (active.length >= (ns === 'lab' ? 6 : 3)) { this.ctx.toast('The yard is full of baskets: wait for a Job to finish.'); return; }
    const name = `${failing ? 'flaky' : 'crunch'}-${++this.jobSeq}`;
    const queued = this.adv && this.kueue;
    const basket = makeBasket(NS_COLOR[ns]);
    basket.group.position.copy(SPAWN).setY(this.G);
    this.g.add(basket.group);
    this.ctx.addInteractable(basket.group.children[0], queued ? 'admission' : 'job');
    const label = this.ctx.makeLabel(name, { scale: 0.0052, fontSize: 40, pad: 10, near: 5, far: 22 });
    label.position.y = 1.6;
    basket.group.add(label);
    this.jobs.push({
      name, ns, failing, basket, label, state: queued ? 'queued' : 'running', admitted: false, borrowed: false, cells: JOB.parallelism,
      succeeded: 0, failed: 0, active: [], nextAt: this.time, at: this.time, refused: false, warned: false,
    });
  }

  removeJob(j) {
    j.active.forEach((p) => this.terminate(p));
    this.g.remove(j.basket.group);
    j.label.dispose();
    this.ctx.removeInteractable(j.basket.group.children[0]);
    this.jobs.splice(this.jobs.indexOf(j), 1);
  }

  /** Where each Job's basket stands: in its queue line while it waits, on its yard's shelf once it runs. */
  basketSpot(j) {
    const same = this.jobs.filter((q) => q.ns === j.ns && (q.state === 'queued') === (j.state === 'queued'));
    const i = same.indexOf(j);
    if (j.state === 'queued') {
      const g = GATES[j.ns];
      return new THREE.Vector3(g.x + g.dir * (1.8 + i * 1.8), this.G, g.z);
    }
    const [x, z] = SHELF[j.ns](i % 5);
    return new THREE.Vector3(x, this.G + Math.floor(i / 5) * 0.7, z);
  }

  animate(dt, dtReal) {
    const t = this.clock;
    const pending = this.pods.filter((p) => p.phase === 'Pending');
    for (const p of this.pods) {
      const g = p.bee.group;
      if (p.phase === 'Pending') {
        const i = pending.indexOf(p);
        const spot = new THREE.Vector3(-((PAD_N - 1) * 1.25) / 2 + (i % PAD_N) * 1.25, this.G + 0.75 + Math.floor(i / PAD_N) * 0.9, PAD_Z);
        if (!p.target.equals(spot)) this.flyTo(p, spot);
      }
      if (p.phase === 'Terminating') {
        g.position.y += dt * 1.6;
        g.scale.multiplyScalar(Math.max(0.5, 1 - dt * 1.2));
      } else if (p.flight < 1) {
        p.flight = Math.min(1, p.flight + dt / 1.1);
        g.position.lerpVectors(p.from, p.target, p.flight);
        g.position.y += Math.sin(p.flight * Math.PI) * 2.2;
      } else {
        g.position.copy(p.target);
        g.position.y += Math.sin(t * 3 + p.born * 7) * 0.06;
      }
      const flap = p.phase === 'Restarting' || p.hung ? 0 : Math.sin(t * 38 + p.born) * 0.45;
      for (const w of p.bee.wings) w.rotation.x = w.userData.side * (0.35 + flap);
      // the light on its head: green ready, amber running but not ready, red crashed, grey waiting
      const c = this.ready(p) || (p.kind === 'job' && p.phase === 'Running') ? GREEN
        : p.phase === 'Restarting' || p.reason === 'Error' ? RED : p.phase === 'Running' ? AMBER : GREY;
      p.bee.lightMat.color.setHex(c);
      p.bee.lightMat.emissive.setHex(c);
      p.label.setText(`${p.name}\n${this.status(p)}`);
    }
    for (const j of this.jobs) {
      const spot = this.basketSpot(j);
      j.basket.group.position.lerp(spot, Math.min(1, dtReal * 3));
      const st = j.state === 'queued' ? '⏳ queued · suspended' : j.state === 'complete' ? '✅ Complete' : j.state === 'failed' ? '❌ Failed (backoffLimit)'
        : j.refused ? `⛔ quota · ${j.succeeded}/${JOB.completions}` : `⚙️ ${j.succeeded}/${JOB.completions} done · ${j.active.length} active`;
      j.label.setText(`🧺 ${j.name}${j.borrowed && j.state === 'running' ? ' 🤝' : ''}\n${st}${j.failed ? ` · ${j.failed} failed` : ''}`);
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / 0.5);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 1.2;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); }
    }
    this.dialNeedle.setValue(this.deploy.replicas);
    if (this.adv) this.gaugeNeedle.setValue(Math.min(10, this.stats.utilization * 10));
    this.refreshScene();
  }

  status(p) {
    if (p.phase === 'Pending') return p.unschedulable ? `⏳ Pending\n${p.unschedulable}` : '⏳ Pending';
    if (p.phase === 'Creating') return '📦 ContainerCreating';
    if (p.phase === 'Terminating') return p.reason === 'Completed' ? '✅ Completed' : p.reason === 'Error' ? '❌ Error' : '👋 Terminating';
    if (p.phase === 'Restarting') return `💥 ${p.reason}\n🔁 back-off · restarts ${p.restarts}`;
    let s = p.kind === 'job' ? '⚙️ Running' : this.ready(p) ? '✅ Ready' : p.hung ? `🧊 Hung · liveness ${p.fails}/3`
      : p.tpl && this.version(p.tpl) === 'v3' ? '🚦 Not ready (readiness failing)' : this.time < p.readyAt ? '🚦 Starting' : '🚦 Not ready';
    if (p.restarts) s += ` · restarts ${p.restarts}`;
    if (p.leak) s += `\n🧠 mem ${Math.round(p.mem / 10) * 10}/${MEM_LIMIT}Mi`;
    if (!p.labelled) s += '\n🏷️ no app label: not selected';
    return s;
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshScene() {
    const d = this.deploy;
    const eps = this.endpoints();
    const key = eps.map((p) => p.name).join();
    if (key !== this.cableKey) {
      this.cableKey = key;
      this.cables.forEach((c, i) => {
        const p = eps[i];
        c.visible = !!p;
        if (p) c.setEnds(this.signTop.clone(), p.target.clone().add(new THREE.Vector3(0, 0.3, 0)), 1.2);
      });
    }
    this.signLabel.setText(`endpoints: ${eps.length} ready pod${eps.length === 1 ? '' : 's'}`);
    const ready = this.webPods(d.tpl).filter((p) => this.ready(p)).length;
    this.dialLabel.setText(`🎛️ Deployment web\nwant ${d.replicas} · ${ready} ready ${this.version(d.tpl)}${this.rollout ? ' · 🔁 rolling' : ''}`);
    this.refreshNodes();
    if (this.adv) {
      this.hpaLabel.setText(this.hpa ? `📈 HPA on · CPU ${Math.round(this.stats.utilization * 100)}% / 50%` : '📈 HPA off');
      for (const ns of ['lab', 'shop']) {
        const use = this.cqUsage(ns), free = use < NOMINAL;
        const g = this.gates[ns];
        g.lampMat.color.setHex(this.kueue ? (free ? GREEN : RED) : GREY);
        g.lampMat.emissive.copy(g.lampMat.color);
        g.label.setText(this.kueue ? `🎟️ ClusterQueue ${ns}-cq\ncpu ${use / 2} / ${NOMINAL / 2}${use > NOMINAL ? ' (borrowing)' : ''}` : `🎟️ ${ns}-cq · Kueue off`);
      }
      this.quotaLabel.setText(this.kueue ? `📏 lab: limit set by lab-cq\n(no ResourceQuota)` : `📏 ResourceQuota lab-quota\nrequests.cpu ${this.nsRequested('lab') / 2} / ${QUOTA / 2}`);
    }
  }

  refreshNodes() {
    for (const n of this.nodes) {
      const used = n.used.filter((u) => u).length;
      n.label.setText(`🍯 node-${n.i + 1} · CPU requested ${used / 2} / 4${n.cordoned ? '\n⛔ cordoned (SchedulingDisabled)' : ''}`);
      const c = n.cordoned ? AMBER : GREEN;
      n.lampMat.color.setHex(c);
      n.lampMat.emissive.setHex(c);
    }
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🎛️ Deployment "web" · namespace shop</h4>
      <div class="btns"><button data-a="scale-">−</button><span class="count" data-v="replicas"></span><button data-a="scale+">+</button>
        <button data-a="kill">💥 Delete a pod</button><button data-a="unlabel">🏷️ Remove a label</button></div>
      <div class="note"><span class="swatch" style="background:${hex(VERSION_COLOR.v1)}"></span>v1 <span class="swatch" style="background:${hex(VERSION_COLOR.v2)}"></span>v2${mid ? ` <span class="swatch" style="background:${hex(VERSION_COLOR.v3)}"></span>v3 (broken) <span class="swatch" style="background:${hex(JOB_COLOR)}"></span>Job pod` : ''} · collar: <span class="swatch" style="background:${hex(NS_COLOR.shop)}"></span>shop <span class="swatch" style="background:${hex(NS_COLOR.lab)}"></span>lab</div>
      ${mid ? `<h4>📏 Requests · probes · nodes</h4>
      <div class="btns"><button data-a="big" data-v="big"></button><button data-a="cordon" data-v="cordon"></button>
        <button data-a="leak">🧠 Memory leak</button><button data-a="unready">🚦 Fail readiness</button><button data-a="hang">🧊 Hang a pod</button></div>
      <h4>🔁 Rollout</h4>
      <div class="btns"><button data-a="update" data-v="update"></button><button data-a="bad">💣 Roll out broken v3</button><button data-a="undo">↩️ Undo</button></div>
      <h4>🧺 Jobs · namespace lab</h4>
      <div class="btns"><button data-a="job">🧺 Submit a Job</button>${adv ? '<button data-a="jobs3">🧺 Submit 3 Jobs</button>' : ''}<button data-a="failjob">💥 Submit a failing Job</button></div>` : ''}
      ${adv ? `<h4>🎟️ Kueue</h4>
      <div class="btns"><button data-a="kueue" data-v="kueue"></button><button data-a="borrow" data-v="borrow"></button><button data-a="shopjob">🧺 Job for shop</button></div>
      <h4>📈 Autoscaler</h4>
      <div class="btns"><button data-a="hpa" data-v="hpa"></button><button data-a="load" data-v="load"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Node</th><th>Pods</th><th>CPU requested</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  /** A web pod to experiment on: running, labelled, and passing `test`. */
  pickWeb(test = () => true) {
    const c = this.pods.filter((p) => p.kind === 'web' && p.labelled && p.phase === 'Running' && test(p));
    return c[Math.floor(Math.random() * c.length)] ?? null;
  }

  /** Changes the pod template: the Deployment starts a rolling update to a new (or an old) ReplicaSet. */
  rollTo(tpl, rescue = false) {
    const d = this.deploy;
    if (tpl === d.tpl) return;
    d.prev = d.tpl;
    d.tpl = tpl;
    this.size = this.sizeOf(tpl);
    this.rollout = { at: this.time, rescue };
    this.warned.stall = false;
  }

  action(a, data = {}) {
    const d = this.deploy, toast = (m, k) => this.ctx.toast(m, k);
    const gate = (ok, level) => { if (!ok) toast(`That comes in at ${level}: pick that level on the board.`); return !ok; };
    const midOnly = () => gate(this.mid, 'Intermediate'), advOnly = () => gate(this.adv, 'Advanced');
    // an experiment on one running web pod that passes `test`
    const onPod = (test, f) => { const p = this.pickWeb(test); if (p) f(p); else toast('No running web pod to try that on right now.'); };
    const hpaOwns = () => { if (this.hpa) toast('📈 The HPA owns replicas: it will set its own number at the next check.', 'warn'); };
    switch (a) {
      case 'scale+': if (d.replicas < 10) d.replicas++; hpaOwns(); break;
      case 'scale-': if (d.replicas > 1) d.replicas--; hpaOwns(); break;
      case 'kill': {
        const orphan = this.pods.find((q) => q.kind === 'web' && !q.labelled && q.phase !== 'Terminating');
        if (orphan) { this.terminate(orphan); this.stats.killed++; toast(`💥 Deleted the orphan ${orphan.name}. No controller owned it, so nothing replaces it.`, 'warn'); break; }
        onPod(() => true, (p) => {
          this.terminate(p);
          this.stats.killed++;
          this.killedOwned++;
          toast(`💥 kubectl delete pod ${p.name}: gone for good. The ReplicaSet sees one missing and makes a new pod.`, 'warn');
        });
        break;
      }
      case 'unlabel': onPod(() => true, (p) => {
        p.labelled = false;
        p.bee.collarMat.color.setHex(ORPHAN);
        this.stats.orphaned++;
        toast(`🏷️ ${p.name} lost its app=web label: the Service stops sending to it and the ReplicaSet makes a replacement. It keeps running as an orphan ("Delete a pod" removes it).`, 'warn');
      }); break;
      case 'big': {
        if (midOnly()) break;
        const next = { 1: 2, 2: 4, 4: 1 }[this.size];
        this.rollTo(`${this.version(d.tpl) === 'v3' ? 'v1' : this.version(d.tpl)}:${next}`);
        toast(`📦 Each web pod now requests ${next * CELL_M}m CPU (${next} cell${next > 1 ? 's' : ''}). A new pod template, so this rolls out new pods too.`);
        break;
      }
      case 'cordon': {
        if (midOnly()) break;
        const n = this.nodes[2];
        n.cordoned = !n.cordoned;
        toast(n.cordoned ? '⛔ kubectl cordon node-3: no new pods go there; the ones running stay.' : '✅ kubectl uncordon node-3: it takes new pods again.');
        break;
      }
      case 'leak': onPod((q) => !q.leak, (p) => { p.leak = true; toast(`🧠 ${p.name} starts using more and more memory. Its limit is 256Mi.`, 'warn'); }); break;
      case 'unready': onPod((q) => this.ready(q), (p) => {
        p.unreadyUntil = this.time + 6;
        this.stats.unreadySeen = true;
        toast(`🚦 ${p.name} fails its readiness probe for a while: it leaves the Service's endpoints, but it is not restarted.`, 'warn');
      }); break;
      case 'hang': if (midOnly()) break; onPod((q) => !q.hung, (p) => {
        Object.assign(p, { hung: true, fails: 0 });
        toast(`🧊 ${p.name} is stuck: it fails readiness (no traffic) and liveness. After 3 liveness failures the kubelet restarts it.`, 'warn');
      }); break;
      case 'update': {
        if (midOnly()) break;
        const v = this.version(d.tpl) === 'v1' ? 'v2' : 'v1';
        this.rollTo(`${v}:${this.size}`);
        toast(`🔁 kubectl set image: rolling out ${v}. One new pod first (maxSurge 1); an old one goes only when a new one is ready (maxUnavailable 0).`);
        break;
      }
      case 'bad': if (midOnly()) break; this.rollTo(`v3:${this.size}`); toast('💣 Rolling out v3, which never passes its readiness probe. Watch what happens.', 'warn'); break;
      case 'undo':
        if (midOnly()) break;
        if (!d.prev) { toast('No earlier revision to go back to yet.'); break; }
        toast(`↩️ kubectl rollout undo: back to ${this.version(d.prev)}.`);
        this.rollTo(d.prev, this.version(d.tpl) === 'v3');
        break;
      case 'job': if (!midOnly()) this.submitJob('lab'); break;
      case 'failjob': if (!midOnly()) this.submitJob('lab', true); break;
      case 'jobs3': if (!midOnly()) for (let k = 0; k < 3; k++) this.submitJob('lab'); break;
      case 'shopjob': if (!advOnly()) this.submitJob('shop'); break;
      case 'decode': toast('🔓 echo czNjcmV0 | base64 -d → s3cret. base64 is an encoding, not encryption: anyone who can read the Secret can read the password.', 'warn'); break;
      case 'kueue':
        if (advOnly()) break;
        this.kueue = !this.kueue;
        for (const j of [...this.jobs]) this.removeJob(j);
        toast(this.kueue ? '🎟️ Kueue on: Jobs labelled kueue.x-k8s.io/queue-name start suspended and wait in their LocalQueue. (The yard was cleared.)'
          : '📏 Kueue off: the lab team is limited by a ResourceQuota (requests.cpu 3) instead. (The yard was cleared.)');
        break;
      case 'borrow':
        if (advOnly()) break;
        this.borrow = !this.borrow;
        toast(this.borrow ? '🤝 lab-cq and shop-cq are now in cohort "shared": each may borrow quota the other is not using (up to 3 CPU).' : '🚫 Borrowing off: each ClusterQueue keeps to its own 3 CPU.');
        break;
      case 'hpa':
        if (advOnly()) break;
        this.hpa = !this.hpa;
        this.hpaRecs = [];
        toast(this.hpa ? '📈 HPA on: target 50% CPU, between 2 and 8 replicas.' : '📈 HPA off: replicas stay where they are.');
        break;
      case 'load': if (!advOnly()) this.load = this.load === 'quiet' ? 'busy' : 'quiet'; break;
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
    const d = this.deploy;
    set('replicas', (n) => { n.textContent = d.replicas; });
    set('big', (n) => { n.textContent = `📦 CPU request: ${this.size * CELL_M}m`; });
    set('cordon', (n) => toggle(n, this.nodes[2].cordoned, this.nodes[2].cordoned ? '⛔ node-3 cordoned' : '⛔ Cordon node-3'));
    set('update', (n) => { n.textContent = `🔁 Roll out ${this.version(d.tpl) === 'v1' ? 'v2' : 'v1'}`; });
    set('kueue', (n) => toggle(n, this.kueue, this.kueue ? '🎟️ Kueue: ON' : '🎟️ Kueue: off'));
    set('borrow', (n) => toggle(n, this.borrow, this.borrow ? '🤝 Borrowing: ON' : '🤝 Borrowing: off'));
    set('hpa', (n) => toggle(n, this.hpa, this.hpa ? '📈 HPA: ON' : '📈 HPA: off'));
    set('load', (n) => toggle(n, this.load === 'busy', this.load === 'busy' ? '🔥 Traffic: busy' : '🌙 Traffic: quiet'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('table', (n) => {
      n.innerHTML = this.nodes.map((node) => {
        const pods = new Set(node.used.filter((u) => u));
        const web = [...pods].filter((p) => p.kind === 'web').length, job = pods.size - web;
        return `<tr><td>node-${node.i + 1}${node.cordoned ? ' ⛔' : ''}</td><td>${web} web${job ? ` · ${job} job` : ''}</td><td>${node.used.filter((u) => u).length / 2} / 4</td></tr>`;
      }).join('');
    });
    set('totals', (n) => {
      const s = this.stats;
      const pending = this.pods.filter((p) => p.phase === 'Pending').length;
      const restarts = this.pods.reduce((t, p) => t + p.restarts, 0);
      const jobs = this.jobs.filter((j) => j.state === 'running').length, queued = this.jobs.filter((j) => j.state === 'queued').length;
      n.innerHTML = `web: want <b>${d.replicas}</b> · ready <b>${s.ready}</b> · endpoints <b>${s.endpoints}</b> · served <b>${s.served}</b>${s.failedRequests ? ` · failed ${s.failedRequests}` : ''}` +
        (this.mid ? `<br>Pending <b>${pending}</b> · restarts <b>${restarts}</b> · Jobs running <b>${jobs}</b>${this.adv ? ` · queued <b>${queued}</b>` : ''} · done <b>${s.jobsDone}</b>` : '') +
        (this.adv && this.hpa ? `<br>HPA: CPU ${Math.round(s.utilization * 100)}% of requests (target 50%)` : '') +
        '<br>One cell = 500m CPU requested; a node has 8 cells (4 CPU).';
    });
  }
}
