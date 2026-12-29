// The OAuth2 · JWT district: a passport-office city with a live, simplified sign-in system running inside it.
// The office = the authorization server (its windows: sign-in, token, exchange), the passport over a visitor's head =
// their access token, the notice board = the issuer's public keys (JWKS), the guarded buildings = APIs (resource
// servers), the courier robot = a service using client credentials. The look lives in models.js, the words in content.js.
//
// Three levels show more of the city and the Control Room:
//   basic         visitors sign in and get a passport, guards check seal, dates, issuer, audience and role (401 / 403),
//                 forgers with edited passports, expired passports mean signing in again, decoding a passport
//   intermediate  + refresh vouchers (refresh tokens), short or long passports, the code flow with PKCE and a code
//                 snatcher, the courier robot (client credentials), an app sending its ID token by mistake
//   advanced      + the Billing door, token exchange, the audience switch, key rotation (JWKS refetch on an unknown kid),
//                 forgers with a foreign key or alg "none", a thief with a copied passport, revocation, introspection,
//                 a guard whose clock is slow and leeway
//
// What is simplified (said so on the cards where it matters):
//   - time runs fast: passports live 12 s (short) or 60 s (long) and refresh vouchers 150 s; real access tokens
//     usually live minutes. The clock skew is 8 s and the leeway 8 s (real leeway is often 30 to 60 s)
//   - signatures are not computed: each passport carries whether its seal is genuine, edited, from a foreign key or
//     missing ("none"); the guards' checks and their order are the real ones
//   - one session per sign-in; refreshing issues a new access token in the same session (no refresh-token rotation
//     shown); revoking a session kills its refresh voucher; introspection answers from the office's session list
//   - at Basic, sign-in is one step at the sign-in desk; from Intermediate it is the code flow: code at the sign-in
//     desk, code (+ verifier) traded at the token window
//   - a guard refetches the JWKS at once when it meets an unknown kid (real libraries rate-limit this)
//   - the ID token is a copy of the access token's identity with aud = the client ("web-app") and no roles
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeBooklet, makeTicket, makeVoucher, makePerson, makeRobot, PASS_MATS, buildGround, buildOffice, buildBoard,
  buildDoorHouse, buildClock, buildKiosk,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const OX = -20, OZ = -4;                                   // the office
const WIN = { signin: -7, token: -4, exchange: -1 };       // z of its three windows
const COUNTER_X = -13.4, WINDOW_X = -15.5;
const DOOR_X = 16, CHECK_X = 13.2;
const DOORS = [
  { id: 'orders', name: 'Orders API', aud: 'orders-api', role: 'customer', z: -12, color: 0x2f7de1 },
  { id: 'reports', name: 'Reports API', aud: 'reports-api', role: 'auditor', z: -2, color: 0x14a697 },
  { id: 'billing', name: 'Billing API', aud: 'billing-api', role: 'customer', z: 8, color: 0xff9f1c },
];
const START = [-28, 8.5], BOARD = [-4, -18.5], YARD = [5, -19], THIEF_HOME = [5, 3], SNATCH_HOME = [-9.5, 4.5];
const KIOSK = [-23.5, 11], CLOCK = [13.6, -15.6];

// ---- timing (seconds of lab time) ----
const LIFE = { short: 12, long: 60 };
const REFRESH_LIFE = 150;
const SKEW = 8;                     // the Orders guard's clock is this far behind when skew is on
const WALK = 5.2;
const ISS = 'https://id.example.com/realms/shop';
const USER_AUD = ['orders-api', 'reports-api'];

const PEOPLE = [
  { name: 'alice', roles: ['customer'], color: 0xe53935 }, { name: 'bob', roles: ['customer', 'auditor'], color: 0x1e88e5 },
  { name: 'chen', roles: ['customer'], color: 0x43a047 }, { name: 'dana', roles: ['customer', 'auditor'], color: 0xfdd835 },
  { name: 'eli', roles: ['customer'], color: 0x8e24aa }, { name: 'fay', roles: ['customer'], color: 0xfb8c00 },
];
const GREEN = 0x2fb36d, RED = 0xe5484d, AMBER = 0xffb300, IDLE = 0xdfe6ee;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export default {
  content,
  diagrams,
  build: (ctx) => new PassportDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens into the city
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['🛂 401: who are you?\n403: not this door', '👀 A JWT is signed,\nnot encrypted', '⏳ Short passports:\na leak dies soon'],
    labLook: [0, 1.4, -4],
    // the Try-it actions a practical runs by itself (they only add something; the switches are left to you)
    autoTry: ['visitor+', 'forge', 'decode', 'intercept', 'idtoken', 'rotate', 'steal'],
  },
};

class PassportDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.seq = 0;
    this.level = 'basic';
    this.actors = [];
    this.flights = [];
    // everything that never moves or hides goes into this group, merged at the end into a few meshes
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildOffice();
    this.buildDoors();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opts = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0075, far: 30, ...opts });
    l.position.set(x, this.G + y, z);
    this.g.add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    const s = this.static;
    s.add(buildGround(G));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    s.add(fence);
    let seed = 7;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, -12], [27, 21]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      s.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    const sign = h.makeSign('🛂 Passport Office City\nsign in once · show your passport at every door', { height: 2, y: 4.6, fontSize: 56, color: 0x22408a });
    sign.position.set(1, G, -23.4);
    s.add(sign);
    this.pick(this.g, 'overview', sign.userData.width, 2.4, 0.6, 1, G + 4.6, -23.4);
    const kiosk = buildKiosk(G);
    kiosk.position.set(KIOSK[0], 0, KIOSK[1]);
    s.add(kiosk);
    this.pick(this.g, 'storage', 1.7, 2.3, 1.3, KIOSK[0], G + 1.1, KIOSK[1]);
    ctx.addCollider(KIOSK[0] - 0.8, KIOSK[1] - 0.6, KIOSK[0] + 0.8, KIOSK[1] + 0.6);
    this.label('👛 Token wallet\n(where the app keeps them)', KIOSK[0], 3, KIOSK[1], 'storage', { scale: 0.0062, far: 22 });
    // the courier's yard, marked on the ground
    s.add(h.box(4, 0.03, 3, h.mat(0x9aa7b8), YARD[0], G + 0.02, YARD[1]));
    this.yardLabel = this.label('🤖 Courier yard (client credentials)', YARD[0], 2.6, YARD[1] - 1.6, 'clientcreds', { scale: 0.0062, far: 26 });
  }

  buildOffice() {
    const { ctx, G } = this;
    const office = buildOffice(G);
    office.group.position.set(OX, 0, OZ);
    this.static.add(office.group);
    this.stampMat = office.stampMat;
    this.stampT = 0;
    ctx.addCollider(OX - 5, OZ - 5.5, OX + 5.1, OZ + 5.5);
    this.pick(this.g, 'roles', 10, 7, 11, OX, G + 3.5, OZ);
    this.label('🏛️ Passport Office\n(authorization server)', OX + 1, 9.2, OZ, 'roles', { scale: 0.009, bg: '#22408a', far: 50 });
    this.label('🟢 Sign-in desk', WINDOW_X + 0.8, 3.9, WIN.signin, 'pkce', { scale: 0.006, far: 22 });
    this.label('🔵 Token window', WINDOW_X + 0.8, 3.9, WIN.token, 'tokens', { scale: 0.006, far: 22 });
    this.exLabel = this.label('🟠 Exchange window', WINDOW_X + 0.8, 3.9, WIN.exchange, 'exchange', { scale: 0.006, far: 22 });
    // the JWKS notice board
    const board = buildBoard(G);
    board.position.set(BOARD[0], 0, BOARD[1]);
    this.static.add(board);
    ctx.addCollider(BOARD[0] - 3.4, BOARD[1] - 0.4, BOARD[0] + 3.4, BOARD[1] + 0.4);
    this.pick(this.g, 'jwks', 7, 4.5, 0.6, BOARD[0], G + 2.5, BOARD[1]);
    this.boardLabel = this.label('', BOARD[0], 2.9, BOARD[1] + 1.0, 'jwks', { scale: 0.0085, bg: 'rgba(30,60,30,0.92)', far: 40 });
  }

  buildDoors() {
    const { ctx, G, h } = this;
    this.billingGroup = new THREE.Group();
    this.g.add(this.billingGroup);
    const office = new THREE.Vector3(OX, G + 6.6, OZ);
    const board = new THREE.Vector3(BOARD[0], G + 4.6, BOARD[1]);
    this.doors = {};
    for (const cfg of DOORS) {
      const m = buildDoorHouse(cfg.color, G);
      m.group.position.set(DOOR_X, 0, cfg.z);
      const adv = cfg.id === 'billing';
      (adv ? this.billingGroup : this.static).add(m.group);
      const parent = adv ? this.billingGroup : this.g;
      const cols = [ctx.addCollider(DOOR_X - 0.4, cfg.z - 3.3, DOOR_X + 6.3, cfg.z + 3.3), ctx.addCollider(DOOR_X - 1.5, cfg.z - 3, DOOR_X - 0.3, cfg.z - 1.8)];
      this.pick(parent, 'validate', 6.6, 5.4, 6.6, DOOR_X + 3, G + 2.7, cfg.z);
      const name = ctx.makeLabel(`🚪 ${cfg.name}\naud ${cfg.aud} · needs role ${cfg.role}`, { scale: 0.0068, bg: hex(cfg.color), far: 40 });
      name.position.set(DOOR_X + 3, G + 6.5, cfg.z);
      parent.add(name);
      ctx.addInteractable(name, { orders: 'authnz', reports: 'scopes', billing: 'audience' }[cfg.id]);
      const result = ctx.makeLabel('', { scale: 0.0062, far: 26 });
      result.position.set(DOOR_X - 1.3, G + 3.3, cfg.z - 1.9);
      result.visible = false;
      parent.add(result);
      const lamp = m.lampPos.clone().add(new THREE.Vector3(DOOR_X, 0, cfg.z));
      const intro = h.makeCable(0x14a697, 0.05, 1);
      intro.setEnds(lamp.clone(), office.clone(), 5);
      const jw = h.makeCable(0x6d8f5a, 0.05, 1.5);
      jw.setEnds(lamp.clone(), board.clone(), 3);
      this.g.add(intro, jw);
      this.doors[cfg.id] = { ...cfg, lightMat: m.lightMat, lightT: 0, result, resultT: 0, intro, introT: 0, jw, jwT: 0, cols, skew: 0, keys: new Set(), n: { ok: 0, u: 0, f: 0 } };
    }
    this.h.bake(this.billingGroup);
    // the Orders guard's clock (for clock skew)
    this.clockPost = buildClock(G);
    this.clockPost.position.set(CLOCK[0], 0, CLOCK[1]);
    this.g.add(this.clockPost);
    this.clockLabel = this.label('', CLOCK[0], 3.8, CLOCK[1], 'skew', { scale: 0.006, far: 24 });
    ctx.addInteractable(this.clockPost, 'skew');
  }

  // =====================================================================
  // levels
  // =====================================================================
  setLevel(level) {
    this.level = level;
    const adv = level === 'advanced';
    this.billingGroup.visible = adv;
    for (const c of this.doors.billing.cols) c.off = !adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Sends everyone home and puts every setting back to its starting value for the level. */
  reset() {
    for (const a of [...this.actors]) this.remove(a);
    for (const f of this.flights) this.g.remove(f.mesh);
    this.flights = [];
    this.speed = 1;
    this.crowd = 3;
    this.spawnT = 0;
    this.life = 'short';
    this.pkce = true;
    this.exchange = true;
    this.audCheck = true;
    this.introspect = false;
    this.skewOn = false;
    this.leeway = 0;
    this.keys = ['k1'];
    this.keyN = 1;
    this.forgeN = 0;
    this.idNext = false;
    this.snatcher = null;
    this.thief = null;
    this.courier = null;
    this.latest = null;
    this.decodeOn = false;
    this.warned = {};
    for (const d of Object.values(this.doors)) {
      d.keys = new Set(this.keys);
      d.skew = 0;
      d.n = { ok: 0, u: 0, f: 0 };
      d.lightT = 0; d.resultT = 0; d.introT = 0; d.jwT = 0;
    }
    this.stats = {
      admitted: 0, visitors: 0, forbidden: 0, forgerCaught: 0, expired: 0, decoded: 0, issued: 0, resignIn: 0,
      refreshed: 0, pkceBlocked: 0, codeStolen: 0, courierAdmitted: 0, courierTokens: 0, idRejected: 0,
      jwksRefetch: 0, exchanged: 0, forwardRejected: 0, forwardAccepted: 0, stolenAfterRevoke: 0, thiefStopped: 0,
      skewRejected: 0, skewFixed: false,
    };
    this.refreshBoard();
  }

  /** A toast shown once per level run (so a busy city does not flood the screen). */
  once(key, msg, kind) {
    if (this.warned[key]) return;
    this.warned[key] = true;
    this.ctx.toast(msg, kind);
  }

  // =====================================================================
  // actors: visitors, forgers, the courier, the thief, the code snatcher
  // =====================================================================
  spawn(kind, x, z, opts = {}) {
    const mesh = kind === 'courier' ? makeRobot() : makePerson(opts.color ?? 0x888888, opts.look ?? {});
    mesh.position.set(x, this.G, z);
    const booklet = makeBooklet();
    booklet.position.y = kind === 'courier' ? 2.7 : 2.75;
    booklet.visible = false;
    mesh.add(booklet);
    const label = this.ctx.makeLabel('', { scale: 0.0058, far: 24, near: 4 });
    label.position.y = kind === 'courier' ? 3.6 : 3.7;
    mesh.add(label);
    this.g.add(mesh);
    const card = { visitor: 'jwt', forger: 'validate', courier: 'clientcreds', thief: 'revocation', snatcher: 'pkce' }[kind];
    this.ctx.addInteractable(mesh, card);
    this.ctx.addInteractable(label, kind === 'visitor' ? 'claims' : card);
    const a = { kind, mesh, booklet, label, x, z, target: null, then: null, pause: 0, token: null, state: '', visits: 0,
      jit: (Math.random() - 0.5) * 1.6, dead: false, ...opts };
    this.actors.push(a);
    return a;
  }

  remove(a) {
    a.dead = true;
    this.g.remove(a.mesh);
    a.label.dispose();
    this.ctx.removeInteractable(a.mesh);
    this.ctx.removeInteractable(a.label);
    this.actors = this.actors.filter((x) => x !== a);
    if (this.snatcher === a) this.snatcher = null;
    if (this.thief === a) this.thief = null;
    if (this.courier === a) this.courier = null;
  }

  go(a, x, z, then) { a.target = [x, z]; a.then = then; a.pause = 0; }
  wait(a, s, then) { a.target = null; a.pause = s; a.then = then; }
  hold(a) { a.target = null; a.pause = Infinity; a.then = null; }
  leave(a) { a.state = 'leaving'; a.token = null; this.go(a, START[0], START[1], () => this.remove(a)); }
  pos(a, y = 2.6) { return new THREE.Vector3(a.x, this.G + y, a.z); }
  winPos(w) { return new THREE.Vector3(WINDOW_X + 0.6, this.G + 2.2, WIN[w]); }
  doorPos(d) { return new THREE.Vector3(DOOR_X - 0.4, this.G + 3, d.z); }

  /** Something small flies in an arc (a ticket, a voucher, a passport), then calls `done`. */
  fly(mesh, from, to, dur, done) {
    mesh.position.copy(from);
    this.g.add(mesh);
    this.flights.push({ mesh, from, to, t: 0, dur, done });
  }

  spawnVisitor() {
    const busy = new Set(this.actors.filter((a) => a.kind === 'visitor').map((a) => a.name));
    const p = PEOPLE.find((x) => !busy.has(x.name));
    if (!p) return;
    const auditor = p.roles.includes('auditor');
    // three doors to visit; customers sometimes try Reports too (and get a 403 there)
    const plan = [0, 1, 2].map(() => (Math.random() < (auditor ? 0.5 : 0.25) ? 'reports' : 'orders'));
    const a = this.spawn('visitor', START[0], START[1], { name: p.name, roles: p.roles, color: p.color, plan });
    this.signIn(a);
  }

  // ---- signing in: one step at Basic, the authorization code flow (with or without PKCE) from Intermediate ----
  signIn(a) {
    a.token = null;
    a.state = '🟢 signing in';
    this.go(a, COUNTER_X, WIN.signin + a.jit * 0.4, () => this.wait(a, 1.0, () => {
      if (!this.mid) return this.issue(a);
      const code = { used: false, pkce: this.pkce, owner: a };
      a.state = '🎫 got a code';
      this.fly(makeTicket(), this.winPos('signin'), this.pos(a, 2.2), 0.5, () => {});
      if (this.snatcher && !this.snatcher.code) this.snatch(code);
      this.go(a, COUNTER_X, WIN.token + a.jit * 0.4, () => this.wait(a, 0.6, () => {
        if (code.used) {
          this.ctx.toast(`🚫 ${a.name}'s app traded its code too late: it was already used (invalid_grant). ${a.name} signs in again.`, 'bad');
          this.stats.resignIn++;
          return this.signIn(a);
        }
        code.used = true;
        this.issue(a);
      }));
    }));
  }

  /** A malicious app on the device catches the redirect and tries to trade the code first. */
  snatch(code) {
    const s = this.snatcher;
    s.code = code;
    s.state = '🎫 grabbed a code!';
    this.fly(makeTicket(), this.winPos('signin'), this.pos(s, 2.2), 0.6, () => {
      if (s.dead || code.used) return;
      if (code.pkce) {
        this.stats.pkceBlocked++;
        this.ctx.toast('🛡️ PKCE: the snatcher has the code but not the code_verifier, so the token window refuses it (invalid_grant).', 'good');
        s.state = '⛔ refused: no verifier';
        return this.wait(s, 1.5, () => this.leave(s));
      }
      code.used = true;
      this.stats.codeStolen++;
      const o = code.owner;
      s.token = this.mint({ sub: o.name, roles: o.roles, aud: USER_AUD, session: this.newSession(o.name) });
      this.ctx.toast(`😱 No PKCE: the snatcher traded ${o.name}'s code first and now holds a passport in ${o.name}'s name.`, 'bad');
      s.state = `🛂 as ${o.name}!`;
      s.plan = ['orders'];
      this.nextDoor(s);
    });
  }

  newSession(owner) { return { id: ++this.seq, owner, revoked: false, refreshExp: this.time + REFRESH_LIFE }; }

  mint(fields) {
    const t = { jti: ++this.seq, typ: 'access', iss: ISS, iat: this.time, nbf: this.time, exp: this.time + LIFE[this.life], kid: this.keys[0], sig: 'ok', act: null, session: null, ...fields };
    return t;
  }

  /** The office issues tokens: a passport (access token), and an ID token for the app. */
  issue(a, sameSession = false) {
    if (!sameSession || !a.session) a.session = this.newSession(a.name);
    a.token = this.mint({ sub: a.name, roles: a.roles, aud: USER_AUD, session: a.session, scope: 'openid profile orders:read' + (a.roles.includes('auditor') ? ' reports:read' : '') });
    a.idToken = { ...a.token, jti: ++this.seq, typ: 'ID', aud: ['web-app'], roles: [] };
    this.latest = a.token;
    this.stats.issued++;
    this.stampT = 1;
    if (!sameSession) this.nextDoor(a);
  }

  nextDoor(a) {
    if (a.visits >= a.plan.length) return this.leave(a);
    const door = this.doors[a.plan[a.visits]];
    a.state = `→ ${door.name}`;
    this.go(a, CHECK_X, door.z + a.jit, () => this.wait(a, 0.6, () => this.present(a, door)));
  }

  /** The visitor shows a token at a door; the guard checks it. */
  present(a, door) {
    let tok = a.token;
    if (a.kind === 'visitor' && this.idNext && this.mid) { this.idNext = false; tok = a.idToken; }
    if (!tok) return this.signIn(a);
    const r = this.check(door, tok);
    this.show(door, r);
    if (r.ok && door.skew && this.leeway && this.stats.skewRejected) this.stats.skewFixed = true;
    if (r.why === 'nbf') this.stats.skewRejected++;
    if (r.ok) {
      if (a.kind !== 'forger') this.stats.admitted++;
      if (a.kind === 'courier') this.stats.courierAdmitted++;
      if (a.kind === 'thief') return this.thiefIn(a);
      a.state = `✅ in ${door.name}`;
      return this.go(a, DOOR_X + 0.8, door.z, () => {
        a.mesh.visible = false;
        if (door.id === 'orders' && this.adv && a.kind === 'visitor') this.callBilling(tok);
        this.wait(a, 1.2, () => {
          a.mesh.visible = true;
          a.visits++;
          if (a.kind === 'courier') return this.go(a, YARD[0], YARD[1], () => this.wait(a, 2.5, () => this.courierLoop(a)));
          this.nextDoor(a);
        });
      });
    }
    a.state = `${r.code === 403 ? '✋' : '⛔'} ${r.code} ${r.reason}`;
    if (r.code === 403) this.stats.forbidden++;
    if (a.kind === 'forger') {
      this.stats.forgerCaught++;
      this.ctx.toast(`🦹 Forger caught at ${door.name}: ${r.reason}.`, 'good');
      return this.wait(a, 1.2, () => this.leave(a));
    }
    if (a.kind === 'thief') return this.thiefOut(a, r);
    if (a.kind === 'courier') return this.wait(a, 0.8, () => this.go(a, YARD[0], YARD[1], () => this.courierLoop(a)));
    if (a.kind !== 'visitor') return this.wait(a, 1, () => this.leave(a));
    if (tok.typ === 'ID') {
      this.stats.idRejected++;
      this.ctx.toast(r.why === 'aud'
        ? `🪪 ${door.name} refused ${a.name}'s ID token: its aud is "web-app" (the client), not "${door.aud}". The app sends the access token instead.`
        : `🪪 With the audience check off, ${door.name} took the ID token as a passport and only stopped it because it carries no roles. Never accept ID tokens at an API.`, 'warn');
      return this.wait(a, 0.8, () => this.present(a, door));
    }
    if (r.why === 'expired' || r.why === 'revoked') {
      if (r.why === 'expired') this.stats.expired++;
      if (this.mid) return this.refresh(a, door);
      this.once('basicExpired', `⌛ ${a.name}'s passport expired, so ${a.name} must sign in again. (From Intermediate, a refresh token saves the trip.)`, 'warn');
      this.stats.resignIn++;
      return this.wait(a, 0.8, () => this.signIn(a));
    }
    if (r.code === 403) this.once('403', `✋ 403 at ${door.name}: ${a.name}'s passport is valid (authenticated) but has no "${door.role}" stamp (not authorized).`, 'warn');
    if (r.why === 'nbf') this.once('nbf', `⏰ ${door.name}'s guard clock is ${SKEW} s slow: the brand-new passport looks "not valid yet". Switch leeway on.`, 'warn');
    a.visits++;
    this.wait(a, 0.8, () => this.nextDoor(a));
  }

  /** A guard's checks, in the order a real resource server does them. */
  check(door, tok) {
    const now = this.time + door.skew, lee = this.leeway;
    const no = (why, reason, code = 401) => ({ ok: false, code, why, reason });
    if (tok.sig === 'none') return no('alg', 'alg "none" refused');
    if (!door.keys.has(tok.kid) && this.adv) {
      // an unknown kid: fetch the board (JWKS) again
      door.keys = new Set(this.keys);
      door.jwT = 1.5;
      if (door.keys.has(tok.kid)) {
        this.stats.jwksRefetch++;
        this.once('refetch', `🔑 ${door.name}'s guard met kid "${tok.kid}", fetched the JWKS again, found the new key and checked the seal.`, 'good');
      }
    }
    if (!door.keys.has(tok.kid)) return no('kid', `unknown key "${tok.kid}"`);
    if (tok.sig !== 'ok') return no('sig', 'seal (signature) does not match');
    if (tok.iss !== ISS) return no('iss', 'wrong issuer');
    if (now > tok.exp + lee) return no('expired', 'expired');
    if (now + lee < tok.nbf) return no('nbf', 'not valid yet (nbf)');
    if (this.audCheck && !tok.aud.includes(door.aud)) return no('aud', `aud is not ${door.aud}`);
    if (this.introspect && this.adv) {
      door.introT = 1;
      if (!this.active(tok)) return no('revoked', 'office: not active');
    }
    if (!tok.roles.includes(door.role)) return no('role', `no "${door.role}" role`, 403);
    return { ok: true, code: 200 };
  }

  /** The office's answer to introspection: is this token still active? */
  active(tok) { return !(tok.session && tok.session.revoked) && this.time < tok.exp; }

  show(door, r) {
    door.lightT = 1.6;
    const c = r.ok ? GREEN : r.code === 403 ? AMBER : RED;
    door.lightMat.color.setHex(c);
    door.lightMat.emissive.setHex(c);
    door.lightMat.emissiveIntensity = 2.4;
    door.result.setText(r.ok ? '✅ 200 come in' : `${r.code === 403 ? '✋' : '⛔'} ${r.code} ${r.reason}`);
    door.result.visible = true;
    door.resultT = 2.5;
    if (r.ok) door.n.ok++; else if (r.code === 403) door.n.f++; else door.n.u++;
  }

  // ---- refresh: the app sends the voucher to the token window and gets a new passport ----
  refresh(a, door) {
    a.state = '✉️ refreshing…';
    this.hold(a);
    this.fly(makeVoucher(), this.pos(a), this.winPos('token'), 0.7, () => {
      if (a.dead) return;
      const s = a.session;
      if (!s || s.revoked || this.time > s.refreshExp) {
        this.ctx.toast(`🚫 ${a.name}'s refresh token no longer works (${s && s.revoked ? 'session revoked' : 'expired'}): ${a.name} signs in again.`, 'warn');
        this.stats.resignIn++;
        return this.signIn(a);
      }
      this.issue(a, true);
      this.stats.refreshed++;
      this.once('refresh', `✉️ ${a.name}'s app traded the refresh token for a new passport: no sign-in needed.`, 'good');
      const b = makeBooklet();
      this.fly(b, this.winPos('token'), this.pos(a), 0.7, () => { if (!a.dead) this.present(a, door); });
    });
  }

  // ---- advanced: Orders calls Billing for the user, exchanging the passport (or forwarding it) ----
  callBilling(tok) {
    const orders = this.doors.orders, billing = this.doors.billing;
    if (!this.exchange) {
      const b = makeBooklet();
      return this.fly(b, this.doorPos(orders), this.doorPos(billing), 1.1, () => {
        const r = this.check(billing, tok);
        this.show(billing, r);
        if (r.ok) {
          this.stats.forwardAccepted++;
          this.once('fwdOk', '⚠️ Billing accepted a passport addressed to Orders and Reports, because its audience check is off. Any service holding a user\'s token could replay it here.', 'bad');
        } else if (r.why === 'aud') {
          this.stats.forwardRejected++;
          this.once('fwdNo', '⛔ Orders forwarded the user\'s own passport: Billing refused it, because aud does not name billing-api. Token exchange fixes this.', 'warn');
        }
      });
    }
    this.fly(makeBooklet(), this.doorPos(orders), this.winPos('exchange'), 0.9, () => {
      // the office checks the subject token before it exchanges it
      if (!this.active(tok)) return this.once('exNo', '🚫 The office refused to exchange a passport that is expired or revoked.', 'warn');
      const ex = this.mint({ sub: tok.sub, roles: tok.roles, aud: ['billing-api'], act: 'orders-api', session: tok.session });
      this.stampT = 1;
      const b = makeBooklet();
      b.cover.material = PASS_MATS.exchanged;
      this.fly(b, this.winPos('exchange'), this.doorPos(billing), 1.0, () => {
        const r = this.check(billing, ex);
        this.show(billing, r);
        if (r.ok) {
          this.stats.exchanged++;
          this.once('exOk', `🔁 Token exchange: Orders swapped ${tok.sub}'s passport for one with aud billing-api (still sub ${tok.sub}, requested by orders-api). Billing let it in.`, 'good');
        }
      });
    });
  }

  // ---- forgers ----
  forge() {
    const kinds = this.adv ? ['tampered', 'foreign', 'none'] : ['tampered'];
    const kind = kinds[this.forgeN++ % kinds.length];
    const a = this.spawn('forger', START[0], START[1] - 1, { name: 'mallory', color: 0x4a3b5c, look: { hat: 0x1b1b24, mask: true }, plan: ['reports'] });
    a.token = this.mint({ sub: 'mallory', roles: ['customer', 'auditor'], aud: USER_AUD, sig: kind, kid: kind === 'foreign' ? 'mallory-key' : this.keys[0] });
    a.state = { tampered: '🖊️ edited stamps', foreign: '🔏 own seal', none: '🚫 no seal (alg none)' }[kind];
    this.ctx.toast({
      tampered: '🦹 A forger took a passport and wrote in an "auditor" stamp. The seal was made over the old text…',
      foreign: '🦹 A forger made a passport and sealed it with their own key (kid "mallory-key")…',
      none: '🦹 A forger made a passport with "alg": "none" and no seal at all…',
    }[kind]);
    this.nextDoor(a);
  }

  // ---- the courier robot: client credentials, no user, no refresh token ----
  courierLoop(a) {
    if (a.dead) return;
    const reports = this.doors.reports;
    const toDoor = () => { a.state = '→ Reports API'; this.go(a, CHECK_X, reports.z - 1.4, () => this.wait(a, 0.5, () => this.present(a, reports))); };
    if (a.token && a.token.exp - this.time > 2) return toDoor();
    a.state = '🔵 client credentials';
    this.go(a, COUNTER_X, WIN.token + 0.8, () => this.wait(a, 0.6, () => {
      a.token = this.mint({ sub: 'service-account-report-job', roles: ['auditor'], aud: ['reports-api'], scope: 'reports:read' });
      this.stats.courierTokens++;
      this.stampT = 1;
      this.ctx.toast(this.stats.courierTokens === 1
        ? '🤖 The courier showed its client id and secret and got a passport for its service account: no user, no refresh token.'
        : '🤖 The courier\'s passport was about to expire, so it simply asked again with its credentials.');
      toDoor();
    }));
  }

  // ---- the thief: a copied access token, used until it stops working ----
  steal() {
    if (this.thief) { this.ctx.toast('A thief is already at work. Revoke the passport, or wait for it to run out.'); return; }
    const victim = this.actors.find((a) => a.kind === 'visitor' && a.token && this.time < a.token.exp);
    if (!victim) { this.ctx.toast('Wait for a visitor with a valid passport, then try again.'); return; }
    const t = this.spawn('thief', THIEF_HOME[0], THIEF_HOME[1], { name: 'thief', color: 0x37474f, look: { hat: 0x263238, mask: true } });
    t.token = { ...victim.token };
    t.victim = victim.name;
    this.thief = t;
    this.ctx.toast(`🦹 A thief copied ${victim.name}'s passport (a leaked access token). It is valid for ${Math.ceil(t.token.exp - this.time)} s more. Revoke it at the office!`, 'bad');
    this.thiefTry(t);
  }

  thiefTry(t) {
    t.state = `🦹 using ${t.victim}'s passport`;
    const d = this.doors.orders;
    this.go(t, CHECK_X, d.z + 1.6, () => this.wait(t, 0.5, () => this.present(t, d)));
  }

  thiefIn(t) {
    if (t.token.session && t.token.session.revoked) {
      this.stats.stolenAfterRevoke++;
      this.once('stolenOk', '😬 The passport was revoked at the office, but this guard only checks the seal and exp, so the thief still gets in until exp. Try introspection, or short passports.', 'bad');
    }
    t.state = '😈 got in';
    this.go(t, THIEF_HOME[0], THIEF_HOME[1], () => this.wait(t, 1.2, () => this.thiefTry(t)));
  }

  thiefOut(t, r) {
    if (r.why === 'revoked') {
      this.stats.thiefStopped++;
      this.ctx.toast('📞 Introspection: the guard asked the office, which said "active": false. The stolen passport is refused at once.', 'good');
    } else if (r.why === 'expired') {
      const s = t.token.session;
      this.ctx.toast(s && s.revokedAt != null
        ? `⌛ The stolen passport expired ${Math.round(this.time - s.revokedAt)} s after it was revoked. Shorter passports shrink that window.`
        : '⌛ The stolen passport expired. The thief has no refresh token, so it cannot get a new one.', 'good');
    }
    this.thief = null;
    this.wait(t, 1, () => this.leave(t));
  }

  revoke() {
    const s = this.thief?.token?.session ?? [...this.actors].reverse().find((a) => a.kind === 'visitor' && a.session && !a.session.revoked)?.session;
    if (!s || s.revoked) { this.ctx.toast('Nothing to revoke: steal a passport first, or wait for a visitor to sign in.'); return; }
    s.revoked = true;
    s.revokedAt = this.time;
    this.stampT = 1;
    this.ctx.toast(`⛔ ${s.owner}'s session revoked at the office: its refresh token is dead. Passports already handed out still pass any guard that does not ask the office${this.introspect ? '' : ' (introspection is off)'}.`, 'warn');
  }

  // =====================================================================
  // the simulation loop
  // =====================================================================
  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      this.spawnT -= dt;
      const visitors = this.actors.filter((a) => a.kind === 'visitor').length;
      this.stats.visitors = visitors;
      if (visitors < this.crowd && this.spawnT <= 0) { this.spawnVisitor(); this.spawnT = 1.6; }
      for (const a of [...this.actors]) this.step(a, dt);
    }
    this.animate(dt, dtReal);
  }

  step(a, dt) {
    if (a.dead) return;
    if (a.target) {
      const [tx, tz] = a.target;
      const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), v = (a.kind === 'courier' ? 4.4 : WALK) * dt;
      if (d > 1e-3) a.mesh.rotation.y = Math.atan2(-dz, dx);
      if (d <= v) {
        a.x = tx; a.z = tz; a.target = null;
        const f = a.then; a.then = null;
        if (f) f();
      } else { a.x += dx / d * v; a.z += dz / d * v; }
    } else if (a.pause > 0) {
      a.pause -= dt;
      if (a.pause <= 0 && a.then) { const f = a.then; a.then = null; f(); }
    }
  }

  animate(dt, dtReal) {
    const t = this.clock;
    for (const a of this.actors) {
      a.mesh.position.set(a.x, this.G, a.z);
      a.mesh.bob(t, !!a.target && dt > 0);
      const tok = a.token;
      a.booklet.visible = !!tok && a.mesh.visible;
      if (tok) {
        a.booklet.rotation.y = -a.mesh.rotation.y + t * 1.2;
        const expired = this.time > tok.exp;
        a.booklet.cover.material = expired ? PASS_MATS.expired : a.kind === 'forger' ? PASS_MATS.forged : PASS_MATS.ok;
      }
      let text = a.kind === 'courier' ? `🤖 report-job · ${a.state}` : `${a.kind === 'visitor' ? '🧑' : a.kind === 'forger' ? '🦹' : '🕶️'} ${a.name} · ${a.state}`;
      if (tok && a.kind !== 'forger') {
        const left = Math.ceil(tok.exp - this.time);
        text += `\n🛂 ${tok.roles.join(', ')} · ${left > 0 ? `⏳ ${left}s` : '⌛ expired'}`;
      }
      a.label.setText(text);
    }
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 2.5;
      f.mesh.rotation.y += dtReal * 4;
      if (f.t >= 1) { this.g.remove(f.mesh); this.flights.splice(i, 1); f.done(); }
    }
    for (const d of Object.values(this.doors)) {
      if (d.lightT > 0) {
        d.lightT -= dtReal;
        if (d.lightT <= 0) { d.lightMat.color.setHex(IDLE); d.lightMat.emissive.setHex(IDLE); d.lightMat.emissiveIntensity = 0.3; }
      }
      if (d.resultT > 0) { d.resultT -= dtReal; if (d.resultT <= 0) d.result.visible = false; }
      d.introT = Math.max(0, d.introT - dtReal * 1.5);
      d.intro.visible = this.adv && this.introspect && (d.id !== 'billing' || this.adv);
      d.intro.material.emissiveIntensity = 0.6 + d.introT * 3;
      d.jwT = Math.max(0, d.jwT - dtReal);
      d.jw.visible = d.jwT > 0;
    }
    this.stampT = Math.max(0, this.stampT - dtReal * 1.5);
    this.stampMat.emissiveIntensity = 0.4 + this.stampT * 3;
    const orders = this.doors.orders;
    this.clockPost.visible = this.adv;
    this.clockLabel.visible = this.adv;
    if (this.adv) {
      const now = Math.max(0, this.time + orders.skew);
      this.clockPost.setTime(now);
      this.clockLabel.setText(`⏰ Orders guard's clock ${Math.floor(now / 60)}:${String(Math.floor(now % 60)).padStart(2, '0')}` +
        `${orders.skew ? `\n${SKEW} s slow` : '\nin step'}${this.leeway ? ` · leeway ${this.leeway} s` : ''}`);
    }
    this.exLabel.visible = this.adv;
    this.yardLabel.visible = this.mid;
  }

  refreshBoard() {
    this.boardLabel.setText('🔑 Public seals (JWKS)\n' + this.keys.map((k, i) => (i === 0 ? `kid ${k} · signing now` : `kid ${k} · still published`)).join('\n'));
  }

  decodeText(tok) {
    const r = (v) => Math.round(v);
    const header = `{"alg":"RS256","typ":"JWT","kid":"${tok.kid}"}`;
    const payload = `{"iss":"…/realms/shop","sub":"${tok.sub}","aud":${JSON.stringify(tok.aud)},"roles":${JSON.stringify(tok.roles)},"iat":${r(tok.iat)},"nbf":${r(tok.nbf)},"exp":${r(tok.exp)}}`;
    return { header, payload };
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const sw = (k, label) => `<button data-a="${k}" data-v="${k}">${label}</button>`;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>🧑 Visitors in the city</h4>
      <div class="btns"><button data-a="visitor-">−</button><span class="count" data-v="crowd"></span><button data-a="visitor+">+</button>
        <button data-a="forge">🦹 Send a forger</button></div>
      <h4>🔍 The newest passport, decoded (no key needed)</h4>
      <div class="btns"><button data-a="decode">🔍 Decode a passport</button></div>
      <div class="note" data-v="decoded" style="font-family:Consolas,monospace;white-space:pre-wrap;word-break:break-all"></div>
      ${mid ? `<h4>⏳ Passports (access tokens) · ✉️ refresh tokens</h4>
      <div class="btns">${sw('life', '')}</div>
      <h4>🧩 Sign-in: authorization code flow</h4>
      <div class="btns">${sw('pkce', '')}<button data-a="intercept">🕵️ Send a code snatcher</button></div>
      <h4>🤖 Service courier · 🪪 ID token</h4>
      <div class="btns">${sw('courier', '')}<button data-a="idtoken">🪪 Send an ID token to a door</button></div>` : ''}
      ${adv ? `<h4>🔁 Orders → Billing · 🎯 audience · 🔑 keys</h4>
      <div class="btns">${sw('exchange', '')}${sw('aud', '')}<button data-a="rotate">🔑 Rotate the signing key</button></div>
      <h4>🦹 Stolen passports · ⛔ revocation</h4>
      <div class="btns"><button data-a="steal">🦹 A thief copies a passport</button><button data-a="revoke">⛔ Revoke at the office</button>${sw('introspect', '')}</div>
      <h4>⏰ Clock skew at the Orders door</h4>
      <div class="btns">${sw('skew', '')}${sw('leeway', '')}</div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Door</th><th>✅ in</th><th>⛔ 401</th><th>✋ 403</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    const need = (lvl) => {
      if ((lvl === 'mid' && this.mid) || (lvl === 'adv' && this.adv)) return true;
      this.ctx.toast(`That part of the city opens at the ${lvl === 'mid' ? 'Intermediate' : 'Advanced'} level.`);
      return false;
    };
    switch (a) {
      case 'visitor+': if (this.crowd < PEOPLE.length) this.crowd++; this.spawnT = 0; break;
      case 'visitor-': if (this.crowd > 1) this.crowd--; break;
      case 'forge': this.forge(); break;
      case 'decode': {
        this.stats.decoded++;
        this.decodeOn = true;
        if (!this.latest) { this.ctx.toast('No passport issued yet: wait a moment for the first visitor.'); break; }
        this.ctx.toast(`🔍 ${this.latest.sub}'s passport, decoded with base64url only: anyone holding a JWT can read it. Only the signature needs the key.`);
        break;
      }
      case 'life':
        if (!need('mid')) break;
        this.life = this.life === 'short' ? 'long' : 'short';
        this.ctx.toast(this.life === 'short'
          ? `⏳ Short passports (${LIFE.short} s): more refreshing, but a stolen one dies soon.`
          : `⏳ Long passports (${LIFE.long} s): fewer refreshes, but a stolen one works much longer.`);
        break;
      case 'pkce':
        if (!need('mid')) break;
        this.pkce = !this.pkce;
        this.ctx.toast(this.pkce ? '🧩 PKCE on: each app sends a code_challenge and must show the matching code_verifier.' : '⚠️ PKCE off: whoever holds the code can trade it for tokens.', this.pkce ? 'good' : 'warn');
        break;
      case 'intercept':
        if (!need('mid')) break;
        if (this.snatcher) { this.ctx.toast('The code snatcher is already waiting for the next sign-in.'); break; }
        this.snatcher = this.spawn('snatcher', SNATCH_HOME[0], SNATCH_HOME[1], { name: 'snatcher', color: 0x6d4c41, look: { hat: 0x3e2723 } });
        this.snatcher.state = '👂 waiting for a redirect';
        this.hold(this.snatcher);
        this.ctx.toast('🕵️ A malicious app on a visitor\'s phone listens for the redirect that carries the next authorization code…');
        break;
      case 'courier':
        if (!need('mid')) break;
        if (this.courier) { this.remove(this.courier); this.ctx.toast('🤖 Courier stopped.'); break; }
        this.courier = this.spawn('courier', YARD[0], YARD[1], { name: 'report-job' });
        this.courierLoop(this.courier);
        break;
      case 'idtoken':
        if (!need('mid')) break;
        this.idNext = true;
        this.ctx.toast('🪪 The next visitor\'s app will send its ID token to a door by mistake…');
        break;
      case 'exchange':
        if (!need('adv')) break;
        this.exchange = !this.exchange;
        this.ctx.toast(this.exchange ? '🔁 Token exchange on: Orders swaps the passport for one addressed to Billing.' : '📨 Token exchange off: Orders forwards the user\'s own passport to Billing.');
        break;
      case 'aud':
        if (!need('adv')) break;
        this.audCheck = !this.audCheck;
        this.ctx.toast(this.audCheck ? '🎯 Audience check on: each guard refuses passports that do not name its door.' : '⚠️ Audience check off: guards ignore aud. Watch Billing with token exchange off.', this.audCheck ? 'good' : 'warn');
        break;
      case 'rotate':
        if (!need('adv')) break;
        this.keys.unshift(`k${++this.keyN}`);
        if (this.keys.length > 2) {
          const gone = this.keys.pop();
          this.ctx.toast(`🔑 Key ${gone} removed from the board: any passport still sealed with it is now refused.`, 'warn');
        }
        this.refreshBoard();
        this.ctx.toast(`🔑 The office now seals with kid ${this.keys[0]} and keeps ${this.keys[1]} on the board until its passports expire. Guards still have the old board…`);
        break;
      case 'steal': if (need('adv')) this.steal(); break;
      case 'revoke': if (need('adv')) this.revoke(); break;
      case 'introspect':
        if (!need('adv')) break;
        this.introspect = !this.introspect;
        this.ctx.toast(this.introspect ? '📞 Introspection on: every guard asks the office "is this token active?" on each call (a call per request).' : '📞 Introspection off: guards trust the seal and exp alone.');
        break;
      case 'skew':
        if (!need('adv')) break;
        this.skewOn = !this.skewOn;
        this.doors.orders.skew = this.skewOn ? -SKEW : 0;
        this.ctx.toast(this.skewOn ? `⏰ The Orders guard's clock is now ${SKEW} s slow.` : '⏰ The Orders guard\'s clock is right again.');
        break;
      case 'leeway':
        if (!need('adv')) break;
        this.leeway = this.leeway ? 0 : SKEW;
        this.ctx.toast(this.leeway ? `🤏 Leeway ${SKEW} s: guards allow ${SKEW} s either way on nbf and exp.` : '🤏 No leeway: times are checked to the second.');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshPanel();
  }

  refreshPanel() {
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (k, on, label) => set(k, (n) => { n.textContent = label; n.className = on ? 'on' : ''; });
    set('crowd', (n) => { n.textContent = this.crowd; });
    toggle('life', this.life === 'short', this.life === 'short' ? `⏳ Short: ${LIFE.short} s` : `⏳ Long: ${LIFE.long} s`);
    toggle('pkce', this.pkce, this.pkce ? '🧩 PKCE: ON' : '🧩 PKCE: off');
    toggle('courier', !!this.courier, this.courier ? '🤖 Courier: running' : '🤖 Courier: stopped');
    toggle('exchange', this.exchange, this.exchange ? '🔁 Exchange: ON' : '🔁 Exchange: off (forward)');
    toggle('aud', this.audCheck, this.audCheck ? '🎯 Check aud: ON' : '🎯 Check aud: off');
    toggle('introspect', this.introspect, this.introspect ? '📞 Introspection: ON' : '📞 Introspection: off');
    toggle('skew', this.skewOn, this.skewOn ? `⏰ Clock: ${SKEW} s slow` : '⏰ Clock: in step');
    toggle('leeway', !!this.leeway, this.leeway ? `🤏 Leeway: ${this.leeway} s` : '🤏 Leeway: 0');
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    set('decoded', (n) => {
      if (!this.decodeOn || !this.latest) { n.textContent = 'Press "Decode a passport" to read the newest one.'; return; }
      const { header, payload } = this.decodeText(this.latest);
      const left = Math.ceil(this.latest.exp - this.time);
      n.textContent = `header  ${header}\npayload ${payload}\nsignature  (needs the office's public key)\n${left > 0 ? `⏳ ${left} s left` : '⌛ expired'} · lab time now ${Math.round(this.time)}`;
    });
    set('table', (n) => {
      n.innerHTML = Object.values(this.doors).filter((d) => d.id !== 'billing' || this.adv).map((d) =>
        `<tr><td><span class="swatch" style="background:${hex(d.color)}"></span>${d.name}</td><td>${d.n.ok}</td><td>${d.n.u}</td><td>${d.n.f}</td></tr>`).join('');
    });
    set('totals', (n) => {
      const s = this.stats;
      n.innerHTML = `Passports issued <b>${s.issued}</b>` + (this.mid ? ` · refreshed <b>${s.refreshed}</b>` : '') + ` · signed in again <b>${s.resignIn}</b>` +
        ` · forgers caught <b>${s.forgerCaught}</b>` + (this.adv ? ` · exchanged <b>${s.exchanged}</b> · keys ${this.keys.join(', ')}` : '') +
        '<br>401 = no valid passport · 403 = valid, but not allowed';
    });
  }
}
