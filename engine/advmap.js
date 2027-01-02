// Rambo's adventure map: a paper map on a wooden table, in its own little scene. Rambo hops in and snaps its fingers,
// and the map unrolls. Every technology is a pin on it, pointing at its place; grey pins are places not built yet.
// The map fills the screen, seen straight from above with north at the top. Pick an open place and Rambo flies
// straight to it and dives in, with the camera following.
// The map is drawn like a real road map. Everything (the paper, its drawing, the table) is drawn in code.
import { isTouch } from './touch.js';
import * as THREE from 'three';
import { Guide, GUIDE } from './guide.js';
import { playSnap, snapSparks, snapWipe } from './snap.js';
import { progress, LEVELS } from './progress.js';
import { normalFrom } from './textures.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

const $ = (id) => document.getElementById(id);
const PAPER = { w: 64, d: 44 };
const PX = 32; // texture pixels per map unit
const RAMBO_SIZE = 3.4;
const LEAN = -0.95; // Rambo leans back to face the camera above
const FLY = 2.4; // seconds for Rambo's flight into a place
/** What the camera must show: just the paper, so the map fills the screen. */
const VIEW = { minX: -32.5, maxX: 32.5, minZ: -22.5, maxZ: 22.5 };
const VISITED_KEY = 'techworld.visited';
const SERIF = 'Georgia, "Palatino Linotype", "Book Antiqua", serif';

const ease = (k) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

/** The crossings between places, with names, so Rambo has something to call out on the way. */
const STOPS = {
  camp: { at: [0, 17], name: 'Camp' },
  square: { at: [0, 6], name: 'Request Square', label: [0, -1.0] },
  bridge: { at: [12, 5], name: 'Bridge of Bytes', label: [0, -1.25] },
  pier: { at: [23.5, 2], name: 'Packet Pier', label: [0, 1.5] },
  forest: { at: [-12, 1], name: 'Server Forest', label: [0, 1.6] },
  cache: { at: [-7, -9], name: 'Cache Crossing', label: [0, 1.4] },
  pass: { at: [2, -9.5], name: 'Firewall Pass', label: [0, 1.4] },
};
/** The roads: each one joins two stops or places (by id). */
const ROADS = [
  ['camp', 'square'], ['square', 'bridge'], ['bridge', 'pier'], ['pier', 'kafka'], ['pier', 'outbox'], ['pier', 'watchtower'],
  ['square', 'temporal'], ['square', 'k8s'], ['k8s', 'docker'], ['square', 'forest'], ['forest', 'docker'], ['forest', 's3'],
  ['forest', 'cache'], ['square', 'telephone'], ['telephone', 'cache'], ['cache', 'redis'], ['redis', 'postgres'], ['redis', 's3'],
  ['telephone', 'mcp'], ['mcp', 'pass'], ['cache', 'pass'], ['pass', 'gateway'], ['pass', 'passport'], ['bridge', 'mcp'],
  ['cache', 'wordfactory'], ['wordfactory', 'learninggym'], ['learninggym', 'memorydesk'], ['memorydesk', 'meaningmap'],
  ['postgres', 'lookup'], ['mcp', 'agents'],
];
/** The regions' names, written faintly across the paper: [text, x, z, letter spacing (default 7)]. */
const REGIONS = [
  ['SECURITY', 16, -17.4], ['DATA & STORAGE', -14.5, -5], ['APIs', -0.5, -6.6],
  ['MESSAGING', 17, -8.6], ['CONTAINERS & WORKFLOWS', -20.6, 21.0, 2], ['AI', -12.5, -20.6],
];

/** Where the coast is, at a given z: the sea is east of it (with a cape for the lighthouse). */
const coastX = (z) => 23.5 + 2 * Math.sin(z * 0.45 + 0.6) + 4.5 * Math.exp(-(((z + 12) / 3.5) ** 2));
const RIVER = [[13, -22.5], [12.5, -15], [11.4, -8], [12, -1], [12, 5], [11, 10], [12.8, 15], [17, 18], [22, 19.6], [26, 20.2]];

/** A random source that gives the same numbers every time, for the noise. */
const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A seeded random number from 0 to 1. */
const rnd = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export class AdventureMap {
  /**
   * `districts` each need `map: [x, z]` (x from -32 to 32, z from -22 to 22) and `line` (what Rambo says about it).
   * `onArrive(d, reveal)` runs when the screen is covered at the end of a journey: set up the city, then call reveal().
   * `onBack()` runs on Esc or M (go back to the city you came from), `speak(text)` reads a line aloud,
   * `environment()` gives the reflections to use.
   */
  constructor(renderer, { districts, onArrive, onBack, speak, environment }) {
    this.renderer = renderer;
    this.districts = districts;
    this.onArrive = onArrive;
    this.onBack = onBack;
    this.speak = speak ?? (() => {});
    this.environment = environment ?? (() => null);
    this.active = false;
    this.state = 'off';
    this.stateT = 0;
    this.t = 0;
    this.from = 'camp';
    this.back = null; // the city to go back to, if any
    this.visited = new Set(JSON.parse(localStorage.getItem(VISITED_KEY) || '[]'));

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x24170e);
    scene.fog = new THREE.Fog(0x24170e, 100, 200);
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 400);
    this.camera.up.set(0, 0, -1); // north at the top: looking straight down, the map never turns
    this.look = new THREE.Vector3((VIEW.minX + VIEW.maxX) / 2, 0, (VIEW.minZ + VIEW.maxZ) / 2);

    // a warm desk lamp from the top left, and a soft fill
    scene.add(new THREE.HemisphereLight(0xfff3dc, 0x5a3a20, 1.25));
    const lamp = new THREE.DirectionalLight(0xffeccc, 2.4);
    lamp.position.set(-26, 48, 22);
    lamp.target.position.set(0, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    Object.assign(lamp.shadow.camera, { left: -46, right: 46, top: 36, bottom: -36, near: 1, far: 140 });
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.03;
    scene.add(lamp, lamp.target);

    this.nodes = this.makeNodes();
    this.buildTable();
    this.buildPaper();
    this.buildLandmarks();

    // Rambo stands on the map's lower left corner
    this.rambo = new Guide();
    this.rambo.mode = 'free';
    this.rambo.root.scale.setScalar(RAMBO_SIZE);
    scene.add(this.rambo.root);
    this.ramboSpot = new THREE.Vector3(-27.5, RAMBO_SIZE * 1.0, 9);
    this.ramboFrom = new THREE.Vector3(-44, RAMBO_SIZE * 1.0, 12);

    // the page around it
    this.el = $('advmap');
    this.sayEl = $('map-say');
    this.tipEl = $('map-tip');
    this.hintEl = $('map-hint');
    this.backEl = $('map-back');
    $('map-say-who').textContent = `${GUIDE.emoji} ${GUIDE.name}`;
    this.backEl.onclick = (e) => { e.stopPropagation(); if (this.canLeave()) this.onBack?.(); };

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(9, 9);
    this.mousePx = { x: 0, y: 0 };
    this.hovered = null;
    const dom = renderer.domElement;
    const point = (e) => {
      this.mousePx = { x: e.clientX, y: e.clientY };
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    };
    // on a tall, narrow screen only part of the map fits: a finger (or the mouse, held down) drags it sideways
    let drag = null;
    dom.addEventListener('pointerdown', (e) => {
      point(e); // a finger does not move before it taps
      drag = this.active && this.state === 'idle' ? { id: e.pointerId, x: e.clientX, from: e.clientX } : null;
      this.dragged = false;
    });
    dom.addEventListener('pointermove', (e) => {
      point(e);
      if (!drag || e.pointerId !== drag.id) return;
      if (Math.abs(e.clientX - drag.from) > 8) this.dragged = true;
      this.pan(drag.x - e.clientX);
      drag.x = e.clientX;
    });
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { drag = null; });
    dom.addEventListener('click', () => { if (this.active && !this.dragged) this.clicked(); });
    document.addEventListener('keydown', (e) => {
      if (!this.active || e.target.closest?.('input, textarea')) return;
      if ((e.code === 'Escape' || e.code === 'KeyM') && this.canLeave()) this.onBack?.();
    });
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });

  }

  // ---------------------------------------------------------------------
  // building it
  // ---------------------------------------------------------------------

  /** Every stop and place on the map, by id, with its position and the roads out of it. */
  makeNodes() {
    const nodes = {};
    for (const [id, s] of Object.entries(STOPS)) nodes[id] = { id, x: s.at[0], z: s.at[1], name: s.name, stop: s, links: [] };
    for (const d of this.districts) nodes[d.id] = { id: d.id, x: d.map[0], z: d.map[1], name: d.name, district: d, links: [] };
    for (const [a, b] of ROADS) { nodes[a].links.push(b); nodes[b].links.push(a); }
    return nodes;
  }

  /** The points along the road from a to b: a gentle curve, the same every time (and the same on the paper). */
  roadPoints(a, b) {
    const flip = a > b;
    const A = this.nodes[flip ? b : a], B = this.nodes[flip ? a : b];
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const bend = (rnd(A.x * 7 + B.z * 3) - 0.5) * 0.3 * len;
    const cx = (A.x + B.x) / 2 - ((B.z - A.z) / len) * bend, cz = (A.z + B.z) / 2 + ((B.x - A.x) / len) * bend;
    const n = Math.max(2, Math.ceil(len / 0.25));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, u = 1 - k;
      pts.push([u * u * A.x + 2 * u * k * cx + k * k * B.x, u * u * A.z + 2 * u * k * cz + k * k * B.z]);
    }
    return flip ? pts.reverse() : pts;
  }

  buildTable() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    for (let y = 0; y < 512; y++) {
      const v = Math.sin(y * 0.06 + Math.sin(y * 0.011) * 4) * 14 + Math.sin(y * 0.31) * 5 + (rnd(y) - 0.5) * 10;
      g.fillStyle = `rgb(${138 + v}, ${88 + v * 0.7}, ${50 + v * 0.45})`;
      g.fillRect(0, y, 512, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 3.5);
    tex.anisotropy = 8;
    // the grain as relief too (a normal map made from the same picture)
    const relief = new THREE.CanvasTexture(normalFrom(c, 3));
    relief.wrapS = relief.wrapT = THREE.RepeatWrapping;
    relief.repeat.copy(tex.repeat);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(260, 190), new THREE.MeshLambertMaterial({ map: tex, normalMap: relief }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.06;
    table.receiveShadow = true;
    this.scene.add(table);

    // a pencil lying by the map
    const pencil = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 9, 6), new THREE.MeshLambertMaterial({ color: 0xf2b632 }));
    const wood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 6), new THREE.MeshLambertMaterial({ color: 0xe9c99a }));
    wood.position.y = 5.1;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 6), new THREE.MeshLambertMaterial({ color: 0x333333 }));
    tip.position.y = 5.55;
    const rubber = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1, 12), new THREE.MeshLambertMaterial({ color: 0xff8f9a }));
    rubber.position.y = -5;
    pencil.add(body, wood, tip, rubber);
    pencil.rotation.set(Math.PI / 2, 0, 1.2);
    pencil.position.set(36, 0.4, 19);
    pencil.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(pencil);
  }

  buildPaper() {
    const geo = new THREE.PlaneGeometry(PAPER.w, PAPER.d, 180, 1);
    const pos = geo.attributes.position;
    // lie it flat: the plane's x stays x, its y becomes -z (so its front faces up)
    this.flatX = new Float32Array(pos.count);
    this.flatZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { this.flatX[i] = pos.getX(i); this.flatZ[i] = -pos.getY(i); }
    this.paperGeo = geo;
    this.texture = this.paint();
    // shown in its own colours, like a printed map, not tinted by the warm lamp
    const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    const back = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xf4f2ee, side: THREE.BackSide }));
    for (const m of [front, back]) { m.receiveShadow = true; m.castShadow = true; m.frustumCulled = false; this.scene.add(m); }
    this.roll = -PAPER.w / 2;
    this.setRoll(this.roll);
  }

  /** Unrolls the paper up to x = `xr`: flat to the left of it, wound round a roll to the right of it. */
  setRoll(xr) {
    const pos = this.paperGeo.attributes.position;
    const R0 = 1.15, shrink = 0.16 / (Math.PI * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = this.flatX[i], z = this.flatZ[i];
      if (x <= xr) { pos.setXYZ(i, x, 0.02, z); continue; }
      const th = (x - xr) / R0;
      const r = Math.max(0.35, R0 - shrink * th);
      pos.setXYZ(i, xr + r * Math.sin(th), 0.02 + R0 - r * Math.cos(th), z);
    }
    pos.needsUpdate = true;
    this.paperGeo.computeVertexNormals();
  }

  /** The paper's relief, as a normal map: fibres and soft wrinkles. */
  paperRelief() {
    const W = 1024, H = Math.round(1024 * PAPER.d / PAPER.w);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#808080';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      const x = rnd(i + 900) * W, y = rnd(i + 950) * H, r = 30 + rnd(i + 990) * 120;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${rnd(i) > 0.5 ? '255,255,255' : '0,0,0'},0.12)`);
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 5000; i++) {
      const x = rnd(i + 2000) * W, y = rnd(i + 9000) * H, a = rnd(i + 16000) * Math.PI, l = 2 + rnd(i + 23000) * 7;
      g.strokeStyle = `rgba(255,255,255,${0.15 + rnd(i + 30000) * 0.25})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const tex = new THREE.CanvasTexture(normalFrom(c, 2.2));
    tex.anisotropy = 8;
    return tex;
  }

  /** Map units to texture pixels. */
  px(x, z) { return [(x + PAPER.w / 2) * PX, (z + PAPER.d / 2) * PX]; }

  /**
   * Draws the whole map on a canvas, like a real road map: land with soft hill shading, parks and woods, the sea and
   * the river, towns with their streets round each place, the roads between them, names, a north arrow and a scale.
   */
  paint() {
    const W = PAPER.w * PX, H = PAPER.d * PX;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const P = (x, z) => this.px(x, z);
    const U = PX; // one map unit, in pixels
    const SANS = '"Segoe UI", Roboto, Arial, sans-serif';

    // ---- the land: worked out on a small grid, then drawn smoothly over the whole map ----
    {
      const S = 4; // pixels of the map per cell of the grid
      const gw = Math.ceil(W / S), gh = Math.ceil(H / S);
      const small = document.createElement('canvas');
      small.width = gw; small.height = gh;
      const sg = small.getContext('2d');
      const img = sg.createImageData(gw, gh);
      const hNoise = new SimplexNoise({ random: seeded(31) });
      const gNoise = new SimplexNoise({ random: seeded(57) });
      const fbm = (n, x, y, oct) => { let v = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { v += a * n.noise(x * f, y * f); a *= 0.5; f *= 2; } return v; };
      // higher ground in the north, a little everywhere else
      const height = (x, z) => fbm(hNoise, x * 0.05, z * 0.05, 3) * (1 + Math.max(0, (-z - 8) / 10) * 1.6);
      const towns = [...this.districts.map((d) => d.map), ...Object.values(STOPS).map((t) => t.at)];
      const mix = (a, b, t) => a + (b - a) * t;
      for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
          const x = (i * S) / U - PAPER.w / 2, z = (j * S) / U - PAPER.d / 2;
          // hill shading: light from the north-west
          const h = height(x, z);
          const shade = (height(x + 0.25, z + 0.25) - h) * -4;
          let r = 241, gr = 237, bl = 228;
          // parks and woods where the ground is greener, more of them on the hills
          const green = fbm(gNoise, x * 0.06, z * 0.06, 3) + h * 0.2;
          if (green > 0.16) {
            const t = Math.min(1, (green - 0.16) / 0.03);
            const deep = green > 0.34 ? Math.min(1, (green - 0.34) / 0.03) : 0;
            r = mix(r, mix(205, 186, deep), t); gr = mix(gr, mix(229, 216, deep), t); bl = mix(bl, mix(184, 160, deep), t);
          }
          // built-up ground round each town
          let near = 0;
          for (const [tx, tz] of towns) near = Math.max(near, 1 - Math.hypot(x - tx, z - tz) / 3.6);
          if (near > 0) { const t = Math.min(1, near * 3); r = mix(r, 232, t); gr = mix(gr, 227, t); bl = mix(bl, 219, t); }
          // a sandy beach along the coast
          const fromCoast = coastX(z) - x;
          if (fromCoast < 0.9) { const t = Math.max(0, 1 - fromCoast / 0.9); r = mix(r, 246, t); gr = mix(gr, 238, t); bl = mix(bl, 212, t); }
          const k = 1 + Math.max(-0.05, Math.min(0.05, shade));
          const o = (j * gw + i) * 4;
          img.data[o] = r * k; img.data[o + 1] = gr * k; img.data[o + 2] = bl * k; img.data[o + 3] = 255;
        }
      }
      sg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(small, 0, 0, W, H);
    }

    // ---- the streets of each town: a small, slightly turned grid round each place ----
    g.lineCap = 'round';
    for (const [k, d] of this.districts.entries()) {
      const [cx, cy] = P(...d.map);
      g.save();
      g.translate(cx, cy);
      g.rotate((rnd(k + 40) - 0.5) * 0.6);
      g.beginPath(); g.arc(0, 0, 3.1 * U, 0, Math.PI * 2); g.clip();
      for (let v = -3; v <= 3; v += 0.75) {
        g.beginPath(); g.moveTo(v * U, -3.2 * U); g.lineTo(v * U, 3.2 * U);
        g.moveTo(-3.2 * U, (v + 0.35) * U); g.lineTo(3.2 * U, (v + 0.35) * U);
        g.strokeStyle = '#d6cfc4'; g.lineWidth = 0.16 * U; g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 0.1 * U; g.stroke();
      }
      g.restore();
    }

    // ---- the sea, east of the coast ----
    g.beginPath();
    g.moveTo(...P(coastX(-22.5), -22.5));
    for (let z = -22.5; z <= 22.5; z += 0.25) g.lineTo(...P(coastX(z), z));
    g.lineTo(W, H); g.lineTo(W, 0); g.closePath();
    g.fillStyle = '#aad3df';
    g.fill();
    g.beginPath();
    for (let z = -22.5; z <= 22.5; z += 0.25) g[z === -22.5 ? 'moveTo' : 'lineTo'](...P(coastX(z), z));
    g.strokeStyle = '#8fbccb'; g.lineWidth = 3; g.stroke();

    // ---- the river, from the hills down to the sea ----
    const riverPath = () => {
      g.beginPath();
      g.moveTo(...P(...RIVER[0]));
      for (let i = 1; i < RIVER.length - 1; i++) {
        const [x, y] = P(...RIVER[i]);
        const [nx, ny] = P(...RIVER[i + 1]);
        g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      g.lineTo(...P(...RIVER[RIVER.length - 1]));
    };
    g.lineJoin = 'round';
    riverPath(); g.strokeStyle = '#8fbccb'; g.lineWidth = 0.62 * U; g.stroke();
    riverPath(); g.strokeStyle = '#aad3df'; g.lineWidth = 0.5 * U; g.stroke();

    // ---- the roads: a pale grey edge and a white or yellow top, as on a road map ----
    const roads = ROADS.map(([a, b]) => this.roadPoints(a, b));
    const trace = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...P(x, z))); };
    // the main roads (out of the square and along the coast) are yellow
    const main = ROADS.map(([a, b]) => [a, b].includes('square') || [a, b].includes('pier') || [a, b].includes('bridge'));
    for (const pts of roads) { trace(pts); g.strokeStyle = '#c4b9a8'; g.lineWidth = 0.48 * U; g.stroke(); }
    roads.forEach((pts, i) => { trace(pts); g.strokeStyle = main[i] ? '#fcd581' : '#ffffff'; g.lineWidth = 0.36 * U; g.stroke(); });

    // writing with a soft halo, so it reads over anything
    const write = (text, x, z, { size = 0.8, style = '', colour = '#3c3c3c', halo = 'rgba(255, 255, 255, 0.85)', spacing = 0, font = SANS } = {}) => {
      g.font = `${style} ${Math.round(size * U)}px ${font}`;
      g.letterSpacing = `${spacing}px`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const [px, py] = P(x, z);
      if (halo) { g.strokeStyle = halo; g.lineWidth = size * U * 0.3; g.lineJoin = 'round'; g.strokeText(text, px, py); }
      g.fillStyle = colour;
      g.fillText(text, px, py);
      g.letterSpacing = '0px';
    };

    // the regions, in grey capitals as a real map names its areas
    for (const [name, x, z, spacing = 7] of REGIONS) write(name, x, z, { size: 0.9, style: '600', colour: 'rgba(110, 110, 110, 0.75)', halo: 'rgba(255, 255, 255, 0.5)', spacing });
    write('OCEAN', 29, -2, { size: 0.8, style: 'italic 600', colour: '#5b8fa3', halo: null, spacing: 10 });

    // where you start: a green dot with a white ring
    {
      const [x, y] = P(0, 17);
      g.beginPath(); g.arc(x, y, 0.55 * U, 0, Math.PI * 2);
      g.fillStyle = '#ffffff'; g.fill();
      g.beginPath(); g.arc(x, y, 0.38 * U, 0, Math.PI * 2);
      g.fillStyle = '#1e9e5a'; g.fill();
      write('Start here', 0, 18.3, { size: 0.68, style: '700', colour: '#1b7a47' });
    }

    // the places: a small shadow where each pin stands, and its name just under it
    for (const d of this.districts) {
      const [x, z] = d.map;
      const [sx, sy] = P(x, z);
      g.beginPath(); g.ellipse(sx, sy, 0.75 * U, 0.3 * U, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(40, 40, 40, 0.22)'; g.fill();
      write(d.name, x, z + 1.25, { size: 0.86, style: '700' });
      write(d.module ? d.tech : 'not explored yet', x, z + 2.12, { size: 0.54, style: 'italic 600', colour: d.module ? '#c0392b' : '#8a8a8a' });
    }

    // a north arrow and a scale bar, bottom left
    {
      const [x, y] = P(-29.6, 14.6);
      g.beginPath(); g.moveTo(x, y - 1.3 * U); g.lineTo(x + 0.55 * U, y + 0.6 * U); g.lineTo(x, y + 0.2 * U); g.closePath();
      g.fillStyle = '#3c3c3c'; g.fill();
      g.beginPath(); g.moveTo(x, y - 1.3 * U); g.lineTo(x - 0.55 * U, y + 0.6 * U); g.lineTo(x, y + 0.2 * U); g.closePath();
      g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#3c3c3c'; g.lineWidth = 3; g.stroke();
      write('N', -29.6, 14.6 - 2.0, { size: 0.75, style: '700' });
      const [bx, by] = P(-30.6, 18.9);
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#3c3c3c'; g.fillRect(bx + i * U, by, U, 0.22 * U); }
      g.strokeStyle = '#3c3c3c'; g.lineWidth = 2; g.strokeRect(bx, by, 4 * U, 0.22 * U);
      write('0', -30.6, 18.45, { size: 0.42, style: '600', halo: null });
      write('2 km', -26.6, 18.45, { size: 0.42, style: '600', halo: null });
    }

    // the title, on a white card at the top
    {
      const [x, y] = P(0, -20.1);
      const w = 7.4 * U, h = 2.3 * U;
      g.shadowColor = 'rgba(0, 0, 0, 0.18)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
      g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 0.4 * U);
      g.fillStyle = '#ffffff'; g.fill();
      g.shadowColor = 'transparent';
      write('TECH WORLD', 0, -20.5, { size: 1.05, style: '700', colour: '#2b2b2b', halo: null, spacing: 10 });
      write(`${GUIDE.name}'s adventure map`, 0, -19.45, { size: 0.55, style: '600', colour: '#777777', halo: null });
    }

    // a thin frame round the edge
    g.strokeStyle = '#9a9a9a'; g.lineWidth = 4;
    g.strokeRect(0.4 * U, 0.4 * U, W - 0.8 * U, H - 0.8 * U);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  /** One map pin as a picture: a teardrop in the place's colour, with its emoji in a white circle. */
  pinTexture(emoji, open, visited) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 320;
    const g = c.getContext('2d');
    const cx = 128, cy = 118, r = 100;
    // the teardrop: a circle running down to a point at the bottom
    g.beginPath();
    g.arc(cx, cy, r, Math.PI * 0.82, Math.PI * 0.18);
    g.quadraticCurveTo(cx + 34, 250, cx, 312);
    g.quadraticCurveTo(cx - 34, 250, cx - r * Math.cos(Math.PI * 0.18), cy + r * Math.sin(Math.PI * 0.18));
    g.closePath();
    g.fillStyle = open ? '#d9412b' : '#9b958b';
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = open ? '#7a1e12' : '#5f5a52';
    g.stroke();
    // a soft shine on the left
    g.beginPath(); g.arc(cx - 40, cy - 42, 22, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.28)'; g.fill();
    // the white circle and the emoji
    g.beginPath(); g.arc(cx, cy, 64, 0, Math.PI * 2);
    g.fillStyle = '#fffaf0'; g.fill();
    g.font = '76px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = open ? 1 : 0.55;
    g.fillText(emoji, cx, cy + 4);
    g.globalAlpha = 1;
    // a gold star once you have been there
    if (visited) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? 14 : 32, an = -Math.PI / 2 + i * Math.PI / 5;
        g[i ? 'lineTo' : 'moveTo'](214 + Math.cos(an) * rr, 44 + Math.sin(an) * rr);
      }
      g.closePath();
      g.fillStyle = '#f5b800'; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#8a5a2b'; g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /** The places: a pin standing on each one, pointing at the spot on the map. Grey pins are not built yet. */
  buildLandmarks() {
    const PIN_H = 3.4; // how tall a pin is, in map units
    this.landmarks = this.districts.map((d) => {
      const open = !!d.module;
      const holder = new THREE.Group();
      holder.position.set(d.map[0], 0.5, d.map[1]);
      holder.scale.setScalar(0.0001);
      const plain = this.pinTexture(d.emoji, open, false);
      const starred = open ? this.pinTexture(d.emoji, open, true) : plain;
      const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: plain, transparent: true }));
      pin.center.set(0.5, 0); // the tip of the pin sits on the place
      pin.scale.set(PIN_H * 0.8, PIN_H, 1);
      holder.add(pin);
      // what the mouse finds: the pin and its name under it
      const pick = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 6.6), new THREE.MeshBasicMaterial());
      pick.position.z = -0.6;
      pick.visible = false;
      holder.add(pick);
      this.scene.add(holder);
      return { d, holder, pin, plain, starred, pick, popT: -1, hover: 0, wiggle: 0, mx: d.map[0], mz: d.map[1] };
    });
  }

  // ---------------------------------------------------------------------
  // opening and closing
  // ---------------------------------------------------------------------

  /** Shows the map: Rambo hops in, snaps, and it unrolls. `from` is where you are (a place's id, or 'camp'). */
  open({ from = 'camp', back = null } = {}) {
    this.active = true;
    this.from = this.nodes[from] ? from : 'camp';
    this.back = back;
    this.target = null;
    this.scene.environment = this.environment();
    this.el.classList.remove('hidden');
    document.body.classList.add('on-map');
    this.backEl.classList.toggle('hidden', !back);
    if (back) this.backEl.textContent = `⬅ Back to ${back.emoji} ${back.name}`;
    this.hint('');
    this.hideSay();
    this.tipEl.classList.add('hidden');
    this.hovered = null;
    // rolled up, with nothing on it yet
    this.roll = -PAPER.w / 2;
    this.setRoll(this.roll);
    for (const L of this.landmarks) {
      L.popT = -1;
      L.holder.scale.setScalar(0.0001);
      L.pin.material.map = this.visited.has(L.d.id) ? L.starred : L.plain;
    }
    this.camera.fov = 38;
    this.camera.updateProjectionMatrix();
    this.look.x = VIEW.minX; // where Rambo hops in (only matters where the map is wider than the screen)
    this.placeCamera();
    this.rambo.root.visible = true;
    this.rambo.root.position.copy(this.ramboFrom);
    this.rambo.root.scale.setScalar(RAMBO_SIZE);
    this.rambo.root.rotation.set(LEAN, 0, 0);
    this.setState('hop');
  }

  close() {
    this.active = false;
    this.setState('off');
    this.el.classList.add('hidden');
    document.body.classList.remove('on-map');
    this.renderer.domElement.style.cursor = '';
  }

  /** Esc or M take you back to the city you came from, but not in the middle of a journey. */
  canLeave() { return !!this.back && ['hop', 'snap', 'unroll', 'idle'].includes(this.state); }

  markVisited(id) {
    this.visited.add(id);
    localStorage.setItem(VISITED_KEY, JSON.stringify([...this.visited]));
  }

  setState(s) { this.state = s; this.stateT = 0; }

  hint(text) { this.hintEl.textContent = text; this.hintEl.classList.toggle('hidden', !text); }

  /** Rambo says something in the bubble over its head (and out loud, if `aloud` and the voice is on). */
  say(text, { aloud = false, talk } = {}) {
    this.sayText = text;
    $('map-say-text').textContent = text;
    this.sayEl.classList.remove('hidden');
    this.rambo.talk(talk ?? Math.min(4, text.length * 0.045));
    if (aloud) this.speak(text);
    // the bubble goes once there has been time to read it, so it never sits over the map
    clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => this.hideSay(), 2500 + text.length * 55);
  }

  hideSay() { clearTimeout(this.sayTimer); this.sayEl.classList.add('hidden'); this.sayText = null; }

  // ---------------------------------------------------------------------
  // the camera
  // ---------------------------------------------------------------------

  /** Slides the map sideways by some pixels, where it is wider than the screen. */
  pan(px) {
    if (this.sideways > 0) this.look.x += px * (VIEW.maxZ - VIEW.minZ) / window.innerHeight;
  }

  /**
   * The camera straight above the map, just far enough back to show all of it. On a screen taller than it is wide
   * (a phone) it shows the map's full height instead, and you drag it sideways: all of it would be too small to read.
   */
  placeCamera() {
    const span = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 2;
    const tall = this.camera.aspect < 1;
    const high = (VIEW.maxZ - VIEW.minZ) / span, wide = (VIEW.maxX - VIEW.minX) / (span * this.camera.aspect);
    const dist = tall ? high : Math.max(high, wide);
    this.sideways = tall ? ((VIEW.maxX - VIEW.minX) - (VIEW.maxZ - VIEW.minZ) * this.camera.aspect) / 2 : 0;
    this.look.x = Math.max(-this.sideways, Math.min(this.sideways, this.look.x));
    const dir = new THREE.Vector3(0, 1, 0);
    this.camera.position.copy(this.look).addScaledVector(dir, dist);
    this.camera.lookAt(this.look);
  }

  toScreen(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  }

  // ---------------------------------------------------------------------
  // pointing and clicking
  // ---------------------------------------------------------------------

  pickAt() {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.landmarks.map((L) => L.pick), false);
    return hits.length ? this.landmarks.find((L) => L.pick === hits[0].object) : null;
  }

  hover(L) {
    if (L === this.hovered) return;
    this.hovered = L;
    this.renderer.domElement.style.cursor = L ? 'pointer' : '';
    if (!L) { this.tipEl.classList.add('hidden'); return; }
    const { d } = L;
    const p = progress.of(d.id);
    const badges = LEVELS.filter((l) => p.levels[l].badge).length;
    const status = d.module
      ? `✅ Open${this.visited.has(d.id) ? ' · 🚩 visited' : ''}${badges ? ` · ${'🏅'.repeat(badges)}` : ''}`
      : '☁️ Not explored yet · coming soon';
    this.tipEl.innerHTML = `<b>${d.emoji} ${d.name}</b><small>${d.tech}</small><div>${status}</div>` +
      `<div class="tip-go">${d.module ? `👆 Click and ${GUIDE.name} flies you there` : `👆 Click to ask ${GUIDE.name}`}</div>`;
    this.tipEl.classList.remove('hidden');
    this.say(d.line);
  }

  clicked() {
    if (this.state !== 'idle') return;
    const L = this.pickAt();
    if (!L) return;
    if (L.d.module) this.travel(L.d);
    else {
      L.wiggle = 1;
      this.rambo.gesture('wave', 1.6);
      const open = this.districts.filter((d) => d.module).map((d) => `${d.emoji} ${d.name}`).join(', ');
      this.say(`🚧 ${L.d.name} is still being built. Grey pins are coming soon. Open now: ${open}.`, { aloud: true });
    }
  }

  // ---------------------------------------------------------------------
  // the flight
  // ---------------------------------------------------------------------

  /** Rambo flies straight to the place, in an arc, and dives in through its door; the camera follows it down. */
  travel(d) {
    this.target = d;
    this.hover(null);
    this.hint('');
    this.backEl.classList.add('hidden');
    const L = this.landmarks.find((x) => x.d === d);
    const from = this.ramboSpot.clone();
    const door = new THREE.Vector3(L.mx, 1.2, L.mz + 0.6);
    const top = from.clone().lerp(door, 0.5);
    top.y = 10;
    this.flight = { from, top, door, inside: new THREE.Vector3(L.mx, 0.6, L.mz) };
    this.swoopFrom = { pos: this.camera.position.clone(), look: this.look.clone(), fov: this.camera.fov };
    this.swoopTo = { pos: new THREE.Vector3(L.mx, 9, L.mz + 12), look: new THREE.Vector3(L.mx, 1.2, L.mz) };
    this.rambo.gesture('cheer', 0.9);
    this.say(`Let's go to ${d.emoji} ${d.name}! Hold on tight!`, { aloud: true, talk: 1.6 });
    this.setState('takeoff');
  }

  // ---------------------------------------------------------------------
  // every frame
  // ---------------------------------------------------------------------

  update(dt) {
    this.t += dt;
    this.stateT += dt;
    const T = this.stateT, R = this.rambo.root;

    if (this.state !== 'fly') this.placeCamera();

    if (this.state === 'hop') {
      // three hops in from the left
      const k = Math.min(1, T / 1.3);
      R.position.lerpVectors(this.ramboFrom, this.ramboSpot, ease(k));
      R.position.y = this.ramboSpot.y + Math.abs(Math.sin(k * Math.PI * 3)) * 2.4 * (1 - k * 0.3);
      R.rotation.set(LEAN, 0.3 + Math.sin(k * Math.PI * 3) * 0.15, 0);
      if (k >= 1) {
        this.setState('snap');
        this.say(this.back ? 'Where to next? Let me open the map…' : `Here's my map of Tech World! Watch this…`, { talk: 1.4 });
        this.rambo.snap(() => {
          playSnap();
          const h = this.toScreen(this.rambo.handPosition());
          snapSparks(h.x, h.y);
          this.setState('unroll');
        });
      }
    } else if (this.state === 'snap') {
      R.position.copy(this.ramboSpot);
    } else if (this.state === 'unroll') {
      const k = Math.min(1, T / 1.8);
      this.roll = -PAPER.w / 2 + (PAPER.w + 1.2) * easeInOut(k);
      this.setRoll(this.roll);
      for (const L of this.landmarks) if (L.popT < 0 && this.roll > L.mx + 2.6) L.popT = 0;
      if (k >= 1) {
        for (const L of this.landmarks) if (L.popT < 0) L.popT = 0;
        this.setState('idle');
        this.rambo.gesture('point', 1.4);
        this.say(this.back
          ? 'Every pin is one technology. Pick where we go next!'
          : `Every pin is one technology.${this.landmarks.some((L) => !L.d.module) ? ' Grey pins are still being built.' : ''} Where shall we go?`, { aloud: !this.back });
        this.hint(this.sideways > 0 ? '👆 Drag to see the rest of the map · tap a place to travel there'
          : isTouch ? '👆 Tap a place to travel there'
            : `👆 Point at a place to hear about it · click to travel there${this.back ? ' · M or Esc goes back' : ''}`);
        this.backEl.classList.toggle('hidden', !this.back);
      }
    } else if (this.state === 'idle') {
      this.hover(this.pickAt());
    } else if (this.state === 'takeoff') {
      // a little crouch, then the jump
      R.position.copy(this.ramboSpot);
      R.position.y -= Math.sin(Math.min(1, T / 0.45) * Math.PI) * 0.6;
      if (T > 0.45) { this.hideSay(); this.setState('fly'); }
    } else if (this.state === 'fly') {
      this.fly();
    }

    if (['snap', 'unroll', 'idle'].includes(this.state)) {
      // stand by the map, bobbing a little, turned towards it
      R.position.copy(this.ramboSpot);
      R.position.y += Math.sin(this.t * 2) * 0.12;
      R.rotation.y += (0.3 - R.rotation.y) * Math.min(1, dt * 4);
      R.rotation.x = LEAN;
    }

    // the pins drop in, grow a little when pointed at, and shake when clicked before they are open
    for (const L of this.landmarks) {
      if (L.popT >= 0) {
        L.popT += dt;
        L.holder.scale.setScalar(Math.max(0.0001, backOut(Math.min(1, L.popT / 0.5))));
      }
      L.hover += ((this.hovered === L ? 1 : 0) - L.hover) * Math.min(1, dt * 10);
      L.wiggle = Math.max(0, L.wiggle - dt * 1.5);
      L.pin.material.rotation = Math.sin(this.t * 20) * L.wiggle * 0.15;
      const grow = 1 + L.hover * 0.15;
      L.pin.scale.set(3.4 * 0.8 * grow, 3.4 * grow, 1);
    }

    this.rambo.update(dt, this.camera);
    this.placeBubble();
    if (this.hovered) {
      this.tipEl.style.left = `${Math.min(window.innerWidth - 270, this.mousePx.x + 18)}px`;
      this.tipEl.style.top = `${Math.min(window.innerHeight - 130, this.mousePx.y + 18)}px`;
    }
  }

  /** The flight: up in an arc, then down into the door, getting small; the camera glides down after it. */
  fly() {
    const T = this.stateT, f = this.flight, R = this.rambo.root;
    const k = easeInOut(Math.min(1, T / FLY));
    // along a curve from where Rambo stood, over the top, to the door, and the last bit in through it
    if (k < 0.92) {
      const q = k / 0.92, v = 1 - q;
      R.position.set(
        v * v * f.from.x + 2 * v * q * f.top.x + q * q * f.door.x,
        v * v * f.from.y + 2 * v * q * f.top.y + q * q * f.door.y,
        v * v * f.from.z + 2 * v * q * f.top.z + q * q * f.door.z);
    } else R.position.lerpVectors(f.door, f.inside, (k - 0.92) / 0.08);
    const ahead = f.door.clone().sub(R.position);
    // the face stays turned to you, banking a little towards where it is going
    if (ahead.lengthSq() > 0.01) { R.rotation.y = Math.atan2(ahead.x, ahead.z) * 0.25; R.rotation.z = -Math.sign(ahead.x) * 0.3 * Math.sin(k * Math.PI); }
    R.rotation.x = LEAN + Math.sin(Math.min(1, k * 1.3) * Math.PI) * 0.35; // face up to you, leaning a little into the flight
    R.scale.setScalar(RAMBO_SIZE * (k < 0.55 ? 1 : 1 - ((k - 0.55) / 0.45) * 0.88));
    R.visible = k < 0.995;
    // the camera follows, a moment behind
    const c = easeInOut(Math.min(1, Math.max(0, (T - 0.5) / (FLY - 0.1))));
    const sf = this.swoopFrom, st = this.swoopTo;
    this.camera.position.lerpVectors(sf.pos, st.pos, c);
    this.camera.lookAt(new THREE.Vector3().lerpVectors(sf.look, st.look, c));
    this.camera.fov = sf.fov - c * 6;
    this.camera.updateProjectionMatrix();
    if (T > FLY + 0.1 && !this.wiping) {
      // through the door: a snap covers the screen, and the city is behind it
      this.wiping = true;
      const s = this.toScreen(st.look.clone().setY(2));
      playSnap();
      const wipe = snapWipe(s.x, s.y);
      const d = this.target;
      wipe.covered.then(() => {
        this.wiping = false;
        this.from = d.id;
        this.markVisited(d.id);
        this.close();
        this.onArrive(d, () => wipe.reveal());
      });
    }
  }

  /** The speech bubble sits over the big Rambo's head. */
  placeBubble() {
    if (!this.sayText) return;
    const head = this.rambo.headPosition().add(new THREE.Vector3(0, 2.6, -1.5));
    const s = this.toScreen(head);
    this.sayEl.style.left = `${Math.max(165, Math.min(window.innerWidth - 165, s.x + 60))}px`;
    this.sayEl.style.top = `${Math.max(150, s.y)}px`;
  }

  render() {
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
