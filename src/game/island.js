// "Walk the island": the guard leaves the market and walks the whole town, no timer.
// The island is far too big to paint at once (2,460 tiles across), so it is cut into
// 16 x 16 chunks. A chunk's ground, shadows and street lights are baked into canvases the
// first time it comes near the screen; its houses, trees and lamps become depth-sorted
// props drawn with the guard and the passers-by. Chunks far behind are dropped again.
import { Game } from './engine.js';
import { TICK_RATE, DIRS, DASH_TICKS, DASH_COOLDOWN, DASH_MULT, MAP_W, MAP_H, PLAYER_START, mulberry32 } from '../shared/sim.js';
import {
  worldKind, WALKABLE, TALL, LANDMARKS, DISTRICTS, districtAt, houseType, h2, WALK_SPEED,
  ISLAND_CX, ISLAND_CY, ISLAND_R, isLand, shoreDistance,
} from '../shared/world.js';
import {
  TW, TH, iso, typeSprite, typeInfo, treeSprite, stallSprite, glowSprite, alpha, mix, poly,
  setKindLookup, drawWaterEdge, drawCurbs, drawAO, drawManhole, LAMP_H,
} from './art.js';
import {
  makeStamps, fountainSprite, clockTowerSprite, lighthouseSprite, millSprite, drawMillSails, drawRailing, drawBeam,
} from './island-art.js';
import { drawPersonCached, makeLook } from './actors.js';

const CH = 16;
const B = 2; // border tiles read around a chunk (neighbour lookups, shadows from the west)
const TAU = Math.PI * 2;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BOAT_COLORS = ['#b8403f', '#2f7068', '#c48f3a', '#3c5a8a', '#7a5a9a', '#5e7d3a'];
const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
const m8 = (v) => ((v % 8) + 8) % 8;

/** People out for an evening walk, kept within a short distance of the guard. */
class IslandCrowd {
  constructor(n, pal, game) {
    this.n = n;
    this.pal = pal;
    this.game = game;
    this.rnd = mulberry32(2024);
    this.people = [];
  }

  setPalette(pal) {
    this.pal = pal;
    const r = mulberry32(99);
    for (const p of this.people) p.look = makeLook(r, pal);
  }

  spawn(px, py, dmin, dmax) {
    for (let k = 0; k < 24; k++) {
      const a = this.rnd() * TAU;
      const d = dmin + this.rnd() * (dmax - dmin);
      const x = Math.floor(px + Math.cos(a) * d);
      const y = Math.floor(py + Math.sin(a) * d);
      if (!WALKABLE.has(worldKind(x, y))) continue;
      return {
        x: x + 0.5, y: y + 0.5, tx: x, ty: y, ldx: 0, ldy: 0, jx: 0, jy: 0,
        speed: 0.7 + this.rnd() * 0.45, walk: this.rnd() * 6, moving: false, vx: 0, vy: 1,
        wait: this.rnd() * 1.5, look: makeLook(this.rnd, this.pal),
      };
    }
    return null;
  }

  next(p) {
    const opts = [];
    for (const [dx, dy] of N4) {
      if (!WALKABLE.has(worldKind(p.tx + dx, p.ty + dy))) continue;
      const back = dx === -p.ldx && dy === -p.ldy;
      const straight = dx === p.ldx && dy === p.ldy;
      opts.push([this.rnd() + (straight ? 1.1 : 0) - (back ? 1.4 : 0), dx, dy]);
    }
    if (!opts.length) return;
    opts.sort((a, b) => b[0] - a[0]);
    const [, dx, dy] = opts[0];
    p.tx += dx;
    p.ty += dy;
    p.ldx = dx;
    p.ldy = dy;
    p.jx = (this.rnd() - 0.5) * 0.4;
    p.jy = (this.rnd() - 0.5) * 0.4;
  }

  update(dt) {
    const pl = this.game.sim.player;
    while (this.people.length < this.n) {
      const p = this.spawn(pl.x, pl.y, this.people.length < this.n / 2 ? 3 : 8, 16);
      if (!p) break;
      this.people.push(p);
    }
    for (let i = 0; i < this.people.length; i++) {
      let p = this.people[i];
      if (Math.abs(p.x - pl.x) + Math.abs(p.y - pl.y) > 34) {
        const q = this.spawn(pl.x, pl.y, 18, 24);
        if (q) this.people[i] = p = q;
        continue;
      }
      if (p.wait > 0) {
        p.wait -= dt;
        p.moving = false;
        continue;
      }
      const gx = p.tx + 0.5 + p.jx;
      const gy = p.ty + 0.5 + p.jy;
      const dx = gx - p.x;
      const dy = gy - p.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = p.speed * dt;
      if (dist <= stepLen) {
        p.x = gx;
        p.y = gy;
        if (this.rnd() < 0.04) p.wait = 1 + this.rnd() * 2.5;
        this.next(p);
      } else {
        p.x += (dx / dist) * stepLen;
        p.y += (dy / dist) * stepLen;
        p.vx = dx / dist;
        p.vy = dy / dist;
      }
      p.walk += dt * 8.5 * p.speed;
      p.moving = true;
    }
  }
}

export class IslandWalk extends Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} opts same as Game, plus onInfo?: (info) => void called a few times a second
   */
  constructor(canvas, opts = {}) {
    super(canvas, { seed: 1, coins: [] }, { ...opts, crowd: 0 });
    this.ringless = true;
    this.started = true;
    this.introZ = 1;
    this.chunks = new Map();
    this.walked = 0;
    this.crowd = new IslandCrowd(this.low ? 10 : 16, this.pal, this);
    this.camera = { x: this.sim.player.x, y: this.sim.player.y };
    this.infoTimer = 0;
    this.millAngle = 0;
    this.resize();
  }

  /* ── setup ─────────────────────────────────────────────────────── */

  resize() {
    super.resize();
    // a little wider than a round, so a street and its houses fit on a phone
    this.scale = Math.max(0.62, Math.min(1.25, this.cw / 1150)) * this.opts.zoom;
    this.groundCanvas = null;
    this.chunks?.clear();
    this.stamps = null;
  }

  setTheme(theme) {
    super.setTheme(theme);
    this.chunks?.clear();
    this.stamps = null;
  }

  get res() {
    return Math.min(this.dpr * this.scale, 1.75);
  }

  /* ── walking ───────────────────────────────────────────────────── */

  update(dt) {
    if (!this.paused) {
      this.acc += dt;
      const stepDt = 1 / TICK_RATE;
      while (this.acc >= stepDt) {
        this.acc -= stepDt;
        this.walkStep();
      }
    } else {
      this.acc = 0;
    }
    super.update(dt);
    this.millAngle += dt * 0.7;
    this.infoTimer -= dt;
    if (this.infoTimer <= 0 && this.opts.onInfo) {
      this.infoTimer = 0.25;
      this.opts.onInfo(this.info());
    }
  }

  walkStep() {
    const p = this.sim.player;
    const dir = this.currentDir();
    if (dir >= 0) p.face = dir;
    if (this.dashQueued && p.dashCd === 0) {
      p.dash = DASH_TICKS;
      p.dashCd = DASH_COOLDOWN;
      this.onSimEvent({ type: 'dash', x: p.x, y: p.y, dir: p.face });
    }
    this.dashQueued = false;
    const moveDir = dir >= 0 ? dir : p.dash > 0 ? p.face : -1;
    p.dir = moveDir;
    p.moving = moveDir >= 0;
    if (moveDir >= 0) {
      const v = DIRS[moveDir];
      const d = (WALK_SPEED * (p.dash > 0 ? DASH_MULT : 1)) / TICK_RATE;
      const ox = p.x;
      const oy = p.y;
      const nx = p.x + v[0] * d;
      const ny = p.y + v[1] * d;
      if (WALKABLE.has(worldKind(Math.floor(nx), Math.floor(p.y)))) p.x = nx;
      if (WALKABLE.has(worldKind(Math.floor(p.x), Math.floor(ny)))) p.y = ny;
      this.walked += Math.hypot(p.x - ox, p.y - oy);
    }
    if (p.dash > 0) p.dash--;
    if (p.dashCd > 0) p.dashCd--;
  }

  /** Back to the market square, where the walk started. */
  home() {
    const p = this.sim.player;
    p.x = PLAYER_START.x;
    p.y = PLAYER_START.y;
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.crowd.people.length = 0;
  }

  info() {
    const p = this.sim.player;
    const tx = Math.floor(p.x);
    const ty = Math.floor(p.y);
    const marks = Object.entries(LANDMARKS).map(([id, m]) => {
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const [ix, iy] = iso(dx, dy);
      return { id, name: m.name, tiles: Math.hypot(dx, dy), angle: Math.atan2(iy, ix) };
    });
    return {
      x: p.x,
      y: p.y,
      district: DISTRICTS[districtAt(tx, ty)],
      walked: this.walked,
      shore: Math.max(0, shoreDistance(tx, ty)),
      fromCentre: Math.hypot(p.x - ISLAND_CX, p.y - ISLAND_CY),
      marks,
      dash: 1 - p.dashCd / DASH_COOLDOWN,
    };
  }

  /* ── chunks ────────────────────────────────────────────────────── */

  chunk(cx, cy) {
    const key = (cx + 1024) * 2048 + (cy + 1024);
    const c = this.chunks.get(key);
    if (c) {
      // most recently used last, so the oldest is first to go
      this.chunks.delete(key);
      this.chunks.set(key, c);
    }
    return c;
  }

  bake(cx, cy) {
    const key = (cx + 1024) * 2048 + (cy + 1024);
    if (this.chunks.has(key)) return this.chunks.get(key);
    const c = this.bakeChunk(cx, cy);
    this.chunks.set(key, c);
    while (this.chunks.size > 40) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  }

  bakeChunk(cx, cy) {
    const pal = this.pal;
    const theme = this.opts.theme;
    const d = this.res;
    if (!this.stamps) this.stamps = makeStamps(pal, d);
    const st = this.stamps;
    const x0 = cx * CH;
    const y0 = cy * CH;
    const N = CH + B * 2;
    const kinds = new Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) kinds[j * N + i] = worldKind(x0 - B + i, y0 - B + j);
    const kAt = (x, y) => {
      const i = x - x0 + B;
      const j = y - y0 + B;
      return i >= 0 && j >= 0 && i < N && j < N ? kinds[j * N + i] : worldKind(x, y);
    };
    const [ix0, iy0] = iso(x0, y0);
    const padX = 4;
    const padTop = 4;
    const padBottom = 32;
    const w = CH * TW + padX * 2;
    const h = CH * TH + padTop + padBottom;
    const ox = (CH * TW) / 2 + padX;
    const oy = padTop;
    const center = (x, y) => {
      const [a, b] = iso(x + 0.5, y + 0.5);
      return [a - ix0 + ox, b - iy0 + oy];
    };
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * d);
    cv.height = Math.ceil(h * d);
    const g = cv.getContext('2d');
    g.scale(d, d);
    const shore = [];
    const water = [];
    const props = [];
    const lights = [];
    let hasLand = false;
    setKindLookup(kAt);
    try {
      // 1. ground, back to front
      for (let s = 0; s <= 2 * (CH - 1); s++) {
        for (let i = Math.max(0, s - CH + 1); i <= Math.min(CH - 1, s); i++) {
          const x = x0 + i;
          const y = y0 + (s - i);
          if (inMap(x, y)) continue;
          const k = kAt(x, y);
          if (k === 'W') {
            if (h2(x, y, 40) < 0.5) water.push(x + 0.5, y + 0.5);
            continue;
          }
          hasLand = true;
          let set;
          if (k === '.' || TALL.has(k)) set = k === 'L' ? st.quay : st.cob;
          else if (k === 'P' || k === 'S' || k === 'F' || k === 'C') set = st.flag;
          else if (k === 'G' || k === 'M') set = st.grass;
          else if (k === 'T') set = [kAt(x + 1, y), kAt(x - 1, y), kAt(x, y + 1), kAt(x, y - 1)].includes('G') ? st.grass : st.flag;
          else if (k === 'A') set = st.sand;
          else if (k === 'Q') set = st.quay;
          else set = st.plank;
          const [tx, ty] = center(x, y);
          g.drawImage(set[Math.floor(h2(x, y, 41) * set.length)], tx - st.w / 2, ty - st.h / 2, st.w, st.h);
          if (k === '.' && h2(x, y, 42) < 0.035) drawManhole(g, pal, tx + (h2(x, y, 43) - 0.5) * 8, ty);
        }
      }
      // 2. edges: water lines, curbs, ambient occlusion, bridge railings
      for (let s = 0; s <= 2 * (CH - 1); s++) {
        for (let i = Math.max(0, s - CH + 1); i <= Math.min(CH - 1, s); i++) {
          const x = x0 + i;
          const y = y0 + (s - i);
          if (inMap(x, y)) continue;
          const k = kAt(x, y);
          if (k === 'W' || TALL.has(k)) continue;
          const [tx, ty] = center(x, y);
          for (const seg of drawWaterEdge(g, pal, x, y, tx, ty, 0)) shore.push(seg[0] - ox + ix0, seg[1] - oy + iy0, seg[2] - ox + ix0, seg[3] - oy + iy0);
          drawCurbs(g, pal, x, y, tx, ty);
          drawAO(g, pal, x, y, tx, ty);
          if (k === 'R') {
            const sides = [];
            if (kAt(x - 1, y) === 'W') sides.push('n');
            if (kAt(x, y - 1) === 'W') sides.push('e');
            if (kAt(x + 1, y) === 'W') sides.push('s');
            if (kAt(x, y + 1) === 'W') sides.push('w');
            drawRailing(g, pal, tx, ty, sides);
          }
        }
      }
      // 3. soft shadows toward +x, clipped to this chunk
      if (hasLand) this.bakeShadows(g, kAt, x0, y0, center, w, h, d);
      // 4. props and the lights they give
      for (let j = 0; j < CH; j++) {
        for (let i = 0; i < CH; i++) {
          const x = x0 + i;
          const y = y0 + j;
          if (inMap(x, y)) continue;
          this.propsFor(x, y, kAt(x, y), kAt, props, lights, theme, d);
        }
      }
    } finally {
      setKindLookup(null);
    }
    const light = this.bakeChunkLights(lights, ix0, iy0, w, h, ox, oy, d);
    return { x0, y0, ground: hasLand ? cv : null, w, h, ox, oy, shore, water, props, light };
  }

  bakeShadows(g, kAt, x0, y0, center, w, h, d) {
    const sc = document.createElement('canvas');
    sc.width = Math.ceil(w * d);
    sc.height = Math.ceil(h * d);
    const s = sc.getContext('2d');
    s.scale(d, d);
    // clip to the chunk's own diamond so neighbours never get a second coat
    const [cx0, cy0] = center(x0, y0);
    const top = [cx0, cy0 - TH / 2];
    s.beginPath();
    s.moveTo(top[0], top[1]);
    s.lineTo(top[0] + (CH * TW) / 2, top[1] + (CH * TH) / 2);
    s.lineTo(top[0], top[1] + CH * TH);
    s.lineTo(top[0] - (CH * TW) / 2, top[1] + (CH * TH) / 2);
    s.closePath();
    s.clip();
    s.fillStyle = '#000';
    const P = (wx, wy) => {
      const [cx, cy] = center(wx - 0.5, wy - 0.5);
      return [cx, cy];
    };
    const rect = (ax, ay, bx, by) => {
      poly(s, [P(ax, ay), P(bx, ay), P(bx, by), P(ax, by)]);
      s.fill();
    };
    for (let y = y0 - B; y < y0 + CH; y++) {
      for (let x = x0 - B; x < x0 + CH; x++) {
        const k = kAt(x, y);
        if (k === 'B' || k === 'H' || k === 'X') {
          if (inMap(x, y)) continue;
          const H = typeInfo(houseType(x, y, k)).H;
          rect(x, y, x + 1 + Math.min(1.7, H / 46), y + 1);
        } else if (k === 'C') rect(x, y, x + 3.2, y + 1);
        else if (k === 'L' || k === 'M') rect(x, y, x + 2.4, y + 1);
        else if (k === 'S') rect(x + 0.14, y + 0.14, x + 1.35, y + 0.86);
        else if (k === 'T') {
          const [cx, cy] = P(x + 1.05, y + 0.55);
          s.beginPath();
          s.ellipse(cx, cy, 28, 14, 0, 0, TAU);
          s.fill();
        }
      }
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = this.pal.shadowAlpha * 0.9;
    g.drawImage(sc, 0, 0);
    g.restore();
  }

  propsFor(x, y, k, kAt, props, lights, theme, d) {
    const pal = this.pal;
    const px = x + 0.5;
    const py = y + 0.5;
    if (k === 'B' || k === 'H' || k === 'X') {
      const t = houseType(x, y, k === 'H' ? 'B' : k);
      const sp = typeSprite(t, WALKABLE.has(kAt(x, y + 1)), WALKABLE.has(kAt(x + 1, y)), pal, theme, d);
      props.push({ kind: 'sprite', depth: x + y + 1, x: px, y: py, sprite: sp });
      for (const [wx, wy] of sp.windows) lights.push([px, py, wx, wy, 'window']);
      for (const [wx, wy] of sp.shops) lights.push([px, py, wx, wy, 'shop']);
    } else if (k === 'T') {
      const v = Math.floor(h2(x, y, 13) * 8);
      props.push({ kind: 'tree', depth: x + y + 1, x: px, y: py, sprite: treeSprite(v, 0, pal, theme, d), seed: x * 1.7 + y });
    } else if (k === 'S') {
      const sp = stallSprite(Math.floor(h2(x, y, 14) * 12), 1, pal, theme, d);
      props.push({ kind: 'sprite', depth: x + y + 1, x: px, y: py, sprite: sp });
      lights.push([px, py, sp.lantern[0], sp.lantern[1], 'lantern']);
    } else if (k === 'F' && kAt(x - 1, y) !== 'F' && kAt(x, y - 1) !== 'F') {
      props.push({ kind: 'sprite', depth: x + y + 2.5, x: x + 1, y: y + 1, sprite: fountainSprite(pal, theme, d) });
    } else if (k === 'C' && kAt(x - 1, y) !== 'C' && kAt(x, y - 1) !== 'C') {
      const sp = clockTowerSprite(pal, theme, d);
      props.push({ kind: 'sprite', depth: x + y + 7, x: x + 2, y: y + 2, sprite: sp });
      for (const [fx, fy] of sp.faces) lights.push([x + 2, y + 2, fx, fy, 'clock']);
    } else if (k === 'L' && kAt(x - 1, y) !== 'L' && kAt(x, y - 1) !== 'L') {
      const sp = lighthouseSprite(pal, theme, d);
      props.push({ kind: 'lighthouse', depth: x + y + 5, x: x + 1.5, y: y + 1.5, sprite: sp });
    } else if (k === 'M' && kAt(x - 1, y) !== 'M' && kAt(x, y - 1) !== 'M') {
      props.push({ kind: 'mill', depth: x + y + 5, x: x + 1.5, y: y + 1.5, sprite: millSprite(pal, theme, d) });
    } else if (k === '.') {
      const cx = m8(x);
      const cy = m8(y);
      if ((cx === 4 && cy === 6) || (cy === 1 && cx === 1)) {
        props.push({ kind: 'lamp', depth: x + y + 0.35, x: x + 0.15, y: y + 0.15, seed: h2(x, y, 15) * 9 });
        lights.push([x + 0.15, y + 0.15, 0, -LAMP_H + 5, 'lamp']);
      }
    } else if (k === 'W') {
      // boats tied up beside the piers, and the odd one moored in a canal
      const pier = kAt(x - 1, y) === 'D' || kAt(x + 1, y) === 'D';
      if ((pier && h2(x, y, 16) < 0.4) || (!pier && h2(x, y, 17) < 0.002 && isLand(x, y - 3))) {
        props.push({ kind: 'boat', depth: x + y, x: px, y: py, color: BOAT_COLORS[Math.floor(h2(x, y, 18) * BOAT_COLORS.length)], seed: x * 0.7 + y });
      }
    }
  }

  bakeChunkLights(lights, ix0, iy0, w, h, ox, oy, d) {
    if (!lights.length) return null;
    const m = 90;
    const ld = d * 0.5;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((w + m * 2) * ld);
    cv.height = Math.ceil((h + m * 2) * ld);
    const g = cv.getContext('2d');
    g.scale(ld, ld);
    g.globalCompositeOperation = 'lighter';
    const k = this.pal.lightK;
    const warm = glowSprite('#ffb45e');
    const blob = (x, y, r, a, squash = 1) => {
      g.globalAlpha = Math.min(1, a * k * 2.2);
      g.drawImage(warm, x - r, y - r * squash, r * 2, r * 2 * squash);
    };
    for (const [wx, wy, lx, ly, kind] of lights) {
      const [a, b] = iso(wx, wy);
      const x = a - ix0 + ox + m + lx;
      const y = b - iy0 + oy + m + ly;
      if (kind === 'window') blob(x, y, 20, 0.1);
      else if (kind === 'shop') {
        blob(x, y, 30, 0.26);
        blob(x - 14, y + 20, 56, 0.13, 0.5);
      } else if (kind === 'lantern') {
        blob(x, y, 40, 0.28);
        blob(x, y + 26, 66, 0.14, 0.5);
      } else if (kind === 'clock') blob(x, y, 34, 0.3);
      else {
        blob(x, y, 40, 0.34);
        blob(x, y - ly, 92, 0.18, 0.5);
      }
    }
    return { canvas: cv, m };
  }

  /* ── drawing ───────────────────────────────────────────────────── */

  visibleChunks(margin) {
    const vb = this.visibleWorld();
    const out = [];
    const c0x = Math.floor((vb.x0 - margin) / CH);
    const c1x = Math.floor((vb.x1 + margin) / CH);
    const c0y = Math.floor((vb.y0 - margin) / CH);
    const c1y = Math.floor((vb.y1 + margin) / CH);
    const z = this.zoomNow();
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        // the screen box of the chunk's diamond (tall props reach up to 4 tiles above it)
        const [tx, ty] = this.worldToScreen(cx * CH, cy * CH);
        const sc = this.scale;
        const x0 = tx - (CH * TW * sc) / 2;
        const x1 = tx + (CH * TW * sc) / 2;
        const y0 = ty - 420 * sc;
        const y1 = ty + (CH * TH + 40) * sc;
        const zx0 = this.cw / 2 + (x0 - this.cw / 2) * z;
        const zx1 = this.cw / 2 + (x1 - this.cw / 2) * z;
        const zy0 = this.ch / 2 + (y0 - this.ch / 2) * z;
        const zy1 = this.ch / 2 + (y1 - this.ch / 2) * z;
        const pad = margin * TW * sc;
        if (zx1 < -pad || zx0 > this.cw + pad || zy1 < -pad || zy0 > this.ch + pad) continue;
        out.push([cx, cy]);
      }
    }
    out.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    return out;
  }

  render() {
    const ctx = this.ctx;
    const pal = this.pal;
    if (!this.groundCanvas) this.buildScene();
    const sc = this.scale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingQuality = 'low';
    const z = this.zoomNow();

    // chunks: everything on screen must be ready; one more off screen is baked per frame
    const want = this.visibleChunks(0);
    const t0 = performance.now();
    const ready = [];
    for (const [cx, cy] of want) {
      let c = this.chunk(cx, cy);
      if (!c) c = this.bake(cx, cy);
      ready.push(c);
    }
    if (performance.now() - t0 < 6) {
      for (const [cx, cy] of this.visibleChunks(CH)) {
        if (!this.chunk(cx, cy)) {
          this.bake(cx, cy);
          break;
        }
      }
    }

    // the open sea under everything
    const sea = ctx.createLinearGradient(0, 0, this.cw * 0.3, this.ch);
    sea.addColorStop(0, mix(pal.water, pal.waterDeep, 0.35));
    sea.addColorStop(1, pal.waterDeep);
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, this.cw, this.ch);

    ctx.save();
    const shx = (Math.random() - 0.5) * this.shake;
    const shy = (Math.random() - 0.5) * this.shake;
    ctx.translate(this.cw / 2 + shx, this.ch / 2 + shy);
    ctx.scale(z, z);
    ctx.translate(-this.cw / 2, -this.ch / 2);
    const W = (x, y, hh = 0) => this.worldToScreen(x, y, hh);
    const [camX, camY] = iso(this.camera.x, this.camera.y);
    const toScreen = (ix, iy) => [(ix - camX) * sc + this.cw / 2, (iy - camY) * sc + this.ch / 2];

    this.drawWaves(ready, toScreen);
    for (const c of ready) {
      if (!c.ground) continue;
      const [sx, sy] = W(c.x0, c.y0);
      ctx.drawImage(c.ground, sx - c.ox * sc, sy - c.oy * sc, c.w * sc, c.h * sc);
    }
    const vb = this.visibleWorld();
    const district = vb.x1 > -2 && vb.x0 < MAP_W + 2 && vb.y1 > -2 && vb.y0 < MAP_H + 2;
    if (district) {
      const [gx, gy] = W(0, 0);
      ctx.drawImage(this.groundCanvas, gx - this.groundOX * sc, gy - this.groundOY * sc, this.gw * sc, this.gh * sc);
      this.drawShoreAndPuddles();
    }
    this.drawFoam(ready, toScreen);

    // depth-sorted props of every chunk on screen, plus the district, people and the guard
    const items = [];
    for (const [cx, cy] of this.visibleChunks(1)) {
      const c = this.chunk(cx, cy);
      if (c) for (const it of c.props) items.push(it);
    }
    if (district) {
      for (const it of this.props) items.push(it);
      const drift = { kind: 'boat', x: -5 + ((this.t * 0.16) % 30), y: 16.6, color: '#7a5a9a', seed: 9 };
      drift.depth = drift.x + drift.y;
      items.push(drift);
    }
    const p = this.sim.player;
    items.push({ kind: 'player', depth: p.x + p.y + 0.5 });
    for (const q of this.crowd.people) items.push({ kind: 'person', depth: q.x + q.y + 0.45, p: q });
    items.sort((a, b) => a.depth - b.depth);
    this.dyn = [];
    const beams = [];
    for (const it of items) {
      if (it.kind === 'sprite') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        if (sx < -sp.w * sc || sx > this.cw + sp.w * sc || sy < -60 * sc || sy - sp.ay * sc > this.ch + 20) continue;
        ctx.drawImage(sp.canvas, sx - sp.ax * sc, sy - sp.ay * sc, sp.w * sc, sp.h * sc);
      } else if (it.kind === 'tree') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        if (sx < -sp.w * sc || sx > this.cw + sp.w * sc || sy < -20 || sy - sp.ay * sc > this.ch) continue;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.transform(1, 0, Math.sin(this.t * 0.8 + it.seed) * 0.018, 1, 0, 0);
        ctx.drawImage(sp.canvas, -sp.ax * sc, -sp.ay * sc, sp.w * sc, sp.h * sc);
        ctx.restore();
      } else if (it.kind === 'lamp') {
        const [sx, sy] = W(it.x, it.y);
        if (sx < -30 || sx > this.cw + 30 || sy < -10 || sy > this.ch + 80 * sc) continue;
        const L = this.lampSprite;
        ctx.drawImage(L.canvas, sx - L.ax * sc, sy - L.ay * sc, L.w * sc, L.h * sc);
        if (pal.night) this.dyn.push({ x: sx, y: sy - (LAMP_H - 5) * sc, r: 26 * sc, c: '#ffcf86', a: 0.5, moth: it.seed });
      } else if (it.kind === 'boat') {
        this.drawBoatItem(it);
      } else if (it.kind === 'lighthouse') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        if (sx < -400 * sc || sx > this.cw + 400 * sc || sy < -60 || sy - sp.ay * sc > this.ch + 400 * sc) continue;
        ctx.drawImage(sp.canvas, sx - sp.ax * sc, sy - sp.ay * sc, sp.w * sc, sp.h * sc);
        const lx = sx + sp.lamp[0] * sc;
        const ly = sy + sp.lamp[1] * sc;
        this.dyn.push({ x: lx, y: ly, r: 44 * sc, c: '#ffe2a0', a: pal.night ? 0.9 : 0.35 });
        if (pal.night) beams.push([lx, ly]);
      } else if (it.kind === 'mill') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        if (sx < -sp.w * sc || sx > this.cw + sp.w * sc || sy < -60 || sy - sp.ay * sc > this.ch + 100) continue;
        ctx.drawImage(sp.canvas, sx - sp.ax * sc, sy - sp.ay * sc, sp.w * sc, sp.h * sc);
        drawMillSails(ctx, sx + sp.hub[0] * sc, sy + sp.hub[1] * sc, sc, this.millAngle, pal);
      } else if (it.kind === 'player') {
        this.drawPlayer();
      } else if (it.kind === 'person') {
        const q = it.p;
        const [sx, sy] = W(q.x, q.y);
        if (sx < -40 || sx > this.cw + 40 || sy < -60 || sy > this.ch + 60) continue;
        drawPersonCached(ctx, sx, sy, sc, q.look, q.walk, q.moving, q.vx - q.vy, (q.vx + q.vy) / 2, this.spriteRes || 1);
      }
    }
    if (district && this.stringLayer) {
      const [gx, gy] = W(0, 0);
      const L = this.stringLayer;
      ctx.drawImage(L.canvas, gx + (L.x - this.groundOX) * sc, gy + (L.y - this.groundOY) * sc, L.w * sc, L.h * sc);
    }
    this.fx.drawSmoke(ctx, W, sc, pal);

    // night grade, then the lights
    ctx.fillStyle = pal.tint;
    ctx.fillRect(-this.cw, -this.ch, this.cw * 3, this.ch * 3);
    ctx.globalCompositeOperation = 'lighter';
    const flick = 0.9 + Math.sin(this.t * 2.1) * 0.04 + Math.sin(this.t * 7.3) * 0.02;
    ctx.globalAlpha = flick;
    for (const c of ready) {
      if (!c.light) continue;
      const [sx, sy] = W(c.x0, c.y0);
      const m = c.light.m;
      ctx.drawImage(c.light.canvas, sx - (c.ox + m) * sc, sy - (c.oy + m) * sc, (c.w + m * 2) * sc, (c.h + m * 2) * sc);
    }
    if (district && this.lightCanvas) {
      const [gx, gy] = W(0, 0);
      ctx.drawImage(this.lightCanvas, gx - this.groundOX * sc, gy - this.groundOY * sc, this.gw * sc, this.gh * sc);
    }
    ctx.globalAlpha = 1;
    for (const [lx, ly] of beams) drawBeam(ctx, lx, ly, sc, this.t * 0.55, 1);
    this.drawDynamicLights();
    this.fx.drawLights(ctx, W, sc);
    ctx.globalCompositeOperation = 'source-over';
    this.fx.drawFront(ctx, W, sc, pal);
    ctx.restore();

    if (!this.vignette) this.buildVignette();
    ctx.drawImage(this.vignette, 0, 0, this.cw, this.ch);
    if (!this.low) this.drawGrain();
  }

  drawWaves(chunks, toScreen) {
    const ctx = this.ctx;
    const pal = this.pal;
    const sc = this.scale;
    const t = this.t;
    const groups = [[], [], [], []];
    for (const c of chunks) {
      const wv = c.water;
      for (let i = 0; i < wv.length; i += 2) {
        const x = wv[i];
        const y = wv[i + 1];
        const tw = Math.sin(t * 1.2 + x * 1.7 + y * 2.3);
        if (tw < 0) continue;
        const [ix, iy] = iso(x + Math.sin(t * 0.45 + y) * 0.3, y);
        const [sx, sy] = toScreen(ix, iy);
        if (sx < -20 || sx > this.cw + 20 || sy < -20 || sy > this.ch + 20) continue;
        groups[Math.min(3, Math.floor(tw * 4))].push(sx, sy);
      }
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1 * sc;
    groups.forEach((arr, gi) => {
      if (!arr.length) return;
      ctx.strokeStyle = alpha(pal.waterHi, 0.07 + gi * 0.06);
      ctx.beginPath();
      const len = 7 * sc;
      for (let i = 0; i < arr.length; i += 2) {
        ctx.moveTo(arr[i] - len, arr[i + 1]);
        ctx.quadraticCurveTo(arr[i], arr[i + 1] - 1.8 * sc, arr[i] + len, arr[i + 1]);
      }
      ctx.stroke();
    });
  }

  drawFoam(chunks, toScreen) {
    const ctx = this.ctx;
    const pal = this.pal;
    const sc = this.scale;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([4 * sc, 7 * sc]);
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineDashOffset = -this.t * (pass ? 6 : 10) * sc;
      ctx.strokeStyle = alpha(pal.waterHi, (pass ? 0.18 : 0.32) + Math.sin(this.t * 1.6) * 0.06);
      ctx.lineWidth = (pass ? 1.2 : 1.6) * sc;
      ctx.beginPath();
      for (const c of chunks) {
        const s = c.shore;
        for (let i = 0; i < s.length; i += 4) {
          const dd = (pass ? 5 : 2) + Math.sin(this.t * 1.8 + s[i] * 0.05) * 1.2;
          const [ax, ay] = toScreen(s[i], s[i + 1] + dd);
          const [bx, by] = toScreen(s[i + 2], s[i + 3] + dd);
          if ((ax < -20 && bx < -20) || (ax > this.cw + 20 && bx > this.cw + 20) || (ay < -20 && by < -20) || (ay > this.ch + 20 && by > this.ch + 20)) continue;
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ── the map in the corner ────────────────────────────────────────── */

let islandMap = null;
/**
 * The island seen from above in the same isometric frame as the game, painted once.
 * Returns { canvas, toMap(x, y) } where toMap converts tiles to map pixels.
 */
export function islandMinimap(size = 176) {
  if (islandMap && islandMap.size === size) return islandMap;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = Math.round(size * 0.56);
  const g = cv.getContext('2d');
  const span = ISLAND_R * 2 + 40;
  const k = size / (span * 2) * 0.98; // iso width of the island is 2 x span tiles
  const toMap = (x, y) => [size / 2 + (x - ISLAND_CX - (y - ISLAND_CY)) * k, cv.height / 2 + ((x - ISLAND_CX) + (y - ISLAND_CY)) * k * 0.5];
  const img = g.createImageData(cv.width, cv.height);
  for (let py = 0; py < cv.height; py++) {
    for (let px = 0; px < cv.width; px++) {
      // invert the iso map: u = x - y, v = x + y
      const u = (px - size / 2) / k;
      const v = ((py - cv.height / 2) / (k * 0.5));
      const x = Math.floor(ISLAND_CX + (u + v) / 2);
      const y = Math.floor(ISLAND_CY + (v - u) / 2);
      const i = (py * cv.width + px) * 4;
      if (isLand(x, y)) {
        const kind = worldKind(x, y);
        const water = kind === 'W';
        const green = kind === 'G' || kind === 'T';
        img.data[i] = water ? 40 : green ? 92 : 196;
        img.data[i + 1] = water ? 84 : green ? 132 : 178;
        img.data[i + 2] = water ? 120 : green ? 96 : 150;
        img.data[i + 3] = 255;
      } else {
        img.data[i + 3] = 0;
      }
    }
  }
  g.putImageData(img, 0, 0);
  islandMap = { canvas: cv, toMap, size };
  return islandMap;
}

export { ISLAND_R, ISLAND_CX, ISLAND_CY, LANDMARKS };
