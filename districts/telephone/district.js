// The REST vs gRPC district: a telephone exchange with two lanes between the same two buildings, the client's house on
// the left and the order office (the server) on the right. The postal road in front carries REST: readable JSON letters,
// one per cart (an HTTP/1.1 connection) per trip. The phone wire behind carries gRPC: compact protobuf calls, many at once
// on one HTTP/2 connection; the switchboard lights one lamp per open stream. The look lives in models.js, the words in
// content.js.
//
// Three levels show more of the exchange and the Control Room:
//   basic         both lanes, calls per second, a burst, one-off requests (methods, status codes, no token, wrong role)
//   intermediate  + the contract boards (OpenAPI, .proto), contract v2 / a reused field number, connections, an ETag
//                 race, paging through the orders
//   advanced      + the four kinds of call, a slow server with deadlines, an overloaded server, metadata, a browser
//                 kiosk and the gatehouse (a gRPC-Web / JSON gateway)
//
// What is simplified (and said so on the cards where it matters):
//   - the same question is asked on both lanes at once, and each lane has its own copy of the orders, so they stay
//     comparable (POST on the postal lane does not create an order for the phone lane)
//   - time runs far slower than a real network: a trip takes 0.9 s plus one second per 900 bytes, so size shows up as
//     time; both lanes travel at the same speed. Real calls take milliseconds
//   - the postal lane is REST over HTTP/1.1 (one request per connection at a time, no pipelining); REST over HTTP/2
//     would multiplex too. The phone lane is one HTTP/2 connection with no limit on concurrent streams
//   - body bytes are computed exactly (JSON text, protobuf encoding); header bytes are typical estimates: HTTP/1.1 text
//     headers, HTTP/2 frame headers (9 bytes each), HPACK making repeated gRPC headers small after the first call, and
//     the same bearer token (180 bytes) on both lanes
//   - the office answers at most 5 requests a second per lane (a fixed one-second window); more get 429 /
//     RESOURCE_EXHAUSTED. "Overloaded" makes it answer 503 / UNAVAILABLE at once
//   - the deadline (4 s) applies to unary phone calls only; the long-lived stream has none. REST letters have no
//     deadline: their client simply waits (a real client would set its own timeout)
//   - the server decides each answer when it finishes the work, so a call cancelled by its deadline changes nothing
import * as THREE from 'three';
import { content } from './content.js';
import { diagrams } from './diagrams.js';
import {
  makeEnvelope, makeBead, buildGround, buildHouse, buildOffice, buildPole, POLE_TOP, buildSwitchboard, buildBoard,
  buildKiosk, buildGatehouse,
} from './models.js';

// ---- layout (district coordinates: x right, z towards the entrance) ----
const CLIENT = [-21, -3], SERVER = [21, -3];
const POST_Z = 3, PHONE_Z = -8;
const X0 = -16, X1 = 16;                           // the lanes' client and server ends
const TRACK_Z = (k) => POST_Z - 1.5 + k * 0.6;     // the cart lane of connection k
const MAX_CONN = 6;
const POLES = [-16, -8, 0, 8, 16], SAG = 0.6;
const PILE = [-16.4, 0.6];                         // waiting letters stack on the mailbox
const SWITCH = [0, -19];
const OPENAPI = [0, 6.6], PROTO = [4, -12.6];
const KIOSK = [-21, 8], GATE = [-12, PHONE_Z];

// ---- timing (seconds of simulated time) ----
const TRAVEL = 0.9, BW = 900;                      // a trip: 0.9 s plus 1 s per 900 bytes
const PROC = 0.35, PROC_SLOW = 5, PROC_QUICK = 0.05;
const DEADLINE = 4;
const LIMIT = 5;                                   // requests a second the office answers, per lane
const RATES = [0.5, 1, 2, 3];
const STREAM_EVERY = 1.4, POLL_EVERY = 3;

// ---- bytes (estimates for headers; bodies are computed) ----
const REST_REQ_HEAD = 140, REST_BODY_HEAD = 60, REST_RESP_HEAD = 160, TOKEN = 180, IF_MATCH = 18;
const GRPC_HEAD_FIRST = 160, GRPC_HEAD = 40, GRPC_REQ_FRAMES = 9 + 9 + 5, GRPC_RESP_HEAD = 9 + 20, GRPC_TRAILERS = 9 + 20;

const GREEN = 0x2fb36d, AMBER = 0xffb300, RED = 0xe5484d, GREY = 0xb8c2d0, BLUE = 0x3d9bff;
const STREAM_COLORS = [0x14a697, 0x8e5cf7, 0xff4f8b, 0xff9f1c, 0x2f7de1, 0x43a047];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const REASON = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  409: 'Conflict', 412: 'Precondition Failed', 429: 'Too Many Requests', 503: 'Service Unavailable' };
const GRPC_OF = { 200: 'OK', 201: 'OK', 204: 'OK', 400: 'INVALID_ARGUMENT', 401: 'UNAUTHENTICATED', 403: 'PERMISSION_DENIED', 404: 'NOT_FOUND',
  409: 'ALREADY_EXISTS', 412: 'FAILED_PRECONDITION', 429: 'RESOURCE_EXHAUSTED', 503: 'UNAVAILABLE' };
const STATUS = { PAID: 1, SHIPPED: 2 };

// ---- exact body sizes: JSON text and protobuf encoding ----
const utf8 = (s) => new TextEncoder().encode(s).length;
const vlen = (n) => { if (n < 0) return 10; let l = 1; while (n >= 128) { n = Math.floor(n / 128); l++; } return l; };
/** Bytes of a protobuf message from [field number, value] pairs; proto3 leaves out zero and empty values. */
function pbLen(fields) {
  let n = 0;
  for (const [num, v] of fields) {
    if (v === 0 || v === '' || v == null) continue;
    if (typeof v === 'string') n += vlen(num << 3) + vlen(utf8(v)) + utf8(v);
    else if (typeof v === 'object') n += vlen(num << 3) + vlen(v.len) + v.len;       // an embedded message
    else n += vlen(num << 3) + vlen(v);
  }
  return n;
}
const jsonLen = (o) => (o == null ? 0 : utf8(JSON.stringify(o)));

export default {
  content,
  diagrams,
  build: (ctx) => new TelephoneDistrict(ctx),
  // Rambo's classroom at the front of the plot (engine/classroom.js), the same room as Kafka's: the board is on the
  // back wall, and the lab door beside it opens onto the postal road
  classroom: {
    room: { x0: -11, x1: 11, back: 12.6, front: 25.6, door: 0, lab: -8 },
    posters: ['✉️ REST: resources + methods\n(GET is safe, PUT is idempotent)', '📞 gRPC: a .proto contract\n(never reuse a field number)', '⏱️ Always set a deadline\n(gRPC waits forever by default)'],
    labLook: [0, 2, -3],
    // the Try-it actions a practical runs by itself (they only add a call; the switches are left to you)
    autoTry: ['burst', 'get', 'post', 'missing', 'notoken', 'bad', 'race', 'pages', 'meta', 'browser'],
  },
};

class TelephoneDistrict {
  constructor(ctx) {
    this.ctx = ctx;
    this.g = ctx.group;
    this.h = ctx.helpers;
    this.G = ctx.groundY;
    this.time = 0;
    this.clock = 0;
    this.level = 'basic';
    this.movers = [];
    this.dying = [];
    this.timers = [];

    // everything that never moves or hides goes into this group, merged at the end into a few meshes;
    // invisible proxy boxes stand in for merged buildings when you point at them
    this.static = new THREE.Group();
    this.g.add(this.static);
    this.buildSite();
    this.buildBuildings();
    this.buildPhoneLine();
    this.buildContracts();
    this.buildBrowser();
    this.h.bake(this.static);
    this.setLevel('basic');
  }

  /** An invisible box to point at, standing in for a merged building. */
  pick(parent, card, w, h, d, x, y, z) {
    const p = this.h.proxy(w, h, d, x, y, z);
    parent.add(p);
    this.ctx.addInteractable(p, card);
  }

  label(text, x, y, z, card, opt = {}) {
    const l = this.ctx.makeLabel(text, { scale: 0.0075, far: 30, ...opt });
    l.position.set(x, y, z);
    (opt.parent ?? this.g).add(l);
    if (card) this.ctx.addInteractable(l, card);
    return l;
  }

  // =====================================================================
  // building the scene
  // =====================================================================
  buildSite() {
    const { h, ctx, G } = this;
    this.static.add(buildGround(G, { postZ: POST_Z, phoneZ: PHONE_Z, x0: X0, x1: X1, tracks: [0, 1, 2, 3, 4, 5].map(TRACK_Z) }));
    const fence = h.makeFence(60, 50);
    fence.position.y = G;
    this.static.add(fence);
    // (the front is Rambo's classroom: see `classroom` above)
    let seed = 90;
    for (const [x, z] of [[-27, -22], [27, -22], [-27, 4], [27, 9]]) {
      const t = h.makeTree(x, z, 1 + (seed % 3) * 0.1, seed++);
      t.position.y = G;
      this.static.add(t);
      ctx.addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
    }
    this.pick(this.static, 'methods', 32, 1.2, 4.4, 0, G + 0.6, POST_Z);
    this.roadLabel = this.label('', 0, G + 2.6, POST_Z + 2.6, 'methods', { scale: 0.0055, far: 26 });
    this.connLabels = [0, 1, 2, 3, 4, 5].map((k) => this.label(`conn ${k + 1}`, X0 + 1.2, G + 0.45, TRACK_Z(k), 'http2', { scale: 0.004, far: 14 }));
  }

  buildBuildings() {
    const { ctx, G } = this;
    const house = buildHouse(G, { mailboxZ: 3.6 });
    house.position.set(CLIENT[0], 0, CLIENT[1]);
    this.static.add(house);
    this.pick(this.static, 'stubs', 8, 6, 8, CLIENT[0], G + 3, CLIENT[1]);
    ctx.addCollider(CLIENT[0] - 4, CLIENT[1] - 4, CLIENT[0] + 4, CLIENT[1] + 4);
    ctx.addCollider(PILE[0] - 0.4, PILE[1] - 0.4, PILE[0] + 0.4, PILE[1] + 0.4);
    this.label('🏠 Client app\n(📱 gRPC stub · ✉️ HTTP client)', CLIENT[0], G + 7.6, CLIENT[1], 'stubs', { scale: 0.007 });
    const office = buildOffice(G);
    office.position.set(SERVER[0], 0, SERVER[1]);
    this.static.add(office);
    this.pick(this.static, 'resource', 8.4, 6, 8.4, SERVER[0], G + 3, SERVER[1]);
    ctx.addCollider(SERVER[0] - 4.5, SERVER[1] - 4.5, SERVER[0] + 4.5, SERVER[1] + 4.5);
    this.officeLabel = this.label('', SERVER[0], G + 7.4, SERVER[1], 'resource', { scale: 0.007 });
  }

  buildPhoneLine() {
    const { ctx, G, h } = this;
    for (const x of POLES) {
      const p = buildPole(G);
      p.position.set(x, 0, PHONE_Z);
      this.static.add(p);
      ctx.addCollider(x - 0.25, PHONE_Z - 0.25, x + 0.25, PHONE_Z + 0.25);
    }
    // the wire: one cable, one HTTP/2 connection; it glows brighter the more streams it carries
    this.wires = [];
    for (let i = 0; i < POLES.length - 1; i++) {
      const c = h.makeCable(0x24324a, 0.045, 0.3);
      c.setEnds(new THREE.Vector3(POLES[i], G + POLE_TOP, PHONE_Z), new THREE.Vector3(POLES[i + 1], G + POLE_TOP, PHONE_Z), -2 * SAG);
      this.g.add(c);
      ctx.addInteractable(c, 'http2');
      this.wires.push(c);
    }
    this.label('📞 gRPC · one HTTP/2 connection', 0, G + 6.4, PHONE_Z, 'http2', { scale: 0.0065 });
    const sb = buildSwitchboard(G, 12);
    sb.group.position.set(SWITCH[0], 0, SWITCH[1]);
    this.static.add(sb.group);
    this.lamps = sb.lamps;
    this.pick(this.static, 'http2', 10, 4.4, 2, SWITCH[0], G + 2.2, SWITCH[1]);
    ctx.addCollider(SWITCH[0] - 5.5, SWITCH[1] - 1.3, SWITCH[0] + 5.5, SWITCH[1] + 1.3);
    this.switchLabel = this.label('', SWITCH[0], G + 5.2, SWITCH[1], 'http2', { scale: 0.0065 });
  }

  /** The two contract boards, shown from Intermediate: OpenAPI by the road, the .proto behind the wire. */
  buildContracts() {
    const { ctx, G } = this;
    this.contracts = new THREE.Group();
    this.g.add(this.contracts);
    this.contractColliders = [];
    const board = (texts, [x, z], color, bg, card, H = 2.7) => {
      const planes = texts.map((t) => ctx.makeTextPlane(t, { height: H, fontSize: 40, bg, fg: '#24324a', pad: 26, radius: 10 }));
      const w = Math.max(...planes.map((p) => p.userData.width));
      const b = buildBoard(G, w, H, color);
      b.position.set(x, 0, z);
      this.contracts.add(b);
      planes.forEach((p, i) => { p.position.set(x, G + 1.0 + H / 2, z + 0.1); p.visible = i === 0; this.contracts.add(p); ctx.addInteractable(p, card); });
      this.pick(this.contracts, card, w + 0.4, H + 0.5, 0.4, x, G + 1.0 + H / 2, z);
      this.contractColliders.push(ctx.addCollider(x - w / 2 - 0.3, z - 0.3, x + w / 2 + 0.3, z + 0.3));
      return planes;
    };
    const order = (item) => `Order: order_id, customer, ${item}, quantity, status`;
    this.openapiPlanes = board([
      `📘 openapi.yaml  ·  the REST contract\nGET  /orders/{order_id}  →  200 Order · 404\nPOST /orders  →  201 Order · 400 (quantity ≥ 1)\n${order('item')}`,
      `📘 openapi.yaml  ·  v2\nGET  /orders/{order_id}  →  200 Order · 404\nPOST /orders  →  201 Order · 400 (quantity ≥ 1)\n${order('product ⚠️ (renamed from item)')}`,
    ], OPENAPI, 0x2f7de1, '#f3f8ff', 'openapi', 1.8);
    const msg = (f3, f6) => `message Order {\n  int64 order_id = 1;   string customer = 2;\n  ${f3}   int32 quantity = 4;\n  OrderStatus status = 5;${f6}\n}`;
    this.protoPlanes = board([
      `📜 orders.proto  ·  the gRPC contract\nrpc GetOrder(GetOrderRequest) returns (Order);\n${msg('string item = 3;', '')}`,
      `📜 orders.proto  ·  v2 (compatible)\nrpc GetOrder(GetOrderRequest) returns (Order);\n${msg('string item = 3;', '   string note = 6;  // new')}`,
      `📜 orders.proto  ·  ✖ number 3 reused\nrpc GetOrder(GetOrderRequest) returns (Order);\n${msg('string gift_message = 3; // ✖', '')}`,
    ], PROTO, 0x14a697, '#f2fbf9', 'proto');
  }

  /** The browser kiosk and the gatehouse (a gRPC-Web / JSON gateway), shown at Advanced. */
  buildBrowser() {
    const { ctx, G } = this;
    this.advGroup = new THREE.Group();
    this.g.add(this.advGroup);
    const kiosk = buildKiosk(G);
    kiosk.position.set(KIOSK[0], 0, KIOSK[1]);
    kiosk.rotation.y = Math.PI / 2;
    this.advGroup.add(kiosk);
    this.pick(this.advGroup, 'browser', 2.6, 3.4, 3.2, KIOSK[0], G + 1.7, KIOSK[1]);
    this.label('🌐 Browser (a web page)', KIOSK[0], G + 4.2, KIOSK[1], 'browser', { parent: this.advGroup });
    const gate = buildGatehouse(G);
    gate.group.position.set(GATE[0], 0, GATE[1]);
    this.advGroup.add(gate.group);
    this.gate = gate;
    this.pick(this.advGroup, 'browser', 3, 3.4, 3, GATE[0], G + 1.7, GATE[1]);
    this.gateLabel = this.label('', GATE[0], G + 3.1, GATE[1] + 2.2, 'browser', { parent: this.advGroup, scale: 0.0068 });
    this.advColliders = [
      ctx.addCollider(KIOSK[0] - 1.3, KIOSK[1] - 1.7, KIOSK[0] + 1.3, KIOSK[1] + 1.7),
      ctx.addCollider(GATE[0] - 1.5, GATE[1] - 1.5, GATE[0] + 1.5, GATE[1] + 1.5),
    ];
  }

  // =====================================================================
  // levels
  // =====================================================================
  /** Switches the exchange to a level and starts the simulation afresh. */
  setLevel(level) {
    this.level = level;
    this.contracts.visible = this.mid;
    for (const c of this.contractColliders) c.off = !this.mid;
    this.advGroup.visible = this.adv;
    for (const c of this.advColliders) c.off = !this.adv;
    this.reset();
  }

  get mid() { return this.level !== 'basic'; }
  get adv() { return this.level === 'advanced'; }

  /** Clears every lane and puts every setting back to its starting value for the level. */
  reset() {
    for (const m of this.movers) this.dispose(m.mesh);
    for (const d of this.dying) this.dispose(d.mesh);
    for (const c of this.queue ?? []) this.dispose(c.mesh);
    for (const m of this.parked ?? []) this.dispose(m);
    this.parked = new Set();
    this.movers = []; this.dying = []; this.timers = []; this.queue = [];
    this.grpcLive = new Set();
    this.conns = new Array(MAX_CONN).fill(null);
    this.speed = 1;
    this.rateI = 0;
    this.trafficT = 0;
    this.burstLeft = 0; this.burstT = 0;
    this.connCount = 3;
    this.contract = 'v1';
    this.slow = false; this.deadlineOn = false; this.down = false; this.gatewayOn = false;
    this.stream = null; this.pollT = 0; this.changes = 0; this.lastPoll = 0;
    this.grpcWarm = false;
    this.metaNext = false; this.reqId = 16;
    this.arrivals = { rest: [], grpc: [] };
    this.types = new Set();
    this.methods = new Set();
    this.warned = new Set();
    this.last = { rest: '—', grpc: '—' };
    this.nextCall = 0;
    this.orders = { rest: this.freshOrders(), grpc: this.freshOrders() };
    this.nextId = { rest: 48, grpc: 48 };
    this.lat = { rest: [], grpc: [] };
    this.stats = {
      codes: {}, grpcCodes: {}, methodsUsed: 0, postCreated: 0, putRepeats: 0, restBroken: 0, grpcOkOnV2: 0, reuseBroken: 0,
      pagesDone: 0, maxStreams: 0, maxQueue: 0, callTypes: 0, streamUpdates: 0, polls: 0, deadlineExceeded: 0, serverCancelled: 0,
      browserBlocked: 0, browserViaGateway: 0, metadataSent: 0, restDone: 0, grpcDone: 0, restBytes: 0, grpcBytes: 0,
    };
    this.showContract();
    this.refreshScene();
  }

  freshOrders() {
    const m = new Map();
    const items = ['book', 'pen', 'lamp', 'mug'];
    for (let id = 40; id < 48; id++) m.set(id, { customer: `c-${id % 9}`, item: items[id % 4], quantity: 1 + (id % 3), status: id % 2 ? 'PAID' : 'SHIPPED', version: 7 });
    return m;
  }

  // =====================================================================
  // the simulation: requests, the office, answers
  // =====================================================================
  /** The body of an order as each lane writes it, under the current contract. */
  orderJson(id, o) {
    const j = { order_id: id, customer: o.customer };
    if (this.contract === 'v2') j.product = o.item; else j.item = o.item;
    return Object.assign(j, { quantity: o.quantity, status: o.status });
  }

  orderPb(id, o) {
    const f = [[1, id], [2, o.customer]];
    if (this.contract === 'reuse') f.push([3, 'happy birthday!']); else f.push([3, o.item]);
    f.push([4, o.quantity], [5, STATUS[o.status]]);
    if (this.contract === 'v2') f.push([6, 'gift wrap']);
    return pbLen(f);
  }

  /** What a kind of request is: method, path, request body, and the matching RPC. */
  describe(call) {
    const id = call.target;
    switch (call.kind) {
      case 'post': return { m: 'POST', path: '/orders', body: { item: 'book', quantity: 2 }, rpc: 'CreateOrder' };
      case 'bad': return { m: 'POST', path: '/orders', body: { item: 'book', quantity: -2 }, rpc: 'CreateOrder' };
      case 'dup': return { m: 'POST', path: '/orders', body: { order_id: 42, item: 'book', quantity: 1 }, rpc: 'CreateOrder' };
      case 'put': return { m: 'PUT', path: `/orders/${id}`, body: { item: 'book', quantity: 3 }, rpc: 'ReplaceOrder' };
      case 'race': return { m: 'PUT', path: `/orders/${id}`, body: { item: 'book', quantity: call.qty }, rpc: 'ReplaceOrder' };
      case 'del': case 'norole': return { m: 'DELETE', path: `/orders/${id}`, rpc: 'DeleteOrder' };
      case 'page': return { m: 'GET', path: `/orders?page_size=3${call.pageToken ? '&page_token=…' : ''}`, rpc: 'ListOrders' };
      case 'poll': return { m: 'GET', path: '/orders?changed_since=…', rpc: 'ListOrders' };
      default: return { m: 'GET', path: `/orders/${id}`, rpc: 'GetOrder' };
    }
  }

  newCall(lane, kind, opts = {}) {
    const ids = [...this.orders[lane].keys()];
    let target = opts.target ?? 42;
    if (kind === 'auto') target = Math.random() < 0.1 ? 999 : ids[Math.floor(Math.random() * ids.length)] ?? 42;
    if (kind === 'missing') target = 999;
    const call = { ...opts, id: ++this.nextCall, lane, kind, target, born: this.time, token: kind !== 'notoken' };
    call.d = this.describe(call);
    const body = call.d.body;
    if (lane === 'rest') {
      call.reqBytes = REST_REQ_HEAD + (call.token ? TOKEN : 0) + (body ? REST_BODY_HEAD + jsonLen(body) : 0) + (call.ifMatch ? IF_MATCH : 0);
    } else {
      const pb = body ? pbLen([[1, body.order_id ?? (call.d.m === 'PUT' ? call.target : 0)], [2, body.item], [3, body.quantity]]) : pbLen([[1, call.target]]);
      call.reqBytes = (this.grpcWarm ? GRPC_HEAD : GRPC_HEAD_FIRST) + (call.token ? TOKEN : 0) + (call.meta ? 30 : 0) + GRPC_REQ_FRAMES + pb;
      this.grpcWarm = true;
    }
    return call;
  }

  travel(bytes) { return TRAVEL + bytes / BW; }

  /** Sends a request both ways (the same question on each lane), or on one lane. */
  send(kind, opts = {}) {
    if (opts.lane !== 'grpc') this.sendRest(kind, opts);
    if (opts.lane !== 'rest') this.sendGrpc(kind, opts);
  }

  sendRest(kind, opts) {
    const call = this.newCall('rest', kind, opts);
    if (['GET', 'POST', 'PUT', 'DELETE'].includes(call.d.m) && kind !== 'auto' && kind !== 'poll' && kind !== 'page') {
      this.methods.add(call.d.m);
      this.stats.methodsUsed = this.methods.size;
    }
    call.mesh = makeEnvelope(GREY);
    call.mesh.scale.setScalar(0.8 + call.reqBytes / 900);
    call.tag = this.tagFor(call.mesh, `${call.d.m} ${call.d.path}`);
    this.g.add(call.mesh);
    this.ctx.addInteractable(call.mesh, 'json');
    this.queue.push(call);
    this.stats.maxQueue = Math.max(this.stats.maxQueue, this.queue.length - this.freeConns());
    this.pump();
  }

  freeConns() { let n = 0; for (let k = 0; k < this.connCount; k++) if (!this.conns[k]) n++; return n; }

  /** HTTP/1.1: a waiting letter leaves only when a connection (a cart lane) is free. */
  pump() {
    for (let k = 0; k < this.connCount && this.queue.length; k++) {
      if (this.conns[k]) continue;
      const call = this.queue.shift();
      this.conns[k] = call;
      call.conn = k;
      this.fly(call.mesh, this.roadPath(k, true), this.travel(call.reqBytes), () => this.arrive(call), call);
    }
  }

  sendGrpc(kind, opts) {
    const call = this.newCall('grpc', kind, opts);
    call.color = STREAM_COLORS[call.id % STREAM_COLORS.length];
    call.mesh = makeBead(call.color);
    call.mesh.scale.setScalar(0.7 + call.reqBytes / 700);
    call.tag = this.tagFor(call.mesh, call.meta ? `${call.d.rpc}\n🏷️ authorization · x-request-id: r-${call.meta}` : call.d.rpc);
    this.g.add(call.mesh);
    this.ctx.addInteractable(call.mesh, 'grpcstatus');
    if (this.deadlineOn) call.deadline = this.time + DEADLINE;
    this.grpcLive.add(call);
    this.stats.maxStreams = Math.max(this.stats.maxStreams, this.grpcLive.size);
    this.fly(call.mesh, this.wirePath(call.x0 ?? X0, X1, -0.22), this.travel(call.reqBytes), () => this.arrive(call), call);
  }

  /** A request reaches the office: rate limit and overload are decided now, the answer when the work is done. */
  arrive(call) {
    const hist = this.arrivals[call.lane];
    hist.push(this.time);
    while (hist.length && hist[0] < this.time - 1) hist.shift();
    call.limited = hist.length > LIMIT;
    call.down = this.down;
    call.atServer = true;
    call.mesh.visible = false;
    const work = call.limited || call.down || !call.token ? PROC_QUICK : (this.slow ? PROC_SLOW : PROC);
    this.after(work, () => this.reply(call), call);
  }

  /** The office does the work and decides the answer: a status code and a body. */
  serve(call) {
    const store = this.orders[call.lane], id = call.target, o = store.get(id), kind = call.kind;
    if (call.limited) return { code: 429 };
    if (call.down) return { code: 503 };
    if (!call.token) return { code: 401 };
    const ok = (code, oid) => ({ code, order: oid != null ? [oid, store.get(oid)] : null });
    switch (kind) {
      case 'post': { const n = this.nextId[call.lane]++; store.set(n, { customer: 'c-7', item: 'book', quantity: 2, status: 'PAID', version: 1 }); if (call.lane === 'rest') this.stats.postCreated++; return ok(201, n); }
      case 'bad': return { code: 400 };
      case 'norole': return { code: 403 };
      case 'dup':
        if (o) return { code: 409 };
        store.set(42, { customer: 'c-7', item: 'book', quantity: 1, status: 'PAID', version: 1 });
        return ok(201, 42);
      case 'put': case 'race': {
        const qty = call.d.body.quantity;
        if (!o) { store.set(id, { customer: 'c-7', item: 'book', quantity: qty, status: 'PAID', version: 1 }); return ok(201, id); }
        if (call.ifMatch != null && call.ifMatch !== o.version) return { code: 412 };
        if (o.item === 'book' && o.quantity === qty) { if (call.lane === 'rest') this.stats.putRepeats++; } else { o.item = 'book'; o.quantity = qty; o.version++; }
        return ok(200, id);
      }
      case 'del':
        if (!o) return { code: 404 };
        store.delete(id);
        return { code: 204 };
      case 'page': {
        const ids = [...store.keys()].sort((a, b) => a - b), from = call.pageToken ?? 0;
        return { code: 200, page: ids.slice(from, from + 3).map((i) => [i, store.get(i)]), next: from + 3 < ids.length ? from + 3 : null };
      }
      case 'poll': { const n = this.changes - this.lastPoll; this.lastPoll = this.changes; return { code: 200, changes: n }; }
      default: return o ? ok(200, id) : { code: 404 };
    }
  }

  /** The answer goes back: its size, its stamp and what the client makes of it. */
  reply(call) {
    if (call.cancelled) return;
    const res = this.serve(call);
    call.res = res;
    call.atServer = false;
    const rest = call.lane === 'rest';
    let body = 0;
    if (res.order) body = rest ? jsonLen(this.orderJson(...res.order)) : this.orderPb(...res.order);
    if (res.page) {
      body = rest
        ? jsonLen({ orders: res.page.map((p) => this.orderJson(...p)), next_page_token: res.next != null ? 'b3JkZXItNDM=' : undefined })
        : pbLen([...res.page.map((p) => [1, { len: this.orderPb(...p) }]), [2, res.next != null ? 'b3JkZXItNDM=' : '']]);
    }
    if (res.changes != null) body = rest ? jsonLen({ changes: new Array(res.changes).fill({ order_id: 42, status: 'SHIPPED' }) }) : 0;
    const error = res.code >= 400;
    if (rest) {
      // errors come back as a small problem+json body (RFC 9457); 204 has no body at all
      if (error) body = jsonLen({ title: REASON[res.code], status: res.code });
      call.respBytes = REST_RESP_HEAD + body;
    } else {
      call.respBytes = error ? GRPC_RESP_HEAD + GRPC_TRAILERS + 24 : GRPC_RESP_HEAD + 9 + 5 + body + GRPC_TRAILERS;
    }
    const color = res.code >= 500 ? RED : error ? AMBER : GREEN;
    let text = rest ? `${res.code} ${REASON[res.code]}` : GRPC_OF[res.code];
    if (res.page) text += res.next != null ? ' · next_page_token' : ' · last page';
    if (res.changes != null) text += res.changes ? ` · ${res.changes} change${res.changes > 1 ? 's' : ''}` : ' · no changes';
    if (call.meta && !rest) text += `\n🏷️ x-request-id: r-${call.meta}`;
    // what the old (v1) client makes of the answer under a new contract
    if (res.order && !rest && this.contract === 'v2') { this.stats.grpcOkOnV2++; text += ' · skipped #6 ✓'; }
    if (res.order && !rest && this.contract === 'reuse') {
      this.stats.reuseBroken++;
      text += '\n✖ item = "happy birthday!"';
      this.once('reuse', '✖ Field 3 was reused for gift_message (also a string). The old client reads it as the item: "happy birthday!". Never reuse a number: mark it reserved.', 'bad');
    }
    if (res.order && rest && this.contract === 'v2') {
      this.stats.restBroken++;
      text += '\n⚠️ "item" missing!';
      this.once('v2rest', '⚠️ The JSON field "item" is now "product": the old REST client finds no "item". In JSON the name is the key, so a rename breaks readers.', 'bad');
    }
    call.mesh.visible = true;
    if (rest) call.mesh.setStamp(color); else call.mesh.setColor(error ? color : call.color);
    call.tag.setText(text);
    call.mesh.scale.setScalar((rest ? 0.8 : 0.7) + call.respBytes / (rest ? 900 : 700));
    const path = rest ? this.roadPath(call.conn, false) : this.wirePath(X1, call.x0 ?? X0, 0.22);
    this.fly(call.mesh, path, this.travel(call.respBytes), () => this.done(call), call);
  }

  /** The answer is home: count it, free the connection, follow page tokens. */
  done(call) {
    const s = this.stats, rest = call.lane === 'rest', code = call.res.code;
    const lat = this.time - call.born;
    const lats = this.lat[call.lane];
    lats.push(lat);
    if (lats.length > 12) lats.shift();
    if (rest) {
      s.codes[code] = (s.codes[code] ?? 0) + 1;
      this.conns[call.conn] = null;
      s.restDone++;
      s.restBytes += call.reqBytes + call.respBytes;
      this.last.rest = `${code} ${REASON[code]}`;
    } else {
      this.grpcLive.delete(call);
      const g = GRPC_OF[code];
      s.grpcCodes[g] = (s.grpcCodes[g] ?? 0) + 1;
      s.grpcDone++;
      s.grpcBytes += call.reqBytes + call.respBytes;
      this.last.grpc = g;
      if (!call.browser) this.addType('unary');
    }
    if (code === 412) this.once('412', '🔖 412 Precondition Failed: the order had changed since this clerk read it (its ETag no longer matched If-Match). Nothing was overwritten; read it again and retry.', 'warn');
    if (code === 429) this.once('429', '🚦 429 Too Many Requests / RESOURCE_EXHAUSTED: the office answers at most 5 requests a second per lane. Slow down, or retry after a pause. (Letters that wait for a cart arrive more slowly, so the phone lane hits the limit first.)', 'warn');
    if (call.kind === 'page') {
      if (call.res.next != null) this.send('page', { lane: call.lane, pageToken: call.res.next });
      else if (rest) { s.pagesDone++; this.ctx.toast('📑 The client followed every next_page_token: all orders listed, three per page.', 'good'); }
    }
    if (call.browser) this.browserBack(call);
    else this.kill(call.mesh);
    this.pump();
  }

  /** The deadline passed: the client hangs up, and the office stops working on the call. */
  cancel(call) {
    call.cancelled = true;
    this.movers = this.movers.filter((m) => m.call !== call);
    if (call.atServer) this.stats.serverCancelled++;
    this.grpcLive.delete(call);
    this.stats.deadlineExceeded++;
    this.stats.grpcCodes.DEADLINE_EXCEEDED = (this.stats.grpcCodes.DEADLINE_EXCEEDED ?? 0) + 1;
    this.last.grpc = 'DEADLINE_EXCEEDED';
    call.mesh.visible = true;
    call.mesh.setColor(RED);
    call.tag.setText(call.atServer ? 'DEADLINE_EXCEEDED\n(server: cancelled, work stopped)' : 'DEADLINE_EXCEEDED');
    this.once('deadline', `⏱️ DEADLINE_EXCEEDED: no answer within ${DEADLINE} s, so the client hung up. The office saw the call cancelled and stopped working on it.`, 'warn');
    this.kill(call.mesh);
    if (call.browser) { const b = call.browser; this.parked.delete(b.mesh); b.mesh.visible = true; b.mesh.setStamp(RED); b.tag.setText('gRPC-Web: DEADLINE_EXCEEDED'); this.kill(b.mesh); }
  }

  addType(t) {
    this.types.add(t);
    this.stats.callTypes = this.types.size;
  }

  // ---- streams: server streaming, client streaming, bidirectional ----
  toggleStream() {
    if (this.stream) {
      this.grpcLive.delete(this.stream);
      this.stream = null;
      this.ctx.toast('📡 The client cancelled the stream (CANCELLED). The postal lane stops polling.');
      return;
    }
    const s = { stream: true, open: false, t: 0, color: 0x8e5cf7 };
    this.stream = s;
    this.grpcLive.add(s);
    this.addType('server');
    this.pollT = 0;
    this.bead(s.color, 'WatchOrders (stream opens)', X0, X1, () => { if (this.stream === s) s.open = true; });
    this.ctx.toast('📡 WatchOrders: one call stays open and the office sends each change down it. The postal lane has to keep asking (polling).', 'good');
  }

  upload() {
    const s = { stream: true, color: 0xff9f1c };
    this.grpcLive.add(s);
    this.addType('client');
    for (let i = 0; i < 5; i++) {
      this.after(i * 0.3, () => this.bead(s.color, `Item ${i + 1}${i === 4 ? ' (end of stream)' : ''}`, X0, X1, i === 4 ? () => {
        this.after(PROC, () => this.bead(s.color, 'UploadSummary: 5 items · OK', X1, X0, () => this.grpcLive.delete(s)));
      } : null));
    }
    this.stats.maxStreams = Math.max(this.stats.maxStreams, this.grpcLive.size);
  }

  chat() {
    const s = { stream: true, color: 0x2f7de1, left: 4 };
    this.grpcLive.add(s);
    this.addType('bidi');
    for (let i = 0; i < 4; i++) {
      this.after(i * 0.5, () => this.bead(s.color, `ChatMessage ${i + 1}`, X0, X1, () => {
        this.after(0.3, () => this.bead(0xff4f8b, `reply ${i + 1}`, X1, X0, () => { if (--s.left === 0) this.grpcLive.delete(s); }));
      }));
    }
    this.stats.maxStreams = Math.max(this.stats.maxStreams, this.grpcLive.size);
  }

  /** A loose message on the wire (part of a stream), with a label. */
  bead(color, text, xa, xb, onArrive) {
    const mesh = makeBead(color);
    mesh.scale.setScalar(0.75);
    this.tagFor(mesh, text);
    this.g.add(mesh);
    this.fly(mesh, this.wirePath(xa, xb, xa < xb ? -0.22 : 0.22), this.travel(60), () => { this.kill(mesh); onArrive?.(); });
  }

  // ---- the browser and the gateway ----
  browserCall() {
    const mesh = makeEnvelope(BLUE);
    const tag = this.tagFor(mesh, this.gatewayOn ? 'gRPC-Web: GetOrder' : 'gRPC GetOrder (straight to the wire?)');
    this.g.add(mesh);
    const from = new THREE.Vector3(KIOSK[0] + 1.2, this.G + 2, KIOSK[1]);
    if (!this.gatewayOn) {
      const to = new THREE.Vector3(X0 + 0.5, this.G + POLE_TOP - 0.2, PHONE_Z + 0.4);
      this.fly(mesh, this.arcPath(from, to, 4), 2.2, () => {
        mesh.setStamp(RED);
        tag.setText('✖ a browser cannot make plain gRPC calls');
        this.stats.browserBlocked++;
        this.ctx.toast('🌐 Refused: browser code cannot control HTTP/2 frames or read gRPC trailers. It needs gRPC-Web through a proxy, or a JSON gateway.', 'bad');
        this.kill(mesh);
      });
      return;
    }
    const to = new THREE.Vector3(GATE[0], this.G + 1.6, GATE[1] + 1.8);
    this.fly(mesh, this.arcPath(from, to, 3), 2.2, () => {
      mesh.visible = false;
      this.parked.add(mesh);
      this.send('get', { lane: 'grpc', x0: GATE[0], browser: { mesh, tag, from, to } });
    });
  }

  browserBack(call) {
    const { mesh, tag, from, to } = call.browser;
    this.kill(call.mesh);
    this.parked.delete(mesh);
    mesh.visible = true;
    const ok = call.res.code < 400;
    mesh.setStamp(ok ? GREEN : AMBER);
    tag.setText(`gRPC-Web: ${GRPC_OF[call.res.code]} (HTTP 200)`);
    this.fly(mesh, this.arcPath(to, from, 3), 2.2, () => {
      if (ok) this.stats.browserViaGateway++;
      this.once('gateway', '🚪 The gateway turned the browser\'s gRPC-Web request into a real gRPC call and passed the answer back.', 'good');
      this.kill(mesh);
    });
  }

  // =====================================================================
  // movement: paths, movers, timers, fading out
  // =====================================================================
  /** Height of the wire at x (sagging between poles). */
  wireY(x) {
    const cx = Math.max(POLES[0], Math.min(POLES[POLES.length - 1] - 0.001, x));
    const i = Math.floor((cx - POLES[0]) / 8), u = (cx - POLES[i]) / 8;
    return this.G + POLE_TOP - SAG * 4 * u * (1 - u);
  }

  wirePath(xa, xb, dz) {
    const p = new THREE.Vector3();
    return (u) => { const x = xa + (xb - xa) * u; return p.set(x, this.wireY(x) + 0.12, PHONE_Z + dz); };
  }

  roadPath(k, out) {
    const p = new THREE.Vector3(), z = TRACK_Z(k);
    return (u) => p.set(out ? X0 + (X1 - X0) * u : X1 - (X1 - X0) * u, this.G + 1.0 + Math.abs(Math.sin(u * Math.PI * 7)) * 0.15, z);
  }

  arcPath(a, b, lift) {
    const p = new THREE.Vector3();
    return (u) => p.lerpVectors(a, b, u).setY(a.y + (b.y - a.y) * u + Math.sin(u * Math.PI) * lift);
  }

  fly(mesh, path, dur, onArrive, call = null) {
    mesh.position.copy(path(0));
    this.movers.push({ mesh, path, dur, t: 0, onArrive, call });
  }

  after(delay, fn, call = null) { this.timers.push({ at: this.time + delay, fn, call }); }

  tagFor(mesh, text) {
    const tag = this.ctx.makeLabel(text, { scale: 0.0045, fontSize: 40, pad: 10, near: 4, far: 18 });
    tag.position.y = 0.75;
    mesh.add(tag);
    mesh.userData.tag = tag;
    return tag;
  }

  /** Hop up and fade away (an answer read, a call hung up). */
  kill(mesh) { this.dying.push({ mesh, t: 0 }); }

  dispose(mesh) {
    this.g.remove(mesh);
    this.ctx.removeInteractable(mesh);
    mesh.userData.tag?.dispose();
  }

  once(key, msg, kind) {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    this.ctx.toast(msg, kind);
  }

  update(dtReal) {
    const dt = dtReal * this.speed;
    this.time += dt;
    this.clock += dtReal;
    if (dt > 0) {
      // traffic: the same GET asked both ways, every so often
      this.trafficT += dt;
      const every = 1 / RATES[this.rateI];
      while (this.trafficT >= every) { this.trafficT -= every; this.send('auto'); }
      if (this.burstLeft > 0) {
        this.burstT += dt;
        while (this.burstT >= 0.12 && this.burstLeft > 0) { this.burstT -= 0.12; this.burstLeft--; this.send('get'); }
      }
      // the open stream: each change on the server goes down it at once; the postal lane polls
      const st = this.stream;
      if (st) {
        if (st.open) {
          st.t += dt;
          if (st.t >= STREAM_EVERY) {
            st.t -= STREAM_EVERY;
            this.changes++;
            const id = 40 + (this.changes % 8);
            this.bead(st.color, `order ${id} → SHIPPED`, X1, X0, () => { if (this.stream === st) this.stats.streamUpdates++; });
          }
        }
        this.pollT += dt;
        if (this.pollT >= POLL_EVERY) { this.pollT -= POLL_EVERY; this.stats.polls++; this.sendRest('poll', {}); }
      }
      for (const t of this.timers.filter((x) => this.time >= x.at)) {
        this.timers.splice(this.timers.indexOf(t), 1);
        if (!t.call?.cancelled) t.fn();
      }
      for (const c of [...this.grpcLive]) if (c.deadline && !c.stream && this.time >= c.deadline) this.cancel(c);
      for (const m of [...this.movers]) {
        m.t += dt;
        const u = Math.min(1, m.t / m.dur);
        m.mesh.position.copy(m.path(u));
        if (u >= 1) {
          this.movers.splice(this.movers.indexOf(m), 1);
          m.onArrive?.();
        }
      }
      this.pump();
    }
    this.animate(dtReal);
  }

  animate(dtReal) {
    const t = this.clock;
    // waiting letters stack up on the mailbox
    this.queue.forEach((c, i) => { c.mesh.position.set(PILE[0], this.G + 1.95 + Math.min(i, 14) * 0.13, PILE[1]); c.mesh.rotation.y = i * 0.3; });
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.t += dtReal / 1.4;
      d.mesh.position.y += dtReal * 0.8;
      d.mesh.scale.multiplyScalar(Math.max(0.2, 1 - dtReal * 0.9));
      if (d.t >= 1) { this.dispose(d.mesh); this.dying.splice(i, 1); }
    }
    // the switchboard: one lamp per open stream on the connection
    const live = [...this.grpcLive];
    this.lamps.forEach((m, i) => {
      const c = live[i];
      const on = !!c;
      const col = on ? c.color : 0x3a3a44;
      m.color.setHex(col);
      m.emissive.setHex(on ? col : 0x000000);
      m.emissiveIntensity = on ? 1.4 + Math.sin(t * 6 + i) * 0.4 : 0;
    });
    const glow = 0.3 + Math.min(1, live.length / 6) * 1.6;
    for (const w of this.wires) { w.material.emissive.setHex(live.length ? 0x14a697 : 0x24324a); w.material.emissiveIntensity = glow; }
    if (this.adv) {
      const target = this.gatewayOn ? -Math.PI * 0.45 : 0;
      this.gate.arm.rotation.z += (target - this.gate.arm.rotation.z) * Math.min(1, dtReal * 4);
    }
  }

  // =====================================================================
  // keeping the visuals in step with the state
  // =====================================================================
  showContract() {
    this.openapiPlanes.forEach((p, i) => { p.visible = i === (this.contract === 'v2' ? 1 : 0); });
    this.protoPlanes.forEach((p, i) => { p.visible = i === { v1: 0, v2: 1, reuse: 2 }[this.contract]; });
  }

  refreshScene() {
    this.connLabels.forEach((l, k) => { l.visible = k < this.connCount; });
    this.roadLabel.setText(`✉️ REST · HTTP/1.1 · ${this.connCount} connection${this.connCount > 1 ? 's' : ''} · one letter per trip`);
    const flags = [this.slow && '🐢 slow', this.down && '🚧 overloaded'].filter(Boolean).join(' · ');
    this.officeLabel.setText(`🏢 Order office (the server)\n✉️ ${this.orders.rest.size} orders · 📞 ${this.orders.grpc.size} orders${flags ? `\n${flags}` : ''}`);
    this.switchLabel.setText(`☎️ Switchboard: ${this.grpcLive.size} stream${this.grpcLive.size === 1 ? '' : 's'} open on 1 connection`);
    if (this.gateLabel) {
      this.gateLabel.setText(this.gatewayOn ? '🚪 Gateway ON\ngRPC-Web → gRPC' : '🚪 Gateway OFF');
      const c = this.gatewayOn ? GREEN : RED;
      this.gate.lampMat.color.setHex(c);
      this.gate.lampMat.emissive.setHex(c);
    }
  }

  // =====================================================================
  // the Control Room (right-hand panel): more controls at each level
  // =====================================================================
  mountPanel(el) {
    const mid = this.mid, adv = this.adv;
    const b = (a, label, v = '') => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}>${label}</button>`;
    el.innerHTML = `
      <h3>🎛️ Control Room</h3>
      <h4>📞 Calls (the same GET, both ways)</h4>
      <div class="btns"><button data-a="rate-">−</button><span class="count" data-v="rate"></span><button data-a="rate+">+</button>
        ${b('burst', '📦 Send 10 now')}</div>
      <h4>✉️ Send one request (both lanes)</h4>
      <div class="btns">${b('get', 'GET /orders/42')}${b('post', 'POST /orders')}${b('put', 'PUT /orders/42')}${b('del', 'DELETE /orders/42')}</div>
      <div class="btns">${b('missing', '❓ GET /orders/999')}${b('bad', '⚠️ quantity −2')}${b('notoken', '🚫 no token')}${b('norole', '🙅 wrong role')}${b('dup', '♊ POST id 42 again')}</div>
      ${mid ? `<h4>🚚 Postal connections (HTTP/1.1)</h4>
      <div class="btns"><button data-a="conn-">−</button><span class="count" data-v="conn"></span><button data-a="conn+">+</button></div>
      <h4>📝 Contract</h4>
      <div class="btns">${b('v2', '', 'v2')}${b('reuse', '', 'reuse')}</div>
      <h4>🔖 ETags · 📑 pages</h4>
      <div class="btns">${b('race', '✏️ Two edits at once')}${b('pages', '📑 List all orders')}</div>` : ''}
      ${adv ? `<h4>📡 Kinds of call</h4>
      <div class="btns">${b('stream', '', 'stream')}${b('upload', '⬆️ Client stream (upload)')}${b('chat', '💬 Bidi chat')}</div>
      <h4>⏱️ Deadlines · 🚧 overload · 🏷️ metadata</h4>
      <div class="btns">${b('slow', '', 'slow')}${b('deadline', '', 'deadline')}${b('down', '', 'down')}${b('meta', '🏷️ Call with metadata')}</div>
      <h4>🌐 Browser</h4>
      <div class="btns">${b('browser', '🌐 Browser call')}${b('gateway', '', 'gateway')}</div>` : ''}
      <h4>⏱️ Speed</h4>
      <div class="btns"><button data-a="speed" data-s="0" data-v="speed0">⏸ Pause</button><button data-a="speed" data-s="1" data-v="speed1">1×</button><button data-a="speed" data-s="2" data-v="speed2">2×</button></div>
      <table class="stats"><thead><tr><th>Lane</th><th>Done</th><th>Bytes/call</th><th>Avg trip</th><th>Waiting</th></tr></thead><tbody data-v="table"></tbody></table>
      <div class="note" data-v="totals"></div>`;
    el.onclick = (e) => {
      const btn = e.target.closest('button');
      if (btn) this.action(btn.dataset.a, btn.dataset);
    };
    this.panel = el;
    this.refreshPanel();
  }

  action(a, data = {}) {
    switch (a) {
      case 'rate+': this.rateI = Math.min(RATES.length - 1, this.rateI + 1); break;
      case 'rate-': this.rateI = Math.max(0, this.rateI - 1); break;
      case 'burst': this.burstLeft += 10; break;
      case 'get': case 'post': case 'put': case 'del': case 'missing': case 'bad': case 'notoken': case 'dup': this.send(a); break;
      case 'norole': this.send('norole'); this.once('norole', '🙅 This token is valid but only has the "reader" role: deleting needs "admin". Signed in but not allowed = 403 / PERMISSION_DENIED.'); break;
      case 'conn+': this.connCount = Math.min(MAX_CONN, this.connCount + 1); this.pump(); break;
      case 'conn-': this.connCount = Math.max(1, this.connCount - 1); break;
      case 'v2':
        this.contract = this.contract === 'v2' ? 'v1' : 'v2';
        this.ctx.toast(this.contract === 'v2'
          ? '📝 Contract v2 is live: JSON "item" is renamed "product", and the proto gains field 6 (note). The clients are still v1.'
          : '📝 Back to contract v1.', this.contract === 'v2' ? 'warn' : undefined);
        this.showContract();
        break;
      case 'reuse':
        this.contract = this.contract === 'reuse' ? 'v1' : 'reuse';
        this.ctx.toast(this.contract === 'reuse'
          ? '♻️ The server deleted "string item = 3" and reused number 3 for "string gift_message". The old phones still think 3 is the item.'
          : '📝 Back to contract v1.', this.contract === 'reuse' ? 'bad' : undefined);
        this.showContract();
        break;
      case 'race': {
        const store = this.orders.rest;
        const id = store.has(42) ? 42 : [...store.keys()][0];
        if (id == null) { this.ctx.toast('There are no orders to edit: POST one first.'); break; }
        const v = store.get(id).version;
        this.sendRest('race', { target: id, ifMatch: v, qty: 4 });
        this.sendRest('race', { target: id, ifMatch: v, qty: 5 });
        this.ctx.toast(`✏️ Two clerks read order ${id} (ETag "v${v}") and both send PUT with If-Match: "v${v}". Only the first can match.`);
        break;
      }
      case 'pages': this.send('page', { pageToken: 0 }); break;
      case 'stream': this.toggleStream(); break;
      case 'upload': this.upload(); break;
      case 'chat': this.chat(); break;
      case 'slow':
        this.slow = !this.slow;
        this.ctx.toast(this.slow ? `🐢 The office now takes ${PROC_SLOW} s per request. Letters wait; switch the ${DEADLINE} s deadline on for the phone calls.` : '🐇 The office is quick again.');
        break;
      case 'deadline':
        this.deadlineOn = !this.deadlineOn;
        this.ctx.toast(this.deadlineOn ? `⏱️ Every new phone call gets a ${DEADLINE} s deadline (timeout=${DEADLINE} in Python).` : '⏱️ No deadline: phone calls may wait forever (the gRPC default).');
        break;
      case 'down':
        this.down = !this.down;
        this.ctx.toast(this.down ? '🚧 The office is overloaded: it answers 503 Service Unavailable / UNAVAILABLE. Clients should retry later, with backoff.' : '✅ The office is taking requests again.', this.down ? 'bad' : 'good');
        break;
      case 'meta':
        this.stats.metadataSent++;
        this.send('get', { lane: 'grpc', meta: ++this.reqId });
        break;
      case 'browser': this.browserCall(); break;
      case 'gateway':
        this.gatewayOn = !this.gatewayOn;
        this.ctx.toast(this.gatewayOn ? '🚪 Gateway ON: the browser sends gRPC-Web to the gatehouse, which makes the real gRPC call.' : '🚪 Gateway OFF.');
        break;
      case 'speed': this.speed = +data.s; break;
      default: break;
    }
    this.refreshScene();
    this.refreshPanel();
  }

  refreshPanel() {
    this.refreshScene();
    const el = this.panel;
    if (!el || !el.isConnected) return;
    const set = (k, f) => { const n = el.querySelector(`[data-v="${k}"]`); if (n) f(n); };
    const toggle = (n, on, label) => { n.textContent = label; n.className = on ? 'on' : ''; };
    set('rate', (n) => { n.textContent = `${RATES[this.rateI]}/s`; });
    set('conn', (n) => { n.textContent = this.connCount; });
    set('v2', (n) => toggle(n, this.contract === 'v2', this.contract === 'v2' ? '📝 Contract: v2' : '📝 Contract: v1'));
    set('reuse', (n) => toggle(n, this.contract === 'reuse', this.contract === 'reuse' ? '♻️ Field 3 reused ✖' : '♻️ Reuse field 3'));
    set('stream', (n) => toggle(n, !!this.stream, this.stream ? '📡 Server stream: ON' : '📡 Server stream: off'));
    set('slow', (n) => toggle(n, this.slow, this.slow ? '🐢 Slow server: ON' : '🐢 Slow server: off'));
    set('deadline', (n) => toggle(n, this.deadlineOn, this.deadlineOn ? `⏱️ Deadline ${DEADLINE} s: ON` : `⏱️ Deadline: none`));
    set('down', (n) => { n.textContent = this.down ? '🚧 Overloaded: ON' : '🚧 Overloaded: off'; n.className = this.down ? 'danger' : ''; });
    set('gateway', (n) => toggle(n, this.gatewayOn, this.gatewayOn ? '🚪 Gateway: ON' : '🚪 Gateway: off'));
    for (const s of [0, 1, 2]) set('speed' + s, (n) => { n.className = this.speed === s ? 'on' : ''; });
    const s = this.stats;
    const avg = (l) => (l.length ? `${(l.reduce((x, y) => x + y, 0) / l.length).toFixed(1)} s` : '—');
    const per = (bytes, n) => (n ? Math.round(bytes / n) : '—');
    set('table', (n) => {
      n.innerHTML = `<tr><td>✉️ REST</td><td>${s.restDone}</td><td>${per(s.restBytes, s.restDone)}</td><td>${avg(this.lat.rest)}</td><td>${this.queue.length}</td></tr>` +
        `<tr><td>📞 gRPC</td><td>${s.grpcDone}</td><td>${per(s.grpcBytes, s.grpcDone)}</td><td>${avg(this.lat.grpc)}</td><td>0</td></tr>`;
    });
    set('totals', (n) => {
      const ratio = s.restDone && s.grpcDone ? Math.round(100 * (s.grpcBytes / s.grpcDone) / (s.restBytes / s.restDone)) : null;
      n.innerHTML = `Last answer: ✉️ <b>${this.last.rest}</b> · 📞 <b>${this.last.grpc}</b>` +
        (ratio != null ? `<br>A phone call used about <b>${ratio}%</b> of a letter's bytes.` : '') +
        `<br><span style="opacity:.75">Body bytes are exact; header bytes are typical estimates. 1 lab second ≈ a few real milliseconds.</span>`;
    });
  }
}
