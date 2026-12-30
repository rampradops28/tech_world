// Wrappers: from the outside, every district is one giant everyday object that says what its technology does — a post
// box for Kafka, a bank vault for PostgreSQL, a lighthouse for OpenTelemetry, and so on. Each has a marquee board with
// the concept's name in chasing lights above its door. Walk in and you are under its roof: a lined hall with a
// ceiling and hanging lamps, with the district inside.
// Pick a district's wrapper with `wrapper:` in districts/index.js. Everything is drawn in code.
import * as THREE from 'three';
import { mat, MATS, box, cylinder, bake, ownMat, mergeBoxes, addSurfaceDetail } from './helpers.js';
import { noAO } from './render.js';
import { buildTent, tentColliders, boardTexture } from './tent.js';

/** Every wrapper covers the plot: half-width w, half-depth d, with a door (half-width doorHalf, height doorH) at +z. */
export const WRAP = { w: 32.5, d: 27.5, doorHalf: 7, doorH: 8.6 };
const { w: HW, d: HD, doorHalf: DH, doorH: DOOR } = WRAP;
const BW = 17, BH = BW * 300 / 1024; // the marquee board
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------
// shape kit
// ---------------------------------------------------------------------

/** Points round a rounded rectangle, starting at the middle of the front (+z) and going towards +x. */
function outline(hw, hd, r) {
  const pts = [];
  const step = 1.25;
  const push = (x, z) => pts.push({ x, z, front: Math.abs(z - hd) < 1e-6 });
  const line = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 0; i < n; i++) push(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n);
  };
  const arc = (cx, cz, a0, a1) => {
    for (let i = 0; i < 8; i++) { const a = a0 + (a1 - a0) * i / 8; push(cx + r * Math.cos(a), cz + r * Math.sin(a)); }
  };
  const ix = hw - r, iz = hd - r, Q = Math.PI / 2;
  // along the front the door's edges are always points, so the door hole is cut cleanly
  const fx = new Set([DH]);
  for (let x = 0; x < ix - 1e-6; x += step) fx.add(Math.round(x * 1000) / 1000);
  const xs = [...fx].filter((x) => x < ix - 1e-6).sort((a, b) => a - b);
  for (const x of xs) push(x, hd);
  arc(ix, iz, Q, 0);
  line(hw, iz, hw, -iz);
  arc(ix, -iz, 0, -Q);
  line(ix, -hd, -ix, -hd);
  arc(-ix, -iz, -Q, -2 * Q);
  line(-hw, -iz, -hw, iz);
  arc(-ix, iz, 2 * Q, Q);
  for (const x of xs.slice(1).map((v) => -v).reverse()) push(x, hd);
  return pts;
}

function finish(geo, material) {
  // walls are seen from inside too (through the door), so they are drawn on both sides
  material.side = THREE.DoubleSide;
  geo.computeVertexNormals();
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  return new THREE.Mesh(geo, material);
}

/**
 * A wall round a rounded rectangle, through `rings` of [y, scale] (y going up; scale shrinks or swells the outline).
 * With `door`, the front is cut away below the door height.
 */
function shell(rings, material, { hw = HW, hd = HD, r = 8, door = false } = {}) {
  const pts = outline(hw, hd, r);
  const rs = rings.map(([y, s]) => ({ y, s }));
  if (door) {
    for (let k = 0; k < rs.length - 1; k++) {
      const a = rs[k], b = rs[k + 1];
      if (a.y < DOOR - 1e-6 && b.y > DOOR + 1e-6) {
        rs.splice(k + 1, 0, { y: DOOR, s: a.s + (b.s - a.s) * (DOOR - a.y) / (b.y - a.y) });
        break;
      }
    }
  }
  const N = pts.length, pos = [], idx = [];
  for (const { y, s } of rs) for (const p of pts) pos.push(p.x * s, y, p.z * s);
  for (let k = 0; k < rs.length - 1; k++) {
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N;
      if (door && pts[j].front && pts[j2].front && rs[k + 1].y <= DOOR + 1e-6
        && Math.abs((pts[j].x + pts[j2].x) / 2 * rs[k].s) < DH) continue;
      const a = k * N + j, b = k * N + j2, c = (k + 1) * N + j2, d = (k + 1) * N + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return finish(geo, material);
}

/** A flat lid on a rounded rectangle at height y (facing up, or down with `down`). */
function cap(y, s, material, { hw = HW, hd = HD, r = 8, down = false } = {}) {
  const pts = outline(hw, hd, r).map((p) => [p.x * s, p.z * s]);
  const pos = [];
  for (let j = 0; j < pts.length; j++) {
    const [ax, az] = pts[j], [bx, bz] = pts[(j + 1) % pts.length];
    const up = az * bx - ax * bz > 0;
    if (up !== down) pos.push(0, y, 0, ax, y, az, bx, y, bz);
    else pos.push(0, y, 0, bx, y, bz, ax, y, az);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return finish(geo, material);
}

/** A box-shaped slab, with the door cut out of it when `door` is set. */
function slab(x0, x1, y0, y1, z0, z1, material, door) {
  const g = new THREE.Group(), zc = (z0 + z1) / 2, d = z1 - z0;
  const part = (a, b, c, e) => g.add(box(b - a, e - c, d, material, (a + b) / 2, (c + e) / 2, zc));
  if (!door) part(x0, x1, y0, y1);
  else { part(x0, -DH, y0, y1); part(DH, x1, y0, y1); part(-DH, DH, DOOR, y1); }
  return g;
}

function extrude(points, depth, material) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material);
}

function sph(r, material, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), material);
  m.position.set(x, y, z);
  return m;
}

/** A disc facing +z (a cylinder turned on its side). */
function disc(r, depth, material, x, y, z, seg = 32) {
  const m = cylinder(r, depth, material, x, y, z, seg);
  m.rotation.x = Math.PI / 2;
  return m;
}

/** A rod from a to b. */
function rod(a, b, r, material, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** Ring list [y, f(y)] from y0 to y1. */
function ringsOf(f, y0, y1, step = 0.5) {
  const out = [];
  const n = Math.max(1, Math.round((y1 - y0) / step));
  for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; out.push([y, f(y)]); }
  return out;
}

/**
 * The inside of an open wrapper: a lining just inside its walls (with the door cut out), a ceiling with beams, and
 * lamps hanging from it, so from within you see a big lit hall and never the sky. `s` is how far in the lining sits
 * (as a scale of the outline) and `h` how high the ceiling is. None of it casts shadows: the sun still lights the
 * district, as if through skylights.
 */
function buildInterior({ s = 0.985, h = 16.5, color = 0xf3e9d6 } = {}) {
  const g = new THREE.Group();
  const wall = mat(color), skirting = mat(0x8a6a4a), beam = mat(0xd8c4a0), dark = mat(0x3a3f4d);
  // the ceiling faces away from the sun: the lamps light it, so it has a soft warm glow of its own
  const ceiling = mat(0xfff7e6, { emissive: 0xfff1d6, emissiveIntensity: 0.42 });
  g.add(shell([[0, s], [h, s]], wall, { door: true }));
  g.add(cap(h, s, ceiling, { down: true }));
  g.add(shell([[0, s * 0.996], [0.9, s * 0.996]], skirting, { door: true }));
  // beams across, clear of the rounded corners
  for (const z of [-17, -8.5, 0, 8.5, 17]) g.add(box(HW * 2 * s - 1.5, 0.55, 0.45, beam, 0, h - 0.3, z));
  g.add(box(0.45, 0.55, HD * 2 * s - 1.5, beam, 0, h - 0.3, 0));
  // pendant lamps: a rod, a shade and a warm bulb
  const bulb = MATS.glow(0xfff0c2, 1.6);
  for (const x of [-20, 0, 20]) {
    for (const z of [-13, 3, 18]) {
      g.add(cylinder(0.05, 3, dark, x, h - 1.5, z, 6));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 1.0, 0.7, 18), dark).translateX(x).translateY(h - 3.2).translateZ(z));
      g.add(sph(0.38, bulb, x, h - 3.55, z, 14));
    }
  }
  bake(g);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return g;
}

/** Posts and a lintel round an open door. */
function doorFrame(S, z, material) {
  S.add(box(0.6, DOOR + 0.4, 0.6, material, -DH - 0.3, (DOOR + 0.4) / 2, z + 0.2));
  S.add(box(0.6, DOOR + 0.4, 0.6, material, DH + 0.3, (DOOR + 0.4) / 2, z + 0.2));
  S.add(box(DH * 2 + 1.2, 0.6, 0.6, material, 0, DOOR + 0.3, z + 0.2));
}

/** A shut double door (for a district that is still being built). */
function doorPanel(S, z, colour) {
  S.add(box(DH * 2, DOOR, 0.3, mat(new THREE.Color(colour).multiplyScalar(0.72).getHex()), 0, DOOR / 2, z + 0.12));
  S.add(box(0.18, DOOR, 0.4, mat(0x1d2233), 0, DOOR / 2, z + 0.15));
  for (const s of [-1, 1]) S.add(sph(0.35, mat(0xffc533), s * 0.9, DOOR * 0.45, z + 0.4, 12));
}

/** A small seeded random number generator, so a wrapper looks the same every time. */
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

// ---------------------------------------------------------------------
// the wrappers: build(k) fills k.S (still parts, merged) and k.A (moving parts), and may return
// boardY / boardZ (where the marquee board goes), extra colliders, and update(time, night)
// ---------------------------------------------------------------------
const KINDS = {
  // 📮 Kafka: a giant red post box
  postbox: {
    accent: 0xff4d4d,
    build({ S, open }) {
      const red = mat(0xe8352d), dark = mat(0x2c2c36), gold = mat(0xffc533);
      S.add(shell([[0, 1.025], [1.4, 1.025]], dark, { door: open }));
      S.add(shell([[0, 1], [22, 1]], red, { door: open }));
      S.add(shell([[16.6, 1.012], [18.4, 1.012]], dark));
      S.add(shell(ringsOf((y) => Math.max(0.001, Math.cos(Math.asin(Math.min(1, (y - 22) / 7)))), 22, 29, 0.35), red));
      S.add(sph(1.4, red, 0, 29.2, 0));
      // the letter slot, with a lip over it
      S.add(box(16, 1.3, 0.6, dark, 0, 15.5, HD + 0.2));
      S.add(box(17.5, 0.5, 1.3, red, 0, 16.4, HD + 0.4));
      // a gold emblem and a lamp on top that glows at night
      S.add(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.35, 10, 28), gold).translateY(20.2).translateZ(HD + 0.2));
      S.add(sph(0.8, gold, 0, 20.2, HD + 0.25, 14));
      S.add(cylinder(0.4, 2.4, dark, 0, 30.6, 0, 10));
      S.add(sph(1, MATS.glow(0xfff2b0, 1.2), 0, 32.4, 0));
      if (open) doorFrame(S, HD, gold); else doorPanel(S, HD, 0xe8352d);
    },
  },

  // 🚪 API gateway: a castle gatehouse with towers and a drawbridge
  gatehouse: {
    accent: 0x3d8bff,
    build({ S, open }) {
      const stone = mat(0xd2c2a4), dark = mat(0x9c8a6c), roof = mat(0x3d7bd9), wood = mat(0x8a5a35), iron = mat(0x3b3f4a);
      S.add(shell([[0, 1], [18, 1]], stone, { r: 1.5, door: open }));
      S.add(cap(18, 1, stone, { r: 1.5 }));
      for (let y = 3; y < 18; y += 3) S.add(shell([[y, 1.004], [y + 0.25, 1.004]], dark, { r: 1.5, door: open }));
      // battlements
      for (let x = -HW + 1.5; x <= HW - 1.5; x += 4) { S.add(box(2.2, 2.2, 2.2, stone, x, 19.1, HD - 1.1)); S.add(box(2.2, 2.2, 2.2, stone, x, 19.1, -HD + 1.1)); }
      for (let z = -HD + 5; z <= HD - 5; z += 4) { S.add(box(2.2, 2.2, 2.2, stone, HW - 1.1, 19.1, z)); S.add(box(2.2, 2.2, 2.2, stone, -HW + 1.1, 19.1, z)); }
      // two round towers at the front corners, with pointed blue roofs and flags
      for (const s of [-1, 1]) {
        const x = s * 26.5, z = 21.5;
        S.add(cylinder(7, 26, stone, x, 13, z, 28));
        S.add(cylinder(7.6, 2, stone, x, 27, z, 28));
        for (let a = 0; a < 6; a++) { const t = a / 6 * Math.PI * 2 + 0.3; S.add(box(1.8, 1.8, 1.8, stone, x + Math.cos(t) * 6.9, 28.8, z + Math.sin(t) * 6.9)); }
        S.add(new THREE.Mesh(new THREE.ConeGeometry(8, 9, 28), roof).translateX(x).translateY(34.5).translateZ(z));
        S.add(cylinder(0.15, 3.2, iron, x, 40.5, z, 6));
        S.add(box(2.6, 1.6, 0.1, roof, x + 1.3, 41.4, z));
        for (const y of [10, 18]) S.add(box(0.8, 3, 0.4, iron, x, y, z + 7));
        // a torch beside the door
        S.add(box(0.4, 1, 0.6, iron, s * 9.5, 6, HD + 0.3));
        S.add(box(0.6, 1.2, 0.6, MATS.glow(0xff9a3c, 1.6), s * 9.5, 7, HD + 0.6));
      }
      // the drawbridge and its chains
      S.add(box(DH * 2, 0.45, 8, wood, 0, 0.23, HD + 4));
      for (let i = 0; i < 5; i++) S.add(box(DH * 2, 0.05, 0.14, dark, 0, 0.47, HD + 0.8 + i * 1.6));
      for (const s of [-1, 1]) S.add(rod(V(s * (DH - 0.5), 0.5, HD + 7.8), V(s * (DH - 0.5), 12, HD + 0.1), 0.12, iron));
      S.add(box(DH * 2 + 1.2, 0.6, 0.8, dark, 0, DOOR + 0.3, HD + 0.2));
      if (!open) {
        // the portcullis is down
        S.add(box(DH * 2, DOOR, 0.1, mat(0x2a2018), 0, DOOR / 2, HD + 0.05));
        for (let x = -DH + 0.7; x < DH; x += 1.4) S.add(box(0.25, DOOR, 0.25, iron, x, DOOR / 2, HD + 0.2));
        for (const y of [2, 4.5, 7]) S.add(box(DH * 2, 0.25, 0.25, iron, 0, y, HD + 0.25));
      }
      return { colliders: [[-33.5, 14.5, -19.5, 28.5], [19.5, 14.5, 33.5, 28.5]] };
    },
  },

  // 🛂 OAuth2 · JWT: a giant passport book standing up
  passport: {
    accent: 0xf2c14e,
    build({ S, open }) {
      const navy = mat(0x22408a), gold = MATS.glow(0xf5c542, 0.3), pages = mat(0xfbf4e2), lines = mat(0xe2d6bb), red = mat(0xd8312c);
      const T = 2, H = 36;
      S.add(shell([[0.3, 1], [H - 0.3, 1]], pages, { hw: HW - 0.6, hd: HD - T, r: 1, door: open }));
      S.add(cap(H - 0.3, 1, pages, { hw: HW - 0.6, hd: HD - T, r: 1 }));
      S.add(slab(-HW, HW, 0, H, HD - T, HD, navy, open));
      S.add(slab(-HW, HW, 0, H, -HD, -HD + T, navy, false));
      const spine = cylinder(HD, H, navy, -HW + 0.4, H / 2, 0, 32);
      spine.scale.x = 0.09;
      S.add(spine);
      for (let y = 1.5; y < H - 1; y += 1.1) S.add(box(0.12, 0.14, (HD - T) * 2 - 0.6, lines, HW - 0.55, y, 0));
      // the gold globe on the cover, between two gold lines
      const ey = 26;
      S.add(new THREE.Mesh(new THREE.TorusGeometry(5, 0.45, 10, 40), gold).translateY(ey).translateZ(HD + 0.1));
      const meridian = new THREE.Mesh(new THREE.TorusGeometry(5, 0.35, 10, 40), gold);
      meridian.scale.x = 0.45;
      meridian.position.set(0, ey, HD + 0.1);
      S.add(meridian);
      S.add(box(10, 0.45, 0.3, gold, 0, ey, HD + 0.1));
      S.add(box(16, 0.5, 0.3, gold, 0, 33, HD + 0.1));
      S.add(box(16, 0.5, 0.3, gold, 0, 19.2, HD + 0.1));
      // a ribbon bookmark hanging over the top
      S.add(box(2, 11, 0.25, red, 15, H - 5, HD + 0.15));
      S.add(box(2, 0.25, 3, red, 15, H + 0.12, HD - 1.4));
      if (open) doorFrame(S, HD, gold); else doorPanel(S, HD, 0x22408a);
    },
  },

  // 📝 Outbox · CDC: a giant sealed envelope, with a paper plane flying round it
  envelope: {
    accent: 0xd8312c,
    build({ S, A, open }) {
      const paper = mat(0xfff3d6), fold = mat(0xf1dfb5), seal = MATS.glow(0xd8312c, 0.35), sealDark = mat(0xa8211d);
      const H = 26;
      S.add(shell([[0, 1], [H, 1]], paper, { r: 2, door: open }));
      S.add(cap(H, 1, paper, { r: 2 }));
      const flap = extrude([[-HW + 1, H], [HW - 1, H], [0, 15.5]], 0.35, fold);
      flap.position.z = HD;
      S.add(flap);
      for (const s of [-1, 1]) S.add(rod(V(s * (HW - 1.5), 0.6, HD + 0.1), V(s * (DH + 1.5), 12.5, HD + 0.1), 0.22, fold));
      // the wax seal at the point of the flap
      S.add(disc(3.1, 0.9, seal, 0, 15.5, HD + 0.7, 28));
      S.add(new THREE.Mesh(new THREE.TorusGeometry(2, 0.28, 8, 28), sealDark).translateY(15.5).translateZ(HD + 1.2));
      // a stamp in the corner
      S.add(box(7.2, 8.2, 0.25, mat(0xffffff), HW - 7, H - 6, HD + 0.15));
      S.add(box(6, 7, 0.3, mat(0x3d7bd9), HW - 7, H - 6, HD + 0.2));
      S.add(disc(1.4, 0.2, mat(0xffd23f), HW - 7, H - 5, HD + 0.4, 16));
      // the paper plane
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 3, 0, 0, -1.4, -2.2, 0, -2, 0, 0, 3, 2.2, 0, -2, 0, 0, -1.4, 0, 0, 3, 0, -0.8, -2, 0, 0, -1.4,
      ], 3));
      geo.computeVertexNormals();
      const plane = new THREE.Mesh(geo, mat(0xffffff, { side: THREE.DoubleSide }));
      plane.scale.setScalar(1.6);
      A.add(plane);
      if (open) doorFrame(S, HD, sealDark); else doorPanel(S, HD, 0xf1dfb5);
      return {
        update: (t) => {
          const a = t * 0.5;
          plane.position.set(Math.cos(a) * 24, 31 + Math.sin(t * 1.3) * 1.2, Math.sin(a) * 20);
          plane.rotation.set(0, Math.atan2(-Math.sin(a) * 24, Math.cos(a) * 20), Math.sin(t * 1.3) * 0.2);
        },
      };
    },
  },

  // 🧭 Temporal: a giant hourglass
  hourglass: {
    accent: 0xf2c56b,
    build({ S, open }) {
      const wood = mat(0x9a6537), woodDark = mat(0x744a26), glass = mat(0xcdeeff), sand = mat(0xf2c56b), hi = mat(0xffffff);
      const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const sOf = (y) => 0.2 + 0.75 * smooth(0.08, 0.62, Math.abs(y - 18) / 15.5);
      S.add(shell([[0, 1], [2.5, 1]], wood, { r: 3, door: open }));
      // sand fills the bottom, more trickles through the neck, the rest waits in the top
      S.add(shell(ringsOf(sOf, 2.5, 10.5), sand, { r: 3, door: open }));
      S.add(shell(ringsOf(sOf, 10.5, 17), glass, { r: 3 }));
      S.add(shell(ringsOf(sOf, 17, 23), sand, { r: 3 }));
      S.add(shell(ringsOf(sOf, 23, 33.5), glass, { r: 3 }));
      S.add(shell([[33.5, 1], [36, 1]], wood, { r: 3 }));
      S.add(cap(36, 1, wood, { r: 3 }));
      S.add(cap(33.5, 1, wood, { r: 3, down: true }));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        S.add(cylinder(1, 31, woodDark, sx * 31.3, 18, sz * 26.3, 12));
        S.add(sph(1.4, woodDark, sx * 30, 37.2, sz * 25, 14));
      }
      // shine on the glass
      S.add(box(1, 5, 0.2, hi, -14, 29, HD * sOf(29) + 0.15));
      S.add(box(0.8, 2.4, 0.2, hi, -8, 12.6, HD * sOf(12.6) + 0.15));
      // the board hangs on chains from the top
      const bz = HD * 0.95 + 0.6;
      for (const s of [-1, 1]) S.add(rod(V(s * 7.5, 14.3, bz - 0.2), V(s * 7.5, 33.5, HD * 0.95), 0.12, woodDark, 6));
      if (open) doorFrame(S, HD * 0.95, woodDark); else doorPanel(S, HD * 0.95, 0x9a6537);
      return { boardZ: bz };
    },
  },

  // 📞 REST vs gRPC: a giant rotary telephone
  telephone: {
    accent: 0xff5a4f,
    build({ S, open }) {
      const red = mat(0xff5a4f), redDark = mat(0xd9443a), cream = mat(0xfff3dc), dark = mat(0x2b2b35), chrome = mat(0xdfe6ee);
      S.add(shell([[0, 1.02], [1.2, 1.02]], dark, { door: open }));
      S.add(shell([[0, 1], [12, 1], [16, 0.8]], red, { door: open }));
      S.add(cap(16, 0.8, red));
      // the cradle and the handset on top
      for (const s of [-1, 1]) S.add(box(3, 4, 4, redDark, s * 13, 17.8, 0));
      const bar = cylinder(2.6, 40, red, 0, 21.2, 0, 20);
      bar.rotation.z = Math.PI / 2;
      S.add(bar);
      for (const s of [-1, 1]) S.add(cylinder(4.8, 3.4, redDark, s * 21.5, 19.6, 0, 28));
      // the rotary dial
      const dx = -20, dy = 6.5, z = HD + 0.25;
      S.add(disc(5.6, 0.5, cream, dx, dy, z));
      S.add(disc(2, 0.5, red, dx, dy, z + 0.35, 20));
      for (let i = 0; i < 10; i++) {
        const a = (-60 - i * 30) * Math.PI / 180;
        S.add(disc(0.85, 0.5, dark, dx + Math.cos(a) * 3.8, dy + Math.sin(a) * 3.8, z + 0.3, 12));
      }
      S.add(box(0.4, 1.6, 0.6, chrome, dx + Math.cos(-0.7) * 4.6, dy + Math.sin(-0.7) * 4.6, z + 0.5));
      // a speaker grill on the other side
      for (let i = 0; i < 5; i++) S.add(box(8, 0.45, 0.3, dark, 20, 3.5 + i * 1.2, HD + 0.15));
      // the curly cord from the handset to the side
      const path = new THREE.CatmullRomCurve3([V(25.5, 18.2, 2), V(33, 16, 4), V(35.5, 9, 6), V(34.5, 3.5, 8), V(HW + 0.1, 3, 9)]);
      const coil = [];
      const up = V(0, 1, 0), x = V(1, 0, 0);
      for (let i = 0; i <= 500; i++) {
        const t = i / 500, p = path.getPoint(t), T = path.getTangent(t);
        const N = new THREE.Vector3().crossVectors(T, Math.abs(T.y) > 0.9 ? x : up).normalize();
        const B = new THREE.Vector3().crossVectors(T, N);
        const w = t * 70 * Math.PI * 2;
        coil.push(p.add(N.multiplyScalar(Math.cos(w) * 0.75)).add(B.multiplyScalar(Math.sin(w) * 0.75)));
      }
      S.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 900, 0.3, 6), dark));
      if (open) doorFrame(S, HD, chrome); else doorPanel(S, HD, 0xd9443a);
    },
  },

  // ⚡ Redis: a stack of giant books with a lightning bolt through them
  books: {
    accent: 0xffd23f,
    // the bottom book is 10 high: the hall's ceiling sits just under its top cover, so the lamps hang in view
    inside: { h: 9.4 },
    build({ S, A, open }) {
      const pages = mat(0xfbf4e2), lines = mat(0xe4d8bd), gold = mat(0xf2c14e);
      const list = [[10, 0xe5483c, 0], [7, 0x3d7bd9, 0.045], [8, 0x2fb36d, -0.035], [6.5, 0xffa31a, 0.06]];
      let y = 0;
      list.forEach(([h, c, rot], i) => {
        const b = new THREE.Group();
        b.rotation.y = rot;
        b.position.y = y;
        const cover = mat(c), door = open && i === 0, t = 0.7;
        b.add(shell([[0, 1], [t, 1]], cover, { r: 1.2, door }));
        b.add(shell([[h - t, 1], [h, 1]], cover, { r: 1.2 }));
        b.add(cap(h, 1, cover, { r: 1.2 }));
        b.add(shell([[t, 1], [h - t, 1]], pages, { hw: HW - 1, hd: HD - 1, r: 0.8, door }));
        b.add(box(1.4, h, HD * 2, cover, -HW + 0.7, h / 2, 0));
        for (const k of [0.3, 0.7]) b.add(box(1.6, 0.8, HD * 2 - 3, gold, -HW + 0.7, h * k, 0));
        for (let ly = t + 0.9; ly < h - t - 0.4; ly += 0.9) {
          b.add(box(0.1, 0.12, (HD - 1) * 2 - 0.4, lines, HW - 0.95, ly, 0));
          if (i > 0) b.add(box((HW - 1) * 2 - 2, 0.12, 0.1, lines, 0.6, ly, HD - 0.95));
        }
        S.add(b);
        y += h;
      });
      // the lightning bolt: it flickers, and blazes at night
      const boltMat = ownMat(0xffd23f, { emissive: 0xffc21a, emissiveIntensity: 0.9 });
      const bolt = extrude([[-2.5, 11], [4.5, 11], [0.8, 2.5], [5.5, 2.5], [-4.5, -12], [-0.8, -1.5], [-5.5, -1.5]], 2.2, boltMat);
      bolt.scale.setScalar(1.3);
      bolt.position.set(4, y + 6, -1.1);
      bolt.rotation.z = 0.15;
      bolt.castShadow = true;
      A.add(bolt);
      if (open) doorFrame(S, HD, gold); else doorPanel(S, HD, 0xe5483c);
      return {
        boardZ: HD + 0.6,
        update: (t, night) => {
          const flick = Math.sin(t * 9) > 0.75 || Math.sin(t * 23) > 0.94 ? 1.7 : 1;
          boltMat.emissiveIntensity = (0.8 + night * 1.4) * flick;
        },
      };
    },
  },

  // 🏦 PostgreSQL: a stone bank with columns and a round vault door
  vault: {
    accent: 0xf2c14e,
    build({ S, open }) {
      const stone = mat(0xeee8dc), stoneDark = mat(0xd4cab6), gold = mat(0xf2c14e);
      const steel = mat(0xb9c3cf, { metalness: 0.7, roughness: 0.35 }), steelDark = mat(0x7d8896, { metalness: 0.7, roughness: 0.4 });
      S.add(shell([[0, 1.012], [1.4, 1.012]], stoneDark, { r: 1.5, door: open }));
      S.add(shell([[0, 1], [20, 1]], stone, { r: 1.5, door: open }));
      S.add(shell([[20, 1.03], [21.4, 1.03]], stoneDark, { r: 1.5 }));
      S.add(cap(21.4, 1.03, stoneDark, { r: 1.5 }));
      // columns, the beam they hold and the pediment
      for (const x of [-26, -20, -14, 14, 20, 26]) {
        S.add(cylinder(1.3, 17.4, stone, x, 10.1, HD + 1.9, 18));
        S.add(box(3.2, 0.8, 3.2, stoneDark, x, 1.8, HD + 1.9));
        S.add(box(3.2, 0.8, 3.2, stoneDark, x, 18.7, HD + 1.9));
      }
      S.add(box(HW * 2 - 2, 1.6, 4.2, stone, 0, 19.9, HD + 1.6));
      const ped = extrude([[-HW + 1, 0], [HW - 1, 0], [0, 8]], 5, stone);
      ped.position.set(0, 20.7, HD - 1.3);
      S.add(ped);
      S.add(disc(2.4, 0.4, gold, 0, 25.4, HD + 3.8, 28));
      // the round vault door: shut over the doorway, or swung open
      const vd = new THREE.Group();
      vd.add(disc(7.4, 1.4, steel, 0, 0, 0, 48));
      vd.add(new THREE.Mesh(new THREE.TorusGeometry(7.4, 0.5, 10, 48), steelDark));
      vd.add(disc(1.6, 1, steelDark, 0, 0, 0.9, 20));
      for (const a of [0, Math.PI / 3, Math.PI * 2 / 3]) { const spoke = box(9, 0.5, 0.5, gold, 0, 0, 1.4); spoke.rotation.z = a; vd.add(spoke); }
      vd.add(new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.35, 8, 32), gold).translateZ(1.4));
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; vd.add(disc(0.45, 0.5, steelDark, Math.cos(a) * 6.3, Math.sin(a) * 6.3, 0.8, 10)); }
      if (!open) vd.position.set(0, 7.6, HD + 0.75);
      else { const th = 1.75; vd.position.set(7.6 - 7.6 * Math.cos(th), 7.6, HD + 0.75 + 7.6 * Math.sin(th)); vd.rotation.y = th; }
      S.add(vd);
      // lanterns beside the door
      for (const s of [-1, 1]) { S.add(box(0.5, 0.5, 1, stoneDark, s * 10, 8.4, HD + 0.4)); S.add(box(0.9, 1.4, 0.9, MATS.glow(0xffe08a, 1), s * 10, 9.2, HD + 0.9)); }
      return {
        boardY: 19.9, boardZ: HD + 4.12,
        colliders: [[-28, HD - 0.2, -12, HD + 3.8], [12, HD - 0.2, 28, HD + 3.8]],
      };
    },
  },

  // 📦 S3: a giant bucket full of files and boxes
  bucket: {
    accent: 0xff9a2e,
    build({ S, open }) {
      const orange = mat(0xff9a2e), rib = mat(0xe67d14), inside = mat(0x9a5a14), grey = mat(0x8f9aa8, { metalness: 0.6, roughness: 0.4 });
      const sOf = (y) => (y <= DOOR ? 1 : 1 + 0.12 * (y - DOOR) / (26 - DOOR));
      S.add(shell([[0, 1], [DOOR, 1], [26, 1.12]], orange, { door: open }));
      for (const y of [1, 14, 20.5]) S.add(shell([[y, sOf(y) + 0.018], [y + 1.1, sOf(y + 1.1) + 0.018]], rib, { door: open }));
      S.add(shell([[25.2, 1.125], [26, 1.145], [26.8, 1.13]], rib));
      S.add(cap(25.6, 1.11, inside));
      // files and boxes piled up inside
      const rnd = seeded(11), colours = [0xffffff, 0x3d8bff, 0x2fb36d, 0xffd23f, 0xff4d6d, 0x9b5de5];
      for (let i = 0; i < 46; i++) {
        const size = 2 + rnd() * 3.5, a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.85;
        const b = box(size, size * 0.8, size, mat(colours[i % colours.length]), Math.cos(a) * rr * HW * 1.05, 25.6 + (1 - rr * rr) * 6 + size * 0.4, Math.sin(a) * rr * HD * 1.05);
        b.rotation.y = rnd() * Math.PI;
        S.add(b);
      }
      // the handle, tilted back
      const handle = new THREE.Mesh(new THREE.TorusGeometry(HW * 1.15, 0.7, 10, 64, Math.PI), grey);
      handle.position.y = 26;
      handle.rotation.x = -0.45;
      S.add(handle);
      for (const s of [-1, 1]) { const lug = cylinder(2.2, 1.2, grey, s * HW * 1.15, 26, 0, 20); lug.rotation.z = Math.PI / 2; S.add(lug); }
      if (open) doorFrame(S, HD, grey); else doorPanel(S, HD, 0xe67d14);
      return { boardZ: HD * sOf(14.6) + 0.5 };
    },
  },

  // 🚢 Docker: a tower of shipping containers
  containers: {
    accent: 0x2f7de1,
    build({ S, open }) {
      const cols = [0xe9473b, 0x2f7de1, 0x2fb36d, 0xffb020, 0x8e5bd6, 0x15a2b8];
      const W = 12.6, Hc = 9.4, L = HD * 2;
      // when open, the two bottom layers are a full block (the hall is inside them), so x 26 gets a second container
      const layout = [[-26, 0], [-13, 0], [0, 0], [13, 0], [26, 0], [-26, 1], [-13, 1], [0, 1], [13, 1], [-13, 2], [0, 2]];
      if (open) layout.splice(9, 0, [26, 1]);
      layout.forEach(([x, layer], i) => {
        const c = cols[(i * 7 + layer) % cols.length], m = mat(c), dark = mat(new THREE.Color(c).multiplyScalar(0.78).getHex());
        const y0 = layer * Hc;
        if (open && layer < 2) {
          // only the outer skin: the hall is inside these containers, so solid boxes would wall the district into corridors
          const outer = Math.abs(x) === 26 ? Math.sign(x) : 0;
          if (layer === 0 && x === 0) {
            // the way in: the doors swung back
            for (const sd of [-1, 1]) {
              const leaf = box(W / 2, Hc - 0.6, 0.3, dark, x + sd * (W / 2 + 0.2), y0 + Hc / 2, L / 2 + W / 4);
              leaf.rotation.y = Math.PI / 2;
              S.add(leaf);
            }
          } else {
            S.add(box(W, Hc, 0.4, m, x, y0 + Hc / 2, L / 2 - 0.2));
            S.add(box(0.15, Hc - 1, 0.2, dark, x, y0 + Hc / 2, L / 2 + 0.1));
            for (const bx of [-0.36, -0.14, 0.14, 0.36]) S.add(box(0.22, Hc - 1.2, 0.35, dark, x + bx * W, y0 + Hc / 2, L / 2 + 0.2));
          }
          S.add(box(W, Hc, 0.4, m, x, y0 + Hc / 2, -L / 2 + 0.2));
          if (outer) {
            S.add(box(0.4, Hc, L, m, x + outer * (W / 2 + 0.1), y0 + Hc / 2, 0)); // just outside the hall's lining
            const ribs = [];
            for (let z = -L / 2 + 1.5; z <= L / 2 - 1.5; z += 2.2) ribs.push([0.25, Hc - 1, 0.6, x + outer * (W / 2 + 0.1), y0 + Hc / 2, z, 0]);
            S.add(new THREE.Mesh(mergeBoxes(ribs), dark));
          }
          // frames along the front and back edges, and a roof where nothing stands on top
          for (const zz of [L / 2, -L / 2]) for (const yy of [y0 + 0.3, y0 + Hc - 0.3]) S.add(box(W + 0.2, 0.6, 0.6, dark, x, yy, zz));
          if (layer === 1) S.add(box(W + 0.2, 0.6, L + 0.2, dark, x, y0 + Hc - 0.3, 0));
          return;
        }
        if (open && layer === 0 && x === 0) {
          // the way in: an open-ended container with its doors swung back
          S.add(box(W, 0.4, L, m, x, y0 + 0.2, 0));
          S.add(box(W, 0.4, L, m, x, y0 + Hc - 0.2, 0));
          for (const s of [-1, 1]) {
            S.add(box(0.4, Hc, L, m, x + s * (W / 2 - 0.2), y0 + Hc / 2, 0));
            const leaf = box(W / 2, Hc - 0.6, 0.3, dark, x + s * (W / 2 + 0.2), y0 + Hc / 2, L / 2 + W / 4);
            leaf.rotation.y = Math.PI / 2;
            S.add(leaf);
          }
          S.add(box(W, Hc, 0.4, m, x, y0 + Hc / 2, -L / 2 + 0.2));
        } else {
          S.add(box(W, Hc, L, m, x, y0 + Hc / 2, 0));
          S.add(box(0.15, Hc - 1, 0.2, dark, x, y0 + Hc / 2, L / 2 + 0.1));
          for (const bx of [-0.36, -0.14, 0.14, 0.36]) S.add(box(0.22, Hc - 1.2, 0.35, dark, x + bx * W, y0 + Hc / 2, L / 2 + 0.2));
        }
        // corrugated sides and a frame top and bottom
        const ribs = [];
        for (let z = -L / 2 + 1.5; z <= L / 2 - 1.5; z += 2.2) for (const s of [-1, 1]) ribs.push([0.25, Hc - 1, 0.6, x + s * (W / 2 + 0.1), y0 + Hc / 2, z, 0]);
        S.add(new THREE.Mesh(mergeBoxes(ribs), dark));
        S.add(box(W + 0.2, 0.6, L + 0.2, dark, x, y0 + 0.3, 0));
        S.add(box(W + 0.2, 0.6, L + 0.2, dark, x, y0 + Hc - 0.3, 0));
      });
      // a harbour light on top, and a life ring
      S.add(cylinder(0.25, 4, mat(0x33415a), 0, 3 * Hc + 2, -10, 8));
      S.add(sph(0.8, MATS.glow(0xff3b3b, 1.5), 0, 3 * Hc + 4.4, -10, 14));
      S.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.45, 10, 24), mat(0xff5a3c)).translateX(26).translateY(5).translateZ(L / 2 + 0.45));
    },
  },

  // 🏗️ Kubernetes: a beehive, with glowing hexagon cells (the pods) and bees flying round
  beehive: {
    accent: 0xffc23a,
    build({ S, A, open }) {
      const honey = mat(0xf7b733), honeyDark = mat(0xdc951c), cellGlow = MATS.glow(0xffe08a, 0.5), cellDark = mat(0xb7741a);
      const H = 32;
      const sOf = (y) => Math.max(0.001, Math.sqrt(Math.max(0, 1 - Math.pow(y / H, 2.6))) * (1 + 0.022 * Math.abs(Math.sin(y * Math.PI / 3.2))));
      S.add(shell(ringsOf(sOf, 0, H, 0.4), honey, { door: open }));
      S.add(sph(2, honeyDark, 0, H - 0.2, 0));
      // honeycomb cells above the door: the lit ones are pods at work
      const cell = new THREE.CylinderGeometry(1.75, 1.75, 0.9, 6);
      const rnd = seeded(5);
      for (let row = 0; row < 4; row++) {
        const y = 16.6 + row * 3;
        const lim = 13 - row * 2.5;
        for (let col = -5; col <= 5; col++) {
          const x = (col + (row % 2) * 0.5) * 3.5;
          if (Math.abs(x) > lim) continue;
          const m = new THREE.Mesh(cell, rnd() > 0.4 ? cellGlow : cellDark);
          m.rotation.x = Math.PI / 2;
          m.position.set(x, y, HD * sOf(y) + 0.1);
          S.add(m);
        }
      }
      // a landing board at the entrance
      S.add(box(DH * 2 + 2, 0.5, 2.5, honeyDark, 0, 0.25, HD + 1));
      // the bees
      const yellow = mat(0xffd23f), black = mat(0x2a2320);
      const wing = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
      const bees = [];
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const body = sph(0.9, yellow, 0, 0, 0, 14);
        body.scale.set(1, 0.85, 1.35);
        g.add(body);
        for (const z of [-0.35, 0.35]) g.add(new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.18, 6, 16), black).translateZ(z));
        const wings = [-1, 1].map((s) => {
          const wgt = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), wing);
          wgt.position.set(s * 0.7, 0.7, 0);
          wgt.rotation.x = -Math.PI / 2;
          g.add(wgt);
          return wgt;
        });
        g.scale.setScalar(1.4);
        A.add(g);
        bees.push({ g, wings, phase: i / 6 * Math.PI * 2, r: 36 + (i % 3) * 3, h: 10 + i * 2.2, speed: 0.35 + (i % 2) * 0.15 });
      }
      if (open) doorFrame(S, HD, honeyDark); else doorPanel(S, HD * 1.025, 0xb7741a);
      return {
        update: (t) => {
          for (const b of bees) {
            const a = t * b.speed + b.phase;
            b.g.position.set(Math.cos(a) * b.r, b.h + Math.sin(t * 2 + b.phase) * 1.2, Math.sin(a) * b.r * 0.85);
            b.g.rotation.y = Math.atan2(-Math.sin(a), 0.85 * Math.cos(a));
            b.wings.forEach((w, j) => { w.rotation.y = (j ? 1 : -1) * (0.2 + Math.sin(t * 40) * 0.5); });
          }
        },
      };
    },
  },

  // 🔭 OpenTelemetry: a lighthouse whose beam sweeps the world at night
  lighthouse: {
    accent: 0xe8463c,
    build({ S, A, open }) {
      const white = mat(0xf7f5ef), red = mat(0xe8463c), roof = mat(0xd9534a), dark = mat(0x33415a);
      const win = MATS.glow(0xffd98a, 0.35), lantern = MATS.glow(0xfff1a8, 1.3);
      S.add(shell([[0, 1], [15, 1]], white, { r: 3, door: open }));
      S.add(shell([[15, 1.05], [21, 0.5]], roof, { r: 3 }));
      S.add(cap(21, 0.5, roof, { r: 3 }));
      S.add(cap(15, 1.05, white, { r: 3, down: true }));
      for (const x of [-22, -15, 15, 22]) { S.add(box(3.8, 4.2, 0.2, dark, x, 6, HD + 0.05)); S.add(box(3.2, 3.6, 0.3, win, x, 6, HD + 0.12)); }
      for (const z of [-15, 0, 15]) for (const s of [-1, 1]) S.add(box(0.3, 3.6, 3.2, win, s * (HW + 0.1), 6, z));
      // the striped tower at the back
      const tz = -8, TH = 46, bands = 7;
      for (let i = 0; i < bands; i++) {
        const y0 = i * TH / bands, y1 = (i + 1) * TH / bands;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(9 - 3.2 * y1 / TH, 9 - 3.2 * y0 / TH, y1 - y0, 32), i % 2 ? red : white);
        m.position.set(0, (y0 + y1) / 2, tz);
        S.add(m);
      }
      S.add(cylinder(7.6, 1, dark, 0, TH + 0.5, tz, 32));
      const rail = new THREE.Mesh(new THREE.TorusGeometry(7.3, 0.15, 6, 40), dark);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(0, TH + 2.2, tz);
      S.add(rail);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; S.add(box(0.2, 1.7, 0.2, dark, Math.cos(a) * 7.3, TH + 1.4, tz + Math.sin(a) * 7.3)); }
      S.add(cylinder(4.4, 5, lantern, 0, TH + 3.5, tz, 24));
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; S.add(box(0.3, 5, 0.3, dark, Math.cos(a) * 4.5, TH + 3.5, tz + Math.sin(a) * 4.5)); }
      S.add(new THREE.Mesh(new THREE.ConeGeometry(5.4, 4, 24), red).translateY(TH + 8).translateZ(tz));
      S.add(sph(0.8, dark, 0, TH + 10.4, tz));
      // two beams of light, back to back
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const beamGeo = new THREE.ConeGeometry(7, 90, 24, 1, true);
      beamGeo.translate(0, -45, 0);
      beamGeo.rotateZ(Math.PI / 2);
      const beams = new THREE.Group();
      beams.position.set(0, TH + 3.5, tz);
      for (const a of [0, Math.PI]) { const b = new THREE.Mesh(beamGeo, beamMat); b.rotation.y = a; noAO.add(b); beams.add(b); }
      A.add(beams);
      if (open) doorFrame(S, HD, dark); else doorPanel(S, HD, 0x2f6fd6);
      return {
        update: (t, night) => {
          beams.rotation.y = t * 0.6;
          beamMat.opacity = 0.03 + night * 0.2;
        },
      };
    },
  },

  // 🤖 MCP: a giant friendly robot sitting down, with a door in its chest
  robot: {
    accent: 0x4fd1d9,
    build({ S, A, open }) {
      const teal = mat(0x4fc3cf), grey = mat(0xcfd8e3), dark = mat(0x34425c), eyeMat = MATS.glow(0x7ff6ff, 1.1);
      S.add(shell([[0, 1], [22, 1]], teal, { r: 5, door: open }));
      S.add(cap(22, 1, teal, { r: 5 }));
      S.add(shell([[0, 1.015], [1.2, 1.015]], dark, { r: 5, door: open }));
      // the chest panel: buttons and a slider
      S.add(box(24, 5.6, 0.4, grey, 0, 17.6, HD + 0.2));
      [[-8, 0xff4d6d], [-4.5, 0xffd23f], [-1, 0x3fe08a]].forEach(([x, c]) => S.add(disc(1.1, 0.6, MATS.glow(c, 0.8), x, 17.6, HD + 0.6, 20)));
      S.add(box(8, 0.6, 0.3, dark, 6.5, 17.6, HD + 0.45));
      S.add(box(1.2, 1.8, 0.6, mat(0xff9a2e), 5, 17.6, HD + 0.6));
      // neck and head
      S.add(cylinder(4, 2.4, grey, 0, 23.2, 0));
      S.add(shell([[24.4, 1], [38, 1]], teal, { hw: 13, hd: 9.5, r: 3 }));
      S.add(cap(38, 1, teal, { hw: 13, hd: 9.5, r: 3 }));
      S.add(cap(24.4, 1, teal, { hw: 13, hd: 9.5, r: 3, down: true }));
      const eyes = [-1, 1].map((s) => {
        S.add(disc(3.4, 0.6, dark, s * 6, 32, 9.75));
        const e = disc(2.4, 0.5, eyeMat, s * 6, 32, 10.1);
        A.add(e);
        return e;
      });
      for (let i = -1; i <= 1; i++) S.add(box(9, 0.5, 0.3, dark, 0, 27.6 + i * 1.2, 9.6));
      for (const s of [-1, 1]) { const ear = cylinder(2.6, 2, grey, s * 13.9, 31, 0, 20); ear.rotation.z = Math.PI / 2; S.add(ear); }
      S.add(cylinder(0.3, 5, dark, 0, 40.5, 0, 8));
      const antennaMat = ownMat(0xff4d6d, { emissive: 0xff4d6d, emissiveIntensity: 1 });
      A.add(sph(1.1, antennaMat, 0, 43.6, 0, 16));
      // arms resting on the ground, and wheels at the back
      for (const s of [-1, 1]) {
        S.add(sph(3.8, grey, s * 34.5, 18, 0));
        S.add(box(5, 11, 5, teal, s * 35.5, 11.5, 0.5));
        S.add(sph(3, grey, s * 35.5, 5.5, 1));
        S.add(box(5, 4.6, 12, teal, s * 35.5, 3.2, 7));
        for (const f of [-1.6, 1.6]) S.add(box(1.4, 2.2, 3, grey, s * 35.5 + f, 2, 14.2));
        const wheel = cylinder(4.5, 3.4, dark, s * (HW + 1.7), 4.5, -18, 24);
        wheel.rotation.z = Math.PI / 2;
        S.add(wheel);
      }
      if (open) doorFrame(S, HD, grey); else doorPanel(S, HD, 0x34425c);
      return {
        colliders: [[-38.5, -22.5, -32.5, 15.5], [32.5, -22.5, 38.5, 15.5]],
        update: (t, night) => {
          antennaMat.emissiveIntensity = (Math.sin(t * 4) > 0.3 ? 2.2 : 0.4) * (1 + night);
          const blink = t % 4.5 < 0.15 ? 0.1 : 1;
          for (const e of eyes) e.scale.z = blink;
        },
      };
    },
  },

  // ✍️ Word Factory: a giant typewriter, typing a sentence one word at a time on its sheet of paper
  typewriter: {
    accent: 0x9b8cff,
    inside: { h: 14.5 },
    build({ S, A, open }) {
      const purple = mat(0x8f7cf2), dark = mat(0x34304f), cream = mat(0xfff3dc), chrome = mat(0xdfe6ee), black = mat(0x2b2b35);
      S.add(shell([[0, 1.015], [1.2, 1.015]], dark, { r: 3, door: open }));
      S.add(shell([[0, 1], [15, 1]], purple, { r: 3, door: open }));
      S.add(cap(15, 1, purple, { r: 3 }));
      // the sloping keyboard and the body behind it (a side profile, run along x)
      const KW = HW - 3, top = 22, kz = HD - 9;
      const body = extrude([[-HD, 15], [-kz, top], [HD - 3, top], [HD - 3, 15]], KW * 2, purple);
      body.rotation.y = Math.PI / 2;
      body.position.x = -KW;
      S.add(body);
      // rows of round cream keys on the slope, and a long space bar
      const tilt = Math.atan2(top - 15, HD - kz);
      for (let row = 0; row < 3; row++) {
        const f = (row + 0.7) / 3.6, z = HD - (HD - kz) * f, y = 15 + (top - 15) * f;
        const n = 10 - row, step = 4.6;
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * step + (row % 2) * 0.8;
          const stem = cylinder(1.05, 0.9, black, x, y + 0.55, z, 16);
          stem.rotation.x = tilt;
          S.add(stem);
          const key = cylinder(1.55, 0.5, cream, x, y + 1.1, z, 20);
          key.rotation.x = tilt;
          S.add(key);
        }
      }
      const space = box(22, 0.7, 1.6, cream, 0, 15.9, HD - 0.9);
      space.rotation.x = tilt;
      S.add(space);
      // the roller (platen) with its knobs, and the carriage lever
      const rz = HD - 13, ry = top + 3;
      const roller = cylinder(3, KW * 2 - 6, black, 0, ry, rz, 28);
      roller.rotation.z = Math.PI / 2;
      S.add(roller);
      for (const s of [-1, 1]) {
        const knob = cylinder(2.2, 2.4, dark, s * (KW - 1.6), ry, rz, 24);
        knob.rotation.z = Math.PI / 2;
        S.add(knob);
        S.add(box(3, 3.5, 6, purple, s * (KW - 4.2), top + 1.5, rz));
      }
      S.add(rod(V(-KW + 1, ry + 1.5, rz + 2), V(-KW - 4, ry + 4, rz + 6), 0.45, chrome));
      S.add(sph(1, chrome, -KW - 4, ry + 4, rz + 6, 14));
      // the paper: a canvas that types a sentence, a letter at a time
      const canvas = document.createElement('canvas');
      canvas.width = 1024; canvas.height = 560;
      const g = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(30, 16.4), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      paper.position.set(0, ry + 8.6, rz - 1.4);
      paper.rotation.x = -0.12;
      A.add(paper);
      const lines = ['the cat sat on the mat .', 'once upon a time there', 'was a dragon .', 'i like to read books .'];
      const text = lines.join('\n');
      let shown = -1;
      const draw = (n) => {
        g.fillStyle = '#fffdf6';
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.fillStyle = '#2b2b35';
        g.font = '600 64px "Courier New", monospace';
        g.textBaseline = 'top';
        text.slice(0, n).split('\n').forEach((l, i) => g.fillText(l, 60, 50 + i * 115));
        const cur = text.slice(0, n).split('\n');
        if (n < text.length) g.fillRect(60 + g.measureText(cur[cur.length - 1]).width + 6, 50 + (cur.length - 1) * 115, 34, 64);
        tex.needsUpdate = true;
      };
      draw(0);
      if (open) doorFrame(S, HD, chrome); else doorPanel(S, HD, 0x6a5bd0);
      return {
        update: (t) => {
          // a word at a time: the count jumps from space to space, then rests on the full page
          const cycle = text.length + 24;
          const n = Math.min(text.length, Math.floor(t * 9) % cycle);
          let cut = n;
          while (cut < text.length && cut > 0 && !/[\s.]/.test(text[cut])) cut--;
          if (cut !== shown) { shown = cut; draw(cut); }
        },
      };
    },
  },

  // 🏋️ Learning Gym: a giant kettlebell, round body and a big handle on top (a model training, getting stronger)
  kettlebell: {
    accent: 0x5ff0dc,
    inside: { h: 14 },
    build({ S, open }) {
      const teal = mat(0x2bb3a3), dark = mat(0x3a4256), chrome = mat(0xdfe6ee);
      const dome = (y) => Math.sqrt(Math.max(0.05, 1 - ((y - 12) / 16) ** 2));
      S.add(shell([[0, 1.015], [1.2, 1.015]], dark, { door: open }));
      S.add(shell([[0, 1], [12, 1], ...ringsOf(dome, 12.5, 26, 0.75)], teal, { door: open }));
      S.add(cap(26, dome(26), teal));
      // the handle: a thick arch over the top, its ends sunk into the body
      const handle = new THREE.Mesh(new THREE.TorusGeometry(12.5, 2.8, 16, 48, Math.PI), dark);
      handle.position.set(0, 24, -1);
      S.add(handle);
      for (const s of [-1, 1]) S.add(cylinder(3.6, 1.6, dark, s * 12.5, 24.6, -1, 24));
      // a band round the middle, like the rim of a weight
      S.add(shell([[12.6, dome(12.6) * 1.012], [13.6, dome(13.6) * 1.012]], dark));
      if (open) doorFrame(S, HD, chrome); else doorPanel(S, HD, 0x2b8f84);
    },
  },
  // 🧭 Meaning Map: a giant compass, a low round brass case with a glass dome and a needle that slowly swings
  compass: {
    accent: 0x5fd3ff,
    inside: { h: 14 },
    build({ S, A, open }) {
      const brass = mat(0xd9a441), brassDark = mat(0x9c6b22), face = mat(0xfff6df), dark = mat(0x2f3a52);
      const red = ownMat(0xe8463c), white = mat(0xf4f6fa);
      // the case: straight brass walls with a darker band at the foot and a rim on top
      S.add(shell([[0, 1.015], [1.2, 1.015]], brassDark, { door: open }));
      S.add(shell([[0, 1], [14, 1]], brass, { door: open }));
      S.add(shell([[14, 1.02], [15.2, 1.02]], brassDark));
      S.add(cap(15.2, 1.02, brassDark));
      // ribs round the case, like the milled edge of a compass (the front round the door and the board is left clear)
      const R = 8, ix = HW - R, iz = HD - R;
      const along = [];
      for (let x = -ix; x <= ix; x += 2.6) { along.push([x, -HD, Math.PI]); if (Math.abs(x) > 11.5) along.push([x, HD, 0]); }
      for (let z = -iz; z <= iz; z += 2.6) { along.push([HW, z, Math.PI / 2]); along.push([-HW, z, -Math.PI / 2]); }
      for (const [cx, cz, a0] of [[ix, iz, 0], [-ix, iz, -Math.PI / 2], [-ix, -iz, Math.PI], [ix, -iz, Math.PI / 2]]) {
        for (let k = 1; k < 5; k++) { const a = a0 + k * Math.PI / 10; along.push([cx + R * Math.sin(a), cz + R * Math.cos(a), a]); }
      }
      for (const [x, z, a] of along) {
        const rib = box(0.7, 11.6, 0.5, brassDark, x * 1.006, 7.4, z * 1.006);
        rib.rotation.y = a;
        S.add(rib);
      }
      // the dial face under the glass: a cream disc with ticks round the edge and a star of points
      S.add(cap(15.25, 0.96, face));
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2, big = i % 8 === 0, r = big ? 25 : 26;
        const t = box(big ? 1.1 : 0.45, 0.12, big ? 3 : 1.4, dark, Math.sin(a) * r * 0.92, 15.32, Math.cos(a) * r * 0.78);
        t.rotation.y = a;
        S.add(t);
      }
      for (let i = 0; i < 4; i++) {
        const pt = new THREE.Mesh(new THREE.ConeGeometry(2.2, 17, 4), i === 2 ? red : dark);
        pt.rotation.x = -Math.PI / 2;
        const g = new THREE.Group();
        pt.position.z = -8.5;
        pt.scale.set(1, 1, 0.12);
        g.add(pt);
        g.position.y = 15.35;
        g.rotation.y = i * Math.PI / 2;
        S.add(g);
      }
      // the glass dome (it casts no shadow, so the face stays bright)
      const dome = (y) => Math.sqrt(Math.max(0.02, 1 - ((y - 15.2) / 16) ** 2));
      const glass = shell(ringsOf(dome, 15.2, 31, 0.6), MATS.glass());
      glass.castShadow = false;
      A.add(glass);
      A.add(cap(31, dome(31), glass.material));
      // the loop on top at the back, as on a pocket compass
      const loop = new THREE.Mesh(new THREE.TorusGeometry(4.2, 1.1, 12, 32), brassDark);
      loop.position.set(0, 17.5, -HD - 2.4);
      S.add(loop);
      S.add(cylinder(2.2, 3, brassDark, 0, 14.6, -HD - 0.6, 20));
      // the needle: a fat red-and-white diamond on a brass pin, high under the dome (high enough to show over the rim from the street); it swings slowly in update()
      const needle = new THREE.Group();
      needle.position.y = 24.5;
      for (const [s, m] of [[-1, red], [1, white]]) {
        const half = new THREE.Mesh(new THREE.ConeGeometry(3.6, 21, 4), m);
        half.rotation.x = s * Math.PI / 2;
        half.position.z = s * 10.5;
        half.scale.set(1, 1, 0.7);
        half.castShadow = true;
        needle.add(half);
      }
      needle.add(sph(2.2, brass, 0, 0.6, 0, 18));
      A.add(needle);
      S.add(cylinder(0.8, 9.2, brassDark, 0, 19.8, 0, 12));
      if (open) doorFrame(S, HD, brassDark); else doorPanel(S, HD, 0xb07a2a);
      return {
        update: (t) => {
          // it hunts for its direction: a slow swing round east-west (so it shows from the street) with a small wobble
          needle.rotation.y = Math.PI / 2 + Math.sin(t * 0.35) * 0.7 + Math.sin(t * 1.7) * 0.06;
        },
      };
    },
  },
  // 🗂️ Memory Desk: a giant pad of yellow sticky notes, its top sheet peeling up at the corner, with a pencil leaning on it
  notepad: {
    accent: 0xffd84d,
    inside: { h: 14 },
    build({ S, A, open }) {
      const yellow = mat(0xffd84d), pale = mat(0xffe680), edge = mat(0xe8b923), dark = mat(0x5a4a1a), blue = mat(0x8fbaff);
      const red = mat(0xff6b6b), orange = mat(0xff9f1c), pink = mat(0xff8fab), wood = mat(0xf2c38b), lead = mat(0x2b2b35), chrome = mat(0xdfe6ee);
      const TOP = 15;
      S.add(shell([[0, 1.015], [1.2, 1.015]], dark, { r: 3, door: open }));
      S.add(shell([[0, 1], [TOP, 1]], yellow, { r: 3, door: open }));
      // the edges of the stacked sheets: thin darker lines round the sides
      for (let y = 2.4; y < TOP - 0.6; y += 1.6) S.add(shell([[y, 1.004], [y + 0.2, 1.004]], edge, { r: 3, door: open && y < DOOR }));
      S.add(cap(TOP, 1, pale, { r: 3 }));
      // the sticky strip along the back, a red margin and ruled lines on the top sheet
      S.add(box(HW * 2 - 2, 0.3, 6, edge, 0, TOP + 0.15, -HD + 4));
      S.add(box(0.5, 0.08, HD * 2 - 12, red, -HW + 8, TOP + 0.06, 1));
      for (let z = -HD + 11; z < HD - 6; z += 4.5) S.add(box(HW * 2 - 8, 0.06, 0.35, blue, -2, TOP + 0.04, z));
      // a big pencil leaning on the front edge, right of the door: lead and wooden tip on the ground, eraser above the top
      const tip = V(HW - 7, 0.15, HD + 8.2), up = V(0, TOP + 0.3, 0.8 - 8.2).normalize();
      const at = (d) => tip.clone().addScaledVector(up, d);
      const cone = (from, len, r, m) => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r, 0.03, len, 12), m);
        c.position.copy(at(from + len / 2));
        c.quaternion.setFromUnitVectors(V(0, 1, 0), up);
        S.add(c);
      };
      cone(0, 1, 0.3, lead);
      cone(0.7, 4, 1.15, wood);
      S.add(rod(at(4.6), at(18.5), 1.15, orange, 6));
      S.add(rod(at(18.5), at(20.3), 1.25, chrome, 14));
      S.add(rod(at(20.3), at(23), 1.2, pink, 14));
      // the top sheet's front-right corner, peeling up (a flap hinged on a diagonal; it lifts a little in the breeze)
      const L = 15;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([-L / Math.SQRT2, 0, 0, L / Math.SQRT2, 0, 0, 0, 0, L / Math.SQRT2], 3));
      geo.computeVertexNormals();
      const flap = new THREE.Mesh(geo, mat(0xfff3a6, { side: THREE.DoubleSide }));
      const hinge = new THREE.Group();
      hinge.position.set(HW - 1.5 - L / 2, TOP + 0.08, HD - 1.5 - L / 2);
      hinge.rotation.set(-0.9, Math.PI / 4, 0, 'YXZ');
      hinge.add(flap);
      A.add(hinge);
      // the bright sheet underneath the lifted flap
      const under = new THREE.Mesh(geo, mat(0xffd84d, { side: THREE.DoubleSide }));
      under.position.copy(hinge.position).setY(TOP + 0.03);
      under.rotation.set(0, Math.PI / 4, 0);
      S.add(under);
      if (open) doorFrame(S, HD, chrome); else doorPanel(S, HD, 0xd9a400);
      return {
        colliders: [[HW - 8.4, HD + 4, HW - 5.6, HD + 9]],
        update: (t) => { hinge.rotation.x = -0.9 - Math.sin(t * 1.2) * 0.08; },
      };
    },
  },
  // 📚 Lookup Library: a giant card-catalogue cabinet, its front and sides covered in small drawers with brass
  // handles and label slots, a stepped cornice on top and an index card sticking up out of it. The door is a gap in
  // the drawers. A few drawers slide in and out; at night the label slots glow softly.
  catalogue: {
    accent: 0xe0b04a,
    build({ S, A, open }) {
      const wood = mat(0xb9824f), dark = mat(0x7a4f2c), brass = mat(0xe0b04a), ink = mat(0x8a6a4a);
      const fronts = [mat(0xd79b62), mat(0xcd8f56), mat(0xe2ab70)];
      const labelMat = ownMat(0xfff3dc, { emissive: 0xffd58a, emissiveIntensity: 0 });
      const H = 20;
      // the body: a plinth, the cabinet (square corners, so the hall's lining stays inside), a stepped cornice
      S.add(shell([[0, 1.02], [1.4, 1.02]], dark, { r: 1.5, door: open }));
      S.add(shell([[0, 1], [H, 1]], wood, { r: 1.5, door: open }));
      S.add(shell([[H, 1.02], [H + 0.8, 1.02]], dark, { r: 1.5 }));
      S.add(shell([[H + 0.8, 1.045], [H + 1.8, 1.045]], wood, { r: 1.5 }));
      S.add(cap(H + 1.8, 1.045, wood, { r: 1.5 }));
      // the drawers: a grid of cells on the front and both sides
      const cw = 3.3, ch = 2.3, y0 = 1.6, ny = 7;
      const nx = 18, nz = 15;
      const moving = new Set(['f-14-5', 'f-3-1', 's1-9-4']);
      const drawerAt = (key, i, j) => {
        const k = (i * 7 + j * 3) % 3;
        return { panel: fronts[k], moving: moving.has(key) };
      };
      const slides = [];
      // front (z = HD): skip the door gap and the marquee board (17 × 5, centred about 11.7 up)
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const cx = (i - (nx - 1) / 2) * cw, cy = y0 + (j + 0.5) * ch;
          if (Math.abs(cx) - cw / 2 < DH + 0.2 && cy - ch / 2 < DOOR + 0.2) continue;
          if (Math.abs(cx) - cw / 2 < 8.9 && cy + ch / 2 > 8.9 && cy - ch / 2 < 14.6) continue;
          const d = drawerAt(`f-${i}-${j}`, i, j);
          const g = d.moving ? new THREE.Group() : S;
          const z = d.moving ? 0 : HD;
          if (d.moving) {
            g.position.set(0, 0, HD);
            g.add(box(cw - 0.5, ch - 0.5, 2, dark, cx, cy, -1));
            slides.push({ g, axis: 'z', base: HD, phase: slides.length * 2.1 });
            A.add(g);
          }
          g.add(box(cw - 0.3, ch - 0.3, 0.3, d.panel, cx, cy, z + 0.15));
          g.add(box(1.1, 0.45, 0.06, labelMat, cx, cy + 0.38, z + 0.33));
          g.add(box(0.9, 0.14, 0.14, brass, cx, cy - 0.42, z + 0.36));
        }
      }
      // sides (x = ±HW)
      for (const s of [-1, 1]) {
        for (let i = 0; i < nz; i++) {
          for (let j = 0; j < ny; j++) {
            const cz = (i - (nz - 1) / 2) * cw, cy = y0 + (j + 0.5) * ch;
            const d = drawerAt(`s${s}-${i}-${j}`, i + (s > 0 ? 1 : 0), j);
            const g = d.moving ? new THREE.Group() : S;
            const x = d.moving ? 0 : s * HW;
            if (d.moving) {
              g.position.set(s * HW, 0, 0);
              g.add(box(2, ch - 0.5, cw - 0.5, dark, -s, cy, cz));
              slides.push({ g, axis: 'x', base: s * HW, sign: s, phase: slides.length * 2.1 });
              A.add(g);
            }
            g.add(box(0.3, ch - 0.3, cw - 0.3, d.panel, x + s * 0.15, cy, cz));
            g.add(box(0.06, 0.45, 1.1, labelMat, x + s * 0.33, cy + 0.38, cz));
            g.add(box(0.14, 0.14, 0.9, brass, x + s * 0.36, cy - 0.42, cz));
          }
        }
      }
      // a giant index card standing up out of the top, with a tab and ruled lines
      const card = new THREE.Group();
      card.add(box(16, 7, 0.4, labelMat, 0, 3.5, 0));
      card.add(box(4, 1.4, 0.4, labelMat, -4, 7.7, 0));
      card.add(box(14, 0.18, 0.1, mat(0xe5484d), 0, 5.6, 0.25));
      for (const y of [4.3, 3.1, 1.9]) card.add(box(13, 0.12, 0.1, ink, 0, y, 0.25));
      card.position.set(0, H + 1.8, -4);
      card.rotation.x = -0.08;
      S.add(card);
      S.add(box(18, 0.6, 1.4, dark, 0, H + 2.1, -4));
      if (open) doorFrame(S, HD, brass); else doorPanel(S, HD, 0xb9824f);
      return {
        boardZ: HD + 0.6,
        update: (t, night) => {
          labelMat.emissiveIntensity = night * 0.55;
          for (const sl of slides) {
            const out = Math.max(0, Math.sin(t * 0.5 + sl.phase)) * 1.4;
            if (sl.axis === 'z') sl.g.position.z = sl.base + out;
            else sl.g.position.x = sl.base + sl.sign * out;
          }
        },
      };
    },
  },
  // 🛠️ Agent Workshop: a giant red toolbox with a carry handle, latches, and a hammer and a spanner sticking out (an
  // agent picking tools to get a job done)
  toolbox: {
    accent: 0xffb347,
    inside: { h: 13.5 },
    build({ S, open }) {
      const red = mat(0xe0453a), dark = mat(0x9c2c25), black = mat(0x2b2b35), chrome = mat(0xdfe6ee), wood = mat(0xc98a4b);
      S.add(shell([[0, 1.015], [1.2, 1.015]], black, { r: 3, door: open }));
      S.add(shell([[0, 1], [14, 1]], red, { r: 3, door: open }));
      // a black band round the body, above the door
      S.add(shell([[9.6, 1.008], [10.3, 1.008]], black, { r: 3 }));
      // the lid: a darker rim that sticks out a little, then a top that slopes in
      S.add(shell([[14, 1.025], [16.5, 1.025]], dark, { r: 3 }));
      S.add(shell([[16.5, 1.025], [17.3, 0.99], [18, 0.97]], red, { r: 3 }));
      S.add(cap(18, 0.97, red, { r: 3 }));
      // latches across the join of body and lid, and grips on the sides
      for (const s of [-1, 1]) {
        S.add(box(2.6, 3.4, 0.7, chrome, s * 18, 14.6, HD + 0.35));
        S.add(box(1.2, 1.0, 0.5, black, s * 18, 13.6, HD + 0.8));
        S.add(rod(V(s * (HW + 0.2), 11, -6), V(s * (HW + 0.2), 11, 6), 0.6, chrome));
        for (const z of [-6, 6]) S.add(box(1.2, 1.2, 1.2, chrome, s * (HW + 0.1), 11, z));
      }
      // the big carry handle on top
      for (const s of [-1, 1]) S.add(cylinder(1.5, 11.5, black, s * 12, 23.5, 0, 16));
      const bar = cylinder(1.3, 26, chrome, 0, 29, 0, 16);
      bar.rotation.z = Math.PI / 2;
      S.add(bar);
      const grip = cylinder(2.3, 15, black, 0, 29, 0, 20);
      grip.rotation.z = Math.PI / 2;
      S.add(grip);
      // a hammer sticking out of the lid on the left
      const ht = V(-21, 37, 3), hp = V(19, 8, 0).normalize();
      S.add(rod(V(-13, 17, 5), ht, 1.2, wood, 12));
      S.add(rod(ht.clone().addScaledVector(hp, -5), ht.clone().addScaledVector(hp, 3.4), 2.3, chrome, 16));
      S.add(sph(2.3, chrome, ...ht.clone().addScaledVector(hp, 3.4).toArray(), 16));
      // and a spanner on the right
      const st = V(20, 35, 3), su = V(7, 18, -2).normalize();
      S.add(rod(V(13, 17, 5), st, 1.0, chrome, 12));
      const jaw = new THREE.Mesh(new THREE.TorusGeometry(3.0, 1.1, 12, 32, Math.PI * 1.5), chrome);
      jaw.position.copy(st.clone().addScaledVector(su, 3.1));
      jaw.rotation.z = Math.atan2(18, 7) + Math.PI / 4;
      S.add(jaw);
      if (open) doorFrame(S, HD, chrome); else doorPanel(S, HD, 0xb8322a);
    },
  },
};

export const WRAPPER_KINDS = ['tent', ...Object.keys(KINDS)];

/** Colliders for a wrapper's walls, with a gap for the door when it is open, in the plot's coordinates. */
function wrapColliders(open) {
  const t = 0.25;
  if (!open) return [[-HW - t, -HD - t, HW + t, HD + t]];
  return [
    [-HW - t, -HD - t, HW + t, -HD + t], [-HW - t, -HD, -HW + t, HD], [HW - t, -HD, HW + t, HD],
    [-HW - t, HD - t, -DH, HD + t], [DH, HD - t, HW + t, HD + t],
  ];
}

/**
 * Builds a wrapper over a plot (origin at the plot's centre, door towards +z). `kind` is one of WRAPPER_KINDS.
 * Returns its group, the bulb positions round its board, the board's size for picking, its colliders and, if it has
 * moving parts, update(time, night).
 */
/** What each giant object is made of, for its texture and normal map (see surfaces in textures.js). */
const SURFACE = {
  postbox: 'paint', gatehouse: 'stone', passport: 'cloth', envelope: 'paper', hourglass: 'wood', telephone: 'paint',
  books: 'cloth', vault: 'stone', bucket: 'paint', containers: 'ribbed', beehive: 'wood', lighthouse: 'paint', robot: 'paint',
  typewriter: 'paint', kettlebell: 'paint', compass: 'paint', notepad: 'paper', catalogue: 'wood', toolbox: 'paint',
};

export function buildWrapper(kind, { title, subtitle, open, groundY = 0, color = 0xff4d6d }) {
  if (kind === 'tent' || !KINDS[kind]) {
    const t = buildTent({ color, title, subtitle, open, groundY });
    return { ...t, colliders: tentColliders(open), update: null };
  }
  const spec = KINDS[kind];
  const S = new THREE.Group(), A = new THREE.Group();
  A.userData.keep = true;
  const r = spec.build({ S, A, open }) ?? {};
  const boardY = r.boardY ?? DOOR + BH / 2 + 0.6, boardZ = r.boardZ ?? HD + 0.42;
  S.add(box(BW + 0.5, BH + 0.5, 0.3, mat(0x1b2347), 0, boardY, boardZ - 0.22));
  S.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const lift = new THREE.Group();
  lift.position.y = groundY;
  lift.add(bake(S), A);
  // what casts a shadow from outside; inside, the walls and roof stop doing so (see setInside)
  const casters = [];
  lift.traverse((o) => { if (o.isMesh && o.castShadow) casters.push(o); });
  if (open && spec.inside !== false) lift.add(buildInterior(spec.inside));
  // its surface: texture and normal map on every plain part (stone for the vault, ribs for containers, ...)
  addSurfaceDetail(lift, SURFACE[kind] ?? 'paint');
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH),
    new THREE.MeshBasicMaterial({ map: boardTexture(title, subtitle, new THREE.Color(spec.accent)), toneMapped: false }));
  board.position.set(0, boardY, boardZ);
  lift.add(board);
  const group = new THREE.Group();
  group.add(lift);
  // bulbs round the board
  const bulbs = [];
  const iw = BW / 2 + 0.05, ih = BH / 2 + 0.05, by = groundY + boardY, bz = boardZ + 0.12;
  const along = (x1, y1, x2, y2) => {
    const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 0.72);
    for (let i = 0; i < n; i++) bulbs.push(V(x1 + (x2 - x1) * i / n, by + y1 + (y2 - y1) * i / n, bz));
  };
  along(-iw, ih, iw, ih); along(iw, ih, iw, -ih); along(iw, -ih, -iw, -ih); along(-iw, -ih, -iw, ih);
  return {
    group, bulbs, board,
    pick: { w: BW, h: BH, x: 0, y: by, z: boardZ },
    colliders: wrapColliders(open).concat(r.colliders ?? []),
    update: r.update ?? null,
    // while you are inside, the walls and roof cast no shadow, so the district under them stays in the sun
    setInside: (on) => { for (const o of casters) o.castShadow = !on; },
  };
}
