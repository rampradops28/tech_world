// The animated diagram on each OpenTelemetry lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const SV = { frontend: '#3d7be0', checkout: '#8e5cf7', inventory: '#14a697', payment: '#ff9f1c', db: '#6d86a8' };
const RED = '#e5484d';

/** A waterfall bar with an optional label to its left. */
const bar = (x, y, w, color, label = '', { h = 13, labelX = null } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${color}"/>` +
  (label ? text(labelX ?? x - 5, y + h / 2, label, { size: 9.5, anchor: labelX != null ? 'start' : 'end', weight: 600 }) : '');

/** A pair of footprints at (x, y). */
const feet = (x, y, color, a = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse cx="-3" cy="-2" rx="2.2" ry="3.6" fill="${color}"/><ellipse cx="3" cy="3" rx="2.2" ry="3.6" fill="${color}"/></g>`;

/** A row of footprints from (x1, y) to (x2, y). */
const trail = (x1, x2, y, color, step = 14) => {
  let s = '';
  for (let x = x1; x <= x2; x += step) s += feet(x, y, color, 90);
  return s;
};

/** A small span card (an envelope-like slip). */
const card = (color) => `<rect x="-9" y="-6" width="18" height="12" rx="2" fill="${color}" stroke="#fff" stroke-width="1.2"/>`;

/** A dial gauge with a needle swinging between two angles. */
const gauge = (cx, cy, r, color, label, from = -60, to = 40) =>
  `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${C.line}" stroke-width="6" stroke-linecap="round"/>` +
  `<g transform="translate(${cx} ${cy})"><line x1="0" y1="0" x2="0" y2="${-r + 6}" stroke="${color}" stroke-width="3" stroke-linecap="round">` +
  `<animateTransform attributeName="transform" type="rotate" values="${from};${to};${from}" dur="4s" repeatCount="indefinite"/></line></g>` +
  `<circle cx="${cx}" cy="${cy}" r="4" fill="${color}"/>` + text(cx, cy + 16, label, { size: 10.5, fill: C.soft });

export const diagrams = {
  overview: () => svg(
    box(8, 60, 70, 70, { icon: '🛍️', label: 'your service' }) +
    box(110, 52, 104, 86, { label: 'OpenTelemetry', sub: 'API · SDK · Collector', stroke: C.purple, width: 3 }) +
    box(250, 18, 104, 44, { label: '👣 traces store', sub: 'e.g. Tempo, Jaeger' }) +
    box(250, 74, 104, 44, { label: '📊 metrics store', sub: 'e.g. Prometheus' }) +
    box(250, 130, 104, 44, { label: '📒 logs store', sub: 'e.g. Loki' }) +
    arrow(80, 95, 108, 95) + arrow(216, 80, 248, 42) + arrow(216, 95, 248, 96) + arrow(216, 110, 248, 150) +
    mover(text(0, 0, '👣', { size: 14 }), 'M 80 95 L 160 95 L 300 40', { dur: 3 }) +
    mover(text(0, 0, '📊', { size: 14 }), 'M 80 95 L 160 95 L 300 96', { dur: 3, begin: 1 }) +
    mover(text(0, 0, '📒', { size: 14 }), 'M 80 95 L 160 95 L 300 152', { dur: 3, begin: 2 }) +
    text(180, 192, 'OpenTelemetry makes and moves the data; backends store it', { size: 11, fill: C.soft, weight: 500 })),

  trace: () => svg(
    bar(150, 26, 196, SV.frontend, 'GET /checkout') +
    bar(156, 46, 184, SV.frontend, 'POST') +
    bar(164, 66, 168, SV.checkout, 'POST /orders') +
    bar(170, 86, 56, SV.checkout, 'GET') +
    bar(176, 106, 40, SV.inventory, 'GET /stock/{sku}') +
    bar(232, 126, 92, SV.checkout, 'POST') +
    bar(240, 146, 74, SV.payment, 'POST /pay') +
    `<line x1="150" y1="18" x2="150" y2="166" stroke="${C.pink}" stroke-width="2" opacity="0"><animate attributeName="x1" values="150;346" dur="4s" repeatCount="indefinite"/><animate attributeName="x2" values="150;346" dur="4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.9;1" dur="4s" repeatCount="indefinite"/></line>` +
    tag(40, 32, 'root span', C.blue) +
    text(180, 186, 'one request · one trace · a tree of spans on a timeline', { size: 11, fill: C.soft, weight: 500 })),

  span: () => svg(
    tag(180, 18, 'name: POST /pay   ·   kind: SERVER', C.purple) +
    `<line x1="60" y1="40" x2="60" y2="104" stroke="${C.soft}" stroke-dasharray="3 3"/><line x1="300" y1="40" x2="300" y2="104" stroke="${C.soft}" stroke-dasharray="3 3"/>` +
    text(60, 112, 'start', { size: 10, fill: C.soft }) + text(300, 112, 'end', { size: 10, fill: C.soft }) +
    during(bar(60, 60, 240, SV.payment, '', { h: 28 }) + tag(180, 74, 'status: Unset', C.green), 0, 0.5, 6) +
    during(bar(60, 60, 240, RED, '', { h: 28 }) + tag(150, 74, 'status: Error', '#b3261e') +
      `<polygon points="230,62 240,74 230,86 220,74" fill="#fff"/>` + text(230, 50, 'event: exception', { size: 10, fill: RED }), 0.5, 1, 6) +
    box(16, 126, 328, 52, { stroke: C.line }) +
    text(26, 140, 'attributes', { size: 10, anchor: 'start', fill: C.purple }) +
    text(26, 158, 'http.request.method = "POST"   http.route = "/pay"', { size: 10, anchor: 'start', weight: 500 }) +
    text(26, 172, 'parent span id = 6e0c63257de34c92', { size: 10, anchor: 'start', weight: 500 }) +
    text(180, 194, 'one timed step: name, times, kind, attributes, status, events', { size: 10.5, fill: C.soft, weight: 500 })),

  ids: () => svg(
    text(180, 20, '4bf92f3577b34da6a3ce929d0e0e4736', { size: 13, fill: C.blue }) +
    bracket(76, 284, 28, 'trace id: 16 bytes = 32 hex', C.blue) +
    box(20, 84, 100, 48, { label: 'GET /checkout', sub: 'span 00f067aa…', stroke: SV.frontend }) +
    box(130, 84, 100, 48, { label: 'POST /orders', sub: 'span 53995c3f…', stroke: SV.checkout }) +
    box(240, 84, 100, 48, { label: 'POST /pay', sub: 'span 6e0c6325…', stroke: SV.payment }) +
    arrow(130, 108, 122, 108, { color: C.pink }) + arrow(240, 108, 232, 108, { color: C.pink }) +
    text(180, 148, 'each child carries its parent\'s span id (8 bytes = 16 hex)', { size: 10.5, fill: C.pink }) +
    trail(30, 330, 170, C.blue, 18) +
    text(180, 192, 'same trace id everywhere = footprints of one colour', { size: 10.5, fill: C.soft, weight: 500 })),

  logs: () => svg(
    `<rect x="10" y="12" width="200" height="152" rx="6" fill="#f7f0dc" stroke="#d8c89c"/>` +
    [['INFO', 'frontend: GET /checkout', C.green, false], ['INFO', 'checkout: order created', C.green, false],
      ['ERROR', 'payment: card declined', RED, true], ['INFO', 'frontend: GET /checkout', C.green, false]].map(([lv, m, col, hit], i) => {
      const y = 30 + i * 34;
      return (hit ? blink(`<rect x="14" y="${y - 12}" width="192" height="30" fill="#ffe27a" opacity="0.7"/>`) : '') +
        text(20, y, lv, { size: 9.5, anchor: 'start', fill: col }) + text(60, y, m, { size: 9.5, anchor: 'start', weight: 600 }) +
        text(20, y + 12, hit ? 'trace_id=4bf92f35…' : `trace_id=${['a1c0', '77e2', '', 'd93b'][i]}…`, { size: 8.5, anchor: 'start', fill: C.blue, weight: 500 });
    }).join('') +
    arrow(212, 98, 244, 98, { color: C.pink }) +
    box(248, 40, 104, 116, { stroke: C.blue }) + text(300, 54, 'trace 4bf92f35…', { size: 9.5, fill: C.blue }) +
    bar(258, 66, 86, SV.frontend) + bar(266, 84, 70, SV.checkout) + bar(276, 102, 50, RED) + bar(266, 120, 30, SV.inventory) +
    text(180, 186, 'a log line with a trace id leads to the whole trace', { size: 11, fill: C.soft, weight: 500 })),

  metrics: () => svg(
    gauge(62, 92, 44, C.blue, 'requests / s') +
    gauge(180, 92, 44, RED, 'errors %', -80, -40) +
    `<g>${[16, 30, 52, 34, 14, 6].map((h, i) => `<rect x="${252 + i * 16}" y="${110 - h}" width="12" height="${h}" rx="2" fill="${i > 3 ? C.orange : C.blue}"><animate attributeName="height" values="${h};${h + 8};${h}" dur="${2 + i * 0.3}s" repeatCount="indefinite"/></rect>`).join('')}</g>` +
    text(300, 124, 'duration buckets', { size: 10.5, fill: C.soft }) +
    tag(180, 156, 'added up, not stored per request: counts every visitor', C.teal) +
    text(180, 186, 'metrics say THAT something is wrong; traces and logs say WHY', { size: 10.5, fill: C.soft, weight: 500 })),

  backend: () => svg(
    box(8, 66, 76, 60, { icon: '🛍️', label: 'services' }) +
    tag(126, 82, 'OTLP', C.purple) + arrow(86, 96, 166, 96) +
    mover(card(SV.checkout), 'M 86 96 L 166 96', { dur: 1.8 }) +
    box(170, 18, 182, 156, { stroke: C.line, dash: true }) + text(261, 32, 'backends (not OpenTelemetry)', { size: 10.5, fill: C.soft }) +
    box(182, 44, 158, 36, { label: '👣 traces: Jaeger, Tempo' }) +
    box(182, 88, 158, 36, { label: '📊 metrics: Prometheus' }) +
    box(182, 132, 158, 36, { label: '📒 logs: Loki, Elasticsearch' }) +
    text(180, 192, 'a standard format, so the backend can change without code changes', { size: 10.5, fill: C.soft, weight: 500 })),

  // ---------------- intermediate ----------------
  propagation: () => svg(
    box(10, 30, 86, 50, { icon: '🛍️', label: 'frontend', stroke: SV.frontend }) +
    box(264, 30, 86, 50, { icon: '🧾', label: 'checkout', stroke: SV.checkout }) +
    arrow(98, 55, 262, 55) +
    during(mover(tag(0, 0, 'traceparent', C.purple), 'M 120 40 L 240 40', { dur: 2, fade: false }) +
      trail(30, 330, 106, SV.frontend, 20) + text(180, 128, 'with the header: one trace, one colour', { size: 11, fill: C.green }), 0, 0.5, 8) +
    during(trail(30, 170, 106, SV.frontend, 20) + trail(190, 330, 106, C.orange, 20) + cross(180, 55, 10) +
      text(180, 128, 'without it: checkout starts a NEW trace', { size: 11, fill: RED }), 0.5, 1, 8) +
    text(180, 160, '00-4bf92f35…4736-00f067aa0ba902b7-01', { size: 11.5, fill: C.ink }) +
    text(180, 182, 'version · trace id · parent span id · flags (01 = sampled)', { size: 10.5, fill: C.soft, weight: 500 })),

  spankind: () => svg(
    text(64, 18, 'frontend', { size: 11, fill: SV.frontend }) + text(180, 18, 'checkout', { size: 11, fill: SV.checkout }) + text(296, 18, 'database', { size: 11, fill: SV.db }) +
    bar(14, 34, 100, SV.frontend) + tag(64, 58, 'CLIENT', SV.frontend) +
    arrow(114, 40, 130, 40) +
    bar(130, 34, 100, SV.checkout) + tag(180, 58, 'SERVER', SV.checkout) +
    bar(140, 76, 80, SV.checkout) + tag(180, 100, 'CLIENT', SV.checkout) +
    arrow(220, 82, 246, 82) + box(248, 66, 96, 32, { label: '🗄️ SELECT' }) +
    box(14, 122, 90, 32, { label: 'PRODUCER' }) + arrow(106, 138, 134, 138) + box(136, 122, 88, 32, { label: '📮 queue' }) +
    arrow(226, 138, 254, 138) + box(256, 122, 90, 32, { label: 'CONSUMER' }) +
    mover(card(C.orange), 'M 106 138 L 300 138', { dur: 2.4 }) +
    text(180, 182, 'INTERNAL (the default) = work inside one service', { size: 10.5, fill: C.soft, weight: 500 })),

  instruments: () => svg(
    box(8, 14, 82, 96, { label: 'Counter', sub: 'only up' }) +
    during(text(49, 92, '41', { size: 18, fill: C.blue }), 0, 0.5, 2) + during(text(49, 92, '42', { size: 18, fill: C.blue }), 0.5, 1, 2) +
    box(96, 14, 82, 96, { label: 'UpDown', sub: 'up and down' }) +
    during(text(137, 92, '3 ▲', { size: 16, fill: C.orange }), 0, 0.5, 3) + during(text(137, 92, '2 ▼', { size: 16, fill: C.orange }), 0.5, 1, 3) +
    box(184, 14, 82, 96, { label: 'Histogram', sub: 'buckets' }) +
    [6, 14, 22, 10, 4].map((h, i) => `<rect x="${194 + i * 13}" y="${104 - h}" width="10" height="${h}" fill="${C.teal}"/>`).join('') +
    box(272, 14, 80, 96, { label: 'Gauge', sub: 'read a value' }) + emoji(312, 92, '🌡️', 20) +
    text(180, 130, 'turnstile · people inside now · how long they stayed · thermometer', { size: 10, fill: C.soft, weight: 500 }) +
    tag(180, 160, 'histograms add up across servers → p95, p99', C.purple) +
    text(180, 186, 'percentiles from each server cannot be added up', { size: 10.5, fill: C.soft, weight: 500 })),

  red: () => svg(
    [['R', 'rate', 'requests / s', C.blue], ['E', 'errors', '% failed', RED], ['D', 'duration', 'p50 · p95 · p99', C.orange]].map(([l, t, s, col], i) => {
      const x = 10 + i * 118;
      return box(x, 18, 106, 120, { stroke: col, width: 3 }) + text(x + 53, 52, l, { size: 34, fill: col }) +
        text(x + 53, 90, t, { size: 13 }) + text(x + 53, 110, s, { size: 10.5, fill: C.soft, weight: 500 });
    }).join('') +
    blink(tag(186, 128, 'E is red!', RED), 1.4) +
    text(180, 166, 'all three from one histogram: http.server.request.duration', { size: 10.5, fill: C.purple }) +
    text(180, 188, 'how busy · how unhappy · how slow', { size: 10.5, fill: C.soft, weight: 500 })),

  autoinstr: () => svg(
    box(20, 12, 320, 150, { stroke: SV.inventory, width: 3 }) + text(180, 26, '📦 inventory', { size: 12, fill: SV.inventory }) +
    box(34, 40, 140, 30, { label: '🧩 web framework', sub: '', stroke: C.blue }) + tag(250, 55, 'auto: SERVER span', C.blue) +
    box(34, 80, 140, 30, { label: '✍️ check stock rules', stroke: C.pink }) + blink(tag(250, 95, 'manual: INTERNAL span', C.pink)) +
    box(34, 120, 140, 30, { label: '🧩 database driver', stroke: C.blue }) + tag(250, 135, 'auto: CLIENT span', C.blue) +
    text(180, 186, 'libraries cover the common parts; you add your own steps', { size: 10.5, fill: C.soft, weight: 500 })),

  semconv: () => svg(
    bar(20, 16, 320, SV.inventory, '', { h: 22 }) + text(180, 27, 'GET /stock/{sku}   (SERVER)', { size: 11.5, fill: '#fff' }) +
    box(20, 48, 320, 104, { stroke: C.line }) +
    [['http.request.method', '"GET"'], ['http.route', '"/stock/{sku}"'], ['url.path', '"/stock/sku-7"'], ['http.response.status_code', '200'], ['service.name', '"inventory"  (resource)']]
      .map(([k, v], i) => text(32, 64 + i * 19, k, { size: 10.5, anchor: 'start', fill: C.purple }) + text(196, 64 + i * 19, v, { size: 10.5, anchor: 'start', weight: 500 })).join('') +
    tag(180, 170, 'the same names in every language and library', C.teal) +
    text(180, 192, 'route template in the name, the real path in url.path', { size: 10.5, fill: C.soft, weight: 500 })),

  // ---------------- advanced ----------------
  sdk: () => svg(
    box(8, 20, 344, 92, { stroke: C.line, dash: true }) + text(180, 34, 'inside your program', { size: 10.5, fill: C.soft }) +
    box(18, 46, 70, 52, { label: 'your code', sub: '+ libraries' }) + arrow(90, 72, 104, 72) +
    box(106, 46, 52, 52, { label: 'API' }) + arrow(160, 72, 174, 72) +
    box(176, 46, 166, 52, { label: 'SDK', sub: 'sampler → batch → exporter', stroke: C.purple, width: 3 }) +
    arrow(260, 114, 260, 140, { color: C.purple }) +
    tag(180, 156, 'OTLP · gRPC :4317 · HTTP :4318', C.purple) +
    mover(card(SV.checkout), 'M 260 100 L 260 150', { dur: 1.6 }) +
    text(180, 186, 'OTEL_SERVICE_NAME · OTEL_EXPORTER_OTLP_ENDPOINT', { size: 10.5, fill: C.soft, weight: 500 })),

  collector: () => svg(
    box(4, 70, 54, 50, { icon: '🛍️', label: 'apps' }) + arrow(60, 95, 76, 95) +
    box(78, 30, 272, 130, { stroke: C.teal, width: 3 }) + text(214, 44, 'OpenTelemetry Collector', { size: 11.5, fill: C.teal }) +
    box(88, 64, 70, 62, { label: 'receivers', sub: 'otlp', stroke: C.blue }) + arrow(160, 95, 172, 95) +
    box(174, 56, 80, 78, { label: 'processors', sub: 'memory_limiter', stroke: C.orange }) + text(214, 122, 'batch', { size: 10, fill: C.soft, weight: 500 }) +
    arrow(256, 95, 268, 95) + box(270, 64, 72, 62, { label: 'exporters', sub: 'otlp, debug', stroke: C.green }) +
    mover(card(SV.payment), 'M 60 95 L 300 95', { dur: 3 }) +
    text(180, 186, 'pipelines per signal: traces, metrics, logs', { size: 10.5, fill: C.soft, weight: 500 })),

  batch: () => svg(
    `<rect x="140" y="80" width="80" height="54" rx="6" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>` + text(180, 148, 'crate', { size: 10, fill: C.soft }) +
    [0, 1, 2, 3, 4, 5].map((i) => mover(card([SV.frontend, SV.checkout, SV.inventory, SV.payment][i % 4]), `M 20 ${40 + (i % 3) * 30} L 180 ${110 - i * 4}`, { dur: 3, begin: i * 0.45 })).join('') +
    during(mover(`<rect x="-20" y="-14" width="40" height="28" rx="4" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>`, 'M 220 107 L 340 60', { dur: 1.2 }), 0.7, 1, 4) +
    tag(290, 140, 'send_batch_size or timeout', C.purple) +
    text(180, 186, 'fewer, bigger exports instead of one trip per span', { size: 10.5, fill: C.soft, weight: 500 })),

  headsampling: () => svg(
    box(8, 60, 70, 60, { icon: '🎲', label: 'root span' }) +
    [0, 1, 2, 3].map((i) => {
      const y = 22 + i * 40, kept = i === 1;
      return arrow(80, 90, 104, y + 4, { color: C.line }) + emoji(116, y + 4, '🚶', 16) +
        (kept ? trail(136, 330, y + 4, C.blue, 16) + tag(290, y - 10, 'kept: 01', C.green)
          : text(230, y + 4, 'walks without footprints (flags 00)', { size: 9.5, fill: C.soft, weight: 500 }));
    }).join('') +
    text(180, 186, 'decided at the start, from the trace id; children follow the flag', { size: 10.5, fill: C.soft, weight: 500 })),

  tailsampling: () => svg(
    box(10, 14, 340, 120, { stroke: C.teal, width: 3 }) + text(180, 28, 'Collector holds whole traces for decision_wait', { size: 11, fill: C.teal }) +
    [[SV.frontend, false, 'ok'], [RED, true, 'error → keep'], [SV.checkout, false, 'ok'], [C.orange, true, 'slow → keep']].map(([col, keep, why], i) => {
      const y = 42 + i * 22;
      return bar(24, y, 30 + (i === 3 ? 120 : 60), col, '', { h: 12 }) + text(250, y + 6, why, { size: 10, fill: keep ? C.green : C.soft }) +
        (keep ? '' : during(cross(320, y + 6, 6), 0.5, 1, 4));
    }).join('') +
    tag(180, 152, 'keep errors + slow + 10% of the rest', C.purple) +
    text(180, 184, 'costs memory; all spans of a trace must reach one Collector', { size: 10.5, fill: C.soft, weight: 500 })),

  resource: () => svg(
    box(18, 18, 324, 64, { stroke: C.purple, width: 3 }) + text(180, 32, 'resource (on everything the program sends)', { size: 10.5, fill: C.purple }) +
    during(text(180, 52, 'service.name = "checkout"', { size: 12 }), 0, 0.55, 6) +
    during(blink(text(180, 52, 'service.name = "unknown_service"', { size: 12, fill: RED })), 0.55, 1, 6) +
    text(180, 70, 'service.version = "1.4.2" · deployment.environment.name = "prod"', { size: 9.5, fill: C.soft, weight: 500 }) +
    arrow(80, 84, 80, 110) + arrow(180, 84, 180, 110) + arrow(280, 84, 280, 110) +
    box(40, 112, 80, 34, { label: '👣 spans' }) + box(140, 112, 80, 34, { label: '📊 metrics' }) + box(240, 112, 80, 34, { label: '📒 logs' }) +
    text(180, 176, 'set it with OTEL_SERVICE_NAME', { size: 11, fill: C.soft, weight: 500 })),

  cardinality: () => svg(
    box(10, 14, 150, 128, { stroke: C.green, width: 2 }) + text(85, 28, 'route × status', { size: 11, fill: C.green }) +
    [0, 1, 2, 3].map((i) => `<polyline points="${[0, 1, 2, 3, 4, 5].map((k) => `${22 + k * 25},${60 + i * 20 + ((k * 7 + i * 3) % 5) - 2}`).join(' ')}" fill="none" stroke="${[C.blue, C.teal, C.orange, C.purple][i]}" stroke-width="2"/>`).join('') +
    tag(85, 130, '4 series', C.green) +
    box(200, 14, 150, 128, { stroke: RED, width: 2 }) + text(275, 28, '+ user.id', { size: 11, fill: RED }) +
    during(Array.from({ length: 24 }, (_, i) => `<line x1="210" y1="${40 + i * 3.6}" x2="340" y2="${42 + i * 3.6 + (i % 3)}" stroke="${[C.blue, C.teal, C.orange, C.purple, RED][i % 5]}" stroke-width="1"/>`).join(''), 0.25, 1, 4) +
    blink(tag(275, 130, '1,000,000 series', RED)) + arrow(164, 78, 196, 78, { color: RED }) +
    text(180, 166, 'every distinct set of attribute values = one time series', { size: 10.5 }) +
    text(180, 186, 'ids belong on spans and logs, not on metrics', { size: 10.5, fill: C.soft, weight: 500 })),
};
