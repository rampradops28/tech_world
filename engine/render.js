// The look of the world: a bright, clear cartoon sky by day and a starry one with a moon by night, soft shadows that
// follow you, ambient occlusion, ray-traced reflections on glass, metal and water, and three quality levels (G).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SSRPass } from 'three/addons/postprocessing/SSRPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

export const SUN_DIR = new THREE.Vector3(0.55, 0.78, 0.36).normalize();
export const MOON_DIR = new THREE.Vector3(-0.3, 0.5, -0.81).normalize();
const QUALITY_KEY = 'techcity.quality';
const TIME_KEY = 'techcity.daynight';

/** Glowing materials and how bright they glow by day and by night: material -> { day, night } emissive intensity. */
export const glowRegistry = new Map();
/** Functions called with `night` (0 = day, 1 = night) whenever it changes: lamp light pools, cloud colours, ... */
export const nightHooks = [];

export const TIME_MODES = {
  day: { label: 'Day', emoji: '☀️' },
  night: { label: 'Night', emoji: '🌙' },
  auto: { label: 'Auto', emoji: '🕒' },
};
const TIME_ORDER = ['day', 'night', 'auto'];

// what changes between day and night
const DAY = { hemiSky: new THREE.Color(0xdff0ff), hemiGround: new THREE.Color(0x9cc07a), hemi: 1.35,
  sun: new THREE.Color(0xfff4e0), sunI: 2.3, fog: new THREE.Color(0xd4ecff), env: 0.8 };
const NIGHT = { hemiSky: new THREE.Color(0x7d93d4), hemiGround: new THREE.Color(0x34405e), hemi: 0.85,
  sun: new THREE.Color(0xa9bfff), sunI: 0.8, fog: new THREE.Color(0x1f2c58), env: 0.3 };

/** Objects that ambient occlusion should ignore (labels, glass). */
export const noAO = new Set();

// ao: ambient occlusion (soft shade in corners and under things), with its number of samples;
// ssr: screen-space ray-traced reflections (rays are marched through the depth of the picture) on shiny things
// Ultra is only ever chosen by hand (G): the frame-rate watcher never picks it, and never drops you out of it.
export const QUALITY = {
  ultra: { label: 'Ultra (ray-traced reflections)', pixelRatio: 1.25, shadows: true, shadowSize: 2048, ao: true, aoSamples: 12, ssr: true, bloom: true, samples: 4 },
  high: { label: 'High', pixelRatio: 1.25, shadows: true, shadowSize: 2048, ao: true, aoSamples: 8, ssr: false, bloom: true, samples: 4 },
  medium: { label: 'Medium', pixelRatio: 1, shadows: true, shadowSize: 2048, ao: false, aoSamples: 4, ssr: false, bloom: true, samples: 2 },
  low: { label: 'Low', pixelRatio: 1, shadows: false, shadowSize: 1024, ao: false, ssr: false, bloom: false, samples: 0 },
};

/**
 * Which meshes reflect what is around them with ray-traced reflections: glass, water, chrome and other shiny metal
 * (a physically based material that is smooth or metallic). Everything else keeps its cartoon shading.
 */
export function findReflective(root) {
  const list = [];
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || Array.isArray(m) || !m.isMeshStandardMaterial) return;
    if (m.roughness <= 0.25 || m.metalness >= 0.6) list.push(o);
  });
  return list;
}
const ORDER = ['ultra', 'high', 'medium', 'low'];

/** The sky dome: by day deep blue overhead and pale near the horizon with a soft sun glow; by night (uniform `night`)
 * dark blue with twinkling stars and a big cartoon moon. */
function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f86f6) },
      horizon: { value: new THREE.Color(0xd4ecff) },
      ground: { value: new THREE.Color(0xc6e2f7) },
      sunDir: { value: SUN_DIR },
      nTop: { value: new THREE.Color(0x070f2c) },
      nHorizon: { value: new THREE.Color(0x2b3c78) },
      nGround: { value: new THREE.Color(0x1a2550) },
      moonDir: { value: MOON_DIR },
      night: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir;
      uniform vec3 nTop; uniform vec3 nHorizon; uniform vec3 nGround; uniform vec3 moonDir;
      uniform float night; uniform float time;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 dayC = d.y > 0.0 ? mix(horizon, top, pow(d.y, 0.5)) : mix(horizon, ground, pow(-d.y, 0.4));
        vec3 nightC = d.y > 0.0 ? mix(nHorizon, nTop, pow(d.y, 0.45)) : mix(nHorizon, nGround, pow(-d.y, 0.4));
        vec3 c = mix(dayC, nightC, night);
        float s = max(dot(d, sunDir), 0.0);
        c += vec3(1.0, 0.96, 0.85) * (pow(s, 900.0) * 2.0 + pow(s, 16.0) * 0.12) * (1.0 - night);
        if (night > 0.01) {
          // stars: a few cells of a grid round the sky hold a soft round dot that twinkles
          vec3 q = d * 150.0;
          float h = hash(floor(q));
          if (h > 0.986 && d.y > 0.02) {
            float r = length(fract(q) - 0.5);
            float tw = 0.55 + 0.45 * sin(time * (1.5 + h * 3.0) + h * 90.0);
            c += vec3(1.0, 0.96, 0.88) * smoothstep(0.34, 0.0, r) * tw * night * smoothstep(0.02, 0.2, d.y) * 1.6;
          }
          // the moon: a pale disc with two soft craters, and a halo round it
          float m = dot(d, moonDir);
          float disc = smoothstep(0.99962, 0.99972, m);
          vec3 side = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(side, moonDir);
          vec2 uv = vec2(dot(d, side), dot(d, up)) / 0.024;
          float crater = smoothstep(0.2, 0.15, length(uv - vec2(0.3, 0.2))) + smoothstep(0.14, 0.1, length(uv - vec2(-0.35, -0.25)));
          vec3 moonC = mix(vec3(1.0, 0.97, 0.82), vec3(0.85, 0.82, 0.7), crater) * 1.5;
          c = mix(c, moonC, disc * night);
          c += vec3(0.55, 0.65, 1.0) * (pow(max(m, 0.0), 400.0) * 0.35 + pow(max(m, 0.0), 30.0) * 0.1) * night * (1.0 - disc);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  sky.scale.setScalar(1500);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

export class Renderer {
  constructor(container) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // keeps colours bright and true (a film-like curve would wash the cartoon colours out)
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    // reading shader logs forces each compile to finish before the next starts; skip it
    renderer.debug.checkShaderErrors = false;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xd4ecff, 280, 950);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 3000);
    camera.rotation.order = 'YXZ';
    this.camera = camera;

    this.sky = makeSky();
    scene.add(this.sky);
    // the sky baked into an environment map, for gentle reflections on glass and metal (baked again when night falls)
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envSky = makeSky();
    this.envSky.scale.setScalar(50);
    this.envScene.add(this.envSky);
    this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 200);
    scene.environment = this.envTarget.texture;
    this.envNight = 0;
    scene.environmentIntensity = 0.8;

    this.hemi = new THREE.HemisphereLight(0xdff0ff, 0x9cc07a, 1.35);
    scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
    sun.castShadow = true;
    const sc = sun.shadow.camera;
    sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    this.sun = sun;
    this.lightDir = SUN_DIR.clone();

    // day and night: 'day', 'night' or 'auto' (follows the computer's clock); `night` eases between 0 and 1
    const saved = localStorage.getItem(TIME_KEY);
    this.timeMode = TIME_MODES[saved] ? saved : 'auto';
    this.night = this.nightTarget();

    // integrated graphics start on Medium; G or the frame-rate watcher change it later
    let start = localStorage.getItem(QUALITY_KEY);
    if (!start) {
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      start = /Intel|UHD|Iris|Mali|Adreno|Apple GPU|SwiftShader/i.test(gpu) ? 'medium' : 'high';
    }
    this.setQuality(start, false);
    // after setQuality: districts register their glows later, so main.js calls applyNight again once they are built
    this.applyNight(true);
    this.frame = 0;
    this.fps = { frames: 0, t: 0, slow: 0 };
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(name, save = true) {
    if (!QUALITY[name]) name = 'high';
    this.quality = name;
    const q = QUALITY[name];
    if (save) localStorage.setItem(QUALITY_KEY, name);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadowSize) {
      this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.buildComposer();
  }

  nextQuality() {
    const i = ORDER.indexOf(this.quality);
    this.setQuality(ORDER[(i + 1) % ORDER.length]);
    return QUALITY[this.quality].label;
  }

  buildComposer() {
    this.composer?.dispose();
    this.composer = null;
    const q = QUALITY[this.quality];
    if (!q.ao && !q.bloom) return;
    const w = window.innerWidth, h = window.innerHeight;
    const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.samples });
    const composer = new EffectComposer(this.renderer, target);
    if (q.ssr) {
      // ray-traced reflections: the scene is drawn, then from every shiny pixel a ray is marched through the picture's
      // depth to find what it would reflect (screen-space reflections)
      const ssr = new SSRPass({ renderer: this.renderer, scene: this.scene, camera: this.camera, width: w, height: h, selects: this.reflective ?? [] });
      ssr.opacity = 0.55;
      ssr.maxDistance = 40;
      ssr.thickness = 0.03;
      ssr.fresnel = true;
      ssr.distanceAttenuation = true;
      ssr.blur = true;
      this.ssr = ssr;
      composer.addPass(ssr);
    } else {
      this.ssr = null;
      composer.addPass(new RenderPass(this.scene, this.camera));
    }
    if (q.ao) {
      const ao = new GTAOPass(this.scene, this.camera, w / 2, h / 2);
      ao.blendIntensity = 0.6;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: q.aoSamples });
      ao.updatePdMaterial({ samples: q.aoSamples, rings: 2, radius: 6 });
      // ambient occlusion at half resolution: soft anyway, and four times cheaper
      const setSize = ao.setSize.bind(ao);
      ao.setSize = (sw, sh) => setSize(Math.ceil(sw / 2), Math.ceil(sh / 2));
      // labels, glass and the sky should not darken what is behind them
      const render = ao.render.bind(ao);
      ao.render = (...args) => {
        const hidden = [];
        for (const o of noAO) if (o.visible) { o.visible = false; hidden.push(o); }
        const skyVisible = this.sky.visible;
        this.sky.visible = false;
        render(...args);
        this.sky.visible = skyVisible;
        for (const o of hidden) o.visible = true;
      };
      composer.addPass(ao);
    }
    if (q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.4, 1.0));
    composer.addPass(new OutputPass());
    // the reflection pass draws the scene without multisampling: smooth its edges afterwards
    if (q.ssr) composer.addPass(new SMAAPass(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio()));
    this.composer = composer;
  }

  /** Tells the reflections which meshes are shiny (see findReflective). */
  setReflective(list) {
    this.reflective = list;
    if (this.ssr) this.ssr.selects = list;
  }

  /** The drawing resolution: the quality level's, or the screen's own while something must be read sharply. */
  pixelRatio() {
    return Math.min(window.devicePixelRatio, this.sharp ? 2 : QUALITY[this.quality].pixelRatio);
  }

  /** In class, the chalkboard is drawn at the screen's full resolution so its writing stays crisp. */
  setSharp(on) {
    if (this.sharp === on) return;
    this.sharp = on;
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.composer?.setPixelRatio(pr);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  }

  /** 1 when it should be night, else 0. Auto: night from 18:30 to 6:30 by this computer's clock. */
  nightTarget() {
    if (this.timeMode === 'day') return 0;
    if (this.timeMode === 'night') return 1;
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    return h < 6.5 || h >= 18.5 ? 1 : 0;
  }

  setTimeMode(mode) {
    if (!TIME_MODES[mode]) mode = 'auto';
    this.timeMode = mode;
    localStorage.setItem(TIME_KEY, mode);
    return TIME_MODES[mode];
  }

  nextTimeMode() {
    return this.setTimeMode(TIME_ORDER[(TIME_ORDER.indexOf(this.timeMode) + 1) % TIME_ORDER.length]);
  }

  /** Eases towards day or night (about two seconds), and twinkles the stars. */
  updateTime(dt) {
    this.sky.material.uniforms.time.value += dt;
    const target = this.nightTarget();
    if (this.night === target) return;
    const step = dt / 2;
    this.night = Math.abs(target - this.night) <= step ? target : this.night + Math.sign(target - this.night) * step;
    this.applyNight(this.night === target);
  }

  /** Sets the sky, the lights, the fog and every glow for the current `night`; `settled` bakes the reflections too. */
  applyNight(settled) {
    const n = this.night, lerp = (a, b) => a + (b - a) * n;
    this.sky.material.uniforms.night.value = n;
    this.hemi.color.lerpColors(DAY.hemiSky, NIGHT.hemiSky, n);
    this.hemi.groundColor.lerpColors(DAY.hemiGround, NIGHT.hemiGround, n);
    this.hemi.intensity = lerp(DAY.hemi, NIGHT.hemi);
    this.sun.color.lerpColors(DAY.sun, NIGHT.sun, n);
    this.sun.intensity = lerp(DAY.sunI, NIGHT.sunI);
    this.lightDir.lerpVectors(SUN_DIR, MOON_DIR, n).normalize();
    this.scene.fog.color.lerpColors(DAY.fog, NIGHT.fog, n);
    this.scene.environmentIntensity = lerp(DAY.env, NIGHT.env);
    for (const [m, g] of glowRegistry) m.emissiveIntensity = lerp(g.day, g.night);
    for (const f of nightHooks) f(n);
    if (settled && this.envNight !== n) {
      this.envNight = n;
      this.envSky.material.uniforms.night.value = n;
      const old = this.envTarget;
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 200);
      this.scene.environment = this.envTarget.texture;
      old.dispose();
    }
  }

  /** Keeps the sun's (or moon's) shadow box over what you are looking at. */
  follow(pos, yaw) {
    const ahead = 22;
    const tx = Math.round((pos.x - Math.sin(yaw) * ahead) * 2) / 2;
    const tz = Math.round((pos.z - Math.cos(yaw) * ahead) * 2) / 2;
    this.sun.target.position.set(tx, 0, tz);
    const L = this.lightDir;
    this.sun.position.set(tx + L.x * 200, L.y * 200, tz + L.z * 200);
  }

  /** Returns a quality name to drop to when the frame rate stays low, else null. */
  watchFps(dt) {
    const f = this.fps;
    f.frames++;
    f.t += dt;
    if (f.t < 3) return null;
    const fps = f.frames / f.t;
    f.frames = 0;
    f.t = 0;
    f.slow = fps < 26 ? f.slow + 1 : 0;
    if (f.slow >= 2 && this.quality !== 'low' && this.quality !== 'ultra') {
      f.slow = 0;
      const next = ORDER[ORDER.indexOf(this.quality) + 1];
      this.setQuality(next, false); // not saved: one slow spell should not decide the next visits
      return QUALITY[next].label;
    }
    return null;
  }

  /** Compiles every material's shader without blocking the page (uses parallel compiling where the GPU driver has it). */
  async compile() {
    this.camera.updateMatrixWorld();
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch { /* older drivers: shaders compile on first use instead */ }
  }

  render() {
    this.sky.position.copy(this.camera.position);
    // shadows are redrawn every other frame: moving parcels are slow enough that nobody can tell
    this.renderer.shadowMap.needsUpdate = this.frame++ % 2 === 0;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
