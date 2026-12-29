// The animated diagram on each OAuth2 · JWT lesson card, keyed by card id. Built with the kit in engine/diagram.js.
import { C, svg, text, emoji, box, tag, arrow, mover, blink, during, cross } from '../../engine/diagram.js';

/** A small passport booklet centred on (0, 0), with an optional stamp colour. */
const PASS = (stamp = C.green) =>
  `<rect x="-11" y="-14" width="22" height="28" rx="3" fill="#22408a" stroke="#142a5e" stroke-width="1.2"/>` +
  `<circle cx="0" cy="-3" r="5" fill="none" stroke="#f5c542" stroke-width="1.6"/>` +
  `<rect x="-6" y="6" width="12" height="3" rx="1.5" fill="${stamp}"/>`;
const TICKET = `<rect x="-10" y="-7" width="20" height="14" rx="2" fill="#ffd54f" stroke="#c79a00" stroke-width="1.2"/>` + text(0, 0.5, 'code', { size: 7, fill: '#6b4e00' });
const VOUCHER = `<rect x="-11" y="-7" width="22" height="14" rx="2" fill="#b2ebf2" stroke="#00838f" stroke-width="1.2"/>` + text(0, 0.5, 'refresh', { size: 6.5, fill: '#00575f' });
const ENV = `<rect x="-10" y="-7" width="20" height="14" rx="2" fill="#fff" stroke="${C.soft}" stroke-width="1.2"/><path d="M -10 -7 L 0 1 L 10 -7" fill="none" stroke="${C.soft}" stroke-width="1.2"/>`;
const OFFICE = (x, y, w = 80, h = 56, label = 'Office') => box(x, y, w, h, { icon: '🏛️', label, stroke: C.purple, width: 2.5 });
const DOOR = (x, y, label, col = C.blue, w = 74) => box(x, y, w, 50, { icon: '🚪', label, stroke: col, width: 2.5 });

export const diagrams = {
  overview: () => svg(
    box(8, 74, 62, 52, { icon: '🧑', label: 'Visitor' }) +
    OFFICE(130, 14, 100, 52, 'Authorization server') +
    DOOR(282, 74, 'API') +
    arrow(52, 72, 128, 46, { color: C.purple }) + text(70, 48, '1 sign in', { size: 10.5, fill: C.purple }) +
    arrow(180, 68, 60, 96, { color: C.green, dash: true }) + text(150, 92, '2 token', { size: 10.5, fill: C.green }) +
    arrow(72, 110, 278, 104, { color: C.blue }) + text(180, 124, '3 call + Authorization: Bearer token', { size: 10.5, fill: C.blue }) +
    mover(PASS(), 'M 70 106 L 280 100', { dur: 2.8 }) +
    text(180, 168, 'sign in once · show the token at every API', { size: 12 }) +
    text(180, 188, 'the API checks the token itself: no password ever reaches it', { size: 10.5, fill: C.soft, weight: 500 })),

  authnz: () => svg(
    box(12, 22, 156, 120, { stroke: C.blue, width: 2.5 }) + text(90, 40, 'Authentication', { size: 13, fill: C.blue }) +
    emoji(90, 74, '🪪', 30) + text(90, 106, 'who are you?', { size: 11.5 }) + text(90, 124, 'sign-in, password, passkey', { size: 9.5, fill: C.soft, weight: 500 }) +
    box(192, 22, 156, 120, { stroke: C.teal, width: 2.5 }) + text(270, 40, 'Authorization', { size: 13, fill: C.teal }) +
    emoji(270, 74, '🛂', 30) + text(270, 106, 'what may you do?', { size: 11.5 }) + text(270, 124, 'roles, scopes, policies', { size: 9.5, fill: C.soft, weight: 500 }) +
    during(tag(90, 164, '401 · no valid token', C.red), 0, 0.5, 4) + during(tag(270, 164, '403 · valid token, not allowed', C.orange), 0.5, 1, 4) +
    text(180, 190, '401 = not authenticated · 403 = not authorized', { size: 11, fill: C.soft, weight: 500 })),

  roles: () => svg(
    box(10, 18, 100, 56, { icon: '🧑', label: 'Resource owner', sub: 'the user' }) +
    box(10, 120, 100, 56, { icon: '📱', label: 'Client', sub: 'the app' }) +
    box(246, 18, 104, 56, { icon: '🏛️', label: 'Authorization', sub: 'server (IdP)', stroke: C.purple }) +
    box(246, 120, 104, 56, { icon: '🚪', label: 'Resource server', sub: 'the API', stroke: C.blue }) +
    arrow(112, 46, 244, 46, { color: C.purple }) + text(178, 36, 'signs in here only', { size: 10, fill: C.purple }) +
    arrow(60, 76, 60, 118, { color: C.soft, dash: true }) + text(84, 98, 'uses', { size: 10, fill: C.soft }) +
    arrow(112, 136, 244, 70, { color: C.green }) + text(170, 92, 'gets tokens', { size: 10, fill: C.green }) +
    arrow(112, 156, 244, 156, { color: C.blue }) + text(178, 168, 'calls with access token', { size: 10, fill: C.blue }) +
    mover(PASS(), 'M 120 156 L 236 156', { dur: 2.4 })),

  tokens: () => svg(
    [[PASS(), 'Access token', 'to APIs · minutes', C.blue], [VOUCHER, 'Refresh token', 'to the token endpoint only', C.teal], ['<text x="0" y="2" font-size="24" text-anchor="middle" dominant-baseline="middle">🪪</text>', 'ID token', 'to the client app · who signed in', C.purple]]
      .map(([icon, t, s, col], i) => {
        const y = 14 + i * 60;
        return box(14, y, 332, 50, { stroke: col, width: 2.5 }) + `<g transform="translate(46 ${y + 25})">${icon}</g>` +
          text(84, y + 17, t, { size: 13, fill: col, anchor: 'start' }) + text(84, y + 35, s, { size: 10.5, fill: C.soft, weight: 500, anchor: 'start' });
      }).join('') +
    text(180, 196, 'only the access token is shown at doors', { size: 11, fill: C.soft, weight: 500 }), 206),

  jwt: () => svg(
    `<rect x="10" y="24" width="96" height="34" rx="6" fill="#ffe3ec"/>` + text(58, 41, 'eyJhbGci…', { size: 12, fill: C.pink }) +
    text(112, 41, '.', { size: 18 }) +
    `<rect x="118" y="24" width="124" height="34" rx="6" fill="#e3f0ff"/>` + text(180, 41, 'eyJpc3Mi…', { size: 12, fill: C.blue }) +
    text(248, 41, '.', { size: 18 }) +
    `<rect x="254" y="24" width="96" height="34" rx="6" fill="#e2f7ee"/>` + text(302, 41, 'SflKxwRJ…', { size: 12, fill: C.green }) +
    text(58, 72, 'header', { size: 11, fill: C.pink }) + text(180, 72, 'payload (claims)', { size: 11, fill: C.blue }) + text(302, 72, 'signature', { size: 11, fill: C.green }) +
    arrow(58, 82, 58, 100, { color: C.pink }) + arrow(180, 82, 180, 100, { color: C.blue }) +
    box(10, 104, 100, 44, { label: '"alg": "RS256"', sub: '"kid": "k1"', stroke: C.pink }) +
    box(122, 104, 116, 44, { label: '"sub": "alice"', sub: '"exp": 1767225900', stroke: C.blue }) +
    box(250, 104, 100, 44, { label: 'private key', sub: 'signs parts 1+2', stroke: C.green }) +
    blink(tag(180, 170, '👀 base64url, NOT encrypted: anyone can read it', C.orange)) +
    text(180, 194, 'the signature proves who wrote it and that nothing changed', { size: 10.5, fill: C.soft, weight: 500 })),

  claims: () => svg(
    `<rect x="70" y="10" width="220" height="168" rx="12" fill="#fbf4e2" stroke="#c9b98f" stroke-width="2"/>` +
    [['iss', 'who issued it', C.purple], ['sub', 'who it is about', C.blue], ['aud', 'which API(s) it is for', C.teal], ['iat · nbf', 'issued · not before', C.soft],
      ['exp', 'expires at', C.red], ['scope', 'what the app may do', C.orange], ['roles*', 'what the user may do', C.green]]
      .map(([k, v, col], i) => text(86, 28 + i * 22, k, { size: 12, fill: col, anchor: 'start' }) + text(160, 28 + i * 22, v, { size: 11, weight: 500, anchor: 'start' })).join('') +
    text(180, 192, '* roles: not standard; each provider has its own claim', { size: 10, fill: C.soft, weight: 500 })),

  validate: () => svg(
    mover(PASS(C.red), 'M 20 70 L 120 70', { dur: 3, fade: false }) +
    box(130, 14, 104, 150, { stroke: C.blue, width: 2.5 }) + text(182, 30, '👮 guard checks', { size: 11.5, fill: C.blue }) +
    ['✍️ signature (JWKS)', '⏳ exp · nbf', '🏛️ iss', '🎯 aud', '🛂 role / scope'].map((s, i) => text(140, 54 + i * 24, s, { size: 10.5, anchor: 'start', weight: 600 })).join('') +
    during(tag(296, 64, '✅ 200 · come in', C.green), 0, 0.5, 6) +
    during(tag(296, 64, '⛔ 401 · bad seal', C.red) + cross(182, 54, 9), 0.5, 1, 6) +
    text(180, 186, 'decoding is not checking: anyone can write a JWT', { size: 11, fill: C.soft, weight: 500 })),

  expiry: () => svg(
    box(10, 70, 64, 52, { icon: '🧑', label: 'App' }) + OFFICE(266, 14, 86, 52, 'Token endpoint') + DOOR(276, 128, 'API') +
    arrow(76, 120, 272, 150, { color: C.blue }) + during(tag(180, 152, '401 expired', C.red), 0, 0.4, 6) +
    during(mover(VOUCHER, 'M 80 88 L 262 44', { dur: 1.6 }), 0.35, 0.65, 6) +
    during(mover(PASS(), 'M 262 54 L 80 96', { dur: 1.6 }), 0.6, 0.9, 6) +
    during(tag(170, 40, 'grant_type=refresh_token', C.teal), 0.35, 0.9, 6) +
    text(180, 190, 'new access token, no new sign-in, while the session lasts', { size: 10.5, fill: C.soft, weight: 500 })),

  pkce: () => svg(
    box(8, 74, 70, 52, { icon: '📱', label: 'App' }) + OFFICE(270, 70, 82, 56, 'Auth server') +
    tag(76, 144, 'verifier = random', C.purple) + tag(84, 166, 'challenge = SHA256(v)', C.purple) +
    during(arrow(80, 84, 268, 84, { color: C.purple }) + text(176, 74, '1 /auth + code_challenge', { size: 10, fill: C.purple }), 0, 0.33, 7.5) +
    during(mover(TICKET, 'M 268 100 L 82 100', { dur: 2.4 }) + text(176, 116, '2 redirect with ?code=…', { size: 10, fill: C.orange }), 0.33, 0.66, 7.5) +
    during(arrow(80, 112, 268, 112, { color: C.teal }) + text(176, 102, '3 /token: code + code_verifier', { size: 10, fill: C.teal }) + tag(311, 146, '✅ match → tokens', C.green), 0.66, 1, 7.5) +
    box(150, 16, 70, 40, { icon: '🕵️', label: '', stroke: C.red }) + text(185, 64, 'a stolen code has no verifier', { size: 9.5, fill: C.red }) +
    text(180, 192, 'the implicit flow (tokens in the URL) is deprecated', { size: 10.5, fill: C.soft, weight: 500 })),

  clientcreds: () => svg(
    box(10, 72, 76, 56, { icon: '🤖', label: 'report-job', sub: 'service' }) + OFFICE(266, 10, 86, 54, 'Token endpoint') + DOOR(272, 130, 'Reports API', C.teal, 80) +
    arrow(88, 86, 262, 44, { color: C.purple }) + text(170, 50, 'client_id + secret', { size: 10, fill: C.purple }) +
    mover(PASS(), 'M 262 50 L 92 94', { dur: 2.6 }) +
    arrow(88, 116, 268, 154, { color: C.teal }) + text(168, 150, 'Bearer token', { size: 10, fill: C.teal }) +
    tag(66, 160, 'no user · no refresh token', C.orange) +
    text(180, 194, 'reuse the token until near exp, then ask again', { size: 10.5, fill: C.soft, weight: 500 })),

  scopes: () => svg(
    box(10, 22, 160, 96, { stroke: C.green, width: 2.5 }) + text(90, 40, 'Roles: the user', { size: 12, fill: C.green }) +
    tag(60, 68, 'customer', C.green) + tag(124, 68, 'auditor', C.green) + text(90, 98, 'what they may do at all', { size: 10, fill: C.soft, weight: 500 }) +
    box(190, 22, 160, 96, { stroke: C.orange, width: 2.5 }) + text(270, 40, 'Scopes: the app', { size: 12, fill: C.orange }) +
    tag(236, 68, 'orders:read', C.orange) + tag(306, 68, 'profile', C.orange) + text(270, 98, 'what the user let it do', { size: 10, fill: C.soft, weight: 500 }) +
    arrow(90, 122, 166, 150, { color: C.green }) + arrow(270, 122, 194, 150, { color: C.orange }) +
    box(130, 146, 100, 32, { label: 'API: both?', stroke: C.blue }) +
    text(180, 194, 'missing either → 403 Forbidden', { size: 11, fill: C.soft, weight: 500 })),

  oidc: () => svg(
    box(10, 70, 70, 56, { icon: '📱', label: 'Client app' }) + DOOR(278, 70, 'API', C.blue) +
    emoji(180, 38, '🪪', 30) + text(180, 64, 'ID token · aud = "web-app"', { size: 11, fill: C.purple }) +
    arrow(170, 48, 84, 88, { color: C.purple }) + text(108, 58, '"Hello, Alice"', { size: 10.5, fill: C.purple }) +
    during(mover(`<text x="0" y="0" font-size="20" text-anchor="middle" dominant-baseline="middle">🪪</text>`, 'M 84 110 L 270 100', { dur: 1.8 }), 0, 0.45, 5) +
    during(tag(230, 140, '⛔ 401: aud is not this API', C.red), 0.4, 0.95, 5) +
    text(180, 176, 'scope=openid adds the ID token (who signed in)', { size: 11 }) +
    text(180, 194, 'APIs take access tokens, never ID tokens', { size: 10.5, fill: C.soft, weight: 500 })),

  storage: () => svg(
    box(10, 20, 100, 70, { icon: '🌐', label: 'Browser' }) + box(130, 20, 100, 70, { icon: '🖥️', label: 'BFF', sub: 'keeps tokens', stroke: C.green }) + DOOR(260, 30, 'API', C.blue, 90) +
    arrow(112, 55, 128, 55, { color: C.green }) + tag(120, 104, '🍪 HttpOnly · Secure · SameSite', C.green) +
    arrow(232, 55, 258, 55, { color: C.blue }) +
    box(10, 130, 160, 46, { label: 'localStorage token', sub: 'any script can read it', stroke: C.red }) + cross(90, 153, 14) +
    box(190, 130, 160, 46, { label: 'SPA: in memory', sub: 'short life + rotation', stroke: C.orange }) +
    text(180, 194, 'XSS can steal whatever JavaScript can read', { size: 10.5, fill: C.soft, weight: 500 })),

  jwks: () => svg(
    OFFICE(10, 14, 90, 56, 'Issuer') + tag(55, 86, '🔒 private key k2', C.purple) +
    box(132, 14, 96, 96, { stroke: C.teal, width: 2.5 }) + text(180, 30, 'JWKS (public)', { size: 11, fill: C.teal }) +
    tag(180, 56, 'kid k2', C.teal) + tag(180, 82, 'kid k1', C.grey) +
    DOOR(268, 30, 'API', C.blue, 82) + arrow(230, 60, 266, 56, { color: C.teal, dash: true }) + text(248, 44, 'fetch', { size: 9.5, fill: C.teal }) +
    mover(PASS(), 'M 60 110 L 300 110', { dur: 3 }) + text(180, 128, 'header: "kid": "k2" → verify with k2', { size: 10.5, fill: C.blue }) +
    text(180, 160, 'RS256: private key signs, public key verifies', { size: 11, fill: C.green }) +
    text(180, 180, 'HS256: one shared secret, so every verifier can also sign', { size: 10.5, fill: C.red, weight: 500 })),

  audience: () => svg(
    mover(PASS(), 'M 20 100 L 110 100', { dur: 3, fade: false }) + tag(60, 130, 'aud: orders-api', C.blue) +
    DOOR(150, 16, 'Orders API', C.blue, 90) + DOOR(150, 128, 'Billing API', C.orange, 90) +
    arrow(122, 92, 148, 50, { color: C.green }) + arrow(122, 108, 148, 150, { color: C.red }) +
    tag(296, 42, '✅ aud matches', C.green) + blink(tag(296, 154, '⛔ 401 wrong aud', C.red)) +
    text(180, 196, 'every API refuses tokens that do not name it', { size: 11, fill: C.soft, weight: 500 }), 206),

  exchange: () => svg(
    DOOR(10, 120, 'Orders API', C.blue, 86) + OFFICE(138, 14, 88, 54, 'Token endpoint') + DOOR(264, 120, 'Billing API', C.orange, 86) +
    mover(PASS(C.blue), 'M 60 116 L 170 72', { dur: 2.2 }) + text(78, 86, 'aud: orders-api', { size: 10, fill: C.blue }) +
    mover(PASS(C.orange), 'M 200 72 L 300 116', { dur: 2.2, begin: 1.1 }) + text(286, 86, 'aud: billing-api', { size: 10, fill: C.orange }) +
    tag(182, 92, 'token-exchange', C.purple) +
    text(180, 186, 'same user (sub) · asked for by Orders · only valid at Billing', { size: 10.5, fill: C.soft, weight: 500 })),

  revocation: () => svg(
    OFFICE(10, 14, 90, 54, 'Office') + DOOR(270, 14, 'API', C.blue, 80) + emoji(184, 150, '🦹', 30) +
    during(tag(55, 84, '⛔ revoked', C.red), 0.25, 1, 8) +
    during(mover(PASS(), 'M 184 136 L 290 70', { dur: 1.6 }) + tag(310, 84, '✅ still valid', C.orange), 0.3, 0.6, 8) +
    during(arrow(268, 40, 104, 40, { color: C.teal, dash: true }) + text(184, 30, 'introspect: active?', { size: 10, fill: C.teal }) + tag(310, 84, '⛔ active: false', C.red), 0.62, 1, 8) +
    text(180, 112, 'a JWT stays valid until exp unless the API asks', { size: 11 }) +
    text(180, 190, 'short exp = short window · introspection = instant, but a call', { size: 10.5, fill: C.soft, weight: 500 })),

  skew: () => svg(
    box(20, 30, 130, 80, { icon: '🏛️', label: 'issuer clock', sub: '10:00:00', stroke: C.purple }) +
    box(210, 30, 130, 80, { icon: '👮', label: 'API clock', sub: '09:58:00 (slow)', stroke: C.blue }) +
    tag(180, 130, 'nbf = 10:00:00', C.purple) +
    during(blink(tag(275, 156, '⛔ not valid yet', C.red)), 0, 0.5, 6) +
    during(tag(275, 156, '✅ leeway 2 min', C.green), 0.5, 1, 6) +
    text(180, 188, 'sync clocks with NTP · allow a small leeway', { size: 11, fill: C.soft, weight: 500 })),
};
