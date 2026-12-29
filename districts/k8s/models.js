// The 3D models of the Kubernetes district, all built from code in a bright cartoon style: honeycomb nodes, worker
// bees (pods), the hive office (control plane), the landing pad, the Deployment dial, the Service signpost, the
// autoscaler gauge, notice boards, task baskets (Jobs), queue gates (Kueue) and the low fences of the team yards.
import * as THREE from 'three';
import { box, cylinder, mat, ownMat, MATS, instanced, shadows, bake, textures, withRepeat, nightGlow } from '../../engine/helpers.js';
import { makeTextPlane } from '../../engine/labels.js';

const tex = textures;
const HONEY = 0xf7b733, WAX = 0xffd66b, WOOD = 0xc98b4a, DARK = 0x3a3326;

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// =====================================================================
// ground and yards
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xfff4dc, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  g.add(floor);
  // the two team yards (namespaces) are lawns; the landing pad and the path are paving
  const grass = tex.grass();
  for (const [x, z, w, d] of [[-19, 5.75, 14, 8.5], [16, 5.75, 20, 8.5]]) {
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(0xffffff, { map: withRepeat(grass.map, w / 4, d / 4) }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(x, G + 0.012, z);
    g.add(lawn);
  }
  const pave = tex.paving();
  const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 22), mat(0xffffff, { map: withRepeat(pave.map, 2, 7) }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(-8, G + 0.01, 1);
  g.add(path);
  g.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.userData.noShadow = true; } });
  return bake(g);
}

/** A low picket fence round a w x d yard centred on (0, 0), open in the middle of one side ('left' or 'right'). */
export function buildYardFence(w, d, color, open) {
  const g = new THREE.Group();
  const posts = [], rails = [];
  const side = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 0.5));
    for (let i = 0; i <= n; i++) posts.push([x1 + (x2 - x1) * i / n, 0.45, z1 + (z2 - z1) * i / n]);
    for (const y of [0.3, 0.7]) rails.push([(x1 + x2) / 2, y, (z1 + z2) / 2, Math.atan2(-(z2 - z1), x2 - x1), len, 1, 1]);
  };
  const W = w / 2, D = d / 2, gap = 1.8;
  side(-W, -D, W, -D);
  side(-W, D, W, D);
  for (const s of [-1, 1]) {
    const x = s * W;
    if ((open === 'left' && s < 0) || (open === 'right' && s > 0)) { side(x, -D, x, -gap); side(x, gap, x, D); } else side(x, -D, x, D);
  }
  g.add(instanced(new THREE.BoxGeometry(0.1, 0.9, 0.1), mat(0xfffaf0), posts));
  g.add(instanced(new THREE.BoxGeometry(1, 0.08, 0.06), mat(color), rails));
  shadows(g);
  return g;
}

// =====================================================================
// a honeycomb (node): 8 hexagonal cells on a raised wooden frame
// =====================================================================
export const CELL_TOP = 1.68;          // height of a cell's rim above the ground
const CELLS = [];
for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) CELLS.push([-2.85 + i * 1.9 + (r ? 0.45 : -0.45), r ? 0.85 : -0.85]);

export function buildComb(G) {
  const g = new THREE.Group();
  const wood = mat(WOOD);
  for (const [x, z] of [[-3.9, -1.6], [3.9, -1.6], [-3.9, 1.6], [3.9, 1.6]]) g.add(box(0.25, 1.1, 0.25, wood, x, G + 0.55, z));
  g.add(box(8.6, 0.28, 3.9, wood, 0, G + 1.18, 0));
  for (const s of [-1, 1]) g.add(box(8.8, 0.36, 0.2, mat(0xa56d35), 0, G + 1.4, s * 2.0));
  const cupGeo = new THREE.CylinderGeometry(0.86, 0.86, 0.38, 6);
  const innerGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.02, 6);
  const cups = CELLS.map(([x, z]) => [x, G + CELL_TOP - 0.19, z, Math.PI / 6]);
  g.add(instanced(cupGeo, mat(HONEY), cups));
  g.add(instanced(innerGeo, mat(0xc7841c), CELLS.map(([x, z]) => [x, G + CELL_TOP + 0.005, z, Math.PI / 6])));
  // the kubelet's little hut at the right-hand end, with a status lamp
  g.add(box(1.1, 1.2, 1.1, mat(0xfff1cf), 5.0, G + 0.6, 0.9));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.7, 4), mat(0xd9603b));
  roof.position.set(5.0, G + 1.55, 0.9);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.add(box(0.4, 0.6, 0.04, MATS.darkGlass(), 5.0, G + 0.5, 1.46));
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.6 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), lampMat);
  lamp.position.set(5.0, G + 2.05, 0.9);
  lamp.userData.keep = true;
  g.add(lamp);
  shadows(g);
  bake(g);
  return { group: g, lampMat, cells: CELLS.map(([x, z]) => new THREE.Vector3(x, G + CELL_TOP, z)) };
}

// =====================================================================
// a worker bee (pod): striped body, dark head, flapping wings, a status light and a namespace collar
// =====================================================================
let stripeTex = null;
const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.42, 6, 14);
const headGeo = new THREE.SphereGeometry(0.22, 14, 10);
const lightGeo = new THREE.SphereGeometry(0.08, 10, 8);
const collarGeo = new THREE.TorusGeometry(0.29, 0.05, 6, 18);
const wingGeo = new THREE.SphereGeometry(0.3, 12, 6);
const wingMat = () => mat(0xffffff, { transparent: true, opacity: 0.55, roughness: 0.2, envMapIntensity: 0.6 });

/** The body's material for a colour: the same dark stripes, tinted. Shared per colour. */
export function beeBodyMaterial(color) {
  stripeTex ??= canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a3326';
    for (const y of [20, 36]) g.fillRect(0, y, w, 8);
  });
  return mat(color, { map: stripeTex });
}

export function makeBee(color, collarColor) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, beeBodyMaterial(color));
  body.rotation.z = Math.PI / 2;
  g.add(body);
  const head = new THREE.Mesh(headGeo, mat(DARK));
  head.position.x = -0.55;
  g.add(head);
  const collarMat = ownMat(collarColor);
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.rotation.y = Math.PI / 2;
  collar.position.x = -0.36;
  g.add(collar);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, wingMat());
    w.scale.set(0.9, 0.12, 0.55);
    w.position.set(0, 0.32, s * 0.25);
    w.userData.side = s;
    g.add(w);
    wings.push(w);
  }
  const lightMat = ownMat(0x8f9aa8, { emissive: 0x8f9aa8, emissiveIntensity: 1.2 });
  const light = new THREE.Mesh(lightGeo, lightMat);
  light.position.set(-0.62, 0.3, 0);
  g.add(light);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, body, wings, lightMat, collarMat };
}

// =====================================================================
// the hive office (control plane), facing +z, centred on (0, 0)
// =====================================================================
export const OFFICE_BAYS = [
  { x: -7.5, name: '📜 API server', color: 0x2f7de1 },
  { x: -2.5, name: '🗄️ etcd', color: 0x8e5cf7 },
  { x: 2.5, name: '🧭 scheduler', color: 0x14a697 },
  { x: 7.5, name: '🔄 controllers', color: 0xff9f1c },
];

export function buildOffice(G) {
  const g = new THREE.Group();
  g.add(box(21, 0.4, 5.4, MATS.concrete(), 0, G + 0.2, 0));
  g.add(box(20, 3.8, 4.4, mat(0xfff1cf), 0, G + 0.4 + 1.9, -0.2));
  g.add(box(20.6, 0.35, 5.0, mat(0xa56d35), 0, G + 4.35, -0.2));
  // a domed roof made of stacked rings, like a skep
  for (let i = 0; i < 4; i++) {
    const r = 2.6 - i * 0.55;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.2, r, 0.55, 24), mat(i % 2 ? WAX : HONEY));
    ring.scale.z = 0.75;
    ring.position.set(0, G + 4.8 + i * 0.5, -0.2);
    g.add(ring);
  }
  for (const b of OFFICE_BAYS) {
    g.add(box(4.2, 2.7, 0.2, mat(b.color), b.x, G + 1.95, 2.0));
    g.add(box(3.0, 1.7, 0.06, MATS.darkGlass(), b.x, G + 2.0, 2.12));
    const sign = makeTextPlane(b.name, { height: 0.5, fontSize: 52, bg: '#24324a', pad: 14 });
    sign.position.set(b.x, G + 3.65, 2.14);
    sign.scale.setScalar(Math.min(1, 3.8 / sign.userData.width));
    g.add(sign);
  }
  // etcd's drawers of records, a stack in front of its bay
  for (let i = 0; i < 3; i++) g.add(box(1.4, 0.42, 0.7, mat(0x6a4fc0), -2.5, G + 0.62 + i * 0.46, 2.6));
  for (let i = 0; i < 3; i++) g.add(box(0.4, 0.06, 0.04, MATS.chrome(), -2.5, G + 0.62 + i * 0.46, 2.97));
  // the scheduler's placing arm
  g.add(cylinder(0.12, 2.2, MATS.darkSteel(), 2.5, G + 1.5, 2.9, 10));
  const arm = box(0.16, 0.16, 2.0, MATS.paintedSteel(0x14a697), 2.5, G + 2.6, 3.8);
  g.add(arm);
  const winMat = mat(0xffffff, { emissive: 0xffd88a, emissiveIntensity: 0.4 });
  nightGlow(winMat, 0.4, 3);
  for (const x of [-9.6, 9.6]) g.add(box(0.06, 1.2, 1.6, winMat, x + Math.sign(x) * 0.42, G + 2.4, -0.2));
  shadows(g);
  return bake(g);
}

/** The landing pad where Pending pods wait: a row of hexagon tiles. */
export function buildPad(G, n) {
  const g = new THREE.Group();
  const tiles = [];
  for (let i = 0; i < n; i++) tiles.push([-((n - 1) * 1.25) / 2 + i * 1.25, G + 0.08, 0, Math.PI / 6]);
  g.add(instanced(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 6), mat(0xffe7a3), tiles));
  g.add(box(n * 1.25 + 0.6, 0.06, 1.6, mat(0xd9a520), 0, G + 0.03, 0));
  shadows(g);
  return g;
}

// =====================================================================
// the yard furniture
// =====================================================================
/** A dial with numbers 0..max and a needle; set the needle with setValue(v). Faces +z. */
export function buildDial(G, { r = 1.5, max = 10, height = 2.6, color = 0xff4f8b, label = '' } = {}) {
  const g = new THREE.Group();
  const face = canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#fffaf0';
    c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2); c.fill();
    c.lineWidth = 8; c.strokeStyle = '#' + color.toString(16).padStart(6, '0'); c.stroke();
    c.fillStyle = '#24324a';
    c.font = 'bold 26px Segoe UI, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let v = 0; v <= max; v++) {
      const a = Math.PI * 0.75 + (v / max) * Math.PI * 1.5;
      c.fillText(String(v), w / 2 + Math.cos(a) * 92, w / 2 + Math.sin(a) * 92);
    }
    if (label) { c.font = 'bold 22px Segoe UI, sans-serif'; c.fillText(label, w / 2, w / 2 + 62); }
  });
  g.add(cylinder(0.1, height, MATS.darkSteel(), 0, G + height / 2, -0.15, 10));
  g.add(box(1.2, 0.2, 1.2, MATS.concrete(), 0, G + 0.1, -0.15));
  const disc = cylinder(r + 0.08, 0.14, mat(color), 0, G + height, -0.02, 40);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(r, 40), mat(0xffffff, { map: face }));
  dial.position.set(0, G + height, 0.06);
  g.add(dial);
  const needle = new THREE.Group();
  needle.position.set(0, G + height, 0.1);
  needle.add(box(0.08, r * 0.78, 0.04, mat(0x24324a), 0, r * 0.36, 0));
  needle.add(cylinder(0.12, 0.08, mat(0x24324a), 0, 0, 0, 14).rotateX(Math.PI / 2));
  needle.userData.keep = true;
  g.add(needle);
  // the numbers run clockwise from the lower left (0) over the top to the lower right (max)
  needle.setValue = (v) => { needle.rotation.z = -(Math.PI * 0.75 + (Math.min(max, Math.max(0, v)) / max) * Math.PI * 1.5) - Math.PI / 2; };
  needle.setValue(0);
  shadows(g);
  bake(g);
  return { group: g, needle };
}

/** The Service signpost: a post with an arrow board; `top` is where its lines start. Faces +z. */
export function buildSignpost(G, title, dns) {
  const g = new THREE.Group();
  g.add(cylinder(0.14, 4.2, mat(WOOD), 0, G + 2.1, 0, 10));
  const board = makeTextPlane(title, { height: 0.62, fontSize: 56, bg: '#2f7de1', pad: 16 });
  board.position.set(0.2, G + 3.5, 0.12);
  g.add(board);
  g.add(box(board.userData.width + 0.2, 0.75, 0.16, mat(0x1f55b8), 0.2, G + 3.5, 0.02));
  const plate = makeTextPlane(dns, { height: 0.3, fontSize: 40, bg: '#24324a', pad: 10 });
  plate.position.set(0, G + 2.6, 0.16);
  g.add(plate);
  g.add(box(plate.userData.width + 0.12, 0.38, 0.1, MATS.darkSteel(), 0, G + 2.6, 0.08));
  const lampMat = MATS.glow(0x7fd3ff, 1.4);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), lampMat).translateY(G + 4.35));
  shadows(g);
  bake(g);
  return { group: g, top: new THREE.Vector3(0, G + 4.35, 0) };
}

/** A notice board on two legs with a text sheet on its front. Faces +z. */
export function buildBoard(G, text, { height = 1.9, bg = '#fffaf0', fg = '#24324a' } = {}) {
  const g = new THREE.Group();
  const sheet = makeTextPlane(text, { height, fontSize: 40, bg, fg, pad: 22, weight: 600 });
  const w = sheet.userData.width;
  sheet.position.set(0, G + 1.0 + height / 2, 0.07);
  g.add(sheet);
  g.add(box(w + 0.3, height + 0.3, 0.1, mat(WOOD), 0, G + 1.0 + height / 2, 0));
  for (const s of [-1, 1]) g.add(box(0.14, 1.2 + height, 0.14, mat(0xa56d35), s * (w / 2 + 0.05), G + (1.2 + height) / 2, -0.05));
  shadows(g);
  return bake(g);
}

/** A queue gate (ClusterQueue): an arch over the line, with a lamp that is green while it has quota free. */
export function buildGate(G, color) {
  const g = new THREE.Group();
  const paint = mat(color);
  for (const s of [-1, 1]) g.add(box(0.3, 2.6, 0.3, paint, 0, G + 1.3, s * 1.0));
  g.add(box(0.4, 0.4, 2.5, paint, 0, G + 2.75, 0));
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.8 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), lampMat);
  lamp.position.set(0, G + 3.15, 0);
  lamp.userData.keep = true;
  g.add(lamp);
  // a turnstile bar across the line
  g.add(box(0.12, 0.12, 1.7, MATS.chrome(), 0, G + 0.9, 0));
  // rope posts along the queue line (towards +x)
  const posts = [];
  for (let i = 1; i <= 6; i++) for (const s of [-1, 1]) posts.push([i * 1.8, G + 0.45, s * 0.95]);
  g.add(instanced(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 8), MATS.chrome(), posts));
  for (const s of [-1, 1]) g.add(box(10.8, 0.05, 0.05, mat(color), 5.4, G + 0.82, s * 0.95));
  shadows(g);
  bake(g);
  return { group: g, lampMat };
}

/** A basket of tasks (a Job). */
const basketGeo = new THREE.CylinderGeometry(0.55, 0.42, 0.6, 12);
export function makeBasket(color) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(basketGeo, mat(0xd8a35d));
  b.position.y = 0.3;
  g.add(b);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 20), ownMat(color));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.45;
  g.add(band);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 6, 16, Math.PI), mat(0xa56d35));
  handle.position.y = 0.6;
  g.add(handle);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, bandMat: band.material };
}
