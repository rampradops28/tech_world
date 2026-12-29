// The 3D models of the PostgreSQL district, all built from code in a bright cartoon style: the drawer cabinet (a
// table), drawers (rows), clerks (connections), the card catalogue (an index), the counter and its tray
// (transactions), the guard's glass screen (row-level security), padlocks (row locks), the replica cabinet, the
// backup safe and the pooler's gate. Generic shapes only: no logos.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

const tex = textures;
const WOOD = 0x9a6a43, WOOD_DARK = 0x6f4a2d, GOLD = 0xf2c14e;

// =====================================================================
// the vault floor
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const p = tex.polished();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xf4efe4, { map: withRepeat(p.map, 12, 10) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  // a red carpet from the classroom door to the counter, and gold inlay lines round the vault hall
  const carpet = mat(0xb3343a), gold = mat(GOLD);
  g.add(flat(4, 7.5, carpet, -8, 8.8, G + 0.012));
  g.add(flat(36, 0.14, gold, 0, -9.2, G + 0.015));
  g.add(flat(36, 0.14, gold, 0, 5.4, G + 0.015));
  g.add(flat(0.14, 14.6, gold, -18, -1.9, G + 0.015));
  g.add(flat(0.14, 14.6, gold, 18, -1.9, G + 0.015));
  return bake(g);
}

function flat(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.userData.noShadow = true;
  return m;
}

// =====================================================================
// the cabinet (a table): a steel case with a grid of drawer bays, facing +z
// =====================================================================
/**
 * `cols` × `tiers` bays, `pitch` apart, each `dw` wide and `dh` high. Returns the group and the centre of each bay's
 * front (slot s = column s % cols, tier floor(s / cols)), plus the height of its top.
 */
export function buildCabinet(G, { cols = 8, tiers = 2, pitch = 3.2, dw = 2.7, dh = 1.15, depth = 1.6, color = 0x5d6b7e } = {}) {
  const g = new THREE.Group();
  const W = cols * pitch + 0.5, H = tiers * (dh + 0.3) + 0.5;
  const body = MATS.paintedSteel(color), dark = mat(0x232833), gold = mat(GOLD);
  g.add(box(W + 0.4, 0.3, depth + 0.4, MATS.darkSteel(), 0, G + 0.15, 0));
  g.add(box(W, H, depth, body, 0, G + 0.3 + H / 2, 0));
  g.add(box(W + 0.5, 0.25, depth + 0.5, gold, 0, G + 0.3 + H + 0.12, 0));
  const slots = [];
  for (let t = 0; t < tiers; t++) {
    for (let c = 0; c < cols; c++) {
      const x = -((cols - 1) * pitch) / 2 + c * pitch, y = G + 0.3 + 0.4 + t * (dh + 0.3) + dh / 2;
      g.add(box(dw + 0.16, dh + 0.16, 0.1, dark, x, y, depth / 2 + 0.02));
      slots[t * cols + c] = new THREE.Vector3(x, y, depth / 2 + 0.05);
    }
  }
  // gold columns at the ends, like a bank's
  for (const s of [-1, 1]) g.add(cylinder(0.22, H + 0.3, gold, s * (W / 2 + 0.1), G + 0.3 + H / 2, depth / 2 + 0.1, 14));
  shadows(g);
  bake(g);
  return { group: g, slots, top: G + 0.3 + H + 0.25, width: W, depth };
}

/** A drawer (a row): a front in its tenant's colour with a chrome handle. Slides out along +z when opened. */
export function makeDrawer(dw = 2.7, dh = 1.15) {
  const g = new THREE.Group();
  const frontMat = ownMat(0x2a2f3a, { emissive: 0x000000 });
  g.add(rbox(dw, dh, 0.5, 0.06, frontMat, 0, 0, 0.05));
  g.add(box(dw * 0.36, 0.12, 0.12, MATS.chrome(), 0, -dh * 0.18, 0.36));
  g.add(box(dw * 0.5, dh * 0.26, 0.02, mat(0xf7f3e8), 0, dh * 0.2, 0.31));
  shadows(g);
  g.userData.keep = true;
  return { group: g, frontMat };
}

/** A dead row version: a grey see-through box (it is never merged, being transparent). */
const ghostGeo = new THREE.BoxGeometry(0.9, 0.36, 0.7);
const ghostMat = mat(0x9aa3ad, { transparent: true, opacity: 0.55 });
export function makeGhost() {
  const m = new THREE.Mesh(ghostGeo, ghostMat);
  m.userData.noShadow = true;
  return m;
}

// =====================================================================
// a clerk (a connection): a little person whose vest and cap are in the tenant's colour; faces -z
// =====================================================================
const skin = [0xf1c27d, 0xc68642, 0xe0ac69, 0x8d5524];
export function buildClerk(color, seed = 0, G = 0) {
  const g = new THREE.Group();
  const vestMat = ownMat(color, { emissive: color, emissiveIntensity: 0.12 });
  const trousers = mat(0x2d3446), shirt = mat(0xf7f7f2), face = mat(skin[seed % skin.length]);
  for (const s of [-1, 1]) {
    g.add(box(0.22, 0.8, 0.26, trousers, s * 0.15, 0.4, 0));
    g.add(box(0.26, 0.12, 0.36, mat(0x1b1e26), s * 0.15, 0.06, -0.05));
  }
  g.add(rbox(0.66, 0.78, 0.42, 0.12, shirt, 0, 1.18, 0));
  g.add(rbox(0.7, 0.62, 0.46, 0.12, vestMat, 0, 1.12, 0));
  for (const s of [-1, 1]) {
    const arm = rbox(0.18, 0.66, 0.2, 0.08, shirt, s * 0.44, 1.12, -0.04);
    arm.rotation.z = s * 0.12;
    g.add(arm);
  }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), face).translateY(1.8));
  g.add(cylinder(0.29, 0.14, vestMat, 0, 2.02, 0, 18));
  g.add(box(0.36, 0.04, 0.22, vestMat, 0, 1.96, -0.26));
  for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat(0x1b1e26)).translateX(s * 0.09).translateY(1.84).translateZ(-0.25));
  return { group: standOn(g, G), vestMat };
}

// =====================================================================
// the counter, with the transaction tray on it
// =====================================================================
export function buildCounter(G, w = 26) {
  const g = new THREE.Group();
  g.add(box(w, 1.0, 0.9, mat(WOOD), 0, G + 0.5, 0));
  g.add(box(w + 0.3, 0.12, 1.2, mat(0xeee8dc), 0, G + 1.06, 0));
  for (let x = -w / 2 + 1; x < w / 2; x += 2) g.add(box(1.5, 0.6, 0.03, mat(WOOD_DARK), x, G + 0.5, 0.46));
  shadows(g);
  return bake(g);
}

export function buildTray() {
  const g = new THREE.Group();
  const silver = mat(0xd7dde5, { metalness: 0.7, roughness: 0.3 });
  g.add(box(2.6, 0.06, 1.0, silver, 0, 0.03, 0));
  for (const s of [-1, 1]) { g.add(box(2.6, 0.12, 0.05, silver, 0, 0.09, s * 0.5)); g.add(box(0.05, 0.12, 1.0, silver, s * 1.3, 0.09, 0)); }
  shadows(g);
  return bake(g);
}

/** A change waiting on the tray: a small box in the row's tenant colour. */
export function makeTrayItem(color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.55), ownMat(color, { emissive: color, emissiveIntensity: 0.25 }));
  m.castShadow = true;
  return m;
}

// =====================================================================
// the card catalogue (an index): a small cabinet with a B-tree on top
// =====================================================================
export function buildCatalogue(G) {
  const g = new THREE.Group();
  const wood = mat(WOOD), dark = mat(WOOD_DARK), brass = mat(GOLD);
  g.add(box(2.2, 1.2, 1.0, wood, 0, G + 0.6, 0));
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    g.add(box(0.6, 0.38, 0.05, dark, -0.68 + c * 0.68, G + 0.35 + r * 0.5, 0.51));
    g.add(box(0.14, 0.05, 0.05, brass, -0.68 + c * 0.68, G + 0.31 + r * 0.5, 0.55));
  }
  // the tree: a root, two branches, four leaves, on brass rods (kept low, so it hides little of the cabinet)
  const nodeMat = ownMat(0x4fc3f7, { emissive: 0x4fc3f7, emissiveIntensity: 0.4 });
  const node = (x, y) => g.add(rbox(0.62, 0.3, 0.3, 0.06, nodeMat, x, G + y, 0));
  const rod = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const r = cylinder(0.035, len, brass, (x1 + x2) / 2, G + (y1 + y2) / 2, 0, 6);
    r.rotation.z = Math.atan2(x1 - x2, y2 - y1);
    g.add(r);
  };
  node(0, 2.75);
  for (const s of [-1, 1]) {
    node(s * 0.6, 2.2);
    rod(0, 2.6, s * 0.6, 2.35);
    for (const t of [-1, 1]) { node(s * 0.6 + t * 0.34, 1.65); rod(s * 0.6, 2.05, s * 0.6 + t * 0.34, 1.8); }
  }
  rod(0, 1.2, 0, 1.5);
  shadows(g);
  bake(g);
  return { group: g, nodeMat };
}

// =====================================================================
// the guard's screen (row-level security): a gold frame with glass, in front of the cabinet
// =====================================================================
export function buildPolicyScreen(G, w) {
  const g = new THREE.Group();
  const gold = mat(GOLD);
  for (const s of [-1, 1]) g.add(box(0.2, 3.6, 0.2, gold, s * w / 2, G + 1.8, 0));
  g.add(box(w + 0.2, 0.2, 0.2, gold, 0, G + 3.6, 0));
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7fd3ff, emissive: 0x2a9df4, emissiveIntensity: 0.25, transparent: true, opacity: 0.18, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.4), glassMat);
  glass.position.set(0, G + 1.85, 0);
  glass.userData.noShadow = true;
  g.add(glass);
  shadows(g);
  bake(g);
  return { group: g, glassMat, glass };
}

// =====================================================================
// a padlock (a row lock)
// =====================================================================
export function buildPadlock(color) {
  const g = new THREE.Group();
  const bodyMat = ownMat(color, { emissive: color, emissiveIntensity: 0.5 });
  g.add(rbox(0.5, 0.42, 0.18, 0.06, bodyMat, 0, 0, 0));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 16, Math.PI), MATS.chrome());
  shackle.position.y = 0.2;
  g.add(shackle);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), mat(0x1b1e26)).rotateX(Math.PI / 2));
  g.userData.keep = true;
  shadows(g);
  return { group: g, bodyMat };
}

// =====================================================================
// the backup safe: a squat steel safe with a dial, and a shelf of archived ledger pages (WAL files)
// =====================================================================
export function buildSafe(G) {
  const g = new THREE.Group();
  const steel = mat(0x6f7c8c), dark = MATS.darkSteel(), gold = mat(GOLD);
  g.add(rbox(3.2, 3.0, 2.4, 0.15, steel, 0, G + 1.5, 0));
  g.add(cylinder(0.55, 0.15, gold, -0.4, G + 1.7, 1.22, 24).rotateX(Math.PI / 2));
  g.add(cylinder(0.12, 0.3, dark, -0.4, G + 1.7, 1.3, 10).rotateX(Math.PI / 2));
  g.add(box(0.12, 1.2, 0.18, MATS.chrome(), 1.0, G + 1.6, 1.25));
  // the archive shelf beside it, with ledger books
  g.add(box(3.6, 0.12, 1.0, mat(WOOD), 3.4, G + 1.0, 0));
  g.add(box(3.6, 0.12, 1.0, mat(WOOD), 3.4, G + 2.1, 0));
  for (const s of [-1, 1]) g.add(box(0.12, 2.3, 1.0, mat(WOOD_DARK), 3.4 + s * 1.8, G + 1.15, 0));
  const covers = [0x3f6fb5, 0xb5473f, 0x3f9b6a, 0xc9a13a];
  for (let i = 0; i < 9; i++) g.add(box(0.28, 0.8, 0.7, mat(covers[i % 4]), 1.9 + i * 0.34, G + (i < 5 ? 1.47 : 2.57), 0));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the pooler's gate: two posts, a sign and a swinging arm, with a rope queue line
// =====================================================================
export function buildGate(G) {
  const g = new THREE.Group();
  const post = MATS.paintedSteel(0x3a4a66), gold = mat(GOLD);
  for (const z of [-1.6, 1.6]) {
    g.add(box(0.4, 2.6, 0.4, post, 0, G + 1.3, z));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), gold).translateY(G + 2.75).translateZ(z));
  }
  // the queue rope: brass posts and a red rope along +x
  const rope = mat(0xb3343a);
  for (let x = 2; x <= 11; x += 3) {
    for (const z of [-1, 1]) g.add(cylinder(0.08, 1.0, gold, x, G + 0.5, z * 1.1, 8));
    if (x < 11) for (const z of [-1, 1]) g.add(box(3, 0.08, 0.08, rope, x + 1.5, G + 0.9, z * 1.1));
  }
  const arm = new THREE.Group();
  const armMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 0.6 });
  arm.add(box(0.14, 0.14, 2.9, armMat, 0, 0, 1.45));
  arm.position.set(0, G + 1.1, -1.45);
  arm.userData.keep = true;
  g.add(arm);
  shadows(g);
  bake(g);
  return { group: g, arm, armMat };
}

/** A little customer (a client program): a plain grey figure. */
export function buildClient(seed = 0, G = 0) {
  const g = new THREE.Group();
  const coat = mat([0x8f9aa8, 0xa59a8c, 0x7d8f9c][seed % 3]), face = mat(skin[(seed + 1) % skin.length]);
  g.add(rbox(0.5, 0.9, 0.34, 0.12, coat, 0, 0.6, 0));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), face).translateY(1.25));
  return standOn(g, G);
}

/** Lifts a figure built from y = 0 onto the paving (top at G) and merges it; the returned group can walk at y = 0. */
function standOn(g, G) {
  const outer = new THREE.Group();
  g.position.y = G;
  outer.add(g);
  shadows(outer);
  return bake(outer);
}

/** A WAL record on its way to the replica: a little glowing page. */
const pageGeo = new THREE.BoxGeometry(0.42, 0.06, 0.32);
const pageMat = mat(0xfff3c4, { emissive: 0xffd24d, emissiveIntensity: 1.2 });
export function makeWalPage() {
  const m = new THREE.Mesh(pageGeo, pageMat);
  m.userData.noShadow = true;
  return m;
}
