// The other people in the room, drawn as cartoon figures (in the style of the classroom's classmates) with their name
// above them. They walk where the person walks, sit on the bench the person sits on, and show what they say in a
// bubble for a few seconds. Their movement is smoothed between the ten updates a second.
import * as THREE from 'three';
import { mat, bake } from './helpers.js';
import { makeLabel } from './labels.js';

const SKINS = [0xffd9b8, 0xe0a878, 0xa8714a, 0xffe0c4, 0xc68a5c, 0x8d5a3b];
const HAIRS = [0x3b2a20, 0x111111, 0x6b3e1f, 0xd9a441, 0x2a1b12, 0x1a1a1a];
const EYE = 1.7;            // the player's eye height: a standing person's feet are this far below it
const SIT_DROP = 0.3;       // sitting lowers the hips from 0.85 to 0.55, the bench's height
const SAY_TIME = 6;

function hashOf(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** A limb hanging from its joint: a group at the joint with a rod pointing down `len`. */
function limb(len, r, material, x, y) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, len, 8), material);
  m.position.y = -len / 2;
  g.add(m);
  return g;
}

class Person {
  constructor(p) {
    const h = hashOf(p.id);
    const shirt = mat(new THREE.Color(p.color).getHex()), skin = mat(SKINS[h % 6]), hair = mat(HAIRS[(h >> 3) % 6]);
    const pants = mat(0x2f3b55), shoe = mat(0x15181f), ink = mat(0x15181f);
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    // the parts that never move against each other: torso, shoulders, head, hair, eyes (baked into a few meshes)
    const still = new THREE.Group();
    still.add(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.58, 16), shirt).translateY(1.13));
    still.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shirt).translateY(1.41));
    still.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), skin).translateY(1.64));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    cap.position.y = 1.64;
    cap.rotation.x = 0.45;
    still.add(cap);
    if (h % 2) for (const s of [-1, 1]) still.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hair).translateX(s * 0.22).translateY(1.66).translateZ(0.06));
    for (const s of [-1, 1]) still.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), ink).translateX(s * 0.085).translateY(1.67).translateZ(-0.215));
    bake(still);
    this.body.add(still);
    // legs (hip and knee) and arms swing
    this.legs = [-1, 1].map((s) => {
      const hip = limb(0.42, 0.08, pants, s * 0.11, 0.85);
      const knee = limb(0.4, 0.07, pants, 0, -0.42);
      knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), shoe).translateY(-0.42).translateZ(-0.04));
      hip.add(knee);
      this.body.add(hip);
      return { hip, knee };
    });
    this.arms = [-1, 1].map((s) => {
      const arm = limb(0.48, 0.055, shirt, s * 0.27, 1.38);
      arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin).translateY(-0.5));
      arm.rotation.z = s * 0.08;
      this.body.add(arm);
      return arm;
    });
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    this.nameTag = makeLabel(p.name, { fontSize: 40, near: 6, far: 45, bg: 'rgba(16,22,40,0.82)', border: p.color });
    this.nameTag.position.y = 2.15;
    this.root.add(this.nameTag);
    this.bubble = null;
    this.sayLeft = 0;
    this.name = p.name;
    this.target = new THREE.Vector3();
    this.yaw = 0;
    this.targetYaw = 0;
    this.walk = 0;
    this.sitting = 0;
    this.placed = false;
  }

  setName(name) {
    if (name === this.name) return;
    this.name = name;
    this.nameTag.setText(name);
  }

  say(text) {
    if (!this.bubble) {
      this.bubble = makeLabel(text, { fontSize: 38, near: 6, far: 35, fg: '#24324a', bg: '#ffffff', border: '#2f7de1' });
      this.bubble.position.y = 2.6;
      this.root.add(this.bubble);
    } else this.bubble.setText(text);
    this.bubble.visible = true;
    this.sayLeft = SAY_TIME;
  }

  update(dt) {
    const before = this.root.position.clone();
    if (!this.placed || this.root.position.distanceTo(this.target) > 8) {
      this.root.position.copy(this.target);
      this.yaw = this.targetYaw;
      this.placed = true;
    } else {
      this.root.position.lerp(this.target, 1 - Math.exp(-dt * 10));
      let d = this.targetYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 10));
    }
    this.root.rotation.y = this.yaw;
    // walking: legs and arms swing with the speed; sitting: hips forward, knees down
    const speed = dt > 0 ? Math.hypot(this.root.position.x - before.x, this.root.position.z - before.z) / dt : 0;
    const moving = this.sitting < 0.5 && speed > 0.4;
    this.walk += dt * (moving ? Math.min(speed, 9) * 1.6 : 0);
    const swing = moving ? Math.sin(this.walk) * Math.min(0.6, speed * 0.12) : 0;
    const sit = this.sitting;
    this.legs.forEach(({ hip, knee }, i) => {
      const s = i ? -swing : swing;
      hip.rotation.x = sit * (Math.PI / 2) + (1 - sit) * s;
      knee.rotation.x = -sit * (Math.PI / 2) + (1 - sit) * Math.max(0, -s) * 0.8;
    });
    this.arms.forEach((arm, i) => { arm.rotation.x = (1 - sit) * (i ? swing : -swing) * 0.8 + sit * 0.5; });
    this.body.position.y = -sit * SIT_DROP;
    if (this.bubble && this.sayLeft > 0) {
      this.sayLeft -= dt;
      if (this.sayLeft <= 0) this.bubble.visible = false;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.nameTag.dispose();
    this.bubble?.dispose();
  }
}

export class People {
  /**
   * `seatSpot(cityId, seat)`: where a bench is (its floor point, in world coordinates), or null.
   * `groundY`: the height people stand on.
   */
  constructor(scene, { seatSpot, groundY }) {
    this.scene = scene;
    this.seatSpot = seatSpot;
    this.groundY = groundY;
    this.list = new Map(); // id -> Person
    this.seen = [];
  }

  /** Everyone else, as the room last told us. */
  sync(people) {
    this.seen = people;
    const ids = new Set();
    for (const p of people) {
      if (!p?.id || !p.s) continue;
      ids.add(p.id);
      let person = this.list.get(p.id);
      if (!person) {
        person = new Person(p);
        this.list.set(p.id, person);
        this.scene.add(person.root);
      }
      person.setName(p.name);
      person.s = p.s;
    }
    for (const [id, person] of this.list) if (!ids.has(id)) { person.dispose(); this.list.delete(id); }
  }

  say(id, text) { this.list.get(id)?.say(text); }

  /** The benches other people sit on in city `cityId`. */
  seatsTaken(cityId) {
    const out = new Set();
    for (const p of this.seen) if (p?.s?.c === cityId && p.s.m === 'sit' && Number.isInteger(p.s.seat)) out.add(p.s.seat);
    return out;
  }

  update(dt, myCity) {
    for (const person of this.list.values()) {
      const s = person.s;
      // only people in the same city, walking or sitting, are drawn (not those on the map or flying through a lesson)
      const shown = !!s && s.c === myCity && (s.m === 'walk' || s.m === 'sit');
      person.root.visible = shown;
      if (!shown) { person.placed = false; continue; }
      const spot = s.m === 'sit' ? this.seatSpot(s.c, s.seat) : null;
      if (spot) {
        person.target.copy(spot);
        person.targetYaw = 0; // benches face the board
        person.sitting = Math.min(1, person.sitting + dt * 4);
      } else {
        person.target.set(Number(s.x) || 0, Math.max(this.groundY, (Number(s.y) || EYE) - EYE + this.groundY), Number(s.z) || 0);
        person.targetYaw = Number(s.r) || 0;
        person.sitting = Math.max(0, person.sitting - dt * 4);
      }
      person.update(dt);
    }
  }

  clear() { this.sync([]); }
}
