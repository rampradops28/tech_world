// The 3D models of the Redis district, all built from code in a bright cartoon style: the Speed Library's floor and
// back stacks, the front-desk bookcase (the cache), books, the slow stone archive (the database), glass gauges,
// readers at their lecterns (the app), a board for the other keys, a disk cabinet, owl Sentinels and a loudspeaker.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, instanced, shadows, bake, textures, withRepeat, RoundedBoxGeometry, nightGlow,
} from '../../engine/helpers.js';

const tex = textures;
const WOOD = 0x9b6a3c, WOOD_DARK = 0x6e4524, STONE = 0xe8dcc0, STONE_DARK = 0xc9b99a;

// =====================================================================
// books
// =====================================================================
export const BOOK = { w: 0.8, h: 1.15, d: 0.75 };
const bookGeo = new RoundedBoxGeometry(BOOK.w, BOOK.h, BOOK.d, 2, 0.04);

/** A book standing up, its spine facing +z. With `own`, it gets a material of its own (its colour changes later). */
export function makeBook(color, own = false) {
  const m = new THREE.Mesh(bookGeo, own ? ownMat(color) : mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A sheet of paper: the request slip a runner carries to the archive. */
export function makeSlip() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.4), mat(0xffffff));
  m.castShadow = true;
  return m;
}

// =====================================================================
// floor and the tall stacks along the back wall
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const p = tex.polished();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xf3e6cf, { map: withRepeat(p.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  // a red carpet from the readers to the desk, and a blue one from the desk to the archive
  g.add(strip(15, 3.2, mat(0xc0392b), -13.2, -1.5, G + 0.015));
  g.add(strip(3, 11, mat(0x2e5c9a), 8, -7.5, G + 0.015));
  g.add(strip(10, 2.6, mat(0x2e5c9a), 3.5, -2.2, G + 0.016));
  // a rug under the readers
  g.add(strip(4.5, 15, mat(0x7a4ea3), -20.5, 0, G + 0.012));
  return bake(g);
}

function strip(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.userData.noShadow = true;
  return m;
}

/** Tall bookcases along a wall, full of books (one instanced mesh for all the books). `x0..x1` along x at depth z. */
export function buildStacks(G, x0, x1, z, seed = 7) {
  const g = new THREE.Group();
  const wood = mat(WOOD_DARK);
  const H = 5.2, rows = 4;
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const books = { 0: [], 1: [], 2: [], 3: [], 4: [] };
  for (let x = x0; x < x1 - 2.9; x += 3.2) {
    const cx = x + 1.5;
    g.add(box(3.1, H, 0.9, wood, cx, G + H / 2, z));
    for (let r = 0; r < rows; r++) {
      const y = 0.25 + r * 1.25;
      g.add(box(3.0, 0.08, 0.8, mat(WOOD), cx, G + y, z + 0.08));
      for (let bx = cx - 1.35; bx < cx + 1.35; bx += 0.22 + rnd() * 0.05) {
        const h = 0.7 + rnd() * 0.35;
        books[Math.floor(rnd() * 5)].push([bx, G + y + 0.04 + h / 2, z + 0.12, 0, 1, h, 1]);
      }
    }
  }
  const colors = [0xc0392b, 0x2e86de, 0x27ae60, 0xf39c12, 0x8e44ad];
  const geo = new THREE.BoxGeometry(0.18, 1, 0.6);
  for (const [k, list] of Object.entries(books)) if (list.length) g.add(instanced(geo, mat(colors[k]), list));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the front-desk bookcase (a Redis server): 2 rows of 6 slots, its books face +z
// =====================================================================
export const SHELF = { cols: 6, rows: 2, gap: 1.4, rowY: [0.36, 1.81] };

/** Where slot i's book stands, in the bookcase's own coordinates (the book's centre). */
export function slotPos(i, G) {
  const c = i % SHELF.cols, r = Math.floor(i / SHELF.cols);
  return new THREE.Vector3(-((SHELF.cols - 1) * SHELF.gap) / 2 + c * SHELF.gap, G + SHELF.rowY[r] + 0.05 + BOOK.h / 2, 0.05);
}

export function buildShelf(G, trim = 0xffd23f) {
  const g = new THREE.Group();
  const wood = mat(WOOD), dark = mat(WOOD_DARK);
  const W = SHELF.cols * SHELF.gap + 0.4, H = 3.7, D = 1.0;
  g.add(box(W, H, 0.1, dark, 0, G + H / 2, -D / 2 + 0.05));                   // back panel
  for (const s of [-1, 1]) g.add(box(0.16, H, D, wood, s * (W / 2 - 0.08), G + H / 2, 0));
  for (const y of [...SHELF.rowY, 3.26]) g.add(box(W - 0.2, 0.1, D - 0.1, wood, 0, G + y, 0));
  g.add(box(W + 0.3, 0.25, D + 0.2, dark, 0, G + H + 0.12, 0));               // crown
  g.add(box(W + 0.1, 0.2, D + 0.1, dark, 0, G + 0.1, 0));                     // plinth
  // a lit strip in the desk's colour along the crown (the lightning of the Speed Library)
  const trimMat = new THREE.MeshStandardMaterial({ color: trim, emissive: trim, emissiveIntensity: 1.4, roughness: 0.4 });
  g.add(box(W + 0.32, 0.07, 0.05, trimMat, 0, G + H + 0.05, D / 2 + 0.12));
  // a little counter bell at the end
  g.add(cylinder(0.25, 0.06, MATS.darkSteel(), W / 2 + 0.5, G + 1.0, 0.3, 16));
  g.add(box(0.7, 1.0, 0.7, wood, W / 2 + 0.5, G + 0.5, 0.3));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), MATS.chrome()).translateX(W / 2 + 0.5).translateY(G + 1.03).translateZ(0.3));
  shadows(g);
  bake(g);
  return { group: g, trimMat, width: W };
}

// =====================================================================
// the archive (the database): a stone hall with columns, its door faces +z
// =====================================================================
export function buildArchive(G) {
  const g = new THREE.Group();
  const stone = mat(STONE), darkStone = mat(STONE_DARK);
  const W = 12, D = 7, H = 5.6;
  for (let i = 0; i < 3; i++) g.add(box(W + 1.6 - i * 0.5, 0.25, D + 1.6 - i * 0.5, darkStone, 0, G + 0.125 + i * 0.25, 0));
  g.add(box(W, H, D, stone, 0, G + 0.75 + H / 2, -0.4));
  // columns across the front
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 0.8 + i * (W - 1.6) / 5;
    g.add(cylinder(0.32, H, stone, x, G + 0.75 + H / 2, D / 2 + 0.5, 20));
    g.add(box(0.85, 0.25, 0.85, darkStone, x, G + 0.85, D / 2 + 0.5));
    g.add(box(0.85, 0.25, 0.85, darkStone, x, G + 0.75 + H - 0.1, D / 2 + 0.5));
  }
  g.add(box(W + 0.6, 0.5, D + 1.6, darkStone, 0, G + 0.75 + H + 0.25, 0.3));
  // the pediment
  const shape = new THREE.Shape([new THREE.Vector2(-W / 2 - 0.3, 0), new THREE.Vector2(W / 2 + 0.3, 0), new THREE.Vector2(0, 1.8)]);
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: D + 1.6, bevelEnabled: false }), stone);
  ped.position.set(0, G + 0.75 + H + 0.5, -D / 2 - 0.5);
  g.add(ped);
  // a big dark doorway, and shelves of old boxes seen through it
  g.add(box(3.2, 3.6, 0.05, mat(0x2a2420), 0, G + 0.75 + 1.8, D / 2 - 0.38));
  g.add(box(3.6, 0.3, 0.3, darkStone, 0, G + 0.75 + 3.75, D / 2 - 0.3));
  // tiny windows with a warm glow
  const w = tex.windows();
  const winMat = mat(0xffffff, { map: w.map, emissiveMap: w.emissive, emissive: 0xffffff, emissiveIntensity: 0.35 });
  nightGlow(winMat, 0.35, 3);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.9), winMat);
    win.position.set(s * 3.9, G + 4.4, D / 2 - 0.37);
    g.add(win);
  }
  // crates of old records beside it
  const card = mat(0xffffff, { map: tex.cardboard().map });
  for (const [x, y, z] of [[W / 2 + 1.3, 0.35, 1.5], [W / 2 + 1.3, 0.35, 0.6], [W / 2 + 1.3, 1.05, 1.05], [-W / 2 - 1.3, 0.35, 1.2]]) g.add(box(0.75, 0.7, 0.75, card, x, G + y, z));
  // the warning lamp over the door (blinks when too many runners arrive at once)
  const warnMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 0.2, roughness: 0.4 });
  const warn = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), warnMat);
  warn.position.set(0, G + 0.75 + 4.25, D / 2 - 0.1);
  warn.userData.keep = true;
  g.add(warn);
  shadows(g);
  bake(g);
  return { group: g, warnMat, door: new THREE.Vector3(0, G + 1.6, D / 2 + 1.2) };
}

// =====================================================================
// a glass gauge: a tube that fills from 0 to 1 (set(k)); its colour can change
// =====================================================================
export function buildGauge(G, color) {
  const g = new THREE.Group();
  const H = 3.6;
  g.add(cylinder(0.62, 0.35, MATS.darkSteel(), 0, G + 0.175, 0, 24));
  g.add(cylinder(0.62, 0.25, MATS.darkSteel(), 0, G + 0.35 + H + 0.12, 0, 24));
  const fillMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.35 });
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 24), fillMat);
  fill.userData.keep = true;
  g.add(fill);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, H, 24, 1, true), MATS.glass());
  glass.position.y = G + 0.35 + H / 2;
  glass.userData.noShadow = true;
  g.add(glass);
  // tick marks every quarter
  for (let k = 1; k < 4; k++) g.add(box(0.14, 0.04, 0.04, MATS.darkSteel(), 0.52, G + 0.35 + H * k / 4, 0.12));
  shadows(g);
  bake(g);
  const set = (k) => {
    const h = Math.max(0.02, Math.min(1, k)) * (H - 0.1);
    fill.scale.y = h;
    fill.position.y = G + 0.4 + h / 2;
  };
  set(0);
  return { group: g, fillMat, set, top: G + H + 0.8, glass };
}

// =====================================================================
// a reader (a client of the app) at a lectern; they face +x
// =====================================================================
const SKINS = [0xffd9b8, 0xe0a878, 0xa8714a, 0xffe0c4, 0xc68a5c];
const HAIRS = [0x3b2a20, 0x111111, 0x6b3e1f, 0xd9a441, 0x2a1b12];

export function buildReader(G, shirtColor, i) {
  const g = new THREE.Group();
  const body = new THREE.Group();          // bobs when a book arrives
  body.userData.keep = true;
  const shirt = mat(shirtColor), skin = mat(SKINS[i % 5]), hair = mat(HAIRS[i % 5]), pants = mat(0x2f3b55), ink = mat(0x15181f);
  for (const s of [-1, 1]) body.add(cylinder(0.08, 0.85, pants, 0, G + 0.43, s * 0.12, 8));
  body.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.62, 16), shirt).translateY(G + 1.15));
  body.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), skin).translateY(G + 1.7));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.265, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  cap.position.y = G + 1.71;
  cap.rotation.z = 0.45;
  body.add(cap);
  for (const s of [-1, 1]) body.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), ink).translateX(0.22).translateY(G + 1.73).translateZ(s * 0.09));
  for (const s of [-1, 1]) {
    const arm = cylinder(0.06, 0.55, shirt, 0.18, G + 1.18, s * 0.3, 8);
    arm.rotation.z = -0.9;
    body.add(arm);
  }
  g.add(body);
  // the lectern, with an open book on it
  const wood = mat(WOOD);
  g.add(box(0.5, 1.05, 0.7, wood, 0.85, G + 0.52, 0));
  const top = box(0.7, 0.07, 0.9, wood, 0.85, G + 1.08, 0);
  top.rotation.z = 0.25;
  g.add(top);
  for (const s of [-1, 1]) {
    const page = box(0.42, 0.02, 0.36, mat(0xfbf4e2), 0.86, G + 1.13, s * 0.19);
    page.rotation.z = 0.25;
    g.add(page);
  }
  shadows(g);
  bake(g);
  return { group: g, body, hand: new THREE.Vector3(0.85, G + 1.4, 0) };
}

// =====================================================================
// a standing board whose text is drawn on a canvas (draw(lines) redraws it)
// =====================================================================
export function buildBoard(G, w = 6.4, h = 3.6) {
  const g = new THREE.Group();
  const dark = mat(WOOD_DARK);
  for (const s of [-1, 1]) g.add(box(0.18, h + 1.2, 0.18, dark, s * (w / 2 + 0.05), G + (h + 1.2) / 2, -0.08));
  g.add(box(w + 0.4, h + 0.3, 0.12, dark, 0, G + 1.1 + h / 2, -0.1));
  shadows(g);
  bake(g);
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = Math.round(1280 * h / w);
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  face.position.set(0, G + 1.1 + h / 2, -0.03);
  g.add(face);
  let last = '';
  const draw = (title, lines) => {
    const key = title + lines.join('|');
    if (key === last) return;
    last = key;
    ctx.fillStyle = '#1f3b2d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffe27a';
    ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, 40, 80);
    ctx.font = '600 44px "Cascadia Mono", Consolas, monospace';
    lines.forEach((l, i) => { ctx.fillStyle = i % 2 ? '#a8dcff' : '#f6f3ea'; ctx.fillText(l, 40, 160 + i * 66); });
    map.needsUpdate = true;
  };
  return { group: g, face, draw };
}

// =====================================================================
// the disk cabinet (persistence): drawers, a camera on top (RDB) and a notebook (AOF)
// =====================================================================
export function buildCabinet(G) {
  const g = new THREE.Group();
  const body = MATS.paintedSteel(0x5a6b82);
  g.add(box(1.8, 2.0, 1.1, body, 0, G + 1.0, 0));
  for (let i = 0; i < 3; i++) {
    g.add(box(1.6, 0.55, 0.05, MATS.paintedSteel(0x6f8099), 0, G + 0.4 + i * 0.62, 0.56));
    g.add(box(0.5, 0.07, 0.07, MATS.chrome(), 0, G + 0.5 + i * 0.62, 0.6));
  }
  // camera
  g.add(rbox(0.7, 0.45, 0.4, 0.06, mat(0x222831), -0.4, G + 2.25, 0));
  const lens = cylinder(0.15, 0.2, MATS.darkGlass(), -0.4, G + 2.25, 0.25, 16);
  lens.rotation.x = Math.PI / 2;
  g.add(lens);
  const flashMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.1 });
  const flash = box(0.2, 0.1, 0.06, flashMat, -0.6, G + 2.52, 0.12);
  flash.userData.keep = true;
  g.add(flash);
  // notebook
  g.add(box(0.6, 0.08, 0.45, mat(0x2e86de), 0.45, G + 2.04, 0.05));
  g.add(box(0.56, 0.04, 0.42, mat(0xfbf4e2), 0.45, G + 2.1, 0.05));
  shadows(g);
  bake(g);
  return { group: g, flashMat };
}

// =====================================================================
// a Sentinel: an owl on a post; its eyes change colour
// =====================================================================
export function buildSentinel(G) {
  const g = new THREE.Group();
  g.add(cylinder(0.12, 2.4, MATS.darkSteel(), 0, G + 1.2, 0, 10));
  g.add(box(0.9, 0.1, 0.5, mat(WOOD), 0, G + 2.45, 0));
  const feathers = mat(0x8d6e63), belly = mat(0xd7c4a8);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), feathers).translateY(G + 2.95));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), belly).translateY(G + 2.88).translateZ(0.18));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), feathers).translateY(G + 3.55));
  for (const s of [-1, 1]) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), feathers);
    tuft.position.set(s * 0.22, G + 3.9, 0);
    tuft.rotation.z = -s * 0.4;
    g.add(tuft);
  }
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), mat(0xffb300)).translateY(G + 3.47).translateZ(0.35).rotateX(Math.PI / 2 + 0.3));
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x4cff7a, emissive: 0x4cff7a, emissiveIntensity: 1.6, roughness: 0.3 });
  for (const s of [-1, 1]) {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 16), mat(0xffffff)).translateX(s * 0.14).translateY(G + 3.6).translateZ(0.31).rotateX(Math.PI / 2));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), eyeMat);
    eye.position.set(s * 0.14, G + 3.6, 0.34);
    eye.userData.keep = true;
    g.add(eye);
  }
  shadows(g);
  bake(g);
  return { group: g, eyeMat };
}

// =====================================================================
// the loudspeaker (Pub/Sub): a horn on a pole, facing +x
// =====================================================================
export function buildSpeaker(G) {
  const g = new THREE.Group();
  g.add(cylinder(0.1, 3.6, MATS.darkSteel(), 0, G + 1.8, 0, 10));
  g.add(cylinder(0.4, 0.15, MATS.darkSteel(), 0, G + 0.07, 0, 16));
  const horn = new THREE.Group();
  horn.userData.keep = true;
  const hornMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.15, 1.2, 24, 1, true), mat(0xff9f1c, { side: THREE.DoubleSide }));
  hornMesh.rotation.z = -Math.PI / 2;
  horn.add(hornMesh);
  horn.add(box(0.4, 0.4, 0.4, MATS.darkSteel(), -0.75, 0, 0));
  horn.position.set(0.3, G + 3.5, 0);
  g.add(horn);
  shadows(g);
  bake(g);
  return { group: g, horn };
}
