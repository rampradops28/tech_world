// The animated diagram on each REST vs gRPC lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

// an envelope (a REST message) centred on (0, 0) unless placed, with an optional stamp colour
const env = (x = 0, y = 0, stamp = C.orange, w = 30, h = 20) =>
  `<g><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2" fill="#fffaf0" stroke="#c9b88f" stroke-width="1.4"/>` +
  `<path d="M ${x - w / 2} ${y - h / 2} L ${x} ${y + 2} L ${x + w / 2} ${y - h / 2}" fill="none" stroke="#c9b88f" stroke-width="1.4"/>` +
  `<rect x="${x + w / 2 - 9}" y="${y - h / 2 + 2}" width="7" height="7" fill="${stamp}"/></g>`;
// a phone-call pulse (a gRPC message)
const bead = (color = C.teal, r = 6) => `<circle r="${r}" fill="${color}" stroke="#fff" stroke-width="1.5"/>`;
const house = (x, y, label, icon = '🏠') => box(x, y, 64, 56, { icon, label });
const code = (x, y, lines, { size = 10.5, fill = C.ink, lh = 14 } = {}) =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * lh}" font-size="${size}" fill="${fill}" font-family="Consolas, monospace" dominant-baseline="middle" xml:space="preserve">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
const wire = (x1, x2, y) => `<path d="M ${x1} ${y} Q ${(x1 + x2) / 2} ${y + 10} ${x2} ${y}" fill="none" stroke="${C.ink}" stroke-width="2.5"/>`;

export const diagrams = {
  overview: () => svg(
    house(6, 70, 'Client') + box(290, 70, 64, 56, { icon: '🏢', label: 'Server' }) +
    `<rect x="74" y="122" width="212" height="22" rx="4" fill="#d9dee6"/>` + text(180, 158, 'REST · letters of JSON over HTTP', { size: 11, fill: C.orange }) +
    mover(env(0, 0, C.orange), 'M 80 133 L 280 133', { dur: 3.2 }) +
    mover(env(0, 0, C.green), 'M 280 133 L 80 133', { dur: 3.2, begin: 1.6 }) +
    wire(74, 286, 52) + text(180, 30, 'gRPC · binary calls over HTTP/2', { size: 11, fill: C.teal }) +
    mover(bead(C.teal), 'M 76 52 Q 180 72 284 52', { dur: 1.8 }) +
    mover(bead(C.purple), 'M 76 52 Q 180 72 284 52', { dur: 1.8, begin: 0.6 }) +
    mover(bead(C.pink), 'M 284 52 Q 180 72 76 52', { dur: 1.8, begin: 1.2 }) +
    text(180, 186, 'same question, two ways to ask it', { size: 11, fill: C.soft, weight: 500 })),

  resource: () => svg(
    box(14, 24, 150, 152, { stroke: C.blue, dash: true }) + text(89, 40, '/orders', { size: 13, fill: C.blue }) +
    [40, 41, 42, 43].map((n, i) => box(26, 54 + i * 29, 126, 24, { label: `/orders/${n}`, r: 6, stroke: n === 42 ? C.orange : C.line, width: n === 42 ? 3 : 2 })).join('') +
    tag(262, 50, 'GET  /orders', C.teal) + text(262, 70, 'the collection', { size: 10.5, fill: C.soft, weight: 500 }) +
    tag(262, 104, 'GET  /orders/42', C.orange) + text(262, 124, 'one resource', { size: 10.5, fill: C.soft, weight: 500 }) +
    tag(262, 158, '?status=PAID', C.purple) + text(262, 178, 'filter the collection', { size: 10.5, fill: C.soft, weight: 500 }) +
    arrow(204, 104, 156, 120, { color: C.orange })),

  methods: () => svg(
    [['GET', 'read · safe', C.teal, '👀'], ['POST', 'create · not idempotent', C.orange, '🆕'],
      ['PUT', 'replace · idempotent', C.blue, '📝'], ['DELETE', 'remove · idempotent', C.red, '🗑️']].map(([m, d, col, ic], i) => {
      const y = 14 + i * 44;
      return tag(46, y + 16, m, col) + emoji(98, y + 16, ic, 20) + text(118, y + 16, d, { size: 12, anchor: 'start' });
    }).join('') +
    during(tag(310, 60, 'orders: 8', C.grey) , 0, 0.33, 6) + during(tag(310, 60, 'orders: 9', C.orange), 0.33, 0.66, 6) + during(tag(310, 60, 'orders: 10', C.orange), 0.66, 1, 6) +
    text(310, 82, 'POST, POST…', { size: 10, fill: C.soft }) +
    tag(310, 142, 'qty: 3', C.blue) + text(310, 164, 'PUT, PUT… same', { size: 10, fill: C.soft })),

  status: () => svg(
    [['2xx', 'it worked', C.green, ['200 OK', '201 Created', '204 No Content']],
      ['4xx', 'your request', C.orange, ['400 · 401 · 403', '404 · 409 · 412', '429']],
      ['5xx', 'the server', C.red, ['500 Internal', '503 Unavailable', '']]].map(([k, d, col, ls], i) => {
      const x = 8 + i * 118;
      return box(x, 18, 108, 150, { stroke: col, width: 3 }) + tag(x + 54, 38, k, col) + text(x + 54, 60, d, { size: 11, fill: C.soft, weight: 500 }) +
        env(x + 54, 92, col, 40, 26) + ls.map((l, j) => text(x + 54, 124 + j * 15, l, { size: 10.5 })).join('');
    }).join('') +
    text(180, 188, '401 = not signed in · 403 = signed in, not allowed', { size: 11, fill: C.purple })),

  json: () => svg(
    `<rect x="20" y="20" width="200" height="140" rx="10" fill="#fffaf0" stroke="#c9b88f" stroke-width="2"/>` +
    code(34, 40, ['{', '  "order_id": 42,', '  "customer": "c-7",', '  "item": "book",', '  "quantity": 2,', '  "status": "PAID"', '}'], { size: 11.5, lh: 17 }) +
    blink(`<rect x="44" y="49" width="76" height="16" rx="3" fill="${C.orange}" opacity="0.25"/>`, 2) +
    tag(290, 52, '75 bytes as JSON text', C.orange) + tag(290, 92, '17 bytes as protobuf', C.teal) +
    text(290, 126, 'names travel in', { size: 11, fill: C.soft, weight: 500 }) + text(290, 142, 'every message', { size: 11, fill: C.soft, weight: 500 }) +
    text(180, 186, 'readable by people, bigger on the wire', { size: 11, fill: C.soft, weight: 500 })),

  headers: () => svg(
    `<rect x="30" y="24" width="300" height="130" rx="8" fill="#fffaf0" stroke="#c9b88f" stroke-width="2"/>` +
    `<path d="M 30 24 L 180 96 L 330 24" fill="none" stroke="#c9b88f" stroke-width="2"/>` +
    code(48, 112, ['Content-Type: application/json', 'Accept: application/json', 'Authorization: Bearer eyJhbGci…'], { size: 11.5, lh: 15 }) +
    during(tag(290, 176, '200 OK', C.green), 0, 0.5, 5) +
    during(cross(270, 130, 12) + tag(290, 176, '401 no token', C.orange), 0.5, 1, 5) +
    text(110, 176, 'written on the envelope', { size: 11, fill: C.soft, weight: 500 })),

  stateless: () => svg(
    house(8, 70, 'Client') +
    [0, 1].map((i) => box(270, 30 + i * 80, 82, 56, { icon: '🧑‍💼', label: `server ${'AB'[i]}`, stroke: C.blue })).join('') +
    mover(env(0, 0, C.purple) + tag(0, -20, '🔑 token', C.purple), 'M 76 98 L 266 58', { dur: 2.6 }) +
    mover(env(0, 0, C.purple) + tag(0, -20, '🔑 token', C.purple), 'M 76 98 L 266 138', { dur: 2.6, begin: 1.3 }) +
    text(180, 188, 'every request carries all it needs; any server can answer', { size: 11, fill: C.soft, weight: 500 })),

  proto: () => svg(
    `<rect x="16" y="12" width="210" height="176" rx="10" fill="#f3f7ff" stroke="${C.blue}" stroke-width="2"/>` +
    code(28, 28, ['service OrderService {', '  rpc GetOrder(GetOrderRequest)', '      returns (Order);', '}', 'message Order {', '  int64  order_id = 1;', '  string customer = 2;', '  string item     = 3;', '  int32  quantity = 4;', '  OrderStatus status = 5;', '}'], { size: 10.5, lh: 14.5 }) +
    house(270, 20, 'client', '📱') + box(270, 124, 64, 56, { icon: '🏢', label: 'server' }) +
    arrow(228, 60, 266, 48, { color: C.blue }) + arrow(228, 140, 266, 150, { color: C.blue }) +
    blink(tag(302, 104, 'same contract', C.blue))),

  stubs: () => svg(
    box(10, 72, 76, 52, { icon: '📜', label: 'orders.proto' }) + arrow(88, 98, 118, 98) +
    box(120, 76, 66, 44, { label: 'protoc', stroke: C.purple }) +
    arrow(188, 90, 226, 52) + arrow(188, 106, 226, 146) +
    box(228, 24, 122, 54, { label: 'client stub', sub: 'stub.GetOrder(...)', stroke: C.teal }) +
    box(228, 118, 122, 54, { label: 'server base class', sub: 'you fill in GetOrder', stroke: C.orange }) +
    text(180, 190, 'orders_pb2.py · orders_pb2_grpc.py', { size: 11, fill: C.soft, weight: 500 })),

  fields: () => svg(
    text(90, 18, 'old client (v1)', { size: 11, fill: C.soft }) + text(272, 18, 'message on the wire (v2)', { size: 11, fill: C.soft }) +
    [['1', 'order_id', C.green], ['2', 'customer', C.green], ['3', 'item', C.green], ['4', 'quantity', C.green], ['6', 'note (new)', C.grey]].map(([n, f, col], i) => {
      const y = 38 + i * 26;
      return tag(232, y, `#${n}`, n === '6' ? C.purple : C.blue) + text(256, y, n === '6' ? 'note' : f, { size: 11, anchor: 'start' }) +
        (n === '6' ? text(90, y, 'skipped ✓', { size: 11, fill: C.grey }) : text(90, y, `${f} ✓`, { size: 11, fill: col })) +
        arrow(214, y, 150, y, { color: n === '6' ? C.grey : C.green, dash: n === '6' });
    }).join('') +
    during(tag(180, 180, 'adding a new number: safe', C.green), 0, 0.5, 6) +
    during(tag(180, 180, 'reusing #3 for new data: old clients misread it', C.red), 0.5, 1, 6)),

  http2: () => svg(
    text(180, 16, 'HTTP/2: one connection, many streams', { size: 11.5, fill: C.teal }) +
    house(6, 22, 'client', '📱') + box(290, 22, 64, 56, { icon: '🏢', label: 'server' }) +
    `<line x1="72" y1="50" x2="288" y2="50" stroke="${C.ink}" stroke-width="3"/>` +
    [C.teal, C.purple, C.pink, C.orange].map((col, i) => mover(bead(col, 5), 'M 74 50 L 286 50', { dur: 2, begin: i * 0.4 })).join('') +
    text(180, 104, 'HTTP/1.1: one request per connection at a time', { size: 11.5, fill: C.orange }) +
    house(6, 116, 'client', '📱') + box(290, 116, 64, 56, { icon: '🏢', label: 'server' }) +
    [130, 158].map((y) => `<line x1="72" y1="${y}" x2="288" y2="${y}" stroke="${C.line}" stroke-width="2" stroke-dasharray="4 3"/>`).join('') +
    mover(env(0, 0, C.orange, 22, 15), 'M 82 130 L 278 130', { dur: 2.6 }) + mover(env(0, 0, C.orange, 22, 15), 'M 82 158 L 278 158', { dur: 2.6, begin: 1 }) +
    env(84, 190, C.grey, 18, 12) + env(104, 190, C.grey, 18, 12) + text(176, 190, '← waiting for a free connection', { size: 10, fill: C.soft, weight: 500 }), 204),

  openapi: () => svg(
    `<rect x="14" y="14" width="200" height="172" rx="10" fill="#f6fbff" stroke="${C.blue}" stroke-width="2"/>` +
    code(26, 30, ['openapi: 3.0.3', 'paths:', '  /orders/{order_id}:', '    get:', '      responses:', '        "200": Order', '        "404": not found', '  /orders:', '    post:', '      quantity: min 1'], { size: 10.5, lh: 15 }) +
    arrow(216, 60, 250, 46) + box(252, 26, 100, 34, { label: '📖 docs', r: 8 }) +
    arrow(216, 100, 250, 100) + box(252, 84, 100, 34, { label: '🧰 client code', r: 8 }) +
    arrow(216, 140, 250, 154) + box(252, 138, 100, 34, { label: '🛂 validation', r: 8 })),

  pagination: () => svg(
    house(6, 70, 'Client') + box(290, 70, 64, 56, { icon: '🏢', label: 'Server' }) +
    [0, 1, 2].map((i) => during(
      env(180, 98, C.green, 46, 30) + tag(180, 132, i < 2 ? `next_page_token: "t${i + 1}"` : 'no token: done', i < 2 ? C.blue : C.green) +
      text(180, 60, `page ${i + 1} · 3 orders`, { size: 11.5 }), i / 3, (i + 1) / 3, 6)).join('') +
    text(180, 182, 'send the token back to get the next page', { size: 11, fill: C.soft, weight: 500 })),

  etag: () => svg(
    box(270, 70, 82, 60, { icon: '📦', label: 'order 42' }) +
    during(tag(311, 152, 'ETag "v7"', C.grey), 0, 0.45, 6) + during(tag(311, 152, 'ETag "v8"', C.blue), 0.45, 1, 6) +
    text(56, 44, 'Ann', { size: 11 }) + text(56, 156, 'Bob', { size: 11 }) +
    mover(env(0, 0, C.blue) + tag(0, -18, 'If-Match "v7"', C.blue), 'M 70 52 L 262 92', { dur: 2.7 }) +
    mover(env(0, 0, C.blue) + tag(0, 18, 'If-Match "v7"', C.blue), 'M 70 148 L 262 112', { dur: 3.3 }) +
    during(tag(150, 88, '200 · now "v8"', C.green), 0.45, 0.75, 6) +
    during(tag(150, 118, '412 Precondition Failed', C.red), 0.6, 1, 6) +
    text(180, 190, 'the slower writer is refused, not silently overwritten', { size: 11, fill: C.soft, weight: 500 })),

  streaming: () => svg(
    [['unary', 1, 1], ['server streaming', 1, 3], ['client streaming', 3, 1], ['bidirectional', 3, 3]].map(([n, out, back], i) => {
      const y = 22 + i * 44;
      let s = text(8, y, n, { size: 11, anchor: 'start' }) + `<line x1="130" y1="${y}" x2="340" y2="${y}" stroke="${C.line}" stroke-width="2"/>`;
      for (let k = 0; k < out; k++) s += mover(bead(C.teal, 5), `M 134 ${y - 4} L 336 ${y - 4}`, { dur: 2.4, begin: k * 0.5 });
      for (let k = 0; k < back; k++) s += mover(bead(C.pink, 5), `M 336 ${y + 4} L 134 ${y + 4}`, { dur: 2.4, begin: 1 + k * 0.5 });
      return s;
    }).join('') +
    text(180, 192, 'teal = client → server · pink = server → client', { size: 11, fill: C.soft, weight: 500 })),

  deadlines: () => svg(
    house(6, 60, 'client', '📱') + box(290, 60, 64, 56, { icon: '🐢', label: 'slow server' }) +
    `<line x1="72" y1="88" x2="288" y2="88" stroke="${C.ink}" stroke-width="3"/>` +
    mover(bead(C.teal), 'M 74 88 L 286 88', { dur: 1.4 }) +
    `<rect x="60" y="140" width="240" height="14" rx="7" fill="#eef1f5"/>` +
    `<rect x="60" y="140" width="0" height="14" rx="7" fill="${C.orange}"><animate attributeName="width" values="0;240;240" keyTimes="0;0.7;1" dur="5s" repeatCount="indefinite"/></rect>` +
    text(180, 128, 'deadline: 4 s', { size: 11.5 }) +
    during(tag(120, 30, 'DEADLINE_EXCEEDED', C.red) + tag(296, 30, 'cancelled: stop work', C.grey) + cross(180, 88, 12), 0.7, 1, 5)),

  grpcstatus: () => svg(
    [['OK', C.green, '200'], ['INVALID_ARGUMENT', C.orange, '400'], ['UNAUTHENTICATED', C.orange, '401'], ['PERMISSION_DENIED', C.orange, '403'],
      ['NOT_FOUND', C.orange, '404'], ['ALREADY_EXISTS', C.orange, '409'], ['RESOURCE_EXHAUSTED', C.orange, '429'], ['UNAVAILABLE', C.red, '503'],
      ['DEADLINE_EXCEEDED', C.red, 'timeout']].map(([n, col, h], i) => {
      const y = 14 + i * 19;
      return tag(110, y, n, col) + text(232, y, `≈ ${h}`, { size: 11, anchor: 'start', fill: C.soft });
    }).join('') +
    text(180, 192, 'sent in trailers at the end of the call (HTTP status stays 200)', { size: 10.5, fill: C.soft, weight: 500 })),

  metadata: () => svg(
    house(6, 70, 'client', '📱') + box(290, 70, 64, 56, { icon: '🏢', label: 'server' }) +
    `<line x1="72" y1="98" x2="288" y2="98" stroke="${C.ink}" stroke-width="3"/>` +
    mover(tag(0, -30, 'authorization: Bearer …', C.purple) + tag(0, -12, 'x-request-id: r-17', C.blue) + bead(C.teal), 'M 74 98 L 286 98', { dur: 3 }) +
    text(180, 150, 'headers first, then the message, then trailers', { size: 11.5 }) +
    text(180, 172, 'keys are lower-case; -bin keys carry binary values', { size: 11, fill: C.soft, weight: 500 })),

  browser: () => svg(
    box(6, 70, 70, 56, { icon: '🌐', label: 'browser' }) + box(144, 70, 72, 56, { icon: '🚪', label: 'gateway' }) +
    box(288, 70, 66, 56, { icon: '🏢', label: 'service' }) +
    during(arrow(78, 80, 282, 80, { color: C.red, dash: true }) + cross(180, 80, 12) + tag(180, 50, 'no plain gRPC from a browser', C.red), 0, 0.45, 7) +
    during(mover(env(0, 0, C.blue, 24, 16), 'M 80 112 L 140 112', { dur: 1.2 }) + tag(110, 146, 'gRPC-Web / JSON', C.blue) +
      `<line x1="218" y1="98" x2="286" y2="98" stroke="${C.ink}" stroke-width="3"/>` + mover(bead(C.teal), 'M 220 98 L 284 98', { dur: 1.2, begin: 0.6 }) +
      tag(252, 146, 'gRPC', C.teal), 0.45, 1, 7)),

  choose: () => svg(
    box(10, 20, 160, 150, { stroke: C.orange, width: 3 }) + text(90, 40, '✉️ REST', { size: 14, fill: C.orange }) +
    ['public APIs', 'browsers', 'partners, curl', 'caching, easy reading'].map((l, i) => text(90, 70 + i * 22, l, { size: 11.5 })).join('') +
    box(190, 20, 160, 150, { stroke: C.teal, width: 3 }) + text(270, 40, '📞 gRPC', { size: 14, fill: C.teal }) +
    ['service to service', 'strict .proto contract', 'streaming', 'deadlines, small msgs'].map((l, i) => text(270, 70 + i * 22, l, { size: 11.5 })).join('') +
    text(180, 188, 'often both: REST at the edge, gRPC inside', { size: 11, fill: C.purple })),
};
