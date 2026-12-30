// The animated diagram on each Learning Gym lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during } from '../../engine/diagram.js';

const SWEET = '#ff5d73', SOUR = '#7cc242', PINK = '#ffe0e5', LIME = '#e6f5cf';
// a few fruit on a small field: [size, colour, sweet?]
const FRUIT = [[0.15, 0.85, 1], [0.3, 0.75, 1], [0.2, 0.3, 0], [0.4, 0.2, 0], [0.5, 0.65, 1], [0.6, 0.45, 0], [0.75, 0.35, 1],
  [0.85, 0.2, 1], [0.35, 0.5, 0], [0.9, 0.6, 1], [0.1, 0.55, 0], [0.65, 0.8, 1]];

/** A small field at (x, y), w by h: the two areas split by a fence from (0, a) to (1, b) (colour 0..1 at size 0 and 1). */
function field(x, y, w, h, { a = 0.7, b = 0.25, curve = '', dots = FRUIT, areas = true, label = true } = {}) {
  const px = (s) => x + s * w, py = (c) => y + h - c * h;
  const fence = curve || `M ${px(0)} ${py(a)} L ${px(1)} ${py(b)}`;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${LIME}" stroke="${C.line}" stroke-width="1.5"/>`;
  if (areas && !curve) s += `<path d="M ${px(0)} ${py(a)} L ${px(1)} ${py(b)} L ${px(1)} ${y} L ${px(0)} ${y} Z" fill="${PINK}"/>`;
  s += `<path d="${fence}" fill="none" stroke="${C.ink}" stroke-width="2.4" stroke-dasharray="6 4"/>`;
  for (const [fs, fc, t] of dots) s += `<circle cx="${px(fs)}" cy="${py(fc)}" r="5" fill="${t ? SWEET : SOUR}" stroke="#fff" stroke-width="1.5"/>`;
  if (label) s += text(x + w / 2, y + h + 13, 'size →', { size: 10, fill: C.soft }) + text(x - 9, y + h / 2, 'colour', { size: 10, fill: C.soft, anchor: 'middle' }).replace('<text', `<text transform="rotate(-90 ${x - 9} ${y + h / 2})"`);
  return s;
}
/** A round knob at (x, y) turned to `a` degrees, with a label under it. */
const knob = (x, y, a, label, color = C.ink) => `<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke="${C.line}" stroke-width="2"/>` +
  `<line x1="${x}" y1="${y}" x2="${x + 11 * Math.sin(a * Math.PI / 180)}" y2="${y - 11 * Math.cos(a * Math.PI / 180)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` +
  text(x, y + 26, label, { size: 10, fill: C.soft });
/** A knob whose pointer swings between two angles. */
const turning = (x, y, a0, a1, label, dur = 2.4) => `<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke="${C.line}" stroke-width="2"/>` +
  `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 11}" stroke="${C.pink}" stroke-width="3" stroke-linecap="round">` +
  `<animateTransform attributeName="transform" type="rotate" values="${a0} ${x} ${y};${a1} ${x} ${y};${a0} ${x} ${y}" dur="${dur}s" repeatCount="indefinite"/></line>` +
  text(x, y + 26, label, { size: 10, fill: C.soft });
/** A curve of points [[x, y]] as an SVG path. */
const line = (pts, color, width = 2.6, dash = false) => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
const decay = (x0, x1, y0, y1, n = 20, k = 4) => [...Array(n + 1).keys()].map((i) => [x0 + (x1 - x0) * i / n, y1 + (y0 - y1) * Math.exp(-k * i / n)]);
const axes = (x, y, w, h, xl, yl) => `<path d="M ${x} ${y} L ${x} ${y + h} L ${x + w} ${y + h}" fill="none" stroke="${C.line}" stroke-width="1.6"/>` +
  text(x + w / 2, y + h + 14, xl, { size: 10, fill: C.soft }) + text(x + 4, y - 6, yl, { size: 10, fill: C.soft, anchor: 'start' });
const fruitDot = (t) => `<circle r="7" fill="${t ? SWEET : SOUR}" stroke="#fff" stroke-width="2"/>`;

export const diagrams = {
  // ---------------------------------------------------------------- basic
  overview: () => svg(
    box(14, 40, 90, 80, { label: 'examples', sub: 'with answers', icon: '🍎' }) +
    arrow(108, 80, 140, 80) +
    box(144, 40, 80, 80, { label: 'training', sub: 'guess · check · adjust', icon: '🏋️', stroke: C.purple }) +
    arrow(228, 80, 260, 80) +
    box(264, 40, 84, 80, { label: 'a model', sub: 'answers new ones', icon: '🧠', stroke: C.green }) +
    mover(fruitDot(1), 'M 60 130 L 184 130 L 306 130', { dur: 3 }) +
    text(180, 170, 'no rule written by hand: it is learned from examples', { size: 11, fill: C.soft })),

  examples: () => svg(
    field(40, 24, 150, 130) +
    `<rect x="214" y="30" width="134" height="104" rx="8" fill="#fff" stroke="${C.line}"/>` +
    text(281, 48, 'size · colour · label', { size: 10.5, weight: 700 }) +
    [['0.15', '0.85', 1], ['0.20', '0.30', 0], ['0.75', '0.35', 1], ['0.60', '0.45', 0]].map(([s, c, t], i) =>
      text(281, 70 + i * 18, `${s}   ${c}   ${t ? 'sweet 😋' : 'sour 😖'}`, { size: 10.5, fill: t ? SWEET : '#4f9a22' })).join('') +
    text(281, 152, 'inputs + the right answer', { size: 10.5, fill: C.soft })),

  guess: () => svg(
    field(30, 24, 170, 140) +
    mover(`<g>${fruitDot(1)}<rect x="10" y="-26" width="86" height="20" rx="6" fill="${C.ink}"/>` + text(53, -16, 'sweet: 64%', { size: 10.5, fill: '#fff' }) + '</g>',
      'M 70 60 L 120 70 L 150 60', { dur: 3.2 }) +
    tag(226, 60, '🩷 says sweet', SWEET) + tag(226, 92, '💚 says sour', '#4f9a22') +
    text(282, 136, '- - -  the fence:', { size: 10.5, fill: C.ink }) + text(282, 152, 'exactly 50% sure', { size: 10.5, fill: C.soft })),

  loss: () => svg(
    [['sweet 95%', '✔', 0.05, C.green], ['sweet 50%', '?', 0.69, C.orange], ['sweet 5%', '✘', 3.0, C.red]].map(([g, m, l, col], i) => {
      const y = 40 + i * 50;
      return text(20, y, `label sweet, guess ${g}`, { size: 11, anchor: 'start' }) + text(180, y, m, { size: 16, fill: col, weight: 800 }) +
        `<rect x="200" y="${y - 9}" width="140" height="16" rx="4" fill="${C.belt}"/>` +
        `<rect x="200" y="${y - 9}" width="${Math.max(3, 140 * l / 3)}" height="16" rx="4" fill="${col}"/>` +
        text(200, y + 20, `mistake ${l.toFixed(2)}`, { size: 10, fill: C.soft, anchor: 'start' });
    }).join('') + text(180, 190, 'wrong and sure costs the most', { size: 11, fill: C.soft })),

  adjust: () => svg(
    turning(70, 70, -40, 10, 'start') + turning(160, 70, 30, -20, 'size', 2.8) + turning(250, 70, -10, 70, 'colour', 2.2) +
    blink(tag(300, 22, 'nudge', C.pink), 1.2) +
    text(180, 140, 'after each mistake, every knob turns a little', { size: 11.5 }) +
    text(180, 160, 'in the direction that makes that mistake smaller', { size: 11, fill: C.soft }) +
    text(180, 182, '(gradient descent)', { size: 10.5, fill: C.purple })),

  epochs: () => {
    const rows = [['round 1', 57], ['round 2', 86], ['round 5', 96], ['round 20', 100]];
    return svg(rows.map(([r, p], i) => {
      const y = 34 + i * 36;
      return text(62, y + 8, r, { size: 11, anchor: 'end' }) + `<rect x="74" y="${y}" width="220" height="16" rx="4" fill="${C.belt}"/>` +
        during(`<rect x="74" y="${y}" width="${220 * p / 100}" height="16" rx="4" fill="${C.green}"/>`, i * 0.2, 1, 5) + text(304, y + 8, `${p}%`, { size: 10.5, anchor: 'start' });
    }).join('') + text(180, 186, 'every fruit gets a turn, round after round', { size: 11, fill: C.soft }));
  },

  curve: () => svg(
    axes(40, 30, 290, 130, 'rounds →', 'mistakes') +
    line(decay(42, 328, 40, 150, 24, 4.5), C.blue, 3) +
    blink(text(240, 128, 'levels off', { size: 10.5, fill: C.blue }), 2) + text(92, 56, 'drops fast', { size: 10.5, fill: C.blue, anchor: 'start' })),

  // ---------------------------------------------------------------- intermediate
  rate: () => {
    const zig = [...Array(13).keys()].map((i) => [42 + i * 24, 95 + (i % 2 ? -1 : 1) * (50 - i * 1.5)]);
    return svg(axes(30, 24, 310, 140, 'rounds →', 'mistakes') +
      line(decay(32, 338, 40, 140, 20, 0.9), C.green, 2.6) + line(decay(32, 338, 40, 150, 20, 5), C.blue, 2.6) + line(zig, C.red, 2.2) +
      tag(250, 44, '🐢 tiny: slow', C.green) + tag(250, 72, '🙂 good', C.blue) + tag(250, 100, '🚀 huge: bounces', C.red));
  },

  exam: () => svg(
    box(20, 40, 140, 80, { label: 'practice: 28 fruit', sub: 'used to learn', icon: '🍎' }) +
    box(200, 40, 140, 80, { label: 'exam: 40 fruit', sub: 'locked away, only for marking', icon: '🔒', stroke: C.orange }) +
    tag(40, 140, 'practice 100%', C.blue) + tag(220, 140, 'exam 98%', C.orange) +
    text(180, 186, 'judge a model on fruit it never trained on', { size: 11, fill: C.soft })),

  generalize: () => svg(
    field(40, 24, 160, 140) +
    mover(`<g><circle r="8" fill="#fff" stroke="${C.purple}" stroke-width="3"/>` + text(0, 1, '?', { size: 10, fill: C.purple, weight: 800 }) + '</g>', 'M 120 0 L 140 110', { dur: 3, fade: false }) +
    during(tag(230, 100, '"sweet, 77%"', SWEET), 0.5, 1, 3) +
    text(282, 60, 'a fruit nobody tasted', { size: 11 }) + text(282, 150, 'no knob moves', { size: 10.5, fill: C.soft })),

  batch: () => svg(
    text(90, 26, 'one at a time', { size: 11.5, weight: 700 }) + text(270, 26, 'whole basket', { size: 11.5, weight: 700 }) +
    line([[20, 140], [40, 90], [60, 130], [80, 70], [100, 110], [120, 60], [140, 90], [160, 50]], C.orange, 2.4) +
    line([[200, 140], [250, 100], [300, 70], [340, 52]], C.blue, 3) +
    text(90, 170, '28 small, jumpy nudges', { size: 10.5, fill: C.soft }) + text(270, 170, '1 steady nudge (the average)', { size: 10.5, fill: C.soft })),

  features: () => svg(
    field(20, 24, 130, 120, { label: false }) + text(85, 160, 'sees size + colour', { size: 10.5 }) +
    `<rect x="200" y="24" width="140" height="120" rx="6" fill="${C.belt}" stroke="${C.line}" stroke-width="1.5"/>` +
    FRUIT.map(([s, , t], i) => `<circle cx="${210 + s * 120}" cy="${84 + (i % 3 - 1) * 6}" r="5" fill="${t ? SWEET : SOUR}" stroke="#fff" stroke-width="1.5"/>`).join('') +
    emoji(320, 44, '🙈', 20) + text(270, 160, 'sees only size: mixed up', { size: 10.5, fill: C.red })),

  random: () => svg(
    field(30, 24, 170, 140, { areas: false, a: 0.7, b: 0.25 }) +
    [[`M 30 60 L 200 150`, C.orange], [`M 30 150 L 200 40`, C.purple], [`M 60 24 L 180 164`, C.teal]].map(([d, col], i) =>
      during(`<path d="${d}" stroke="${col}" stroke-width="2.4" fill="none"/>`, i / 3, (i + 1) / 3, 4.5)).join('') +
    text(282, 70, 'random starts…', { size: 11 }) + text(282, 100, '…training brings', { size: 11 }) + text(282, 118, 'them to the same', { size: 11 }) + text(282, 136, 'place (dashed)', { size: 11, fill: C.soft })),

  scale: () => svg(
    [['knobs', '3 or 10', 'billions'], ['examples', '28 fruit', 'trillions of tokens'], ['time', 'seconds', 'weeks, thousands of chips'], ['question', 'sweet or sour?', 'which token is next?']].map(([k, a, b], i) => {
      const y = 50 + i * 32;
      return text(20, y, k, { size: 11, anchor: 'start', fill: C.soft }) + text(150, y, a, { size: 11.5 }) + text(275, y, b, { size: 11.5, fill: C.purple, weight: 700 });
    }).join('') + text(150, 22, '🏋️ this gym', { size: 12, weight: 700 }) + text(275, 22, '✍️ a language model', { size: 12, weight: 700 })),

  // ---------------------------------------------------------------- advanced
  overfit: () => {
    const wiggle = 'M 30 70 C 60 160, 80 40, 100 120 S 140 30, 160 140 S 190 60, 200 110';
    return svg(field(30, 24, 170, 140, { curve: wiggle, areas: false }) +
      tag(224, 50, 'practice 100%', C.blue) + blink(tag(224, 82, 'exam ~70%', C.red), 1.4) +
      text(282, 130, 'it learned every fruit,', { size: 10.5 }) + text(282, 146, 'not the rule', { size: 10.5, fill: C.red }));
  },

  capacity: () => svg(
    field(16, 24, 140, 120, { label: false }) + text(86, 160, 'straight: 3 knobs', { size: 11 }) +
    field(204, 24, 140, 120, { label: false, curve: 'M 204 60 C 250 100, 270 150, 344 110' }) + text(274, 160, 'bendy: 10 knobs', { size: 11 }) +
    text(180, 188, 'more knobs, more freedom', { size: 10.5, fill: C.soft })),

  moredata: () => {
    const many = [...Array(46).keys()].map((i) => { const s = ((i * 37) % 100) / 100, c = ((i * 61) % 100) / 100; return [s, c, c > 0.72 - 0.22 * s - 0.4 / (1 + Math.exp(-(s - 0.62) * 25)) ? 1 : 0]; });
    return svg(field(16, 24, 140, 120, { label: false, dots: FRUIT.slice(0, 6), curve: 'M 16 60 C 60 150, 90 30, 156 120' }) + text(86, 160, '14 fruit: wiggly', { size: 11 }) +
      field(204, 24, 140, 120, { label: false, dots: many, curve: 'M 204 52 C 260 64, 270 130, 344 128' }) + text(274, 160, '90 fruit: smooth', { size: 11 }) +
      arrow(160, 84, 198, 84, { color: C.green }));
  },

  noise: () => svg(
    field(30, 24, 170, 140, { dots: [...FRUIT.slice(0, 9), [0.2, 0.8, 0], [0.7, 0.15, 0], [0.3, 0.2, 1]] }) +
    [[64, 36], [149, 143], [81, 136]].map(([x, y]) => blink(`<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${C.ink}" stroke-width="2"/>`, 1.3)).join('') +
    text(282, 70, '⭕ wrong labels', { size: 11 }) + text(282, 92, '(a tired taster)', { size: 10.5, fill: C.soft }) +
    text(282, 130, 'the model cannot tell', { size: 10.5 }) + text(282, 146, 'which ones are wrong', { size: 10.5 })),

  bias: () => svg(
    field(30, 24, 170, 140, { dots: FRUIT.filter(([s]) => s < 0.45), a: 0.72, b: -0.4 }) +
    `<rect x="${30 + 0.5 * 170}" y="24" width="85" height="140" fill="#000" opacity="0.06"/>` +
    text(158, 40, 'no big fruit', { size: 10, fill: C.soft }) + text(158, 52, 'in the basket', { size: 10, fill: C.soft }) +
    blink(`<circle cx="170" cy="130" r="7" fill="${SWEET}" stroke="#fff" stroke-width="2"/>`, 1.2) +
    text(282, 80, 'big green fruit', { size: 11 }) + text(282, 96, 'are sweet…', { size: 11 }) + text(282, 124, '…the model never', { size: 11, fill: C.red }) + text(282, 140, 'saw one', { size: 11, fill: C.red })),

  early: () => {
    const prac = decay(42, 330, 40, 150, 24, 3);
    const check = [...Array(25).keys()].map((i) => { const x = 42 + i * 12; const y = 140 - 90 * Math.exp(-((i - 5) ** 2) / 30) + (i > 5 ? (i - 5) * 1.8 : 0); return [x, 160 - (160 - y) * 0.9]; });
    return svg(axes(40, 30, 290, 130, 'rounds →', 'score') +
      line(prac.map(([x, y]) => [x, 190 - y]), C.blue, 2.6) + line(check, C.orange, 2.6) +
      `<line x1="102" y1="30" x2="102" y2="160" stroke="${C.green}" stroke-width="2" stroke-dasharray="4 4"/>` + tag(108, 34, '⏱️ stop here', C.green) +
      text(300, 54, 'practice', { size: 10.5, fill: C.blue }) + text(300, 120, 'check', { size: 10.5, fill: C.orange }));
  },

  llm: () => svg(
    box(10, 50, 104, 80, { label: 'pre-training', sub: 'guess the next token', icon: '📚' }) + arrow(116, 90, 132, 90) +
    box(136, 50, 104, 80, { label: 'fine-tuning', sub: 'good example answers', icon: '💬', stroke: C.purple }) + arrow(242, 90, 258, 90) +
    box(262, 50, 90, 80, { label: 'feedback', sub: '👍 / 👎 ratings', icon: '🙋', stroke: C.green }) +
    text(180, 160, 'every stage: guess · check · adjust', { size: 11.5, fill: C.ink }) + text(180, 180, 'only the examples change', { size: 10.5, fill: C.soft })),
};

