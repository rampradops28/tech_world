// The 3D models of the OAuth2 · JWT district, all built from code in a bright cartoon style: the passport office (the
// authorization server), the public notice board of seals (the JWKS), the guarded buildings (APIs), visitors with a
// passport over their head, the courier robot, and the small things that fly about (claim tickets, refresh vouchers).
// Generic shapes only: no product logos.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

// =====================================================================
// small moving things
// =====================================================================
const bookGeo = new RoundedBoxGeometry(0.62, 0.82, 0.12, 2, 0.04);
const crestGeo = new THREE.TorusGeometry(0.12, 0.025, 6, 16);
export const PASS_MATS = { ok: mat(0x22408a), expired: mat(0x8f96a3), forged: mat(0x5b2a6e), exchanged: mat(0xd9822b) };
const goldMat = MATS.glow(0xf5c542, 0.6);

/** A passport booklet standing up: one access token. Swap `mesh.cover.material` for PASS_MATS.expired etc. */
export function makeBooklet() {
  const g = new THREE.Group();
  const cover = new THREE.Mesh(bookGeo, PASS_MATS.ok);
  const crest = new THREE.Mesh(crestGeo, goldMat);
  crest.position.set(0, 0.08, 0.07);
  g.add(cover, crest);
  g.cover = cover;
  return g;
}

const ticketGeo = new THREE.BoxGeometry(0.55, 0.06, 0.34);
/** A claim ticket (an authorization code): yellow card. */
export function makeTicket() { return new THREE.Mesh(ticketGeo, mat(0xffd54f, { emissive: 0xffb300, emissiveIntensity: 0.3 })); }
/** A refresh voucher on its way to the token window: a teal card. */
export function makeVoucher() { return new THREE.Mesh(ticketGeo, mat(0x4dd0e1, { emissive: 0x00acc1, emissiveIntensity: 0.3 })); }

// =====================================================================
// people
// =====================================================================
const bodyGeo = new THREE.CylinderGeometry(0.32, 0.42, 1.1, 14);
const headGeo = new THREE.SphereGeometry(0.3, 16, 12);
const legGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.55, 8);
const capGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.14, 16);
const brimGeo = new THREE.BoxGeometry(0.5, 0.04, 0.24);
const skin = mat(0xf2c7a0), trousers = mat(0x34405a);

/**
 * A cartoon person facing +x, feet at y = 0 (add groundY). `hat` adds a cap in that colour, `mask` a dark band.
 * `bob(t)` makes it step while walking.
 */
export function makePerson(color, { hat = null, mask = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, mat(color));
  body.position.y = 1.08;
  const head = new THREE.Mesh(headGeo, skin);
  head.position.y = 1.95;
  const legs = [-0.15, 0.15].map((z) => { const l = new THREE.Mesh(legGeo, trousers); l.position.set(0, 0.3, z); return l; });
  g.add(body, head, ...legs);
  if (hat !== null) {
    const cap = new THREE.Mesh(capGeo, mat(hat));
    cap.position.y = 2.22;
    const brim = new THREE.Mesh(brimGeo, mat(hat));
    brim.position.set(0.25, 2.17, 0);
    g.add(cap, brim);
  }
  if (mask) g.add(box(0.12, 0.12, 0.5, mat(0x1b1b24), 0.24, 1.98, 0));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.bob = (t, moving) => {
    legs[0].position.x = moving ? Math.sin(t * 10) * 0.12 : 0;
    legs[1].position.x = moving ? -Math.sin(t * 10) * 0.12 : 0;
    body.position.y = 1.08 + (moving ? Math.abs(Math.sin(t * 10)) * 0.05 : 0);
  };
  return g;
}

/** The courier robot (a service with client credentials): a small cart with a round head and an antenna. */
export function makeRobot() {
  const g = new THREE.Group();
  g.add(rbox(1.2, 0.8, 0.9, 0.12, mat(0x9aa7b8), 0, 0.75, 0));
  g.add(rbox(0.7, 0.55, 0.6, 0.12, mat(0xdfe6ee), 0, 1.45, 0));
  g.add(box(0.05, 0.16, 0.4, MATS.glow(0x40c4ff, 2), 0.36, 1.5, 0));
  g.add(cylinder(0.03, 0.5, MATS.darkSteel(), 0, 1.95, 0, 6));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), MATS.glow(0xff5252, 2)).translateY(2.22));
  for (const [x, z] of [[-0.4, -0.45], [0.4, -0.45], [-0.4, 0.45], [0.4, 0.45]]) {
    const w = cylinder(0.2, 0.12, MATS.rubber(), x, 0.2, z, 14);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  g.bob = () => {};
  shadows(g);
  return g;
}

// =====================================================================
// the ground: concrete, with a paved avenue from the office to the doors
// =====================================================================
export function buildGround(G) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.userData.noShadow = true;
  g.add(floor);
  const pv = tex.paving();
  const avenue = mat(0xffffff, { map: withRepeat(pv.map, 8, 2) });
  const strip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), avenue);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, G + 0.012, z);
    m.userData.noShadow = true;
    g.add(m);
  };
  strip(28, 5, -1, -4);          // office to doors
  strip(4, 24, 11.5, -2);         // along the doors
  strip(14, 3, -21, 8.5);         // entrance to the office
  const gold = mat(0xf2c14e);
  for (const z of [-6.6, -1.4]) g.add(box(26, 0.02, 0.12, gold, -1, G + 0.02, z));
  shadows(g, { cast: false });
  return bake(g);
}

// =====================================================================
// the passport office (authorization server); its counters face +x
// =====================================================================
export function buildOffice(G) {
  const g = new THREE.Group();
  const br = tex.brick();
  const wall = mat(0xffffff, { map: withRepeat(br.map, 3, 2) });
  const navy = mat(0x22408a), cream = mat(0xfbf4e2);
  g.add(box(10, 0.4, 11, MATS.concrete(), 0, G + 0.2, 0));
  g.add(box(9, 5.2, 10, wall, -0.2, G + 3.0, 0));
  g.add(box(9.6, 0.5, 10.6, navy, -0.2, G + 5.85, 0));
  // a pediment and columns at the front, like an official building
  const pedShape = new THREE.Shape([new THREE.Vector2(-5.3, 0), new THREE.Vector2(5.3, 0), new THREE.Vector2(0, 1.7)]);
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 0.6, bevelEnabled: false }), cream);
  ped.rotation.y = Math.PI / 2;
  ped.position.set(4.0, G + 6.1, 0);
  g.add(ped);
  for (const z of [-4.6, -2.2, 0.2, 2.6, 4.6]) g.add(cylinder(0.24, 5.4, cream, 4.75, G + 3.1, z, 14));
  // three counter windows with awnings: sign-in, token, exchange
  const winMat = mat(0xffffff, { emissive: 0xfff1c4, emissiveIntensity: 0.6 });
  nightGlow(winMat, 0.6, 3);
  const awn = [mat(0x2fb36d), mat(0x2f7de1), mat(0xff9f1c)];
  [-3, 0, 3].forEach((z, i) => {
    g.add(box(0.06, 1.5, 1.8, winMat, 4.31, G + 2.1, z));
    g.add(box(0.9, 0.12, 2.2, MATS.darkSteel(), 4.6, G + 1.3, z));
    const a = box(1.2, 0.1, 2.3, awn[i], 4.85, G + 3.15, z);
    a.rotation.z = -0.35;
    g.add(a);
  });
  // the stamp lamp on the roof flashes when a passport is issued
  const stampMat = ownMat(0xf5c542, { emissive: 0xf5c542, emissiveIntensity: 0.4 });
  g.add(cylinder(0.5, 0.5, stampMat, 0, G + 6.4, 0, 20));
  g.add(cylinder(0.12, 0.9, MATS.darkSteel(), 0, G + 6.9, 0, 8));
  shadows(g);
  bake(g);
  return { group: g, stampMat };
}

// =====================================================================
// the JWKS notice board: public seals, facing +z
// =====================================================================
export function buildBoard(G) {
  const g = new THREE.Group();
  const wood = mat(0x8a5a3a);
  for (const x of [-3.2, 3.2]) g.add(box(0.3, 4.4, 0.3, wood, x, G + 2.2, 0));
  g.add(box(6.8, 3, 0.2, mat(0x6d8f5a), 0, G + 2.9, 0));
  g.add(box(7.2, 0.25, 0.5, wood, 0, G + 4.5, 0));
  shadows(g);
  return bake(g);
}

// =====================================================================
// a guarded building (resource server / API); its door faces -x
// =====================================================================
export function buildDoorHouse(color, G) {
  const g = new THREE.Group();
  const f = tex.facade(4, 3, color & 0xff);
  const facade = mat(0xffffff, { map: f.map });
  g.add(box(6.6, 0.3, 6.6, MATS.concrete(), 3, G + 0.15, 0));
  g.add(box(6, 4.6, 6, facade, 3, G + 2.6, 0));
  g.add(box(6.3, 0.45, 6.3, mat(color), 3, G + 5.1, 0));
  // the arch and the door
  g.add(box(0.5, 3.4, 0.5, mat(color), -0.1, G + 1.7, -1.4));
  g.add(box(0.5, 3.4, 0.5, mat(color), -0.1, G + 1.7, 1.4));
  g.add(box(0.5, 0.5, 3.3, mat(color), -0.1, G + 3.4, 0));
  g.add(box(0.08, 2.9, 2.3, mat(0x3b2a1e), 0.02, G + 1.6, 0));
  // the guard's light above the arch: green = let in, red = 401, amber = 403
  const lightMat = ownMat(0xdfe6ee, { emissive: 0xdfe6ee, emissiveIntensity: 0.3 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), lightMat);
  lamp.position.set(-0.4, G + 4.1, 0);
  g.add(lamp);
  // the guard's booth and the guard
  g.add(box(1.1, 2.3, 1.1, mat(0xe9eef5), -0.9, G + 1.15, -2.4));
  g.add(box(1.3, 0.15, 1.3, mat(color), -0.9, G + 2.35, -2.4));
  const guard = makePerson(0x2f4f8f, { hat: 0x1a2a4f });
  guard.position.set(-1.3, G, -1.9);
  guard.rotation.y = Math.PI;
  g.add(guard);
  shadows(g);
  bake(g);
  return { group: g, lightMat, lampPos: new THREE.Vector3(-0.4, G + 4.1, 0) };
}

/** A post with a clock face (the guard's clock), facing -x. Its hand turns with setTime(seconds). */
export function buildClock(G) {
  const g = new THREE.Group();
  g.add(cylinder(0.07, 2.6, MATS.darkSteel(), 0, G + 1.3, 0, 8));
  const face = cylinder(0.45, 0.1, mat(0xffffff), 0, G + 2.9, 0, 24);
  face.rotation.z = Math.PI / 2;
  g.add(face);
  const hand = box(0.04, 0.4, 0.06, mat(0xe5484d), 0, 0.16, 0);
  const pivot = new THREE.Group();
  pivot.position.set(-0.07, G + 2.9, 0);
  pivot.add(hand);
  pivot.userData.keep = true;
  g.add(pivot);
  g.setTime = (s) => { pivot.rotation.x = -(s % 60) / 60 * Math.PI * 2; };
  return g;
}

/** The wallet kiosk at the entrance (where apps keep their tokens). */
export function buildKiosk(G) {
  const g = new THREE.Group();
  g.add(rbox(1.6, 2.2, 1.2, 0.15, mat(0x8e5cf7), 0, G + 1.1, 0));
  g.add(box(1.2, 0.8, 0.05, MATS.darkGlass(), 0, G + 1.5, 0.61));
  g.add(box(0.9, 0.5, 0.06, mat(0xf5b800), 0, G + 0.6, 0.61));
  shadows(g);
  return bake(g);
}
