// The 3D models of the Docker district, all built from code in a bright cartoon style: the quay and the harbour
// water, the gantry crane, image layers, the recipe boards, the registry warehouse, ships, shipping containers,
// volume barrels, the gangway and the visitors who walk over it.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, instanced, shadows, bake, textures, withRepeat, nightGlow,
} from '../../engine/helpers.js';
import { noAO } from '../../engine/render.js';

const tex = textures;

// =====================================================================
// ground: the paved yard on the left, the harbour water on the right
// =====================================================================
export const QUAY_X = 7.2;          // the quay edge: land to the left, water to the right
export const WATER_Z1 = 11;         // the water stops here (the classroom is in front of it)
// the plot's paving slab tops out at the ground level, so the water is drawn just above it (a painted harbour):
// hulls reach down below the paving, and the quay is marked by its kerb, bollards and fenders
export const WATER_DROP = -0.03;

export function buildGround(G) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const plane = (w, d, x, z, m, y = G + 0.005) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
    return p;
  };
  const left = QUAY_X + 30;
  plane(left, 50, -30 + left / 2, 0, mat(0xffffff, { map: withRepeat(c.map, left / 6, 50 / 6) }));
  plane(30 - QUAY_X, 25 - WATER_Z1, (QUAY_X + 30) / 2, (WATER_Z1 + 25) / 2, mat(0xffffff, { map: withRepeat(c.map, 4, 2.4) }));
  // the crane yard: asphalt under the crane
  const a = tex.asphalt();
  plane(18, 16, -16, 0, mat(0xffffff, { map: withRepeat(a.map, 3.5, 3) }), G + 0.01);
  // the harbour water
  const water = new THREE.Mesh(new THREE.PlaneGeometry(30 - QUAY_X, 25 + WATER_Z1),
    mat(0x2a86c9, { roughness: 0.12, metalness: 0.1, envMapIntensity: 1.1 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set((QUAY_X + 30) / 2, G - WATER_DROP, (WATER_Z1 - 25) / 2);
  water.receiveShadow = true;
  water.userData.noShadow = true;
  g.add(water);
  // the quay's edge: a concrete lip along the water
  const wall = mat(0x9aa3ad);
  g.add(box(0.5, 0.3, 25 + WATER_Z1, wall, QUAY_X - 0.25, G + 0.15, (WATER_Z1 - 25) / 2));
  g.add(box(30 - QUAY_X, 0.3, 0.5, wall, (QUAY_X + 30) / 2, G + 0.15, WATER_Z1 + 0.25));
  // a yellow kerb, bollards and black tyre fenders along the quay edge
  g.add(box(0.35, 0.12, 25 + WATER_Z1, mat(0xffc21a), QUAY_X - 0.2, G + 0.36, (WATER_Z1 - 25) / 2));
  const bollards = [], tyres = [];
  for (let z = -22; z <= 9; z += 3.4) {
    bollards.push([QUAY_X - 0.7, G + 0.35, z]);
    tyres.push([QUAY_X + 0.05, G + 0.25, z + 1.7]);
  }
  g.add(instanced(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 14), MATS.darkSteel(), bollards));
  const tyre = new THREE.TorusGeometry(0.32, 0.14, 8, 16);
  tyre.rotateY(Math.PI / 2);
  g.add(instanced(tyre, MATS.rubber(), tyres));
  // walkway lines from the classroom door to the quay
  const yellow = mat(0xffc21a);
  for (const [w, d, x, z] of [[0.15, 10, -3, 5], [0.15, 10, 3, 5], [30, 0.15, -14, 10.5]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), yellow);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, G + 0.02, z);
    s.userData.noShadow = true;
    g.add(s);
  }
  return bake(g);
}

// =====================================================================
// the gantry crane (the builder); its trolley runs along x
// =====================================================================
export function buildCrane(G, x0, x1, z, height = 9) {
  const g = new THREE.Group();
  const yellow = MATS.paintedSteel(0xffb020);
  const dark = MATS.darkSteel();
  for (const x of [x0, x1]) {
    for (const s of [-1, 1]) {
      g.add(box(0.45, height, 0.45, yellow, x, G + height / 2, z + s * 2.6));
      g.add(box(0.9, 0.3, 0.9, dark, x, G + 0.15, z + s * 2.6));
    }
    g.add(box(0.4, 0.5, 5.6, yellow, x, G + height - 0.25, z));
    // diagonal braces
    const brace = box(0.18, 3.6, 0.18, dark, x, G + 2.6, z);
    brace.rotation.x = 0.95;
    g.add(brace);
    // a little wheeled bogie under each leg
    for (const s of [-1, 1]) g.add(box(1.2, 0.35, 0.6, dark, x, G + 0.45, z + s * 2.6));
  }
  for (const s of [-1, 1]) g.add(box(x1 - x0 + 0.6, 0.55, 0.4, yellow, (x0 + x1) / 2, G + height + 0.2, z + s * 1.1));
  // the operator's cab on one end
  g.add(rbox(1.4, 1.2, 1.4, 0.12, mat(0xffffff), x1 - 0.9, G + height - 1.1, z + 2.0));
  g.add(box(1.2, 0.6, 0.05, MATS.darkGlass(), x1 - 0.9, G + height - 1.0, z + 2.72));
  shadows(g);
  bake(g);
  // the trolley, cable and hook move, so they stay out of the bake
  const trolley = new THREE.Group();
  trolley.add(box(1.6, 0.5, 2.8, MATS.paintedSteel(0xe9473b), 0, G + height + 0.6, z));
  const cableMat = ownMat(0x22262e);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), cableMat);
  cable.geometry.translate(0, -0.5, 0);
  cable.position.set(0, G + height + 0.35, z);
  trolley.add(cable);
  const hook = new THREE.Group();
  hook.add(box(0.8, 0.35, 0.8, MATS.darkSteel()));
  hook.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16, Math.PI * 1.4), MATS.steel()).translateY(-0.35));
  trolley.add(hook);
  trolley.userData.keep = true;
  shadows(trolley);
  g.add(trolley);
  const top = G + height + 0.35;
  /** Moves the trolley over x and lowers the hook to height y. */
  const setHook = (x, y) => {
    trolley.position.x = x;
    const len = Math.max(0.3, top - y);
    cable.scale.y = len;
    hook.position.set(0, top - len - 0.15, z);
  };
  setHook((x0 + x1) / 2, G + height - 2);
  return { group: g, setHook };
}

// =====================================================================
// image layers
// =====================================================================
const slabGeo = new THREE.BoxGeometry(1, 1, 1);
/** One image layer: a coloured slab with its own material (its colour shows cached or rebuilt). */
export function makeSlab(w, h, color) {
  const m = new THREE.Mesh(slabGeo, ownMat(color, { emissive: color, emissiveIntensity: 0.12 }));
  m.scale.set(w, h, w);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A small stack of three slabs: an image travelling to or from the registry. */
export function makeMiniStack(color) {
  const g = new THREE.Group();
  [0.9, 0.5, 0.35].reduce((y, h, i) => {
    const s = makeSlab(1.2 - i * 0.05, h * 0.6, i === 0 ? 0x6d7f99 : color);
    s.position.y = y + h * 0.3;
    g.add(s);
    return y + h * 0.6;
  }, 0);
  return g;
}

// =====================================================================
// a board with lines of monospace text drawn on a canvas (the Dockerfile, the Compose plan)
// =====================================================================
export function buildBoard(G, { w = 8, h = 5, y = 3.4, color = 0x1d2742, title = '' } = {}) {
  const g = new THREE.Group();
  const frame = MATS.darkSteel();
  g.add(box(w + 0.3, h + 0.3, 0.16, frame, 0, G + y, 0));
  for (const s of [-1, 1]) g.add(box(0.22, y - h / 2 + 0.2, 0.22, frame, s * (w / 2 - 0.4), G + (y - h / 2) / 2, 0));
  shadows(g);
  bake(g);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round(1024 * h / w);
  const cx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  face.position.set(0, G + y, 0.09);
  g.add(face);
  const bg = '#' + color.toString(16).padStart(6, '0');
  /** Redraws the board. Each line: { text, mark (emoji or ''), hl (highlight colour or null), dim }. */
  const draw = (lines, subtitle = '') => {
    const W = canvas.width, H = canvas.height;
    cx.fillStyle = bg;
    cx.fillRect(0, 0, W, H);
    cx.fillStyle = '#ffd24d';
    cx.font = '700 38px "Segoe UI", system-ui, sans-serif';
    cx.textBaseline = 'middle';
    cx.fillText(title, 28, 36);
    if (subtitle) {
      cx.fillStyle = '#9fb3d1';
      cx.font = '600 26px "Segoe UI", system-ui, sans-serif';
      cx.textAlign = 'right';
      cx.fillText(subtitle, W - 28, 38);
      cx.textAlign = 'left';
    }
    const top = 78, lh = Math.min(46, (H - top - 14) / Math.max(1, lines.length));
    const size = Math.min(26, Math.floor(lh * 0.62), Math.floor((W - 150) / (0.6 * Math.max(...lines.map((l) => l.text.length), 20))));
    lines.forEach((l, i) => {
      const y = top + i * lh + lh / 2;
      if (l.hl) {
        cx.fillStyle = l.hl;
        cx.fillRect(14, y - lh / 2 + 2, W - 28, lh - 4);
      }
      cx.font = `600 ${Math.round(size * 0.9)}px "Segoe UI Emoji", "Segoe UI", sans-serif`;
      cx.fillStyle = '#ffffff';
      if (l.mark) cx.fillText(l.mark, 22, y);
      cx.fillStyle = '#7d8fae';
      cx.font = `500 ${size}px Consolas, "Courier New", monospace`;
      cx.textAlign = 'right';
      cx.fillText(String(i + 1), 104, y);
      cx.textAlign = 'left';
      cx.fillStyle = l.dim ? '#7d8fae' : '#f4f7ff';
      cx.fillText(l.text, 120, y);
    });
    texture.needsUpdate = true;
  };
  return { group: g, face, draw };
}

// =====================================================================
// the registry: a warehouse with shelves; its open front faces +z
// =====================================================================
export function buildRegistry(G) {
  const g = new THREE.Group();
  const W = 10, D = 6, H = 4.6;
  const wallMat = mat(0xffffff, { map: withRepeat(tex.corrugated().map, 4, 1.6) });
  const trim = MATS.paintedSteel(0x2f7de1);
  g.add(box(W + 0.6, 0.25, D + 0.6, MATS.concrete(), 0, G + 0.12, 0));
  g.add(box(W, H, 0.25, wallMat, 0, G + H / 2, -D / 2));
  for (const s of [-1, 1]) g.add(box(0.25, H, D, wallMat, s * W / 2, G + H / 2, 0));
  // the front: two wall pieces either side of a wide open door, with the door rolled up
  for (const s of [-1, 1]) g.add(box(2, H, 0.25, wallMat, s * (W / 2 - 1), G + H / 2, D / 2));
  g.add(box(W - 4, 0.9, 0.25, wallMat, 0, G + H - 0.45, D / 2));
  g.add(box(W - 3.8, 0.5, 0.5, mat(0xffe08a, { map: tex.rollerDoor().map }), 0, G + H - 1.1, D / 2 + 0.1));
  // gable roof
  const roofMat = MATS.paintedSteel(0x2b6cc4);
  for (const s of [-1, 1]) {
    const r = box(W + 0.8, 0.18, D / 2 + 0.7, roofMat, 0, G + H + 0.6, s * (D / 4 + 0.15));
    r.rotation.x = s * 0.38;
    g.add(r);
  }
  g.add(box(W + 0.4, 1.2, 0.2, trim, 0, G + H + 0.3, D / 2 + 0.05));
  // shelves inside, where pushed images stand
  const shelves = [];
  for (const x of [-3, 0, 3]) {
    g.add(box(2.4, 0.12, 1.4, MATS.darkSteel(), x, G + 0.9, -D / 2 + 1.0));
    g.add(box(2.4, 0.12, 1.4, MATS.darkSteel(), x, G + 2.5, -D / 2 + 1.0));
    for (const s of [-1, 1]) g.add(box(0.1, 3, 0.1, MATS.darkSteel(), x + s * 1.15, G + 1.5, -D / 2 + 1.6));
    shelves.push(new THREE.Vector3(x, G + 0.96, -D / 2 + 1.0), new THREE.Vector3(x, G + 2.56, -D / 2 + 1.0));
  }
  // a lamp over the door
  g.add(box(1.4, 0.08, 0.3, MATS.glow(0xfff1d6, 1.5), 0, G + H - 1.45, D / 2 + 0.2));
  shadows(g);
  bake(g);
  return { group: g, shelves, door: new THREE.Vector3(0, G + 1.5, D / 2 + 0.5) };
}

// =====================================================================
// a ship (a host); its bow points to -z, containers stand on four deck slots
// =====================================================================
export const SLOTS = [[-1.25, -2.4], [-1.25, 1.2], [1.25, -2.4], [1.25, 1.2]];
export const DECK = 1.0; // deck height above the quay level

function hullShape(inset = 0) {
  const w = 2.6 - inset;
  return new THREE.Shape([
    new THREE.Vector2(-w, -5.6 + inset), new THREE.Vector2(w, -5.6 + inset), new THREE.Vector2(w, 4),
    new THREE.Vector2(0, 6.6 - inset * 2), new THREE.Vector2(-w, 4),
  ]);
}

export function buildShip(G, color, name) {
  const g = new THREE.Group();
  const extrude = (shape, y0, h, m) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = y0;
    g.add(mesh);
  };
  extrude(hullShape(), G - 1.4, 1.2, mat(color));
  extrude(hullShape(), G - 0.2, 1.1, mat(0x1d2f4f));
  extrude(hullShape(0.15), G + DECK - 0.1, 0.12, mat(0xb9c2cc));
  // a white band at the waterline
  extrude(hullShape(-0.02), G - WATER_DROP - 0.05, 0.14, mat(0xffffff));
  // the bridge at the stern, with windows and a funnel
  const white = mat(0xffffff);
  g.add(rbox(4.2, 2.4, 1.8, 0.12, white, 0, G + DECK + 1.2, 4.55));
  g.add(rbox(3.4, 1.0, 1.5, 0.1, white, 0, G + DECK + 2.9, 4.6));
  g.add(box(3.2, 0.5, 0.05, MATS.darkGlass(), 0, G + DECK + 2.95, 3.84));
  g.add(box(3.8, 0.5, 0.05, MATS.darkGlass(), 0, G + DECK + 1.7, 3.64));
  g.add(cylinder(0.4, 1.6, mat(color), 0.9, G + DECK + 3.9, 5.0, 16));
  g.add(cylinder(0.42, 0.3, mat(0x1d2f4f), 0.9, G + DECK + 4.7, 5.0, 16));
  g.add(cylinder(0.05, 2.0, MATS.darkSteel(), -0.9, G + DECK + 4.4, 4.8, 8));
  // railings along the deck edge
  const posts = [];
  for (let z = -4; z <= 3.3; z += 0.9) for (const s of [-1, 1]) posts.push([s * 2.45, G + DECK + 0.3, z]);
  g.add(instanced(new THREE.BoxGeometry(0.06, 0.6, 0.06), MATS.steel(), posts));
  for (const s of [-1, 1]) g.add(box(0.06, 0.06, 7.4, MATS.steel(), s * 2.45, G + DECK + 0.6, -0.35));
  shadows(g);
  bake(g);
  return { group: g, name };
}

// =====================================================================
// a shipping container (a running container); long side along z, doors at +z
// =====================================================================
const CW = 2.0, CH = 2.0, CL = 3.6;
export const CONTAINER = { w: CW, h: CH, l: CL };

export function buildContainer(color) {
  const g = new THREE.Group();
  const cor = tex.corrugated();
  const bodyMat = ownMat(color, { map: withRepeat(cor.map, 2, 1) });
  const body = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, CL), bodyMat);
  body.position.y = CH / 2;
  g.add(body);
  const frameMat = ownMat(new THREE.Color(color).multiplyScalar(0.7).getHex());
  for (const [w, h, d, x, y, z] of [
    [CW + 0.06, 0.12, CL + 0.06, 0, 0.06, 0], [CW + 0.06, 0.12, CL + 0.06, 0, CH - 0.06, 0],
    [0.1, CH - 0.24, 0.12, CW / 2 - 0.05, CH / 2, CL / 2], [0.1, CH - 0.24, 0.12, -CW / 2 + 0.05, CH / 2, CL / 2],
    [0.05, CH - 0.3, 0.06, 0, CH / 2, CL / 2 + 0.02],
  ]) g.add(box(w, h, d, frameMat, x, y, z));
  // door bars on the end
  for (const x of [-0.6, -0.25, 0.25, 0.6]) g.add(box(0.05, CH - 0.4, 0.05, MATS.steel(), x, CH / 2, CL / 2 + 0.06));
  // the status lamp on the roof: green running, amber waiting, red stopped
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2fb36d, emissive: 0x2fb36d, emissiveIntensity: 2.2, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), lampMat);
  lamp.position.set(0, CH, CL / 2 - 0.5);
  g.add(lamp);
  g.add(cylinder(0.24, 0.06, MATS.darkSteel(), 0, CH + 0.03, CL / 2 - 0.5, 14));
  // files written into its writable layer: small paper stacks on the roof (shown one per file, up to 8)
  const files = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const f = box(0.32, 0.12, 0.42, mat(0xfafafa), -0.55 + (i % 4) * 0.37, CH + 0.08 + Math.floor(i / 4) * 0.14, -0.9 - Math.floor(i / 4) * 0.05);
    f.visible = false;
    files.add(f);
  }
  g.add(files);
  g.userData.keep = true;
  shadows(g);
  return { group: g, bodyMat, frameMat, lampMat, files };
}

// =====================================================================
// a volume barrel on the quay, a gangway, a visitor, the .dockerignore sieve
// =====================================================================
export function buildBarrel(color = 0x1e6fd9) {
  const g = new THREE.Group();
  const body = mat(color);
  g.add(cylinder(0.75, 1.7, body, 0, 0.85, 0, 22));
  for (const y of [0.25, 0.85, 1.45]) g.add(cylinder(0.78, 0.08, MATS.darkSteel(), 0, y, 0, 22));
  g.add(cylinder(0.12, 0.08, MATS.steel(), 0.35, 1.74, 0.2, 10));
  g.add(box(1.6, 0.12, 1.6, mat(0xc79a62), 0, 0.02, 0));
  shadows(g);
  return bake(g);
}

/** A gangway: a plank with rails from one point to another, set with setEnds(a, b). */
export function buildGangway() {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  const plank = box(1.1, 0.1, 1, mat(0xc79a62), 0, 0, 0.5);
  inner.add(plank);
  for (const s of [-1, 1]) {
    inner.add(box(0.05, 0.05, 1, MATS.paintedSteel(0xffffff), s * 0.55, 0.85, 0.5));
    inner.add(box(0.05, 0.85, 0.05, MATS.paintedSteel(0xffffff), s * 0.55, 0.42, 0.05));
    inner.add(box(0.05, 0.85, 0.05, MATS.paintedSteel(0xffffff), s * 0.55, 0.42, 0.95));
  }
  g.add(inner);
  g.userData.keep = true;
  shadows(g);
  g.setEnds = (a, b) => {
    g.position.copy(a);
    g.lookAt(b);
    inner.scale.z = a.distanceTo(b);
  };
  return g;
}

/** A small round visitor (someone calling the web app), in a colour of its own. */
export function buildVisitor(color) {
  const g = new THREE.Group();
  const m = ownMat(color);
  g.add(cylinder(0.22, 0.6, m, 0, 0.45, 0, 12));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), mat(0xffd9b3)).translateY(0.95));
  g.userData.mat = m;
  shadows(g);
  return g;
}

/** The .dockerignore sieve: a frame with a grille, standing in front of the build context. */
export function buildSieve(G) {
  const g = new THREE.Group();
  const frame = MATS.paintedSteel(0x8e5bd6);
  for (const s of [-1, 1]) g.add(box(0.2, 2.6, 0.2, frame, s * 1.9, G + 1.3, 0));
  g.add(box(4, 0.2, 0.2, frame, 0, G + 2.6, 0));
  const bars = [];
  for (let x = -1.6; x <= 1.61; x += 0.32) bars.push([x, G + 1.35, 0]);
  g.add(instanced(new THREE.BoxGeometry(0.05, 2.4, 0.05), MATS.steel(), bars));
  shadows(g);
  return bake(g);
}

/** A pile of cardboard crates (the build context); `count` crates are shown. */
export function buildContextPile(G, max = 12) {
  const g = new THREE.Group();
  const card = mat(0xffffff, { map: tex.cardboard().map });
  const junk = mat(0xa7b0bd);
  const crates = [];
  for (let i = 0; i < max; i++) {
    const layer = Math.floor(i / 6), k = i % 6;
    const c = box(0.8, 0.6, 0.8, i < 3 ? card : junk, -1.4 + (k % 3) * 0.95 + layer * 0.3, G + 0.3 + layer * 0.62, -0.5 + Math.floor(k / 3) * 0.95);
    c.castShadow = true;
    g.add(c);
    crates.push(c);
  }
  g.userData.keep = true;
  return { group: g, crates };
}

/** A glowing ring of rope on the deck round the boxes of one Compose project (its network). */
export function buildNetworkRope(w, d, color = 0x14a697) {
  const g = new THREE.Group();
  const m = nightGlow(mat(color, { emissive: color, emissiveIntensity: 1.4 }), 1.4);
  for (const [bw, bd, x, z] of [[w, 0.1, 0, -d / 2], [w, 0.1, 0, d / 2], [0.1, d, -w / 2, 0], [0.1, d, w / 2, 0]]) g.add(box(bw, 0.1, bd, m, x, 0, z));
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) g.add(cylinder(0.06, 0.7, MATS.darkSteel(), x, 0.3, z, 8));
  noAO.add(g);
  return g;
}
