// The Learning Gym's model and its fruit: plain JavaScript with no 3D, so it can be tested on its own.
//
// Every fruit has two measurements, its size and its colour (0 = green, 1 = red), both from 0 to 1, and an answer from
// tasting it: sweet or sour. The hidden rule: redder fruit are sweeter, and big fruit are sweet even when quite green.
// The model never sees the rule, only the fruit.
//
// The model is a real one, just tiny: it adds up its features, each times a knob (a weight), and squashes the total
// into a chance of "sweet" from 0 to 100% (logistic regression). Training is the real loop too: guess, measure the
// mistake (the loss: small when it was confidently right, big when it was confidently wrong), and turn every knob a
// little in the direction that makes that mistake smaller (gradient descent).
//   straight  3 knobs: start, size, colour, so its fence between sweet and sour is a straight line
//   bendy     10 knobs: also size², size×colour, colour², and so on, so its fence can bend round any fruit

/** The hidden rule's edge: fruit redder than this are sweet. */
export const edge = (s) => 0.72 - 0.22 * s - 0.4 / (1 + Math.exp(-(s - 0.62) * 25));
export const isSweet = (s, c) => c > edge(s);

function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

/** `n` fruit picked at random (always the same ones for a seed), none of them right on the edge. */
export function makeFruit(n, seed, { maxS = 1 } = {}) {
  const r = seeded(seed), out = [];
  while (out.length < n) {
    const s = maxS * r(), c = r();
    if (Math.abs(c - edge(s)) < 0.03) continue;
    out.push({ s, c, t: isSweet(s, c), wrong: false });
  }
  return out;
}

/** The baskets of practice fruit, and the exam fruit the model never trains on. */
export const BASKETS = {
  normal: { n: 28, seed: 7, label: '28 fruit' },
  small: { n: 14, seed: 5, label: '14 fruit (small)' },
  big: { n: 90, seed: 13, label: '90 fruit (big)' },
  lopsided: { n: 28, seed: 17, maxS: 0.5, label: '28 small fruit only (lopsided)' },
};
export const EXAM = makeFruit(40, 99);

/** A basket, with about one label in five flipped when `wrong` is set (a tired taster). */
export function basket(name, { wrong = false } = {}) {
  const b = BASKETS[name];
  const fruit = makeFruit(b.n, b.seed, { maxS: b.maxS ?? 1 });
  if (wrong) {
    const r = seeded(b.seed + 1000);
    for (const f of fruit) if (r() < 0.2) { f.t = !f.t; f.wrong = true; }
  }
  return fruit;
}

export const KNOBS = {
  straight: ['start', 'size', 'colour'],
  bendy: ['start', 'size', 'colour', 'size²', 'size×col', 'colour²', 'size³', 'size²×col', 'size×col²', 'colour³'],
};

/** What the model gets to see of a fruit: its features, from -1 to 1. With `blind`, the colour is hidden (always 0). */
export function features(kind, s, c, blind = false) {
  const x = 2 * s - 1, y = blind ? 0 : 2 * c - 1;
  if (kind === 'straight') return [1, x, y];
  return [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y];
}

const squash = (z) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

/** A model: its knobs (weights), and the training loop. */
export class Brain {
  constructor(kind = 'straight', seed = 1) {
    this.kind = kind;
    const r = seeded(seed * 7919 + 17);
    this.w = KNOBS[kind].map(() => (r() - 0.5) * 1.2);
    this.blind = false;
  }

  /** Its chance (0 to 1) that a fruit is sweet, with these knobs (or its own). */
  p(s, c, w = this.w) {
    const f = features(this.kind, s, c, this.blind);
    let z = 0;
    for (let i = 0; i < f.length; i++) z += f[i] * w[i];
    return squash(z);
  }

  /** How wrong it was on one fruit: about 0 when confidently right, large when confidently wrong. */
  mistake(fruit, w = this.w) {
    const p = this.p(fruit.s, fruit.c, w);
    return -Math.log(Math.max(1e-6, fruit.t ? p : 1 - p));
  }

  loss(fruit, w = this.w) {
    if (!fruit.length) return 0;
    let sum = 0;
    for (const f of fruit) sum += this.mistake(f, w);
    return sum / fruit.length;
  }

  /** The share it gets right, from 0 to 1. */
  score(fruit, w = this.w) {
    if (!fruit.length) return 0;
    let right = 0;
    for (const f of fruit) if ((this.p(f.s, f.c, w) > 0.5) === f.t) right++;
    return right / fruit.length;
  }

  /** One fruit: guess, check, and turn every knob a little. Returns the guess and the knobs before and after. */
  learnOne(fruit, rate) {
    const before = this.w.slice();
    const p = this.p(fruit.s, fruit.c);
    const f = features(this.kind, fruit.s, fruit.c, this.blind);
    const err = p - (fruit.t ? 1 : 0);
    this.w = this.w.map((v, i) => v - rate * err * f[i]);
    return { p, right: (p > 0.5) === fruit.t, before, after: this.w.slice() };
  }

  /** A whole basket at once (a batch): the knobs turn once, by the average of every fruit's nudge. */
  learnBatch(fruit, rate) {
    const before = this.w.slice();
    const g = this.w.map(() => 0);
    for (const fr of fruit) {
      const f = features(this.kind, fr.s, fr.c, this.blind);
      const err = this.p(fr.s, fr.c) - (fr.t ? 1 : 0);
      for (let i = 0; i < g.length; i++) g[i] += err * f[i] / fruit.length;
    }
    this.w = this.w.map((v, i) => v - rate * g[i]);
    return { before, after: this.w.slice() };
  }
}

/** A shuffled order for one round (an epoch) through a basket. */
export function shuffled(n, rand = Math.random) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
