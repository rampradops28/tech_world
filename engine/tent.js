// Big-top tents: from the outside a district is a striped circus tent with a marquee board that shows the concept's
// name in chasing coloured lights. Walk in through the door and the tent lifts away to show what is inside.
import * as THREE from 'three';
import { TOON_RAMP, box, mat, cylinder, bake } from './helpers.js';

export const TENT = { w: 31, d: 26, wall: 12.5, peak: 26, doorH: 8.6 };
const SIDE_X = 9, SIDE_Z = 7;               // stripes per side
TENT.doorHalf = TENT.w / SIDE_X * 3;        // the middle three front stripes (of nine, 2w wide) are the door
const ROWS = 10;
const CREAM = new THREE.Color(0xfff4e2);

// one cartoon material for every tent: the stripes are vertex colours
const tentMat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: TOON_RAMP, side: THREE.DoubleSide });

/** Points round the tent's foot, in order: front (left to right), right, back, left. */
function perimeter() {
  const { w, d } = TENT;
  const pts = [];
  const edge = (x1, z1, x2, z2, n) => { for (let i = 0; i < n; i++) pts.push([x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n]); };
  edge(-w, d, w, d, SIDE_X);
  edge(w, d, w, -d, SIDE_Z);
  edge(w, -d, -w, -d, SIDE_X);
  edge(-w, -d, -w, d, SIDE_Z);
  return pts;
}

/** Turns an indexed geometry into separate triangles (keeping its smooth normals) coloured per triangle. */
function colourTriangles(geo, colourOf) {
  const g = geo.toNonIndexed();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let t = 0; t < n / 3; t++) {
    const c = colourOf(t);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (t * 3 + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

function roofGeometry(pts, color) {
  const { wall, peak } = TENT;
  const N = pts.length;
  const pos = [];
  for (let j = 0; j < N; j++) {
    for (let r = 0; r <= ROWS; r++) {
      const s = r / ROWS;
      // a big top sags between the peak and the walls
      pos.push(pts[j][0] * s, wall + (peak - wall) * Math.pow(1 - s, 1.25), pts[j][1] * s);
    }
  }
  const idx = [];
  const v = (j, r) => (j % N) * (ROWS + 1) + r;
  for (let j = 0; j < N; j++) {
    for (let r = 0; r < ROWS; r++) idx.push(v(j, r), v(j, r + 1), v(j + 1, r + 1), v(j, r), v(j + 1, r + 1), v(j + 1, r));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // make the normals point up and out (the winding above points them in)
  const nr = geo.attributes.normal;
  for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
  return colourTriangles(geo, (t) => (Math.floor(t / (ROWS * 2)) % 2 ? CREAM : color));
}

function wallGeometry(pts, color, open) {
  const { wall, doorH } = TENT;
  const N = pts.length;
  const ys = [0, doorH, wall];
  const pos = [];
  for (let j = 0; j < N; j++) for (const y of ys) pos.push(pts[j][0], y, pts[j][1]);
  const idx = [];
  const stripeOf = [];
  const v = (j, r) => (j % N) * 3 + r;
  for (let j = 0; j < N; j++) {
    const door = open && j >= 3 && j <= 5;
    for (let r = 0; r < 2; r++) {
      if (door && r === 0) continue;
      idx.push(v(j, r), v(j + 1, r), v(j + 1, r + 1), v(j, r), v(j + 1, r + 1), v(j, r + 1));
      stripeOf.push(j, j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return colourTriangles(geo, (t) => (stripeOf[t] % 2 ? CREAM : color));
}

/** Scalloped flaps along the top of the walls, and the tied-back door curtains (or a closed door). */
function trimGeometry(pts, color, open) {
  const { wall, doorH, doorHalf, d } = TENT;
  const pos = [], col = [];
  const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b); };
  const N = pts.length;
  for (let j = 0; j < N; j++) {
    const [x1, z1] = pts[j], [x2, z2] = pts[(j + 1) % N];
    // push the flap a little outwards from the wall
    const nx = Math.sign(Math.round(x1 + x2) * (Math.abs(x1 - x2) < 0.01 ? 1 : 0)) * 0.12;
    const nz = Math.sign(Math.round(z1 + z2) * (Math.abs(z1 - z2) < 0.01 ? 1 : 0)) * 0.12;
    const k = j % 2 ? color : CREAM;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const a = s / steps, b = (s + 1) / steps;
      const drop = (t) => wall - Math.sin(t * Math.PI) * 1.3;
      tri([x1 + (x2 - x1) * a + nx, wall + 0.02, z1 + (z2 - z1) * a + nz],
        [x1 + (x2 - x1) * b + nx, drop(b), z1 + (z2 - z1) * b + nz],
        [x1 + (x2 - x1) * a + nx, drop(a), z1 + (z2 - z1) * a + nz], k);
      tri([x1 + (x2 - x1) * a + nx, wall + 0.02, z1 + (z2 - z1) * a + nz],
        [x1 + (x2 - x1) * b + nx, wall + 0.02, z1 + (z2 - z1) * b + nz],
        [x1 + (x2 - x1) * b + nx, drop(b), z1 + (z2 - z1) * b + nz], k);
    }
  }
  const z = d + 0.08;
  if (open) {
    for (const s of [-1, 1]) {
      const x = s * doorHalf;
      tri([x, doorH, z], [x - s * 3.2, doorH, z], [x, 0.4, z], color);
      tri([x, 0.4, z], [x - s * 1.1, 0.2, z], [x - s * 0.6, 3.4, z], color);
    }
  } else {
    // closed: a darker slit down the middle of the door curtain
    const dark = color.clone().multiplyScalar(0.6);
    tri([-0.12, 0, z], [0.12, 0, z], [0.12, doorH + 1.5, z], dark);
    tri([-0.12, 0, z], [0.12, doorH + 1.5, z], [-0.12, doorH + 1.5, z], dark);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return geo;
}

/** The marquee board's face: the concept's name, big and bright, with a smaller line under it. */
export function boardTexture(title, subtitle, color) {
  const W = 1024, H = 300;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2347';
  g.beginPath(); g.roundRect(0, 0, W, H, 40); g.fill();
  g.strokeStyle = '#' + color.getHexString();
  g.lineWidth = 14;
  g.beginPath(); g.roundRect(30, 30, W - 60, H - 60, 26); g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 150;
  g.font = `900 ${size}px "Segoe UI", system-ui, sans-serif`;
  while (g.measureText(title).width > W - 140 && size > 60) { size -= 6; g.font = `900 ${size}px "Segoe UI", system-ui, sans-serif`; }
  const grad = g.createLinearGradient(0, 60, 0, 200);
  grad.addColorStop(0, '#fff3a0');
  grad.addColorStop(1, '#ffb020');
  g.lineWidth = 10;
  g.strokeStyle = '#7a3a00';
  g.strokeText(title, W / 2, 128);
  g.fillStyle = grad;
  g.fillText(title, W / 2, 128);
  g.font = '700 50px "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif';
  g.fillStyle = '#9fe8ff';
  g.fillText(subtitle, W / 2, 228);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * A tent over a district. `color` is the tent's stripe colour; `open` gives it a door you can walk through.
 * Returns the group (origin at the plot's centre), the bulb positions round the board, and the board's size for picking.
 */
export function buildTent({ color, title, subtitle, open, groundY = 0 }) {
  const { d, doorH, peak } = TENT;
  const col = new THREE.Color(color);
  const pts = perimeter();
  const g = new THREE.Group();
  const parts = new THREE.Group();
  for (const geo of [roofGeometry(pts, col), wallGeometry(pts, col, open), trimGeometry(pts, col, open)]) {
    const m = new THREE.Mesh(geo, tentMat);
    m.castShadow = true;
    m.receiveShadow = true;
    parts.add(m);
  }
  // the pole and pennant on top
  parts.add(cylinder(0.18, 4, mat(0xf2f2f2), 0, peak + 2, 0, 12));
  parts.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), mat(0xffc533)).translateY(peak + 4.2));
  const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, peak + 3.8, 0), new THREE.Vector3(3.2, peak + 3.1, 0), new THREE.Vector3(0, peak + 2.4, 0)]), mat(color, { side: THREE.DoubleSide }));
  flag.geometry.computeVertexNormals();
  flag.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  parts.add(flag);
  // the marquee board above the door
  const BW = 17, BH = BW * 300 / 1024, by = doorH + BH / 2 + 0.25, bz = d + 0.42;
  parts.add(box(BW + 0.5, BH + 0.5, 0.3, mat(0x1b2347), 0, by, d + 0.2));
  parts.add(box(0.3, doorH + 0.25, 0.3, mat(0xffc533), -TENT.doorHalf, (doorH + 0.25) / 2, d + 0.12));
  parts.add(box(0.3, doorH + 0.25, 0.3, mat(0xffc533), TENT.doorHalf, (doorH + 0.25) / 2, d + 0.12));
  parts.position.y = groundY;
  g.add(bake(parts));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: boardTexture(title, subtitle, col), toneMapped: false }));
  board.position.set(0, groundY + by, bz);
  g.add(board);
  // bulbs round the board
  const bulbs = [];
  const iw = BW / 2 + 0.05, ih = BH / 2 + 0.05;
  const along = (x1, y1, x2, y2) => {
    const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 0.72);
    for (let i = 0; i < n; i++) bulbs.push(new THREE.Vector3(x1 + (x2 - x1) * i / n, groundY + by + y1 + (y2 - y1) * i / n, bz + 0.12));
  };
  along(-iw, ih, iw, ih); along(iw, ih, iw, -ih); along(iw, -ih, -iw, -ih); along(-iw, -ih, -iw, ih);
  return { group: g, bulbs, board, pick: { w: BW, h: BH, x: 0, y: groundY + by, z: bz } };
}

/** Colliders for a tent's walls (with a gap for the door when it is open), in the plot's coordinates. */
export function tentColliders(open) {
  const { w, d, doorHalf } = TENT, t = 0.25;
  if (!open) return [[-w - t, -d - t, w + t, d + t]];
  return [
    [-w - t, -d - t, w + t, -d + t], [-w - t, -d, -w + t, d], [w - t, -d, w + t, d],
    [-w - t, d - t, -doorHalf, d + t], [doorHalf, d - t, w + t, d + t],
  ];
}

const BULB_COLOURS = [0xff3b5c, 0xffd23f, 0x3bd1ff, 0x7cff6b, 0xff8a3b, 0xc77dff].map((c) => new THREE.Color(c));

/** Every marquee bulb in the world as one instanced mesh, so hundreds of chasing lights cost one draw call. */
export class Marquees {
  constructor(scene) {
    this.scene = scene;
    this.sets = [];
    this.mesh = null;
    this.step = -1;
    this.glow = -1;
  }

  /** Adds a board's bulbs (positions local to `origin`); returns the set's number for setVisible. */
  add(origin, bulbs) {
    const start = this.sets.reduce((n, s) => n + s.count, 0);
    this.sets.push({ start, count: bulbs.length, points: bulbs.map((b) => b.clone().add(origin)), visible: true });
    return this.sets.length - 1;
  }

  build() {
    const total = this.sets.reduce((n, s) => n + s.count, 0);
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), total);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.sets.length; i++) this.place(i);
    this.mesh.setColorAt(0, BULB_COLOURS[0]);
    this.scene.add(this.mesh);
  }

  place(i) {
    const s = this.sets[i], m = new THREE.Matrix4();
    s.points.forEach((p, k) => {
      m.makeTranslation(p.x, p.y, p.z);
      if (!s.visible) m.scale(new THREE.Vector3(0, 0, 0));
      this.mesh.setMatrixAt(s.start + k, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setVisible(i, on) {
    if (this.sets[i].visible === on) return;
    this.sets[i].visible = on;
    this.place(i);
  }

  /** Chases the colours round each board; `night` (0..1) makes them brighter. */
  update(time, night) {
    const step = Math.floor(time * 7);
    const glow = Math.round((1.05 + night * 1.6) * 20) / 20;
    if (step === this.step && glow === this.glow) return;
    this.step = step;
    this.glow = glow;
    const c = new THREE.Color();
    for (const s of this.sets) {
      for (let k = 0; k < s.count; k++) {
        const lit = (k + step) % 3 !== 0;
        c.copy(BULB_COLOURS[(k + Math.floor(step / 3)) % BULB_COLOURS.length]).multiplyScalar(lit ? glow : 0.25);
        this.mesh.setColorAt(s.start + k, c);
      }
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
}
