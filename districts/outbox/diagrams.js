// The animated diagram on each Outbox · CDC lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, belt, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const KEY = { red: '#e53935', blue: '#1e88e5', green: '#43a047', yellow: '#fdd835' };

/** A sealed note (an outbox event) centred on (x, y), its seal in the order's colour. */
const note = (x, y, color = KEY.red, w = 24, h = 16) =>
  `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2" fill="#fffaf0" stroke="#c9b48a" stroke-width="1.2"/>` +
  `<path d="M ${x - w / 2} ${y - h / 2} L ${x} ${y + 1} L ${x + w / 2} ${y - h / 2}" fill="none" stroke="#c9b48a" stroke-width="1.2"/>` +
  `<circle cx="${x}" cy="${y + 1}" r="3.4" fill="${color}"/>`;
const N = (color) => note(0, 0, color);

/** A database drawn as a cylinder with a label. */
function db(x, y, w, h, label, { stroke = C.blue } = {}) {
  return `<path d="M ${x} ${y + 8} L ${x} ${y + h - 8} A ${w / 2} 8 0 0 0 ${x + w} ${y + h - 8} L ${x + w} ${y + 8}" fill="#f4f8ff" stroke="${stroke}" stroke-width="2"/>` +
    `<ellipse cx="${x + w / 2}" cy="${y + 8}" rx="${w / 2}" ry="8" fill="#e6efff" stroke="${stroke}" stroke-width="2"/>` +
    text(x + w / 2, y + h / 2 + 6, label, { size: 11.5, fill: stroke });
}

/** A little table: a title and rows of text. */
function table(x, y, w, title, rows, { color = C.purple, hi = -1 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${22 + rows.length * 17}" rx="6" fill="#fff" stroke="${color}" stroke-width="2"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="20" rx="6" fill="${color}"/>` + text(x + w / 2, y + 10.5, title, { size: 10.5, fill: '#fff', weight: 700 });
  rows.forEach((r, i) => {
    if (i === hi) s += `<rect x="${x + 3}" y="${y + 22 + i * 17}" width="${w - 6}" height="16" rx="3" fill="#fff4c2"/>`;
    s += text(x + 8, y + 31 + i * 17, r, { size: 9.5, anchor: 'start', weight: 500 });
  });
  return s;
}

/** The log roll: numbered records. */
function logRoll(x, y, n, first, { colors = [], slot = 30 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${n * slot + 8}" height="28" rx="6" fill="#fffdf4" stroke="#c9b48a" stroke-width="2"/>`;
  for (let i = 0; i < n; i++) {
    const cx = x + 4 + i * slot + slot / 2;
    s += `<rect x="${cx - slot / 2 + 3}" y="${y + 5}" width="${slot - 6}" height="18" rx="3" fill="${colors[i] ?? '#e8e2d0'}"/>`;
    s += text(cx, y + 14.5, first + i, { size: 9, fill: C.ink, weight: 700 });
  }
  return s;
}
logRoll.slot = (x, i, slot = 30) => x + 4 + i * slot + slot / 2;

export const diagrams = {
  overview: () => svg(
    box(6, 74, 58, 54, { icon: '🧑‍💼', label: 'service' }) +
    db(84, 58, 74, 86, '') + text(121, 84, 'orders', { size: 10.5, fill: C.blue }) + text(121, 110, 'outbox', { size: 10.5, fill: C.purple }) +
    bracket(84, 158, 150, 'one transaction', C.green) +
    box(176, 74, 56, 54, { icon: '🚴', label: 'relay/CDC' }) +
    belt(250, 86, { n: 3, slot: 22, numbers: false, colors: [KEY.red, KEY.blue] }) + text(284, 74, 'Kafka', { size: 10.5, fill: C.soft }) +
    emoji(345, 101, '🏭', 20) +
    arrow(64, 101, 82, 101) + arrow(158, 101, 174, 101) + arrow(232, 101, 248, 101) +
    mover(N(KEY.red), 'M 120 110 L 204 101 L 300 101', { dur: 3 }) +
    text(180, 20, 'save the change and its event together, publish after', { size: 11, fill: C.soft, weight: 500 })),

  dualwrite: () => svg(
    box(8, 76, 64, 52, { icon: '🧑‍💼', label: 'service' }) +
    db(120, 22, 80, 64, 'database') + box(252, 112, 98, 52, { icon: '📮', label: 'Kafka' }) +
    arrow(72, 92, 118, 60, { color: C.green }) + tag(92, 52, '1 save ✓', C.green) +
    arrow(72, 112, 250, 138, { color: C.red, dash: true }) + tag(150, 140, '2 publish', C.orange) +
    during(cross(170, 126, 14) + blink(tag(180, 178, '💥 crash in between → event lost', C.red)), 0.45, 1, 5) +
    mover(N(KEY.red), 'M 72 112 L 160 125', { dur: 5 }) +
    text(300, 40, 'no transaction', { size: 11, fill: C.red }) + text(300, 56, 'spans both', { size: 11, fill: C.red })),

  transaction: () => svg(
    `<rect x="40" y="26" width="280" height="110" rx="14" fill="#f2fbf6" stroke="${C.green}" stroke-width="2.5" stroke-dasharray="7 4"/>` +
    text(180, 42, 'BEGIN … COMMIT', { size: 12, fill: C.green }) +
    box(62, 58, 110, 60, { label: 'write 1', sub: 'UPDATE account 1' }) + box(188, 58, 110, 60, { label: 'write 2', sub: 'UPDATE account 2' }) +
    during(tag(180, 160, '✓ COMMIT: both kept', C.green), 0, 0.5, 6) +
    during(cross(117, 88, 20) + cross(243, 88, 20) + tag(180, 160, '↩ ROLLBACK: neither kept', C.red), 0.5, 1, 6) +
    text(180, 188, 'all or nothing: nobody ever sees half of it', { size: 11, fill: C.soft, weight: 500 })),

  outboxtable: () => svg(
    table(14, 30, 332, 'outbox', [
      'id            3f2a…   (uuid, unique)',
      'aggregatetype Order',
      'aggregateid   order-7',
      'type          OrderPlaced',
      'payload       {"orderId": "order-7", "total": 25.0}',
      'created_at    2026-12-29 10:42:07',
    ], { hi: 2 }) +
    text(180, 168, 'one row = one event, in the service\'s own database', { size: 11.5 }) +
    text(180, 188, 'aggregate id = which thing; it becomes the Kafka key', { size: 11, fill: C.soft, weight: 500 })),

  sametx: () => svg(
    `<rect x="70" y="22" width="220" height="112" rx="14" fill="#f2fbf6" stroke="${C.green}" stroke-width="2.5" stroke-dasharray="7 4"/>` +
    text(180, 38, 'one local transaction', { size: 12, fill: C.green }) +
    table(84, 52, 92, 'orders', ['order-7  25.00'], { color: C.blue }) +
    table(184, 52, 92, 'outbox', ['OrderPlaced'], { color: C.purple }) +
    during(tag(180, 116, '✓ COMMIT', C.green), 0, 0.55, 6) +
    during(tag(130, 160, '💥 crash after commit', C.red) + tag(270, 160, 'note still there ✓', C.green), 0.55, 1, 6) +
    mover(N(KEY.red), 'M 230 96 L 330 120', { dur: 3 }) +
    text(180, 190, 'both or neither: never a change without its event', { size: 11, fill: C.soft, weight: 500 })),

  relay: () => svg(
    table(12, 34, 140, 'outbox', ['e41 order-7  ✓ sent', 'e42 order-8  ✓ sent', 'e43 order-9', 'e44 order-7'], { hi: 2 }) +
    box(176, 54, 64, 58, { icon: '🚴', label: 'relay' }) +
    belt(262, 70, { n: 3, slot: 26, numbers: false, colors: [KEY.blue, KEY.red] }) +
    arrow(152, 84, 174, 84) + arrow(240, 84, 260, 84) +
    mover(N(KEY.green), 'M 120 82 L 208 84 L 300 85', { dur: 2.6 }) +
    tag(80, 140, '1 SELECT unsent', C.blue) + tag(196, 140, '2 publish', C.teal) + tag(300, 140, '3 mark sent', C.pink) +
    text(180, 178, 'poll every N seconds · crash before 3 → sent again', { size: 11, fill: C.soft, weight: 500 })),

  rollback: () => svg(
    `<rect x="60" y="22" width="240" height="96" rx="14" fill="#fff5f5" stroke="${C.red}" stroke-width="2.5" stroke-dasharray="7 4"/>` +
    text(180, 38, 'BEGIN … ROLLBACK', { size: 12, fill: C.red }) +
    table(76, 50, 96, 'orders', ['order-9'], { color: C.blue }) + table(188, 50, 96, 'outbox', ['OrderPlaced'], { color: C.purple }) +
    during(cross(124, 72, 22) + cross(236, 72, 22), 0.35, 1, 5) +
    box(118, 140, 124, 40, { label: '🚴 courier: nothing to carry', fill: '#f1f3f6', color: C.soft }) +
    text(180, 194, 'no commit → no row → no event (never a phantom)', { size: 11, fill: C.soft, weight: 500 })),

  cdc: () => svg(
    db(12, 30, 80, 70, 'database') +
    logRoll(104, 112, 6, 101, { colors: ['#e8e2d0', '#ffd7d7', '#e8e2d0', '#d7e6ff', '#ffd7d7', '#e8e2d0'] }) +
    text(196, 154, 'the log (WAL / binlog)', { size: 11, fill: C.soft }) +
    arrow(52, 100, 100, 124, { color: C.soft }) +
    box(232, 26, 72, 56, { icon: '👀', label: 'CDC' }) +
    arrow(268, 84, 268, 108, { color: C.teal }) +
    mover(`<polygon points="-6,-8 6,-8 0,0" fill="${C.teal}"/>`, `M ${logRoll.slot(104, 0)} 110 L ${logRoll.slot(104, 5)} 110`, { dur: 4 }) +
    arrow(306, 54, 344, 54) + emoji(344, 30, '📮', 18) +
    text(180, 186, 'no polling queries · every committed change · in commit order', { size: 10.5, fill: C.soft, weight: 500 })),

  wal: () => svg(
    box(10, 22, 90, 50, { label: 'COMMIT', sub: 'tx 1, tx 2, …', stroke: C.green }) +
    arrow(100, 47, 130, 80, { color: C.soft }) +
    logRoll(20, 84, 10, 201, { colors: ['#e8e2d0', '#e8e2d0', '#ffd7d7', '#e8e2d0', '#d7e6ff', '#e8e2d0', '#ffd7d7', '#e8e2d0', '#e8e2d0', '#d7e6ff'] }) +
    mover(`<rect x="-12" y="-9" width="24" height="18" rx="3" fill="#d7f5df"/>`, `M 330 30 L ${logRoll.slot(20, 9) + 30} 98`, { dur: 2.4 }) +
    text(180, 136, 'append-only, numbered (LSN), written before the tables change', { size: 11 }) +
    tag(100, 166, 'PostgreSQL: WAL', C.blue) + tag(260, 166, 'MySQL: binlog', C.orange) +
    text(180, 192, 'CDC needs wal_level=logical / binlog_format=ROW', { size: 10.5, fill: C.soft, weight: 500 })),

  debezium: () => svg(
    logRoll(8, 30, 6, 301, { colors: ['#e8e2d0', '#ffd7d7', '#e8e2d0', '#ffd7d7', '#e8e2d0', '#ffd7d7'] }) +
    text(102, 74, 'orders rows = grey · outbox rows = pink', { size: 10, fill: C.soft }) +
    `<rect x="214" y="18" width="138" height="100" rx="12" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(283, 32, 'Kafka Connect', { size: 11, fill: C.blue }) +
    box(226, 44, 114, 34, { label: '🔌 Debezium', r: 8 }) + box(226, 82, 114, 30, { label: '🧭 EventRouter', r: 8, stroke: C.purple }) +
    arrow(196, 44, 224, 60, { color: C.teal }) +
    mover(N(KEY.red), 'M 160 44 L 280 62 L 280 98 L 300 160', { dur: 3.2 }) +
    belt(150, 150, { n: 5, slot: 26, numbers: false, colors: [KEY.red, KEY.blue] }) + text(140, 165, 'topic', { size: 10.5, anchor: 'end' }) +
    text(180, 196, 'reads the log through a replication slot; captures only the outbox', { size: 10, fill: C.soft, weight: 500 })),

  ordering: () => svg(
    tag(60, 40, 'order-7 placed', KEY.red) + tag(60, 66, 'order-7 paid', KEY.red) + tag(60, 104, 'order-9 placed', KEY.blue) +
    box(124, 54, 86, 44, { label: 'key =', sub: 'aggregate id', stroke: C.purple }) +
    belt(246, 34, { n: 3, slot: 30, label: 'P0', numbers: false, colors: [KEY.blue] }) +
    belt(246, 96, { n: 3, slot: 30, label: 'P1', numbers: false, colors: [KEY.red] }) +
    mover(N(KEY.red), 'M 110 52 L 168 76 L 290 111', { dur: 3 }) +
    mover(N(KEY.blue), 'M 110 104 L 168 76 L 290 49', { dur: 3, begin: 1.5 }) +
    text(306, 140, 'placed → paid', { size: 11, fill: KEY.red }) +
    text(180, 176, 'same aggregate → same key → same partition → in order', { size: 11, fill: C.purple }) +
    text(180, 194, 'different aggregates: no order between them', { size: 10.5, fill: C.soft, weight: 500 })),

  atleastonce: () => svg(
    logRoll(20, 40, 8, 40, { colors: ['#d7f5df', '#d7f5df', '#d7f5df', '#ffd7d7', '#ffd7d7', '#ffd7d7', '#e8e2d0', '#e8e2d0'] }) +
    `<line x1="${logRoll.slot(20, 2) + 15}" y1="20" x2="${logRoll.slot(20, 2) + 15}" y2="80" stroke="${C.pink}" stroke-width="3"/>` + tag(logRoll.slot(20, 2) + 15, 14, 'saved place', C.pink) +
    during(`<polygon points="${logRoll.slot(20, 5) - 6},90 ${logRoll.slot(20, 5) + 6},90 ${logRoll.slot(20, 5)},80" fill="${C.teal}"/>` + tag(logRoll.slot(20, 5), 102, 'read up to 45', C.teal), 0, 0.45, 6) +
    during(tag(260, 120, '💥 crash', C.red) + `<polygon points="${logRoll.slot(20, 3) - 6},90 ${logRoll.slot(20, 3) + 6},90 ${logRoll.slot(20, 3)},80" fill="${C.teal}"/>` +
      tag(110, 120, 'restart at 43', C.teal), 0.45, 1, 6) +
    bracket(logRoll.slot(20, 3) - 14, logRoll.slot(20, 5) + 14, 136, '43–45 sent twice', C.red) +
    text(180, 192, 'never lost, sometimes repeated: at-least-once', { size: 11, fill: C.soft, weight: 500 })),

  idempotent: () => svg(
    belt(10, 70, { n: 4, slot: 30, numbers: false, colors: [KEY.red, KEY.blue, KEY.red, KEY.green] }) +
    text(28, 60, 'e41', { size: 9.5 }) + text(58, 60, 'e42', { size: 9.5 }) + text(88, 60, 'e41', { size: 9.5, fill: C.red }) + text(118, 60, 'e43', { size: 9.5 }) +
    box(160, 56, 70, 58, { icon: '🏭', label: 'consumer' }) +
    table(250, 40, 100, 'processed', ['e40', 'e41', 'e42']) +
    arrow(138, 85, 158, 85) + arrow(230, 74, 248, 66, { color: C.purple }) +
    mover(note(0, 0, KEY.red) + text(0, -15, 'e41 again', { size: 9.5, fill: C.red }), 'M 140 85 L 195 85 L 195 150', { dur: 3 }) +
    during(tag(195, 160, '🗑️ seen: skip', C.green), 0.6, 1, 3) +
    text(180, 192, 'remember every event id; skip one you have seen', { size: 11, fill: C.soft, weight: 500 })),

  offsets: () => svg(
    logRoll(16, 52, 9, 500) +
    `<line x1="${logRoll.slot(16, 3) + 15}" y1="30" x2="${logRoll.slot(16, 3) + 15}" y2="92" stroke="${C.ink}" stroke-width="2.5"/>` +
    `<polygon points="${logRoll.slot(16, 3) + 15},30 ${logRoll.slot(16, 3) + 41},38 ${logRoll.slot(16, 3) + 15},46" fill="${C.pink}"/>` +
    tag(logRoll.slot(16, 3) + 15, 18, 'stored offset = 503', C.pink) +
    mover(`<polygon points="-6,10 6,10 0,0" fill="${C.teal}"/>`, `M ${logRoll.slot(16, 4)} 84 L ${logRoll.slot(16, 8)} 84`, { dur: 4 }) +
    text(260, 106, 'read position (in memory)', { size: 10.5, fill: C.teal }) +
    box(30, 124, 140, 40, { label: 'connect-offsets', sub: 'a Kafka topic', r: 8, stroke: C.pink }) +
    box(190, 124, 150, 40, { label: 'replication slot', sub: 'WAL kept from here', r: 8, stroke: C.blue }) +
    text(180, 186, 'flushed every offset.flush.interval.ms (default 60 s)', { size: 10.5, fill: C.soft, weight: 500 })),

  snapshot: () => svg(
    table(10, 26, 120, 'outbox (now)', ['e12 order-3', 'e15 order-4', 'e16 order-5']) +
    tag(70, 112, '1 snapshot: op "r"', C.orange) +
    logRoll(150, 40, 6, 80, { slot: 32 }) +
    `<line x1="${logRoll.slot(150, 2, 32) - 16}" y1="24" x2="${logRoll.slot(150, 2, 32) - 16}" y2="80" stroke="${C.orange}" stroke-width="2.5" stroke-dasharray="4 3"/>` +
    text(logRoll.slot(150, 2, 32) - 16, 16, 'snapshot taken here', { size: 10, fill: C.orange }) +
    tag(280, 96, '2 stream from there: op "c"', C.teal) +
    during(mover(N(KEY.red), 'M 120 50 L 200 150', { dur: 2 }), 0, 0.5, 4) +
    during(mover(N(KEY.blue), `M ${logRoll.slot(150, 3, 32)} 66 L 250 150`, { dur: 2 }), 0.5, 1, 4) +
    belt(150, 138, { n: 4, slot: 26, numbers: false, colors: [KEY.red, KEY.green, KEY.blue] }) +
    text(180, 192, 'snapshot.mode=initial: existing rows first, then the log', { size: 10.5, fill: C.soft, weight: 500 })),

  router: () => svg(
    table(8, 30, 150, 'outbox row', ['aggregatetype  Order', 'aggregateid    order-7', 'type           OrderPlaced', 'payload        {…}', 'id             e41']) +
    box(176, 60, 56, 50, { icon: '🧭', label: 'router' }) + arrow(158, 85, 174, 85) + arrow(232, 85, 248, 85) +
    `<rect x="250" y="36" width="104" height="104" rx="10" fill="#fff" stroke="${C.blue}" stroke-width="2"/>` +
    text(302, 50, 'Kafka record', { size: 10.5, fill: C.blue }) +
    text(258, 70, 'topic: outbox.event.Order', { size: 8.5, anchor: 'start', weight: 500 }) +
    text(258, 88, 'key:   order-7', { size: 9.5, anchor: 'start', weight: 500 }) +
    text(258, 106, 'value: {…payload}', { size: 9.5, anchor: 'start', weight: 500 }) +
    text(258, 124, 'header id: e41', { size: 9.5, anchor: 'start', weight: 500 }) +
    mover(N(KEY.red), 'M 150 85 L 300 85', { dur: 2.6 }) +
    text(180, 168, 'deletes are ignored · updates warn (rows must not change)', { size: 10.5 }) +
    text(180, 188, 'the payload becomes the event; the row\'s plumbing does not', { size: 10.5, fill: C.soft, weight: 500 })),

  cleanup: () => svg(
    tag(90, 18, 'cleanup off', C.grey) +
    table(30, 30, 120, 'outbox', ['e1 ✓', 'e2 ✓', 'e3 ✓', 'e4 ✓', 'e5 …'], { color: C.red }) +
    text(90, 152, 'grows forever', { size: 11, fill: C.red }) +
    tag(270, 18, 'log-based: delete at once', C.green) +
    table(210, 30, 120, 'outbox', ['(empty)'], { color: C.green }) +
    during(table(210, 30, 120, 'outbox', ['e6 INSERT'], { color: C.green }), 0, 0.4, 3) +
    logRoll(214, 92, 3, 6, { colors: ['#ffd7d7', '#ffd7d7', '#ffd7d7'], slot: 36 }) +
    text(270, 134, 'the log still has it', { size: 10.5, fill: C.green }) +
    text(180, 182, 'polling relay: delete or archive rows once sent', { size: 11, fill: C.soft, weight: 500 })),

  slot: () => svg(
    db(10, 40, 70, 70, 'database') +
    logRoll(92, 60, 8, 700, { slot: 30 }) +
    during(`<rect x="96" y="60" width="244" height="28" rx="6" fill="${C.orange}" opacity="0.25"/>` + blink(tag(218, 108, 'kept for the slot: disk fills', C.red)), 0.3, 1, 5) +
    box(270, 132, 80, 44, { icon: '⏸', label: 'connector', fill: '#f1f3f6', color: C.soft }) +
    `<line x1="96" y1="44" x2="96" y2="96" stroke="${C.pink}" stroke-width="3"/>` + tag(110, 36, 'confirmed', C.pink) +
    text(130, 150, 'PG 13+: max_slot_wal_keep_size caps it', { size: 10.5 }) +
    text(130, 170, 'MySQL: binlogs expire anyway', { size: 10.5 }) +
    text(180, 194, '→ a connector that lost its place must snapshot again', { size: 10.5, fill: C.soft, weight: 500 })),

  inbox: () => svg(
    belt(10, 76, { n: 2, slot: 30, numbers: false, colors: [KEY.red] }) + text(40, 66, 'e41', { size: 9.5 }) +
    `<rect x="100" y="26" width="250" height="110" rx="14" fill="#f2fbf6" stroke="${C.green}" stroke-width="2.5" stroke-dasharray="7 4"/>` +
    text(225, 42, 'one transaction in the consumer\'s database', { size: 11, fill: C.green }) +
    table(112, 56, 110, 'processed_events', ['e41']) + table(234, 56, 104, 'shipments', ['order-7']) +
    arrow(74, 91, 108, 80) +
    during(tag(225, 120, '✓ COMMIT both', C.green), 0, 0.5, 6) +
    during(tag(225, 120, '💥 crash → both undone', C.red), 0.5, 1, 6) +
    text(180, 162, 'never "shipped but not recorded"', { size: 11.5 }) +
    text(180, 184, 'outside the database: pass the event id as an idempotency key', { size: 10.5, fill: C.soft, weight: 500 })),
};
