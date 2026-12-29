// The 3D models of the S3 Storage district, all built from code in a bright cartoon style: the warehouse floor with
// its painted bucket zone, shelf racks (one per key prefix), cardboard boxes (objects), delete markers, the app
// server's desk and its trolley, the pass gate (the S3 front door), the multipart bench, the cold back room, the
// expiry bin, the event worker's hut, the street door the visitors come in by, and the visitors themselves.
// Generic shapes only: no product logos.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

// =====================================================================
// small moving things: boxes (objects), delete markers, parts, visitors
// =====================================================================
const boxGeo = new RoundedBoxGeometry(0.8, 0.7, 0.8, 2, 0.04);

/** The cardboard of a box, with tape in its prefix's colour (shared: one material per colour). */
export function boxMaterial(color) {
  return mat(0xffffff, { map: tex.parcel(color).map });
}

/** A cardboard box: one object (or one older version, scaled down). */
export function makeBox(color) {
  const m = new THREE.Mesh(boxGeo, boxMaterial(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const markerGeo = new THREE.BoxGeometry(0.8, 0.12, 0.8);
const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6);
const pennantGeo = new THREE.BufferGeometry();
pennantGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.35, 0, 0.36, 0.22, 0, 0, 0.1, 0], 3));
pennantGeo.computeVertexNormals();

/** A delete marker: a red plate with a little red flag. It takes the place of the box, but the old box is kept. */
export function makeMarker() {
  const g = new THREE.Group();
  const red = mat(0xe5484d, { emissive: 0xe5484d, emissiveIntensity: 0.25 });
  g.add(new THREE.Mesh(markerGeo, red));
  const pole = new THREE.Mesh(poleGeo, MATS.chrome());
  pole.position.y = 0.4;
  g.add(pole);
  const flag = new THREE.Mesh(pennantGeo, mat(0xe5484d, { side: THREE.DoubleSide }));
  flag.position.y = 0.4;
  g.add(flag);
  g.userData.keep = true;
  return g;
}

const bodyGeo = new THREE.CylinderGeometry(0.3, 0.36, 1.0, 14);
const headGeo = new THREE.SphereGeometry(0.27, 14, 10);
const capGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.1, 14);
const carryGeo = new RoundedBoxGeometry(0.5, 0.42, 0.5, 2, 0.03);

/** A visitor (a browser or app user): a round body, a head and a cap, carrying a box when `carry` is shown. */
export function makeVisitor(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, mat(color));
  body.position.y = 0.6;
  const head = new THREE.Mesh(headGeo, mat(0xffd9b8));
  head.position.y = 1.38;
  const cap = new THREE.Mesh(capGeo, mat(color));
  cap.position.y = 1.6;
  const carry = new THREE.Mesh(carryGeo, mat(0xffffff, { map: tex.cardboard().map }));
  carry.position.set(0, 0.95, 0.38);
  carry.visible = false;
  g.add(body, head, cap, carry);
  g.carry = carry;
  g.userData.keep = true;
  shadows(g);
  return g;
}

/** The app server's own trolley: a flat cart with a handle. It carries boxes only in "through the server" mode. */
export function makeTrolley() {
  const g = new THREE.Group();
  g.add(box(1.3, 0.12, 0.9, MATS.paintedSteel(0x2f7de1), 0, 0.42, 0));
  for (const [x, z] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.35], [0.5, 0.35]]) {
    const w = cylinder(0.14, 0.08, MATS.rubber(), x, 0.18, z, 12);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  g.add(box(0.06, 0.9, 0.8, MATS.darkSteel(), -0.66, 0.85, 0));
  const load = makeBox(0xffb300);
  load.position.set(0.1, 0.83, 0);
  load.visible = false;
  g.add(load);
  g.load = load;
  g.userData.keep = true;
  shadows(g);
  return g;
}

// =====================================================================
// ground: concrete, the painted bucket zone and the walking lines
// =====================================================================
export function buildGround(G, zone) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.receiveShadow = true;
  floor.userData.noShadow = true;
  g.add(floor);
  // the bucket: a painted blue floor with a low curb, open at the pass gate
  const [x0, z0, x1, z1] = zone;
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat(0x9cc8f5));
  paint.rotation.x = -Math.PI / 2;
  paint.position.set((x0 + x1) / 2, G + 0.012, (z0 + z1) / 2);
  paint.receiveShadow = true;
  paint.userData.noShadow = true;
  g.add(paint);
  const curb = mat(0x2f7de1);
  g.add(box(x1 - x0, 0.25, 0.2, curb, (x0 + x1) / 2, G + 0.12, z0));
  g.add(box(x1 - x0, 0.25, 0.2, curb, (x0 + x1) / 2, G + 0.12, z1));
  g.add(box(0.2, 0.25, z1 - z0, curb, x1, G + 0.12, (z0 + z1) / 2));
  // the left side has the gate gap between z -3.6 and -0.4
  g.add(box(0.2, 0.25, -3.6 - z0, curb, x0, G + 0.12, (z0 - 3.6) / 2));
  g.add(box(0.2, 0.25, z1 + 0.4, curb, x0, G + 0.12, (z1 - 0.4) / 2));
  // yellow walking lines: street door → desk → gate
  const yellow = mat(0xffc21a);
  for (const [w, d, x, z] of [[11, 0.15, -22.5, 8.2], [0.15, 10, -17, 3.2], [5.5, 0.15, -14.2, -1.8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), yellow);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, G + 0.02, z);
    m.userData.noShadow = true;
    g.add(m);
  }
  return bake(g);
}

// =====================================================================
// a shelf rack along x (one key prefix); boxes sit on the lower shelf, older versions on the top one
// =====================================================================
export function buildRack(G, x0, x1, z, color) {
  const g = new THREE.Group();
  const steel = MATS.paintedSteel(0x5a6b82), wood = mat(0xd8b07a);
  const L = x1 - x0, cx = (x0 + x1) / 2;
  for (let x = x0; x <= x1 + 0.01; x += L / 4) for (const s of [-1, 1]) g.add(box(0.1, 2.5, 0.1, steel, x, G + 1.25, z + s * 0.5));
  g.add(box(L + 0.2, 0.1, 1.15, wood, cx, G + 0.95, z));
  g.add(box(L + 0.2, 0.1, 1.15, wood, cx, G + 2.15, z));
  g.add(box(L + 0.2, 0.08, 1.15, wood, cx, G + 0.25, z));
  // a stripe in the prefix's colour along the shelf fronts
  const stripe = mat(color, { emissive: color, emissiveIntensity: 0.4 });
  g.add(box(L + 0.2, 0.1, 0.04, stripe, cx, G + 0.95, z + 0.6));
  g.add(box(L + 0.2, 0.1, 0.04, stripe, cx, G + 2.15, z + 0.6));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the app server's desk (it signs the passes); the counter faces +x
// =====================================================================
export function buildDesk(G) {
  const g = new THREE.Group();
  const wall = mat(0x14a697), wood = mat(0xb8743f);
  g.add(box(5, 0.3, 5, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(0.3, 3.4, 5, wall, -2.35, G + 2.0, 0));
  for (const s of [-1, 1]) g.add(box(4.7, 3.4, 0.3, wall, 0, G + 2.0, s * 2.35));
  g.add(box(5.2, 0.25, 5.2, mat(0xffffff), 0, G + 3.8, 0));
  // the counter, with a pass printer on it
  g.add(box(1.1, 1.1, 4, wood, 1.6, G + 0.85, 0));
  g.add(box(1.2, 0.08, 4.2, mat(0x8a5a33), 1.6, G + 1.44, 0));
  g.add(rbox(0.7, 0.4, 0.6, 0.05, mat(0x3a4150), 1.55, G + 1.68, -1.2));
  g.add(box(0.5, 0.02, 0.3, mat(0xfff6c8), 1.9, G + 1.9, -1.2));
  // a server rack in the back corner: the app itself
  g.add(box(0.9, 2.4, 0.9, mat(0x2a2f3a), -1.6, G + 1.5, -1.6));
  for (let y = 0.6; y < 2.6; y += 0.4) g.add(box(0.7, 0.05, 0.02, MATS.glow(0x2fb36d, 1.6), -1.6, G + y, -1.14));
  // the clerk
  const clerk = new THREE.Group();
  clerk.add(cylinder(0.4, 1.2, mat(0x3f7fd0), 0, G + 0.9, 0, 16));
  clerk.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), mat(0xffd9b8)).translateY(G + 1.82));
  clerk.position.set(0.3, 0, 0.4);
  clerk.userData.keep = true;
  g.add(clerk);
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.6 });
  nightGlow(lampMat, 1.6);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), lampMat).translateX(1.6).translateY(G + 3.2));
  shadows(g);
  bake(g);
  return { group: g, clerk, lampMat };
}

// =====================================================================
// the pass gate (the S3 front door): two posts, an arm and a lamp that flashes green or red
// =====================================================================
export function buildGate(G) {
  const g = new THREE.Group();
  const steel = MATS.paintedSteel(0x2f7de1);
  for (const z of [-1.6, 1.6]) {
    g.add(box(0.5, 1.2, 0.5, steel, 0, G + 0.6, z));
    g.add(box(0.3, 4.6, 0.3, MATS.darkSteel(), 0, G + 2.3, z));
  }
  g.add(box(0.3, 0.3, 3.5, MATS.darkSteel(), 0, G + 4.6, 0));
  // the arm swings up to let a visitor through
  const arm = new THREE.Group();
  arm.add(box(0.12, 0.12, 2.8, mat(0xffffff), 0, 0, 1.4));
  for (let i = 0; i < 4; i++) arm.add(box(0.13, 0.13, 0.3, mat(0xe5484d), 0, 0, 0.35 + i * 0.7));
  arm.position.set(0.3, G + 1.0, -1.45);
  arm.userData.keep = true;
  g.add(arm);
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.2 });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), lampMat).translateY(G + 1.4).translateZ(-1.6));
  shadows(g);
  bake(g);
  return { group: g, arm, lampMat };
}

// =====================================================================
// the multipart bench: six numbered part slots along x, and a lamp
// =====================================================================
export function buildBench(G, x0, n, slot) {
  const g = new THREE.Group();
  const wood = mat(0xc79a62);
  const L = n * slot;
  g.add(box(L + 0.4, 0.15, 1.4, wood, x0 + L / 2 - slot / 2, G + 1.0, 0));
  for (const x of [x0 - slot / 2, x0 + L - slot / 2]) for (const s of [-1, 1]) g.add(box(0.12, 1.0, 0.12, MATS.darkSteel(), x, G + 0.5, s * 0.6));
  for (let i = 0; i < n; i++) g.add(box(slot - 0.25, 0.02, 1.0, mat(0xfff6dd), x0 + i * slot, G + 1.085, 0));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the cold back room: an icy blue shed, open at the front (+z), with one shelf inside
// =====================================================================
export function buildColdRoom(G, w) {
  const g = new THREE.Group();
  const ice = mat(0xbfe3ff), frame = mat(0x5aa9e6);
  g.add(box(w, 0.3, 5, mat(0xe8f4ff), 0, G + 0.15, 0));
  g.add(box(w, 4, 0.3, ice, 0, G + 2.15, -2.35));
  for (const s of [-1, 1]) g.add(box(0.3, 4, 5, ice, s * (w / 2 - 0.15), G + 2.15, 0));
  g.add(box(w + 0.4, 0.3, 5.4, frame, 0, G + 4.3, 0));
  // icicles along the front edge
  for (let x = -w / 2 + 0.6; x < w / 2; x += 0.9) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5 + ((x * 7) % 3) * 0.1, 6), mat(0xffffff));
    c.rotation.x = Math.PI;
    c.position.set(x, G + 3.9, 2.55);
    g.add(c);
  }
  shadows(g);
  return bake(g);
}

/** The expiry bin: a skip with hazard stripes, where expired boxes and aborted parts drop. */
export function buildBin(G) {
  const g = new THREE.Group();
  const side = MATS.paintedSteel(0x5a6b82);
  const hz = mat(0xffffff, { map: tex.hazard().map });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 1.8), [side, side, MATS.darkSteel(), side, hz, side]).translateY(G + 0.65));
  g.add(box(2.2, 0.05, 1.6, mat(0x1a1d24), 0, G + 1.31, 0));
  shadows(g);
  return g;
}

/** The worker's hut (it gets an event for each new upload and makes a thumbnail), with a bell over the door. */
export function buildHut(G) {
  const g = new THREE.Group();
  g.add(box(4, 0.25, 3.6, MATS.concrete(), 0, G + 0.12, 0));
  g.add(rbox(3.2, 2.6, 2.8, 0.1, mat(0xff9f1c), 0, G + 1.55, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.3, 4), mat(0x8e5cf7));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, G + 3.5, 0);
  g.add(roof);
  g.add(box(0.06, 1.9, 1.1, mat(0x2a2f3a), -1.62, G + 1.2, 0));
  const bellMat = ownMat(0xf5b800, { emissive: 0xf5b800, emissiveIntensity: 0.4 });
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 14, 1, true), bellMat);
  bell.position.set(-1.8, G + 2.6, 0);
  bell.userData.keep = true;
  g.add(bell);
  shadows(g);
  bake(g);
  return { group: g, bell, bellMat };
}

/** The street door in the left fence, where the visitors come in. */
export function buildStreetDoor(G) {
  const g = new THREE.Group();
  const steel = MATS.paintedSteel(0xff7a45);
  for (const z of [-1.8, 1.8]) g.add(box(0.4, 3.6, 0.4, steel, 0, G + 1.8, z));
  g.add(box(0.5, 0.5, 4.0, steel, 0, G + 3.6, 0));
  shadows(g);
  return bake(g);
}

/** The lifecycle clock: a round face on a post, with one hand that turns as the days pass. */
export function buildClock(G) {
  const g = new THREE.Group();
  g.add(cylinder(0.12, 4, MATS.darkSteel(), 0, G + 2, 0, 10));
  const face = cylinder(0.9, 0.12, mat(0xfff8e6), 0, G + 4.6, 0.1, 28);
  face.rotation.x = Math.PI / 2;
  g.add(face);
  const rim = cylinder(0.98, 0.1, mat(0x8e5cf7), 0, G + 4.6, 0.04, 28);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hand = new THREE.Group();
  hand.add(box(0.08, 0.75, 0.04, mat(0x24324a), 0, 0.33, 0));
  hand.position.set(0, G + 4.6, 0.2);
  hand.userData.keep = true;
  g.add(hand);
  shadows(g);
  bake(g);
  return { group: g, hand };
}
