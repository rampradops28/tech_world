// The 3D models of the Meaning Map, all built from code in a bright cartoon style: the big tilted map (every word is a
// spot, and the district draws it on a canvas), the word desk where you pick a word, the pin that drops on the map,
// the stands of the number board and the search board, the shelf of sentence cards and the filing cabinet of the
// vector index. Generic shapes only: no product logos or mascots.
import * as THREE from 'three';
import { box, rbox, cylinder, mat, ownMat, shadows, bake, textures, withRepeat } from '../../engine/helpers.js';

/** The colour of each group of words, on the map, the boards and the cabinet's drawers. */
export const GROUP_COLOR = { animals: '#ff9f1c', food: '#ff5d73', vehicles: '#2f7de1', places: '#2bb3a3', feelings: '#f2c200', people: '#8e5cf7' };

// =====================================================================
// ground: a floor with a compass rose painted on it in front of the map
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
  // soft mats: sea blue in front of the map, sand under the desk, and one under each board
  const pads = [[0xbfe3ff, 0, -2.6, 20, 5], [0xffe9c4, 0, 3.6, 12, 3.4], [0xd8f1e9, -12, -5.5, 7, 6], [0xe5dcff, 12, -5.5, 7, 6]];
  for (const [col, x, z, w, d] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // a compass rose on the floor: four long points and four short ones
  const rose = new THREE.Group();
  const navy = mat(0x34425c), red = mat(0xe8463c), gold = mat(0xffc533);
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0, L = long ? 2.6 : 1.5;
    const shape = new THREE.Shape([new THREE.Vector2(0, L), new THREE.Vector2(0.38, 0), new THREE.Vector2(0, -0.2), new THREE.Vector2(-0.38, 0)]);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), i === 0 ? red : long ? navy : gold);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -i * Math.PI / 4;
    m.position.y = 0.002 * i;
    m.userData.noShadow = true;
    rose.add(m);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.05, 48), navy);
  ring.rotation.x = -Math.PI / 2;
  ring.userData.noShadow = true;
  rose.add(ring);
  rose.scale.setScalar(0.75);
  rose.position.set(0, G + 0.03, 8.4);
  g.add(rose);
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
// the map: a big tilted board on legs, framed like an old chart (the picture is a canvas the district draws)
// =====================================================================
export const MAP = { w: 17, h: 10.625, y: 6.8, z: -8.5, tilt: 0.34 };
export function buildMapStand(G) {
  const g = new THREE.Group();
  const frame = mat(0x6b4a2b), brass = mat(0xd9a441);
  const tilted = new THREE.Group();
  tilted.position.set(0, G + MAP.y, MAP.z);
  tilted.rotation.x = -MAP.tilt;
  const { w, h } = MAP;
  tilted.add(box(w + 0.9, h + 0.9, 0.2, frame, 0, 0, -0.14));
  for (const [x, y, bw, bh] of [[0, h / 2 + 0.32, w + 0.9, 0.22], [0, -h / 2 - 0.32, w + 0.9, 0.22], [-w / 2 - 0.32, 0, 0.22, h + 0.9], [w / 2 + 0.32, 0, 0.22, h + 0.9]]) {
    tilted.add(box(bw, bh, 0.1, brass, x, y, 0.0));
  }
  // brass corners
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) tilted.add(cylinder(0.32, 0.16, brass, sx * (w / 2 + 0.32), sy * (h / 2 + 0.32), 0.02, 16).rotateX(Math.PI / 2));
  g.add(tilted);
  const backZ = MAP.z - Math.sin(MAP.tilt) * (h / 2) - 0.4;
  for (const s of [-1, 1]) {
    g.add(box(0.38, MAP.y + 3.6, 0.38, frame, s * (w / 2 - 1.2), G + (MAP.y + 3.6) / 2, backZ));
    g.add(box(0.38, 0.38, 2.6, frame, s * (w / 2 - 1.2), G + 0.19, backZ + 0.7));
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// the pin that drops on the map at the chosen word, and the glowing ball a query flies as
// =====================================================================
export function makePin(color = 0xe8463c) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12), ownMat(color, { emissive: color, emissiveIntensity: 0.35 }));
  head.position.y = 1.0;
  head.castShadow = true;
  g.add(head);
  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.9, 8), mat(0xdfe6ee));
  needle.rotation.x = Math.PI;
  needle.position.y = 0.45;
  g.add(needle);
  g.userData.keep = true;
  return { group: g, head };
}

export function makeOrb(color = 0x5fd3ff) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), ownMat(color, { emissive: color, emissiveIntensity: 1.2 }));
  m.userData.keep = true;
  return m;
}

// =====================================================================
// the word desk: a curved desk with a big round "drop a pin" button in the middle
// =====================================================================
export const DESK = { w: 8.4, topY: 1.25, depth: 1.6 };
export function buildDesk(G) {
  const g = new THREE.Group();
  const body = mat(0x2bb3a3), cream = mat(0xfff3dc), dark = mat(0x34425c), brass = mat(0xd9a441);
  g.add(rbox(DESK.w, 1.0, DESK.depth, 0.12, body, 0, G + 0.5, 0));
  const top = rbox(DESK.w + 0.3, 0.16, DESK.depth + 0.4, 0.06, cream, 0, G + DESK.topY - 0.2, 0);
  top.rotation.x = 0.35;
  g.add(top);
  g.add(box(DESK.w + 0.3, 0.25, 0.2, dark, 0, G + 0.12, DESK.depth / 2));
  // little letter keys either side of the button
  const keyMat = mat(0xffffff);
  for (let i = 0; i < 10; i++) {
    const x = (i < 5 ? -3.3 : 1.3) + (i % 5) * 0.5;
    const k = box(0.36, 0.12, 0.36, keyMat, x, G + 1.2, 0.05);
    k.rotation.x = 0.35;
    g.add(k);
  }
  g.add(cylinder(0.62, 0.18, brass, 0, G + 1.18, 0, 24).rotateX(0.35));
  shadows(g);
  return bake(g);
}
/** The desk's round button (it glows when a word is picked). */
export function makeDeskButton() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.2, 24), ownMat(0xe8463c, { emissive: 0xe8463c, emissiveIntensity: 0.2 }));
  m.rotation.x = 0.35;
  m.userData.keep = true;
  return m;
}

// =====================================================================
// the stand of a board (the board itself is a canvas the district draws)
// =====================================================================
export function buildBoardStand(G, w, h, y, color = 0xd9a441) {
  const g = new THREE.Group();
  const dark = mat(0x34425c), trim = mat(color);
  g.add(box(w + 0.5, h + 0.5, 0.2, dark, 0, G + y, -0.12));
  g.add(box(w + 0.6, 0.18, 0.12, trim, 0, G + y + h / 2 + 0.2, 0));
  for (const s of [-1, 1]) g.add(box(0.3, y - h / 2 + 0.2, 0.3, dark, s * (w / 2 - 0.6), G + (y - h / 2) / 2, -0.15));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the shelf of sentence cards (Intermediate): the things a search can find
// =====================================================================
export function buildShelf(G) {
  const g = new THREE.Group();
  const wood = mat(0xc98b4e), dark = mat(0x8a5a2b);
  g.add(box(3.6, 0.12, 1.0, dark, 0, G + 0.06, 0));
  for (const s of [-1, 1]) g.add(box(0.14, 2.3, 1.0, wood, s * 1.75, G + 1.15, 0));
  for (const y of [0.8, 1.6, 2.3]) g.add(box(3.6, 0.1, 1.0, wood, 0, G + y, 0));
  g.add(box(3.6, 2.3, 0.08, dark, 0, G + 1.15, -0.48));
  // the cards: twelve, standing on two shelves
  const cols = [0xfff3dc, 0xe6f5ff, 0xfde6ea, 0xe8f7df];
  for (let i = 0; i < 12; i++) {
    const row = Math.floor(i / 6), x = -1.4 + (i % 6) * 0.56;
    const c = box(0.42, 0.6, 0.05, mat(cols[i % 4]), x, G + (row ? 1.95 : 1.15), 0.1 - (i % 2) * 0.12);
    c.rotation.x = -0.12;
    g.add(c);
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// the filing cabinet of the vector index (Advanced): one drawer per group of similar things
// =====================================================================
export function buildCabinet(G, colors) {
  const g = new THREE.Group();
  const still = new THREE.Group();
  const body = mat(0x5a6b85), dark = mat(0x34425c);
  still.add(rbox(3.0, 2.3, 1.4, 0.08, body, 0, G + 1.15, 0));
  still.add(box(3.1, 0.12, 1.5, dark, 0, G + 2.36, 0));
  shadows(still);
  g.add(bake(still));
  // six drawers, two columns of three; each slides out (position.z) when it is searched
  const drawers = colors.map((c, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const d = new THREE.Group();
    d.position.set(col ? 0.74 : -0.74, G + 1.9 - row * 0.7, 0.66);
    const front = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 0.14), mat(new THREE.Color(c).getHex()));
    front.castShadow = true;
    d.add(front);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.1), mat(0xdfe6ee));
    handle.position.z = 0.1;
    d.add(handle);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.45, 1.1), mat(0xf4f6fa));
    tray.position.z = -0.6;
    d.add(tray);
    d.userData.keep = true;
    g.add(d);
    return d;
  });
  return { group: g, drawers };
}
