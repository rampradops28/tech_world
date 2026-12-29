// The way into Tech World: dark outer space with stars, the Moon and a cartoon Earth. Click
// the Earth and the guide flies in to ask if you want to explore; say yes and the guide snaps its fingers, the Earth
// spins up smoothly, and you glide down through its clouds into the world.
// Everything here (the Earth, its clouds, the stars, the Moon) is drawn in code: no image files.
import * as THREE from 'three';
import { TOON_RAMP } from './helpers.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { Guide, GUIDE } from './guide.js';
import { playSnap } from './snap.js';

const $ = (id) => document.getElementById(id);
const ease = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** How long the glide down into the Earth takes, in seconds. */
const DIVE = 3.4;

/** How big the guide is in space. */
const GUIDE_SIZE = 0.38;

/** Fractal noise on the unit sphere, so the map has no seam. */
function fbm(noise, x, y, z, octaves) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { v += noise.noise3d(x * f, y * f, z * f) * amp; f *= 2.03; amp *= 0.5; }
  return v;
}

/** A cartoon Earth map: bright bands of ocean, beach, grass, forest, desert, mountain, snow and polar ice. */
function earthTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const land = new SimplexNoise({ random: mulberry(7) });
  const wet = new SimplexNoise({ random: mulberry(21) });
  const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const W8 = 0.01; // how soft the edge between two bands is
  const C = {
    deep: hex(0x3f6fb8), ocean: hex(0x5a8fd0), shallow: hex(0x8ab9e3), beach: hex(0xeadcb0), grass: hex(0x8cc283),
    forest: hex(0x6a9f6e), desert: hex(0xdcc493), rock: hex(0xa89a8c), snow: hex(0xf4f6f8), ice: hex(0xeef4f8),
  };
  for (let y = 0; y < H; y++) {
    const lat = Math.PI / 2 - (y + 0.5) / H * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x + 0.5) / W * Math.PI * 2;
      const px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
      const e = fbm(land, px * 1.5, sl * 1.5, pz * 1.5, 5);
      const m = fbm(wet, px * 2.2, sl * 2.2, pz * 2.2, 2) - Math.abs(Math.abs(lat) - 0.4) * 0.35;
      let ground = mix(C.desert, C.grass, smooth(-0.22, -0.18, m));
      ground = mix(ground, C.forest, smooth(0.06, 0.1, m));
      // each band blends into the next over a narrow edge, from the deep sea up to the snowy peaks
      let col = C.deep;
      for (const [th, cc] of [[-0.22, C.ocean], [0.02, C.shallow], [0.08, C.beach], [0.11, ground], [0.38, C.rock], [0.5, C.snow]]) {
        col = mix(col, cc, smooth(th - W8, th + W8, e));
      }
      const iceEdge = 1.22 + fbm(wet, px * 4, sl * 4, pz * 4, 2) * 0.18;
      col = mix(col, C.ice, smooth(iceEdge - 0.02, iceEdge + 0.02, Math.abs(lat)));
      const o = (y * W + x) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { map: t };
}

/** Puffy white cartoon clouds as an alpha map, with a short soft edge (never blocky). */
function cloudTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const n = new SimplexNoise({ random: mulberry(99) });
  const warp = new SimplexNoise({ random: mulberry(98) });
  for (let y = 0; y < H; y++) {
    const lat = Math.PI / 2 - (y + 0.5) / H * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x + 0.5) / W * Math.PI * 2;
      const px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
      // a little stretching sideways makes them streak like real weather
      const w = warp.noise3d(px * 1.5, sl * 1.5, pz * 1.5) * 0.35;
      const v = fbm(n, px * 2.8 + w, sl * 4.2, pz * 2.8 - w, 5);
      // only the higher parts of the noise become cloud, so about a third of the Earth is covered
      const t = Math.max(0, Math.min(1, (v - 0.16) / 0.1));
      const a = t * t * (3 - 2 * t) * 0.95;
      const o = (y * W + x) * 4;
      // three.js reads an alpha map from its green channel, so the cloud's thickness goes in the colour
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(a * 255);
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Deep space: nearly black, with a faint band of the galaxy across it. */
function spaceTexture() {
  const W = 2048, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#020309';
  g.fillRect(0, 0, W, H);
  const rnd = mulberry(5);
  // the galaxy band: many faint soft puffs along a gentle wave
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W;
    const y = H * 0.42 + Math.sin(x / W * Math.PI * 2) * H * 0.12 + (rnd() - 0.5) * H * 0.16;
    const r = 30 + rnd() * 110;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const tint = rnd() < 0.7 ? '150,170,220' : '200,160,220';
    grad.addColorStop(0, `rgba(${tint},0.06)`);
    grad.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A small seeded random number generator, so the planet looks the same every time. */
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stars in two layers (many small ones, fewer bright ones), so each layer can twinkle on its own. */
function stars(count, size, seed) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const rnd = mulberry(seed), tint = [[1, 1, 1], [0.8, 0.88, 1], [1, 0.92, 0.8], [0.9, 0.85, 1]];
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s * 300, u * 300, Math.sin(a) * s * 300], i * 3);
    const k = tint[i % tint.length], b = 0.55 + rnd() * 0.45;
    col.set([k[0] * b, k[1] * b, k[2] * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true }));
}

/** The Moon: grey, with darker "seas" and soft round craters. */
function moonTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const n = new SimplexNoise({ random: mulberry(12) });
  for (let y = 0; y < H; y++) {
    const lat = Math.PI / 2 - (y + 0.5) / H * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x + 0.5) / W * Math.PI * 2;
      const px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
      const sea = fbm(n, px * 1.8, sl * 1.8, pz * 1.8, 3);
      const grain = fbm(n, px * 12, sl * 12, pz * 12, 2);
      const v = 168 - Math.max(0, sea) * 150 + grain * 22;
      const o = (y * W + x) * 4;
      img.data[o] = v; img.data[o + 1] = v * 0.98; img.data[o + 2] = v * 0.95; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const rnd = mulberry(13);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W, y = 25 + rnd() * (H - 50), r = 2 + Math.pow(rnd(), 2) * 16;
    const shade = g.createRadialGradient(x + r * 0.2, y + r * 0.2, r * 0.2, x, y, r);
    shade.addColorStop(0, 'rgba(60,58,55,0.35)');
    shade.addColorStop(0.8, 'rgba(60,58,55,0.15)');
    shade.addColorStop(1, 'rgba(255,255,255,0.12)');
    g.fillStyle = shade;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The soft blue glow round the Earth's edge. */
function atmosphere() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { strength: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec3 vNormal;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float strength;
      varying vec3 vNormal;
      void main() {
        float i = pow(clamp(0.6 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 4.0) * strength;
        gl_FragColor = vec4(vec3(0.35, 0.68, 1.0) * i * 1.1, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 48), material);
  return m;
}

export class Intro {
  /**
   * `worldReady` resolves when the world's shaders are compiled; `onEnter` is called once the dive is over and the
   * screen is white, to show the world.
   */
  constructor(renderer, { worldReady, onEnter }) {
    this.renderer = renderer;
    this.onEnter = onEnter;
    this.ready = false;
    worldReady.finally(() => { this.ready = true; });
    this.active = true;
    this.state = 'idle'; // idle -> arrive -> asking -> (later) -> snap -> dive -> whiteout -> done
    this.t = 0;
    this.stateT = 0;
    this.spin = 0.08;

    const scene = new THREE.Scene();
    this.scene = scene;
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.005, 2000);
    camera.position.set(0, 0.15, 5.2);
    this.camera = camera;

    // sunlight from the upper left, so the Earth and the Moon have a bright side and a dark side
    // in front of the Earth and to the left, so you see its day side with a sliver of night on the right
    const SUN = new THREE.Vector3(-6, 2.5, 7);
    scene.add(new THREE.HemisphereLight(0x9cc2ff, 0x241a44, 0.45));
    const light = new THREE.DirectionalLight(0xffffff, 1.9);
    light.position.copy(SUN);
    scene.add(light);
    // dark space with the galaxy's band, and two layers of stars that twinkle
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.MeshBasicMaterial({ map: spaceTexture(), side: THREE.BackSide, toneMapped: false }));
    this.starsSmall = stars(2400, 1.4, 3);
    this.starsBig = stars(260, 2.8, 4);
    scene.add(sky, this.starsSmall, this.starsBig);

    // the Earth, tilted like the real one, with its clouds and its glow
    this.globe = new THREE.Group();
    this.globe.position.y = -0.2;
    this.globe.rotation.z = 0.41;
    scene.add(this.globe);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshToonMaterial({ gradientMap: TOON_RAMP }));
    this.globe.add(this.earth);
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1.025, 96, 64),
      new THREE.MeshToonMaterial({ color: 0xffffff, transparent: true, depthWrite: false, gradientMap: TOON_RAMP }));
    this.globe.add(this.clouds);
    this.atmo = atmosphere();
    this.atmo.position.y = -0.2;
    scene.add(this.atmo);

    // the Moon going round the Earth
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 24), new THREE.MeshToonMaterial({ gradientMap: TOON_RAMP }));
    scene.add(this.moon);

    // the guide, moved by this intro (not standing at a gate)
    this.guide = new Guide();
    this.guide.mode = 'free';
    this.guide.root.scale.setScalar(GUIDE_SIZE);
    // hidden until you click the Earth: then it swoops in from the top right
    this.guideFrom = new THREE.Vector3(4, 1.8, 1.5);
    this.guideSpot = new THREE.Vector3(1.6, -0.15, 2.0);
    this.guide.root.position.copy(this.guideFrom);
    this.guide.root.visible = false;
    scene.add(this.guide.root);

    // the page around it
    this.el = $('intro');
    this.ask = $('intro-ask');
    this.hint = $('intro-hint');
    $('intro-ask-who').textContent = `${GUIDE.emoji} ${GUIDE.name}`;
    $('intro-yes').onclick = () => this.dive();
    $('intro-no').onclick = () => this.later();
    $('intro-skip').onclick = () => this.skip();

    // space, the stars and the title show at once; the Earth and the Moon are painted just after the first frame
    this.globe.visible = this.atmo.visible = this.moon.visible = false;
    this.hint.style.opacity = 0;
    setTimeout(() => this.paint(), 60);

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(9, 9);
    this.hover = false;
    this.onMove = (e) => this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.onClick = (e) => { this.onMove(e); if (this.overEarth()) this.earthClicked(); };
    this.onResize = () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); };
    renderer.domElement.addEventListener('pointermove', this.onMove);
    renderer.domElement.addEventListener('click', this.onClick);
    window.addEventListener('resize', this.onResize);
  }

  /** Draws the maps of the Earth, its clouds and the Moon (about half a second of work), then shows them. */
  paint() {
    Object.assign(this.earth.material, earthTexture());
    this.clouds.material.alphaMap = cloudTexture();
    this.moon.material.map = moonTexture();
    for (const m of [this.earth.material, this.clouds.material, this.moon.material]) m.needsUpdate = true;
    this.globe.visible = this.atmo.visible = this.moon.visible = true;
    this.painted = true;
    this.hint.style.opacity = '';
  }

  overEarth() {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    return this.raycaster.intersectObject(this.earth).length > 0;
  }

  setState(s) { this.state = s; this.stateT = 0; }

  earthClicked() {
    if (!this.painted) return;
    if (this.state === 'idle') {
      this.hint.classList.add('hidden');
      this.guide.root.visible = true;
      this.setState('arrive');
    } else if (this.state === 'later') {
      this.hint.classList.add('hidden');
      this.askNow();
    }
  }

  askNow() {
    this.setState('asking');
    this.guide.gesture('wave', 2);
    this.guide.talk(2.6);
    $('intro-ask-text').innerHTML = `Hi! I'm <b>${GUIDE.name}</b>, your guide. 🌍<br>Do you want to explore <b>Tech World</b>?`;
    this.placeAsk();
    this.ask.classList.remove('hidden');
  }

  later() {
    this.ask.classList.add('hidden');
    this.guide.gesture('wow', 1);
    this.hint.textContent = '👆 Click the Earth when you are ready';
    this.hint.classList.remove('hidden');
    this.setState('later');
  }

  /** "Yes": the guide snaps its fingers, and at the click the glide down into the Earth begins. */
  dive() {
    this.ask.classList.add('hidden');
    this.hint.classList.add('hidden');
    $('intro-skip').classList.add('hidden');
    this.el.classList.add('diving');
    this.setState('snap');
    this.guide.snap(() => {
      playSnap();
      this.camFrom = this.camera.position.clone();
      this.lookFrom = new THREE.Vector3(0, -0.1, 0);
      this.guideFromDive = this.guide.root.position.clone();
      this.setState('dive');
    });
  }

  skip() {
    this.ask.classList.add('hidden');
    $('warp').classList.add('on');
    this.setState('whiteout');
  }

  update(dt) {
    this.t += dt;
    this.stateT += dt;
    const g = this.guide;

    // the Earth turns; during the dive it speeds up smoothly, never in jumps
    const spinTo = this.state === 'dive' ? 0.08 + easeInOut(Math.min(1, this.stateT / (DIVE * 0.8))) * 1.6 : 0.08;
    this.spin += (spinTo - this.spin) * Math.min(1, dt * 3);
    this.earth.rotation.y += this.spin * dt;
    // the stars twinkle
    this.starsSmall.material.opacity = 0.8 + Math.sin(this.t * 1.7) * 0.2;
    this.starsBig.material.opacity = 0.75 + Math.sin(this.t * 2.3 + 1.3) * 0.25;
    this.clouds.rotation.y += (this.spin * 1.25 + 0.02) * dt;
    const a = this.t * 0.18;
    this.moon.position.set(Math.cos(a) * 2.9, 0.35 + Math.sin(a) * 0.25, -1.6 + Math.sin(a) * 1.1);

    // hovering over the Earth makes it swell a little and glow brighter
    const canClick = this.state === 'idle' || this.state === 'later';
    this.hover = canClick && this.overEarth();
    this.renderer.domElement.style.cursor = this.hover ? 'pointer' : '';
    const s = this.globe.scale.x + ((this.hover ? 1.04 : 1) - this.globe.scale.x) * Math.min(1, dt * 8);
    this.globe.scale.setScalar(s);
    this.atmo.scale.setScalar(s);
    this.atmo.material.uniforms.strength.value = this.hover ? 1.35 : 1;

    // the camera drifts gently until the dive
    if (this.state !== 'dive' && this.state !== 'whiteout') {
      this.camera.position.x = Math.sin(this.t * 0.15) * 0.25;
      this.camera.position.y = 0.15 + Math.sin(this.t * 0.11) * 0.08;
      this.camera.lookAt(0, -0.1, 0);
    }

    if (this.state === 'arrive') {
      // the guide swoops in from the top right with a twirl
      const k = ease(Math.min(1, this.stateT / 1.5));
      g.root.position.lerpVectors(this.guideFrom, this.guideSpot, k);
      g.root.position.y += Math.sin(k * Math.PI) * 0.4;
      g.root.rotation.y = (1 - k) * Math.PI * 2 - 0.35;
      if (this.stateT >= 1.6) this.askNow();
    } else if (this.state === 'asking' || this.state === 'later' || this.state === 'snap') {
      g.root.position.copy(this.guideSpot);
      g.root.position.y += Math.sin(this.t * 2) * 0.03;
      g.root.rotation.y += (-0.35 - g.root.rotation.y) * Math.min(1, dt * 4);
    } else if (this.state === 'dive') {
      const T = this.stateT;
      // the guide zooms down to the Earth first, leading the way, and disappears into the clouds
      const k = easeInOut(Math.min(1, T / 1.3));
      g.root.position.lerpVectors(this.guideFromDive, new THREE.Vector3(0.05, -0.15, 0.95), k);
      g.root.scale.setScalar(GUIDE_SIZE * (1 - k * 0.9));
      g.root.rotation.y = -0.35 + k * Math.PI * 2;
      g.root.visible = T < 1.3;
      // the camera glides after it in one smooth curve, ending just above the surface
      const c = easeInOut(Math.min(1, T / DIVE));
      this.camera.position.lerpVectors(this.camFrom, new THREE.Vector3(0, -0.2, 1.07), c);
      this.camera.lookAt(new THREE.Vector3().lerpVectors(this.lookFrom, new THREE.Vector3(0, -0.2, 0), c));
      this.camera.fov = 45 + c * 15;
      this.camera.updateProjectionMatrix();
      // only at the very end, when the Earth fills the screen, the sky fades in quickly as you pass the clouds
      if (T > DIVE * 0.84) $('warp').classList.add('on');
      if (T > DIVE) this.setState('whiteout');
    } else if (this.state === 'whiteout') {
      // wait for the white to cover the screen, and for the world to be ready, then land
      if (!this.ready) $('warp').classList.add('wait');
      if (this.stateT > 0.15 && this.ready) this.finish();
    }
    g.update(dt, this.camera);
  }

  /** Puts the guide's question just above the guide on screen (once: a moving button is hard to click). */
  placeAsk() {
    const p = this.guideSpot.clone().project(this.camera);
    const x = (p.x * 0.5 + 0.5) * window.innerWidth, y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    this.ask.style.left = `${Math.max(10, Math.min(window.innerWidth - 345, x - 165))}px`;
    const below = document.querySelector('#intro .intro-title').getBoundingClientRect().bottom + 14;
    this.ask.style.top = `${Math.max(below, y - 250)}px`;
  }

  finish() {
    this.active = false;
    this.setState('done');
    $('warp').classList.remove('wait');
    this.el.classList.add('hidden');
    this.renderer.domElement.style.cursor = '';
    this.renderer.domElement.removeEventListener('pointermove', this.onMove);
    this.renderer.domElement.removeEventListener('click', this.onClick);
    window.removeEventListener('resize', this.onResize);
    // free the textures and shapes of space (the guide's materials are shared with the world's guides: kept)
    const guide = this.guide.root;
    this.scene.traverse((o) => {
      for (let a = o; a; a = a.parent) if (a === guide) return;
      if (!o.geometry && !o.material) return;
      o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        if (!m) continue;
        m.map?.dispose();
        m.alphaMap?.dispose();
        m.dispose();
      }
    });
    this.onEnter();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
