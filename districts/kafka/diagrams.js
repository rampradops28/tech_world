// The animated diagram on each Kafka lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, parcel, belt, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const P = (color) => parcel(0, 0, color);
const KEY = { red: '#e53935', blue: '#1e88e5', green: '#43a047', yellow: '#fdd835' };

export const diagrams = {
  overview: () => svg(
    box(8, 70, 64, 58, { icon: '🏭', label: 'Producers' }) +
    `<rect x="98" y="26" width="172" height="150" rx="14" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(184, 40, 'topic "orders"', { size: 12, fill: C.blue }) +
    belt(120, 54, { n: 5, colors: [KEY.red, KEY.blue], label: 'P0', numbers: false }) +
    belt(120, 94, { n: 4, colors: [KEY.green], label: 'P1', numbers: false }) +
    belt(120, 134, { n: 5, colors: [KEY.blue, KEY.yellow], label: 'P2', numbers: false }) +
    box(294, 70, 60, 58, { icon: '🚚', label: 'Consumers' }) +
    arrow(74, 99, 96, 99) + arrow(272, 99, 292, 99) +
    mover(P(KEY.red), 'M 74 99 L 200 69', { dur: 2.6 }) +
    mover(P(KEY.green), 'M 228 109 L 320 99', { dur: 2.6, begin: 1.3 }) +
    text(180, 192, 'written once · kept · read by many, each at its own pace', { size: 11, fill: C.soft, weight: 500 })),

  producer: () => svg(
    box(8, 72, 72, 58, { icon: '🏭', label: 'Producer' }) +
    box(104, 78, 104, 46, { label: 'partitioner', sub: 'hash(key) % 3', stroke: C.purple }) +
    belt(240, 32, { n: 3, label: 'P0', numbers: false, colors: [KEY.blue] }) +
    belt(240, 86, { n: 3, label: 'P1', numbers: false, colors: [KEY.red] }) +
    belt(240, 140, { n: 3, label: 'P2', numbers: false, colors: [KEY.green] }) +
    arrow(80, 101, 102, 101) +
    arrow(208, 92, 226, 50, { dash: true }) + arrow(208, 101, 226, 101, { color: KEY.red }) + arrow(208, 110, 226, 152, { dash: true }) +
    mover(P(KEY.red), 'M 80 101 L 156 101 L 320 101', { dur: 3 }) +
    tag(44, 150, 'key: customer-1', KEY.red) +
    text(180, 188, 'the key decides the partition; no key = spread out', { size: 11, fill: C.soft, weight: 500 })),

  message: () => svg(
    `<rect x="128" y="52" width="104" height="82" rx="8" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>` +
    `<rect x="172" y="52" width="16" height="82" fill="${KEY.red}"/>` +
    `<rect x="196" y="106" width="30" height="20" rx="2" fill="#f7f5ee"/>` +
    text(64, 52, 'key', { size: 12, fill: C.purple }) + text(64, 68, 'customer-1', { size: 11, fill: C.ink, weight: 500 }) +
    text(64, 106, 'value', { size: 12, fill: C.purple }) + text(64, 122, '{"item": "book"}', { size: 11, fill: C.ink, weight: 500 }) +
    text(298, 52, 'timestamp', { size: 12, fill: C.purple }) + text(298, 68, '10:42:07', { size: 11, fill: C.ink, weight: 500 }) +
    text(298, 106, 'headers', { size: 12, fill: C.purple }) + text(298, 122, 'source=web', { size: 11, fill: C.ink, weight: 500 }) +
    arrow(108, 60, 126, 66, { color: C.purple }) + arrow(108, 114, 126, 110, { color: C.purple }) +
    arrow(252, 60, 234, 66, { color: C.purple }) + arrow(252, 114, 234, 110, { color: C.purple }) +
    tag(180, 156, 'offset 15 · given by Kafka', C.blue) +
    text(180, 186, 'once written, a message never changes', { size: 11, fill: C.soft, weight: 500 })),

  topic: () => svg(
    `<path d="M 20 44 L 180 10 L 340 44 Z" fill="${C.blue}"/>` + text(180, 34, 'TOPIC · orders', { size: 13, fill: '#fff', weight: 700 }) +
    `<rect x="28" y="44" width="304" height="140" rx="6" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2"/>` +
    belt(74, 60, { n: 8, label: 'P0', numbers: false, colors: [KEY.red, KEY.blue] }) +
    belt(74, 100, { n: 6, label: 'P1', numbers: false, colors: [KEY.green] }) +
    belt(74, 140, { n: 7, label: 'P2', numbers: false, colors: [KEY.yellow, KEY.blue] }) +
    mover(P(KEY.green), 'M 340 70 L 254 115', { dur: 2.4 })),

  partition: () => svg(
    belt(20, 70, { n: 11, filled: 8, colors: [KEY.red, KEY.blue, KEY.green, KEY.yellow] }) +
    mover(P(KEY.blue), 'M 262 18 L 262 85', { dur: 2.2 }) +
    tag(312, 30, 'append', C.green) +
    arrow(70, 124, 30, 124, { color: C.soft }) + text(76, 124, 'oldest', { size: 11, anchor: 'start', fill: C.soft }) +
    arrow(290, 124, 330, 124, { color: C.soft }) + text(284, 124, 'newest', { size: 11, anchor: 'end', fill: C.soft }) +
    text(180, 160, 'order is kept inside one partition', { size: 12.5 }) +
    text(180, 180, '…but not across partitions', { size: 11, fill: C.soft, weight: 500 })),

  offset: () => svg(
    belt(20, 82, { n: 11, colors: [KEY.red, KEY.blue, KEY.green] }) +
    mover(`<polygon points="-7,-8 7,-8 0,2" fill="${C.pink}"/>` + text(0, -18, 'offset', { size: 10.5, fill: C.pink }), `M ${belt.slot(20, 0)} 74 L ${belt.slot(20, 10)} 74`, { dur: 5 }) +
    text(180, 146, 'each message gets the next number: 0, 1, 2…', { size: 12.5 }) +
    text(180, 168, 'numbers only go up; never reused', { size: 11, fill: C.soft, weight: 500 }) +
    tag(180, 190, 'orders / partition 1 / offset 6 = one exact message', C.blue)),

  consumer: () => svg(
    belt(26, 42, { n: 6, label: 'P0', numbers: false, colors: [KEY.red, KEY.blue] }) +
    belt(26, 104, { n: 6, label: 'P1', numbers: false, colors: [KEY.green] }) +
    box(272, 66, 76, 62, { icon: '🚚', label: 'Consumer' }) +
    arrow(204, 57, 268, 88, { color: C.teal }) + arrow(204, 119, 268, 108, { color: C.teal }) +
    mover(P(KEY.red), 'M 186 57 L 300 92', { dur: 2.4 }) +
    mover(P(KEY.green), 'M 186 119 L 300 100', { dur: 2.4, begin: 1.2 }) +
    tag(80, 172, '1 poll', C.blue) + arrow(108, 172, 136, 172) + tag(180, 172, '2 process', C.teal) + arrow(220, 172, 246, 172) + tag(286, 172, '3 commit', C.pink)),

  key: () => svg(
    tag(52, 46, 'customer-1', KEY.red) + tag(52, 100, 'customer-2', KEY.blue) + tag(52, 154, 'customer-3', KEY.green) +
    box(110, 78, 100, 44, { label: 'hash(key) % 3', stroke: C.purple }) +
    belt(250, 32, { n: 3, label: 'P0', numbers: false, colors: [KEY.blue] }) +
    belt(250, 86, { n: 3, label: 'P1', numbers: false, colors: [KEY.red] }) +
    belt(250, 140, { n: 3, label: 'P2', numbers: false, colors: [KEY.green] }) +
    mover(P(KEY.red), 'M 90 46 L 160 100 L 270 101', { dur: 3 }) +
    mover(P(KEY.blue), 'M 90 100 L 160 100 L 270 47', { dur: 3, begin: 1 }) +
    mover(P(KEY.green), 'M 90 154 L 160 100 L 270 155', { dur: 3, begin: 2 }) +
    text(180, 190, 'same key → same partition → kept in order', { size: 12, fill: C.purple })),

  group: () => svg(
    belt(34, 50, { n: 3, slot: 24, label: 'P0', numbers: false, colors: [KEY.red] }) +
    belt(34, 128, { n: 3, slot: 24, label: 'P1', numbers: false, colors: [KEY.blue] }) +
    `<rect x="160" y="12" width="192" height="92" rx="12" fill="#effbf9" stroke="${C.teal}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(256, 26, 'group "shipping"', { size: 11.5, fill: C.teal }) +
    box(170, 38, 54, 56, { icon: '🚚', label: 'C1' }) + box(230, 38, 54, 56, { icon: '🚚', label: 'C2' }) +
    box(290, 38, 54, 56, { icon: '💤', label: 'C3 idle', fill: '#f1f3f6', color: C.soft }) +
    `<rect x="160" y="116" width="192" height="72" rx="12" fill="#fff2f7" stroke="${C.pink}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(256, 130, 'group "analytics"', { size: 11.5, fill: C.pink }) +
    box(226, 140, 60, 42, { label: '🚚 A1' }) +
    arrow(116, 62, 168, 62, { color: C.teal }) + arrow(116, 140, 232, 90, { color: C.teal }) +
    arrow(116, 66, 224, 156, { color: C.pink, dash: true }) + arrow(116, 144, 224, 166, { color: C.pink, dash: true })),

  commit: () => svg(
    belt(20, 82, { n: 11, colors: [KEY.red, KEY.blue, KEY.green] }) +
    `<rect x="24" y="84" width="${5 * 28}" height="26" fill="#ffffff" opacity="0.6"/>` +
    `<line x1="164" y1="52" x2="164" y2="116" stroke="${C.ink}" stroke-width="2.5"/><polygon points="164,52 192,60 164,68" fill="${C.pink}"/>` +
    tag(164, 36, 'committed offset = 5', C.pink) +
    text(94, 132, '✓ already read', { size: 11.5, fill: C.green }) + text(250, 132, 'still to read →', { size: 11.5, fill: C.soft }) +
    text(180, 166, 'saved per group, per partition (in __consumer_offsets)', { size: 11.5 }) +
    text(180, 186, 'after a restart the group carries on from its flag', { size: 11, fill: C.soft, weight: 500 })),

  lag: () => svg(
    belt(20, 82, { n: 11, colors: [KEY.red, KEY.blue, KEY.green] }) +
    `<line x1="192" y1="52" x2="192" y2="116" stroke="${C.ink}" stroke-width="2.5"/><polygon points="192,52 220,60 192,68" fill="${C.pink}"/>` +
    tag(150, 36, 'committed = 6', C.pink) + tag(318, 52, 'log end = 11', C.blue) + arrow(332, 62, 332, 78, { color: C.blue }) +
    bracket(192, 332, 124, 'lag = 11 − 6 = 5 waiting') +
    text(180, 186, 'growing lag = consumers slower than producers', { size: 11.5, fill: C.soft, weight: 500 })),

  rebalance: () => svg(
    `<rect x="8" y="36" width="134" height="118" rx="12" fill="#f6f8fb" stroke="${C.line}" stroke-width="2"/>` + text(75, 50, 'before', { size: 11, fill: C.soft }) +
    box(24, 62, 102, 40, { label: '🚚 C1' }) + tag(44, 124, 'P0', C.blue) + tag(75, 124, 'P1', C.blue) + tag(106, 124, 'P2', C.blue) +
    arrow(146, 95, 208, 95) + blink(tag(177, 74, '⏸ pause', C.orange)) +
    `<rect x="214" y="36" width="138" height="118" rx="12" fill="#f6f8fb" stroke="${C.line}" stroke-width="2"/>` + text(283, 50, 'after', { size: 11, fill: C.soft }) +
    box(222, 62, 58, 40, { label: '🚚 C1' }) + box(286, 62, 58, 40, { label: '🚚 C2' }) +
    tag(238, 124, 'P0', C.blue) + tag(266, 124, 'P1', C.blue) + tag(315, 124, 'P2', C.blue) + tag(315, 144, 'joined', C.green) +
    text(180, 182, 'a consumer joins or leaves → partitions are shared out again', { size: 11, fill: C.soft, weight: 500 })),

  retention: () => svg(
    emoji(36, 100, '🗑️', 34) +
    belt(70, 82, { n: 9, first: 14, colors: [KEY.red, KEY.blue, KEY.green, KEY.yellow] }) +
    mover(P(KEY.red), `M ${belt.slot(70, 0)} 97 L 56 96 L 38 118`, { dur: 2.6 }) +
    mover(P(KEY.blue), 'M 340 36 L 318 97', { dur: 2.6, begin: 1.3 }) +
    text(110, 140, 'oldest dropped, read or not', { size: 11.5, fill: C.red }) +
    tag(180, 172, 'retention.ms = 7 days   (here: the last 12)', C.blue)),

  broker: () => svg(
    [0, 1, 2].map((b) => {
      const x = 18 + b * 112, col = [C.teal, C.orange, C.purple][b];
      const chips = [[`P${b} 👑`, col], [`P${(b + 2) % 3}`, C.grey]];
      return box(x, 30, 100, 128, { stroke: col, width: 3 }) + emoji(x + 50, 56, '🗼', 26) + text(x + 50, 82, `Broker ${b + 1}`, { size: 12 }) +
        chips.map(([t, c], i) => tag(x + 50, 108 + i * 24, t, c)).join('');
    }).join('') +
    text(180, 182, 'bootstrap.servers = broker1, broker2, broker3', { size: 11, fill: C.soft, weight: 500 })),

  replication: () => svg(
    emoji(84, 22, '🏭', 22) + arrow(84, 36, 84, 54, { color: C.soft }) +
    box(24, 58, 120, 92, { stroke: C.teal, width: 3 }) + text(84, 76, 'Broker 1', { size: 12 }) + tag(84, 110, 'P0 👑 leader', C.teal) +
    box(216, 58, 120, 92, { stroke: C.orange, width: 3 }) + text(276, 76, 'Broker 2', { size: 12 }) + tag(276, 110, 'P0 follower', C.grey) +
    arrow(146, 104, 212, 104, { color: C.teal }) + mover(parcel(0, 0, KEY.red, { w: 18, h: 14 }), 'M 150 94 L 208 94', { dur: 1.6 }) +
    text(180, 76, 'copies', { size: 10.5, fill: C.soft }) +
    text(180, 178, 'followers copy the leader; up-to-date ones are "in sync" (ISR)', { size: 11, fill: C.soft, weight: 500 })),

  failover: () => svg(
    box(24, 46, 120, 100, { stroke: C.teal, width: 3 }) + text(84, 64, 'Broker 1', { size: 12 }) +
    box(216, 46, 120, 100, { stroke: C.orange, width: 3 }) + text(276, 64, 'Broker 2', { size: 12 }) +
    during(tag(84, 100, 'P0 👑 leader', C.teal) + tag(276, 100, 'P0 follower', C.grey), 0, 0.42, 6) +
    during(cross(84, 96, 26) + tag(84, 128, 'down', C.red) + tag(276, 100, 'P0 👑 leader', C.green) + tag(276, 126, 'took over', C.green), 0.42, 1, 6) +
    during(arrow(146, 96, 212, 96, { color: C.green }) + text(180, 84, '👑', { size: 16 }), 0.42, 0.62, 6) +
    text(180, 176, 'an in-sync follower becomes leader: reading and writing carry on', { size: 11, fill: C.soft, weight: 500 })),

  scale: () => svg(
    [0, 1, 2, 3].map((i) => belt(30, 18 + i * 40, { n: 3, slot: 22, h: 26, label: `P${i}`, numbers: false, colors: [[KEY.red, KEY.blue, KEY.green, KEY.yellow][i]] })).join('') +
    [0, 1, 2, 3, 4].map((i) => box(232, 12 + i * 34, 110, 28, i < 4 ? { label: `🚚 C${i + 1}`, r: 8 } : { label: '💤 C5 idle', r: 8, fill: '#f1f3f6', color: C.soft })).join('') +
    [0, 1, 2, 3].map((i) => arrow(108, 31 + i * 40, 230, 26 + i * 34, { color: C.teal })).join('') +
    text(180, 196, 'partitions = the most consumers that can work at once', { size: 11.5, fill: C.purple }), 210),

  acks: () => svg(
    tag(46, 16, 'acks=1', C.orange) +
    emoji(30, 50, '🏭', 22) + box(84, 30, 92, 40, { label: 'Leader', stroke: C.teal }) + box(240, 30, 96, 40, { label: 'Follower', stroke: C.grey }) +
    arrow(46, 50, 82, 50) + arrow(178, 50, 238, 50, { dash: true }) +
    mover(tag(0, 0, '✓ ack', C.green), 'M 130 82 L 30 82', { dur: 2.2 }) +
    text(180, 96, 'fast, but a crash right now can lose the newest message', { size: 10.5, fill: C.red, weight: 500 }) +
    tag(50, 124, 'acks=all', C.teal) +
    emoji(30, 158, '🏭', 22) + box(84, 138, 92, 40, { label: 'Leader', stroke: C.teal }) + box(240, 138, 96, 40, { label: 'Follower', stroke: C.teal }) +
    arrow(46, 158, 82, 158) + arrow(178, 158, 238, 158, { color: C.teal }) +
    mover(tag(0, 0, '✓ ack', C.green), 'M 288 190 L 130 190 L 30 190', { dur: 2.6 }) +
    text(180, 208, 'safe: on every in-sync copy before the ✓', { size: 10.5, fill: C.green, weight: 500 }), 218),

  minisr: () => svg(
    tag(180, 16, 'acks=all  +  min.insync.replicas=2', C.purple) +
    emoji(30, 82, '🏭', 24) + box(90, 58, 100, 48, { label: 'Leader', sub: 'in sync ✓', stroke: C.teal }) +
    box(246, 58, 100, 48, { label: 'Follower', sub: 'down', stroke: C.grey, fill: '#f1f3f6' }) + cross(296, 82, 18) +
    arrow(50, 82, 88, 82, { color: C.red }) +
    blink(tag(110, 132, '✋ NotEnoughReplicas', C.red)) +
    text(180, 166, 'only 1 copy in sync, the rule needs 2 → writes refused', { size: 11.5 }) +
    text(180, 186, 'so a message is never kept on just one broker', { size: 11, fill: C.soft, weight: 500 })),

  delivery: () => svg(
    [['at-most-once', '📭', 'commit, then process', 'may lose', C.red],
      ['at-least-once', '📬', 'process, then commit', 'may repeat', C.orange],
      ['exactly-once', '🎯', 'idempotence +', 'transactions', C.green]].map(([t, ic, a, b, col], i) => {
      const x = 8 + i * 118;
      return box(x, 22, 108, 150, { stroke: col, width: 3 }) + text(x + 54, 40, t, { size: 12, fill: col }) + emoji(x + 54, 76, ic, 30) +
        text(x + 54, 112, a, { size: 10.5, weight: 500 }) + text(x + 54, 130, b, { size: 10.5, weight: i === 2 ? 500 : 700, fill: i === 2 ? C.ink : col });
    }).join('') +
    text(180, 190, 'most systems pick at-least-once and make handlers safe to repeat', { size: 10.5, fill: C.soft, weight: 500 })),
};
