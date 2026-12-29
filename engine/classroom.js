// The classroom at the front of a district. Rambo is the teacher: the chalkboard shows the levels, then the level's
// topics; click a topic and Rambo teaches it (definition, picture, analogy, code). "Practical" takes you through the lab
// door into the district itself, to see the idea working, and "Back to class" brings you to your bench again. You pick
// the bench you sit at; a few cartoon classmates sit at others. Coming in, you choose: the classroom or the lab.
// A district gets one by giving its module a `classroom` (see districts/kafka/district.js).
import * as THREE from 'three';
import { mat, MATS, box, cylinder, bake, proxy, addSurfaceDetail, shadows } from './helpers.js';
import { makeTextPlane } from './labels.js';
import { Guide, GUIDE } from './guide.js';
import { progress, LEVELS, LEVEL_INFO } from './progress.js';
import { WRAP } from './wrappers.js';

const WALL_H = 3.4, WALL_T = 0.25, DOOR_H = 2.8, DOOR_HALF = 1.6;
const BOARD = { w: 8.4, h: 3.6, y: 2.45 };   // the chalkboard: size, and the height of its middle above the floor
const BW = 2048, BH = Math.round(BW * BOARD.h / BOARD.w); // the board's layout units (its canvas is SHARP times that)
const SHARP = 1.5;
const DIAG = { x: 1100, y: 150, w: 900, h: 510 }; // where a topic's picture goes on the board (board pixels)
const DW = 1080, DH = Math.round(DW * DIAG.h / DIAG.w);
const ROWS = [5.0, 7.6, 10.2];               // desk rows, in front of the back wall
const DESKS = [-7.6, -3, 3, 7.6];            // desk centres across the room; two seats at each
const SEAT_EYE = 1.15;                        // eye height when sitting, above the floor
const CLASSMATES = [[0, 0], [0, 7], [1, 2], [1, 5], [2, 1], [2, 6]]; // [row, seat] of the classmates
const QUIZ_SIZE = 6;

const CHALK = '#f6f3ea', SOFT = 'rgba(246,243,234,0.55)', YELLOW = '#ffe27a', BLUE = '#a8dcff', PINK = '#ffb3d1', GREEN = '#b5f5c0';
const FONT = '"Segoe Print", "Comic Sans MS", "Chalkboard SE", cursive';
const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';
const $ = (id) => document.getElementById(id);

function wrapLines(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (line && g.measureText(t).width > maxW) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** A rod from a to b (local coordinates). */
function rod(a, b, r, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** The overlays the classroom uses (made once, shared by every classroom). */
function ensureOverlays() {
  if ($('class-choice')) return;
  const choice = document.createElement('div');
  choice.id = 'class-choice';
  choice.className = 'overlay hidden';
  choice.innerHTML = `<div class="choice-box ui-card">
    <h2 data-v="title"></h2>
    <p class="sub">${GUIDE.emoji} ${GUIDE.name}: "Class first, or straight to the lab?"</p>
    <div class="choice-grid">
      <button data-c="class"><b>🏫 Classroom</b><span>Pick a bench. ${GUIDE.name} teaches each topic on the board, and every topic has a practical in the lab.</span></button>
      <button data-c="lab"><b>🔬 Lab</b><span>Go straight in and play with the real thing, with the Control Room.</span></button>
    </div>
    <div class="choice-foot"><button data-c="none">Just look around</button></div></div>`;
  document.body.appendChild(choice);
  const bar = document.createElement('div');
  bar.id = 'class-bar';
  bar.className = 'hidden';
  bar.innerHTML = '<button id="class-stand">🚶 Stand up <kbd>Esc</kbd></button><button id="class-back">🎒 Back to class <kbd>Esc</kbd></button>';
  document.body.appendChild(bar);
}

export class Classroom {
  /**
   * `spec.room`: the room in district coordinates: x0..x1 across, back (the board's wall, towards the lab) and front
   * (where you come in), the front door's x and the lab door's x. `spec.posters`: lines for the posters on the wall.
   */
  constructor({ d, spec, ctx, scene, ui, player, camera, instance, onSharp }) {
    this.onSharp = onSharp ?? (() => {});
    this.d = d;
    this.spec = spec;
    this.R = spec.room;
    this.ctx = ctx;
    this.G = ctx.groundY;
    this.ui = ui;
    this.player = player;
    this.camera = camera;
    this.instance = instance;
    this.content = d.module.content;
    this.diagrams = d.module.diagrams ?? {};
    this.group = new THREE.Group();
    ctx.group.add(this.group);
    this.mode = 'away';          // away · standing (in the room) · seated · lab (a practical) · travel
    this.seat = null;
    this.path = [];
    this.view = { mode: 'levels' };
    this.hover = null;
    this.hoverSeat = null;
    this.hits = [];
    this.images = new Map();
    this.kids = [];
    this.t = 0;
    this.writeT = 0;
    this.diagT = 0;
    this.choiceLatch = false;
    this.welcomed = false;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 30;

    ensureOverlays();
    this.build();
    this.teacher = new Guide();
    this.teacher.district = d;
    const home = this.spot('idle');
    this.teacher.setHome(home.x, this.G, home.z, 0);
    // in class the speech bubble floats up and to the left of the teacher, clear of the board
    const head = this.teacher.headPosition.bind(this.teacher);
    this.teacher.headPosition = (out = new THREE.Vector3()) => {
      head(out);
      if (this.teacher.mode !== 'follow') { out.x -= 1.5; out.y += 0.6; }
      return out;
    };
    scene.add(this.teacher.root);
    this.draw();

    document.addEventListener('keydown', (e) => {
      // not while the map is open (ui.started is off then: its Esc goes back to the city, not up from the bench)
      if (e.code !== 'Escape' || !this.ui.started || this.ui.isOpen('quiz') || this.ui.isOpen('levels')) return;
      if (this.isOpen('class-choice')) this.choose('none');
      else if (this.mode === 'lab') this.backToClass();
      else if (this.mode === 'seated') this.standUp();
    });
    $('class-stand').addEventListener('click', (e) => { e.stopPropagation(); if (this.ui.classroomOf?.(this.d) === this) this.standUp(); });
    $('class-back').addEventListener('click', (e) => { e.stopPropagation(); if (this.ui.classroomOf?.(this.d) === this) this.backToClass(); });
    $('class-choice').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-c]');
      if (b && this.choosing) this.choose(b.dataset.c);
    });
  }

  isOpen(id) { const el = $(id); return !!el && !el.classList.contains('hidden'); }

  /** District coordinates to world coordinates. */
  world(x, y, z) { return new THREE.Vector3(this.d.x + x, y, this.d.z + z); }

  /** Where the teacher stands: 'idle' (beside the board) or 'teach' (at its edge, pointing). */
  spot(name) {
    const R = this.R;
    return name === 'teach' ? { x: -BOARD.w / 2 - 0.6, z: R.back + 1.3 } : { x: -BOARD.w / 2 - 1.6, z: R.back + 2.0 };
  }

  /** Is the camera in the room? */
  inRoom(p = this.player.pos) {
    const x = p.x - this.d.x, z = p.z - this.d.z, R = this.R;
    return x > R.x0 && x < R.x1 && z > R.back && z < R.front;
  }

  /** In the classroom (or away from it on a practical): the board and benches answer, and T/L open the board. */
  get active() { return this.mode === 'seated' || this.mode === 'lab' || this.mode === 'travel' || this.inRoom(); }

  /** Mid-flight or on a practical: the map waits. */
  get busy() { return this.mode === 'lab' || this.mode === 'travel' || this.isOpen('class-choice'); }

  // =====================================================================
  // the room
  // =====================================================================
  build() {
    const R = this.R, G = this.G, ctx = this.ctx;
    const wood = new THREE.Group(), walls = new THREE.Group(), other = new THREE.Group();
    const floorM = mat(0xd6a46c), deskM = mat(0xc98b52), legM = mat(0x5a6577), benchM = mat(0x3f7fd0);
    const wallM = mat(0xfcefc7), lowM = mat(0x7cc0a8), trimM = mat(0xfffaf0), frameM = mat(0x8a5a33);

    // floor
    wood.add(box(R.x1 - R.x0, 0.06, R.front - R.back, floorM, (R.x0 + R.x1) / 2, G + 0.03, (R.back + R.front) / 2));

    // walls: a painted wall over a green dado, with doors cut out; each solid piece is also a collider
    const run = (axis, fixed, a, b, gaps = []) => {
      const parts = [];
      let from = a;
      for (const [c, half] of gaps.sort((p, q) => p[0] - q[0])) { parts.push([from, c - half]); from = c + half; }
      parts.push([from, b]);
      const piece = (p0, p1, y0, y1, m, t = WALL_T) => {
        const len = p1 - p0, mid = (p0 + p1) / 2;
        if (len <= 0.01) return;
        walls.add(axis === 'x'
          ? box(len, y1 - y0, t, m, mid, G + (y0 + y1) / 2, fixed)
          : box(t, y1 - y0, len, m, fixed, G + (y0 + y1) / 2, mid));
      };
      for (const [p0, p1] of parts) {
        piece(p0, p1, 0, 1.1, lowM, WALL_T + 0.04);
        piece(p0, p1, 1.1, WALL_H, wallM);
        piece(p0 - 0.05, p1 + 0.05, WALL_H, WALL_H + 0.12, trimM, WALL_T + 0.1);
        if (p1 - p0 > 0.01) {
          if (axis === 'x') ctx.addCollider(p0, fixed - 0.2, p1, fixed + 0.2);
          else ctx.addCollider(fixed - 0.2, p0, fixed + 0.2, p1);
        }
      }
      // over each door: the wall above it, and a frame round it
      for (const [c, half] of gaps) {
        piece(c - half, c + half, DOOR_H, WALL_H, wallM);
        piece(c - half - 0.05, c + half + 0.05, WALL_H, WALL_H + 0.12, trimM, WALL_T + 0.1);
        const post = (p) => (axis === 'x'
          ? box(0.18, DOOR_H, WALL_T + 0.14, frameM, p, G + DOOR_H / 2, fixed)
          : box(WALL_T + 0.14, DOOR_H, 0.18, frameM, fixed, G + DOOR_H / 2, p));
        wood.add(post(c - half), post(c + half));
        wood.add(axis === 'x'
          ? box(half * 2 + 0.36, 0.18, WALL_T + 0.14, frameM, c, G + DOOR_H, fixed)
          : box(WALL_T + 0.14, 0.18, half * 2 + 0.36, frameM, fixed, G + DOOR_H, c));
      }
    };
    run('x', R.back, R.x0, R.x1, [[R.lab, DOOR_HALF]]);
    run('x', R.front, R.x0, R.x1, [[R.door, DOOR_HALF]]);
    run('z', R.x0, R.back, R.front);
    run('z', R.x1, R.back, R.front);

    // the chalkboard, on a dark wooden backing, with a chalk tray
    const bz = R.back + WALL_T / 2;
    wood.add(box(BOARD.w + 0.7, BOARD.h + 0.6, 0.12, frameM, 0, G + BOARD.y, bz + 0.06));
    other.add(box(BOARD.w - 0.4, 0.07, 0.26, frameM, 0, G + BOARD.y - BOARD.h / 2 - 0.14, bz + 0.25));
    for (const [x, c] of [[-2.6, 0xffffff], [-2.3, 0xffe27a], [-2.05, 0xffb3d1], [2.4, 0xa8dcff]]) {
      const stick = cylinder(0.035, 0.32, mat(c), x, G + BOARD.y - BOARD.h / 2 - 0.08, bz + 0.25, 8);
      stick.rotation.z = Math.PI / 2;
      other.add(stick);
    }
    this.canvas = document.createElement('canvas');
    this.canvas.width = BW * SHARP;
    this.canvas.height = BH * SHARP;
    this.g2 = this.canvas.getContext('2d');
    this.g2.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 16; // the board is mostly seen at an angle
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h),
      new THREE.MeshBasicMaterial({ map: this.tex, color: 0xf2f2f2, toneMapped: false }));
    this.board.position.set(0, G + BOARD.y, bz + 0.13);
    this.group.add(this.board);
    this.background = this.paintBackground();
    // a topic's picture: its own small texture over the board, redrawn a few times a second (the diagrams move)
    this.dcanvas = document.createElement('canvas');
    this.dcanvas.width = DW * SHARP;
    this.dcanvas.height = DH * SHARP;
    this.dcanvas.getContext('2d').setTransform(SHARP, 0, 0, SHARP, 0, 0);
    this.dtex = new THREE.CanvasTexture(this.dcanvas);
    this.dtex.colorSpace = THREE.SRGBColorSpace;
    this.dtex.anisotropy = 16;
    this.picture = new THREE.Mesh(new THREE.PlaneGeometry(DIAG.w / BW * BOARD.w, DIAG.h / BH * BOARD.h),
      new THREE.MeshBasicMaterial({ map: this.dtex, color: 0xeeeeee, toneMapped: false }));
    this.picture.position.set(((DIAG.x + DIAG.w / 2) / BW - 0.5) * BOARD.w, G + BOARD.y + (0.5 - (DIAG.y + DIAG.h / 2) / BH) * BOARD.h, bz + 0.135);
    this.picture.visible = false;
    this.group.add(this.picture);

    // signs: over the front door (outside), over the lab door (both sides)
    const front = makeTextPlane(`🏫  ${GUIDE.name}'s Classroom  ·  ${this.content.name ?? this.d.tech}`, { height: 0.75, fontSize: 60, bg: '#1f55b8', pad: 22 });
    front.position.set(R.door, G + WALL_H + 0.62, R.front + WALL_T / 2 + 0.02);
    this.group.add(front);
    walls.add(box(front.userData.width + 0.3, 0.95, 0.1, frameM, R.door, G + WALL_H + 0.62, R.front + 0.05));
    const lab = makeTextPlane('🔬 LAB', { height: 0.42, fontSize: 56, bg: '#14a697', pad: 16 });
    lab.position.set(R.lab, G + DOOR_H + 0.33, R.back + WALL_T / 2 + 0.02);
    this.group.add(lab);
    const back = makeTextPlane('🏫 Back to class', { height: 0.42, fontSize: 56, bg: '#1f55b8', pad: 16 });
    back.position.set(R.lab, G + DOOR_H + 0.33, R.back - WALL_T / 2 - 0.02);
    back.rotation.y = Math.PI;
    this.group.add(back);

    // the lab door: solid wood, so the lab is not seen from the classroom; it swings out into the lab as you come near
    {
      const doorW = DOOR_HALF * 2 - 0.04, doorM = mat(0xb8743f), panelM = mat(0x9a5e30);
      this.labDoor = new THREE.Group();
      this.labDoor.position.set(R.lab - DOOR_HALF + 0.02, G, R.back); // the hinge, on the left post
      const leaf = new THREE.Group();
      leaf.add(box(doorW, DOOR_H - 0.04, 0.08, doorM, doorW / 2, (DOOR_H - 0.04) / 2, 0));
      // two raised panels on each face, and a round knob on each side
      for (const side of [1, -1]) {
        for (const y of [0.85, 2.0]) leaf.add(box(doorW - 0.6, 0.9, 0.03, panelM, doorW / 2, y, side * 0.05));
        leaf.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), mat(0xf2c14e)).translateX(doorW - 0.25).translateY(1.15).translateZ(side * 0.09));
      }
      this.labDoor.add(leaf);
      this.labDoor.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      this.group.add(this.labDoor);
      this.labDoorOpen = 0;
    }

    // posters on the right-hand wall
    (this.spec.posters ?? []).forEach((text, i, all) => {
      const p = makeTextPlane(text, { height: 0.9, fontSize: 44, bg: ['#ff7a59', '#8e5cf7', '#2fb36d', '#f5b800'][i % 4], pad: 20 });
      const z = R.back + (R.front - R.back) * (i + 1) / (all.length + 1);
      p.position.set(R.x1 - WALL_T / 2 - 0.03, G + 2.2, z);
      p.rotation.y = -Math.PI / 2;
      p.scale.setScalar(Math.min(1, 3.2 / p.userData.width));
      this.group.add(p);
    });

    // the teacher's desk: books and an apple
    const tx = BOARD.w / 2 + 2.2, tz = R.back + 2.1;
    wood.add(box(2.6, 0.1, 1.1, deskM, tx, G + 0.86, tz));
    wood.add(box(2.4, 0.78, 0.08, deskM, tx, G + 0.42, tz + 0.48));
    for (const s of [-1, 1]) wood.add(box(0.08, 0.82, 1.0, deskM, tx + s * 1.2, G + 0.41, tz));
    [[0xe5484d, 0.12], [0x2f7de1, 0.1], [0xf5b800, 0.11]].forEach(([c, h], i) => {
      other.add(box(0.55, h, 0.4, mat(c), tx - 0.7, G + 0.91 + h / 2 + i * 0.12, tz - 0.1));
    });
    other.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), mat(0xe8352d)).translateX(tx + 0.6).translateY(G + 1.03).translateZ(tz - 0.15));
    other.add(cylinder(0.015, 0.08, mat(0x5a3a1a), tx + 0.6, G + 1.17, tz - 0.15, 5));
    ctx.addCollider(tx - 1.35, tz - 0.6, tx + 1.35, tz + 0.6);

    // a plant in the corner by the lab door
    other.add(cylinder(0.3, 0.6, mat(0xc0603a), R.x0 + 0.7, G + 0.3, R.back + 0.7, 14));
    for (const [dx, dy, dz, r] of [[0, 0.95, 0, 0.45], [0.18, 1.25, 0.1, 0.32], [-0.15, 1.2, -0.12, 0.3]]) {
      other.add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat(0x3fa34d)).translateX(R.x0 + 0.7 + dx).translateY(G + dy).translateZ(R.back + 0.7 + dz));
    }

    // desks and benches, and a seat to sit at on each side of every desk
    this.seats = [];
    ROWS.forEach((dz, row) => {
      const z = R.back + dz;
      for (const cx of DESKS) {
        wood.add(box(3.0, 0.08, 0.85, deskM, cx, G + 0.78, z));
        wood.add(box(2.9, 0.42, 0.05, deskM, cx, G + 0.55, z - 0.4));
        for (const sx of [-1.4, 1.4]) {
          other.add(box(0.07, 0.74, 0.07, legM, cx + sx, G + 0.37, z - 0.35));
          other.add(box(0.07, 0.74, 0.07, legM, cx + sx, G + 0.37, z + 0.35));
          other.add(box(0.07, 0.46, 0.07, legM, cx + sx, G + 0.23, z + 0.85));
          other.add(box(0.07, 0.86, 0.07, legM, cx + sx, G + 0.43, z + 1.08));
        }
        other.add(box(3.0, 0.07, 0.42, benchM, cx, G + 0.47, z + 0.85));
        other.add(box(3.0, 0.32, 0.05, benchM, cx, G + 0.78, z + 1.08));
        ctx.addCollider(cx - 1.5, z - 0.45, cx + 1.5, z + 1.12);
        for (const s of [-0.75, 0.75]) {
          const seat = { row, x: cx + s, z: z + 0.85, deskZ: z, taken: false };
          seat.pick = proxy(0.75, 0.75, 1.0, cx + s, G + 0.55, z + 0.55);
          seat.pick.userData.seat = this.seats.length;
          this.group.add(seat.pick);
          this.seats.push(seat);
        }
      }
    });

    // the wall clock (it keeps your real time)
    this.buildClock(other, R.x0 + WALL_T / 2 + 0.04, G + 2.55, R.back + 4.0);

    shadows(wood);
    shadows(walls);
    shadows(other);
    addSurfaceDetail(wood, 'wood');
    addSurfaceDetail(walls, 'paint');
    this.group.add(bake(wood), bake(walls), bake(other));

    // the classmates
    CLASSMATES.forEach(([row, k], i) => {
      const seat = this.seats[row * DESKS.length * 2 + k];
      seat.taken = true;
      const kid = this.makeKid(i);
      kid.root.position.set(seat.x, G, seat.z);
      this.group.add(kid.root);
      this.kids.push(kid);
    });

    // the seat you point at: a glowing cushion and a bouncing arrow
    const glow = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false });
    this.marker = new THREE.Group();
    this.marker.add(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.4), glow));
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 12), glow);
    arrow.rotation.x = Math.PI;
    arrow.position.y = 1.0;
    this.marker.add(arrow);
    this.markerArrow = arrow;
    this.marker.visible = false;
    this.group.add(this.marker);
  }

  buildClock(parent, x, y, z) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#fffdf6';
    g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.lineWidth = 10; g.strokeStyle = '#2f7de1'; g.stroke();
    g.fillStyle = '#24324a';
    g.font = 'bold 30px Segoe UI, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const a = h / 12 * Math.PI * 2;
      g.fillText(String(h), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ map: tex, color: 0xdddddd, toneMapped: false }));
    face.position.set(x + 0.04, y, z);
    face.rotation.y = Math.PI / 2;
    this.group.add(face);
    parent.add(cylinder(0.46, 0.06, mat(0x2f7de1), x + 0.01, y, z, 32).rotateZ(Math.PI / 2));
    const hand = (len, w, color) => {
      const pivot = new THREE.Group();
      pivot.position.set(x + 0.06, y, z);
      pivot.rotation.y = Math.PI / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.01), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      m.position.y = len / 2 - 0.04;
      pivot.add(m);
      this.group.add(pivot);
      return pivot;
    };
    this.clockHands = { h: hand(0.22, 0.04, 0x24324a), m: hand(0.33, 0.03, 0x24324a), s: hand(0.36, 0.012, 0xe5484d) };
  }

  /** A cartoon classmate, sitting facing the board: a round body, a big head with hair, and arms on the desk. */
  makeKid(i) {
    const shirts = [0x4f8ef7, 0xff7a59, 0x2fbf71, 0xb06cf2, 0xffc233, 0xff5c8a];
    const skins = [0xffd9b8, 0xe0a878, 0xa8714a, 0xffe0c4, 0xc68a5c, 0x8d5a3b];
    const hairs = [0x3b2a20, 0x111111, 0x6b3e1f, 0xd9a441, 0x2a1b12, 0x1a1a1a];
    const shirt = mat(shirts[i % 6]), skin = mat(skins[i % 6]), hair = mat(hairs[i % 6]), pants = mat(0x2f3b55), ink = mat(0x15181f);
    const root = new THREE.Group();
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const still = new THREE.Group();
    still.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.56, 16), shirt).translateY(0.79));
    still.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), shirt).translateY(1.06));
    for (const s of [-1, 1]) {
      still.add(rod(V(s * 0.11, 0.55, 0), V(s * 0.11, 0.55, -0.4), 0.075, pants));
      still.add(rod(V(s * 0.11, 0.55, -0.4), V(s * 0.11, 0.08, -0.45), 0.065, pants));
    }
    still.add(rod(V(-0.24, 1.0, 0), V(-0.2, 0.86, -0.42), 0.055, shirt));
    still.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin).translateX(-0.2).translateY(0.85).translateZ(-0.45));
    bake(still);
    root.add(still);
    // the head turns and nods; one arm goes up now and then
    const head = new THREE.Group();
    head.position.y = 1.28;
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), skin));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    cap.rotation.x = 0.45;
    head.add(cap);
    if (i % 2) for (const s of [-1, 1]) head.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hair).translateX(s * 0.22).translateY(0.02).translateZ(0.06));
    for (const s of [-1, 1]) head.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), ink).translateX(s * 0.085).translateY(0.03).translateZ(-0.215));
    root.add(head);
    const arm = new THREE.Group();
    arm.position.set(0.24, 1.0, 0);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.46, 8), shirt);
    limb.position.y = -0.23;
    arm.add(limb);
    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin).translateY(-0.48));
    root.add(arm);
    shadows(root);
    return { root, head, arm, phase: i * 1.7, raise: 0, nextRaise: 6 + i * 3.1 };
  }

  // =====================================================================
  // the board
  // =====================================================================
  paintBackground() {
    const c = document.createElement('canvas');
    c.width = BW * SHARP;
    c.height = BH * SHARP;
    const g = c.getContext('2d');
    g.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    const grad = g.createLinearGradient(0, 0, 0, BH);
    grad.addColorStop(0, '#2f6a4f');
    grad.addColorStop(1, '#265a43');
    g.fillStyle = grad;
    g.fillRect(0, 0, BW, BH);
    // chalk dust: soft smudges and the arcs of an old wipe
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 90; i++) {
      const x = r() * BW, y = r() * BH, rad = 40 + r() * 160;
      const s = g.createRadialGradient(x, y, 0, x, y, rad);
      s.addColorStop(0, `rgba(255,255,255,${0.02 + r() * 0.04})`);
      s.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = s;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.strokeStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 14; i++) {
      g.lineWidth = 30 + r() * 40;
      g.beginPath();
      g.arc(r() * BW, BH + 200 + r() * 300, 500 + r() * 500, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
    return c;
  }

  chalk(g, text, x, y, size, color = CHALK, align = 'left', font = FONT) {
    g.font = `${font === FONT ? 'bold ' : ''}${size}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, x, y);
  }

  button(g, id, label, x, y, w, h, onClick, { color = CHALK, align = 'center', size = 40, disabled = false } = {}) {
    const hot = this.hover === id && !disabled;
    g.save();
    roundRect(g, x, y, w, h, 18);
    if (hot) { g.fillStyle = 'rgba(255,226,122,0.2)'; g.fill(); }
    g.globalAlpha = disabled ? 0.35 : 1;
    g.lineWidth = hot ? 6 : 4;
    g.strokeStyle = hot ? YELLOW : color;
    g.stroke();
    this.chalk(g, label, align === 'left' ? x + 28 : x + w / 2, y + h / 2 + 2, size, hot ? YELLOW : color, align);
    g.restore();
    if (!disabled) this.hits.push({ id, x, y, w, h, onClick });
  }

  title(g, text, right) {
    this.chalk(g, text, 60, 92, 66, CHALK);
    if (right) this.chalk(g, right, BW - 60, 96, 38, BLUE, 'right');
    g.strokeStyle = SOFT;
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(60, 140); g.lineTo(BW - 60, 142); g.stroke();
  }

  classOf(level) {
    const p = progress.of(this.d.id);
    p.class ??= {};
    return (p.class[level] ??= { topics: [], labs: [] });
  }

  get level() { return this.ui.levelOf(this.d); }

  draw() {
    const g = this.g2, v = this.view;
    this.hits = [];
    g.drawImage(this.background, 0, 0, BW, BH);
    if (v.mode === 'levels') this.drawLevels(g);
    else if (v.mode === 'topics') this.drawTopics(g);
    else if (v.mode === 'topic') this.drawTopic(g);
    else if (v.mode === 'code') this.drawCode(g);
    this.picture.visible = v.mode === 'topic' && !!this.diagrams[v.card];
    this.tex.needsUpdate = true;
  }

  drawLevels(g) {
    const c = this.content;
    this.title(g, '🎓 Choose your level', `${GUIDE.emoji} ${GUIDE.name}'s class · ${c.name ?? this.d.tech}`);
    const colW = 600, gap = 34, x0 = (BW - (3 * colW + 2 * gap)) / 2, cur = this.level;
    LEVELS.forEach((l, i) => {
      const x = x0 + i * (colW + gap), y = 175;
      const info = LEVEL_INFO[l], cfg = c.levels[l], lp = progress.level(this.d.id, l), cp = this.classOf(l);
      g.save();
      roundRect(g, x, y, colW, 640, 26);
      g.lineWidth = l === cur ? 6 : 3;
      g.strokeStyle = l === cur ? YELLOW : SOFT;
      g.stroke();
      g.restore();
      this.chalk(g, `${info.emoji} ${info.title}`, x + 32, y + 64, 58, l === cur ? YELLOW : CHALK);
      g.font = `bold 32px ${FONT}`;
      wrapLines(g, cfg.blurb, colW - 64).slice(0, 5).forEach((line, k) => this.chalk(g, line, x + 32, y + 140 + k * 44, 32, CHALK));
      this.chalk(g, `📚 ${cp.topics.filter((t) => cfg.lesson.some((s) => s.card === t)).length}/${cfg.lesson.length} topics`, x + 32, y + 400, 34, GREEN);
      this.chalk(g, lp.badge ? `🏅 ${cfg.badge}` : `📝 class test best ${lp.quizBest}/${QUIZ_SIZE}`, x + 32, y + 450, 34, lp.badge ? YELLOW : SOFT);
      const open = lp.check;
      const done = cp.topics.length > 0;
      this.button(g, `lvl:${l}`, open ? `▶ ${done ? 'Continue the class' : 'Start the class'}` : `🔒 Entry check (${cfg.check.count} questions)`,
        x + 32, y + 520, colW - 64, 86, () => this.openLevel(l), { color: open ? CHALK : PINK, size: 38 });
    });
  }

  drawTopics(g) {
    const level = this.level, info = LEVEL_INFO[level], cfg = this.content.levels[level], cp = this.classOf(level);
    const stops = cfg.lesson;
    const done = stops.filter((s) => cp.topics.includes(s.card)).length;
    this.title(g, `${info.emoji} ${info.title} class · today's topics`, `${done}/${stops.length} done`);
    const cols = stops.length > 5 ? 2 : 1, rows = Math.ceil(stops.length / cols);
    const colW = cols === 2 ? 920 : 1300, gap = 48, rowH = Math.min(110, 560 / rows);
    const x0 = (BW - (cols * colW + (cols - 1) * gap)) / 2;
    stops.forEach((s, i) => {
      const c = this.content.cards[s.card];
      const col = Math.floor(i / rows), row = i % rows;
      const ok = cp.topics.includes(s.card), lab = cp.labs.includes(s.card);
      this.button(g, `t:${s.card}`, `${ok ? '✅' : '⬜'}  ${i + 1}. ${c.emoji} ${c.title}${lab ? '   🔬' : ''}`,
        x0 + col * (colW + gap), 175 + row * rowH, colW, rowH - 18, () => this.openTopic(s.card), { align: 'left', size: 42, color: ok ? GREEN : CHALK });
    });
    this.button(g, 'levels', '◀ Levels', 60, 770, 300, 80, () => this.showLevels());
    if (done === stops.length) {
      this.button(g, 'test', '📝 Take the class test', BW - 660, 770, 600, 80, () => this.classTest(), { color: YELLOW });
    } else {
      this.chalk(g, `📝 The class test opens when every topic is ✅  (${done}/${stops.length})`, BW - 60, 810, 34, SOFT, 'right');
    }
  }

  /** The topic's text, laid out to fit: the definition, then the analogy. */
  layoutTopic(g, c, width, height) {
    for (let size = 46; size >= 26; size -= 2) {
      g.font = `bold ${size}px ${FONT}`;
      const what = wrapLines(g, c.what, width);
      g.font = `bold ${size - 4}px ${FONT}`;
      const analogy = c.analogy ? wrapLines(g, `💡 ${c.analogy}`, width) : [];
      const lh = size * 1.32, lh2 = (size - 4) * 1.32;
      if (what.length * lh + (analogy.length ? 28 + analogy.length * lh2 : 0) <= height || size === 26) {
        return { size, what, analogy, lh, lh2 };
      }
    }
    return null;
  }

  drawTopic(g) {
    const card = this.view.card, c = this.content.cards[card];
    const level = this.level, stops = this.content.levels[level].lesson;
    const i = stops.findIndex((s) => s.card === card);
    this.title(g, `${c.emoji} ${c.title}`, c.term ?? '');
    const hasPic = !!this.diagrams[card];
    const width = hasPic ? DIAG.x - 60 - 50 : BW - 120;
    // laid out once per topic (measuring text is slow, and the board is redrawn while the chalk writes)
    if (this.layout?.card !== card) this.layout = { card, ...this.layoutTopic(g, c, width, 590) };
    const L = this.layout;
    // the chalk is written a little at a time
    let left = Math.floor(this.view.shown ?? Infinity);
    let y = 165 + L.lh / 2;
    for (const line of L.what) {
      if (left <= 0) break;
      this.chalk(g, line.slice(0, left), 60, y, L.size, CHALK);
      left -= line.length + 1;
      y += L.lh;
    }
    y += 28;
    for (const line of L.analogy) {
      if (left <= 0) break;
      this.chalk(g, line.slice(0, left), 60, y, L.size - 4, YELLOW);
      left -= line.length + 1;
      y += L.lh2;
    }
    if (hasPic) {
      g.save();
      roundRect(g, DIAG.x - 8, DIAG.y - 8, DIAG.w + 16, DIAG.h + 16, 22);
      g.strokeStyle = SOFT;
      g.lineWidth = 4;
      g.stroke();
      g.restore();
    }
    const canLab = !!(this.instance && this.stopFor(card));
    this.button(g, 'topics', '◀ Topics', 60, 770, 300, 80, () => this.showTopics());
    this.button(g, 'lab', '🔬 Practical', 400, 770, 380, 80, () => this.practical(card), { color: GREEN, disabled: !canLab });
    this.button(g, 'code', '💻 Code', 820, 770, 300, 80, () => { this.view = { mode: 'code', card }; this.draw(); }, { color: BLUE, disabled: !c.example });
    const cp = this.classOf(level);
    const last = i === stops.length - 1 || i < 0;
    if (!last) {
      const next = stops[i + 1].card;
      this.button(g, 'next', `Next: ${this.content.cards[next].title} ▶`, BW - 760, 770, 700, 80, () => this.openTopic(next));
    } else if (stops.every((s) => cp.topics.includes(s.card))) {
      this.button(g, 'test', '📝 Class test ▶', BW - 520, 770, 460, 80, () => this.classTest(), { color: YELLOW });
    } else {
      this.button(g, 'topics2', 'Back to the topics ▶', BW - 560, 770, 500, 80, () => this.showTopics());
    }
  }

  drawCode(g) {
    const card = this.view.card, c = this.content.cards[card];
    this.title(g, `💻 ${c.title} · in code`, c.term ?? '');
    const lines = String(c.example).split('\n');
    let size = 40;
    g.font = `${size}px ${MONO}`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    if (widest > BW - 180) size = Math.max(22, Math.floor(size * (BW - 180) / widest));
    const lh = size * 1.4;
    size = Math.min(size, Math.floor(560 / Math.max(1, lines.length) / 1.4));
    g.save();
    roundRect(g, 60, 170, BW - 120, 570, 20);
    g.fillStyle = 'rgba(10,25,18,0.35)';
    g.fill();
    g.restore();
    lines.forEach((l, k) => this.chalk(g, l, 100, 220 + k * Math.min(lh, size * 1.4), size, l.trim().startsWith('#') ? SOFT : BLUE, 'left', MONO));
    this.button(g, 'back', `◀ Back to ${c.title}`, 60, 770, 560, 80, () => this.openTopic(card, { again: true }));
  }

  /** The topic's picture (an animated SVG diagram) drawn into its own texture. */
  drawPicture() {
    const card = this.view.card;
    const f = this.diagrams[card];
    if (!f) return;
    let img = this.images.get(card);
    if (!img) {
      let src = f();
      const m = src.match(/viewBox="0 0 (\d+) (\d+)"/);
      const vw = m ? +m[1] : 360, vh = m ? +m[2] : 200;
      src = src.replace('<svg ', `<svg width="${vw * 3}" height="${vh * 3}" `);
      img = new Image();
      img.dataset.w = vw;
      img.dataset.h = vh;
      img.onload = () => { if (this.view.card === card) this.drawPicture(); };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`;
      this.images.set(card, img);
    }
    const g = this.dcanvas.getContext('2d');
    g.fillStyle = '#fbfcff';
    roundRect(g, 0, 0, DW, DH, 26);
    g.fill();
    if (!img.complete || !img.naturalWidth) return;
    const k = Math.min((DW - 40) / +img.dataset.w, (DH - 40) / +img.dataset.h);
    const w = +img.dataset.w * k, h = +img.dataset.h * k;
    g.drawImage(img, (DW - w) / 2, (DH - h) / 2, w, h);
    this.dtex.needsUpdate = true;
  }

  // =====================================================================
  // teaching
  // =====================================================================
  showLevels() {
    this.view = { mode: 'levels' };
    this.moveTeacher('idle');
    this.draw();
  }

  /** Start (or carry on with) a level's class: its topics go on the board. A locked level asks for its check first. */
  openLevel(level) {
    const d = this.d;
    if (!progress.level(d.id, level).check) { this.ui.startCheck(d, level); return; }
    if (this.ui.levelOf(d) !== level || !progress.of(d.id).level) this.ui.setLevel(d, level);
    this.showTopics();
    const n = this.content.levels[level].lesson.length;
    this.teacher.gesture('wave', 1.6);
    this.ui.say(this.teacher, `Today's ${LEVEL_INFO[level].title} class has ${n} topics. Click one on the board and I'll teach it!`);
  }

  showTopics() {
    this.view = { mode: 'topics' };
    this.moveTeacher('idle');
    this.draw();
  }

  /** A topic on the board: Rambo goes to it, points, and explains; the chalk writes itself. It counts as done. */
  openTopic(card, { again = false } = {}) {
    const c = this.content.cards[card];
    if (!c) return;
    // it counts as done first, so the board drawn below already offers the class test after the last topic
    if (!again) this.markDone(card);
    this.view = { mode: 'topic', card, shown: again ? Infinity : 0 };
    this.writeT = 0;
    this.drawPicture();
    this.draw();
    this.moveTeacher('teach');
    if (again) return;
    this.teacher.gesture('point', 2.6);
    this.ui.say(this.teacher, `${c.title}! ${c.what}`);
    // somebody always has a question
    const kid = this.kids[Math.floor(Math.random() * this.kids.length)];
    if (kid) kid.nextRaise = Math.min(kid.nextRaise, 3);
  }

  markDone(card) {
    const d = this.d, level = this.level, cp = this.classOf(level);
    progress.seeCard(d.id, card);
    if (cp.topics.includes(card)) return;
    cp.topics.push(card);
    const stops = this.content.levels[level].lesson;
    if (stops.every((s) => cp.topics.includes(s.card))) {
      progress.level(d.id, level).lesson = true;
      this.ui.toast(`🎉 Every ${LEVEL_INFO[level].title} topic done! The class test is on the board.`, 'good');
    }
    progress.save();
    this.ui.renderProgress();
  }

  classTest() {
    this.ui.openQuiz(this.d);
  }

  moveTeacher(where) {
    const s = this.spot(where);
    this.teacher.home.set(this.d.x + s.x, this.G, this.d.z + s.z);
  }

  /** Where the camera goes for a topic's practical: its lesson stop at this level, or at any level. */
  stopFor(card) {
    const levels = [this.level, ...LEVELS];
    for (const l of levels) {
      const s = this.content.levels[l].lesson.find((x) => x.card === card);
      if (s) return s;
    }
    return null;
  }

  // =====================================================================
  // moving about: benches, the lab, coming in
  // =====================================================================
  /** Fly the camera along `legs` ({ pos, look, dur }, world), then call `done`. */
  travel(legs, done) {
    this.mode = 'travel';
    this.player.inputEnabled = false;
    this.path = legs.slice();
    this.afterPath = done;
    this.player.fly = null;
    this.nextLeg();
  }

  nextLeg() {
    const leg = this.path.shift();
    if (!leg) { const f = this.afterPath; this.afterPath = null; f?.(); return; }
    this.player.flyTo(leg.pos, leg.look, leg.dur);
  }

  get boardCentre() { return this.world(0, this.G + BOARD.y, this.R.back); }

  /** Where bench `i` is (its floor point, in world coordinates), for drawing someone else sitting on it. */
  seatSpot(i) {
    const seat = this.seats[i];
    return seat ? this.world(seat.x, this.G, seat.z) : null;
  }

  /** The benches other people in the room ("Together") sit on: you cannot pick those. */
  setOthers(taken) {
    for (const [i, seat] of this.seats.entries()) seat.other = taken.has(i) && !seat.taken;
  }

  sit(i) {
    const seat = this.seats[i];
    if (!seat || seat.taken || seat.other) return;
    const first = this.seat == null && !this.welcomed;
    this.seat = i;
    this.player.seated = true;
    this.marker.visible = false;
    this.travel([{ pos: this.world(seat.x, this.G + SEAT_EYE, seat.z), look: this.boardCentre, dur: 1.0 }], () => {
      this.mode = 'seated';
      this.showBar('stand');
      if (first || this.view.mode === 'levels') {
        this.welcomed = true;
        this.teacher.gesture('wave', 1.6);
        this.ui.say(this.teacher, this.view.mode === 'levels'
          ? 'Good choice of seat! Now pick a level on the board: click it.'
          : 'Settled in? Click a topic on the board.');
      }
    });
  }

  standUp() {
    if (this.mode !== 'seated') return;
    const seat = this.seats[this.seat];
    this.seat = null;
    this.player.seated = false;
    this.showBar(null);
    // into the nearest aisle
    const aisles = [this.R.x0 + 1.0, -5.3, 0, 5.3, this.R.x1 - 1.0];
    const ax = aisles.reduce((a, b) => (Math.abs(b - seat.x) < Math.abs(a - seat.x) ? b : a));
    this.travel([{ pos: this.world(ax, 1.7, seat.z), look: this.boardCentre, dur: 0.7 }], () => {
      this.mode = 'standing';
      this.player.inputEnabled = true;
    });
  }

  /** The practical: through the lab door, with Rambo, to where the idea can be seen working; its experiment runs. */
  practical(card) {
    const stop = this.stopFor(card);
    if (!stop || !this.instance) return;
    const R = this.R, G = this.G, c = this.content.cards[card];
    this.labCard = card;
    this.showBar(null);
    this.teacher.follow(true);
    this.teacher.gesture('wave', 1.4);
    this.ui.say(this.teacher, `To the lab! Let's see ${c.title.toLowerCase().startsWith('apache') ? 'it' : c.title.toLowerCase()} for real.`, 3.5);
    const look = this.world(stop.look[0], stop.look[1], stop.look[2]);
    this.travel([
      { pos: this.world(R.lab, G + 1.9, R.back + 1.8), look: this.world(R.lab, G + 1.7, R.back - 6), dur: 1.2 },
      { pos: this.world(R.lab, G + 1.9, R.back - 1.6), look, dur: 0.8 },
      { pos: this.world(stop.pos[0], stop.pos[1], stop.pos[2]), look, dur: 1.6 },
    ], () => {
      this.mode = 'lab';
      this.showBar('back');
      this.ui.openCard(this.d, card);
      // an experiment that only adds or replays runs by itself; a switch (on/off, crash/restart) is yours to press,
      // since flipping it for you could undo what the topic is about
      const auto = c.act && (this.spec.autoTry ?? []).includes(c.act.a);
      if (auto) {
        this.instance.action(c.act.a, c.act);
        this.teacher.gesture('wow', 1.4);
      }
      this.ui.say(this.teacher, c.act && !auto ? `${stop.say} Press "${c.act.label}" on the card to try it!` : stop.say);
      const cp = this.classOf(this.level);
      if (!cp.labs.includes(card)) { cp.labs.push(card); progress.save(); }
    });
  }

  backToClass() {
    if (this.mode !== 'lab') return;
    const R = this.R, G = this.G;
    this.ui.closeCard();
    this.showBar(null);
    this.teacher.follow(false);
    const seat = this.seats[this.seat];
    const end = seat ? this.world(seat.x, G + SEAT_EYE, seat.z) : this.world(R.door, 1.7, R.front - 1.5);
    this.travel([
      { pos: this.world(R.lab, G + 1.9, R.back - 1.8), look: this.world(R.lab, G + 1.7, R.back + 6), dur: 1.4 },
      { pos: this.world(R.lab, G + 1.9, R.back + 1.8), look: this.boardCentre, dur: 0.7 },
      { pos: end, look: this.boardCentre, dur: 1.2 },
    ], () => {
      this.mode = seat ? 'seated' : 'standing';
      this.player.inputEnabled = !seat;
      if (seat) this.showBar('stand');
      if (this.labCard) this.openTopic(this.labCard, { again: true });
      this.teacher.gesture('cheer', 1.6);
      this.ui.say(this.teacher, 'Welcome back! See how it really works? Pick the next topic when you are ready.');
    });
  }

  showBar(which) {
    const mine = which != null;
    $('class-bar').classList.toggle('hidden', !mine);
    $('class-stand').classList.toggle('hidden', which !== 'stand');
    $('class-back').classList.toggle('hidden', which !== 'back');
  }

  /** Coming in through the big door: class or lab? */
  showChoice() {
    this.choosing = true;
    this.player.unlock();
    this.player.inputEnabled = false;
    const box = $('class-choice');
    box.querySelector('[data-v="title"]').textContent = `${this.d.emoji} ${this.d.name}: where to?`;
    box.classList.remove('hidden');
    this.teacher.gesture('wave', 1.5);
  }

  choose(which) {
    if (!this.choosing) return;
    this.choosing = false;
    $('class-choice').classList.add('hidden');
    const R = this.R, G = this.G;
    if (which === 'class') {
      this.travel([{ pos: this.world(R.door, 1.7, R.front - 1.6), look: this.boardCentre, dur: 1.4 }], () => {
        this.mode = 'standing';
        this.player.inputEnabled = true;
        this.welcomed = true;
        this.teacher.gesture('wave', 2);
        this.ui.say(this.teacher, `Good morning! I'm ${GUIDE.name}, your teacher. Pick any free bench (point at it and click) and sit down. Then choose a level on the board.`);
      });
    } else if (which === 'lab') {
      const look = this.world(...(this.spec.labLook ?? [0, 1, 0]));
      this.travel([
        { pos: this.world(R.door, 1.8, R.front - 1.5), look: this.world(R.lab, 1.6, R.back), dur: 0.9 },
        { pos: this.world(R.lab, 1.8, R.back + 1.6), look: this.world(R.lab, 1.6, R.back - 6), dur: 1.1 },
        { pos: this.world(R.lab, 1.7, R.back - 2.6), look, dur: 1.0 },
      ], () => {
        this.mode = 'away';
        this.player.inputEnabled = true;
        this.ui.toast('🔬 The lab: the real thing. Play with it in the Control Room on the right; the classroom is back through the door behind you.', 'good');
      });
    } else {
      this.player.inputEnabled = true;
    }
  }

  /** Back to the start (arriving in the city from the map). */
  reset() {
    this.path = [];
    this.afterPath = null;
    this.mode = 'away';
    this.seat = null;
    this.choosing = false;
    this.choiceLatch = false;
    this.player.seated = false;
    this.player.inputEnabled = true;
    this.teacher.follow(false);
    this.showBar(null);
    $('class-choice').classList.add('hidden');
    document.body.classList.remove('in-class');
    this.onSharp(false);
  }

  // =====================================================================
  // pointing and clicking
  // =====================================================================
  /** What is under `ndc`: a board button { button } or a free seat { seat }, or null. */
  pickAt(ndc) {
    if (!this.active || this.mode === 'lab' || this.mode === 'travel') return null;
    this.raycaster.setFromCamera(ndc, this.camera);
    // the board's buttons come first, even past a bench in the way (its low buttons are seen over the desks)
    const onBoard = this.raycaster.intersectObject(this.board, false)[0];
    if (onBoard) {
      const x = onBoard.uv.x * BW, y = (1 - onBoard.uv.y) * BH;
      const b = this.hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
      if (b) return { button: b };
    }
    const hit = this.raycaster.intersectObjects(this.seats.filter((s) => !s.taken && !s.other).map((s) => s.pick), false)[0];
    if (!hit) return onBoard ? { board: true } : null;
    const i = hit.object.userData.seat;
    return i === this.seat ? null : { seat: i };
  }

  /** A click: true if the classroom used it. */
  click(ndc) {
    const p = this.pickAt(ndc);
    if (!p) return false;
    if (p.button) { p.button.onClick(); return true; }
    if (p.seat != null) { this.sit(p.seat); return true; }
    return !!p.board;
  }

  /** Highlights the button or seat under `ndc`; returns true when something can be clicked there. */
  hoverAt(ndc) {
    const p = this.pickAt(ndc);
    const id = p?.button?.id ?? null;
    if (id !== this.hover) { this.hover = id; this.draw(); }
    const seat = p?.seat ?? null;
    if (seat !== this.hoverSeat) {
      this.hoverSeat = seat;
      this.marker.visible = seat != null;
      if (seat != null) this.marker.position.set(this.seats[seat].x, this.G + 0.53, this.seats[seat].z);
    }
    return !!(id || seat != null);
  }

  // =====================================================================
  // every frame
  // =====================================================================
  update(dt) {
    this.t += dt;
    const near = Math.hypot(this.player.pos.x - this.d.x, this.player.pos.z - this.d.z) < 80;
    if (!near && this.mode === 'away') return;
    // the teacher is there only while you are under the roof (the guide at the door greets you outside)
    const lx0 = this.player.pos.x - this.d.x, lz0 = this.player.pos.z - this.d.z;
    this.teacher.away = this.mode !== 'lab' && this.mode !== 'travel' && !(Math.abs(lx0) < WRAP.w - 1 && lz0 < WRAP.d - 1);
    this.teacher.update(dt, this.camera);

    // flights
    if (this.mode === 'travel' && !this.player.fly && (this.path.length || this.afterPath)) this.nextLeg();

    // the lab door opens as you come up to it, and closes behind you
    if (this.labDoor) {
      const atDoor = Math.hypot(this.player.pos.x - this.d.x - this.R.lab, this.player.pos.z - this.d.z - this.R.back) < 3.4;
      this.labDoorOpen += ((atDoor ? 1 : 0) - this.labDoorOpen) * Math.min(1, dt * 6);
      this.labDoor.rotation.y = this.labDoorOpen * (Math.PI / 2) * 0.95; // swings away from the classroom
    }

    // coming in through the big door, into the space in front of the classroom: class or lab?
    const lx = this.player.pos.x - this.d.x, lz = this.player.pos.z - this.d.z, R = this.R;
    if (lz > WRAP.d + 4 || Math.abs(lx) > WRAP.w) this.choiceLatch = false;
    if (!this.choiceLatch && this.ui.started && !this.player.fly && this.mode === 'away'
      && Math.abs(lx) < WRAP.doorHalf + 2 && lz > R.front + 0.3 && lz < WRAP.d - 0.3) {
      this.choiceLatch = true;
      this.showChoice();
    }
    // walking in by yourself
    if (this.mode === 'away' && this.inRoom()) {
      this.mode = 'standing';
      if (!this.welcomed) {
        this.welcomed = true;
        this.teacher.gesture('wave', 2);
        this.ui.say(this.teacher, `Welcome to class! Pick a free bench and sit down, then choose a level on the board.`);
      }
    } else if (this.mode === 'standing' && !this.inRoom()) this.mode = 'away';
    document.body.classList.toggle('in-class', this.mode !== 'away');
    this.onSharp(this.mode === 'seated' || this.mode === 'standing');

    // the chalk writing itself, and the moving picture
    const v = this.view;
    if (v.mode === 'topic' && v.shown !== Infinity) {
      v.shown += dt * 110;
      this.writeT += dt;
      const c = this.content.cards[v.card];
      if (v.shown > c.what.length + (c.analogy?.length ?? 0) + 8) { v.shown = Infinity; this.draw(); } else if (this.writeT > 1 / 6) { this.writeT = 0; this.draw(); }
    }
    if (this.picture.visible) {
      this.diagT += dt;
      if (this.diagT > 1 / 8) { this.diagT = 0; this.drawPicture(); }
    }

    // classmates: look about, nod, and now and then put a hand up
    for (const k of this.kids) {
      const t = this.t + k.phase;
      k.head.rotation.y = Math.sin(t * 0.6) * 0.3 + Math.sin(t * 1.7) * 0.06;
      k.head.rotation.x = Math.sin(t * 1.1) * 0.07;
      k.nextRaise -= dt;
      if (k.nextRaise <= 0) { k.raise = 1.8; k.nextRaise = 9 + Math.random() * 14; }
      k.raise = Math.max(0, k.raise - dt);
      const up = k.raise > 0 ? Math.min(1, k.raise * 3, (1.8 - k.raise) * 4) : 0;
      k.arm.rotation.x = 1.15 + (2.85 - 1.15) * up;
      k.arm.rotation.z = Math.sin(this.t * 9) * 0.12 * up;
    }
    // the clock
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000, m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
    this.clockHands.s.rotation.x = -s / 60 * Math.PI * 2;
    this.clockHands.m.rotation.x = -m / 60 * Math.PI * 2;
    this.clockHands.h.rotation.x = -h / 12 * Math.PI * 2;
    if (this.marker.visible) this.markerArrow.position.y = 1.0 + Math.sin(this.t * 5) * 0.1;
  }
}
