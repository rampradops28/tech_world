// The 3D models of the Word Factory, all built from code in a bright cartoon style: the conveyor belt with its word
// tiles, the chopper (the tokenizer), the big machine (the model) with its odds board, the lucky wheel (sampling), the
// thermometer (temperature), the stop bell, the library of training text, the prompt desk and the feedback podium.
// Generic shapes only: no product logos or mascots.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

/** A seeded random number generator, so the library looks the same every time. */
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

// =====================================================================
// small moving things: word tiles, flying books
// =====================================================================
export const TILE_COLORS = { prompt: 0xcfe2ff, gen: 0xfff0b8, end: 0xffbdbd, unknown: 0xffcf9e };
export const TILE_H = 0.9, TILE_D = 0.36;

/** A word tile standing on the belt, with the word on its front. Returns { group, w, dispose }. */
export function makeTile(word, kind, makeTextPlane) {
  const face = makeTextPlane(word, { height: 0.5, fontSize: 80, weight: 800, fg: '#1f2a44', bg: null, pad: 10 });
  const w = Math.max(0.7, face.userData.width + 0.22);
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, TILE_H, TILE_D, 2, 0.08), mat(TILE_COLORS[kind] ?? TILE_COLORS.gen));
  body.castShadow = true;
  g.add(body);
  face.position.set(0, 0, TILE_D / 2 + 0.006);
  g.add(face);
  g.userData.keep = true;
  return {
    group: g, w,
    dispose: () => { body.geometry.dispose(); face.geometry.dispose(); face.material.map?.dispose(); face.material.dispose(); },
  };
}

const bookGeo = new THREE.BoxGeometry(0.55, 0.75, 0.16);
/** A book that flies from the library into the machine (training). */
export function makeBook(color) {
  const m = new THREE.Mesh(bookGeo, ownMat(color));
  m.castShadow = true;
  m.userData.keep = true;
  return m;
}

// =====================================================================
// ground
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
  // painted pads: lilac under the machine and the wheel, blue under the belt, warm under the library
  const pads = [[0xd9d2ff, 4, -6, 20, 7], [0xcfe2ff, 0, 2, 36, 3.6], [0xffe2b8, -14, -9, 8, 4]];
  for (const [col, x, z, w, d] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // a yellow walkway from the lab door to the belt
  const yellow = mat(0xffc21a);
  for (const x of [-9.5, -6.5]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 7.5), yellow);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, G + 0.02, 8.4);
    s.userData.noShadow = true;
    g.add(s);
  }
  return bake(g);
}

// =====================================================================
// the conveyor belt the sentence stands on (along x, at z); its top is at G + BELT_TOP
// =====================================================================
export const BELT_TOP = 1.03;
export function buildBelt(G, x0, x1, z) {
  const g = new THREE.Group();
  const len = x1 - x0, cx = (x0 + x1) / 2;
  const frame = mat(0x5d6e86), rubber = mat(0x2c2f36), rail = mat(0xffc21a);
  g.add(box(len, 0.25, 1.3, frame, cx, G + 0.85, z));
  g.add(box(len - 0.2, 0.06, 1.1, rubber, cx, G + 1.0, z));
  for (const s of [-1, 1]) g.add(box(len, 0.12, 0.08, rail, cx, G + 1.08, z + s * 0.62));
  for (let x = x0 + 0.6; x <= x1 - 0.5; x += 3.4) {
    for (const s of [-1, 1]) g.add(box(0.14, 0.75, 0.14, frame, x, G + 0.37, z + s * 0.5));
  }
  for (const x of [x0 + 0.1, x1 - 0.1]) {
    const r = cylinder(0.2, 1.24, mat(0xb4bcc6), x, G + 0.9, z, 14);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }
  shadows(g);
  return g;
}

// =====================================================================
// the chopper (the tokenizer): a machine with a hopper on top and a blade that chops
// =====================================================================
export function buildChopper(G) {
  const g = new THREE.Group();
  const orange = mat(0xff9f1c), dark = mat(0x34425c), chrome = MATS.chrome();
  g.add(rbox(2.6, 2.4, 1.8, 0.18, orange, 0, G + 1.2, 0));
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 0.9, 4, 1, true), mat(0xffc46b, { side: THREE.DoubleSide }));
  hopper.rotation.y = Math.PI / 4;
  hopper.position.y = G + 2.85;
  g.add(hopper);
  // a window on the front, with the blade behind it, and the mouth on the right where tiles come out
  g.add(box(1.5, 1.1, 0.06, dark, -0.2, G + 1.45, 0.91));
  g.add(box(0.5, 0.95, 1.2, dark, 1.3, G + 1.45, 0));
  const blade = new THREE.Group();
  blade.add(box(1.2, 0.12, 0.05, chrome, 0, 0, 0));
  blade.add(box(0.12, 0.5, 0.05, mat(0x8f9aa8), 0, 0.3, 0));
  blade.position.set(-0.2, G + 1.75, 0.96);
  const lamp = ownMat(0xfff2b0, { emissive: 0xffd23f, emissiveIntensity: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), lamp);
  bulb.position.set(0.85, G + 2.2, 0.92);
  shadows(g);
  const still = bake(g);
  const out = new THREE.Group();
  out.add(still, blade, bulb);
  return { group: out, blade, bladeY: G + 1.75, lamp, mouth: new THREE.Vector3(1.6, G + BELT_TOP + TILE_H / 2, 0) };
}

// =====================================================================
// the big machine (the model): a cabinet with gears behind glass, lamps on top, a slot that gives out tiles,
// and a funnel on top that takes in books (training)
// =====================================================================
export function buildPredictor(G) {
  const g = new THREE.Group();
  const purple = mat(0x7d6cf2), deep = mat(0x4b3fa8), dark = mat(0x26213f), gold = mat(0xffc533);
  g.add(rbox(7, 5, 4, 0.35, purple, 0, G + 2.5, 0));
  g.add(box(7.3, 0.35, 4.3, deep, 0, G + 0.18, 0));
  g.add(box(5, 2.8, 0.08, dark, 0, G + 2.75, 2.02));
  g.add(box(5.3, 0.18, 0.2, gold, 0, G + 4.25, 2.05));
  g.add(box(5.3, 0.18, 0.2, gold, 0, G + 1.25, 2.05));
  // the slot the new tile comes out of
  g.add(box(2.2, 0.55, 0.3, dark, 0, G + 0.75, 2.05));
  // the funnel on top, for books
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.5, 1.1, 18, 1, true), mat(0xb4bcc6, { side: THREE.DoubleSide }));
  funnel.position.set(-2.3, G + 5.55, 0);
  g.add(funnel);
  // the posts of the odds board
  for (const s of [-1, 1]) g.add(box(0.22, 1.4, 0.22, dark, s * 3, G + 5.7, 1.4));
  shadows(g);
  const still = bake(g);

  const group = new THREE.Group();
  group.add(still);
  // gears behind the glass
  const gearMat = mat(0xffc533), gearMat2 = mat(0xb4bcc6);
  const gears = [[-1.4, 2.9, 0.75, 1, gearMat], [0.2, 2.4, 0.55, -1.36, gearMat2], [1.55, 3.0, 0.62, 1.2, gearMat]].map(([x, y, r, ratio, m]) => {
    const gear = new THREE.Group();
    const disc = cylinder(r, 0.12, m, 0, 0, 0, 24);
    disc.rotation.x = Math.PI / 2;
    gear.add(disc);
    const teeth = Math.round(r * 14);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const t = box(0.16, 0.2, 0.12, m, Math.cos(a) * (r + 0.07), Math.sin(a) * (r + 0.07), 0);
      t.rotation.z = a;
      gear.add(t);
    }
    gear.add(cylinder(0.12, 0.2, dark, 0, 0, 0, 10).rotateX(Math.PI / 2));
    gear.position.set(x, G + y, 2.1);
    group.add(gear);
    return { gear, ratio };
  });
  const glass = box(5, 2.8, 0.05, MATS.glass(), 0, G + 2.75, 2.2);
  group.add(glass);
  // lamps along the top edge
  const lampMat = ownMat(0xfff2b0, { emissive: 0xffd23f, emissiveIntensity: 0.3 });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), lampMat);
    b.position.set(-2.4 + i * 1.2, G + 5.15, 1.7);
    group.add(b);
  }
  return { group, gears, lampMat, glass, slot: new THREE.Vector3(0, G + 0.95, 2.4), funnel: new THREE.Vector3(-2.3, G + 6.2, 0) };
}

// =====================================================================
// a flat board drawn on a canvas, redrawn when it changes (the odds board and the wheel's face)
// =====================================================================
export function canvasPlane(w, h, pxW, pxH, { circle = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = pxW;
  canvas.height = pxH;
  const tx = new THREE.CanvasTexture(canvas);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  const geo = circle ? new THREE.CircleGeometry(w / 2, 64) : new THREE.PlaneGeometry(w, h);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  mesh.userData.keep = true;
  return { mesh, canvas, g: canvas.getContext('2d'), redraw: () => { tx.needsUpdate = true; } };
}

// =====================================================================
// the lucky wheel (sampling): a disc on a stand that spins, with a pointer at the top
// =====================================================================
export const WHEEL_R = 2.3, WHEEL_Y = 3.7;
export function buildWheel(G) {
  const g = new THREE.Group();
  const frame = mat(0x34425c), red = mat(0xe5484d), gold = mat(0xffc533);
  g.add(box(3.4, 0.3, 1.6, frame, 0, G + 0.15, 0));
  for (const s of [-1, 1]) {
    const leg = box(0.22, WHEEL_Y + 0.1, 0.22, frame, s * 0.9, G + WHEEL_Y / 2, -0.3);
    leg.rotation.z = s * 0.22;
    g.add(leg);
  }
  const back = cylinder(WHEEL_R + 0.12, 0.25, frame, 0, G + WHEEL_Y, -0.1, 48);
  back.rotation.x = Math.PI / 2;
  g.add(back);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R + 0.05, 0.12, 8, 64), gold);
  rim.position.set(0, G + WHEEL_Y, 0.12);
  g.add(rim);
  // the pointer at the top, pointing down at the slice that wins
  const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4), red);
  pointer.rotation.z = Math.PI;
  pointer.position.set(0, G + WHEEL_Y + WHEEL_R + 0.3, 0.25);
  g.add(pointer);
  shadows(g);
  const still = bake(g);
  const face = canvasPlane(WHEEL_R * 2, WHEEL_R * 2, 512, 512, { circle: true });
  face.mesh.position.set(0, G + WHEEL_Y, 0.1);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), gold);
  hub.position.set(0, G + WHEEL_Y, 0.22);
  const group = new THREE.Group();
  group.add(still, face.mesh, hub);
  return { group, face };
}

// =====================================================================
// the thermometer (temperature): a glass tube whose red level rises with the temperature
// =====================================================================
export const THERMO_H = 4.6;
export function buildThermometer(G) {
  const g = new THREE.Group();
  const frame = mat(0xfff3dc), dark = mat(0x34425c), red = mat(0xe5484d);
  g.add(box(1.4, 0.3, 1, dark, 0, G + 0.15, 0));
  g.add(rbox(1.1, THERMO_H + 1.2, 0.3, 0.12, frame, 0, G + 0.3 + (THERMO_H + 1.2) / 2, -0.25));
  for (let i = 0; i <= 3; i++) g.add(box(0.36, 0.05, 0.05, dark, 0.38, G + 1.1 + (i / 3) * THERMO_H, -0.08));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), red).translateY(G + 0.85));
  shadows(g);
  const still = bake(g);
  const fillMat = ownMat(0xe5484d, { emissive: 0xe5484d, emissiveIntensity: 0.35 });
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 12), fillMat);
  fill.geometry.translate(0, 0.5, 0);
  fill.position.set(0, G + 1.05, 0);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, THERMO_H + 0.2, 14), MATS.glass());
  tube.position.set(0, G + 1.0 + THERMO_H / 2, 0);
  const group = new THREE.Group();
  group.add(still, fill, tube);
  return { group, fill };
}

// =====================================================================
// the stop bell at the end of the belt: it swings and rings when the end tile lands
// =====================================================================
export function buildBell(G) {
  const g = new THREE.Group();
  const dark = mat(0x34425c), gold = mat(0xffc533);
  g.add(cylinder(0.12, 3, dark, 0, G + 1.5, 0, 10));
  g.add(box(1.1, 0.14, 0.14, dark, -0.45, G + 3, 0));
  shadows(g);
  const pivot = new THREE.Group();
  pivot.position.set(-0.9, G + 2.95, 0);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.55, 0.75, 20, 1, true), mat(0xffc533, { side: THREE.DoubleSide }));
  bell.position.y = -0.42;
  pivot.add(bell);
  pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), gold).translateY(-0.1));
  pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), dark).translateY(-0.82));
  shadows(pivot);
  const group = new THREE.Group();
  group.add(bake(g), pivot);
  return { group, pivot };
}

// =====================================================================
// the library (training text): two bookcases full of books
// =====================================================================
export function buildLibrary(G) {
  const g = new THREE.Group();
  const wood = mat(0x9a6a43), woodDark = mat(0x7a5233);
  const colors = [0xe5484d, 0x2f7de1, 0x2fb36d, 0xff9f1c, 0x8e5cf7, 0x14a697, 0xf5b800, 0xff4f8b];
  const rnd = seeded(77);
  for (const cx of [-1.65, 1.65]) {
    g.add(box(3.1, 3.7, 0.08, woodDark, cx, G + 1.85, -0.42));
    for (const s of [-1, 1]) g.add(box(0.1, 3.7, 0.9, wood, cx + s * 1.5, G + 1.85, 0));
    for (let k = 0; k < 4; k++) {
      const y = G + 0.1 + k * 0.92;
      g.add(box(3.0, 0.08, 0.86, wood, cx, y, 0));
      let x = cx - 1.38;
      while (x < cx + 1.3) {
        const bw = 0.12 + rnd() * 0.1, bh = 0.55 + rnd() * 0.25;
        g.add(box(bw, bh, 0.55, mat(colors[Math.floor(rnd() * colors.length)]), x + bw / 2, y + 0.04 + bh / 2, 0.05));
        x += bw + 0.02;
      }
    }
    g.add(box(3.1, 0.1, 0.9, wood, cx, G + 3.7, 0));
  }
  shadows(g);
  return bake(g);
}

// =====================================================================
// the prompt desk: a desk with a keyboard and a screen, where the sentence is typed
// =====================================================================
export function buildDesk(G) {
  const g = new THREE.Group();
  const wood = mat(0xd9a066), dark = mat(0x34425c), screen = mat(0x1d2742, { emissive: 0x2f7de1, emissiveIntensity: 0.25 });
  g.add(box(2.4, 0.1, 1.1, wood, 0, G + 0.95, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.1, 0.95, 0.1, dark, sx * 1.1, G + 0.47, sz * 0.45));
  g.add(box(1.3, 0.05, 0.4, mat(0xe8ecf0), 0, G + 1.03, 0.2));
  g.add(box(0.12, 0.4, 0.12, dark, 0, G + 1.2, -0.3));
  g.add(box(1.5, 0.95, 0.08, dark, 0, G + 1.85, -0.32));
  g.add(box(1.36, 0.8, 0.02, screen, 0, G + 1.85, -0.27));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the feedback podium (Advanced): a stand with a big thumbs-up and thumbs-down button
// =====================================================================
export function buildPodium(G) {
  const g = new THREE.Group();
  const body = mat(0xfff3dc), dark = mat(0x34425c);
  g.add(box(2.2, 1.1, 1, body, 0, G + 0.55, 0));
  const top = box(2.4, 0.14, 1.2, dark, 0, G + 1.16, 0);
  top.rotation.x = 0.35;
  g.add(top);
  shadows(g);
  const upMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 0.3 });
  const downMat = ownMat(0xe5484d, { emissive: 0xe5484d, emissiveIntensity: 0.3 });
  const group = new THREE.Group();
  group.add(bake(g));
  for (const [x, m] of [[-0.55, upMat], [0.55, downMat]]) {
    const b = cylinder(0.36, 0.16, m, x, G + 1.3, 0.05, 20);
    b.rotation.x = 0.35;
    group.add(b);
  }
  return { group, upMat, downMat };
}

// =====================================================================
// the memory frame: a glowing outline round the tiles the machine reads (the context window)
// =====================================================================
export function buildFrame() {
  const m = new THREE.MeshBasicMaterial({ color: 0x2fe08a, toneMapped: false });
  const g = new THREE.Group();
  const bars = [0, 1, 2, 3].map(() => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    g.add(b);
    return b;
  });
  g.userData.keep = true;
  /** Fits the frame round x0..x1, from y0 to y1, at z. */
  g.fit = (x0, x1, y0, y1, z) => {
    const t = 0.07, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    bars[0].scale.set(w + t, t, t); bars[0].position.set(cx, y1, z);
    bars[1].scale.set(w + t, t, t); bars[1].position.set(cx, y0, z);
    bars[2].scale.set(t, h, t); bars[2].position.set(x0, cy, z);
    bars[3].scale.set(t, h, t); bars[3].position.set(x1, cy, z);
  };
  g.setColor = (c) => m.color.setHex(c);
  return g;
}
