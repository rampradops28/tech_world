// The animated diagram on each S3 Storage lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, parcel, mover, blink, during, cross } from '../../engine/diagram.js';

const PRE = { photos: '#e53935', videos: '#8e24aa', logs: '#fb8c00', thumbs: '#14a697' };
const B = (color) => parcel(0, 0, color);

/** A bucket (a pail) with a label, its top left corner at (x, y). */
function pail(x, y, w, h, label, { stroke = C.blue } = {}) {
  return `<path d="M ${x} ${y} L ${x + w} ${y} L ${x + w - 12} ${y + h} L ${x + 12} ${y + h} Z" fill="#eef5ff" stroke="${stroke}" stroke-width="2.5"/>` +
    `<path d="M ${x + 6} ${y} Q ${x + w / 2} ${y - 34} ${x + w - 6} ${y}" fill="none" stroke="${C.soft}" stroke-width="2"/>` +
    text(x + w / 2, y + h + 12, label, { size: 11, fill: stroke });
}

/** A pass (presigned URL ticket) centred on (x, y). */
function pass(x, y, label = '🎫 PUT', color = C.orange) {
  return `<rect x="${x - 26}" y="${y - 12}" width="52" height="24" rx="4" fill="#fff6dd" stroke="${color}" stroke-width="2" stroke-dasharray="4 2"/>` +
    text(x, y + 1, label, { size: 10, fill: C.ink });
}

/** A key label: monospace-ish text on a white strip. */
function label(x, y, s, color = C.ink) {
  const w = 12 + s.length * 6.2;
  return `<rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="4" fill="#ffffff" stroke="${C.line}" stroke-width="1.5"/>` +
    text(x, y + 1, s, { size: 10.5, fill: color, weight: 600 });
}

/** A line of code-ish text, left-aligned. */
const code = (x, y, s, fill = C.ink) => text(x, y, s, { size: 10.5, anchor: 'start', fill, weight: 600 });

export const diagrams = {
  overview: () => svg(
    box(8, 70, 66, 58, { icon: '🧑‍💻', label: 'Visitor' }) +
    pail(132, 64, 110, 92, 'bucket "photo-app-uploads"') +
    parcel(160, 100, PRE.photos) + parcel(188, 100, PRE.videos) + parcel(216, 100, PRE.logs) +
    parcel(174, 128, PRE.thumbs) + parcel(202, 128, PRE.photos) +
    arrow(76, 88, 128, 88, { color: C.green }) + text(102, 78, 'PUT', { size: 10.5, fill: C.green }) +
    arrow(128, 116, 76, 116, { color: C.blue }) + text(102, 128, 'GET', { size: 10.5, fill: C.blue }) +
    mover(B(PRE.photos), 'M 76 88 L 188 100', { dur: 2.6 }) +
    mover(B(PRE.videos), 'M 188 100 L 60 116', { dur: 2.6, begin: 1.3 }) +
    box(276, 70, 76, 58, { icon: '🔑', label: 'key + data', sub: '+ metadata' }) +
    text(180, 190, 'whole files over HTTP · no folders · no editing in place', { size: 11, fill: C.soft, weight: 500 })),

  bucket: () => svg(
    pail(30, 54, 140, 100, 'photo-app-uploads · eu-west-1') +
    parcel(70, 96, PRE.photos) + parcel(100, 96, PRE.videos) + parcel(130, 96, PRE.logs) + parcel(85, 126, PRE.thumbs) + parcel(115, 126, PRE.photos) +
    box(204, 26, 148, 140, { stroke: C.blue }) + text(278, 42, 'set per bucket', { size: 11.5, fill: C.blue }) +
    ['🔒 access policy', '🗂️ versioning', '📅 lifecycle rules', '🔐 encryption', '🌐 CORS', '🔔 events'].map((s, i) => code(216, 64 + i * 18, s)).join('') +
    text(180, 190, 'names are global: 3–63 chars, a-z 0-9 . -', { size: 11, fill: C.soft, weight: 500 })),

  object: () => svg(
    `<rect x="128" y="60" width="104" height="80" rx="8" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>` +
    `<rect x="172" y="60" width="16" height="80" fill="${PRE.photos}"/>` +
    text(64, 52, 'key', { size: 12, fill: C.purple }) + text(64, 68, 'photos/cat-1.jpg', { size: 10.5, fill: C.ink, weight: 500 }) +
    text(64, 112, 'data', { size: 12, fill: C.purple }) + text(64, 128, '2.4 MB of bytes', { size: 10.5, fill: C.ink, weight: 500 }) +
    text(298, 52, 'metadata', { size: 12, fill: C.purple }) + text(298, 68, 'image/jpeg', { size: 10.5, fill: C.ink, weight: 500 }) +
    text(298, 112, 'user metadata', { size: 12, fill: C.purple }) + text(298, 128, 'uploaded-by', { size: 10.5, fill: C.ink, weight: 500 }) +
    arrow(108, 66, 126, 72, { color: C.purple }) + arrow(108, 118, 126, 112, { color: C.purple }) +
    arrow(252, 66, 234, 72, { color: C.purple }) + arrow(252, 118, 234, 112, { color: C.purple }) +
    tag(180, 164, 'read and written by bucket + key', C.blue) +
    text(180, 190, 'one PUT up to 5 GiB · bigger files go in parts', { size: 11, fill: C.soft, weight: 500 })),

  key: () => svg(
    text(90, 20, 'what is stored (flat)', { size: 11.5, fill: C.blue }) +
    ['logs/app-1.log', 'photos/2026/beach.jpg', 'photos/cat-1.jpg', 'photos/dog.jpg', 'videos/holiday.mp4'].map((k, i) => label(90, 44 + i * 26, k)).join('') +
    text(272, 20, 'what tools show', { size: 11.5, fill: C.teal }) +
    code(222, 46, '📁 logs/') + code(222, 70, '📁 photos/', C.red) + code(238, 94, '📁 2026/') + code(238, 118, '🖼️ cat-1.jpg') + code(238, 142, '🖼️ dog.jpg') + code(222, 166, '📁 videos/') +
    blink(`<rect x="38" y="70" width="44" height="52" rx="4" fill="none" stroke="${C.red}" stroke-width="2"/>`) +
    arrow(160, 96, 212, 96, { color: C.soft, dash: true }) +
    text(180, 192, '"folders" are just shared prefixes of the keys', { size: 11, fill: C.purple })),

  verbs: () => svg(
    [['PUT', 'store it whole', C.green, '📦→'], ['GET', 'bytes + metadata', C.blue, '←📦'], ['HEAD', 'metadata only', C.purple, '🏷️'], ['DELETE', 'remove it', C.red, '🗑️']].map(([v, d, col, ic], i) => {
      const x = 8 + i * 88;
      return box(x, 30, 80, 112, { stroke: col, width: 3 }) + text(x + 40, 50, v, { size: 14, fill: col, weight: 800 }) +
        emoji(x + 40, 86, ic, 24) + text(x + 40, 122, d, { size: 10, weight: 500 });
    }).join('') +
    tag(180, 166, 'GET of a missing key → 404 NoSuchKey', C.red) +
    text(180, 190, 'reading never removes; DELETE without versioning is final', { size: 11, fill: C.soft, weight: 500 })),

  list: () => svg(
    code(10, 18, '--delimiter /', C.purple) +
    box(10, 28, 160, 120, { stroke: C.purple }) +
    ['CommonPrefixes:', '  logs/', '  photos/', '  thumbs/', '  videos/'].map((s, i) => code(20, 46 + i * 20, s, i ? C.ink : C.purple)).join('') +
    code(190, 18, '--prefix photos/ --delimiter /', C.blue) +
    box(190, 28, 162, 120, { stroke: C.blue }) +
    ['Contents:', '  photos/beach.jpg', '  photos/cat-1.jpg', '  photos/dog.jpg', 'CommonPrefixes:', '  photos/2026/'].map((s, i) => code(198, 44 + i * 18, s, i === 0 || i === 4 ? C.blue : C.ink)).join('') +
    during(tag(260, 166, 'next page: continuation token', C.teal), 0.5, 1, 5) +
    text(180, 190, 'sorted, at most 1,000 keys per page', { size: 11, fill: C.soft, weight: 500 })),

  metadata: () => svg(
    `<rect x="24" y="60" width="96" height="76" rx="8" fill="#e0b27a" stroke="#b88550" stroke-width="2"/>` +
    `<rect x="64" y="60" width="14" height="76" fill="${PRE.photos}"/>` +
    `<rect x="150" y="24" width="200" height="136" rx="8" fill="#fffdf4" stroke="${C.line}" stroke-width="2"/>` +
    code(160, 42, 'Content-Type: image/jpeg', C.blue) + code(160, 62, 'Content-Length: 2457600') + code(160, 82, 'Last-Modified: 29 Dec 2026') +
    code(160, 102, 'ETag: "9b2cf535…"') + code(160, 122, 'StorageClass: STANDARD') + code(160, 142, 'x-amz-meta-uploaded-by: user-42', C.purple) +
    arrow(122, 98, 146, 98, { color: C.soft }) +
    text(72, 156, 'HEAD = just this note', { size: 10.5, fill: C.purple }) +
    text(180, 186, 'fixed once written: to change it, copy the object onto itself', { size: 10.5, fill: C.soft, weight: 500 })),

  wholeobject: () => svg(
    label(70, 30, 'photos/cat-1.jpg') +
    during(parcel(70, 90, PRE.photos, { w: 48, h: 38, label: 'old' }), 0, 0.45, 5) +
    during(parcel(70, 90, PRE.thumbs, { w: 48, h: 38, label: 'new' }), 0.45, 1, 5) +
    mover(parcel(0, 0, PRE.thumbs, { w: 40, h: 30 }), 'M 300 90 L 70 90', { dur: 5 }) +
    tag(250, 58, 'PUT whole again', C.green) +
    cross(250, 132, 12) + text(250, 160, 'no edit, no append', { size: 10.5, fill: C.red }) +
    text(180, 192, 'readers see all-old or all-new · last writer wins', { size: 11, fill: C.soft, weight: 500 })),

  consistency: () => svg(
    box(10, 40, 70, 56, { icon: '✍️', label: 'Writer' }) + box(10, 116, 70, 56, { icon: '👀', label: 'Reader' }) +
    pail(146, 62, 92, 78, 'bucket') +
    arrow(82, 68, 142, 88, { color: C.green }) + text(110, 64, 'PUT v2', { size: 10.5, fill: C.green }) +
    during(tag(110, 104, '✓ 200', C.green), 0.25, 1, 5) +
    during(arrow(142, 120, 82, 140, { color: C.blue }) + text(110, 150, 'GET', { size: 10.5, fill: C.blue }), 0.45, 1, 5) +
    during(tag(300, 140, 'gets v2, always', C.green), 0.6, 1, 5) +
    parcel(192, 104, PRE.thumbs, { label: 'v2' }) +
    text(300, 70, 'since Dec 2020', { size: 12, fill: C.purple }) +
    text(180, 192, 'after a write succeeds, every later read sees it', { size: 11, fill: C.soft, weight: 500 })),

  presigned: () => svg(
    box(8, 26, 92, 60, { icon: '🧑‍💼', label: 'Your server', sub: 'signs' }) +
    box(8, 120, 92, 60, { icon: '🧑‍💻', label: 'Browser' }) +
    pail(250, 74, 96, 80, 'bucket') +
    mover(pass(0, 0), 'M 54 88 L 54 116', { dur: 2.5 }) +
    `<rect x="112" y="24" width="128" height="62" rx="6" fill="#fff6dd" stroke="${C.orange}" stroke-width="2" stroke-dasharray="4 2"/>` +
    code(118, 38, 'PUT photos/cat-1.jpg') + code(118, 54, 'X-Amz-Expires=900') + code(118, 70, 'X-Amz-Signature=…', C.purple) +
    arrow(102, 150, 246, 128, { color: C.green }) +
    mover(B(PRE.photos), 'M 102 150 L 290 116', { dur: 2.5, begin: 1.2 }) +
    text(180, 192, 'signer\'s permissions · expires (SigV4: at most 7 days)', { size: 11, fill: C.soft, weight: 500 })),

  direct: () => svg(
    text(90, 16, 'through the server', { size: 11.5, fill: C.red }) +
    box(6, 30, 50, 40, { label: '🧑‍💻' }) + box(66, 30, 60, 40, { label: '🧑‍💼', stroke: C.red }) + box(136, 30, 40, 40, { label: '🪣' }) +
    arrow(56, 50, 64, 50, { color: C.red }) + arrow(126, 50, 134, 50, { color: C.red }) +
    blink(tag(96, 86, 'every byte twice', C.red)) +
    text(270, 16, 'direct with a pass', { size: 11.5, fill: C.green }) +
    box(196, 30, 50, 40, { label: '🧑‍💻' }) + box(256, 30, 50, 40, { label: '🧑‍💼', stroke: C.green }) + box(316, 104, 40, 40, { label: '🪣' }) +
    arrow(246, 44, 254, 44, { color: C.soft, dash: true }) + arrow(254, 58, 246, 58, { color: C.orange }) +
    arrow(224, 72, 316, 122, { color: C.green }) +
    mover(B(PRE.videos), 'M 224 72 L 334 122', { dur: 2.2 }) +
    tag(282, 86, 'signs only', C.green) +
    text(180, 172, 'the server never carries the file: no bottleneck', { size: 11.5, fill: C.purple }) +
    text(180, 192, 'then check what arrived (HEAD or an upload event)', { size: 10.5, fill: C.soft, weight: 500 })),

  cors: () => svg(
    box(8, 66, 96, 64, { icon: '🧑‍💻', label: 'app.example.com' }) +
    pail(256, 70, 92, 76, 'bucket') +
    arrow(106, 84, 252, 84, { color: C.purple, dash: true }) + text(180, 74, '1 OPTIONS (preflight)', { size: 10.5, fill: C.purple }) +
    during(arrow(252, 104, 106, 104, { color: C.green }) + text(180, 116, '✓ origin allowed', { size: 10.5, fill: C.green }) +
      arrow(106, 132, 252, 132, { color: C.green }) + text(180, 144, '2 PUT with the pass', { size: 10.5, fill: C.green }), 0, 0.5, 6) +
    during(cross(180, 118, 14) + text(180, 150, 'no CORS rule: browser blocks it', { size: 10.5, fill: C.red }), 0.5, 1, 6) +
    tag(180, 176, 'AllowedOrigins · AllowedMethods · AllowedHeaders', C.blue)),

  private: () => svg(
    pail(236, 60, 104, 86, 'private bucket') +
    box(8, 26, 96, 44, { label: '🧑‍💻 + 🎫 pass' }) + box(8, 128, 96, 44, { label: '🚶 no pass' }) +
    arrow(106, 48, 232, 88, { color: C.green }) + tag(170, 52, '200 OK', C.green) +
    arrow(106, 150, 200, 128, { color: C.red }) + cross(208, 124, 10) + blink(tag(160, 172, '403 AccessDenied', C.red)) +
    tag(288, 24, '🛡️ Block Public Access: ON', C.purple) +
    text(288, 172, 'public policies ignored', { size: 10.5, fill: C.purple })),

  multipart: () => svg(
    text(64, 18, 'parts, any order', { size: 11, fill: C.blue }) +
    [3, 1, 4, 2].map((n, i) => mover(parcel(0, 0, PRE.videos, { label: `part ${n}` }), `M 20 ${40 + i * 34} L 160 ${40 + i * 34}`, { dur: 3, begin: i * 0.6 })).join('') +
    `<rect x="170" y="30" width="60" height="136" rx="8" fill="#fff6dd" stroke="${C.line}" stroke-width="2"/>` + text(200, 22, 'bench', { size: 10.5, fill: C.soft }) +
    [1, 2, 3, 4].map((n) => parcel(200, 30 + n * 28, PRE.videos, { w: 30, h: 18 })).join('') +
    arrow(234, 98, 268, 98, { color: C.green }) + text(250, 86, 'complete', { size: 10, fill: C.green }) +
    parcel(312, 98, PRE.videos, { w: 56, h: 46, label: 'one object' }) +
    text(180, 186, 'parts ≥ 5 MiB (not the last) · up to 10,000 parts', { size: 11, fill: C.soft, weight: 500 })),

  versioning: () => svg(
    label(180, 18, 'photos/cat-1.jpg') +
    parcel(70, 70, PRE.photos, { w: 36, h: 28, faded: true, label: 'v1' }) +
    parcel(140, 70, PRE.photos, { w: 36, h: 28, faded: true, label: 'v2' }) +
    parcel(210, 70, PRE.photos, { w: 36, h: 28, label: 'v3' }) +
    during(`<rect x="262" y="58" width="40" height="26" rx="4" fill="${C.red}"/>` + text(282, 72, '🚩', { size: 13 }) + text(282, 100, 'delete marker', { size: 9.5, fill: C.red }), 0.5, 1, 6) +
    text(140, 112, 'noncurrent ←', { size: 10.5, fill: C.soft }) + text(240, 112, '→ current', { size: 10.5, fill: C.soft }) +
    during(tag(180, 140, 'GET → v3', C.green), 0, 0.5, 6) + during(tag(180, 140, 'GET → 404, but v1–v3 are kept', C.red), 0.5, 1, 6) +
    text(180, 168, 'unversioned → enabled ⇄ suspended (never off again)', { size: 10.5, fill: C.purple }) +
    text(180, 190, 'every version is stored and billed', { size: 10.5, fill: C.soft, weight: 500 })),

  lifecycle: () => svg(
    `<line x1="20" y1="60" x2="340" y2="60" stroke="${C.line}" stroke-width="3"/>` +
    [[20, 'day 0', 'STANDARD', C.blue], [130, 'day 30', 'GLACIER_IR', C.teal], [250, 'day 120', 'expire', C.red]].map(([x, d, s, col]) =>
      `<circle cx="${x + 10}" cy="60" r="6" fill="${col}"/>` + text(x + 10, 40, d, { size: 11 }) + tag(x + 40, 84, s, col)).join('') +
    mover(B(PRE.logs), 'M 30 60 L 140 60 L 260 60 L 270 100', { dur: 6 }) +
    text(180, 124, 'logs/ only (Filter: Prefix logs/)', { size: 11, fill: C.purple }) +
    code(20, 150, '+ noncurrent versions: delete 30 days after replaced') +
    code(20, 168, '+ incomplete multipart uploads: abort after 7 days') +
    text(180, 192, 'rules run in the background, about once a day', { size: 10.5, fill: C.soft, weight: 500 })),

  classes: () => svg(
    [['STANDARD', 'hot · default', '🔥', C.orange], ['STANDARD_IA', 'min 30 days', '🌤️', C.yellow], ['GLACIER_IR', 'ms · min 90 d', '❄️', C.teal], ['GLACIER / DEEP', 'restore first', '🧊', C.blue]].map(([n, s, ic, col], i) => {
      const x = 6 + i * 88;
      return box(x, 34, 82, 104, { stroke: col, width: 3 }) + emoji(x + 41, 62, ic, 24) + text(x + 41, 94, n, { size: 9.5, fill: col, weight: 800 }) + text(x + 41, 116, s, { size: 9.5, weight: 500 });
    }).join('') +
    arrow(20, 160, 340, 160, { color: C.soft }) + text(60, 176, 'store: dearer', { size: 10, fill: C.red }) + text(300, 176, 'store: cheaper', { size: 10, fill: C.green }) +
    text(180, 194, 'colder = cheaper to keep, dearer or slower to read', { size: 10.5, fill: C.soft, weight: 500 })),

  encryption: () => svg(
    box(10, 40, 96, 60, { icon: '🧑‍💻', label: 'plain bytes' }) +
    pail(140, 60, 90, 76, 'bucket') + emoji(185, 98, '🔒', 28) +
    arrow(108, 70, 138, 84, { color: C.green }) + text(122, 60, 'HTTPS', { size: 10, fill: C.green }) +
    box(258, 26, 96, 54, { label: 'SSE-S3', sub: 'default since 2023', stroke: C.blue }) +
    box(258, 92, 96, 54, { label: 'SSE-KMS', sub: 'your key · logged', stroke: C.purple }) +
    during(arrow(232, 98, 256, 60, { color: C.blue }), 0, 0.5, 5) + during(arrow(232, 98, 256, 118, { color: C.purple }) + emoji(306, 160, '🗝️', 18), 0.5, 1, 5) +
    text(180, 188, 'readers allowed to read get plain bytes back', { size: 11, fill: C.soft, weight: 500 })),

  etag: () => svg(
    [['single PUT · SSE-S3', '"9b2cf535…"', '= MD5 of bytes ✓', C.green], ['multipart · 6 parts', '"d41d8cd9…-6"', 'not the file\'s MD5', C.orange], ['SSE-KMS', '"1f3a77c0…"', 'not an MD5', C.red]].map(([a, b, c, col], i) => {
      const y = 20 + i * 52;
      return box(8, y, 344, 44, { stroke: col }) + code(18, y + 14, a, C.soft) + code(18, y + 32, `ETag ${b}`) + text(296, y + 22, c, { size: 10.5, fill: col });
    }).join('') +
    text(180, 186, 'changes when content changes · use checksums for integrity', { size: 10.5, fill: C.soft, weight: 500 })),

  events: () => svg(
    pail(10, 70, 92, 76, 'bucket') + parcel(56, 106, PRE.photos, { label: 'photos/…' }) +
    box(146, 66, 70, 50, { icon: '📨', label: 'SQS queue' }) +
    box(262, 60, 90, 62, { icon: '🧑‍🔧', label: 'worker' }) +
    arrow(104, 92, 142, 92, { color: C.orange }) + arrow(218, 92, 258, 92, { color: C.orange }) +
    mover(emoji(0, 0, '🔔', 16), 'M 104 92 L 300 92', { dur: 2.6 }) +
    arrow(300, 124, 80, 160, { color: C.teal, dash: true }) + tag(200, 162, 'thumbs/… (outside the filter)', C.teal) +
    tag(180, 30, 's3:ObjectCreated:* · prefix photos/', C.purple) +
    text(180, 192, 'at least once, not always in order', { size: 10.5, fill: C.soft, weight: 500 })),
};
