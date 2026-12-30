// The 3D models of the Lookup Library, all built from code in a bright cartoon style: the card catalogue (a wall of
// drawers, one per handbook page, whose fronts glow by how well they match the question), the question desk, the
// librarian's cart, the reading desk where the model reads the fetched cards, the answer board, the new-page tray, the
// card cutter, the re-reader's magnifying glass, the instruction guard and the badge stand. Generic shapes only: no
// product logos or mascots.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

export const WOOD = 0xb9824f, DARK_WOOD = 0x7a4f2c, BRASS = 0xe0b04a, INK = 0x34425c, CREAM = 0xfff3dc;

// =====================================================================
// ground
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = textures.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  // rugs: deep red in front of the catalogue, green under the reading desk, blue by the question desk, cream by the board
  const rugs = [[0xc9575b, 0, -8.6, 17, 5.4], [0x6fbf8e, 0, 3, 11, 5], [0x8db8f0, -13, 5.5, 6, 5], [0xffe2b8, 11, -3.5, 7, 6]];
  for (const [col, x, z, w, d] of rugs) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // a cream border on the red rug
  const cream = mat(CREAM);
  for (const [w, d, x, z] of [[17, 0.2, 0, -11.3], [17, 0.2, 0, -5.9], [0.2, 5.4, -8.5, -8.6], [0.2, 5.4, 8.5, -8.6]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cream);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, G + 0.02, z);
    s.userData.noShadow = true;
    g.add(s);
  }
  return bake(g);
}

/** A plane showing a canvas: draw on `g`, then call redraw(). */
export function canvasPlane(w, h, pxW, pxH) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW;
  canvas.height = pxH;
  const tx = new THREE.CanvasTexture(canvas);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  mesh.userData.keep = true;
  return { mesh, canvas, g: canvas.getContext('2d'), redraw: () => { tx.needsUpdate = true; } };
}

// =====================================================================
// the card catalogue: a wooden wall with 4 × 3 drawer holes; the district puts a drawer in each
// =====================================================================
export const CAB = { z: -12, cols: 4, rows: 3, cw: 3.1, ch: 1.55, y0: 1.0, front: 0.75 };
/** Where each drawer hole is (its centre), left to right, top to bottom. */
export function cabinetSlots() {
  const out = [];
  for (let r = 0; r < CAB.rows; r++) {
    for (let c = 0; c < CAB.cols; c++) {
      out.push({ x: (c - (CAB.cols - 1) / 2) * CAB.cw, y: CAB.y0 + (CAB.rows - 1 - r + 0.5) * CAB.ch, z: CAB.z + CAB.front });
    }
  }
  return out;
}
export function buildCabinet(G) {
  const g = new THREE.Group();
  const wood = mat(WOOD), dark = mat(DARK_WOOD), brass = mat(BRASS);
  const W = CAB.cols * CAB.cw, H = CAB.rows * CAB.ch, z = CAB.z;
  // the back and the dark insides of the holes
  g.add(box(W + 0.6, H + CAB.y0 + 0.4, 1.4, dark, 0, G + (H + CAB.y0 + 0.4) / 2, z));
  // the frame: plinth, sides, shelves and uprights, standing proud of the back
  g.add(box(W + 1.2, CAB.y0, 1.9, wood, 0, G + CAB.y0 / 2, z + 0.25));
  for (const s of [-1, 1]) g.add(box(0.5, H + CAB.y0 + 0.6, 1.9, wood, s * (W / 2 + 0.35), G + (H + CAB.y0 + 0.6) / 2, z + 0.25));
  for (let r = 0; r <= CAB.rows; r++) g.add(box(W + 0.2, 0.14, 1.75, wood, 0, G + CAB.y0 + r * CAB.ch, z + 0.25));
  for (let c = 1; c < CAB.cols; c++) g.add(box(0.14, H, 1.75, wood, -W / 2 + c * CAB.cw, G + CAB.y0 + H / 2, z + 0.25));
  // the cornice on top, with a brass strip
  g.add(box(W + 1.8, 0.35, 2.3, wood, 0, G + CAB.y0 + H + 0.45, z + 0.3));
  g.add(box(W + 2.1, 0.22, 2.5, dark, 0, G + CAB.y0 + H + 0.72, z + 0.3));
  g.add(box(W + 1.85, 0.08, 0.06, brass, 0, G + CAB.y0 + H + 0.45, z + 1.47));
  shadows(g);
  return bake(g);
}

/** One drawer: a wooden front (its own material, so it can glow), a brass handle; the district adds its label canvas. */
export function makeDrawer() {
  const g = new THREE.Group();
  const frontMat = ownMat(0xd79b62, { emissive: 0x000000, emissiveIntensity: 1 });
  const front = rbox(CAB.cw - 0.3, CAB.ch - 0.28, 0.22, 0.05, frontMat, 0, 0, 0);
  front.castShadow = true;
  g.add(front);
  // the body behind the front, seen when the drawer slides out
  g.add(box(CAB.cw - 0.5, CAB.ch - 0.45, 1.2, mat(0xa8743f), 0, -0.02, -0.7));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 16, Math.PI), mat(BRASS));
  handle.rotation.z = Math.PI;
  handle.position.set(0, -0.42, 0.14);
  g.add(handle);
  g.userData.keep = true;
  return { group: g, frontMat };
}

/** A padlock that hangs on the staff-only drawer for visitors. */
export function makePadlock() {
  const g = new THREE.Group();
  const gold = ownMat(0xe5484d);
  g.add(rbox(0.5, 0.42, 0.16, 0.05, gold, 0, 0, 0));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 8, 16, Math.PI), mat(0xb8c2d0));
  shackle.position.y = 0.2;
  g.add(shackle);
  g.userData.keep = true;
  return g;
}

// =====================================================================
// the question desk: a counter with a bell and an in-tray, by the entrance
// =====================================================================
export function buildQuestionDesk(G) {
  const g = new THREE.Group();
  const blue = mat(0x5aa9e6), dark = mat(INK), cream = mat(CREAM), brass = mat(BRASS);
  g.add(rbox(3.6, 1.1, 1.4, 0.08, blue, 0, G + 0.55, 0));
  g.add(rbox(3.9, 0.14, 1.7, 0.05, cream, 0, G + 1.17, 0));
  g.add(box(3.9, 0.2, 0.2, dark, 0, G + 0.1, 0.72));
  // the bell
  g.add(cylinder(0.22, 0.06, dark, 1.1, G + 1.27, 0.1, 16));
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass);
  bell.position.set(1.1, G + 1.3, 0.1);
  g.add(bell);
  // the in-tray
  g.add(box(1.2, 0.08, 0.9, dark, -0.9, G + 1.28, 0));
  for (const s of [-1, 1]) g.add(box(1.2, 0.2, 0.06, dark, -0.9, G + 1.38, s * 0.45));
  shadows(g);
  return bake(g);
}

/** A question slip: a small yellow sheet with a "?" (it flies from the question desk to the reading desk). */
export function makeSlip() {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.62), mat(0xffe27a));
  sheet.castShadow = true;
  g.add(sheet);
  const q = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14, Math.PI * 1.3), mat(INK));
  q.rotation.x = -Math.PI / 2;
  q.position.set(0, 0.03, -0.05);
  g.add(q);
  g.userData.keep = true;
  return g;
}

// =====================================================================
// the librarian's cart: a trolley with two trays and four wheels
// =====================================================================
export function buildCart() {
  const g = new THREE.Group();
  const red = mat(0xe5484d), dark = mat(INK), cream = mat(CREAM);
  for (const y of [0.45, 1.05]) g.add(rbox(1.8, 0.1, 1.0, 0.04, cream, 0, y, 0));
  for (const y of [0.5, 1.1]) for (const s of [-1, 1]) g.add(box(1.8, 0.14, 0.05, red, 0, y + 0.05, s * 0.5));
  for (const x of [-0.85, 0.85]) for (const z of [-0.45, 0.45]) g.add(box(0.07, 1.0, 0.07, dark, x, 0.62, z));
  // the push handle
  g.add(box(0.07, 0.5, 0.07, dark, -0.9, 1.35, -0.4));
  g.add(box(0.07, 0.5, 0.07, dark, -0.9, 1.35, 0.4));
  g.add(cylinder(0.05, 0.9, red, -0.9, 1.6, 0, 8).rotateX(Math.PI / 2));
  const wheel = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14);
  for (const x of [-0.75, 0.75]) for (const z of [-0.45, 0.45]) {
    const w = new THREE.Mesh(wheel, dark);
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 0.16, z);
    g.add(w);
  }
  shadows(g);
  g.userData.keep = true;
  return g;
}

// =====================================================================
// the reading desk: a long table with a green reading lamp; the fetched cards are laid on it
// =====================================================================
export const READ = { w: 7.2, d: 2.2, top: 1.15 };
export function buildReadingDesk(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const wood = mat(WOOD), dark = mat(DARK_WOOD), green = mat(0x2f9e6a), brass = mat(BRASS);
  still.add(rbox(READ.w, 0.16, READ.d, 0.05, wood, 0, G + READ.top - 0.08, 0));
  still.add(box(READ.w - 0.4, 0.08, READ.d - 0.3, green, 0, G + READ.top + 0.01, 0));
  for (const x of [-READ.w / 2 + 0.4, READ.w / 2 - 0.4]) for (const z of [-READ.d / 2 + 0.3, READ.d / 2 - 0.3]) still.add(box(0.2, READ.top - 0.16, 0.2, dark, x, G + (READ.top - 0.16) / 2, z));
  // the reading lamp at the front corner
  still.add(cylinder(0.25, 0.08, brass, READ.w / 2 - 0.4, G + READ.top + 0.08, 0.7, 16));
  still.add(cylinder(0.05, 0.9, brass, READ.w / 2 - 0.4, G + READ.top + 0.5, 0.7, 8));
  shadows(still);
  g.add(bake(still));
  const lampMat = ownMat(0x3fbf7f, { emissive: 0x000000, emissiveIntensity: 1 });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.42, 0.34, 18, 1, true), lampMat);
  shade.position.set(READ.w / 2 - 0.65, G + READ.top + 0.95, 0.7);
  shade.rotation.z = 0.5;
  g.add(shade);
  return { group: g, lampMat };
}

/** A handbook card: a white card with a coloured top edge (the district puts its id on it). */
const cardGeo = new THREE.BoxGeometry(1.2, 0.05, 0.8);
const edgeGeo = new THREE.BoxGeometry(1.2, 0.06, 0.12);
export function makeCard(color = 0x2f7de1) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(cardGeo, mat(0xffffff));
  c.castShadow = true;
  g.add(c);
  const e = new THREE.Mesh(edgeGeo, mat(color));
  e.position.set(0, 0.005, -0.34);
  g.add(e);
  g.userData.keep = true;
  return g;
}

// =====================================================================
// the answer board stand
// =====================================================================
export function buildBoardStand(G, w, h, y) {
  const g = new THREE.Group();
  const dark = mat(INK), gold = mat(BRASS);
  g.add(box(w + 0.5, h + 0.5, 0.2, dark, 0, G + y, -0.12));
  g.add(box(w + 0.6, 0.18, 0.12, gold, 0, G + y + h / 2 + 0.2, 0));
  for (const s of [-1, 1]) g.add(box(0.3, y - h / 2 + 0.2, 0.3, dark, s * (w / 2 - 0.6), G + (y - h / 2) / 2, -0.15));
  shadows(g);
  return bake(g);
}

// =====================================================================
// Intermediate: the new-page tray (a printer's in-tray and a recycling bin) and the card cutter
// =====================================================================
export function buildUpdateTray(G) {
  const g = new THREE.Group();
  const teal = mat(0x14a697), dark = mat(INK), white = mat(0xffffff), green = mat(0x2fb36d);
  g.add(rbox(2.4, 1.0, 1.4, 0.08, teal, 0, G + 0.5, 0));
  g.add(box(2.0, 0.1, 1.1, dark, 0, G + 1.05, 0));
  // a stack of fresh pages
  for (let i = 0; i < 5; i++) g.add(box(1.5, 0.04, 1.0, white, (i % 2) * 0.04 - 0.02, G + 1.13 + i * 0.05, 0));
  // the recycling bin for the old page
  g.add(cylinder(0.45, 0.9, green, 1.9, G + 0.45, 0.1, 18));
  g.add(cylinder(0.5, 0.08, mat(0x1f8a52), 1.9, G + 0.92, 0.1, 18));
  shadows(g);
  return bake(g);
}

export function buildCutter(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const orange = mat(0xff9f1c), dark = mat(INK), cream = mat(CREAM);
  still.add(rbox(2.6, 1.0, 1.5, 0.08, orange, 0, G + 0.5, 0));
  still.add(box(2.4, 0.08, 1.3, cream, 0, G + 1.04, 0));
  for (let i = 0; i < 6; i++) still.add(box(0.03, 0.01, 1.2, dark, -1 + i * 0.4, G + 1.09, 0));
  still.add(box(0.12, 0.5, 0.12, dark, 1.1, G + 1.3, -0.55));
  shadows(still);
  g.add(bake(still));
  // the blade swings on its hinge (pivot.rotation.x)
  const pivot = new THREE.Group();
  pivot.position.set(1.1, G + 1.5, -0.55);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.4), mat(0xb8c2d0));
  blade.position.z = 0.7;
  pivot.add(blade);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.35, 8), ownMat(0xe5484d));
  grip.position.set(0, 0.12, 1.35);
  pivot.add(grip);
  pivot.rotation.x = -0.6;
  g.add(pivot);
  return { group: g, blade: pivot };
}

// =====================================================================
// Advanced: the re-reader's magnifying glass, the instruction guard and the badge stand
// =====================================================================
export function buildMagnifier(G) {
  const g = new THREE.Group();
  const dark = mat(INK), brass = mat(BRASS);
  g.add(cylinder(0.55, 0.16, dark, 0, G + 0.08, 0, 18));
  g.add(cylinder(0.07, 2.4, dark, 0, G + 1.3, 0, 8));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.1, 10, 28), brass);
  ring.position.set(0, G + 3.1, 0);
  g.add(ring);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.66, 28), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  glass.position.set(0, G + 3.1, 0);
  g.add(glass);
  shadows(g);
  return g;
}

export function buildGuard(G) {
  const g = new THREE.Group();
  const dark = mat(INK);
  g.add(cylinder(0.55, 0.16, dark, 0, G + 0.08, 0, 18));
  g.add(cylinder(0.08, 1.8, dark, 0, G + 1.0, 0, 8));
  // a shield: a rounded plate with a rim
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.9);
  shape.quadraticCurveTo(0.85, -0.5, 0.8, 0.6);
  shape.lineTo(-0.8, 0.6);
  shape.quadraticCurveTo(-0.85, -0.5, 0, -0.9);
  const shieldMat = ownMat(0x2f7de1, { emissive: 0x000000, emissiveIntensity: 1 });
  const shield = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), shieldMat);
  shield.position.set(0, G + 2.5, -0.08);
  shield.castShadow = true;
  g.add(shield);
  return { group: g, shieldMat };
}

export function buildBadgeStand(G) {
  const g = new THREE.Group();
  const dark = mat(INK), wood = mat(WOOD);
  g.add(rbox(1.8, 1.1, 0.9, 0.06, wood, 0, G + 0.55, 0));
  g.add(box(1.6, 0.9, 0.08, dark, 0, G + 1.6, -0.3));
  // two badges on hooks: green (visitor) and purple (staff)
  for (const [x, col] of [[-0.4, 0x2fb36d], [0.4, 0x8e5cf7]]) {
    g.add(rbox(0.5, 0.65, 0.06, 0.04, mat(col), x, G + 1.55, -0.22));
    g.add(box(0.3, 0.08, 0.02, mat(0xffffff), x, G + 1.65, -0.18));
  }
  shadows(g);
  return bake(g);
}
