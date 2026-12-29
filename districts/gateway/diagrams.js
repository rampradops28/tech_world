// The animated diagram on each API Gateway lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

const SVC = { orders: '#ff7043', users: '#42a5f5', search: '#43a047' };
const V = (ch = '🧍', size = 20) => emoji(0, 0, ch, size);
/** A gate: two towers and an arch, centred on x. */
const gate = (x, y = 60, h = 90, label = 'gateway') =>
  `<rect x="${x - 26}" y="${y}" width="14" height="${h}" rx="3" fill="#d2c2a4" stroke="#9c8a6c" stroke-width="2"/>` +
  `<rect x="${x + 12}" y="${y}" width="14" height="${h}" rx="3" fill="#d2c2a4" stroke="#9c8a6c" stroke-width="2"/>` +
  `<path d="M ${x - 12} ${y + 22} Q ${x} ${y + 6} ${x + 12} ${y + 22}" fill="none" stroke="#9c8a6c" stroke-width="3"/>` +
  `<rect x="${x - 26}" y="${y - 6}" width="52" height="10" rx="3" fill="#3d7bd9"/>` +
  text(x, y + h + 12, label, { size: 11, fill: C.blue });
const house = (x, y, color, label, { down = false, w = 56, h = 34 } = {}) =>
  `<polygon points="${x},${y - 14} ${x + w / 2 + 4},${y + 2} ${x - w / 2 - 4},${y + 2}" fill="${down ? C.grey : color}"/>` +
  box(x - w / 2, y + 2, w, h, { label, fill: down ? '#eef0f3' : '#fff', stroke: down ? C.grey : color, r: 4 });

export const diagrams = {
  overview: () => svg(
    emoji(22, 70, '💻', 22) + emoji(22, 104, '📱', 22) + emoji(22, 138, '🌐', 22) +
    gate(110, 56, 96, 'API gateway') +
    house(268, 40, SVC.orders, 'orders') + house(268, 96, SVC.users, 'users') + house(268, 152, SVC.search, 'search') +
    arrow(40, 70, 82, 98) + arrow(40, 104, 82, 104) + arrow(40, 138, 82, 110) +
    arrow(138, 98, 236, 58, { color: SVC.orders }) + arrow(138, 104, 236, 114, { color: SVC.users }) + arrow(138, 110, 236, 168, { color: SVC.search }) +
    mover(V(), 'M 30 104 L 110 104 L 236 58', { dur: 3 }) +
    mover(V(), 'M 30 138 L 110 104 L 236 168', { dur: 3, begin: 1.5 }) +
    text(180, 196, 'clients know one address; services stay inside', { size: 11, fill: C.soft, weight: 500 })),

  reverseproxy: () => svg(
    text(90, 16, 'forward proxy', { size: 12, fill: C.purple }) + text(270, 16, 'reverse proxy', { size: 12, fill: C.teal }) +
    `<line x1="180" y1="10" x2="180" y2="190" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="4 4"/>` +
    emoji(24, 64, '🧑‍💻', 20) + emoji(24, 110, '🧑‍💻', 20) +
    box(58, 70, 50, 34, { label: 'proxy', stroke: C.purple }) +
    box(130, 40, 42, 26, { label: 'site A', r: 6 }) + box(130, 108, 42, 26, { label: 'site B', r: 6 }) +
    arrow(38, 66, 56, 82) + arrow(38, 108, 56, 92) + arrow(110, 82, 128, 54, { color: C.purple }) + arrow(110, 92, 128, 120, { color: C.purple }) +
    text(90, 160, 'works for the clients', { size: 10.5, fill: C.purple }) +
    emoji(204, 87, '🧑‍💻', 20) +
    box(224, 70, 54, 34, { label: 'gateway', stroke: C.teal }) +
    box(300, 32, 50, 26, { label: 'svc 1', r: 6 }) + box(300, 74, 50, 26, { label: 'svc 2', r: 6 }) + box(300, 116, 50, 26, { label: 'svc 3', r: 6 }) +
    arrow(216, 87, 222, 87) + arrow(280, 82, 298, 46, { color: C.teal }) + arrow(280, 87, 298, 87, { color: C.teal }) + arrow(280, 92, 298, 128, { color: C.teal }) +
    `<rect x="292" y="24" width="66" height="126" rx="10" fill="none" stroke="${C.teal}" stroke-dasharray="4 3"/>` +
    text(270, 160, 'works for the servers', { size: 10.5, fill: C.teal }) +
    text(180, 186, 'an API gateway is a reverse proxy with API features', { size: 11, fill: C.soft, weight: 500 })),

  routing: () => svg(
    tag(70, 30, 'GET /api/v1/orders/42', C.ink) +
    box(20, 70, 112, 70, { stroke: C.purple }) + text(76, 84, 'routes', { size: 11, fill: C.purple }) +
    text(76, 104, '/api/v1/orders/ →', { size: 10, weight: 600, fill: SVC.orders }) +
    text(76, 120, '/api/v1/users/ →', { size: 10, weight: 600, fill: SVC.users }) +
    house(290, 56, SVC.orders, 'orders') + house(290, 132, SVC.users, 'users') +
    arrow(134, 104, 256, 72, { color: SVC.orders }) + arrow(134, 120, 256, 150, { color: SVC.users, dash: true }) +
    mover(tag(0, 0, '/orders/42', SVC.orders), 'M 160 96 L 238 76', { dur: 2.6 }) +
    text(196, 70, 'strip /api/v1', { size: 10, fill: C.soft }) +
    blink(tag(76, 162, 'GET /api/v1/pets → 404 no route', C.red)) +
    text(180, 190, 'match the prefix · rewrite · forward', { size: 11, fill: C.soft, weight: 500 })),

  loadbalance: () => svg(
    gate(52, 60, 80) +
    house(250, 36, SVC.orders, '#1') + house(250, 92, SVC.orders, '#2') + house(250, 148, SVC.orders, '#3') +
    arrow(80, 100, 218, 52, { color: SVC.orders }) + arrow(80, 100, 218, 108, { color: SVC.orders }) + arrow(80, 100, 218, 164, { color: SVC.orders }) +
    mover(V('🧍', 16), 'M 80 100 L 210 52', { dur: 3 }) + mover(V('🧍', 16), 'M 80 100 L 210 108', { dur: 3, begin: 1 }) + mover(V('🧍', 16), 'M 80 100 L 210 164', { dur: 3, begin: 2 }) +
    tag(320, 52, '1st', C.teal) + tag(320, 108, '2nd', C.teal) + tag(320, 164, '3rd', C.teal) +
    text(150, 190, 'round robin: each in turn', { size: 11, fill: C.soft, weight: 500 })),

  health: () => svg(
    emoji(40, 70, '🗼', 34) + text(40, 102, 'checks', { size: 11 }) + text(40, 116, 'every 1.5 s', { size: 10, fill: C.soft, weight: 500 }) +
    house(180, 50, SVC.orders, '#1 ✓') + house(290, 50, SVC.orders, '#2 ✓') +
    house(235, 130, SVC.orders, '#3', { down: true }) + cross(235, 150, 12) +
    mover(emoji(0, 0, '💓', 14), 'M 60 70 L 160 58', { dur: 1.5 }) +
    mover(emoji(0, 0, '💓', 14), 'M 60 70 L 270 58', { dur: 1.5, begin: 0.3 }) +
    mover(emoji(0, 0, '❔', 14), 'M 60 76 L 212 140', { dur: 1.5, begin: 0.6 }) +
    during(tag(235, 184, '3 failed checks → out of the rotation', C.red), 0.4, 1, 4.5) +
    during(tag(235, 184, 'no answer… (1, 2)', C.orange), 0, 0.4, 4.5)),

  tls: () => svg(
    emoji(26, 96, '🧍', 24) + emoji(44, 84, '🔒', 16) +
    gate(150, 52, 96, 'holds the certificate') +
    house(300, 82, C.teal, 'service') +
    `<line x1="36" y1="110" x2="122" y2="110" stroke="${C.green}" stroke-width="4"/>` + text(80, 124, 'HTTPS', { size: 11, fill: C.green }) +
    `<line x1="178" y1="110" x2="268" y2="110" stroke="${C.orange}" stroke-width="4" stroke-dasharray="7 4"/>` + text(222, 124, 'HTTP inside', { size: 11, fill: C.orange }) +
    mover(emoji(0, 0, '🔒', 16), 'M 40 96 L 130 96', { dur: 2.4 }) +
    mover(emoji(0, 0, '✉️', 16), 'M 172 96 L 262 96', { dur: 2.4, begin: 1.2 }) +
    tag(222, 150, 'X-Forwarded-Proto: https', C.blue) +
    text(180, 188, 'decrypt at the edge · or re-encrypt (mTLS) inside', { size: 11, fill: C.soft, weight: 500 })),

  requestid: () => svg(
    gate(46, 60, 80) +
    emoji(118, 100, '🪪', 26) + text(118, 126, 'stamp', { size: 10.5 }) +
    house(230, 50, SVC.orders, 'orders') + house(320, 130, SVC.users, 'users') +
    arrow(76, 100, 104, 100) + arrow(134, 98, 198, 76, { color: C.purple }) + arrow(256, 80, 300, 128, { color: C.purple, dash: true }) +
    mover(tag(0, 0, 'X-Request-ID: a1f3', C.purple), 'M 150 92 L 220 76', { dur: 2.6 }) +
    mover(tag(0, 0, 'a1f3', C.purple), 'M 262 92 L 304 124', { dur: 2.6, begin: 1.3 }) +
    text(150, 166, 'every log line: …request_id=a1f3…', { size: 10.5, fill: C.ink, weight: 500 }) +
    text(180, 190, 'traceparent: 00-<32 hex trace>-<16 hex span>-01', { size: 10.5, fill: C.soft, weight: 500 })),

  authn: () => svg(
    emoji(24, 70, '🧍', 22) + tag(56, 52, '🎫 token', C.green) +
    emoji(24, 140, '🧍', 22) + tag(60, 124, 'no token', C.red) +
    box(116, 82, 70, 48, { icon: '🛂', label: 'gateway', stroke: C.purple }) +
    house(290, 68, SVC.users, 'users') +
    arrow(40, 74, 114, 98, { color: C.green }) + arrow(188, 100, 256, 86, { color: C.green }) +
    arrow(40, 138, 114, 118, { color: C.red }) + blink(tag(150, 156, '401 Unauthorized', C.red)) +
    tag(290, 130, 'role check → 403', C.orange) +
    text(180, 186, 'who are you? at the edge · may you? in the service', { size: 11, fill: C.soft, weight: 500 })),

  ratelimit: () => svg(
    `<path d="M 130 50 L 140 140 L 220 140 L 230 50 Z" fill="#cfd8e3" stroke="${C.soft}" stroke-width="2"/>` +
    [0, 1, 2, 3].map((i) => `<circle cx="${152 + i * 18}" cy="128" r="7" fill="${C.yellow}" stroke="#b88a00"/>`).join('') +
    `<circle cx="161" cy="114" r="7" fill="${C.yellow}" stroke="#b88a00"/>` +
    mover(`<circle r="7" fill="${C.yellow}" stroke="#b88a00"/>`, 'M 240 20 L 196 112', { dur: 1.5 }) +
    text(272, 30, '+2 / second', { size: 11, fill: C.green }) + text(180, 158, 'holds 10', { size: 11, fill: C.soft }) +
    emoji(40, 80, '🧍', 20) + emoji(60, 100, '🧍', 20) + emoji(40, 120, '🧍', 20) +
    arrow(76, 100, 126, 100, { color: C.soft }) +
    blink(tag(300, 96, '429 · Retry-After: 1', C.red)) +
    text(180, 188, 'a token per request · empty bucket = 429', { size: 11, fill: C.soft, weight: 500 })),

  cors: () => svg(
    box(10, 40, 92, 40, { label: 'shop page', sub: 'shop.example.com', r: 8 }) +
    box(10, 120, 92, 40, { label: 'other page', sub: 'evil.example', r: 8 }) +
    gate(208, 54, 96, 'api.example.com') +
    arrow(104, 60, 180, 86, { color: C.teal }) + arrow(104, 140, 180, 120, { color: C.red }) +
    mover(tag(0, 0, 'OPTIONS', C.teal), 'M 110 62 L 176 86', { dur: 2.4 }) +
    tag(300, 70, '204 + Allow-Origin ✓', C.green) + tag(300, 128, '204, no Allow-Origin', C.red) +
    text(300, 150, 'browser blocks the call', { size: 10, fill: C.red }) +
    text(180, 190, 'the browser asks first; the gateway answers for every service', { size: 10.5, fill: C.soft, weight: 500 })),

  limits: () => svg(
    gate(180, 50, 100, 'client_max_body_size 1m') +
    mover(emoji(0, 0, '✉️', 18), 'M 30 80 L 300 80', { dur: 3 }) +
    emoji(60, 140, '🧍', 22) + `<rect x="74" y="120" width="40" height="34" rx="3" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>` +
    text(94, 137, '5 MB', { size: 10.5 }) + arrow(118, 138, 150, 138, { color: C.red }) + cross(160, 138, 10) +
    blink(tag(270, 138, '413 Content Too Large', C.red)) +
    text(180, 190, 'too big? turned back before it reaches a service', { size: 11, fill: C.soft, weight: 500 })),

  versioning: () => svg(
    `<rect x="60" y="40" width="10" height="140" fill="#8a5a35"/>` +
    `<polygon points="70,50 200,50 214,64 200,78 70,78" fill="${SVC.orders}"/>` + text(136, 64, '/api/v1/orders/', { size: 11, fill: '#fff', weight: 700 }) +
    `<polygon points="70,96 200,96 214,110 200,124 70,124" fill="${C.grey}" stroke="${C.soft}" stroke-dasharray="4 3"/>` + text(136, 110, '/api/v2/orders/ ?', { size: 11, fill: '#fff', weight: 700 }) +
    house(290, 50, SVC.orders, 'orders v1') + house(290, 116, C.grey, 'v2 (later)', { down: true }) +
    arrow(216, 64, 258, 64, { color: SVC.orders }) +
    tag(136, 150, 'no v2 route yet → 404', C.red) +
    text(180, 190, 'one route per version; old clients keep working', { size: 11, fill: C.soft, weight: 500 })),

  timeout: () => svg(
    gate(46, 60, 80) +
    house(270, 80, SVC.orders, 'orders #1') + emoji(316, 70, '🐢', 22) +
    arrow(76, 100, 236, 100, { color: SVC.orders }) +
    `<rect x="90" y="140" width="200" height="12" rx="6" fill="${C.belt}" stroke="${C.beltDark}"/>` +
    `<rect x="90" y="140" width="0" height="12" rx="6" fill="${C.orange}"><animate attributeName="width" values="0;200;200" keyTimes="0;0.7;1" dur="4s" repeatCount="indefinite"/></rect>` +
    text(190, 132, 'waiting… timeout 2 s', { size: 11, fill: C.orange }) +
    during(tag(190, 170, '504 Gateway Timeout', C.red), 0.7, 1, 4) +
    text(180, 192, 'the gateway stops waiting and frees the connection', { size: 10.5, fill: C.soft, weight: 500 })),

  retry: () => svg(
    gate(40, 60, 80) +
    house(220, 46, SVC.orders, '#1', { down: true }) + cross(220, 66, 12) + house(220, 132, SVC.orders, '#2') +
    arrow(68, 96, 186, 64, { color: C.red }) + arrow(70, 104, 186, 146, { color: C.green, dash: true }) +
    mover(tag(0, 0, 'GET', C.teal), 'M 80 92 L 176 66 L 176 140', { dur: 3.4 }) +
    tag(310, 60, 'GET → retry ✓', C.green) + tag(310, 92, 'PUT → retry ✓', C.green) + tag(310, 124, 'POST → no ✗', C.red) +
    text(180, 190, 'retry only what is safe to do twice', { size: 11, fill: C.soft, weight: 500 })),

  breaker: () => svg(
    [['closed', C.green, 'requests flow'], ['open', C.red, '503 at once'], ['half-open', C.orange, '1 trial']].map(([t, col, s], i) => {
      const x = 14 + i * 118;
      return box(x, 40, 98, 86, { stroke: col, width: 3 }) + text(x + 49, 58, t, { size: 12, fill: col }) +
        `<circle cx="${x + 49}" cy="86" r="12" fill="${col}"/>` + text(x + 49, 112, s, { size: 10.5, weight: 500 });
    }).join('') +
    arrow(114, 70, 130, 70, { color: C.red }) + text(122, 30, '5 fails', { size: 10, fill: C.red }) +
    arrow(232, 70, 248, 70, { color: C.orange }) + text(240, 30, 'cool-down', { size: 10, fill: C.orange }) +
    `<path d="M 300 128 Q 200 172 64 128" fill="none" stroke="${C.green}" stroke-width="2"/>` + text(182, 160, 'trial OK → closed', { size: 10.5, fill: C.green }) +
    text(180, 190, 'fail fast while the service is broken, then test it', { size: 11, fill: C.soft, weight: 500 })),

  statuscodes: () => svg(
    [['502', 'Bad Gateway', 'door locked: refused / reset', C.red, '🚪'],
      ['503', 'Service Unavailable', 'no healthy house · breaker open', C.orange, '⛔'],
      ['504', 'Gateway Timeout', 'answered too slowly', C.purple, '⏱️']].map(([code, name, why, col, ic], i) => {
      const y = 18 + i * 54;
      return box(14, y, 332, 46, { stroke: col, width: 2.5 }) + emoji(40, y + 23, ic, 22) +
        text(92, y + 16, code, { size: 16, fill: col, weight: 800 }) + text(92, y + 33, name, { size: 10, fill: C.soft }) +
        text(236, y + 23, why, { size: 11, weight: 500 });
    }).join('') +
    text(180, 190, 'all three come from the gateway, not the service', { size: 11, fill: C.soft, weight: 500 })),

  leastconn: () => svg(
    gate(40, 60, 80) +
    house(230, 36, SVC.orders, '#1 🐢') + house(230, 92, SVC.orders, '#2') + house(230, 148, SVC.orders, '#3') +
    text(300, 52, '🧍🧍🧍🧍', { size: 13 }) + text(300, 108, '🧍', { size: 13 }) + text(300, 164, '🧍', { size: 13 }) +
    arrow(68, 100, 196, 108, { color: C.green }) + arrow(68, 100, 196, 52, { color: C.grey, dash: true }) +
    mover(V('🧍', 16), 'M 68 100 L 190 108', { dur: 2.4 }) +
    tag(120, 150, 'pick the fewest in flight', C.green) +
    text(180, 192, 'a slow instance gets fewer new requests', { size: 11, fill: C.soft, weight: 500 })),

  cache: () => svg(
    gate(110, 56, 96) +
    box(62, 160, 96, 30, { label: '🗄️ q=books · 10 s', r: 6, stroke: C.teal }) +
    house(290, 90, SVC.search, 'search') +
    emoji(24, 100, '🧍', 22) + arrow(40, 100, 84, 100) +
    during(arrow(138, 100, 254, 106, { color: SVC.search }) + tag(196, 84, 'MISS → ask', C.orange), 0, 0.45, 5) +
    during(tag(196, 84, 'HIT → answer at the gate', C.green) + arrow(84, 112, 40, 112, { color: C.green }), 0.5, 1, 5) +
    text(250, 170, 'GET + Cache-Control: public', { size: 10.5, fill: C.soft, weight: 500 })),

  mesh: () => svg(
    text(60, 16, 'north-south', { size: 11, fill: C.blue }) +
    emoji(60, 44, '🌐', 22) + arrow(60, 58, 60, 86, { color: C.blue }) +
    box(18, 88, 84, 34, { label: 'gateway', stroke: C.blue }) +
    arrow(102, 105, 150, 105, { color: C.blue }) +
    `<rect x="150" y="30" width="200" height="150" rx="14" fill="#f6f8fb" stroke="${C.teal}" stroke-dasharray="6 4"/>` + text(250, 44, 'east-west (mesh)', { size: 11, fill: C.teal }) +
    [[190, 80, 'A'], [300, 80, 'B'], [245, 145, 'C']].map(([x, y, n]) => box(x - 28, y - 16, 44, 32, { label: n, r: 6 }) + box(x + 18, y - 10, 18, 20, { r: 4, fill: C.teal, stroke: C.teal })).join('') +
    arrow(208, 80, 270, 80, { color: C.teal }) + arrow(316, 94, 270, 136, { color: C.teal }) +
    mover(`<circle r="5" fill="${C.teal}"/>`, 'M 210 80 L 270 80', { dur: 1.8 }) +
    text(250, 172, 'a small proxy beside each service', { size: 10, fill: C.soft, weight: 500 })),
};
