// The land round each city: grass, a ring road, the plaza at its door with a welcome sign and a fountain, trees,
// lamps and clouds. Every city stands alone; you travel between them on Rambo's map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cylinder, mat, MATS, makeSign, makeTree, makeLamp, shadows, bake, proxy, textures, withRepeat } from './helpers.js';
import { nightHooks } from './render.js';

export const PLOT = { w: 60, d: 50 };
export const GROUND_Y = 0.14; // top of a plot's pavement
/** How far you can walk from a city's middle: x either way, z back and front (the door and plaza are at +z). */
export const CITY_SIZE = { x: 95, back: 85, front: 100 };

function flat(w, d, material, x, z, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

let clouds = null;

/** Puffy cartoon clouds: each one a few white balls, all merged into one mesh that drifts slowly round the city you are in. */
function buildClouds(scene) {
  const r = (n) => { const v = Math.sin(n * 91.345) * 47453.5453; return v - Math.floor(v); };
  const ball = new THREE.IcosahedronGeometry(1, 3);
  const parts = [];
  for (let c = 0; c < 26; c++) {
    const a = r(c) * Math.PI * 2, dist = 260 + r(c + 50) * 520;
    const cx = Math.cos(a) * dist, cz = Math.sin(a) * dist, cy = 110 + r(c + 100) * 90;
    const size = 9 + r(c + 150) * 9;
    const puffs = 4 + Math.floor(r(c + 200) * 4);
    for (let p = 0; p < puffs; p++) {
      const g = ball.clone();
      const s = size * (0.6 + r(c * 7 + p) * 0.6);
      g.scale(s, s * 0.8, s);
      g.translate(cx + (p - puffs / 2) * size * 0.75, cy + r(c * 3 + p) * size * 0.35, cz + (r(c * 5 + p) - 0.5) * size * 0.8);
      parts.push(g);
    }
    // a flat bottom, like a cartoon cloud
    const base = ball.clone();
    base.scale(size * puffs * 0.42, size * 0.35, size * 0.8);
    base.translate(cx - size * 0.35, cy - size * 0.25, cz);
    parts.push(base);
  }
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xc9dff5, emissiveIntensity: 0.55, fog: false });
  // at night the clouds turn a dim moonlit blue
  const dayColour = new THREE.Color(0xffffff), nightColour = new THREE.Color(0x3a4a7c);
  const dayGlow = new THREE.Color(0xc9dff5), nightGlowC = new THREE.Color(0x1c2850);
  nightHooks.push((n) => { material.color.lerpColors(dayColour, nightColour, n); material.emissive.lerpColors(dayGlow, nightGlowC, n); });
  clouds = new THREE.Mesh(mergeGeometries(parts), material);
  clouds.frustumCulled = false;
  scene.add(clouds);
}

/** Moves what moves in the city itself (the clouds). */
export function updateCity(dt) {
  if (clouds) clouds.rotation.y += dt * 0.004;
}

/** The clouds go with you to the city you arrive in. */
export function cloudsOver(x, z) {
  if (clouds) clouds.position.set(x, 0, z);
}

/** Where you can walk in a city. */
export function cityBounds(d) {
  return { minX: d.x - CITY_SIZE.x, maxX: d.x + CITY_SIZE.x, minZ: d.z - CITY_SIZE.back, maxZ: d.z + CITY_SIZE.front };
}

/** Builds the land round one city, whose middle is (d.x, d.z) with its giant object's door facing +z. */
export function buildCity(scene, d) {
  if (!clouds) buildClouds(scene);
  const X = d.x, Z = d.z;
  const plotFront = PLOT.d / 2 + 3; // the front of the paved plot
  // grass: one clean cartoon green (a repeating texture shows as a grid this large)
  // (the lawn's relief is a normal map only, tiled small: thousands of tiny blades catching the light)
  scene.add(flat(1400, 1100, mat(0x7cc456, { normalMap: withRepeat(textures.grass().normal, 1400 / 5, 1100 / 5) }), X, Z, 0));

  // a ring road round the plot and the plaza, and the road you would have come in on, from the south
  const road = textures.road().map, roadRelief = textures.road().normal;
  const roadMats = new Map();
  const roads = new THREE.Group();
  const roadAlong = (len, x, z, alongX) => {
    if (!roadMats.has(len)) roadMats.set(len, mat(0xffffff, { map: withRepeat(road, 1, len / 18), normalMap: withRepeat(roadRelief, 1, len / 18) }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, len), roadMats.get(len));
    m.rotation.x = -Math.PI / 2;
    if (alongX) m.rotation.z = Math.PI / 2;
    m.position.set(X + x, alongX ? 0.03 : 0.035, Z + z);
    m.userData.noShadow = true;
    roads.add(m);
  };
  const ringX = 52, ringBack = -46, ringFront = 76;
  for (const z of [ringBack, ringFront]) roadAlong(ringX * 2 + 9, 0, z, true);
  for (const x of [-ringX, ringX]) roadAlong(ringFront - ringBack, x, (ringFront + ringBack) / 2, false);
  roadAlong(CITY_SIZE.front - ringFront + 10, 0, (CITY_SIZE.front + ringFront) / 2 + 4, false);
  scene.add(bake(roads));

  // the plot the giant object stands on, with a kerb
  const pav = textures.paving();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(PLOT.w + 6, GROUND_Y, PLOT.d + 6), mat(0xffffff, { map: withRepeat(pav.map, 8, 7), normalMap: withRepeat(pav.normal, 8, 7) }));
  slab.position.set(X, GROUND_Y / 2, Z);
  slab.receiveShadow = true;
  scene.add(slab);

  // the plaza at its door, where Rambo's journeys end
  const plazaD = 40;
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(70, 0.12, plazaD), mat(0xffffff, { map: withRepeat(pav.map, 9, 5), normalMap: withRepeat(pav.normal, 9, 5) }));
  plaza.position.set(X, 0.06, Z + plotFront + plazaD / 2);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // a little fountain in the plaza
  const fz = Z + plotFront + 27;
  const fountain = new THREE.Group();
  const stone = mat(0xf1e6d2);
  fountain.add(cylinder(3.4, 0.8, stone, X, 0.55, fz, 48));
  fountain.add(cylinder(3.0, 0.1, mat(0x46b6f0, { roughness: 0.05, metalness: 0.1, envMapIntensity: 1.2 }), X, 0.9, fz, 48));
  fountain.add(cylinder(0.7, 1.4, stone, X, 1.3, fz, 24));
  fountain.add(cylinder(1.3, 0.2, stone, X, 2.0, fz, 32));
  fountain.add(cylinder(0.22, 1.0, mat(0x46b6f0), X, 2.5, fz, 12));
  shadows(fountain);
  scene.add(bake(fountain));

  // the welcome sign beside the door (the level board stands on the other side), and a pointer to the map
  const welcome = makeSign(`${d.emoji}  Welcome to ${d.name}\n${d.tech}`, { height: 1.7, y: 3.2, fontSize: 50, color: 0x2a4a8a });
  welcome.position.set(X - 17, GROUND_Y, Z + plotFront + 4);
  scene.add(welcome);
  const mapSign = makeSign('🗺️ Press M for Rambo\'s map', { height: 0.9, y: 2.4, fontSize: 52, color: 0x8a5a2b });
  mapSign.position.set(X + 12, 0, fz + 4);
  scene.add(mapSign);

  // trees and lamps are merged into a few meshes: hundreds of small parts would slow every frame
  const decor = new THREE.Group();
  let seed = d.x * 0.01 + 1;
  // lamps along both sides of the plaza
  for (let z = Z + plotFront + 6; z <= Z + plotFront + plazaD - 2; z += 12) {
    decor.add(makeLamp(X - 32, z, 0));
    decor.add(makeLamp(X + 32, z, Math.PI));
  }
  // trees along the ring road, and a thick line of them where the land ends
  for (let x = -ringX + 8; x <= ringX - 8; x += 13) decor.add(makeTree(X + x, Z + ringBack - 9, 1 + (seed++ % 3) * 0.12, seed));
  for (let z = ringBack + 4; z <= ringFront - 4; z += 13) {
    decor.add(makeTree(X - ringX - 9, Z + z, 1 + (seed++ % 3) * 0.12, seed));
    decor.add(makeTree(X + ringX + 9, Z + z, 1 + (seed++ % 3) * 0.12, seed));
  }
  const edge = (x, z) => decor.add(makeTree(X + x, Z + z, 1.1 + (seed % 4) * 0.12, seed++));
  for (let x = -CITY_SIZE.x; x <= CITY_SIZE.x; x += 11) { edge(x, -CITY_SIZE.back - 5); if (Math.abs(x) > 9) edge(x, CITY_SIZE.front + 5); }
  for (let z = -CITY_SIZE.back; z <= CITY_SIZE.front; z += 11) { edge(-CITY_SIZE.x - 5, z); edge(CITY_SIZE.x + 5, z); }
  // a few in the fields between the ring road and the edge
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, r = 0.82 + (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.12;
    const x = Math.cos(a) * CITY_SIZE.x * r, z = 7 + Math.sin(a) * ((CITY_SIZE.back + CITY_SIZE.front) / 2) * r;
    if (Math.abs(x) < 9 && z > 0) continue;
    decor.add(makeTree(X + x, Z + z, 0.9 + (i % 3) * 0.15, seed++));
  }
  scene.add(bake(decor));
}
