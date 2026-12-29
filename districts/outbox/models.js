// The 3D models of the Outbox · CDC district, all built from code in a bright cartoon style: the clerk's office (the
// order service), the big notebook on its desk (the database: orders and outbox pages), the carbon-copy roll (the
// write-ahead log), the courier's hut (the relay / Debezium), the post belts (a Kafka topic) and the warehouse (a consumer).
// Generic shapes only: no product logos.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

// =====================================================================
// small moving things: notes (events), slips (table rows), log records
// =====================================================================
const noteGeo = new RoundedBoxGeometry(0.85, 0.12, 0.6, 2, 0.03);
const flapGeo = new THREE.BufferGeometry();
flapGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.42, 0.065, -0.29, 0.42, 0.065, -0.29, 0, 0.065, 0.08], 3));
flapGeo.computeVertexNormals();
const sealGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16);
const paperMat = mat(0xfffaf0);
const flapMat = mat(0xead9b0, { side: THREE.DoubleSide });

/** A sealed envelope: one event. The wax seal is in its order's colour; `seal` can be recoloured (e.g. when read). */
export function makeNote(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(noteGeo, paperMat);
  body.castShadow = true;
  g.add(body, new THREE.Mesh(flapGeo, flapMat));
  const seal = ownMat(color, { emissive: color, emissiveIntensity: 0.25 });
  const s = new THREE.Mesh(sealGeo, seal);
  s.position.set(0, 0.08, 0.02);
  g.add(s);
  g.seal = seal;
  return g;
}

const slipGeo = new THREE.BoxGeometry(2.6, 0.03, 0.42);
/** A line on a notebook page (one table row): paper with a coloured stripe at its start. Recolour with setColor. */
export function makeSlip() {
  const g = new THREE.Group();
  const stripe = ownMat(0xffffff);
  const paper = ownMat(0xfffdf6);
  g.add(new THREE.Mesh(slipGeo, paper));
  g.add(box(0.36, 0.035, 0.42, stripe, -1.12, 0.005, 0));
  g.setColor = (c, line = 0xfffdf6) => { stripe.color.setHex(c); paper.color.setHex(line); };
  g.userData.keep = true;
  return g;
}

const tileGeo = new RoundedBoxGeometry(1.05, 0.14, 0.9, 2, 0.03);
/** A record on the log roll. */
export function makeTile() {
  const m = new THREE.Mesh(tileGeo, ownMat(0xe8e2d0));
  m.castShadow = true;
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
  // a red carpet path that the notes follow: office → notebook → courier → belts → warehouse
  const carpet = mat(0xc94a3f);
  for (const [w, d, x, z] of [[8, 1.4, -17, 4.5], [1.4, 15, 0, -2.5], [26, 1.4, 12, 6], [12, 1.4, -7, -14.5]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), carpet);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, G + 0.015, z);
    m.receiveShadow = true;
    m.userData.noShadow = true;
    g.add(m);
  }
  return bake(g);
}

// =====================================================================
// the clerk's office (the order service); the counter faces +x
// =====================================================================
export function buildOffice(G) {
  const g = new THREE.Group();
  const wood = mat(0xb8743f), cream = mat(0xfff1d0), red = mat(0xd8312c);
  g.add(box(6, 0.3, 6, MATS.concrete(), 0, G + 0.15, 0));
  // back wall and side walls, open at the front (+x)
  g.add(box(0.3, 3.6, 6, cream, -2.85, G + 2.1, 0));
  for (const s of [-1, 1]) g.add(box(5.7, 3.6, 0.3, cream, 0, G + 2.1, s * 2.85));
  // striped awning
  for (let i = 0; i < 6; i++) g.add(box(1.4, 0.14, 1.0, i % 2 ? mat(0xffffff) : red, 2.9, G + 3.75 - 0.0, -2.5 + i * 1.0));
  g.add(box(6.2, 0.25, 6.2, wood, 0, G + 4.0, 0));
  // the counter with a ledger stand and an inkpot
  g.add(box(1.2, 1.1, 4.6, wood, 1.8, G + 0.85, 0));
  g.add(box(1.3, 0.08, 4.8, mat(0x8a5a33), 1.8, G + 1.44, 0));
  g.add(cylinder(0.12, 0.2, mat(0x1d2742), 1.7, G + 1.58, 1.6, 12));
  // the clerk: a round body, a head, a green visor
  const clerk = new THREE.Group();
  clerk.add(cylinder(0.42, 1.2, mat(0x3f7fd0), 0, G + 0.9, 0, 16));
  clerk.add(new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), mat(0xffd9b8)).translateY(G + 1.85));
  clerk.add(cylinder(0.4, 0.06, mat(0x2fb36d), 0.12, G + 2.08, 0, 16));
  clerk.position.set(0.4, 0, 0);
  clerk.userData.keep = true;
  g.add(clerk);
  // a lamp over the counter (its colour shows how the clerk writes)
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.6 });
  nightGlow(lampMat, 1.6);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), lampMat).translateX(1.8).translateY(G + 3.3));
  shadows(g);
  bake(g);
  return { group: g, clerk, lampMat };
}

// =====================================================================
// the notebook on its desk (the database): left page = orders, right page = outbox
// =====================================================================
export function buildLedger(G) {
  const g = new THREE.Group();
  const wood = mat(0x8a5a33), cover = mat(0x7a2a2a), page = mat(0xfffbef);
  // the desk
  g.add(box(8.6, 0.2, 5.6, wood, 0, G + 1.2, 0));
  for (const [x, z] of [[-4, -2.5], [4, -2.5], [-4, 2.5], [4, 2.5]]) g.add(box(0.3, 1.1, 0.3, wood, x, G + 0.55, z));
  // the open book: two covers and two thick page blocks, with a spine
  for (const s of [-1, 1]) {
    g.add(box(3.9, 0.08, 5.0, cover, s * 2.0, G + 1.34, 0));
    g.add(box(3.7, 0.22, 4.8, page, s * 1.95, G + 1.49, 0));
  }
  g.add(cylinder(0.18, 5.0, cover, 0, G + 1.45, 0, 12).rotateX(Math.PI / 2));
  // page headers: blue for orders, purple for outbox
  g.add(box(3.5, 0.03, 0.4, mat(0x2f7de1), -1.95, G + 1.61, -2.15));
  g.add(box(3.5, 0.03, 0.4, mat(0x8e5cf7), 1.95, G + 1.61, -2.15));
  // a quill in a pot
  g.add(cylinder(0.18, 0.35, mat(0x1d2742), 4.0, G + 1.48, 2.3, 12));
  const quill = box(0.06, 1.1, 0.2, mat(0xffffff), 4.0, G + 2.0, 2.3);
  quill.rotation.z = 0.35;
  g.add(quill);
  // the transaction frame: a glowing ring round both pages, flashed green on COMMIT and red on ROLLBACK
  const frameMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 0, transparent: true, opacity: 0 });
  const frame = new THREE.Group();
  for (const s of [-1, 1]) {
    frame.add(box(8.2, 0.08, 0.1, frameMat, 0, G + 1.7, s * 2.6));
    frame.add(box(0.1, 0.08, 5.3, frameMat, s * 4.1, G + 1.7, 0));
  }
  frame.userData.keep = true;
  g.add(frame);
  shadows(g);
  bake(g);
  return { group: g, frameMat, top: G + 1.62 };
}

// =====================================================================
// the carbon-copy roll (the write-ahead log): a strip of paper between two rollers, along x
// =====================================================================
export function buildScroll(G, x0, x1) {
  const g = new THREE.Group();
  const L = x1 - x0, cx = (x0 + x1) / 2;
  const steel = MATS.darkSteel();
  g.add(box(L + 1.6, 0.16, 1.6, mat(0x5a6577), cx, G + 0.95, 0));
  for (let x = x0 - 0.6; x <= x1 + 0.61; x += 2.4) for (const s of [-1, 1]) g.add(box(0.12, 0.9, 0.12, steel, x, G + 0.45, s * 0.65));
  g.add(box(L + 0.6, 0.04, 1.2, mat(0xfffdf4), cx, G + 1.05, 0));
  for (const x of [x0 - 0.7, x1 + 0.7]) {
    const r = cylinder(0.32, 1.4, mat(0xfff3d6), x, G + 1.3, 0, 20);
    r.rotation.x = Math.PI / 2;
    g.add(r);
    const axle = cylinder(0.08, 1.7, steel, x, G + 1.3, 0, 8);
    axle.rotation.x = Math.PI / 2;
    g.add(axle);
  }
  shadows(g);
  return bake(g);
}

/** A bookmark on the log roll: a pole with a pennant (the stored offset), or a pointer (the read position). */
export function buildMarker(color, kind = 'flag') {
  const g = new THREE.Group();
  const m = ownMat(color, { emissive: color, emissiveIntensity: 0.5 });
  if (kind === 'flag') {
    g.add(cylinder(0.035, 1.6, MATS.chrome(), 0, 0.8, 0, 8));
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.6, -0.2), new THREE.Vector2(0, -0.4)]);
    const p = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.4 }));
    p.position.y = 1.6;
    g.add(p);
  } else {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 12), m);
    cone.rotation.x = Math.PI;
    cone.position.y = 0.25;
    g.add(cone);
  }
  g.userData.keep = true;
  shadows(g);
  return g;
}

// =====================================================================
// the courier's hut (the relay / Debezium connector), with the courier and a status lamp
// =====================================================================
export function buildHut(G) {
  const g = new THREE.Group();
  const wall = mat(0x4f8ef7), roof = mat(0xff9f1c);
  g.add(box(4, 0.25, 3.6, MATS.concrete(), 0, G + 0.12, 0));
  g.add(rbox(3.2, 2.6, 2.8, 0.1, wall, 0, G + 1.55, -0.2));
  const r = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.3, 4), roof);
  r.rotation.y = Math.PI / 4;
  r.position.set(0, G + 3.5, -0.2);
  g.add(r);
  g.add(box(1.1, 1.9, 0.06, mat(0x2a2f3a), 0, G + 1.2, 1.22));
  // a little cart with a parcel basket
  g.add(box(1.2, 0.5, 0.8, mat(0xd8312c), 2.4, G + 0.75, 0.6));
  for (const s of [-1, 1]) {
    const w = cylinder(0.28, 0.1, MATS.rubber(), 2.4 + s * 0.4, G + 0.35, 1.05, 16);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  // the courier: a figure with a cap, who bobs as he works
  const courier = new THREE.Group();
  courier.add(cylinder(0.34, 1.0, mat(0xffc233), 0, G + 0.75, 0, 16));
  courier.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat(0xe0a878)).translateY(G + 1.55));
  courier.add(cylinder(0.32, 0.14, mat(0xd8312c), 0, G + 1.78, 0, 16));
  courier.add(box(0.5, 0.05, 0.25, mat(0xd8312c), 0.2, G + 1.73, 0.15));
  courier.position.set(-1.0, 0, 1.6);
  courier.userData.keep = true;
  g.add(courier);
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 2 });
  nightGlow(lampMat, 2);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), lampMat).translateY(G + 4.3).translateZ(-0.2));
  shadows(g);
  bake(g);
  return { group: g, courier, lampMat };
}

// =====================================================================
// a post belt (one partition of the topic), along x
// =====================================================================
export function buildBelt(z, x0, x1, G, color) {
  const g = new THREE.Group();
  const L = x1 - x0, cx = (x0 + x1) / 2;
  for (let x = x0; x <= x1 + 0.01; x += 2) for (const s of [-1, 1]) g.add(box(0.1, 0.95, 0.1, MATS.darkSteel(), x, G + 0.5, z + s * 0.6));
  for (const s of [-1, 1]) g.add(box(L + 0.6, 0.26, 0.08, mat(0xe3e9f1), cx, G + 1.0, z + s * 0.68));
  const ledMat = ownMat(color, { emissive: color, emissiveIntensity: 1.6 });
  for (const s of [-1, 1]) g.add(box(L + 0.4, 0.05, 0.03, ledMat, cx, G + 0.93, z + s * 0.725));
  const rub = tex.rubber();
  const belt = box(L + 0.5, 0.05, 1.25, new THREE.MeshToonMaterial({ color: 0xffffff, map: withRepeat(rub.map, L / 0.7, 1) }), cx, G + 1.1, z);
  belt.userData.keep = true;
  g.add(belt);
  for (const x of [x0 - 0.2, x1 + 0.2]) {
    const d = cylinder(0.16, 1.3, MATS.steel(), x, G + 1.0, z, 16);
    d.rotation.x = Math.PI / 2;
    g.add(d);
  }
  shadows(g);
  bake(g);
  return { group: g, belt, ledMat };
}

// =====================================================================
// the warehouse (a consumer); its loading dock faces -x
// =====================================================================
export function buildWarehouse(G) {
  const g = new THREE.Group();
  const cor = tex.corrugated();
  const side = mat(0x2fb36d, { map: withRepeat(cor.map, 3, 1) });
  g.add(box(7, 0.3, 8, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(5.5, 4.2, 7, side, 0.6, G + 2.4, 0));
  // a curved roof made of a half cylinder
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 7.2, 24, 1, false, 0, Math.PI), mat(0xe3e9f1));
  roof.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  roof.position.set(0.6, G + 4.5, 0);
  g.add(roof);
  const rd = tex.rollerDoor();
  for (const z of [-1.8, 1.8]) g.add(box(0.06, 2.6, 2.4, mat(0xffffff, { map: rd.map }), -2.18, G + 1.6, z));
  g.add(box(1.6, 0.9, 7.4, mat(0x5a6577), -2.9, G + 0.45, 0));
  // stacks of shipped boxes beside it
  const card = mat(0xffffff, { map: tex.cardboard().map });
  for (const [x, y, z] of [[2.5, 0.6, 4.4], [3.3, 0.6, 4.4], [2.9, 1.3, 4.4]]) g.add(box(0.7, 0.7, 0.7, card, x, G + y, z));
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 2 });
  nightGlow(lampMat, 2);
  g.add(box(0.2, 0.5, 0.5, lampMat, -2.2, G + 3.4, 0));
  shadows(g);
  bake(g);
  return { group: g, lampMat };
}
