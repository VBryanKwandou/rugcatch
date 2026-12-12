// Hand-drawn isometric art, generated in code. Every sprite here is original to Rugcatch.
import { MAP, MAP_W, MAP_H, mulberry32 } from '../shared/sim.js';

export const TW = 64; // tile width in px
export const TH = 32; // tile height in px

export const iso = (x, y) => [(x - y) * (TW / 2), (x + y) * (TH / 2)];

export const PALETTES = {
  night: {
    sky: '#141226',
    ink: '#120f1f',
    cobble: '#3b3756',
    cobble2: '#34304d',
    plaza: '#4a4060',
    plaza2: '#42395a',
    dock: '#6b4e3a',
    dock2: '#5a412f',
    water: '#16304a',
    water2: '#1d3d5c',
    shade: 'rgba(10,8,24,0.55)',
    tint: 'rgba(20,16,52,0.42)',
    walls: ['#a65a46', '#3c736f', '#b8893a', '#6a4a69', '#4f6a8f', '#8a6f5a'],
    roofs: ['#4b2a33', '#2c3a4a', '#5a3b2a', '#3a2c48'],
    window: '#ffcf73',
    windowOff: '#2a2740',
    leaf: '#2f5a49',
    leaf2: '#244a3c',
    lampGlow: 'rgba(255,190,100,',
    paper: '#f1e6cf',
  },
  dusk: {
    sky: '#d8dbe8',
    ink: '#2a2238',
    cobble: '#b9bdd2',
    cobble2: '#aeb2c9',
    plaza: '#d6c8b4',
    plaza2: '#cbbca6',
    dock: '#a47c5c',
    dock2: '#936c4e',
    water: '#5f86ad',
    water2: '#6f96bc',
    shade: 'rgba(42,34,56,0.28)',
    tint: 'rgba(120,110,190,0.10)',
    walls: ['#d07b5f', '#5f9c96', '#dcae55', '#9b739a', '#7590b6', '#b3957c'],
    roofs: ['#7a3f48', '#46586d', '#8a5a3c', '#5a4672'],
    window: '#ffe2a3',
    windowOff: '#5d5a78',
    leaf: '#4f8a6e',
    leaf2: '#3f7660',
    lampGlow: 'rgba(255,200,120,',
    paper: '#fbf6ec',
  },
};

// Roughened line: tiny seeded wobble so edges read as pen strokes, not vectors.
function rough(ctx, pts, rnd, close = true, wob = 0.7) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const jx = (rnd() - 0.5) * wob;
    const jy = (rnd() - 0.5) * wob;
    if (i === 0) ctx.moveTo(x + jx, y + jy);
    else ctx.lineTo(x + jx, y + jy);
  });
  if (close) ctx.closePath();
}

function hatch(ctx, pts, gap, color, rnd, alpha = 0.35) {
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs) - 40;
  const maxX = Math.max(...xs) + 40;
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 0.9;
  for (let x = minX; x < maxX; x += gap) {
    ctx.beginPath();
    ctx.moveTo(x + (rnd() - 0.5), minY - 2);
    ctx.lineTo(x + (maxY - minY) * 0.6 + (rnd() - 0.5), maxY + 2);
    ctx.stroke();
  }
  ctx.restore();
}

function diamond(cx, cy, w = TW, h = TH) {
  return [
    [cx, cy - h / 2],
    [cx + w / 2, cy],
    [cx, cy + h / 2],
    [cx - w / 2, cy],
  ];
}

/** Ground layer: cobbles, plaza flagstones, docks and water bed. Drawn once. */
export function drawGround(ctx, pal, ox, oy) {
  const rnd = mulberry32(7);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const c = MAP[y][x];
      const [sx, sy] = iso(x + 0.5, y + 0.5);
      const cx = sx + ox;
      const cy = sy + oy;
      let fill = (x + y) % 2 ? pal.cobble : pal.cobble2;
      if (c === 'P' || c === 'S' || c === 'T') fill = (x + y) % 2 ? pal.plaza : pal.plaza2;
      if (c === 'D') fill = (x + y) % 2 ? pal.dock : pal.dock2;
      if (c === 'W') fill = (x + y) % 2 ? pal.water : pal.water2;
      if (c === 'B') fill = pal.cobble2;
      const d = diamond(cx, cy);
      ctx.fillStyle = fill;
      rough(ctx, d, rnd, true, 0.4);
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.globalAlpha = c === 'W' ? 0.12 : 0.28;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // cobble specks and plank lines
      if (c === '.' || c === 'B') {
        ctx.fillStyle = pal.ink;
        ctx.globalAlpha = 0.18;
        for (let k = 0; k < 5; k++) {
          const px = cx + (rnd() - 0.5) * 34;
          const py = cy + (rnd() - 0.5) * 14;
          ctx.beginPath();
          ctx.ellipse(px, py, 2.6, 1.3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (c === 'D') {
        ctx.strokeStyle = pal.ink;
        ctx.globalAlpha = 0.35;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(cx - 16 + k * 8, cy - 8 + k * 4 + 8);
          ctx.lineTo(cx + 16 + k * 8 - 16, cy + 8 + k * 4 - 8 + 8);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (c === 'P') {
        ctx.strokeStyle = pal.ink;
        ctx.globalAlpha = 0.15;
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy);
        ctx.lineTo(cx + 16, cy);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
}

const blockCache = new Map();

function blockId(x, y) {
  // buildings in the same contiguous run share a colour so blocks read as single houses
  return Math.floor(x / 2) * 31 + Math.floor(y / 2) * 17;
}

/** One building cell as a sprite. Returns {canvas, ax, ay} where (ax, ay) is the ground anchor. */
export function buildingSprite(x, y, pal, key, dpr) {
  const ck = `${key}:${x},${y}:${dpr}`;
  if (blockCache.has(ck)) return blockCache.get(ck);
  const rnd = mulberry32(blockId(x, y) * 977 + 13);
  const rndCell = mulberry32(x * 131 + y * 71 + 5);
  const floors = 2 + Math.floor(rnd() * 2);
  const H = floors * 26 + 6;
  const wall = pal.walls[Math.floor(rnd() * pal.walls.length)];
  const roof = pal.roofs[Math.floor(rnd() * pal.roofs.length)];
  const w = TW + 8;
  const h = TH + H + 34;
  const cv = document.createElement('canvas');
  cv.width = w * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const base = h - TH / 2 - 2; // y of tile centre
  const top = base - H;
  const L = [cx - TW / 2, base];
  const B = [cx, base + TH / 2];
  const R = [cx + TW / 2, base];
  const T = [cx, base - TH / 2];
  ctx.lineJoin = 'round';
  // left (south-west) face, lit
  const left = [[L[0], L[1] - H], [B[0], B[1] - H], B, L];
  ctx.fillStyle = wall;
  rough(ctx, left, rndCell);
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // right (south-east) face, in shade with hatching
  const right = [[B[0], B[1] - H], [R[0], R[1] - H], R, B];
  ctx.fillStyle = wall;
  rough(ctx, right, rndCell);
  ctx.fill();
  ctx.fillStyle = pal.shade;
  ctx.fill();
  hatch(ctx, right, 4, pal.ink, rndCell, 0.28);
  rough(ctx, right, rndCell);
  ctx.strokeStyle = pal.ink;
  ctx.stroke();
  // windows: two per floor per face, some lit
  const winLit = [];
  for (let f = 0; f < floors; f++) {
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 2; k++) {
        const lit = rndCell() > 0.38;
        const t = 0.28 + k * 0.42;
        let wx, wy;
        if (side === 0) {
          wx = L[0] + (B[0] - L[0]) * t;
          wy = L[1] + (B[1] - L[1]) * t - 12 - f * 26;
        } else {
          wx = B[0] + (R[0] - B[0]) * t;
          wy = B[1] + (R[1] - B[1]) * t - 12 - f * 26;
        }
        const sl = side === 0 ? 0.5 : -0.5;
        const pts = [
          [wx - 4, wy - 7 - 4 * sl],
          [wx + 4, wy - 7 + 4 * sl],
          [wx + 4, wy + 4 * sl + 1],
          [wx - 4, wy - 4 * sl + 1],
        ];
        ctx.fillStyle = lit ? pal.window : pal.windowOff;
        rough(ctx, pts, rndCell, true, 0.3);
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1;
        ctx.stroke();
        // mullion
        ctx.beginPath();
        ctx.moveTo(wx, wy - 7);
        ctx.lineTo(wx, wy + 1);
        ctx.stroke();
        if (lit) winLit.push([wx - cx, wy - base]);
      }
    }
  }
  // door on the lit face at ground floor for some cells
  if (rndCell() > 0.55) {
    const t = 0.5;
    const dx = L[0] + (B[0] - L[0]) * t;
    const dy = L[1] + (B[1] - L[1]) * t;
    ctx.fillStyle = pal.roofs[0];
    rough(ctx, [[dx - 5, dy - 16 - 2.5], [dx + 5, dy - 16 + 2.5], [dx + 5, dy + 2.5], [dx - 5, dy - 2.5]], rndCell, true, 0.3);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.stroke();
  }
  // pitched roof
  const rh = 16;
  const RT = [[T[0], T[1] - H], [R[0], R[1] - H], [B[0], B[1] - H], [L[0], L[1] - H]];
  const ridgeA = [(RT[3][0] + RT[0][0]) / 2, (RT[3][1] + RT[0][1]) / 2 - rh];
  const ridgeB = [(RT[2][0] + RT[1][0]) / 2, (RT[2][1] + RT[1][1]) / 2 - rh];
  const slopeFront = [RT[3], RT[2], ridgeB, ridgeA];
  const slopeBack = [ridgeA, ridgeB, RT[1], RT[0]];
  ctx.fillStyle = roof;
  rough(ctx, slopeBack, rndCell);
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.stroke();
  ctx.fillStyle = roof;
  rough(ctx, slopeFront, rndCell);
  ctx.fill();
  hatch(ctx, slopeFront, 3.5, pal.ink, rndCell, 0.22);
  rough(ctx, slopeFront, rndCell);
  ctx.stroke();
  // gable end
  const gable = [RT[2], RT[1], ridgeB];
  ctx.fillStyle = wall;
  rough(ctx, gable, rndCell);
  ctx.fill();
  ctx.fillStyle = pal.shade;
  ctx.fill();
  ctx.stroke();
  // chimney sometimes
  if (rndCell() > 0.6) {
    const chx = ridgeA[0] + (ridgeB[0] - ridgeA[0]) * 0.35;
    const chy = ridgeA[1] + (ridgeB[1] - ridgeA[1]) * 0.35;
    ctx.fillStyle = pal.roofs[2];
    rough(ctx, [[chx - 4, chy - 12], [chx + 4, chy - 10], [chx + 4, chy + 2], [chx - 4, chy]], rndCell, true, 0.3);
    ctx.fill();
    ctx.stroke();
  }
  const sprite = { canvas: cv, w, h, ax: cx, ay: base, windows: winLit };
  blockCache.set(ck, sprite);
  return sprite;
}

const AWNINGS = [
  ['#c8484a', '#f1e6cf'],
  ['#2f7f74', '#f1e6cf'],
  ['#d8a03a', '#f6ecd6'],
  ['#5e5aa8', '#f1e6cf'],
];

export function stallSprite(x, y, pal, key, dpr) {
  const ck = `stall:${key}:${x},${y}:${dpr}`;
  if (blockCache.has(ck)) return blockCache.get(ck);
  const rnd = mulberry32(x * 41 + y * 7);
  const [c1, c2] = AWNINGS[(x + y) % AWNINGS.length];
  const w = TW + 10;
  const h = 86;
  const cv = document.createElement('canvas');
  cv.width = w * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const base = h - TH / 2 - 2;
  const s = 0.78;
  const L = [cx - (TW / 2) * s, base];
  const B = [cx, base + (TH / 2) * s];
  const R = [cx + (TW / 2) * s, base];
  const T = [cx, base - (TH / 2) * s];
  const ch = 16;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.2;
  // counter
  for (const face of [
    [[L[0], L[1] - ch], [B[0], B[1] - ch], B, L],
    [[B[0], B[1] - ch], [R[0], R[1] - ch], R, B],
  ]) {
    ctx.fillStyle = pal.dock;
    rough(ctx, face, rnd);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = pal.shade;
  rough(ctx, [[B[0], B[1] - ch], [R[0], R[1] - ch], R, B], rnd);
  ctx.fill();
  // goods on top
  const topY = (p) => [p[0], p[1] - ch];
  ctx.fillStyle = pal.dock2;
  rough(ctx, [topY(T), topY(R), topY(B), topY(L)], rnd);
  ctx.fill();
  ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const gx = cx + (rnd() - 0.5) * 30;
    const gy = base - ch + (rnd() - 0.5) * 8;
    ctx.fillStyle = ['#e2763b', '#d9c24a', '#8fbf5a', '#c84a4a'][k % 4];
    ctx.beginPath();
    ctx.arc(gx, gy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // posts
  const postH = 30;
  for (const p of [L, B, R]) {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1] - ch);
    ctx.lineTo(p[0], p[1] - ch - postH);
    ctx.stroke();
  }
  // striped awning
  const a = (p, lift) => [p[0], p[1] - ch - postH - lift];
  const aw = [a(T, 6), a(R, 2), a(B, 0), a(L, 2)];
  ctx.fillStyle = c2;
  rough(ctx, aw, rnd);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c1;
  for (let k = -6; k < 6; k += 2) {
    ctx.beginPath();
    const ox = k * 7;
    ctx.moveTo(cx + ox, base - 120);
    ctx.lineTo(cx + ox + 7, base - 120);
    ctx.lineTo(cx + ox + 7 + 40, base);
    ctx.lineTo(cx + ox + 40, base);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  rough(ctx, aw, rnd);
  ctx.stroke();
  // scalloped valance
  ctx.fillStyle = c1;
  const v0 = aw[3];
  const v1 = aw[2];
  for (let k = 0; k < 4; k++) {
    const px = v0[0] + ((v1[0] - v0[0]) * (k + 0.5)) / 4;
    const py = v0[1] + ((v1[1] - v0[1]) * (k + 0.5)) / 4;
    ctx.beginPath();
    ctx.arc(px, py + 1, 4, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  const sprite = { canvas: cv, w, h, ax: cx, ay: base, lantern: [a(L, 0)[0] - cx, a(L, 0)[1] - base + 4] };
  blockCache.set(ck, sprite);
  return sprite;
}

export function treeSprite(x, y, pal, key, dpr) {
  const ck = `tree:${key}:${x},${y}:${dpr}`;
  if (blockCache.has(ck)) return blockCache.get(ck);
  const rnd = mulberry32(x * 11 + y * 97);
  const w = 60;
  const h = 96;
  const cv = document.createElement('canvas');
  cv.width = w * dpr;
  cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const base = h - 12;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.2;
  // planter
  ctx.fillStyle = pal.dock2;
  rough(ctx, diamond(cx, base, 30, 15), rnd);
  ctx.fill();
  ctx.stroke();
  // trunk
  ctx.fillStyle = '#5b3f2c';
  ctx.fillRect(cx - 2.5, base - 30, 5, 30);
  ctx.strokeRect(cx - 2.5, base - 30, 5, 30);
  // canopy: three overlapping blobs with hatching underneath
  const blobs = [
    [cx - 9, base - 44, 15],
    [cx + 9, base - 46, 14],
    [cx, base - 58, 16],
  ];
  for (const [bx, by, r] of blobs) {
    ctx.fillStyle = pal.leaf;
    ctx.beginPath();
    for (let k = 0; k <= 14; k++) {
      const ang = (k / 14) * Math.PI * 2;
      const rr = r + (rnd() - 0.5) * 3;
      const px = bx + Math.cos(ang) * rr;
      const py = by + Math.sin(ang) * rr * 0.9;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, base - 44, 22, 0, Math.PI);
  ctx.clip();
  ctx.fillStyle = pal.leaf2;
  ctx.fillRect(cx - 30, base - 50, 60, 30);
  ctx.restore();
  const sprite = { canvas: cv, w, h, ax: cx, ay: base };
  blockCache.set(ck, sprite);
  return sprite;
}

// Street lamps sit on these street tiles (decor only, never block movement).
export const LAMPS = [
  [3, 2], [9, 2], [15, 2], [3, 9], [9, 9], [15, 9], [1, 6], [16, 6], [4, 12], [11, 12], [17, 12], [6, 13], [14, 13],
];

export function drawLamp(ctx, sx, sy, pal, t, glowOn) {
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 40);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.fillStyle = pal.ink;
  ctx.fillRect(sx - 3, sy - 2, 6, 3);
  ctx.fillStyle = glowOn ? pal.window : pal.windowOff;
  ctx.beginPath();
  ctx.moveTo(sx - 5, sy - 40);
  ctx.lineTo(sx + 5, sy - 40);
  ctx.lineTo(sx + 3.5, sy - 50);
  ctx.lineTo(sx - 3.5, sy - 50);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy - 50);
  ctx.lineTo(sx, sy - 55);
  ctx.lineTo(sx + 6, sy - 50);
  ctx.closePath();
  ctx.fill();
}

export const BOATS = [
  [2.2, 14.9, '#c8484a'],
  [10.6, 15.2, '#2f7f74'],
  [16.4, 14.8, '#d8a03a'],
];

export function drawBoat(ctx, sx, sy, color, pal, t, seed) {
  const bob = Math.sin(t * 1.6 + seed) * 2;
  const tilt = Math.sin(t * 1.1 + seed) * 0.05;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate(tilt);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.3;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-22, -6);
  ctx.lineTo(22, -6);
  ctx.lineTo(15, 5);
  ctx.lineTo(-15, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.fillStyle = pal.paper;
  ctx.beginPath();
  ctx.moveTo(1, -32);
  ctx.lineTo(16, -10);
  ctx.lineTo(1, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
