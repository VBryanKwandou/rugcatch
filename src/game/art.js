// Rugcatch art: a harbour night market, painted in code. Every sprite here is original to Rugcatch.
// Static pieces (ground, houses, stalls, trees) are rendered once into cached canvases;
// anything that moves or flickers (lamps, boats, water, people) is drawn per frame.
import { MAP, MAP_W, MAP_H, mulberry32 } from '../shared/sim.js';
import { worldKind, TALL, WALKABLE } from '../shared/world.js';

export const TW = 64; // tile width in px
export const TH = 32; // tile height in px
export const RING = 3; // tiles of town and quay painted around the playable district

export const iso = (x, y) => [(x - y) * (TW / 2), (x + y) * (TH / 2)];

/* ── colour helpers ─────────────────────────────────────────────── */

const rgbCache = new Map();
function toRgb(c) {
  let v = rgbCache.get(c);
  if (v) return v;
  if (c[0] === 'r') {
    const m = c.match(/[\d.]+/g);
    v = [+m[0], +m[1], +m[2]];
  } else {
    const h = c.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((k) => k + k).join('') : h, 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  rgbCache.set(c, v);
  return v;
}

export function mix(a, b, t) {
  const A = toRgb(a);
  const B = toRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}
export const shade = (c, amt) => (amt >= 0 ? mix(c, '#ffffff', amt) : mix(c, '#000000', -amt));
export function alpha(c, a) {
  const A = toRgb(c);
  return `rgba(${A[0]},${A[1]},${A[2]},${a})`;
}

/* ── palettes ───────────────────────────────────────────────────── */

export const PALETTES = {
  night: {
    night: true,
    skyTop: '#04071a', skyMid: '#0d1432', skyLow: '#221f47', horizon: '#3a2a4c',
    fog: '#1b1e3b',
    ink: '#0b0a16',
    stone: ['#4b4c64', '#43445b', '#51526c', '#3e3f56', '#47485f'],
    grout: '#212238', stoneHi: 'rgba(170,184,236,0.13)',
    plaza: ['#5e5469', '#584e64', '#635970', '#554b60'], plazaJoint: '#342e44',
    mosaic: ['#8b6a44', '#c9a463', '#3f6871', '#8a4343'],
    wood: ['#6f503a', '#644733', '#79583f', '#5b402e'], woodDark: '#281c13',
    curb: '#6d6e86', quay: ['#5d5f76', '#55576d', '#626480'],
    water: '#0e2a45', waterDeep: '#050f22', waterHi: '#3a6fa0',
    walls: ['#8f4c3d', '#b58b4d', '#406d6a', '#c3b190', '#506686', '#6d5169', '#9c6b4f', '#5e6c53'],
    trim: '#dad0bb',
    shutters: ['#2f5e51', '#3c507b', '#7b3535', '#8b6b2b'],
    shopPaint: ['#24443a', '#5a2424', '#232f4f', '#4a3a22'],
    roofT: ['#7b3b2b', '#5e2c20'], roofS: ['#343c4c', '#262c39'], flatRoof: '#4c4a58',
    window: '#ffbd5c', windowCore: '#fff3cc', windowOff: '#141a30', windowSky: 'rgba(150,172,240,0.20)',
    shopGlow: '#ffcb72',
    leaf: ['#1d4839', '#275846', '#32684f'], leafHi: '#52906d', blossom: ['#c4769a', '#dd96b2', '#f0c0d2'],
    lampGlow: 'rgba(255,176,90,',
    moon: '#f4ead3',
    faceShade: 'rgba(8,10,34,0.46)',
    shadowAlpha: 0.36,
    tint: 'rgba(10,14,46,0.40)',
    paper: '#f4eada', paperEdge: '#c9b996',
    skin: ['#e8b896', '#c98d68', '#9c6646', '#f1cdb0', '#7a4c33'],
    lightK: 1,
  },
  dusk: {
    night: false,
    skyTop: '#8a96c8', skyMid: '#e7b5a7', skyLow: '#f8d39c', horizon: '#ffe2ae',
    fog: '#dcc8c0',
    ink: '#2b2236',
    stone: ['#b9b5c4', '#b0acbc', '#c1bdcb', '#aaa6b6', '#b5b1c0'],
    grout: '#8e899d', stoneHi: 'rgba(255,242,220,0.34)',
    plaza: ['#dbc9b0', '#d3c0a6', '#e1d0b8', '#cebba1'], plazaJoint: '#a99880',
    mosaic: ['#a6713f', '#d9aa5b', '#4f8b93', '#a54e44'],
    wood: ['#a97e5a', '#9c7252', '#b48861', '#926b4b'], woodDark: '#5c402c',
    curb: '#dcd7e2', quay: ['#c9c4d2', '#c0bbca', '#d0cbd8'],
    water: '#4f84af', waterDeep: '#2b5a88', waterHi: '#bfdcf0',
    walls: ['#d5836b', '#e1b262', '#609f99', '#e9d9b9', '#7e98c0', '#a77ea4', '#ca9069', '#90a17b'],
    trim: '#fcf4e4',
    shutters: ['#3f7e6d', '#4e689d', '#a74b43', '#b98b3b'],
    shopPaint: ['#2f5e4f', '#7e3431', '#33467a', '#6d5530'],
    roofT: ['#a6513b', '#8a412d'], roofS: ['#56617b', '#46506a'], flatRoof: '#8b8597',
    window: '#ffe1a2', windowCore: '#fff7e3', windowOff: '#5d698e', windowSky: 'rgba(255,232,205,0.48)',
    shopGlow: '#ffe2a2',
    leaf: ['#4a8560', '#57956c', '#64a477'], leafHi: '#a2d38f', blossom: ['#e399b7', '#f1b6cc', '#fad8e4'],
    lampGlow: 'rgba(255,205,130,',
    moon: '#fff2c9',
    faceShade: 'rgba(70,44,96,0.22)',
    shadowAlpha: 0.24,
    tint: 'rgba(255,168,108,0.07)',
    paper: '#fffaf0', paperEdge: '#d8caae',
    skin: ['#e8b896', '#c98d68', '#9c6646', '#f1cdb0', '#7a4c33'],
    lightK: 0.32,
  },
};

/* ── geometry helpers ───────────────────────────────────────────── */

const lerp = (a, b, t) => a + (b - a) * t;
const lp = (A, B, t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
const add = (p, d) => [p[0] + d[0], p[1] + d[1]];
export function poly(ctx, pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, pts[i][0], pts[i][1]);
  ctx.closePath();
}
export function diamond(cx, cy, w = TW, h = TH) {
  return [[cx, cy - h / 2], [cx + w / 2, cy], [cx, cy + h / 2], [cx - w / 2, cy]];
}
// point on a wall face: t runs along the bottom edge P0 -> P1, z is height in px
const fp = (P0, P1, t, z) => [lerp(P0[0], P1[0], t), lerp(P0[1], P1[1], t) - z];
const faceQuad = (P0, P1, t0, t1, z0, z1) => [fp(P0, P1, t0, z1), fp(P0, P1, t1, z1), fp(P0, P1, t1, z0), fp(P0, P1, t0, z0)];
// screen offset of a world step of k tiles along +x or +y
const offX = (k) => [(TW / 2) * k, (TH / 2) * k];
const offY = (k) => [-(TW / 2) * k, (TH / 2) * k];
// point inside a tile: u along +x, v along +y (0..1); (cx, cy) is the tile centre
export const tp = (cx, cy, u, v) => [cx + (u - v) * (TW / 2), cy - TH / 2 + (u + v) * (TH / 2)];

/* ── the map, inside and out ────────────────────────────────────── */

// While a chunk of the island is painted, its tiles are looked up from a small grid
// filled once (see setKindLookup) instead of being worked out again for every neighbour.
let kindLookup = null;
export function setKindLookup(fn) {
  kindLookup = fn;
}

/** Tile code at (x, y): the district, the band of town round it, or the island beyond. */
export function tileKind(x, y) {
  return kindLookup ? kindLookup(x, y) : worldKind(x, y);
}
const isTall = (k) => TALL.has(k);
export const walkAt = (x, y) => WALKABLE.has(tileKind(x, y));
const ringDist = (x, y) => Math.max(-x, -y, x - (MAP_W - 1), y - (MAP_H - 1), 0);

function blockId(x, y) {
  // cells of the same 2x2 block share colour and height, so a block reads as one house
  return Math.floor(x / 2) * 31 + Math.floor(y / 2) * 17;
}

/** Deterministic look of one building cell. */
export function cellInfo(x, y) {
  const rb = mulberry32(blockId(x, y) * 977 + 13);
  const floors = 2 + Math.floor(rb() * 2) + (rb() > 0.84 ? 1 : 0);
  return {
    floors,
    H: floors * 26 + 8,
    wall: Math.floor(rb() * 8),
    flat: rb() < 0.22,
    terracotta: rb() < 0.62,
    brick: rb() < 0.36,
    shutter: Math.floor(rb() * 4),
    paint: Math.floor(rb() * 4),
  };
}

function ringHeight(x, y) {
  const rb = mulberry32(Math.floor(x / 2) * 57 + Math.floor(y / 2) * 89 + 4242);
  return 30 + Math.floor(rb() * 3) * 24;
}

/* ── ground ─────────────────────────────────────────────────────── */

export function drawCobbles(ctx, pal, cx, cy, rnd, fog, n = 4) {
  const d = diamond(cx, cy);
  ctx.save();
  poly(ctx, d);
  ctx.fillStyle = fog ? mix(pal.grout, pal.fog, fog) : pal.grout;
  ctx.fill();
  ctx.clip();
  const rx = (TW / n) * 0.42;
  const ry = (TH / n) * 0.44;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const u = (i + 0.5 + (rnd() - 0.5) * 0.2) / n;
      const v = (j + 0.5 + (rnd() - 0.5) * 0.2) / n;
      const [sx, sy] = tp(cx, cy, u, v);
      const col = pal.stone[Math.floor(rnd() * pal.stone.length)];
      ctx.fillStyle = fog ? mix(col, pal.fog, fog) : col;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx * (0.92 + rnd() * 0.16), ry * (0.9 + rnd() * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
      if (!fog) {
        ctx.strokeStyle = pal.stoneHi;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 0.5, rx * 0.78, ry * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function drawFlagstones(ctx, pal, cx, cy, rnd) {
  ctx.fillStyle = pal.plazaJoint;
  poly(ctx, diamond(cx, cy));
  ctx.fill();
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const c = tp(cx, cy, (i + 0.5) / 2, (j + 0.5) / 2);
      const col = pal.plaza[Math.floor(rnd() * pal.plaza.length)];
      ctx.fillStyle = col;
      poly(ctx, diamond(c[0], c[1], TW / 2 - 2.4, TH / 2 - 1.2));
      ctx.fill();
      // worn centre and a bevelled edge
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      poly(ctx, diamond(c[0], c[1] - 0.6, TW / 2 - 9, TH / 2 - 5));
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.05)';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(c[0] + (rnd() - 0.5) * 18, c[1] + (rnd() - 0.5) * 7, 1.6, 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawPlanks(ctx, pal, cx, cy, rnd) {
  ctx.fillStyle = pal.woodDark;
  poly(ctx, diamond(cx, cy));
  ctx.fill();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const u0 = i / n + 0.012;
    const u1 = (i + 1) / n - 0.012;
    const col = pal.wood[Math.floor(rnd() * pal.wood.length)];
    ctx.fillStyle = col;
    poly(ctx, [tp(cx, cy, u0, 0.01), tp(cx, cy, u1, 0.01), tp(cx, cy, u1, 0.99), tp(cx, cy, u0, 0.99)]);
    ctx.fill();
    // grain
    ctx.strokeStyle = alpha(pal.woodDark, 0.32);
    ctx.lineWidth = 0.6;
    for (let g = 0; g < 2; g++) {
      const u = lerp(u0, u1, 0.3 + g * 0.4 + (rnd() - 0.5) * 0.1);
      ctx.beginPath();
      const a = tp(cx, cy, u, 0.05);
      const b = tp(cx, cy, u + (rnd() - 0.5) * 0.02, 0.95);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    // nails
    ctx.fillStyle = alpha(pal.ink, 0.55);
    for (const v of [0.1, 0.9]) {
      const p = tp(cx, cy, (u0 + u1) / 2, v);
      ctx.fillRect(p[0] - 0.6, p[1] - 0.4, 1.2, 0.9);
    }
  }
  // a light catch along the top edge of each plank
  ctx.strokeStyle = 'rgba(255,230,190,0.07)';
  ctx.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n + 0.02;
    const a = tp(cx, cy, u, 0.02);
    const b = tp(cx, cy, u, 0.98);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
}

export function drawQuay(ctx, pal, cx, cy, rnd, fog) {
  ctx.fillStyle = mix(pal.grout, pal.fog, fog);
  poly(ctx, diamond(cx, cy));
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const u0 = i / 3 + 0.02;
      const u1 = (i + 1) / 3 - 0.02;
      const v0 = j / 2 + 0.03;
      const v1 = (j + 1) / 2 - 0.03;
      ctx.fillStyle = mix(pal.quay[Math.floor(rnd() * pal.quay.length)], pal.fog, fog);
      poly(ctx, [tp(cx, cy, u0, v0), tp(cx, cy, u1, v0), tp(cx, cy, u1, v1), tp(cx, cy, u0, v1)]);
      ctx.fill();
    }
  }
}

export function drawManhole(ctx, pal, cx, cy) {
  ctx.fillStyle = mix(pal.grout, pal.ink, 0.35);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 9, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = alpha(pal.curb, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = alpha(pal.curb, 0.32);
  ctx.lineWidth = 0.7;
  for (let k = -8; k <= 8; k += 2.6) {
    ctx.beginPath();
    ctx.moveTo(cx + k - 4, cy - 5);
    ctx.lineTo(cx + k + 4, cy + 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMosaic(ctx, pal, ox, oy) {
  const [mx, my] = iso(9, 6);
  const cx = mx + ox;
  const cy = my + oy;
  const W = (wx, wy) => [cx + (wx - wy) * (TW / 2), cy + (wx + wy) * (TH / 2)];
  const ell = (r) => [45.25 * r, 22.63 * r];
  const ring = (r, col) => {
    const [a, b] = ell(r);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, cy, a, b, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  ring(1.55, shade(pal.mosaic[0], -0.15));
  ring(1.45, pal.mosaic[0]);
  ring(1.3, shade(pal.plaza[0], 0.08));
  // tesserae speckle inside the outer band
  const rnd = mulberry32(99);
  for (let k = 0; k < 90; k++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.32 + rnd() * 0.12;
    const p = W(Math.cos(a) * r, Math.sin(a) * r);
    ctx.fillStyle = alpha(pal.mosaic[1 + (k % 3)], 0.55);
    ctx.fillRect(p[0] - 0.8, p[1] - 0.5, 1.6, 1);
  }
  // compass star: each arm split into a lit and a shaded half
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const len = k % 2 ? 0.82 : 1.18;
    const tip = W(Math.cos(a) * len, Math.sin(a) * len);
    const l = W(Math.cos(a - Math.PI / 8) * 0.34, Math.sin(a - Math.PI / 8) * 0.34);
    const r2 = W(Math.cos(a + Math.PI / 8) * 0.34, Math.sin(a + Math.PI / 8) * 0.34);
    const col = k % 2 ? pal.mosaic[2] : pal.mosaic[1];
    ctx.fillStyle = shade(col, 0.12);
    poly(ctx, [[cx, cy], l, tip]);
    ctx.fill();
    ctx.fillStyle = shade(col, -0.22);
    poly(ctx, [[cx, cy], tip, r2]);
    ctx.fill();
  }
  ring(0.17, pal.mosaic[3]);
  ring(0.08, shade(pal.mosaic[1], 0.2));
}

// Darkens the ground where a wall meets it: the strip along the back edges of a tile.
export function drawAO(ctx, pal, x, y, cx, cy) {
  const dark = pal.night ? 0.42 : 0.26;
  const edges = [];
  if (isTall(tileKind(x, y - 1))) edges.push([tp(cx, cy, 0.5, 0), offY(0.42)]);
  if (isTall(tileKind(x - 1, y))) edges.push([tp(cx, cy, 0, 0.5), offX(0.42)]);
  if (!edges.length) return;
  ctx.save();
  poly(ctx, diamond(cx, cy));
  ctx.clip();
  for (const [m, d] of edges) {
    const g = ctx.createLinearGradient(m[0], m[1], m[0] + d[0], m[1] + d[1]);
    g.addColorStop(0, `rgba(0,0,0,${dark})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - TW / 2, cy - TH / 2, TW, TH);
  }
  ctx.restore();
}

// Land that meets water gets a visible edge: timber with pilings for docks, stone for the quay.
export function drawWaterEdge(ctx, pal, x, y, cx, cy, fog) {
  const k = tileKind(x, y);
  const wood = k === 'D';
  const faces = [];
  if (tileKind(x, y + 1) === 'W') faces.push([tp(cx, cy, 0, 1), tp(cx, cy, 1, 1), 0]);
  if (tileKind(x + 1, y) === 'W') faces.push([tp(cx, cy, 1, 1), tp(cx, cy, 1, 0), 1]);
  const segs = [];
  for (const [P0, P1, side] of faces) {
    const depth = wood ? 6 : 10;
    const baseCol = wood ? pal.wood[1] : pal.quay[0];
    const g = ctx.createLinearGradient(0, Math.min(P0[1], P1[1]), 0, Math.max(P0[1], P1[1]) + depth);
    g.addColorStop(0, mix(shade(baseCol, side ? -0.32 : -0.12), pal.fog, fog));
    g.addColorStop(1, mix(shade(baseCol, -0.6), pal.fog, fog));
    ctx.fillStyle = g;
    poly(ctx, [P0, P1, [P1[0], P1[1] + depth], [P0[0], P0[1] + depth]]);
    ctx.fill();
    if (wood) {
      for (const t of [0.2, 0.8]) {
        const p = lp(P0, P1, t);
        const pg = ctx.createLinearGradient(0, p[1], 0, p[1] + depth + 16);
        pg.addColorStop(0, mix(pal.woodDark, pal.fog, fog));
        pg.addColorStop(0.55, alpha(pal.woodDark, 0.8));
        pg.addColorStop(1, alpha(pal.woodDark, 0));
        ctx.fillStyle = pg;
        ctx.fillRect(p[0] - 2, p[1] + 1, 4, depth + 16);
      }
    } else {
      ctx.strokeStyle = alpha(pal.ink, 0.25);
      ctx.lineWidth = 0.7;
      for (const z of [depth / 2]) {
        ctx.beginPath();
        ctx.moveTo(P0[0], P0[1] + z);
        ctx.lineTo(P1[0], P1[1] + z);
        ctx.stroke();
      }
      for (let t = 0.12; t < 1; t += 0.25) {
        const p = lp(P0, P1, t);
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] + (t * 4 > 1 ? 0 : depth / 2));
        ctx.lineTo(p[0], p[1] + depth / 2);
        ctx.stroke();
      }
    }
    // dark wet line where the water laps the edge
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(P0[0], P0[1] + depth);
    ctx.lineTo(P1[0], P1[1] + depth);
    ctx.stroke();
    segs.push([P0[0], P0[1] + depth, P1[0], P1[1] + depth]);
  }
  return segs;
}

export function drawCurbs(ctx, pal, x, y, cx, cy) {
  if (tileKind(x, y) !== '.') return;
  const plaza = (k) => k === 'P' || k === 'S' || k === 'T';
  const lines = [];
  if (plaza(tileKind(x, y - 1))) lines.push([tp(cx, cy, 0, 0), tp(cx, cy, 1, 0)]);
  if (plaza(tileKind(x - 1, y))) lines.push([tp(cx, cy, 0, 0), tp(cx, cy, 0, 1)]);
  if (plaza(tileKind(x, y + 1))) lines.push([tp(cx, cy, 0, 1), tp(cx, cy, 1, 1)]);
  if (plaza(tileKind(x + 1, y))) lines.push([tp(cx, cy, 1, 0), tp(cx, cy, 1, 1)]);
  for (const [a, b] of lines) {
    ctx.strokeStyle = shade(pal.curb, 0.1);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] + 1.4);
    ctx.lineTo(b[0], b[1] + 1.4);
    ctx.stroke();
  }
}

/* ring houses: the town beyond the district, fading into the night haze */
function drawRingHouse(ctx, pal, x, y, cx, cy, fog) {
  const rb = mulberry32(Math.floor(x / 2) * 57 + Math.floor(y / 2) * 89 + 4242);
  const r = mulberry32(x * 131 + y * 71 + 999);
  const H = ringHeight(x, y);
  rb();
  const wall = pal.walls[Math.floor(rb() * pal.walls.length)];
  const roof = rb() < 0.6 ? pal.roofT[0] : pal.roofS[0];
  const flat = rb() < 0.4;
  const L = [cx - TW / 2, cy];
  const B = [cx, cy + TH / 2];
  const R = [cx + TW / 2, cy];
  const T = [cx, cy - TH / 2];
  const up = (p, z = H) => [p[0], p[1] - z];
  ctx.fillStyle = mix(wall, pal.fog, fog);
  poly(ctx, [up(L), up(B), B, L]);
  ctx.fill();
  ctx.fillStyle = mix(shade(wall, pal.night ? -0.42 : -0.2), pal.fog, fog);
  poly(ctx, [up(B), up(R), R, B]);
  ctx.fill();
  for (let f = 0; f * 24 + 16 < H; f++) {
    for (const [P0, P1] of [[L, B], [B, R]]) {
      for (const tc of [0.3, 0.7]) {
        const lit = r() < (pal.night ? 0.5 : 0.12);
        ctx.fillStyle = lit ? mix(pal.window, pal.fog, fog * 0.45) : mix(pal.windowOff, pal.fog, fog);
        poly(ctx, faceQuad(P0, P1, tc - 0.075, tc + 0.075, f * 24 + 8, f * 24 + 17));
        ctx.fill();
      }
    }
  }
  const top = [up(T), up(R), up(B), up(L)];
  if (flat) {
    ctx.fillStyle = mix(pal.flatRoof, pal.fog, fog);
    poly(ctx, top);
    ctx.fill();
  } else {
    const rh = 15;
    const rA = [(top[3][0] + top[0][0]) / 2, (top[3][1] + top[0][1]) / 2 - rh];
    const rB = [(top[2][0] + top[1][0]) / 2, (top[2][1] + top[1][1]) / 2 - rh];
    ctx.fillStyle = mix(shade(roof, -0.3), pal.fog, fog);
    poly(ctx, [rA, rB, top[1], top[0]]);
    ctx.fill();
    ctx.fillStyle = mix(shade(wall, -0.35), pal.fog, fog);
    poly(ctx, [top[2], top[1], rB]);
    ctx.fill();
    ctx.fillStyle = mix(roof, pal.fog, fog);
    poly(ctx, [top[3], top[2], rB, rA]);
    ctx.fill();
  }
}

/**
 * Paints the whole ground layer once: the ring of town and quay around the district,
 * cobbles, plaza flagstones and mosaic, timber docks with pilings, curbs, manholes,
 * puddles, ambient occlusion along walls and soft moon shadows. Water stays transparent,
 * the live sea is drawn underneath it every frame.
 * Returns the puddles and shoreline segments for per-frame effects.
 */
export function drawGround(ctx, pal, ox, oy, opts = {}) {
  // ring: false paints the district alone, for the free walk where the island is drawn around it
  const withRing = opts.ring !== false;
  const rnd = mulberry32(7);
  const puddles = [];
  const shore = [];
  const center = (x, y) => {
    const [sx, sy] = iso(x + 0.5, y + 0.5);
    return [sx + ox, sy + oy];
  };
  // 1. the ring, far to near so houses overlap correctly
  const ring = [];
  for (let y = -RING; y < MAP_H && withRing; y++) {
    for (let x = -RING; x < MAP_W + RING; x++) {
      if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) continue;
      ring.push([x, y]);
    }
  }
  ring.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  for (const [x, y] of ring) {
    const k = tileKind(x, y);
    if (k === 'W') continue;
    const fog = Math.min(0.82, 0.3 + 0.19 * (ringDist(x, y) - 1));
    const [cx, cy] = center(x, y);
    const r = mulberry32(x * 131 + y * 71 + 999);
    if (k === 'Q') drawQuay(ctx, pal, cx, cy, r, fog);
    else drawCobbles(ctx, pal, cx, cy, r, fog, 3);
  }
  // 2. district ground
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const c = MAP[y][x];
      if (c === 'W') continue;
      const [cx, cy] = center(x, y);
      if (c === 'D') drawPlanks(ctx, pal, cx, cy, rnd);
      else if (c === 'P' || c === 'S' || c === 'T') drawFlagstones(ctx, pal, cx, cy, rnd);
      else drawCobbles(ctx, pal, cx, cy, rnd, 0);
      if (c === '.') {
        const tr = mulberry32(x * 53 + y * 91 + 3);
        const roll = tr();
        if (roll < 0.06) drawManhole(ctx, pal, cx + (tr() - 0.5) * 8, cy + (tr() - 0.5) * 3);
        else if (roll < 0.15 && y < 13) {
          const jx = (tr() - 0.5) * 0.4;
          const jy = (tr() - 0.5) * 0.4;
          const [px, py] = iso(x + 0.5 + jx, y + 0.5 + jy);
          const rx = 9 + tr() * 6;
          const g = ctx.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rx);
          g.addColorStop(0, alpha(mix(pal.water, pal.grout, 0.35), 0.95));
          g.addColorStop(0.75, alpha(mix(pal.water, pal.grout, 0.55), 0.8));
          g.addColorStop(1, alpha(pal.grout, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, rx, rx * 0.46, 0, 0, Math.PI * 2);
          ctx.fill();
          puddles.push({ x: x + 0.5 + jx, y: y + 0.5 + jy, rx });
        }
      }
    }
  }
  drawMosaic(ctx, pal, ox, oy);
  // 3. edges, curbs and ambient occlusion
  const pad = withRing ? RING : 0;
  for (let y = -pad; y < MAP_H; y++) {
    for (let x = -pad; x < MAP_W + pad; x++) {
      const k = tileKind(x, y);
      if (k === 'W' || isTall(k)) continue;
      const [cx, cy] = center(x, y);
      const fog = x >= 0 && y >= 0 && x < MAP_W && y < MAP_H ? 0 : Math.min(0.82, 0.3 + 0.19 * (ringDist(x, y) - 1));
      for (const s of drawWaterEdge(ctx, pal, x, y, cx, cy, fog)) shore.push(s.map((v, i) => (i % 2 ? v - oy : v - ox)));
      drawCurbs(ctx, pal, x, y, cx, cy);
      drawAO(ctx, pal, x, y, cx, cy);
    }
  }
  // 4. soft moon shadows, falling toward +x
  drawShadows(ctx, pal, ox, oy, pad);
  // 5. ring houses last among the ground pieces: they stand on the tiles drawn above
  for (const [x, y] of ring) {
    if (tileKind(x, y) !== 'H') continue;
    const fog = Math.min(0.82, 0.3 + 0.19 * (ringDist(x, y) - 1));
    const [cx, cy] = center(x, y);
    drawRingHouse(ctx, pal, x, y, cx, cy, fog);
  }
  return { puddles, shore };
}

function drawShadows(ctx, pal, ox, oy, pad = RING) {
  const cv = document.createElement('canvas');
  cv.width = ctx.canvas.width;
  cv.height = ctx.canvas.height;
  const sx = cv.getContext('2d');
  sx.setTransform(ctx.getTransform());
  sx.fillStyle = '#000';
  const W = (wx, wy) => {
    const [a, b] = iso(wx, wy);
    return [a + ox, b + oy];
  };
  const rect = (x0, y0, x1, y1) => {
    poly(sx, [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)]);
    sx.fill();
  };
  for (let y = -pad; y < MAP_H; y++) {
    for (let x = -pad; x < MAP_W + pad; x++) {
      const k = tileKind(x, y);
      if (k === 'B') rect(x, y, x + 1 + Math.min(1.7, cellInfo(x, y).H / 46), y + 1);
      else if (k === 'H') rect(x, y, x + 1 + Math.min(1.4, ringHeight(x, y) / 46), y + 1);
      else if (k === 'S') rect(x + 0.14, y + 0.14, x + 1.35, y + 0.86);
      else if (k === 'T') {
        const [cx, cy] = W(x + 1.05, y + 0.55);
        sx.beginPath();
        sx.ellipse(cx, cy, 45.25 * 0.62, 22.63 * 0.62, 0, 0, Math.PI * 2);
        sx.fill();
      }
    }
  }
  for (const [lx, ly] of LAMPS) {
    poly(sx, [W(lx + 0.13, ly + 0.12), W(lx + 1.25, ly + 0.12), W(lx + 1.25, ly + 0.18), W(lx + 0.13, ly + 0.18)]);
    sx.fill();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = pal.shadowAlpha;
  if ('filter' in ctx) ctx.filter = 'blur(2px)';
  ctx.drawImage(cv, 0, 0);
  ctx.restore();
}

/* ── buildings ──────────────────────────────────────────────────── */

const cache = new Map();

function drawFace(ctx, pal, P0, P1, H, wallC, shaded, info, r) {
  const pts = [[P0[0], P0[1] - H], [P1[0], P1[1] - H], P1, P0];
  ctx.fillStyle = wallC;
  poly(ctx, pts);
  ctx.fill();
  ctx.save();
  poly(ctx, pts);
  ctx.clip();
  const minX = Math.min(P0[0], P1[0]);
  const maxX = Math.max(P0[0], P1[0]);
  const top = Math.min(P0[1], P1[1]) - H;
  const bot = Math.max(P0[1], P1[1]);
  if (info.brick) {
    ctx.strokeStyle = alpha(pal.ink, 0.13);
    ctx.lineWidth = 0.55;
    let row = 0;
    for (let z = 4; z < H; z += 4.4, row++) {
      const a = fp(P0, P1, 0, z);
      const b = fp(P0, P1, 1, z);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      for (let t = (row % 2) * 0.055; t < 1; t += 0.11) {
        const c = fp(P0, P1, t, z);
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(c[0], c[1] - 4.4);
      }
      ctx.stroke();
    }
  } else {
    for (let k = 0; k < 46; k++) {
      const p = fp(P0, P1, r(), r() * H);
      ctx.fillStyle = k % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(p[0], p[1], 1.2, 1.2);
    }
  }
  // light falls off toward the street, darkest where the wall meets the cobbles
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.6, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = g;
  ctx.fillRect(minX - 2, top - 2, maxX - minX + 4, bot - top + 4);
  if (shaded) {
    ctx.fillStyle = pal.faceShade;
    ctx.fillRect(minX - 2, top - 2, maxX - minX + 4, bot - top + 4);
  }
  // floor cornices and the stone plinth
  for (let f = 1; f < info.floors; f++) {
    ctx.fillStyle = shaded ? shade(pal.trim, -0.42) : shade(pal.trim, -0.08);
    poly(ctx, faceQuad(P0, P1, 0, 1, f * 26 - 0.6, f * 26 + 1.4));
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    poly(ctx, faceQuad(P0, P1, 0, 1, f * 26 - 2, f * 26 - 0.6));
    ctx.fill();
  }
  ctx.fillStyle = shade(wallC, shaded ? -0.55 : -0.35);
  poly(ctx, faceQuad(P0, P1, 0, 1, 0, 4));
  ctx.fill();
  // corner quoins
  ctx.fillStyle = shaded ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)';
  for (let z = 4; z < H - 4; z += 7) {
    poly(ctx, faceQuad(P0, P1, 0, 0.05 + ((z / 7) % 2) * 0.03, z, z + 5.5));
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = alpha(pal.ink, 0.5);
  ctx.lineWidth = 0.9;
  poly(ctx, pts);
  ctx.stroke();
}

function drawWindow(ctx, pal, P0, P1, tc, z, w, h, lit, shaded, o) {
  const t0 = tc - w / 2;
  const t1 = tc + w / 2;
  const fw = 0.022;
  const trim = shaded ? shade(pal.trim, -0.42) : pal.trim;
  if (o.shutter) {
    const sc = shaded ? shade(o.shutter, -0.35) : o.shutter;
    for (const [a, b] of [[t0 - fw - 0.072, t0 - fw], [t1 + fw, t1 + fw + 0.072]]) {
      ctx.fillStyle = sc;
      poly(ctx, faceQuad(P0, P1, a, b, z - 0.5, z + h + 0.5));
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 0.5;
      for (let k = 1; k < 5; k++) {
        const p = fp(P0, P1, a, z + (h * k) / 5);
        const q = fp(P0, P1, b, z + (h * k) / 5);
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = trim;
  poly(ctx, faceQuad(P0, P1, t0 - fw, t1 + fw, z - 1.3, z + h + 1.3));
  ctx.fill();
  const q = faceQuad(P0, P1, t0, t1, z, z + h);
  if (lit) {
    const g = ctx.createLinearGradient(0, Math.min(q[0][1], q[1][1]), 0, Math.max(q[2][1], q[3][1]));
    g.addColorStop(0, pal.windowCore);
    g.addColorStop(1, pal.window);
    ctx.fillStyle = g;
    poly(ctx, q);
    ctx.fill();
    const roll = o.r();
    if (roll < 0.45) {
      ctx.fillStyle = alpha(shade(pal.window, -0.5), 0.75);
      poly(ctx, faceQuad(P0, P1, t0, t0 + w * 0.24, z, z + h));
      ctx.fill();
      poly(ctx, faceQuad(P0, P1, t1 - w * 0.24, t1, z, z + h));
      ctx.fill();
    } else if (roll < 0.62) {
      // a figure against the lamp light
      const c = fp(P0, P1, tc + (o.r() - 0.5) * w * 0.4, z + 1);
      ctx.fillStyle = alpha(shade(pal.window, -0.62), 0.8);
      ctx.beginPath();
      ctx.ellipse(c[0], c[1] - 3, 1.9, 3.2, 0, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(c[0], c[1] - 7.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (roll < 0.75) {
      const c = fp(P0, P1, tc, z + 1);
      ctx.fillStyle = alpha('#2c4a30', 0.8);
      ctx.beginPath();
      ctx.arc(c[0], c[1] - 2.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = shaded ? shade(pal.windowOff, -0.25) : pal.windowOff;
    poly(ctx, q);
    ctx.fill();
    ctx.fillStyle = pal.windowSky;
    poly(ctx, [q[0], lp(q[0], q[1], 0.75), lp(q[3], q[2], 0.18), q[3]]);
    ctx.fill();
  }
  ctx.strokeStyle = trim;
  ctx.lineWidth = 0.85;
  const a = fp(P0, P1, tc, z);
  const b = fp(P0, P1, tc, z + h);
  const c = fp(P0, P1, t0, z + h * 0.6);
  const d = fp(P0, P1, t1, z + h * 0.6);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.moveTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.stroke();
  ctx.fillStyle = shade(pal.trim, shaded ? -0.3 : 0.06);
  poly(ctx, faceQuad(P0, P1, t0 - fw * 1.9, t1 + fw * 1.9, z - 2.9, z - 1.2));
  ctx.fill();
  if (o.flowers) {
    ctx.fillStyle = shade('#8a4a2c', shaded ? -0.35 : 0);
    poly(ctx, faceQuad(P0, P1, t0, t1, z - 6, z - 3));
    ctx.fill();
    const cols = ['#e2556b', '#f39ab0', '#f2cf4f', '#ffffff'];
    for (let k = 0; k < 6; k++) {
      const p = fp(P0, P1, lerp(t0, t1, (k + 0.5) / 6), z - 2.4 + (k % 2));
      ctx.fillStyle = k % 2 ? '#3e7a45' : cols[k % cols.length];
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDoor(ctx, pal, P0, P1, tc, shaded, paint) {
  const t0 = tc - 0.1;
  const t1 = tc + 0.1;
  ctx.fillStyle = shaded ? shade(pal.trim, -0.42) : pal.trim;
  poly(ctx, faceQuad(P0, P1, t0 - 0.02, t1 + 0.02, 0, 19.5));
  ctx.fill();
  ctx.fillStyle = shade(paint, shaded ? -0.35 : 0);
  poly(ctx, faceQuad(P0, P1, t0, t1, 0, 18));
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 0.6;
  poly(ctx, faceQuad(P0, P1, t0 + 0.03, t1 - 0.03, 2, 8));
  ctx.stroke();
  poly(ctx, faceQuad(P0, P1, t0 + 0.03, t1 - 0.03, 9.5, 15.5));
  ctx.stroke();
  ctx.fillStyle = pal.night ? pal.window : pal.windowOff;
  poly(ctx, faceQuad(P0, P1, t0 + 0.02, t1 - 0.02, 16, 17.6));
  ctx.fill();
  const k = fp(P0, P1, t1 - 0.035, 9);
  ctx.fillStyle = '#d9b45a';
  ctx.fillRect(k[0] - 0.6, k[1] - 0.6, 1.3, 1.3);
}

const GLYPHS = ['fish', 'cup', 'bread', 'key', 'lantern', 'coin'];

function drawShopfront(ctx, pal, P0, P1, r, info) {
  const paint = pal.shopPaint[info.paint % pal.shopPaint.length];
  // painted timber surround
  ctx.fillStyle = paint;
  poly(ctx, faceQuad(P0, P1, 0.06, 0.94, 0.5, 20));
  ctx.fill();
  // display window
  const q = faceQuad(P0, P1, 0.1, 0.62, 3.5, 16.5);
  const g = ctx.createLinearGradient(0, Math.min(q[0][1], q[1][1]), 0, Math.max(q[2][1], q[3][1]));
  g.addColorStop(0, shade(pal.shopGlow, pal.night ? 0.25 : 0.05));
  g.addColorStop(1, shade(pal.shopGlow, pal.night ? -0.05 : -0.25));
  ctx.fillStyle = pal.night ? g : alpha(pal.windowOff, 1);
  poly(ctx, q);
  ctx.fill();
  if (!pal.night) {
    ctx.fillStyle = pal.windowSky;
    poly(ctx, [q[0], lp(q[0], q[1], 0.6), lp(q[3], q[2], 0.1), q[3]]);
    ctx.fill();
  }
  // goods on shelves behind the glass
  const goods = ['#d9573f', '#f0c04a', '#5aa36a', '#e98b3a', '#7a6ad0', '#f5f0e0'];
  for (let row = 0; row < 2; row++) {
    const zz = 5.5 + row * 5.5;
    ctx.strokeStyle = alpha(pal.ink, 0.35);
    ctx.lineWidth = 0.6;
    const a = fp(P0, P1, 0.12, zz - 0.8);
    const b = fp(P0, P1, 0.6, zz - 0.8);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    for (let k = 0; k < 7; k++) {
      const p = fp(P0, P1, 0.14 + k * 0.065, zz);
      ctx.fillStyle = alpha(goods[Math.floor(r() * goods.length)], 0.85);
      ctx.fillRect(p[0] - 1.1, p[1] - 2.4, 2.2, 2.4);
    }
  }
  // mullions
  ctx.strokeStyle = shade(paint, -0.3);
  ctx.lineWidth = 0.8;
  for (const t of [0.27, 0.45]) {
    const a = fp(P0, P1, t, 3.5);
    const b = fp(P0, P1, t, 16.5);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  // door
  ctx.fillStyle = shade(paint, -0.3);
  poly(ctx, faceQuad(P0, P1, 0.7, 0.88, 0.5, 17.5));
  ctx.fill();
  ctx.fillStyle = pal.night ? pal.shopGlow : pal.windowOff;
  poly(ctx, faceQuad(P0, P1, 0.73, 0.85, 9, 15.5));
  ctx.fill();
  // striped awning, projecting over the street
  const [c1, c2] = AWNINGS[Math.floor(r() * AWNINGS.length)];
  const off = offY(0.2);
  const A = fp(P0, P1, 0.05, 23.5);
  const Bp = fp(P0, P1, 0.93, 23.5);
  const C = add(fp(P0, P1, 0.93, 17.5), off);
  const D = add(fp(P0, P1, 0.05, 17.5), off);
  // its shadow on the wall
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  poly(ctx, faceQuad(P0, P1, 0.05, 0.93, 14.5, 18));
  ctx.fill();
  ctx.fillStyle = c2;
  poly(ctx, [A, Bp, C, D]);
  ctx.fill();
  ctx.save();
  poly(ctx, [A, Bp, C, D]);
  ctx.clip();
  ctx.fillStyle = c1;
  const n = 7;
  for (let k = 0; k < n; k += 2) {
    const t0 = lerp(0.05, 0.93, k / n);
    const t1 = lerp(0.05, 0.93, (k + 1) / n);
    poly(ctx, [fp(P0, P1, t0, 23.5), fp(P0, P1, t1, 23.5), add(fp(P0, P1, t1, 17.5), off), add(fp(P0, P1, t0, 17.5), off)]);
    ctx.fill();
  }
  const sg = ctx.createLinearGradient(A[0], A[1], D[0], D[1]);
  sg.addColorStop(0, 'rgba(255,255,255,0.12)');
  sg.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sg;
  poly(ctx, [A, Bp, C, D]);
  ctx.fill();
  ctx.restore();
  // scalloped valance
  for (let k = 0; k < n; k++) {
    const p = lp(D, C, (k + 0.5) / n);
    ctx.fillStyle = k % 2 ? c2 : c1;
    ctx.beginPath();
    ctx.ellipse(p[0], p[1], 2.6, 1.9, 0.46, 0, Math.PI);
    ctx.fill();
  }
  // hanging sign above the awning
  const glyph = GLYPHS[Math.floor(r() * GLYPHS.length)];
  ctx.fillStyle = shade(paint, -0.15);
  poly(ctx, faceQuad(P0, P1, 0.2, 0.55, 24.5, 30));
  ctx.fill();
  ctx.strokeStyle = shade(pal.trim, -0.1);
  ctx.lineWidth = 0.7;
  poly(ctx, faceQuad(P0, P1, 0.21, 0.54, 25, 29.5));
  ctx.stroke();
  drawGlyph(ctx, glyph, fp(P0, P1, 0.375, 27.3), pal.night ? '#ffd88a' : '#fff4dc');
  return fp(P0, P1, 0.36, 10);
}

function drawGlyph(ctx, kind, [x, y], col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  switch (kind) {
    case 'fish':
      ctx.ellipse(-0.5, 0, 2.6, 1.2, 0, 0, Math.PI * 2);
      ctx.moveTo(2, 0);
      ctx.lineTo(3.6, -1.3);
      ctx.lineTo(3.6, 1.3);
      ctx.fill();
      break;
    case 'cup':
      ctx.rect(-2, -1.4, 3, 2.8);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(1.6, 0, 1, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      break;
    case 'bread':
      ctx.ellipse(0, 0, 3, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'key':
      ctx.arc(-1.8, 0, 1.2, 0, Math.PI * 2);
      ctx.moveTo(-0.6, 0);
      ctx.lineTo(3, 0);
      ctx.lineTo(3, 1);
      ctx.stroke();
      break;
    case 'lantern':
      ctx.ellipse(0, 0, 1.6, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
      ctx.stroke();
  }
  ctx.restore();
}

function drawBalcony(ctx, pal, P0, P1, z, r) {
  const t0 = 0.24;
  const t1 = 0.76;
  const off = offY(0.17);
  const iron = alpha(pal.ink, 0.85);
  // french door behind it
  drawWindow(ctx, pal, P0, P1, 0.5, z + 1, 0.24, 17, r() < (pal.night ? 0.7 : 0.25), false, { r });
  const s0 = fp(P0, P1, t0, z);
  const s1 = fp(P0, P1, t1, z);
  ctx.fillStyle = shade(pal.trim, -0.15);
  poly(ctx, [s0, s1, add(s1, off), add(s0, off)]);
  ctx.fill();
  ctx.fillStyle = shade(pal.trim, -0.45);
  poly(ctx, [add(s0, off), add(s1, off), add([s1[0], s1[1] + 2], off), add([s0[0], s0[1] + 2], off)]);
  ctx.fill();
  // pots on the slab
  for (const t of [t0 + 0.06, t1 - 0.06]) {
    const p = add(fp(P0, P1, t, z), offY(0.08));
    ctx.fillStyle = '#9a5534';
    ctx.fillRect(p[0] - 1.5, p[1] - 3, 3, 3);
    ctx.fillStyle = '#3f7d4a';
    ctx.beginPath();
    ctx.arc(p[0], p[1] - 4.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = iron;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  const top0 = add(fp(P0, P1, t0, z + 7), off);
  const top1 = add(fp(P0, P1, t1, z + 7), off);
  ctx.moveTo(top0[0], top0[1]);
  ctx.lineTo(top1[0], top1[1]);
  const w0 = fp(P0, P1, t0, z + 7);
  const w1 = fp(P0, P1, t1, z + 7);
  ctx.moveTo(w0[0], w0[1]);
  ctx.lineTo(top0[0], top0[1]);
  ctx.moveTo(w1[0], w1[1]);
  ctx.lineTo(top1[0], top1[1]);
  for (let t = t0; t <= t1 + 1e-6; t += 0.04) {
    const a = add(fp(P0, P1, t, z), off);
    const b = add(fp(P0, P1, t, z + 7), off);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
}

function drawGableRoof(ctx, pal, L, B, R, T, H, roofC, wallC, r) {
  const rh = 18;
  const up = (p) => [p[0], p[1] - H];
  const RT = [up(T), up(R), up(B), up(L)];
  const ridgeA = [(RT[3][0] + RT[0][0]) / 2, (RT[3][1] + RT[0][1]) / 2 - rh];
  const ridgeB = [(RT[2][0] + RT[1][0]) / 2, (RT[2][1] + RT[1][1]) / 2 - rh];
  const eave = add(offY(0.07), [0, 1.6]);
  const eL = add(RT[3], eave);
  const eB = add(RT[2], eave);
  // eave shadow on the wall
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  poly(ctx, faceQuad(L, B, 0, 1, H - 4.5, H));
  ctx.fill();
  // back slope
  ctx.fillStyle = shade(roofC[1], -0.28);
  poly(ctx, [ridgeA, ridgeB, RT[1], RT[0]]);
  ctx.fill();
  // chimney on the back slope; its foot is hidden behind the ridge
  let chimney = null;
  if (r() < 0.42) {
    const c = lp(ridgeA, ridgeB, 0.3 + r() * 0.35);
    const bx = c[0] + 3;
    const by = c[1] - 1;
    const brick = '#7c4a3a';
    ctx.fillStyle = brick;
    poly(ctx, [[bx - 4, by - 13], [bx, by - 11], [bx, by + 3], [bx - 4, by + 1]]);
    ctx.fill();
    ctx.fillStyle = shade(brick, -0.4);
    poly(ctx, [[bx, by - 11], [bx + 4, by - 13], [bx + 4, by + 1], [bx, by + 3]]);
    ctx.fill();
    ctx.fillStyle = shade(brick, 0.15);
    poly(ctx, [[bx - 4.6, by - 13.4], [bx, by - 15.6], [bx + 4.6, by - 13.4], [bx, by - 11.2]]);
    ctx.fill();
    ctx.fillStyle = '#1b1514';
    ctx.beginPath();
    ctx.ellipse(bx, by - 13.4, 2, 1, 0, 0, Math.PI * 2);
    ctx.fill();
    chimney = [bx, by - 15];
  }
  // gable end over the shaded face
  ctx.fillStyle = wallC;
  poly(ctx, [RT[2], RT[1], ridgeB]);
  ctx.fill();
  ctx.fillStyle = pal.faceShade;
  ctx.fill();
  const oc = [(RT[2][0] + RT[1][0] + ridgeB[0]) / 3, (RT[2][1] + RT[1][1] + ridgeB[1]) / 3 + 1];
  ctx.fillStyle = shade(pal.trim, -0.4);
  ctx.beginPath();
  ctx.ellipse(oc[0], oc[1], 2.6, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = r() < (pal.night ? 0.5 : 0.1) ? pal.window : shade(pal.windowOff, -0.2);
  ctx.beginPath();
  ctx.ellipse(oc[0], oc[1], 1.8, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // front slope with tiles
  const front = [eL, eB, ridgeB, ridgeA];
  const g = ctx.createLinearGradient(eL[0], eL[1], ridgeA[0], ridgeA[1]);
  g.addColorStop(0, shade(roofC[0], 0.1));
  g.addColorStop(1, shade(roofC[0], -0.08));
  ctx.fillStyle = g;
  poly(ctx, front);
  ctx.fill();
  ctx.save();
  poly(ctx, front);
  ctx.clip();
  const rows = 6;
  for (let k = 1; k < rows; k++) {
    const a = lp(eL, ridgeA, k / rows);
    const b = lp(eB, ridgeB, k / rows);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - 1);
    ctx.lineTo(b[0], b[1] - 1);
    ctx.stroke();
  }
  const cols = 16;
  for (let j = 1; j < cols; j++) {
    const a = lp(eL, eB, j / cols);
    const b = lp(ridgeA, ridgeB, j / cols);
    ctx.strokeStyle = j % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  // moss and wear
  for (let k = 0; k < 10; k++) {
    const p = lp(lp(eL, eB, r()), lp(ridgeA, ridgeB, r()), r());
    ctx.fillStyle = k % 3 ? 'rgba(0,0,0,0.08)' : 'rgba(90,120,60,0.18)';
    ctx.beginPath();
    ctx.ellipse(p[0], p[1], 2 + r() * 2, 1 + r(), 0.46, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // dormer window on some roofs
  if (r() < 0.3) {
    const c = lp(lp(eL, eB, 0.5), lp(ridgeA, ridgeB, 0.5), 0.42);
    const w = 6;
    ctx.fillStyle = wallC;
    poly(ctx, [[c[0] - w, c[1] - 3], [c[0], c[1] + 0], [c[0], c[1] + 6], [c[0] - w, c[1] + 3]]);
    ctx.fill();
    ctx.fillStyle = pal.night && r() < 0.7 ? pal.window : pal.windowOff;
    poly(ctx, [[c[0] - w + 1.5, c[1] - 1], [c[0] - 1.5, c[1] + 0.7], [c[0] - 1.5, c[1] + 4.5], [c[0] - w + 1.5, c[1] + 2.8]]);
    ctx.fill();
    ctx.fillStyle = shade(roofC[0], -0.1);
    poly(ctx, [[c[0] - w - 1, c[1] - 3.4], [c[0] + 1, c[1] + 0.4], [c[0] + 3.5, c[1] - 5], [c[0] - 3, c[1] - 9]]);
    ctx.fill();
  }
  // ridge cap with a moonlit rim, and the gable bargeboards
  ctx.strokeStyle = shade(roofC[0], pal.night ? 0.32 : 0.25);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(ridgeA[0], ridgeA[1]);
  ctx.lineTo(ridgeB[0], ridgeB[1]);
  ctx.stroke();
  ctx.strokeStyle = shade(pal.trim, -0.35);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(eB[0], eB[1]);
  ctx.lineTo(ridgeB[0], ridgeB[1]);
  ctx.lineTo(RT[1][0], RT[1][1]);
  ctx.stroke();
  ctx.strokeStyle = alpha(pal.ink, 0.6);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(eL[0], eL[1]);
  ctx.lineTo(eB[0], eB[1]);
  ctx.stroke();
  return chimney;
}

function drawFlatRoof(ctx, pal, L, B, R, T, H, r) {
  const up = (p, z = H) => [p[0], p[1] - z];
  const top = [up(T), up(R), up(B), up(L)];
  ctx.fillStyle = pal.flatRoof;
  poly(ctx, top);
  ctx.fill();
  // parapet: the two front faces and a thin rim along the back
  const P = 3.2;
  ctx.fillStyle = shade(pal.flatRoof, 0.12);
  poly(ctx, [up(L, H + P), up(B, H + P), up(B), up(L)]);
  ctx.fill();
  ctx.fillStyle = shade(pal.flatRoof, -0.3);
  poly(ctx, [up(B, H + P), up(R, H + P), up(R), up(B)]);
  ctx.fill();
  ctx.strokeStyle = shade(pal.flatRoof, 0.25);
  ctx.lineWidth = 1.2;
  poly(ctx, [up(T, H + P), up(R, H + P), up(B, H + P), up(L, H + P)]);
  ctx.stroke();
  // inner surface, slightly darker, with tar seams
  const inner = [up(lp(T, B, 0.1)), up(lp(R, L, 0.1)), up(lp(B, T, 0.1)), up(lp(L, R, 0.1))];
  ctx.fillStyle = shade(pal.flatRoof, -0.12);
  poly(ctx, inner);
  ctx.fill();
  const cx = (top[0][0] + top[2][0]) / 2;
  const cy = (top[0][1] + top[2][1]) / 2;
  let vent = null;
  const roll = r();
  if (roll < 0.45) {
    // water tank on legs
    ctx.strokeStyle = alpha(pal.ink, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx - 4, cy - 5);
    ctx.moveTo(cx + 4, cy);
    ctx.lineTo(cx + 4, cy - 5);
    ctx.stroke();
    const tank = '#6b5a4a';
    ctx.fillStyle = tank;
    ctx.fillRect(cx - 6, cy - 15, 12, 10);
    ctx.fillStyle = shade(tank, -0.35);
    ctx.fillRect(cx, cy - 15, 6, 10);
    ctx.fillStyle = shade(tank, 0.2);
    ctx.beginPath();
    ctx.ellipse(cx, cy - 15, 6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 11);
    ctx.lineTo(cx + 6, cy - 11);
    ctx.stroke();
  } else if (roll < 0.8) {
    // a rooftop garden: planters and a little bench
    for (let k = 0; k < 4; k++) {
      const px = cx - 9 + k * 6;
      const py = cy - 1 + (k % 2) * 3;
      ctx.fillStyle = '#7a4a30';
      ctx.fillRect(px - 2, py - 2, 4, 2.4);
      ctx.fillStyle = k % 2 ? '#3f7d4a' : '#4d8f53';
      ctx.beginPath();
      ctx.arc(px, py - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (k === 1) {
        ctx.fillStyle = '#e57a8f';
        ctx.beginPath();
        ctx.arc(px + 1, py - 5, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    vent = [cx + 3, cy - 9];
    ctx.fillStyle = '#5a5866';
    ctx.fillRect(cx + 1.5, cy - 9, 3, 8);
    ctx.fillStyle = '#2a2830';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy - 9, 1.6, 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return vent;
}

function drawClutter(ctx, pal, P0, P1, r, side) {
  const out = side === 'L' ? offY : offX;
  const n = r() < 0.6 ? 1 + (r() < 0.45 ? 1 : 0) : 0;
  for (let i = 0; i < n; i++) {
    const t = 0.12 + r() * 0.76;
    const p = add(fp(P0, P1, t, 0), out(0.09));
    const kind = Math.floor(r() * 4);
    if (kind === 0) {
      // potted shrub
      ctx.fillStyle = '#9a5534';
      poly(ctx, [[p[0] - 3, p[1] - 5], [p[0] + 3, p[1] - 5], [p[0] + 2.2, p[1]], [p[0] - 2.2, p[1]]]);
      ctx.fill();
      for (const [dx, dy, rr, c] of [[-1.5, -8, 3, '#3d7a48'], [1.6, -8.6, 2.8, '#4a8b52'], [0, -10.5, 2.6, '#5a9c5c']]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(p[0] + dx, p[1] + dy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 1) {
      // crate
      const w = 4.5;
      ctx.fillStyle = '#a2794e';
      poly(ctx, [[p[0] - w, p[1] - 6], [p[0], p[1] - 3.8], [p[0], p[1] + 2], [p[0] - w, p[1] - 0.2]]);
      ctx.fill();
      ctx.fillStyle = '#7d5a37';
      poly(ctx, [[p[0], p[1] - 3.8], [p[0] + w, p[1] - 6], [p[0] + w, p[1] - 0.2], [p[0], p[1] + 2]]);
      ctx.fill();
      ctx.fillStyle = '#b88d5e';
      poly(ctx, [[p[0] - w, p[1] - 6], [p[0], p[1] - 8.2], [p[0] + w, p[1] - 6], [p[0], p[1] - 3.8]]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(p[0] - w, p[1] - 3);
      ctx.lineTo(p[0], p[1] - 0.8);
      ctx.lineTo(p[0] + w, p[1] - 3);
      ctx.stroke();
    } else if (kind === 2) {
      // barrel
      const g = ctx.createLinearGradient(p[0] - 3.5, 0, p[0] + 3.5, 0);
      g.addColorStop(0, '#8a5c38');
      g.addColorStop(0.45, '#a8774b');
      g.addColorStop(1, '#5e3d24');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 4.5, 3.6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2f2420';
      ctx.lineWidth = 0.7;
      for (const dy of [-7, -2]) {
        ctx.beginPath();
        ctx.ellipse(p[0], p[1] + dy, 3.4, 1.1, 0, 0, Math.PI);
        ctx.stroke();
      }
      ctx.fillStyle = '#6e4a2c';
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 9.2, 2.8, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // sacks
      for (const [dx, c] of [[-2.2, '#c9b184'], [2.2, '#b89f72'], [0, '#d6bf92']]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(p[0] + dx, p[1] - (dx === 0 ? 5.5 : 2.8), 2.9, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** One building cell of the district as a cached sprite. (ax, ay) is the ground anchor. */
export function buildingSprite(x, y, pal, key, dpr) {
  const ck = `b:${key}:${x},${y}:${dpr}`;
  if (cache.has(ck)) return cache.get(ck);
  const sprite = paintBuilding(cellInfo(x, y), mulberry32(x * 131 + y * 71 + 5), walkAt(x, y + 1), walkAt(x + 1, y), pal, dpr);
  cache.set(ck, sprite);
  return sprite;
}

/** The look of island house type t (0..39), or of warehouse type 100..107. */
export function typeInfo(t) {
  const rb = mulberry32(t * 7919 + 17);
  if (t >= 100) {
    return { floors: 3, H: 3 * 26 + 8, wall: [0, 6, 2, 7][t % 4], flat: true, terracotta: false, brick: true, shutter: 2 + (t % 2), paint: t % 4, warehouse: true };
  }
  const floors = 2 + Math.floor(rb() * 2) + (rb() > 0.8 ? 1 : 0);
  return {
    floors,
    H: floors * 26 + 8,
    wall: Math.floor(rb() * 8),
    flat: rb() < 0.2,
    terracotta: rb() < 0.62,
    brick: rb() < 0.36,
    shutter: Math.floor(rb() * 4),
    paint: Math.floor(rb() * 4),
  };
}

// Island houses share sprites by type and by which sides face a street: a few hundred
// sprites cover the whole town. Oldest entries are dropped first once the cap is reached.
const typeCache = new Map();
export function typeSprite(t, streetL, streetR, pal, key, dpr) {
  const ck = `${key}:${t}:${streetL ? 1 : 0}${streetR ? 1 : 0}:${dpr}`;
  let sp = typeCache.get(ck);
  if (sp) return sp;
  if (typeCache.size >= 2400) typeCache.delete(typeCache.keys().next().value);
  sp = paintBuilding(typeInfo(t), mulberry32(t * 131 + (streetL ? 71 : 0) + (streetR ? 29 : 0) + 5), streetL, streetR, pal, dpr);
  typeCache.set(ck, sp);
  return sp;
}

function paintBuilding(info, r, streetL, streetR, pal, dpr) {
  const H = info.H;
  const wallC = pal.walls[info.wall % pal.walls.length];
  const roofC = info.terracotta ? pal.roofT : pal.roofS;
  const pad = 14;
  const w = TW + pad * 2;
  const h = TH + H + 70;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.lineJoin = 'round';
  const cx = w / 2;
  const base = h - TH / 2 - 7;
  const L = [cx - TW / 2, base];
  const B = [cx, base + TH / 2];
  const R = [cx + TW / 2, base];
  const T = [cx, base - TH / 2];
  const rel = (p) => [p[0] - cx, p[1] - base];
  const windows = [];
  const shops = [];
  const tv = [];

  drawFace(ctx, pal, L, B, H, wallC, false, info, r);
  drawFace(ctx, pal, B, R, H, wallC, true, info, r);

  const shop = streetL && !info.warehouse && r() < 0.72;
  const balcony = info.floors >= 3 && streetL && !info.warehouse && r() < 0.5;
  for (let f = 0; f < info.floors; f++) {
    for (const side of [0, 1]) {
      const [P0, P1] = side ? [B, R] : [L, B];
      if (f === 0 && side === 0 && shop) continue;
      if (f === 1 && side === 0 && balcony) continue;
      if (f === 0 && info.warehouse && (side ? streetR : streetL)) {
        // loading doors on every street side of a warehouse
        drawDoor(ctx, pal, P0, P1, 0.3, side === 1, pal.shopPaint[info.paint % 4]);
        drawDoor(ctx, pal, P0, P1, 0.7, side === 1, pal.shopPaint[(info.paint + 1) % 4]);
        continue;
      }
      if (f === 0 && side === 1 && streetR && r() < 0.55) {
        drawDoor(ctx, pal, P0, P1, 0.5, true, pal.shopPaint[info.paint % 4]);
        continue;
      }
      for (const tc of [0.29, 0.71]) {
        const z = f * 26 + 9;
        const lit = r() < (pal.night ? 0.6 : 0.2);
        const shutter = info.shutter < 2 && r() < 0.6 ? pal.shutters[(info.shutter + f) % pal.shutters.length] : null;
        const flowers = f > 0 && side === 0 && r() < 0.3;
        drawWindow(ctx, pal, P0, P1, tc, z, 0.19, 11, lit, side === 1, { shutter, flowers, r });
        if (lit) windows.push(rel(fp(P0, P1, tc, z + 6)));
        else if (pal.night && r() < 0.1) tv.push(rel(fp(P0, P1, tc, z + 6)));
      }
    }
  }
  if (shop) shops.push(rel(drawShopfront(ctx, pal, L, B, r, info)));
  if (balcony) drawBalcony(ctx, pal, L, B, 26, r);
  const chimney = info.flat ? drawFlatRoof(ctx, pal, L, B, R, T, H, r) : drawGableRoof(ctx, pal, L, B, R, T, H, roofC, wallC, r);
  if (streetL && !shop) drawClutter(ctx, pal, L, B, r, 'L');
  if (streetR) drawClutter(ctx, pal, B, R, r, 'R');
  return { canvas: cv, w, h, ax: cx, ay: base, windows, shops, tv, chimney: chimney && rel(chimney), height: H };
}

/* ── market stalls ──────────────────────────────────────────────── */

const AWNINGS = [
  ['#c8484a', '#f3e8d2'],
  ['#2f7f74', '#f3e8d2'],
  ['#d9a03b', '#f7eed9'],
  ['#5e5aa8', '#f3e8d2'],
  ['#c2613a', '#f6e7cf'],
];
const GOODS = ['fruit', 'fish', 'lanterns', 'cloth', 'pots', 'spice'];

function drawVendor(ctx, p, pal, r) {
  const skin = pal.skin[Math.floor(r() * pal.skin.length)];
  const apron = ['#2f5d8a', '#8a2f3a', '#3c6e47', '#6b4a8a'][Math.floor(r() * 4)];
  const [x, y] = p;
  ctx.fillStyle = shade(apron, -0.2);
  poly(ctx, [[x - 4.5, y], [x + 4.5, y], [x + 3.6, y - 11], [x - 3.6, y - 11]]);
  ctx.fill();
  ctx.fillStyle = '#efe6d2';
  poly(ctx, [[x - 2.6, y], [x + 2.6, y], [x + 2.2, y - 8], [x - 2.2, y - 8]]);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, y - 14, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = r() < 0.5 ? '#2a1d18' : '#f0ead8';
  ctx.beginPath();
  ctx.ellipse(x, y - 16.4, 4, 1.8, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 1.6, y - 14.4, 0.9, 0.9);
  ctx.fillRect(x + 0.8, y - 14.4, 0.9, 0.9);
}

function drawGoods(ctx, kind, cx, top, r) {
  const at = (u, v) => [cx + (u - v) * 18, top + (u + v) * 9 - 9];
  if (kind === 'fruit') {
    const cols = ['#e9822f', '#d43f3a', '#8fc152', '#f2cf4b'];
    for (let pile = 0; pile < 3; pile++) {
      const c = at(0.2 + pile * 0.3, 0.5);
      const col = cols[(pile + Math.floor(r() * 4)) % 4];
      for (let layer = 0; layer < 3; layer++) {
        for (let k = 0; k < 3 - layer; k++) {
          const px = c[0] - (2 - layer) * 1.8 + k * 3.6;
          const py = c[1] - layer * 2.6;
          ctx.fillStyle = shade(col, -0.15);
          ctx.beginPath();
          ctx.arc(px, py, 1.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(px - 0.9, py - 1, 0.8, 0.8);
        }
      }
    }
  } else if (kind === 'fish') {
    for (let k = 0; k < 40; k++) {
      const p = at(r(), r());
      ctx.fillStyle = k % 2 ? 'rgba(235,248,255,0.85)' : 'rgba(190,220,240,0.8)';
      ctx.fillRect(p[0], p[1], 1.2, 1);
    }
    for (let k = 0; k < 4; k++) {
      const p = at(0.2 + k * 0.2, 0.35 + (k % 2) * 0.3);
      const g = ctx.createLinearGradient(p[0], p[1] - 2, p[0], p[1] + 2);
      g.addColorStop(0, '#dfe8f0');
      g.addColorStop(1, '#7d8fa2');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p[0], p[1], 4.2, 1.6, 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p[0] + 3.4, p[1] + 1.4);
      ctx.lineTo(p[0] + 6, p[1] + 1.2);
      ctx.lineTo(p[0] + 5, p[1] + 3.4);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(p[0] - 3, p[1] - 1.6, 0.9, 0.9);
    }
  } else if (kind === 'lanterns') {
    const cols = ['#d8433a', '#e8862f', '#d23a5c', '#f0b43a'];
    for (let k = 0; k < 5; k++) {
      const p = at(0.15 + k * 0.17, 0.5 + (k % 2 ? 0.15 : -0.15));
      ctx.fillStyle = cols[k % 4];
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 2.5, 2.4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] - 5.5);
      ctx.lineTo(p[0], p[1] + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#2a2018';
      ctx.fillRect(p[0] - 1.2, p[1] - 6, 2.4, 0.9);
    }
  } else if (kind === 'cloth') {
    const cols = ['#c8484a', '#3f7da8', '#e3b44c', '#5e9a5a', '#8a5aa8', '#e6dccb'];
    for (let s = 0; s < 3; s++) {
      const p = at(0.22 + s * 0.28, 0.5);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = cols[(s * 2 + k) % cols.length];
        poly(ctx, [[p[0] - 4, p[1] - k * 1.6], [p[0], p[1] + 2 - k * 1.6], [p[0] + 4, p[1] - k * 1.6], [p[0], p[1] - 2 - k * 1.6]]);
        ctx.fill();
      }
    }
  } else if (kind === 'pots') {
    for (let k = 0; k < 5; k++) {
      const p = at(0.15 + k * 0.17, 0.45 + (k % 2) * 0.2);
      const blue = k % 2 === 0;
      ctx.fillStyle = blue ? '#e9eef5' : '#c9774a';
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 2.5, 2.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (blue) {
        ctx.strokeStyle = '#3a5fa8';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(p[0] - 2.3, p[1] - 2.5);
        ctx.lineTo(p[0] + 2.3, p[1] - 2.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 5.3, 1.3, 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const cols = ['#c8402f', '#e9a93a', '#d9772f', '#7a8f3a'];
    for (let k = 0; k < 4; k++) {
      const p = at(0.2 + k * 0.2, 0.5 + (k % 2 ? 0.12 : -0.12));
      ctx.fillStyle = '#cdb68a';
      ctx.beginPath();
      ctx.ellipse(p[0], p[1] - 1.5, 3.2, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cols[k];
      poly(ctx, [[p[0] - 2.4, p[1] - 2.4], [p[0] + 2.4, p[1] - 2.4], [p[0], p[1] - 6]]);
      ctx.fill();
    }
  }
}

export function stallSprite(x, y, pal, key, dpr) {
  const ck = `s:${key}:${x},${y}:${dpr}`;
  if (cache.has(ck)) return cache.get(ck);
  const r = mulberry32(x * 41 + y * 7);
  const [c1, c2] = AWNINGS[(x + y) % AWNINGS.length];
  const goods = GOODS[(x * 3 + y) % GOODS.length];
  const w = TW + 18;
  const h = 104;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.lineJoin = 'round';
  const cx = w / 2;
  const base = h - TH / 2 - 4;
  const s = 0.78;
  const L = [cx - (TW / 2) * s, base];
  const B = [cx, base + (TH / 2) * s];
  const R = [cx + (TW / 2) * s, base];
  const T = [cx, base - (TH / 2) * s];
  const ch = 15;
  const postH = 30;
  const up = (p, z) => [p[0], p[1] - z];
  // back posts and the vendor behind the counter
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 2;
  for (const p of [T, R, L]) {
    if (p === R || p === L) continue;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(p[0], p[1] - ch - postH);
    ctx.stroke();
  }
  drawVendor(ctx, up(lp(T, B, 0.3), 2), pal, r);
  // counter
  const wood = pal.wood[0];
  for (const [face, dark] of [[[up(L, ch), up(B, ch), B, L], 0], [[up(B, ch), up(R, ch), R, B], 1]]) {
    ctx.fillStyle = dark ? shade(wood, -0.35) : wood;
    poly(ctx, face);
    ctx.fill();
    ctx.save();
    poly(ctx, face);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.6;
    const [P0, P1] = dark ? [B, R] : [L, B];
    for (let t = 0.125; t < 1; t += 0.125) {
      const a = fp(P0, P1, t, 0);
      const b = fp(P0, P1, t, ch);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = alpha(pal.ink, 0.5);
    ctx.lineWidth = 0.8;
    poly(ctx, face);
    ctx.stroke();
  }
  const top = [up(T, ch), up(R, ch), up(B, ch), up(L, ch)];
  ctx.fillStyle = shade(wood, 0.08);
  poly(ctx, top);
  ctx.fill();
  drawGoods(ctx, goods, cx, base - ch, r);
  // chalkboard leaning on the front
  const cb = add(fp(L, B, 0.25, 0), offY(0.06));
  ctx.fillStyle = '#2d3530';
  poly(ctx, [[cb[0] - 3, cb[1] - 9], [cb[0] + 3, cb[1] - 7.5], [cb[0] + 3, cb[1]], [cb[0] - 3, cb[1] - 1.5]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,240,230,0.7)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(cb[0] - 2, cb[1] - 6.5);
  ctx.lineTo(cb[0] + 2, cb[1] - 5.3);
  ctx.moveTo(cb[0] - 2, cb[1] - 4);
  ctx.lineTo(cb[0] + 1, cb[1] - 3.2);
  ctx.stroke();
  // front posts
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 2;
  for (const p of [L, B, R]) {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1] - ch);
    ctx.lineTo(p[0], p[1] - ch - postH);
    ctx.stroke();
  }
  // canvas awning with a sagging front edge
  const a = (p, lift) => [p[0], p[1] - ch - postH - lift];
  const aw = [a(T, 7), a(R, 2.5), a(B, 0), a(L, 2.5)];
  ctx.fillStyle = c2;
  poly(ctx, aw);
  ctx.fill();
  ctx.save();
  poly(ctx, aw);
  ctx.clip();
  ctx.fillStyle = c1;
  for (let k = -7; k < 7; k += 2) {
    const ox = k * 6.5;
    ctx.beginPath();
    ctx.moveTo(cx + ox, base - 140);
    ctx.lineTo(cx + ox + 6.5, base - 140);
    ctx.lineTo(cx + ox + 6.5 + 44, base);
    ctx.lineTo(cx + ox + 44, base);
    ctx.closePath();
    ctx.fill();
  }
  const sg = ctx.createLinearGradient(aw[0][0], aw[0][1], aw[2][0], aw[2][1]);
  sg.addColorStop(0, 'rgba(255,255,255,0.14)');
  sg.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sg;
  ctx.fillRect(cx - 60, base - 140, 120, 140);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  poly(ctx, [aw[2], aw[1], aw[0], [cx, (aw[0][1] + aw[2][1]) / 2]]);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = alpha(pal.ink, 0.45);
  ctx.lineWidth = 0.8;
  poly(ctx, aw);
  ctx.stroke();
  // valance along both front edges
  for (const [p0, p1] of [[aw[3], aw[2]], [aw[2], aw[1]]]) {
    for (let k = 0; k < 5; k++) {
      const p = lp(p0, p1, (k + 0.5) / 5);
      ctx.fillStyle = k % 2 ? c2 : c1;
      ctx.beginPath();
      ctx.arc(p[0], p[1] + 0.5, 3, 0, Math.PI);
      ctx.fill();
    }
  }
  // paper lantern hanging from the front-left corner
  const lan = [aw[3][0] + 3, aw[3][1] + 9];
  ctx.strokeStyle = 'rgba(30,20,10,0.7)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(aw[3][0] + 3, aw[3][1] + 1);
  ctx.lineTo(lan[0], lan[1] - 3.5);
  ctx.stroke();
  const lg = ctx.createRadialGradient(lan[0] - 0.8, lan[1] - 1, 0.5, lan[0], lan[1], 4);
  lg.addColorStop(0, pal.night ? '#fff0c0' : '#f7a07a');
  lg.addColorStop(1, '#c8302c');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.ellipse(lan[0], lan[1], 3, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a12';
  ctx.fillRect(lan[0] - 1.4, lan[1] - 4.4, 2.8, 1);
  ctx.fillRect(lan[0] - 1.1, lan[1] + 3.5, 2.2, 0.9);
  const sprite = { canvas: cv, w, h, ax: cx, ay: base, lantern: [lan[0] - cx, lan[1] - base] };
  cache.set(ck, sprite);
  return sprite;
}

/* ── trees ──────────────────────────────────────────────────────── */

export function treeSprite(x, y, pal, key, dpr) {
  const ck = `t:${key}:${x},${y}:${dpr}`;
  if (cache.has(ck)) return cache.get(ck);
  const r = mulberry32(x * 11 + y * 97);
  const blossom = (x + y) % 2 === 1;
  const w = 76;
  const h = 112;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr);
  cv.height = Math.ceil(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const base = h - 14;
  // stone planter with soil
  ctx.fillStyle = shade(pal.curb, -0.2);
  ctx.beginPath();
  ctx.ellipse(cx, base, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(pal.curb, -0.45);
  ctx.fillRect(cx - 17, base - 3, 34, 3);
  ctx.fillStyle = shade(pal.curb, 0.05);
  ctx.beginPath();
  ctx.ellipse(cx, base - 3, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d2c22';
  ctx.beginPath();
  ctx.ellipse(cx, base - 3, 13.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // trunk and two branches
  const bark = '#5b4030';
  ctx.strokeStyle = bark;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, base - 4);
  ctx.quadraticCurveTo(cx - 2, base - 22, cx + 1, base - 38);
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, base - 28);
  ctx.quadraticCurveTo(cx - 8, base - 36, cx - 13, base - 46);
  ctx.moveTo(cx + 1, base - 32);
  ctx.quadraticCurveTo(cx + 9, base - 40, cx + 12, base - 50);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 1.5, base - 6);
  ctx.quadraticCurveTo(cx - 3.5, base - 22, cx - 0.5, base - 36);
  ctx.stroke();
  // canopy: many small clumps, dark at the core and bottom, lit on the moon side
  const tones = blossom ? pal.blossom : pal.leaf;
  const hi = blossom ? '#fbe3ec' : pal.leafHi;
  const clumps = [];
  for (let k = 0; k < 46; k++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * 22;
    clumps.push([cx + Math.cos(a) * rr * 1.1, base - 58 + Math.sin(a) * rr * 0.78, 5 + r() * 4.5]);
  }
  clumps.sort((p, q) => p[1] - q[1]);
  // under-shadow
  ctx.fillStyle = blossom ? shade(tones[0], -0.45) : shade(tones[0], -0.35);
  ctx.beginPath();
  ctx.ellipse(cx + 2, base - 50, 25, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [px, py, rr] of clumps) {
    const lit = (cx - px) * 0.6 + (base - 58 - py) * 0.9; // light from the upper left
    const tone = lit > 8 ? tones[2] : lit > -6 ? tones[1] : tones[0];
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.fill();
    if (lit > 10 && r() < 0.6) {
      ctx.fillStyle = alpha(hi, 0.55);
      ctx.beginPath();
      ctx.arc(px - rr * 0.3, py - rr * 0.35, rr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (blossom) {
    for (let k = 0; k < 26; k++) {
      ctx.fillStyle = k % 3 ? '#fff4f8' : '#f7c4d6';
      ctx.fillRect(cx - 24 + r() * 48, base - 78 + r() * 40, 1.4, 1.4);
    }
    // petals fallen in the planter
    for (let k = 0; k < 10; k++) {
      ctx.fillStyle = '#f2b8cc';
      ctx.fillRect(cx - 11 + r() * 22, base - 6 + r() * 6, 1.3, 1);
    }
  }
  const sprite = { canvas: cv, w, h, ax: cx, ay: base, tree: true };
  cache.set(ck, sprite);
  return sprite;
}

/* ── lamps, boats, string lights ────────────────────────────────── */

// Street lamps sit on these street tiles (decor only, never block movement).
export const LAMPS = [
  [3, 2], [9, 2], [15, 2], [3, 9], [9, 9], [15, 9], [1, 6], [16, 6], [4, 12], [11, 12], [17, 12], [6, 13], [14, 13],
];
export const LAMP_H = 52;

export function drawLamp(ctx, sx, sy, pal, t, seed) {
  const iron = pal.night ? '#16141f' : '#2c2836';
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // stepped base, fluted pole, collar
  ctx.fillStyle = iron;
  ctx.fillRect(sx - 3.2, sy - 4, 6.4, 4);
  ctx.fillRect(sx - 2.2, sy - 7, 4.4, 3);
  ctx.fillRect(sx - 1.1, sy - 40, 2.2, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(sx - 0.8, sy - 39, 0.7, 31);
  ctx.fillStyle = iron;
  ctx.fillRect(sx - 2.4, sy - 42, 4.8, 2.4);
  // lantern cage
  const flick = 0.85 + Math.sin(t * 9.1 + seed) * 0.06 + Math.sin(t * 23.7 + seed * 2) * 0.04;
  const g = ctx.createLinearGradient(0, sy - 52, 0, sy - 42);
  g.addColorStop(0, pal.night ? `rgba(255,248,220,${flick})` : 'rgba(255,240,205,0.9)');
  g.addColorStop(1, pal.night ? `rgba(255,190,90,${flick})` : 'rgba(250,210,150,0.9)');
  ctx.fillStyle = g;
  poly(ctx, [[sx - 4.6, sy - 42], [sx + 4.6, sy - 42], [sx + 3.4, sy - 52], [sx - 3.4, sy - 52]]);
  ctx.fill();
  ctx.strokeStyle = iron;
  ctx.lineWidth = 0.9;
  poly(ctx, [[sx - 4.6, sy - 42], [sx + 4.6, sy - 42], [sx + 3.4, sy - 52], [sx - 3.4, sy - 52]]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx, sy - 42);
  ctx.lineTo(sx, sy - 52);
  ctx.stroke();
  ctx.fillStyle = iron;
  poly(ctx, [[sx - 5.8, sy - 52], [sx, sy - 57.5], [sx + 5.8, sy - 52]]);
  ctx.fill();
  ctx.fillRect(sx - 0.6, sy - 60, 1.2, 3);
}

export const BOATS = [
  [2.2, 14.9, '#b8403f'],
  [10.6, 15.25, '#2f7068'],
  [16.4, 14.85, '#c48f3a'],
];

/** A small fishing boat. Returns the stern lantern position (local) so the engine can light it. */
export function drawBoat(ctx, sx, sy, color, pal, t, seed) {
  const bob = Math.sin(t * 1.6 + seed) * 1.8;
  const tilt = Math.sin(t * 1.1 + seed) * 0.045;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate(tilt);
  // hull: dark bottom, painted top, light gunwale
  ctx.fillStyle = shade(color, -0.45);
  ctx.beginPath();
  ctx.moveTo(-24, -5);
  ctx.quadraticCurveTo(-20, 7, -12, 7);
  ctx.lineTo(14, 7);
  ctx.quadraticCurveTo(22, 6, 26, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-24, -5);
  ctx.quadraticCurveTo(-21, 2, -14, 2.5);
  ctx.lineTo(16, 2.5);
  ctx.quadraticCurveTo(23, 1.5, 26, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-21, -1);
  ctx.lineTo(23, -1.5);
  ctx.stroke();
  ctx.fillStyle = shade(pal.trim, -0.05);
  ctx.fillRect(-24, -6.2, 50, 1.6);
  // cabin
  ctx.fillStyle = shade(pal.trim, -0.1);
  ctx.fillRect(-4, -15, 13, 9);
  ctx.fillStyle = shade(pal.trim, -0.4);
  ctx.fillRect(5, -15, 4, 9);
  ctx.fillStyle = color;
  ctx.fillRect(-5, -17, 15, 2.4);
  ctx.fillStyle = pal.night ? pal.window : pal.windowOff;
  ctx.fillRect(-2, -13, 5, 3.6);
  // mast, furled sail and a fluttering pennant
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.lineTo(-11, -38);
  ctx.moveTo(-11, -16);
  ctx.lineTo(2, -16);
  ctx.stroke();
  ctx.fillStyle = shade(pal.paper, -0.12);
  ctx.beginPath();
  ctx.ellipse(-4.5, -17.4, 6.6, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const wave = Math.sin(t * 6 + seed) * 1.6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-11, -38);
  ctx.quadraticCurveTo(-6, -37 + wave, -1, -35.5 + wave * 0.5);
  ctx.lineTo(-11, -34);
  ctx.closePath();
  ctx.fill();
  // stern lantern
  ctx.fillStyle = pal.night ? '#ffd27a' : '#e9d3a8';
  ctx.fillRect(21, -12, 3, 3.6);
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(22.5, -6);
  ctx.lineTo(22.5, -12);
  ctx.stroke();
  ctx.restore();
  return [22.5, -10 + bob];
}

/** Festoon strings: [x, y, height] at both ends, in world units and px. Heights 0 mean "roof of that house". */
export const STRINGS = [
  [[2, 3.6, 0], [16, 3.6, 0]],
  [[2, 5.5, 0], [16, 5.5, 0]],
  [[2, 7.4, 0], [16, 7.4, 0]],
  [[3.15, 2.15, 54], [9.15, 2.15, 54]],
  [[9.15, 2.15, 54], [15.15, 2.15, 54]],
  [[3.15, 9.15, 54], [9.15, 9.15, 54]],
  [[9.15, 9.15, 54], [15.15, 9.15, 54]],
  [[4.15, 12.15, 54], [11.15, 12.15, 54]],
  [[11.15, 12.15, 54], [17.15, 12.15, 54]],
];

const glowCache = new Map();
/** Soft round glow, pre-rendered once per colour (used for bulbs, embers and lanterns). */
export function glowSprite(color) {
  let g = glowCache.get(color);
  if (g) return g;
  g = document.createElement('canvas');
  g.width = g.height = 64;
  const c = g.getContext('2d');
  const rg = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, alpha(color, 1));
  rg.addColorStop(0.25, alpha(color, 0.55));
  rg.addColorStop(0.6, alpha(color, 0.14));
  rg.addColorStop(1, alpha(color, 0));
  c.fillStyle = rg;
  c.fillRect(0, 0, 64, 64);
  glowCache.set(color, g);
  return g;
}
