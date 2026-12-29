// The 3D models of the REST vs gRPC district, all built from code in a bright cartoon style: the client's house (with a
// mailbox and a wall phone), the order office (the server, a small telephone exchange), the postal road with its
// connection lanes, telephone poles and the wire (one HTTP/2 connection), the switchboard (its streams), contract boards,
// a browser kiosk and the gatehouse (a gRPC-Web / JSON gateway). Envelopes are REST messages, glowing beads gRPC ones.
// Generic shapes only: no product logos.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

// =====================================================================
// small moving things: envelopes (REST) and beads (gRPC)
// =====================================================================
const envGeo = new RoundedBoxGeometry(1.0, 0.1, 0.68, 2, 0.03);
const flapGeo = new THREE.BufferGeometry();
flapGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0.055, -0.34, 0.5, 0.055, -0.34, 0, 0.055, 0.1], 3));
flapGeo.computeVertexNormals();
const stampGeo = new THREE.BoxGeometry(0.2, 0.02, 0.24);
const paperMat = mat(0xfffaf0);
const flapMat = mat(0xead9b0, { side: THREE.DoubleSide });

/** An envelope: one HTTP request or response. Its stamp can be recoloured (setStamp) to show the status. */
export function makeEnvelope(color = 0xff9f1c) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(envGeo, paperMat);
  body.castShadow = true;
  g.add(body, new THREE.Mesh(flapGeo, flapMat));
  const stamp = ownMat(color, { emissive: color, emissiveIntensity: 0.3 });
  const s = new THREE.Mesh(stampGeo, stamp);
  s.position.set(0.34, 0.065, 0.18);
  g.add(s);
  g.setStamp = (c) => { stamp.color.setHex(c); stamp.emissive.setHex(c); };
  return g;
}

const beadGeo = new THREE.SphereGeometry(0.2, 16, 12);
/** A glowing bead: one gRPC message (a few HTTP/2 frames) on the wire. */
export function makeBead(color) {
  const m = new THREE.Mesh(beadGeo, ownMat(color, { emissive: color, emissiveIntensity: 1.4 }));
  m.setColor = (c) => { m.material.color.setHex(c); m.material.emissive.setHex(c); };
  return m;
}

// =====================================================================
// ground: concrete, the postal road with its connection lanes, a gravel strip under the phone line
// =====================================================================
export function buildGround(G, { postZ, phoneZ, x0, x1, tracks }) {
  const g = new THREE.Group();
  const c = tex.concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 50), mat(0xffffff, { map: withRepeat(c.map, 10, 8.3) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = G + 0.005;
  floor.userData.noShadow = true;
  g.add(floor);
  const a = tex.asphalt();
  const len = x1 - x0 + 2;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(len, 4.4), mat(0xffffff, { map: withRepeat(a.map, len / 5, 1) }));
  road.rotation.x = -Math.PI / 2;
  road.position.set((x0 + x1) / 2, G + 0.012, postZ);
  road.userData.noShadow = true;
  g.add(road);
  const white = mat(0xffffff), yellow = mat(0xffc21a);
  for (const s of [-1, 1]) g.add(strip(len, 0.12, white, (x0 + x1) / 2, postZ + s * 2.1, G + 0.02));
  for (const z of tracks) {
    for (let x = x0 + 0.5; x < x1; x += 2.2) g.add(strip(1.1, 0.06, yellow, x + 0.55, z, G + 0.02));
  }
  const gravel = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.2), mat(0xc9c1b2));
  gravel.rotation.x = -Math.PI / 2;
  gravel.position.set((x0 + x1) / 2, G + 0.012, phoneZ);
  gravel.userData.noShadow = true;
  g.add(gravel);
  return bake(g);
}

function strip(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.userData.noShadow = true;
  return m;
}

// =====================================================================
// the client's house: faces +x, with a mailbox by the road and a phone on the wall
// =====================================================================
export function buildHouse(G, { mailboxZ }) {
  const g = new THREE.Group();
  const wall = mat(0xfff1d6), trim = mat(0xffffff), roof = mat(0x3d7be0);
  g.add(box(8, 0.3, 8, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(7, 3.6, 7, wall, 0, G + 2.1, 0));
  // pitched roof (ridge along x)
  const shape = new THREE.Shape([new THREE.Vector2(-4, 0), new THREE.Vector2(4, 0), new THREE.Vector2(0, 2.4)]);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 7.8, bevelEnabled: false });
  roofGeo.translate(0, 0, -3.9);
  const r = new THREE.Mesh(roofGeo, roof);
  r.rotation.y = Math.PI / 2;
  r.position.y = G + 3.9;
  g.add(r);
  g.add(box(0.8, 2.0, 0.8, mat(0xc8563e), 1.6, G + 5.4, 1.6));
  // door and windows on the +x side
  g.add(box(0.1, 2.3, 1.3, mat(0x8a5a3a), 3.52, G + 1.45, 0));
  g.add(box(0.12, 0.12, 1.5, trim, 3.55, G + 2.65, 0));
  const w = tex.windows();
  const winMat = mat(0xffffff, { map: w.map, emissiveMap: w.emissive, emissive: 0xffffff, emissiveIntensity: 0.5 });
  nightGlow(winMat, 0.5, 3);
  for (const z of [-2.2, 2.2]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), winMat);
    win.rotation.y = Math.PI / 2;
    win.position.set(3.52, G + 2.3, z);
    g.add(win);
  }
  // the mailbox by the road (the client's end of the postal lane)
  g.add(cylinder(0.07, 1.2, MATS.darkSteel(), 4.6, G + 0.6, mailboxZ, 8));
  g.add(rbox(0.9, 0.7, 0.6, 0.12, mat(0xe5484d), 4.6, G + 1.5, mailboxZ));
  g.add(box(0.06, 0.4, 0.05, mat(0xffd24d), 4.95, G + 1.7, mailboxZ - 0.25));
  // a wall phone on the side facing the phone line, with a wire up to the roof
  g.add(rbox(0.5, 0.8, 0.18, 0.06, mat(0x2b2b35), 2, G + 2.2, -3.6));
  g.add(box(0.14, 0.62, 0.12, mat(0xff5a4f), 2.22, G + 2.25, -3.74));
  g.add(box(0.15, 0.15, 0.3, mat(0xfff3dc), 3.0, G + 3.7, -3.6));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the order office (the server): a small telephone exchange with a mail slot, faces -x
// =====================================================================
export function buildOffice(G) {
  const g = new THREE.Group();
  const br = tex.brick();
  const brick = mat(0xffffff, { map: withRepeat(br.map, 2.6, 1.8) });
  g.add(box(9, 0.3, 9, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(8, 5, 8, brick, 0, G + 2.8, 0));
  g.add(box(8.3, 0.4, 8.3, MATS.concrete(), 0, G + 5.5, 0));
  // a big rotary dial on the front (+z) wall: a generic round dial, no logo
  const dial = new THREE.Group();
  dial.add(cylinder(1.25, 0.12, mat(0xfff3dc), 0, 0, 0, 32));
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * 0.35 + (i / 10) * Math.PI * 1.55;
    dial.add(cylinder(0.16, 0.14, mat(0x2b2b35), Math.cos(a) * 0.85, 0.02, Math.sin(a) * 0.85, 14));
  }
  dial.add(cylinder(0.35, 0.16, mat(0xff5a4f), 0, 0.02, 0, 20));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0, G + 3.3, 4.07);
  g.add(dial);
  // mail slot and counter window on the -x side (towards the road and the wire)
  g.add(box(0.1, 0.3, 1.4, mat(0x2a2f3a), -4.03, G + 1.3, 3.2));
  g.add(box(0.2, 0.1, 1.6, MATS.chrome(), -4.06, G + 1.5, 3.2));
  const w = tex.windows();
  const winMat = mat(0xffffff, { map: w.map, emissiveMap: w.emissive, emissive: 0xffffff, emissiveIntensity: 0.5 });
  nightGlow(winMat, 0.5, 3);
  for (const z of [-2, 2]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), winMat);
    win.rotation.y = -Math.PI / 2;
    win.position.set(-4.02, G + 3.6, z);
    g.add(win);
  }
  // insulator rack where the phone wire comes in
  g.add(box(0.2, 0.2, 1.6, MATS.darkSteel(), -4.15, G + 4.2, -3));
  for (const z of [-3.5, -3, -2.5]) g.add(cylinder(0.08, 0.22, mat(0x7fd1ff), -4.3, G + 4.4, z, 10));
  // a roof antenna
  g.add(cylinder(0.06, 2.6, MATS.steel(), 2.5, G + 7, -2.5, 8));
  shadows(g);
  return bake(g);
}

// =====================================================================
// a telephone pole: wood, a cross-arm and glass insulators; the wire sits at G + top
// =====================================================================
export const POLE_TOP = 5.0;
export function buildPole(G) {
  const g = new THREE.Group();
  const wood = mat(0x8a5a3a);
  g.add(cylinder(0.16, POLE_TOP + 0.4, wood, 0, G + (POLE_TOP + 0.4) / 2, 0, 10));
  g.add(box(0.14, 0.14, 1.6, wood, 0, G + POLE_TOP - 0.15, 0));
  for (const z of [-0.6, 0, 0.6]) g.add(cylinder(0.07, 0.2, mat(0x7fd1ff), 0, G + POLE_TOP - 0.02, z, 10));
  shadows(g);
  return g;
}

// =====================================================================
// the switchboard: one lamp per stream open on the single HTTP/2 connection
// =====================================================================
export function buildSwitchboard(G, lamps = 12) {
  const g = new THREE.Group();
  const wood = mat(0xa86b3c), dark = mat(0x3a2a1e);
  g.add(box(11, 0.3, 2.6, MATS.concrete(), 0, G + 0.15, 0));
  g.add(box(10, 3.8, 1.2, wood, 0, G + 2.2, -0.3));
  g.add(box(10.2, 0.25, 1.5, dark, 0, G + 4.2, -0.3));
  g.add(box(10, 0.15, 1.9, wood, 0, G + 1.2, 0.35));
  g.add(box(9.4, 2.4, 0.06, mat(0x2b2b35), 0, G + 2.75, 0.31));
  const mats = [];
  const lampGeo = new THREE.SphereGeometry(0.17, 14, 10);
  for (let i = 0; i < lamps; i++) {
    const col = i % 6, row = Math.floor(i / 6);
    const m = ownMat(0x3a3a44, { emissive: 0x000000, emissiveIntensity: 0 });
    const lamp = new THREE.Mesh(lampGeo, m);
    lamp.position.set(-3.75 + col * 1.5, G + 3.4 - row * 0.9, 0.36);
    lamp.userData.keep = true;
    g.add(lamp);
    // the jack under each lamp
    g.add(cylinder(0.07, 0.08, MATS.chrome(), -3.75 + col * 1.5, G + 3.0 - row * 0.9, 0.35, 10).rotateX(Math.PI / 2));
    mats.push(m);
  }
  // a few patch cords hanging in loops
  for (let i = 0; i < 5; i++) {
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 16, Math.PI), mat([0xe5484d, 0x2f7de1, 0x2fb36d, 0xf5b800, 0x8e5cf7][i]));
    cord.position.set(-3 + i * 1.5, G + 1.3, 0.42);
    cord.rotation.z = Math.PI;
    g.add(cord);
  }
  // the operator's stool
  g.add(cylinder(0.35, 0.08, mat(0xff5a4f), 0, G + 0.85, 1.6, 16));
  g.add(cylinder(0.05, 0.8, MATS.darkSteel(), 0, G + 0.42, 1.6, 8));
  shadows(g);
  bake(g);
  return { group: g, lamps: mats };
}

// =====================================================================
// a contract board on two posts: the text plane goes on its front (+z), from the district
// =====================================================================
export function buildBoard(G, w, h, color) {
  const g = new THREE.Group();
  const y = 1.0 + h / 2;
  g.add(box(w + 0.4, h + 0.4, 0.16, mat(color), 0, G + y, 0));
  for (const s of [-1, 1]) g.add(box(0.2, y + h / 2, 0.2, MATS.darkSteel(), s * (w / 2 + 0.1), G + (y + h / 2) / 2, -0.12));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the browser kiosk: a booth with a big screen showing a generic browser window
// =====================================================================
export function buildKiosk(G) {
  const g = new THREE.Group();
  g.add(box(3.2, 0.25, 2.4, MATS.concrete(), 0, G + 0.12, 0));
  g.add(rbox(2.6, 2.6, 0.6, 0.15, mat(0x8e5cf7), 0, G + 1.55, -0.6));
  const screen = mat(0xffffff, { emissive: 0xdde8ff, emissiveIntensity: 0.6 });
  nightGlow(screen, 0.6, 2);
  g.add(box(2.1, 1.6, 0.05, screen, 0, G + 1.8, -0.28));
  g.add(box(2.1, 0.26, 0.06, mat(0x4a5566), 0, G + 2.48, -0.27));
  for (const [i, c] of [0xe5484d, 0xf5b800, 0x2fb36d].entries()) g.add(cylinder(0.06, 0.04, mat(c), -0.9 + i * 0.18, G + 2.48, -0.23, 10).rotateX(Math.PI / 2));
  g.add(box(1.6, 0.12, 0.05, mat(0x9db3d6), 0, G + 2.0, -0.24));
  g.add(box(1.2, 0.12, 0.05, mat(0x9db3d6), -0.2, G + 1.7, -0.24));
  g.add(box(1.4, 0.12, 0.05, mat(0x9db3d6), -0.1, G + 1.4, -0.24));
  g.add(box(3.0, 0.15, 1.6, mat(0x8e5cf7), 0, G + 3.0, -0.2));
  shadows(g);
  return bake(g);
}

// =====================================================================
// the gatehouse (gateway): a booth under the wire, with a barrier arm and a lamp
// =====================================================================
export function buildGatehouse(G) {
  const g = new THREE.Group();
  g.add(box(3, 0.25, 3, MATS.concrete(), 0, G + 0.12, 0));
  g.add(box(2.4, 2.6, 2.4, mat(0x14a697), 0, G + 1.55, 0));
  g.add(box(2.8, 0.25, 2.8, mat(0x0f7f73), 0, G + 2.98, 0));
  g.add(box(1.6, 0.9, 0.05, MATS.darkGlass(), 0, G + 1.9, 1.22));
  // a drop wire from the roof to the phone line
  g.add(cylinder(0.04, 1.4, MATS.darkSteel(), 0, G + 3.7, 0, 6));
  g.add(cylinder(0.12, 0.9, mat(0xff5a4f), 1.6, G + 0.55, 1.4, 10));
  const arm = new THREE.Group();
  arm.add(box(3.2, 0.14, 0.14, mat(0xffffff), 1.6, 0, 0));
  for (let i = 0; i < 4; i++) arm.add(box(0.36, 0.15, 0.15, mat(0xe5484d), 0.4 + i * 0.8, 0, 0));
  arm.position.set(1.6, G + 1.05, 1.4);
  arm.userData.keep = true;
  g.add(arm);
  const lampMat = ownMat(0xe5484d, { emissive: 0xe5484d, emissiveIntensity: 1.5 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), lampMat);
  lamp.position.set(0, G + 3.3, 0);
  lamp.userData.keep = true;
  g.add(lamp);
  shadows(g);
  bake(g);
  return { group: g, arm, lampMat };
}
