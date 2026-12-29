// The 3D models of the MCP district, all built from code in a bright cartoon style: the workshop (the host) with its
// wall sockets (clients) and a friendly robot at the bench (the model), tool chests on wheels (servers) with tools on
// top, radio masts for remote toolboxes, people at desks, glowing message pods and job slips.
// Generic shapes only: no product logos or mascots.
import * as THREE from 'three';
import {
  box, rbox, cylinder, mat, ownMat, MATS, shadows, bake, textures, withRepeat, nightGlow, RoundedBoxGeometry,
} from '../../engine/helpers.js';

const tex = textures;

// =====================================================================
// small moving things: message pods, job slips, radio rings
// =====================================================================
const podGeo = new RoundedBoxGeometry(0.55, 0.42, 0.55, 2, 0.12);

/** A glowing message pod (one JSON-RPC message). Its colour says what kind of message it is. */
export function makePod(color) {
  const m = new THREE.Mesh(podGeo, ownMat(color, { emissive: color, emissiveIntensity: 0.9 }));
  m.castShadow = true;
  m.userData.keep = true;
  return m;
}

const slipGeo = new THREE.BoxGeometry(0.8, 0.03, 0.56);
const stripeGeo = new THREE.BoxGeometry(0.8, 0.035, 0.12);
/** A job slip: a sheet of paper with a coloured stripe; recolour the stripe with setColor. */
export function makeSlip() {
  const g = new THREE.Group();
  const stripe = ownMat(0x2f7de1);
  g.add(new THREE.Mesh(slipGeo, mat(0xfffdf6)));
  const s = new THREE.Mesh(stripeGeo, stripe);
  s.position.set(0, 0.004, -0.2);
  g.add(s);
  g.setColor = (c) => stripe.color.setHex(c);
  g.userData.keep = true;
  shadows(g);
  return g;
}

const ringGeo = new THREE.TorusGeometry(0.6, 0.05, 6, 32);
/** An expanding radio ring (Streamable HTTP traffic). */
export function makeRing(color) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
  m.rotation.x = Math.PI / 2;
  m.userData.keep = true;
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
  // painted pads: blue under the local toolboxes (cable side), orange under the remote ones (radio side)
  const pads = [[0x9cc4f2, -19, -8], [0x9cc4f2, -19, 3], [0xffd29a, 19, -12], [0xffd29a, 19, -3], [0xffd29a, 19, 6]];
  for (const [col, x, z] of pads) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 5), mat(col));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, G + 0.012, z);
    p.receiveShadow = true;
    p.userData.noShadow = true;
    g.add(p);
  }
  // yellow walkway from the lab door to the workshop
  const yellow = mat(0xffc21a);
  for (const x of [-9.5, -6.5]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 10), yellow);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, G + 0.02, 7);
    s.userData.noShadow = true;
    g.add(s);
  }
  return bake(g);
}

// =====================================================================
// the workshop (the host): an open pavilion with a bench, a pegboard and a radio mast; open towards +z
// =====================================================================
export function buildWorkshop(G) {
  const g = new THREE.Group();
  const p = tex.polished();
  g.add(box(12.4, 0.22, 9, mat(0xffffff, { map: withRepeat(p.map, 3, 2) }), 0, G + 0.11, 0));
  const cream = mat(0xfff1d0), teal = mat(0x14a697), wood = mat(0xc98b52), dark = MATS.darkSteel();
  // back wall with a pegboard of painted tool shapes
  g.add(box(12.4, 3.6, 0.3, cream, 0, G + 2.0, -4.35));
  g.add(box(6, 2, 0.06, mat(0xd9b38a), 0, G + 2.4, -4.17));
  const shapes = mat(0x5a6b82);
  for (let i = 0; i < 6; i++) {
    const x = -2.5 + i;
    g.add(box(0.12, 1.1 - (i % 3) * 0.2, 0.03, shapes, x, G + 2.4, -4.12));
    g.add(box(0.36, 0.14, 0.03, shapes, x, G + 2.95 - (i % 3) * 0.1, -4.12));
  }
  // side walls, low at the front so you can see in
  for (const s of [-1, 1]) {
    g.add(box(0.3, 3.6, 5, cream, s * 6.05, G + 2.0, -1.85));
    g.add(box(0.3, 1.2, 4, cream, s * 6.05, G + 0.8, 2.6));
    g.add(box(0.36, 0.2, 9.1, teal, s * 6.05, G + 3.85, 0));
  }
  // a pergola roof: open beams, so you can look down on the robot
  for (const x of [-6, -3, 0, 3, 6]) g.add(box(0.25, 0.35, 9.2, wood, x, G + 4.25, 0));
  for (const z of [-4.3, -1.5, 1.5, 4.3]) g.add(box(12.6, 0.2, 0.25, wood, 0, G + 4.55, z));
  for (const [x, z] of [[-6, 4.3], [6, 4.3]]) g.add(box(0.3, 4.3, 0.3, wood, x, G + 2.15, z));
  // the robot's workbench (in front of it) and the done tray
  g.add(box(3.6, 0.15, 1.3, wood, 0, G + 1.05, 1.2));
  for (const [x, z] of [[-1.6, 0.7], [1.6, 0.7], [-1.6, 1.7], [1.6, 1.7]]) g.add(box(0.12, 0.95, 0.12, dark, x, G + 0.55, z));
  g.add(box(0.9, 0.12, 0.65, mat(0x3a4150), 1.3, G + 1.18, 1.2));
  // the radio mast on the right-hand roof corner (the host's side of the radio links)
  g.add(cylinder(0.08, 3.2, MATS.steel(), 5.2, G + 6.1, -3.6, 8));
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), mat(0xeef2f6, { side: THREE.DoubleSide }));
  dish.position.set(5.2, G + 7.2, -3.6);
  dish.rotation.z = -Math.PI / 2.4;
  g.add(dish);
  const tipMat = ownMat(0xff2a2a, { emissive: 0xff2a2a, emissiveIntensity: 2 });
  nightGlow(tipMat, 2);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), tipMat);
  tip.position.set(5.2, G + 7.8, -3.6);
  tip.userData.keep = true;
  g.add(tip);
  shadows(g);
  bake(g);
  return { group: g, tipMat, mastTop: new THREE.Vector3(5.2, G + 7.4, -3.6) };
}

// =====================================================================
// the robot (the model): faces +z; arms swing, the head turns, the eyes change colour
// =====================================================================
export function buildRobot(G) {
  const g = new THREE.Group();
  const white = mat(0xf2f5fa), grey = mat(0x7d8ba0), blue = mat(0x3d7fe0);
  for (const s of [-1, 1]) {
    g.add(box(0.36, 0.9, 0.4, grey, s * 0.35, G + 0.45, 0));
    g.add(rbox(0.5, 0.2, 0.7, 0.06, blue, s * 0.35, G + 0.1, 0.08));
  }
  g.add(rbox(1.5, 1.35, 1.0, 0.18, white, 0, G + 1.6, 0));
  const chestMat = ownMat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1.2 });
  const chest = rbox(0.8, 0.5, 0.05, 0.06, chestMat, 0, G + 1.7, 0.51);
  chest.userData.keep = true;
  g.add(chest);
  g.add(cylinder(0.16, 0.25, grey, 0, G + 2.38, 0, 12));
  // the head turns as a whole
  const head = new THREE.Group();
  head.position.set(0, G + 2.5, 0);
  head.add(rbox(1.1, 0.8, 0.85, 0.2, white, 0, 0.4, 0));
  head.add(rbox(0.9, 0.45, 0.05, 0.1, mat(0x1d2742), 0, 0.42, 0.43));
  const eyeMat = ownMat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 2 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), eyeMat);
    eye.position.set(s * 0.2, 0.44, 0.46);
    head.add(eye);
  }
  head.add(cylinder(0.03, 0.4, grey, 0, 0.95, 0, 6));
  const antMat = ownMat(0xff9f1c, { emissive: 0xff9f1c, emissiveIntensity: 1.5 });
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), antMat).translateY(1.18));
  for (const s of [-1, 1]) head.add(cylinder(0.12, 0.1, blue, s * 0.58, 0.4, 0, 12).rotateZ(Math.PI / 2));
  head.userData.keep = true;
  g.add(head);
  // arms: pivot at the shoulder
  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group();
    a.position.set(s * 0.9, G + 2.1, 0);
    a.add(box(0.26, 0.9, 0.26, grey, 0, -0.45, 0));
    a.add(rbox(0.36, 0.3, 0.36, 0.08, blue, 0, -0.98, 0));
    a.userData.keep = true;
    g.add(a);
    return a;
  });
  shadows(g);
  bake(g);
  return { group: g, head, eyeMat, chestMat, antMat, armL: arms[0], armR: arms[1] };
}

// =====================================================================
// a wall socket (one MCP client); `radio` adds a small dish on top
// =====================================================================
export function buildSocket(color, radio, G) {
  const g = new THREE.Group();
  g.add(rbox(0.5, 0.9, 0.7, 0.08, mat(0x3a4150), 0, G + 1.4, 0));
  const lampMat = ownMat(color, { emissive: color, emissiveIntensity: 1.6 });
  nightGlow(lampMat, 1.6);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lampMat);
  lamp.position.set(0, G + 1.95, 0);
  lamp.userData.keep = true;
  g.add(lamp);
  g.add(box(0.1, 0.3, 0.4, MATS.steel(), 0, G + 1.3, 0));
  if (radio) {
    g.add(cylinder(0.03, 0.7, MATS.steel(), 0, G + 2.3, 0, 6));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 14, 1, true), mat(0xeef2f6, { side: THREE.DoubleSide })).translateY(G + 2.7));
  }
  shadows(g);
  bake(g);
  return { group: g, lampMat };
}

// =====================================================================
// a tool chest on wheels (one MCP server); its drawers face +z
// =====================================================================
export function buildToolbox(color, remote, G) {
  const g = new THREE.Group();
  const paint = mat(color);
  const light = mat(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHex());
  g.add(rbox(3.6, 2.2, 1.9, 0.12, paint, 0, G + 1.45, 0));
  g.add(rbox(3.7, 0.2, 2.0, 0.06, MATS.darkSteel(), 0, G + 2.62, 0));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const x = -0.86 + c * 1.72, y = G + 0.85 + r * 0.62;
      g.add(rbox(1.6, 0.5, 0.08, 0.04, light, x, y, 0.96));
      g.add(box(0.6, 0.06, 0.08, MATS.chrome(), x, y + 0.08, 1.02));
    }
  }
  for (const [x, z] of [[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]]) {
    const w = cylinder(0.17, 0.14, MATS.rubber(), x, G + 0.18, z, 14);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  // the status lamp on the side and the handle
  const lampMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 1.6 });
  nightGlow(lampMat, 1.6);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), lampMat);
  lamp.position.set(1.55, G + 2.95, 0.6);
  lamp.userData.keep = true;
  g.add(lamp);
  g.add(cylinder(0.04, 2.4, MATS.chrome(), 0, G + 2.0, -1.05, 8).rotateZ(Math.PI / 2));
  let tipMat = null;
  let mastTop = null;
  if (remote) {
    // a radio mast with a dish and a blinking tip
    g.add(cylinder(0.07, 3.4, MATS.steel(), -1.5, G + 4.3, -0.7, 8));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), mat(0xeef2f6, { side: THREE.DoubleSide }));
    dish.position.set(-1.5, G + 5.4, -0.7);
    dish.rotation.x = Math.PI / 2.4;
    g.add(dish);
    tipMat = ownMat(0xff2a2a, { emissive: 0xff2a2a, emissiveIntensity: 2 });
    nightGlow(tipMat, 2);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), tipMat);
    tip.position.set(-1.5, G + 6.1, -0.7);
    tip.userData.keep = true;
    g.add(tip);
    mastTop = new THREE.Vector3(-1.5, G + 5.7, -0.7);
  }
  shadows(g);
  bake(g);
  return {
    group: g, lampMat, tipMat, mastTop,
    inlet: new THREE.Vector3(0, G + 1.3, 1.0),
    slots: [new THREE.Vector3(-0.9, G + 2.72, 0), new THREE.Vector3(0.9, G + 2.72, 0)],
  };
}

// =====================================================================
// tools that stand on a chest: generic shapes, one colour each
// =====================================================================
export function makeTool(kind, color) {
  const g = new THREE.Group();
  const handle = ownMat(color, { emissive: color, emissiveIntensity: 0.15 });
  const steel = MATS.chrome();
  if (kind === 'wrench') {
    g.add(box(0.16, 0.9, 0.1, steel, 0, 0.5, 0));
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 14, Math.PI * 1.5), steel);
    jaw.position.y = 1.05;
    jaw.rotation.z = Math.PI * 0.75;
    g.add(jaw);
    g.add(box(0.2, 0.4, 0.14, handle, 0, 0.25, 0));
  } else if (kind === 'hammer') {
    g.add(cylinder(0.07, 0.95, handle, 0, 0.5, 0, 10));
    g.add(rbox(0.6, 0.22, 0.22, 0.04, steel, 0, 1.02, 0));
  } else if (kind === 'driver') {
    g.add(rbox(0.22, 0.45, 0.22, 0.06, handle, 0, 0.25, 0));
    g.add(cylinder(0.035, 0.6, steel, 0, 0.75, 0, 8));
  } else {
    // a gauge: a dial on a stand
    g.add(cylinder(0.05, 0.5, steel, 0, 0.25, 0, 8));
    const dial = cylinder(0.3, 0.1, handle, 0, 0.75, 0, 18);
    dial.rotation.x = Math.PI / 2;
    g.add(dial);
    g.add(box(0.04, 0.24, 0.02, mat(0x1d2742), 0.05, 0.8, 0.07).rotateZ(-0.6));
  }
  g.userData.keep = true;
  shadows(g);
  return { group: g, handle };
}

// =====================================================================
// people and desks
// =====================================================================
/** A cartoon person: a round body, a head and a cap. */
export function buildPerson(color, G) {
  const g = new THREE.Group();
  g.add(cylinder(0.38, 1.15, mat(color), 0, G + 0.85, 0, 16));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), mat(0xffd9b8)).translateY(G + 1.75));
  g.add(cylinder(0.34, 0.12, mat(0x24324a), 0, G + 2.0, 0, 16));
  g.userData.keep = true;
  shadows(g);
  return g;
}

/** A small desk; `button` adds a big round button (the approve desk). The top faces +z. */
export function buildDesk(G, button = false) {
  const g = new THREE.Group();
  const wood = mat(0xb8743f);
  g.add(box(2.2, 0.12, 1.0, wood, 0, G + 1.0, 0));
  g.add(box(2.1, 0.9, 0.08, mat(0x8a5a33), 0, G + 0.5, -0.42));
  for (const s of [-1, 1]) g.add(box(0.08, 0.95, 0.9, mat(0x8a5a33), s * 1.0, G + 0.5, 0));
  let buttonMat = null;
  if (button) {
    buttonMat = ownMat(0x2fb36d, { emissive: 0x2fb36d, emissiveIntensity: 0.6 });
    g.add(cylinder(0.3, 0.1, mat(0x3a4150), 0.4, G + 1.1, 0.1, 18));
    const b = cylinder(0.22, 0.14, buttonMat, 0.4, G + 1.2, 0.1, 18);
    b.userData.keep = true;
    g.add(b);
  } else {
    // a pile of job slips
    for (let i = 0; i < 4; i++) g.add(box(0.8, 0.03, 0.56, mat(0xfffdf6), -0.4 + i * 0.02, G + 1.08 + i * 0.035, 0.05 * i));
  }
  shadows(g);
  bake(g);
  return { group: g, buttonMat };
}
