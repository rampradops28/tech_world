// The 3D models of the OpenTelemetry district, all built from code in a bright cartoon style: the visitors' gate, the
// little shops (services) with a recorder on each roof (the SDK), the stock cellar (a database), the sorting house (the
// Collector), the watchtower (a small lighthouse) and the wall of screens beside it (the backends: waterfall, gauges,
// diary). Also the moving things (walkers, footprints, span cards) and the drawing of the three screens.
// Generic shapes only: no product logos.
import * as THREE from 'three';
import { box, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow } from '../../engine/helpers.js';
import { makeTextPlane } from '../../engine/labels.js';
import { noAO } from '../../engine/render.js';

const tex = textures;
const css = (c) => '#' + c.toString(16).padStart(6, '0');

// =====================================================================
// ground
// =====================================================================
function flatStrip(w, d, material, x, z, y, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.set(-Math.PI / 2, 0, ry);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.userData.noShadow = true;
  return m;
}

/** The floor, with soft lawns between the shops and sandy paths the visitors walk on. */
export function buildGround(G, paths) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  const lawn = mat(0x9fd98a);
  for (const [x, z, w, d] of [[-21, 18, 12, 8], [21, 18, 12, 8], [25, -3, 6, 7], [-24, 0, 6, 6], [-12, -21, 9, 5]]) g.add(flatStrip(w, d, lawn, x, z, G + 0.012));
  // the paths between the shops' porches
  const sand = mat(0xe9d6a8);
  for (const [a, b] of paths) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    g.add(flatStrip(Math.hypot(dx, dz) + 1.4, 1.5, sand, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, G + 0.018, -Math.atan2(dz, dx)));
  }
  return bake(g);
}

// =====================================================================
// a shop (service): it faces +z; a recorder on the roof (the SDK) blinks when it sends a span
// =====================================================================
const roofGeo = (() => {
  const s = new THREE.Shape([new THREE.Vector2(-2.35, 0), new THREE.Vector2(2.35, 0), new THREE.Vector2(0, 1.5)]);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: false });
  geo.translate(0, 0, -2.7);
  geo.rotateY(Math.PI / 2);
  return geo;
})();

export function buildService(G, color, title) {
  const g = new THREE.Group();
  const walls = mat(0xfff4e2), trim = mat(color), dark = MATS.darkSteel();
  g.add(box(5.6, 0.25, 4.6, MATS.concrete(), 0, G + 0.125, 0));
  g.add(box(5, 3, 4, walls, 0, G + 1.75, 0));
  g.add(box(5.1, 0.2, 4.1, trim, 0, G + 3.3, 0));
  const roof = new THREE.Mesh(roofGeo, mat(color, { map: withRepeat(tex.corrugated().map, 2, 1) }));
  roof.position.y = G + 3.4;
  g.add(roof);
  // door, awning and windows
  g.add(box(1.3, 2.0, 0.08, dark, 0, G + 1.25, 2.02));
  g.add(box(1.0, 1.75, 0.04, mat(0x2b4a6b), 0, G + 1.15, 2.07));
  g.add(box(2.4, 0.12, 1.1, trim, 0, G + 2.55, 2.5));
  const win = MATS.glow(0xffe3a3, 0.45);
  for (const x of [-1.7, 1.7]) {
    g.add(box(1.0, 0.9, 0.05, win, x, G + 1.9, 2.02));
    g.add(box(1.15, 0.08, 0.12, dark, x, G + 1.42, 2.05));
  }
  for (const s of [-1, 1]) g.add(box(0.05, 0.9, 1.4, win, s * 2.52, G + 1.9, 0));
  const sign = makeTextPlane(title, { height: 0.62, fontSize: 52, bg: css(color), pad: 18 });
  sign.scale.setScalar(Math.min(1, 4.2 / sign.userData.width));
  sign.position.set(0, G + 3.0, 2.08);
  g.add(sign);
  // the recorder on the roof: a small box with an aerial and a lamp of its own (it blinks, so it is not shared)
  g.add(box(0.8, 0.5, 0.6, MATS.paintedSteel(0x5a6b82), 1.3, G + 4.45, 0.6));
  g.add(cylinder(0.03, 1.0, MATS.steel(), 1.55, G + 5.1, 0.6, 8));
  const lampMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), lampMat);
  lamp.position.set(1.55, G + 5.65, 0.6);
  lamp.userData.keep = true;
  g.add(lamp);
  shadows(g);
  bake(g);
  return { group: g, lampMat, sdk: new THREE.Vector3(1.55, G + 5.7, 0.6) };
}

/** The visitors' gate: an arch where requests come from. */
export function buildGate(G) {
  const g = new THREE.Group();
  const post = MATS.paintedSteel(0x2f6fd6);
  for (const x of [-2.2, 2.2]) {
    g.add(box(0.5, 4, 0.5, post, x, G + 2, 0));
    g.add(box(0.9, 0.3, 0.9, MATS.concrete(), x, G + 0.15, 0));
  }
  g.add(box(5.2, 0.7, 0.6, post, 0, G + 4.2, 0));
  const sign = makeTextPlane('👥 Visitors come in here', { height: 0.5, fontSize: 48, bg: '#1f55b8', pad: 14 });
  sign.scale.setScalar(Math.min(1, 4.8 / sign.userData.width));
  sign.position.set(0, G + 4.2, 0.31);
  g.add(sign);
  g.add(box(5, 0.05, 0.05, MATS.glow(0xffd24d, 1.4), 0, G + 3.82, 0.3));
  shadows(g);
  return bake(g);
}

/** The stock cellar (a database): a stack of discs with glowing rings. */
export function buildDatabase(G) {
  const g = new THREE.Group();
  const body = mat(0x6d86a8), ring = MATS.glow(0x7fe3ff, 1.2);
  for (let i = 0; i < 3; i++) {
    g.add(cylinder(1.1, 0.75, body, 0, G + 0.45 + i * 0.85, 0, 28));
    g.add(cylinder(1.13, 0.08, ring, 0, G + 0.86 + i * 0.85, 0, 28));
  }
  g.add(cylinder(1.1, 0.12, mat(0x8fa6c6), 0, G + 2.6, 0, 28));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the sorting house (the Collector): a funnel in (receivers), a crate tray (batch processor), a chute out (exporters)
// =====================================================================
export function buildCollector(G) {
  const g = new THREE.Group();
  const body = mat(0xdfe8f2), teal = mat(0x14a697), dark = MATS.darkSteel();
  g.add(box(6.4, 0.25, 5.4, MATS.concrete(), 0, G + 0.125, 0));
  g.add(box(6, 3.6, 5, body, 0, G + 2.05, 0));
  g.add(box(6.2, 0.35, 5.2, teal, 0, G + 4.0, 0));
  // three bays on the front: in · sort · out
  for (const [x, c] of [[-2, 0x3d9bff], [0, 0xff9f1c], [2, 0x2fb36d]]) {
    g.add(box(1.6, 2.2, 0.06, mat(c), x, G + 1.55, 2.53));
    g.add(box(1.3, 1.6, 0.04, mat(0x2b3444), x, G + 1.35, 2.57));
  }
  // the funnel on the left (receivers): spans drop in here
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.35, 1.3, 20, 1, true), mat(0x3d9bff, { side: THREE.DoubleSide }));
  funnel.position.set(-2.2, G + 4.9, 0.6);
  g.add(funnel);
  g.add(cylinder(0.35, 0.6, mat(0x3d9bff), -2.2, G + 4.1, 0.6, 16));
  // the tray on the roof (batch processor): a crate fills up here
  g.add(box(2.2, 0.15, 1.6, dark, 0.6, G + 4.25, 0.6));
  for (const [w, d, x, z] of [[2.2, 0.08, 0.6, -0.2], [2.2, 0.08, 0.6, 1.4], [0.08, 1.6, -0.5, 0.6], [0.08, 1.6, 1.7, 0.6]]) g.add(box(w, 0.4, d, mat(0xc79a62), x, G + 4.5, z));
  // the chute at the back right (exporters)
  const chute = box(0.9, 0.9, 2.4, mat(0x2fb36d), 2.2, G + 4.6, -1.3);
  chute.rotation.x = -0.35;
  g.add(chute);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xff9f1c, emissive: 0xff9f1c, emissiveIntensity: 0.5, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), lampMat);
  lamp.position.set(-0.6, G + 4.5, 2.2);
  lamp.userData.keep = true;
  g.add(lamp);
  shadows(g);
  bake(g);
  return {
    group: g, lampMat,
    inPoint: new THREE.Vector3(-2.2, G + 5.4, 0.6),
    trayPoint: new THREE.Vector3(0.6, G + 4.6, 0.6),
    outPoint: new THREE.Vector3(2.2, G + 5.2, -2.4),
  };
}

// =====================================================================
// the watchtower: the foot of the lighthouse, standing in the hall and rising through the ceiling
// =====================================================================
/**
 * The watchtower's foot: a striped column, centred on (0, 0), from the floor to the hall's ceiling (16.5 up).
 * It matches the lighthouse wrapper's own tower (radius 9, tapering by 3.2 over 46, bands 46/7 high) and is a little
 * thinner, so it hides inside that tower, and stands in for it if the wrapper ever stops reaching the floor.
 */
export function buildTowerBase(G) {
  const g = new THREE.Group();
  const white = mat(0xf7f5ef), red = mat(0xe8463c), dark = MATS.darkSteel();
  const R = (y) => 8.85 - 3.2 * y / 46, BAND = 46 / 7, TOP = 16.5;
  for (let i = 0, y0 = 0; y0 < TOP; i++, y0 += BAND) {
    const y1 = Math.min(TOP, y0 + BAND);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R(y1), R(y0), y1 - y0, 40), i % 2 ? red : white);
    m.position.y = G + (y0 + y1) / 2;
    g.add(m);
  }
  g.add(cylinder(9.3, 0.4, MATS.concrete(), 0, G + 0.2, 0, 40));
  // a door round the back, and portholes
  g.add(box(2.0, 3.0, 0.6, dark, 0, G + 1.7, -9.0));
  g.add(box(1.6, 2.6, 0.2, mat(0x2b4a6b), 0, G + 1.5, -9.25));
  const win = MATS.glow(0xffd98a, 0.5);
  for (const a of [-2.1, 2.1, Math.PI]) {
    const r = R(10) + 0.15;
    const p = box(1.0, 1.4, 0.3, win, Math.sin(a) * r, G + 10, Math.cos(a) * r);
    p.rotation.y = a;
    g.add(p);
  }
  shadows(g);
  return bake(g);
}

/** A frame for a screen of w × h: a dark border with two arms reaching back to the tower. Faces +z. */
export function buildScreenFrame(w, h) {
  const g = new THREE.Group();
  const dark = mat(0x33415a);
  g.add(box(w + 0.5, h + 0.5, 0.25, dark, 0, 0, -0.16));
  for (const x of [-w / 3, w / 3]) g.add(box(0.35, 0.35, 2.0, MATS.darkSteel(), x, 0, -1.2));
  g.add(box(w + 0.7, 0.18, 0.5, MATS.darkSteel(), 0, h / 2 + 0.3, -0.05));
  shadows(g);
  return bake(g);
}

/** A screen: a canvas on a plane, facing +z. Draw on `g2d`, then set `tex.needsUpdate`. */
export function makeScreen(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round(px * h / w);
  const g2d = canvas.getContext('2d');
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  mesh.userData.keep = true;
  noAO.add(mesh);
  return { mesh, canvas, g2d, tex: t, W: canvas.width, H: canvas.height };
}

// =====================================================================
// moving things: walkers (requests), footprints (a trace's path), span cards and crates
// =====================================================================
const bodyGeo = new THREE.ConeGeometry(0.42, 1.3, 14);
const headGeo = new THREE.SphereGeometry(0.3, 14, 10);
const lanternGeo = new THREE.SphereGeometry(0.13, 10, 8);
const skin = mat(0xffd9b0);

/** A little visitor (one request). setColor(c) paints its coat and lantern in its trace's colour. */
export function makeWalker() {
  const g = new THREE.Group();
  const coat = ownMat(0xbbbbbb);
  const glow = ownMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.2 });
  const body = new THREE.Mesh(bodyGeo, coat);
  body.position.y = 0.65;
  const head = new THREE.Mesh(headGeo, skin);
  head.position.y = 1.55;
  const lantern = new THREE.Mesh(lanternGeo, glow);
  lantern.position.set(0.38, 0.85, 0.15);
  for (const m of [body, head]) m.castShadow = true;
  g.add(body, head, lantern);
  g.userData.keep = true;
  g.setColor = (c) => { coat.color.setHex(c); glow.color.setHex(c); glow.emissive.setHex(c); };
  return g;
}

/** A pool of footprints in one draw call: each a small flat oval in its trace's colour, shrinking as it fades. */
export function makeFootprints(n) {
  const geo = new THREE.CircleGeometry(0.16, 10);
  geo.scale(0.62, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false });
  const im = new THREE.InstancedMesh(geo, material, n);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < n; i++) { im.setMatrixAt(i, zero); im.setColorAt(i, white); }
  im.frustumCulled = false;
  im.renderOrder = 3;
  im.userData.keep = true;
  noAO.add(im);
  return im;
}

const cardGeo = new THREE.BoxGeometry(0.55, 0.08, 0.4);
const crateGeo = new THREE.BoxGeometry(0.95, 0.65, 0.95);
const cardMats = new Map();
/** A span card (one span on its way), or a crate (a batch of spans), in a trace's colour. */
export function makeCard(color, crate = false) {
  const key = color + (crate ? 'c' : '');
  if (!cardMats.has(key)) {
    cardMats.set(key, crate
      ? mat(0xffffff, { map: tex.parcel(color, []).map })
      : nightGlow(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.5 }), 0.7));
  }
  const m = new THREE.Mesh(crate ? crateGeo : cardGeo, cardMats.get(key));
  m.castShadow = crate;
  return m;
}

// =====================================================================
// drawing the three screens
// =====================================================================
const UIF = '"Segoe UI", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function title(g, s, x, y, color = '#ffffff', size = 34) {
  g.font = `700 ${size}px ${UIF}`;
  g.fillStyle = color;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

/**
 * The trace waterfall. `d`: { trace: { id, color, spans }, live, note, focus (a span), svcColors, ms (ms per lab second) }.
 * Spans are drawn as a tree under their parents; a span whose parent has not arrived (yet) is drawn at the top level.
 */
export function drawWaterfall(s, d) {
  const g = s.g2d, W = s.W, H = s.H;
  g.fillStyle = '#0f1626';
  g.fillRect(0, 0, W, H);
  title(g, '👣 Trace waterfall (traces backend)', 28, 40);
  const t = d.trace;
  if (!t || !t.spans.length) {
    title(g, 'Waiting for the first trace…', 28, H / 2, '#8fa1bd', 40);
    s.tex.needsUpdate = true;
    return;
  }
  g.font = `600 26px ${MONO}`;
  g.textAlign = 'right';
  g.fillStyle = css(t.color);
  g.fillText(`trace ${t.id.slice(0, 16)}…  ${d.live ? '● live' : '📌 pinned'}`, W - 28, 40);
  // the tree, depth first, children in start order
  const ids = new Set(t.spans.map((x) => x.spanId));
  const kids = new Map();
  const roots = [];
  for (const sp of t.spans) {
    if (sp.parentId && ids.has(sp.parentId)) {
      if (!kids.has(sp.parentId)) kids.set(sp.parentId, []);
      kids.get(sp.parentId).push(sp);
    } else roots.push(sp);
  }
  const rows = [];
  const walk = (sp, depth) => {
    rows.push({ sp, depth });
    (kids.get(sp.spanId) ?? []).sort((a, b) => a.start - b.start).forEach((c) => walk(c, depth + 1));
  };
  roots.sort((a, b) => a.start - b.start).forEach((r) => walk(r, 0));
  const t0 = Math.min(...t.spans.map((x) => x.start)), t1 = Math.max(...t.spans.map((x) => x.end));
  const span = Math.max(0.001, t1 - t0);
  const BX0 = 560, BX1 = W - 150, ROW = 50, Y0 = 92;
  // time axis
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 2;
  g.font = `500 20px ${UIF}`;
  g.fillStyle = '#8fa1bd';
  g.textAlign = 'center';
  for (let k = 0; k <= 4; k++) {
    const x = BX0 + (BX1 - BX0) * k / 4;
    g.beginPath(); g.moveTo(x, Y0 - 8); g.lineTo(x, Y0 + rows.length * ROW); g.stroke();
    g.fillText(`${Math.round(span * d.ms * k / 4)} ms`, x, Y0 + rows.length * ROW + 18);
  }
  rows.slice(0, 10).forEach(({ sp, depth }, i) => {
    const y = Y0 + i * ROW;
    if (i % 2) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(16, y, W - 32, ROW); }
    const x = 28 + depth * 26;
    const color = d.svcColors[sp.svc] ?? 0x8f9aa8;
    rr(g, x, y + 15, 20, 20, 5);
    g.fillStyle = css(color);
    g.fill();
    g.textAlign = 'left';
    g.font = `600 23px ${UIF}`;
    g.fillStyle = '#ffffff';
    g.fillText(sp.name, x + 30, y + 22);
    g.font = `500 16px ${UIF}`;
    g.fillStyle = '#8fa1bd';
    g.fillText(`${sp.service} · ${sp.kind}${sp.parentId && !ids.has(sp.parentId) ? ' · parent not here' : ''}`, x + 30, y + 41);
    const bx = BX0 + (BX1 - BX0) * (sp.start - t0) / span;
    const bw = Math.max(5, (BX1 - BX0) * (sp.end - sp.start) / span);
    rr(g, bx, y + 12, bw, 26, 6);
    g.fillStyle = sp.status === 'ERROR' ? '#e5484d' : css(color);
    g.fill();
    for (const ev of sp.events) {
      const ex = BX0 + (BX1 - BX0) * (ev.t - t0) / span;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(ex, y + 15); g.lineTo(ex + 7, y + 25); g.lineTo(ex, y + 35); g.lineTo(ex - 7, y + 25); g.closePath(); g.fill();
    }
    g.font = `600 19px ${UIF}`;
    g.fillStyle = sp.status === 'ERROR' ? '#ff8a8d' : '#d6e0ef';
    g.fillText(`${Math.round((sp.end - sp.start) * d.ms)} ms${sp.status === 'ERROR' ? ' ✖' : ''}`, Math.min(bx + bw + 8, W - 140), y + 25);
  });
  // the focus span's attributes
  const f = d.focus;
  const fy = H - 112;
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(16, fy - 18, W - 32, 124);
  if (f) {
    g.textAlign = 'left';
    g.font = `700 20px ${UIF}`;
    g.fillStyle = f.status === 'ERROR' ? '#ff8a8d' : '#9fd0ff';
    g.fillText(`${f.name} · ${f.kind} · status ${f.status}${f.events.length ? ` · events: ${f.events.map((e) => e.name).join(', ')}` : ''}`, 30, fy);
    g.font = `500 19px ${MONO}`;
    g.fillStyle = '#d6e0ef';
    const attrs = [['service.name', f.service], ...Object.entries(f.attrs)].map(([k, v]) => `${k}=${typeof v === 'string' ? `"${v}"` : v}`);
    const lines = [];
    let line = '';
    for (const a of attrs) {
      if ((line + a).length > 112) { lines.push(line); line = ''; }
      line += (line ? '   ' : '') + a;
    }
    lines.push(line);
    lines.slice(0, 3).forEach((l, i) => g.fillText(l, 30, fy + 28 + i * 25));
  }
  if (d.note) {
    g.textAlign = 'right';
    g.font = `500 18px ${UIF}`;
    g.fillStyle = '#ffd27a';
    g.fillText(d.note, W - 28, 70);
  }
  s.tex.needsUpdate = true;
}

/**
 * The gauges: request rate, error rate and requests in flight, and the request-duration histogram with p50/p95/p99.
 * `d`: { rate, errPct, inflight, buckets: [{ le, n }], p50, p95, p99, rateHist, errHist, series (or null), ms }.
 */
export function drawGauges(s, d) {
  const g = s.g2d, W = s.W, H = s.H;
  g.fillStyle = '#101a2b';
  g.fillRect(0, 0, W, H);
  title(g, '📊 Gauges (metrics backend)', 28, 40);
  const tile = (x, w, label, value, unit, color, hist, max) => {
    rr(g, x, 76, w, 196, 16);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fill();
    g.textAlign = 'left';
    g.font = `600 22px ${UIF}`;
    g.fillStyle = '#9fb0c8';
    g.fillText(label, x + 18, 102);
    g.font = `800 58px ${UIF}`;
    g.fillStyle = color;
    g.fillText(value, x + 18, 156);
    g.font = `600 22px ${UIF}`;
    g.fillStyle = '#9fb0c8';
    g.fillText(unit, x + 18, 196);
    if (hist?.length > 1) {
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      hist.forEach((v, i) => {
        const px = x + 18 + (w - 36) * i / (hist.length - 1), py = 258 - 44 * Math.min(1, v / max);
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      });
      g.stroke();
    }
  };
  const tw = (W - 56 - 32) / 3;
  tile(28, tw, 'R · request rate', d.rate.toFixed(1), 'requests / s', '#7fd3ff', d.rateHist, Math.max(4, ...d.rateHist));
  tile(28 + tw + 16, tw, 'E · errors', `${Math.round(d.errPct)}%`, 'of requests failed', d.errPct >= 5 ? '#ff6b6e' : '#7ee2a8', d.errHist, 100);
  tile(28 + (tw + 16) * 2, tw, 'in flight now', String(d.inflight), 'up-down counter', '#ffd27a', null, 1);
  // D: the histogram
  const hx = 28, hy = 300, hw = W - 56, hh = H - hy - 24;
  rr(g, hx, hy, hw, hh, 16);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fill();
  g.textAlign = 'left';
  g.font = `600 22px ${UIF}`;
  g.fillStyle = '#9fb0c8';
  g.fillText('D · request duration (histogram buckets)', hx + 18, hy + 26);
  const n = d.buckets.length, max = Math.max(1, ...d.buckets.map((b) => b.n));
  const bw = (hw - 60) / n;
  d.buckets.forEach((b, i) => {
    const h = (hh - 120) * b.n / max;
    const x = hx + 30 + i * bw;
    rr(g, x + 6, hy + hh - 44 - h, bw - 12, Math.max(2, h), 6);
    g.fillStyle = i >= 4 ? '#ff9f6b' : '#7fd3ff';
    g.fill();
    g.font = `600 18px ${UIF}`;
    g.fillStyle = '#9fb0c8';
    g.textAlign = 'center';
    g.fillText(b.le === Infinity ? '> 2.5 s' : `≤ ${b.le >= 1000 ? `${b.le / 1000} s` : `${b.le} ms`}`, x + bw / 2, hy + hh - 22);
    if (b.n) { g.fillStyle = '#ffffff'; g.fillText(String(b.n), x + bw / 2, hy + hh - 56 - h); }
  });
  g.textAlign = 'right';
  g.font = `700 22px ${UIF}`;
  g.fillStyle = '#ffffff';
  const fmt = (v) => (v == null ? '—' : `${Math.round(v)} ms`);
  g.fillText(`p50 ${fmt(d.p50)}   p95 ${fmt(d.p95)}   p99 ${fmt(d.p99)}`, hx + hw - 18, hy + 26);
  if (d.series != null) {
    g.font = `700 20px ${UIF}`;
    g.fillStyle = d.series > 50 ? '#ff6b6e' : '#9fb0c8';
    g.fillText(`time series: ${d.series}`, hx + hw - 18, hy + 54);
  }
  s.tex.needsUpdate = true;
}

/** The diary (logs). `d`: { lines: [{ time, level, svc, msg, traceId, spanId }], selected, ids (trace ids on?) }. */
export function drawDiary(s, d) {
  const g = s.g2d, W = s.W, H = s.H;
  g.fillStyle = '#f7f0dc';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#e8463c';
  g.fillRect(64, 0, 3, H);
  title(g, '📒 Diary (logs backend)', 84, 40, '#3a2f1e');
  const LH = 47;
  g.strokeStyle = 'rgba(80,110,160,0.25)';
  g.lineWidth = 2;
  for (let y = 84; y < H; y += LH) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  d.lines.slice(-12).forEach((l, i) => {
    const y = 84 + i * LH;
    if (d.selected && l.traceId === d.selected) { g.fillStyle = 'rgba(255,214,80,0.45)'; g.fillRect(68, y + 2, W - 72, LH - 4); }
    g.textAlign = 'left';
    g.font = `500 17px ${MONO}`;
    g.fillStyle = '#6b5a3e';
    g.fillText(l.time, 84, y + 15);
    g.font = `700 17px ${MONO}`;
    g.fillStyle = l.level === 'ERROR' ? '#d32f2f' : l.level === 'WARN' ? '#e07b00' : '#2e7d32';
    g.fillText(l.level, 240, y + 15);
    g.fillStyle = '#3a2f1e';
    g.font = `600 17px ${MONO}`;
    g.fillText(`${l.svc}: ${l.msg}`.slice(0, 44), 312, y + 15);
    g.font = `500 15px ${MONO}`;
    g.fillStyle = l.traceId ? '#2f5fb8' : '#9a8a6a';
    g.fillText(l.traceId ? `trace_id=${l.traceId.slice(0, 16)}…  span_id=${l.spanId}` : 'trace_id=(none)  span_id=(none)', 84, y + 36);
  });
  if (!d.ids) {
    g.textAlign = 'right';
    g.font = `700 18px ${UIF}`;
    g.fillStyle = '#d32f2f';
    g.fillText('trace ids are OFF: lines cannot be followed', W - 20, 66);
  }
  s.tex.needsUpdate = true;
}
