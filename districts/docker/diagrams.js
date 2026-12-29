// The animated diagram on each Docker lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, bracket, cross } from '../../engine/diagram.js';

const IMG = { blue: '#1e88e5', red: '#e53935', green: '#43a047', navy: '#3f51b5', grey: '#6d7f99' };

/** A shipping container: a box with ribs, a status lamp and a label. */
function crate(x, y, w, h, color, { label = '', lamp = C.green, faded = false } = {}) {
  let s = `<g opacity="${faded ? 0.35 : 1}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${color}" stroke="#00000033" stroke-width="1.5"/>`;
  for (let rx = x + 7; rx < x + w - 4; rx += 7) s += `<line x1="${rx}" y1="${y + 3}" x2="${rx}" y2="${y + h - 3}" stroke="#ffffff40" stroke-width="2"/>`;
  if (lamp) s += `<circle cx="${x + w - 8}" cy="${y - 3}" r="4" fill="${lamp}"/>`;
  s += '</g>';
  if (label) s += text(x + w / 2, y + h / 2, label, { size: 10.5, fill: '#fff', weight: 700 });
  return s;
}

/** A layer slab of an image stack. */
function slab(x, y, w, h, color, label = '', fg = '#fff') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${color}"/>` + (label ? text(x + w / 2, y + h / 2 + 0.5, label, { size: 10, fill: fg, weight: 600 }) : '');
}

/** A ship hull seen from the side, with a deck at y. */
function hull(x, y, w, color = '#d84a3a') {
  return `<path d="M ${x} ${y} L ${x + w} ${y} L ${x + w - 14} ${y + 22} L ${x + 8} ${y + 22} Z" fill="${color}"/>` +
    `<rect x="${x}" y="${y - 2}" width="${w}" height="4" fill="#1d2f4f"/>`;
}

const water = (y, h = 200) => `<rect x="0" y="${y}" width="360" height="${h - y}" fill="#d7ecfb"/>`;

/** A few lines of code in a dark box. `hl` = indexes to highlight. */
function code(x, y, w, lines, { hl = [], size = 10.5, lh = 15 } = {}) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${lines.length * lh + 12}" rx="8" fill="#1d2742"/>`;
  lines.forEach((l, i) => {
    if (hl.includes(i)) s += `<rect x="${x + 4}" y="${y + 6 + i * lh}" width="${w - 8}" height="${lh}" rx="3" fill="#ff9f1c55"/>`;
    s += `<text x="${x + 10}" y="${y + 6 + i * lh + lh / 2}" font-size="${size}" fill="#f4f7ff" font-family="Consolas, monospace" dominant-baseline="middle">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  });
  return s;
}

export const diagrams = {
  overview: () => svg(
    `<rect x="14" y="20" width="150" height="140" rx="12" fill="#f6f8fb" stroke="${C.line}" stroke-width="2"/>` + text(89, 34, 'virtual machine', { size: 11, fill: C.soft }) +
    box(26, 44, 126, 26, { label: 'app', r: 6 }) + box(26, 74, 126, 26, { label: 'guest OS + kernel', r: 6, fill: '#ffe9e9' }) +
    box(26, 104, 126, 24, { label: 'hypervisor', r: 6, fill: '#f1f3f6' }) + text(89, 146, 'boots a whole OS', { size: 10, fill: C.red }) +
    `<rect x="196" y="20" width="150" height="140" rx="12" fill="#f4f8ff" stroke="${C.blue}" stroke-width="2"/>` + text(271, 34, 'container', { size: 11, fill: C.blue }) +
    crate(208, 46, 60, 34, IMG.blue, { label: 'app' }) + crate(276, 46, 60, 34, IMG.green, { label: 'app' }) +
    tag(271, 96, 'namespaces · cgroups', C.purple) + box(208, 108, 128, 24, { label: 'shared host kernel', r: 6, fill: '#e9f7ef' }) +
    text(271, 146, 'just a fenced-off process', { size: 10, fill: C.green }) +
    text(180, 186, 'no second kernel: a container starts in about a second', { size: 11, fill: C.soft, weight: 500 })),

  image: () => svg(
    slab(20, 112, 110, 26, IMG.grey, 'python:3.12-slim') + slab(20, 88, 110, 22, C.teal, 'packages') + slab(20, 68, 110, 18, IMG.blue, 'your code') +
    text(75, 54, 'image (read-only)', { size: 11.5, fill: C.ink }) + text(75, 156, '🏷️ shop:1.0', { size: 11, fill: C.soft }) +
    arrow(138, 100, 178, 60, { color: C.soft }) + arrow(138, 100, 178, 100, { color: C.soft }) + arrow(138, 100, 178, 140, { color: C.soft }) +
    [40, 84, 128].map((y, i) => crate(184, y, 74, 30, IMG.blue, { label: ['web', 'web2', 'web3'][i] }) +
      `<rect x="264" y="${y + 4}" width="80" height="22" rx="4" fill="#fff7e6" stroke="${C.orange}" stroke-dasharray="4 3"/>` + text(304, y + 15, 'writable layer', { size: 9.5, fill: C.orange })).join('') +
    text(180, 186, 'one image → many identical containers, each with its own writes', { size: 11, fill: C.soft, weight: 500 })),

  dockerfile: () => svg(
    code(14, 18, 216, ['FROM python:3.12-slim', 'WORKDIR /app', 'ENV PYTHONUNBUFFERED=1', 'COPY requirements.txt .', 'RUN pip install -r requirements.txt', 'COPY . .', 'EXPOSE 8000', 'CMD ["python", "app.py"]'], { size: 9.5, lh: 18 }) +
    [['base image', 27, IMG.grey], ['work folder', 45], ['setting', 63], ['layer', 81, C.teal], ['layer', 99, C.teal], ['layer', 117, C.teal], ['docs only!', 135, C.red], ['start command', 153]].map(([t, y, col]) =>
      text(300, y + 6, t, { size: 10.5, fill: col ?? C.soft })).join('') +
    mover(`<polygon points="-6,-6 6,0 -6,6" fill="${C.orange}"/>`, 'M 236 33 L 236 177', { dur: 4.8 }) +
    text(180, 192, 'top to bottom, one step per line', { size: 11, fill: C.soft, weight: 500 })),

  build: () => svg(
    box(10, 60, 84, 70, { icon: '📁', label: 'context', sub: 'the "." folder' }) + arrow(96, 95, 126, 95) +
    `<rect x="132" y="22" width="8" height="150" fill="${C.yellow}"/><rect x="132" y="22" width="120" height="8" fill="${C.yellow}"/>` +
    `<line x1="214" y1="30" x2="214" y2="60" stroke="${C.ink}" stroke-width="2"/>` +
    slab(170, 148, 90, 22, IMG.grey, 'FROM') + slab(170, 126, 90, 20, C.teal, 'RUN') +
    mover(slab(-45, -9, 90, 18, IMG.blue, 'COPY'), 'M 215 66 L 215 115', { dur: 2.4 }) +
    arrow(268, 140, 296, 140) + tag(324, 140, 'shop:1.1', C.blue) +
    text(180, 192, 'docker build -t shop:1.1 .', { size: 11.5, fill: C.purple })),

  run: () => svg(
    slab(14, 120, 70, 22, IMG.grey) + slab(14, 100, 70, 18, C.teal) + slab(14, 84, 70, 14, IMG.blue) + text(49, 156, 'image shop:1.1', { size: 10.5, fill: C.soft }) +
    arrow(92, 110, 150, 110) + text(121, 98, 'docker run', { size: 10.5, fill: C.purple }) +
    water(140) + hull(160, 132, 180) +
    mover(crate(-30, -15, 60, 30, IMG.blue, { lamp: C.green }), 'M 210 30 L 210 115', { dur: 2.6 }) +
    crate(260, 100, 60, 30, IMG.blue, { label: 'web' }) +
    text(180, 186, '-d background · --name · -e KEY=value · --env-file', { size: 10.5, fill: C.soft, weight: 500 })),

  ports: () => svg(
    water(110) + `<rect x="0" y="96" width="120" height="14" fill="#c9d1db"/>` + text(60, 86, 'host: port 8080', { size: 11, fill: C.ink }) +
    hull(170, 110, 170) + crate(220, 74, 80, 34, IMG.blue, { label: ':8000' }) +
    during(`<line x1="118" y1="98" x2="220" y2="98" stroke="#c79a62" stroke-width="7"/>` +
      mover(emoji(0, 0, '🧍', 16), 'M 40 86 L 118 86 L 214 86', { dur: 2.2 }) + tag(170, 60, '-p 8080:8000', C.green), 0, 0.5, 6) +
    during(mover(emoji(0, 0, '🧍', 16), 'M 40 86 L 112 86 L 40 86', { dur: 2.2 }) + blink(tag(170, 60, 'not published', C.red)) +
      cross(130, 98, 8), 0.5, 1, 6) +
    text(180, 150, 'host port → container port', { size: 12 }) +
    text(180, 172, 'EXPOSE only documents; -p publishes', { size: 11, fill: C.soft, weight: 500 }) +
    text(180, 190, 'the app must listen on 0.0.0.0 inside', { size: 10.5, fill: C.soft, weight: 500 })),

  lifecycle: () => svg(
    tag(50, 40, 'created', C.grey) + arrow(84, 40, 116, 40) + tag(160, 40, '▶ running', C.green) + arrow(198, 40, 236, 40) + tag(280, 40, '■ stopped', C.orange) +
    `<path d="M 280 52 Q 220 92 160 52" fill="none" stroke="${C.soft}" stroke-width="2"/>` + text(220, 88, 'docker start', { size: 10, fill: C.soft }) +
    text(220, 28, 'docker stop', { size: 10, fill: C.soft }) + arrow(280, 54, 280, 112) + tag(280, 124, '🗑️ removed', C.red) + text(310, 88, 'rm', { size: 10, fill: C.soft }) +
    crate(30, 98, 90, 34, IMG.blue, { label: '📄📄📄' }) + text(75, 146, 'files kept while stopped', { size: 10.5, fill: C.green }) +
    text(280, 146, 'files gone with it', { size: 10.5, fill: C.red }) +
    tag(180, 176, 'docker logs -f web · docker ps -a', C.blue)),

  layers: () => svg(
    text(90, 16, 'good order', { size: 11.5, fill: C.green }) + text(270, 16, 'bad order', { size: 11.5, fill: C.red }) +
    [['FROM', IMG.grey], ['COPY requirements', C.green], ['RUN pip install', C.green], ['COPY . .', C.orange], ['CMD', C.orange]].map(([t, col], i) =>
      slab(24, 160 - i * 30, 132, 26, col, t)).join('') +
    [['FROM', IMG.grey], ['COPY . .', C.orange], ['RUN pip install', C.orange], ['CMD', C.orange]].map(([t, col], i) =>
      slab(204, 160 - i * 30, 132, 26, col, t)).join('') +
    blink(tag(90, 62, '✏️ code edit', C.orange)) + blink(tag(270, 92, '✏️ code edit', C.orange)) +
    text(180, 196, '🟩 from cache   🟧 run again (and everything above it)', { size: 10.5, fill: C.soft, weight: 500 }), 204),

  dockerignore: () => svg(
    [['app.py', C.blue, 0], ['requirements.txt', C.blue, 1], ['.git/', C.grey, 2], ['debug.log', C.grey, 3], ['.env 🔑', C.red, 4]].map(([t, col, i]) =>
      tag(60, 30 + i * 30, t, col)).join('') +
    `<rect x="150" y="20" width="16" height="150" rx="4" fill="${C.purple}"/>` + text(158, 182, '.dockerignore', { size: 10.5, fill: C.purple }) +
    mover(tag(0, 0, 'app.py', C.blue), 'M 120 30 L 290 70', { dur: 2.4 }) +
    mover(tag(0, 0, 'debug.log', C.grey), 'M 110 120 L 145 120', { dur: 2.4, begin: 1.2 }) +
    box(230, 60, 110, 70, { icon: '🏗️', label: 'builder', sub: 'small context' }) +
    text(260, 160, 'no secrets, no junk,', { size: 10.5, fill: C.soft }) + text(260, 175, 'no needless cache misses', { size: 10.5, fill: C.soft })),

  entrypoint: () => svg(
    text(90, 18, 'CMD ["python", "app.py"]', { size: 11, fill: C.ink }) + text(270, 18, 'ENTRYPOINT ["python", "app.py"]', { size: 10.5, fill: C.ink }) +
    tag(90, 48, 'docker run shop --debug', C.blue) + tag(270, 48, 'docker run shop --debug', C.blue) +
    arrow(90, 60, 90, 88) + arrow(270, 60, 270, 88) +
    box(20, 92, 140, 44, { label: '--debug', sub: 'replaces the command', stroke: C.red }) + blink(tag(90, 156, 'exec failed (127)', C.red)) +
    box(200, 92, 140, 44, { label: 'python app.py --debug', sub: 'appended as arguments', stroke: C.green }) + tag(270, 156, 'runs ✓', C.green) +
    text(180, 190, 'CMD = default · ENTRYPOINT = fixed', { size: 11, fill: C.soft, weight: 500 })),

  tags: () => svg(
    slab(30, 120, 80, 30, IMG.blue, 'sha256:3f2a…') + slab(140, 120, 80, 30, IMG.red, 'sha256:9c41…') + slab(250, 120, 80, 30, IMG.green, 'sha256:b7e0…') +
    tag(70, 104, 'shop:1.0', C.blue) + tag(180, 104, 'shop:1.1', C.red) + tag(290, 104, 'shop:1.2', C.green) +
    during(tag(180, 70, 'shop:latest', C.purple) + arrow(180, 80, 180, 94, { color: C.purple }), 0, 0.5, 6) +
    during(tag(290, 70, 'shop:latest', C.purple) + arrow(290, 80, 290, 94, { color: C.purple }), 0.5, 1, 6) +
    text(180, 30, 'tags move · digests never change', { size: 12, fill: C.ink }) +
    text(180, 172, '"latest" is only the default tag name', { size: 11, fill: C.soft, weight: 500 }) +
    text(180, 190, 'pin exact content with name@sha256:…', { size: 10.5, fill: C.soft, weight: 500 })),

  registry: () => svg(
    box(8, 64, 86, 70, { icon: '🏗️', label: 'build host' }) + box(138, 30, 90, 110, { icon: '📚', label: 'registry', stroke: C.blue, width: 3 }) +
    box(272, 20, 80, 60, { icon: '🚢', label: 'Ship B' }) + box(272, 108, 80, 60, { icon: '🚢', label: 'Ship C' }) +
    arrow(96, 99, 134, 99, { color: C.blue }) + text(115, 86, 'push', { size: 10.5, fill: C.blue }) +
    arrow(230, 70, 268, 52, { color: C.teal }) + arrow(230, 110, 268, 136, { color: C.teal }) + text(250, 92, 'pull', { size: 10.5, fill: C.teal }) +
    mover(slab(-14, -7, 28, 14, IMG.blue), 'M 96 99 L 140 99', { dur: 2 }) +
    tag(180, 166, 'only missing layers travel ("Layer already exists")', C.purple) +
    text(180, 190, 'docker login · docker tag · docker push · docker pull', { size: 10.5, fill: C.soft, weight: 500 })),

  volumes: () => svg(
    water(120) + hull(40, 112, 150) +
    during(crate(70, 76, 80, 34, IMG.blue, { label: 'web' }) + `<path d="M 150 96 Q 200 80 238 104" fill="none" stroke="${C.blue}" stroke-width="4"/>`, 0, 0.45, 6) +
    during(crate(70, 76, 80, 34, IMG.blue, { faded: true, lamp: null }) + cross(110, 92, 16) + text(110, 60, 'docker rm', { size: 10.5, fill: C.red }), 0.45, 0.72, 6) +
    during(crate(70, 76, 80, 34, IMG.red, { label: 'new web' }) + `<path d="M 150 96 Q 200 80 238 104" fill="none" stroke="${C.blue}" stroke-width="4"/>`, 0.72, 1, 6) +
    `<rect x="236" y="84" width="44" height="58" rx="10" fill="${C.blue}"/>` + text(258, 113, '🛢️', { size: 16 }) + text(258, 156, 'shopdata', { size: 11, fill: C.blue }) +
    text(300, 50, 'the barrel stays', { size: 10.5, fill: C.green }) +
    text(180, 186, '-v shopdata:/app/data  (named volume)  ·  -v "$(pwd)":/app  (bind mount)', { size: 9.8, fill: C.soft, weight: 500 })),

  restart: () => svg(
    water(120) + hull(110, 112, 140) + crate(140, 76, 80, 34, IMG.blue, { label: 'web', lamp: null }) +
    during(`<circle cx="212" cy="73" r="5" fill="${C.green}"/>`, 0, 0.35, 6) +
    during(`<circle cx="212" cy="73" r="5" fill="${C.red}"/>` + tag(180, 50, '💥 exit 1', C.red), 0.35, 0.6, 6) +
    during(`<circle cx="212" cy="73" r="5" fill="${C.orange}"/>` + tag(180, 50, '🔁 restarting…', C.orange), 0.6, 0.8, 6) +
    during(`<circle cx="212" cy="73" r="5" fill="${C.green}"/>` + tag(180, 50, 'back ✓', C.green), 0.8, 1, 6) +
    [['no', 'stays down'], ['on-failure', 'only if exit ≠ 0'], ['always', 'any exit'], ['unless-stopped', 'unless you stopped it']].map(([p, d], i) =>
      text(i < 2 ? 50 : 310, 30 + (i % 2) * 40, p, { size: 11, fill: C.purple }) + text(i < 2 ? 50 : 310, 44 + (i % 2) * 40, d, { size: 9.5, fill: C.soft, weight: 500 })).join('') +
    text(180, 186, 'docker run --restart unless-stopped …', { size: 11, fill: C.soft, weight: 500 })),

  multistage: () => svg(
    text(84, 16, 'stage "build"', { size: 11, fill: C.soft }) +
    slab(24, 120, 120, 50, IMG.grey, 'python:3.12 (~1 GB)') + slab(24, 96, 120, 22, C.orange, 'compilers, headers') + slab(24, 74, 120, 20, C.teal, '/venv (packages)') +
    text(276, 16, 'final stage', { size: 11, fill: C.blue }) +
    slab(216, 146, 120, 24, IMG.grey, 'python:3.12-slim') + slab(216, 124, 120, 20, C.teal, '/venv') + slab(216, 108, 120, 14, IMG.blue, 'app') +
    mover(slab(-30, -8, 60, 16, C.teal), 'M 84 84 Q 180 30 276 134', { dur: 2.8 }) + text(180, 46, 'COPY --from=build', { size: 10.5, fill: C.purple }) +
    cross(84, 108, 12) + text(276, 92, 'only this ships ✓', { size: 11, fill: C.green }) +
    text(180, 190, 'build tools stay behind: smaller image, fewer packages', { size: 10.5, fill: C.soft, weight: 500 })),

  security: () => svg(
    crate(24, 40, 120, 50, IMG.blue, { label: '👑 root' }) + text(84, 106, 'a break-out = root on the host', { size: 10, fill: C.red }) +
    crate(216, 40, 120, 50, IMG.green, { label: '👤 uid 10001' }) + text(276, 106, 'USER 10001: much less power', { size: 10, fill: C.green }) +
    box(60, 128, 240, 40, { icon: '', label: '🔍 scan: packages ↔ known CVEs', stroke: C.purple }) +
    mover(`<rect x="-30" y="-2" width="60" height="4" fill="${C.purple}" opacity="0.6"/>`, 'M 180 132 L 180 166', { dur: 1.6 }) +
    text(180, 188, 'small base · non-root · no secrets in layers', { size: 10.5, fill: C.soft, weight: 500 })),

  healthcheck: () => svg(
    crate(30, 70, 100, 44, IMG.navy, { label: 'db', lamp: null }) +
    mover(emoji(0, 0, '🩺', 18), 'M 160 92 L 136 92', { dur: 1.2 }) +
    during(tag(250, 50, '⏳ starting', C.orange), 0, 0.33, 6) +
    during(tag(250, 50, '❤️ healthy', C.green), 0.33, 0.7, 6) +
    during(tag(250, 50, '💔 unhealthy', C.red), 0.7, 1, 6) +
    text(250, 84, 'every interval: run the test', { size: 10.5, fill: C.soft }) +
    text(250, 102, 'retries fails in a row → unhealthy', { size: 10.5, fill: C.soft }) +
    text(250, 120, 'one pass → healthy', { size: 10.5, fill: C.soft }) +
    tag(180, 158, 'unhealthy is reported, not restarted', C.purple) +
    text(180, 186, 'pg_isready · curl -f · python -c urlopen(…)', { size: 10.5, fill: C.soft, weight: 500 })),

  compose: () => svg(
    code(10, 14, 150, ['services:', '  web:', '    build: .', '    ports: ["8080:8000"]', '  db:', '    image: postgres:17', 'volumes:', '  dbdata:'], { size: 9.5, lh: 16 }) +
    arrow(166, 80, 196, 80) + text(181, 66, 'up -d', { size: 10.5, fill: C.purple }) +
    water(130) + hull(200, 122, 150, '#2f9e5b') +
    `<rect x="208" y="78" width="134" height="44" rx="6" fill="none" stroke="${C.teal}" stroke-width="2" stroke-dasharray="5 3"/>` +
    crate(214, 86, 58, 30, IMG.blue, { label: 'web' }) + crate(278, 86, 58, 30, IMG.navy, { label: 'db' }) +
    text(275, 66, 'network shop_default', { size: 10, fill: C.teal }) +
    `<rect x="300" y="150" width="34" height="34" rx="8" fill="${C.blue}"/>` + text(317, 167, '🛢️', { size: 13 }) +
    text(110, 168, 'down: containers + network go', { size: 10.5, fill: C.ink }) + text(110, 186, 'named volumes stay (unless -v)', { size: 10.5, fill: C.green })),

  network: () => svg(
    `<rect x="40" y="40" width="280" height="100" rx="16" fill="#effbf9" stroke="${C.teal}" stroke-width="2" stroke-dasharray="6 4"/>` +
    text(180, 54, 'network shop_default', { size: 11, fill: C.teal }) +
    crate(70, 76, 80, 40, IMG.blue, { label: 'web' }) + crate(210, 76, 80, 40, IMG.navy, { label: 'db' }) +
    arrow(152, 96, 206, 96, { color: C.teal }) + mover(tag(0, 0, 'db:5432', C.teal), 'M 160 80 L 200 80', { dur: 2 }) +
    crate(140, 156, 80, 30, IMG.red, { label: 'other', lamp: C.grey }) + cross(180, 146, 9) +
    text(300, 172, 'other network:', { size: 10, fill: C.soft }) + text(300, 186, 'cannot reach', { size: 10, fill: C.soft }) +
    text(60, 172, 'DNS: name → container', { size: 10, fill: C.soft })),

  dependson: () => svg(
    text(180, 16, 'condition: service_healthy', { size: 12, fill: C.teal }) +
    crate(40, 40, 90, 40, IMG.navy, { label: 'db', lamp: null }) + crate(230, 40, 90, 40, IMG.blue, { label: 'web', lamp: null }) +
    during(`<circle cx="122" cy="37" r="5" fill="${C.orange}"/><circle cx="312" cy="37" r="5" fill="${C.grey}"/>` + tag(275, 98, '⏳ waiting', C.orange), 0, 0.5, 6) +
    during(`<circle cx="122" cy="37" r="5" fill="${C.green}"/><circle cx="312" cy="37" r="5" fill="${C.green}"/>` + tag(275, 98, '▶ started', C.green) + tag(85, 98, '❤️ healthy', C.green), 0.5, 1, 6) +
    arrow(134, 60, 226, 60, { color: C.teal }) +
    text(180, 130, 'service_started (or a plain list): start order only', { size: 10.5, fill: C.ink }) +
    text(180, 150, 'web may connect before db is ready → connection refused', { size: 10.5, fill: C.red }) +
    bracket(40, 320, 162, 'apps should still retry their connections', C.purple)),
};
