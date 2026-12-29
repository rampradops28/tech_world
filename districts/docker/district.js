// The Docker district: a container harbour with a live, simplified Docker running inside it.
// The crane yard = docker build (the board is the Dockerfile, the stack is the image, one slab per step), the sieve =
// .dockerignore, the warehouse = a registry, ships = hosts, shipping containers = running containers, blue barrels =
// named volumes, the gangway = a published port, the harbour plan board = compose.yaml. The look lives in models.js,
// the words in content.js.
//
// Three levels show more of the harbour and the Control Room:
//   basic         build, run and remove containers on Ship A, publish a port, write files, logs, stop and start
//   intermediate  + code and requirements edits with the build cache, instruction order, .dockerignore,
//                 CMD vs ENTRYPOINT, push to the registry and run on Ship B, volumes, restart policies, crashes
//   advanced      + multi-stage builds, a non-root user, scanning, and a Compose plan (web + db) on Ship B with a
//                 network, a health check, depends_on conditions and compose down with or without -v
//
// What is simplified (and said so on the cards where it matters):
//   - the cache key of a step is a hash of the step before it, the instruction and (for COPY) the version of the
//     files it reads, as in Docker; RUN steps never look outside, as in Docker. The base image is one slab, not its
//     real several layers, and steps that only change settings (WORKDIR, ENV, EXPOSE, USER, CMD) are thin plates
//   - sizes are approximate (python:3.12 about 1 GB, python:3.12-slim about 130 MB) and timings are shortened
//   - without .dockerignore, a log file in the project changes before every build (so COPY . . always misses)
//   - restart back-off starts at about 1 s here and doubles (Docker starts at 100 ms and doubles); the health check
//     runs every second (5 s in the compose example)
//   - only web's port is published; each ship is a separate host, so Ship B's web can use 8080 too
//   - in Compose, web always runs the newest local image (as if `build: .` had just built it); a web container
//     that starts while the database is still "starting" fails to connect and exits with code 1
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  QUAY_X, WATER_Z1, SLOTS, DECK, CONTAINER, buildGround, buildCrane, makeSlab, makeMiniStack, buildBoard, buildRegistry,
  buildShip, buildContainer, buildBarrel, buildGangway, buildVisitor, buildSieve, buildContextPile, buildNetworkRope,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const BOARD = [-21, -11];
const STACK = { final: [-13, -3], build: [-19, -3] };
const CRANE = { x0: -22.8, x1: -9.2, z: -3, h: 9 };
const CONTEXT = [-13, 4.6];
const REGISTRY = [-2, -17];
const SHIP_X = 12.4;
const SHIPS = { A: { z: -12.5, color: 0xd84a3a, name: 'Ship A' }, B: { z: 2.4, color: 0x2f9e5b, name: 'Ship B' } };
const BARRELS = { shopdata: [5.2, -9.4], dbdata: [5.2, 5.6] };
const PLAN = [-3, 5.2];
const STREET = [-1, 9.5];
const SLAB_W = 3.2;

// ---- timing (seconds of simulated time) ----
const CACHED_STEP = 0.3;
const VISIT_EVERY = 1.5;
const WALK = 3.2;              // walking speed of a visitor
const HEALTH_EVERY = 1;        // the database's health check interval
const DB_READY = 3.5;          // how long the database takes to accept connections
const RETRIES = 5;             // failed checks in a row before "unhealthy" (as in the compose example)
const FLIGHT = 1.6;

const IMAGE_COLORS = [0x1e88e5, 0xe53935, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xfdd835];
const DB_COLOR = 0x3f51b5;
const GREEN = 0x2fb36d, AMBER = 0xffb300, RED = 0xe5484d, GREY = 0x8f9aa8;
const POLICIES = ['no', 'on-failure', 'always', 'unless-stopped'];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const hex8 = (n) => n.toString(16).padStart(8, '0');

export default {
  content,
  diagrams,
  build: (ctx) => new DockerDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the harbour
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['📦 A container is a process\n(not a virtual machine)', '🥞 Rarely changed steps first\n(the cache thanks you)', '🛢️ Data lives in volumes\n(containers come and go)'],
    labLook: [2, 1.5, -5],
    // the Try-it actions a practical runs by itself (they only add or replay; the switches are left to you)
    autoTry: ['run', 'build', 'logs', 'editCode', 'args', 'push', 'scan', 'up'],
  },
};

class DockerDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.containers = [];
    this.dying = [];
    this.flyers = [];
    this.visitors = [];
    this.slabs = [];
    this.nextId = 1;

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildYard();
    this.buildRegistry();
    this.buildHarbour();
    this.buildPlan();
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
    let seed = 90;
    for (const [x, z] of [[-27, -22], [-27, 9], [-14, -22]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    // nobody walks on the water
    ctx.addCollider(QUAY_X, -25, 30, WATER_Z1);
  }

  buildYard() {
    const { ctx, G } = this;
    const board = buildBoard(G, { w: 9, h: 5.2, y: 3.5, title: '📄 Dockerfile' });
    board.group.position.set(BOARD[0], 0, BOARD[1]);
    this.g.add(board.group);
    this.board = board;
    ctx.addInteractable(board.face, 'dockerfile');
    ctx.addCollider(BOARD[0] - 4.7, BOARD[1] - 0.3, BOARD[0] + 4.7, BOARD[1] + 0.3);
    const crane = buildCrane(G, CRANE.x0, CRANE.x1, CRANE.z, CRANE.h);
    this.g.add(crane.group);
    this.crane = crane;
    this.pick(this.g, 'build', CRANE.x1 - CRANE.x0, 1.2, 3, (CRANE.x0 + CRANE.x1) / 2, G + CRANE.h, CRANE.z);
    for (const x of [CRANE.x0, CRANE.x1]) for (const s of [-1, 1]) ctx.addCollider(x - 0.5, CRANE.z + s * 2.6 - 0.5, x + 0.5, CRANE.z + s * 2.6 + 0.5);
    for (const [name, [x, z]] of Object.entries(STACK)) {
      ctx.addCollider(x - SLAB_W / 2, z - SLAB_W / 2, x + SLAB_W / 2, z + SLAB_W / 2);
      this.pick(this.g, name === 'final' ? 'image' : 'multistage', SLAB_W, 3, SLAB_W, x, G + 1.5, z);
    }
    this.stackLabel = this.label('', STACK.final[0], G + 5.6, STACK.final[1], 'tags', { scale: 0.0072 });
    this.buildLabel = this.label('🧰 stage "build" (not shipped)', STACK.build[0], G + 5.6, STACK.build[1], 'multistage', { scale: 0.0068 });
    // the build context: a pile of crates, with the .dockerignore sieve in front of it
    this.pile = buildContextPile(G);
    this.pile.group.position.set(CONTEXT[0], 0, CONTEXT[1]);
    this.g.add(this.pile.group);
    this.pick(this.g, 'dockerignore', 4, 1.6, 2.4, CONTEXT[0], G + 0.8, CONTEXT[1]);
    this.sieve = buildSieve(G);
    this.sieve.position.set(CONTEXT[0], 0, CONTEXT[1] - 1.6);
    this.g.add(this.sieve);
    ctx.addCollider(CONTEXT[0] - 2, CONTEXT[1] - 1.8, CONTEXT[0] + 2, CONTEXT[1] + 1.2);
    this.contextLabel = this.label('', CONTEXT[0], G + 3.2, CONTEXT[1], 'dockerignore', { scale: 0.0068 });
  }

  buildRegistry() {
    const { ctx, G } = this;
    const r = buildRegistry(G);
    r.group.position.set(REGISTRY[0], 0, REGISTRY[1]);
    this.g.add(r.group);
    this.registryModel = r;
    this.pick(r.group, 'registry', 10, 5, 6, 0, G + 2.5, 0);
    this.registryCollider = ctx.addCollider(REGISTRY[0] - 5.3, REGISTRY[1] - 3.3, REGISTRY[0] + 5.3, REGISTRY[1] + 3.3);
    this.registrySign = this.label('📚 Registry', REGISTRY[0], G + 6.6, REGISTRY[1] + 3, 'registry', { scale: 0.0095, bg: '#2b6cc4' });
    this.tagsLabel = this.label('', REGISTRY[0] + 6.6, G + 3.2, REGISTRY[1] + 2, 'tags', { scale: 0.0062 });
    this.shelfStacks = [];
  }

  buildHarbour() {
    const { ctx, G, h } = this;
    this.ships = {};
    for (const [id, s] of Object.entries(SHIPS)) {
      const m = buildShip(G, s.color, s.name);
      m.group.position.set(SHIP_X, 0, s.z);
      this.g.add(m.group);
      this.pick(m.group, 'overview', 5.2, 3, 12, 0, G + 0.5, 0);
      const label = this.label('', SHIP_X + 3.6, G + 5.2, s.z + 4.6, 'overview', { scale: 0.0075, bg: hex(s.color) });
      this.ships[id] = { ...s, id, group: m.group, label, images: new Set() };
    }
    // the gangways (published ports), one per ship, shown when a container publishes 8080
    for (const ship of Object.values(this.ships)) {
      ship.gangway = buildGangway();
      this.g.add(ship.gangway);
      const z = ship.z + SLOTS[0][1];
      ship.gangway.setEnds(new THREE.Vector3(QUAY_X - 0.4, G + 0.1, z), new THREE.Vector3(SHIP_X + SLOTS[0][0] - CONTAINER.w / 2, G + DECK + 0.1, z));
      ship.portLabel = this.label('🚪 -p 8080:8000', QUAY_X + 1.2, G + 2.4, z + 1.2, 'ports', { scale: 0.0062 });
      ctx.addInteractable(ship.gangway, 'ports');
    }
    // the volume barrels
    this.barrels = {};
    for (const [name, [x, z]] of Object.entries(BARRELS)) {
      const b = buildBarrel(name === 'dbdata' ? 0x5c6bc0 : 0x1e6fd9);
      b.position.set(x, G, z);
      this.g.add(b);
      ctx.addInteractable(b, 'volumes');
      const collider = ctx.addCollider(x - 0.8, z - 0.8, x + 0.8, z + 0.8);
      const lab = this.label('', x, G + 2.5, z, 'volumes', { scale: 0.0062 });
      this.barrels[name] = { name, group: b, label: lab, collider, pos: new THREE.Vector3(x, G + 1.75, z), exists: false, files: 0 };
    }
    this.policyLabel = this.label('', QUAY_X - 1.5, G + 3.4, SHIPS.A.z - 5, 'restart', { scale: 0.0062 });
    // Compose's network: a rope round web and db on Ship B, and the line web uses to call db by name
    const B = SHIPS.B;
    this.rope = buildNetworkRope(2.6, 7.6);
    this.rope.position.set(SHIP_X + SLOTS[0][0], G + DECK + 0.05, B.z - 0.6);
    this.g.add(this.rope);
    this.ropeLabel = this.label('🕸️ network shop_default', SHIP_X + SLOTS[0][0] - 0.4, G + DECK + 4.6, B.z - 0.6, 'network', { scale: 0.0062, bg: 'rgba(20,166,151,0.92)' });
    this.dbLink = h.makeCable(0x14a697, 0.05, 1.6);
    this.g.add(this.dbLink);
    const slot = (i) => new THREE.Vector3(SHIP_X + SLOTS[i][0], G + DECK + CONTAINER.h, B.z + SLOTS[i][1]);
    this.dbLink.setEnds(slot(0), slot(1), 1.2);
    this.dbLinkLabel = this.label('📞 db:5432', SHIP_X + SLOTS[0][0] - 1.3, G + DECK + 3.6, B.z - 0.6, 'network', { scale: 0.006 });
  }

  buildPlan() {
    const { ctx, G } = this;
    const plan = buildBoard(G, { w: 7.4, h: 5.2, y: 3.4, color: 0x14334f, title: '🗺️ compose.yaml' });
    plan.group.position.set(PLAN[0], 0, PLAN[1]);
    plan.group.rotation.y = 0.25;
    this.g.add(plan.group);
    this.planBoard = plan;
    ctx.addInteractable(plan.face, 'compose');
    this.planCollider = ctx.addCollider(PLAN[0] - 3.8, PLAN[1] - 1, PLAN[0] + 3.8, PLAN[1] + 1);
  }

  // =====================================================================
  // levels
  // =====================================================================
  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Switches the harbour to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.registryModel.group.visible = this.mid;
    this.registrySign.visible = this.mid;
    this.registryCollider.off = !this.mid;
    this.ships.B.group.visible = this.mid;
    this.ships.B.label.visible = this.mid;
    this.sieve.visible = false;
    this.planBoard.group.visible = this.adv;
    this.planCollider.off = !this.adv;
    this.reset();
  }

  /** Clears the harbour and puts every setting back to its starting value for the level. */
  reset() {
    for (const c of [...this.containers]) this.dispose(c);
    for (const d of this.dying) this.dispose(d.c);
    for (const f of this.flyers) this.g.remove(f.mesh);
    for (const v of this.visitors) this.g.remove(v.mesh);
    for (const s of this.shelfStacks) this.registryModel.group.remove(s);
    this.containers = []; this.dying = []; this.flyers = []; this.visitors = []; this.shelfStacks = [];
    this.clearSlabs();
    this.speed = 1;
    this.job = null;
    this.cache = new Set();
    this.images = [];
    this.latest = null;
    this.version = 0;
    this.code = 1; this.req = 1; this.junk = 1;
    this.lastCode = 1; this.lastReq = 1;
    this.badOrder = false;
    this.ignore = true;
    this.entry = false;
    this.multi = false;
    this.nonRoot = false;
    // at Advanced the app gains a dependency that compiles C code, so a single-stage build needs compilers
    this.compilers = this.adv;
    this.portOn = false;
    this.volOn = false;
    this.policy = 'no';
    this.visitT = 0;
    this.visitAlt = 0;
    this.registry = { layers: new Set(), tags: new Map() };
    for (const ship of Object.values(this.ships)) ship.images = new Set();
    for (const b of Object.values(this.barrels)) { b.exists = false; b.files = 0; }
    this.compose = { up: false, cond: 'healthy', downV: false, broken: false };
    this.marks = [];
    this.lastBuild = null;
    this.stats = {
      built: 0, running: 0, served: 0, refused: 0, logsViewed: 0, lostFiles: 0, filesWritten: 0,
      fastRebuild: false, slowRebuild: false, pushed: 0, layersSkipped: 0, pulledB: 0, keptByVolume: 0,
      restarted: 0, stayedDown: 0, argsOk: 0, argsFailed: 0, cacheHits: 0,
      multiBuilt: false, nonRootBuilt: false, scanned: 0, webWaited: false, webCrashedEarly: false,
      unhealthySeen: false, downKeptVolume: 0, downRemovedVolume: 0,
    };
    // the first image is already built: shop:1.0 on Ship A's host
    this.instantBuild();
    this.run('A');
    this.refreshAll();
  }

  // =====================================================================
  // the build: the Dockerfile as data, the cache, the crane
  // =====================================================================
  /** The Dockerfile's steps for the current switches. `reads` = project files a COPY depends on. */
  recipe() {
    const python = this.multi ? '/venv/bin/python' : 'python';
    const end = this.entry ? `ENTRYPOINT ["${python}", "app.py"]` : `CMD ["${python}", "app.py"]`;
    const user = this.nonRoot ? [{ t: 'USER 10001', k: 'meta' }] : [];
    const tail = [...user, { t: 'EXPOSE 8000', k: 'meta' }, { t: end, k: 'meta' }];
    const copyAll = { t: 'COPY . .', k: 'fs', mb: 1, cost: 0.7, reads: ['code', 'req', 'junk'] };
    if (this.multi) {
      return [
        { t: 'FROM python:3.12 AS build', k: 'base', mb: 1020, cost: 2.4, stage: 'build' },
        { t: 'RUN python -m venv /venv', k: 'fs', mb: 20, cost: 1.2, stage: 'build' },
        { t: 'COPY requirements.txt .', k: 'fs', mb: 0.1, cost: 0.5, reads: ['req'], stage: 'build' },
        { t: 'RUN /venv/bin/pip install --no-cache-dir -r requirements.txt', k: 'fs', mb: 60, cost: 5, stage: 'build', pip: true },
        { t: 'FROM python:3.12-slim', k: 'base', mb: 130, cost: 1.5 },
        { t: 'WORKDIR /app', k: 'meta' },
        { t: 'COPY --from=build /venv /venv', k: 'fs', mb: 80, cost: 0.8, from: 'build' },
        copyAll, ...tail,
      ];
    }
    const apt = this.compilers ? [{ t: 'RUN apt-get update && apt-get install -y --no-install-recommends build-essential', k: 'fs', mb: 240, cost: 4 }] : [];
    const pip = { t: 'RUN pip install --no-cache-dir -r requirements.txt', k: 'fs', mb: 60, cost: 5, pip: true };
    const middle = this.badOrder
      ? [copyAll, pip]
      : [{ t: 'COPY requirements.txt .', k: 'fs', mb: 0.1, cost: 0.5, reads: ['req'] }, pip, { ...copyAll, reads: ['code', 'junk'] }];
    return [
      { t: 'FROM python:3.12-slim', k: 'base', mb: 130, cost: 1.5 },
      { t: 'WORKDIR /app', k: 'meta' },
      { t: 'ENV PYTHONUNBUFFERED=1', k: 'meta' },
      ...apt, ...middle, ...tail,
    ];
  }

  /** Works out each step's cache key: the step before it + the instruction + the files it reads. */
  planSteps() {
    const files = { code: this.code, req: this.req, junk: this.ignore ? 0 : this.junk };
    let parent = '';
    const stageEnd = {};
    return this.recipe().map((s) => {
      if (s.k === 'base') parent = 'base';
      const inputs = (s.reads ?? []).map((r) => `${r}=${files[r]}`).join(',') + (s.from ? `from=${stageEnd[s.from]}` : '');
      const key = hex8(hash(`${parent}|${s.t}|${inputs}`));
      parent = key;
      stageEnd[s.stage ?? 'final'] = key;
      return { ...s, key, stage: s.stage ?? 'final', cached: this.cache.has(key) };
    });
  }

  /** The first image, built at once with no crane (it was "built earlier"). */
  instantBuild() {
    const steps = this.planSteps();
    for (const s of steps) { this.cache.add(s.key); s.cached = true; }
    this.lastCode = this.code; this.lastReq = this.req;
    this.finishImage(steps, true);
    this.clearSlabs();
    for (const s of steps) this.placeSlab(s, true);
    this.marks = steps.map(() => 'cached');
  }

  build() {
    if (this.job) { this.ctx.toast('🏗️ The crane is already building. Wait for it to finish.'); return; }
    if (!this.ignore) this.junk++;
    const steps = this.planSteps();
    this.clearSlabs();
    this.job = {
      steps, i: -1, t: 0, dur: this.ignore ? 0.3 : 1.6, slab: null,
      codeChanged: this.code !== this.lastCode, secs: 0,
    };
    this.marks = steps.map(() => null);
    this.ctx.toast(`🏗️ docker build -t shop:1.${this.version + 1} -t shop:latest .  Sending the build context (${this.ignore ? '2 MB' : '180 MB'})…`);
    this.drawBoard();
    this.refreshPanel();
  }

  stepUpdate(dt) {
    const job = this.job;
    job.t += dt;
    job.secs += dt;
    const s = job.steps[job.i];
    if (s && job.slab) {
      // the slab hangs from the hook and comes down onto the stack
      const k = Math.min(1, job.t / job.dur);
      const [x] = STACK[s.stage];
      const y = job.slab.userData.y + (1 - k) * 3.5;
      job.slab.position.y = y;
      this.crane.setHook(x, y + job.slab.scale.y / 2 + 0.2);
    }
    if (job.t < job.dur) return;
    if (s) {
      this.cache.add(s.key);
      this.marks[job.i] = s.cached ? 'cached' : 'rebuilt';
      if (job.slab) job.slab.position.y = job.slab.userData.y;
    }
    job.i++;
    job.t = 0;
    if (job.i >= job.steps.length) { this.endBuild(); return; }
    const next = job.steps[job.i];
    job.dur = next.cached ? CACHED_STEP : (next.k === 'meta' ? 0.35 : next.cost);
    job.slab = this.placeSlab(next, false);
    this.marks[job.i] = 'current';
    this.drawBoard();
    this.refreshStackLabel(next);
  }

  endBuild() {
    const job = this.job;
    this.job = null;
    const steps = job.steps;
    const cached = steps.filter((s) => s.cached).length;
    const pip = steps.find((s) => s.pip);
    this.lastBuild = { secs: job.secs, cached, rebuilt: steps.length - cached };
    this.stats.built++;
    this.stats.cacheHits += cached;
    if (job.codeChanged && pip) {
      if (!this.badOrder && !this.multi && pip.cached) this.stats.fastRebuild = true;
      if (this.badOrder && !pip.cached) this.stats.slowRebuild = true;
    }
    this.lastCode = this.code; this.lastReq = this.req;
    const img = this.finishImage(steps, false);
    if (this.multi && img.mb < 250) this.stats.multiBuilt = true;
    if (this.nonRoot) this.stats.nonRootBuilt = true;
    this.crane.setHook((CRANE.x0 + CRANE.x1) / 2, this.G + CRANE.h - 2);
    this.drawBoard();
    this.refreshAll();
  }

  /** Turns the finished steps into an image: same content, same digest; new content, a new version tag. */
  finishImage(steps, quiet) {
    const final = steps.filter((s) => s.stage === 'final');
    const last = steps[steps.length - 1].key;
    const digest = `sha256:${hex8(hash(last))}${hex8(hash(last + '#'))}`;
    const mb = Math.round(final.filter((s) => s.k !== 'meta').reduce((a, s) => a + s.mb, 0));
    if (this.latest && this.latest.digest === digest) {
      this.ctx.toast(`♻️ Every step came from the cache: the image is the same (${digest.slice(0, 19)}…), so no new version.`, 'good');
      return this.latest;
    }
    this.version = this.images.length ? this.version + 1 : 0;
    const img = {
      tag: `shop:1.${this.version}`, digest, mb, color: IMAGE_COLORS[this.version % IMAGE_COLORS.length],
      layers: final.filter((s) => s.k !== 'meta').map((s) => s.key), entry: this.entry, user: this.nonRoot ? '10001' : 'root',
      multi: this.multi, compilers: this.compilers && !this.multi,
    };
    this.images.push(img);
    this.latest = img;
    this.ships.A.images.add(img.digest);
    if (!quiet) {
      const lb = this.lastBuild;
      this.ctx.toast(`✅ Built ${img.tag} (and moved "latest" to it): ${lb.cached} step${lb.cached === 1 ? '' : 's'} from the cache, ${lb.rebuilt} run again, ${lb.secs.toFixed(1)} s, about ${mb} MB.`, 'good');
    }
    return img;
  }

  clearSlabs() {
    for (const s of this.slabs) { this.g.remove(s); s.material.dispose(); }
    this.slabs = [];
    this.stackTop = { final: this.G + 0.02, build: this.G + 0.02 };
  }

  /** Puts a step's slab on its stack (or, during a build, onto the hook above it). */
  placeSlab(s, instant) {
    const h = s.k === 'meta' ? 0.08 : s.k === 'base' ? (s.mb > 500 ? 1.5 : 0.75) : Math.min(1.1, 0.22 + s.mb / 240);
    const color = s.k === 'base' ? 0x6d7f99 : s.k === 'meta' ? (s.cached ? 0xbfe8cf : 0xffe0b0) : (s.cached ? GREEN : 0xff9f1c);
    const slab = makeSlab(s.k === 'meta' ? SLAB_W + 0.15 : SLAB_W, h, color);
    const [x, z] = STACK[s.stage];
    slab.userData.y = this.stackTop[s.stage] + h / 2;
    this.stackTop[s.stage] += h;
    slab.position.set(x, slab.userData.y + (instant ? 0 : 3.5), z);
    this.g.add(slab);
    this.slabs.push(slab);
    return slab;
  }

  drawBoard() {
    const steps = this.recipe();
    const marks = this.marks.length === steps.length ? this.marks : [];
    const icon = { cached: '✅', rebuilt: '🔨', current: '▶' };
    const hl = { current: 'rgba(255,159,28,0.35)', rebuilt: 'rgba(255,159,28,0.12)' };
    const sub = this.job ? 'building…' : (this.lastBuild ? `last build ${this.lastBuild.secs.toFixed(1)} s` : '');
    this.board.draw(steps.map((s, i) => ({ text: s.t, mark: icon[marks[i]] ?? '', hl: hl[marks[i]] ?? null, dim: s.stage === 'build' })), sub);
  }

  drawPlan() {
    const cond = this.compose.cond === 'healthy' ? 'service_healthy' : 'service_started';
    const lines = [
      'services:', '  web:', '    build: .', '    ports: ["8080:8000"]', '    depends_on:',
      `      db: { condition: ${cond} }`, '    restart: unless-stopped', '  db:', '    image: postgres:17',
      '    volumes: ["dbdata:/var/lib/postgresql/data"]', '    healthcheck:',
      '      test: ["CMD-SHELL", "pg_isready -U shop"]', '      retries: 5', 'volumes:', '  dbdata:',
    ];
    const state = this.compose.up ? 'up' : 'down';
    this.planBoard.draw(lines.map((t, i) => ({ text: t, mark: i === 5 ? '⏳' : '', hl: i === 5 ? 'rgba(20,166,151,0.3)' : null })), `docker compose: ${state}`);
  }

  // =====================================================================
  // containers
  // =====================================================================
  freeSlot(ship, allowed = [0, 1, 2, 3]) {
    return allowed.find((i) => !this.containers.some((c) => c.ship === ship && c.slot === i));
  }

  slotPos(ship, slot) {
    const s = this.ships[ship];
    return new THREE.Vector3(SHIP_X + SLOTS[slot][0], this.G + DECK, s.z + SLOTS[slot][1]);
  }

  /** docker run on a ship: a crane lowers a container, packed from the image, onto a free slot. */
  run(ship, { image = this.latest, name, slot, compose = null, args = null } = {}) {
    if (slot === undefined) slot = this.freeSlot(ship, ship === 'B' ? [2, 3] : [0, 1, 2, 3]);
    if (slot === undefined) { this.ctx.toast(`🚢 ${this.ships[ship].name} is full (4 slots here).`, 'warn'); return null; }
    if (!name) {
      const taken = (n) => this.containers.some((c) => c.ship === ship && c.name === n);
      name = ship === 'A' && !taken('web') && !args ? 'web' : `app-${this.nextId}`;
    }
    const isDb = compose === 'db';
    const m = buildContainer(isDb ? DB_COLOR : image.color);
    const pos = this.slotPos(ship, slot);
    m.group.position.copy(pos);
    m.group.position.y += 6;
    this.g.add(m.group);
    const label = this.ctx.makeLabel('', { scale: 0.0058, far: 26 });
    label.position.set(pos.x, pos.y + CONTAINER.h + 1.0, pos.z);
    this.g.add(label);
    const c = {
      id: this.nextId++, name, ship, slot, image, compose, args, mesh: m, label, pos, drop: 1, files: 0, restarts: 0,
      state: 'running', exitCode: 0, timer: 0, backoff: 1,
      port: (ship === 'A' && name === 'web' && this.portOn) || compose === 'web',
      vol: isDb ? 'dbdata' : (ship === 'A' && this.volOn && !compose ? 'shopdata' : null),
      health: isDb ? 'starting' : null, healthT: 0, fails: 0, policy: compose ? 'unless-stopped' : this.policy,
    };
    this.ctx.addInteractable(m.group, isDb ? 'healthcheck' : compose ? 'compose' : 'image');
    this.ctx.addInteractable(label, isDb ? 'healthcheck' : 'run');
    if (c.vol) {
      const b = this.barrels[c.vol];
      if (!b.exists) { b.exists = true; b.files = 0; }
      else if (b.files > 0 && !isDb) {
        this.stats.keptByVolume++;
        this.ctx.toast(`🛢️ ${name} mounted the volume ${c.vol}: the ${b.files} file${b.files === 1 ? '' : 's'} written earlier are still there.`, 'good');
      }
      c.hose = this.h.makeCable(0x1e6fd9, 0.06, 0.8);
      c.hose.setEnds(b.pos.clone(), pos.clone().add(new THREE.Vector3(-CONTAINER.w / 2, 0.6, 0)), 1.2);
      this.g.add(c.hose);
    }
    if (args) {
      if (image.entry) {
        c.cmd = 'python app.py --debug';
        this.stats.argsOk++;
        this.ctx.toast('🎬 ENTRYPOINT ["python", "app.py"] + --debug → it runs: python app.py --debug', 'good');
      } else {
        // the command cannot be found, so the container never starts (and no restart policy applies to it)
        c.state = 'created';
        c.exitCode = 127;
        this.stats.argsFailed++;
        this.ctx.toast('⛔ CMD was replaced by "--debug": exec: "--debug": executable file not found in $PATH (exit 127). Switch to ENTRYPOINT and build, then try again.', 'bad');
      }
    }
    this.containers.push(c);
    this.refreshContainer(c);
    return c;
  }

  /** docker rm -f: the container goes, and with it every file outside a volume. */
  remove(c, { quiet = false } = {}) {
    const i = this.containers.indexOf(c);
    if (i < 0) return;
    this.containers.splice(i, 1);
    if (c.files > 0) {
      this.stats.lostFiles += c.files;
      if (!quiet) this.ctx.toast(`🗑️ ${c.name} removed: the ${c.files} file${c.files === 1 ? '' : 's'} in its writable layer are gone for good.`, 'bad');
    } else if (!quiet && c.vol === 'shopdata' && this.barrels.shopdata.files > 0) {
      this.ctx.toast(`🛢️ ${c.name} removed, but its files were in the volume shopdata, and the barrel keeps them.`, 'good');
    }
    this.ctx.removeInteractable(c.mesh.group);
    this.ctx.removeInteractable(c.label);
    this.dying.push({ c, t: 0 });
  }

  dispose(c) {
    this.g.remove(c.mesh.group, c.label);
    c.label.dispose();
    if (c.hose) { this.g.remove(c.hose); c.hose.geometry.dispose(); }
    this.ctx.removeInteractable(c.mesh.group);
    this.ctx.removeInteractable(c.label);
  }

  web(ship = 'A') { return this.containers.find((c) => c.ship === ship && (ship === 'A' ? c.name === 'web' : c.compose === 'web')); }
  newest(ship, filter = () => true) { return this.containers.filter((c) => c.ship === ship && !c.compose && filter(c)).sort((a, b) => b.id - a.id)[0]; }

  /** The program exited: the restart policy decides what happens next. */
  exited(c, code) {
    c.state = 'exited';
    c.exitCode = code;
    const restart = c.policy === 'always' || c.policy === 'unless-stopped' || (c.policy === 'on-failure' && code !== 0);
    if (restart) {
      c.state = 'restarting';
      c.timer = c.backoff;
      c.backoff = Math.min(8, c.backoff * 2);
    } else if (!c.compose) {
      this.stats.stayedDown++;
    }
    this.refreshContainer(c);
  }

  // =====================================================================
  // compose
  // =====================================================================
  composeUp() {
    if (this.compose.up) { this.ctx.toast('🗺️ The plan is already up.'); return; }
    if (this.containers.some((c) => c.ship === 'B' && c.slot < 2)) { this.ctx.toast('Ship B\'s first two slots are taken.', 'warn'); return; }
    this.compose.up = true;
    this.compose.waited = false;
    const b = this.barrels.dbdata;
    const reused = b.exists;
    const db = this.run('B', { name: 'shop-db-1', slot: 1, compose: 'db' });
    const web = this.run('B', { name: 'shop-web-1', slot: 0, compose: 'web' });
    db.image = { tag: 'postgres:17' };
    web.state = 'waiting';
    web.timer = this.compose.cond === 'healthy' ? Infinity : 0.6;
    this.ctx.toast(`🗺️ docker compose up -d: network shop_default, volume dbdata${reused ? ' (kept from before, with its rows)' : ' created'}, then db, then web` +
      (this.compose.cond === 'healthy' ? ' once db is healthy.' : ' right after db has started.'));
    this.refreshAll();
  }

  composeDown() {
    if (!this.compose.up) { this.ctx.toast('🗺️ The plan is not up.'); return; }
    for (const c of this.containers.filter((x) => x.compose)) this.remove(c, { quiet: true });
    this.compose.up = false;
    const b = this.barrels.dbdata;
    if (this.compose.downV) {
      b.exists = false; b.files = 0;
      this.stats.downRemovedVolume++;
      this.ctx.toast('🧹 docker compose down -v: containers, network AND the volume dbdata are removed. The rows are gone.', 'bad');
    } else {
      this.stats.downKeptVolume++;
      this.ctx.toast(`🗺️ docker compose down: containers and network removed. The named volume dbdata stays (${b.files} rows).`, 'good');
    }
    this.refreshAll();
  }

  /** The database's health check, every HEALTH_EVERY seconds. */
  healthUpdate(db, dt) {
    db.healthT += dt;
    db.age = (db.age ?? 0) + dt;
    if (db.healthT < HEALTH_EVERY) return;
    db.healthT = 0;
    const before = db.health;
    // it passes once the database accepts connections, unless it was broken on purpose
    if (db.age >= DB_READY && !this.compose.broken) { db.fails = 0; db.health = 'healthy'; }
    else if (++db.fails >= RETRIES) db.health = 'unhealthy';
    if (before !== db.health) {
      if (db.health === 'healthy') this.ctx.toast('❤️ db is healthy: pg_isready answered.', 'good');
      if (db.health === 'unhealthy') {
        this.stats.unhealthySeen = true;
        this.ctx.toast(`💔 db is unhealthy (${RETRIES} failed checks in a row). Docker only reports it: the container keeps running and is not restarted.`, 'bad');
      }
      this.refreshContainer(db);
    }
  }

  // =====================================================================
  // the simulation
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      if (this.job) this.stepUpdate(dt);
      const db = this.containers.find((c) => c.compose === 'db');
      if (db && db.state === 'running') this.healthUpdate(db, dt);
      for (const c of this.containers) this.containerUpdate(c, db, dt);
      this.refreshCompose();
      this.visitT += dt;
      if (this.visitT >= VISIT_EVERY) { this.visitT = 0; this.spawnVisitor(); }
      this.stats.running = this.containers.filter((c) => c.state === 'running').length;
    }
    this.animate(dt, dtReal);
  }

  containerUpdate(c, db, dt) {
    if (c.state === 'restarting') {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.state = 'running';
        c.restarts++;
        c.started = 0;
        if (!c.compose || c.compose === 'web') this.stats.restarted++;
        if (!c.compose) this.ctx.toast(`🔁 ${c.name} was restarted by its policy (${c.policy}). Its files are still there.`, 'good');
        this.refreshContainer(c);
      }
    } else if (c.state === 'waiting' && c.compose === 'web') {
      c.timer -= dt;
      if (this.compose.cond === 'healthy' && db?.health === 'healthy') {
        c.timer = 0;
        this.stats.webWaited = true;
        this.ctx.toast('⏳ db is healthy, so Compose starts web now (condition: service_healthy).', 'good');
      }
      if (c.timer <= 0) { c.state = 'running'; c.started = 0; this.refreshContainer(c); }
    } else if (c.state === 'running' && c.compose === 'web') {
      // web connects to db:5432 as it starts: if the database is not ready yet, it exits with an error
      c.started = (c.started ?? 0) + dt;
      if (c.started > 0.8 && c.started - dt <= 0.8 && db?.health === 'starting') {
        this.stats.webCrashedEarly = true;
        this.ctx.toast('💥 web started before db was ready: "connection refused" → exit 1. Its restart policy tries again.', 'bad');
        this.exited(c, 1);
      }
    }
  }

  /** Someone on the street wants the web app on port 8080: over the gangway if it is published, else turned back. */
  spawnVisitor() {
    const targets = [this.web('A'), this.mid ? this.web('B') : null].filter(Boolean);
    if (!targets.length) return;
    const c = targets[this.visitAlt++ % targets.length];
    const ok = c.port && c.state === 'running';
    const z = this.ships[c.ship].z + SLOTS[0][1];
    const quay = new THREE.Vector3(QUAY_X - 0.9, this.G, z);
    const start = new THREE.Vector3(STREET[0] + (Math.random() - 0.5) * 2, this.G, STREET[1]);
    const path = ok
      ? [start, quay, new THREE.Vector3(SHIP_X + SLOTS[0][0] - CONTAINER.w / 2 - 0.2, this.G + DECK, z)]
      : [start, quay, start.clone().add(new THREE.Vector3(0, 0, 0.5))];
    const mesh = buildVisitor([0xff7043, 0x42a5f5, 0x66bb6a, 0xab47bc, 0xffca28][Math.floor(Math.random() * 5)]);
    mesh.position.copy(start);
    this.g.add(mesh);
    this.visitors.push({ mesh, path, leg: 0, t: 0, ok, c, turned: false });
  }

  visitorArrived(v) {
    if (v.ok) {
      this.stats.served++;
      if (v.c.compose === 'web' && this.barrels.dbdata.exists && this.containers.find((x) => x.compose === 'db')?.health === 'healthy') this.barrels.dbdata.files++;
      this.refreshBarrels();
    }
  }

  animate(dt, dtReal) {
    const t = this.clock;
    for (const c of this.containers) {
      if (c.drop > 0) {
        c.drop = Math.max(0, c.drop - dtReal / 0.8);
        c.mesh.group.position.y = c.pos.y + c.drop * c.drop * 6;
      }
      const lamp = c.mesh.lampMat;
      const blinkOn = Math.sin(t * 8) > 0;
      if (c.state === 'restarting' || c.state === 'waiting' || c.health === 'starting' || c.health === 'unhealthy') {
        lamp.emissiveIntensity = blinkOn ? 2.6 : 0.3;
      } else lamp.emissiveIntensity = c.state === 'running' ? 2.2 : 0.8;
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t += dtReal / 0.9;
      d.c.mesh.group.position.y = d.c.pos.y + d.t * d.t * 7;
      d.c.label.visible = false;
      if (d.c.hose) d.c.hose.visible = false;
      if (d.t >= 1) { this.dispose(d.c); this.dying.splice(i, 1); }
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      f.t = Math.min(1, f.t + dt / FLIGHT);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 5;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flyers.splice(i, 1); f.done(); }
    }
    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      const a = v.path[v.leg], b = v.path[v.leg + 1];
      const len = Math.max(0.01, a.distanceTo(b));
      v.t += dt * WALK / len;
      v.mesh.position.lerpVectors(a, b, Math.min(1, v.t));
      v.mesh.position.y += Math.abs(Math.sin(t * 9 + i)) * 0.08;
      v.mesh.lookAt(b.x, v.mesh.position.y, b.z);
      if (v.t < 1) continue;
      v.leg++;
      v.t = 0;
      if (!v.ok && v.leg === 1 && !v.turned) {
        v.turned = true;
        v.mesh.userData.mat.color.setHex(RED);
        this.stats.refused++;
      }
      if (v.leg >= v.path.length - 1) {
        this.visitorArrived(v);
        this.g.remove(v.mesh);
        v.mesh.userData.mat.dispose();
        this.visitors.splice(i, 1);
      }
    }
    // the Compose network line pulses while web and db both run
    if (this.dbLink.visible) this.dbLink.material.emissiveIntensity = 1.2 + Math.sin(t * 4) * 0.6;
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  refreshAll() {
    for (const c of this.containers) this.refreshContainer(c);
    this.refreshStackLabel();
    this.refreshYard();
    this.refreshRegistry();
    this.refreshShips();
    this.refreshBarrels();
    this.refreshCompose();
    this.drawBoard();
    if (this.adv) this.drawPlan();
    this.refreshPanel();
  }

  refreshContainer(c) {
    const st = {
      running: ['▶ running', GREEN], exited: [`■ exited (${c.exitCode})`, RED], stopped: ['■ stopped', GREY],
      restarting: ['🔁 restarting…', AMBER], waiting: ['⏳ waiting for db', AMBER], created: ['⛔ exit 127', RED],
    }[c.state];
    let color = st[1];
    let text = `${c.compose === 'db' ? '🐘 ' : ''}${c.name}  ${st[0]}`;
    if (c.health && c.state === 'running') {
      text += { starting: '\n⏳ health: starting', healthy: '\n❤️ healthy', unhealthy: '\n💔 unhealthy' }[c.health];
      color = { starting: AMBER, healthy: GREEN, unhealthy: RED }[c.health];
    }
    if (c.cmd) text += `\n${c.cmd}`;
    if (c.files) text += `\n📄 ${c.files} file${c.files === 1 ? '' : 's'}`;
    if (c.vol) text += `\n🛢️ ${c.vol}`;
    c.label.setText(text);
    c.mesh.lampMat.color.setHex(color);
    c.mesh.lampMat.emissive.setHex(color);
    c.mesh.files.children.forEach((f, i) => { f.visible = i < c.files; });
  }

  refreshStackLabel(step) {
    if (step) {
      this.stackLabel.setText(`${step.cached ? '✅ cached' : '🔨 running'}: ${step.t.length > 34 ? step.t.slice(0, 33) + '…' : step.t}`);
      return;
    }
    const img = this.latest;
    if (!img) return;
    this.stackLabel.setText(`🏷️ ${img.tag} · latest\n${img.digest.slice(0, 19)}…\nabout ${img.mb} MB${img.user === 'root' ? '' : ' · user 10001'}`);
  }

  refreshYard() {
    this.sieve.visible = this.mid && this.ignore;
    const n = this.ignore ? 3 : 12;
    this.pile.crates.forEach((c, i) => { c.visible = i < n; });
    this.contextLabel.setText(`📦 build context: ${this.ignore ? '2 MB' : '180 MB'}${this.mid ? (this.ignore ? '\n🚫 .dockerignore: on' : '\n⚠️ no .dockerignore: .git, logs, .env…') : ''}`);
    this.buildLabel.visible = this.multi;
    this.policyLabel.visible = this.mid;
    this.policyLabel.setText(`🔁 restart policy: ${this.policy}`);
  }

  refreshRegistry() {
    const tags = [...this.registry.tags.entries()];
    const lines = tags.filter(([t]) => t !== 'shop:latest').slice(-3).map(([t, img]) => `${t} → ${img.digest.slice(7, 15)}…`);
    const latest = this.registry.tags.get('shop:latest');
    if (latest) lines.push(`shop:latest → ${latest.digest.slice(7, 15)}…`);
    this.tagsLabel.visible = this.mid;
    this.tagsLabel.setText(lines.length ? `🏷️ tags in the registry\n${lines.join('\n')}` : '🏷️ registry: empty\n(push an image)');
  }

  refreshShips() {
    for (const ship of Object.values(this.ships)) {
      const tags = this.images.filter((i) => ship.images.has(i.digest)).map((i) => i.tag);
      ship.label.setText(`🚢 ${ship.name} · host ${ship.id === 'A' ? 1 : 2}\nimages: ${tags.length ? tags.slice(-3).join(', ') : 'none yet'}`);
      const web = this.web(ship.id);
      const show = !!web && web.port && (ship.id === 'A' || this.mid);
      ship.gangway.visible = show;
      ship.portLabel.visible = show;
    }
  }

  refreshBarrels() {
    for (const b of Object.values(this.barrels)) {
      const show = b.exists && (b.name === 'shopdata' ? this.mid : this.adv);
      b.group.visible = show;
      b.label.visible = show;
      b.collider.off = !show;
      if (show) b.label.setText(`🛢️ volume ${b.name}\n${b.files} ${b.name === 'dbdata' ? 'rows' : 'file'}${b.files === 1 ? '' : 's'}`);
    }
  }

  refreshCompose() {
    const up = this.adv && this.compose.up;
    this.rope.visible = up;
    this.ropeLabel.visible = up;
    const web = this.web('B'), db = this.containers.find((c) => c.compose === 'db');
    const linked = up && web?.state === 'running' && db?.state === 'running';
    this.dbLink.visible = linked;
    this.dbLinkLabel.visible = linked;
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🏗️ Crane (docker build)</h4>
      <div class="btns"><button data-a="build" data-v="build">🏗️ Build image</button></div>
      ${mid ? `<h4>📄 Dockerfile</h4>
      <div class="btns"><button data-a="editCode">✏️ Edit app code</button><button data-a="editReq">✏️ Edit requirements</button></div>
      <div class="btns"><button data-a="order" data-v="order"></button><button data-a="ignore" data-v="ignore"></button></div>
      <div class="btns"><button data-a="entry" data-v="entry"></button><button data-a="args">🎬 Run with --debug</button></div>` : ''}
      ${adv ? `<h4>🧱 Image</h4>
      <div class="btns"><button data-a="multi" data-v="multi"></button><button data-a="user" data-v="user"></button><button data-a="scan">🔍 Scan</button></div>` : ''}
      <h4>🚢 Containers on Ship A</h4>
      <div class="btns"><button data-a="rm">−</button><span class="count" data-v="countA"></span><button data-a="run">+</button>
        <button data-a="port" data-v="port"></button></div>
      <div class="btns"><button data-a="write">📝 Write 3 files</button><button data-a="logs">📜 Logs</button><button data-a="stop" data-v="stop"></button></div>
      ${mid ? `<h4>📚 Registry · 🛢️ Volumes · 🔁 Restarts</h4>
      <div class="btns"><button data-a="push">⬆️ Push</button><button data-a="runB">⬇️ Run on Ship B</button><button data-a="rmB">− Ship B</button></div>
      <div class="btns"><button data-a="volume" data-v="volume"></button><button data-a="policy" data-v="policy"></button><button data-a="crash">💥 Crash a container</button></div>` : ''}
      ${adv ? `<h4>🗺️ Compose on Ship B</h4>
      <div class="btns"><button data-a="up">▶ up -d</button><button data-a="down" data-v="down"></button><button data-a="downv" data-v="downv"></button></div>
      <div class="btns"><button data-a="cond" data-v="cond"></button><button data-a="breakdb" data-v="breakdb"></button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Container</th><th>Ship</th><th>State</th><th>Files</th><th>Restarts</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const toast = (m, k) => this.ctx.toast(m, k);
    switch (a) {
      case 'build': this.build(); break;
      case 'run': {
        const c = this.run('A');
        if (c) toast(`▶ docker run -d --name ${c.name}${c.port ? ' -p 8080:8000' : ''}${c.vol ? ' -v shopdata:/app/data' : ''} ${c.image.tag}`);
        break;
      }
      case 'rm': {
        const c = this.newest('A');
        if (c) this.remove(c); else toast('No containers on Ship A to remove.');
        break;
      }
      case 'rmB': { const c = this.newest('B'); if (c) this.remove(c); else toast('No plain containers on Ship B (Compose\'s are removed with "down").'); break; }
      case 'port': {
        this.portOn = !this.portOn;
        const web = this.web('A');
        if (web) {
          // ports are fixed when a container is created, so web is re-created in the same slot
          const slot = web.slot;
          this.remove(web, { quiet: web.files === 0 });
          this.run('A', { name: 'web', slot });
        }
        toast(this.portOn ? '🚪 web re-created with -p 8080:8000: the gangway is down and visitors can come in.' : '🚪 web re-created without -p: visitors reach the quay and turn back.', this.portOn ? 'good' : 'warn');
        break;
      }
      case 'write': {
        const c = this.web('A')?.state === 'running' ? this.web('A') : this.newest('A', (x) => x.state === 'running');
        if (!c) { toast('No running container on Ship A to write in.'); break; }
        this.stats.filesWritten += 3;
        if (c.vol) { this.barrels[c.vol].files += 3; toast(`📝 ${c.name} wrote 3 files to /app/data: they went into the volume ${c.vol}.`); }
        else { c.files += 3; toast(`📝 ${c.name} wrote 3 files into its own writable layer.`); }
        break;
      }
      case 'logs': {
        const c = this.web('A') ?? this.newest('A');
        if (!c) { toast('No container on Ship A.'); break; }
        this.stats.logsViewed++;
        toast(`📜 docker logs ${c.name}: "Listening on 0.0.0.0:8000" · ${this.stats.served} × "GET / 200"${c.restarts ? ` · restarted ${c.restarts}×` : ''}${c.state !== 'running' ? ` · (${c.state})` : ''}`);
        break;
      }
      case 'stop': {
        const c = this.web('A');
        if (!c) { toast('There is no web container (press + to run one).'); break; }
        if (c.state === 'running' || c.state === 'restarting') { c.state = 'stopped'; toast('⏹ docker stop web: SIGTERM, it exits. Stopped by you, so no restart policy starts it again. Its files stay.'); }
        else if (c.state !== 'created') { c.state = 'running'; c.started = 0; toast('▶ docker start web: the same container, with its files, runs again.'); }
        break;
      }
      case 'editCode': this.code++; toast('✏️ You changed app.py. Build to see which steps run again.'); break;
      case 'editReq': this.req++; toast('✏️ You added a package to requirements.txt. Build to see which steps run again.'); break;
      case 'order':
        this.badOrder = !this.badOrder;
        this.marks = [];
        toast(this.badOrder ? '⚠️ Bad order: COPY . . comes before pip install, so any code change reinstalls every package.' : '👍 Good order: requirements first, code last.');
        break;
      case 'ignore': this.ignore = !this.ignore; toast(this.ignore ? '🚫 .dockerignore on: .git, logs and .env stay out of the context.' : '⚠️ .dockerignore off: everything is sent, and a log file changes before each build.'); break;
      case 'entry':
        this.entry = !this.entry;
        this.marks = [];
        toast(`🎬 The last line is now ${this.entry ? 'ENTRYPOINT' : 'CMD'}. Build to put it in the image.`);
        break;
      case 'args': this.run('A', { args: ['--debug'], name: `debug-${this.nextId}` }); break;
      case 'push': this.push(); break;
      case 'runB': this.runB(); break;
      case 'volume': this.volOn = !this.volOn; toast(this.volOn ? '🛢️ New containers get -v shopdata:/app/data. Re-create web (− then +) to give it the volume.' : '🛢️ New containers get no volume.'); break;
      case 'policy': {
        this.policy = POLICIES[(POLICIES.indexOf(this.policy) + 1) % POLICIES.length];
        for (const c of this.containers) if (!c.compose) c.policy = this.policy;
        toast(`🔁 docker update --restart ${this.policy} (every container on Ship A and B)`);
        break;
      }
      case 'crash': {
        const c = this.newest('A', (x) => x.state === 'running') ?? this.newest('B', (x) => x.state === 'running');
        if (!c) { toast('No running container to crash.'); break; }
        toast(`💥 ${c.name} crashed (exit 1). Restart policy: ${c.policy}${c.policy === 'no' ? ', so it stays down.' : ', so Docker starts it again.'}`, 'bad');
        this.exited(c, 1);
        break;
      }
      case 'multi': this.multi = !this.multi; this.marks = []; toast(this.multi ? '🪜 Multi-stage: build in python:3.12 (with compilers), ship python:3.12-slim. Build it.' : '🧱 Single stage on python:3.12-slim, with build-essential installed for the C extension.'); break;
      case 'user': this.nonRoot = !this.nonRoot; this.marks = []; toast(this.nonRoot ? '🛡️ USER 10001 added: build to make a non-root image.' : '👑 No USER line: the container runs as root.'); break;
      case 'scan': this.scan(); break;
      case 'up': if (this.adv) this.composeUp(); break;
      case 'down': this.composeDown(); break;
      case 'downv': this.compose.downV = !this.compose.downV; break;
      case 'cond':
        this.compose.cond = this.compose.cond === 'healthy' ? 'started' : 'healthy';
        toast(this.compose.cond === 'healthy' ? '⏳ depends_on db: condition service_healthy (web waits for the health check).' : '⏳ depends_on db: condition service_started (only the start order). Run down and up to see it.');
        break;
      case 'breakdb': {
        this.compose.broken = !this.compose.broken;
        toast(this.compose.broken ? '💔 The database stops answering pg_isready. Watch its health.' : '🩹 The database answers again.');
        break;
      }
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshAll();
  }

  push() {
    const img = this.latest;
    if (this.job) { this.ctx.toast('Wait for the build to finish.'); return; }
    const mesh = makeMiniStack(img.color);
    const [sx, sz] = STACK.final;
    const shelf = this.registryModel.shelves[this.shelfStacks.length % this.registryModel.shelves.length];
    this.g.add(mesh);
    this.flyers.push({
      mesh, t: 0, from: new THREE.Vector3(sx, this.G + 4, sz), to: shelf.clone().add(new THREE.Vector3(REGISTRY[0], 0, REGISTRY[1])),
      done: () => {
        let pushed = 0, skipped = 0;
        for (const l of img.layers) { if (this.registry.layers.has(l)) skipped++; else { pushed++; this.registry.layers.add(l); } }
        this.registry.tags.delete(img.tag);
        this.registry.tags.set(img.tag, img);
        this.registry.tags.set('shop:latest', img);
        this.stats.pushed++;
        this.stats.layersSkipped += skipped;
        const stand = makeMiniStack(img.color);
        stand.position.copy(shelf);
        stand.scale.setScalar(0.8);
        this.registryModel.group.add(stand);
        this.shelfStacks.push(stand);
        this.ctx.toast(`⬆️ docker push ${img.tag} and shop:latest: ${pushed} layer${pushed === 1 ? '' : 's'} pushed, ${skipped} "Layer already exists".`, 'good');
        this.refreshAll();
      },
    });
    this.ctx.toast(`⬆️ Pushing ${img.tag} to the registry…`);
  }

  runB() {
    const img = this.registry.tags.get('shop:latest');
    if (!img) { this.ctx.toast('⛔ Ship B has no shop image and the registry has none either: push first.', 'bad'); return; }
    if (this.freeSlot('B', [2, 3]) === undefined) { this.ctx.toast('🚢 Ship B\'s free slots are full.', 'warn'); return; }
    const B = this.ships.B;
    if (B.images.has(img.digest)) {
      this.run('B', { image: img });
      this.stats.pulledB++;
      this.ctx.toast(`▶ docker run -d ${img.tag} on Ship B: it already has the image, so nothing is downloaded.`);
      return;
    }
    const mesh = makeMiniStack(img.color);
    this.g.add(mesh);
    this.flyers.push({
      mesh, t: 0, from: new THREE.Vector3(REGISTRY[0], this.G + 2, REGISTRY[1] + 2), to: new THREE.Vector3(SHIP_X, this.G + DECK + 2, B.z + 4),
      done: () => {
        B.images.add(img.digest);
        if (this.run('B', { image: img })) this.stats.pulledB++;
        this.refreshAll();
      },
    });
    this.ctx.toast(`⬇️ Ship B: docker run shop:latest → "Unable to find image locally", pulling ${img.tag}…`);
  }

  scan() {
    const img = this.latest;
    this.stats.scanned++;
    const pkgs = img.multi ? 'about 90' : img.compilers ? 'about 130 (build-essential adds compilers and their libraries)' : 'about 90';
    this.ctx.toast(`🔍 Scanned ${img.tag}: ${pkgs} OS packages to check against known CVEs (illustrative). ` +
      `User: ${img.user === 'root' ? 'root ⚠️ (add USER)' : '10001 ✓'}. Fewer packages, fewer holes to patch.`, img.user === 'root' || img.compilers ? 'warn' : 'good');
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('build', (n) => { n.textContent = this.job ? '🏗️ Building…' : '🏗️ Build image'; n.disabled = !!this.job; });
    set('countA', (n) => { n.textContent = this.containers.filter((c) => c.ship === 'A').length; });
    set('port', (n) => toggle(n, this.portOn, this.portOn ? '🚪 -p 8080:8000: ON' : '🚪 Port: not published'));
    const web = this.web('A');
    set('stop', (n) => { n.textContent = web && web.state !== 'running' ? '▶ Start web' : '⏹ Stop web'; });
    set('order', (n) => toggle(n, !this.badOrder, this.badOrder ? '⚠️ Order: COPY . . first' : '👍 Order: requirements first'));
    set('ignore', (n) => toggle(n, this.ignore, this.ignore ? '🚫 .dockerignore: on' : '🚫 .dockerignore: off'));
    set('entry', (n) => toggle(n, this.entry, this.entry ? '🎬 ENTRYPOINT' : '🎬 CMD'));
    set('multi', (n) => toggle(n, this.multi, this.multi ? '🪜 Multi-stage: on' : '🪜 Multi-stage: off'));
    set('user', (n) => toggle(n, this.nonRoot, this.nonRoot ? '🛡️ USER 10001' : '👑 User: root'));
    set('volume', (n) => toggle(n, this.volOn, this.volOn ? '🛢️ Volume: on' : '🛢️ Volume: off'));
    set('policy', (n) => toggle(n, this.policy !== 'no', `🔁 --restart ${this.policy}`));
    set('down', (n) => { n.textContent = this.compose.downV ? '■ down -v' : '■ down'; });
    set('downv', (n) => toggle(n, this.compose.downV, this.compose.downV ? '🧹 -v: on' : '🧹 -v: off'));
    set('cond', (n) => toggle(n, this.compose.cond === 'healthy', `⏳ ${this.compose.cond === 'healthy' ? 'service_healthy' : 'service_started'}`));
    set('breakdb', (n) => { n.textContent = this.compose.broken ? '🩹 Fix db' : '💔 Break db'; n.className = this.compose.broken ? 'danger' : ''; });
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('table', (n) => {
      const rows = this.containers.slice().sort((a, b) => (a.ship + a.slot).localeCompare(b.ship + b.slot));
      n.innerHTML = rows.map((c) => `<tr><td><span class="swatch" style="background:${hex(c.compose === 'db' ? DB_COLOR : c.image.color)}"></span>${c.name}</td>` +
        `<td>${c.ship}</td><td>${c.state}${c.health && c.state === 'running' ? ` · ${c.health}` : ''}</td><td>${c.vol ? '🛢️' : c.files}</td><td>${c.restarts}</td></tr>`).join('');
    });
    set('totals', (n) => {
      const lb = this.lastBuild;
      n.innerHTML = `Latest image <b>${this.latest?.tag ?? '—'}</b> (about ${this.latest?.mb ?? 0} MB)` +
        (lb ? ` · last build <b>${lb.secs.toFixed(1)} s</b>, ${lb.cached} cached / ${lb.rebuilt} run` : '') +
        ` · visitors in <b>${this.stats.served}</b>, turned back ${this.stats.refused}`;
    });
  }
}
