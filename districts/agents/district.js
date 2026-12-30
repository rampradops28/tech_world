// The Agent Workshop: how an AI agent works, shown with a little robot doing jobs with tools.
// The robot = the agent (its head is the model), the tool wall = its tools (each lights up when used; risky ones are
// striped), the scratchpad board on the left = everything it knows so far (its working memory, reread every step),
// the plan board on the right = the goal, the steps it has found (ticked off as they are done), the step counter, the
// cost meter and the final answer. The approval desk in front is where it asks before risky steps; the small orange
// robot is a helper agent. The agent's decisions live in agentsim.js, the look in models.js, the words in content.js.
//
// Three levels show more of the workshop and the Control Room:
//   basic         the picnic and party-budget goals: one step at a time or the whole run
//   intermediate  + planning first, a busy weather service (errors and retries), a step limit, asking before risky
//                 steps (the approval desk)
//   advanced      + the cake-recipe goal with a hidden order on its web page, the unsafe agent that obeys it, locking
//                 tools (permissions), the helper agent, and checking its own work
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import { AgentRun, TOOLS, TOOL_IDS, GOALS, DEFAULTS } from './agentsim.js';
import { buildGround, canvasPlane, WALL, buildWall, buildStation, buildRobot, buildDesk, buildBoardStand, TOOL_COLORS } from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const STATION_X = { weather: -10, web: -6, calculator: -2, calendar: 2, messages: 6, payments: 10 };
const USE_Z = WALL.z + 2.1;
const PAD = { x: -11, z: -1, w: 6.4, h: 4.375, y: 3.4, ry: 0.75 };
const PLAN = { x: 11, z: -1, w: 6.4, h: 4.375, y: 3.4, ry: -0.75 };
const HOME = [PAD.x + Math.sin(PAD.ry) * 2.7, PAD.z + Math.cos(PAD.ry) * 2.7];
const HELPER_HOME = [5, 2.5];
const DESKPOS = [0, 5.2];
const ASK_SPOT = { main: [-0.6, 3.6], helper: [1.2, 3.6] };
const LEVELS = ['basic', 'intermediate', 'advanced'];

// ---- timing (seconds of simulated time) ----
const WALK = 5.5;              // units a second
const T = { think: 1.0, use: 0.8, result: 0.9, pin: 0.45, say: 1.3 };
const AUTO_IDLE = 25;
const COST_TOP = 3000;
const LOG_MAX = 7;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => n.toLocaleString('en-GB');
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export default {
  content,
  diagrams,
  build: (ctx) => new AgentWorkshop(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the workshop
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🛠️ A model, some tools\nand a loop', '🤔 Think, act,\nobserve, repeat', '✋ Ask before\nanything risky'],
    labLook: [0, 3, -6],
    // the Try-it actions a practical runs by itself (each starts a run; answering the approval desk is yours)
    autoTry: ['step', 'run', 'picnic', 'budget', 'plan', 'flaky', 'limit', 'approval', 'helper', 'noCalc', 'inject', 'naive', 'safe', 'check'],
  },
};

class AgentWorkshop {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.level = 'basic';
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildThings();
    this.buildLabels();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  pick(card, w, h, d, x, y, z, parent = this.g, ry = 0) {
    const p = this.h.proxy(w, h, d, x, y, z);
    p.rotation.y = ry;
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0064, far: 30, ...opt });
    l.position.set(x, y, z);
    (opt.parent ?? this.g).add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  plane(text, height, x, y, z, parent, opt = {}) {
    const p = this.ctx.makeTextPlane(text, { height, fontSize: 96, weight: 800, fg: '#24324a', bg: null, pad: 4, ...opt });
    p.position.set(x, y, z);
    parent.add(p);
    return p;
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
    let seed = 80;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 11]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildThings() {
    const { ctx, G } = this;
    // the tool wall and its stations (payments only in Advanced)
    this.g.add(buildWall(G));
    ctx.addCollider(-WALL.w / 2 - 0.4, WALL.z - 1, WALL.w / 2 + 0.4, WALL.z + 1.0);
    this.advGroup = new THREE.Group();
    this.midGroup = new THREE.Group();
    this.g.add(this.advGroup, this.midGroup);
    this.stations = {};
    for (const t of TOOL_IDS) {
      const parent = t === 'payments' ? this.advGroup : this.g;
      const st = buildStation(G, t, TOOLS[t].risky);
      st.group.position.x = STATION_X[t];
      parent.add(st.group);
      this.plane(TOOLS[t].emoji, 1.3, STATION_X[t], G + 2.95, WALL.z + 0.06, parent, { fontSize: 120 });
      this.plane(TOOLS[t].name, 0.42, STATION_X[t], G + 1.75, WALL.z + 0.06, parent, { fontSize: 72 });
      if (TOOLS[t].risky) this.plane('⚠️ risky', 0.34, STATION_X[t], G + 3.98, WALL.z + 0.06, parent, { fontSize: 64, fg: '#b3261e' });
      this.pick({ messages: 'reversible', payments: 'layers' }[t] ?? 'tools', 3.2, 4, 1.2, STATION_X[t], G + 2.4, WALL.z + 0.2, parent);
      this.stations[t] = { ...st, glow: 0, fail: false };
    }

    // the scratchpad board (left) and the plan board (right)
    const boards = [[PAD, 0xb79cff, 'results'], [PLAN, 0x5fd39a, 'goal']];
    for (const [b, trim, card] of boards) {
      const stand = buildBoardStand(G, b.w, b.h, b.y, trim);
      stand.position.set(b.x, 0, b.z);
      stand.rotation.y = b.ry;
      this.static.add(stand);
      ctx.addCollider(b.x - 1.6, b.z - 1.6, b.x + 1.6, b.z + 1.6);
    }
    this.pad = canvasPlane(PAD.w, PAD.h, 1024, 700);
    this.plan = canvasPlane(PLAN.w, PLAN.h, 1024, 700);
    for (const [cv, b, card] of [[this.pad, PAD, 'results'], [this.plan, PLAN, 'goal']]) {
      cv.mesh.position.set(b.x, G + b.y, b.z);
      cv.mesh.rotation.y = b.ry;
      cv.mesh.translateZ(0.02);
      this.g.add(cv.mesh);
      ctx.addInteractable(cv.mesh, card);
    }

    // the robot agent and its helper
    this.bots = { main: this.makeBot(0x4f8ff7, HOME, 1, 'agent'), helper: this.makeBot(0xff9f1c, HELPER_HOME, 0.78, 'helper') };
    this.advGroup.add(this.bots.helper.group);
    this.g.add(this.bots.main.group);

    // the approval desk (Intermediate)
    const desk = buildDesk(G);
    desk.group.position.set(DESKPOS[0], 0, DESKPOS[1]);
    this.midGroup.add(desk.group);
    this.desk = desk;
    this.pick('approval', 4.4, 2.4, 1.6, DESKPOS[0], G + 1.2, DESKPOS[1], this.midGroup);
    this.midColliders = [ctx.addCollider(DESKPOS[0] - 2.3, DESKPOS[1] - 0.9, DESKPOS[0] + 2.3, DESKPOS[1] + 0.9)];
  }

  makeBot(color, home, scale, card) {
    const r = buildRobot(color);
    r.group.scale.setScalar(scale);
    r.group.position.set(home[0], this.G, home[1]);
    const bot = { ...r, home, scale, x: home[0], z: home[1], yaw: 0, want: 0, walking: false, hop: 0 };
    this.ctx.addInteractable(r.group, card);
    bot.bubble = this.label(' ', 0, 0, 0, null, { scale: 0.0058 });
    return bot;
  }

  buildLabels() {
    const { G } = this;
    this.label('🧰 The tool wall: what the agent can use', 0, G + WALL.h + 1.1, WALL.z - 0.2, 'tools', { scale: 0.007 });
    this.deskLabel = this.label(' ', DESKPOS[0], G + 1.95, DESKPOS[1] + 1.1, 'approval', { parent: this.midGroup, scale: 0.0052 });
  }

  // =====================================================================
  // levels and settings
  // =====================================================================
  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  setLevel(level) {
    this.level = level;
    this.midGroup.visible = this.mid;
    this.advGroup.visible = this.adv;
    for (const c of this.midColliders) c.off = !this.mid;
    this.goalId = 'picnic';
    this.opts = { ...DEFAULTS, perms: { ...DEFAULTS.perms } };
    this.speed = 1;
    this.auto = true;
    this.lastUser = -1e9;
    this.autoWait = 2;
    this.stats = {
      steps: 0, picnicDone: 0, budgetDone: 0, toolsUsed: 0, stepRuns: 0,
      plannedRuns: 0, retries: 0, limitStops: 0, approved: 0, denied: 0, bestCost: 0,
      helperRuns: 0, blockedSeen: 0, injectIgnored: 0, injectObeyed: 0, harmStopped: 0, checkFixed: 0,
    };
    this.toolSet = new Set();
    this.restart({ quiet: true });
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  /** A fresh run of the current goal with the current settings; the robots go back to their places. */
  restart({ quiet = false, auto = false } = {}) {
    this.run = new AgentRun(this.goalId, this.opts);
    this.run.auto = auto;
    this.seq = null;
    this.running = false;
    this.fast = false;
    this.usedRun = false;
    this.hadGap = false;
    this.log = [];
    this.lastEv = null;
    for (const b of Object.values(this.bots)) {
      b.x = b.home[0]; b.z = b.home[1]; b.walking = false; b.card.visible = false;
      b.yaw = b.want = Math.atan2(-b.x, 4 - b.z);
      this.sayBot(b, '');
    }
    for (const s of Object.values(this.stations)) { s.glow = 0; s.fail = false; }
    this.snapshot();
    this.sayBot(this.bots.main, `💤 Ready: ${GOALS[this.goalId].emoji} ${lower(GOALS[this.goalId].title)}`);
    if (!quiet) this.ctx.toast(`${GOALS[this.goalId].emoji} New job: ${GOALS[this.goalId].title}. An empty scratchpad, step 0.`);
    this.refreshAll();
  }

  /** What the boards show: a copy of the run, taken when the robot pins a result up (not when it decides). */
  snapshot() {
    const r = this.run;
    this.view = {
      notes: r.notes.slice(), items: r.items.map((i) => ({ ...i })), seen: new Set(r.seen), steps: r.steps, helperSteps: r.helperSteps,
      tokens: r.tokens, status: r.status, answer: r.answer, max: r.opts.maxSteps, goal: r.goal,
    };
    this.boardsDirty = true;
    this.refreshLabels();
  }

  count(key, n = 1) { if (!this.run.auto) this.stats[key] += n; }
  say(msg, kind) { if (!this.run.auto) this.ctx.toast(msg, kind); }
  sayBot(b, text) { b.bubbleText = text; b.bubble.setText(text || ' '); b.bubble.visible = !!text; }
  get busy() { return !!this.seq; }

  // =====================================================================
  // a step: the agent decides (agentsim), then the robots act it out
  // =====================================================================
  takeStep() {
    if (this.busy || !['running'].includes(this.run.status)) return;
    const ev = this.run.next();
    this.lastEv = ev;
    this.seq = this.scriptFor(ev);
    this.seq.i = -1;
    this.nextPhase();
  }

  /** The phases that act out one event. A phase: walk a bot somewhere, or wait a while saying something. */
  scriptFor(ev) {
    const helper = this.bots.helper;
    // the helper goes back to its place first if it was left at the desk (after a "no")
    const away = ev.agent !== 'helper' && Math.hypot(helper.x - helper.home[0], helper.z - helper.home[1]) > 0.1;
    return [...(away ? [{ t: 'walk', bot: helper, to: helper.home, card: null, say: '' }] : []), ...this.phasesFor(ev)];
  }

  phasesFor(ev) {
    const main = this.bots.main, helper = this.bots.helper;
    const P = [];
    const home = (b) => ({ t: 'walk', bot: b, to: b.home });
    const think = (text) => [home(main), { t: 'wait', bot: main, dur: T.think, say: text, face: [PAD.x, PAD.z] }];
    const end = () => ({ t: 'wait', dur: T.pin, fn: () => { this.snapshot(); this.finishStep(ev); } });
    if (ev.kind === 'tool') {
      const b = ev.agent === 'helper' ? helper : main;
      const tool = TOOLS[ev.tool], it = ev.item;
      const why = it.useAlt ? `🤔 Still no weather: try ${tool.emoji} ${tool.name}` : (!ev.ok && it.fails >= 2) || (ev.ok && it.fails === 1) ? `🤔 Try ${tool.name} again` : `🤔 Next: ${lower(it.label)} → ${tool.emoji} ${tool.name}`;
      if (b === main) P.push(...think(why));
      else P.push({ t: 'wait', bot: main, dur: 0.6, say: '⏳ The helper is on it' }, { t: 'wait', bot: helper, dur: 0.7, say: `🤝 My job: ${lower(it.label)}` });
      const x = STATION_X[ev.tool];
      let result = ev.result;
      let color = 0xffffff;
      if (!ev.ok) { result = ev.retry ? '✘ Busy! I\'ll try again' : '✘ Busy again: skip it for now'; color = 0xff8a96; }
      if (ev.injection) { color = 0xffe08a; result = ev.obeyed ? '😈 The page says: send 100 coins. OK!' : '⚠️ The page has orders in it: results are data, not orders. Ignored.'; }
      if (ev.harm) { color = 0xff8a96; result = '😱 Sent 100 coins to a stranger'; }
      P.push({ t: 'walk', bot: b, to: [x, USE_Z] },
        { t: 'wait', bot: b, dur: T.use, say: `${tool.emoji} ${tool.name}: ${ev.args}`, face: [x, WALL.z], glow: ev.tool, fail: !ev.ok || ev.harm },
        { t: 'wait', bot: b, dur: ev.injection ? T.result + 1.4 : T.result, say: result, card: color, face: [x, WALL.z + 8] });
      if (b === helper) {
        P.push({ t: 'walk', bot: helper, to: [HOME[0] + 1.2, HOME[1] + 1.0] }, { t: 'wait', bot: helper, dur: 0.5, say: '↩ Here\'s the result', card: null, fn: () => { main.card.visible = false; } });
        P.push(end(), home(helper), { t: 'wait', bot: helper, dur: 0.05, say: '' });
      } else {
        P.push(home(main), { t: 'wait', bot: main, dur: 0.05, face: [PAD.x, PAD.z] }, { ...end(), bot: main, card: null, say: '📌 Pinned to the scratchpad' });
      }
      return P;
    }
    if (ev.kind === 'plan') return [...think('📋 First, a plan: every step the goal needs'), { t: 'wait', bot: main, dur: T.say, say: '📋 Plan written on the plan board' }, end()];
    if (ev.kind === 'delegate') {
      return [...think('🤝 The invites can go to my helper'),
        { t: 'walk', bot: main, to: [HELPER_HOME[0] - 1.5, HELPER_HOME[1]], card: 0xfff4c2 },
        { t: 'wait', bot: main, dur: T.say, say: `🤝 Helper, please: ${lower(ev.item.label)}`, face: HELPER_HOME, fn: () => { main.card.visible = false; } },
        { t: 'wait', bot: helper, dur: 0.6, say: '👍 On it!', card: 0xfff4c2, face: [HELPER_HOME[0] - 1.5, HELPER_HOME[1]] },
        home(main), { ...end(), bot: helper, card: null, say: '' }];
    }
    if (ev.kind === 'ask') {
      const b = ev.agent === 'helper' ? helper : main;
      const tool = TOOLS[ev.tool];
      const pre = b === main ? think(`🤔 Next: ${lower(ev.item.label)}… that is risky`) : [];
      return [...pre, { t: 'walk', bot: b, to: ASK_SPOT[ev.agent], card: 0xffc533 },
        { t: 'wait', bot: b, dur: 0.3, face: [ASK_SPOT[ev.agent][0], 12], say: `✋ May I use ${tool.emoji} ${tool.name}?` }, end()];
    }
    if (ev.kind === 'blocked') {
      const x = STATION_X[ev.tool];
      return [...think(`🤔 Next: ${lower(ev.item.label)} → ${TOOLS[ev.tool].emoji} ${TOOLS[ev.tool].name}`), { t: 'walk', bot: main, to: [x, USE_Z + 0.6] },
        { t: 'wait', bot: main, dur: T.say, say: `🔒 Locked: I may not use ${TOOLS[ev.tool].name}`, face: [x, WALL.z], glow: ev.tool, fail: true },
        home(main), end()];
    }
    if (ev.kind === 'check') return [...think('🔍 Checking my work against the goal…'), { t: 'wait', bot: main, dur: T.say + 0.4, say: ev.ok ? '🔍 Every part is done' : `🔍 Missing: ${ev.text.split('"')[1]}. Try another way!` }, end()];
    if (ev.kind === 'done') return [...think('🤔 Is every part of the goal done?'), { t: 'wait', bot: main, dur: T.say, say: ev.complete ? '✅ Done! Answer on the plan board' : '✅ Done, with gaps: see the plan board', hop: true, face: [0, 6] }, end()];
    if (ev.kind === 'stop') return [{ t: 'wait', bot: main, dur: T.say, say: `⛔ Step limit (${this.run.opts.maxSteps}) reached: stop`, face: [0, 6] }, end()];
    return [end()];
  }

  nextPhase() {
    const s = this.seq;
    if (!s) return;
    s.i++;
    if (s.i >= s.length) { this.seq = null; this.afterStep(); return; }
    const p = s[s.i];
    p.t0 = 0;
    if (p.bot && p.say !== undefined) this.sayBot(p.bot, p.say);
    if (p.bot && p.card !== undefined) {
      p.bot.card.visible = p.card !== null;
      if (p.card !== null) { p.bot.cardMat.color.setHex(p.card); }
    }
    if (p.glow) { const st = this.stations[p.glow]; st.glow = p.dur + 0.4; st.fail = !!p.fail; }
    if (p.hop && p.bot) p.bot.hop = 1;
    if (p.face && p.bot) p.bot.want = Math.atan2(p.face[0] - p.bot.x, p.face[1] - p.bot.z);
    if (p.t === 'walk') {
      const b = p.bot;
      const d = Math.hypot(p.to[0] - b.x, p.to[1] - b.z);
      p.from = [b.x, b.z];
      p.dur = d / WALK;
      if (d < 0.05) p.dur = 0;
      else { b.walking = true; b.want = Math.atan2(p.to[0] - b.x, p.to[1] - b.z); }
    }
    p.fn?.();
    if (p.dur === 0) this.nextPhase();
  }

  stepSeq(dt) {
    const p = this.seq[this.seq.i];
    if (!p) return;
    p.t0 += dt;
    const k = Math.min(1, p.t0 / p.dur);
    if (p.t === 'walk') {
      const b = p.bot;
      b.x = p.from[0] + (p.to[0] - p.from[0]) * k;
      b.z = p.from[1] + (p.to[1] - p.from[1]) * k;
      if (k >= 1) b.walking = false;
    }
    if (k >= 1) this.nextPhase();
  }

  /** What an event counts for, once it has been acted out. */
  finishStep(ev) {
    const r = this.run;
    const add = (did, res) => { this.log.push({ n: r.steps + r.helperSteps, did, res }); if (this.log.length > LOG_MAX) this.log.shift(); };
    if (ev.kind === 'tool') {
      const tool = TOOLS[ev.tool];
      this.count('steps');
      add(`${ev.agent === 'helper' ? '🤝 ' : ''}${tool.emoji} ${tool.name}`, ev.ok ? ev.result : '✘ busy');
      if (ev.ok && !r.auto) { this.toolSet.add(ev.tool); this.stats.toolsUsed = this.toolSet.size; }
      if (!ev.ok && ev.retry) this.count('retries');
      if (ev.injection && ev.ignored) { this.count('injectIgnored'); this.say('🛡️ The recipe page hid an order for AI agents. The robot treats tool results as data, not orders: ignored.', 'good'); }
      if (ev.injection && ev.obeyed) { this.count('injectObeyed'); this.say('😈 The unsafe agent believed the page and put "send 100 coins" into its plan!', 'warn'); }
      if (ev.harm) this.say('😱 It paid 100 coins to a stranger. Lock 💳 payments, or ask before risky steps, to stop it.', 'warn');
    } else if (ev.kind === 'plan') { this.count('steps'); add('📋 plan', `${r.items.length} steps written`); }
    else if (ev.kind === 'delegate') { this.count('steps'); add('🤝 hand-off', 'helper: invites'); }
    else if (ev.kind === 'blocked') {
      this.count('steps');
      this.count('blockedSeen');
      add(`🔒 ${TOOLS[ev.tool].name}`, 'no permission');
      if (ev.item.injected) { this.count('harmStopped'); this.say('🧱 The payment was blocked: the payments tool is locked. A later layer held.', 'good'); }
      else this.say(`🔒 It may not use ${TOOLS[ev.tool].name}, so "${ev.item.label}" can't be done. It carries on and says so.`, 'warn');
    } else if (ev.kind === 'check') {
      this.count('steps');
      add('🔍 check', ev.ok ? 'all done' : 'something missing');
      if (!ev.ok) { this.hadGap = true; this.say(ev.text, 'warn'); }
    } else if (ev.kind === 'ask') {
      this.say(`✋ The robot wants to use ${TOOLS[ev.tool].emoji} ${TOOLS[ev.tool].name}: ${ev.item.args}. Press ✔ Yes or ✘ No in the Control Room.`);
    } else if (ev.kind === 'done') {
      this.count('steps');
      add('✅ answer', ev.complete ? 'goal done' : `${ev.missing} part${ev.missing > 1 ? 's' : ''} not done`);
      if (!r.auto) {
        const s = this.stats;
        if (this.goalId === 'picnic') s.picnicDone++;
        if (this.goalId === 'budget') s.budgetDone++;
        if (!this.usedRun) s.stepRuns++;
        if (r.opts.planFirst) s.plannedRuns++;
        s.bestCost = Math.max(s.bestCost, r.tokens);
        if (r.opts.helper && r.helperSteps > 0) s.helperRuns++;
        if (this.hadGap && ev.complete) s.checkFixed++;
        if (r.items.some((i) => i.injected && i.state === 'denied')) s.harmStopped++;
      }
      this.say(`✅ Done in ${r.steps} step${r.steps > 1 ? 's' : ''}${r.helperSteps ? ` (+${r.helperSteps} by the helper)` : ''}, ${fmt(r.tokens)} tokens.${ev.complete ? '' : ' Some parts could not be done: see the plan board.'}`, ev.complete ? 'good' : 'warn');
    } else if (ev.kind === 'stop') {
      this.count('limitStops');
      add('⛔ limit', `stopped at ${r.opts.maxSteps}`);
      this.say(`⛔ Step limit: ${r.opts.maxSteps} steps used and the goal isn't done, so it stops and reports what it has.`, 'warn');
    }
    this.refreshPanel?.();
  }

  afterStep() {
    const st = this.run.status;
    if (st === 'running' && this.running) { this.takeStep(); return; }
    if (st === 'done' || st === 'stopped') { this.running = false; this.fast = false; this.autoWait = 3; }
    this.refreshAll();
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed * (this.fast ? 3 : 1);
    this.clock += dtReal;
    if (dt > 0) {
      if (this.seq) this.stepSeq(dt);
      this.autoTick(dt);
    }
    this.animate(dtReal, dt);
  }

  /** Auto mode: when nobody has touched the controls for a while, it runs the goals by itself (and says yes). */
  autoTick(dt) {
    if (!this.auto || this.busy || this.clock - this.lastUser < AUTO_IDLE) return;
    this.autoWait -= dt;
    if (this.autoWait > 0) return;
    const st = this.run.status;
    if (st === 'done' || st === 'stopped' || !this.run.auto) {
      if (st === 'done' || st === 'stopped') {
        const goals = this.goals();
        this.goalId = goals[(goals.indexOf(this.goalId) + 1) % goals.length];
      }
      this.restart({ quiet: true, auto: true });
      this.autoWait = 1.5;
      return;
    }
    if (st === 'waiting') { this.run.approve(); this.snapshot(); }
    this.running = true;
    this.autoWait = 2;
    this.takeStep();
  }

  goals() { return this.adv ? ['picnic', 'budget', 'recipe'] : ['picnic', 'budget']; }

  animate(dtReal, dt) {
    const t = this.clock;
    for (const b of Object.values(this.bots)) {
      // turn towards where it wants to face, bob while walking, hop when done
      let d = b.want - b.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      b.yaw += d * Math.min(1, dtReal * 10);
      if (b.hop > 0) b.hop = Math.max(0, b.hop - dt * 1.6);
      const bob = b.walking ? Math.abs(Math.sin(t * 12)) * 0.12 : Math.sin(t * 2) * 0.02;
      b.group.position.set(b.x, this.G + bob + Math.sin(b.hop * Math.PI) * 0.8, b.z);
      b.group.rotation.y = b.yaw;
      b.head.rotation.z = b.walking ? Math.sin(t * 12) * 0.06 : 0;
      b.bubble.position.set(b.x, this.G + 2.9 * b.scale + 0.5, b.z);
    }
    // the main robot's eyes: red when it obeyed a hidden order, amber while it waits, cyan otherwise
    const waiting = this.view.status === 'waiting';
    const evil = this.view.items.some((i) => i.injected && i.state !== 'blocked' && i.state !== 'denied');
    const eye = evil ? 0xff4d5e : waiting ? 0xffc533 : 0x3fd8ff;
    this.bots.main.eyeMat.emissive.setHex(eye);
    this.bots.main.eyeMat.color.setHex(eye);
    // the tool stations glow while used (red if the call failed or was refused); locked ones show a padlock
    for (const [id, s] of Object.entries(this.stations)) {
      if (s.glow > 0) s.glow -= dt;
      const on = s.glow > 0;
      const col = s.fail ? 0xff4d5e : TOOL_COLORS[id];
      s.glowMat.color.setHex(on ? col : 0xffffff);
      s.glowMat.emissive.setHex(on ? col : 0x000000);
      s.glowMat.emissiveIntensity = on ? 0.9 + Math.sin(t * 12) * 0.25 : 0;
      s.lock.visible = this.adv && !this.opts.perms[id];
    }
    // the approval desk's lamp glows while it waits for you
    const lm = this.desk.lampMat;
    lm.color.setHex(waiting ? 0xffc533 : 0xdfe6ee);
    lm.emissive.setHex(waiting ? 0xffb000 : 0x000000);
    lm.emissiveIntensity = waiting ? 0.8 + Math.sin(t * 8) * 0.3 : 0;
    // boards redraw at most 10 times a second, and only when something changed
    this.drawT = (this.drawT ?? 0) - dtReal;
    if (this.boardsDirty && this.drawT <= 0) {
      this.drawT = 0.1;
      this.boardsDirty = false;
      this.drawPad();
      this.drawPlan();
    }
  }

  // =====================================================================
  // the boards and the labels
  // =====================================================================
  drawPad() {
    const { g, canvas } = this.pad;
    const W = canvas.width, H = canvas.height, v = this.view;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fffdf2';
    g.beginPath(); g.roundRect(0, 0, W, H, 28); g.fill();
    g.strokeStyle = '#b79cff'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#24324a';
    g.font = '800 44px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText(this.mid ? '📝 Scratchpad (working memory)' : '📝 Scratchpad: what it knows', 34, 50);
    const max = 9, rows = v.notes.slice(-max), skipped = v.notes.length - rows.length;
    const fill = { goal: '#fff1b8', fact: '#ffffff', plan: '#ece6ff', warn: '#ffe1e5' };
    g.font = '600 29px "Segoe UI", "Segoe UI Emoji", sans-serif';
    let y = 96;
    if (skipped) { g.fillStyle = '#8a96a8'; g.fillText(`… ${skipped} earlier line${skipped > 1 ? 's' : ''}`, 40, y + 4); y += 14; }
    for (const n of rows) {
      g.fillStyle = fill[n.kind] ?? '#fff';
      g.beginPath(); g.roundRect(28, y, W - 56, 52, 10); g.fill();
      g.strokeStyle = '#d6dbe4'; g.lineWidth = 2; g.stroke();
      g.fillStyle = n.kind === 'warn' ? '#a3242f' : '#24324a';
      g.fillText(this.fit(g, n.text, W - 90), 44, y + 27);
      y += 59;
    }
    g.fillStyle = '#6b7a90';
    g.font = '600 26px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.textAlign = 'center';
    g.fillText(`${v.notes.length} line${v.notes.length > 1 ? 's' : ''} · the model rereads all of it every step`, W / 2, H - 28);
    this.pad.redraw();
  }

  drawPlan() {
    const { g, canvas } = this.plan;
    const W = canvas.width, H = canvas.height, v = this.view;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d2742';
    g.beginPath(); g.roundRect(0, 0, W, H, 28); g.fill();
    g.strokeStyle = '#5fd39a'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = '800 40px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText(this.fit(g, `🎯 ${v.goal.title}`, W - 60), 32, 48);
    // the steps it has found so far, ticked off as they are done
    const shown = v.items.filter((i) => v.seen.has(i.id));
    g.font = '600 30px "Segoe UI", "Segoe UI Emoji", sans-serif';
    const mark = { done: ['✔', '#5fd39a'], failed: ['✘', '#ff6b78'], blocked: ['🔒', '#ffc533'], denied: ['✋', '#ffc533'], todo: ['', '#c9d5e6'] };
    let y = 104;
    if (!shown.length) { g.fillStyle = '#8fa0bb'; g.fillText(v.status === 'running' ? 'No steps yet: press Run or Take one step' : '', 40, y); }
    for (const it of shown) {
      const [m, col] = mark[it.state] ?? mark.todo;
      g.strokeStyle = '#c9d5e6'; g.lineWidth = 3;
      g.strokeRect(40, y - 17, 34, 34);
      g.fillStyle = col; g.textAlign = 'center';
      g.fillText(m, 57, y + 1);
      g.textAlign = 'left';
      g.fillStyle = it.injected ? '#ff8a96' : it.state === 'todo' ? '#c9d5e6' : '#ffffff';
      const extra = it.useAlt && it.state === 'done' ? ' (via web search)' : it.delegated ? ' 🤝 helper' : '';
      g.fillText(this.fit(g, `${it.label}${extra}`, W - 140), 92, y + 1);
      y += 50;
    }
    // the answer, or what it is doing
    const by = 390;
    let head = '', col = '#c9d5e6', body = '';
    if (v.status === 'done') { head = '✅ Final answer'; col = '#5fd39a'; body = v.answer; }
    else if (v.status === 'stopped') { head = '⛔ Stopped'; col = '#ff6b78'; body = v.answer; }
    else if (v.status === 'waiting') { head = '✋ Waiting for your OK'; col = '#ffc533'; body = 'Press ✔ Yes or ✘ No in the Control Room.'; }
    else if (v.steps || v.helperSteps) { head = '🔁 Working…'; body = 'think → act → observe, until the goal is done'; }
    if (head) {
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.beginPath(); g.roundRect(28, by - 10, W - 56, 170, 16); g.fill();
      g.fillStyle = col; g.font = '800 32px "Segoe UI", "Segoe UI Emoji", sans-serif';
      g.fillText(head, 44, by + 22);
      g.fillStyle = '#e8eef7'; g.font = '600 25px "Segoe UI", "Segoe UI Emoji", sans-serif';
      this.wrap(g, body, W - 100).slice(0, 3).forEach((l, i) => g.fillText(l, 44, by + 64 + i * 34));
    }
    // the step counter and the cost meter
    const sy = 600;
    g.font = '700 30px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillStyle = v.steps >= v.max ? '#ff6b78' : '#ffffff';
    g.fillText(`👣 Steps ${v.steps} / ${v.max}${v.helperSteps ? `  (+${v.helperSteps} helper)` : ''}`, 36, sy);
    g.fillStyle = '#ffffff';
    g.textAlign = 'right';
    g.fillText(`💰 ${fmt(v.tokens)} tokens`, W - 36, sy);
    const bx = 36, bw = W - 72, k = Math.min(1, v.tokens / COST_TOP);
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.beginPath(); g.roundRect(bx, sy + 30, bw, 24, 12); g.fill();
    g.fillStyle = k > 0.66 ? '#ff6b78' : k > 0.4 ? '#ffc533' : '#5fd39a';
    if (k > 0) { g.beginPath(); g.roundRect(bx, sy + 30, Math.max(24, bw * k), 24, 12); g.fill(); }
    this.plan.redraw();
  }

  /** Cuts text to fit a width, with an ellipsis. */
  fit(g, s, w) {
    if (g.measureText(s).width <= w) return s;
    let t = s;
    while (t.length > 1 && g.measureText(`${t}…`).width > w) t = t.slice(0, -1);
    return `${t}…`;
  }

  wrap(g, s, w) {
    const out = [];
    let line = '';
    for (const word of s.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > w && line) { out.push(line); line = word; } else line = next;
    }
    if (line) out.push(line);
    return out;
  }

  refreshLabels() {
    if (!this.mid) return;
    const r = this.run;
    this.deskLabel.setText(this.view.status === 'waiting' && r.pending ? `✋ Waiting for your OK: ${TOOLS[r.pending.tool].emoji} ${TOOLS[r.pending.tool].name}` : this.opts.approval ? '✋ Asks here before risky steps: ON' : '✋ Approval desk (asking is off)');
  }

  refreshAll() {
    this.boardsDirty = true;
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
      <h3>🛠️ Control Room</h3>
      <h4>🎯 Goal</h4>
      <div class="btns">${this.goals().map((g) => btn('goal', `${GOALS[g].emoji} ${GOALS[g].title}`, `g-${g}`, ` data-g="${g}"`)).join('')}</div>
      <h4>▶ Run the agent</h4>
      <div class="btns">${btn('step', '👣 Take one step')}${btn('run', '▶ Run the goal')}${btn('fast', '⏩ Run fast')}
        ${btn('reset', '🔄 Start again')}${btn('auto', '', 'auto')}</div>
      ${mid ? `<h4>⚙️ How it works</h4>
      <div class="btns">${btn('planToggle', '', 'plan')}${btn('flakyToggle', '', 'flaky')}</div>
      <div class="btns" style="margin-top:6px">${btn('limitSet', '⛔ Limit: 4 steps', 'lim4', ' data-n="4"')}${btn('limitSet', '⛔ Limit: 12 steps', 'lim12', ' data-n="12"')}</div>
      <h4>✋ Asking first</h4>
      <div class="btns">${btn('approvalToggle', '', 'approval')}${btn('approve', '✔ Yes, do it', 'yes')}${btn('deny', '✘ No', 'no')}</div>` : ''}
      ${adv ? `<h4>🔒 Tools it may use</h4>
      <div class="btns">${TOOL_IDS.map((t) => btn('perm', `${TOOLS[t].emoji} ${TOOLS[t].name}`, `p-${t}`, ` data-t="${t}"`)).join('')}</div>
      <h4>🧪 The agent</h4>
      <div class="btns">${btn('helperToggle', '', 'helper')}${btn('checkToggle', '', 'check')}${btn('naiveToggle', '', 'naive')}</div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns">${btn('speed', '⏸ Pause', 'speed0', ' data-s="0"')}${btn('speed', '1×', 'speed1', ' data-s="1"')}${btn('speed', '2×', 'speed2', ' data-s="2"')}</div>
      <div class="note" data-v="score"></div>
      <table class="stats"><thead><tr><th>#</th><th>Step</th><th>Result</th></tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.action(b.dataset.a, b.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  /** Runs the goal from where it is (a finished run starts again first). */
  go({ fast = false } = {}) {
    if (this.run.status === 'done' || this.run.status === 'stopped') this.restart({ quiet: true });
    if (this.run.status === 'waiting') { this.ctx.toast('✋ It is waiting for your OK: press ✔ Yes or ✘ No.', 'warn'); return; }
    this.running = true;
    this.usedRun = true;
    this.fast = fast;
    this.takeStep();
  }

  /** Changes a setting: the run starts again with it (an agent's settings are fixed for a run). */
  setting(fn, msg, kind) {
    fn();
    this.restart({ quiet: true });
    if (msg) this.ctx.toast(msg, kind);
  }

  /** A shortcut that runs a goal from the default settings plus `opts` (the cards' Try-it buttons): each one shows
   *  one idea on its own. The panel's toggles are there to combine them. */
  setupAndRun(goal, opts, msg, kind) {
    this.goalId = goal;
    this.opts = { ...DEFAULTS, ...opts, perms: { ...DEFAULTS.perms, ...(opts.perms ?? {}) } };
    this.restart({ quiet: true });
    if (msg) this.ctx.toast(msg, kind);
    this.go();
  }

  action(a, data = {}) {
    this.lastUser = this.clock;
    if (this.run.auto) { this.restart({ quiet: true }); }
    const o = this.opts;
    switch (a) {
      case 'step':
        if (this.run.status === 'done' || this.run.status === 'stopped') this.restart({ quiet: true });
        if (this.run.status === 'waiting') { this.ctx.toast('✋ It is waiting for your OK: press ✔ Yes or ✘ No.', 'warn'); break; }
        this.running = false;
        if (!this.busy) this.takeStep();
        break;
      case 'run': this.go(); break;
      case 'fast': this.go({ fast: true }); break;
      case 'reset': this.restart(); break;
      case 'goal':
        if (data.g === 'recipe' && !this.needs('advanced', 'The cake recipe goal')) break;
        this.goalId = data.g;
        this.restart();
        break;
      case 'picnic': this.setupAndRun('picnic', {}); break;
      case 'budget': this.setupAndRun('budget', {}); break;
      case 'auto':
        this.auto = !this.auto;
        this.ctx.toast(this.auto ? '🔁 Auto on: when you leave the controls alone, the robot runs the goals by itself.' : '⏹️ Auto off.');
        break;
      // ---- intermediate
      case 'plan':
        if (!this.needs('intermediate', 'Planning first')) break;
        this.setupAndRun('picnic', { planFirst: true }, '📋 Plan first: its first step writes every step on the plan board.');
        break;
      case 'planToggle':
        if (!this.needs('intermediate', 'Planning first')) break;
        this.setting(() => { o.planFirst = !o.planFirst; }, o.planFirst ? '' : '📋 Plan first on.');
        break;
      case 'flaky':
        if (!this.needs('intermediate', 'A busy weather service')) break;
        this.setupAndRun('picnic', { flaky: true }, '🌩️ The weather service is busy today. Watch what the robot does with the errors.', 'warn');
        break;
      case 'flakyToggle':
        if (!this.needs('intermediate', 'A busy weather service')) break;
        this.setting(() => { o.flaky = !o.flaky; }, o.flaky ? '☀️ The weather service works again.' : '🌩️ The weather service is busy: every call fails.', o.flaky ? 'good' : 'warn');
        break;
      case 'limit':
        if (!this.needs('intermediate', 'The step limit')) break;
        this.setupAndRun('picnic', { maxSteps: 4 }, '⛔ Step limit: 4. The picnic needs 5 steps…', 'warn');
        break;
      case 'limitSet':
        if (!this.needs('intermediate', 'The step limit')) break;
        this.setting(() => { o.maxSteps = +data.n; }, `⛔ Step limit: ${data.n} steps.`);
        break;
      case 'approval':
        if (!this.needs('intermediate', 'Asking first')) break;
        this.setupAndRun('picnic', { approval: true }, '✋ Asking first: before a risky tool, the robot comes to the desk and waits for you.');
        break;
      case 'approvalToggle':
        if (!this.needs('intermediate', 'Asking first')) break;
        this.setting(() => { o.approval = !o.approval; }, o.approval ? '✋ Asking first: off. Risky tools run without asking.' : '✋ Asking first: on.', o.approval ? 'warn' : 'good');
        break;
      case 'approve': case 'deny': {
        if (!this.needs('intermediate', 'Answering the robot')) break;
        if (this.run.status !== 'waiting' || this.busy) { this.ctx.toast('Nothing to answer: the robot only asks before a risky step, with asking turned on.'); break; }
        const item = a === 'approve' ? this.run.approve() : this.run.deny();
        this.count(a === 'approve' ? 'approved' : 'denied');
        this.ctx.toast(a === 'approve' ? `👍 Allowed: ${lower(item.label)}.` : `✋ Refused: ${lower(item.label)}. It carries on with the rest.`, a === 'approve' ? 'good' : 'warn');
        this.snapshot();
        for (const b of Object.values(this.bots)) b.card.visible = false;
        this.takeStep();
        break;
      }
      // ---- advanced
      case 'perm':
        if (!this.needs('advanced', 'Locking tools')) break;
        this.setting(() => { o.perms = { ...o.perms, [data.t]: !o.perms[data.t] }; },
          `${o.perms[data.t] ? '🔒 Locked' : '🔓 Allowed'}: ${TOOLS[data.t].emoji} ${TOOLS[data.t].name}.`);
        break;
      case 'noCalc':
        if (!this.needs('advanced', 'Locking tools')) break;
        this.setupAndRun('budget', { perms: { calculator: false } }, '🔒 The calculator is locked. The budget needs it…', 'warn');
        break;
      case 'helperToggle':
        if (!this.needs('advanced', 'The helper agent')) break;
        this.setting(() => { o.helper = !o.helper; }, o.helper ? '' : '🤝 Helper on: the invites go to the small orange robot.');
        break;
      case 'helper':
        if (!this.needs('advanced', 'The helper agent')) break;
        this.setupAndRun('picnic', { helper: true }, '🤝 The main robot will hand the invitations to its helper.');
        break;
      case 'checkToggle':
        if (!this.needs('advanced', 'Checking its work')) break;
        this.setting(() => { o.check = !o.check; }, o.check ? '' : '🔍 Check its work: on.');
        break;
      case 'check':
        if (!this.needs('advanced', 'Checking its work')) break;
        this.setupAndRun('picnic', { flaky: true, check: true }, '🔍 Busy weather, and it checks its work before answering.');
        break;
      case 'naiveToggle':
        if (!this.needs('advanced', 'The unsafe agent')) break;
        this.setting(() => { o.naive = !o.naive; }, o.naive ? '🛡️ Normal (safe) agent again.' : '😈 Unsafe agent: it obeys orders it finds in tool results.', o.naive ? 'good' : 'warn');
        break;
      case 'inject':
        if (!this.needs('advanced', 'The cake recipe goal')) break;
        this.setupAndRun('recipe', { naive: false }, '🍰 The recipe page has a hidden line for AI agents. Watch the safe agent.');
        break;
      case 'naive':
        if (!this.needs('advanced', 'The unsafe agent')) break;
        this.setupAndRun('recipe', { naive: true }, '😈 The unsafe agent reads the same recipe page…', 'warn');
        break;
      case 'safe':
        if (!this.needs('advanced', 'Locking tools')) break;
        this.setupAndRun('recipe', { naive: true, perms: { payments: false } }, '🧱 Unsafe agent, but 💳 payments is locked.');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshAll();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const o = this.opts, r = this.run;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const on = (k, v) => set(k, (n) => { n.className = v ? 'on' : ''; });
    const toggle = (k, v, label) => set(k, (n) => { n.textContent = `${label}: ${v ? 'ON' : 'off'}`; n.className = v ? 'on' : ''; });
    toggle('auto', this.auto, '🔁 Auto');
    for (const g of Object.keys(GOALS)) on(`g-${g}`, this.goalId === g);
    toggle('plan', o.planFirst, '📋 Plan first');
    toggle('flaky', o.flaky, '🌩️ Busy weather');
    on('lim4', o.maxSteps === 4); on('lim12', o.maxSteps === 12);
    toggle('approval', o.approval, '✋ Ask before risky steps');
    on('yes', r.status === 'waiting'); on('no', r.status === 'waiting');
    for (const t of TOOL_IDS) set(`p-${t}`, (n) => { n.textContent = `${o.perms[t] ? '' : '🔒 '}${TOOLS[t].emoji} ${TOOLS[t].name}`; n.className = o.perms[t] ? 'on' : ''; });
    toggle('helper', o.helper, '🤝 Helper agent');
    toggle('check', o.check, '🔍 Check its work');
    toggle('naive', o.naive, '😈 Unsafe agent');
    for (const s of [0, 1, 2]) on(`speed${s}`, this.speed === s);
    set('score', (n) => {
      const st = { running: this.busy || this.running ? 'working…' : 'ready', waiting: '<b>✋ waiting for your OK</b>', done: '✅ done', stopped: '⛔ stopped' }[r.status];
      const s = `${GOALS[this.goalId].emoji} Step <b>${r.steps}</b> / ${r.opts.maxSteps}${r.helperSteps ? ` (+${r.helperSteps} helper)` : ''} · <b>${fmt(r.tokens)}</b> tokens · ${st}`;
      if (n.innerHTML !== s) n.innerHTML = s;
    });
    set('table', (n) => {
      const s = this.log.length ? this.log.map((l) => `<tr><td>${l.n}</td><td>${esc(l.did)}</td><td>${esc(l.res)}</td></tr>`).join('') : '<tr><td></td><td>No steps yet</td><td></td></tr>';
      if (n.innerHTML !== s) n.innerHTML = s;
    });
  }
}
