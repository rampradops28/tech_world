// A small kit for the animated diagrams on lesson cards. Each function returns SVG text;
// a district's diagrams.js puts the pieces together, one diagram per card.
// The drawing area is 360 wide and 200 high (svg(body, height) can change the height).

export const C = {
  ink: '#24324a', soft: '#6b7a90', line: '#a9b8cc', paper: '#ffffff', belt: '#e6edf7', beltDark: '#c9d5e6',
  blue: '#2f7de1', teal: '#14a697', pink: '#ff4f8b', orange: '#ff9f1c', green: '#2fb36d', red: '#e5484d',
  purple: '#8e5cf7', yellow: '#f5b800', grey: '#b8c2d0',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function svg(body, h = 200) {
  return `<svg class="diagram" viewBox="0 0 360 ${h}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, system-ui, sans-serif">${body}</svg>`;
}

export function text(x, y, s, { size = 12, fill = C.ink, anchor = 'middle', weight = 600, italic = false } = {}) {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''} dominant-baseline="middle">${esc(s)}</text>`;
}

export function emoji(x, y, ch, size = 22) {
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI Emoji, Apple Color Emoji, sans-serif">${ch}</text>`;
}

/** A rounded box with an optional emoji, label and small second line. */
export function box(x, y, w, h, { fill = C.paper, stroke = C.line, r = 10, label = '', sub = '', icon = '', color = C.ink, dash = false, width = 2 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
  const cx = x + w / 2;
  let ty = y + h / 2;
  if (icon) { s += emoji(cx, label ? y + h / 2 - 9 : ty, icon, Math.min(24, h * 0.45)); ty = y + h / 2 + 12; }
  if (label) s += text(cx, sub && !icon ? ty - 7 : ty, label, { size: 12, fill: color });
  if (sub) s += text(cx, icon ? ty + 13 : ty + 8, sub, { size: 10, fill: C.soft, weight: 500 });
  return s;
}

/** A small pill-shaped tag. */
export function tag(x, y, s, color = C.blue, fg = '#fff') {
  const w = 10 + String(s).length * 6.4;
  return `<rect x="${x - w / 2}" y="${y - 9}" width="${w}" height="18" rx="9" fill="${color}"/>` + text(x, y + 0.5, s, { size: 10.5, fill: fg, weight: 700 });
}

/** An arrow from (x1, y1) to (x2, y2). */
export function arrow(x1, y1, x2, y2, { color = C.soft, width = 2.2, dash = false, head = 8 } = {}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const bx = x2 - Math.cos(a) * head, by = y2 - Math.sin(a) * head;
  const p1 = [bx + Math.sin(a) * head * 0.55, by - Math.cos(a) * head * 0.55];
  const p2 = [bx - Math.sin(a) * head * 0.55, by + Math.cos(a) * head * 0.55];
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>` +
    `<polygon points="${x2},${y2} ${p1.join(',')} ${p2.join(',')}" fill="${color}"/>`;
}

/** A parcel (message) centred on (x, y), with tape in its key's colour and an optional label. */
export function parcel(x, y, color = C.orange, { label = '', w = 22, h = 17, faded = false } = {}) {
  return `<g opacity="${faded ? 0.35 : 1}"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="3" fill="#e0b27a" stroke="#b88550" stroke-width="1.2"/>` +
    `<rect x="${x - 3}" y="${y - h / 2}" width="6" height="${h}" fill="${color}"/></g>` +
    (label ? text(x, y + h / 2 + 9, label, { size: 9.5, fill: C.soft }) : '');
}

/**
 * A partition drawn as a belt: `n` numbered slots starting at offset `first`; `filled` slots have parcels
 * (colours from `colors`, cycling). Returns the SVG and the slot centre of an offset via belt.slot(i).
 */
export function belt(x, y, { n = 8, slot = 28, filled = n, first = 0, colors = [C.orange], label = '', numbers = true, h = 30 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${n * slot + 8}" height="${h}" rx="8" fill="${C.belt}" stroke="${C.beltDark}" stroke-width="2"/>`;
  for (let i = 0; i < n; i++) {
    const cx = x + 4 + i * slot + slot / 2;
    if (i < filled) s += parcel(cx, y + h / 2, colors[i % colors.length], { w: slot - 8, h: h - 12 });
    if (numbers) s += text(cx, y + h + 9, first + i, { size: 9.5, fill: C.soft, weight: 600 });
  }
  if (label) s += text(x - 6, y + h / 2, label, { size: 11, anchor: 'end' });
  return s;
}
belt.slot = (x, i, slot = 28) => x + 4 + i * slot + slot / 2;

/**
 * Something that moves along a path again and again, fading in and out. `content` is drawn around (0, 0).
 * `path` is SVG path data, such as "M 10 20 L 200 20".
 */
export function mover(content, path, { dur = 3, begin = 0, fade = true } = {}) {
  const op = fade
    ? `<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.85;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
    : `<set attributeName="opacity" to="1" begin="${begin}s"/>`;
  return `<g opacity="0">${content}<animateMotion path="${path}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>${op}</g>`;
}

/** Something that blinks (for warnings and highlights). */
export function blink(content, dur = 1.2) {
  return `<g>${content}<animate attributeName="opacity" values="1;0.25;1" dur="${dur}s" repeatCount="indefinite"/></g>`;
}

/** Shows `content` only during part of a repeating cycle: from `from` to `to` (0..1) of `dur` seconds. */
export function during(content, from, to, dur) {
  const kt = [0, from, from + 0.001, to, Math.min(1, to + 0.001), 1].map((v) => +v.toFixed(3));
  return `<g opacity="0">${content}<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="${kt.join(';')}" dur="${dur}s" repeatCount="indefinite"/></g>`;
}

/** A curly bracket under a span, with a label. */
export function bracket(x1, x2, y, label, color = C.pink) {
  const m = (x1 + x2) / 2;
  return `<path d="M ${x1} ${y} q 0 8 8 8 L ${m - 6} ${y + 8} q 6 0 6 7 q 0 -7 6 -7 L ${x2 - 8} ${y + 8} q 8 0 8 -8" fill="none" stroke="${color}" stroke-width="2"/>` +
    text(m, y + 26, label, { size: 11.5, fill: color, weight: 700 });
}

/** A big cross over something that failed. */
export function cross(x, y, size = 18, color = C.red) {
  return `<path d="M ${x - size} ${y - size} L ${x + size} ${y + size} M ${x + size} ${y - size} L ${x - size} ${y + size}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
}
