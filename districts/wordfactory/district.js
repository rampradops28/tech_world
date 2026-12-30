// The Word Factory: how a language model writes, shown with a small real model running inside a factory.
// The belt = the text so far, each tile = a token, the chopper = the tokenizer, the big machine = the model, the odds
// board = its next-token probabilities, the lucky wheel = sampling, the thermometer = temperature, the glowing frame on
// the belt = the context window, the bell = the end token, the library = the training text, the podium = feedback.
// The look lives in models.js, the words in content.js.
//
// Three levels show more of the factory and the Control Room:
//   basic         starting sentences (or your own), one word at a time or to the end, temperature
//   intermediate  + the memory window (1 to 3 words), top-k, a word limit, a question it cannot know (Atlantis),
//                 and the token counter
//   advanced      + teaching it a fact or your own sentence, adding a story book, 👍 / 👎 feedback
//
// The model is real but tiny, and the cards say where a large language model differs:
//   - it counts which word followed the last 1, 2 or 3 words in a few dozen training sentences (an n-gram model);
//     a large language model uses billions of learned weights and attention over its whole context window
//   - tokens are whole words and punctuation; real tokenizers also cut words into pieces
//   - a word it never read is treated as "some word" (so "the capital of atlantis is" matches "the capital of france
//     is"), a stand-in for how a real model generalises from similar text, which is also how it ends up making
//     things up
//   - every other word keeps a tiny share of the odds, like the long tail of a real model's vocabulary
//   - teaching adds counts at once and 👍 / 👎 scale them; real training nudges weights a tiny step per example
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeTile, makeBook, buildGround, buildBelt, buildChopper, buildPredictor, canvasPlane, buildWheel, buildThermometer,
  buildBell, buildLibrary, buildDesk, buildPodium, buildFrame, BELT_TOP, TILE_H, TILE_D, THERMO_H,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const BELT = { x0: -14, x1: 14, z: 2, start: -10 };
const CHOPPER = [-16.4, 2];
const MACHINE = [0, -6];
const WHEEL = [8.6, -5.2];
const THERMO = [11.9, -5.2];
const BELL = [15.6, 2];
const LIBRARY = [-14, -9];
const DESK = [-17, 6.8];
const PODIUM = [14, 7];
const LEVELS = ['basic', 'intermediate', 'advanced'];

// ---- timing (seconds of simulated time) ----
const T = { chop: 0.2, look: 0.35, think: 0.45, spin: 1.1, place: 0.45, pause: 0.2, book: 1.3 };
const AUTO_EVERY = 3.5;

// ---- settings ----
const TEMPS = [0, 0.5, 1, 1.5];
const WINDOWS = [1, 2, 3];
const MAXES = [3, 12, 30];
const EPS = 0.00015;    // every word the factory knows keeps this share (of the context's count) as tiny odds
const SHOWN = 6;        // named slices on the wheel and rows on the board; the rest are "other"
const END = '.';
const COLORS = ['#2f7de1', '#14a697', '#ff9f1c', '#8e5cf7', '#ff4f8b', '#2fb36d'];
const OTHER = '#b8c2d0';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- what the factory learned from: [sentence, how many times it appears] ----
const CORPUS = [
  ['the cat sat on the mat .', 3], ['the cat chased the mouse .', 2], ['the cat slept in the sun .', 1], ['the cat is very soft .', 1],
  ['the dog sat on the rug .', 2], ['the dog chased the ball .', 2], ['the dog ran to the park .', 1],
  ['the capital of france is paris .', 2], ['the capital of japan is tokyo .', 1], ['the capital of italy is rome .', 1],
  ['the capital of india is new delhi .', 1],
  ['the sun is hot .', 2], ['the snow is cold .', 2], ['the sky is blue .', 1],
  ['i like to eat apples .', 3], ['i like to eat pizza .', 3], ['i like to eat ice cream .', 2], ['i like to read books .', 4],
  ['i like to play outside .', 2], ['i like to swim in the sea .', 1], ['i like to sing songs .', 1],
  ['once upon a time there was a dragon .', 1], ['the dragon was very hungry .', 1], ['the dragon ate a big cake .', 1],
];
const STORY_BOOK = [
  'once upon a time there was a princess .', 'the princess had a red kite .', 'once upon a time there was a robot .',
  'the robot wanted a friend .', 'the dragon and the robot became friends .', 'the princess and the dragon flew over the sea .',
  'they lived happily ever after .',
];
const ATLANTIS = 'the capital of atlantis is coral city .';
const PROMPTS = {
  cat: 'the cat', dog: 'the dog', capital: 'the capital of france is', once: 'once upon a time', like: 'i like to',
  atlantis: 'the capital of atlantis is',
};
const AUTO = {
  basic: ['cat', 'capital', 'like', 'once', 'dog'],
  intermediate: ['cat', 'capital', 'like', 'atlantis', 'once'],
  advanced: ['cat', 'capital', 'once', 'atlantis', 'like'],
};

/** Words and punctuation, lower case: this factory's tokens. */
function tokenize(text) {
  return String(text).toLowerCase().replace(/['’]/g, '').replace(/([.,!?])/g, ' $1 ')
    .split(/\s+/).map((t) => t.replace(/[^a-z0-9.,!?-]/g, '')).filter(Boolean);
}
const sentenceText = (tokens) => tokens.join(' ').replace(/ ([.,!?])/g, '$1');
const bump = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const sumOf = (m) => { let s = 0; for (const v of m.values()) s += v; return s; };

/** The factory's whole "model": how often each word followed each run of 1, 2 or 3 words. */
class WordCounts {
  constructor() {
    this.next = [null, new Map(), new Map(), new Map()];
    this.uni = new Map();
    this.vocab = new Set();
    this.sentences = 0;
    this.words = 0;
  }

  add(sentence, times = 1) {
    const toks = tokenize(sentence);
    this.sentences += times;
    this.words += toks.length * times;
    toks.forEach((tok, i) => {
      this.vocab.add(tok);
      bump(this.uni, tok, times);
      for (let k = 1; k <= 3 && i - k >= 0; k++) {
        const key = toks.slice(i - k, i).join(' ');
        if (!this.next[k].has(key)) this.next[k].set(key, new Map());
        bump(this.next[k].get(key), tok, times);
      }
    });
  }

  /**
   * What followed the last `window` words: the exact words if it read them, else with each unknown word as "some
   * word", else with fewer words; if nothing matches, how common each word is overall. Returns the counts and how.
   */
  lookup(tokens, window) {
    for (let k = Math.min(window, tokens.length); k >= 1; k--) {
      const ctx = tokens.slice(-k);
      const unknown = ctx.map((t) => !this.vocab.has(t));
      if (!unknown.some(Boolean)) {
        const m = this.next[k].get(ctx.join(' '));
        if (m) return { k, ctx, unknown, counts: m, wild: false, key: ctx.join(' ') };
      } else if (!unknown.every(Boolean)) {
        const agg = new Map();
        for (const [key, m] of this.next[k]) {
          const parts = key.split(' ');
          if (parts.every((p, i) => unknown[i] || p === ctx[i])) for (const [t, c] of m) bump(agg, t, c);
        }
        if (agg.size) return { k, ctx, unknown, counts: agg, wild: true, key: null };
      }
    }
    return { k: 0, ctx: [], unknown: [], counts: this.uni, wild: false, key: null };
  }
}

export default {
  content,
  diagrams,
  build: (ctx) => new WordFactory(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the factory hall
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🧩 Text becomes tokens\n(pieces of words)', '🎲 It picks the next token\nfrom the odds', '🌡️ Temperature:\nlow = steady, high = wild'],
    labLook: [0, 2.5, -3],
    // the Try-it actions a practical runs by itself (each starts a sentence; the 👍 is left to you)
    autoTry: ['cat', 'capital', 'once', 'like', 'step', 'toend', 'hot', 'window1', 'window3', 'top3', 'max3', 'atlantis', 'teach', 'book'],
  },
};

class WordFactory {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.gen = 0;
    this.level = 'basic';
    this.tiles = [];
    this.flights = [];

    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildMachines();
    this.buildLabels();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged model. */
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

  v(x, y, z) { return new THREE.Vector3(x, this.G + y, z); }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    this.static.add(buildGround(G));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    let seed = 40;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 11]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildMachines() {
    const { ctx, G } = this;
    // the belt
    const belt = buildBelt(G, BELT.x0, BELT.x1, BELT.z);
    this.static.add(belt);
    ctx.addCollider(BELT.x0 - 0.2, BELT.z - 0.7, BELT.x1 + 0.2, BELT.z + 0.7);
    this.pick('loop', BELT.x1 - BELT.x0, 1.2, 1.4, 0, G + 0.6, BELT.z);

    // the chopper (tokenizer)
    const ch = buildChopper(G);
    ch.group.position.set(CHOPPER[0], 0, CHOPPER[1]);
    this.g.add(ch.group);
    this.chopper = ch;
    this.chopMouth = ch.mouth.clone().add(new THREE.Vector3(CHOPPER[0], 0, CHOPPER[1]));
    ctx.addCollider(CHOPPER[0] - 1.35, CHOPPER[1] - 0.95, CHOPPER[0] + 1.6, CHOPPER[1] + 0.95);
    this.pick('tokens', 2.8, 3.2, 2, CHOPPER[0], G + 1.6, CHOPPER[1]);

    // the big machine (the model)
    const m = buildPredictor(G);
    m.group.position.set(MACHINE[0], 0, MACHINE[1]);
    this.g.add(m.group);
    this.machine = m;
    this.slot = m.slot.clone().add(new THREE.Vector3(MACHINE[0], 0, MACHINE[1]));
    this.funnel = m.funnel.clone().add(new THREE.Vector3(MACHINE[0], 0, MACHINE[1]));
    ctx.addCollider(MACHINE[0] - 3.7, MACHINE[1] - 2.15, MACHINE[0] + 3.7, MACHINE[1] + 2.15);
    this.pick('parameters', 7, 5, 4, MACHINE[0], G + 2.5, MACHINE[1]);
    const plate = ctx.makeTextPlane('🏭  THE MODEL · guesses the next word', { height: 0.55, fontSize: 56, bg: '#4b3fa8', pad: 18 });
    plate.position.set(MACHINE[0], G + 4.62, MACHINE[1] + 2.06);
    this.g.add(plate);
    ctx.addInteractable(plate, 'overview');

    // the odds board on top of it
    this.board = canvasPlane(7.2, 4.05, 1024, 576);
    this.board.mesh.position.set(MACHINE[0], G + 7.45, MACHINE[1] + 1.52);
    this.g.add(this.board.mesh);
    ctx.addInteractable(this.board.mesh, 'predict');

    // the wheel (sampling) and the thermometer (temperature)
    const w = buildWheel(G);
    w.group.position.set(WHEEL[0], 0, WHEEL[1]);
    this.g.add(w.group);
    this.wheel = w;
    this.wheelAngle = 0;
    ctx.addCollider(WHEEL[0] - 1.7, WHEEL[1] - 0.8, WHEEL[0] + 1.7, WHEEL[1] + 0.8);
    this.pick('temperature', 5, 6.4, 1, WHEEL[0], G + 3.4, WHEEL[1]);
    const th = buildThermometer(G);
    th.group.position.set(THERMO[0], 0, THERMO[1]);
    this.g.add(th.group);
    this.thermo = th;
    ctx.addCollider(THERMO[0] - 0.7, THERMO[1] - 0.5, THERMO[0] + 0.7, THERMO[1] + 0.5);
    this.pick('temperature', 1.4, 6.2, 1, THERMO[0], G + 3.1, THERMO[1]);

    // the stop bell
    const b = buildBell(G);
    b.group.position.set(BELL[0], 0, BELL[1]);
    this.g.add(b.group);
    this.bell = b;
    this.ring = 0;
    ctx.addCollider(BELL[0] - 0.25, BELL[1] - 0.25, BELL[0] + 0.25, BELL[1] + 0.25);
    this.pick('stop', 1.6, 3.4, 1, BELL[0] - 0.5, G + 1.7, BELL[1]);

    // the library (training text)
    const lib = buildLibrary(G);
    lib.position.set(LIBRARY[0], 0, LIBRARY[1]);
    this.static.add(lib);
    ctx.addCollider(LIBRARY[0] - 3.3, LIBRARY[1] - 0.55, LIBRARY[0] + 3.3, LIBRARY[1] + 0.5);
    this.pick('training', 6.6, 3.8, 1.2, LIBRARY[0], G + 1.9, LIBRARY[1]);

    // the prompt desk
    const desk = buildDesk(G);
    desk.position.set(DESK[0], 0, DESK[1]);
    this.static.add(desk);
    ctx.addCollider(DESK[0] - 1.25, DESK[1] - 0.6, DESK[0] + 1.25, DESK[1] + 0.6);
    this.pick('prompt', 2.4, 2.4, 1.2, DESK[0], G + 1.2, DESK[1]);

    // the feedback podium (Advanced)
    this.podiumGroup = new THREE.Group();
    this.g.add(this.podiumGroup);
    const pod = buildPodium(G);
    pod.group.position.set(PODIUM[0], 0, PODIUM[1]);
    this.podiumGroup.add(pod.group);
    this.podium = pod;
    this.flash = { up: 0, down: 0 };
    this.podiumCollider = ctx.addCollider(PODIUM[0] - 1.15, PODIUM[1] - 0.6, PODIUM[0] + 1.15, PODIUM[1] + 0.6);
    this.pick('finetune', 2.4, 1.6, 1.2, PODIUM[0], G + 0.8, PODIUM[1], this.podiumGroup);

    // the memory frame (context window) round the tiles being read
    this.frame = buildFrame();
    this.g.add(this.frame);
  }

  buildLabels() {
    const { G } = this;
    this.label('✂️ The chopper (tokenizer)', CHOPPER[0], G + 4.0, CHOPPER[1], 'tokens');
    this.label('🎡 The wheel picks one (sampling)', WHEEL[0], G + 6.9, WHEEL[1] + 0.2, 'temperature');
    this.thermoLabel = this.label('', THERMO[0], G + 6.5, THERMO[1] + 0.2, 'temperature');
    this.label('🔔 The end tile "." rings the bell', BELL[0] - 0.4, G + 4.1, BELL[1], 'stop', { scale: 0.006 });
    this.libraryLabel = this.label('', LIBRARY[0], G + 4.6, LIBRARY[1] + 0.3, 'training');
    this.deskLabel = this.label('', DESK[0], G + 3.0, DESK[1], 'prompt', { scale: 0.0062 });
    this.sentenceLabel = this.label('', 0, G + 3.25, BELT.z + 0.3, 'loop', { scale: 0.0072, far: 40 });
    this.frameLabel = this.label('', 0, G + 2.3, BELT.z, 'context', { scale: 0.0052, far: 22 });
    this.counterLabel = this.label('', 9.5, G + 2.75, BELT.z + 0.9, 'counting', { scale: 0.0056, far: 24 });
    this.label('👍 / 👎 Feedback', PODIUM[0], G + 2.3, PODIUM[1], 'finetune', { scale: 0.006, parent: this.podiumGroup });
  }

  // =====================================================================
  // levels
  // =====================================================================
  setLevel(level) {
    this.level = level;
    this.podiumGroup.visible = this.adv;
    this.podiumCollider.off = !this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** A fresh model (training and feedback undone), an empty belt, and every setting back to its start. */
  reset() {
    this.gen++;
    this.model = new WordCounts();
    for (const [s, n] of CORPUS) this.model.add(s, n);
    for (const t of this.tiles) { this.g.remove(t.group); t.dispose(); }
    for (const f of this.flights) { this.g.remove(f.mesh); f.mesh.material.dispose(); }
    this.tiles = [];
    this.flights = [];
    this.tokens = [];
    this.used = [];
    this.queue = [];
    this.phase = 'idle';
    this.t = 0;
    this.look = null;
    this.odds = null;
    this.choice = null;
    this.spin = null;
    this.done = null;
    this.writing = false;
    this.stepAfterChop = false;
    this.promptKey = null;
    this.byAuto = false;
    this.warned = false;
    this.promptCount = 0;
    this.genCount = 0;
    this.lastUsed = null;
    this.temp = 1;
    this.window = 3;
    this.topk = 0;
    this.max = 12;
    this.speed = 1;
    this.auto = true;
    this.autoT = 1.5;
    this.autoI = 0;
    this.bookAdded = false;
    this.taughtAtlantis = false;
    this.windowsDone = new Set();
    this.stats = {
      sentences: 0, steps: 0, coldRuns: 0, hotRuns: 0, words: 0, shortRuns: 0, windowsUsed: 0, madeUp: 0, cutoffs: 0,
      top3Runs: 0, ownPrompts: 0, taught: 0, atlantisRight: 0, books: 0, storyAfterBook: 0, thumbsUp: 0, thumbsDown: 0, ownTaught: 0,
    };
    this.drawWheel([{ tok: null, label: '', p: 1, color: OTHER }]);
    this.refreshLabels();
    this.drawBoard();
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  // =====================================================================
  // writing: chop the prompt, then look → think → spin → place, one word at a time
  // =====================================================================
  /** A new sentence: the belt is cleared and the prompt is chopped into tiles. */
  start(text, { write = true, key = null, own = false, auto = false, thenStep = false } = {}) {
    const toks = tokenize(text).slice(0, 10);
    while (toks[toks.length - 1] === END) toks.pop();
    if (!toks.length) { this.ctx.toast('Type a few words to start with.', 'warn'); return; }
    this.gen++;
    for (const t of this.tiles) if (t.state !== 'fall') this.drop(t);
    this.tokens = [];
    this.used = [];
    this.queue = toks;
    this.promptCount = toks.length;
    this.genCount = 0;
    this.done = null;
    this.look = null;
    this.odds = null;
    this.choice = null;
    this.spin = null;
    this.writing = write;
    this.stepAfterChop = thenStep;
    this.promptKey = key;
    this.byAuto = auto;
    this.warned = false;
    this.phase = 'chop';
    this.t = T.chop;
    if (own) this.stats.ownPrompts++;
    const unknown = toks.filter((t) => !this.model.vocab.has(t));
    if (unknown.length && !auto) {
      this.ctx.toast(`🟧 The factory never read ${unknown.map((u) => `"${u}"`).join(', ')}: those tiles are orange, and it will treat them as "some word".`, 'warn');
    }
    this.refreshLabels();
    this.drawBoard();
  }

  /** One word: the frame lights up on what it reads, and the odds board fills in. */
  beginStep() {
    if (this.done || this.phase !== 'idle') return;
    const look = this.model.lookup(this.tokens, this.window);
    this.look = look;
    this.odds = this.oddsFor(look);
    this.choice = null;
    this.phase = 'look';
    this.t = 0;
    this.drawWheel(this.slices(this.odds));
    this.drawBoard();
    const short = look.k < Math.min(this.window, this.tokens.length);
    if ((look.wild || short) && !this.warned && !this.byAuto) {
      this.warned = true;
      const read = look.k ? `"${this.ctxText(look)}"` : 'nothing it knows';
      this.ctx.toast(look.wild
        ? `🫧 It never read "${look.ctx.filter((_, i) => look.unknown[i]).join(' ')}", so it reads ${read}: it guesses from text that looked similar.`
        : `🟧 It never read the last ${Math.min(this.window, this.tokens.length)} words together, so it reads only ${read}.`, 'warn');
    }
  }

  /** The odds of every word after `look`: counts, a tiny share for every other word, then temperature and top-k. */
  oddsFor(look) {
    const total = sumOf(look.counts);
    let list = [...this.model.vocab].map((tok) => ({ tok, n: look.counts.get(tok) ?? 0 }));
    list.forEach((e) => { e.c = e.n + EPS * total; });
    list.sort((a, b) => b.c - a.c);
    if (this.temp === 0) {
      list.forEach((e, i) => { e.p = i === 0 ? 1 : 0; });
    } else {
      const ws = list.map((e) => Math.pow(e.c, 1 / this.temp));
      const sum = ws.reduce((s, w) => s + w, 0);
      list.forEach((e, i) => { e.p = ws[i] / sum; });
    }
    if (this.topk) {
      list = list.slice(0, this.topk);
      const s = list.reduce((t, e) => t + e.p, 0);
      list.forEach((e) => { e.p /= s; });
    }
    return list.filter((e) => e.p > 0);
  }

  /** The wheel's slices: the top words by name, and everything else as one grey "other" slice. */
  slices(odds) {
    const named = odds.slice(0, SHOWN).filter((e, i) => i === 0 || e.p >= 0.025);
    const out = named.map((e, i) => ({ tok: e.tok, label: e.tok, p: e.p, color: COLORS[i % COLORS.length] }));
    const rest = 1 - named.reduce((s, e) => s + e.p, 0);
    if (rest > 0.004) out.push({ tok: null, label: 'other', p: rest, color: OTHER });
    let a = 0;
    for (const s of out) { s.from = a; a += s.p; s.to = a; }
    return out;
  }

  /** Draws a word by the odds, and works out where the wheel must stop for it. */
  draw() {
    let r = Math.random(), pick = this.odds[this.odds.length - 1];
    for (const e of this.odds) { r -= e.p; if (r <= 0) { pick = e; break; } }
    this.choice = pick;
    const slice = this.wheelSlices.find((s) => s.tok === pick.tok) ?? this.wheelSlices.find((s) => s.tok === null) ?? this.wheelSlices[0];
    const target = (slice.from + (slice.to - slice.from) * (0.18 + Math.random() * 0.64)) * Math.PI * 2;
    const from = this.wheelAngle;
    const ahead = (((target - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    this.spin = { from, to: from + Math.PI * 6 + ahead, t: 0 };
  }

  /** The chosen word becomes a tile and flies from the machine to the end of the belt. */
  place() {
    const tok = this.choice.tok;
    const t = this.addTile(tok, tok === END ? 'end' : 'gen', this.slot);
    t.onLand = () => {
      this.tokens.push(tok);
      this.used.push({ k: this.look.k, key: this.look.key, tok });
      this.genCount++;
      this.stats.words++;
      if (tok === END) this.finish('end');
      else if (this.genCount >= this.max) this.finish('cut');
      else { this.phase = 'pause'; this.t = 0; }
      this.refreshLabels();
      this.drawBoard();
    };
  }

  finish(kind) {
    this.done = kind;
    this.phase = 'idle';
    this.writing = false;
    this.autoT = AUTO_EVERY;
    this.lastUsed = this.used.slice();
    const s = this.stats;
    const gen = this.tokens.slice(this.promptCount);
    if (kind === 'cut') {
      s.cutoffs++;
      if (!this.byAuto) this.ctx.toast(`✂️ Cut off at ${this.max} word${this.max > 1 ? 's' : ''}: the word limit stopped it, finished or not.`, 'warn');
      return;
    }
    this.ring = 1;
    s.sentences++;
    if (this.temp === 0) s.coldRuns++;
    if (this.temp >= 1.5) s.hotRuns++;
    if (this.window === 1) s.shortRuns++;
    if (this.topk === 3) s.top3Runs++;
    this.windowsDone.add(this.window);
    s.windowsUsed = this.windowsDone.size;
    if (this.promptKey === 'atlantis') {
      if (!this.taughtAtlantis) {
        s.madeUp++;
        if (!this.byAuto) this.ctx.toast(`🫧 "${sentenceText(this.tokens)}" It never read a word about Atlantis: it made that up, fluently.`, 'warn');
      } else if (gen[0] === 'coral') {
        s.atlantisRight++;
        this.ctx.toast('✅ Coral city! It learned that from the sentence you taught it.', 'good');
      }
    }
    if (this.promptKey === 'once' && this.bookAdded) s.storyAfterBook++;
  }

  /** Teaching: a book flies from the library into the machine's funnel, then the sentences join its counts. */
  train(sentences, { color = 0x2fb36d, then } = {}) {
    const mesh = makeBook(color);
    const from = this.v(LIBRARY[0], 4.0, LIBRARY[1] + 0.4), to = this.funnel.clone();
    mesh.position.copy(from);
    this.g.add(mesh);
    this.flights.push({
      mesh, from, to, t: 0,
      done: () => {
        for (const s of sentences) this.model.add(s, 1);
        this.machine.busy = 1.2;
        this.refreshLabels();
        then?.();
      },
    });
  }

  /** 👍 or 👎: the words the last sentence chose become a little more, or less, likely after the same words. */
  feedback(up) {
    if (!this.lastUsed?.length) { this.ctx.toast('Let the factory finish a sentence first, then rate it.', 'warn'); return; }
    let changed = 0;
    for (const u of this.lastUsed) {
      if (!u.key) continue;
      const m = this.model.next[u.k].get(u.key);
      if (!m || !m.has(u.tok)) continue;
      m.set(u.tok, Math.max(0.05, m.get(u.tok) * (up ? 1.6 : 0.6)));
      changed++;
    }
    this.flash[up ? 'up' : 'down'] = 1;
    if (up) this.stats.thumbsUp++; else this.stats.thumbsDown++;
    this.ctx.toast(up
      ? `👍 ${changed} choice${changed === 1 ? '' : 's'} made more likely: after the same words, those words now get bigger slices.`
      : `👎 ${changed} choice${changed === 1 ? '' : 's'} made less likely: after the same words, those words now get smaller slices.`, up ? 'good' : 'warn');
  }

  // =====================================================================
  // tiles on the belt
  // =====================================================================
  addTile(tok, kind, from) {
    const m = makeTile(tok, kind, this.ctx.makeTextPlane);
    const t = { tok, kind, group: m.group, w: m.w, dispose: m.dispose, state: 'fly', t: 0, from: from.clone(), tx: 0, gone: false };
    t.group.position.copy(from);
    this.g.add(t.group);
    this.tiles.push(t);
    this.layout();
    return t;
  }

  /** Where every tile on the belt goes: from the middle of the belt on; when the belt is full, the oldest fall off. */
  layout() {
    const live = this.tiles.filter((t) => t.state !== 'fall');
    const gap = 0.12, end = BELT.x1 - 0.5;
    const total = live.reduce((s, t) => s + t.w, 0) + gap * Math.max(0, live.length - 1);
    let x = Math.min(BELT.start, end - total);
    for (const t of live) { t.tx = x + t.w / 2; x += t.w + gap; }
    for (const t of live) if (t.tx - t.w / 2 < BELT.x0 + 0.15) this.drop(t);
  }

  drop(t) { t.state = 'fall'; t.t = 0; t.vy = 0; t.onLand = null; }

  beltY() { return this.G + BELT_TOP + TILE_H / 2; }

  moveTiles(dt) {
    const y = this.beltY();
    for (let i = this.tiles.length - 1; i >= 0; i--) {
      const t = this.tiles[i], p = t.group.position;
      if (t.state === 'fly') {
        t.t = Math.min(1, t.t + dt / (t.from.z === BELT.z ? 0.35 : T.place));
        const k = t.t, e = k * k * (3 - 2 * k);
        p.set(t.from.x + (t.tx - t.from.x) * e, t.from.y + (y - t.from.y) * e + Math.sin(k * Math.PI) * (t.from.z === BELT.z ? 0.6 : 2.4),
          t.from.z + (BELT.z - t.from.z) * e);
        t.group.rotation.x = Math.sin(k * Math.PI) * 0.5;
        if (t.t >= 1) { t.state = 'sit'; t.group.rotation.x = 0; const f = t.onLand; t.onLand = null; f?.(); }
      } else if (t.state === 'sit') {
        p.x += (t.tx - p.x) * Math.min(1, dt * 6);
        p.y = y;
      } else {
        // off the belt: slide forward off its front edge and fall, shrinking away
        t.t += dt;
        t.vy -= 14 * dt;
        p.z += dt * 2.2;
        p.y += t.vy * dt;
        t.group.rotation.x += dt * 3;
        t.group.scale.setScalar(Math.max(0.01, 1 - t.t * 0.8));
        if (t.t > 1.2) { this.g.remove(t.group); t.dispose(); this.tiles.splice(i, 1); }
      }
    }
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.clock += dtReal;
    if (dt > 0) this.tick(dt);
    this.animate(dt, dtReal);
  }

  tick(dt) {
    this.t += dt;
    switch (this.phase) {
      case 'chop':
        if (this.queue.length && this.t >= T.chop) {
          this.t = 0;
          const tok = this.queue.shift();
          const t = this.addTile(tok, this.model.vocab.has(tok) ? 'prompt' : 'unknown', this.chopMouth);
          t.onLand = () => this.tokens.push(tok);
        } else if (!this.queue.length && this.tiles.every((t) => t.state !== 'fly')) {
          this.phase = 'idle';
          this.refreshLabels();
          if (this.writing || this.stepAfterChop) { this.stepAfterChop = false; this.beginStep(); }
        }
        break;
      case 'look': if (this.t >= T.look) { this.phase = 'think'; this.t = 0; this.machine.busy = T.think; } break;
      case 'think': if (this.t >= T.think) { this.phase = 'spin'; this.t = 0; this.draw(); } break;
      case 'spin':
        if (this.spin) {
          this.spin.t = Math.min(1, this.t / T.spin);
          const e = 1 - Math.pow(1 - this.spin.t, 3);
          this.wheelAngle = this.spin.from + (this.spin.to - this.spin.from) * e;
        }
        if (this.t >= T.spin) { this.phase = 'place'; this.t = 0; this.drawBoard(); this.place(); }
        break;
      case 'pause':
        if (this.t >= T.pause) {
          this.phase = 'idle';
          if (this.writing) this.beginStep();
        }
        break;
      default: break;
    }
    this.moveTiles(dt);
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t = Math.min(1, f.t + dt / T.book);
      const k = f.t, e = k * k * (3 - 2 * k);
      f.mesh.position.lerpVectors(f.from, f.to, e);
      f.mesh.position.y += Math.sin(k * Math.PI) * 3;
      f.mesh.rotation.set(k * 6, k * 3, 0);
      if (f.t >= 1) { this.g.remove(f.mesh); f.mesh.material.dispose(); this.flights.splice(i, 1); f.done(); }
    }
    // auto writing: a new sentence a few seconds after the last one is finished
    if (this.auto && this.phase === 'idle' && (this.done || !this.tokens.length) && !this.queue.length) {
      this.autoT -= dt;
      if (this.autoT <= 0) {
        const list = AUTO[this.level];
        const key = list[this.autoI++ % list.length];
        this.start(PROMPTS[key], { write: true, key, auto: true });
      }
    }
  }

  animate(dt, dtReal) {
    const t = this.clock, m = this.machine;
    m.busy = Math.max(0, (m.busy ?? 0) - dt);
    const busy = m.busy > 0 || this.phase === 'think';
    for (const { gear, ratio } of m.gears) gear.rotation.z += dt * (busy ? 5 : 0.35) * ratio;
    m.lampMat.emissiveIntensity = busy ? (Math.sin(t * 18) > 0 ? 2.6 : 0.6) : 0.35 + Math.sin(t * 2) * 0.15;
    this.wheel.face.mesh.rotation.z = this.wheelAngle;
    // the chopper's blade chops while the prompt goes through
    const chopping = this.phase === 'chop';
    this.chopper.blade.position.y = this.chopper.bladeY - (chopping ? Math.abs(Math.sin(t * 16)) * 0.55 : 0);
    this.chopper.lamp.emissiveIntensity = chopping ? 2.2 : 0.4;
    // the thermometer's red rises with the temperature
    const fill = Math.max(0.08, (this.temp / 1.5) * THERMO_H);
    this.thermo.fill.scale.y += (fill - this.thermo.fill.scale.y) * Math.min(1, dtReal * 5);
    // the bell swings
    this.ring = Math.max(0, this.ring - dtReal * 0.6);
    this.bell.pivot.rotation.z = Math.sin(t * 14) * 0.6 * this.ring;
    // the podium's buttons flash after feedback
    for (const k of ['up', 'down']) {
      this.flash[k] = Math.max(0, this.flash[k] - dtReal * 0.8);
      this.podium[k + 'Mat'].emissiveIntensity = 0.3 + (Math.sin(t * 12) > 0 ? 2 : 0.6) * this.flash[k];
    }
    this.fitFrame();
  }

  /** The glowing frame round the tiles the machine is reading (green: as asked; orange: it had to make do). */
  fitFrame() {
    const look = this.look;
    const reading = look && look.k > 0 && ['look', 'think', 'spin', 'place'].includes(this.phase);
    const sitting = this.tiles.filter((t) => t.state === 'sit');
    const n = reading ? Math.min(look.k, sitting.length) : 0;
    this.frame.visible = n > 0;
    this.frameLabel.visible = n > 0;
    if (!n) return;
    const first = sitting[sitting.length - n], last = sitting[sitting.length - 1];
    const x0 = first.group.position.x - first.w / 2 - 0.12, x1 = last.group.position.x + last.w / 2 + 0.12;
    const y = this.beltY();
    this.frame.fit(x0, x1, y - TILE_H / 2 - 0.1, y + TILE_H / 2 + 0.12, BELT.z + TILE_D / 2 + 0.05);
    const warn = look.wild || look.k < Math.min(this.window, this.tokens.length);
    this.frame.setColor(warn ? 0xff9f1c : 0x2fe08a);
    this.frameLabel.position.set((x0 + x1) / 2, y + TILE_H / 2 + 0.55, BELT.z + 0.3);
    this.frameLabel.setText(`🪟 reads ${look.k} word${look.k > 1 ? 's' : ''}${look.wild ? ' (one it never read)' : warn ? ' (fewer than the window)' : ''}`);
  }

  // =====================================================================
  // the boards and labels
  // =====================================================================
  ctxText(look) { return look.ctx.map((w, i) => (look.unknown[i] ? '(some word)' : w)).join(' '); }

  drawBoard() {
    const { g, canvas } = this.board;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1d2742';
    g.beginPath(); g.roundRect(0, 0, W, H, 36); g.fill();
    g.strokeStyle = '#ffc533'; g.lineWidth = 10; g.stroke();
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = '800 46px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.textAlign = 'left';
    g.fillText('🎯 Next-word odds', 40, 58);
    const look = this.look, odds = this.odds;
    if (!odds) {
      g.font = '600 38px "Segoe UI", "Segoe UI Emoji", sans-serif';
      g.fillStyle = '#c9d5e6';
      g.textAlign = 'center';
      const msg = this.done === 'end' ? `✅ "${sentenceText(this.tokens)}"` : this.done === 'cut' ? `✂️ "${sentenceText(this.tokens)}…"`
        : this.phase === 'chop' ? '✂️ Chopping the prompt into tokens…' : this.tokens.length ? '▶ Press "Next word" or "Write to the end"' : '✏️ Start a sentence in the Control Room';
      this.fitText(g, msg, W / 2, H / 2 + 10, W - 80, 38);
    } else {
      const warn = look.wild || look.k < Math.min(this.window, this.tokens.length);
      g.font = '600 32px "Segoe UI", "Segoe UI Emoji", sans-serif';
      g.fillStyle = warn ? '#ffb45e' : '#9fd0ff';
      const before = look.k ? `after "${look.k < this.tokens.length ? '… ' : ''}${this.ctxText(look)}"` : 'after: nothing it knows (how common each word is)';
      this.fitText(g, before, 40, 112, W - 80, 32, 'left');
      const rows = odds.slice(0, SHOWN);
      const rest = 1 - rows.reduce((s, e) => s + e.p, 0);
      const lines = rows.map((e, i) => ({ label: e.tok, p: e.p, color: COLORS[i % COLORS.length], tok: e.tok }));
      if (rest > 0.0005) lines.push({ label: `${odds.length - rows.length} others`, p: rest, color: OTHER, tok: null });
      const top = 150, rowH = Math.min(52, (H - 210) / lines.length);
      lines.forEach((l, i) => {
        const y = top + i * rowH + rowH / 2;
        const chosen = this.choice && this.phase !== 'spin' && (l.tok === this.choice.tok || (l.tok === null && !rows.includes(this.choice)));
        g.font = `${chosen ? 800 : 600} ${Math.min(32, rowH * 0.62)}px "Segoe UI", sans-serif`;
        g.fillStyle = chosen ? '#ffd23f' : '#ffffff';
        g.textAlign = 'right';
        g.fillText(l.label, 300, y);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.beginPath(); g.roundRect(320, y - rowH * 0.32, 560, rowH * 0.64, 10); g.fill();
        g.fillStyle = l.color;
        g.beginPath(); g.roundRect(320, y - rowH * 0.32, Math.max(6, 560 * l.p), rowH * 0.64, 10); g.fill();
        g.fillStyle = '#ffffff';
        g.textAlign = 'left';
        g.fillText(`${l.p >= 0.995 ? 100 : l.p < 0.01 ? '<1' : Math.round(l.p * 100)}%`, 894, y);
      });
    }
    g.font = '600 28px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillStyle = '#c9d5e6';
    g.textAlign = 'left';
    const settings = [`🌡️ temperature ${this.temp}`];
    if (this.mid) settings.push(`🪟 window ${this.window} word${this.window > 1 ? 's' : ''}`, `✂️ ${this.topk ? `top ${this.topk}` : 'all choices'}`, `max ${this.max}`);
    this.fitText(g, settings.join('  ·  '), 40, H - 34, W - 80, 28, 'left');
    this.board.redraw();
  }

  /** Writes text that shrinks to fit `maxW`. */
  fitText(g, s, x, y, maxW, size, align = 'center') {
    g.textAlign = align;
    let sz = size;
    const weight = g.font.split(' ')[0];
    g.font = `${weight} ${sz}px "Segoe UI", "Segoe UI Emoji", sans-serif`;
    while (g.measureText(s).width > maxW && sz > 16) { sz -= 2; g.font = `${weight} ${sz}px "Segoe UI", "Segoe UI Emoji", sans-serif`; }
    g.fillText(s, x, y);
  }

  drawWheel(slices) {
    this.wheelSlices = slices;
    const { g, canvas } = this.wheel.face;
    const S = canvas.width, c = S / 2, r = S / 2 - 4;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(c, c, r + 4, 0, Math.PI * 2); g.fill();
    for (const s of slices) {
      const a0 = -Math.PI / 2 + s.from * Math.PI * 2, a1 = -Math.PI / 2 + s.to * Math.PI * 2;
      g.fillStyle = s.color;
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, r, a0, a1); g.closePath(); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke();
      const da = a1 - a0;
      if (s.label && da > 0.22) {
        const mid = (a0 + a1) / 2;
        g.save();
        g.translate(c, c);
        g.rotate(mid);
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        const size = Math.max(18, Math.min(40, da * 60));
        g.font = `800 ${size}px "Segoe UI", sans-serif`;
        g.lineWidth = 6; g.strokeStyle = 'rgba(20,30,50,0.55)';
        g.strokeText(s.label, r - 16, 0);
        g.fillStyle = '#ffffff';
        g.fillText(s.label, r - 16, 0);
        g.restore();
      }
    }
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(c, c, 34, 0, Math.PI * 2); g.fill();
    this.wheel.face.redraw();
  }

  refreshLabels() {
    const s = sentenceText(this.tokens);
    this.sentenceLabel.setText(this.tokens.length || this.queue.length
      ? `📝 ${s || '…'}${this.done === 'end' ? '   ✅ done' : this.done === 'cut' ? '   ✂️ cut off' : ''}`
      : '📝 (the belt is empty)');
    this.deskLabel.setText(`⌨️ Prompt: "${sentenceText(tokenize(this.queue.length ? this.tokens.concat(this.queue).join(' ') : this.tokens.slice(0, this.promptCount).join(' ')))}"`);
    this.thermoLabel.setText(`🌡️ Temperature ${this.temp}`);
    this.libraryLabel.setText(`📚 Training text: ${this.model.sentences} sentences · ${this.model.words} tokens`);
    this.counterLabel.visible = this.mid;
    this.counterLabel.setText(`🧮 Tokens: ${this.promptCount} in + ${this.genCount} out = ${this.promptCount + this.genCount}`);
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const input = (v, ph, max = 60) => `<input data-v="${v}" maxlength="${max}" placeholder="${ph}" autocomplete="off" style="flex:1;min-width:120px;padding:6px 8px;border:1.5px solid #c9d5e6;border-radius:8px;font:inherit">`;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>✏️ Start a sentence</h4>
      <div class="btns"><button data-a="cat">🐱 The cat</button><button data-a="capital">🗼 The capital of France is</button>
        <button data-a="once">🐉 Once upon a time</button><button data-a="like">🍎 I like to</button>
        ${mid ? '<button data-a="atlantis">🫧 The capital of Atlantis is</button>' : ''}</div>
      <div class="btns" style="margin-top:6px">${input('own', 'or type your own start…')}<button data-a="own" data-enter="own">Go</button></div>
      <h4>▶ Write</h4>
      <div class="btns"><button data-a="step">▶ Next word</button><button data-a="toend">⏩ Write to the end</button><button data-a="auto" data-v="auto"></button></div>
      <h4>🌡️ Temperature</h4>
      <div class="btns">${TEMPS.map((v) => `<button data-a="temp" data-t="${v}" data-v="temp${v}">${{ 0: '❄️ 0', 0.5: '0.5', 1: '🙂 1', 1.5: '🔥 1.5' }[v]}</button>`).join('')}</div>
      ${mid ? `<h4>🪟 Memory window (context)</h4>
      <div class="btns">${WINDOWS.map((v) => `<button data-a="window" data-w="${v}" data-v="win${v}">${v} word${v > 1 ? 's' : ''}</button>`).join('')}</div>
      <h4>✂️ Choices and length</h4>
      <div class="btns"><button data-a="topk" data-k="0" data-v="k0">All choices</button><button data-a="topk" data-k="3" data-v="k3">Top 3</button>
        <span class="note">max words:</span>${MAXES.map((v) => `<button data-a="max" data-m="${v}" data-v="max${v}">${v}</button>`).join('')}</div>` : ''}
      ${adv ? `<h4>📚 Training</h4>
      <div class="btns"><button data-a="teach" data-v="teach"></button><button data-a="book" data-v="book"></button></div>
      <div class="btns" style="margin-top:6px">${input('teachown', 'teach your own sentence…')}<button data-a="teachown" data-enter="teachown">📗 Teach</button></div>
      <h4>👍 Feedback on the last sentence</h4>
      <div class="btns"><button data-a="up">👍 More like this</button><button data-a="down">👎 Less like this</button></div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <div class="note" data-v="sentence"></div>
      <table class="stats"><thead><tr><th>Next word</th><th>Odds</th><th>Seen after these words</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    // keys typed in a box stay in it (no walking, no shortcuts); Enter presses its button, Esc leaves the box
    el.onkeydown = (e) => {
      const box = e.target.closest?.('input');
      if (!box) return;
      e.stopPropagation();
      if (e.key === 'Enter') this.action(box.dataset.v, {});
      if (e.key === 'Escape') box.blur();
    };
    this.panel = el;
    this.refreshPanel();
  }

  boxText(name) {
    const n = this.panel?.querySelector(`[data-v="${name}"]`);
    const v = (n?.value ?? '').trim();
    return { v, clear: () => { if (n) n.value = ''; } };
  }

  action(a, data = {}) {
    const go = (key) => this.start(PROMPTS[key], { write: true, key });
    switch (a) {
      case 'cat': case 'capital': case 'once': case 'like': case 'dog': go(a); break;
      case 'atlantis': if (this.needs('intermediate', 'That question')) go('atlantis'); break;
      case 'own': {
        const b = this.boxText('own');
        if (!b.v) { this.ctx.toast('Type a few words in the box first.', 'warn'); break; }
        const key = Object.keys(PROMPTS).find((k) => tokenize(PROMPTS[k]).join(' ') === tokenize(b.v).join(' ')) ?? null;
        this.start(b.v, { write: true, own: true, key });
        break;
      }
      case 'step':
        if (!this.tokens.length && !this.queue.length || this.done) { this.start(PROMPTS.cat, { write: false, key: 'cat', thenStep: true }); this.stats.steps++; break; }
        if (this.phase !== 'idle') { this.writing = false; this.ctx.toast('It is busy with this word: it stops after it.'); break; }
        this.writing = false;
        this.stats.steps++;
        this.beginStep();
        break;
      case 'toend':
        if (!this.tokens.length && !this.queue.length || this.done) { go('cat'); break; }
        this.writing = true;
        if (this.phase === 'idle') this.beginStep();
        break;
      case 'auto':
        this.auto = !this.auto;
        this.ctx.toast(this.auto ? '🔁 Auto writing on: a new sentence a few seconds after each one ends.' : '⏹️ Auto writing off: only the sentences you start.');
        break;
      case 'temp': this.setTemp(+data.t); break;
      case 'hot': this.setTemp(1.5); go('cat'); break;
      case 'window': if (this.needs('intermediate', 'The memory window')) this.setWindow(+data.w); break;
      case 'window1': if (this.needs('intermediate', 'The memory window')) { this.setWindow(1); go('capital'); } break;
      case 'window3': if (this.needs('intermediate', 'The memory window')) { this.setWindow(3); go('capital'); } break;
      case 'topk':
        if (!this.needs('intermediate', 'Top-k')) break;
        this.topk = +data.k;
        this.ctx.toast(this.topk ? `✂️ Top ${this.topk}: only the ${this.topk} likeliest words can win.` : '✂️ All choices: every word keeps its slice.');
        this.redrawOdds();
        break;
      case 'top3':
        if (!this.needs('intermediate', 'Top-k')) break;
        this.topk = 3;
        this.setTemp(1.5, true);
        this.ctx.toast('✂️ Top 3 at temperature 1.5: the wheel keeps only three slices, so even a hot wheel stays sensible.');
        go('like');
        break;
      case 'max':
        if (!this.needs('intermediate', 'The word limit')) break;
        this.max = +data.m;
        this.ctx.toast(`✂️ Max ${this.max} words per sentence.`);
        break;
      case 'max3':
        if (!this.needs('intermediate', 'The word limit')) break;
        this.max = 3;
        this.ctx.toast('✂️ Max 3 words: watch it get cut off mid-sentence.');
        go('once');
        break;
      case 'teach':
        if (!this.needs('advanced', 'Teaching')) break;
        if (this.taughtAtlantis) { this.ctx.toast('It already knows that. Asking it again…'); go('atlantis'); break; }
        this.taughtAtlantis = true;
        this.stats.taught++;
        this.ctx.toast('📗 Teaching "the capital of atlantis is coral city ." Watch the book go into the machine.', 'good');
        this.train([ATLANTIS], { color: 0x14a697, then: () => go('atlantis') });
        break;
      case 'teachown': {
        if (!this.needs('advanced', 'Teaching')) break;
        const b = this.boxText('teachown');
        const toks = tokenize(b.v);
        if (toks.filter((t) => t !== END).length < 3) { this.ctx.toast('Type a sentence of at least three words to teach.', 'warn'); break; }
        const sentence = toks.join(' ') + (toks[toks.length - 1] === END ? '' : ' .');
        b.clear();
        this.stats.ownTaught++;
        this.ctx.toast(`📗 Teaching "${sentenceText(tokenize(sentence))}" Start a sentence with its first words to see it.`, 'good');
        this.train([sentence], { color: 0xff9f1c });
        break;
      }
      case 'book':
        if (!this.needs('advanced', 'The story book')) break;
        if (this.bookAdded) { this.ctx.toast('The story book is already in. Starting a story…'); go('once'); break; }
        this.bookAdded = true;
        this.stats.books++;
        this.ctx.toast('📖 The story book goes in: princesses, robots and friends join the dragon.', 'good');
        this.train(STORY_BOOK, { color: 0x8e5cf7, then: () => go('once') });
        break;
      case 'up': case 'down': if (this.needs('advanced', 'Feedback')) this.feedback(a === 'up'); break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshLabels();
    this.refreshPanel();
  }

  setTemp(v, quiet = false) {
    this.temp = v;
    if (!quiet) {
      this.ctx.toast({ 0: '❄️ Temperature 0: the top word wins every time.', 0.5: '🌡️ Temperature 0.5: the likely words get even more likely.',
        1: '🙂 Temperature 1: the odds just as it learned them.', 1.5: '🔥 Temperature 1.5: flatter odds; odd words win more often.' }[v]);
    }
    this.redrawOdds();
  }

  setWindow(v) {
    this.window = v;
    this.ctx.toast(`🪟 Memory window: the machine reads the last ${v} word${v > 1 ? 's' : ''}.`);
  }

  /** New settings show at once on the board and the wheel, if a word is being looked at. */
  redrawOdds() {
    if (this.look && (this.phase === 'look' || this.phase === 'think')) {
      this.odds = this.oddsFor(this.look);
      this.drawWheel(this.slices(this.odds));
    }
    this.drawBoard();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const html = (n, s) => { if (n.innerHTML !== s) n.innerHTML = s; };
    set('auto', (n) => { n.textContent = this.auto ? '🔁 Auto writing: ON' : '🔁 Auto writing: off'; n.className = this.auto ? 'on' : ''; });
    for (const v of TEMPS) set('temp' + v, (n) => { n.className = this.temp === v ? 'on' : ''; });
    for (const v of WINDOWS) set('win' + v, (n) => { n.className = this.window === v ? 'on' : ''; });
    for (const v of MAXES) set('max' + v, (n) => { n.className = this.max === v ? 'on' : ''; });
    set('k0', (n) => { n.className = this.topk ? '' : 'on'; });
    set('k3', (n) => { n.className = this.topk === 3 ? 'on' : ''; });
    set('teach', (n) => { n.textContent = this.taughtAtlantis ? '✓ It knows: atlantis → coral city' : '📗 Teach: the capital of atlantis is coral city'; n.className = this.taughtAtlantis ? 'on' : ''; });
    set('book', (n) => { n.textContent = this.bookAdded ? '✓ The story book is in' : '📖 Add the story book'; n.className = this.bookAdded ? 'on' : ''; });
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('sentence', (n) => html(n, this.tokens.length || this.queue.length
      ? `📝 <b>${esc(sentenceText(this.tokens))}</b>${this.done === 'end' ? ' ✅' : this.done === 'cut' ? ' ✂️ (cut off)' : this.phase === 'idle' ? '' : ' …'}`
      : 'The belt is empty: start a sentence.'));
    set('table', (n) => {
      const odds = this.odds;
      if (!odds) { html(n, '<tr><td colspan="3">No word being guessed right now.</td></tr>'); return; }
      const rows = odds.slice(0, SHOWN).map((e, i) => `<tr><td><span class="swatch" style="background:${COLORS[i % COLORS.length]}"></span>${esc(e.tok)}</td>` +
        `<td>${e.p < 0.01 ? '<1' : Math.round(e.p * 100)}%</td><td>${e.n ? `${+e.n.toFixed(2)}×` : 'never'}</td></tr>`);
      const rest = 1 - odds.slice(0, SHOWN).reduce((s, e) => s + e.p, 0);
      if (rest > 0.0005) rows.push(`<tr><td><span class="swatch" style="background:${OTHER}"></span>${odds.length - SHOWN} others</td><td>${rest < 0.01 ? '<1' : Math.round(rest * 100)}%</td><td></td></tr>`);
      html(n, rows.join(''));
    });
    const s = this.stats;
    set('totals', (n) => html(n, `Words written <b>${s.words}</b> · sentences finished <b>${s.sentences}</b>` +
      (this.mid ? ` · cut off <b>${s.cutoffs}</b> · tokens this sentence <b>${this.promptCount} in + ${this.genCount} out</b>` : '') +
      ` · training text <b>${this.model.sentences}</b> sentences.` +
      (this.adv ? ` · 👍 <b>${s.thumbsUp}</b> 👎 <b>${s.thumbsDown}</b>` : '')));
  }
}
