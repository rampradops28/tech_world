// The 3D models of the Memory Desk, all built from code in a bright cartoon style: the big tilted desk (the context
// window; its paper cards are a canvas the district draws), the giant phone showing the chat app's full record, the
// wastebasket the oldest cards fall into, the reading robot (the model), the stand of the tokens chart, the summary
// pad (Intermediate) and the memory drawer, a filing cabinet (Advanced). Generic shapes only: no logos or mascots.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

export const KIND_COLOUR = { system: 0xffd166, user: 0xffffff, assistant: 0xdff1ff, summary: 0xfff1a8, memory: 0xd9f7e3 };

// =====================================================================
// ground: a warm floor with rugs under each station
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = textures.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xfff4e6, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  const rugs = [[0xffe08a, 0, -6, 19, 9], [0xcfe3ff, -12.5, -2.5, 6, 6], [0xffd0d6, 10, -2.5, 4, 4], [0xd9d2ff, 13.5, -8.5, 6, 5],
    [0xfff1a8, -5, 4.5, 5, 3.4], [0xc9f0d8, 5.5, 4.5, 5, 3.4]];
  for (const [col, x, z, w, d] of rugs) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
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
// the desk: a giant drafting desk with a tilted top (the canvas), a pencil tray and wooden legs
// =====================================================================
export const DESKB = { w: 16, h: 10, y: 6.2, z: -9.5, tilt: 0.42 };
export function buildDeskStand(G) {
  const g = new THREE.Group();
  const wood = mat(0xc98a4b), dark = mat(0x8a5a2b), cream = mat(0xfff3dc);
  const tilted = new THREE.Group();
  tilted.position.set(0, G + DESKB.y, DESKB.z);
  tilted.rotation.x = -DESKB.tilt;
  const { w, h } = DESKB;
  tilted.add(rbox(w + 1, h + 1, 0.35, 0.12, wood, 0, 0, -0.22));
  // the pencil tray along the bottom edge, with two pencils
  tilted.add(box(w + 1, 0.3, 0.7, dark, 0, -h / 2 - 0.55, 0.25));
  for (const [x, col] of [[-4, 0xffc533], [3.2, 0xff6b6b]]) {
    const p = cylinder(0.09, 2.2, mat(col), x, -h / 2 - 0.3, 0.35, 6);
    p.rotation.z = Math.PI / 2;
    tilted.add(p);
  }
  g.add(tilted);
  // legs and feet
  const backZ = DESKB.z - Math.sin(DESKB.tilt) * (h / 2) - 0.5;
  for (const s of [-1, 1]) {
    g.add(box(0.45, DESKB.y + 3.2, 0.45, dark, s * (w / 2 - 1), G + (DESKB.y + 3.2) / 2, backZ));
    g.add(box(0.45, DESKB.y - 2.6, 0.45, dark, s * (w / 2 - 1), G + (DESKB.y - 2.6) / 2, DESKB.z + 2.0));
    g.add(box(0.5, 0.4, 4.2, dark, s * (w / 2 - 1), G + 0.2, backZ + 1.6));
  }
  g.add(box(w - 1.5, 0.3, 0.3, dark, 0, G + 1.5, backZ));
  g.add(box(1.6, 0.2, 1.6, cream, 0, G + 0.1, DESKB.z + 2.6));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the chat app: a giant phone on a stand; the district draws the chat on a canvas in its screen
// =====================================================================
export const PHONE = { w: 5.2, h: 8.2, y: 5.2 };
export function buildPhone(G) {
  const g = new THREE.Group();
  const body = mat(0x2b3650), dark = mat(0x1b2234), pink = mat(0xff7aa2);
  g.add(rbox(PHONE.w + 0.6, PHONE.h + 1.2, 0.45, 0.35, body, 0, G + PHONE.y, -0.25));
  g.add(cylinder(0.25, 0.08, dark, 0, G + PHONE.y + PHONE.h / 2 + 0.32, 0.02, 14).rotateX(Math.PI / 2));
  g.add(box(0.9, G + PHONE.y - PHONE.h / 2 - 0.5, 0.5, pink, 0, (PHONE.y - PHONE.h / 2 - 0.5) / 2 + G, -0.4));
  g.add(rbox(3.2, 0.3, 2.2, 0.1, pink, 0, G + 0.15, -0.4));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the wastebasket: an open basket of slats; the district fills it with crumpled paper balls
// =====================================================================
export function buildBin(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const blue = mat(0x5aa9e6), rim = mat(0x2f6fb0);
  still.add(cylinder(1.05, 0.12, rim, 0, G + 0.06, 0, 24));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const s = box(0.26, 2.0, 0.08, blue, Math.sin(a) * 1.15, G + 1.05, Math.cos(a) * 1.15);
    s.rotation.y = a;
    s.rotation.x = 0.08;
    still.add(s);
  }
  const top = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 8, 32), rim);
  top.rotation.x = Math.PI / 2;
  top.position.y = G + 2.05;
  still.add(top);
  shadows(still);
  g.add(bake(still));
  const balls = new THREE.Group();
  const paper = mat(0xf7f3ea);
  const geo = new THREE.IcosahedronGeometry(0.3, 0);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(geo, paper);
    const a = i * 2.39, r = 0.2 + (i % 3) * 0.28;
    m.position.set(Math.sin(a) * r, G + 0.35 + Math.floor(i / 5) * 0.4, Math.cos(a) * r);
    m.rotation.set(i, i * 1.7, i * 0.3);
    m.castShadow = true;
    m.visible = false;
    balls.add(m);
  }
  balls.userData.keep = true;
  g.add(balls);
  return { group: g, balls };
}

// =====================================================================
// the reader: a friendly robot (the model) that reads only what is on the desk
// =====================================================================
export function buildReader(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const body = mat(0x8f7cf2), dark = mat(0x34425c), cream = mat(0xfff3dc);
  still.add(cylinder(0.9, 0.3, dark, 0, G + 0.15, 0, 20));
  still.add(rbox(1.5, 1.7, 1.1, 0.3, body, 0, G + 1.3, 0));
  still.add(rbox(0.9, 0.6, 0.12, 0.08, cream, 0, G + 1.4, 0.56));
  for (const s of [-1, 1]) {
    const arm = cylinder(0.14, 1.2, body, s * 0.95, G + 1.35, 0.25, 8);
    arm.rotation.x = -1.0;
    still.add(arm);
  }
  shadows(still);
  g.add(bake(still));
  const head = new THREE.Group();
  head.position.y = G + 2.75;
  head.add(rbox(1.6, 1.1, 1.2, 0.35, body, 0, 0, 0));
  head.add(rbox(1.3, 0.7, 0.1, 0.2, dark, 0, 0, 0.6));
  const eyeMat = ownMat(0x7ef9ff, { emissive: 0x2fd8ff, emissiveIntensity: 1 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), eyeMat);
    e.position.set(s * 0.3, 0.02, 0.66);
    e.scale.z = 0.4;
    head.add(e);
    eyes.push(e);
  }
  head.add(cylinder(0.04, 0.45, dark, 0, 0.75, 0, 6));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), ownMat(0xff7aa2, { emissive: 0xff7aa2, emissiveIntensity: 0.6 }));
  bulb.position.y = 1.02;
  head.add(bulb);
  shadows(head);
  g.add(head);
  return { group: g, head, eyes, eyeMat };
}

// =====================================================================
// the stand for the tokens chart (as in the Learning Gym)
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

// =====================================================================
// the summary pad: a yellow notepad on an easel; the district writes the summary on a canvas
// =====================================================================
export const PAD = { w: 3.2, h: 3.6, y: 2.6, tilt: 0.25 };
export function buildPad(G) {
  const g = new THREE.Group();
  const wood = mat(0xc98a4b), yellow = mat(0xffd84d), ring = mat(0x8a96aa);
  for (const s of [-1, 1]) {
    const leg = box(0.16, 4.4, 0.16, wood, s * 1.3, G + 2.1, 0.2);
    leg.rotation.z = s * -0.08;
    g.add(leg);
  }
  const back = box(0.16, 4.2, 0.16, wood, 0, G + 2.0, -0.9);
  back.rotation.x = 0.3;
  g.add(back);
  const tilted = new THREE.Group();
  tilted.position.set(0, G + PAD.y, 0.12);
  tilted.rotation.x = -PAD.tilt;
  tilted.add(box(PAD.w + 0.3, PAD.h + 0.3, 0.16, yellow, 0, 0, -0.1));
  for (let i = 0; i < 7; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), ring);
    r.position.set(-1.35 + i * 0.45, PAD.h / 2 + 0.12, 0);
    tilted.add(r);
  }
  g.add(tilted);
  g.add(box(PAD.w + 0.6, 0.12, 0.5, wood, 0, G + PAD.y - PAD.h / 2 - 0.25, 0.55));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the memory drawer: a filing cabinet with its top drawer pulled out, full of index cards
// =====================================================================
export function buildCabinet(G) {
  const g = new THREE.Group();
  const green = mat(0x3bb273), dark = mat(0x2c3e50), cream = mat(0xfff3dc), brass = mat(0xffc533);
  g.add(rbox(2.6, 3.4, 1.8, 0.08, green, 0, G + 1.7, 0));
  for (const y of [0.65, 1.75]) {
    g.add(box(2.3, 0.95, 0.06, mat(0x46c483), 0, G + y, 0.92));
    g.add(box(0.7, 0.12, 0.12, brass, 0, G + y + 0.15, 0.98));
  }
  // the open top drawer, with a row of cards
  g.add(box(2.3, 0.85, 1.6, mat(0x46c483), 0, G + 2.85, 1.1));
  g.add(box(2.1, 0.1, 1.5, dark, 0, G + 3.25, 1.1));
  g.add(box(0.7, 0.12, 0.12, brass, 0, G + 2.95, 1.94));
  for (let i = 0; i < 9; i++) {
    const c = box(1.9, 0.6, 0.04, i % 3 ? cream : mat(0xd9f7e3), 0, G + 3.45, 0.5 + i * 0.15);
    c.rotation.x = -0.15;
    g.add(c);
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// a paper card in flight (onto the desk, into the basket or into the drawer)
// =====================================================================
const cardGeo = new THREE.BoxGeometry(1.3, 0.04, 0.9);
export function makePaper(kind) {
  const m = new THREE.Mesh(cardGeo, ownMat(KIND_COLOUR[kind] ?? 0xffffff));
  m.castShadow = true;
  m.userData.keep = true;
  return m;
}
