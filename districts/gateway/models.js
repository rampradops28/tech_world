// The 3D models of the API Gateway district, all built from code in a bright cartoon style: the town wall and its gate
// (the gateway), the signpost (routes), little houses (service instances), the nurse's tower (health checks), the
// guard's booth (token check), the coin bucket (rate limiter), the stamp desk (request ids), fuse boxes (circuit
// breakers), the answer shelf (edge cache) and the visitors (requests). Generic shapes only: no product logos.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, makeSmoke,
} from '../../engine/helpers.js';
import { makeTextPlane } from '../../engine/labels.js';

const tex = textures;
const stoneMat = () => mat(0xd8c8a8);

// =====================================================================
// visitors (requests)
// =====================================================================
const bodyGeo = new THREE.CapsuleGeometry(0.26, 0.5, 4, 12);
const headGeo = new THREE.SphereGeometry(0.22, 16, 12);
const hatGeo = new THREE.ConeGeometry(0.2, 0.3, 12);
const lockGeo = new THREE.BoxGeometry(0.26, 0.22, 0.12);
const shackleGeo = new THREE.TorusGeometry(0.08, 0.025, 6, 12, Math.PI);
const crateGeo = new THREE.BoxGeometry(0.95, 0.75, 0.8);
const skin = mat(0xffd2a6);
const gold = mat(0xffc531, { metalness: 0.6, roughness: 0.3 });
const crateMat = mat(0xffffff, { map: tex.cardboard().map });

/**
 * A visitor: a little figure whose coat is in its road's colour. It can carry a gold padlock (HTTPS), a big crate (an
 * upload) or a flag (a CORS scout). `coat` is shared by every visitor of that colour.
 */
export function makeVisitor(color) {
  const g = new THREE.Group();
  const coat = mat(color);
  const body = new THREE.Mesh(bodyGeo, coat);
  body.position.y = 0.56;
  const head = new THREE.Mesh(headGeo, skin);
  head.position.y = 1.2;
  const hat = new THREE.Mesh(hatGeo, coat);
  hat.position.y = 1.47;
  const lock = new THREE.Group();
  lock.add(new THREE.Mesh(lockGeo, gold));
  const sh = new THREE.Mesh(shackleGeo, gold);
  sh.position.y = 0.1;
  lock.add(sh);
  lock.position.set(0, 0.62, 0.3);
  const crate = new THREE.Mesh(crateGeo, crateMat);
  crate.position.set(0, 1.0, 0.55);
  crate.visible = false;
  const flag = new THREE.Group();
  flag.add(cylinder(0.025, 1.1, MATS.darkSteel(), 0, 0.55, 0, 6));
  flag.add(box(0.45, 0.3, 0.02, mat(0xffffff), 0.23, 0.95, 0));
  flag.position.set(0.3, 0.3, 0);
  flag.visible = false;
  g.add(body, head, hat, lock, crate, flag);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.coat = coat;
  g.lock = lock;
  g.crate = crate;
  g.flag = flag;
  return g;
}

const pingGeo = new THREE.SphereGeometry(0.16, 12, 8);
/** A health-check knock flying from the tower to a house. */
export function makePing() {
  const m = new THREE.Mesh(pingGeo, ownMat(0x7cf0ff, { emissive: 0x7cf0ff, emissiveIntensity: 2 }));
  m.userData.noShadow = true;
  return m;
}

// =====================================================================
// ground and roads
// =====================================================================
function flat(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.userData.noShadow = true;
  return m;
}

/** The ground: grass outside the wall, a cobbled town inside, and roads from the gate to each street. */
export function buildGround(G, { gateX, gateZ, signX, lanes, laneX0, laneX1 }) {
  const g = new THREE.Group();
  const grass = tex.grass();
  g.add(flat(60 / 2 + gateX + 0.5, 50, mat(0xffffff, { map: withRepeat(grass.map, 4, 7) }), (-30 + gateX) / 2, 0, G + 0.005));
  const pav = tex.paving();
  const inW = 30 - gateX;
  g.add(flat(inW, 50, mat(0xffffff, { map: withRepeat(pav.map, inW / 5, 10) }), (30 + gateX) / 2, 0, G + 0.005));
  const road = mat(0xc9b48a);
  // the path outside the gate, and the road from the gate to the signpost
  g.add(flat(14, 3.2, road, gateX - 7, gateZ, G + 0.015));
  g.add(flat(signX - gateX + 1.5, 3.2, road, (gateX + signX) / 2, gateZ, G + 0.015));
  // a road from the signpost to each street, and the street in front of its houses
  for (const lz of lanes) {
    const dx = laneX0 - signX, dz = lz - gateZ, len = Math.hypot(dx, dz);
    const r = flat(len + 2, 2.6, road, (signX + laneX0) / 2, (gateZ + lz) / 2, G + 0.017);
    r.rotation.z = Math.atan2(-dz, dx);
    g.add(r);
    g.add(flat(laneX1 - laneX0 + 3, 2.6, road, (laneX0 + laneX1) / 2, lz, G + 0.019));
  }
  return bake(g);
}

// =====================================================================
// the town wall and its gate (the gateway)
// =====================================================================
/** A wall along z at x = X from z0 to z1, with battlements. */
function wallRun(g, material, X, z0, z1, G, H) {
  const len = z1 - z0;
  g.add(box(1.0, H, len, material, X, G + H / 2, (z0 + z1) / 2));
  for (let z = z0 + 0.5; z < z1 - 0.3; z += 1.4) g.add(box(1.1, 0.6, 0.7, material, X, G + H + 0.3, z + 0.35));
}

/** The wall with the gate in it. The gate opening is from z = gz - half to gz + half. Visitors come from -x. */
export function buildWall(G, X, gz, half, zMin, zMax) {
  const g = new THREE.Group();
  const stone = stoneMat();
  const dark = mat(0x9c8a6c);
  const roof = mat(0x3d7bd9);
  const H = 3.4;
  wallRun(g, stone, X, zMin, gz - half - 0.9, G, H);
  wallRun(g, stone, X, gz + half + 0.9, zMax, G, H);
  // two gate towers
  const TH = 5.6;
  for (const s of [-1, 1]) {
    const z = gz + s * (half + 0.9);
    g.add(box(1.9, TH, 1.9, stone, X, G + TH / 2, z));
    g.add(box(2.2, 0.3, 2.2, dark, X, G + TH, z));
    for (const [dx, dz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) g.add(box(0.5, 0.55, 0.5, stone, X + dx, G + TH + 0.42, z + dz));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.8, 4), roof);
    cone.position.set(X, G + TH + 1.6, z);
    cone.rotation.y = Math.PI / 4;
    g.add(cone);
    // a torch on the outer face of each tower
    g.add(box(0.2, 0.5, 0.2, MATS.darkSteel(), X - 1.05, G + 2.6, z));
    g.add(box(0.28, 0.32, 0.28, MATS.glow(0xff9a3c, 1.8), X - 1.05, G + 3.0, z));
  }
  // the arch over the gate, the raised portcullis and the padlock (TLS) above it
  g.add(box(1.4, 1.1, half * 2 + 0.2, stone, X, G + 4.25, gz));
  g.add(box(1.5, 0.18, half * 2 + 0.4, dark, X, G + 3.65, gz));
  const iron = mat(0x3b3f4a);
  for (let z = gz - half + 0.35; z < gz + half; z += 0.55) g.add(box(0.08, 0.6, 0.08, iron, X + 0.3, G + 3.3, z));
  g.add(box(0.1, 0.08, half * 2, iron, X + 0.3, G + 3.05, gz));
  const lock = new THREE.Group();
  lock.add(rbox(0.12, 0.8, 0.95, 0.05, gold, 0, 0, 0));
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 16, Math.PI), gold);
  sh.rotation.y = Math.PI / 2;
  sh.position.y = 0.38;
  lock.add(sh);
  lock.add(box(0.14, 0.22, 0.12, mat(0x3b3f4a), 0, -0.05, 0));
  lock.position.set(X - 0.78, G + 4.3, gz);
  g.add(lock);
  shadows(g);
  bake(g);
  return g;
}

/** A banner board with text on both faces, standing across the road (faces ±x). */
export function buildBanner(text, G, { color = '#1f55b8', height = 0.9 } = {}) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = makeTextPlane(text, { height, fontSize: 60, bg: color, pad: 20 });
    p.rotation.y = s * Math.PI / 2;
    p.position.x = s * 0.07;
    g.add(p);
    g.userData.width = p.userData.width;
  }
  g.add(box(0.1, height + 0.15, g.userData.width + 0.15, MATS.darkSteel(), 0, 0, 0));
  return g;
}

// =====================================================================
// the signpost (routes)
// =====================================================================
/**
 * A wooden signpost. `boards` are { text, back, dir: [dx, dz], color }: each board points along dir, with `text` on the
 * side you read when facing it from the gate and `back` on the other.
 */
export function buildSignpost(G, boards) {
  const g = new THREE.Group();
  const wood = mat(0x8a5a35);
  g.add(cylinder(0.14, 4.2, wood, 0, G + 2.1, 0, 10));
  g.add(cylinder(0.32, 0.2, MATS.darkSteel(), 0, G + 0.1, 0, 12));
  const out = [];
  boards.forEach((b, i) => {
    const arm = new THREE.Group();
    const front = makeTextPlane(b.text, { height: 0.42, fontSize: 52, bg: b.color, pad: 14, radius: 8 });
    const back = makeTextPlane(b.back, { height: 0.42, fontSize: 52, bg: b.color, pad: 14, radius: 8 });
    const w = front.userData.width;
    front.position.set(w / 2 + 0.15, 0, 0.045);
    back.position.set(w / 2 + 0.15, 0, -0.045);
    back.rotation.y = Math.PI;
    arm.add(front, back, box(w + 0.1, 0.5, 0.06, wood, w / 2 + 0.15, 0, 0));
    arm.position.y = G + 3.6 - i * 0.62;
    arm.rotation.y = Math.atan2(-b.dir[1], b.dir[0]);
    g.add(arm);
    out.push(arm);
  });
  shadows(g);
  return g;
}

// =====================================================================
// a house (one service instance); its door faces +z
// =====================================================================
export function buildHouse(color, G) {
  const g = new THREE.Group();
  const W = 3.4, D = 3.0, H = 2.3;
  const wallMat = ownMat(0xfff6e8);
  g.add(box(W + 0.4, 0.2, D + 0.4, MATS.concrete(), 0, G + 0.1, 0));
  g.add(box(W, H, D, wallMat, 0, G + 0.2 + H / 2, 0));
  const roofMat = mat(color);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(W, D) / 2 + 0.35, 1.5, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, D / W);
  roof.position.set(0, G + 0.2 + H + 0.75, 0);
  g.add(roof);
  // door and windows (the windows glow while the house is up)
  g.add(box(0.85, 1.45, 0.06, mat(0x8a5a35), 0, G + 0.2 + 0.72, D / 2 + 0.02));
  g.add(box(0.08, 0.08, 0.06, gold, 0.28, G + 0.95, D / 2 + 0.06));
  const winMat = ownMat(0xfff1b8, { emissive: 0xffd36b, emissiveIntensity: 0.6 });
  nightGlow(winMat, 0.6, 2.5);
  for (const s of [-1, 1]) g.add(box(0.7, 0.6, 0.05, winMat, s * 1.1, G + 1.55, D / 2 + 0.02));
  for (const s of [-1, 1]) g.add(box(0.05, 0.6, 0.7, winMat, s * (W / 2 + 0.02), G + 1.55, 0));
  // the health lamp on a short pole on the roof: the gateway's view of this house
  const lampMat = ownMat(0x2fe06d, { emissive: 0x2fe06d, emissiveIntensity: 2.2 });
  g.add(cylinder(0.05, 0.7, MATS.darkSteel(), W / 2 - 0.4, G + 0.2 + H + 0.35, D / 2 - 0.4, 6));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), lampMat);
  lamp.position.set(W / 2 - 0.4, G + H + 0.95, D / 2 - 0.4);
  g.add(lamp);
  const smoke = makeSmoke(0x3a3a3a, 8, { rise: 0.8, spread: 0.6, size: 1.1, life: 2.6 });
  smoke.position.set(-0.6, G + H + 1.2, 0);
  smoke.userData.active = false;
  g.add(smoke);
  shadows(g);
  return { group: g, wallMat, winMat, lampMat, smoke, lampPos: new THREE.Vector3(W / 2 - 0.4, G + H + 0.95, D / 2 - 0.4) };
}

// =====================================================================
// the nurse's tower (health checks)
// =====================================================================
export function buildTower(G) {
  const g = new THREE.Group();
  const stone = stoneMat();
  g.add(cylinder(1.1, 5.2, stone, 0, G + 2.6, 0, 16));
  g.add(cylinder(1.35, 0.3, mat(0x9c8a6c), 0, G + 5.3, 0, 16));
  for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; g.add(box(0.4, 0.45, 0.4, stone, Math.cos(t) * 1.15, G + 5.65, Math.sin(t) * 1.15)); }
  g.add(box(0.6, 1.0, 0.06, mat(0x8a5a35), 0, G + 0.7, 1.1));
  const beaconMat = ownMat(0x7cf0ff, { emissive: 0x7cf0ff, emissiveIntensity: 1.5 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), beaconMat);
  beacon.position.set(0, G + 6.1, 0);
  g.add(beacon);
  // a red cross on a white board
  g.add(box(0.06, 1.0, 1.0, mat(0xffffff), 1.12, G + 3.6, 0));
  g.add(box(0.08, 0.7, 0.2, mat(0xe5484d), 1.14, G + 3.6, 0));
  g.add(box(0.08, 0.2, 0.7, mat(0xe5484d), 1.14, G + 3.6, 0));
  shadows(g);
  return { group: g, beaconMat, top: new THREE.Vector3(0, G + 6.1, 0) };
}

// =====================================================================
// the guard's booth (token check)
// =====================================================================
export function buildBooth(G) {
  const g = new THREE.Group();
  const paint = mat(0x5f7fd6);
  g.add(box(1.7, 0.15, 1.7, MATS.concrete(), 0, G + 0.08, 0));
  g.add(box(1.5, 2.2, 1.5, paint, 0, G + 1.25, 0));
  g.add(box(1.3, 0.7, 0.05, MATS.darkGlass(), 0, G + 1.7, 0.76));
  g.add(box(1.8, 0.15, 1.8, mat(0x2b3550), 0, G + 2.42, 0));
  const lightMat = ownMat(0x2fe06d, { emissive: 0x2fe06d, emissiveIntensity: 2 });
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), lightMat);
  light.position.set(0, G + 2.65, 0);
  g.add(light);
  // a striped barrier arm reaching into the road
  const arm = new THREE.Group();
  for (let i = 0; i < 3; i++) arm.add(box(0.4, 0.12, 0.12, mat(i % 2 ? 0xffffff : 0xe5484d), 0.2 + i * 0.4, 0, 0));
  arm.position.set(0, G + 1.0, 0.9);
  arm.rotation.y = -Math.PI / 2;
  g.add(arm);
  shadows(g);
  return { group: g, lightMat };
}

// =====================================================================
// the coin bucket (rate limiter)
// =====================================================================
const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16);
export function buildBucket(G, capacity) {
  const g = new THREE.Group();
  g.add(cylinder(0.07, 1.3, MATS.darkSteel(), 0, G + 0.65, 0, 8));
  const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 0.8, 20, 1, true), mat(0xb4bcc6, { side: THREE.DoubleSide }));
  pail.position.y = G + 1.7;
  g.add(pail);
  g.add(cylinder(0.46, 0.04, MATS.steel(), 0, G + 1.31, 0, 20));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 6, 20, Math.PI), MATS.darkSteel());
  handle.position.y = G + 2.1;
  g.add(handle);
  const coinMat = ownMat(0xffc531, { emissive: 0xffb300, emissiveIntensity: 0.6 });
  const coins = [];
  for (let i = 0; i < capacity; i++) {
    const c = new THREE.Mesh(coinGeo, coinMat);
    const a = i * 2.4;
    c.position.set(Math.cos(a) * 0.25 * (i % 3 ? 1 : 0.3), G + 1.36 + i * 0.065, Math.sin(a) * 0.25 * (i % 3 ? 1 : 0.3));
    g.add(c);
    coins.push(c);
  }
  shadows(g);
  return { group: g, coins, coinMat };
}

// =====================================================================
// the stamp desk (request ids)
// =====================================================================
export function buildDesk(G) {
  const g = new THREE.Group();
  const wood = mat(0xb07a4a);
  g.add(box(1.8, 0.1, 0.9, wood, 0, G + 1.0, 0));
  for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) g.add(box(0.1, 1.0, 0.1, wood, x, G + 0.5, z));
  g.add(box(0.5, 0.05, 0.35, mat(0x8e5cf7), -0.4, G + 1.08, 0));
  const stamp = new THREE.Group();
  stamp.add(cylinder(0.08, 0.3, mat(0x3b3f4a), 0, 0.25, 0, 10));
  stamp.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), mat(0xe5484d)).translateY(0.45));
  stamp.add(box(0.3, 0.08, 0.2, mat(0x3b3f4a), 0, 0.06, 0));
  stamp.position.set(0.3, G + 1.05, 0);
  g.add(stamp);
  for (let i = 0; i < 4; i++) g.add(box(0.36, 0.01, 0.26, mat(0xfffaf0), -0.4 + (i % 2) * 0.02, G + 1.12 + i * 0.012, 0.02 * i));
  shadows(g);
  return { group: g, stamp };
}

// =====================================================================
// a fuse box (circuit breaker)
// =====================================================================
export function buildFuseBox(G) {
  const g = new THREE.Group();
  g.add(box(0.12, 1.6, 0.12, MATS.darkSteel(), 0, G + 0.8, 0));
  g.add(rbox(0.9, 1.1, 0.4, 0.05, mat(0x5a6b82), 0, G + 2.0, 0));
  const lampMat = ownMat(0x2fe06d, { emissive: 0x2fe06d, emissiveIntensity: 2.2 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), lampMat);
  lamp.position.set(0, G + 2.72, 0);
  g.add(lamp);
  const lever = new THREE.Group();
  lever.add(box(0.08, 0.5, 0.08, mat(0xe5484d), 0, 0.25, 0));
  lever.add(box(0.2, 0.1, 0.12, mat(0x222831), 0, 0.5, 0));
  lever.position.set(0, G + 1.95, 0.24);
  g.add(lever);
  const hz = tex.hazard().map;
  g.add(box(0.7, 0.18, 0.02, mat(0xffffff, { map: hz }), 0, G + 1.6, 0.21));
  shadows(g);
  return { group: g, lampMat, lever };
}

// =====================================================================
// the answer shelf (edge cache)
// =====================================================================
export function buildShelf(G, slots) {
  const g = new THREE.Group();
  const wood = mat(0xb07a4a);
  for (const s of [-1, 1]) g.add(box(0.1, 2.0, 0.6, wood, s * 1.1, G + 1.0, 0));
  for (const y of [0.4, 1.1, 1.8]) g.add(box(2.3, 0.08, 0.6, wood, 0, G + y, 0));
  g.add(box(2.3, 2.0, 0.05, mat(0x8a5a35), 0, G + 1.0, -0.3));
  const jars = [];
  for (let i = 0; i < slots; i++) {
    const jm = ownMat(0x9ee6d8, { emissive: 0x2fd1b5, emissiveIntensity: 0.5 });
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14), jm);
    j.position.set(-0.75 + (i % 4) * 0.5, G + 0.66 + Math.floor(i / 4) * 0.7, 0.05);
    j.userData.keep = true;
    g.add(j);
    jars.push(j);
  }
  shadows(g);
  return { group: g, jars };
}
