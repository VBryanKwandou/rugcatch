// Art for the island walk: ground stamps and the landmarks you can walk to.
// Same painted-in-code approach as art.js, same palettes, same light direction (from the
// upper left, shadows falling toward +x). Nothing here is an image file.
import {
  TW, TH, poly, shade, mix, alpha, diamond, drawCobbles, drawFlagstones, drawPlanks, drawQuay,
} from './art.js';
import { mulberry32 } from '../shared/sim.js';

const K = [45.2548, 22.6274]; // screen radii of a circle one tile in radius
const TAU = Math.PI * 2;

/** Ground colours that the market never needed: lawns and sand. */
export const EXTRA = {
  night: {
    grass: ['#1d3a2c', '#21412f', '#193327', '#264833'], grassHi: 'rgba(130,190,150,0.22)',
    sand: ['#5a5446', '#545041', '#625b4b'], sandHi: 'rgba(230,220,190,0.10)',
    copper: '#3f6d63', copperDark: '#284840', whitewash: '#c9c4bb', red: '#8e3b35',
  },
  day: {
    grass: ['#76a062', '#81ab69', '#6c955a', '#8bb470'], grassHi: 'rgba(240,255,210,0.34)',
    sand: ['#e6d3a6', '#dccb9a', '#ecdcb3'], sandHi: 'rgba(255,255,255,0.35)',
    copper: '#72ad9c', copperDark: '#4f8576', whitewash: '#f3efe6', red: '#c1514a',
  },
};
export const extraOf = (pal) => (pal.night ? EXTRA.night : EXTRA.day);

function drawGrass(ctx, pal, cx, cy, rnd) {
  const ex = extraOf(pal);
  const d = diamond(cx, cy);
  ctx.fillStyle = ex.grass[0];
  poly(ctx, d);
  ctx.fill();
  ctx.save();
  poly(ctx, d);
  ctx.clip();
  for (let k = 0; k < 7; k++) {
    ctx.fillStyle = alpha(ex.grass[1 + (k % 3)], 0.75);
    ctx.beginPath();
    ctx.ellipse(cx + (rnd() - 0.5) * TW * 0.8, cy + (rnd() - 0.5) * TH * 0.8, 6 + rnd() * 9, 3 + rnd() * 4, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = ex.grassHi;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let k = 0; k < 26; k++) {
    const x = cx + (rnd() - 0.5) * TW * 0.85;
    const y = cy + (rnd() - 0.5) * TH * 0.85;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 1.6, y - 1.8 - rnd() * 2.4);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSand(ctx, pal, cx, cy, rnd) {
  const ex = extraOf(pal);
  const d = diamond(cx, cy);
  ctx.fillStyle = ex.sand[0];
  poly(ctx, d);
  ctx.fill();
  ctx.save();
  poly(ctx, d);
  ctx.clip();
  // wind ripples
  ctx.strokeStyle = alpha(shade(ex.sand[0], -0.25), 0.35);
  ctx.lineWidth = 0.8;
  for (let k = -2; k <= 2; k++) {
    const y = cy + k * 5 + (rnd() - 0.5) * 2;
    ctx.beginPath();
    ctx.moveTo(cx - 26, y);
    ctx.quadraticCurveTo(cx, y - 2.5, cx + 26, y);
    ctx.stroke();
  }
  ctx.fillStyle = ex.sandHi;
  for (let k = 0; k < 16; k++) ctx.fillRect(cx + (rnd() - 0.5) * TW * 0.8, cy + (rnd() - 0.5) * TH * 0.8, 1, 1);
  ctx.restore();
}

/** Pre-painted ground tiles, a few variants per surface, at the resolution `d`. */
export function makeStamps(pal, d) {
  const pad = 3;
  const w = TW + pad * 2;
  const h = TH + pad * 2;
  const make = (paint, n, salt) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(w * d);
      cv.height = Math.ceil(h * d);
      const g = cv.getContext('2d');
      g.scale(d, d);
      paint(g, w / 2, h / 2, mulberry32(salt * 1000 + i * 17 + 3));
      out.push(cv);
    }
    return out;
  };
  return {
    pad, w, h,
    cob: make((g, cx, cy, r) => drawCobbles(g, pal, cx, cy, r, 0), 8, 1),
    flag: make((g, cx, cy, r) => drawFlagstones(g, pal, cx, cy, r), 6, 2),
    plank: make((g, cx, cy, r) => drawPlanks(g, pal, cx, cy, r), 4, 3),
    quay: make((g, cx, cy, r) => drawQuay(g, pal, cx, cy, r, 0), 4, 4),
    grass: make((g, cx, cy, r) => drawGrass(g, pal, cx, cy, r), 6, 5),
    sand: make((g, cx, cy, r) => drawSand(g, pal, cx, cy, r), 4, 6),
  };
}

/* ── shapes ─────────────────────────────────────────────────────── */

function isoEllipse(ctx, cx, cy, r) {
  ctx.ellipse(cx, cy, K[0] * r, K[1] * r, 0, 0, TAU);
}

/** A vertical frustum standing on (cx, cy): radii r0 at height z0 and r1 at z1, lit from the left. */
function frustum(ctx, cx, cy, r0, r1, z0, z1, col, dark) {
  const a0 = K[0] * r0;
  const b0 = K[1] * r0;
  const a1 = K[0] * r1;
  const b1 = K[1] * r1;
  const g = ctx.createLinearGradient(cx - a0, 0, cx + a0, 0);
  g.addColorStop(0, shade(col, 0.06));
  g.addColorStop(0.35, col);
  g.addColorStop(0.75, mix(col, dark, 0.7));
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - a1, cy - z1);
  ctx.lineTo(cx - a0, cy - z0);
  ctx.ellipse(cx, cy - z0, a0, b0, 0, Math.PI, 0, true);
  ctx.lineTo(cx + a1, cy - z1);
  ctx.ellipse(cx, cy - z1, a1, b1, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
}

/** Points of a square footprint of n x n tiles centred on (cx, cy): left, bottom, right, top. */
function square(cx, cy, n, z = 0) {
  const hw = (TW / 2) * n;
  const hh = (TH / 2) * n;
  return { L: [cx - hw, cy - z], B: [cx, cy + hh - z], R: [cx + hw, cy - z], T: [cx, cy - hh - z] };
}

/** A box of n x n tiles from height z0 to z1: two visible walls and a top. */
function box(ctx, cx, cy, n, z0, z1, wall, top, darkK = -0.32) {
  const a = square(cx, cy, n, z0);
  const b = square(cx, cy, n, z1);
  ctx.fillStyle = wall;
  poly(ctx, [b.L, b.B, a.B, a.L]);
  ctx.fill();
  ctx.fillStyle = shade(wall, darkK);
  poly(ctx, [b.B, b.R, a.R, a.B]);
  ctx.fill();
  if (top) {
    ctx.fillStyle = top;
    poly(ctx, [b.L, b.B, b.R, b.T]);
    ctx.fill();
  }
  return b;
}

/** Draw on the plane of a wall: x runs along P0 -> P1 in px, z is height in px. */
function onFace(ctx, P0, P1, fn) {
  const dx = P1[0] - P0[0];
  const dy = P1[1] - P0[1];
  const len = Math.hypot(dx, dy);
  ctx.save();
  ctx.transform(dx / len, dy / len, 0, -1, P0[0], P0[1]);
  fn(len);
  ctx.restore();
}

function canvasFor(w, h, d) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * d);
  cv.height = Math.ceil(h * d);
  const g = cv.getContext('2d');
  g.scale(d, d);
  g.lineJoin = 'round';
  return [cv, g];
}

const cache = new Map();
function cached(key, make) {
  let v = cache.get(key);
  if (!v) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

/* ── fountain (2 x 2 tiles) ─────────────────────────────────────── */

export function fountainSprite(pal, key, d) {
  return cached(`f:${key}:${d}`, () => {
    const w = 150;
    const h = 120;
    const [cv, g] = canvasFor(w, h, d);
    const cx = w / 2;
    const cy = h - 38;
    const stone = pal.quay[0];
    // shadow under the basin
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.ellipse(cx + 8, cy + 4, K[0] * 1.02, K[1] * 1.02, 0, 0, TAU);
    g.fill();
    // basin wall and rim
    frustum(g, cx, cy, 0.98, 0.98, 0, 10, shade(stone, 0.05), shade(stone, -0.45));
    g.fillStyle = shade(stone, 0.18);
    g.beginPath();
    isoEllipse(g, cx, cy - 10, 0.98);
    g.fill();
    // water, darker toward the far rim
    const wg = g.createLinearGradient(0, cy - 10 - K[1] * 0.84, 0, cy - 10 + K[1] * 0.84);
    wg.addColorStop(0, mix(pal.waterDeep, pal.water, 0.4));
    wg.addColorStop(1, mix(pal.water, pal.waterHi, 0.25));
    g.fillStyle = wg;
    g.beginPath();
    isoEllipse(g, cx, cy - 9, 0.84);
    g.fill();
    // ripples
    g.strokeStyle = alpha(pal.waterHi, 0.45);
    g.lineWidth = 0.8;
    for (const r of [0.3, 0.5, 0.68]) {
      g.beginPath();
      g.ellipse(cx, cy - 9, K[0] * r, K[1] * r, 0, 0.2, Math.PI - 0.2);
      g.stroke();
    }
    // pedestal, bowl and finial
    frustum(g, cx, cy - 9, 0.16, 0.12, 0, 22, shade(stone, 0.12), shade(stone, -0.5));
    frustum(g, cx, cy - 31, 0.12, 0.42, 0, 5, shade(stone, 0.12), shade(stone, -0.5));
    g.fillStyle = mix(pal.water, pal.waterHi, 0.35);
    g.beginPath();
    isoEllipse(g, cx, cy - 36, 0.36);
    g.fill();
    frustum(g, cx, cy - 36, 0.06, 0.04, 0, 9, shade(stone, 0.2), shade(stone, -0.4));
    g.fillStyle = shade(stone, 0.25);
    g.beginPath();
    g.arc(cx, cy - 47, 2.6, 0, TAU);
    g.fill();
    // water falling from the bowl
    g.strokeStyle = alpha(pal.waterHi, 0.55);
    g.lineWidth = 1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const ex = Math.cos(a);
      const ey = Math.sin(a);
      g.beginPath();
      g.moveTo(cx + ex * K[0] * 0.36, cy - 36 + ey * K[1] * 0.36);
      g.quadraticCurveTo(cx + ex * K[0] * 0.56, cy - 34 + ey * K[1] * 0.56, cx + ex * K[0] * 0.62, cy - 10 + ey * K[1] * 0.62);
      g.stroke();
    }
    return { canvas: cv, w, h, ax: cx, ay: cy };
  });
}

/* ── clock tower (4 x 4 tiles) ──────────────────────────────────── */

function clockFace(g, len, z, pal) {
  const x = len / 2;
  const r = 15;
  g.fillStyle = shade(pal.trim, -0.35);
  g.beginPath();
  g.arc(x, z, r + 2.2, 0, TAU);
  g.fill();
  g.fillStyle = pal.night ? '#f6e2b0' : '#f8f1df';
  g.beginPath();
  g.arc(x, z, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#2a2430';
  g.lineWidth = 1;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * 0.78, z + Math.sin(a) * r * 0.78);
    g.lineTo(x + Math.cos(a) * r * 0.92, z + Math.sin(a) * r * 0.92);
    g.stroke();
  }
  // ten past ten, the hands drawn in face space (z grows upward here)
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(x, z);
  g.lineTo(x - r * 0.42, z + r * 0.3);
  g.moveTo(x, z);
  g.lineTo(x + r * 0.62, z + r * 0.38);
  g.stroke();
}

export function clockTowerSprite(pal, key, d) {
  return cached(`c:${key}:${d}`, () => {
    const ex = extraOf(pal);
    const w = 280;
    const h = 420;
    const [cv, g] = canvasFor(w, h, d);
    const cx = w / 2;
    const cy = h - 72;
    const stone = pal.night ? '#7d7a86' : '#d9cdb6';
    const stoneDark = shade(stone, -0.36);
    // steps of the plinth
    box(g, cx, cy, 3.6, 0, 6, shade(stone, -0.08), shade(stone, 0.06));
    box(g, cx, cy, 3.0, 6, 12, shade(stone, -0.04), shade(stone, 0.1));
    // the shaft
    const H = 214;
    const top = box(g, cx, cy, 2, 12, 12 + H, stone, null, -0.3);
    const base = square(cx, cy, 2, 12);
    // stone courses and quoins
    g.strokeStyle = alpha('#000', 0.12);
    g.lineWidth = 0.7;
    for (let z = 26; z < H; z += 14) {
      for (const [P0, P1] of [[base.L, base.B], [base.B, base.R]]) {
        g.beginPath();
        g.moveTo(P0[0], P0[1] - z);
        g.lineTo(P1[0], P1[1] - z);
        g.stroke();
      }
    }
    for (let z = 14, k = 0; z < H; z += 14, k++) {
      const q = k % 2 ? 7 : 11;
      g.fillStyle = alpha('#fff', pal.night ? 0.07 : 0.16);
      onFace(g, base.L, base.B, () => g.fillRect(0, z, q, 13));
      g.fillStyle = alpha('#000', 0.1);
      onFace(g, base.B, base.R, (len) => g.fillRect(len - q, z, q, 13));
    }
    // door and slit windows
    onFace(g, base.L, base.B, (len) => {
      g.fillStyle = shade(stone, -0.55);
      g.beginPath();
      g.moveTo(len / 2 - 9, 0);
      g.lineTo(len / 2 - 9, 22);
      g.arc(len / 2, 22, 9, Math.PI, 0, true);
      g.lineTo(len / 2 + 9, 0);
      g.fill();
      g.fillStyle = pal.night ? pal.window : pal.windowOff;
      for (const z of [70, 110]) g.fillRect(len / 2 - 2.5, z, 5, 14);
    });
    onFace(g, base.B, base.R, (len) => {
      g.fillStyle = pal.night ? mix(pal.window, '#000', 0.25) : shade(pal.windowOff, -0.1);
      for (const z of [70, 110]) g.fillRect(len / 2 - 2.5, z, 5, 14);
    });
    // clock faces and the belfry above them
    onFace(g, base.L, base.B, (len) => clockFace(g, len, 166, pal));
    onFace(g, base.B, base.R, (len) => {
      clockFace(g, len, 166, pal);
      g.fillStyle = alpha('#000', 0.28);
      g.beginPath();
      g.arc(len / 2, 166, 17.2, 0, TAU);
      g.fill();
    });
    for (const [P0, P1, dark] of [[base.L, base.B, 0], [base.B, base.R, 1]]) {
      onFace(g, P0, P1, (len) => {
        for (const u of [0.3, 0.7]) {
          g.fillStyle = dark ? '#120f18' : '#1b1722';
          g.beginPath();
          g.moveTo(len * u - 6, 192);
          g.lineTo(len * u - 6, 208);
          g.arc(len * u, 208, 6, Math.PI, 0, true);
          g.lineTo(len * u + 6, 192);
          g.fill();
        }
      });
    }
    // cornice and the copper pyramid roof
    box(g, cx, cy - 12 - H, 2.25, 0, 7, shade(stone, 0.06), shade(stone, 0.1));
    const rb = square(cx, cy - 12 - H - 7, 2.25);
    const apex = [cx, cy - 12 - H - 7 - 86];
    g.fillStyle = ex.copper;
    poly(g, [rb.L, rb.B, apex]);
    g.fill();
    g.fillStyle = ex.copperDark;
    poly(g, [rb.B, rb.R, apex]);
    g.fill();
    g.strokeStyle = alpha('#fff', 0.14);
    g.lineWidth = 0.8;
    for (let t = 0.2; t < 1; t += 0.2) {
      g.beginPath();
      g.moveTo(rb.L[0] + (apex[0] - rb.L[0]) * t, rb.L[1] + (apex[1] - rb.L[1]) * t);
      g.lineTo(rb.B[0] + (apex[0] - rb.B[0]) * t, rb.B[1] + (apex[1] - rb.B[1]) * t);
      g.stroke();
    }
    // finial and weathervane
    g.strokeStyle = '#2a2430';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(apex[0], apex[1]);
    g.lineTo(apex[0], apex[1] - 20);
    g.stroke();
    g.fillStyle = '#c9a24e';
    g.beginPath();
    g.arc(apex[0], apex[1] - 6, 2.4, 0, TAU);
    g.fill();
    poly(g, [[apex[0], apex[1] - 20], [apex[0] + 12, apex[1] - 17], [apex[0], apex[1] - 14]]);
    g.fill();
    void top;
    void stoneDark;
    return { canvas: cv, w, h, ax: cx, ay: cy, faces: [[-32, -162], [32, -162]] };
  });
}

/* ── lighthouse (3 x 3 tiles) ───────────────────────────────────── */

export function lighthouseSprite(pal, key, d) {
  return cached(`l:${key}:${d}`, () => {
    const ex = extraOf(pal);
    const w = 200;
    const h = 330;
    const [cv, g] = canvasFor(w, h, d);
    const cx = w / 2;
    const cy = h - 54;
    const rock = pal.quay[1];
    // a round stone base
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath();
    g.ellipse(cx + 10, cy + 3, K[0] * 1.3, K[1] * 1.3, 0, 0, TAU);
    g.fill();
    frustum(g, cx, cy, 1.25, 1.2, 0, 12, shade(rock, 0.05), shade(rock, -0.5));
    g.fillStyle = shade(rock, 0.14);
    g.beginPath();
    isoEllipse(g, cx, cy - 12, 1.2);
    g.fill();
    // the tower, in white and red bands
    const H = 196;
    const rAt = (z) => 0.62 - (z / H) * 0.2;
    const bands = [[0, 38, ex.whitewash], [38, 76, ex.red], [76, 118, ex.whitewash], [118, 156, ex.red], [156, H, ex.whitewash]];
    for (const [z0, z1, col] of bands) frustum(g, cx, cy - 12, rAt(z0), rAt(z1), z0, z1, col, shade(col, -0.55));
    // small windows up the tower
    g.fillStyle = pal.night ? pal.window : pal.windowOff;
    for (const z of [52, 98, 140]) g.fillRect(cx - 10, cy - 12 - z, 4, 7);
    // gallery, lantern room and dome
    const zt = cy - 12 - H;
    frustum(g, cx, zt, 0.6, 0.6, 0, 5, '#3b3744', '#16141c');
    g.fillStyle = '#4a4553';
    g.beginPath();
    isoEllipse(g, cx, zt - 5, 0.6);
    g.fill();
    g.strokeStyle = '#1a1820';
    g.lineWidth = 0.9;
    for (let k = 0; k <= 12; k++) {
      const a = Math.PI * (k / 12);
      const px = cx - Math.cos(a) * K[0] * 0.58;
      const py = zt - 5 + Math.sin(a) * K[1] * 0.58;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px, py - 9);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(cx, zt - 14, K[0] * 0.58, K[1] * 0.58, 0, 0, Math.PI);
    g.stroke();
    const glass = pal.night ? '#ffe6a8' : '#cfe3ee';
    frustum(g, cx, zt - 5, 0.3, 0.3, 0, 22, glass, mix(glass, '#000', pal.night ? 0.2 : 0.35));
    g.strokeStyle = '#1a1820';
    g.lineWidth = 1;
    for (const u of [-0.6, 0, 0.6]) {
      g.beginPath();
      g.moveTo(cx + u * K[0] * 0.3, zt - 5);
      g.lineTo(cx + u * K[0] * 0.3, zt - 27);
      g.stroke();
    }
    frustum(g, cx, zt - 27, 0.34, 0.05, 0, 16, ex.red, shade(ex.red, -0.55));
    g.fillStyle = '#1a1820';
    g.beginPath();
    g.arc(cx, zt - 46, 3, 0, TAU);
    g.fill();
    return { canvas: cv, w, h, ax: cx, ay: cy, lamp: [0, -12 - H - 16] };
  });
}

/* ── windmill (3 x 3 tiles); the sails turn, so they are drawn live ── */

export function millSprite(pal, key, d) {
  return cached(`m:${key}:${d}`, () => {
    const ex = extraOf(pal);
    const w = 180;
    const h = 220;
    const [cv, g] = canvasFor(w, h, d);
    const cx = w / 2;
    const cy = h - 46;
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.ellipse(cx + 12, cy + 3, K[0] * 1.0, K[1] * 1.0, 0, 0, TAU);
    g.fill();
    const H = 112;
    frustum(g, cx, cy, 0.78, 0.5, 0, H, ex.whitewash, shade(ex.whitewash, -0.5));
    // brick footing
    frustum(g, cx, cy, 0.8, 0.77, 0, 12, pal.walls[0], shade(pal.walls[0], -0.5));
    // door and windows
    g.fillStyle = pal.shopPaint[0];
    g.fillRect(cx - 18, cy - 4 - 22 + K[1] * 0.5, 11, 20);
    g.fillStyle = pal.night ? pal.window : pal.windowOff;
    g.fillRect(cx - 14, cy - 66, 6, 9);
    g.fillRect(cx + 6, cy - 88, 5, 8);
    // the cap
    const zt = cy - H;
    frustum(g, cx, zt, 0.56, 0.1, 0, 30, pal.roofS[0], shade(pal.roofS[0], -0.5));
    return { canvas: cv, w, h, ax: cx, ay: cy, hub: [K[0] * 0.18, -H - 10] };
  });
}

/** Four lattice sails turning round the hub at (hx, hy), scaled by s. */
export function drawMillSails(ctx, hx, hy, s, a, pal) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.scale(s, s);
  ctx.transform(1, -0.18, 0, 1, 0, 0); // the sail plane faces down the +x+y diagonal
  const wood = pal.night ? '#5b4636' : '#7a5a40';
  const cloth = pal.night ? 'rgba(210,200,180,0.55)' : 'rgba(250,244,232,0.85)';
  for (let k = 0; k < 4; k++) {
    const an = a + (k * Math.PI) / 2;
    ctx.save();
    ctx.rotate(an);
    ctx.fillStyle = wood;
    ctx.fillRect(-1.3, 0, 2.6, 62);
    ctx.fillStyle = cloth;
    ctx.fillRect(1.3, 12, 13, 48);
    ctx.strokeStyle = wood;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let y = 16; y < 60; y += 7) {
      ctx.moveTo(1.3, y);
      ctx.lineTo(14.3, y);
    }
    ctx.moveTo(14.3, 12);
    ctx.lineTo(14.3, 60);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#2a2018';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Railings along the water side of a bridge tile. (cx, cy) is the tile centre. */
export function drawRailing(ctx, pal, cx, cy, sides) {
  const corners = { n: [[cx - TW / 2, cy], [cx, cy - TH / 2]], e: [[cx, cy - TH / 2], [cx + TW / 2, cy]], s: [[cx + TW / 2, cy], [cx, cy + TH / 2]], w: [[cx, cy + TH / 2], [cx - TW / 2, cy]] };
  const iron = pal.night ? '#26222e' : '#4a4352';
  ctx.strokeStyle = iron;
  for (const sd of sides) {
    const [a, b] = corners[sd];
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - 8);
    ctx.lineTo(b[0], b[1] - 8);
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.25) {
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 8);
    }
    ctx.stroke();
  }
}

/** The lighthouse beam: a soft wedge of light sweeping round the lantern. */
export function drawBeam(ctx, x, y, s, a, strength) {
  for (const off of [0, Math.PI]) {
    const an = a + off;
    const dx = Math.cos(an);
    const dy = Math.sin(an) * 0.5;
    const len = 520 * s;
    const g = ctx.createLinearGradient(x, y, x + dx * len, y + dy * len);
    g.addColorStop(0, `rgba(255,236,180,${0.42 * strength})`);
    g.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = g;
    const px = -dy * 0.18;
    const py = dx * 0.18;
    poly(ctx, [[x, y], [x + (dx + px) * len, y + (dy + py) * len], [x + (dx - px) * len, y + (dy - py) * len]]);
    ctx.fill();
  }
}
