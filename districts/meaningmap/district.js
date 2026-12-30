// The Meaning Map: embeddings, shown with 48 words whose numbers put them on a big map, where close means similar.
// The map = every word as a dot at its spot (similar words close together), drawn on a big tilted chart. The desk =
// where you pick a word or type a search; a pin drops on the word and lines reach to its nearest neighbours. The
// number board (left) = the chosen word's or sentence's numbers as bars. The search board (right) = similarity
// scores, search results, word sums and more. The shelf = the sentence cards a search can find; the cabinet = the
// vector store and its index. The numbers live in space.js, the look in models.js, the words in content.js.
//
// Three levels show more of the map and the Control Room:
//   basic         pick a word (its numbers and its nearest neighbours light up), a random word, compare two words,
//                 show the groups, a short tour
//   intermediate  + hide the names of the numbers, embed a sentence, search by meaning (next to keyword search),
//                 top 1 / 3 / 5, "more like this"
//   advanced      + word sums, the lean job words learn (and balancing it), direction or distance, storing the
//                 sentences in the cabinet, the index, photos on the same map, and handing results to an assistant
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  DIMS, GROUPS, GROUP_LABEL, DOCS, PHOTOS, words, cosine, distance, add, sentenceVec, keywordSearch,
  meaningSearch, layout, placeOnMap, drawers, drawerOf, unnamed,
} from './space.js';
import {
  GROUP_COLOR, buildGround, canvasPlane, MAP, buildMapStand, makePin, makeOrb, DESK, buildDesk, makeDeskButton,
  buildBoardStand, buildShelf, buildCabinet,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const DESKPOS = [0, 3.5];
const SHELF = [-8, 4.5];
const CABINET = [8, 4.5];
const NUMBERS = { x: -12.5, z: -5.5, w: 7.2, h: 4.5, y: 3.8, ry: 0.5 };
const SEARCHB = { x: 12.5, z: -5.5, w: 7.2, h: 4.5, y: 3.8, ry: -0.5 };
const LEVELS = ['basic', 'intermediate', 'advanced'];
const CABINET_Z = 0.66;      // where a shut drawer's front sits (see buildCabinet)

// ---- timing ----
const T = { drop: 0.55, grow: 0.7, fly: 0.9, tour: 1.9, auto: 3.2, idle: 25 };

// ---- presets ----
const SEARCHES = ['a young cat', 'something sweet to eat', 'fast ways to travel', 'where royals live', 'a pet animal', 'joy'];
const SUMS = [['king', 'man', 'woman'], ['puppy', 'dog', 'cat'], ['prince', 'boy', 'girl'], ['queen', 'woman', 'man'], ['kitten', 'cat', 'dog']];
const LOOKUPS = ['little', 'quick', 'big'];
const QUESTIONS = ['Who lives in the castle?', 'What is sweet to eat at a party?', 'How can I fly to the moon?', 'Where is the big elephant?'];
const TOUR = ['cat', 'apple', 'car', 'happy', 'king'];
const JOBS = ['doctor', 'nurse', 'engineer', 'teacher'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (v) => `${Math.round(v * 100)}%`;
const short = (s, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// ---- the map canvas: where the plot sits in it ----
const MW = 1280, MH = 800;
const PX = { x0: 54, x1: 1226, y0: 104, y1: 770 };
const BW = 1024, BH = 640;

export default {
  content,
  diagrams,
  build: (ctx) => new MeaningMap(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens onto the map
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🔢 Words become\nlists of numbers', '📍 Close on the map\nmeans similar', '🔎 Search by meaning,\nnot by matching words'],
    labLook: [0, 5.5, -7],
    // the Try-it actions a practical runs by itself (each picks, searches or shows something)
    autoTry: ['tour', 'w-kitten', 'w-puppy', 'random', 'compare', 'groups', 'flat', 'mystery', 'w-banana', 'sentence', 'search', 'versus',
      'topk', 'similar', 'queen', 'bias', 'distance', 'store', 'index', 'photos', 'rag'],
  },
};

class MeaningMap {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.clock = 0;
    this.level = 'basic';
    this.biased = words();
    this.basePos = layout(this.biased);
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

  board(spec, card) {
    const stand = buildBoardStand(this.G, spec.w, spec.h, spec.y);
    stand.position.set(spec.x, 0, spec.z);
    stand.rotation.y = spec.ry;
    this.static.add(stand);
    const b = canvasPlane(spec.w, spec.h, BW, BH);
    b.mesh.position.set(spec.x, this.G + spec.y, spec.z);
    b.mesh.rotation.y = spec.ry;
    b.mesh.translateZ(0.02);
    this.g.add(b.mesh);
    this.ctx.addInteractable(b.mesh, card);
    this.ctx.addCollider(spec.x - 3.4, spec.z - 2, spec.x + 3.4, spec.z + 1.6);
    return b;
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
    let seed = 70;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 9], [27, 11]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
  }

  buildThings() {
    const { ctx, G } = this;
    // the map
    this.static.add(buildMapStand(G));
    this.map = canvasPlane(MAP.w, MAP.h, MW, MH);
    this.map.mesh.position.set(0, G + MAP.y, MAP.z);
    this.map.mesh.rotation.x = -MAP.tilt;
    this.g.add(this.map.mesh);
    this.map.mesh.updateMatrix();
    ctx.addInteractable(this.map.mesh, 'close');
    ctx.addCollider(-9, MAP.z - 3.6, 9, MAP.z + 1.8);
    this.normal = new THREE.Vector3(0, Math.sin(MAP.tilt), Math.cos(MAP.tilt));

    // the pin, and the ball a search flies as
    const pin = makePin();
    this.pin = pin.group;
    this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.normal);
    this.pin.visible = false;
    this.g.add(this.pin);
    this.orb = makeOrb();
    this.orb.visible = false;
    this.g.add(this.orb);

    // the word desk
    const desk = buildDesk(G);
    desk.position.set(DESKPOS[0], 0, DESKPOS[1]);
    this.static.add(desk);
    this.button = makeDeskButton();
    this.button.position.set(DESKPOS[0], G + 1.3, DESKPOS[1] + 0.02);
    this.g.add(this.button);
    ctx.addCollider(DESKPOS[0] - DESK.w / 2 - 0.2, DESKPOS[1] - 1.1, DESKPOS[0] + DESK.w / 2 + 0.2, DESKPOS[1] + 1.1);
    this.pick('neighbours', DESK.w, 1.8, 2, DESKPOS[0], G + 0.9, DESKPOS[1]);

    // the two boards
    this.numbers = this.board(NUMBERS, 'numbers');
    this.results = this.board(SEARCHB, 'similarity');

    // the shelf of sentence cards (Intermediate) and the cabinet of the vector store (Advanced)
    this.midGroup = new THREE.Group();
    this.g.add(this.midGroup);
    const shelf = buildShelf(G);
    shelf.position.set(SHELF[0], 0, SHELF[1]);
    this.midGroup.add(shelf);
    this.pick('sentence', 3.8, 2.6, 1.2, SHELF[0], G + 1.3, SHELF[1], this.midGroup);
    this.advGroup = new THREE.Group();
    this.g.add(this.advGroup);
    const cab = buildCabinet(G, GROUPS.map((g) => GROUP_COLOR[g]));
    cab.group.position.set(CABINET[0], 0, CABINET[1]);
    this.advGroup.add(cab.group);
    this.drawerMeshes = cab.drawers;
    this.pick('vectordb', 3.2, 2.6, 1.6, CABINET[0], G + 1.3, CABINET[1], this.advGroup);
    this.midColliders = [ctx.addCollider(SHELF[0] - 1.9, SHELF[1] - 0.6, SHELF[0] + 1.9, SHELF[1] + 0.6)];
    this.advColliders = [ctx.addCollider(CABINET[0] - 1.6, CABINET[1] - 0.8, CABINET[0] + 1.6, CABINET[1] + 1.4)];
  }

  buildLabels() {
    const { G } = this;
    this.deskLabel = this.label('', DESKPOS[0], G + 1.95, DESKPOS[1] + 1.25, 'neighbours', { scale: 0.0056 });
    this.shelfLabel = this.label('📝 Sentence cards: 12', SHELF[0], G + 3.1, SHELF[1], 'sentence', { parent: this.midGroup, scale: 0.006 });
    this.cabinetLabel = this.label('', CABINET[0], G + 3.1, CABINET[1], 'vectordb', { parent: this.advGroup, scale: 0.006 });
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
    for (const c of this.advColliders) c.off = !this.adv;
    this.balanced = false;
    this.list = this.biased;
    this.pos = this.basePos.map((p) => p.slice());
    this.target = this.basePos;
    this.groups = false;
    this.compareMode = false;
    this.mystery = false;
    this.k = 3;
    this.measure = 'cosine';
    this.useIndex = false;
    this.photosOn = false;
    this.stored = false;
    this.auto = true;
    this.lastUser = -1e9;
    this.autoWait = 2;
    this.tourQ = [];
    this.fly = null;
    this.drop = null;
    this.grow = 1;
    this.seen = { words: new Set(), queries: new Set(), sums: new Set() };
    this.stats = {
      picks: 0, distinct: 0, bestPair: 0, lowPair: 100, groupsShown: 0,
      mystery: 0, sentences: 0, meaningWins: 0, searches: 0, topkUsed: 0, typed: 0, similar: 0,
      queen: 0, sums: 0, biasSeen: 0, biasFixed: 0, measureDiff: 0, stores: 0, indexSearches: 0, photoFound: 0, rags: 0,
    };
    this.embedItems();
    this.status = '👆 Pick a word on the desk';
    this.selectWord('cat', { quiet: true });
  }

  needs(level, what) {
    if (LEVELS.indexOf(this.level) >= LEVELS.indexOf(level)) return true;
    this.ctx.toast(`${what} is part of the ${level === 'advanced' ? 'Advanced' : 'Intermediate'} level: pick it on the level board.`, 'warn');
    return false;
  }

  /** A stat goes up (the map's auto mode, which runs by itself, does not count). */
  count(key, n = 1) { if (!this.autoRun) this.stats[key] += n; }
  say(msg, kind) { if (!this.autoRun) this.ctx.toast(msg, kind); }

  // =====================================================================
  // the numbers
  // =====================================================================
  /** The sentence cards and photos: their numbers, their spot on the map and their drawer in the cabinet. */
  embedItems() {
    this.ds = drawers(this.list);
    this.docs = DOCS.map((text, i) => {
      const e = sentenceVec(text, this.list);
      return { i, text, v: e.v, known: e.known, kind: 'doc' };
    });
    this.photos = PHOTOS.map((p, i) => {
      const base = this.list.find((w) => w.word === p.like).v;
      return { i, text: p.label, v: add(base, DIMS.map((d) => p.extra[d] ?? 0)), kind: 'photo' };
    });
    for (const it of [...this.docs, ...this.photos]) { it.at = placeOnMap(it.v, this.list, this.target); it.drawer = drawerOf(it.v, this.ds); }
  }

  word(w) { return this.list.find((e) => e.word === w); }
  idx(w) { return this.list.findIndex((e) => e.word === w); }
  at(w) { return this.pos[this.idx(w)]; }
  sim(a, b) { return this.measure === 'distance' ? -distance(a, b) : cosine(a, b); }

  /** Items ranked against a vector, by the current measure. */
  rank(v, items) { return meaningSearch(v, items, { byDistance: this.measure === 'distance' }); }

  /** The words nearest a word (or a vector), by the current measure. */
  neighbours(v, skip = []) { return this.rank(v, this.list.filter((e) => !skip.includes(e.word))).slice(0, 5); }

  // =====================================================================
  // what you can do
  // =====================================================================
  /** Starts a fresh picture on the map and the boards: lines grow in, the pin drops, the ball flies. */
  show(view) {
    this.view = view;
    this.grow = 0;
    this.dirty = true;
  }

  selectWord(w, { quiet = false } = {}) {
    const e = this.word(w);
    if (!e) return;
    if (this.compareMode && this.sel && this.sel !== w && !quiet) { this.compareWith(w); return; }
    this.sel = w;
    this.neigh = this.neighbours(e.v, [w]);
    this.cmp = null;
    this.query = null;
    this.dropPin(this.at(w));
    this.show('word');
    if (quiet) return;
    this.count('picks');
    if (!this.autoRun) { this.seen.words.add(w); this.stats.distinct = this.seen.words.size; }
    const top = this.neigh[0];
    this.status = `📍 ${w}: nearest is ${top.word} (${pct(top.sim)})`;
    if (this.measure === 'distance') this.checkMeasure(e.v, [w]);
  }

  compareWith(b) {
    const a = this.sel, s = cosine(this.word(a).v, this.word(b).v);
    this.cmp = { a, b, s };
    this.compareMode = false;
    this.query = null;
    this.dropPin(this.at(b));
    this.show('compare');
    if (!this.autoRun) {
      this.stats.bestPair = Math.max(this.stats.bestPair, Math.round(s * 100));
      this.stats.lowPair = Math.min(this.stats.lowPair, Math.round(s * 100));
    }
    this.status = `📏 ${a} ↔ ${b}: ${pct(s)} similar`;
    this.say(s >= 0.9 ? `📏 ${a} and ${b}: ${pct(s)}. Almost the same mix of numbers.` : s <= 0.2 ? `📏 ${a} and ${b}: only ${pct(s)}. They have almost nothing in common.` : `📏 ${a} and ${b}: ${pct(s)} similar.`, s >= 0.9 || s <= 0.2 ? 'good' : undefined);
  }

  /** A sentence (or a search) becomes numbers: the average of the words it knows. */
  embed(text) {
    const e = sentenceVec(text, this.list);
    return { text, ...e, at: e.known.length ? placeOnMap(e.v, this.list, this.pos) : [0.5, 0.5] };
  }

  embedSentence(text) {
    const q = this.embed(text);
    if (!q.known.length) { this.say(`🤷 None of those words are on this small map. Try words like kitten, cake, train or castle.`, 'warn'); return; }
    this.query = { ...q, type: 'sentence', near: this.neighbours(q.v) };
    this.cmp = null;
    this.flyTo(q.at);
    this.show('sentence');
    this.count('sentences');
    this.status = `📝 "${short(text)}" lands near ${this.query.near[0].word}`;
    this.say(`📝 It knew ${q.known.join(', ')}${q.unknown.length ? ` and skipped ${q.unknown.join(', ')}` : ''}. Their average lands near ${this.query.near[0].word}.`);
  }

  /** Meaning search over the sentence cards (and photos when shown), with keyword search beside it. */
  search(text, { typed = false } = {}) {
    const q = this.embed(text);
    if (!q.known.length) { this.say('🤷 None of those words are in this small dictionary. Try words like kitten, sweet, travel, royal or castle.', 'warn'); return; }
    const items = this.docs.concat(this.adv && this.photosOn ? this.photos : []);
    let pool = items, drawer = -1;
    if (this.adv && this.useIndex) {
      drawer = drawerOf(q.v, this.ds);
      pool = items.filter((it) => it.drawer === drawer);
    }
    const ranked = this.rank(q.v, pool);
    const all = this.rank(q.v, items);
    const results = ranked.slice(0, this.k);
    const kw = keywordSearch(text, this.docs).slice(0, this.k);
    this.query = { ...q, type: 'search', results, kw, drawer, compared: pool.length, missed: drawer >= 0 && all[0].text !== ranked[0]?.text ? all[0] : null };
    this.cmp = null;
    this.flyTo(q.at);
    this.show('search');
    if (this.autoRun) return;
    const s = this.stats;
    this.seen.queries.add(text.toLowerCase());
    s.searches = this.seen.queries.size;
    if (typed) s.typed++;
    if (this.k !== 3) s.topkUsed++;
    const best = results[0];
    // a win for meaning: a good match that keyword search did not find at all
    if (best && best.kind === 'doc' && best.sim >= 0.6 && !kw.some((r) => r.text === best.text)) s.meaningWins++;
    if (drawer >= 0) s.indexSearches++;
    if (best?.kind === 'photo') s.photoFound++;
    this.status = best ? `🔎 "${short(text, 20)}" → ${short(best.text, 24)} (${pct(best.sim)})` : '🔎 nothing found';
    if (!kw.length && best) this.say(`🔤 Keyword search found nothing: no card has those words. Meaning search found "${best.text}" (${pct(best.sim)}).`, 'good');
    else if (best?.kind === 'photo') this.say(`🖼️ A photo came first: "${best.text}". Nobody described it in words; its numbers sit near what you asked for.`, 'good');
    else if (drawer >= 0) this.say(`🗂️ The index opened only the ${GROUP_LABEL[GROUPS[drawer]]} drawer: ${pool.length} of ${items.length} items compared.${this.query.missed ? ` It missed "${this.query.missed.text}" in another drawer.` : ''}`, this.query.missed ? 'warn' : 'good');
  }

  /** "More like this": the cards nearest to one card. */
  similar(i) {
    const d = this.docs[i];
    const results = this.rank(d.v, this.docs.filter((x) => x !== d)).slice(0, this.k);
    this.query = { text: d.text, v: d.v, known: d.known, unknown: [], at: d.at, type: 'similar', results, kw: [] };
    this.cmp = null;
    this.flyTo(d.at);
    this.show('similar');
    this.count('similar');
    this.status = `👍 More like "${short(d.text, 20)}"`;
    this.say(`👍 More like "${d.text}": ${results.map((r) => `"${r.text}"`).slice(0, 2).join(', ')}. That is how "more like this" works.`);
  }

  /** A word sum: a − b + c, and the nearest words to where it lands. */
  sum(a, b, c) {
    const [A, B, C] = [a, b, c].map((w) => this.word(w));
    if (!A || !B || !C) { this.say(`🤷 Use three words from the map (like king, man, woman).`, 'warn'); return; }
    const v = add(add(A.v, B.v, -1), C.v);
    const results = this.rank(v, this.list.filter((e) => ![a, b, c].includes(e.word))).slice(0, 3);
    this.query = { text: `${a} − ${b} + ${c}`, v, known: [a, b, c], unknown: [], at: placeOnMap(v, this.list, this.pos), type: 'sum', parts: [a, b, c], results };
    this.cmp = null;
    this.flyTo(this.query.at);
    this.show('sum');
    if (this.autoRun) return;
    this.seen.sums.add(`${a},${b},${c}`);
    this.stats.sums = this.seen.sums.size;
    if (results[0].word === 'queen') this.stats.queen++;
    this.status = `➕ ${a} − ${b} + ${c} ≈ ${results[0].word}`;
    this.say(`➕ ${a} − ${b} + ${c} lands nearest to ${results[0].word} (${pct(results[0].sim)}).`, 'good');
  }

  /** How the job words lean towards man or woman. */
  showBias() {
    this.query = null;
    this.cmp = null;
    this.show('bias');
    this.count('biasSeen');
    if (this.balanced) this.count('biasFixed');
    this.status = this.balanced ? '⚖️ Balanced: the jobs lean neither way' : '⚖️ The job words lean: see the lines';
    this.say(this.balanced ? '⚖️ After balancing, every job word is as close to man as to woman.' : '⚖️ The text it learned from was lopsided, so doctor and engineer lean towards man, nurse and teacher towards woman.', this.balanced ? 'good' : 'warn');
  }

  setBalanced(on) {
    this.balanced = on;
    this.list = words({ balanced: on });
    if (on) {
      // the job words come together: no lean either way
      const ids = JOBS.map((j) => this.idx(j));
      const c = ids.reduce((a, i) => [a[0] + this.basePos[i][0] / ids.length, a[1] + this.basePos[i][1] / ids.length], [0, 0]);
      this.target = this.basePos.map((p, i) => { const k = ids.indexOf(i); return k < 0 ? p : [c[0] + 0.035 * Math.cos(k * Math.PI / 2), c[1] + 0.05 * Math.sin(k * Math.PI / 2)]; });
    } else this.target = this.basePos;
    this.embedItems();
    if (this.sel) this.neigh = this.neighbours(this.word(this.sel).v, [this.sel]);
  }

  /** The word nearest a short search, both by direction and by distance. */
  lookup(text) {
    const q = this.embed(text);
    if (!q.known.length) { this.say('🤷 That word is not in this small dictionary.', 'warn'); return; }
    const byDir = meaningSearch(q.v, this.list).slice(0, 4), byDist = meaningSearch(q.v, this.list, { byDistance: true }).slice(0, 4);
    this.query = { ...q, type: 'lookup', byDir, byDist, results: this.measure === 'distance' ? byDist : byDir };
    this.cmp = null;
    this.flyTo(q.at);
    this.show('lookup');
    this.status = `📐 "${text}": ${this.measure === 'distance' ? `by distance ${byDist[0].word}` : `by direction ${byDir[0].word}`}`;
    if (this.measure === 'distance') this.checkMeasure(q.v, []);
    else this.say(`📐 By direction, "${text}" is nearest to ${byDir[0].word}. Switch to distance and look again.`);
  }

  checkMeasure(v, skip) {
    const items = this.list.filter((e) => !skip.includes(e.word));
    const a = meaningSearch(v, items)[0], b = meaningSearch(v, items, { byDistance: true })[0];
    if (a.word !== b.word) {
      this.count('measureDiff');
      this.say(`📐 They disagree: by direction the nearest is ${a.word}, by distance it is ${b.word}, a short list of numbers that only happens to be near.`, 'warn');
    }
  }

  /** The sentence cards fly into the cabinet, each into its drawer. */
  store() {
    this.stored = true;
    this.storeAnim = { t: 0 };
    this.count('stores');
    this.status = '🗄️ 12 cards stored, each in the drawer of its group';
    this.say('🗄️ Every card is embedded once and filed with its numbers. Now a search only has to compare numbers.', 'good');
  }

  /** Retrieval for an assistant: the nearest 3 cards are handed over with the question. */
  rag(question) {
    const q = this.embed(question);
    if (!q.known.length) { this.say('🤷 None of those words are in this small dictionary.', 'warn'); return; }
    const results = this.rank(q.v, this.docs).slice(0, 3);
    const top = results[0].text;
    const answer = { 'the king and queen live in a castle': 'The king and queen do.', 'sweet cake and candy for a party': 'Sweet cake and candy.',
      'a rocket flying to the moon': 'By rocket.', 'a big elephant in the park': 'In the park.' }[top] ?? `From the notes: "${top}".`;
    this.query = { ...q, type: 'rag', results, answer };
    this.cmp = null;
    this.flyTo(q.at);
    this.show('rag');
    this.count('rags');
    this.status = `📚 "${short(question, 22)}" → 3 cards handed over`;
    this.say(`📚 The 3 nearest cards go to the assistant with your question. It answers: "${answer}"`);
  }

  // =====================================================================
  // movement on the map
  // =====================================================================
  /** Where a spot on the map is, in the district's coordinates (`out` = how far in front of the board). */
  mapPoint([u, v], out = 0.05) {
    const px = PX.x0 + u * (PX.x1 - PX.x0), py = PX.y0 + v * (PX.y1 - PX.y0);
    return new THREE.Vector3((px / MW - 0.5) * MAP.w, (0.5 - py / MH) * MAP.h, out).applyMatrix4(this.map.mesh.matrix);
  }

  dropPin(at) {
    this.drop = { t: 0, at: at.slice() };
    this.pin.visible = true;
  }

  flyTo(at) {
    this.fly = { t: 0, from: new THREE.Vector3(DESKPOS[0], this.G + 1.6, DESKPOS[1]), to: this.mapPoint(at, 0.35), at };
    this.orb.visible = true;
    this.pin.visible = false;
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dt) {
    this.clock += dt;
    if (dt > 0) {
      // while a picture grows in, redraw (including the frame where it finishes, which adds the scores)
      if (this.grow < 1) this.dirty = true;
      this.grow = Math.min(1, this.grow + dt / T.grow);
      // the words slide to new spots (when the job words are balanced)
      let moving = false;
      this.pos.forEach((p, i) => {
        const t = this.target[i];
        if (Math.abs(p[0] - t[0]) + Math.abs(p[1] - t[1]) > 1e-4) { p[0] += (t[0] - p[0]) * Math.min(1, dt * 3); p[1] += (t[1] - p[1]) * Math.min(1, dt * 3); moving = true; }
      });
      if (moving) this.dirty = true;
      this.tourTick(dt);
      this.autoTick(dt);
    }
    this.animate(dt);
  }

  tourTick(dt) {
    if (!this.tourQ.length) return;
    this.tourWait -= dt;
    if (this.tourWait > 0) return;
    this.selectWord(this.tourQ.shift());
    this.tourWait = T.tour;
    this.refreshAll();
  }

  /** Auto mode: when nobody has touched the controls for a while, the pin wanders from word to word. */
  autoTick(dt) {
    if (!this.auto || this.tourQ.length || this.clock - this.lastUser < T.idle) return;
    this.autoWait -= dt;
    if (this.autoWait > 0) return;
    this.autoWait = T.auto;
    this.autoRun = true;
    this.compareMode = false;
    const others = this.list.filter((e) => e.word !== this.sel);
    this.selectWord(others[Math.floor(Math.random() * others.length)].word);
    this.status = `🔁 Wandering: ${this.status.slice(2)}`;
    this.autoRun = false;
    this.refreshAll();
  }

  animate(dt) {
    const t = this.clock;
    // the pin drops onto the map
    if (this.drop) {
      this.drop.t += dt;
      const k = Math.min(1, this.drop.t / T.drop), e = 1 - (1 - k) ** 3;
      this.pin.position.copy(this.mapPoint(this.drop.at, 0.02)).addScaledVector(this.normal, (1 - e) * 3);
      if (k >= 1) this.drop = null;
    }
    // the search flies from the desk to its spot
    if (this.fly) {
      this.fly.t += dt;
      const k = Math.min(1, this.fly.t / T.fly), e = k * k * (3 - 2 * k);
      this.orb.position.lerpVectors(this.fly.from, this.fly.to, e);
      this.orb.position.y += Math.sin(k * Math.PI) * 2.5;
      if (k >= 1) { this.orb.visible = false; this.dropPin(this.fly.at); this.fly = null; }
    }
    // the desk button glows for a moment after each pick
    this.button.material.emissiveIntensity = 0.2 + Math.max(0, 1 - this.grow) * 1.4 + Math.sin(t * 3) * 0.05;
    // the cabinet: the searched drawer slides out; when storing, they open one after another
    let open = -1;
    if (this.storeAnim) {
      this.storeAnim.t += dt;
      open = Math.floor(this.storeAnim.t / 0.45);
      if (open >= GROUPS.length) { this.storeAnim = null; open = -1; this.refreshLabels(); }
    }
    this.drawerMeshes.forEach((d, i) => {
      const want = (i === open || (this.query?.drawer === i && this.view === 'search')) ? 0.9 : 0;
      d.position.z += (CABINET_Z + want - d.position.z) * Math.min(1, dt * 6);
    });
    // the map and the boards are redrawn at most 20 times a second
    this.drawT = (this.drawT ?? 0) - dt;
    if (this.dirty && this.drawT <= 0) {
      this.drawT = 0.05;
      this.dirty = false;
      this.drawMap();
      this.drawNumbers();
      this.drawResults();
    }
  }

  // =====================================================================
  // the map
  // =====================================================================
  drawMap() {
    const { g } = this.map;
    const k = this.grow, ease = 1 - (1 - k) ** 2;
    const X = (u) => PX.x0 + u * (PX.x1 - PX.x0), Y = (v) => PX.y0 + v * (PX.y1 - PX.y0);
    const P = (at) => [X(at[0]), Y(at[1])];
    g.clearRect(0, 0, MW, MH);
    g.fillStyle = '#fdf6e3';
    g.beginPath(); g.roundRect(0, 0, MW, MH, 28); g.fill();
    // the sea of meanings: a soft chart with grid lines
    g.fillStyle = '#e4f3fb';
    g.beginPath(); g.roundRect(PX.x0 - 24, PX.y0 - 24, PX.x1 - PX.x0 + 48, PX.y1 - PX.y0 + 40, 22); g.fill();
    g.strokeStyle = 'rgba(80,140,190,0.18)'; g.lineWidth = 2;
    for (let i = 1; i < 8; i++) { const x = PX.x0 - 24 + i * (PX.x1 - PX.x0 + 48) / 8; g.beginPath(); g.moveTo(x, PX.y0 - 24); g.lineTo(x, PX.y1 + 16); g.stroke(); }
    for (let i = 1; i < 5; i++) { const y = PX.y0 - 24 + i * (PX.y1 - PX.y0 + 40) / 5; g.beginPath(); g.moveTo(PX.x0 - 24, y); g.lineTo(PX.x1 + 24, y); g.stroke(); }
    const q = this.query, view = this.view;
    // the groups: soft clouds round each crowd of dots (and, with the index, the searched drawer only)
    const clouds = this.groups || (view === 'search' && q?.drawer >= 0);
    if (clouds) {
      GROUPS.forEach((grp, gi) => {
        const lit = !(view === 'search' && q?.drawer >= 0) || q.drawer === gi;
        g.globalAlpha = lit ? 0.2 : 0.06;
        g.fillStyle = GROUP_COLOR[grp];
        g.beginPath();
        this.list.forEach((e, i) => { if (e.group !== grp) return; const [x, y] = P(this.pos[i]); g.moveTo(x + 58, y); g.arc(x, y, 58, 0, Math.PI * 2); });
        g.fill();
        g.globalAlpha = 1;
      });
      if (this.groups) {
        g.font = '800 26px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        GROUPS.forEach((grp) => {
          const ids = this.list.map((e, i) => (e.group === grp ? i : -1)).filter((i) => i >= 0);
          const cx = ids.reduce((a, i) => a + X(this.pos[i][0]), 0) / ids.length, top = Math.min(...ids.map((i) => Y(this.pos[i][1])));
          g.fillStyle = GROUP_COLOR[grp];
          g.fillText(GROUP_LABEL[grp], cx, Math.max(PX.y0 - 6, top - 46));
        });
      }
    }
    // lines: the view's links, growing in
    const line = (a, b, color, width = 5, dash = null) => {
      const [x1, y1] = a, [x2, y2] = b;
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.setLineDash(dash ?? []);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + (x2 - x1) * ease, y1 + (y2 - y1) * ease); g.stroke(); g.setLineDash([]);
    };
    const arrowHead = (a, b, color) => {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      g.fillStyle = color; g.beginPath(); g.moveTo(b[0], b[1]);
      g.lineTo(b[0] - 26 * Math.cos(ang - 0.4), b[1] - 26 * Math.sin(ang - 0.4)); g.lineTo(b[0] - 26 * Math.cos(ang + 0.4), b[1] - 26 * Math.sin(ang + 0.4)); g.fill();
    };
    const pill = (x, y, s, bg = '#24324a', fg = '#ffffff') => {
      g.font = '800 24px "Segoe UI", "Segoe UI Emoji", sans-serif';
      const w = g.measureText(s).width + 20;
      g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - 17, w, 34, 17); g.fill();
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + 1);
    };
    const labels = [];
    if (view === 'word' && this.sel) {
      const a = P(this.at(this.sel));
      this.neigh.forEach((n) => { const b = P(this.at(n.word)); line(a, b, '#24324a', 5); if (k >= 1) labels.push([b, this.measure === 'distance' ? `${n.dist.toFixed(2)} away` : pct(n.sim)]); });
    }
    if (view === 'compare' && this.cmp) {
      const a = P(this.at(this.cmp.a)), b = P(this.at(this.cmp.b));
      line(a, b, this.cmp.s >= 0.5 ? '#2fb36d' : '#e5484d', 7, [20, 12]);
      if (k >= 1) labels.push([[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], `${pct(this.cmp.s)} similar`]);
    }
    if (view === 'bias') {
      for (const j of JOBS) {
        const a = P(this.at(j)), jv = this.word(j).v;
        for (const [w, col] of [['man', '#2f7de1'], ['woman', '#ff4f8b']]) line(a, P(this.at(w)), col, 2 + 10 * Math.max(0, cosine(jv, this.word(w).v) - 0.3), null);
      }
    }
    if (view === 'sum' && q) {
      const [A, B, Cc] = q.parts.map((w) => P(this.at(w))), L = P(q.at);
      line(B, Cc, '#ff4f8b', 7); if (k >= 1) arrowHead(B, Cc, '#ff4f8b');
      line(A, L, '#ff4f8b', 7, [22, 12]); if (k >= 1) arrowHead(A, L, '#ff4f8b');
      if (k >= 1) labels.push([[(B[0] + Cc[0]) / 2, (B[1] + Cc[1]) / 2], `${q.parts[1]} → ${q.parts[2]}`]);
    }
    if ((view === 'search' || view === 'similar' || view === 'rag') && q) {
      const a = P(q.at);
      q.results.forEach((r, i) => { const b = P(r.at); line(a, b, i ? '#2f7de1' : '#2fb36d', i ? 4 : 7); if (k >= 1) labels.push([b, `${i + 1}`]); });
    }
    if ((view === 'sentence' || view === 'lookup') && q) {
      const a = P(q.at), list = view === 'lookup' ? q.results : q.near.slice(0, 3);
      list.forEach((r) => { const b = P(this.at(r.word)); line(a, b, '#8e5cf7', 4, [12, 8]); });
    }
    // the sentence cards and photos
    const showDocs = this.mid && ['search', 'similar', 'rag', 'sentence'].includes(view);
    if (showDocs || (this.adv && this.photosOn)) {
      const lit = new Set((q?.results ?? []).map((r) => r.text));
      const items = (showDocs ? this.docs : []).concat(this.adv && this.photosOn ? this.photos : []);
      for (const it of items) {
        const [x, y] = P(it.at);
        const dim = view === 'search' && q?.drawer >= 0 && it.drawer !== q.drawer;
        g.globalAlpha = dim ? 0.3 : 1;
        if (it.kind === 'photo') {
          g.fillStyle = '#ffffff'; g.strokeStyle = lit.has(it.text) ? '#2fb36d' : '#6b4a2b'; g.lineWidth = lit.has(it.text) ? 6 : 4;
          g.beginPath(); g.roundRect(x - 24, y - 20, 48, 40, 5); g.fill(); g.stroke();
          g.font = '28px "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🖼️', x, y + 1);
        } else {
          g.fillStyle = '#ffffff'; g.strokeStyle = lit.has(it.text) ? '#2fb36d' : '#8a9bb3'; g.lineWidth = lit.has(it.text) ? 5 : 3;
          g.beginPath(); g.roundRect(x - 20, y - 14, 40, 28, 4); g.fill(); g.stroke();
          g.fillStyle = '#a9b8cc'; for (let l = 0; l < 3; l++) g.fillRect(x - 13, y - 7 + l * 7, l === 2 ? 16 : 26, 3);
        }
        g.globalAlpha = 1;
        if (lit.has(it.text)) {
          g.font = '700 21px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          const s = short(it.text, 30), w = g.measureText(s).width + 14;
          g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.roundRect(x - w / 2, y + 22, w, 28, 8); g.fill();
          g.fillStyle = '#24324a'; g.fillText(s, x, y + 37);
        }
      }
    }
    // the words
    const focus = new Set([this.sel, ...(view === 'word' ? this.neigh.map((n) => n.word) : []), ...(view === 'compare' && this.cmp ? [this.cmp.a, this.cmp.b] : []),
      ...(view === 'sum' && q ? [...q.parts, q.results[0].word] : []), ...(view === 'bias' ? [...JOBS, 'man', 'woman'] : []),
      ...((view === 'sentence') && q ? q.near.slice(0, 3).map((n) => n.word) : []), ...(view === 'lookup' && q ? q.results.map((r) => r.word) : [])]);
    const quiet = showDocs && view !== 'sentence';
    this.list.forEach((e, i) => {
      const [x, y] = P(this.pos[i]);
      const f = focus.has(e.word);
      g.globalAlpha = quiet && !f ? 0.45 : 1;
      g.fillStyle = GROUP_COLOR[e.group];
      g.beginPath(); g.arc(x, y, f ? 13 : 10, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
      g.font = `${f ? 800 : 600} ${f ? 26 : 22}px "Segoe UI", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(228,243,251,0.95)'; g.strokeText(e.word, x, y - 24);
      g.fillStyle = f ? '#24324a' : '#4a5870'; g.fillText(e.word, x, y - 24);
      g.globalAlpha = 1;
    });
    // the chosen word, the query's spot and the sum's landing spot
    const ring = (at, color) => {
      const [x, y] = P(at), r = 22 + Math.sin(this.clock * 4) * 2;
      g.strokeStyle = color; g.lineWidth = 6; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    };
    if (this.sel && (view === 'word' || view === 'compare')) ring(this.at(this.sel), '#e8463c');
    if (view === 'compare' && this.cmp) ring(this.at(this.cmp.b), '#2f7de1');
    if (q && view !== 'bias') {
      const [x, y] = P(q.at);
      g.fillStyle = view === 'sum' ? '#ff4f8b' : '#5fd3ff'; g.strokeStyle = '#24324a'; g.lineWidth = 4;
      g.beginPath();
      for (let s = 0; s < 10; s++) { const r = s % 2 ? 10 : 24, a = -Math.PI / 2 + s * Math.PI / 5; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
      g.closePath(); g.fill(); g.stroke();
    }
    for (const [[x, y], s] of labels) pill(x + 34, y + 26, s);
    // the title and what is shown
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#24324a';
    g.font = '800 40px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText('🧭 The Meaning Map', 34, 44);
    g.textAlign = 'right'; g.font = '700 28px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.fillStyle = '#2f7de1';
    g.fillText(this.mapCaption(), MW - 34, 44);
    this.map.redraw();
  }

  mapCaption() {
    const q = this.query;
    switch (this.view) {
      case 'word': return `📍 ${this.sel} and its 5 nearest`;
      case 'compare': return `📏 ${this.cmp.a} ↔ ${this.cmp.b}`;
      case 'sentence': return '📝 a sentence lands on the map';
      case 'search': return q.drawer >= 0 ? `🗂️ index: ${GROUPS[q.drawer]} drawer only` : `🔎 top ${this.k} by meaning`;
      case 'similar': return '👍 more like this';
      case 'sum': return `➕ ${q.text}`;
      case 'bias': return this.balanced ? '⚖️ balanced' : '⚖️ the jobs lean';
      case 'lookup': return `📐 by ${this.measure === 'distance' ? 'distance' : 'direction'}`;
      case 'rag': return '📚 cards for the assistant';
      default: return '';
    }
  }

  // =====================================================================
  // the number board: the chosen thing's numbers as bars
  // =====================================================================
  drawNumbers() {
    const { g } = this.numbers;
    const q = this.query, view = this.view;
    this.boardBack(g, '#1d2742', '#2bb3a3');
    let title, sub = '', rows = [];
    if (view === 'compare' && this.cmp) {
      title = `📏 ${this.cmp.a} vs ${this.cmp.b}`;
      sub = `${pct(this.cmp.s)} similar: how far their mixes match`;
      rows = [this.word(this.cmp.a).v, this.word(this.cmp.b).v];
    } else if (q && ['sentence', 'search', 'similar', 'sum', 'lookup', 'rag'].includes(view)) {
      title = `🔢 "${short(q.text, 24)}"`;
      sub = view === 'sum' ? 'the numbers of the sum' : `knows: ${q.known.join(', ')}${q.unknown?.length ? ` · skips: ${q.unknown.join(', ')}` : ''}`;
      rows = [q.v];
    } else if (view === 'bias') {
      const j = this.word('doctor');
      title = '🔢 doctor';
      sub = this.balanced ? 'balanced: no lean to male or female' : 'learned from lopsided text: a lean to "male"';
      rows = [j.v];
    } else {
      title = `🔢 ${this.sel} as numbers`;
      sub = `group: ${GROUP_LABEL[this.word(this.sel).group]}`;
      rows = [this.word(this.sel).v];
    }
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff'; g.font = '800 44px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText(short(title, 30), 36, 56);
    g.fillStyle = '#c9d5e6'; g.font = '600 26px "Segoe UI", "Segoe UI Emoji", sans-serif';
    g.fillText(short(sub, 58), 36, 102);
    if (this.mystery) { this.drawUnnamed(g, rows); this.numbers.redraw(); return; }
    const colors = ['#ff9f1c', '#5aa9ff'];
    const x0 = 250, x1 = 900, top = 140, step = 31.5;
    DIMS.forEach((d, i) => {
      const y = top + i * step;
      g.fillStyle = '#c9d5e6'; g.font = '600 22px "Segoe UI", sans-serif'; g.textAlign = 'right';
      g.fillText(d, x0 - 16, y);
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x0, y - 11, x1 - x0, 22);
      rows.forEach((v, r) => {
        const h = rows.length > 1 ? 10 : 20, yy = rows.length > 1 ? y - 11 + r * 12 : y - 10;
        const val = Math.max(-1, Math.min(1.2, v[i]));
        g.fillStyle = val < 0 ? '#ff6b6b' : colors[r];
        g.fillRect(x0, yy, Math.max(2, Math.abs(val) / 1.2 * (x1 - x0) * Math.min(1, this.grow * 1.5)), h);
      });
      g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '700 22px "Segoe UI", sans-serif';
      g.fillText(rows.map((v) => v[i].toFixed(2)).join(' · '), 1000, y);
    });
    this.numbers.redraw();
  }

  /** Names hidden: what a real model's numbers look like, a block of unnamed numbers coloured from low to high. */
  drawUnnamed(g, rows) {
    const vals = unnamed(rows[0]);
    const cols = 8, cw = 112, ch = 50, x0 = 64, y0 = 136;
    vals.forEach((v, i) => {
      const x = x0 + (i % cols) * cw, y = y0 + Math.floor(i / cols) * (ch + 4);
      const k = (v + 1) / 2;
      g.fillStyle = `hsl(${210 - k * 200}, 75%, ${30 + k * 30}%)`;
      g.beginPath(); g.roundRect(x, y, cw - 6, ch, 6); g.fill();
      g.fillStyle = '#ffffff'; g.font = '700 21px "Segoe UI", sans-serif'; g.textAlign = 'center';
      g.fillText(v.toFixed(2), x + (cw - 6) / 2, y + ch / 2 + 1);
    });
    g.fillStyle = '#ffc533'; g.font = '700 24px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'center';
    g.fillText('🧮 64 numbers with no names: a real model has hundreds', BW / 2, BH - 34);
  }

  boardBack(g, bg, edge) {
    g.clearRect(0, 0, BW, BH);
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(0, 0, BW, BH, 32); g.fill();
    g.strokeStyle = edge; g.lineWidth = 10; g.stroke();
  }

  // =====================================================================
  // the search board: scores, results, sums and more
  // =====================================================================
  drawResults() {
    const { g } = this.results;
    const q = this.query, view = this.view;
    this.boardBack(g, '#1d2742', '#8e5cf7');
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const head = (title, sub) => {
      g.fillStyle = '#ffffff'; g.font = '800 44px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'left';
      g.fillText(short(title, 34), 36, 56);
      if (sub) { g.fillStyle = '#c9d5e6'; g.font = '600 26px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.fillText(short(sub, 60), 36, 102); }
    };
    // a ranked row: text, a bar and a score
    const row = (y, s, v, { x = 36, w = 952, color = '#5aa9ff', best = false, score = pct(v) } = {}) => {
      g.fillStyle = best ? 'rgba(47,179,109,0.25)' : 'rgba(255,255,255,0.08)';
      g.beginPath(); g.roundRect(x, y - 30, w, 60, 12); g.fill();
      g.fillStyle = '#ffffff'; g.font = `${best ? 800 : 600} 26px "Segoe UI", "Segoe UI Emoji", sans-serif`; g.textAlign = 'left';
      g.fillText(s, x + 16, y);
      const bw = w * 0.28, bx = x + w - bw - 100;
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(bx, y - 9, bw, 18);
      g.fillStyle = best ? '#2fe08a' : color; g.fillRect(bx, y - 9, bw * Math.max(0, Math.min(1, v)) * Math.min(1, this.grow * 1.4), 18);
      g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '800 26px "Segoe UI", sans-serif';
      g.fillText(score, x + w - 14, y);
    };
    if (view === 'word') {
      head(`✨ Nearest to ${this.sel}`, this.measure === 'distance' ? 'ranked by distance (closest first)' : 'similarity: 100% = the same mix of numbers');
      this.neigh.forEach((n, i) => row(170 + i * 88, `${i + 1}. ${n.word}`, n.sim, { best: i === 0, score: this.measure === 'distance' ? n.dist.toFixed(2) : pct(n.sim) }));
    } else if (view === 'compare') {
      const s = this.cmp.s;
      head('📏 How similar?', `${this.cmp.a} and ${this.cmp.b}`);
      g.textAlign = 'center'; g.fillStyle = s >= 0.5 ? '#2fe08a' : '#ff6b6b'; g.font = '900 150px "Segoe UI", sans-serif';
      g.fillText(pct(s * Math.min(1, this.grow * 1.3)), BW / 2, 300);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(112, 420, 800, 34);
      g.fillStyle = s >= 0.5 ? '#2fe08a' : '#ff6b6b'; g.fillRect(112, 420, 800 * s * Math.min(1, this.grow * 1.3), 34);
      g.fillStyle = '#c9d5e6'; g.font = '700 30px "Segoe UI", "Segoe UI Emoji", sans-serif';
      g.fillText(s >= 0.9 ? 'almost the same mix of numbers' : s >= 0.5 ? 'a lot in common' : s >= 0.2 ? 'a little in common' : 'almost nothing in common', BW / 2, 520);
    } else if (view === 'sentence') {
      head('📝 Where it lands', `"${short(q.text, 40)}"`);
      g.fillStyle = '#c9d5e6'; g.font = '600 26px "Segoe UI", sans-serif'; g.textAlign = 'left';
      g.fillText('nearest words to its average:', 36, 150);
      q.near.slice(0, 4).forEach((n, i) => row(214 + i * 84, `${i + 1}. ${n.word}`, n.sim, { best: i === 0 }));
    } else if (view === 'search') {
      head(`🔎 "${short(q.text, 26)}"`, q.drawer >= 0 ? `index: compared ${q.compared} of ${this.docs.length + (this.photosOn ? this.photos.length : 0)} · top ${this.k}` : `top ${this.k} · ${this.measure === 'distance' ? 'by distance' : 'by meaning'}`);
      const colW = 470;
      g.font = '800 28px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'left';
      g.fillStyle = '#2fe08a'; g.fillText('🧭 by meaning', 36, 150);
      g.fillStyle = '#ffc533'; g.fillText('🔤 by keyword', 36 + colW + 20, 150);
      q.results.forEach((r, i) => this.smallRow(g, 36, 200 + i * 80, colW, short(r.text, 24), r.sim, i === 0));
      if (!q.results.length) { g.fillStyle = '#c9d5e6'; g.font = '600 24px "Segoe UI", sans-serif'; g.fillText('nothing in this drawer', 52, 200); }
      if (q.kw.length) q.kw.forEach((r, i) => this.smallRow(g, 36 + colW + 20, 200 + i * 80, colW, short(r.text, 24), null, false, `${r.score} word${r.score > 1 ? 's' : ''}`));
      else { g.fillStyle = '#ff9a9a'; g.font = '700 26px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'left'; g.fillText('nothing: no card has', 56 + colW, 210); g.fillText('those exact words', 56 + colW, 248); }
      if (q.missed) { g.fillStyle = '#ffc533'; g.font = '700 24px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText(`⚠️ the index missed "${short(q.missed.text, 30)}"`, BW / 2, BH - 40); }
    } else if (view === 'similar') {
      head('👍 More like this', `"${short(q.text, 40)}"`);
      q.results.forEach((r, i) => row(180 + i * 88, `${i + 1}. ${short(r.text, 34)}`, r.sim, { best: i === 0 }));
    } else if (view === 'sum') {
      head(`➕ ${q.text} = ?`, 'the nearest words to where the sum lands');
      q.results.forEach((r, i) => row(190 + i * 96, `${i + 1}. ${r.word}`, r.sim, { best: i === 0 }));
    } else if (view === 'bias') {
      head('⚖️ Job words: man or woman?', this.balanced ? 'after balancing the text' : 'learned from lopsided text');
      g.font = '800 28px "Segoe UI", sans-serif'; g.textAlign = 'center';
      g.fillStyle = '#5aa9ff'; g.fillText('man', 600, 154); g.fillStyle = '#ff7fb0'; g.fillText('woman', 840, 154);
      JOBS.forEach((j, i) => {
        const y = 222 + i * 92, jv = this.word(j).v, a = cosine(jv, this.word('man').v), b = cosine(jv, this.word('woman').v);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.roundRect(36, y - 34, 952, 68, 12); g.fill();
        g.fillStyle = '#ffffff'; g.font = '800 30px "Segoe UI", sans-serif'; g.textAlign = 'left'; g.fillText(j, 60, y);
        for (const [x, v, c] of [[600, a, '#5aa9ff'], [840, b, '#ff7fb0']]) {
          g.fillStyle = c; g.globalAlpha = 0.25 + 0.75 * Math.max(0, (v - 0.4) / 0.4);
          g.beginPath(); g.roundRect(x - 80, y - 24, 160, 48, 10); g.fill(); g.globalAlpha = 1;
          g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '800 30px "Segoe UI", sans-serif'; g.fillText(pct(v), x, y + 1);
        }
        const lean = a - b;
        g.textAlign = 'left'; g.font = '700 22px "Segoe UI", sans-serif'; g.fillStyle = Math.abs(lean) < 0.02 ? '#2fe08a' : '#ffc533';
        g.fillText(Math.abs(lean) < 0.02 ? 'no lean' : `leans ${lean > 0 ? 'man' : 'woman'}`, 240, y);
      });
    } else if (view === 'lookup') {
      head(`📐 Nearest word to "${q.text}"`, 'by direction (cosine) and by distance');
      g.font = '800 28px "Segoe UI", sans-serif'; g.textAlign = 'left';
      const dirOn = this.measure !== 'distance';
      g.fillStyle = dirOn ? '#2fe08a' : '#c9d5e6'; g.fillText(`🧭 by direction${dirOn ? ' ◀' : ''}`, 36, 150);
      g.fillStyle = !dirOn ? '#ffc533' : '#c9d5e6'; g.fillText(`📏 by distance${!dirOn ? ' ◀' : ''}`, 526, 150);
      q.byDir.forEach((r, i) => this.smallRow(g, 36, 200 + i * 80, 470, r.word, r.sim, i === 0 && dirOn));
      q.byDist.forEach((r, i) => this.smallRow(g, 526, 200 + i * 80, 470, r.word, null, i === 0 && !dirOn, `${r.dist.toFixed(2)} away`));
    } else if (view === 'rag') {
      head(`📚 "${short(q.text, 28)}"`, '1 find the nearest cards · 2 hand them over · 3 answer');
      q.results.forEach((r, i) => this.smallRow(g, 36, 170 + i * 76, 952, short(r.text, 44), r.sim, i === 0));
      g.fillStyle = 'rgba(142,92,247,0.35)'; g.beginPath(); g.roundRect(36, 420, 952, 150, 18); g.fill();
      g.fillStyle = '#ffffff'; g.font = '800 30px "Segoe UI", "Segoe UI Emoji", sans-serif'; g.textAlign = 'left';
      g.fillText('🤖 The assistant, given these cards:', 60, 466);
      g.font = '700 34px "Segoe UI", sans-serif'; g.fillStyle = '#ffc533';
      g.fillText(`"${q.answer}"`, 60, 526);
    }
    this.results.redraw();
  }

  smallRow(g, x, y, w, s, v, best, score) {
    g.fillStyle = best ? 'rgba(47,179,109,0.25)' : 'rgba(255,255,255,0.08)';
    g.beginPath(); g.roundRect(x, y - 30, w, 60, 12); g.fill();
    g.fillStyle = '#ffffff'; g.font = `${best ? 800 : 600} 24px "Segoe UI", "Segoe UI Emoji", sans-serif`; g.textAlign = 'left';
    g.fillText(s, x + 14, y);
    g.textAlign = 'right'; g.font = '800 24px "Segoe UI", sans-serif'; g.fillStyle = best ? '#2fe08a' : '#ffffff';
    g.fillText(score ?? pct(v), x + w - 14, y);
  }

  refreshLabels() {
    this.deskLabel.setText(this.status);
    this.cabinetLabel.setText(this.stored ? `🗄️ Vector store: 12 cards filed${this.useIndex ? ' · index ON' : ''}` : '🗄️ Vector store: empty');
  }

  refreshAll() {
    this.dirty = true;
    this.drawT = 0;
    this.refreshLabels();
    this.refreshPanel?.();
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const btn = (a, label, v = '', extra = '') => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}${extra}>${label}</button>`;
    const input = (v, ph, max = 50, w = 120) => `<input data-v="${v}" maxlength="${max}" placeholder="${ph}" autocomplete="off" style="flex:1;min-width:${w}px;padding:6px 8px;border:1.5px solid #c9d5e6;border-radius:8px;font:inherit">`;
    const wordRows = GROUPS.map((g) => `<div class="btns" style="margin-top:4px"><span class="note" style="min-width:86px">${GROUP_LABEL[g]}</span>${this.biased.filter((e) => e.group === g).map((e) => btn('w', e.word, `w-${e.word}`, ` data-w="${e.word}"`)).join('')}</div>`).join('');
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>📍 Pick a word</h4>
      ${wordRows}
      <div class="btns" style="margin-top:6px">${btn('random', '🎲 A random word')}${btn('compareMode', '', 'compareMode')}${btn('groupsToggle', '', 'groups')}
        ${btn('tour', '🗺️ Take the tour')}${btn('auto', '', 'auto')}</div>
      ${mid ? `<h4>🧮 The numbers</h4>
      <div class="btns">${btn('mysteryToggle', '', 'mystery')}</div>
      <h4>📝 Sentences</h4>
      <div class="btns">${DOCS.map((d, i) => btn('sentence', d, `doc${i}`, ` data-i="${i}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${input('own', 'type a sentence to embed…')}${btn('own', '📝 Embed')}${btn('similar', '👍 More like this')}</div>
      <h4>🔎 Search</h4>
      <div class="btns">${SEARCHES.map((s) => btn('search', s, '', ` data-q="${s}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${input('query', 'type a search…')}${btn('query', '🔎 Search')}</div>
      <div class="btns" style="margin-top:6px"><span class="note">results:</span>${[1, 3, 5].map((k) => btn('topk', `top ${k}`, `k${k}`, ` data-k="${k}"`)).join('')}</div>` : ''}
      ${adv ? `<h4>➕ Word sums</h4>
      <div class="btns">${SUMS.map((s) => btn('sum', `${s[0]} − ${s[1]} + ${s[2]}`, '', ` data-s="${s.join(',')}"`)).join('')}</div>
      <div class="btns" style="margin-top:6px">${input('sa', 'king', 12, 60)}<span class="note">−</span>${input('sb', 'man', 12, 60)}<span class="note">+</span>${input('sc', 'woman', 12, 60)}${btn('ownsum', '= ?')}</div>
      <h4>⚖️ Bias</h4>
      <div class="btns">${btn('bias', '⚖️ Show the lean')}${btn('balance', '', 'balance')}</div>
      <h4>📐 Direction or distance</h4>
      <div class="btns">${btn('measure', '🧭 By direction', 'm-cosine', ' data-m="cosine"')}${btn('measure', '📏 By distance', 'm-distance', ' data-m="distance"')}
        ${LOOKUPS.map((w) => btn('lookup', `nearest to "${w}"`, '', ` data-q="${w}"`)).join('')}</div>
      <h4>🗄️ Vector store</h4>
      <div class="btns">${btn('store', '🗄️ Store the sentences')}${btn('indexToggle', '', 'index')}${btn('photosToggle', '', 'photos')}</div>
      <h4>📚 Ask the assistant</h4>
      <div class="btns">${QUESTIONS.map((s) => btn('rag', s, '', ` data-q="${s}"`)).join('')}</div>` : ''}
      <div class="note" data-v="status"></div>
      <table class="stats"><thead><tr><th>Nearest</th><th>Score</th></tr></thead><tbody data-v="table"></tbody></table>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) this.action(b.dataset.a, b.dataset);
    };
    // keys typed in a box stay in it (no walking, no shortcuts); Enter presses its button, Esc leaves the box
    el.onkeydown = (e) => {
      const box = e.target.closest?.('input');
      if (!box) return;
      e.stopPropagation();
      if (e.key === 'Enter') this.action({ own: 'own', query: 'query', sa: 'ownsum', sb: 'ownsum', sc: 'ownsum' }[box.dataset.v], {});
      if (e.key === 'Escape') box.blur();
    };
    this.panel = el;
    this.refreshPanel();
  }

  boxText(name) {
    const n = this.panel?.querySelector(`[data-v="${name}"]`);
    return (n?.value ?? '').trim();
  }

  action(a, data = {}) {
    this.lastUser = this.clock;
    if (a !== 'tour') this.tourQ = [];
    const anyDoc = () => Math.floor(Math.random() * DOCS.length);
    if (a?.startsWith('w-')) { data = { w: a.slice(2) }; a = 'w'; }
    switch (a) {
      case 'w': this.selectWord(data.w); break;
      case 'random': {
        this.compareMode = false;
        const others = this.list.filter((e) => e.word !== this.sel);
        this.selectWord(others[Math.floor(Math.random() * others.length)].word);
        break;
      }
      case 'compareMode':
        this.compareMode = !this.compareMode;
        if (this.compareMode) this.ctx.toast(`📏 Now pick a second word to compare with ${this.sel}.`);
        break;
      case 'compare': {
        // compare the chosen word with another: one from its own group, then one from far away, in turn
        this.flip = !this.flip;
        const mine = this.word(this.sel).group;
        const pool = this.list.filter((e) => e.word !== this.sel && (this.flip ? e.group === mine : e.group !== mine));
        this.compareWith(pool[Math.floor(Math.random() * pool.length)].word);
        break;
      }
      case 'groups': case 'groupsToggle':
        this.groups = a === 'groups' ? true : !this.groups;
        if (this.groups) { this.count('groupsShown'); this.ctx.toast('🫧 The groups: nobody drew them. Similar words simply landed close together.'); }
        this.dirty = true;
        break;
      case 'tour':
        this.tourQ = TOUR.slice();
        this.tourWait = 0;
        this.ctx.toast('🗺️ The tour: the pin visits a word from each group, with its nearest neighbours.');
        break;
      case 'flat':
        this.compareMode = false;
        this.selectWord('castle');
        this.ctx.toast('🏰 Castle\'s true nearest neighbours are the other places, but the flat map cannot keep them all close: follow the lines, they show the truth.');
        break;
      case 'auto':
        this.auto = !this.auto;
        this.ctx.toast(this.auto ? '🔁 Auto on: when you leave the controls alone, the pin wanders from word to word.' : '⏹️ Auto off.');
        break;
      case 'mystery': case 'mysteryToggle':
        if (!this.needs('intermediate', 'Hiding the names')) break;
        this.mystery = a === 'mystery' ? true : !this.mystery;
        if (this.mystery) { this.count('mystery'); this.ctx.toast('🧮 Names hidden: this is what a real embedding looks like. Just numbers, which only mean something next to other lists.'); }
        this.dirty = true;
        break;
      case 'sentence':
        if (!this.needs('intermediate', 'Sentence embeddings')) break;
        this.docPick = data.i != null ? +data.i : anyDoc();
        this.embedSentence(DOCS[this.docPick]);
        break;
      case 'own': {
        if (!this.needs('intermediate', 'Sentence embeddings')) break;
        const t = this.boxText('own');
        if (t) this.embedSentence(t); else this.ctx.toast('✏️ Type a sentence in the box first.', 'warn');
        break;
      }
      case 'similar':
        if (!this.needs('intermediate', '"More like this"')) break;
        this.similar(data.i != null ? +data.i : this.docPick ?? anyDoc());
        break;
      case 'search':
        if (!this.needs('intermediate', 'Meaning search')) break;
        this.searchN = ((this.searchN ?? -1) + 1) % 4;
        this.search(data.q ?? SEARCHES[this.searchN]);
        break;
      case 'query': {
        if (!this.needs('intermediate', 'Meaning search')) break;
        const t = this.boxText('query');
        if (t) this.search(t, { typed: true }); else this.ctx.toast('✏️ Type a search in the box first.', 'warn');
        break;
      }
      case 'versus':
        if (!this.needs('intermediate', 'Keyword search')) break;
        this.search('a young cat');
        break;
      case 'topk':
        if (!this.needs('intermediate', 'Top-k')) break;
        this.k = data.k ? +data.k : 5;
        if (!data.k || this.view === 'search') this.search(this.query?.type === 'search' ? this.query.text : 'where royals live');
        break;
      case 'queen':
        if (!this.needs('advanced', 'Word sums')) break;
        this.sum('king', 'man', 'woman');
        break;
      case 'sum':
        if (!this.needs('advanced', 'Word sums')) break;
        this.sum(...data.s.split(','));
        break;
      case 'ownsum': {
        if (!this.needs('advanced', 'Word sums')) break;
        const [x, y, z] = ['sa', 'sb', 'sc'].map((n) => this.boxText(n).toLowerCase());
        if (x && y && z) this.sum(x, y, z); else this.ctx.toast('✏️ Type three words from the map, such as king, man and woman.', 'warn');
        break;
      }
      case 'bias':
        if (!this.needs('advanced', 'Bias')) break;
        this.showBias();
        break;
      case 'balance':
        if (!this.needs('advanced', 'Balancing the text')) break;
        this.setBalanced(!this.balanced);
        this.showBias();
        break;
      case 'measure':
        if (!this.needs('advanced', 'Distance')) break;
        this.measure = data.m;
        if (this.view === 'lookup') this.lookup(this.query.text);
        else if (this.view === 'word') this.selectWord(this.sel, { quiet: true });
        this.ctx.toast(data.m === 'distance' ? '📏 Ranking by straight-line distance: closest ends first.' : '🧭 Ranking by direction (cosine similarity).');
        break;
      case 'lookup':
        if (!this.needs('advanced', 'Distance')) break;
        this.lookup(data.q);
        break;
      case 'distance':
        if (!this.needs('advanced', 'Distance')) break;
        this.measure = 'distance';
        this.lookup('little');
        break;
      case 'store':
        if (!this.needs('advanced', 'The vector store')) break;
        this.store();
        break;
      case 'index': case 'indexToggle':
        if (!this.needs('advanced', 'The index')) break;
        this.useIndex = a === 'index' ? true : !this.useIndex;
        if (!this.stored && this.useIndex) this.store();
        if (a === 'index') this.search('fast ways to travel');
        else this.ctx.toast(this.useIndex ? '🗂️ Index on: a search only opens the drawer nearest to it.' : '🗂️ Index off: every card is compared.');
        break;
      case 'photos': case 'photosToggle':
        if (!this.needs('advanced', 'Photos')) break;
        this.photosOn = a === 'photos' ? true : !this.photosOn;
        if (a === 'photos') this.search('a pet animal');
        else this.ctx.toast(this.photosOn ? '🖼️ Four photos added: they land next to the words they show.' : '🖼️ Photos removed.');
        this.dirty = true;
        break;
      case 'rag':
        if (!this.needs('advanced', 'Asking the assistant')) break;
        this.ragN = ((this.ragN ?? -1) + 1) % QUESTIONS.length;
        this.rag(data.q ?? QUESTIONS[this.ragN]);
        break;
      default: break;
    }
    this.refreshAll();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const on = (k, v) => set(k, (n) => { n.className = v ? 'on' : ''; });
    const toggle = (k, v, yes, no) => set(k, (n) => { n.textContent = v ? yes : no; n.className = v ? 'on' : ''; });
    for (const e of this.biased) on(`w-${e.word}`, this.sel === e.word && this.view === 'word');
    toggle('compareMode', this.compareMode, `📏 Pick a word to compare with ${this.sel}…`, '📏 Compare two words');
    toggle('groups', this.groups, '🫧 Groups: shown', '🫧 Show the groups');
    toggle('auto', this.auto, '🔁 Auto: ON', '🔁 Auto: off');
    toggle('mystery', this.mystery, '🧮 Names: hidden', '🧮 Hide the names');
    for (const k of [1, 3, 5]) on(`k${k}`, this.k === k);
    toggle('balance', this.balanced, '⚖️ Text balanced: ON', '⚖️ Balance the text');
    on('m-cosine', this.measure === 'cosine'); on('m-distance', this.measure === 'distance');
    toggle('index', this.useIndex, '🗂️ Index: ON', '🗂️ Index: off');
    toggle('photos', this.photosOn, '🖼️ Photos: shown', '🖼️ Add the photos');
    set('status', (n) => { const s = esc(this.status); if (n.innerHTML !== s) n.innerHTML = s; });
    set('table', (n) => {
      const q = this.query;
      let rows = [];
      if (this.view === 'word') rows = this.neigh.map((r) => [r.word, this.measure === 'distance' ? r.dist.toFixed(2) : pct(r.sim)]);
      else if (this.view === 'compare') rows = [[`${this.cmp.a} ↔ ${this.cmp.b}`, pct(this.cmp.s)]];
      else if (this.view === 'sentence') rows = q.near.map((r) => [r.word, pct(r.sim)]);
      else if (this.view === 'bias') rows = JOBS.map((j) => [`${j}: man / woman`, `${pct(cosine(this.word(j).v, this.word('man').v))} / ${pct(cosine(this.word(j).v, this.word('woman').v))}`]);
      else if (q?.results) rows = q.results.map((r) => [r.word ?? r.text, this.measure === 'distance' && r.dist != null ? r.dist.toFixed(2) : pct(r.sim)]);
      const s = rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('');
      if (n.innerHTML !== s) n.innerHTML = s;
    });
  }
}

