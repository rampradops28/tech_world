// The animated diagram on each Meaning Map lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

const GC = { animals: '#ff9f1c', food: '#ff5d73', vehicles: '#2f7de1', places: '#14a697', feelings: '#f5b800', people: '#8e5cf7' };
const SEA = '#eaf6ff';

/** A small map at (x, y), w by h, with labelled dots [[u, v, word, group]] (u, v from 0 to 1). */
function minimap(x, y, w, h, dots, { labels = true, clouds = false } = {}) {
  const px = (u) => x + u * w, py = (v) => y + v * h;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${SEA}" stroke="${C.line}" stroke-width="1.5"/>`;
  if (clouds) {
    const groups = {};
    for (const [u, v, , g] of dots) (groups[g] ??= []).push([px(u), py(v)]);
    for (const [g, pts] of Object.entries(groups)) {
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const r = Math.max(16, ...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy))) + 12;
      s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${GC[g]}" opacity="0.16"/>`;
    }
  }
  for (const [u, v, word, g] of dots) {
    s += `<circle cx="${px(u)}" cy="${py(v)}" r="4.5" fill="${GC[g]}" stroke="#fff" stroke-width="1.4"/>`;
    if (labels) s += text(px(u), py(v) - 9, word, { size: 9.5, fill: C.ink });
  }
  return s;
}
const P = (pts, x, y, w, h) => pts.map(([u, v]) => [x + u * w, y + v * h]);
/** Horizontal bars for a list of [name, value 0..1], at x, y, each row dy apart. */
function bars(x, y, rows, { dy = 15, w = 80, color = C.blue, names = true } = {}) {
  return rows.map(([n, v], i) => (names ? text(x - 6, y + i * dy, n, { size: 9.5, fill: C.soft, anchor: 'end' }) : '') +
    `<rect x="${x}" y="${y + i * dy - 5}" width="${w}" height="10" rx="3" fill="${C.belt}"/>` +
    `<rect x="${x}" y="${y + i * dy - 5}" width="${Math.max(1, v * w)}" height="10" rx="3" fill="${color}"/>`).join('');
}
const WORLD = [[0.12, 0.25, 'cat', 'animals'], [0.2, 0.15, 'kitten', 'animals'], [0.24, 0.32, 'dog', 'animals'], [0.32, 0.2, 'puppy', 'animals'],
  [0.78, 0.22, 'cake', 'food'], [0.88, 0.32, 'apple', 'food'], [0.7, 0.36, 'bread', 'food'],
  [0.2, 0.78, 'car', 'vehicles'], [0.34, 0.86, 'bus', 'vehicles'], [0.12, 0.88, 'train', 'vehicles'],
  [0.72, 0.76, 'king', 'people'], [0.86, 0.84, 'queen', 'people'], [0.62, 0.86, 'boy', 'people']];
const pulse = (cx, cy, color = C.red) => `<circle cx="${cx}" cy="${cy}" r="6" fill="none" stroke="${color}" stroke-width="2.4">` +
  `<animate attributeName="r" values="6;16;6" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0.2;1" dur="1.8s" repeatCount="indefinite"/></circle>`;
const pin = (x, y, color = C.red) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 14}" stroke="${C.ink}" stroke-width="2"/><circle cx="${x}" cy="${y - 16}" r="5.5" fill="${color}" stroke="#fff" stroke-width="1.4"/>`;
const card = (x, y, s, { w = 150, fill = '#fff', stroke = C.line, color = C.ink, size = 10 } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="20" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>` + text(x + 7, y + 10.5, s, { size, fill: color, anchor: 'start' });

export const diagrams = {
  // ---------------------------------------------------------------- basic
  overview: () => svg(
    box(12, 54, 74, 60, { label: '"kitten"', sub: 'a word', icon: '🐱' }) +
    arrow(90, 84, 118, 84) +
    `<rect x="122" y="62" width="76" height="44" rx="8" fill="#fff" stroke="${C.purple}" stroke-width="2"/>` +
    text(160, 76, '[1, 0, 0, 0.05,', { size: 9.5, fill: C.purple }) + text(160, 92, ' 1, 0.4, …]', { size: 9.5, fill: C.purple }) +
    arrow(202, 84, 228, 84) +
    minimap(232, 30, 118, 110, WORLD.slice(0, 7).concat(WORLD.slice(7, 9)), { labels: false }) +
    pulse(232 + 0.2 * 118, 30 + 0.15 * 110) +
    text(180, 172, 'a word → a list of numbers → a spot on the map', { size: 11, fill: C.soft })),

  numbers: () => svg(
    emoji(46, 70, '🐱', 34) + text(46, 104, 'kitten', { size: 13, weight: 700 }) +
    bars(150, 26, [['animal', 1], ['food', 0], ['vehicle', 0], ['royal', 0], ['young', 1], ['big', 0.05], ['fast', 0.4], ['sweet', 0]], { color: C.orange }) +
    emoji(276, 70, '🚌', 30) + text(276, 102, 'bus', { size: 13, weight: 700 }) +
    bars(330, 26, [['', 0], ['', 0], ['', 1], ['', 0], ['', 0], ['', 0.8], ['', 0.4], ['', 0]], { w: 22, color: C.blue, names: false }) +
    text(180, 168, 'every word: the same numbers, in the same order', { size: 11, fill: C.soft })),

  close: () => {
    const [kx, ky] = P([[0.2, 0.15]], 30, 24, 300, 140)[0], [px, py] = P([[0.32, 0.2]], 30, 24, 300, 140)[0], [zx, zy] = P([[0.88, 0.32]], 30, 24, 300, 140)[0];
    return svg(minimap(30, 24, 300, 140, WORLD) +
      `<line x1="${px}" y1="${py}" x2="${kx}" y2="${ky}" stroke="${C.green}" stroke-width="3"/>` + tag((px + kx) / 2 + 14, (py + ky) / 2 + 16, 'close', C.green) +
      `<line x1="${px}" y1="${py}" x2="${zx}" y2="${zy}" stroke="${C.red}" stroke-width="2" stroke-dasharray="5 4"/>` + tag((px + zx) / 2, (py + zy) / 2 + 14, 'far', C.red) +
      text(180, 184, 'similar meaning → nearby spot', { size: 11, fill: C.soft }));
  },

  neighbours: () => {
    const x = 30, y = 24, w = 300, h = 140;
    const pts = { apple: [0.6, 0.45], banana: [0.66, 0.36], cake: [0.5, 0.3], candy: [0.44, 0.42], bread: [0.72, 0.58], lemon: [0.56, 0.62], bus: [0.15, 0.8], cat: [0.15, 0.2] };
    const at = (k) => [x + pts[k][0] * w, y + pts[k][1] * h];
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${SEA}" stroke="${C.line}" stroke-width="1.5"/>`;
    const near = [['banana', '100%'], ['cake', '95%'], ['candy', '95%'], ['bread', '90%'], ['lemon', '86%']];
    near.forEach(([k, p], i) => { const [a, b] = at('apple'), [c, d] = at(k); s += during(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${C.ink}" stroke-width="2"/>` + tag(c + (c > a ? 18 : -18), d - 2, p, C.ink), 0.1 + i * 0.1, 0.95, 5); });
    for (const k of Object.keys(pts)) { const [a, b] = at(k); s += `<circle cx="${a}" cy="${b}" r="4.5" fill="${k === 'bus' ? GC.vehicles : k === 'cat' ? GC.animals : GC.food}" stroke="#fff" stroke-width="1.4"/>` + text(a, b + 11, k, { size: 9.5 }); }
    const [a, b] = at('apple');
    return svg(s + pin(a, b) + text(180, 184, 'the five closest: its nearest neighbours', { size: 11, fill: C.soft }));
  },

  similarity: () => svg(
    // two arrows from one point: same direction scores high, different scores low
    `<circle cx="70" cy="140" r="4" fill="${C.ink}"/>` +
    arrow(70, 140, 160, 60, { color: C.orange, width: 3 }) + arrow(70, 140, 170, 72, { color: C.orange, width: 3 }) +
    text(176, 52, 'cat', { size: 11, weight: 700, fill: C.orange }) + text(188, 74, 'dog', { size: 11, weight: 700, fill: C.orange }) +
    tag(110, 52, '99%', C.green) +
    `<circle cx="230" cy="140" r="4" fill="${C.ink}"/>` +
    arrow(230, 140, 300, 50, { color: C.orange, width: 3 }) + arrow(230, 140, 340, 138, { color: C.blue, width: 3 }) +
    text(306, 42, 'cat', { size: 11, weight: 700, fill: C.orange }) + text(342, 124, 'bus', { size: 11, weight: 700, fill: C.blue }) +
    tag(300, 100, '24%', C.red) +
    text(180, 178, 'same direction = similar · different direction = not', { size: 11, fill: C.soft })),

  clusters: () => svg(
    minimap(30, 24, 300, 140, WORLD, { clouds: true }) +
    tag(70, 178, '🐾 animals', GC.animals) + tag(150, 178, '🍎 food', GC.food) + tag(222, 178, '🚗 vehicles', GC.vehicles) + tag(302, 178, '🧑 people', GC.people)),

  flatmap: () => svg(
    `<rect x="16" y="40" width="96" height="96" rx="8" fill="#fff" stroke="${C.line}"/>` +
    [...Array(15).keys()].map((i) => `<rect x="${24 + (i % 5) * 17}" y="${50 + Math.floor(i / 5) * 26}" width="12" height="${8 + ((i * 7) % 11)}" rx="2" fill="${C.purple}" opacity="0.75"/>`).join('') +
    text(64, 150, '15 numbers', { size: 11, weight: 700 }) +
    arrow(118, 88, 160, 88) + text(139, 74, 'squash', { size: 10, fill: C.soft }) +
    minimap(166, 30, 180, 112, [[0.3, 0.3, 'castle', 'places'], [0.62, 0.5, 'king', 'people'], [0.2, 0.62, 'park', 'places'], [0.48, 0.78, 'city', 'places'], [0.78, 0.36, 'queen', 'people']]) +
    text(256, 160, '2 directions: a picture', { size: 11, weight: 700 }) +
    text(180, 186, 'some detail is lost; the numbers keep the truth', { size: 11, fill: C.soft })),

  // ---------------------------------------------------------------- intermediate
  dimensions: () => {
    let strip = '';
    for (let i = 0; i < 64; i++) { const v = Math.sin(i * 12.9898) * 43758.5453 % 1; const k = Math.abs(v); strip += `<rect x="${22 + i * 5}" y="96" width="4.4" height="26" fill="hsl(${200 - k * 190}, 80%, ${70 - k * 25}%)"/>`; }
    return svg(
      text(180, 30, 'this city: 15 numbers, each with a name', { size: 11.5, weight: 700 }) +
      ['animal', 'food', 'vehicle', 'royal', 'young', 'big'].map((n, i) => tag(44 + i * 55, 56, n, C.blue)).join('') +
      text(180, 84, 'a real model: hundreds of numbers, no names', { size: 11.5, weight: 700 }) + strip +
      text(180, 140, '0.031  -0.442  0.117  0.902  -0.067  …  (768 of them)', { size: 10.5, fill: C.soft }) +
      text(180, 172, 'you cannot read one: you can only compare them', { size: 11, fill: C.purple }));
  },

  learned: () => svg(
    card(20, 30, 'I ate a ripe ____ .', { w: 160, size: 11 }) +
    during(tag(132, 40, 'banana', GC.food), 0, 0.33, 4.5) + during(tag(132, 40, 'apple', GC.food), 0.33, 0.66, 4.5) + during(tag(132, 40, 'pear', GC.food), 0.66, 1, 4.5) +
    card(20, 76, 'She drove the ____ home.', { w: 160, size: 11 }) +
    during(tag(146, 86, 'car', GC.vehicles), 0, 0.5, 4.5) + during(tag(146, 86, 'truck', GC.vehicles), 0.5, 1, 4.5) +
    arrow(190, 62, 222, 62) +
    minimap(228, 22, 120, 100, [[0.2, 0.25, 'banana', 'food'], [0.4, 0.18, 'apple', 'food'], [0.3, 0.4, 'pear', 'food'], [0.65, 0.72, 'car', 'vehicles'], [0.82, 0.82, 'truck', 'vehicles']]) +
    text(180, 160, 'words that fill the same gaps get similar numbers', { size: 11, fill: C.soft })),

  sentence: () => svg(
    card(14, 24, '"a kitten sleeping in the sun"', { w: 196, size: 11 }) +
    tag(42, 64, 'kitten', GC.animals) + tag(110, 64, 'sleeping', C.grey, C.ink) + tag(170, 64, 'sun ?', '#dde3ec', C.soft) +
    arrow(42, 76, 100, 106) + arrow(110, 76, 104, 106) +
    box(60, 108, 100, 36, { label: 'average', sub: 'of the words it knows', stroke: C.purple }) +
    arrow(164, 126, 224, 110) +
    minimap(228, 30, 120, 110, [[0.2, 0.2, 'cat', 'animals'], [0.35, 0.3, 'puppy', 'animals'], [0.75, 0.75, 'cake', 'food']], { labels: true }) +
    blink(`<rect x="${228 + 0.24 * 120}" y="${30 + 0.38 * 110}" width="18" height="12" rx="2" fill="#fff" stroke="${C.purple}" stroke-width="2"/>`) +
    text(180, 180, 'one list of numbers for the whole sentence', { size: 11, fill: C.soft })),

  search: () => {
    const qx = 228 + 0.72 * 118, qy = 28 + 0.3 * 110;
    return svg(
      card(14, 30, '🔎 where royals live', { w: 150, size: 11 }) +
      mover(`<circle r="6" fill="${C.blue}"/>`, `M 160 40 Q 220 0 ${qx} ${qy}`, { dur: 3 }) +
      minimap(228, 28, 118, 110, [[0.75, 0.38, 'king', 'people'], [0.88, 0.22, 'queen', 'people'], [0.2, 0.3, 'cat', 'animals'], [0.3, 0.8, 'bus', 'vehicles']]) +
      pulse(qx, qy, C.blue) +
      card(14, 84, '1. the king and queen live in a castle  91%', { w: 200, size: 9.5, stroke: C.green }) +
      card(14, 110, '2. a sad boy at school  38%', { w: 200, size: 9.5 }) +
      card(14, 136, '3. a happy girl riding a bike  27%', { w: 200, size: 9.5 }) +
      text(180, 180, 'no shared words needed: only close meaning', { size: 11, fill: C.soft }));
  },

  keyword: () => svg(
    card(105, 14, '🔎 a young cat', { w: 150, size: 11 }) +
    box(14, 50, 160, 96, { label: '', stroke: C.green }) + text(94, 66, 'meaning search', { size: 11.5, weight: 700, fill: C.green }) +
    card(24, 82, 'a kitten sleeping in the sun', { w: 140, size: 9.5, stroke: C.green }) + text(94, 118, '97% similar', { size: 11, weight: 700, fill: C.green }) +
    box(186, 50, 160, 96, { label: '', stroke: C.red }) + text(266, 66, 'keyword search', { size: 11.5, weight: 700, fill: C.red }) +
    text(266, 96, 'no card says', { size: 10.5, fill: C.soft }) + text(266, 112, '"young" or "cat"', { size: 10.5, fill: C.soft }) + cross(266, 104, 22, 'rgba(229,72,77,0.35)') +
    text(180, 174, 'keywords match letters; embeddings match meaning', { size: 11, fill: C.soft })),

  topk: () => {
    const rows = [['the king and queen…', 0.91], ['a sad boy at school', 0.38], ['a happy girl…', 0.27], ['a calm day…', 0.2], ['a big elephant…', 0.15]];
    let s = '';
    rows.forEach(([t, v], i) => {
      const y = 26 + i * 26;
      s += during(`<g>${card(30, y, t, { w: 170, size: 10, stroke: i ? C.line : C.green })}<rect x="210" y="${y + 4}" width="${v * 110}" height="12" rx="3" fill="${v >= 0.5 ? C.green : C.grey}"/>` + text(330, y + 10, `${Math.round(v * 100)}%`, { size: 10.5 }) + '</g>', i === 0 ? 0 : i < 3 ? 0.34 : 0.67, 1, 6);
    });
    return svg(s + during(tag(180, 168, 'top 1', C.ink), 0, 0.34, 6) + during(tag(180, 168, 'top 3', C.ink), 0.34, 0.67, 6) + during(tag(180, 168, 'top 5: weak ones creep in', C.ink), 0.67, 1, 6) +
      `<line x1="${210 + 0.5 * 110}" y1="22" x2="${210 + 0.5 * 110}" y2="156" stroke="${C.red}" stroke-dasharray="4 3"/>` + text(210 + 0.5 * 110, 16, 'floor 50%', { size: 9.5, fill: C.red }));
  },

  uses: () => svg(
    box(14, 26, 104, 60, { label: 'search', sub: 'answers in other words', icon: '🔎' }) +
    box(128, 26, 104, 60, { label: 'more like this', sub: 'videos, shops', icon: '👍' }) +
    box(242, 26, 104, 60, { label: 'sorting mail', sub: 'groups, spam', icon: '📬' }) +
    box(70, 100, 104, 60, { label: 'duplicates', sub: 'over 95% similar', icon: '👯' }) +
    box(186, 100, 104, 60, { label: 'assistants', sub: 'find pages to read', icon: '💬' }) +
    text(180, 182, 'all of them: nearest neighbours in an embedding', { size: 11, fill: C.soft })),

  // ---------------------------------------------------------------- advanced
  arithmetic: () => {
    const m = [70, 140], w = [150, 140], k = [80, 60], q = [160, 60];
    return svg(
      `<rect x="30" y="30" width="170" height="140" rx="8" fill="${SEA}" stroke="${C.line}"/>` +
      [[m, 'man'], [w, 'woman'], [k, 'king'], [q, 'queen']].map(([[x, y], s]) => `<circle cx="${x}" cy="${y}" r="5" fill="${GC.people}" stroke="#fff" stroke-width="1.5"/>` + text(x, y + 14, s, { size: 10.5 })).join('') +
      arrow(m[0] + 6, m[1], w[0] - 7, w[1], { color: C.pink, width: 3 }) +
      mover(`<circle r="5" fill="${C.pink}"/>`, `M ${k[0]} ${k[1]} L ${q[0] - 2} ${q[1]}`, { dur: 2.6 }) +
      arrow(k[0] + 6, k[1], q[0] - 8, q[1], { color: C.pink, width: 3, dash: true }) +
      text(270, 56, 'king', { size: 13, weight: 700 }) + text(270, 78, '− man', { size: 13, weight: 700, fill: C.soft }) +
      text(270, 100, '+ woman', { size: 13, weight: 700, fill: C.pink }) + `<line x1="224" y1="114" x2="316" y2="114" stroke="${C.ink}" stroke-width="2"/>` +
      text(270, 132, '≈ queen', { size: 15, weight: 800, fill: C.purple }) +
      text(270, 170, 'the same step, twice', { size: 11, fill: C.soft }));
  },

  bias: () => svg(
    text(64, 30, 'man', { size: 13, weight: 700, fill: C.blue }) + text(296, 30, 'woman', { size: 13, weight: 700, fill: C.pink }) +
    [['doctor', 0.71, 0.47], ['nurse', 0.46, 0.74], ['engineer', 0.74, 0.46]].map(([j, a, b], i) => {
      const y = 62 + i * 34;
      return text(180, y, j, { size: 12, weight: 700 }) +
        `<rect x="${130 - a * 100}" y="${y - 6}" width="${a * 100}" height="12" rx="3" fill="${C.blue}" opacity="0.8"/>` +
        `<rect x="230" y="${y - 6}" width="${b * 100}" height="12" rx="3" fill="${C.pink}" opacity="0.8"/>` +
        text(130 - a * 100 - 16, y, `${Math.round(a * 100)}`, { size: 10 }) + text(230 + b * 100 + 14, y, `${Math.round(b * 100)}`, { size: 10 });
    }).join('') +
    during(tag(180, 170, '⚖️ learned from lopsided text', C.red), 0, 0.5, 5) + during(tag(180, 170, '⚖️ balanced: 50 · 50', C.green), 0.5, 1, 5)),

  cosine: () => svg(
    `<circle cx="60" cy="150" r="4" fill="${C.ink}"/>` +
    arrow(60, 150, 170, 40, { color: C.orange, width: 3 }) + text(178, 34, 'kitten', { size: 11, weight: 700, fill: C.orange }) +
    arrow(60, 150, 100, 110, { color: C.purple, width: 3 }) + text(112, 104, 'little', { size: 11, weight: 700, fill: C.purple }) +
    arrow(60, 150, 116, 140, { color: C.yellow, width: 3 }) + text(130, 150, 'sad', { size: 11, weight: 700, fill: '#b38600' }) +
    `<line x1="100" y1="110" x2="116" y2="140" stroke="${C.red}" stroke-dasharray="3 3" stroke-width="2"/>` +
    box(210, 40, 136, 46, { label: 'by direction', sub: 'little → kitten ✔', stroke: C.green }) +
    box(210, 100, 136, 46, { label: 'by distance', sub: 'little → sad ✘', stroke: C.red }) +
    text(180, 184, 'short arrows look "near" each other by distance', { size: 11, fill: C.soft })),

  vectordb: () => svg(
    card(14, 30, 'the king and queen live…', { w: 150, size: 9.5 }) +
    card(14, 60, 'sweet cake and candy…', { w: 150, size: 9.5 }) +
    card(14, 90, 'a rocket flying to the moon', { w: 150, size: 9.5 }) +
    `<rect x="240" y="26" width="96" height="120" rx="6" fill="#5a6b85"/>` +
    ['people', 'food', 'vehicles'].map((g, i) => `<rect x="248" y="${34 + i * 37}" width="80" height="30" rx="4" fill="${GC[g]}"/>` + `<rect x="276" y="${46 + i * 37}" width="24" height="5" rx="2" fill="#fff"/>`).join('') +
    mover(`<rect x="-10" y="-7" width="20" height="14" rx="2" fill="#fff" stroke="${C.ink}"/>`, 'M 168 40 L 248 48', { dur: 2.4 }) +
    mover(`<rect x="-10" y="-7" width="20" height="14" rx="2" fill="#fff" stroke="${C.ink}"/>`, 'M 168 70 L 248 86', { dur: 2.4, begin: 0.8 }) +
    mover(`<rect x="-10" y="-7" width="20" height="14" rx="2" fill="#fff" stroke="${C.ink}"/>`, 'M 168 100 L 248 122', { dur: 2.4, begin: 1.6 }) +
    text(180, 174, 'each item stored with its numbers, filed by meaning', { size: 11, fill: C.soft })),

  index: () => svg(
    card(14, 24, '🔎 fast ways to travel', { w: 140, size: 10.5 }) +
    ['animals', 'food', 'vehicles', 'places', 'feelings', 'people'].map((g, i) => {
      const x = 180 + (i % 3) * 58, y = 30 + Math.floor(i / 3) * 56, hit = g === 'vehicles';
      return `<rect x="${x}" y="${y}" width="50" height="44" rx="6" fill="${GC[g]}" opacity="${hit ? 1 : 0.28}"/>` + (hit ? blink(`<rect x="${x - 3}" y="${y - 3}" width="56" height="50" rx="8" fill="none" stroke="${C.ink}" stroke-width="2.4"/>`) : '');
    }).join('') +
    arrow(156, 34, 290, 34, { dash: true }) +
    text(90, 80, 'open only the', { size: 11 }) + text(90, 96, 'nearest drawer', { size: 11, weight: 700 }) +
    tag(90, 130, 'compared 2 of 12', C.green) +
    text(180, 172, 'much faster · very rarely misses a match elsewhere', { size: 11, fill: C.soft })),

  multimodal: () => svg(
    `<rect x="16" y="34" width="70" height="56" rx="6" fill="#fff" stroke="${C.line}"/>` + emoji(51, 62, '🐈', 30) +
    text(51, 104, 'a photo', { size: 10.5, fill: C.soft }) +
    card(16, 124, '"a pet animal"', { w: 100, size: 10.5 }) +
    arrow(92, 62, 168, 82) + arrow(120, 134, 168, 100) +
    minimap(174, 30, 170, 120, [[0.2, 0.3, 'cat', 'animals'], [0.35, 0.18, 'dog', 'animals'], [0.75, 0.7, 'car', 'vehicles'], [0.8, 0.3, 'cake', 'food']]) +
    pulse(174 + 0.26 * 170, 30 + 0.42 * 120, C.purple) + emoji(174 + 0.26 * 170, 30 + 0.42 * 120, '🖼️', 14) +
    text(180, 180, 'pictures and words share one map', { size: 11, fill: C.soft })),

  rag: () => svg(
    card(10, 20, '💬 who lives in the castle?', { w: 170, size: 10.5 }) +
    arrow(96, 42, 96, 62) +
    box(30, 64, 132, 40, { label: '🔎 meaning search', sub: 'nearest 3 cards', stroke: C.blue }) +
    arrow(166, 84, 196, 84) +
    card(200, 50, 'the king and queen live in a castle', { w: 152, size: 8.6, stroke: C.green }) +
    card(200, 74, 'a calm day in a small village', { w: 152, size: 8.6 }) +
    card(200, 98, 'a big elephant in the park', { w: 152, size: 8.6 }) +
    arrow(276, 122, 230, 146) +
    box(90, 136, 180, 40, { label: '🤖 "The king and queen do."', sub: 'answered from the cards', stroke: C.purple })),
};
