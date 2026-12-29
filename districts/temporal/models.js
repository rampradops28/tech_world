// The 3D models of the Temporal district, all built from code in a bright cartoon style: the mission board with its
// step squares and game pieces, the history scrolls, the job chute (task queue), worker stations, the start kiosk,
// the archive (the Temporal Service), and the little hourglass and mailbox props.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, makeSmoke, nightGlow,
} from '../../engine/helpers.js';
import { makeTextPlane } from '../../engine/labels.js';

const tex = textures;

// =====================================================================
// ground and the board
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  // the worker yard: polished floor under the stations
  const p = tex.polished();
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(13, 20), mat(0xffffff, { map: withRepeat(p.map, 3, 5) }));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(20.5, G + 0.01, -4);
  yard.userData.noShadow = true;
  g.add(yard);
  const yellow = mat(0xffc21a);
  for (const [w, d, x, z] of [[50, 0.15, 1, 11], [0.15, 18, 26.8, -4], [0.15, 18, 14.2 + 2.2, -4]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), yellow);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, G + 0.02, z);
    s.userData.noShadow = true;
    g.add(s);
  }
  return bake(g);
}

/** The mission board: a big low table painted like a board game, with a row (lane) per mission. */
export function buildBoard(G, lanes, x0, x1) {
  const g = new THREE.Group();
  const zMin = Math.min(...lanes) - 2.9, zMax = Math.max(...lanes) + 1.9;
  const w = x1 - x0, cx = (x0 + x1) / 2;
  g.add(rbox(w, 0.3, zMax - zMin, 0.12, mat(0x2a6f5b), cx, G + 0.15, (zMin + zMax) / 2));
  // a wooden rim
  const wood = mat(0xb07a45);
  for (const z of [zMin, zMax]) g.add(box(w + 0.4, 0.42, 0.3, wood, cx, G + 0.21, z));
  for (const x of [x0, x1]) g.add(box(0.3, 0.42, zMax - zMin + 0.3, wood, x, G + 0.21, (zMin + zMax) / 2));
  // each lane: a cream path, with a start pad at the left
  for (const z of lanes) {
    g.add(box(w - 1.2, 0.04, 2.5, mat(0xf3ead2), cx, G + 0.32, z));
    g.add(cylinder(0.95, 0.12, mat(0xff8f3d), x0 + 1.6, G + 0.38, z, 28));
  }
  shadows(g);
  return bake(g);
}

/** A step square on the board; its colour shows its state, so it keeps a material of its own. */
export function makeTile() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.1), ownMat(0xcfd6df));
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.keep = true;
  return m;
}

/** A game piece (one mission): a cone body and a round head in the mission's colour. */
export function makePawn(color) {
  const g = new THREE.Group();
  const m = ownMat(color, { emissive: color, emissiveIntensity: 0.15 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 20), m);
  body.position.y = 0.5;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20), m);
  neck.position.y = 0.98;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), m);
  head.position.y = 1.28;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.12, 24), m);
  base.position.y = 0.06;
  g.add(body, neck, head, base);
  g.userData.keep = true;
  g.userData.mat = m;
  shadows(g);
  return g;
}

// =====================================================================
// a history scroll: a parchment strip between two wooden rollers, drawn on a canvas
// =====================================================================
const CHIP_PX = 128;
export const SCROLL_CHIPS = 16;

export function buildScroll(width, height) {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = CHIP_PX * SCROLL_CHIPS;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.DoubleSide }));
  paper.userData.keep = true;
  g.add(paper);
  const wood = mat(0x8a5a32);
  for (const s of [-1, 1]) {
    const r = cylinder(0.13, height + 0.35, wood, s * (width / 2 + 0.1), 0, 0, 14);
    g.add(r);
    for (const e of [-1, 1]) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), mat(0xd8a640)).translateX(s * (width / 2 + 0.1)).translateY(e * (height / 2 + 0.2)));
  }
  shadows(g);
  const ctx = canvas.getContext('2d');
  /** Draws the chips: [{ icon, text, color }], newest last; `hidden` = how many older ones are rolled up. */
  g.draw = (chips, hidden, footer = '') => {
    ctx.fillStyle = '#fbf3dc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#d8c08a';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let x = 0;
    if (hidden > 0) {
      ctx.fillStyle = '#a58a55';
      ctx.font = '600 26px "Segoe UI", sans-serif';
      ctx.fillText(`…${hidden}`, CHIP_PX / 2, 48);
      ctx.fillText('earlier', CHIP_PX / 2, 82);
      x = CHIP_PX;
    }
    for (const c of chips) {
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(x + 6, 12, CHIP_PX - 12, 104, 14);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 34px "Segoe UI Emoji", "Segoe UI", sans-serif';
      ctx.fillText(`${c.icon}`, x + CHIP_PX / 2, 44);
      ctx.font = '700 24px "Segoe UI", sans-serif';
      ctx.fillText(c.text, x + CHIP_PX / 2, 88, CHIP_PX - 18);
      x += CHIP_PX;
    }
    if (footer) {
      ctx.fillStyle = '#7a6235';
      ctx.font = '600 30px "Segoe UI", sans-serif';
      ctx.fillText(footer, canvas.width - 260, 64);
    }
    texture.needsUpdate = true;
  };
  return g;
}

// =====================================================================
// the job chute (task queue): a long glass-sided belt along z
// =====================================================================
export function buildChute(G, x, z0, z1) {
  const g = new THREE.Group();
  const L = z1 - z0, cz = (z0 + z1) / 2;
  g.add(box(1.6, 0.9, L, MATS.paintedSteel(0x3d5a80), x, G + 0.45, cz));
  const rub = tex.rubber();
  const belt = box(1.3, 0.05, L - 0.2, mat(0xffffff, { map: withRepeat(rub.map, 1, L / 0.7) }), x, G + 0.93, cz);
  belt.material = belt.material.clone();
  belt.userData.keep = true;
  g.add(belt);
  for (const s of [-1, 1]) {
    g.add(box(0.08, 0.5, L, MATS.steel(), x + s * 0.78, G + 1.15, cz));
    g.add(box(0.06, 0.06, L, MATS.glow(0x3d9bff, 1.4), x + s * 0.78, G + 1.42, cz));
  }
  // an arch over the head of the queue
  for (const s of [-1, 1]) g.add(box(0.2, 3.2, 0.2, MATS.darkSteel(), x + s * 1.0, G + 1.6, z0 + 0.4));
  g.add(box(2.4, 0.3, 0.3, MATS.darkSteel(), x, G + 3.2, z0 + 0.4));
  shadows(g);
  bake(g);
  return { group: g, belt };
}

/** A task card: blue = workflow task, orange = activity task, purple = a compensation. */
const tokenGeo = new THREE.BoxGeometry(0.85, 0.14, 0.6);
export function makeToken(color) {
  const m = new THREE.Mesh(tokenGeo, mat(color, { emissive: color, emissiveIntensity: 0.25 }));
  m.castShadow = true;
  return m;
}

// =====================================================================
// a worker station: a booth with a round robot worker, a screen and a lamp on top; it faces -x (towards the chute)
// =====================================================================
export function buildWorker(G) {
  const g = new THREE.Group();
  g.add(box(4.2, 0.25, 4.4, MATS.concrete(), 0, G + 0.12, 0));
  const wall = MATS.paintedSteel(0x5b7db1);
  g.add(box(0.25, 3.2, 4.2, wall, 1.9, G + 1.85, 0));
  for (const s of [-1, 1]) g.add(box(3.6, 3.2, 0.2, wall, 0.2, G + 1.85, s * 2.1));
  g.add(box(4.2, 0.25, 4.6, MATS.darkSteel(), 0.1, G + 3.55, 0));
  // the desk
  g.add(box(1.3, 0.12, 2.8, mat(0xd9b27c), -0.9, G + 1.05, 0));
  for (const z of [-1.2, 1.2]) g.add(box(1.1, 0.95, 0.1, MATS.darkSteel(), -0.9, G + 0.55, z));
  // the robot worker: body, head, eyes
  const robot = mat(0xf2f4f7);
  g.add(rbox(0.9, 1.1, 0.9, 0.3, robot, 0.4, G + 1.0, 0));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), robot).translateX(0.4).translateY(G + 1.9));
  const eyeMat = ownMat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1.5 });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), eyeMat);
    e.position.set(0.02, G + 1.95, s * 0.15);
    e.userData.keep = true;
    g.add(e);
  }
  // a screen on the back wall, lit while the worker is up
  const screenMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.2 });
  const screen = box(0.06, 1.0, 1.8, screenMat, 1.74, G + 2.4, 0);
  screen.userData.keep = true;
  g.add(screen);
  // the lamp on the roof
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 2 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), lampMat);
  lamp.position.set(0.1, G + 3.68, 0);
  lamp.userData.keep = true;
  g.add(lamp);
  const smoke = makeSmoke(0x2a2a2a, 10, { rise: 1, spread: 0.7, size: 1.4, life: 2.8 });
  smoke.position.set(0.1, G + 3.8, 0);
  smoke.userData.active = false;
  g.add(smoke);
  shadows(g);
  bake(g);
  return { group: g, screenMat, lampMat, eyeMat, smoke, desk: new THREE.Vector3(-0.9, G + 1.25, 0) };
}

// =====================================================================
// the start kiosk (the client that starts workflows)
// =====================================================================
export function buildKiosk(G) {
  const g = new THREE.Group();
  g.add(box(3, 0.25, 3, MATS.concrete(), 0, G + 0.12, 0));
  g.add(rbox(1.6, 2.2, 1.4, 0.15, MATS.paintedSteel(0xff8f3d), 0, G + 1.35, 0));
  const scr = mat(0x1d3557, { emissive: 0x3d9bff, emissiveIntensity: 0.6 });
  nightGlow(scr, 0.6, 2);
  const s = box(1.2, 0.8, 0.05, scr, 0, G + 1.9, 0.72);
  g.add(s);
  g.add(cylinder(0.18, 0.12, MATS.glow(0xff3b3b, 1.6), 0.35, G + 1.2, 0.75, 16).rotateX(Math.PI / 2));
  g.add(box(2.2, 0.15, 1.8, MATS.darkSteel(), 0, G + 2.6, 0.1));
  const sign = makeTextPlane('🚀 START', { height: 0.5, fontSize: 56, bg: '#1d2742', pad: 16 });
  sign.position.set(0, G + 2.95, 0.3);
  g.add(sign);
  shadows(g);
  return bake(g);
}

// =====================================================================
// the archive: the Temporal Service, which keeps every history (stone, columns, shelves of scrolls)
// =====================================================================
export function buildArchive(G, w = 16) {
  const g = new THREE.Group();
  const stone = mat(0xe8e1d2);
  g.add(box(w, 0.5, 5, stone, 0, G + 0.25, 0));
  g.add(box(w - 0.6, 0.3, 4.4, stone, 0, G + 0.65, 0));
  g.add(box(w - 1, 4.2, 0.5, mat(0xd9cfba), 0, G + 2.9, -1.9));
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + 1.1 + i * ((w - 2.2) / 5);
    g.add(cylinder(0.32, 4.2, stone, x, G + 2.9, 1.6, 18));
  }
  g.add(box(w, 0.55, 5, stone, 0, G + 5.25, 0));
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 1.6)]);
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 4.6, bevelEnabled: false }), stone);
  ped.position.set(0, G + 5.5, -2.3);
  g.add(ped);
  // shelves of scrolls on the back wall
  const shelf = mat(0x8a5a32), roll = mat(0xf3e6c4);
  for (const y of [1.6, 2.7, 3.8]) {
    g.add(box(w - 2.5, 0.1, 0.8, shelf, 0, G + y, -1.35));
    for (let x = -w / 2 + 1.8; x < w / 2 - 1.6; x += 0.55) g.add(cylinder(0.18, 0.7, roll, x, G + y + 0.2, -1.35, 10).rotateX(Math.PI / 2));
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// props that sit on a step: an hourglass (a timer) and a mailbox (a signal)
// =====================================================================
export function makeHourglass() {
  const g = new THREE.Group();
  const glassMat = mat(0xa8d8ff, { roughness: 0.05, transparent: true, opacity: 0.45, envMapIntensity: 1 });
  const sand = mat(0xf2c25b);
  const wood = mat(0x8a5a32);
  const inner = new THREE.Group();
  for (const s of [-1, 1]) {
    inner.add(box(1.0, 0.12, 1.0, wood, 0, s * 0.72, 0));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.65, 18, 1, true), glassMat);
    cone.position.y = s * 0.34;
    if (s > 0) cone.rotation.x = Math.PI;
    inner.add(cone);
  }
  for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) inner.add(cylinder(0.04, 1.4, wood, x, 0, z, 6));
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.4, 16), sand);
  top.rotation.x = Math.PI;
  top.position.y = 0.25;
  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 16), sand);
  bottom.position.y = -0.5;
  inner.add(top, bottom);
  inner.position.y = 0.85;
  g.add(inner);
  g.userData.keep = true;
  g.inner = inner;
  /** k = 0..1 of the wait: sand runs from the top bulb to the bottom one. */
  g.setSand = (k) => {
    top.scale.setScalar(Math.max(0.05, 1 - k));
    bottom.scale.setScalar(Math.max(0.05, k));
  };
  shadows(g);
  return g;
}

export function makeMailbox() {
  const g = new THREE.Group();
  g.add(cylinder(0.06, 1.0, MATS.darkSteel(), 0, 0.5, 0, 8));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 18, 1, false, 0, Math.PI), mat(0x2f7de1));
  body.rotation.z = Math.PI / 2;
  body.rotation.y = Math.PI / 2;
  body.position.y = 1.1;
  g.add(body);
  g.add(box(0.8, 0.3, 0.6, mat(0x2f7de1), 0, 0.95, 0));
  const flag = new THREE.Group();
  flag.add(box(0.04, 0.5, 0.04, mat(0xe5484d), 0, 0.25, 0));
  flag.add(box(0.04, 0.18, 0.25, mat(0xe5484d), 0, 0.42, 0.12));
  flag.position.set(0.42, 0.95, 0);
  g.add(flag);
  g.flag = flag;
  g.userData.keep = true;
  shadows(g);
  return g;
}
