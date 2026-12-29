// Clean, bright cartoon surfaces drawn in code (no image files): concrete, asphalt, grass, brick, glass, cardboard and more.
// Each generator is cached, so asking twice returns the same texture. Surfaces with relief also give a normal map
// (`normal`), made from a height picture the standard way, so light catches their joints, grain and ribs.
import * as THREE from 'three';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// cartoon surfaces stay clean: only a hint of grain
const GRAIN = 0.3;

/** Adds per-pixel noise of +/- amount (scaled down by GRAIN) to what is drawn. */
function noise(ctx, w, h, amount, r, mono = true) {
  amount *= GRAIN;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += mono ? n : (r() - 0.5) * amount;
    d[i + 2] += mono ? n : (r() - 0.5) * amount;
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx, w, h, count, color, maxR, r) {
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = r() * h, rad = maxR * (0.3 + r() * 0.7);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** Grey version of a texture's canvas, for roughness or bump maps. */
function greyFrom(srcCanvas, contrast = 1, bias = 0) {
  const [c, ctx] = canvas(srcCanvas.width, srcCanvas.height);
  ctx.drawImage(srcCanvas, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] + d[i + 1] + d[i + 2]) / 3 - 128) * contrast + 128 + bias));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * A tangent-space normal map from a height picture (light = high), the way normal maps are baked from height maps:
 * the slope at each pixel (a Sobel filter, wrapping round the edges so it tiles) becomes a direction, stored as RGB.
 * `strength` is how steep the bumps look.
 */
export function normalFrom(src, strength = 2) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let i = 0, j = 0; i < w * h; i++, j += 4) H[i] = (sd[j] + sd[j + 1] + sd[j + 2]) * (1 / 765);
  // the neighbours' columns and rows, wrapping round the edges
  const xl = new Int32Array(w), xr = new Int32Array(w), yu = new Int32Array(h), yd = new Int32Array(h);
  for (let x = 0; x < w; x++) { xl[x] = (x - 1 + w) % w; xr[x] = (x + 1) % w; }
  for (let y = 0; y < h; y++) { yu[y] = ((y - 1 + h) % h) * w; yd[y] = ((y + 1) % h) * w; }
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const r0 = yu[y], r1 = y * w, r2 = yd[y];
    for (let x = 0; x < w; x++) {
      const a = xl[x], b = xr[x];
      const dx = (H[r0 + b] + 2 * H[r1 + b] + H[r2 + b]) - (H[r0 + a] + 2 * H[r1 + a] + H[r2 + a]);
      const dy = (H[r2 + a] + 2 * H[r2 + x] + H[r2 + b]) - (H[r0 + a] + 2 * H[r0 + x] + H[r0 + b]);
      const nx = -dx * strength, ny = dy * strength;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (r1 + x) * 4;
      d[i] = (nx * l * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * l * 0.5 + 0.5) * 255;
      d[i + 2] = (l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A normal-map texture (stored as data, not colour). */
const normalTex = (src, strength) => toTexture(normalFrom(src, strength), { srgb: false });

/** A grey height picture: a base level with soft random bumps, to draw grooves and ridges on. */
function heightBase(S, level, bumps, r) {
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = `rgb(${level},${level},${level})`;
  ctx.fillRect(0, 0, S, S);
  if (bumps) {
    blotches(ctx, S, S, 40, 'rgba(255,255,255,0.10)', S / 6, r);
    blotches(ctx, S, S, 40, 'rgba(0,0,0,0.10)', S / 6, r);
  }
  return [c, ctx];
}

/** Fine random grain on a height picture (not scaled down like colour grain: relief needs it). */
function grain(ctx, S, amount, r) {
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
}

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Clone a cached texture with its own repeat (the image is shared). */
export function withRepeat(tex, x, y) {
  const t = tex.clone();
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
}

export const textures = {
  concrete: () => cached('concrete', () => {
    const r = rng(11), S = 512;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#e4e1d8';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, 30, 'rgba(150,145,135,0.06)', 110, r);
    noise(ctx, S, S, 26, r);
    // saw-cut joints
    ctx.strokeStyle = 'rgba(150,145,135,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(S, 1); ctx.moveTo(1, 0); ctx.lineTo(1, S); ctx.stroke();
    // relief: pitted grain, and the joints cut in
    const [hc, hx] = heightBase(S, 170, true, r);
    grain(hx, S, 40, r);
    hx.strokeStyle = '#333'; hx.lineWidth = 5;
    hx.beginPath(); hx.moveTo(0, 1); hx.lineTo(S, 1); hx.moveTo(1, 0); hx.lineTo(1, S); hx.stroke();
    return { map: toTexture(c), rough: toTexture(greyFrom(c, 1.2, 40), { srgb: false }), normal: normalTex(hc, 1.6) };
  }),

  polished: () => cached('polished', () => {
    const r = rng(12), S = 512;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#d3dbe4';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, 20, 'rgba(255,255,255,0.18)', 140, r);
    noise(ctx, S, S, 14, r);
    ctx.strokeStyle = 'rgba(120,135,155,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, S - 2, S - 2);
    return { map: toTexture(c), rough: toTexture(greyFrom(c, 0.8, -40), { srgb: false }) };
  }),

  asphalt: () => cached('asphalt', () => {
    const r = rng(21), S = 512;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#5d6470';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, 16, 'rgba(40,44,52,0.10)', 100, r);
    noise(ctx, S, S, 18, r);
    // relief: the stones in the tarmac
    const [hc, hx] = heightBase(S, 128, true, r);
    grain(hx, S, 90, r);
    return { map: toTexture(c), rough: toTexture(greyFrom(c, 0.6, 70), { srgb: false }), normal: normalTex(hc, 1.4) };
  }),

  road: () => cached('road', () => {
    const r = rng(22), W = 256, H = 512;
    const [c, ctx] = canvas(W, H);
    ctx.drawImage(textures.asphalt().map.image, 0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(8, 0, 6, H);
    ctx.fillRect(W - 14, 0, 6, H);
    ctx.fillStyle = '#ffd34d';
    for (let y = 0; y < H; y += 128) ctx.fillRect(W / 2 - 3, y + 20, 6, 70);
    noise(ctx, W, H, 10, r);
    // the painted lines stand a hair above the tarmac
    const [hc, hx] = canvas(W, H);
    hx.drawImage(textures.asphalt().normal.image, 0, 0, W, H);
    return { map: toTexture(c), normal: toTexture(hc, { srgb: false }) };
  }),

  grass: () => cached('grass', () => {
    const r = rng(31), S = 512;
    const [c, ctx] = canvas(S, S);
    // a soft lawn: two greens in big gentle patches, no blades or specks
    ctx.fillStyle = '#7cc456';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, 26, 'rgba(150,210,90,0.22)', 150, r);
    blotches(ctx, S, S, 20, 'rgba(70,150,60,0.16)', 130, r);
    // relief: a short lawn, thousands of tiny blades, as a normal map only (it tiles small without showing a grid)
    const [hc, hx] = heightBase(256, 110, false, r);
    for (let i = 0; i < 2300; i++) {
      const x = r() * 256, y = r() * 256, l = 2 + r() * 4, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      hx.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`;
      hx.lineWidth = 1 + r();
      hx.beginPath(); hx.moveTo(x, y); hx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hx.stroke();
    }
    return { map: toTexture(c), normal: normalTex(hc, 2.2) };
  }),

  paving: () => cached('paving', () => {
    const r = rng(41), S = 512, T = 64;
    const [c, ctx] = canvas(S, S);
    for (let y = 0; y < S; y += T) for (let x = 0; x < S; x += T) {
      const v = 222 + r() * 14;
      ctx.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
      ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
    }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#b9ae9c';
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'source-over';
    noise(ctx, S, S, 18, r);
    // relief: each slab slightly domed and worn, the joints sunk between them
    const [hc, hx] = heightBase(S, 40, false, r);
    for (let y = 0; y < S; y += T) for (let x = 0; x < S; x += T) {
      const g = hx.createRadialGradient(x + T / 2, y + T / 2, 4, x + T / 2, y + T / 2, T * 0.75);
      g.addColorStop(0, '#e6e6e6'); g.addColorStop(1, '#bdbdbd');
      hx.fillStyle = g;
      hx.fillRect(x + 3, y + 3, T - 6, T - 6);
    }
    grain(hx, S, 30, r);
    return { map: toTexture(c), bump: toTexture(greyFrom(c, 1.5), { srgb: false }), normal: normalTex(hc, 2.4) };
  }),

  brick: () => cached('brick', () => {
    const r = rng(51), S = 512, BW = 64, BH = 24, M = 4;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#efe3cf';
    ctx.fillRect(0, 0, S, S);
    for (let row = 0, y = 0; y < S; y += BH, row++) {
      const off = row % 2 ? BW / 2 : 0;
      for (let x = -BW; x < S + BW; x += BW) {
        const red = 205 + r() * 25, g = 105 + r() * 20, b = 80 + r() * 15;
        ctx.fillStyle = `rgb(${red},${g},${b})`;
        ctx.fillRect(x + off + M / 2, y + M / 2, BW - M, BH - M);
      }
    }
    noise(ctx, S, S, 22, r, false);
    return { map: toTexture(c), bump: toTexture(greyFrom(c, 2.2), { srgb: false }) };
  }),

  corrugated: () => cached('corrugated', () => {
    const r = rng(61), W = 256, H = 256;
    const [c, ctx] = canvas(W, H);
    for (let x = 0; x < W; x++) {
      const v = 150 + Math.sin(x / W * Math.PI * 2 * 16) * 45;
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      ctx.fillRect(x, 0, 1, H);
    }
    noise(ctx, W, H, 12, r);
    return { map: toTexture(c), bump: toTexture(greyFrom(c, 1.5), { srgb: false }) };
  }),

  rollerDoor: () => cached('rollerDoor', () => {
    const r = rng(62), W = 256, H = 256;
    const [c, ctx] = canvas(W, H);
    for (let y = 0; y < H; y++) {
      const v = 150 + Math.sin(y / H * Math.PI * 2 * 20) * 35;
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
      ctx.fillRect(0, y, W, 1);
    }
    noise(ctx, W, H, 10, r);
    return { map: toTexture(c), bump: toTexture(greyFrom(c, 1.5), { srgb: false }) };
  }),

  brushed: () => cached('brushed', () => {
    const r = rng(71), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) {
      const v = 120 + r() * 100;
      ctx.strokeStyle = `rgba(${v},${v},${v + 5},0.25)`;
      const y = r() * S;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + (r() - 0.5) * 2); ctx.stroke();
    }
    return { map: toTexture(c), rough: toTexture(greyFrom(c, 1, -20), { srgb: false }) };
  }),

  rubber: () => cached('rubber', () => {
    const r = rng(81), W = 128, H = 128;
    const [c, ctx] = canvas(W, H);
    ctx.fillStyle = '#26282b';
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 8) {
      ctx.fillStyle = '#1a1b1d';
      ctx.fillRect(x, 0, 3, H);
    }
    noise(ctx, W, H, 14, r);
    return { map: toTexture(c), bump: toTexture(greyFrom(c, 2), { srgb: false }) };
  }),

  cardboard: () => cached('cardboard', () => {
    const r = rng(91), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#d9a86c';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = `rgba(${90 + r() * 60},${60 + r() * 40},${30 + r() * 20},0.25)`;
      const y = r() * S;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + (r() - 0.5) * 6); ctx.stroke();
    }
    // slightly darker edges, so each face reads as a box
    const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(120,70,20,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    noise(ctx, S, S, 14, r);
    return { map: toTexture(c) };
  }),

  /** Cardboard with a band of coloured tape and a shipping label, so a parcel is one mesh with one material. */
  parcel: (color, stamps = []) => cached('parcel' + color + stamps.join(), () => {
    const S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.drawImage(textures.cardboard().map.image, 0, 0);
    const col = '#' + color.toString(16).padStart(6, '0');
    ctx.fillStyle = col;
    ctx.fillRect(S * 0.39, 0, S * 0.22, S);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(S * 0.39, 0, S * 0.03, S);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(S * 0.58, 0, S * 0.03, S);
    // shipping label with a barcode
    ctx.fillStyle = '#f4f3ee';
    ctx.fillRect(S * 0.66, S * 0.62, S * 0.27, S * 0.26);
    ctx.fillStyle = '#222';
    for (let x = 0; x < 22; x++) if ((x * 7) % 3) ctx.fillRect(S * 0.68 + x * 2.6, S * 0.7, 1.6, S * 0.11);
    ctx.fillRect(S * 0.68, S * 0.645, S * 0.16, 3);
    // a round stamp for each consumer group that has read it
    stamps.forEach((sc, i) => {
      const x = S * (0.2), y = S * (0.25 + i * 0.4);
      ctx.fillStyle = '#' + sc.toString(16).padStart(6, '0');
      ctx.beginPath(); ctx.arc(x, y, S * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 3, y + 11); ctx.lineTo(x + 16, y - 12); ctx.stroke();
    });
    return { map: toTexture(c) };
  }),

  hazard: () => cached('hazard', () => {
    const S = 128;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#f2c200';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#1b1b1b';
    for (let i = -S; i < S * 2; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i + 16 - S, S); ctx.lineTo(i - S, S); ctx.fill();
    }
    noise(ctx, S, S, 16, rng(5));
    return { map: toTexture(c) };
  }),

  /** A glass curtain wall: dark reflective panels, mullions, and some lit windows (emissive map). */
  facade: (cols = 6, rows = 12, seed = 1) => cached(`facade${cols}x${rows}:${seed}`, () => {
    const r = rng(100 + seed), W = 256, H = 512;
    const [c, ctx] = canvas(W, H);
    const [e, ectx] = canvas(W, H);
    ctx.fillStyle = '#e9eef5';
    ctx.fillRect(0, 0, W, H);
    ectx.fillStyle = '#000';
    ectx.fillRect(0, 0, W, H);
    const cw = W / cols, rh = H / rows, m = 3;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const g = ctx.createLinearGradient(x * cw, y * rh, x * cw + cw, y * rh + rh);
      const base = 70 + r() * 20;
      g.addColorStop(0, `rgb(${base},${base + 60},${base + 120})`);
      g.addColorStop(1, `rgb(${base + 50},${base + 110},${base + 160})`);
      ctx.fillStyle = g;
      ctx.fillRect(x * cw + m, y * rh + m, cw - m * 2, rh - m * 2);
      if (r() < 0.38) {
        const warm = r() < 0.7;
        ectx.fillStyle = warm ? `rgba(255,${210 + r() * 30},${150 + r() * 40},${0.55 + r() * 0.45})` : `rgba(190,225,255,${0.5 + r() * 0.4})`;
        ectx.fillRect(x * cw + m + 1, y * rh + m + 1, cw - m * 2 - 2, rh - m * 2 - 2);
      }
    }
    return { map: toTexture(c), emissive: toTexture(e) };
  }),

  /** A row of factory windows with a warm glow. */
  windows: () => cached('windows', () => {
    const r = rng(111), W = 256, H = 64;
    const [c, ctx] = canvas(W, H);
    const [e, ectx] = canvas(W, H);
    ctx.fillStyle = '#f5efe3';
    ctx.fillRect(0, 0, W, H);
    ectx.fillStyle = '#000';
    ectx.fillRect(0, 0, W, H);
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = '#7fb6e0';
      ctx.fillRect(x * 64 + 6, 6, 52, 52);
      ctx.strokeStyle = '#f5efe3';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * 64 + 6, 6, 52, 52);
      ctx.beginPath(); ctx.moveTo(x * 64 + 32, 6); ctx.lineTo(x * 64 + 32, 58); ctx.moveTo(x * 64 + 6, 32); ctx.lineTo(x * 64 + 58, 32); ctx.stroke();
      ectx.fillStyle = `rgba(255,${190 + r() * 40},${120 + r() * 40},${0.35 + r() * 0.4})`;
      ectx.fillRect(x * 64 + 8, 8, 48, 48);
    }
    return { map: toTexture(c), emissive: toTexture(e) };
  }),

  /** Soft round puff for smoke and glows. */
  puff: () => cached('puff', () => {
    const S = 128;
    const [c, ctx] = canvas(S, S);
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return { map: toTexture(c) };
  }),

  grille: () => cached('grille', () => {
    const S = 128;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#2a2d31';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#6d737a';
    ctx.lineWidth = 3;
    for (let i = 8; i < S; i += 12) { ctx.beginPath(); ctx.arc(S / 2, S / 2, i / 2, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S); ctx.stroke();
    return { map: toTexture(c) };
  }),
};

/**
 * Surfaces for the giant objects and the districts' buildings: a texture (`map`, near white, so it shades the
 * material's own colour) and a normal map (`normal`) that tile every `tile` units of the world. They are laid on with
 * box mapping (helpers.js addSurfaceDetail), so they keep the same size on every part, big or small.
 */
export const surfaces = {
  // a painted metal or plastic skin: a faint orange peel and a few soft dents
  paint: () => cached('s:paint', () => {
    const r = rng(101), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#fbfbfb'; ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, 10, 'rgba(0,0,0,0.02)', 70, r);
    const [hc, hx] = heightBase(S, 128, false, r);
    blotches(hx, S, S, 12, 'rgba(255,255,255,0.06)', S / 4, r);
    grain(hx, S, 18, r);
    return { map: toTexture(c), normal: normalTex(hc, 0.45), tile: 7 };
  }),
  // cut stone: blocks in courses, with chisel marks and sunk mortar
  stone: () => cached('s:stone', () => {
    const r = rng(102), S = 512, BH = 64;
    const [c, ctx] = canvas(S, S);
    const [hc, hx] = heightBase(S, 50, false, r);
    ctx.fillStyle = '#d8d2c4'; ctx.fillRect(0, 0, S, S);
    for (let row = 0, y = 0; y < S; row++, y += BH) {
      const off = row % 2 ? 64 : 0;
      for (let x = -off; x < S; x += 128) {
        const v = 236 + r() * 19;
        ctx.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
        ctx.fillRect(x + 3, y + 3, 122, BH - 6);
        if (x + 128 > S) { ctx.fillRect(x + 3 - S, y + 3, 122, BH - 6); }
        const g = (gx) => { const gr = hx.createLinearGradient(0, y, 0, y + BH); gr.addColorStop(0, '#d0d0d0'); gr.addColorStop(1, '#b0b0b0'); hx.fillStyle = gr; hx.fillRect(gx + 4, y + 4, 120, BH - 8); };
        g(x); if (x + 128 > S) g(x - S);
      }
    }
    grain(hx, S, 50, r);
    noise(ctx, S, S, 16, r);
    return { map: toTexture(c), normal: normalTex(hc, 2.6), tile: 6 };
  }),
  // corrugated sheet: ribs running up and down (shipping containers, sheds)
  ribbed: () => cached('s:ribbed', () => {
    const r = rng(103), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#fafafa'; ctx.fillRect(0, 0, S, S);
    const [hc, hx] = canvas(S, S);
    for (let x = 0; x < S; x++) {
      const v = 128 + Math.sin((x / S) * Math.PI * 2 * 8) * 110;
      hx.fillStyle = `rgb(${v},${v},${v})`; hx.fillRect(x, 0, 1, S);
      const a = 0.05 + Math.max(0, -Math.sin((x / S) * Math.PI * 2 * 8)) * 0.07;
      ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(x, 0, 1, S);
    }
    grain(hx, S, 10, r);
    return { map: toTexture(c), normal: normalTex(hc, 2.4), tile: 2.4 };
  }),
  // a woven cover (book cloth, a passport)
  cloth: () => cached('s:cloth', () => {
    const r = rng(104), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#f7f7f7'; ctx.fillRect(0, 0, S, S);
    const [hc, hx] = heightBase(S, 128, false, r);
    for (let i = 0; i < S; i += 4) {
      hx.fillStyle = 'rgba(255,255,255,0.35)'; hx.fillRect(0, i, S, 2);
      hx.fillStyle = 'rgba(0,0,0,0.3)'; hx.fillRect(i, 0, 2, S);
      ctx.fillStyle = 'rgba(0,0,0,0.03)'; ctx.fillRect(i, 0, 1, S);
    }
    grain(hx, S, 30, r);
    return { map: toTexture(c), normal: normalTex(hc, 1.2), tile: 1.6 };
  }),
  // paper: long fibres
  paper: () => cached('s:paper', () => {
    const r = rng(105), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#fdfcf8'; ctx.fillRect(0, 0, S, S);
    const [hc, hx] = heightBase(S, 128, true, r);
    for (let i = 0; i < 700; i++) {
      const x = r() * S, y = r() * S, a = r() * Math.PI, l = 4 + r() * 14;
      hx.strokeStyle = `rgba(255,255,255,${0.2 + r() * 0.3})`; hx.lineWidth = 1;
      hx.beginPath(); hx.moveTo(x, y); hx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hx.stroke();
    }
    grain(hx, S, 20, r);
    return { map: toTexture(c), normal: normalTex(hc, 1.0), tile: 4 };
  }),
  // brushed metal: fine streaks in one direction
  metal: () => cached('s:metal', () => {
    const r = rng(106), S = 256;
    const [c, ctx] = canvas(S, S);
    ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, S, S);
    const [hc, hx] = heightBase(S, 128, false, r);
    for (let y = 0; y < S; y++) {
      const v = 128 + (r() - 0.5) * 60;
      hx.fillStyle = `rgb(${v},${v},${v})`; hx.fillRect(0, y, S, 1);
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.05})`; ctx.fillRect(0, y, S, 1);
    }
    return { map: toTexture(c), normal: normalTex(hc, 0.8), tile: 2 };
  }),
  // planks of wood with grain
  wood: () => cached('s:wood', () => {
    const r = rng(107), S = 512, PW = 64;
    const [c, ctx] = canvas(S, S);
    const [hc, hx] = heightBase(S, 60, false, r);
    for (let x = 0; x < S; x += PW) {
      const base = 225 + r() * 25;
      for (let y = 0; y < S; y++) {
        const v = base + Math.sin(y * 0.09 + Math.sin(y * 0.021 + x) * 3) * 12;
        ctx.fillStyle = `rgb(${v},${v - 12},${v - 30})`; ctx.fillRect(x, y, PW, 1);
        const hv = 185 + Math.sin(y * 0.09 + Math.sin(y * 0.021 + x) * 3) * 25;
        hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(x + 2, y, PW - 4, 1);
      }
    }
    return { map: toTexture(c), normal: normalTex(hc, 1.8), tile: 6 };
  }),
};
