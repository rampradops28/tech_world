// The animated diagram on each Word Factory lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during } from '../../engine/diagram.js';

// a word tile: prompt words blue, written words yellow, the end tile red, an unknown word orange
const TILE = { prompt: '#d6e7ff', gen: '#fff0bf', end: '#ffc9c9', unknown: '#ffd8ad', grey: '#eef1f6' };
const tileW = (word, size) => Math.max(18, String(word).length * size * 0.62 + 12);
/** A tile drawn around (0, 0) (for movers). */
const tileAt0 = (word, kind = 'gen', size = 11) => {
  const w = tileW(word, size);
  return `<rect x="${-w / 2}" y="-11" width="${w}" height="22" rx="5" fill="${TILE[kind]}" stroke="${C.line}" stroke-width="1.4"/>` +
    text(0, 0.5, word, { size, weight: 700 });
};
/** A row of tiles from (x, y) (their top-left); returns the SVG and where it ended. */
function tiles(x, y, words, { kinds = [], size = 11, gap = 4 } = {}) {
  let s = '', cx = x;
  const centres = [];
  words.forEach((w, i) => {
    const tw = tileW(w, size);
    s += `<rect x="${cx}" y="${y}" width="${tw}" height="22" rx="5" fill="${TILE[kinds[i] ?? 'prompt']}" stroke="${C.line}" stroke-width="1.4"/>` +
      text(cx + tw / 2, y + 11.5, w, { size, weight: 700 });
    centres.push(cx + tw / 2);
    cx += tw + gap;
  });
  return { s, end: cx, centres };
}
/** Horizontal odds bars: [[word, percent, colour]], labels on the left. */
function bars(x, y, items, { w = 150, h = 15, gap = 7, label = 62 } = {}) {
  return items.map(([word, p, color], i) => {
    const yy = y + i * (h + gap);
    return text(x + label - 6, yy + h / 2, word, { size: 11, anchor: 'end' }) +
      `<rect x="${x + label}" y="${yy}" width="${w}" height="${h}" rx="4" fill="${C.belt}"/>` +
      `<rect x="${x + label}" y="${yy}" width="${Math.max(2, w * p / 100)}" height="${h}" rx="4" fill="${color}"/>` +
      text(x + label + w + 6, yy + h / 2, `${p}%`, { size: 10.5, anchor: 'start', fill: C.soft });
  }).join('');
}
/** A pie (the wheel) with slices from `parts` (fractions) and `colors`; the first slice starts at the top. */
function pie(cx, cy, r, parts, colors, labels = []) {
  let a = -Math.PI / 2, s = '';
  const total = parts.reduce((t, p) => t + p, 0);
  parts.forEach((p, i) => {
    const da = (p / total) * Math.PI * 2;
    if (da >= Math.PI * 2 - 1e-6) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colors[i]}" stroke="#fff" stroke-width="2"/>`;
    else {
      const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a), x2 = cx + r * Math.cos(a + da), y2 = cy + r * Math.sin(a + da);
      s += `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${da > Math.PI ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${colors[i]}" stroke="#fff" stroke-width="2"/>`;
    }
    if (labels[i] && da > 0.45) {
      const m = a + da / 2;
      s += text(cx + Math.cos(m) * r * 0.6, cy + Math.sin(m) * r * 0.6, labels[i], { size: 9.5, fill: '#fff', weight: 800 });
    }
    a += da;
  });
  return s + `<polygon points="${cx - 6},${cy - r - 10} ${cx + 6},${cy - r - 10} ${cx},${cy - r + 2}" fill="${C.red}"/>`;
}
const WHEEL = [C.blue, C.teal, C.orange, C.purple, C.pink, C.green, C.grey];
const code = (x, y, lines, { w = 200, size = 10 } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${lines.length * 14 + 10}" rx="8" fill="#f4f6fb" stroke="${C.line}" stroke-width="1.5"/>` +
  lines.map((l, i) => text(x + 8, y + 12 + i * 14, l, { size, anchor: 'start', weight: 500 })).join('');

export const diagrams = {
  // ---------------------------------------------------------------- basic
  overview: () => {
    const t = tiles(14, 150, ['the', 'cat']);
    return svg(
      `<rect x="8" y="172" width="250" height="8" rx="4" fill="${C.beltDark}"/>` + t.s +
      box(90, 30, 110, 70, { icon: '🏭', label: 'the model', stroke: C.purple, width: 2.5 }) +
      arrow(40, 146, 98, 104, { color: C.soft }) +
      bars(214, 26, [['sat', 43, C.blue], ['chased', 29, C.teal], ['slept', 14, C.orange]], { w: 60, label: 46 }) +
      arrow(202, 64, 222, 64) + emoji(300, 120, '🎡', 30) + text(300, 146, 'pick one', { size: 10, fill: C.soft }) +
      mover(tileAt0('sat'), 'M 300 140 Q 220 120 112 161', { dur: 3 }) +
      text(180, 192, 'read the belt → odds → pick → add → read again', { size: 10.5, fill: C.soft, weight: 500 }));
  },

  tokens: () => {
    const t = tiles(12, 96, ['Un', 'bel', 'iev', 'able', ',', 'the', 'cat', 'sat', '.'], { kinds: ['unknown', 'unknown', 'unknown', 'unknown', 'gen', 'prompt', 'prompt', 'prompt', 'end'], size: 10.5, gap: 3 });
    const ids = [1844, 6667, 11203, 481, 11, 279, 8415, 7731, 13];
    return svg(
      text(180, 28, '"Unbelievable, the cat sat."', { size: 14, fill: C.ink }) +
      arrow(180, 42, 180, 84, { color: C.purple }) + text(206, 62, '✂️ tokenizer', { size: 11, fill: C.purple, anchor: 'start' }) + t.s +
      t.centres.map((x, i) => text(x, 134, ids[i], { size: 8.5, fill: C.soft, weight: 500 })).join('') +
      text(180, 160, 'rare words → several pieces · common words → one', { size: 10.5, fill: C.ink, weight: 500 }) +
      text(180, 182, 'one split of many: every model cuts text its own way (made-up ids)', { size: 10, fill: C.soft, weight: 500 }));
  },

  predict: () => {
    const t = tiles(14, 84, ['the', 'cat']);
    return svg(
      t.s + arrow(t.end + 4, 95, 112, 95, { color: C.purple }) +
      text(60, 128, 'the text so far', { size: 10.5, fill: C.soft }) +
      bars(118, 36, [['sat', 43, C.blue], ['chased', 29, C.teal], ['slept', 14, C.orange], ['is', 14, C.purple], ['(others)', 0, C.grey]], { w: 150, label: 60 }) +
      text(180, 20, 'odds for the next word: they add up to 100%', { size: 11.5 }) +
      tag(180, 184, 'learned from training text, not looked up', C.purple));
  },

  loop: () => {
    const rows = [['The', 'cat'], ['The', 'cat', 'sat'], ['The', 'cat', 'sat', 'on'], ['The', 'cat', 'sat', 'on', 'the']];
    return svg(rows.map((r, i) => {
      const t = tiles(14, 14 + i * 36, r, { kinds: r.map((_, j) => (j < 2 ? 'prompt' : 'gen')) });
      const next = ['sat', 'on', 'the', 'mat'][i];
      return text(8, 25 + i * 36, i + 1, { size: 10, fill: C.soft }) + t.s + arrow(t.end + 2, 25 + i * 36, t.end + 26, 25 + i * 36, { color: C.green }) +
        during(`<g transform="translate(${t.end + 52} ${25 + i * 36})">${tileAt0(next)}</g>`, i / 4, 1, 6);
    }).join('') + text(180, 186, 'each picked token goes back in with all the text before it', { size: 10.5, fill: C.soft, weight: 500 }));
  },

  temperature: () => svg(
    pie(80, 92, 52, [0.92, 0.05, 0.03], [C.blue, C.teal, C.grey], ['sat', '', '']) +
    pie(270, 92, 52, [0.3, 0.24, 0.16, 0.12, 0.18], [C.blue, C.teal, C.orange, C.purple, C.grey], ['sat', 'chased', 'slept', 'is', 'other']) +
    text(80, 166, '❄️ low temperature', { size: 12, fill: C.blue }) + text(80, 184, 'steady, predictable', { size: 10, fill: C.soft }) +
    text(270, 166, '🔥 high temperature', { size: 12, fill: C.red }) + text(270, 184, 'varied, more mistakes', { size: 10, fill: C.soft }) +
    arrow(150, 92, 200, 92, { color: C.red }) + text(175, 78, 'flatter', { size: 10, fill: C.red })),

  training: () => svg(
    box(12, 40, 110, 110, { icon: '📚', label: 'training text', sub: 'books, web, code…', stroke: C.orange }) +
    arrow(126, 95, 168, 95, { color: C.orange }) +
    code(174, 50, ['"the cat" →', '   sat ×3, chased ×2,', '   slept ×1, is ×1', '"capital of france is" →', '   paris ×2'], { w: 176 }) +
    text(180, 26, 'it keeps patterns (as numbers), not the pages', { size: 11.5 }) +
    text(180, 182, 'what was common in the text becomes likely', { size: 10.5, fill: C.soft, weight: 500 })),

  prompt: () => svg([
    ['Once upon a time', 'there was a dragon .', C.purple],
    ['The capital of France is', 'paris .', C.blue],
    ['I like to', 'eat apples .', C.green],
  ].map(([p, out, col], i) => {
    const y = 34 + i * 52;
    return `<rect x="10" y="${y - 13}" width="158" height="26" rx="6" fill="${TILE.prompt}" stroke="${C.line}"/>` + text(89, y, p, { size: 11 }) +
      arrow(172, y, 198, y, { color: col }) +
      `<rect x="202" y="${y - 13}" width="148" height="26" rx="6" fill="${TILE.gen}" stroke="${C.line}"/>` + text(276, y, out, { size: 11, fill: col });
  }).join('') + text(180, 190, 'same model, different start → different text', { size: 10.5, fill: C.soft, weight: 500 })),

  // ---------------------------------------------------------------- intermediate
  context: () => {
    const words = ['the', 'capital', 'of', 'france', 'is'];
    const a = tiles(12, 30, words), b = tiles(12, 112, words);
    const frame = (t, n, y, color) => {
      const x0 = t.centres[words.length - n] - tileW(words[words.length - n], 11) / 2 - 4, x1 = t.end;
      return `<rect x="${x0}" y="${y - 6}" width="${x1 - x0}" height="34" rx="8" fill="none" stroke="${color}" stroke-width="3"/>`;
    };
    return svg(a.s + frame(a, 1, 30, C.orange) + arrow(a.end + 4, 41, a.end + 30, 41, { color: C.orange }) +
      text(a.end + 36, 41, 'cold?  paris?  hot?', { size: 11, anchor: 'start', fill: C.orange }) + text(12, 76, 'window 1: sees only "is"', { size: 10.5, anchor: 'start', fill: C.soft }) +
      b.s + frame(b, 2, 112, C.green) + arrow(b.end + 4, 123, b.end + 30, 123, { color: C.green }) +
      text(b.end + 36, 123, 'paris', { size: 12, anchor: 'start', fill: C.green }) + text(12, 158, 'window 2: sees "france is"', { size: 10.5, anchor: 'start', fill: C.soft }) +
      text(180, 188, 'real windows: thousands of tokens or more', { size: 10.5, fill: C.ink, weight: 600 }));
  },

  chat: () => svg(
    [['system', 'You are a friendly tutor…', C.purple], ['user', 'What is a token?', C.blue], ['assistant', 'A piece of text…', C.green], ['user', 'How big is one?', C.blue]]
      .map(([role, msg, col], i) => {
        const y = 18 + i * 34;
        return `<rect x="10" y="${y}" width="200" height="26" rx="7" fill="#fff" stroke="${col}" stroke-width="2"/>` +
          tag(46, y + 13, role, col) + text(90, y + 13, msg, { size: 10, anchor: 'start', weight: 500 });
      }).join('') +
    arrow(214, 75, 246, 75, { color: C.soft }) + box(250, 44, 100, 62, { icon: '🏭', label: 'model' }) +
    mover(`<rect x="-46" y="-12" width="92" height="24" rx="7" fill="#fff" stroke="${C.green}" stroke-width="2"/>` + text(0, 0.5, 'assistant: …', { size: 10, fill: C.green }), 'M 300 112 L 300 160', { dur: 2.6 }) +
    text(180, 192, 'one long text: roles mark who said what', { size: 10.5, fill: C.soft, weight: 500 })),

  stateless: () => svg(
    [['request 1', 2], ['request 2', 4], ['request 3', 6]].map(([label, n], i) => {
      const y = 26 + i * 46;
      let s = text(10, y + 11, label, { size: 11, anchor: 'start' });
      for (let k = 0; k < n; k++) {
        const col = k === 0 ? C.purple : k % 2 ? C.blue : C.green;
        s += `<rect x="${84 + k * 40}" y="${y}" width="34" height="22" rx="5" fill="${col}" opacity="${k >= n - 2 ? 1 : 0.45}"/>`;
      }
      return s;
    }).join('') +
    text(180, 168, 'the whole conversation is sent again every time', { size: 11 }) +
    text(180, 188, '(faded = old messages, sent again)', { size: 10, fill: C.soft, weight: 500 })),

  topk: () => svg(
    pie(80, 88, 52, [0.5, 0.25, 0.125, 0.0625, 0.0625], [C.blue, C.teal, C.orange, C.purple, C.pink], ['eat', 'read', 'play', '', '']) +
    pie(270, 88, 52, [0.57, 0.29, 0.14], [C.blue, C.teal, C.orange], ['eat', 'read', 'play']) +
    arrow(150, 88, 200, 88, { color: C.soft }) + text(175, 74, 'top-k 3', { size: 10.5, fill: C.ink }) +
    text(80, 160, 'all choices', { size: 11.5 }) + text(270, 160, 'only the top 3, re-scaled', { size: 11.5 }) +
    text(180, 186, 'top-p keeps the top words that add up to p (e.g. 90%)', { size: 10.5, fill: C.soft, weight: 500 })),

  stop: () => {
    const a = tiles(12, 36, ['the', 'cat', 'sat', 'on', 'the', 'mat', '.'], { kinds: ['prompt', 'prompt', 'gen', 'gen', 'gen', 'gen', 'end'] });
    const b = tiles(12, 116, ['once', 'upon', 'a', 'time', 'there'], { kinds: ['prompt', 'prompt', 'prompt', 'prompt', 'gen'] });
    return svg(a.s + blink(emoji(a.end + 18, 47, '🔔', 20), 0.8) + text(12, 76, 'it wrote the end token: done', { size: 10.5, anchor: 'start', fill: C.green }) +
      b.s + `<line x1="${b.end + 4}" y1="108" x2="${b.end + 4}" y2="146" stroke="${C.red}" stroke-width="3" stroke-dasharray="4 3"/>` +
      emoji(b.end + 20, 127, '✂️', 18) + text(12, 156, 'max words reached: cut off mid-sentence', { size: 10.5, anchor: 'start', fill: C.red }) +
      text(180, 186, 'end token, max tokens, or a stop sequence', { size: 10.5, fill: C.soft, weight: 500 }));
  },

  hallucination: () => {
    const t = tiles(12, 50, ['the', 'capital', 'of', '?', 'is'], { kinds: ['prompt', 'prompt', 'prompt', 'unknown', 'prompt'] });
    return svg(text(180, 22, 'it never read about "atlantis"', { size: 12 }) + t.s +
      arrow(t.end + 4, 61, t.end + 30, 61, { color: C.purple }) +
      `<g transform="translate(${t.end + 56} 61)">${tileAt0('rome', 'gen', 12)}</g>` +
      text(180, 110, 'sounds right · said confidently · made up', { size: 12, fill: C.red }) +
      tag(180, 140, 'fluent ≠ true', C.red) +
      text(180, 176, 'fixes: facts in the prompt · look-up tools · check it', { size: 10.5, fill: C.soft, weight: 500 }));
  },

  cutoff: () => svg(
    `<line x1="20" y1="100" x2="340" y2="100" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>` +
    emoji(70, 74, '📚', 24) + emoji(120, 74, '📰', 22) + emoji(170, 74, '📖', 22) +
    text(120, 124, 'read in training', { size: 11, fill: C.green }) +
    `<line x1="220" y1="56" x2="220" y2="140" stroke="${C.red}" stroke-width="3" stroke-dasharray="5 4"/>` + text(220, 46, 'cutoff', { size: 11.5, fill: C.red }) +
    emoji(280, 74, '❓', 24) + text(280, 124, 'unknown to it', { size: 11, fill: C.red }) +
    text(180, 168, 'newer facts only arrive through the prompt', { size: 11 }) +
    text(180, 188, '(search results, your documents)', { size: 10, fill: C.soft, weight: 500 })),

  counting: () => {
    const a = tiles(12, 42, ['the', 'cat'], {}), b = tiles(a.end + 2, 42, ['sat', 'on', 'the', 'mat', '.'], { kinds: ['gen', 'gen', 'gen', 'gen', 'end'] });
    return svg(a.s + b.s + `<path d="M 14 74 l 0 6 l ${a.end - 20} 0 l 0 -6" fill="none" stroke="${C.blue}" stroke-width="2"/>` +
      text((a.end + 12) / 2, 92, 'input: 2', { size: 11, fill: C.blue }) +
      `<path d="M ${a.end + 4} 74 l 0 6 l ${b.end - a.end - 10} 0 l 0 -6" fill="none" stroke="${C.orange}" stroke-width="2"/>` +
      text((a.end + b.end) / 2, 92, 'output: 5', { size: 11, fill: C.orange }) +
      text(180, 128, '1 token ≈ 4 characters ≈ ¾ of an English word', { size: 11.5 }) +
      tag(180, 160, 'window, limits and price all count tokens', C.purple));
  },

  // ---------------------------------------------------------------- advanced
  parameters: () => {
    const cols = [[60, 4], [130, 5], [200, 5], [270, 4]];
    let lines = '', dots = '';
    cols.forEach(([x, n], ci) => {
      const ys = Array.from({ length: n }, (_, k) => 50 + k * (100 / (n - 1)));
      ys.forEach((y) => { dots += `<circle cx="${x}" cy="${y}" r="7" fill="${ci === 0 ? C.blue : ci === 3 ? C.orange : C.purple}"/>`; });
      if (ci < cols.length - 1) {
        const [x2, n2] = cols[ci + 1];
        const ys2 = Array.from({ length: n2 }, (_, k) => 50 + k * (100 / (n2 - 1)));
        for (const y of ys) for (const y2 of ys2) lines += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${C.line}" stroke-width="0.9" opacity="0.7"/>`;
      }
    });
    return svg(lines + dots + text(60, 166, 'tokens in', { size: 10.5, fill: C.blue }) + text(165, 166, 'layers (weights)', { size: 10.5, fill: C.purple }) +
      text(270, 166, 'scores out', { size: 10.5, fill: C.orange }) + text(180, 22, 'every line is a learned number: billions of them', { size: 11.5 }) +
      mover('<circle r="5" fill="#ffd23f"/>', 'M 60 100 L 130 75 L 200 125 L 270 83', { dur: 2.4 }) +
      text(180, 188, 'set by training, not written by hand', { size: 10.5, fill: C.soft, weight: 500 }));
  },

  pretraining: () => svg(
    box(10, 30, 100, 52, { label: '"…france is"', sub: 'real text' }) +
    box(130, 30, 100, 52, { icon: '🏭', label: 'guess' }) +
    box(250, 30, 100, 52, { label: 'paris?', sub: 'compare' }) +
    arrow(110, 56, 128, 56) + arrow(230, 56, 248, 56) +
    `<path d="M 300 86 Q 300 140 180 140 Q 120 140 180 90" fill="none" stroke="${C.green}" stroke-width="2.2" stroke-dasharray="5 4"/>` +
    text(240, 156, 'nudge the weights a tiny bit', { size: 11, fill: C.green }) +
    mover('<circle r="6" fill="#2fb36d"/>', 'M 300 86 Q 300 140 180 140 Q 120 140 180 90', { dur: 2.4 }) +
    text(180, 188, 'repeat over trillions of tokens', { size: 11, fill: C.ink })),

  data: () => svg(
    text(90, 26, 'before the book', { size: 12 }) + text(270, 26, 'after the book', { size: 12 }) +
    pie(90, 98, 50, [1], [C.purple], ['dragon']) +
    pie(270, 98, 50, [1, 1, 1], [C.purple, C.pink, C.teal], ['dragon', 'princess', 'robot']) +
    arrow(150, 98, 210, 98, { color: C.orange }) + emoji(180, 80, '📖', 18) +
    text(180, 176, '"there was a …": what it reads is what it writes', { size: 10.5, fill: C.soft, weight: 500 })),

  attention: () => {
    const words = ['The', 'trophy', 'did', 'not', 'fit', 'in', 'the', 'suitcase', 'because', 'it'];
    const t = tiles(8, 120, words, { size: 9.5, gap: 2, kinds: words.map((w) => (w === 'it' ? 'gen' : 'prompt')) });
    const from = t.centres[t.centres.length - 1];
    const weight = { trophy: 6, suitcase: 2.5, fit: 1.6 };
    return svg(t.s + words.slice(0, -1).map((w, i) => {
      const wgt = weight[w] ?? 0.6, x = t.centres[i];
      return `<path d="M ${from} 118 Q ${(from + x) / 2} ${118 - 40 - Math.abs(from - x) * 0.25} ${x} 118" fill="none" stroke="${C.orange}" stroke-width="${wgt}" opacity="${0.35 + wgt / 10}"/>`;
    }).join('') +
      text(180, 22, '"it" looks back at every earlier word', { size: 12 }) +
      text(180, 166, 'thicker = matters more for the next word', { size: 10.5, fill: C.orange }) +
      text(180, 188, 'the factory only sees its last 1–3 tiles, all equally', { size: 10, fill: C.soft, weight: 500 }));
  },

  finetune: () => svg(
    box(10, 26, 160, 46, { label: 'A: "little pieces of words"', stroke: C.green }) + emoji(186, 49, '👍', 22) +
    box(10, 88, 160, 46, { label: 'B: "byte-pair encoding…"', stroke: C.red }) + emoji(186, 111, '👎', 22) +
    arrow(206, 80, 244, 80, { color: C.green }) + box(250, 50, 100, 60, { icon: '🏭', label: 'more like A' }) +
    text(180, 166, 'fine-tuning on good examples, then human feedback', { size: 11 }) +
    text(180, 186, 'turns a text predictor into an assistant', { size: 10.5, fill: C.soft, weight: 500 })),

  incontext: () => svg(
    [['cat', 'chat'], ['dog', 'chien'], ['bird', 'oiseau']].map(([a, b], i) =>
      text(60, 30 + i * 28, `${a}  →  ${b}`, { size: 13, anchor: 'start', weight: 600 })).join('') +
    text(60, 114, 'horse  →', { size: 13, anchor: 'start', weight: 700, fill: C.purple }) +
    during(text(140, 114, 'cheval', { size: 13, anchor: 'start', weight: 800, fill: C.green }), 0.35, 1, 3.5) +
    `<rect x="40" y="12" width="170" height="118" rx="10" fill="none" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="5 4"/>` +
    text(290, 60, 'examples', { size: 11, fill: C.soft }) + text(290, 78, 'in the prompt', { size: 11, fill: C.soft }) +
    text(180, 160, 'it follows the pattern: no training needed', { size: 11 }) +
    text(180, 182, 'lasts only for this prompt', { size: 10.5, fill: C.soft, weight: 500 })),
};
