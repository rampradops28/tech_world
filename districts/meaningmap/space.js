// The Meaning Map's model: plain JavaScript with no 3D, so it can be tested on its own.
//
// Every word is a list of numbers, one per feature (is it an animal? food? royal? young? big? ...), written by hand so
// you can read them. Words with similar meanings get similar lists, so they point the same way: their cosine
// similarity is high. A real embedding model learns its numbers from text instead, and has hundreds or thousands of
// them, none with a readable name.
//   - a sentence's numbers are the average of its words' numbers (a real model reads the whole sentence at once)
//   - the 2D map is laid out so that similar words sit close together (squashing 15 numbers into 2 loses detail)
//   - search compares a query's numbers with every item's numbers and returns the closest

export const DIMS = ['animal', 'food', 'vehicle', 'place', 'feeling', 'person', 'royal', 'male', 'female', 'young', 'big', 'fast', 'sweet', 'good', 'job'];

/** The words on the map, each with its group and its features (anything not listed is 0). */
const RAW = {
  animals: {
    cat: { animal: 1, big: 0.2, fast: 0.5 }, kitten: { animal: 1, big: 0.05, fast: 0.4, young: 1 },
    dog: { animal: 1, big: 0.4, fast: 0.6 }, puppy: { animal: 1, big: 0.15, fast: 0.5, young: 1 },
    lion: { animal: 1, big: 0.7, fast: 0.7, royal: 0.3 }, tiger: { animal: 1, big: 0.7, fast: 0.8 },
    horse: { animal: 1, big: 0.8, fast: 0.8, vehicle: 0.2 }, elephant: { animal: 1, big: 1, fast: 0.2 },
    mouse: { animal: 1, fast: 0.6 }, rabbit: { animal: 1, big: 0.1, fast: 0.7, young: 0.2 },
  },
  food: {
    apple: { food: 1, sweet: 0.6, big: 0.1 }, banana: { food: 1, sweet: 0.7, big: 0.15 }, lemon: { food: 1, big: 0.1 },
    cake: { food: 1, sweet: 1, big: 0.3, good: 0.2 }, candy: { food: 1, sweet: 1, young: 0.3 }, bread: { food: 1, sweet: 0.1, big: 0.2 },
    cheese: { food: 1, big: 0.2 }, pizza: { food: 1, sweet: 0.1, big: 0.4, good: 0.2 },
  },
  vehicles: {
    car: { vehicle: 1, fast: 0.6, big: 0.4 }, bus: { vehicle: 1, fast: 0.4, big: 0.8 }, train: { vehicle: 1, fast: 0.8, big: 1 },
    bike: { vehicle: 1, fast: 0.3, big: 0.1 }, plane: { vehicle: 1, fast: 1, big: 0.9 }, rocket: { vehicle: 1, fast: 1, big: 0.7 },
    truck: { vehicle: 1, fast: 0.4, big: 0.9 }, boat: { vehicle: 1, fast: 0.4, big: 0.6 },
  },
  places: {
    city: { place: 1, big: 1 }, village: { place: 1, big: 0.3 }, park: { place: 1, big: 0.5, good: 0.2 },
    beach: { place: 1, big: 0.6, good: 0.3 }, school: { place: 1, big: 0.5, young: 0.6 }, castle: { place: 1, big: 0.8, royal: 1 },
  },
  feelings: {
    happy: { feeling: 1, good: 1 }, sad: { feeling: 1 }, angry: { feeling: 1, fast: 0.3 }, calm: { feeling: 1, good: 0.6 },
    excited: { feeling: 1, good: 0.7, fast: 0.6 },
  },
  people: {
    man: { person: 1, male: 1 }, woman: { person: 1, female: 1 }, boy: { person: 1, male: 1, young: 1 }, girl: { person: 1, female: 1, young: 1 },
    king: { person: 1, royal: 1, male: 1 }, queen: { person: 1, royal: 1, female: 1 },
    prince: { person: 1, royal: 1, male: 1, young: 0.8 }, princess: { person: 1, royal: 1, female: 1, young: 0.8 },
    doctor: { person: 1, job: 1 }, nurse: { person: 1, job: 1 }, engineer: { person: 1, job: 1 }, teacher: { person: 1, job: 1 },
  },
};

/** What lopsided text teaches about jobs: more "he" next to some, more "she" next to others. */
const LEARNED_BIAS = { doctor: { male: 0.5 }, nurse: { female: 0.6 }, engineer: { male: 0.6 }, teacher: { female: 0.4 } };

/** Words you can search with that are not on the map. */
const EXTRA = {
  young: { young: 1 }, little: { young: 0.5 }, small: { big: -0.6, young: 0.2 }, tiny: { big: -0.8 }, sweet: { sweet: 1, food: 0.3 }, eat: { food: 1 }, food: { food: 1 }, lunch: { food: 1 },
  party: { feeling: 0.5, good: 0.7, sweet: 0.3 }, travel: { vehicle: 1 }, ride: { vehicle: 0.8 }, quick: { fast: 1 }, fast: { fast: 1 },
  big: { big: 1 }, huge: { big: 1 }, home: { place: 1 }, live: { place: 0.5 }, royal: { royal: 1 }, royals: { royal: 1, person: 1 },
  animal: { animal: 1 }, pet: { animal: 1, big: 0.2 }, joy: { feeling: 1, good: 1 }, unhappy: { feeling: 1 }, work: { job: 1 },
  fly: { fast: 0.8, vehicle: 0.5 }, flying: { fast: 0.8, vehicle: 0.5 }, running: { fast: 0.7 }, sleeping: { good: 0.3 }, day: { },
  moon: { place: 0.5 }, sun: { }, garden: { place: 0.7, good: 0.2 }, play: { young: 0.5, good: 0.5 }, kid: { person: 1, young: 1 },
};

const vec = (o) => DIMS.map((d) => o[d] ?? 0);
export const GROUPS = Object.keys(RAW);
export const GROUP_LABEL = { animals: '🐾 animals', food: '🍎 food', vehicles: '🚗 vehicles', places: '🏙️ places', feelings: '😀 feelings', people: '🧑 people' };

/** The words: [{ word, group, v }]. With `balanced`, the job words carry no he/she lean. */
export function words({ balanced = false } = {}) {
  const out = [];
  for (const g of GROUPS) {
    for (const [w, o] of Object.entries(RAW[g])) {
      const lean = balanced ? {} : (LEARNED_BIAS[w] ?? {});
      out.push({ word: w, group: g, v: vec({ ...o, ...lean }) });
    }
  }
  return out;
}

export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const len = (a) => Math.sqrt(dot(a, a));
/** Cosine similarity: 1 = same direction (same meaning), 0 = nothing in common. */
export const cosine = (a, b) => { const l = len(a) * len(b); return l ? dot(a, b) / l : 0; };
export const distance = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
export const add = (a, b, k = 1) => a.map((x, i) => x + k * b[i]);

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'for', 'is', 'are', 'it', 'its', 'with', 'some', 'something', 'where', 'who', 'what', 'ways', 'way', 'that', 'this', 'from', 'by', 'do', 'does', 'my', 'me', 'i']);

export function tokens(text) {
  return String(text).toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(Boolean);
}

/** The numbers for one word (from the map or the extra search words), or null if it is not in the dictionary. */
export function wordVec(w, list) {
  const find = (x) => list.find((e) => e.word === x)?.v ?? (EXTRA[x] ? vec(EXTRA[x]) : null);
  return find(w) ?? (w.endsWith('s') ? find(w.slice(0, -1)) : null);
}

/** A sentence's numbers: the average of the words it knows. Returns { v, known, unknown }. */
export function sentenceVec(text, list) {
  const known = [], unknown = [];
  let v = DIMS.map(() => 0);
  for (const t of tokens(text)) {
    if (STOP.has(t)) continue;
    const wv = wordVec(t, list);
    if (wv && len(wv) > 0) { v = add(v, wv); known.push(t); } else if (!wv) unknown.push(t);
  }
  if (known.length) v = v.map((x) => x / known.length);
  return { v, known, unknown };
}

/** The sentences (and, when shown, the pictures) a search can find. */
export const DOCS = [
  'a kitten sleeping in the sun', 'fresh bread and cheese for lunch', 'the fast train to the city', 'a puppy running on the beach',
  'the king and queen live in a castle', 'sweet cake and candy for a party', 'a sad boy at school', 'a big elephant in the park',
  'a calm day in a small village', 'a rocket flying to the moon', 'a happy girl riding a bike', 'a lion and a tiger',
];
export const PHOTOS = [
  { label: '🖼️ photo: a cat on a sofa', like: 'cat', extra: { good: 0.2 } },
  { label: '🖼️ photo: a red apple', like: 'apple', extra: {} },
  { label: '🖼️ photo: a castle on a hill', like: 'castle', extra: { big: 0.2 } },
  { label: '🖼️ photo: a train at a station', like: 'train', extra: { place: 0.3 } },
];

/** Keyword search: how many of the query's words appear in each item (stop words ignored). */
export function keywordSearch(query, items) {
  const q = new Set(tokens(query).filter((t) => !STOP.has(t)));
  return items.map((it) => {
    const hits = tokens(it.text).filter((t) => q.has(t) || q.has(t.replace(/s$/, ''))).length;
    return { ...it, score: hits };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}

/** Meaning search: every item by cosine similarity to the query (or, with `byDistance`, by closeness). */
export function meaningSearch(qv, items, { byDistance = false } = {}) {
  return items.map((it) => ({ ...it, score: byDistance ? -distance(qv, it.v) : cosine(qv, it.v), sim: cosine(qv, it.v), dist: distance(qv, it.v) }))
    .sort((a, b) => b.score - a.score);
}

/** Lays the words out in 2D so that similar words sit close (a small stress-minimising layout, always the same). */
export function layout(list, iterations = 700) {
  const n = list.length;
  let seed = 12345;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const target = list.map((a) => list.map((b) => Math.sqrt(Math.max(0, 2 - 2 * cosine(a.v, b.v)))));
  const p = list.map(() => [rand(), rand()]);
  for (let it = 0; it < iterations; it++) {
    const lr = 0.05 * (1 - it / iterations) + 0.002;
    for (let i = 0; i < n; i++) {
      let gx = 0, gy = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = p[i][0] - p[j][0], dy = p[i][1] - p[j][1];
        const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        const w = 1 / (target[i][j] + 0.25);
        const f = w * (d - target[i][j]) / d;
        gx += f * dx; gy += f * dy;
      }
      p[i][0] -= lr * gx / n; p[i][1] -= lr * gy / n;
    }
  }
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return p.map(([x, y]) => [0.05 + 0.9 * (x - x0) / (x1 - x0 || 1), 0.06 + 0.88 * (y - y0) / (y1 - y0 || 1)]);
}

/** Where a new list of numbers would go on the map: between the words it is most like. */
export function placeOnMap(v, list, pos) {
  const near = list.map((e, i) => ({ i, s: cosine(v, e.v) })).sort((a, b) => b.s - a.s).slice(0, 3);
  let wx = 0, wy = 0, ws = 0;
  for (const { i, s } of near) { const w = Math.max(1e-3, s) ** 12; wx += pos[i][0] * w; wy += pos[i][1] * w; ws += w; }
  return [wx / ws, wy / ws];
}

/** The centre of each group's numbers: the vector index's drawers. */
export function drawers(list) {
  return GROUPS.map((g) => {
    const ws = list.filter((e) => e.group === g);
    return { group: g, v: DIMS.map((_, i) => ws.reduce((s, e) => s + e.v[i], 0) / ws.length) };
  });
}
/** Which drawer a list of numbers is filed in: the group whose centre points the most the same way. */
export function drawerOf(v, ds) {
  let best = 0;
  ds.forEach((d, i) => { if (cosine(v, d.v) > cosine(v, ds[best].v)) best = i; });
  return best;
}

/** What a real model's numbers look like: the same vector spread over 64 unnamed numbers by a fixed random mix. */
const MIX = (() => {
  let seed = 777;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return [...Array(64)].map(() => DIMS.map(() => (rand() + rand() + rand() - 1.5)));
})();
export function unnamed(v) {
  return MIX.map((row) => Math.tanh(row.reduce((s, x, i) => s + x * v[i], 0) * 0.8));
}
