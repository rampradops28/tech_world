// The animated diagram on each PostgreSQL lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

const T = { acme: '#e53935', birch: '#1e88e5', cedar: '#43a047' };
const GHOST = '#b8c2d0';

/** A drawer (row): a coloured front with a label. */
const drawer = (x, y, color, label = '', { w = 46, h = 24, faded = false } = {}) =>
  `<g opacity="${faded ? 0.4 : 1}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${color}" stroke="#24324a" stroke-width="1.2"/>` +
  `<rect x="${x + w / 2 - 8}" y="${y + h - 7}" width="16" height="3" rx="1.5" fill="#fff" opacity="0.8"/></g>` +
  (label ? text(x + w / 2, y + h / 2 - 2, label, { size: 10, fill: '#fff', weight: 700 }) : '');

/** A small table grid: header and rows of cells. */
function grid(x, y, cols, rows, { cw = 64, rh = 20, colors = [] } = {}) {
  let s = '';
  cols.forEach((c, i) => {
    s += `<rect x="${x + i * cw}" y="${y}" width="${cw}" height="${rh}" fill="#24324a"/>` + text(x + i * cw + cw / 2, y + rh / 2, c, { size: 10.5, fill: '#fff' });
  });
  rows.forEach((r, j) => r.forEach((v, i) => {
    const fill = colors[j] && i === 0 ? colors[j] : (j % 2 ? '#f4f7fb' : '#ffffff');
    s += `<rect x="${x + i * cw}" y="${y + (j + 1) * rh}" width="${cw}" height="${rh}" fill="${fill}" stroke="${C.line}" stroke-width="1"/>` +
      text(x + i * cw + cw / 2, y + (j + 1.5) * rh, v, { size: 10.5, fill: colors[j] && i === 0 ? '#fff' : C.ink, weight: 600 });
  }));
  return s;
}

/** A clerk: a little round person in a tenant colour. */
const clerk = (x, y, color, label = '') =>
  `<circle cx="${x}" cy="${y - 10}" r="7" fill="#f1c27d"/><rect x="${x - 8}" y="${y - 2}" width="16" height="18" rx="5" fill="${color}"/>` +
  (label ? text(x, y + 26, label, { size: 9.5, fill: C.soft }) : '');

const ROWS8 = ['acme', 'birch', 'cedar', 'acme', 'birch', 'acme', 'cedar', 'birch'];

export const diagrams = {
  overview: () => svg(
    box(10, 30, 70, 110, { icon: '👥', label: 'clients' }) +
    `<rect x="110" y="20" width="240" height="150" rx="14" fill="#fbf7ee" stroke="${C.yellow}" stroke-width="2.5"/>` +
    text(230, 36, 'database "bank"', { size: 12, fill: '#a07a10' }) +
    text(230, 56, 'table accounts', { size: 11, fill: C.soft }) +
    ROWS8.map((t, i) => drawer(126 + (i % 4) * 54, 66 + Math.floor(i / 4) * 32, T[t], `#${i + 1}`)).join('') +
    tag(230, 150, 'BEGIN … COMMIT: all or nothing', C.purple) +
    arrow(82, 85, 108, 85) +
    mover(`<rect x="-14" y="-7" width="28" height="14" rx="3" fill="${C.blue}"/>` + text(0, 0.5, 'SQL', { size: 8.5, fill: '#fff' }), 'M 80 100 L 140 100', { dur: 2.4 }) +
    text(180, 190, 'tables of rows · asked in SQL · changed in transactions', { size: 11, fill: C.soft, weight: 500 })),

  table: () => svg(
    text(180, 18, 'table accounts', { size: 12.5, fill: C.ink }) +
    grid(20, 30, ['id', 'tenant_id', 'owner', 'balance'], [['1', 'acme', 'Ada', '120'], ['2', 'birch', 'Ben', '80'], ['3', 'cedar', 'Cleo', '250'], ['4', 'acme', 'Dev', '40']], { cw: 68 }) +
    `<rect x="20" y="70" width="272" height="20" fill="none" stroke="${C.pink}" stroke-width="2.5"/>` +
    text(298, 80, '← a row', { size: 10.5, fill: C.pink, anchor: 'start' }) +
    `<rect x="156" y="30" width="68" height="100" fill="none" stroke="${C.teal}" stroke-width="2.5"/>` +
    text(190, 146, '↑ a column (text)', { size: 10.5, fill: C.teal }) +
    text(180, 176, 'columns are fixed and typed; rows have no built-in order', { size: 11, fill: C.soft, weight: 500 })),

  pkey: () => svg(
    ROWS8.map((t, i) => drawer(20 + (i % 4) * 58, 30 + Math.floor(i / 4) * 40, T[t], `#${i + 1}`, { w: 50, h: 28 })).join('') +
    `<rect x="${20 + 3 * 58 - 3}" y="67" width="56" height="34" rx="6" fill="none" stroke="${C.yellow}" stroke-width="3"/>` +
    box(266, 40, 86, 52, { label: 'WHERE', sub: 'id = 8', stroke: C.purple }) +
    arrow(264, 70, 250, 80, { color: C.purple }) +
    mover(clerk(0, 0, T.birch), 'M 300 140 L 219 140 L 219 112', { dur: 2.6 }) +
    tag(110, 160, 'unique · never NULL', C.blue) + tag(268, 160, 'index: accounts_pkey', C.teal) +
    text(180, 190, 'the key leads straight to one row', { size: 11, fill: C.soft, weight: 500 })),

  sql: () => svg(
    [['SELECT', 'read', C.blue, '👀'], ['INSERT', 'add', C.green, '➕'], ['UPDATE', 'change', C.orange, '✏️'], ['DELETE', 'remove', C.red, '🗑️']].map(([k, v, col, ic], i) => {
      const x = 8 + i * 88;
      return box(x, 24, 80, 92, { stroke: col, width: 3 }) + emoji(x + 40, 50, ic, 22) + text(x + 40, 80, k, { size: 12, fill: col }) + text(x + 40, 98, v, { size: 10.5, fill: C.soft, weight: 500 });
    }).join('') +
    tag(180, 140, 'WHERE id = 11   ← picks the rows', C.purple) +
    blink(text(180, 170, '⚠️ UPDATE or DELETE with no WHERE touches every row', { size: 11, fill: C.red })) +
    text(180, 192, 'one statement, many rows: SQL says what, not how', { size: 10.5, fill: C.soft, weight: 500 })),

  tenant: () => svg(
    ROWS8.map((t, i) => drawer(16 + (i % 4) * 54, 26 + Math.floor(i / 4) * 34, T[t], `#${i + 1}`)).join('') +
    clerk(270, 50, T.acme, 'app for acme') +
    box(240, 96, 112, 40, { label: "WHERE tenant_id", sub: "= 'acme'", stroke: T.acme }) +
    [0, 3, 5].map((i, k) => mover(`<rect x="-8" y="-6" width="16" height="12" rx="2" fill="${T.acme}"/>`, `M ${16 + (i % 4) * 54 + 23} ${26 + Math.floor(i / 4) * 34 + 12} L 270 60`, { dur: 2.4, begin: k * 0.8 })).join('') +
    tag(92, 112, 'acme', T.acme) + tag(140, 112, 'birch', T.birch) + tag(190, 112, 'cedar', T.cedar) +
    text(180, 160, 'one table, many tenants: every row carries a tenant_id', { size: 11.5 }) +
    text(180, 182, 'forget the WHERE and you see everyone\'s rows', { size: 11, fill: C.red, weight: 600 })),

  seqscan: () => svg(
    ROWS8.map((t, i) => drawer(14 + i * 42, 40, T[t], `#${i + 1}`, { w: 36 })).join('') +
    mover(clerk(0, 0, T.acme), 'M 32 100 L 330 100', { dur: 4, fade: false }) +
    mover(`<rect x="-19" y="-13" width="38" height="28" rx="4" fill="none" stroke="${C.yellow}" stroke-width="3"/>`, 'M 32 52 L 326 52', { dur: 4, fade: false }) +
    tag(110, 140, 'Seq Scan on accounts', C.orange) + tag(270, 140, 'Filter: owner = \'Ada\'', C.soft) +
    text(180, 172, 'no index: read every row, keep the ones that match', { size: 11.5 }) +
    text(180, 192, 'EXPLAIN shows the plan · EXPLAIN ANALYZE runs it', { size: 10.5, fill: C.soft, weight: 500 })),

  index: () => svg(
    box(140, 10, 80, 28, { label: 'D | N', stroke: C.blue, r: 6 }) +
    box(40, 58, 70, 28, { label: 'A – C', stroke: C.blue, r: 6 }) + box(145, 58, 70, 28, { label: 'D – M', stroke: C.blue, r: 6 }) +
    box(250, 58, 70, 28, { label: 'N – Z', stroke: C.blue, r: 6 }) +
    arrow(160, 40, 90, 56, { color: C.blue }) + arrow(180, 40, 180, 56, { color: C.soft }) + arrow(200, 40, 270, 56, { color: C.soft }) +
    ['Ada', 'Ben', 'Cleo'].map((n, i) => box(30 + i * 46, 104, 42, 24, { label: n, r: 5, stroke: C.teal })).join('') +
    arrow(80, 88, 52, 102, { color: C.teal }) +
    ROWS8.slice(0, 5).map((t, i) => drawer(110 + i * 50, 140, T[t], `#${i + 1}`, { w: 42 })).join('') +
    `<path d="M 51 128 L 51 152 L 104 152" fill="none" stroke="${C.pink}" stroke-width="2.2"/>` + arrow(96, 152, 108, 152, { color: C.pink }) +
    mover(`<circle r="6" fill="${C.pink}"/>`, 'M 175 24 L 75 72 L 51 116 L 51 152 L 110 152', { dur: 3 }) +
    tag(120, 186, 'Index Scan using accounts_owner_idx', C.teal) +
    text(296, 186, 'a few hops, not every row', { size: 10, fill: C.soft, weight: 500 })),

  transaction: () => svg(
    tag(46, 20, 'BEGIN', C.blue) +
    `<rect x="100" y="40" width="160" height="62" rx="10" fill="#eef2f7" stroke="${C.line}" stroke-width="2"/>` + text(180, 54, 'the tray', { size: 10.5, fill: C.soft }) +
    during(drawer(116, 66, T.acme, '#1 −10', { w: 60 }) + drawer(184, 66, T.acme, '#4 +10', { w: 60 }), 0, 0.5, 6) +
    during(mover(drawer(-30, -12, T.acme, '', { w: 60 }), 'M 146 78 L 90 150', { dur: 3, fade: false }) + mover(drawer(-30, -12, T.acme, '', { w: 60 }), 'M 214 78 L 270 150', { dur: 3, fade: false }), 0.5, 1, 6) +
    during(tag(180, 120, 'COMMIT: both filed together', C.green), 0.5, 1, 6) +
    drawer(60, 150, T.acme, '#1') + drawer(240, 150, T.acme, '#4') +
    text(180, 192, 'ROLLBACK instead: both are thrown away', { size: 11, fill: C.soft, weight: 500 })),

  acid: () => svg(
    [['A', 'atomic', 'all or nothing', C.blue], ['C', 'consistent', 'rules hold', C.teal], ['I', 'isolated', 'no half-done peeks', C.purple], ['D', 'durable', 'survives a crash', C.green]].map(([l, w, s, col], i) => {
      const x = 8 + i * 88;
      return box(x, 18, 80, 86, { stroke: col, width: 3 }) + text(x + 40, 42, l, { size: 24, fill: col, weight: 800 }) + text(x + 40, 72, w, { size: 11, fill: C.ink }) + text(x + 40, 90, s, { size: 9.5, fill: C.soft, weight: 500 });
    }).join('') +
    drawer(60, 128, T.acme, '+500 ✓', { w: 64 }) + drawer(140, 128, T.acme, '−500 ✗', { w: 64 }) +
    blink(tag(282, 140, 'ROLLBACK: both undone', C.red)) +
    text(180, 186, 'one failed step tips the whole tray away', { size: 11, fill: C.soft, weight: 500 })),

  mvcc: () => svg(
    drawer(40, 60, T.acme, 'v1: 100', { w: 80, h: 30 }) + text(80, 50, 'committed', { size: 10, fill: C.soft }) +
    `<rect x="220" y="54" width="110" height="42" rx="8" fill="#eef2f7" stroke="${C.line}" stroke-width="2" stroke-dasharray="5 4"/>` +
    drawer(235, 60, T.acme, 'v2: 90', { w: 80, h: 30, faded: true }) + text(275, 108, 'on the tray (not yet committed)', { size: 9.5, fill: C.soft }) +
    clerk(290, 30, T.acme, '') + text(318, 24, 'writer', { size: 10, fill: C.soft, anchor: 'start' }) +
    clerk(80, 150, T.acme, '') + text(104, 150, 'reader', { size: 10, fill: C.soft, anchor: 'start' }) +
    mover(`<circle r="5" fill="${C.green}"/>`, 'M 80 138 L 80 94', { dur: 1.6 }) +
    tag(236, 150, 'sees 100 · no waiting', C.green) +
    text(180, 188, 'every UPDATE writes a new version; readers see their snapshot', { size: 10.5, fill: C.soft, weight: 500 })),

  vacuum: () => svg(
    `<rect x="30" y="80" width="300" height="60" rx="6" fill="#5d6b7e"/>` +
    [0, 1, 2, 3, 4].map((i) => drawer(42 + i * 58, 92, i === 2 ? '#6b7280' : T[ROWS8[i]], i === 2 ? 'dead' : `#${i + 1}`)).join('') +
    during([0, 1, 3].map((i) => `<rect x="${50 + i * 58}" y="52" width="30" height="18" rx="3" fill="${GHOST}" opacity="0.7" stroke="${C.soft}" stroke-dasharray="3 2"/>` + `<rect x="${50 + i * 58}" y="32" width="30" height="18" rx="3" fill="${GHOST}" opacity="0.5" stroke="${C.soft}" stroke-dasharray="3 2"/>`).join(''), 0, 0.55, 5) +
    during(tag(180, 46, '🧹 VACUUM: space free to reuse', C.teal), 0.55, 1, 5) +
    text(250, 26, 'dead versions', { size: 10, fill: C.soft }) +
    text(180, 166, 'old versions from UPDATE, DELETE and rollbacks pile up', { size: 11 }) +
    text(180, 186, 'autovacuum cleans them in the background', { size: 10.5, fill: C.soft, weight: 500 })),

  isolation: () => svg(
    text(90, 16, 'READ COMMITTED', { size: 11.5, fill: C.blue }) + text(270, 16, 'REPEATABLE READ', { size: 11.5, fill: C.purple }) +
    `<line x1="180" y1="8" x2="180" y2="160" stroke="${C.line}" stroke-width="2" stroke-dasharray="4 4"/>` +
    [[90, C.blue], [270, C.purple]].map(([x, col]) => tag(x, 40, 'read → 100', col)).join('') +
    tag(180, 70, 'another tx: 100 → 150, COMMIT', C.orange) +
    tag(90, 100, 'read → 150', C.blue) + tag(270, 100, 'read → 100 (snapshot)', C.purple) +
    tag(90, 132, 'UPDATE ok', C.green) +
    blink(tag(270, 132, 'UPDATE fails', C.red)) +
    text(270, 152, 'serialization error → retry', { size: 10, fill: C.soft }) +
    text(180, 184, 'default: READ COMMITTED · each statement looks afresh', { size: 10.5, fill: C.soft, weight: 500 })),

  rls: () => svg(
    ROWS8.map((t, i) => drawer(14 + (i % 4) * 52, 30 + Math.floor(i / 4) * 34, T[t], `#${i + 1}`, { w: 44, faded: t !== 'acme' })).join('') +
    `<rect x="8" y="22" width="214" height="78" rx="8" fill="#7fd3ff" opacity="0.18" stroke="${C.yellow}" stroke-width="2.5"/>` +
    text(115, 114, '🛡️ policy: tenant_id = current_setting(…)', { size: 10, fill: '#a07a10' }) +
    clerk(290, 50, T.acme, "app.tenant_id='acme'") +
    box(240, 100, 112, 34, { label: 'SELECT *', sub: '(no WHERE)', stroke: C.purple }) +
    [0, 3, 5].map((i, k) => mover(`<rect x="-8" y="-6" width="16" height="12" rx="2" fill="${T.acme}"/>`, `M ${14 + (i % 4) * 52 + 22} ${30 + Math.floor(i / 4) * 34 + 12} L 290 60`, { dur: 2.4, begin: k * 0.8 })).join('') +
    text(180, 160, 'the database adds the filter itself', { size: 11.5 }) +
    text(180, 182, 'enabled with no policy = no rows for ordinary roles', { size: 10.5, fill: C.soft, weight: 500 })),

  rlsbypass: () => svg(
    `<rect x="150" y="20" width="12" height="120" fill="#7fd3ff" opacity="0.5" stroke="${C.yellow}" stroke-width="2"/>` + text(156, 154, '🛡️ RLS', { size: 10.5, fill: '#a07a10' }) +
    clerk(60, 40, T.acme, 'app role') + arrow(80, 40, 146, 40, { color: C.green }) + tag(250, 40, 'own rows only', C.green) +
    clerk(60, 96, C.yellow, 'table owner') +
    during(arrow(80, 96, 230, 96, { color: C.orange }) + tag(290, 96, 'all rows', C.orange), 0, 0.5, 6) +
    during(arrow(80, 96, 146, 96, { color: C.green }) + tag(256, 96, 'FORCE: own rows', C.green), 0.5, 1, 6) +
    text(180, 176, 'superusers and BYPASSRLS roles always skip RLS', { size: 11, fill: C.red, weight: 600 }) +
    text(180, 194, 'the owner skips it unless FORCE ROW LEVEL SECURITY', { size: 10.5, fill: C.soft, weight: 500 })),

  locks: () => svg(
    drawer(150, 70, T.acme, '#1', { w: 60, h: 30 }) +
    `<rect x="170" y="50" width="20" height="16" rx="3" fill="${C.yellow}"/><path d="M 174 50 a 6 6 0 0 1 12 0" fill="none" stroke="#9aa3ad" stroke-width="3"/>` +
    clerk(70, 90, T.acme, 'T1: UPDATE') + arrow(90, 86, 146, 86, { color: C.green }) +
    clerk(290, 90, T.acme, 'T2: UPDATE') + arrow(270, 86, 214, 86, { color: C.orange, dash: true }) +
    blink(tag(290, 50, '⏳ waits', C.orange)) +
    during(tag(70, 140, 'COMMIT → lock released', C.green), 0.5, 1, 5) +
    text(180, 172, 'writers wait for writers on the same row', { size: 11.5 }) +
    text(180, 192, 'plain SELECTs take no row locks', { size: 10.5, fill: C.soft, weight: 500 })),

  deadlock: () => svg(
    drawer(60, 30, T.acme, '#1 🔒T1', { w: 70, h: 28 }) + drawer(230, 30, T.acme, '#2 🔒T2', { w: 70, h: 28 }) +
    clerk(95, 110, C.yellow, 'T1') + clerk(265, 110, C.purple, 'T2') +
    arrow(110, 96, 236, 62, { color: C.red }) + arrow(250, 96, 124, 62, { color: C.red }) +
    text(180, 92, 'waits for', { size: 10, fill: C.red }) +
    during(cross(265, 104, 14) + tag(265, 150, 'cancelled: retry', C.red) + tag(95, 150, 'carries on', C.green), 0.5, 1, 6) +
    during(blink(tag(180, 150, '⏱ deadlock_timeout = 1 s', C.orange)), 0, 0.5, 6) +
    text(180, 186, 'lock rows in the same order (e.g. by id) to avoid it', { size: 10.5, fill: C.soft, weight: 500 })),

  pooling: () => svg(
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<circle cx="${20 + (i % 4) * 22}" cy="${50 + Math.floor(i / 4) * 40}" r="8" fill="#8f9aa8"/>`).join('') +
    text(53, 130, '8 clients', { size: 10.5, fill: C.soft }) +
    box(130, 40, 90, 70, { icon: '🚧', label: 'PgBouncer', sub: 'pool of 3', stroke: C.teal }) +
    [0, 1, 2].map((i) => clerk(270 + i * 30, 70, T[['acme', 'birch', 'cedar'][i]])).join('') +
    text(300, 108, '3 connections', { size: 10.5, fill: C.soft }) +
    arrow(104, 75, 128, 75) + arrow(222, 75, 254, 75, { color: C.teal }) +
    mover(`<circle r="6" fill="#8f9aa8"/>`, 'M 100 75 L 175 75 L 270 60', { dur: 2.2 }) +
    tag(180, 146, 'max_connections = 100 (default)', C.blue) +
    text(180, 176, 'past the cap: "sorry, too many clients already"', { size: 10.5, fill: C.red, weight: 600 }) +
    text(180, 194, 'transaction pooling: set the tenant with SET LOCAL', { size: 10.5, fill: C.soft, weight: 500 })),

  wal: () => svg(
    box(10, 40, 80, 50, { icon: '✏️', label: 'change' }) +
    `<rect x="120" y="30" width="120" height="70" rx="8" fill="#fff8e1" stroke="${C.yellow}" stroke-width="2.5"/>` + text(180, 44, '📒 WAL (append-only)', { size: 10.5, fill: '#a07a10' }) +
    [0, 1, 2, 3].map((i) => `<rect x="${130 + i * 26}" y="56" width="20" height="30" rx="2" fill="#fff3c4" stroke="#e0b84d"/>`).join('') +
    arrow(92, 65, 118, 65) + mover(`<rect x="-10" y="-14" width="20" height="28" rx="2" fill="#ffd24d"/>`, 'M 100 65 L 222 71', { dur: 2.4 }) +
    box(270, 20, 80, 36, { label: 'disk ✓', sub: 'then COMMIT', stroke: C.green }) + arrow(242, 50, 268, 40, { color: C.green }) +
    box(270, 76, 80, 36, { label: 'replica', stroke: C.blue }) + arrow(242, 80, 268, 92, { color: C.blue, dash: true }) +
    tag(180, 130, 'crash → replay the WAL', C.orange) +
    text(180, 160, 'log first, table files later', { size: 11.5 }) +
    text(180, 182, 'the same log feeds replicas and point-in-time recovery', { size: 10.5, fill: C.soft, weight: 500 })),

  replica: () => svg(
    box(10, 30, 120, 90, { label: '', stroke: C.ink, width: 2.5 }) + text(70, 46, 'primary', { size: 11.5 }) +
    drawer(40, 64, T.acme, '#1 = 150', { w: 60, h: 28 }) +
    box(230, 30, 120, 90, { label: '', stroke: C.blue, width: 2.5 }) + text(290, 46, 'replica (read-only)', { size: 11 }) +
    drawer(260, 64, T.acme, '#1 = 100', { w: 60, h: 28 }) +
    `<path d="M 130 76 L 230 76" stroke="${C.line}" stroke-width="6"/>` +
    mover(`<rect x="-8" y="-6" width="16" height="12" rx="2" fill="#ffd24d"/>`, 'M 132 76 L 228 76', { dur: 4 }) +
    blink(tag(290, 136, 'stale read: still 100', C.orange)) + tag(70, 136, 'write: 150', C.green) +
    text(180, 166, 'asynchronous by default: the replica may lag', { size: 11.5 }) +
    text(180, 186, 'synchronous replication waits for it, at a cost', { size: 10.5, fill: C.soft, weight: 500 })),

  backup: () => svg(
    `<line x1="20" y1="80" x2="340" y2="80" stroke="${C.ink}" stroke-width="2.5"/>` +
    tag(50, 56, '📸 base backup', C.blue) + `<line x1="50" y1="66" x2="50" y2="80" stroke="${C.blue}" stroke-width="2"/>` +
    [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${80 + i * 30}" y="72" width="22" height="16" rx="2" fill="#fff3c4" stroke="#e0b84d"/>`).join('') +
    text(170, 104, 'archived WAL', { size: 10, fill: '#a07a10' }) +
    tag(300, 56, '💥 bad DELETE', C.red) + `<line x1="300" y1="66" x2="300" y2="80" stroke="${C.red}" stroke-width="2"/>` +
    `<line x1="288" y1="88" x2="288" y2="124" stroke="${C.green}" stroke-width="2.5" stroke-dasharray="4 3"/>` +
    tag(272, 136, 'recovery_target_time', C.green) +
    mover(`<circle r="6" fill="${C.green}"/>`, 'M 50 112 L 286 112', { dur: 3 }) +
    text(160, 124, 'restore, then replay', { size: 10, fill: C.green }) +
    text(180, 170, 'restore the base backup, replay WAL up to just before the mistake', { size: 10.5 }) +
    text(180, 190, 'pg_dump alone can only take you back to when it ran', { size: 10.5, fill: C.soft, weight: 500 })),
};
