// Building blocks every district can use: soft cartoon materials, boxes, signs, trees, fences, lamps, cables, smoke.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTextPlane } from './labels.js';
import { textures, surfaces, withRepeat } from './textures.js';
import { noAO, glowRegistry, nightHooks } from './render.js';

export { textures, surfaces, withRepeat, RoundedBoxGeometry };

// Soft cartoon shading: light falls off in a smooth ramp with a gentle step, like an animated film.
const ramp = new Uint8Array([120, 150, 200, 235, 255].flatMap((v) => [v, v, v, 255]));
export const TOON_RAMP = new THREE.DataTexture(ramp, 5, 1);
TOON_RAMP.minFilter = TOON_RAMP.magFilter = THREE.LinearFilter;
TOON_RAMP.needsUpdate = true;

// what a cartoon material cannot use (it has no roughness or metal)
const PBR_ONLY = ['roughness', 'roughnessMap', 'metalness', 'metalnessMap', 'envMapIntensity', 'flatShading'];

const matCache = new Map();
/**
 * A shared material. Most things get soft cartoon shading (MeshToonMaterial); shiny metal, glass and anything
 * that should reflect the sky (metalness 0.6 or more, transparent, or envMapIntensity set) stays physically based.
 * `extra` can set map, emissive, roughness, metalness and so on; the cartoon material ignores what it cannot use.
 */
export function mat(color, extra = {}) {
  // textures go in the key by id: JSON.stringify would turn every image into a huge data URL
  const key = color + '|' + Object.entries(extra).map(([k, v]) => `${k}:${v && v.isTexture ? v.uuid : v}`).join(',');
  if (!matCache.has(key)) {
    const shiny = (extra.metalness ?? 0) >= 0.6 || extra.transparent || extra.envMapIntensity !== undefined;
    let m;
    if (shiny) m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });
    else {
      const toon = { ...extra };
      for (const k of PBR_ONLY) delete toon[k];
      m = new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP, ...toon });
    }
    // shared: never changed at run time, so a textured copy of it can stand in for it (addSurfaceDetail)
    m.userData.shared = true;
    matCache.set(key, m);
  }
  return matCache.get(key);
}

// ---- surface detail: texture and normal maps laid on by box mapping ----
const detailMats = new Map();

/** A copy of a shared material with a surface's texture and normal map (cached: every part with it shares one). */
function detailed(material, name) {
  const key = material.uuid + ':' + name;
  if (!detailMats.has(key)) {
    const sf = surfaces[name]();
    const m = material.clone();
    m.map = sf.map;
    m.normalMap = sf.normal;
    m.userData = { shared: true, surface: name };
    detailMats.set(key, m);
  }
  return detailMats.get(key);
}

/**
 * Box mapping: texture coordinates from where each point is (in world units, divided by the tile size), projected
 * along whichever axis its face points most along. A texture then keeps one size on every part, however it was made.
 */
function boxMap(geometry, scale, tile) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scale.x, y = pos.getY(i) * scale.y, z = pos.getZ(i) * scale.z;
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Gives every plain part under `root` a surface (paint, stone, ribbed, cloth, paper, metal or wood, see textures.js):
 * its texture and normal map, tiled by box mapping. Shiny metal gets brushed metal. Parts that already have a texture,
 * glow, are see-through, are instanced, or have a material of their own (one that changes at run time) are left alone.
 */
export function addSurfaceDetail(root, name = 'paint') {
  root.updateMatrixWorld(true);
  const rootScale = root.getWorldScale(new THREE.Vector3());
  const s = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const m = o.material;
    if (!m.userData.shared || m.userData.surface || m.map || m.transparent || m.isMeshBasicMaterial || glowRegistry.has(m)) return;
    if (!o.geometry.attributes.normal || !o.geometry.attributes.position) return;
    const kind = (m.metalness ?? 0) >= 0.6 ? 'metal' : name;
    o.getWorldScale(s).divide(rootScale);
    // its own copy of the shape, so shapes shared with other things keep their texture coordinates
    o.geometry = o.geometry.clone();
    boxMap(o.geometry, s, surfaces[kind]().tile);
    o.material = detailed(m, kind);
  });
}

/** A cartoon material of its own (not shared), for things whose colour changes at run time. */
export function ownMat(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP, ...extra });
}

export const MATS = {
  steel: () => mat(0xb4bcc6),
  darkSteel: () => mat(0x4a5566),
  paintedSteel: (c) => mat(c),
  chrome: () => mat(0xe8ecf0, { roughness: 0.15, metalness: 1 }),
  rubber: () => mat(0x2c2f36),
  glass: () => mat(0xa8d8ff, { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, envMapIntensity: 1.2 }),
  darkGlass: () => mat(0x2b4a6b, { roughness: 0.1, metalness: 0.4, envMapIntensity: 1.4 }),
  concrete: () => mat(0xffffff, { map: textures.concrete().map, normalMap: textures.concrete().normal }),
  // things that light up: they glow more than twice as bright at night
  glow: (c, intensity = 2) => nightGlow(mat(c, { emissive: c, emissiveIntensity: intensity }), intensity),
};

/** Registers a glowing material to brighten at night (`factor` times its day glow). Returns the material. */
export function nightGlow(material, day, factor = 2.4) {
  if (!glowRegistry.has(material)) glowRegistry.set(material, { day, night: day * factor });
  return material;
}

// the warm pool of light a street lamp throws on the ground at night (one shared material, faded in with the dark)
let poolMat = null;
function lampPoolMaterial() {
  if (poolMat) return poolMat;
  poolMat = new THREE.MeshBasicMaterial({ map: textures.puff().map, color: 0xffd58a, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
  nightHooks.push((n) => { poolMat.opacity = n * 0.6; poolMat.visible = n > 0.02; });
  return poolMat;
}

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof material === 'number' ? mat(material) : material);
  m.position.set(x, y, z);
  return m;
}

export function rbox(w, h, d, r, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), typeof material === 'number' ? mat(material) : material);
  m.position.set(x, y, z);
  return m;
}

export function cylinder(r, h, material, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), typeof material === 'number' ? mat(material) : material);
  m.position.set(x, y, z);
  return m;
}

/** Many copies of one shape in one draw call. `items` are [x, y, z, rotY?, scaleX?, scaleY?, scaleZ?]. */
export function instanced(geometry, material, items) {
  const im = new THREE.InstancedMesh(geometry, material, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  items.forEach(([x, y, z, ry = 0, sx = 1, sy = 1, sz = 1], i) => {
    q.setFromEuler(e.set(0, ry, 0));
    m.compose(p.set(x, y, z), q, s.set(sx, sy, sz));
    im.setMatrixAt(i, m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  return im;
}

/**
 * Merges a group's static meshes into one mesh per material, so the GPU draws a whole building in a few calls.
 * Skipped: instanced meshes, multi-material meshes, text and glass, and anything (or inside anything) with userData.keep.
 * Materials stay shared, so changing a material's colour still changes every part that uses it.
 */
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const merged = [];
  group.traverse((o) => {
    if (o === group || !o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    if (o.material.isMeshBasicMaterial || o.material.transparent) return;
    for (let a = o; a && a !== group; a = a.parent) if (a.userData.keep) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const keepAttrs = o.material.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    for (const name of Object.keys(geo.attributes)) if (!keepAttrs.includes(name)) geo.deleteAttribute(name);
    if (!geo.attributes.uv || !geo.attributes.normal) return;
    if (o.material.vertexColors && !geo.attributes.color) return;
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geos: [], cast: false });
    const b = buckets.get(key);
    b.geos.push(geo);
    b.cast ||= o.castShadow || !o.userData.noShadow;
    merged.push(o);
  });
  for (const o of merged) o.parent.remove(o);
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geos), b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Turns on shadows for every mesh in a group (text and glass excluded). */
export function shadows(group, { cast = true, receive = true } = {}) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    const glassy = o.material?.transparent || o.material?.isMeshBasicMaterial;
    o.castShadow = cast && !glassy && !o.userData.noShadow;
    o.receiveShadow = receive && !o.material?.isMeshBasicMaterial;
  });
}

/** A glowing cable along an arc between two points, rebuilt with setEnds. */
export function makeCable(color, radius = 0.05, intensity = 1.2) {
  const material = ownMat(color, { emissive: color, emissiveIntensity: intensity });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.userData.noShadow = true;
  mesh.userData.keep = true;
  mesh.setEnds = (a, b, lift = 2.5) => {
    mesh.geometry.dispose();
    const mid = a.clone().lerp(b, 0.5);
    mid.y = Math.max(a.y, b.y) + lift;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    mesh.geometry = new THREE.TubeGeometry(curve, 24, radius, 6, false);
  };
  return mesh;
}

/** A big sign: a lit board on a steel frame. Its text faces +z. */
export function makeSign(text, { height = 2.2, y = 3, color = 0x1d2742, fontSize = 64 } = {}) {
  const g = new THREE.Group();
  const board = makeTextPlane(text, { height, fontSize, bg: '#' + color.toString(16).padStart(6, '0'), pad: 26 });
  const w = board.userData.width;
  board.position.set(0, y, 0.09);
  g.add(board);
  g.add(box(w + 0.3, height + 0.3, 0.14, MATS.darkSteel(), 0, y, 0));
  g.add(box(0.22, y, 0.22, MATS.darkSteel(), -w / 2, y / 2, 0));
  g.add(box(0.22, y, 0.22, MATS.darkSteel(), w / 2, y / 2, 0));
  g.userData.width = w;
  shadows(g);
  return bake(g);
}

const leafMats = [0x5cb848, 0x6cc552, 0x4fa83f, 0x7dd05e].map((c) => mat(c));
const leafGeo = new THREE.IcosahedronGeometry(1, 3);
/** A tree made of a few leafy clumps, slightly different each time. */
export function makeTree(x, z, s = 1, seed = 0) {
  const g = new THREE.Group();
  const r = (n) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.24 * s, 2.6 * s, 10), mat(0x8a5a3a));
  trunk.position.y = 1.3 * s;
  g.add(trunk);
  const clumps = 3 + Math.floor(r(1) * 3);
  for (let i = 0; i < clumps; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMats[Math.floor(r(i + 2) * leafMats.length)]);
    const a = r(i + 7) * Math.PI * 2, d = i === 0 ? 0 : 0.7 * s;
    leaf.position.set(Math.cos(a) * d, (2.8 + r(i + 3) * 1.2) * s, Math.sin(a) * d);
    leaf.scale.setScalar((1.1 + r(i + 5) * 0.6) * s);
    g.add(leaf);
  }
  g.position.set(x, 0, z);
  shadows(g);
  return g;
}

/** A steel palisade fence around a plot, open in the middle of the +z side (the entrance). */
export function makeFence(w, d, color = 0x5d6e86) {
  const g = new THREE.Group();
  const m = MATS.paintedSteel(color);
  const posts = [];
  const rails = [];
  const side = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 0.35));
    for (let i = 0; i <= n; i++) posts.push([x1 + (x2 - x1) * i / n, 0.8, z1 + (z2 - z1) * i / n]);
    for (const y of [0.35, 1.35]) rails.push([(x1 + x2) / 2, y, (z1 + z2) / 2, Math.atan2(-(z2 - z1), x2 - x1), len, 1, 1]);
  };
  const gap = 12;
  side(-w / 2, -d / 2, w / 2, -d / 2);
  side(-w / 2, -d / 2, -w / 2, d / 2);
  side(w / 2, -d / 2, w / 2, d / 2);
  side(-w / 2, d / 2, -gap / 2, d / 2);
  side(gap / 2, d / 2, w / 2, d / 2);
  // one geometry for the whole fence, written straight into arrays (hundreds of posts, built in a blink)
  const items = posts.map(([x, y, z]) => [0.05, 1.6, 0.05, x, y, z, 0]).concat(rails.map(([x, y, z, ry, len]) => [len, 0.06, 0.06, x, y, z, ry]));
  const mesh = new THREE.Mesh(mergeBoxes(items), m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

let unitBox = null;
/** Many boxes as one geometry. `items` are [w, h, d, x, y, z, rotY]. Much faster than merging meshes. */
export function mergeBoxes(items) {
  unitBox ??= new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const P = unitBox.attributes.position.array, N = unitBox.attributes.normal.array, U = unitBox.attributes.uv.array;
  const n = P.length / 3;
  const pos = new Float32Array(items.length * P.length), nor = new Float32Array(items.length * N.length), uv = new Float32Array(items.length * U.length);
  items.forEach(([w, h, d, x, y, z, ry], k) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const px = P[i * 3] * w, py = P[i * 3 + 1] * h, pz = P[i * 3 + 2] * d;
      const o = (k * n + i) * 3;
      pos[o] = x + px * c + pz * s; pos[o + 1] = y + py; pos[o + 2] = z - px * s + pz * c;
      const nx = N[i * 3], nz = N[i * 3 + 2];
      nor[o] = nx * c + nz * s; nor[o + 1] = N[i * 3 + 1]; nor[o + 2] = -nx * s + nz * c;
    }
    uv.set(U, k * U.length);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

/** A street lamp with a glowing head, and a pool of light under it at night. */
export function makeLamp(x, z, rotY = 0) {
  const g = new THREE.Group();
  g.add(cylinder(0.08, 5, MATS.darkSteel(), 0, 2.5, 0, 10));
  g.add(box(1.2, 0.08, 0.08, MATS.darkSteel(), 0.55, 4.95, 0));
  g.add(box(0.5, 0.12, 0.25, MATS.darkSteel(), 1.1, 4.88, 0));
  g.add(box(0.42, 0.04, 0.2, MATS.glow(0xfff2cc, 1.5), 1.1, 4.81, 0));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), lampPoolMaterial());
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(1.1, 0.2, 0);
  pool.renderOrder = 2;
  noAO.add(pool);
  g.add(pool);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  shadows(g);
  return g;
}

const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
/**
 * An invisible box you can point at. Used for buildings whose meshes were merged away by bake():
 * the box stands in for them when you press E. Never drawn, never merged.
 */
export function proxy(w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), proxyMat);
  m.position.set(x, y, z);
  return m;
}

/** A line between points that can be moved later with setPoints. */
export function makeLine(color, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  line.setPoints = (pairs) => {
    const arr = new Float32Array(Math.max(pairs.length, 1) * 6);
    pairs.forEach(([a, b], i) => arr.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6));
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.setDrawRange(0, pairs.length * 2);
    geo.computeBoundingSphere();
  };
  return line;
}

/** Smoke: soft puffs that rise and fade. Call update(dt) each frame. */
export function makeSmoke(color = 0xdddddd, count = 10, { rise = 1.2, spread = 0.5, size = 1.2, life = 3 } = {}) {
  const g = new THREE.Group();
  const puffs = [];
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.puff().map, color, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.t = (i / count) * life;
    g.add(s);
    puffs.push(s);
    noAO.add(s);
  }
  g.userData.active = true;
  g.update = (dt) => {
    for (const s of puffs) {
      s.userData.t += dt;
      if (s.userData.t > life) {
        s.userData.t -= life;
        s.userData.dx = (Math.random() - 0.5) * spread;
        s.userData.dz = (Math.random() - 0.5) * spread;
      }
      const k = s.userData.t / life;
      s.position.set((s.userData.dx || 0) * k * 3, k * rise * life, (s.userData.dz || 0) * k * 3);
      s.scale.setScalar(size * (0.4 + k * 1.6));
      s.material.opacity = g.userData.active ? Math.sin(k * Math.PI) * 0.55 : Math.max(0, s.material.opacity - dt);
      s.visible = s.material.opacity > 0.01;
    }
  };
  return g;
}
