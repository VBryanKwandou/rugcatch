// Deterministic game simulation. The browser runs it live; the server runs it again
// from the recorded inputs to confirm a score before paying out a reward.
// Rules for determinism: fixed tick, seeded PRNG, no Math.sin/cos/atan2 inside the
// step (direction vectors are literal constants), only + - * / and Math.sqrt.

export const TICK_RATE = 30;
export const ROUND_SECONDS = 60;
export const ROUND_TICKS = ROUND_SECONDS * TICK_RATE;
export const WRONG_PENALTY_TICKS = 5 * TICK_RATE;
export const PLAYER_SPEED = 3.1; // tiles per second
export const COIN_BASE_SPEED = 2.0;
export const CATCH_RADIUS = 0.62;
export const FLEE_RADIUS = 3.4;
// Dash: a short burst of speed with a cooldown. Logged as its own input so the
// server replays it exactly like the browser ran it.
export const INPUT_DASH = 99;
export const DASH_TICKS = 9; // 0.3 s
export const DASH_COOLDOWN = 54; // 1.8 s
export const DASH_MULT = 2.25;

// Harbour night-market district. 18 columns x 16 rows.
// . street   P plaza   D dock (walkable)   B building   S stall   T tree   W water
export const MAP = [
  'BBBB..BBBBBB..BBBB',
  'BBBB..BBBBBB..BBBB',
  '..................',
  'BB..PPPPPPPPPP..BB',
  'BB..PSPPSPPSPP..BB',
  'BB..PPPPPPPPPP..BB',
  '....PPPTPPTPPP....',
  'BB..PSPPSPPSPP..BB',
  'BB..PPPPPPPPPP..BB',
  '..................',
  'BBB..BBBB..BBB..BB',
  'BBB..BBBB..BBB..BB',
  '..................',
  'DDDD..DDDDD..DDDD.',
  'WWWDWWWWDWWWWWDWWW',
  'WWWWWWWWWWWWWWWWWW',
];
export const MAP_W = MAP[0].length;
export const MAP_H = MAP.length;
export const PLAYER_START = { x: 9.5, y: 5.5 };

export function tileAt(x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (ty < 0 || ty >= MAP_H || tx < 0 || tx >= MAP_W) return 'B';
  return MAP[ty][tx];
}

export function walkable(x, y) {
  const c = tileAt(x, y);
  return c === '.' || c === 'P' || c === 'D';
}

// 16 compass directions as exact literals (index 0 = +x, counter-clockwise).
export const DIRS = [
  [1, 0], [0.9238795325112867, 0.3826834323650898], [0.7071067811865476, 0.7071067811865476],
  [0.3826834323650898, 0.9238795325112867], [0, 1], [-0.3826834323650898, 0.9238795325112867],
  [-0.7071067811865476, 0.7071067811865476], [-0.9238795325112867, 0.3826834323650898], [-1, 0],
  [-0.9238795325112867, -0.3826834323650898], [-0.7071067811865476, -0.7071067811865476],
  [-0.3826834323650898, -0.9238795325112867], [0, -1], [0.3826834323650898, -0.9238795325112867],
  [0.7071067811865476, -0.7071067811865476], [0.9238795325112867, -0.3826834323650898],
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WALK_TILES = [];
for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (walkable(x + 0.5, y + 0.5)) WALK_TILES.push([x, y]);

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * @param {{seed:number, coins:{thief:boolean, speed:number}[]}} cfg
 */
export function createSim(cfg) {
  const rnd = mulberry32(cfg.seed);
  const s = {
    tick: 0,
    timeLeft: ROUND_TICKS,
    over: false,
    player: { x: PLAYER_START.x, y: PLAYER_START.y, dir: -1, face: 0, moving: false, dash: 0, dashCd: 0 },
    coins: [],
    caught: [],
    wrong: 0,
    events: [], // transient, for effects; cleared by the renderer
  };
  const used = new Set();
  cfg.coins.forEach((c, i) => {
    let tile;
    for (let tries = 0; tries < 200; tries++) {
      tile = WALK_TILES[Math.floor(rnd() * WALK_TILES.length)];
      const dx = tile[0] + 0.5 - PLAYER_START.x;
      const dy = tile[1] + 0.5 - PLAYER_START.y;
      const key = tile[0] + ',' + tile[1];
      if (dx * dx + dy * dy > 16 && !used.has(key)) {
        used.add(key);
        break;
      }
    }
    s.coins.push({
      i,
      thief: !!c.thief,
      speed: COIN_BASE_SPEED * clamp(c.speed || 1, 0.7, 1.45),
      x: tile[0] + 0.5,
      y: tile[1] + 0.5,
      tx: tile[0],
      ty: tile[1],
      ldx: 0,
      ldy: 0,
      alive: true,
      immune: 0,
      fleeing: false,
    });
  });
  s.rnd = rnd;
  return s;
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function chooseNext(s, c) {
  const p = s.player;
  const dxp = c.x - p.x;
  const dyp = c.y - p.y;
  const near = dxp * dxp + dyp * dyp < FLEE_RADIUS * FLEE_RADIUS;
  c.fleeing = near;
  const opts = [];
  for (const [dx, dy] of N4) {
    const nx = c.tx + dx;
    const ny = c.ty + dy;
    if (!walkable(nx + 0.5, ny + 0.5)) continue;
    let w;
    if (near) {
      const ex = nx + 0.5 - p.x;
      const ey = ny + 0.5 - p.y;
      w = ex * ex + ey * ey + s.rnd() * 0.5;
    } else {
      const back = dx === -c.ldx && dy === -c.ldy;
      const straight = dx === c.ldx && dy === c.ldy;
      w = s.rnd() + (straight ? 0.9 : 0) - (back ? 1.2 : 0);
    }
    opts.push([w, dx, dy]);
  }
  if (!opts.length) return;
  opts.sort((a, b) => b[0] - a[0]);
  const [, dx, dy] = opts[0];
  c.tx += dx;
  c.ty += dy;
  c.ldx = dx;
  c.ldy = dy;
}

/** Advance one tick. `dir` is -1 (stand still) or 0..15. `dash` starts a dash when it is ready. */
export function step(s, dir, dash = false) {
  if (s.over) return;
  s.tick++;
  s.timeLeft--;
  const p = s.player;
  if (dir >= 0) p.face = dir;
  if (dash && p.dashCd === 0) {
    p.dash = DASH_TICKS;
    p.dashCd = DASH_COOLDOWN;
    s.events.push({ type: 'dash', x: p.x, y: p.y, dir: p.face });
  }
  // a dash carries the guard forward even from a standstill
  const moveDir = dir >= 0 ? dir : p.dash > 0 ? p.face : -1;
  p.dir = moveDir;
  p.moving = moveDir >= 0;
  if (moveDir >= 0) {
    const v = DIRS[moveDir];
    const d = (PLAYER_SPEED * (p.dash > 0 ? DASH_MULT : 1)) / TICK_RATE;
    const nx = p.x + v[0] * d;
    const ny = p.y + v[1] * d;
    if (walkable(nx, p.y)) p.x = nx;
    if (walkable(p.x, ny)) p.y = ny;
  }
  if (p.dash > 0) p.dash--;
  if (p.dashCd > 0) p.dashCd--;

  for (const c of s.coins) {
    if (!c.alive) continue;
    if (c.immune > 0) c.immune--;
    const gx = c.tx + 0.5;
    const gy = c.ty + 0.5;
    let dx = gx - c.x;
    let dy = gy - c.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const sp = (c.speed * (c.fleeing ? 1.18 : 1)) / TICK_RATE;
    if (dist <= sp) {
      c.x = gx;
      c.y = gy;
      chooseNext(s, c);
    } else {
      c.x += (dx / dist) * sp;
      c.y += (dy / dist) * sp;
    }
    const ex = c.x - p.x;
    const ey = c.y - p.y;
    if (c.immune === 0 && ex * ex + ey * ey < CATCH_RADIUS * CATCH_RADIUS) {
      if (c.thief) {
        c.alive = false;
        s.caught.push(c.i);
        s.events.push({ type: 'catch', i: c.i, x: c.x, y: c.y });
      } else {
        s.wrong++;
        s.timeLeft -= WRONG_PENALTY_TICKS;
        s.events.push({ type: 'wrong', i: c.i, x: c.x, y: c.y });
        // the honest coin is let go and walks off somewhere else
        const t = WALK_TILES[Math.floor(s.rnd() * WALK_TILES.length)];
        c.x = t[0] + 0.5;
        c.y = t[1] + 0.5;
        c.tx = t[0];
        c.ty = t[1];
        c.immune = 45;
      }
    }
  }

  const thievesLeft = s.coins.some((c) => c.thief && c.alive);
  if (s.timeLeft <= 0 || !thievesLeft) {
    s.timeLeft = Math.max(0, s.timeLeft);
    s.over = true;
  }
}

export function scoreOf(s) {
  const thieves = s.coins.filter((c) => c.thief).length;
  const allCaught = s.caught.length === thieves;
  const bonus = allCaught ? Math.floor(s.timeLeft / TICK_RATE) * 5 : 0;
  return {
    caught: s.caught.length,
    thieves,
    wrong: s.wrong,
    allCaught,
    score: Math.max(0, s.caught.length * 100 - s.wrong * 40 + bonus),
    ticks: s.tick,
  };
}

/** A round earns the reward when the player catches at least 3 thieves (or all of them) with at most 1 wrong catch. */
export function qualifies(r) {
  return r.wrong <= 1 && (r.caught >= 3 || (r.allCaught && r.thieves > 0));
}

/**
 * Replays a recorded round. `inputs` is a list of [tick, dir] changes, sorted by tick,
 * where dir INPUT_DASH (99) is a one-off dash press instead of a direction change.
 * Returns the same result the player saw if the log is genuine.
 */
export function replay(cfg, inputs) {
  const s = createSim(cfg);
  let k = 0;
  let dir = -1;
  let guard = 0;
  while (!s.over && guard++ < ROUND_TICKS + 10) {
    let dash = false;
    while (k < inputs.length && inputs[k][0] <= s.tick) {
      if (inputs[k][1] === INPUT_DASH) dash = true;
      else dir = inputs[k][1];
      k++;
    }
    step(s, dir, dash);
  }
  return scoreOf(s);
}
