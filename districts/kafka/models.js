// The 3D models of the Kafka district, all built from code in a bright cartoon style: factories, the hall,
// conveyors, cardboard parcels, data-centre towers and box trucks.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, MATS, instanced, shadows, bake, textures, withRepeat, makeSmoke, RoundedBoxGeometry, nightGlow,
} from '../../engine/helpers.js';
import { makeTextPlane } from '../../engine/labels.js';
import { noAO } from '../../engine/render.js';

const tex = textures;

// =====================================================================
// parcels
// =====================================================================
const parcelGeo = new RoundedBoxGeometry(0.9, 0.7, 0.9, 2, 0.035);
const cardboard = () => mat(0xffffff, { map: tex.cardboard().map });

/** The parcel's material: tape in the key's colour, plus a round stamp for each group that has read it. */
export function parcelMaterial(tapeColor, stamps = []) {
  return mat(0xffffff, { map: tex.parcel(tapeColor, stamps).map });
}

/** A cardboard box. Its tape is in the key's colour, so same colour = same key. One mesh, one draw call. */
export function makeParcel(tapeColor) {
  const m = new THREE.Mesh(parcelGeo, parcelMaterial(tapeColor));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// =====================================================================
// ground, gate, lamps
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50),
    mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  g.add(floor);
  // the truck yard: asphalt with parking bays
  const a = tex.asphalt();
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(16, 24),
    mat(0xffffff, { map: withRepeat(a.map, 3, 4.5) }));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(22, G + 0.01, -0.5);
  yard.receiveShadow = true;
  g.add(yard);
  const paint = mat(0xffffff);
  const yellow = mat(0xffc21a);
  for (const z of [-10, -6, -2, 2, 6, 10]) g.add(flatStrip(5.5, 0.12, paint, 18.5, z, G + 0.02));
  for (const z of [-6, 0, 6]) g.add(flatStrip(5, 0.12, paint, 25.5, z, G + 0.02));
  // walkway lines
  g.add(flatStrip(50, 0.15, yellow, 1, 13, G + 0.02));
  g.add(flatStrip(50, 0.15, yellow, 1, 15.5, G + 0.02));
  g.add(flatStrip(0.15, 9, yellow, -2, 19.5, G + 0.02));
  g.add(flatStrip(0.15, 9, yellow, 2, 19.5, G + 0.02));
  floor.userData.noShadow = true;
  yard.userData.noShadow = true;
  return bake(g);
}

function flatStrip(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.userData.noShadow = true;
  return m;
}

export function buildGate(text, G) {
  const g = new THREE.Group();
  const steel = MATS.paintedSteel(0x2f6fd6);
  g.add(box(0.7, 6.2, 0.7, steel, -7, G + 3.1, 0));
  g.add(box(0.7, 6.2, 0.7, steel, 7, G + 3.1, 0));
  g.add(box(1.2, 0.4, 1.2, MATS.concrete(), -7, G + 0.2, 0));
  g.add(box(1.2, 0.4, 1.2, MATS.concrete(), 7, G + 0.2, 0));
  g.add(box(14.8, 1.9, 0.6, steel, 0, G + 5.4, 0));
  const front = makeTextPlane(text, { height: 1.45, fontSize: 60, bg: '#1f55b8', pad: 22 });
  front.position.set(0, G + 5.4, 0.31);
  front.scale.setScalar(Math.min(1, 14 / front.userData.width));
  g.add(front);
  g.add(box(14.6, 0.06, 0.06, MATS.glow(0xffd24d, 1.4), 0, G + 4.43, 0.25));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the hall (topic)
// =====================================================================
export function buildHall(G) {
  const g = new THREE.Group();
  const p = tex.polished();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 23),
    mat(0xffffff, { map: withRepeat(p.map, 6, 6) }));
  slab.position.set(1, G + 0.07, 0);
  slab.receiveShadow = true;
  g.add(slab);
  const steel = MATS.paintedSteel(0xff7a45);
  const xs = [-10.5, -4.75, 1, 6.75, 12.5];
  const eave = 6.2, ridge = 7.8, half = 11;
  const rafterLen = Math.hypot(half, ridge - eave);
  const slope = Math.atan2(ridge - eave, half);
  for (const x of xs) {
    for (const z of [-half, half]) {
      g.add(box(0.36, eave, 0.36, steel, x, G + eave / 2, z));
      g.add(box(0.7, 0.18, 0.7, MATS.darkSteel(), x, G + 0.09, z));
    }
    for (const s of [-1, 1]) {
      const r = box(0.3, 0.42, rafterLen, steel, x, G + (eave + ridge) / 2, s * half / 2);
      r.rotation.x = s * slope;
      g.add(r);
    }
  }
  // purlins and gutters along the hall
  for (const t of [0.15, 0.45, 0.75]) {
    for (const s of [-1, 1]) {
      g.add(box(23.4, 0.16, 0.16, MATS.darkSteel(), 1, G + ridge - (ridge - eave) * t + 0.25, s * half * t));
    }
  }
  g.add(box(23.4, 0.22, 0.22, MATS.darkSteel(), 1, G + ridge + 0.22, 0));
  for (const s of [-1, 1]) g.add(box(23.8, 0.25, 0.35, MATS.steel(), 1, G + eave + 0.05, s * (half + 0.1)));
  // glass roof
  const glass = MATS.glass();
  for (const s of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(23.6, rafterLen), glass);
    pane.rotation.x = -Math.PI / 2 + s * slope;
    pane.position.set(1, G + (eave + ridge) / 2 + 0.32, s * half / 2);
    pane.userData.noShadow = true;
    g.add(pane);
    noAO.add(pane);
  }
  // hanging lamps
  for (const x of [-7.6, -1.9, 3.9, 9.6]) {
    g.add(cylinder(0.02, 1.0, MATS.darkSteel(), x, G + ridge - 0.5, 0, 6));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 0.35, 20, 1, true), mat(0x2f6fd6, { side: THREE.DoubleSide }));
    shade.position.set(x, G + ridge - 1.1, 0);
    g.add(shade);
    g.add(box(0.5, 0.03, 0.5, MATS.glow(0xfff1d6, 1.5), x, G + ridge - 1.27, 0));
  }
  shadows(g);
  bake(g);
  return { group: g, columns: xs.flatMap((x) => [[x, -half], [x, half]]) };
}

// =====================================================================
// a conveyor belt (partition)
// =====================================================================
export function buildConveyor(z, x0, x1, G, color) {
  const g = new THREE.Group();
  const L = x1 - x0 + 0.6, cx = (x0 + x1) / 2;
  const legs = [], bars = [];
  for (let x = x0; x <= x1 + 0.01; x += 2) {
    legs.push([x, G + 0.5, z - 0.62], [x, G + 0.5, z + 0.62]);
    bars.push([x, G + 0.32, z]);
  }
  g.add(instanced(new THREE.BoxGeometry(0.1, 0.95, 0.1), MATS.darkSteel(), legs));
  g.add(instanced(new THREE.BoxGeometry(0.08, 0.08, 1.3), MATS.darkSteel(), bars));
  const frameMat = mat(0xe3e9f1);
  for (const s of [-1, 1]) g.add(box(L, 0.28, 0.08, frameMat, cx, G + 1.0, z + s * 0.7));
  const ledMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.4 });
  for (const s of [-1, 1]) g.add(box(L - 0.2, 0.05, 0.03, ledMat, cx, G + 0.93, z + s * 0.745));
  const rub = tex.rubber();
  const beltMap = withRepeat(rub.map, L / 0.7, 1);
  const beltBump = withRepeat(rub.bump, L / 0.7, 1);
  const belt = box(L - 0.1, 0.05, 1.3, mat(0xffffff, { map: beltMap, bumpMap: beltBump, bumpScale: 1 }), cx, G + 1.12, z);
  // a material of its own, so each belt can scroll its texture; kept as its own mesh
  belt.material = belt.material.clone();
  belt.userData.keep = true;
  g.add(belt);
  for (const x of [x0 - 0.2, x1 + 0.2]) {
    const drum = cylinder(0.17, 1.34, MATS.steel(), x, G + 1.0, z, 20);
    drum.rotation.x = Math.PI / 2;
    g.add(drum);
  }
  // status beacon at the newest end, in the leader broker's colour
  const beaconMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2, roughness: 0.3 });
  g.add(cylinder(0.05, 1.9, MATS.darkSteel(), x1 + 0.75, G + 0.95, z + 0.55, 8));
  g.add(box(0.36, 0.5, 0.26, MATS.paintedSteel(0x5a6b82), x1 + 0.75, G + 1.1, z + 0.55));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), beaconMat);
  beacon.position.set(x1 + 0.75, G + 1.92, z + 0.55);
  g.add(beacon);
  g.add(cylinder(0.19, 0.06, MATS.darkSteel(), x1 + 0.75, G + 1.9, z + 0.55, 16));
  // retention compactor at the oldest end
  const shredder = new THREE.Group();
  const hz = tex.hazard().map;
  const side = MATS.paintedSteel(0x5a6b82);
  const bodyMats = [side, side, MATS.darkSteel(), side, mat(0xffffff, { map: hz }), side];
  shredder.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 1.7), bodyMats).translateY(G + 0.58));
  shredder.add(box(1.0, 0.05, 1.3, mat(0x1a1d24), 0, G + 1.17, 0));
  shredder.add(box(1.4, 0.12, 1.8, MATS.darkSteel(), 0, G + 1.2, 0));
  shredder.position.set(x0 - 1.15, 0, z);
  g.add(shredder);
  shadows(g);
  bake(g);
  return { group: g, ledMat, beaconMat, belt, shredder, beaconPos: new THREE.Vector3(x1 + 0.75, G + 2.0, z + 0.55) };
}

// =====================================================================
// a factory (producer); its loading door faces +x
// =====================================================================
export function buildFactory(G) {
  const g = new THREE.Group();
  const br = tex.brick();
  const brick = mat(0xffffff, { map: withRepeat(br.map, 2.4, 1.6) });
  g.add(box(5.5, 0.3, 4.5, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(5, 3.3, 4, brick, 0, G + 0.3 + 1.65, 0));
  g.add(box(5.12, 0.18, 4.12, MATS.concrete(), 0, G + 3.6, 0));
  // saw-tooth roof with north-light glazing
  const cor = tex.corrugated();
  const roofMat = mat(0x4fa3ff, { map: withRepeat(cor.map, 2, 1) });
  const tw = 5 / 3, th = 1.1;
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(tw, 0), new THREE.Vector2(0, th)]);
  const toothGeo = new THREE.ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false });
  toothGeo.translate(0, 0, -2);
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(toothGeo, roofMat);
    t.position.set(-2.5 + i * tw, G + 3.69, 0);
    g.add(t);
    g.add(box(0.03, th - 0.12, 3.8, MATS.darkGlass(), -2.5 + i * tw - 0.01, G + 3.69 + th / 2, 0));
  }
  // windows with a warm glow
  const w = tex.windows();
  const winMat = mat(0xffffff, { map: w.map, emissiveMap: w.emissive, emissive: 0xffffff, emissiveIntensity: 0.5 });
  nightGlow(winMat, 0.5, 3);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), winMat);
    win.position.set(0, G + 2.45, s * 2.01);
    if (s < 0) win.rotation.y = Math.PI;
    g.add(win);
  }
  // loading door, canopy and a short out-feed conveyor
  const rd = tex.rollerDoor();
  g.add(box(0.12, 2.4, 2.3, MATS.paintedSteel(0x4a5566), 2.5, G + 1.5, 0));
  g.add(box(0.05, 1.25, 1.9, mat(0xffe08a, { map: rd.map }), 2.53, G + 2.05, 0));
  g.add(box(0.05, 1.05, 1.9, mat(0x2a2f3a), 2.535, G + 0.9, 0));
  g.add(box(1.4, 0.1, 2.6, MATS.paintedSteel(0xff5a5a), 3.15, G + 2.95, 0));
  for (const s of [-1, 1]) {
    const tie = box(0.05, 0.05, 1.6, MATS.darkSteel(), 3.2, G + 3.3, s * 1.1);
    tie.rotation.z = 0.6;
    tie.rotation.y = Math.PI / 2;
    g.add(tie);
  }
  g.add(box(1.2, 0.1, 0.9, mat(0x3a4150), 3.1, G + 0.95, 0));
  for (let x = 2.65; x <= 3.65; x += 0.25) {
    const r = cylinder(0.04, 0.85, MATS.steel(), x, G + 0.92, 0, 8);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }
  for (const s of [-1, 1]) g.add(box(1.2, 0.12, 0.05, MATS.steel(), 3.1, G + 0.98, s * 0.46));
  g.add(box(0.06, 0.9, 0.06, MATS.darkSteel(), 3.6, G + 0.45, 0.4));
  g.add(box(0.06, 0.9, 0.06, MATS.darkSteel(), 3.6, G + 0.45, -0.4));
  // chimney, vents and a pipe
  g.add(cylinder(0.38, 4.2, mat(0xe0684b), -1.7, G + 3.6 + 2.1, -1.1, 20));
  for (const y of [5.2, 6.8]) g.add(cylinder(0.42, 0.12, MATS.darkSteel(), -1.7, G + y, -1.1, 20));
  g.add(cylinder(0.44, 0.2, MATS.darkSteel(), -1.7, G + 7.75, -1.1, 20));
  g.add(box(0.8, 0.5, 0.8, MATS.steel(), 1.4, G + 4.05, 1.2));
  g.add(cylinder(0.07, 3.3, MATS.steel(), -2.55, G + 1.95, 1.6, 8));
  const smoke = makeSmoke(0xffffff, 8, { rise: 0.9, spread: 0.6, size: 1.2, life: 3.2 });
  smoke.position.set(-1.7, G + 7.9, -1.1);
  g.add(smoke);
  // a pallet of boxes round the back
  g.add(box(1.2, 0.14, 1.0, mat(0xc79a62), -3.35, G + 0.07, 0.8));
  for (const [x, y, zz] of [[-3.55, 0.3, 0.6], [-3.1, 0.3, 1.0], [-3.35, 0.75, 0.8]]) g.add(box(0.55, 0.45, 0.55, cardboard(), x, G + y, zz));
  shadows(g);
  bake(g);
  return { group: g, smoke, outfeed: new THREE.Vector3(3.6, G + 1.4, 0) };
}

// =====================================================================
// a data-centre tower (broker)
// =====================================================================
export function buildBroker(color, seed, G) {
  const g = new THREE.Group();
  const f = tex.facade(6, 12, seed);
  const facadeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0.6,
    roughness: 0.25, metalness: 0.2, envMapIntensity: 1.0,
  });
  const H = 8.6;
  g.add(box(4.6, 0.5, 4.6, MATS.concrete(), 0, G + 0.25, 0));
  g.add(box(3.6, H, 3.6, facadeMat, 0, G + 0.5 + H / 2, 0));
  const steel = MATS.steel();
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) g.add(box(0.16, H, 0.16, steel, x, G + 0.5 + H / 2, z));
  const bands = [];
  for (let y = 0.5 + 1.43; y < 0.5 + H; y += 1.43) bands.push([0, G + y, 0]);
  g.add(instanced(new THREE.BoxGeometry(3.66, 0.05, 3.66), MATS.darkSteel(), bands));
  // crown with an LED band in the broker's colour
  const top = G + 0.5 + H;
  g.add(box(3.9, 0.7, 3.9, MATS.darkSteel(), 0, top + 0.35, 0));
  const crownMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: 0.4 });
  g.add(box(3.94, 0.14, 3.94, crownMat, 0, top + 0.2, 0));
  // roof plant
  const gr = tex.grille().map;
  const unitMats = [steel, steel, mat(0xffffff, { map: gr }), steel, steel, steel];
  for (const [x, z] of [[-0.8, -0.7], [0.7, -0.7]]) {
    const u = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), unitMats);
    u.position.set(x, top + 1.0, z);
    g.add(u);
  }
  g.add(cylinder(0.05, 2.6, steel, 1.1, top + 2.0, 1.0, 8));
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 3, roughness: 0.4 });
  const antenna = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), antennaMat);
  antenna.position.set(1.1, top + 3.35, 1.0);
  g.add(antenna);
  // the warning light shown when it is down
  const warnMat = new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff6a00, emissiveIntensity: 5, roughness: 0.4 });
  const warn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.35, 16), warnMat);
  warn.position.set(-0.2, top + 0.9, 1.0);
  warn.visible = false;
  warn.userData.keep = true;
  g.add(warn);
  // entrance
  g.add(box(1.4, 2.0, 0.05, MATS.darkGlass(), 0, G + 1.5, 1.83));
  g.add(box(2.2, 0.12, 1.0, MATS.darkSteel(), 0, G + 2.65, 2.2));
  const smoke = makeSmoke(0x2a2a2a, 12, { rise: 1.1, spread: 0.8, size: 1.6, life: 3 });
  smoke.position.set(0, top + 0.8, 0);
  smoke.userData.active = false;
  g.add(smoke);
  shadows(g);
  bake(g);
  return { group: g, facadeMat, crownMat, antennaMat, warn, smoke, height: top + 3.5, roofPoint: new THREE.Vector3(0, top + 0.2, 1.97) };
}

// =====================================================================
// a box truck (consumer); its cab faces -x
// =====================================================================
const tyreGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24);
const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 16);

export function buildTruck(color, text, G) {
  const g = new THREE.Group();
  const paint = mat(color);
  const white = mat(0xffffff);
  g.add(box(4.4, 0.28, 1.2, MATS.darkSteel(), 0.1, G + 0.72, 0));
  // cargo box with the company's name on both sides
  g.add(rbox(2.95, 2.05, 1.95, 0.06, paint, 0.78, G + 1.95, 0));
  for (const s of [-1, 1]) {
    const decal = makeTextPlane(text, { height: 0.55, fontSize: 56, bg: 'rgba(0,0,0,0)', fg: '#ffffff' });
    decal.scale.setScalar(Math.min(1, 2.5 / decal.userData.width));
    decal.position.set(0.78, G + 2.05, s * 0.985);
    if (s < 0) decal.rotation.y = Math.PI;
    g.add(decal);
  }
  g.add(box(0.03, 1.9, 0.02, MATS.darkSteel(), 2.27, G + 1.95, 0));
  for (const s of [-1, 1]) g.add(box(0.06, 0.1, 0.12, MATS.chrome(), 2.28, G + 1.95, s * 0.3));
  g.add(box(0.06, 0.12, 0.22, MATS.glow(0xff1a1a, 2), 2.27, G + 1.05, 0.75));
  g.add(box(0.06, 0.12, 0.22, MATS.glow(0xff1a1a, 2), 2.27, G + 1.05, -0.75));
  // cab
  g.add(rbox(1.4, 1.65, 1.9, 0.16, white, -1.45, G + 1.55, 0));
  g.add(rbox(0.55, 0.75, 1.8, 0.1, white, -2.25, G + 1.12, 0));
  const glass = MATS.darkGlass();
  const ws = box(0.04, 0.72, 1.62, glass, -2.16, G + 1.95, 0);
  ws.rotation.z = -0.18;
  g.add(ws);
  for (const s of [-1, 1]) g.add(box(0.8, 0.6, 0.03, glass, -1.5, G + 2.0, s * 0.955));
  const grille = mat(0xffffff, { map: textures.grille().map });
  g.add(box(0.04, 0.4, 1.0, grille, -2.53, G + 1.15, 0));
  for (const s of [-1, 1]) g.add(box(0.05, 0.18, 0.3, MATS.glow(0xfffbe8, 2.2), -2.53, G + 1.1, s * 0.68));
  g.add(box(0.2, 0.22, 1.95, MATS.chrome(), -2.58, G + 0.8, 0));
  for (const s of [-1, 1]) {
    g.add(box(0.05, 0.05, 0.35, MATS.darkSteel(), -1.95, G + 2.1, s * 1.1));
    g.add(box(0.06, 0.38, 0.14, MATS.darkSteel(), -1.95, G + 2.05, s * 1.3));
  }
  // wheels: one front axle, two rear
  for (const x of [-1.55, 1.0, 1.75]) {
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(tyreGeo, MATS.rubber());
      t.rotation.x = Math.PI / 2;
      t.position.set(x, G + 0.42, s * 0.85);
      const h = new THREE.Mesh(hubGeo, MATS.steel());
      h.rotation.x = Math.PI / 2;
      h.position.copy(t.position);
      g.add(t, h);
    }
    g.add(box(0.95, 0.06, 2.05, MATS.darkSteel(), x, G + 0.95, 0));
  }
  shadows(g);
  return bake(g);
}

/** A committed-offset flag: a steel pole with waving cloth. Call wave(t) each frame. */
export function buildFlag(color) {
  const g = new THREE.Group();
  g.add(cylinder(0.03, 1.7, MATS.chrome(), 0, 0.85, 0, 8));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), MATS.chrome()).translateY(1.72));
  const geo = new THREE.PlaneGeometry(0.62, 0.4, 10, 3);
  geo.translate(0.31, 1.45, 0);
  const base = geo.attributes.position.array.slice();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7, emissive: color, emissiveIntensity: 0.25 }));
  g.add(cloth);
  g.userData.keep = true;
  g.wave = (t, phase) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      pos.array[i * 3 + 2] = Math.sin(x * 9 - t * 6 + phase) * 0.06 * x * 2;
    }
    pos.needsUpdate = true;
  };
  shadows(g);
  return g;
}
