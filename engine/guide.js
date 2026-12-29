// Rambo: the guide who stands at every district gate, greets you, and comes to stand in front of you
// to explain each idea during a lesson. An original character: a little round orange clock with a gold rim,
// arms and legs.
// Rename the guide here (GUIDE.name); everything else reads it from this file.
import * as THREE from 'three';
import { TOON_RAMP, bake } from './helpers.js';

export const GUIDE = { name: 'Rambo', emoji: '🕰️' };

// ---------------------------------------------------------------------
// the face: a clock dial with eyes, cheeks and a mouth, drawn once per expression
// ---------------------------------------------------------------------
const FACE = 256;
function drawFace(expr) {
  const c = document.createElement('canvas');
  c.width = c.height = FACE;
  const g = c.getContext('2d');
  const C = FACE / 2;
  const dial = g.createRadialGradient(C - 30, C - 40, 10, C, C, C);
  dial.addColorStop(0, '#fffdf6');
  dial.addColorStop(1, '#f1e6cc');
  g.fillStyle = dial;
  g.beginPath(); g.arc(C, C, C, 0, Math.PI * 2); g.fill();
  // hour ticks
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2, big = h % 3 === 0;
    g.strokeStyle = big ? '#c4561a' : '#f2a66a';
    g.lineWidth = big ? 7 : 4;
    g.lineCap = 'round';
    const r1 = C - 10, r2 = C - (big ? 28 : 20);
    g.beginPath(); g.moveTo(C + Math.sin(a) * r1, C - Math.cos(a) * r1); g.lineTo(C + Math.sin(a) * r2, C - Math.cos(a) * r2); g.stroke();
  }
  const ink = '#2d2230';
  const eye = (x, y, open, big = 1) => {
    if (!open) {
      g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.arc(x, y + 4, 18, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      return;
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = ink; g.lineWidth = 4;
    g.beginPath(); g.ellipse(x, y, 22 * big, 28 * big, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = ink;
    g.beginPath(); g.ellipse(x + 3, y + 4, 13 * big, 17 * big, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x + 8, y - 4, 5 * big, 0, Math.PI * 2); g.fill();
  };
  const wow = expr === 'wow';
  eye(C - 40, C - 22, expr !== 'blink', wow ? 1.15 : 1);
  eye(C + 40, C - 22, expr !== 'blink' && expr !== 'wink', wow ? 1.15 : 1);
  // eyebrows
  g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const y = wow ? C - 70 : C - 62;
    g.beginPath(); g.moveTo(C + s * 24, y + 2); g.quadraticCurveTo(C + s * 40, y - 8, C + s * 56, y + 2); g.stroke();
  }
  // rosy cheeks
  g.fillStyle = 'rgba(255,120,140,0.45)';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(C + s * 68, C + 16, 15, 10, 0, 0, Math.PI * 2); g.fill(); }
  // mouth
  g.strokeStyle = ink; g.fillStyle = '#7a2438';
  if (expr === 'talk') {
    g.beginPath(); g.moveTo(C - 26, C + 22); g.quadraticCurveTo(C, C + 70, C + 26, C + 22); g.closePath(); g.fill();
    g.fillStyle = '#ff8fa3';
    g.beginPath(); g.ellipse(C, C + 42, 12, 7, 0, 0, Math.PI * 2); g.fill();
  } else if (wow) {
    g.beginPath(); g.ellipse(C, C + 38, 13, 16, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(C - 30, C + 26); g.quadraticCurveTo(C, C + 54, C + 30, C + 26); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let faces = null;
const getFaces = () => (faces ??= Object.fromEntries(['happy', 'talk', 'wow', 'wink', 'blink'].map((e) => [e, drawFace(e)])));

// ---------------------------------------------------------------------
// the body
// ---------------------------------------------------------------------
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP, ...extra });
let shared = null;
function sharedParts() {
  if (shared) return shared;
  shared = {
    orange: toon(0xff8a1f),
    orangeDark: toon(0xd9661a),
    gold: new THREE.MeshStandardMaterial({ color: 0xf5bd3a, metalness: 0.75, roughness: 0.28, envMapIntensity: 1.2 }),
    glove: toon(0xffffff),
    shoe: toon(0x7a3e2b),
    leg: toon(0x2f3a4a),
  };
  return shared;
}

function limb(length, radius, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material);
  m.position.y = -length / 2;
  return m;
}

export class Guide {
  constructor() {
    const P = sharedParts();
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    const shell = new THREE.Group();
    const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.15, 48), P.orange);
    caseMesh.rotation.x = Math.PI / 2;
    shell.add(caseMesh);
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.58, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), P.orangeDark);
    back.rotation.x = -Math.PI / 2;
    back.scale.set(1, 0.16, 1);
    back.position.z = -0.075;
    shell.add(back);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.035, 14, 56), P.gold);
    rim.position.z = 0.085;
    shell.add(rim);
    // little legs and shoes
    for (const s of [-1, 1]) {
      const leg = limb(0.3, 0.045, P.leg);
      leg.position.set(s * 0.17, -0.47 - 0.15, 0);
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), P.shoe);
      shoe.scale.set(1.05, 0.65, 1.5);
      shoe.position.set(s * 0.17, -0.8, 0.05);
      shell.add(leg, shoe);
    }
    shell.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.body.add(bake(shell));

    // the face, drawn on a disc behind the rim
    this.face = new THREE.Mesh(new THREE.CircleGeometry(0.41, 48), new THREE.MeshBasicMaterial({ map: getFaces().happy, toneMapped: false }));
    this.face.position.z = 0.078;
    this.body.add(this.face);

    // arms on pivots at the sides, so they can wave and point
    this.arms = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.56, 0.02, 0.02);
      pivot.add(limb(0.38, 0.035, P.leg));
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), P.glove);
      glove.position.y = -0.42;
      glove.castShadow = true;
      pivot.add(glove);
      pivot.rotation.z = s * 0.45;
      this.body.add(pivot);
      return { pivot, glove, side: s };
    });
    this.spark = makeSpark();
    this.spark.position.copy(this.arms[1].glove.position);
    this.arms[1].pivot.add(this.spark);

    this.mode = 'home';
    this.home = new THREE.Vector3();
    this.homeYaw = 0;
    this.homeScale = 0.9;
    this.followScale = 0.32;
    this.root.scale.setScalar(this.homeScale);
    this.t = Math.random() * 10;
    this.expr = 'happy';
    this.talkLeft = 0;
    this.blinkIn = 2 + Math.random() * 3;
    this.pose = 'idle';
    this.poseLeft = 0;
    this.yaw = 0;
  }

  setHome(x, y, z, yaw) {
    this.home.set(x, y, z);
    this.homeYaw = yaw;
    this.yaw = yaw;
    this.root.position.set(x, y + 1.05 * this.homeScale, z);
  }

  /** Stand in front of the user (during a lesson), or go back to the gate. */
  follow(on) { this.mode = on ? 'follow' : 'home'; }

  /** Move the mouth for about `seconds`. */
  talk(seconds) { this.talkLeft = Math.max(this.talkLeft, seconds); }

  /** A short gesture: 'wave', 'point', 'cheer', 'wow' or 'snap'. */
  gesture(name, seconds = 1.6) { this.pose = name; this.poseLeft = seconds; this.poseTime = seconds; }

  /**
   * The finger snap: the hand comes up beside the face, a quick flick, a spark and a wink. `onSnap` runs at the
   * moment of the click (about 0.5 s after the start), to play the sound and change the scene.
   */
  snap(onSnap) {
    this.gesture('snap', SNAP.length);
    this.onSnap = onSnap ?? null;
    this.snapped = false;
  }

  /** Where the snapping hand is, in the world. */
  handPosition(out = new THREE.Vector3()) {
    return this.arms[1].glove.getWorldPosition(out);
  }

  setFace(name) {
    if (this.expr === name) return;
    this.expr = name;
    this.face.material.map = getFaces()[name];
  }

  /** Where the speech bubble goes: just above the guide's head. */
  headPosition(out = new THREE.Vector3()) {
    return out.copy(this.root.position).add(new THREE.Vector3(0, 1.0 * this.root.scale.x, 0));
  }

  update(dt, camera) {
    // 'free': someone else (the space intro) moves the guide; only the face and arms animate here
    // (it also decides when the guide is shown)
    if (this.mode === 'free') { this.animate(dt); return; }
    const dist = this.root.position.distanceTo(camera.position);
    // gate guides far away are not drawn at all, nor one that is `away` (Rambo is teaching in the classroom then)
    this.root.visible = !this.away && (this.mode === 'follow' || dist < 70);
    if (!this.root.visible) return;
    this.t += dt;
    const k = 1 - Math.exp(-dt * 5);

    // where to stand, how big, and which way to face
    const target = new THREE.Vector3();
    let scale, faceYaw;
    if (this.mode === 'follow') {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      target.copy(camera.position).addScaledVector(fwd, 2.4).addScaledVector(right, 0.95).addScaledVector(up, -0.32);
      scale = this.followScale;
      faceYaw = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z);
    } else {
      scale = this.homeScale;
      target.copy(this.home).add(new THREE.Vector3(0, 1.05 * scale, 0));
      // turn to look at you when you are near
      faceYaw = dist < 22
        ? Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z)
        : this.homeYaw;
    }
    this.root.position.lerp(target, this.mode === 'follow' ? 1 - Math.exp(-dt * 7) : k);
    const s = this.root.scale.x + (scale - this.root.scale.x) * k;
    this.root.scale.setScalar(s);
    let dy = faceYaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * k;
    this.root.rotation.y = this.yaw;
    this.animate(dt);
  }

  /** The float, the face and the arms. */
  animate(dt) {
    if (this.mode === 'free') this.t += dt;
    // a gentle float and sway
    this.body.position.y = Math.sin(this.t * 2.2) * 0.06;
    this.body.rotation.z = Math.sin(this.t * 1.3) * 0.05;
    this.body.rotation.x = this.talkLeft > 0 ? Math.sin(this.t * 9) * 0.025 : 0;

    // the face: talking, blinking, or the expression of the current gesture
    this.talkLeft = Math.max(0, this.talkLeft - dt);
    this.blinkIn -= dt;
    if (this.blinkIn < -0.12) this.blinkIn = 2 + Math.random() * 3.5;
    let face = 'happy';
    if (this.pose === 'wow' && this.poseLeft > 0) face = 'wow';
    else if (this.pose === 'cheer' && this.poseLeft > 0) face = 'wink';
    else if (this.pose === 'snap' && this.poseLeft > 0 && this.poseTime - this.poseLeft > SNAP.click - 0.05) face = 'wink';
    if (this.talkLeft > 0) face = Math.floor(this.t * 9) % 2 ? 'talk' : 'happy';
    if (this.blinkIn < 0 && face !== 'talk' && !(this.pose === 'snap' && this.poseLeft > 0)) face = 'blink';
    this.setFace(face);

    // arms
    this.poseLeft = Math.max(0, this.poseLeft - dt);
    const pose = this.poseLeft > 0 ? this.pose : 'idle';
    // the snap: how far into it we are, the click, and a little lean with attitude
    const e = pose === 'snap' ? this.poseTime - this.poseLeft : -1;
    if (pose === 'snap') {
      if (!this.snapped && e >= SNAP.click) {
        this.snapped = true;
        this.sparkT = 0;
        this.onSnap?.();
      }
      const lean = Math.min(1, e / 0.35) * Math.min(1, this.poseLeft / 0.3);
      this.body.rotation.z += 0.05 * lean;
    }
    this.updateSpark(dt);
    for (const a of this.arms) {
      let z = a.side * (0.45 + Math.sin(this.t * 2 + a.side) * 0.08);
      let x = 0, rate = 10;
      if (pose === 'snap') {
        if (a.side > 0) {
          // the hand up beside the face, a quick flick down at the click, then held up
          z = 2.55; x = -0.4;
          if (e >= SNAP.click && e < SNAP.click + 0.08) { z = 2.35; rate = 40; }
          else if (e >= SNAP.click + 0.08) { z = 2.6; rate = 18; }
        } else {
          z = -0.55; // the other arm relaxed
        }
      }
      if (pose === 'wave' && a.side > 0) z = 2.5 + Math.sin(this.t * 12) * 0.35;
      if (pose === 'point' && a.side < 0) z = -1.45 + Math.sin(this.t * 3) * 0.06;
      if (pose === 'cheer') z = a.side * (2.6 + Math.sin(this.t * 10 + a.side) * 0.2);
      if (pose === 'wow') z = a.side * 1.1;
      if (this.talkLeft > 0 && pose === 'idle') z += a.side * Math.max(0, Math.sin(this.t * 4 + a.side * 1.5)) * 0.35;
      a.pivot.rotation.z += (z - a.pivot.rotation.z) * Math.min(1, dt * rate);
      a.pivot.rotation.x += (x - a.pivot.rotation.x) * Math.min(1, dt * 10);
    }
    // the glove squashes for a moment at the click
    const squash = e >= SNAP.click && e < SNAP.click + 0.1 ? 0.88 : 1;
    const gl = this.arms[1].glove.scale;
    gl.setScalar(gl.x + (squash - gl.x) * Math.min(1, dt * 30));
  }

  /** The spark at the fingers: lines and a ring that fly out and fade, for 0.4 s after the click. */
  updateSpark(dt) {
    if (this.sparkT == null) return;
    this.sparkT += dt;
    const p = this.sparkT / 0.4;
    if (p >= 1) { this.spark.visible = false; this.sparkT = null; return; }
    this.spark.visible = true;
    this.spark.scale.setScalar(0.3 + p * 0.8);
    for (const m of this.spark.userData.materials) m.opacity = 0.7 * (1 - p * p);
  }
}

/** When the snap clicks, and how long the whole gesture lasts, in seconds. */
const SNAP = { click: 0.5, length: 1.4 };

function makeSpark() {
  const group = new THREE.Group();
  const line = new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, depthWrite: false, toneMapped: false });
  const ring = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false });
  const geo = new THREE.BoxGeometry(0.07, 0.012, 0.012);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const m = new THREE.Mesh(geo, line);
    m.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0);
    m.rotation.z = a;
    group.add(m);
  }
  group.add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 6, 24), ring));
  group.userData.materials = [line, ring];
  group.visible = false;
  return group;
}

/** All the guides: one per district gate. One at a time can come to you for a lesson. */
export class Guides {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  /** A guide standing at a gate, at district-relative `local` [x, z] of a district at (d.x, d.z). */
  add(district, x, y, z, yaw) {
    const g = new Guide();
    g.district = district;
    g.setHome(x, y, z, yaw);
    this.scene.add(g.root);
    this.list.push(g);
    return g;
  }

  of(district) { return this.list.find((g) => g.district === district) ?? null; }

  /** The nearest gate guide within `max` units of the camera, or null. */
  nearest(camera, max) {
    let best = null, bestD = max;
    for (const g of this.list) {
      const d = g.home.distanceTo(camera.position);
      if (d < bestD) { best = g; bestD = d; }
    }
    return best;
  }

  update(dt, camera) { for (const g of this.list) g.update(dt, camera); }
}
