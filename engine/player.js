// First-person walking: WASD + mouse look (pointer lock), bumping into buildings, and smooth camera flights for the tour.
import * as THREE from 'three';

const EYE = 1.7;
const RADIUS = 0.5;

export class Player {
  constructor(camera, dom, colliders, bounds) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.bounds = bounds;
    this.pos = new THREE.Vector3(0, EYE, 18);
    this.yaw = 0;
    this.pitch = -0.05;
    this.keys = {};
    this.stick = null;   // the walking stick on a touch screen: { x, y }, each -1 to 1 (engine/touch.js)
    this.locked = false;
    this.inputEnabled = true;
    this.seated = false; // sitting at a bench: no walking, but you can still look round
    this.fly = null;
    this.onLockChange = null;

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (this.locked) this.turn(-e.movementX * 0.0022, -e.movementY * 0.0022);
    });
    // typing in a box (the "Together" chat) does not walk you
    document.addEventListener('keydown', (e) => { if (!e.target?.closest?.('input, textarea, select')) this.keys[e.code] = true; });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
  }

  /** Look round, unless the camera is flying or you are in the middle of something. */
  turn(yaw, pitch) {
    if (this.fly || !(this.inputEnabled || this.seated)) return;
    this.yaw += yaw;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + pitch));
  }

  lock() {
    try {
      const p = this.dom.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch { /* the browser said no; walking with keys still works */ }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  teleport(x, z, yaw = 0) {
    this.fly = null;
    this.pos.set(x, EYE, z);
    this.yaw = yaw;
    this.pitch = -0.05;
  }

  /** Fly the camera to `pos`, looking at `look`, over `dur` seconds. */
  flyTo(pos, look, dur = 1.3) {
    const dir = new THREE.Vector3().subVectors(look, pos);
    let yaw = Math.atan2(-dir.x, -dir.z);
    const pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    // turn the short way round
    while (yaw - this.yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw - this.yaw < -Math.PI) yaw += Math.PI * 2;
    this.fly = { t: 0, dur, fromPos: this.pos.clone(), toPos: pos.clone(), fromYaw: this.yaw, toYaw: yaw, fromPitch: this.pitch, toPitch: pitch };
  }

  update(dt) {
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t * f.t * (3 - 2 * f.t);
      this.pos.lerpVectors(f.fromPos, f.toPos, e);
      this.yaw = f.fromYaw + (f.toYaw - f.fromYaw) * e;
      this.pitch = f.fromPitch + (f.toPitch - f.fromPitch) * e;
      if (f.t >= 1) this.fly = null;
    } else if (this.inputEnabled) {
      const k = this.keys;
      const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - (this.stick?.y ?? 0);
      const side = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (this.stick?.x ?? 0);
      const run = k.ShiftLeft || k.ShiftRight || (this.stick && Math.hypot(this.stick.x, this.stick.y) > 0.95);
      if (fwd || side) {
        const speed = (run ? 16 : 8) * dt;
        const len = Math.hypot(fwd, side);
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        this.pos.x += ((-s * fwd) + (c * side)) / len * speed;
        this.pos.z += ((-c * fwd) + (-s * side)) / len * speed;
      }
      this.pos.y += (EYE - this.pos.y) * Math.min(1, dt * 4);
      this.collide();
    }
    this.camera.position.copy(this.pos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  collide() {
    const p = this.pos;
    for (const c of this.colliders) {
      if (c.off) continue;
      const cx = Math.max(c.minX, Math.min(p.x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * RADIUS;
        p.z = cz + (dz / d) * RADIUS;
      } else {
        // inside the box: leave by the nearest side
        const out = [
          [c.minX - RADIUS - p.x, 0], [c.maxX + RADIUS - p.x, 0],
          [0, c.minZ - RADIUS - p.z], [0, c.maxZ + RADIUS - p.z],
        ].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
        p.x += out[0];
        p.z += out[1];
      }
    }
    const b = this.bounds;
    p.x = Math.max(b.minX, Math.min(b.maxX, p.x));
    p.z = Math.max(b.minZ, Math.min(b.maxZ, p.z));
  }
}
