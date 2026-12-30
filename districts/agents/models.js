// The 3D models of the Agent Workshop, all built from code in a bright cartoon style: the workshop floor, the tool
// wall (one station per tool, risky ones striped), the little robot agent (and its smaller helper), the approval desk,
// a padlock for locked tools, and the stands of the scratchpad and plan boards. Generic shapes only: no product logos
// or mascots.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

export const TOOL_COLORS = {
  weather: 0xffd76a, web: 0x8fc8ff, calculator: 0xb9e88a, calendar: 0xffb3c1, messages: 0xffc58a, payments: 0xc9b6ff,
};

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
  // work mats: blue in the middle where the robot walks, lilac by the scratchpad, mint by the plan board,
  // cream by the approval desk
  const pads = [[0xbcd8ff, 0, -4, 24, 10], [0xe0d8ff, -9.5, 0.8, 5, 4], [0xd2f2e2, 9.5, 0.8, 5, 4], [0xfff1cf, 0, 5, 7, 3.2]];
  for (const [col, x, z, w, d] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // a yellow-and-black safety line in front of the tool wall
  const yellow = mat(0xffc533), black = mat(0x2b2b35);
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.35), i % 2 ? black : yellow);
    s.rotation.x = -Math.PI / 2;
    s.position.set(-12.5 + i, G + 0.02, -9.4);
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
// the tool wall: a long pegboard with a station per tool
// =====================================================================
export const WALL = { z: -12, w: 26, h: 5.6 };
export function buildWall(G) {
  const g = new THREE.Group();
  const board = mat(0x3c4a66), wood = mat(0xd9a066), dark = mat(0x2b3448);
  g.add(box(WALL.w, WALL.h, 0.4, board, 0, G + WALL.h / 2, WALL.z - 0.5));
  g.add(box(WALL.w + 0.6, 0.4, 0.7, wood, 0, G + WALL.h + 0.2, WALL.z - 0.4));
  for (const s of [-1, 1]) g.add(box(0.5, WALL.h + 0.6, 0.7, wood, s * (WALL.w / 2 + 0.05), G + (WALL.h + 0.6) / 2, WALL.z - 0.4));
  // pegboard holes
  const holeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6);
  const holes = new THREE.InstancedMesh(holeGeo, dark, 23 * 8);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  let n = 0;
  for (let i = 0; i < 23; i++) for (let j = 0; j < 8; j++) {
    m.compose(new THREE.Vector3(-11 + i, G + 0.5 + j * 0.65, WALL.z - 0.28), q, new THREE.Vector3(1, 1, 1));
    holes.setMatrixAt(n++, m);
  }
  holes.userData.keep = true;
  shadows(g);
  bake(g);
  g.add(holes);
  return g;
}

/** One tool's station: a coloured panel with a glowing frame, a small counter in front, stripes if risky. */
export function buildStation(G, tool, risky) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const col = TOOL_COLORS[tool] ?? 0xffffff;
  still.add(rbox(3.0, 3.4, 0.25, 0.12, mat(col), 0, G + 2.6, WALL.z - 0.1));
  still.add(box(2.6, 1.0, 0.9, mat(0x5a6884), 0, G + 0.5, WALL.z + 0.4));
  still.add(box(2.8, 0.12, 1.05, mat(0xfff3dc), 0, G + 1.06, WALL.z + 0.4));
  if (risky) {
    const yellow = mat(0xffc533), black = mat(0x2b2b35);
    for (let i = 0; i < 6; i++) still.add(box(0.5, 0.32, 0.12, i % 2 ? black : yellow, -1.25 + i * 0.5, G + 4.45, WALL.z + 0.06));
  }
  shadows(still);
  g.add(bake(still));
  // the glowing frame behind the panel: lights up when the robot uses the tool
  const glowMat = ownMat(0xffffff, { emissive: 0x000000, emissiveIntensity: 1 });
  const frame = rbox(3.4, 3.8, 0.12, 0.14, glowMat, 0, G + 2.6, WALL.z - 0.24);
  frame.userData.keep = true;
  g.add(frame);
  // a padlock, shown when the tool is locked (Advanced)
  const lock = new THREE.Group();
  const gold = mat(0xffc533), dark = mat(0x34425c);
  lock.add(rbox(0.9, 0.75, 0.3, 0.08, gold, 0, 0, 0));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 18, Math.PI), dark);
  shackle.position.y = 0.36;
  lock.add(shackle);
  lock.add(box(0.12, 0.25, 0.05, dark, 0, -0.04, 0.17));
  lock.position.set(1.05, G + 1.55, WALL.z + 0.2);
  lock.visible = false;
  lock.userData.keep = true;
  g.add(lock);
  return { group: g, glowMat, lock };
}

// =====================================================================
// the robot agent: wheels, a body, a head with a screen face, an antenna, arms that hold a result card
// =====================================================================
export function buildRobot(color = 0x4f8ff7) {
  const g = new THREE.Group();
  const body = ownMat(color), dark = mat(0x2b3448), light = mat(0xf2f5fa), pink = mat(0xff6f91);
  const base = cylinder(0.5, 0.32, dark, 0, 0.2, 0, 20);
  g.add(base);
  for (const s of [-1, 1]) {
    const wheel = cylinder(0.22, 0.14, mat(0x1d2233), s * 0.5, 0.22, 0, 16);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  g.add(rbox(1.0, 0.95, 0.75, 0.16, body, 0, 0.85, 0));
  g.add(rbox(0.5, 0.36, 0.06, 0.05, light, 0, 0.92, 0.38));
  const head = new THREE.Group();
  head.position.y = 1.62;
  head.add(rbox(0.95, 0.68, 0.72, 0.18, body, 0, 0, 0));
  head.add(rbox(0.74, 0.44, 0.06, 0.08, dark, 0, 0, 0.36));
  const eyeMat = ownMat(0x7ff0ff, { emissive: 0x3fd8ff, emissiveIntensity: 0.9 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), eyeMat);
    eye.position.set(s * 0.17, 0.02, 0.4);
    head.add(eye);
  }
  head.add(cylinder(0.025, 0.3, dark, 0, 0.48, 0, 6));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), pink);
  tip.position.y = 0.66;
  head.add(tip);
  g.add(head);
  // arms reaching forward, and the result card between them
  for (const s of [-1, 1]) {
    const arm = cylinder(0.08, 0.6, body, s * 0.56, 0.95, 0.2, 8);
    arm.rotation.x = Math.PI / 2.6;
    g.add(arm);
  }
  const cardMat = ownMat(0xffffff, { emissive: 0x000000, emissiveIntensity: 0.6 });
  const card = rbox(0.8, 0.55, 0.05, 0.04, cardMat, 0, 1.08, 0.58);
  card.rotation.x = -0.25;
  for (let i = 0; i < 3; i++) card.add(box(0.5 - i * 0.12, 0.05, 0.02, dark, -0.04 * i, 0.13 - i * 0.12, 0.035));
  card.visible = false;
  g.add(card);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.keep = true;
  return { group: g, head, card, cardMat, eyeMat, bodyMat: body };
}

// =====================================================================
// the approval desk: two big buttons and a lamp that glows while the robot waits
// =====================================================================
export function buildDesk(G) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const body = mat(0xff9f1c), cream = mat(0xfff3dc), dark = mat(0x34425c);
  still.add(box(4.2, 1.0, 1.4, body, 0, G + 0.5, 0));
  still.add(rbox(4.4, 0.14, 1.6, 0.05, cream, 0, G + 1.07, 0));
  for (const x of [-1, 1]) still.add(cylinder(0.42, 0.14, dark, x, G + 1.18, 0.1, 20));
  still.add(cylinder(0.08, 1.6, dark, 1.85, G + 1.9, -0.45, 8));
  shadows(still);
  g.add(bake(still));
  const yes = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.2, 20), ownMat(0x2fd27a));
  yes.position.set(-1, G + 1.33, 0.1);
  const no = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.2, 20), ownMat(0xff4d5e));
  no.position.set(1, G + 1.33, 0.1);
  const lampMat = ownMat(0xdfe6ee, { emissive: 0x000000, emissiveIntensity: 1 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12), lampMat);
  lamp.position.set(1.85, G + 2.85, -0.45);
  for (const m of [yes, no, lamp]) { m.castShadow = true; m.userData.keep = true; g.add(m); }
  return { group: g, lampMat, yes, no };
}

// =====================================================================
// the stand for a board (scratchpad, plan)
// =====================================================================
export function buildBoardStand(G, w, h, y, trim = 0xffc533) {
  const g = new THREE.Group();
  const dark = mat(0x34425c), gold = mat(trim);
  g.add(box(w + 0.5, h + 0.5, 0.2, dark, 0, G + y, -0.12));
  g.add(box(w + 0.6, 0.18, 0.12, gold, 0, G + y + h / 2 + 0.2, 0));
  for (const s of [-1, 1]) g.add(box(0.3, y - h / 2 + 0.2, 0.3, dark, s * (w / 2 - 0.6), G + (y - h / 2) / 2, -0.15));
  shadows(g);
  return bake(g);
}
