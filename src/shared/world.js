// The island town around the night market, for the free walk ("Walk the island").
// Every tile is a pure function of its coordinates: nothing is stored, any part of the
// island can be drawn or tested on demand, and two visits always see the same streets.
// Rounds never read this file, so the server replay of a round is unaffected by it.
//
// Layout in tile coordinates (x grows to the lower right on screen, y to the lower left):
// the market district is the 18 x 16 MAP at (0..17, 0..15). Its quay (row 13) is the
// middle of the island's south shore. The island is a rounded square (a superellipse of
// power 4) whose centre lies 1230 tiles north of that quay, with the Clock Tower on it.

import { MAP, MAP_W, MAP_H, PLAYER_SPEED, DASH_MULT, DASH_TICKS, DASH_COOLDOWN } from './sim.js';

export const RING_BAND = 3; // tiles of town drawn around the district in the round view

export const ISLAND_R = 1230;
export const ISLAND_CX = 9;
export const ISLAND_CY = 13.5 - ISLAND_R + 0.5; // -1216: the quay row 13 sits just inside the shore
const COAST_WOBBLE = 44; // how far bays may cut into the rounded square, in tiles

/** Walking pace in the free walk is the guard's pace in a round. */
export const WALK_SPEED = PLAYER_SPEED; // tiles per second
// Fastest sustained pace: dashing every time the cooldown allows.
export const SPRINT_SPEED = PLAYER_SPEED * (1 + ((DASH_MULT - 1) * DASH_TICKS) / DASH_COOLDOWN);

// ── hashing and noise ─────────────────────────────────────────────

/** Integer hash of a tile and a salt, in [0, 1). */
export function h2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s);
  const b = h2(xi + 1, yi, s);
  const c = h2(xi, yi + 1, s);
  const d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const m8 = (v) => ((v % 8) + 8) % 8;
const smooth = (e0, e1, v) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// ── landmarks ─────────────────────────────────────────────────────

export const LANDMARKS = {
  market: { x: 9, y: 6, name: 'Lantern Market' },
  clock: { x: ISLAND_CX, y: ISLAND_CY, name: 'Clock Tower' },
  lighthouse: { x: ISLAND_CX + ISLAND_R - 12, y: ISLAND_CY, name: 'Lighthouse' },
  mill: { x: ISLAND_CX - 620, y: ISLAND_CY - 610, name: 'Windmill' },
};
// The lighthouse stands on this 3 x 3 footprint; the coast keeps its shape around it.
const LH = { x0: LANDMARKS.lighthouse.x - 1, y0: LANDMARKS.lighthouse.y - 1 };
const MILL = { x0: LANDMARKS.mill.x - 1, y0: LANDMARKS.mill.y - 1 };

// ── the shore ─────────────────────────────────────────────────────

/** Superellipse radius of a point: equal to ISLAND_R on the undisturbed shore. */
function qOf(x, y) {
  const dx = Math.abs(x + 0.5 - ISLAND_CX);
  const dy = Math.abs(y + 0.5 - ISLAND_CY);
  const a = dx * dx;
  const b = dy * dy;
  return Math.sqrt(Math.sqrt(a * a + b * b));
}

/** How far the shore is pulled inland at this point (0 near the market and the lighthouse). */
function wobble(x, y) {
  const dm = Math.hypot(x - 9, y - 13);
  const dl = Math.hypot(x - LANDMARKS.lighthouse.x, y - LANDMARKS.lighthouse.y);
  const amp = COAST_WOBBLE * smooth(260, 620, dm) * smooth(30, 90, dl);
  if (amp <= 0) return 0;
  return amp * (vnoise(x / 97, y / 97, 11) * 0.7 + vnoise(x / 23, y / 23, 12) * 0.3);
}

/** True when the tile is part of the island (land, before any pier is added). */
export function isLand(x, y) {
  const q = qOf(x, y);
  if (q <= ISLAND_R - COAST_WOBBLE - 1) return true;
  if (q > ISLAND_R) return false;
  return q <= ISLAND_R - wobble(x, y);
}

/** Rough distance from a land tile to the nearest shore, in tiles. */
export function shoreDistance(x, y) {
  const q = qOf(x, y);
  const lim = q < ISLAND_R - COAST_WOBBLE - 1 ? ISLAND_R - COAST_WOBBLE * 0.5 : ISLAND_R - wobble(x, y);
  return lim - q;
}

// ── districts ─────────────────────────────────────────────────────

export const DISTRICTS = {
  market: 'Lantern Market',
  harbour: 'Harbour Front',
  square: 'Clock Square',
  old: 'Old Town',
  canal: 'Canal Ring',
  gardens: 'Mill Gardens',
  north: 'North Quarter',
  east: 'Lighthouse Quarter',
  west: 'Net Makers Quarter',
  beach: 'North Beach',
  point: 'Lighthouse Point',
  docks: 'West Docks',
};

const CANAL_ROWS = new Set([Math.floor((ISLAND_CY + 360) / 8), Math.floor((ISLAND_CY - 430) / 8)]);
const CANAL_COLS = new Set([Math.floor((ISLAND_CX - 516) / 8), Math.floor((ISLAND_CX + 548) / 8)]);

/** District key for a tile (used to pick buildings and for the name shown while walking). */
export function districtAt(x, y) {
  if (Math.abs(x - 9) < 40 && y > -30 && y < 20) return 'market';
  const dx = x + 0.5 - ISLAND_CX;
  const dy = y + 0.5 - ISLAND_CY;
  if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return 'square';
  const shore = shoreDistance(x, y);
  const rr = qOf(x, y) / ISLAND_R;
  if (shore < 34) {
    if (dy > Math.abs(dx) * 0.6) return 'harbour';
    if (dx > Math.abs(dy)) return 'point';
    if (dy < 0 && Math.abs(dx) < Math.abs(dy)) return 'beach';
    return 'docks';
  }
  if (rr < 0.38) return 'old';
  if (rr < 0.64) return 'canal';
  if (dy < 0 && dx < 0) return 'gardens';
  if (dy < 0) return 'north';
  return dx > 0 ? 'east' : 'west';
}

// ── tiles ─────────────────────────────────────────────────────────
// .  street (cobbles)      P  plaza (flagstones)   G  grass       A  sand
// Q  quay stone            D  timber dock / pier   R  bridge      W  water
// B  house                 X  warehouse            H  house in the band round the district
// S  market stall          T  tree                 F  fountain    C  clock tower
// L  lighthouse            M  windmill
export const WALKABLE = new Set(['.', 'P', 'G', 'A', 'Q', 'D', 'R']);
export const TALL = new Set(['B', 'X', 'H', 'C', 'L', 'M']);

const WEST_STREETS = new Set();
const NORTH_STREETS = new Set();
const WALK_IN_MAP = new Set(['.', 'P', 'D']);
for (let y = 0; y < MAP_H; y++) if (WALK_IN_MAP.has(MAP[y][0])) WEST_STREETS.add(y);
for (let x = 0; x < MAP_W; x++) if (WALK_IN_MAP.has(MAP[0][x])) NORTH_STREETS.add(x);

/** The district and the band of town around it, exactly as the round view paints them. */
export function bandKind(x, y) {
  if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) return MAP[y][x];
  if (y >= 14) return 'W';
  if (y === 13) return 'Q';
  if (x >= MAP_W) return y < 0 ? 'H' : '.';
  if (x < 0 && y >= 0) return WEST_STREETS.has(y) ? '.' : 'H';
  if (y < 0 && x >= 0) return NORTH_STREETS.has(x) ? '.' : 'H';
  return 'H';
}

const inBand = (x, y) => x >= -RING_BAND && x < MAP_W + RING_BAND && y >= -RING_BAND && y < MAP_H;

const BLOCK_KINDS = {
  market: [['houses', 1]],
  harbour: [['warehouse', 0.55], ['houses', 0.35], ['plaza', 0.1]],
  old: [['houses', 0.62], ['court', 0.14], ['plaza', 0.14], ['park', 0.1]],
  canal: [['houses', 0.5], ['court', 0.22], ['plaza', 0.12], ['park', 0.16]],
  gardens: [['park', 0.42], ['villas', 0.46], ['plaza', 0.12]],
  north: [['villas', 0.5], ['houses', 0.26], ['park', 0.14], ['plaza', 0.1]],
  east: [['villas', 0.46], ['houses', 0.3], ['park', 0.14], ['plaza', 0.1]],
  west: [['houses', 0.4], ['villas', 0.34], ['warehouse', 0.12], ['park', 0.08], ['plaza', 0.06]],
  beach: [['villas', 0.6], ['park', 0.4]],
  point: [['villas', 0.55], ['park', 0.3], ['plaza', 0.15]],
  docks: [['warehouse', 0.6], ['houses', 0.3], ['plaza', 0.1]],
  square: [['plaza', 1]],
};

const blockMemo = new Map();
/** What fills the 6 x 6 block (bx, by). */
export function blockKind(bx, by) {
  const key = (bx + 4096) * 8192 + (by + 4096);
  let k = blockMemo.get(key);
  if (k === undefined) {
    k = pickBlock(bx, by);
    if (blockMemo.size > 50000) blockMemo.clear();
    blockMemo.set(key, k);
  }
  return k;
}

function pickBlock(bx, by) {
  const cx = bx * 8 + 9; // block centre tile
  const cy = by * 8 + 6;
  const d = districtAt(cx, cy);
  const list = BLOCK_KINDS[d] || BLOCK_KINDS.old;
  let r = h2(bx, by, 3);
  for (const [k, p] of list) {
    if (r < p) return k;
    r -= p;
  }
  return list[0][0];
}

function blockTile(kind, lx, ly, x, y) {
  const edge = lx === 0 || ly === 0 || lx === 5 || ly === 5;
  switch (kind) {
    case 'houses':
      return 'B';
    case 'warehouse':
      return 'X';
    case 'court':
      // a ring of houses round a small garden courtyard
      if (lx === 0 || ly === 0 || lx === 5 || ly === 5 || lx === 1 || ly === 1) return 'B';
      return (lx === 3 && ly === 3) || h2(x, y, 7) < 0.12 ? 'T' : 'G';
    case 'villas':
      // houses face the two streets in front of the block (+x and +y), gardens behind
      if (ly >= 4 || lx >= 4) return (lx + ly) % 5 === 0 && edge ? 'G' : 'B';
      return h2(x, y, 8) < 0.2 ? 'T' : 'G';
    case 'park':
      if ((lx === 1 || lx === 4) && (ly === 1 || ly === 4)) return 'T';
      return h2(x, y, 9) < 0.16 && !(lx === 2 || lx === 3) ? 'T' : 'G';
    case 'plaza':
      if ((lx === 2 || lx === 3) && (ly === 2 || ly === 3)) return 'F';
      if ((lx === 0 || lx === 5) && (ly === 0 || ly === 5)) return 'T';
      if (ly === 5 && (lx === 2 || lx === 3) && h2(x, y, 10) < 0.7) return 'S';
      return 'P';
    default:
      return 'B';
  }
}

const memo = new Map();
/** Tile code at integer (x, y) anywhere in the world. Results are memoised: the renderer asks for the same tiles often. */
export function worldKind(x, y) {
  const key = (x + 8192) * 16384 + (y + 8192);
  let k = memo.get(key);
  if (k === undefined) {
    k = computeKind(x, y);
    if (memo.size > 400000) memo.clear();
    memo.set(key, k);
  }
  return k;
}

function computeKind(x, y) {
  if (inBand(x, y)) return bandKind(x, y);
  const land = isLand(x, y);
  if (!land) {
    // piers reach into the sea from the south quay, away from the market's own docks
    if (y >= 14 && y <= 20 && Math.abs(x - 9) > 24 && Math.abs(x - 9) < 190) {
      const k = ((x % 40) + 40) % 40;
      if ((k === 0 || k === 1) && isLand(x, 13)) return 'D';
    }
    // a short breakwater under the lighthouse
    if (y === LANDMARKS.lighthouse.y && x > LH.x0 && x <= LH.x0 + 9) return 'Q';
    return 'W';
  }
  // landmarks
  if (x >= LH.x0 && x < LH.x0 + 3 && y >= LH.y0 && y < LH.y0 + 3) return 'L';
  if (x >= MILL.x0 && x < MILL.x0 + 3 && y >= MILL.y0 && y < MILL.y0 + 3) return 'M';
  // the shore itself: every land tile next to the sea is closer than 2.2 tiles to it
  const shore = shoreDistance(x, y);
  const nearSouth = y > ISLAND_CY + ISLAND_R * 0.55;
  if (shore < 2.2) {
    return nearSouth || districtAt(x, y) === 'docks' || Math.hypot(x - LANDMARKS.lighthouse.x, y - LANDMARKS.lighthouse.y) < 26 ? 'Q' : 'A';
  }
  if (shore < 4.5 && !nearSouth) return 'A';
  if (shore < 6) return nearSouth ? '.' : 'G';
  // the clock square at the centre of the island
  const sx = x - Math.floor(ISLAND_CX);
  const sy = y - Math.floor(ISLAND_CY);
  if (Math.abs(sx + 0.5) < 15 && Math.abs(sy + 0.5) < 15) {
    if (sx >= -2 && sx <= 1 && sy >= -2 && sy <= 1) return 'C';
    const r = Math.hypot(sx + 0.5, sy + 0.5);
    if ((Math.abs(sx + 0.5) === 7.5 || Math.abs(sy + 0.5) === 7.5) && Math.abs(sx + 0.5) <= 7.5 && Math.abs(sy + 0.5) <= 7.5 && (sx + sy) % 3 === 0) return 'T';
    if (r > 10.5 && r < 11.5 && h2(x, y, 4) < 0.3) return 'S';
    return 'P';
  }
  // the windmill's green
  if (Math.abs(x - LANDMARKS.mill.x) < 9 && Math.abs(y - LANDMARKS.mill.y) < 9) return h2(x, y, 5) < 0.1 ? 'T' : 'G';
  // street grid: columns where x % 8 is 4 or 5, rows where y % 8 is 1 or 2
  const cx = m8(x);
  const cy = m8(y);
  const col = cx === 4 || cx === 5;
  const row = cy === 1 || cy === 2;
  // canals replace a few long streets; bridges carry every third cross street over them
  if (row && CANAL_ROWS.has(Math.floor(y / 8))) {
    if (col && ((Math.floor(x / 8) % 3) + 3) % 3 === 0) return 'R';
    return 'W';
  }
  if (col && CANAL_COLS.has(Math.floor(x / 8))) {
    if (row && ((Math.floor(y / 8) % 3) + 3) % 3 === 0) return 'R';
    return 'W';
  }
  if (col || row) return '.';
  // canal quays: the first row of a block beside a canal is a walkable stone edge
  if ((cy === 3 && CANAL_ROWS.has(Math.floor((y - 2) / 8))) || (cy === 0 && CANAL_ROWS.has(Math.floor((y + 1) / 8)))) return 'Q';
  if ((cx === 6 && CANAL_COLS.has(Math.floor((x - 2) / 8))) || (cx === 3 && CANAL_COLS.has(Math.floor((x + 1) / 8)))) return 'Q';
  const bx = Math.floor((x - 6) / 8);
  const by = Math.floor((y - 3) / 8);
  return blockTile(blockKind(bx, by), m8(x - 6), m8(y - 3), x, y);
}

export const walkableKind = (k) => WALKABLE.has(k);

/** True when a point (in tiles, fractional) can be stood on. */
export function worldWalkable(x, y) {
  return WALKABLE.has(worldKind(Math.floor(x), Math.floor(y)));
}

/** Seconds needed to cover `tiles` at walking pace and at the fastest sustained pace. */
export function walkTimes(tiles) {
  return { walk: tiles / WALK_SPEED, sprint: tiles / SPRINT_SPEED };
}

// House types for the town: a fixed catalogue so the sprites can be shared between houses.
export const HOUSE_TYPES = 40;
export function houseType(x, y, kind) {
  // cells of the same 2 x 2 group share a type, so a pair of cells reads as one building
  const t = Math.floor(h2(Math.floor(x / 2), Math.floor(y / 2), kind === 'X' ? 21 : 20) * HOUSE_TYPES);
  return kind === 'X' ? 100 + (t % 8) : t;
}
