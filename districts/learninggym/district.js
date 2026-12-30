// The Learning Gym: how a model learns from examples, shown with a small real model training in a gym.
// The practice field = every practice fruit as a dot (across: size, up: colour), with the model's guess for every
// possible fruit painted underneath and its fence (where it is 50% sure) drawn on top. The basket = the training data,
// the lamp = checking each guess, the knob desk = the model's weights, the board = the learning curve, the lever = the
// learning rate, the locked box = the exam (test) fruit. The model and the fruit live in trainer.js, the look in
// models.js, the words in content.js.
//
// Three levels show more of the gym and the Control Room:
//   basic         one fruit at a time (it flies to the field, the lamp checks, the knobs turn), a round, train fast,
//                 a fresh random brain
//   intermediate  + the learning-rate lever, the exam fruit, a new fruit to ask about, whole-basket batches, hiding
//                 the colour
//   advanced      + the bendy model (10 knobs), small, big and lopsided baskets, wrong labels, early stopping, and a
//                 long training run to make it overfit
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import { Brain, basket, EXAM, KNOBS, BASKETS, shuffled } from './trainer.js';
import {
  buildGround, canvasPlane, FIELD, buildFieldStand, makeFruit, buildCrates, buildLamp, DESK, buildDesk, makeDial,
  buildLever, buildExamBox, buildBoardStand,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const DOCK = [-11.5, -3];
const LAMP = [-9.8, -8.5];
const DESKPOS = [0, 3.5];
const LEVER = [-6.5, 4.5];
const EXAMBOX = [8, 4.5];
const BOARD = { x: 12.5, z: -6, w: 7.2, h: 4.4, y: 3.8, ry: -0.5 };
const LEVELS = ['basic', 'intermediate', 'advanced'];

// ---- timing (seconds of simulated time) ----
const T = { fly: 0.75, guess: 0.6, check: 0.6, adjust: 0.6 };
const ROUND_STEP = 0.11;       // per fruit, in an animated round
const FAST = { rounds: 30, time: 3.5 };
const LONG = { rounds: 400, time: 6 };
const AUTO_EVERY = 2.2;
const EARLY_PATIENCE = 12;     // rounds without a better exam score before early stopping stops

// ---- settings ----
const RATES = { tiny: 0.03, good: 0.5, huge: 15 };
const RATE_LABEL = { tiny: '🐢 tiny', good: '🙂 good', huge: '🚀 huge' };
const HIST_MAX = 600;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (v) => `${Math.round(v * 100)}%`;

// ---- the field canvas: where the plot sits in it ----
const FW = 1024, FH = 640;
const PX = { x0: 96, x1: 996, y0: 82, y1: 604 };
const GX = 72, GY = 44;        // the grid the model's guesses are painted from

export default {
  content,
  diagrams,
  build: (ctx) => new LearningGym(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the gym
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🍎 Learn from examples,\nnot rules', '🎛️ Guess, check,\nturn the knobs', '📝 Judge it on fruit\nit never saw'],
    labLook: [0, 5, -6],
    // the Try-it actions a practical runs by itself (each trains or shows something; early stopping is yours to switch)
    autoTry: ['step', 'round', 'fast', 'reset', 'huge', 'exam', 'newfruit', 'batch', 'blind', 'overfit', 'bendy', 'moredata', 'noise', 'lopsided'],
  },
};

class LearningGym {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.seed = 0;
    this.level = 'basic';
    this.flights = [];
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildThings();
    this.buildLabels();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  pick(card, w, h, d, x, y, z, parent = this.g) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0068, far: 30, ...opt });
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
    let seed = 60;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 11]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildThings() {
    const { ctx, G } = this;
    // the practice field
    this.static.add(buildFieldStand(G));
    this.field = canvasPlane(FIELD.w, FIELD.h, FW, FH);
    this.field.mesh.position.set(0, G + FIELD.y, FIELD.z);
    this.field.mesh.rotation.x = -FIELD.tilt;
    this.g.add(this.field.mesh);
    this.field.mesh.updateMatrix();
    ctx.addInteractable(this.field.mesh, 'guess');
    ctx.addCollider(-8.2, FIELD.z - 3.4, 8.2, FIELD.z + 1.6);
    this.small = document.createElement('canvas');
    this.small.width = GX;
    this.small.height = GY;
    this.smallG = this.small.getContext('2d');
    this.img = this.smallG.createImageData(GX, GY);

    // the basket of practice fruit
    this.crates = buildCrates(G);
    for (const c of this.crates) { c.position.x += DOCK[0]; c.position.z += DOCK[1]; this.g.add(c); }
    ctx.addCollider(DOCK[0] - 1.9, DOCK[1] - 1, DOCK[0] + 3.0, DOCK[1] + 1.1);
    this.pick('examples', 4.8, 2.6, 2, DOCK[0] + 0.55, G + 1.3, DOCK[1]);

    // the checking lamp
    const lamp = buildLamp(G);
    lamp.group.position.set(LAMP[0], 0, LAMP[1]);
    this.g.add(lamp.group);
    this.lampMat = lamp.lampMat;
    ctx.addCollider(LAMP[0] - 0.7, LAMP[1] - 0.7, LAMP[0] + 0.7, LAMP[1] + 0.7);
    this.pick('loss', 1.8, 6, 1.8, LAMP[0], G + 3, LAMP[1]);

    // the knob desk
    const desk = buildDesk(G);
    desk.position.set(DESKPOS[0], 0, DESKPOS[1]);
    this.static.add(desk);
    this.dials = new THREE.Group();
    this.g.add(this.dials);
    ctx.addCollider(DESKPOS[0] - DESK.w / 2 - 0.2, DESKPOS[1] - 1.1, DESKPOS[0] + DESK.w / 2 + 0.2, DESKPOS[1] + 1.1);
    this.pick('adjust', DESK.w, 1.8, 2, DESKPOS[0], G + 0.9, DESKPOS[1]);

    // the mistakes chart
    const stand = buildBoardStand(G, BOARD.w, BOARD.h, BOARD.y);
    stand.position.set(BOARD.x, 0, BOARD.z);
    stand.rotation.y = BOARD.ry;
    this.static.add(stand);
    this.chart = canvasPlane(BOARD.w, BOARD.h, 1024, 625);
    this.chart.mesh.position.set(BOARD.x, G + BOARD.y, BOARD.z);
    this.chart.mesh.rotation.y = BOARD.ry;
    this.chart.mesh.translateZ(0.02);
    this.g.add(this.chart.mesh);
    ctx.addInteractable(this.chart.mesh, 'curve');
    ctx.addCollider(BOARD.x - 3.4, BOARD.z - 2, BOARD.x + 3.4, BOARD.z + 1.6);

    // the learning-rate lever and the exam box (Intermediate)
    this.midGroup = new THREE.Group();
    this.g.add(this.midGroup);
    const lever = buildLever(G);
    lever.group.position.set(LEVER[0], 0, LEVER[1]);
    this.midGroup.add(lever.group);
    this.leverHandle = lever.handle;
    this.pick('rate', 3.6, 2.4, 1, LEVER[0], G + 1.2, LEVER[1], this.midGroup);
    const exam = buildExamBox(G);
    exam.position.set(EXAMBOX[0], 0, EXAMBOX[1]);
    this.midGroup.add(exam);
    this.pick('exam', 2.8, 1.8, 1.8, EXAMBOX[0], G + 0.9, EXAMBOX[1], this.midGroup);
    this.midColliders = [
      ctx.addCollider(LEVER[0] - 1.85, LEVER[1] - 0.45, LEVER[0] + 1.85, LEVER[1] + 0.45),
      ctx.addCollider(EXAMBOX[0] - 1.4, EXAMBOX[1] - 0.9, EXAMBOX[0] + 1.4, EXAMBOX[1] + 0.9),
    ];
  }

  buildLabels() {
    const { G } = this;
    this.dockLabel = this.label('', DOCK[0] + 0.55, G + 3.4, DOCK[1], 'examples');
    this.lampLabel = this.label('', LAMP[0], G + 6.4, LAMP[1], 'loss', { scale: 0.0062 });
    this.deskLabel = this.label('', DESKPOS[0], G + 1.95, DESKPOS[1] + 1.2, 'adjust', { scale: 0.0058 });
    this.leverLabel = this.label('', LEVER[0], G + 3.0, LEVER[1], 'rate', { parent: this.midGroup, scale: 0.006 });
    this.examLabel = this.label('🔒 Exam fruit: 40 · never trained on', EXAMBOX[0], G + 2.6, EXAMBOX[1], 'exam', { parent: this.midGroup, scale: 0.006 });
  }

  /** The knobs on the desk: 3 for the straight model, 10 (two rows) for the bendy one. */
  buildDials() {
    for (const d of this.dialList ?? []) d.label.geometry.dispose();
    this.dials.clear();
    const names = KNOBS[this.kind];
    const rows = names.length > 5 ? 2 : 1, per = Math.ceil(names.length / rows), gap = rows > 1 ? 1.75 : 2.6;
    const t = DESK.tilt, baseY = this.G + DESK.topY - 0.2;
    this.dialList = names.map((name, i) => {
      const row = Math.floor(i / per), col = i % per;
      const x = DESKPOS[0] + (col - (per - 1) / 2) * gap;
      const zl = rows > 1 ? (row === 0 ? -0.42 : 0.42) : -0.1;
      const d = makeDial(i === 0 ? 0x8e5cf7 : 0xff9f1c);
      d.group.position.set(x, baseY + 0.1 * Math.cos(t) - zl * Math.sin(t), DESKPOS[1] + 0.1 * Math.sin(t) + zl * Math.cos(t));
      this.dials.add(d.group);
      const lab = this.ctx.makeTextPlane(name, { height: 0.17, fontSize: 48, weight: 700, fg: '#24324a', bg: null, pad: 4 });
      const zl2 = zl + 0.5;
      lab.position.set(x, baseY + 0.09 * Math.cos(t) - zl2 * Math.sin(t), DESKPOS[1] + 0.09 * Math.sin(t) + zl2 * Math.cos(t));
      lab.rotation.x = t - Math.PI / 2;
      this.dials.add(lab);
      return { ...d, label: lab };
    });
  }

  // =====================================================================
  // levels and settings
  // =====================================================================
  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  setLevel(level) {
    this.level = level;
    this.midGroup.visible = this.mid;
    for (const c of this.midColliders) c.off = !this.mid;
    this.kind = 'straight';
    this.basketName = 'normal';
    this.wrong = false;
    this.blind = false;
    this.rate = 'good';
    this.batch = false;
    this.showExam = false;
    this.early = false;
    this.speed = 1;
    this.auto = true;
    this.lastUser = -1e9;
    this.stats = {
      steps: 0, rounds: 0, bestPractice: 0, retrained: 0, tinyRounds: 0, bounces: 0, bestExam: 0, batchRounds: 0,
      blindRounds: 0, newFruit: 0, overfits: 0, fixedByData: 0, noisyRounds: 0, lopsidedSeen: 0, earlyStops: 0, bendyRounds: 0,
    };
    this.buildDials();
    this.newBrain({ quiet: true, first: true });
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  /** A fresh brain with random knobs, on the current basket; training history and the round start again. */
  newBrain({ quiet = false, first = false } = {}) {
    this.stopJob();
    this.brain = new Brain(this.kind, ++this.seed);
    this.brain.blind = this.blind;
    if (this.dialList?.length !== this.brain.w.length) this.buildDials();
    this.fruit = basket(this.basketName, { wrong: this.wrong });
    this.wShow = this.brain.w.slice();
    this.order = shuffled(this.fruit.length);
    this.pos = 0;
    this.round = 0;
    this.hist = [];
    this.record();
    this.afterReset = !first;
    this.warned = {};
    this.best = null;
    this.current = null;
    this.newOne = null;
    this.lastRight = null;
    this.autoWait = 1.5;
    this.lampText = '🎲 A fresh brain: random knobs';
    if (!quiet) this.ctx.toast('🎲 A fresh brain: every knob set at random. Its fence starts in a random place.');
    this.refreshAll();
  }

  /** Practice and exam mistakes and scores, now. */
  measure(w = this.brain.w) {
    return { pl: this.brain.loss(this.fruit, w), el: this.brain.loss(EXAM, w), ps: this.brain.score(this.fruit, w), es: this.brain.score(EXAM, w) };
  }

  record() {
    const m = this.measure();
    const prev = this.hist[this.hist.length - 1];
    this.hist.push(m);
    if (this.hist.length > HIST_MAX) this.hist = this.hist.filter((_, i) => i % 2 === 0 || i === this.hist.length - 1);
    if (prev && this.rate === 'huge' && m.pl > prev.pl + 0.3) {
      this.count('bounces');
      if (!this.warned.bounce) { this.warned.bounce = true; this.say('📈 It overshot! The learning rate is so big that the knobs jump past the right place, and the mistakes go UP.', 'warn'); }
    }
    return m;
  }

  /** A stat goes up (auto training, which runs by itself, does not count). */
  count(key, n = 1) { if (!this.autoRun) this.stats[key] += n; }
  best_(key, v) { if (!this.autoRun) this.stats[key] = Math.max(this.stats[key], Math.round(v * 100)); }
  say(msg, kind) { if (!this.autoRun) this.ctx.toast(msg, kind); }

  // =====================================================================
  // training
  // =====================================================================
  /** One fruit (or, with the whole basket, one batch): the knobs move. Returns what happened. */
  learn() {
    if (this.batch) {
      const r = this.brain.learnBatch(this.fruit, RATES[this.rate]);
      this.pos = this.fruit.length;
      this.afterLearn();
      return { ...r, batch: true };
    }
    const fr = this.fruit[this.order[this.pos]];
    const r = this.brain.learnOne(fr, RATES[this.rate]);
    this.lastRight = r.right;
    this.pos++;
    this.afterLearn();
    return { ...r, fruit: fr };
  }

  afterLearn() {
    this.count('steps');
    this.record();
    if (this.pos >= this.fruit.length) this.endRound();
  }

  endRound() {
    this.pos = 0;
    this.order = shuffled(this.fruit.length);
    this.round++;
    const m = this.hist[this.hist.length - 1];
    const s = this.stats;
    this.count('rounds');
    this.best_('bestPractice', m.ps);
    this.best_('bestExam', m.es);
    if (this.rate === 'tiny') this.count('tinyRounds');
    if (this.batch) this.count('batchRounds');
    if (this.blind) this.count('blindRounds');
    if (this.wrong) this.count('noisyRounds');
    if (this.kind === 'bendy') this.count('bendyRounds');
    if (this.afterReset && m.ps >= 0.9 && !this.autoRun) { this.afterReset = false; s.retrained++; }
    if (this.kind === 'bendy' && m.ps >= 0.95 && m.es <= m.ps - 0.12 && this.round >= 20 && !this.warned.overfit) {
      this.warned.overfit = true;
      this.count('overfits');
      this.say(`🧷 Overfitting! Practice ${pct(m.ps)}, but exam only ${pct(m.es)}: its fence twists round the practice fruit, wrong labels and all.`, 'warn');
    }
    if (this.kind === 'bendy' && this.basketName === 'big' && this.round >= 3 && m.es >= 0.85 && !this.warned.fixed) {
      this.warned.fixed = true;
      this.count('fixedByData');
      this.say(`📦 With 90 fruit the bendy model can't learn them by heart: exam ${pct(m.es)}.`, 'good');
    }
    if (this.basketName === 'lopsided' && this.round >= 3 && m.es < 0.85 && !this.warned.lop) {
      this.warned.lop = true;
      this.count('lopsidedSeen');
      this.say(`⚖️ Practice ${pct(m.ps)}, exam ${pct(m.es)}: it never saw a big fruit, so it gets the big green (sweet) ones wrong.`, 'warn');
    }
    // early stopping: remember the knobs from the best exam round
    if (!this.best || m.es > this.best.es) this.best = { es: m.es, w: this.brain.w.slice(), round: this.round };
    if (this.early && this.job?.rounds > 1 && this.round - this.best.round >= EARLY_PATIENCE) {
      this.brain.w = this.best.w.slice();
      this.wShow = this.brain.w.slice();
      this.record();
      this.count('earlyStops');
      this.say(`⏱️ Early stop: the exam score hasn't beaten round ${this.best.round} for ${EARLY_PATIENCE} rounds, so it went back to those knobs (exam ${pct(this.best.es)}).`, 'good');
      this.stopJob();
    }
  }

  /** Starts a job: `rounds` rounds, `perStep` seconds a fruit (0 = as fast as `time` allows), or one animated fruit. */
  startJob(job) {
    this.stopJob();
    this.job = { t: 0, acc: 0, ...job };
    if (job.type === 'one') this.startOne();
  }

  stopJob() {
    if (this.job?.type === 'one' && this.job.mesh) { this.g.remove(this.job.mesh); }
    this.job = null;
    this.current = null;
    this.autoRun = false;
  }

  /** One fruit, slowly: it flies to its spot, the model guesses, the lamp checks, the knobs turn. */
  startOne() {
    const j = this.job;
    if (this.batch) { j.phase = 'adjust'; j.t = 0; j.before = this.brain.w.slice(); this.learn(); j.after = this.brain.w.slice(); this.lampText = '🧺 Whole basket: one nudge from the average of all its fruit'; return; }
    const fr = this.fruit[this.order[this.pos]];
    j.fruit = fr;
    j.phase = 'fly';
    j.mesh = makeFruit(fr.t);
    j.from = new THREE.Vector3(DOCK[0] + 0.5, this.G + 3, DOCK[1]);
    j.to = this.fieldPoint(fr.s, fr.c, 0.45);
    j.mesh.position.copy(j.from);
    this.g.add(j.mesh);
    this.current = fr;
    this.lampText = `🍎 Next fruit: size ${fr.s.toFixed(2)}, colour ${fr.c.toFixed(2)}`;
  }

  stepOne(dt) {
    const j = this.job;
    j.t += dt;
    if (j.phase === 'fly') {
      const k = Math.min(1, j.t / T.fly), e = k * k * (3 - 2 * k);
      j.mesh.position.lerpVectors(j.from, j.to, e);
      j.mesh.position.y += Math.sin(k * Math.PI) * 2.2;
      j.mesh.rotation.y += dt * 6;
      if (k >= 1) {
        j.phase = 'guess'; j.t = 0;
        j.p = this.brain.p(j.fruit.s, j.fruit.c);
        this.lampText = `🤔 Its guess: ${j.p >= 0.5 ? `sweet, ${pct(j.p)} sure` : `sour, ${pct(1 - j.p)} sure`}`;
        this.lastRight = null;
      }
    } else if (j.phase === 'guess') {
      if (j.t >= T.guess) {
        j.phase = 'check'; j.t = 0;
        const right = (j.p > 0.5) === j.fruit.t;
        this.lastRight = right;
        const mistake = this.brain.mistake(j.fruit);
        this.lampText = `${right ? '✔ Right' : '✘ Wrong'}: the taster said ${j.fruit.t ? 'sweet 😋' : 'sour 😖'} · mistake ${mistake.toFixed(2)}`;
      }
    } else if (j.phase === 'check') {
      if (j.t >= T.check) {
        j.phase = 'adjust'; j.t = 0;
        j.before = this.brain.w.slice();
        this.learn();
        j.after = this.brain.w.slice();
      }
    } else if (j.phase === 'adjust') {
      const k = Math.min(1, j.t / T.adjust), e = k * k * (3 - 2 * k);
      this.wShow = j.before.map((v, i) => v + (j.after[i] - v) * e);
      if (j.mesh) j.mesh.scale.setScalar(Math.max(0.01, 1 - k));
      this.fieldDirty = true;
      if (k >= 1) {
        if (j.mesh) this.g.remove(j.mesh);
        this.wShow = this.brain.w.slice();
        this.current = null;
        if (j.batch && --j.left > 0) { j.mesh = null; this.startOne(); return; }
        const auto = this.autoRun;
        this.job = null;
        this.autoRun = false;
        if (auto) this.autoWait = AUTO_EVERY;
        this.refreshAll();
      }
    }
  }

  /** Rounds of training at a steady pace (perStep) or as fast as the given time allows. */
  stepMany(dt) {
    const j = this.job;
    const n = this.fruit.length;
    const stepsPerSec = j.perStep ? 1 / j.perStep : (j.rounds * (this.batch ? 1 : n)) / j.time;
    j.acc += dt * stepsPerSec;
    let k = Math.floor(j.acc);
    j.acc -= k;
    const goal = j.startRound + j.rounds;
    while (k-- > 0 && this.job === j) {
      const before = this.round;
      const r = this.learn();
      if (r.fruit) this.current = r.fruit;
      if (this.round !== before && this.round >= goal) { this.stopJob(); break; }
    }
    this.wShow = this.brain.w.slice();
    this.fieldDirty = true;
    if (!this.job) {
      this.current = null;
      const m = this.hist[this.hist.length - 1];
      this.lampText = `🏁 Round ${this.round}: practice ${pct(m.ps)} right${this.mid ? `, exam ${pct(m.es)}` : ''}`;
      this.refreshAll();
    } else {
      this.lampText = `⏩ Training… round ${this.round + 1}`;
    }
  }

  /** Where a fruit's dot is on the field, in the district's coordinates (`out` = how far in front of the board). */
  fieldPoint(s, c, out = 0.1) {
    const px = PX.x0 + s * (PX.x1 - PX.x0), py = PX.y1 - c * (PX.y1 - PX.y0);
    const u = (px / FW - 0.5) * FIELD.w, v = (0.5 - py / FH) * FIELD.h;
    return new THREE.Vector3(u, v, out).applyMatrix4(this.field.mesh.matrix);
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.clock += dtReal;
    if (dt > 0) {
      if (this.job?.type === 'one') this.stepOne(dt);
      else if (this.job?.type === 'many') this.stepMany(dt);
      this.autoTick(dt);
      if (this.newOne) { this.newOne.t -= dt; if (this.newOne.t <= 0) { this.newOne = null; this.fieldDirty = true; } }
    }
    this.animate(dtReal);
  }

  /** Auto training: when nobody has touched the controls for a while, it trains a fruit at a time, then starts again. */
  autoTick(dt) {
    if (!this.auto || this.job || this.clock - this.lastUser < 25) return;
    this.autoWait -= dt;
    if (this.autoWait > 0) return;
    const m = this.hist[this.hist.length - 1];
    if (this.round >= 3 && m.ps >= 0.95) { this.newBrain({ quiet: true }); this.autoWait = 2; return; }
    this.autoRun = true;
    this.startJob({ type: 'one' });
    this.autoRun = true;
  }

  animate(dtReal) {
    const t = this.clock;
    // the knobs follow the weights shown
    this.dialList.forEach((d, i) => {
      const w = Math.max(-6, Math.min(6, this.wShow[i] ?? 0));
      const target = -(w / 6) * 2.4;
      d.pivot.rotation.y += (target - d.pivot.rotation.y) * Math.min(1, dtReal * 12);
    });
    // the lamp: green for right, red for wrong, a soft white otherwise
    const col = this.lastRight === true ? 0x2fe08a : this.lastRight === false ? 0xff4d5e : 0xdfe6ee;
    this.lampMat.color.setHex(col);
    this.lampMat.emissive.setHex(this.lastRight === null ? 0x000000 : col);
    this.lampMat.emissiveIntensity = this.lastRight === null ? 0 : 0.9 + Math.sin(t * 10) * 0.2;
    // the lever slides to its notch
    const lx = { tiny: -1.2, good: 0, huge: 1.2 }[this.rate];
    this.leverHandle.position.x += (lx - this.leverHandle.position.x) * Math.min(1, dtReal * 8);
    this.leverHandle.rotation.z = -this.leverHandle.position.x * 0.25;
    // the field and the chart are redrawn at most 20 times a second
    this.drawT = (this.drawT ?? 0) - dtReal;
    if ((this.fieldDirty || this.job) && this.drawT <= 0) {
      this.drawT = 0.05;
      this.fieldDirty = false;
      this.drawField();
      this.drawChart();
      this.lampLabel.setText(this.lampText);
    }
  }

  // =====================================================================
  // the field, the chart and the labels
  // =====================================================================
  drawField() {
    const { g } = this.field;
    const w = this.wShow, b = this.brain;
    g.clearRect(0, 0, FW, FH);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.roundRect(0, 0, FW, FH, 28); g.fill();
    // the model's guess for every possible fruit: pink = sweet, green = sour, deeper = surer
    const vals = [];
    const d = this.img.data;
    for (let j = 0; j <= GY; j++) {
      const row = [];
      for (let i = 0; i <= GX; i++) row.push(b.p(i / GX, 1 - j / GY, w));
      vals.push(row);
    }
    for (let j = 0; j < GY; j++) {
      for (let i = 0; i < GX; i++) {
        const p = b.p((i + 0.5) / GX, 1 - (j + 0.5) / GY, w);
        const k = Math.min(1, Math.abs(p - 0.5) * 2.2), o = (j * GX + i) * 4;
        const [r1, g1, b1] = p >= 0.5 ? [255, 168, 182] : [190, 232, 140];
        d[o] = 255 + (r1 - 255) * k; d[o + 1] = 255 + (g1 - 255) * k; d[o + 2] = 255 + (b1 - 255) * k; d[o + 3] = 255;
      }
    }
    this.smallG.putImageData(this.img, 0, 0);
    const pw = PX.x1 - PX.x0, ph = PX.y1 - PX.y0;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.small, PX.x0, PX.y0, pw, ph);
    // the fence: where it is exactly 50% sure (marching squares over the grid)
    g.strokeStyle = '#24324a';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.setLineDash([18, 12]);
    g.beginPath();
    const X = (i) => PX.x0 + (i / GX) * pw, Y = (j) => PX.y0 + (j / GY) * ph;
    for (let j = 0; j < GY; j++) {
      for (let i = 0; i < GX; i++) {
        const c = [vals[j][i], vals[j][i + 1], vals[j + 1][i + 1], vals[j + 1][i]].map((v) => v - 0.5);
        const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const pts = [];
        for (let e = 0; e < 4; e++) {
          const a = c[e], bb = c[(e + 1) % 4];
          if ((a < 0) !== (bb < 0)) {
            const f = a / (a - bb), [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
            pts.push([X(ax + (bx - ax) * f), Y(ay + (by - ay) * f)]);
          }
        }
        for (let q = 0; q + 1 < pts.length; q += 2) { g.moveTo(pts[q][0], pts[q][1]); g.lineTo(pts[q + 1][0], pts[q + 1][1]); }
      }
    }
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#a9b8cc'; g.lineWidth = 3;
    g.strokeRect(PX.x0, PX.y0, pw, ph);
    const at = (s, c) => [PX.x0 + s * pw, PX.y1 - c * ph];
    // exam fruit: squares (Intermediate, when shown); a cross on the ones it gets wrong
    if (this.showExam && this.mid) {
      for (const f of EXAM) {
        const [x, y] = at(f.s, f.c);
        g.fillStyle = f.t ? '#ff5d73' : '#7cc242';
        g.strokeStyle = '#ffffff'; g.lineWidth = 3;
        g.fillRect(x - 10, y - 10, 20, 20); g.strokeRect(x - 10, y - 10, 20, 20);
        if ((b.p(f.s, f.c, w) > 0.5) !== f.t) {
          g.strokeStyle = '#24324a'; g.lineWidth = 4;
          g.beginPath(); g.moveTo(x - 9, y - 9); g.lineTo(x + 9, y + 9); g.moveTo(x + 9, y - 9); g.lineTo(x - 9, y + 9); g.stroke();
        }
      }
    }
    // practice fruit: dots; a dark ring on the ones it gets wrong; a "?" on wrong labels (Advanced)
    for (const f of this.fruit) {
      const [x, y] = at(f.s, f.c);
      g.fillStyle = f.t ? '#ff5d73' : '#7cc242';
      g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
      if ((b.p(f.s, f.c, w) > 0.5) !== f.t) { g.strokeStyle = '#24324a'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2); g.stroke(); }
      if (f.wrong && this.adv) { g.fillStyle = '#24324a'; g.font = '800 20px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y + 1); }
    }
    // the fruit being trained on, and a new fruit being asked about
    if (this.current) {
      const [x, y] = at(this.current.s, this.current.c);
      g.strokeStyle = '#ffc533'; g.lineWidth = 7;
      g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.stroke();
    }
    if (this.newOne) {
      const [x, y] = at(this.newOne.s, this.newOne.c);
      g.fillStyle = '#ffffff'; g.strokeStyle = '#8e5cf7'; g.lineWidth = 6;
      g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#8e5cf7'; g.font = '800 22px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', x, y + 1);
    }
    // the title, the scores and the axes
    const m = this.measure(w);
    g.textBaseline = 'middle';
    g.fillStyle = '#24324a'; g.textAlign = 'left';
    g.font = '800 40px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText('🍎 The practice field', 34, 42);
    g.textAlign = 'right';
    g.font = '700 32px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillStyle = '#2f7de1';
    g.fillText(this.mid ? `practice ${pct(m.ps)}` : `practice ${pct(m.ps)} right`, this.mid ? 760 : 990, 42);
    if (this.mid) { g.fillStyle = '#e07b00'; g.fillText(`exam ${pct(m.es)}`, 990, 42); }
    g.fillStyle = '#6b7a90';
    g.font = '600 24px "Segoe UI", sans-serif';
    g.textAlign = 'left'; g.fillText('small', PX.x0, FH - 18);
    g.textAlign = 'right'; g.fillText('big', PX.x1, FH - 18);
    g.textAlign = 'center'; g.fillText('size →', (PX.x0 + PX.x1) / 2, FH - 18);
    // the colour scale up the left side
    const grad = g.createLinearGradient(0, PX.y1, 0, PX.y0);
    grad.addColorStop(0, '#7cc242'); grad.addColorStop(0.5, '#ffd23f'); grad.addColorStop(1, '#ff5d73');
    g.fillStyle = grad;
    g.fillRect(PX.x0 - 40, PX.y0, 18, ph);
    g.save(); g.translate(PX.x0 - 62, (PX.y0 + PX.y1) / 2); g.rotate(-Math.PI / 2);
    g.fillStyle = '#6b7a90'; g.textAlign = 'center'; g.fillText('colour: green → red', 0, 0); g.restore();
    this.field.redraw();
  }

  drawChart() {
    const { g, canvas } = this.chart;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d2742';
    g.beginPath(); g.roundRect(0, 0, W, H, 32); g.fill();
    g.strokeStyle = '#ffc533'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = '800 46px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText('📉 Mistakes over time', 36, 56);
    const m = this.hist[this.hist.length - 1];
    g.font = '600 30px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillStyle = '#c9d5e6';
    g.fillText(`round ${this.round + (this.pos ? 1 : 0)} · practice ${pct(m.ps)} right${this.mid ? ` · exam ${pct(m.es)}` : ''}`, 36, 104);
    const x0 = 80, x1 = W - 40, y0 = 140, y1 = H - 60;
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y1); g.lineTo(x1, y1); g.stroke();
    const top = Math.min(3, Math.max(1, ...this.hist.map((h) => Math.max(h.pl, this.mid ? h.el : 0))));
    const n = Math.max(30, this.hist.length - 1);
    const plot = (key, color) => {
      g.strokeStyle = color; g.lineWidth = 6; g.lineJoin = 'round';
      g.beginPath();
      this.hist.forEach((h, i) => {
        const x = x0 + (i / n) * (x1 - x0), y = y1 - Math.min(1, h[key] / top) * (y1 - y0);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.stroke();
    };
    if (this.mid) plot('el', '#ff9f1c');
    plot('pl', '#5aa9ff');
    g.font = '600 26px "Segoe UI", sans-serif';
    g.fillStyle = '#5aa9ff'; g.fillText('— practice', x1 - 330, y0 + 4);
    if (this.mid) { g.fillStyle = '#ff9f1c'; g.fillText('— exam', x1 - 150, y0 + 4); }
    g.fillStyle = '#c9d5e6';
    g.textAlign = 'center'; g.fillText('training steps →', (x0 + x1) / 2, H - 28);
    g.textAlign = 'right'; g.fillText(top.toFixed(1), x0 - 10, y0 + 8); g.fillText('0', x0 - 10, y1);
    this.chart.redraw();
  }

  refreshLabels() {
    const wrongN = this.fruit.filter((f) => f.wrong).length;
    this.dockLabel.setText(`📦 Practice basket: ${this.fruit.length} fruit${wrongN ? ` · ${wrongN} wrong labels` : ''}`);
    this.deskLabel.setText(`🎛️ The knobs (weights): ${this.brain.w.length}${this.adv ? ` · ${this.kind} model` : ''}${this.blind ? ' · colour hidden' : ''}`);
    this.leverLabel.setText(`🚀 Learning rate: ${RATE_LABEL[this.rate]} (${RATES[this.rate]})`);
    this.lampLabel.setText(this.lampText);
  }

  refreshAll() {
    this.fieldDirty = true;
    this.drawField();
    this.drawChart();
    this.refreshLabels();
    this.refreshPanel?.();
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const btn = (a, label, v = '', extra = '') => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}${extra}>${label}</button>`;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🏋️ Train</h4>
      <div class="btns">${btn('step', '▶ Train on one fruit')}${btn('round', '🔁 Train one round')}${btn('fast', `⏩ Train fast (${FAST.rounds} rounds)`)}
        ${btn('reset', '🎲 Reset the brain')}${btn('auto', '', 'auto')}</div>
      ${mid ? `<h4>🚀 Learning rate</h4>
      <div class="btns">${Object.keys(RATES).map((r) => btn('rate', `${RATE_LABEL[r]} (${RATES[r]})`, `rate-${r}`, ` data-r="${r}"`)).join('')}</div>
      <h4>📝 Exam and new fruit</h4>
      <div class="btns">${btn('examToggle', '', 'exam')}${btn('newfruit', '🍑 A new fruit')}</div>
      <h4>🧺 How it learns</h4>
      <div class="btns">${btn('onebyone', '🍎 One fruit at a time', 'one')}${btn('batch', '🧺 Whole basket at once', 'batch')}</div>
      <h4>👀 What it sees</h4>
      <div class="btns">${btn('sees', '👀 Size and colour', 'sees')}${btn('blind', '🙈 Only size (hide the colour)', 'blind')}</div>` : ''}
      ${adv ? `<h4>🧠 Model</h4>
      <div class="btns">${btn('model', '📏 Straight (3 knobs)', 'k-straight', ' data-k="straight"')}${btn('model', '🧠 Bendy (10 knobs)', 'k-bendy', ' data-k="bendy"')}</div>
      <h4>📦 Basket</h4>
      <div class="btns">${Object.keys(BASKETS).map((k) => btn('basket', BASKETS[k].label, `b-${k}`, ` data-b="${k}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${btn('wrongToggle', '', 'wrong')}${btn('earlyToggle', '', 'early')}</div>
      <div class="btns" style="margin-top:6px">${btn('long', `⏳ Train a long time (${LONG.rounds} rounds)`)}${btn('overfit', '🧷 Make it overfit')}</div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns">${btn('speed', '⏸ Pause', 'speed0', ' data-s="0"')}${btn('speed', '1×', 'speed1', ' data-s="1"')}${btn('speed', '2×', 'speed2', ' data-s="2"')}</div>
      <div class="note" data-v="score"></div>
      <table class="stats"><thead><tr><th>Knob</th><th>Setting</th></tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.action(b.dataset.a, b.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  /** Train: one fruit (slowly), the rest of this round, or many rounds fast. */
  train(what, { rounds } = {}) {
    if (what === 'one') { this.startJob({ type: 'one', batch: this.batch, left: 1 }); return; }
    if (what === 'round') {
      if (this.batch) { this.startJob({ type: 'one', batch: true, left: rounds ?? 1 }); return; }
      this.startJob({ type: 'many', rounds: rounds ?? 1, perStep: ROUND_STEP, startRound: this.round });
      return;
    }
    const r = what === 'long' ? LONG : FAST;
    this.startJob({ type: 'many', rounds: rounds ?? r.rounds, time: r.time, startRound: this.round });
  }

  action(a, data = {}) {
    this.lastUser = this.clock;
    if (this.autoRun) this.stopJob();
    const reset = () => this.newBrain({ quiet: true });
    switch (a) {
      case 'step': this.train('one'); break;
      case 'round': this.train('round'); break;
      case 'fast': this.train('fast'); break;
      case 'reset': this.newBrain(); break;
      case 'auto':
        this.auto = !this.auto;
        this.ctx.toast(this.auto ? '🔁 Auto training on: when you leave the controls alone, it trains by itself.' : '⏹️ Auto training off.');
        break;
      case 'rate':
        if (!this.needs('intermediate', 'The learning rate')) break;
        this.rate = data.r;
        this.ctx.toast({ tiny: '🐢 Tiny learning rate: the knobs barely move. Slow!', good: '🙂 Good learning rate.', huge: '🚀 Huge learning rate: every nudge overshoots.' }[data.r]);
        break;
      case 'huge':
        if (!this.needs('intermediate', 'The learning rate')) break;
        this.rate = 'huge';
        this.ctx.toast('🚀 Huge learning rate: watch the fence leap about and the mistakes jump.', 'warn');
        this.train('round');
        break;
      case 'exam': case 'examToggle':
        if (!this.needs('intermediate', 'The exam fruit')) break;
        this.showExam = a === 'exam' ? true : !this.showExam;
        this.ctx.toast(this.showExam ? '📝 Exam fruit shown as squares. A cross marks the ones it gets wrong. It never trains on them.' : '📝 Exam fruit hidden.');
        break;
      case 'newfruit': {
        if (!this.needs('intermediate', 'A new fruit')) break;
        const s = Math.random(), c = Math.random();
        const p = this.brain.p(s, c), truth = c > 0.72 - 0.22 * s - 0.4 / (1 + Math.exp(-(s - 0.62) * 25));
        this.newOne = { s, c, t: 6 };
        this.count('newFruit');
        this.lampText = `🍑 New fruit: it says ${p >= 0.5 ? `sweet (${pct(p)})` : `sour (${pct(1 - p)})`} · taster: ${truth ? 'sweet' : 'sour'} ${(p >= 0.5) === truth ? '✔' : '✘'}`;
        this.lastRight = (p >= 0.5) === truth;
        this.ctx.toast('🍑 A fruit nobody has tasted. The model answers from where it lands; no knob moves.');
        break;
      }
      case 'onebyone': this.batch = false; break;
      case 'batch':
        if (!this.needs('intermediate', 'Whole-basket batches')) break;
        if (!data.v) { this.batch = true; this.ctx.toast('🧺 Whole basket: each round is one steady nudge from the average.'); this.train('round', { rounds: 5 }); break; }
        this.batch = true;
        break;
      case 'sees': this.blind = false; this.brain.blind = false; this.ctx.toast('👀 It sees size and colour again.'); break;
      case 'blind':
        if (!this.needs('intermediate', 'Hiding the colour')) break;
        this.blind = true;
        reset();
        this.ctx.toast('🙈 Colour hidden: it sees only size. Sweet and sour fruit of the same size look the same to it.', 'warn');
        if (!data.v) this.train('fast');
        break;
      case 'model':
        if (!this.needs('advanced', 'The bendy model')) break;
        this.kind = data.k;
        reset();
        break;
      case 'bendy':
        if (!this.needs('advanced', 'The bendy model')) break;
        this.kind = 'bendy';
        reset();
        this.ctx.toast('🧠 The bendy model: 10 knobs, so its fence can curve.');
        this.train('fast');
        break;
      case 'basket':
        if (!this.needs('advanced', 'Other baskets')) break;
        this.basketName = data.b;
        reset();
        break;
      case 'moredata':
        if (!this.needs('advanced', 'More data')) break;
        this.basketName = 'big';
        reset();
        this.ctx.toast('📦 The big basket: 90 fruit.', 'good');
        this.train('fast');
        break;
      case 'lopsided':
        if (!this.needs('advanced', 'The lopsided basket')) break;
        this.basketName = 'lopsided';
        this.showExam = true;
        reset();
        this.ctx.toast('⚖️ The lopsided basket: only small fruit. The exam fruit are shown too.', 'warn');
        this.train('fast');
        break;
      case 'wrongToggle': case 'noise':
        if (!this.needs('advanced', 'Wrong labels')) break;
        this.wrong = a === 'noise' ? true : !this.wrong;
        reset();
        this.ctx.toast(this.wrong ? '🏷️ The tired taster: about one fruit in five has the wrong label (marked "?").' : '🏷️ All labels right again.', this.wrong ? 'warn' : 'good');
        if (a === 'noise') this.train('fast');
        break;
      case 'earlyToggle': case 'early':
        if (!this.needs('advanced', 'Early stopping')) break;
        this.early = a === 'early' ? true : !this.early;
        this.ctx.toast(this.early ? `⏱️ Early stopping on: during long training it stops when the exam score hasn't improved for ${EARLY_PATIENCE} rounds, and keeps the best knobs.` : '⏱️ Early stopping off.');
        break;
      case 'long':
        if (!this.needs('advanced', 'Long training')) break;
        this.train('long');
        break;
      case 'overfit':
        if (!this.needs('advanced', 'Overfitting')) break;
        this.kind = 'bendy';
        this.basketName = 'small';
        this.wrong = true;
        this.showExam = true;
        reset();
        this.ctx.toast(`🧷 Bendy model, a small basket with a few wrong labels, and ${LONG.rounds} rounds. Watch practice and exam.`, 'warn');
        this.train('long');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshAll();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const on = (k, v) => set(k, (n) => { n.className = v ? 'on' : ''; });
    set('auto', (n) => { n.textContent = this.auto ? '🔁 Auto training: ON' : '🔁 Auto training: off'; n.className = this.auto ? 'on' : ''; });
    for (const r of Object.keys(RATES)) on(`rate-${r}`, this.rate === r);
    set('exam', (n) => { n.textContent = this.showExam ? '📝 Exam fruit: shown' : '📝 Show the exam fruit'; n.className = this.showExam ? 'on' : ''; });
    on('one', !this.batch); on('batch', this.batch);
    on('sees', !this.blind); on('blind', this.blind);
    on('k-straight', this.kind === 'straight'); on('k-bendy', this.kind === 'bendy');
    for (const k of Object.keys(BASKETS)) on(`b-${k}`, this.basketName === k);
    set('wrong', (n) => { n.textContent = this.wrong ? '🏷️ Wrong labels: ON' : '🏷️ Wrong labels: off'; n.className = this.wrong ? 'on' : ''; });
    set('early', (n) => { n.textContent = this.early ? '⏱️ Early stopping: ON' : '⏱️ Early stopping: off'; n.className = this.early ? 'on' : ''; });
    for (const s of [0, 1, 2]) on(`speed${s}`, this.speed === s);
    const m = this.hist[this.hist.length - 1];
    set('score', (n) => {
      const s = `Round <b>${this.round}</b> · practice <b>${pct(m.ps)}</b> right` + (this.mid ? ` · exam <b>${pct(m.es)}</b>` : '') +
        ` · average mistake <b>${m.pl.toFixed(2)}</b>${this.job ? ' · training…' : ''}`;
      if (n.innerHTML !== s) n.innerHTML = s;
    });
    set('table', (n) => {
      const s = KNOBS[this.kind].map((k, i) => `<tr><td>${esc(k)}</td><td>${this.brain.w[i] >= 0 ? '+' : ''}${this.brain.w[i].toFixed(2)}</td></tr>`).join('');
      if (n.innerHTML !== s) n.innerHTML = s;
    });
  }
}
