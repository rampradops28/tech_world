// The animated diagram on each Redis lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const BK = { red: '#e5484d', blue: '#2f7de1', green: '#2fb36d', yellow: '#f5b800', purple: '#8e5cf7', orange: '#ff9f1c' };
const WOOD = '#a8743f', WOOD_DARK = '#7a5128';

/** A book standing up, centred on (x, y), in `color`, with an optional label under it. */
function book(x, y, color, { label = '', w = 16, h = 30, faded = false } = {}) {
  return `<g opacity="${faded ? 0.35 : 1}"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2.5" fill="${color}" stroke="rgba(0,0,0,0.25)" stroke-width="1"/>` +
    `<rect x="${x - w / 2}" y="${y - h / 2 + 5}" width="${w}" height="3" fill="rgba(255,255,255,0.7)"/>` +
    `<rect x="${x - w / 2}" y="${y + h / 2 - 8}" width="${w}" height="3" fill="rgba(255,255,255,0.7)"/></g>` +
    (label ? text(x, y + h / 2 + 9, label, { size: 9, fill: C.soft }) : '');
}
const B = (color) => book(0, 0, color, { w: 13, h: 22 });

/** A shelf board with books on it; `books` is a list of [color, label] (null = an empty slot). */
function shelf(x, y, books, { slot = 26, label = '' } = {}) {
  const w = books.length * slot + 10;
  let s = `<rect x="${x}" y="${y + 18}" width="${w}" height="6" rx="2" fill="${WOOD}"/>` +
    `<rect x="${x}" y="${y - 22}" width="4" height="46" fill="${WOOD_DARK}"/><rect x="${x + w - 4}" y="${y - 22}" width="4" height="46" fill="${WOOD_DARK}"/>`;
  books.forEach((b, i) => {
    const cx = x + 5 + slot * i + slot / 2;
    if (b) s += book(cx, y + 2, b[0], { label: b[1], w: 15, h: 30, faded: b[2] });
    else s += `<rect x="${cx - 7}" y="${y - 13}" width="14" height="30" rx="2" fill="none" stroke="${C.line}" stroke-dasharray="3 3"/>`;
  });
  if (label) s += text(x + w / 2, y - 32, label, { size: 11, fill: C.ink });
  return s;
}
/** The slow archive (database): a little temple. */
function archive(x, y, w = 70, h = 64) {
  let s = `<path d="M ${x - 4} ${y + 16} L ${x + w / 2} ${y} L ${x + w + 4} ${y + 16} Z" fill="#c9b99a"/>` +
    `<rect x="${x}" y="${y + 16}" width="${w}" height="${h - 22}" fill="#efe6d2" stroke="#c9b99a" stroke-width="2"/>`;
  for (let i = 0; i < 4; i++) s += `<rect x="${x + 7 + i * (w - 18) / 3}" y="${y + 20}" width="4" height="${h - 30}" fill="#c9b99a"/>`;
  return s + `<rect x="${x - 4}" y="${y + h - 6}" width="${w + 8}" height="6" fill="#b5a482"/>` + text(x + w / 2, y + h + 10, 'database', { size: 10, fill: C.soft });
}
const reader = (x, y, label = 'app') => box(x, y, 56, 50, { icon: '🧑', label });
const slip = () => `<rect x="-8" y="-6" width="16" height="12" rx="2" fill="#fff" stroke="${C.soft}"/>` + `<line x1="-5" y1="-2" x2="5" y2="-2" stroke="${C.soft}"/><line x1="-5" y1="2" x2="3" y2="2" stroke="${C.soft}"/>`;

export const diagrams = {
  overview: () => svg(
    reader(8, 76, 'readers') +
    shelf(120, 92, [[BK.red], [BK.blue], [BK.green], [BK.yellow]], { label: 'Redis: in memory' }) +
    archive(270, 66) + text(305, 56, 'slow', { size: 10, fill: C.red }) +
    arrow(66, 100, 116, 100, { color: C.green }) + arrow(240, 100, 266, 100, { color: C.soft, dash: true }) +
    mover(B(BK.blue), 'M 168 92 L 40 92', { dur: 1.4 }) +
    tag(98, 150, '< 1 ms', C.green) + tag(300, 160, 'many ms', C.orange) +
    text(180, 188, 'a small fast shelf in front of a big slow archive', { size: 11, fill: C.soft, weight: 500 })),

  getset: () => svg(
    tag(70, 30, 'SET book:7 "The Hobbit"', C.blue) + arrow(70, 42, 150, 72, { color: C.blue }) +
    shelf(130, 96, [[BK.red, 'book:3'], [BK.green, 'book:7'], [BK.yellow, 'book:9']]) +
    tag(300, 52, 'GET book:7', C.teal) + arrow(300, 64, 212, 84, { color: C.teal }) +
    during(mover(B(BK.green), 'M 182 96 L 310 120', { dur: 3 }) + tag(310, 150, '"The Hobbit"', C.green), 0, 0.5, 6) +
    during(tag(300, 120, 'GET book:99', C.teal) + tag(300, 150, '(nil)', C.grey), 0.5, 1, 6) +
    text(180, 188, 'a key is a name; SET stores under it, GET reads it back', { size: 11, fill: C.soft, weight: 500 })),

  types: () => svg(
    [['string', 'visits = 1042', C.blue], ['hash', 'book:7 {title, year}', C.teal], ['list', 'recent: 7, 3, 9 →', C.orange],
      ['set', 'genres {fantasy, sf}', C.purple], ['sorted set', 'top: 7 (42), 3 (30)', C.pink]].map(([t, v, col], i) =>
      tag(58, 24 + i * 34, t, col) + box(108, 12 + i * 34, 240, 26, { label: v, r: 8, stroke: col })).join('') +
    blink(tag(300, 25, '+1', C.green), 1.6) +
    text(180, 192, 'one key, one value, many shapes of value', { size: 11, fill: C.soft, weight: 500 })),

  cacheaside: () => svg(
    reader(8, 74) + box(132, 62, 86, 74, { label: 'Redis', sub: 'cache', stroke: C.red, width: 3 }) + archive(276, 62, 66, 60) +
    text(70, 50, '1 GET', { size: 11, fill: C.teal }) + arrow(66, 92, 128, 92, { color: C.teal }) +
    during(tag(175, 30, 'hit ✓', C.green) + mover(B(BK.green), 'M 160 100 L 40 100', { dur: 1.4 }), 0, 0.4, 7) +
    during(tag(175, 30, 'miss ✗ (nil)', C.red) +
      mover(slip(), 'M 66 120 L 296 120', { dur: 1.6, begin: 0 }) +
      mover(B(BK.blue), 'M 300 112 L 176 112', { dur: 1.6, begin: 1.4 }) +
      text(248, 160, '2 read the DB · 3 SET with TTL', { size: 10.5, fill: C.orange }), 0.4, 1, 7) +
    text(180, 190, 'the app does the work: Redis never calls the database', { size: 11, fill: C.soft, weight: 500 })),

  ttl: () => svg(
    shelf(40, 92, [[BK.red, 'TTL 58'], [BK.blue, 'TTL 12'], [BK.green, 'TTL 3'], [BK.yellow, 'no TTL']], { slot: 46 }) +
    `<rect x="54" y="48" width="30" height="5" rx="2" fill="${C.green}"/>` +
    `<rect x="100" y="48" width="30" height="5" rx="2" fill="${C.line}"/><rect x="100" y="48" width="9" height="5" rx="2" fill="${C.orange}">` +
    `<animate attributeName="width" values="9;0;9" dur="4s" repeatCount="indefinite"/></rect>` +
    blink(`<rect x="146" y="48" width="4" height="5" rx="2" fill="${C.red}"/>`, 0.6) +
    tag(270, 50, 'SET k v EX 60', C.blue) + tag(270, 76, 'TTL k → 60', C.teal) + tag(270, 102, '-1 = no expiry', C.grey) + tag(270, 128, '-2 = no such key', C.grey) +
    text(180, 182, 'when the timer runs out the key is gone: GET returns nil', { size: 11, fill: C.soft, weight: 500 })),

  hitrate: () => svg(
    `<path d="M 60 140 A 80 80 0 0 1 220 140" fill="none" stroke="${C.belt}" stroke-width="18"/>` +
    `<path d="M 60 140 A 80 80 0 0 1 204 92" fill="none" stroke="${C.green}" stroke-width="18"/>` +
    `<g><line x1="140" y1="140" x2="140" y2="74" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>` +
    `<animateTransform attributeName="transform" type="rotate" values="-20 140 140;52 140 140;46 140 140" dur="3s" fill="freeze"/></g>` +
    `<circle cx="140" cy="140" r="7" fill="${C.ink}"/>` + text(140, 166, '84% hits', { size: 15, fill: C.green, weight: 700 }) +
    tag(300, 60, 'hits 8412', C.green) + tag(300, 88, 'misses 1630', C.red) +
    text(300, 122, '8412 ÷ 10042', { size: 11 }) + text(300, 140, '= 84%', { size: 12, fill: C.green }) +
    text(180, 192, 'hit rate = hits ÷ (hits + misses)', { size: 11.5, fill: C.purple })),

  write: () => svg(
    box(10, 74, 60, 52, { icon: '✏️', label: 'app' }) + archive(250, 58, 80, 64) +
    shelf(120, 120, [[BK.red], [BK.blue, 'book:1'], [BK.green]]) +
    arrow(72, 86, 246, 86, { color: C.blue }) + tag(160, 70, '1 update the DB', C.blue) +
    during(tag(290, 46, 'v2', C.green), 0.2, 1, 6) +
    during(arrow(72, 112, 150, 124, { color: C.red }) + tag(116, 150, '2 DEL book:1', C.red), 0.35, 1, 6) +
    during(cross(176, 122, 14), 0.5, 1, 6) +
    text(180, 190, 'the next read misses and loads v2 from the database', { size: 11, fill: C.soft, weight: 500 })),

  maxmemory: () => svg(
    shelf(30, 80, [[BK.red], [BK.blue], [BK.green], [BK.yellow], [BK.purple]], { label: 'maxmemory: 5 slots, all full' }) +
    mover(B(BK.orange), 'M 340 40 L 200 60', { dur: 2.4 }) +
    `<rect x="236" y="96" width="112" height="70" rx="10" fill="#fff6f6" stroke="${C.red}" stroke-width="2"/>` +
    text(292, 112, 'noeviction (default)', { size: 10.5, fill: C.red }) + blink(text(292, 134, '(error) OOM', { size: 12, fill: C.red, weight: 700 })) +
    text(292, 154, 'reads still work', { size: 10, fill: C.soft, weight: 500 }) +
    `<rect x="16" y="128" width="200" height="40" rx="10" fill="#f3fbf6" stroke="${C.green}" stroke-width="2"/>` +
    text(116, 142, 'allkeys-lru / allkeys-lfu', { size: 10.5, fill: C.green }) + text(116, 158, 'evict one to make room', { size: 10, fill: C.soft, weight: 500 }) +
    text(180, 190, 'full memory: refuse new writes, or evict old keys', { size: 11, fill: C.soft, weight: 500 })),

  policies: () => svg(
    shelf(24, 64, [[BK.red, '2 s ago'], [BK.blue, '40 s ago'], [BK.green, 'just now'], [BK.yellow, '9 s ago']], { slot: 40 }) +
    shelf(200, 64, [[BK.red, '30 uses'], [BK.blue, '25 uses'], [BK.green, '1 use'], [BK.yellow, '8 uses']], { slot: 36 }) +
    text(100, 22, 'allkeys-lru', { size: 12, fill: C.blue }) + text(277, 22, 'allkeys-lfu', { size: 12, fill: C.purple }) +
    during(cross(89, 66, 12), 0.2, 1, 5) + during(cross(279, 66, 12), 0.4, 1, 5) +
    text(100, 128, 'least recently used goes', { size: 10.5, fill: C.blue, weight: 500 }) + text(277, 128, 'least often used goes', { size: 10.5, fill: C.purple, weight: 500 }) +
    tag(180, 156, 'volatile-*: only keys with a TTL may go', C.orange) +
    text(180, 186, 'Redis samples a few keys (5) and evicts the best match', { size: 10.5, fill: C.soft, weight: 500 })),

  stale: () => svg(
    archive(250, 30, 80, 62) + tag(290, 20, 'book:1 v2', C.green) +
    shelf(30, 92, [[BK.red], [BK.blue, 'v1'], [BK.green]]) + blink(tag(83, 46, 'STALE', C.red)) +
    reader(150, 120) + mover(B(BK.blue), 'M 83 92 L 178 132', { dur: 2 }) +
    `<rect x="230" y="128" width="120" height="44" rx="8" fill="#f6f8fb" stroke="${C.line}"/>` +
    text(290, 142, 'fix: DEL on write', { size: 10.5, fill: C.green }) + text(290, 160, 'limit: a TTL', { size: 10.5, fill: C.blue }) +
    text(180, 192, 'the database changed; the copy did not', { size: 11, fill: C.soft, weight: 500 })),

  stampede: () => svg(
    tag(60, 18, 'book:1 expired', C.red) +
    [0, 1, 2, 3, 4].map((i) => box(8, 32 + i * 30, 46, 24, { label: '🧑', r: 6 })).join('') +
    archive(280, 56, 64, 64) +
    during([0, 1, 2, 3, 4].map((i) => mover(slip(), `M 56 ${44 + i * 30} L 296 ${86 + i * 6}`, { dur: 1.6, begin: i * 0.1 })).join('') +
      blink(tag(310, 150, 'overloaded', C.red), 0.5) + tag(170, 186, 'no lock: 5 trips to the database', C.red), 0, 0.5, 7) +
    during(mover(slip(), 'M 56 104 L 296 92', { dur: 1.6 }) + tag(150, 70, '🔒 lock:book:1', C.purple) +
      text(150, 126, 'the others wait, then read the cache', { size: 10, fill: C.soft, weight: 500 }) +
      tag(170, 186, 'lock: 1 trip', C.green), 0.5, 1, 7)),

  jitter: () => svg(
    text(90, 18, 'same TTL', { size: 12, fill: C.red }) + text(270, 18, 'TTL ± jitter', { size: 12, fill: C.green }) +
    [0, 1, 2, 3, 4, 5].map((i) => `<rect x="24" y="${32 + i * 18}" width="132" height="10" rx="4" fill="${C.line}"/>` +
      `<rect x="24" y="${32 + i * 18}" width="132" height="10" rx="4" fill="${C.orange}"><animate attributeName="width" values="132;0;0" keyTimes="0;0.8;1" dur="5s" repeatCount="indefinite"/></rect>`).join('') +
    [0, 1, 2, 3, 4, 5].map((i) => { const w = [112, 140, 124, 150, 104, 132][i]; return `<rect x="204" y="${32 + i * 18}" width="${w}" height="10" rx="4" fill="${C.line}"/>` +
      `<rect x="204" y="${32 + i * 18}" width="${w}" height="10" rx="4" fill="${C.green}"><animate attributeName="width" values="${w};0;0" keyTimes="0;${(0.8 * w / 150).toFixed(2)};1" dur="5s" repeatCount="indefinite"/></rect>`; }).join('') +
    during(tag(90, 158, '6 misses at once!', C.red), 0.78, 0.98, 5) + tag(270, 158, 'misses spread out', C.green) +
    text(180, 190, 'ttl = 300 + random(-30, 30)', { size: 11.5, fill: C.purple })),

  atomic: () => svg(
    text(90, 18, 'INCR (atomic)', { size: 12, fill: C.green }) + text(270, 18, 'GET then SET (not atomic)', { size: 12, fill: C.red }) +
    box(30, 30, 120, 34, { label: 'A: INCR → 42', r: 8, stroke: C.green }) + box(30, 70, 120, 34, { label: 'B: INCR → 43', r: 8, stroke: C.green }) +
    tag(90, 124, 'visits = 43 ✓', C.green) +
    box(200, 30, 72, 30, { label: 'A: GET 41', r: 8 }) + box(278, 30, 72, 30, { label: 'B: GET 41', r: 8 }) +
    box(200, 70, 72, 30, { label: 'A: SET 42', r: 8 }) + box(278, 70, 72, 30, { label: 'B: SET 42', r: 8 }) +
    blink(tag(275, 124, 'visits = 42 ✗ one lost', C.red)) +
    `<line x1="180" y1="26" x2="180" y2="140" stroke="${C.line}" stroke-dasharray="4 4"/>` +
    text(180, 168, 'Redis runs one command at a time, so each command is atomic', { size: 11 }) +
    text(180, 188, 'a slow command (KEYS *) makes everyone wait: use SCAN', { size: 10.5, fill: C.soft, weight: 500 })),

  ratelimit: () => svg(
    box(10, 70, 56, 50, { icon: '🙋', label: 'user 7' }) +
    `<rect x="120" y="50" width="16" height="90" rx="4" fill="${C.ink}"/>` + blink(`<circle cx="128" cy="62" r="6" fill="${C.red}"/>`, 0.8) +
    tag(250, 40, 'INCR rate:7:1042 → 6', C.blue) + tag(250, 66, 'EXPIRE … 60 NX', C.teal) +
    during(tag(250, 100, '6 ≤ 100 ✓ allowed', C.green), 0, 0.55, 5) +
    during(tag(250, 100, '101 > 100 ✋ 429', C.red), 0.55, 1, 5) +
    mover(`<circle r="6" fill="${C.orange}"/>`, 'M 66 95 L 120 95', { dur: 1 }) +
    bracket(190, 310, 128, 'one counter per user per window') +
    text(180, 190, 'the counter\'s TTL resets the window by itself', { size: 11, fill: C.soft, weight: 500 })),

  rdb: () => svg(
    shelf(20, 70, [[BK.red], [BK.blue], [BK.green]], { label: 'memory' }) +
    emoji(150, 64, '📸', 28) + arrow(130, 76, 196, 76, { color: C.blue }) +
    box(200, 46, 80, 56, { icon: '💾', label: 'dump.rdb', stroke: C.blue }) +
    tag(320, 60, '10:00 snapshot', C.blue) +
    during(tag(320, 86, '+ 40 writes', C.orange), 0.3, 1, 6) +
    during(cross(60, 72, 22) + tag(70, 130, '💥 crash', C.red), 0.6, 1, 6) +
    during(tag(250, 130, 'restart: back to 10:00', C.teal) + tag(250, 156, 'the 40 writes are lost', C.red), 0.75, 1, 6) +
    text(180, 190, 'save rules, BGSAVE in the background (a forked child)', { size: 10.5, fill: C.soft, weight: 500 })),

  aof: () => svg(
    box(20, 40, 90, 60, { label: 'Redis', sub: 'in memory', stroke: C.red, width: 3 }) +
    `<rect x="190" y="26" width="150" height="104" rx="8" fill="#fffdf4" stroke="${C.line}" stroke-width="2"/>` +
    ['SET book:1 …', 'INCR visits', 'DEL book:3', 'INCR visits'].map((l, i) => during(text(265, 44 + i * 22, l, { size: 11, fill: C.ink, weight: 500 }), i * 0.2, 1, 6)).join('') +
    mover(`<rect x="-10" y="-4" width="20" height="8" rx="2" fill="${C.blue}"/>`, 'M 112 70 L 188 70', { dur: 1.2 }) +
    tag(65, 124, 'appendfsync everysec', C.blue) +
    text(180, 160, 'every write is logged; replaying the log rebuilds the data', { size: 11 }) +
    text(180, 182, 'everysec: lose about 1 s · always: safest, slowest', { size: 10.5, fill: C.soft, weight: 500 })),

  replication: () => svg(
    reader(10, 70) +
    shelf(100, 96, [[BK.red], [BK.blue], [BK.green]], { label: 'primary' }) +
    shelf(250, 96, [[BK.red], [BK.blue], null], { label: 'replica' }) +
    arrow(66, 96, 96, 96, { color: C.teal }) + tag(50, 140, 'OK', C.green) +
    arrow(196, 76, 246, 76, { color: C.purple, dash: true }) +
    mover(B(BK.green), 'M 196 96 L 290 98', { dur: 2.2, begin: 0.6 }) +
    text(222, 60, 'a moment later', { size: 10, fill: C.purple }) +
    text(180, 168, 'asynchronous: the client hears OK before the replica has it', { size: 11 }) +
    text(180, 188, 'replicas are read-only copies', { size: 10.5, fill: C.soft, weight: 500 })),

  sentinel: () => svg(
    [0, 1, 2].map((i) => emoji(60 + i * 40, 30, '🦉', 24)).join('') + text(100, 56, 'quorum 2 of 3', { size: 10.5, fill: C.purple }) +
    box(20, 80, 120, 60, { label: 'primary', stroke: C.red, width: 3 }) + box(220, 80, 120, 60, { label: 'replica', stroke: C.grey, width: 3 }) +
    during(cross(80, 110, 22) + tag(80, 156, 'down', C.red), 0.25, 1, 7) +
    during(tag(280, 66, '👑 promoted', C.green) + box(220, 80, 120, 60, { label: 'new primary', stroke: C.green, width: 3 }), 0.55, 1, 7) +
    during(arrow(140, 40, 230, 76, { color: C.purple, dash: true }), 0.45, 0.65, 7) +
    during(tag(280, 156, 'clients sent here', C.teal), 0.7, 1, 7) +
    text(180, 190, 'writes not yet copied to the replica are lost', { size: 10.5, fill: C.soft, weight: 500 })),

  cluster: () => svg(
    tag(90, 22, 'CRC16("somekey") mod 16384 = 11058', C.purple) +
    [['shard A', '0 – 5460', C.teal], ['shard B', '5461 – 10922', C.orange], ['shard C', '10923 – 16383', C.blue]].map(([n, r, col], i) =>
      box(14 + i * 116, 60, 104, 70, { label: n, sub: `slots ${r}`, stroke: col, width: 3 })).join('') +
    mover(tag(0, 0, 'somekey', C.purple), 'M 90 36 L 296 70', { dur: 2.4 }) +
    tag(296, 148, '11058 → shard C', C.blue) +
    text(150, 150, '{user:1}:cart and {user:1}:orders → same slot', { size: 10, fill: C.ink, weight: 500 }) +
    text(180, 188, 'wrong shard? it replies MOVED and the client follows', { size: 10.5, fill: C.soft, weight: 500 })),

  pubsub: () => svg(
    text(90, 18, 'Pub/Sub: live only', { size: 12, fill: C.orange }) + text(270, 18, 'Stream: kept', { size: 12, fill: C.teal }) +
    emoji(40, 70, '📣', 30) + box(88, 36, 70, 28, { label: '🧑 online', r: 8 }) + box(88, 76, 70, 28, { label: '🧑 online', r: 8 }) +
    box(88, 116, 70, 28, { label: '💤 offline', r: 8, fill: '#f1f3f6', color: C.soft }) +
    mover(`<circle r="5" fill="${C.orange}"/>`, 'M 56 66 L 88 50', { dur: 1.4 }) + mover(`<circle r="5" fill="${C.orange}"/>`, 'M 56 70 L 88 90', { dur: 1.4 }) +
    cross(123, 130, 10) +
    `<rect x="200" y="36" width="140" height="108" rx="8" fill="#effbf9" stroke="${C.teal}" stroke-width="2"/>` +
    ['1700-0 new books', '1701-0 closed early', '1702-0 open again'].map((l, i) => text(270, 56 + i * 24, l, { size: 10.5, weight: 500 })).join('') +
    text(270, 132, 'read any time (XREAD)', { size: 10, fill: C.teal }) +
    text(180, 186, 'PUBLISH is fire-and-forget; XADD keeps the message', { size: 10.5, fill: C.soft, weight: 500 })),
};
