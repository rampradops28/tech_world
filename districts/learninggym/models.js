// The 3D models of the Learning Gym, all built from code in a bright cartoon style: the practice field (a big tilted
// board where every fruit is a dot and the model's fence moves), the basket of practice fruit, the checking lamp, the
// knob desk (the model's weights), the learning-rate lever, the locked box of exam fruit and the stand of the
// mistakes chart. Generic shapes only: no product logos or mascots.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

export const SWEET = 0xff5d73, SOUR = 0x7cc242;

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
  // gym mats: blue in front of the field, lilac under the desk, warm under the basket, peach by the board
  const pads = [[0x9fc9ff, 0, -3.2, 18, 5], [0xd9d2ff, 0, 3.6, 12, 3.2], [0xffe2b8, -11.5, -3, 5, 4], [0xffd6c9, 12, -6, 6, 6]];
  for (const [col, x, z, w, d] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // running-track lines round the hall
  const white = mat(0xffffff);
  for (const [w, d, x, z] of [[40, 0.18, 0, -20], [0.18, 26, -21, -7], [0.18, 26, 21, -7]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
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
// the practice field: a tilted board on legs (the picture itself is a canvas the district draws)
// =====================================================================
export const FIELD = { w: 15, h: 9.375, y: 6.6, z: -8, tilt: 0.32 };
export function buildFieldStand(G) {
  const g = new THREE.Group();
  const frame = mat(0x34425c), gold = mat(0xffc533);
  const tilted = new THREE.Group();
  tilted.position.set(0, G + FIELD.y, FIELD.z);
  tilted.rotation.x = -FIELD.tilt;
  const { w, h } = FIELD;
  tilted.add(box(w + 0.8, h + 0.8, 0.2, frame, 0, 0, -0.14));
  for (const [x, y, bw, bh] of [[0, h / 2 + 0.3, w + 0.8, 0.22], [0, -h / 2 - 0.3, w + 0.8, 0.22], [-w / 2 - 0.3, 0, 0.22, h + 0.8], [w / 2 + 0.3, 0, 0.22, h + 0.8]]) {
    tilted.add(box(bw, bh, 0.1, gold, x, y, 0.0));
  }
  g.add(tilted);
  // legs: from the floor up to the back of the board
  const backZ = FIELD.z - Math.sin(FIELD.tilt) * (h / 2) - 0.4;
  for (const s of [-1, 1]) {
    g.add(box(0.35, FIELD.y + 3.4, 0.35, frame, s * (w / 2 - 1), G + (FIELD.y + 3.4) / 2, backZ));
    g.add(box(0.35, 0.35, 2.4, frame, s * (w / 2 - 1), G + 0.18, backZ + 0.6));
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// fruit: a ball with a stalk and a leaf, red if sweet, green if sour
// =====================================================================
const fruitGeo = new THREE.SphereGeometry(0.34, 18, 12);
const stalkGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.18, 6);
const leafGeo = new THREE.SphereGeometry(0.11, 8, 6);
export function makeFruit(sweet) {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(fruitGeo, mat(sweet ? SWEET : SOUR));
  ball.castShadow = true;
  g.add(ball);
  const stalk = new THREE.Mesh(stalkGeo, mat(0x6b4a2b));
  stalk.position.y = 0.38;
  g.add(stalk);
  const leaf = new THREE.Mesh(leafGeo, mat(0x3f9b3a));
  leaf.scale.set(1.4, 0.4, 0.8);
  leaf.position.set(0.12, 0.42, 0);
  g.add(leaf);
  g.userData.keep = true;
  return g;
}

// =====================================================================
// the basket of practice fruit: up to four crates, shown as the basket grows
// =====================================================================
function crate(G, x, y, z, seed) {
  const g = new THREE.Group();
  const wood = mat(0xd9a066), dark = mat(0xa8743f);
  g.add(box(2.2, 1, 1.5, dark, x, G + y + 0.5, z));
  for (const s of [-1, 1]) {
    g.add(box(2.3, 0.22, 0.08, wood, x, G + y + 0.25, z + s * 0.78));
    g.add(box(2.3, 0.22, 0.08, wood, x, G + y + 0.75, z + s * 0.78));
    g.add(box(0.08, 0.22, 1.6, wood, x + s * 1.13, G + y + 0.5, z));
  }
  // fruit heaped on top
  let r = seed;
  const rand = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(fruitGeo, mat(rand() < 0.5 ? SWEET : SOUR));
    m.scale.setScalar(0.85);
    m.position.set(x - 0.75 + (i % 3) * 0.75 + (rand() - 0.5) * 0.15, G + y + 1.15 + (rand() * 0.1), z - 0.45 + Math.floor(i / 3) * 0.45);
    g.add(m);
  }
  shadows(g);
  return bake(g);
}
/** Crates at the basket's spot: crates[i] for i = 0..3 (two on the floor, two stacked on them). */
export function buildCrates(G) {
  return [[-0.6, 0, 0], [1.7, 0, 0.1], [-0.6, 1.0, 0], [1.7, 1.0, 0.1]].map(([x, y, z], i) => crate(G, x, y + (y ? 0.45 : 0), z, 11 + i * 7));
}

// =====================================================================
// the checking lamp: a post with a big round lamp, green for right, red for wrong
// =====================================================================
export function buildLamp(G) {
  const g = new THREE.Group();
  const dark = mat(0x34425c);
  const still = new THREE.Group();
  still.add(cylinder(0.7, 0.25, dark, 0, G + 0.12, 0, 20));
  still.add(cylinder(0.12, 4.2, dark, 0, G + 2.2, 0, 10));
  still.add(cylinder(0.85, 0.3, dark, 0, G + 4.3, 0, 22));
  shadows(still);
  g.add(bake(still));
  const lampMat = ownMat(0xdfe6ee, { emissive: 0x000000, emissiveIntensity: 1 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16), lampMat);
  bulb.position.y = G + 5;
  g.add(bulb);
  return { group: g, lampMat };
}

// =====================================================================
// the knob desk: a sloping desk; the district puts the knobs on it
// =====================================================================
export const DESK = { w: 9.6, tilt: 0.55, topY: 1.35, depth: 1.6 };
export function buildDesk(G) {
  const g = new THREE.Group();
  const body = mat(0x8f7cf2), dark = mat(0x34425c), cream = mat(0xfff3dc);
  g.add(box(DESK.w, 1.0, DESK.depth, body, 0, G + 0.5, 0));
  const top = rbox(DESK.w + 0.3, 0.16, DESK.depth + 0.5, 0.06, cream, 0, G + DESK.topY - 0.2, 0);
  top.rotation.x = DESK.tilt;
  g.add(top);
  g.add(box(DESK.w + 0.3, 0.25, 0.2, dark, 0, G + 0.12, DESK.depth / 2));
  shadows(g);
  return bake(g);
}
/** One knob: a dial facing up the desk's slope, with a pointer that turns (pivot.rotation.y). */
const dialGeo = new THREE.CylinderGeometry(0.4, 0.44, 0.16, 24);
const capGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14);
const pointerGeo = new THREE.BoxGeometry(0.08, 0.06, 0.34);
export function makeDial(color = 0xff9f1c) {
  const g = new THREE.Group();
  g.rotation.x = DESK.tilt;
  const base = new THREE.Mesh(dialGeo, mat(0xffffff));
  base.castShadow = true;
  g.add(base);
  const pivot = new THREE.Group();
  pivot.position.y = 0.09;
  const ptr = new THREE.Mesh(pointerGeo, mat(color));
  ptr.position.z = -0.17;
  pivot.add(ptr);
  pivot.add(new THREE.Mesh(capGeo, mat(0x34425c)));
  g.add(pivot);
  g.userData.keep = true;
  return { group: g, pivot };
}

// =====================================================================
// the learning-rate lever: a board with a slot, and a handle at one of three notches
// =====================================================================
export function buildLever(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const dark = mat(0x34425c), cream = mat(0xfff3dc);
  still.add(box(3.6, 1.0, 0.8, mat(0xff9f1c), 0, G + 0.5, 0));
  const top = box(3.4, 0.12, 0.7, cream, 0, G + 1.06, 0);
  still.add(top);
  still.add(box(2.8, 0.06, 0.14, dark, 0, G + 1.13, 0));
  for (const x of [-1.2, 0, 1.2]) still.add(box(0.06, 0.07, 0.4, dark, x, G + 1.13, 0));
  shadows(still);
  g.add(bake(still));
  const handle = new THREE.Group();
  handle.add(cylinder(0.06, 1.1, dark, 0, G + 1.65, 0, 8));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), ownMat(0xe5484d));
  knob.position.y = G + 2.2;
  knob.castShadow = true;
  handle.add(knob);
  g.add(handle);
  return { group: g, handle };
}

// =====================================================================
// the locked box of exam fruit
// =====================================================================
export function buildExamBox(G) {
  const g = new THREE.Group();
  const wood = mat(0x5aa9e6), dark = mat(0x34425c), gold = mat(0xffc533);
  g.add(rbox(2.6, 1.3, 1.6, 0.08, wood, 0, G + 0.65, 0));
  g.add(rbox(2.7, 0.35, 1.7, 0.08, mat(0x3f8fd2), 0, G + 1.45, 0));
  for (const x of [-1, 1]) g.add(box(0.14, 1.66, 1.72, dark, x * 0.95, G + 0.83, 0));
  g.add(box(0.5, 0.45, 0.18, gold, 0, G + 1.05, 0.85));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16, Math.PI), gold);
  shackle.position.set(0, G + 1.28, 0.85);
  g.add(shackle);
  shadows(g);
  return bake(g);
}

// =====================================================================
// the stand for the mistakes chart
// =====================================================================
export function buildBoardStand(G, w, h, y) {
  const g = new THREE.Group();
  const dark = mat(0x34425c), gold = mat(0xffc533);
  g.add(box(w + 0.5, h + 0.5, 0.2, dark, 0, G + y, -0.12));
  g.add(box(w + 0.6, 0.18, 0.12, gold, 0, G + y + h / 2 + 0.2, 0));
  for (const s of [-1, 1]) g.add(box(0.3, y - h / 2 + 0.2, 0.3, dark, s * (w / 2 - 0.6), G + (y - h / 2) / 2, -0.15));
  shadows(g);
  return bake(g);
}
