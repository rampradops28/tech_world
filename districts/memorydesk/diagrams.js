// The animated diagram on each Memory Desk lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const FILL = { system: '#ffe08a', user: '#ffffff', assistant: '#dff1ff', summary: '#fff1a8', memory: '#d9f7e3', gone: '#eef1f5' };
const ICON = { system: '📌', user: '🙂', assistant: '🤖', summary: '📝', memory: '🗄️', gone: '' };

/** A paper card at (x, y), w wide, with an icon and a short label. */
function card(x, y, w, label = '', kind = 'user', { h = 26, stroke = C.line, faded = false } = {}) {
  return `<g opacity="${faded ? 0.4 : 1}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${FILL[kind]}" stroke="${stroke}" stroke-width="1.6"/>` +
    (ICON[kind] ? emoji(x + 10, y + h / 2 + 1, ICON[kind], 11) : '') +
    (label ? text(x + (ICON[kind] ? 19 : 6), y + h / 2 + 1, label, { size: 9.5, anchor: 'start', weight: 600 }) : '') + '</g>';
}
/** The desk: a dashed frame of `w` with a ruler showing `used` of `room`. */
function desk(x, y, w, h, used, room, { title = 'desk' } = {}) {
  const full = used / room;
  const col = full > 0.95 ? C.red : full > 0.8 ? C.orange : C.green;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#fdf6e3" stroke="#c9a676" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(x + 6, y - 9, title, { size: 10, anchor: 'start', fill: C.soft }) +
    `<rect x="${x + w - 92}" y="${y - 14}" width="92" height="9" rx="4.5" fill="#e8dcc0"/>` +
    `<rect x="${x + w - 92}" y="${y - 14}" width="${92 * Math.min(1, full)}" height="9" rx="4.5" fill="${col}"/>` +
    text(x + w - 98, y - 9, `${used}/${room}`, { size: 9.5, anchor: 'end', fill: col, weight: 700 });
}
const robot = (x, y, s = 1) => emoji(x, y, '🤖', 28 * s);
const phone = (x, y) => `<rect x="${x}" y="${y}" width="56" height="96" rx="10" fill="#2b3650"/><rect x="${x + 5}" y="${y + 10}" width="46" height="76" rx="4" fill="#f3f6fb"/>` +
  [0, 1, 2, 3, 4].map((i) => `<rect x="${x + (i % 2 ? 20 : 9)}" y="${y + 15 + i * 14}" width="27" height="9" rx="4" fill="${i % 2 ? '#ffffff' : '#cfe3ff'}" stroke="${C.line}" stroke-width="0.8"/>`).join('');
const bin = (x, y) => `<path d="M ${x - 18} ${y - 22} L ${x + 18} ${y - 22} L ${x + 14} ${y + 18} L ${x - 14} ${y + 18} Z" fill="#cfe3ff" stroke="${C.blue}" stroke-width="2"/>` +
  [-8, 0, 8].map((d) => `<line x1="${x + d}" y1="${y - 18}" x2="${x + d * 0.8}" y2="${y + 14}" stroke="${C.blue}" stroke-width="1.2"/>`).join('');
const paper = (kind = 'user') => `<rect x="-11" y="-7" width="22" height="14" rx="3" fill="${FILL[kind]}" stroke="${C.line}" stroke-width="1.4"/>`;
const cabinet = (x, y) => `<rect x="${x}" y="${y}" width="58" height="80" rx="5" fill="#3bb273"/>` +
  [0, 1, 2].map((i) => `<rect x="${x + 5}" y="${y + 6 + i * 25}" width="48" height="20" rx="3" fill="#46c483"/><rect x="${x + 21}" y="${y + 13 + i * 25}" width="16" height="4" rx="2" fill="#ffc533"/>`).join('');
const bubble = (x, y, s, color = C.ink, w = 150) => `<rect x="${x}" y="${y}" width="${w}" height="22" rx="11" fill="#fff" stroke="${color}" stroke-width="1.6"/>` + text(x + w / 2, y + 11.5, s, { size: 10, fill: color });

export const diagrams = {
  // ---------------------------------------------------------------- basic
  overview: () => svg(
    desk(20, 40, 200, 70, 30, 120) +
    card(30, 52, 60, 'rules', 'system') + card(96, 52, 84, 'I am Sam', 'user') + card(30, 80, 110, 'What is my name?', 'user') +
    robot(280, 74) + arrow(226, 74, 258, 74) +
    during(bubble(222, 118, '"Your name is Sam."', C.green, 136), 0.15, 0.55, 5) +
    during(`<rect x="22" y="42" width="196" height="66" rx="8" fill="#fdf6e3"/>` + text(120, 75, 'desk cleared: nothing kept', { size: 11, fill: C.soft }), 0.6, 1, 5) +
    text(180, 172, 'each reply: read the desk, answer, forget', { size: 11, fill: C.soft })),

  resend: () => svg(
    phone(14, 40) + text(42, 150, 'the app keeps all', { size: 10, fill: C.soft }) +
    arrow(78, 88, 108, 88) +
    during(card(114, 30, 34, '', 'system') + card(150, 30, 46, '1', 'user'), 0, 1, 6) +
    during(card(114, 64, 34, '', 'system') + card(150, 64, 46, '1', 'user') + card(198, 64, 46, '2', 'assistant') + card(246, 64, 46, '3', 'user'), 0.33, 1, 6) +
    during(card(114, 98, 34, '', 'system') + card(150, 98, 40, '1', 'user') + card(192, 98, 40, '2', 'assistant') + card(234, 98, 40, '3', 'user') + card(276, 98, 40, '4', 'assistant') + card(318, 98, 36, '5', 'user'), 0.66, 1, 6) +
    text(104, 43, 'call 1', { size: 9.5, anchor: 'end', fill: C.soft }) + text(104, 77, 'call 2', { size: 9.5, anchor: 'end', fill: C.soft }) + text(104, 111, 'call 3', { size: 9.5, anchor: 'end', fill: C.soft }) +
    text(230, 160, 'every call carries everything before it', { size: 11, fill: C.soft })),

  tokens: () => svg(
    text(180, 34, '"Hi! My name is Sam."', { size: 14, weight: 700 }) +
    ['Hi', '!', 'My', 'name', 'is', 'Sam', '.'].map((t, i) => {
      const x = 46 + i * 40;
      return during(`<rect x="${x - 17}" y="64" width="34" height="26" rx="6" fill="#cfe3ff" stroke="${C.blue}" stroke-width="1.4"/>` + text(x, 78, t, { size: 12, weight: 700 }), 0.08 + i * 0.07, 1, 6);
    }).join('') +
    during(`<rect x="315" y="64" width="34" height="26" rx="6" fill="#ffe08a" stroke="${C.orange}" stroke-width="1.4"/>` + text(332, 78, '+3', { size: 12, weight: 700 }), 0.6, 1, 6) +
    bracket(29, 309, 98, '7 tokens', C.blue) +
    during(text(180, 160, '7 + 3 for "the user wrote this" = 10 tokens', { size: 12, weight: 700, fill: C.ink }), 0.7, 1, 6) +
    text(180, 186, 'a card on the desk is as wide as its tokens', { size: 10.5, fill: C.soft })),

  window: () => svg(
    desk(20, 50, 320, 90, 116, 120, { title: 'the context window: 120 tokens' }) +
    card(28, 60, 60, 'rules', 'system') + card(90, 60, 88, 'name: Sam', 'user') + card(180, 60, 70, 'Hello!', 'assistant') + card(252, 60, 80, 'party…', 'user') +
    card(28, 96, 110, 'nuts…', 'user') + card(140, 96, 90, 'Got it', 'assistant') + during(card(232, 96, 100, 'pizza…', 'user', { stroke: C.pink }), 0.3, 1, 4) +
    text(180, 170, 'everything for one reply has to fit on the desk', { size: 11, fill: C.soft })),

  falloff: () => svg(
    desk(70, 50, 240, 70, 120, 120, { title: 'full desk' }) +
    mover(paper('user'), 'M 92 74 L 40 120 L 34 150', { dur: 3.5 }) +
    card(124, 62, 56, 'party', 'user') + card(182, 62, 56, 'Fun!', 'assistant') + card(240, 62, 62, 'nuts…', 'user') +
    card(124, 90, 80, 'Got it', 'assistant') + mover(paper('user'), 'M 350 20 L 270 98', { dur: 3.5, begin: 0.6 }) +
    bin(34, 160) + text(34, 190, 'fell off', { size: 10, fill: C.soft }) +
    text(210, 170, 'the newest arrives, the oldest falls off', { size: 11, fill: C.soft })),

  guessing: () => svg(
    bin(46, 120) + mover(paper('user'), 'M 46 60 L 46 112', { dur: 3 }) + text(46, 52, '"allergic to nuts"', { size: 9.5, fill: C.soft }) +
    desk(100, 60, 130, 60, 118, 120) + card(108, 72, 60, 'music', 'user') + card(170, 72, 54, 'songs', 'assistant') + card(108, 92, 116, 'walnuts on cake?', 'user') +
    robot(280, 90) + arrow(236, 90, 260, 90) +
    during(bubble(196, 136, '"Sure, walnuts would be tasty!"', C.red, 160), 0.3, 1, 4) + during(cross(344, 147, 8), 0.45, 1, 4) +
    text(180, 186, 'it cannot see the fact, so it guesses', { size: 11, fill: C.soft })),

  blank: () => svg(
    text(90, 26, 'resending ON', { size: 11, weight: 700, fill: C.green }) + text(270, 26, 'resending OFF', { size: 11, weight: 700, fill: C.red }) +
    desk(14, 42, 160, 70, 60, 120, { title: '' }) + card(20, 50, 40, '', 'system') + card(62, 50, 104, 'I am Sam', 'user') + card(20, 80, 146, 'What is my name?', 'user') +
    desk(190, 42, 160, 70, 30, 120, { title: '' }) + card(196, 50, 40, '', 'system') + card(196, 80, 146, 'What is my name?', 'user') +
    bubble(20, 128, '"Your name is Sam."', C.green) + bubble(196, 128, '"I do not know."', C.red) +
    text(180, 176, 'the model has no memory: the app builds it', { size: 11, fill: C.soft })),

  // ---------------------------------------------------------------- intermediate
  system: () => svg(
    text(90, 26, 'pinned', { size: 11, weight: 700, fill: C.green }) + text(270, 26, 'not pinned', { size: 11, weight: 700, fill: C.red }) +
    desk(14, 40, 160, 66, 118, 120, { title: '' }) + card(20, 48, 70, 'Party Pal', 'system', { stroke: C.yellow }) + card(92, 48, 76, 'music…', 'user') + card(20, 76, 148, 'balloons?', 'user') +
    desk(190, 40, 160, 66, 118, 120, { title: '' }) + card(196, 48, 76, 'music…', 'user') + card(274, 48, 70, 'songs', 'assistant') + card(196, 76, 148, 'balloons?', 'user') +
    mover(paper('system'), 'M 230 30 L 330 10', { dur: 3 }) +
    bubble(18, 122, '"Green! 🎉"', C.green) + bubble(196, 122, '"Red?" (no 🎉)', C.red) +
    text(180, 172, 'unpinned instructions fall off like any old card', { size: 11, fill: C.soft })),

  size: () => svg(
    [['small', 60, 70], ['medium', 120, 140], ['large', 260, 300]].map(([n, t, w], i) => {
      const y = 34 + i * 48;
      return `<rect x="40" y="${y}" width="${w}" height="30" rx="6" fill="#fdf6e3" stroke="#c9a676" stroke-dasharray="5 4" stroke-width="1.6"/>` +
        text(34, y + 15, n, { size: 10.5, anchor: 'end', weight: 700 }) +
        [...Array(Math.floor(w / 34))].map((_, k) => card(44 + k * 34, y + 4, 30, '', k % 2 ? 'assistant' : 'user', { h: 22 })).join('') +
        text(44 + w + 4, y + 15, `${t}`, { size: 9.5, anchor: 'start', fill: C.soft });
    }).join('') +
    text(180, 186, 'bigger remembers more; smaller is cheaper and faster', { size: 11, fill: C.soft })),

  cost: () => svg(
    `<path d="M 40 30 L 40 150 L 330 150" fill="none" stroke="${C.line}" stroke-width="1.6"/>` +
    [31, 58, 96, 132, 162, 188, 221, 258, 252].map((v, i) => {
      const h = v * 0.44, x = 52 + i * 30;
      return during(`<rect x="${x}" y="${150 - h}" width="20" height="${h}" rx="3" fill="${C.blue}"/>`, i * 0.08, 1, 6);
    }).join('') +
    during(tag(290, 30, '🪙 2.52 per call', C.orange), 0.75, 1, 6) +
    text(185, 166, 'calls in one chat →', { size: 10, fill: C.soft }) + text(46, 24, 'tokens sent', { size: 10, anchor: 'start', fill: C.soft }) +
    text(180, 188, 'the whole chat is paid for again, every call', { size: 11, fill: C.soft })),

  summary: () => svg(
    [0, 1, 2, 3, 4].map((i) => mover(paper(i % 2 ? 'assistant' : 'user'), `M ${40 + i * 26} ${70 + (i % 2) * 22} L 260 80`, { dur: 3, begin: i * 0.15 })).join('') +
    [0, 1, 2, 3, 4].map((i) => card(28 + i * 26, 60 + (i % 2) * 22, 24, '', i % 2 ? 'assistant' : 'user', { h: 18, faded: true })).join('') +
    text(90, 120, '10 messages · 155 tokens', { size: 10.5, fill: C.soft }) +
    arrow(170, 80, 220, 80) +
    `<rect x="226" y="40" width="110" height="80" rx="4" fill="#fff4a8" stroke="${C.yellow}" stroke-width="2"/>` + text(281, 56, '📝 summary', { size: 11, weight: 700 }) +
    text(281, 78, 'Sam · no nuts', { size: 10 }) + text(281, 94, 'likes green', { size: 10 }) +
    text(281, 132, '1 note · 31 tokens', { size: 10.5, fill: C.soft }) +
    text(180, 180, 'many messages become one short note', { size: 11, fill: C.soft })),

  lossy: () => svg(
    card(16, 50, 150, 'due Friday at 5 pm', 'user', { h: 30 }) + arrow(172, 65, 206, 65) +
    `<rect x="212" y="44" width="134" height="44" rx="4" fill="#fff4a8" stroke="${C.yellow}" stroke-width="2"/>` + text(279, 66, '📝 "due soon"', { size: 11.5, weight: 700 }) +
    blink(text(110, 100, 'Friday 5 pm', { size: 10.5, fill: C.red }), 1.6) + cross(110, 100, 7) +
    robot(60, 140, 0.9) + bubble(84, 130, '"Soon, but I do not know the exact day."', C.orange, 230) +
    text(180, 186, 'the gist survives; the details may not', { size: 11, fill: C.soft })),

  middle: () => svg(
    desk(14, 50, 332, 64, 247, 260, { title: 'a long desk' }) +
    [...Array(11)].map((_, i) => card(20 + i * 29.5, 62, 26, '', i === 5 ? 'user' : i % 2 ? 'assistant' : 'user', { h: 40, stroke: i === 5 ? C.orange : C.line })).join('') +
    `<rect x="20" y="58" width="80" height="48" rx="6" fill="${C.green}" opacity="0.18"/><rect x="262" y="58" width="80" height="48" rx="6" fill="${C.green}" opacity="0.18"/>` +
    blink(text(181, 126, '👀 overlooked', { size: 11, fill: C.orange, weight: 700 }), 1.4) +
    text(60, 126, 'read well', { size: 10, fill: C.green }) + text(302, 126, 'read well', { size: 10, fill: C.green }) +
    text(180, 168, 'the start and the end get the most attention', { size: 11, fill: C.soft })),

  engineering: () => svg(
    box(14, 30, 92, 26, { label: '📌 instructions', fill: FILL.system }) + box(14, 62, 92, 26, { label: '📝 summary', fill: FILL.summary }) +
    box(14, 94, 92, 26, { label: '🗄️ memories', fill: FILL.memory }) + box(14, 126, 92, 26, { label: '📄 documents' }) + box(14, 158, 92, 26, { label: '💬 newest chat', fill: '#cfe3ff' }) +
    [43, 75, 107, 139, 171].map((y, i) => mover(paper(['system', 'summary', 'memory', 'user', 'user'][i]), `M 110 ${y} L 220 ${60 + i * 18}`, { dur: 3, begin: i * 0.3 })).join('') +
    desk(214, 44, 132, 110, 112, 120, { title: 'one call' }) + robot(280, 180, 0.8) +
    text(280, 98, 'what goes', { size: 11, fill: C.soft }) + text(280, 112, 'on the desk?', { size: 11, fill: C.soft })),

  // ---------------------------------------------------------------- advanced
  memory: () => svg(
    text(70, 26, 'chat 1', { size: 11, weight: 700 }) + text(290, 26, 'chat 2 (new)', { size: 11, weight: 700 }) +
    desk(14, 42, 112, 60, 40, 120, { title: '' }) + card(20, 52, 100, 'I am Sam', 'user') +
    cabinet(150, 70) + mover(paper('memory'), 'M 70 70 L 178 84', { dur: 4 }) + mover(paper('memory'), 'M 180 84 L 280 70', { dur: 4, begin: 2 }) +
    desk(230, 42, 118, 60, 30, 120, { title: '' }) + during(card(236, 52, 106, "Sam's name", 'memory'), 0.55, 1, 4) + card(236, 76, 106, 'my name?', 'user') +
    text(179, 168, 'the drawer outlives the chat', { size: 11, fill: C.soft })),

  save: () => svg(
    card(14, 40, 200, 'Oh, and I am allergic to nuts, so no…', 'user', { h: 30 }) +
    arrow(114, 76, 114, 102) + text(124, 89, 'rewritten', { size: 10, anchor: 'start', fill: C.soft }) +
    card(40, 108, 150, 'User is allergic to nuts.', 'memory', { h: 30 }) +
    mover(paper('memory'), 'M 190 123 L 280 110', { dur: 2.6 }) + cabinet(266, 60) +
    text(180, 180, 'a short sentence that makes sense on its own', { size: 11, fill: C.soft })),

  retrieve: () => svg(
    cabinet(14, 50) + text(43, 142, 'drawer', { size: 10, fill: C.soft }) +
    card(96, 40, 120, 'walnuts on cake?', 'user') + arrow(220, 53, 246, 53) + during(card(250, 40, 100, 'allergic to nuts', 'memory', { stroke: C.green }), 0.15, 1, 5) +
    mover(paper('memory'), 'M 60 80 L 260 54', { dur: 5 }) +
    card(96, 96, 120, 'balloon colour?', 'user') + arrow(220, 109, 246, 109) + text(298, 109, 'no match', { size: 10.5, fill: C.red, weight: 700 }) +
    text(200, 160, 'only memories that match the question go on the desk', { size: 11, fill: C.soft })),

  choose: () => svg(
    [['name: Sam', 1], ['games or film?', 0], ['allergic to nuts', 1], ['treasure hunt', 0], ['likes green', 1], ['two hours', 0]].map(([t, keep], i) => {
      const x = 14 + (i % 2) * 120, y = 34 + Math.floor(i / 2) * 40;
      return card(x, y, 112, t, keep ? 'user' : 'assistant', { faded: !keep }) + (keep ? mover(paper('memory'), `M ${x + 56} ${y + 13} L 300 90`, { dur: 3.5, begin: i * 0.3 }) : cross(x + 100, y + 13, 6, C.grey));
    }).join('') +
    cabinet(272, 56) + text(180, 172, 'keep lasting facts, skip the small talk', { size: 11, fill: C.soft })),

  privacy: () => svg(
    `<rect x="20" y="34" width="200" height="104" rx="10" fill="#1f5f43"/>` + text(120, 52, '🗄️ your memories', { size: 11.5, fill: '#fff', weight: 700 }) +
    during(card(32, 66, 176, "User's name is Sam.", 'memory'), 0, 0.5, 5) + card(32, 100, 176, 'Allergic to nuts.', 'memory') +
    during(tag(250, 79, '🗑️ delete', C.red), 0.25, 0.5, 5) +
    during(bubble(196, 140, '"I do not know your name."', C.ink, 150), 0.6, 1, 5) +
    text(180, 186, 'see what was saved, and delete it for good', { size: 11, fill: C.soft })),

  compact: () => svg(
    desk(20, 46, 210, 80, 117, 120, { title: 'nearly full' }) +
    [0, 1, 2, 3].map((i) => card(28 + i * 49, 56, 45, '', i % 2 ? 'assistant' : 'user', { faded: true })).join('') +
    [0, 1, 2, 3].map((i) => mover(paper(i % 2 ? 'assistant' : 'user'), `M ${50 + i * 49} 69 L 290 74`, { dur: 3.5, begin: i * 0.15 })).join('') +
    card(28, 92, 90, 'music?', 'user') + card(120, 92, 100, 'Upbeat songs', 'assistant') +
    `<rect x="252" y="46" width="90" height="66" rx="4" fill="#fff4a8" stroke="${C.yellow}" stroke-width="2"/>` + text(297, 64, '📝 summary', { size: 11, weight: 700 }) + text(297, 86, 'automatic', { size: 10, fill: C.soft }) +
    text(180, 170, 'full? fold the oldest into the summary, carry on', { size: 11, fill: C.soft })),

  cache: () => svg(
    text(14, 38, 'call 3', { size: 10, anchor: 'start', fill: C.soft }) + text(14, 78, 'call 4', { size: 10, anchor: 'start', fill: C.soft }) +
    card(54, 26, 30, '', 'system') + [0, 1, 2, 3].map((i) => card(86 + i * 40, 26, 38, `m${i + 1}`, i % 2 ? 'assistant' : 'user')).join('') +
    `<rect x="52" y="62" width="194" height="32" rx="6" fill="${C.green}" opacity="0.2"/>` +
    card(54, 66, 30, '', 'system') + [0, 1, 2, 3].map((i) => card(86 + i * 40, 66, 38, `m${i + 1}`, i % 2 ? 'assistant' : 'user')).join('') +
    during(card(248, 66, 38, 'm5', 'user') + card(288, 66, 38, 'm6', 'assistant'), 0.2, 1, 5) +
    text(150, 108, 'the same start as last time: cached', { size: 10.5, fill: C.green, weight: 700 }) +
    text(14, 140, 'after m1 falls off', { size: 10, anchor: 'start', fill: C.soft }) +
    `<rect x="52" y="148" width="34" height="32" rx="6" fill="${C.green}" opacity="0.2"/>` +
    card(54, 152, 30, '', 'system') + [0, 1, 2].map((i) => card(86 + i * 40, 152, 38, `m${i + 3}`, i % 2 ? 'assistant' : 'user')).join('') +
    text(290, 166, 'only 📌 matches', { size: 10.5, fill: C.soft }), 196),
};
