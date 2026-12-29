// Text in the 3D world: sprites that always face you, and flat text boards.
import * as THREE from 'three';
import { noAO } from './render.js';

function drawText(text, opt) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `${opt.weight} ${opt.fontSize}px "Segoe UI", system-ui, sans-serif`;
  const lines = String(text).split('\n');
  ctx.font = font;
  const lineH = Math.round(opt.fontSize * 1.25);
  const w = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + opt.pad * 2;
  const h = lines.length * lineH + opt.pad * 2;
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  if (opt.bg) {
    ctx.fillStyle = opt.bg;
    const r = Math.min(opt.radius, h / 2);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, r);
    ctx.fill();
    if (opt.border) {
      ctx.strokeStyle = opt.border;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  ctx.fillStyle = opt.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, w / 2, opt.pad + lineH * i + lineH / 2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { tex, w, h };
}

/** Every label, so their size can follow the camera. */
const allLabels = new Set();
const tmp = new THREE.Vector3();

/** Shrinks labels you stand close to (so they never fill the screen) and hides those past their `far` distance. */
export function updateLabels(camera) {
  for (const s of allLabels) {
    const d = camera.position.distanceTo(s.getWorldPosition(tmp));
    const k = Math.min(1, d / s.userData.near);
    s.scale.set(s.userData.w * k, s.userData.h * k, 1);
    s.material.visible = d < s.userData.far;
  }
}

const DEFAULTS = { near: 7, far: Infinity, fontSize: 48, weight: 600, fg: '#ffffff', bg: 'rgba(16,22,40,0.86)', border: null, pad: 16, radius: 18, scale: 0.01 };

/** A label that always faces the camera. `scale` is world units per canvas pixel. Call setText to change it. */
export function makeLabel(text, options = {}) {
  const opt = { ...DEFAULTS, ...options };
  const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const sprite = new THREE.Sprite(mat);
  noAO.add(sprite);
  allLabels.add(sprite);
  sprite.renderOrder = 10;
  sprite.userData.text = null;
  sprite.userData.near = opt.near;
  sprite.userData.far = opt.far;
  sprite.setText = (t) => {
    if (t === sprite.userData.text) return;
    sprite.userData.text = t;
    // a new texture each time: three.js cannot resize a texture once it is on the GPU
    if (mat.map) mat.map.dispose();
    const { tex, w, h } = drawText(t, opt);
    mat.map = tex;
    mat.needsUpdate = true;
    sprite.userData.w = w * opt.scale;
    sprite.userData.h = h * opt.scale;
    sprite.scale.set(sprite.userData.w, sprite.userData.h, 1);
  };
  sprite.dispose = () => { if (mat.map) mat.map.dispose(); mat.dispose(); noAO.delete(sprite); allLabels.delete(sprite); };
  sprite.setText(text);
  return sprite;
}

/** A flat board with text on its front, e.g. for signs. `height` is its world height. */
export function makeTextPlane(text, options = {}) {
  const opt = { ...DEFAULTS, bg: '#1d2742', ...options };
  const { tex, w, h } = drawText(text, opt);
  const height = opt.height ?? 1;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(height * (w / h), height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }),
  );
  mesh.userData.width = height * (w / h);
  return mesh;
}
