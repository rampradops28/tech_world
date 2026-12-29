// The animated diagram on each Kubernetes lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, during, cross } from '../../engine/diagram.js';

const V1 = '#f5b800', V2 = '#3fa9f5', V3 = '#e5484d', JOB = '#ff8a1c';
const SHOP = C.pink, LAB = C.teal;

/** A worker bee (pod) centred on (x, y): striped body in `color`, a collar in its namespace colour. */
function bee(x, y, color = V1, { collar = SHOP, s = 1, ok = null } = {}) {
  const w = 13 * s, h = 9 * s;
  let g = `<g transform="translate(${x} ${y})">` +
    `<ellipse cx="${-2 * s}" cy="${-8 * s}" rx="${6 * s}" ry="${4 * s}" fill="#ffffff" stroke="${C.line}" stroke-width="1" opacity="0.9"/>` +
    `<ellipse cx="${4 * s}" cy="${-8 * s}" rx="${6 * s}" ry="${4 * s}" fill="#ffffff" stroke="${C.line}" stroke-width="1" opacity="0.9"/>` +
    `<ellipse cx="0" cy="0" rx="${w}" ry="${h}" fill="${color}" stroke="#5a4a1a" stroke-width="1.2"/>` +
    `<rect x="${-4 * s}" y="${-h}" width="${3 * s}" height="${2 * h}" fill="#3a3326" opacity="0.75"/>` +
    `<rect x="${3 * s}" y="${-h}" width="${3 * s}" height="${2 * h}" fill="#3a3326" opacity="0.75"/>` +
    `<circle cx="${-w - 3 * s}" cy="0" r="${5 * s}" fill="#3a3326"/>` +
    `<rect x="${-w - 0.5 * s}" y="${-h + 1}" width="${2.4 * s}" height="${2 * h - 2}" fill="${collar}"/>`;
  if (ok !== null) g += `<circle cx="${w + 4 * s}" cy="${-7 * s}" r="${3.2 * s}" fill="${ok ? C.green : C.red}" stroke="#fff" stroke-width="1"/>`;
  return g + '</g>';
}

/** A hexagon cell of a comb, centred on (x, y). */
function hex(x, y, r = 14, { fill = '#ffe7a3', stroke = '#d9a520', width = 2 } = {}) {
  const pts = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = Math.PI / 6 + i * Math.PI / 3;
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}

/** A node drawn as a comb of `n` cells in a row; `used` cells are tinted as booked. */
function comb(x, y, label, { n = 4, used = 0, r = 13 } = {}) {
  let s = `<rect x="${x - 6}" y="${y - r - 8}" width="${n * r * 1.75 + 12}" height="${2 * r + 16}" rx="9" fill="#fff6dc" stroke="#d9a520" stroke-width="2"/>`;
  for (let i = 0; i < n; i++) s += hex(x + r + i * r * 1.75, y, r, i < used ? { fill: '#f7c64a' } : {});
  return s + text(x + (n * r * 1.75) / 2, y + r + 18, label, { size: 10.5, fill: C.soft });
}

const B = (color, o) => bee(0, 0, color, o);

export const diagrams = {
  cluster: () => svg(
    `<rect x="70" y="10" width="220" height="62" rx="12" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2"/>` +
    text(180, 22, 'control plane', { size: 11.5, fill: C.blue }) +
    tag(112, 44, 'API server', C.blue) + tag(178, 44, 'etcd', C.purple) + tag(244, 44, 'scheduler', C.teal) +
    tag(180, 62, 'controller manager', C.orange) +
    [0, 1, 2].map((i) => comb(14 + i * 116, 140, `node-${i + 1} · kubelet`, { n: 3, used: 1 + (i % 2) })).join('') +
    [0, 1, 2].map((i) => arrow(180, 74, 56 + i * 116, 116, { color: C.line, dash: true })).join('') +
    bee(26, 140, V1, { s: 0.7 }) + bee(142, 140, V1, { s: 0.7 }) + bee(172, 140, V1, { s: 0.7 }) + bee(258, 140, V1, { s: 0.7 }) +
    text(180, 192, 'the control plane decides; the nodes run the pods', { size: 11, fill: C.soft, weight: 500 })),

  pod: () => svg(
    `<rect x="96" y="26" width="168" height="112" rx="16" fill="#fff6dc" stroke="#d9a520" stroke-width="2.5"/>` +
    text(180, 40, 'pod · IP 10.1.2.7', { size: 11.5, fill: '#b07d00' }) +
    box(110, 52, 66, 46, { label: 'web', sub: 'container' }) + box(184, 52, 66, 46, { label: 'log-agent', sub: 'container' }) +
    `<rect x="110" y="106" width="140" height="22" rx="6" fill="${C.belt}" stroke="${C.beltDark}"/>` + text(180, 117, 'shared volume', { size: 10, fill: C.soft }) +
    arrow(176, 75, 184, 75, { color: C.teal, head: 5 }) + text(180, 150, 'localhost between containers', { size: 10.5, fill: C.teal }) +
    during(cross(180, 82, 30) + tag(180, 176, 'deleted: gone for good', C.red), 0.35, 0.6, 6) +
    during(tag(180, 176, 'a NEW pod, new name, new IP, takes its place', C.green), 0.6, 1, 6)),

  desired: () => svg(
    box(10, 64, 92, 64, { label: 'desired', sub: 'replicas: 3', stroke: C.purple }) +
    box(258, 64, 92, 64, { label: 'actual', sub: 'pods running', stroke: C.teal }) +
    `<circle cx="180" cy="96" r="44" fill="none" stroke="${C.orange}" stroke-width="2.5" stroke-dasharray="6 5"/>` +
    text(180, 88, 'controller', { size: 11.5, fill: C.orange }) + text(180, 104, 'compare · act', { size: 10, fill: C.soft }) +
    mover(`<circle r="5" fill="${C.orange}"/>`, 'M 180 52 A 44 44 0 1 1 179.9 52', { dur: 3, fade: false }) +
    arrow(104, 96, 134, 96, { color: C.purple }) + arrow(226, 96, 256, 96, { color: C.teal }) +
    during(text(304, 146, '2 of 3 ✖', { size: 12, fill: C.red }), 0, 0.5, 4) +
    during(text(304, 146, '3 of 3 ✓', { size: 12, fill: C.green }), 0.5, 1, 4) +
    text(180, 182, 'look → compare → fix, for ever (reconciliation)', { size: 11, fill: C.soft, weight: 500 })),

  deployment: () => svg(
    box(10, 14, 120, 44, { label: 'Deployment web', sub: 'replicas: 3', stroke: C.purple }) +
    arrow(70, 60, 70, 80, { color: C.purple }) +
    box(10, 82, 120, 44, { label: 'ReplicaSet', sub: 'keeps 3 pods', stroke: C.orange }) +
    arrow(132, 104, 168, 104, { color: C.orange }) +
    comb(176, 104, 'pods on the nodes', { n: 4, used: 3 }) +
    bee(189, 104, V1, { s: 0.62 }) + bee(212, 104, V1, { s: 0.62 }) + bee(235, 104, V1, { s: 0.62 }) +
    during(bee(258, 104, V1, { s: 0.62 }) + tag(270, 60, 'scale to 4 → one more', C.green), 0.5, 1, 5) +
    text(180, 178, 'a Deployment runs its pods through a ReplicaSet', { size: 11, fill: C.soft, weight: 500 })),

  labels: () => svg(
    [0, 1, 2].map((i) => bee(46 + i * 64, 70, V1) + tag(46 + i * 64, 100, 'app=web', SHOP)).join('') +
    during(bee(238, 70, V1, { collar: C.grey }) + tag(238, 100, '(no label)', C.grey), 0.5, 1, 6) +
    during(bee(238, 70, V1) + tag(238, 100, 'app=web', SHOP), 0, 0.5, 6) +
    during(bee(308, 70, V1) + tag(308, 100, 'app=web', SHOP) + tag(308, 40, 'replacement', C.green), 0.62, 1, 6) +
    box(70, 132, 220, 32, { label: 'selector: app=web', stroke: C.purple }) +
    text(180, 184, 'ReplicaSets and Services pick pods by label, not by name', { size: 11, fill: C.soft, weight: 500 })),

  service: () => svg(
    emoji(30, 96, '👩‍💻', 26) + arrow(48, 96, 92, 96) +
    box(96, 66, 112, 60, { label: 'Service web', sub: 'web.shop.svc…', stroke: C.blue }) +
    bee(290, 40, V1, { ok: true }) + bee(290, 96, V1, { ok: false }) + bee(290, 152, V1, { ok: true }) +
    arrow(210, 90, 268, 44, { color: C.blue }) + arrow(210, 102, 268, 150, { color: C.blue }) +
    arrow(210, 96, 268, 96, { color: C.grey, dash: true }) + text(240, 112, 'not ready', { size: 9.5, fill: C.red }) +
    mover(`<circle r="5" fill="${C.blue}"/>`, 'M 210 90 L 268 44', { dur: 1.6 }) +
    mover(`<circle r="5" fill="${C.blue}"/>`, 'M 210 102 L 268 150', { dur: 1.6, begin: 0.8 }) +
    text(180, 188, 'ClusterIP (inside) · NodePort (a port on every node) · LoadBalancer (outside)', { size: 10, fill: C.soft, weight: 500 })),

  kubectl: () => svg(
    `<rect x="10" y="30" width="150" height="120" rx="8" fill="#1d2433"/>` +
    text(20, 48, '$ kubectl get pods', { size: 10.5, fill: '#b5f5c0', anchor: 'start', weight: 500 }) +
    text(20, 66, '$ kubectl apply -f web.yaml', { size: 10.5, fill: '#b5f5c0', anchor: 'start', weight: 500 }) +
    text(20, 84, '$ kubectl delete pod …', { size: 10.5, fill: '#b5f5c0', anchor: 'start', weight: 500 }) +
    text(20, 102, '$ kubectl logs …', { size: 10.5, fill: '#b5f5c0', anchor: 'start', weight: 500 }) +
    text(20, 120, '$ kubectl describe …', { size: 10.5, fill: '#b5f5c0', anchor: 'start', weight: 500 }) +
    arrow(164, 90, 214, 90, { color: C.blue }) + mover(`<circle r="5" fill="${C.blue}"/>`, 'M 164 90 L 214 90', { dur: 1.2 }) +
    box(218, 62, 120, 56, { label: 'API server', sub: 'saves to etcd', stroke: C.blue }) +
    text(180, 178, 'every command is a request to the API server', { size: 11, fill: C.soft, weight: 500 })),

  scheduler: () => svg(
    bee(90, 40, V1, { s: 1.2 }) + tag(90, 70, 'Pending · needs 2 cells', C.orange) +
    comb(110, 120, 'node-1 full', { n: 4, used: 4 }) + comb(240, 120, 'node-2: 2 free', { n: 4, used: 2 }) +
    cross(158, 120, 16) +
    mover(B(V1, { s: 1.1 }), 'M 90 40 L 220 50 L 302 120', { dur: 4 }) +
    text(180, 186, 'filter by free requests → score → bind to the best node', { size: 11, fill: C.soft, weight: 500 })),

  resources: () => svg(
    text(90, 22, 'memory', { size: 12, fill: C.purple }) +
    `<rect x="40" y="34" width="100" height="120" rx="6" fill="#f6f8fb" stroke="${C.line}" stroke-width="2"/>` +
    `<line x1="34" y1="70" x2="146" y2="70" stroke="${C.red}" stroke-width="2.5" stroke-dasharray="6 4"/>` + text(160, 70, 'limit 256Mi', { size: 10, fill: C.red, anchor: 'start' }) +
    `<rect x="44" y="150" width="92" height="0" fill="${C.purple}"><animate attributeName="y" values="150;66;150" keyTimes="0;0.6;0.61" dur="5s" repeatCount="indefinite"/><animate attributeName="height" values="0;84;0" keyTimes="0;0.6;0.61" dur="5s" repeatCount="indefinite"/></rect>` +
    during(tag(90, 176, '💥 OOMKilled → restart', C.red), 0.6, 0.85, 5) +
    text(270, 22, 'CPU', { size: 12, fill: C.teal }) +
    `<rect x="220" y="34" width="100" height="120" rx="6" fill="#f6f8fb" stroke="${C.line}" stroke-width="2"/>` +
    `<line x1="214" y1="70" x2="326" y2="70" stroke="${C.orange}" stroke-width="2.5" stroke-dasharray="6 4"/>` + text(270, 62, 'limit 1 CPU', { size: 10, fill: C.orange }) +
    `<rect x="224" y="72" width="92" height="78" fill="${C.teal}" opacity="0.8"/>` +
    `<line x1="214" y1="120" x2="326" y2="120" stroke="${C.blue}" stroke-width="2"/>` + text(270, 132, 'request 500m', { size: 10, fill: '#fff' }) +
    tag(270, 176, '🐢 throttled, not killed', C.orange)),

  probes: () => svg(
    box(10, 20, 108, 52, { label: '🚦 readiness', sub: 'fails → no traffic', stroke: C.blue }) +
    box(126, 20, 108, 52, { label: '❤️ liveness', sub: 'fails → restart', stroke: C.red }) +
    box(242, 20, 108, 52, { label: '🚀 startup', sub: 'others wait for it', stroke: C.purple }) +
    box(14, 110, 80, 40, { label: 'Service', stroke: C.blue }) +
    bee(160, 104, V1, { ok: true }) + bee(160, 150, V1, { ok: false }) +
    arrow(96, 124, 140, 106, { color: C.blue }) + arrow(96, 136, 140, 148, { color: C.grey, dash: true }) +
    bee(290, 128, V1, { ok: false }) +
    during(tag(290, 160, '✖ ✖ ✖ liveness', C.red), 0, 0.5, 4) + during(tag(290, 160, '🔄 restarted', C.green), 0.5, 1, 4) +
    text(180, 190, 'the kubelet runs the probes on every container', { size: 11, fill: C.soft, weight: 500 })),

  rolling: () => svg(
    text(80, 20, 'ReplicaSet v1', { size: 11.5, fill: '#b07d00' }) + text(280, 20, 'ReplicaSet v2', { size: 11.5, fill: V2 }) +
    [0, 1, 2].map((i) => during(bee(40 + i * 40, 60, V1), 0, 0.25 + i * 0.25, 8)).join('') +
    [0, 1, 2].map((i) => during(bee(240 + i * 40, 60, V2, { ok: true }), 0.12 + i * 0.25, 1, 8)).join('') +
    arrow(150, 60, 210, 60, { color: C.soft }) +
    during(tag(180, 106, 'v2 pod ready → one v1 pod goes', C.green), 0.12, 0.85, 8) +
    tag(110, 140, 'maxSurge: 1', C.blue) + tag(250, 140, 'maxUnavailable: 0', C.blue) +
    text(180, 176, 'broken new version never ready → rollout stalls → kubectl rollout undo', { size: 10.5, fill: C.soft, weight: 500 })),

  config: () => svg(
    box(14, 20, 150, 120, { stroke: C.teal, width: 2.5 }) + text(89, 38, '🗒️ ConfigMap', { size: 12, fill: C.teal }) +
    text(89, 70, 'GREETING=hello', { size: 11, weight: 500 }) + text(89, 92, 'LOG_LEVEL=info', { size: 11, weight: 500 }) +
    box(196, 20, 150, 120, { stroke: C.orange, width: 2.5 }) + text(271, 38, '🔒 Secret', { size: 12, fill: C.orange }) +
    during(text(271, 76, 'password: czNjcmV0', { size: 11, weight: 500 }) + text(271, 100, '(base64)', { size: 10, fill: C.soft }), 0, 0.5, 6) +
    during(text(271, 76, 'password: s3cret', { size: 11, fill: C.red }) + text(271, 100, 'base64 -d: anyone can read it', { size: 10, fill: C.red }), 0.5, 1, 6) +
    arrow(89, 142, 160, 168, { color: C.teal }) + arrow(271, 142, 200, 168, { color: C.orange }) +
    tag(180, 180, 'env vars or files in the pod', C.blue)),

  job: () => svg(
    box(10, 50, 92, 76, { icon: '🧺', label: 'Job crunch', sub: '6 completions' }) +
    tag(56, 146, 'parallelism 3', C.blue) +
    [0, 1, 2].map((i) => mover(B(JOB, { collar: LAB }), `M 110 ${70 + i * 22} L 220 ${50 + i * 46}`, { dur: 3, begin: i * 0.4 })).join('') +
    [0, 1, 2, 3, 4, 5].map((i) => during(text(250 + (i % 3) * 32, 120 + Math.floor(i / 3) * 26, '✅', { size: 16 }), (i + 1) / 7, 1, 7)).join('') +
    text(282, 96, 'succeeded', { size: 10.5, fill: C.green }) +
    text(180, 186, 'failed pods are retried, up to backoffLimit · CronJob = a Job on a schedule', { size: 10, fill: C.soft, weight: 500 })),

  namespace: () => svg(
    `<rect x="8" y="8" width="160" height="70" rx="10" fill="#fff2f7" stroke="${SHOP}" stroke-width="2" stroke-dasharray="7 4"/>` +
    text(88, 22, 'namespace shop', { size: 11.5, fill: SHOP }) + tag(88, 44, 'Deployment web', SHOP) + tag(88, 64, 'Service web', C.blue) +
    `<rect x="192" y="8" width="160" height="70" rx="10" fill="#effbf9" stroke="${LAB}" stroke-width="2" stroke-dasharray="7 4"/>` +
    text(272, 22, 'namespace lab', { size: 11.5, fill: LAB }) + tag(272, 44, 'Jobs', LAB) + tag(272, 64, 'ResourceQuota cpu: 3', C.orange) +
    comb(40, 130, 'node-1', { n: 4, used: 3 }) + comb(200, 130, 'node-2', { n: 4, used: 3 }) +
    bee(53, 130, V1, { s: 0.75 }) + bee(76, 130, JOB, { s: 0.75, collar: LAB }) + bee(99, 130, V1, { s: 0.75 }) +
    bee(213, 130, JOB, { s: 0.75, collar: LAB }) + bee(236, 130, V1, { s: 0.75 }) + bee(259, 130, JOB, { s: 0.75, collar: LAB }) +
    text(180, 192, 'the fence is names, access and quotas: the nodes are shared', { size: 11, fill: C.soft, weight: 500 })),

  kueue: () => svg(
    `<path d="M 40 70 L 230 70" stroke="${C.line}" stroke-width="22" stroke-linecap="round"/>` +
    [0, 1, 2].map((i) => box(170 - i * 58, 56, 46, 28, { label: `🧺 ${3 - i}`, r: 6, fill: '#fff6dc' })).join('') +
    tag(110, 104, 'suspended: no pods yet', C.orange) +
    `<rect x="244" y="40" width="14" height="64" fill="${C.teal}"/><rect x="314" y="40" width="14" height="64" fill="${C.teal}"/><rect x="244" y="34" width="84" height="12" fill="${C.teal}"/>` +
    text(286, 26, 'quota gate', { size: 11, fill: C.teal }) +
    mover(box(-23, -14, 46, 28, { label: '🧺', r: 6, fill: '#fff6dc' }), 'M 216 70 L 286 70 L 286 150', { dur: 4 }) +
    during(bee(250, 160, JOB, { collar: LAB, s: 0.8 }) + bee(286, 168, JOB, { collar: LAB, s: 0.8 }) + bee(322, 160, JOB, { collar: LAB, s: 0.8 }), 0.75, 1, 4) +
    text(110, 160, 'a whole Job goes in,', { size: 11, fill: C.soft, weight: 500 }) + text(110, 176, 'or it waits', { size: 11, fill: C.soft, weight: 500 })),

  queues: () => svg(
    `<rect x="8" y="14" width="150" height="84" rx="10" fill="#effbf9" stroke="${LAB}" stroke-width="2" stroke-dasharray="7 4"/>` +
    text(83, 28, 'namespace lab', { size: 11, fill: LAB }) + box(22, 40, 122, 46, { label: 'LocalQueue', sub: 'lab-queue', stroke: LAB }) +
    arrow(160, 63, 196, 63, { color: C.teal }) +
    box(200, 30, 150, 70, { label: 'ClusterQueue lab-cq', sub: 'cpu nominalQuota: 3', stroke: C.purple }) +
    arrow(275, 102, 275, 124, { color: C.purple }) +
    box(214, 126, 122, 38, { label: 'ResourceFlavor', sub: 'default-flavor', stroke: C.grey }) +
    box(22, 126, 122, 38, { label: 'Job', sub: 'queue-name: lab-queue', stroke: C.orange }) + arrow(83, 124, 83, 90, { color: C.orange }) +
    text(180, 186, 'Jobs → LocalQueue (namespaced) → ClusterQueue (holds the quota)', { size: 10.5, fill: C.soft, weight: 500 })),

  admission: () => svg(
    box(10, 30, 110, 60, { label: 'Workload', sub: '3 × 500m = 1.5 CPU', stroke: C.orange }) +
    arrow(122, 60, 152, 60) +
    box(156, 30, 100, 60, { label: 'quota free?', sub: 'lab-cq 1.5 / 3', stroke: C.purple }) +
    arrow(258, 60, 288, 60, { color: C.green }) +
    during(tag(310, 60, 'suspend: false', C.green), 0.3, 1, 6) + during(tag(310, 60, 'suspend: true', C.orange), 0, 0.3, 6) +
    during(arrow(310, 76, 310, 112, { color: C.green }) + text(310, 124, 'Job makes pods', { size: 10.5, fill: C.green }), 0.45, 1, 6) +
    during(bee(264, 156, JOB, { collar: LAB, s: 0.8 }) + bee(302, 160, JOB, { collar: LAB, s: 0.8 }) + bee(340, 156, JOB, { collar: LAB, s: 0.8 }), 0.6, 1, 6) +
    text(130, 128, 'the quota is held', { size: 11, fill: C.soft, weight: 500 }) + text(130, 146, 'until the Job finishes', { size: 11, fill: C.soft, weight: 500 })),

  borrowing: () => svg(
    `<rect x="8" y="10" width="344" height="116" rx="12" fill="#f8f5ff" stroke="${C.purple}" stroke-width="2" stroke-dasharray="7 4"/>` +
    text(180, 24, 'cohort "shared"', { size: 11.5, fill: C.purple }) +
    box(22, 36, 150, 80, { label: 'shop-cq', sub: 'quota 3 · using 0', stroke: SHOP }) +
    box(188, 36, 150, 80, { label: 'lab-cq', sub: 'quota 3 · using 3', stroke: LAB }) +
    mover(tag(0, 0, '1.5 CPU', C.purple), 'M 96 100 L 262 100', { dur: 3 }) +
    during(tag(250, 146, 'third Job admitted by borrowing', C.green), 0.5, 1, 6) +
    text(180, 182, 'given back when the borrowed Jobs finish (no preemption by default)', { size: 10.5, fill: C.soft, weight: 500 })),

  hpa: () => svg(
    `<path d="M 40 120 A 60 60 0 0 1 160 120" fill="none" stroke="${C.belt}" stroke-width="16"/>` +
    `<path d="M 40 120 A 60 60 0 0 1 100 60" fill="none" stroke="${C.green}" stroke-width="16"/>` +
    `<path d="M 100 60 A 60 60 0 0 1 160 120" fill="none" stroke="${C.red}" stroke-width="16" opacity="0.6"/>` +
    `<line x1="100" y1="120" x2="100" y2="70" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="-60 100 120;50 100 120;50 100 120;-60 100 120" keyTimes="0;0.4;0.7;1" dur="7s" repeatCount="indefinite"/></line>` +
    text(100, 140, 'CPU use / request', { size: 10.5, fill: C.soft }) + text(100, 40, 'target 50%', { size: 10, fill: C.green }) +
    [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? bee(210 + (i % 3) * 45, 60 + Math.floor(i / 3) * 44, V1, { s: 0.8 })
      : during(bee(210 + (i % 3) * 45, 60 + Math.floor(i / 3) * 44, V1, { s: 0.8 }), 0.45, 0.85, 7))).join('') +
    tag(255, 150, 'ceil(3 × 100% / 50%) = 6', C.purple) +
    text(180, 186, 'checks about every 15 s; scales down slowly', { size: 11, fill: C.soft, weight: 500 })),
};
