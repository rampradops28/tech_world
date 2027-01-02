// Starts Tech World: the space intro first, then Rambo's adventure map, and from it the cities: each technology is a
// city of its own, inside a giant object with a guide at its door. Runs the loop.
import * as THREE from 'three';
import { buildCity, updateCity, cloudsOver, cityBounds, PLOT, GROUND_Y } from './world.js';
import { Renderer, noAO, TIME_MODES, findReflective } from './render.js';
import { Player } from './player.js';
import { TouchControls, isTouch } from './touch.js';
import { UI } from './ui.js';
import { Guides } from './guide.js';
import { Marquees } from './tent.js';
import { buildWrapper, WRAP } from './wrappers.js';
import { Intro } from './intro.js';
import { AdventureMap } from './advmap.js';
import { Classroom } from './classroom.js';
import { Together } from './together.js';
import { People } from './people.js';
import { TogetherPanel } from './together-panel.js';
import { playSnap, snapWipe } from './snap.js';
import { makeLabel, makeTextPlane, updateLabels } from './labels.js';
import * as helpers from './helpers.js';
import { DISTRICTS } from '../districts/index.js';

const view = new Renderer(document.getElementById('app'));
const { renderer, scene, camera } = view;

// ---- the space intro shows first; the world is built behind it ----
let worldIsReady;
const worldReady = new Promise((resolve) => { worldIsReady = resolve; });
const intro = new Intro(renderer, { worldReady, onEnter: () => enterWorld() });
document.body.classList.add('in-intro');
const clock = new THREE.Clock();
let building = true;
(function introWhileBuilding() {
  if (!building) return;
  requestAnimationFrame(introWhileBuilding);
  intro.update(Math.min(clock.getDelta(), 0.05));
  intro.render();
})();
// let the browser draw space a few times before the (blocking) build starts
await new Promise((resolve) => setTimeout(resolve, 150));

// every built district is a city of its own, far from the others: you travel between them on the map
const CITY_GAP = 1000;
DISTRICTS.filter((d) => d.module).forEach((d, slot) => { d.x = slot * CITY_GAP; d.z = 0; });
const cities = DISTRICTS.filter((d) => d.module);

const colliders = [];
const interactables = []; // { obj, district, card }
const bounds = { ...cityBounds(cities[0]) };
const player = new Player(camera, renderer.domElement, colliders, bounds);
new TouchControls(player, renderer.domElement);
const instances = {};
const guides = new Guides(scene);
const marquees = new Marquees(scene);
const classrooms = [];

function districtContext(d, group) {
  return {
    THREE,
    group,
    helpers,
    makeLabel,
    makeTextPlane,
    groundY: GROUND_Y,
    // glass and other see-through things that ambient occlusion should skip
    noAO: (obj) => noAO.add(obj),
    // a box the player cannot walk through, in the district's own coordinates; set .off on it to let people through
    addCollider: (x1, z1, x2, z2) => {
      const c = {
        minX: Math.min(x1, x2) + d.x, maxX: Math.max(x1, x2) + d.x,
        minZ: Math.min(z1, z2) + d.z, maxZ: Math.max(z1, z2) + d.z,
      };
      colliders.push(c);
      return c;
    },
    // something you can point at and press E to read its concept card
    addInteractable: (obj, card) => interactables.push({ obj, district: d, card }),
    removeInteractable: (obj) => {
      const i = interactables.findIndex((x) => x.obj === obj);
      if (i >= 0) interactables.splice(i, 1);
    },
    // only the city you are in may pop up a message
    toast: (msg, kind) => { if (ui.current === d && !map.active) ui.toast(msg, kind); },
    // 0 by day, 1 by night
    night: () => view.night,
  };
}

const ui = new UI({
  districts: DISTRICTS,
  instances,
  player,
  guides,
  camera,
  onFly: (d, stop) => player.flyTo(
    new THREE.Vector3(d.x + stop.pos[0], stop.pos[1], d.z + stop.pos[2]),
    new THREE.Vector3(d.x + stop.look[0], stop.look[1], d.z + stop.look[2]),
  ),
  onOpenMap: () => openMap(),
});

// A city is built the first time you travel to it, behind the covered screen, and kept after that: building all of them
// at the start took many seconds. It gets its land, its giant object (open at the door), its district and its guide.
const built = [];
const wrappers = [];
function build(d) {
  if (instances[d.id]) return;
  buildCity(scene, d);
  const group = new THREE.Group();
  group.position.set(d.x, 0, d.z);
  const ctx = districtContext(d, group);
  const open = true;
  const wrap = buildWrapper(d.wrapper ?? 'tent', {
    title: d.board ?? d.name.toUpperCase(),
    subtitle: open ? `${d.emoji} ${d.name} · come in!` : `${d.emoji} ${d.name} · coming soon`,
    open,
    groundY: GROUND_Y,
  });
  wrap.group.position.set(d.x, 0, d.z);
  for (const c of wrap.colliders) ctx.addCollider(...c);
  if (wrap.update) wrappers.push({ d, wrap });
  marquees.add(new THREE.Vector3(d.x, 0, d.z), wrap.bulbs);
  // the marquee board: point at it to choose a level (or to hear what is coming)
  const pick = helpers.proxy(wrap.pick.w, wrap.pick.h, 0.6, d.x + wrap.pick.x, wrap.pick.y, d.z + wrap.pick.z);
  scene.add(pick);
  ctx.addInteractable(pick, '@levels');
  {
    scene.add(group, wrap.group);
    instances[d.id] = d.module.build(ctx);
    // texture and normal maps on its plain parts (painted metal; shiny metal gets brushed metal)
    helpers.addSurfaceDetail(group, 'paint');
    // Rambo's classroom at the front, with the district behind it as the lab
    if (d.module.classroom) {
      classrooms.push(new Classroom({ d, spec: d.module.classroom, ctx, scene, ui, player, camera, instance: instances[d.id],
        onSharp: (on) => view.setSharp(on) }));
    }
    built.push({ group, d, wrap });
    // the level board beside the door
    const sign = helpers.makeSign('🎓 Choose your level\n🌱 Basic · 🚀 Intermediate · 🧠 Advanced', { height: 1.5, y: 2.5, fontSize: 46, color: 0x14a697 });
    sign.position.set(d.x + 16, GROUND_Y, d.z + PLOT.d / 2 + 6);
    const signs = new THREE.Group();
    signs.add(sign);
    helpers.bake(signs);
    scene.add(signs);
    const signPick = helpers.proxy(sign.userData.width, 1.8, 0.6, d.x + 16, GROUND_Y + 2.5, d.z + PLOT.d / 2 + 6);
    scene.add(signPick);
    ctx.addInteractable(signPick, '@levels');
  }
  // the guide stands just in front of every door, facing the people who arrive
  const guide = guides.add(d, d.x - 3, GROUND_Y, d.z + PLOT.d / 2 + 4.5, 0);
  ctx.addInteractable(guide.root, '@guide');
  ctx.addCollider(-3.45, PLOT.d / 2 + 4.05, -2.55, PLOT.d / 2 + 4.95);
  // glass, water and chrome reflect their surroundings with ray-traced reflections (on Ultra)
  view.setReflective(findReflective(scene));
  // the district registered its glowing materials while it was built: set them for day or night now
  view.applyNight(true);
}
ui.classroomOf = (d) => classrooms.find((c) => c.d === d && c.active) ?? null;

// ---- pointing at things ----
const raycaster = new THREE.Raycaster();
raycaster.camera = camera;
raycaster.far = 14;
const center = new THREE.Vector2(0, 0);

function hitAt(ndc) {
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(interactables.map((i) => i.obj), true);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  for (const h of hits) {
    if (!shown(h.object)) continue;
    let o = h.object;
    while (o) {
      const entry = interactables.find((i) => i.obj === o);
      if (entry) return entry;
      o = o.parent;
    }
  }
  return null;
}

// where the mouse is (for pointing at the chalkboard and the benches without the crosshair)
const mouse = new THREE.Vector2(9, 9);
renderer.domElement.addEventListener('mousemove', (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
});

renderer.domElement.addEventListener('click', (e) => {
  if (intro.active || map.active) return;
  if (!ui.started || ui.modalOpen) return;
  // the classroom first: board buttons and benches, at the crosshair or the mouse
  const at = player.locked ? center : new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  if (!ui.lesson && classrooms.some((c) => c.click(at))) return;
  if (player.locked || ui.lesson) return;
  const ndc = at;
  raycaster.far = 60;
  const hit = hitAt(ndc);
  raycaster.far = 14;
  if (hit) ui.interact(hit);
  else if (!isTouch) player.lock();
});

player.onLockChange = (locked) => { if (!locked) ui.setPrompt(null); };

// ---- day and night ----
const dayNight = document.getElementById('daynight');
function showTimeMode() {
  for (const b of dayNight.querySelectorAll('button')) b.classList.toggle('on', b.dataset.mode === view.timeMode);
}
function setTimeMode(mode) {
  const m = mode ? view.setTimeMode(mode) : view.nextTimeMode();
  showTimeMode();
  const auto = view.timeMode === 'auto' ? ` (it is ${view.nightTarget() ? 'night' : 'day'} by your clock)` : '';
  ui.toast(`${m.emoji} ${m.label} mode${auto}`);
}
dayNight.innerHTML = Object.entries(TIME_MODES)
  .map(([k, m]) => `<button data-mode="${k}" title="${m.label} (N)">${m.emoji} ${m.label}</button>`).join('');
dayNight.querySelectorAll('button').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); setTimeMode(b.dataset.mode); b.blur(); }; });
showTimeMode();

document.addEventListener('keydown', (e) => {
  if ((!ui.started && !map.active) || e.target.closest?.('input, textarea')) return;
  if (e.code === 'KeyG') ui.toast(`🎨 Graphics quality: ${view.nextQuality()}`);
  if (e.code === 'KeyN') setTimeMode();
});

// ---- Rambo's adventure map, and travelling to the cities ----
const map = new AdventureMap(renderer, {
  districts: DISTRICTS,
  onArrive: (d, reveal) => arriveIn(d, reveal),
  onBack: () => backToCity(),
  speak: (text) => ui.speak(text),
  environment: () => scene.environment,
});
let here = null; // the city you are in
let arriving = false; // a city is being built behind the covered screen
const warp = document.getElementById('warp');
const mapButton = document.getElementById('btn-map');
mapButton.onclick = (e) => { e.stopPropagation(); mapButton.blur(); openMap(); };

/** After the intro: the white of the clouds clears, and there is Rambo with the map. */
function enterWorld() {
  document.body.classList.remove('in-intro');
  map.open({ from: 'camp' });
  requestAnimationFrame(() => warp.classList.remove('on'));
}

/** M, or the map button: Rambo snaps, and the map comes back (not in the middle of a lesson, quiz or level board). */
function openMap() {
  if (map.active || arriving || !here || ui.lesson || ui.isOpen('quiz') || ui.isOpen('levels') || classrooms.some((c) => c.busy)) return;
  if (ui.cardOpen) ui.closeCard();
  player.unlock();
  ui.started = false;
  playSnap();
  guides.of(here)?.snap();
  const wipe = snapWipe();
  wipe.covered.then(() => {
    map.open({ from: here.id, back: here });
    wipe.reveal();
  });
}

/** Esc or M on the map: straight back to the city you came from. */
function backToCity() {
  const wipe = snapWipe();
  wipe.covered.then(() => {
    map.close();
    ui.started = true;
    wipe.reveal();
  });
}

/**
 * The end of a journey on the map: you stand on the city's plaza, in front of its giant object, with the screen still
 * covered; it opens as you glide down, and the guide at the door finishes a snap.
 */
async function arriveIn(d, reveal) {
  if (!instances[d.id]) {
    arriving = true;
    const note = document.createElement('div');
    note.id = 'building';
    note.innerHTML = `<b>${d.emoji}</b><span>Opening ${d.name}</span><i></i>`;
    document.body.appendChild(note);
    try {
      // let the browser draw the note first: building holds it up for a moment
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      build(d);
      await view.compile();
    } catch (e) {
      console.error(`Tech World: could not build ${d.name}`, e);
      map.open({ from: here?.id ?? 'camp', back: here });
      map.say(`Sorry, I could not open ${d.name}. Try another place, or reload the page.`);
      reveal();
      return;
    } finally {
      arriving = false;
      note.remove();
    }
  }
  here = d;
  for (const c of classrooms) c.reset();
  Object.assign(bounds, cityBounds(d));
  cloudsOver(d.x, d.z);
  const standZ = d.z + PLOT.d / 2 + 18;
  player.fly = null;
  player.pos.set(d.x + 1, 16, standZ + 30);
  player.yaw = 0;
  player.pitch = -0.4;
  player.flyTo(new THREE.Vector3(d.x + 1, 1.7, standZ), new THREE.Vector3(d.x, 6, d.z), 2.2);
  ui.started = true;
  ui.greeted.clear();
  ui.setDistrict(d);
  updateTents();
  reveal();
  setTimeout(() => guides.of(d)?.snap(), 1400);
  setTimeout(() => ui.toast(`${d.emoji} Welcome to ${d.name}! ${isTouch ? 'Tap the guide at the door to pick a level' : 'Talk to the guide at the door (E) to pick a level · M opens the map'}`), 2400);
}

// ---- Together: other people in the same room (engine/together.js), drawn by engine/people.js ----
const people = new People(scene, {
  seatSpot: (cityId, i) => classrooms.find((c) => c.d.id === cityId)?.seatSpot(i) ?? null,
  groundY: GROUND_Y,
});
const r2 = (v) => Math.round(v * 100) / 100;
/** Where I am, for the others: the city, the spot, which way I face, and whether I walk, sit, fly a lesson or am on the map. */
function myState() {
  if (map.active || intro.active || !here) return { c: null, m: 'map' };
  const room = classrooms.find((c) => c.d === here);
  const seated = room?.mode === 'seated' && room.seat != null;
  const m = seated ? 'sit' : (player.fly || ui.lesson || player.pos.y > 2.3) ? 'tour' : 'walk';
  return { c: here.id, x: r2(player.pos.x), y: r2(player.pos.y), z: r2(player.pos.z), r: r2(player.yaw), m, seat: seated ? room.seat : null };
}
const together = new Together({
  getState: myState,
  onWorld: (list) => people.sync(list),
  onSay: (m) => {
    people.say(m.id, m.text);
    togetherPanel.addLine(m);
    if (!m.mine && !togetherPanel.open) ui.toast(`💬 ${m.name}: ${m.text}`);
  },
  onNews: (text, kind) => { ui.toast(text, kind === 'warn' ? 'warn' : ''); togetherPanel.addNews(text); },
  onChange: () => togetherPanel.render(),
});
const togetherPanel = new TogetherPanel(together, {
  canOpen: () => !intro.active && !map.active,
  freeMouse: () => player.unlock(),
});

// ---- loop ----
/** The city at (x, z): every city has the land round it to itself. */
function districtAt(x, z) {
  return cities.find((d) => { const b = cityBounds(d); return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ; }) ?? null;
}

/** Inside a wrapper's walls? */
const insideTent = (d, p) => Math.abs(p.x - d.x) < WRAP.w - 1 && Math.abs(p.z - d.z) < WRAP.d - 1;

/**
 * Inside a wrapper you are under its roof (it stays, lined, with a ceiling and lamps), but it casts no shadow there;
 * what is inside is drawn only while you are in it, a lesson runs there, or you are near the door.
 */
function updateTents() {
  for (const b of built) {
    const { d } = b;
    const inside = insideTent(d, player.pos) || ui.lesson?.district === d;
    if (b.inside !== inside) {
      b.inside = inside;
      b.wrap.setInside?.(inside);
      // one Rambo at a time: inside a city with a classroom, Rambo is the teacher, not the guide at the door
      const g = guides.of(d);
      if (g && d.module.classroom) g.away = inside;
    }
    b.group.visible = inside || Math.hypot(player.pos.x - d.x, player.pos.z - (d.z + WRAP.d)) < 45;
  }
}

let frame = 0, time = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (arriving) return; // the screen is covered
  time += dt;
  if (intro.active) {
    intro.update(dt);
    intro.render();
    return;
  }
  if (map.active) {
    view.updateTime(dt);
    map.update(dt);
    map.render();
    return;
  }
  player.update(dt);
  // only the city you are in runs: the others are far out of sight, and wait as you left them
  if (here) instances[here.id].update(dt);
  guides.update(dt, camera);
  for (const c of classrooms) c.update(dt);
  if (together.connected) people.update(dt, here?.id ?? null);
  // benches other people sit on (none once you leave the room)
  if (frame % 5 === 0) for (const c of classrooms) c.setOthers(people.seatsTaken(c.d.id));
  updateCity(dt);
  view.updateTime(dt);
  marquees.update(time, view.night);
  // the wrappers' moving parts (bees, beams, a paper plane, a blinking robot), only where someone can see them
  for (const { d, wrap } of wrappers) {
    if (wrap.group.visible && Math.hypot(player.pos.x - d.x, player.pos.z - d.z) < 220) wrap.update(time, view.night);
  }
  if (frame % 5 === 0) updateTents();
  if (ui.started && !ui.lesson) ui.setDistrict(districtAt(player.pos.x, player.pos.z));
  frame++;
  if (player.locked && frame % 4 === 0) ui.setPrompt(hitAt(center));
  // the board button or bench you point at lights up
  if (frame % 3 === 0 && ui.started && !ui.modalOpen) {
    const over = classrooms.some((c) => c.hoverAt(player.locked ? center : mouse));
    renderer.domElement.style.cursor = over && !player.locked ? 'pointer' : '';
  }
  ui.update(dt);
  view.follow(player.pos, player.yaw);
  updateLabels(camera);
  view.render();
  if (ui.started) {
    const dropped = view.watchFps(dt);
    if (dropped) ui.toast(`🎨 Graphics set to ${dropped} to keep things smooth. Press G to change.`, 'warn');
  }
}
player.teleport(cities[0].x, cities[0].z + PLOT.d / 2 + 12, 0);
// compile the sky's and the map's shaders in the background while the intro plays (a city's, when it is built)
Promise.all([view.compile(), renderer.compileAsync(map.scene, map.camera)]).finally(worldIsReady);
building = false;
loop();

// handy when exploring from the browser console
window.techWorld = { build, cities, scene, player, instances, ui, view, guides, intro, marquees, map, classrooms, together, people };
window.techCity = window.techWorld;
