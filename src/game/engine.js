import { createSim, step, scoreOf, TICK_RATE, MAP, MAP_W, MAP_H, walkable, ROUND_TICKS, INPUT_DASH, DIRS } from '../shared/sim.js';
import {
  TW, TH, RING, iso, PALETTES, drawGround, buildingSprite, stallSprite, treeSprite,
  LAMPS, LAMP_H, drawLamp, BOATS, drawBoat, STRINGS, cellInfo, glowSprite, alpha, mix, poly,
} from './art.js';
import { drawGuard, drawGhost, drawCoin, drawPersonCached, softShadow } from './actors.js';
import { Crowd } from './crowd.js';
import { Fx } from './fx.js';
import { drawSky } from './sky.js';

const SEVERE = new Set(['mint', 'freeze', 'honeypot']);

// Screen-relative keyboard directions mapped onto the isometric grid (dir index 0..15).
const KEY_DIRS = {
  '0,-1': 10, '1,-1': 12, '1,0': 14, '1,1': 0, '0,1': 2, '-1,1': 4, '-1,0': 6, '-1,-1': 8,
};
const BULBS = ['#fff1c9', '#ffb84d', '#ff6b5a', '#7fe0d0', '#ff9ad5', '#ffe08a'];

const imgCache = new Map();
function loadImg(src) {
  if (!src) return null;
  if (imgCache.has(src)) return imgCache.get(src);
  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  imgCache.set(src, img);
  return img;
}

function hashColor(s) {
  let h = 0;
  for (const ch of s || '?') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 55% 52%)`;
}

/** A street lamp drawn once; the flickering flame is the glow drawn over it each frame. */
function makeLampSprite(pal, d) {
  const w = 16;
  const h = 66;
  const ax = 8;
  const ay = 62;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * d);
  cv.height = Math.ceil(h * d);
  const g = cv.getContext('2d');
  g.scale(d, d);
  drawLamp(g, ax, ay, pal, 0, 0);
  return { canvas: cv, w, h, ax, ay };
}

const fmt = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? '')) : s);

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{coins:any[], seed:number}} round  pass {coins: []} for an empty, living town
   * @param {{theme?:'night'|'dusk', autopilot?:boolean, overview?:boolean, onEvent?:(e:any)=>void, onEnd?:(r:any)=>void,
   *          zoom?:number, showClues?:boolean, fireworks?:boolean, t?:(s:string, v?:object)=>string}} opts
   */
  constructor(canvas, round, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = { theme: 'night', autopilot: false, zoom: 1, showClues: true, t: fmt, ...opts };
    this.keys = new Set();
    this.pointer = null;
    this.dashQueued = false;
    this.running = false;
    this.paused = false;
    this.t = 0;
    this.fx = new Fx();
    this.shake = 0;
    this.flash = 0;
    this.punch = 0;
    this.hitstop = 0;
    this.lowPulse = 0;
    this.grab = 0;
    this.dashFx = 0;
    this.ghosts = [];
    this.streak = { n: 0, at: -99 };
    this.started = !!(this.opts.overview || this.opts.autopilot);
    this.introZ = this.started ? 1 : 0.72;
    this.nextFirework = 1.5;
    this.nextGull = 3;
    this.dustTimer = 0;
    this.setTheme(this.opts.theme);
    this.crowd = new Crowd(this.opts.crowd ?? 10, 4242, this.pal);
    this.setRound(round);
    this.camera = this.started ? { x: this.sim.player.x, y: this.sim.player.y } : { x: MAP_W / 2, y: MAP_H / 2 - 1 };
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    if (!this.opts.autopilot) this.bindInput();
  }

  setRound(round) {
    this.round = round && Array.isArray(round.coins) ? round : { seed: 1, coins: [] };
    this.idle = !this.round.coins.length;
    this.sim = createSim({ seed: this.round.seed, coins: this.round.coins.map((c) => ({ thief: c.thief, speed: c.speed })) });
    this.inputs = [];
    this.lastDir = -1;
    this.acc = 0;
    this.lastSecond = null;
    this.caughtFx = [];
    this.coinImgs = this.round.coins.map((c) => loadImg(c.image));
    this.clueCache = new Map();
  }

  setTheme(theme) {
    this.opts.theme = theme;
    this.pal = PALETTES[theme] || PALETTES.night;
    this.groundCanvas = null;
    this.vignette = null;
    this.crowd?.setPalette(this.pal);
  }

  /** Called when the countdown starts: the camera flies from the overview down to the guard. */
  startIntro() {
    this.started = true;
  }

  /** Dash button (touch) or Space / Shift. */
  dash() {
    this.dashQueued = true;
  }

  /** A volley of fireworks over the harbour, for a cleared round. */
  celebrate() {
    for (let k = 0; k < 7; k++) setTimeout(() => this.fx.firework(4 + Math.random() * 11, 17 + Math.random() * 4), k * 330);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cw * this.dpr);
    this.canvas.height = Math.round(this.ch * this.dpr);
    const mapPxW = (MAP_W + MAP_H) * (TW / 2);
    const fit = this.cw / (mapPxW * 0.62);
    this.scale = Math.max(0.7, Math.min(1.6, fit)) * this.opts.zoom;
    if (this.opts.overview) {
      // landing demo: show most of the district so the board never looks cropped
      const mapPxH = (MAP_W + MAP_H) * (TH / 2) + TH * 3;
      this.scale = Math.min(this.cw / (mapPxW * 0.8), this.ch / (mapPxH * 0.8)) * this.opts.zoom;
    }
    this.low = this.cw * this.ch < 300000;
    this.groundCanvas = null;
    this.vignette = null;
  }

  buildScene() {
    const x0 = -RING;
    const y0 = -RING;
    const x1 = MAP_W + RING;
    const y1 = MAP_H + 1;
    const minX = (x0 - y1) * (TW / 2);
    const maxX = (x1 - y0) * (TW / 2);
    const minY = (x0 + y0) * (TH / 2);
    const maxY = (x1 + y1) * (TH / 2);
    const top = 130;
    const bottom = 44;
    const side = 12;
    this.gw = maxX - minX + side * 2;
    this.gh = maxY - minY + top + bottom;
    this.groundOX = -minX + side;
    this.groundOY = -minY + top;
    const d = Math.min(this.dpr * this.scale, 2.6);
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(this.gw * d);
    cv.height = Math.ceil(this.gh * d);
    const g = cv.getContext('2d');
    g.scale(d, d);
    const res = drawGround(g, this.pal, this.groundOX, this.groundOY, { ring: !this.ringless });
    this.groundCanvas = cv;
    this.puddles = res.puddles;
    this.shore = res.shore;

    this.props = [];
    this.chimneys = [];
    this.tvs = [];
    this.lanterns = [];
    const lights = [];
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const c = MAP[y][x];
        const px = x + 0.5;
        const py = y + 0.5;
        if (c === 'B') {
          const sp = buildingSprite(x, y, this.pal, this.opts.theme, d);
          this.props.push({ kind: 'sprite', depth: x + y + 1, x: px, y: py, sprite: sp });
          if (sp.chimney && this.chimneys.length < 9) this.chimneys.push({ x: px, y: py, ox: sp.chimney[0], oy: sp.chimney[1], next: Math.random() * 2 });
          for (const [wx, wy] of sp.windows) lights.push({ x: px, y: py, ox: wx, oy: wy, kind: 'window' });
          for (const [wx, wy] of sp.shops) lights.push({ x: px, y: py, ox: wx, oy: wy, kind: 'shop' });
          for (const [wx, wy] of sp.tv) this.tvs.push({ x: px, y: py, ox: wx, oy: wy, seed: Math.random() * 10 });
        } else if (c === 'S') {
          const sp = stallSprite(x, y, this.pal, this.opts.theme, d);
          this.props.push({ kind: 'sprite', depth: x + y + 1, x: px, y: py, sprite: sp });
          lights.push({ x: px, y: py, ox: sp.lantern[0], oy: sp.lantern[1], kind: 'lantern' });
          this.lanterns.push({ x: px, y: py, ox: sp.lantern[0], oy: sp.lantern[1] });
        } else if (c === 'T') {
          this.props.push({ kind: 'tree', depth: x + y + 1, x: px, y: py, sprite: treeSprite(x, y, this.pal, this.opts.theme, d), seed: x * 1.7 });
        }
      }
    }
    LAMPS.forEach(([lx, ly], i) => {
      this.props.push({ kind: 'lamp', depth: lx + ly + 0.35, x: lx + 0.15, y: ly + 0.15, seed: i * 1.3 });
      lights.push({ x: lx + 0.15, y: ly + 0.15, ox: 0, oy: -LAMP_H + 5, kind: 'lamp' });
    });
    BOATS.forEach(([bx, by, color], i) => this.props.push({ kind: 'boat', depth: bx + by, x: bx, y: by, color, seed: i * 2.1 + bx }));
    this.spriteRes = d;
    this.boatCache = new Map();
    this.lampSprite = makeLampSprite(this.pal, d);
    this.clueCache = new Map();

    // festoon strings: ends at a house roof are lifted to that roof's height
    this.strings = STRINGS.map(([a, b]) => {
      const z = (p, left) => (p[2] ? p[2] : Math.min(80, cellInfo(left ? Math.round(p[0]) - 1 : Math.round(p[0]), Math.floor(p[1])).H - 6));
      return { a: [a[0], a[1], z(a, true)], b: [b[0], b[1], z(b, false)] };
    });
    this.bakeStrings(d);
    this.lightList = lights;
    this.bakeLights(d);
  }

  // The festoon wires and their bulbs never move, so they are painted once into a layer of their own.
  bakeStrings(d) {
    const pts = [];
    const wires = [];
    const P = (x, y, h) => {
      const [ix, iy] = iso(x, y);
      return [this.groundOX + ix, this.groundOY + iy - h];
    };
    this.strings.forEach((st, si) => {
      const A = P(st.a[0], st.a[1], st.a[2]);
      const B = P(st.b[0], st.b[1], st.b[2]);
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (len < 2) return;
      const sag = 8 + len * 0.06;
      const at = (u) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + sag * 4 * u * (1 - u)];
      const wire = [];
      for (let k = 0; k <= 16; k++) wire.push(at(k / 16));
      wires.push(wire);
      const n = Math.max(2, Math.floor(len / 13));
      for (let k = 1; k < n; k++) {
        const p = at(k / n);
        pts.push([p[0], p[1] + 1.4, BULBS[(k + si) % BULBS.length], k * 1.3 + si]);
      }
    });
    this.bulbPts = pts;
    this.stringLayer = null;
    if (!wires.length) return;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const w of wires) {
      for (const [x, y] of w) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    x0 -= 4;
    y0 -= 4;
    x1 += 4;
    y1 += 6;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((x1 - x0) * d);
    cv.height = Math.ceil((y1 - y0) * d);
    const g = cv.getContext('2d');
    g.scale(d, d);
    g.translate(-x0, -y0);
    g.lineWidth = 0.8;
    g.strokeStyle = 'rgba(20,16,24,0.65)';
    g.beginPath();
    for (const w of wires) w.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    for (const c of BULBS) {
      g.fillStyle = c;
      g.beginPath();
      for (const [x, y, bc] of pts) {
        if (bc !== c) continue;
        g.moveTo(x + 1.5, y);
        g.arc(x, y, 1.5, 0, Math.PI * 2);
      }
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.beginPath();
    for (const [x, y] of pts) {
      g.moveTo(x - 0.05, y - 0.5);
      g.arc(x - 0.5, y - 0.5, 0.45, 0, Math.PI * 2);
    }
    g.fill();
    this.stringLayer = { canvas: cv, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // Static lights are baked once into a light map in ground space; moving lights are drawn per frame.
  bakeLights(d) {
    const lc = document.createElement('canvas');
    lc.width = Math.ceil(this.gw * d);
    lc.height = Math.ceil(this.gh * d);
    const lx = lc.getContext('2d');
    lx.scale(d, d);
    lx.globalCompositeOperation = 'lighter';
    const k = this.pal.lightK;
    const glow = this.pal.lampGlow;
    const blob = (x, y, r, a, squash = 1) => {
      lx.save();
      lx.translate(x, y);
      lx.scale(1, squash);
      const g = lx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `${glow}${a * k})`);
      g.addColorStop(0.4, `${glow}${a * k * 0.42})`);
      g.addColorStop(1, `${glow}0)`);
      lx.fillStyle = g;
      lx.fillRect(-r, -r, r * 2, r * 2);
      lx.restore();
    };
    for (const L of this.lightList) {
      const [ix, iy] = iso(L.x, L.y);
      const x = this.groundOX + ix + L.ox;
      const y = this.groundOY + iy + L.oy;
      if (L.kind === 'window') blob(x, y, 20, 0.1);
      else if (L.kind === 'shop') {
        blob(x, y, 30, 0.26);
        blob(x - 14, y + 20, 56, 0.13, 0.5); // spill onto the street in front of the shop
      } else if (L.kind === 'lantern') {
        blob(x, y, 40, 0.28);
        blob(x, y + 26, 66, 0.14, 0.5);
      } else {
        blob(x, y, 40, 0.34);
        blob(x, y - L.oy, 92, 0.18, 0.5); // pool of light on the cobbles
      }
    }
    if (this.pal.night && this.bulbPts) {
      lx.globalAlpha = 0.42;
      for (const [x, y, c] of this.bulbPts) lx.drawImage(glowSprite(c), x - 9, y - 9, 18, 18);
      lx.globalAlpha = 1;
    }
    this.lightCanvas = lc;
  }

  bindInput() {
    this._kd = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
      if (k === ' ' || k === 'shift') {
        if (this.started && !this.paused) this.dashQueued = true;
        if (k === ' ') e.preventDefault();
      }
      if (k === 'p' || k === 'escape') this.paused = !this.paused;
    };
    this._ku = (e) => this.keys.delete(e.key.toLowerCase());
    this._pd = (e) => {
      // a quick second tap dashes on touch screens
      const now = performance.now();
      if (this._lastTap && now - this._lastTap < 280) this.dashQueued = true;
      this._lastTap = now;
      this.pointer = { x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture?.(e.pointerId);
    };
    this._pm = (e) => {
      if (this.pointer) this.pointer = { x: e.clientX, y: e.clientY };
    };
    this._pu = () => (this.pointer = null);
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this.canvas.addEventListener('pointerdown', this._pd);
    this.canvas.addEventListener('pointermove', this._pm);
    window.addEventListener('pointerup', this._pu);
    window.addEventListener('pointercancel', this._pu);
    this._blur = () => {
      this.keys.clear();
      this.pointer = null;
    };
    window.addEventListener('blur', this._blur);
  }

  currentDir() {
    if (this.opts.autopilot) return this.autoDir();
    let sx = 0;
    let sy = 0;
    if (this.keys.has('arrowup') || this.keys.has('w')) sy -= 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) sy += 1;
    if (this.keys.has('arrowleft') || this.keys.has('a')) sx -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) sx += 1;
    if (sx || sy) return KEY_DIRS[`${sx},${sy}`];
    if (this.pointer) {
      const r = this.canvas.getBoundingClientRect();
      let [px, py] = this.worldToScreen(this.sim.player.x, this.sim.player.y);
      const z = this.zoomNow();
      px = this.cw / 2 + (px - this.cw / 2) * z;
      py = this.ch / 2 + (py - this.ch / 2) * z;
      const dx = this.pointer.x - r.left - px;
      const dy = this.pointer.y - r.top - py + 10;
      if (dx * dx + dy * dy < 100) return -1;
      // convert the screen vector to a world vector (inverse isometric), then to one of 16 directions
      const wx = dx / (TW / 2) + dy / (TH / 2);
      const wy = dy / (TH / 2) - dx / (TW / 2);
      let a = Math.atan2(wy, wx);
      if (a < 0) a += Math.PI * 2;
      return Math.round(a / (Math.PI / 8)) % 16;
    }
    return -1;
  }

  // Simple chase AI for the landing page demo and recordings: BFS to the nearest thief.
  autoDir() {
    const s = this.sim;
    const p = s.player;
    const targets = s.coins.filter((c) => c.alive && c.thief);
    if (!targets.length) return -1;
    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);
    const key = (x, y) => y * MAP_W + x;
    const prev = new Map([[key(ptx, pty), -1]]);
    const q = [[ptx, pty]];
    const goal = new Set(targets.map((c) => key(Math.floor(c.x), Math.floor(c.y))));
    // steer around honest coins: their tile and the four next to it count as blocked
    const blocked = new Set();
    for (const c of s.coins) {
      if (!c.alive || c.thief || c.immune > 0) continue;
      const hx = Math.floor(c.x);
      const hy = Math.floor(c.y);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) blocked.add(key(hx + dx, hy + dy));
    }
    blocked.delete(key(ptx, pty));
    let found = null;
    while (q.length) {
      const [x, y] = q.shift();
      if (goal.has(key(x, y))) {
        found = [x, y];
        break;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (!walkable(nx + 0.5, ny + 0.5) || prev.has(key(nx, ny)) || (blocked.has(key(nx, ny)) && !goal.has(key(nx, ny)))) continue;
        prev.set(key(nx, ny), key(x, y));
        q.push([nx, ny]);
      }
    }
    if (!found) return -1;
    let cur = key(found[0], found[1]);
    const path = [cur];
    while (prev.get(cur) !== -1 && prev.get(cur) !== undefined) {
      cur = prev.get(cur);
      path.push(cur);
    }
    path.reverse();
    let tx;
    let ty;
    if (path.length >= 2) {
      tx = (path[1] % MAP_W) + 0.5;
      ty = Math.floor(path[1] / MAP_W) + 0.5;
    } else {
      const c = targets.find((c) => key(Math.floor(c.x), Math.floor(c.y)) === path[0]);
      tx = c.x;
      ty = c.y;
    }
    this._autoNear = path.length <= 3;
    let a = Math.atan2(ty - p.y, tx - p.x);
    if (a < 0) a += Math.PI * 2;
    return Math.round(a / (Math.PI / 8)) % 16;
  }

  worldToScreen(x, y, z = 0) {
    const [sx, sy] = iso(x, y);
    const [cx, cy] = iso(this.camera.x, this.camera.y);
    return [(sx - cx) * this.scale + this.cw / 2, (sy - cy) * this.scale + this.ch / 2 - z * this.scale];
  }

  zoomNow() {
    return this.introZ * (1 + this.punch * 0.045);
  }

  // world-space rectangle that is currently on screen (with a margin)
  visibleWorld() {
    const z = this.zoomNow();
    const [cx, cy] = iso(this.camera.x, this.camera.y);
    const pts = [[0, 0], [this.cw, 0], [0, this.ch], [this.cw, this.ch]].map(([sx, sy]) => {
      const ix = (sx - this.cw / 2) / (this.scale * z) + cx;
      const iy = (sy - this.ch / 2) / (this.scale * z) + cy;
      return [(ix / (TW / 2) + iy / (TH / 2)) / 2, (iy / (TH / 2) - ix / (TW / 2)) / 2];
    });
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, y0: Math.min(...ys) - 2, y1: Math.max(...ys) + 2 };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    if (this._kd) {
      window.removeEventListener('keydown', this._kd);
      window.removeEventListener('keyup', this._ku);
      this.canvas.removeEventListener('pointerdown', this._pd);
      this.canvas.removeEventListener('pointermove', this._pm);
      window.removeEventListener('pointerup', this._pu);
      window.removeEventListener('pointercancel', this._pu);
      window.removeEventListener('blur', this._blur);
    }
  }

  update(dt) {
    const s = this.sim;
    // a pause in the middle of a round freezes everything; before the first tick the town stays alive
    const frozen = this.paused && s.tick > 0 && !s.over && !this.idle;
    if (frozen) return;
    let simDt = dt;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      simDt = dt * 0.12; // a short freeze on every catch
    }
    this.t += dt;
    if (!this.paused && !this.idle && !s.over && this.started) {
      this.acc += simDt;
      const stepDt = 1 / TICK_RATE;
      while (this.acc >= stepDt && !s.over) {
        this.acc -= stepDt;
        const dir = this.currentDir();
        if (dir !== this.lastDir) {
          this.inputs.push([s.tick, dir]);
          this.lastDir = dir;
        }
        let dash = false;
        const wantDash = this.dashQueued || (this.opts.autopilot && this._autoNear && Math.random() < 0.08);
        this.dashQueued = false;
        if (wantDash && s.player.dashCd === 0) {
          this.inputs.push([s.tick, INPUT_DASH]);
          dash = true;
        }
        step(s, dir, dash);
        for (const e of s.events) this.onSimEvent(e);
        s.events.length = 0;
        const sec = Math.ceil(s.timeLeft / TICK_RATE);
        if (sec !== this.lastSecond) {
          this.lastSecond = sec;
          if (sec <= 10 && sec > 0 && !s.over && !this.opts.autopilot) {
            this.lowPulse = 1;
            this.opts.onEvent?.({ type: 'second', left: sec });
          }
        }
        if (s.over) {
          const r = scoreOf(s);
          this.opts.onEnd?.({ ...r, inputs: this.inputs.slice() });
        }
      }
    }
    if (this.opts.autopilot && this.opts.loop !== false && s.over && !this._restarting) {
      // loop the demo forever on the landing page
      this._restarting = true;
      setTimeout(() => {
        if (this.sim.over) this.sim = createSim({ seed: (this.sim.tick * 2654435761) >>> 0, coins: this.round.coins.map((c) => ({ thief: c.thief, speed: c.speed })) });
        this.caughtFx = [];
        this._restarting = false;
      }, 1800);
    }
    // camera: overview drifts gently, the round follows the guard with a little look-ahead
    const k = 1 - Math.pow(0.0025, dt);
    const p = s.player;
    let tx;
    let ty;
    if (this.opts.overview) {
      const ov = this.idle ? 0 : 0.4;
      tx = MAP_W / 2 + (p.x - MAP_W / 2) * ov + Math.sin(this.t * 0.11) * 0.6;
      ty = MAP_H / 2 + (p.y - MAP_H / 2) * ov + Math.cos(this.t * 0.09) * 0.4;
    } else if (!this.started) {
      tx = MAP_W / 2 + Math.sin(this.t * 0.13) * 1.6;
      ty = MAP_H / 2 - 1 + Math.cos(this.t * 0.11) * 1.1;
    } else {
      const v = p.moving && p.dir >= 0 ? DIRS[p.dir] : [0, 0];
      tx = p.x + v[0] * 0.9;
      ty = p.y + v[1] * 0.9;
    }
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.introZ += ((this.started ? 1 : 0.72) - this.introZ) * (1 - Math.pow(0.03, dt));
    // ambient life
    this.crowd.update(dt);
    this.fx.update(dt, this.cw);
    for (const ch of this.chimneys || []) {
      ch.next -= dt;
      if (ch.next <= 0) {
        this.fx.puff(ch.x, ch.y, ch.ox, ch.oy);
        ch.next = 0.9 + Math.random() * 0.7;
      }
    }
    if (this.pal.night && this.lanterns && Math.random() < dt * 2.2) {
      const l = this.lanterns[Math.floor(Math.random() * this.lanterns.length)];
      this.fx.ember(l.x, l.y, l.ox, l.oy);
    }
    if (this.opts.fireworks && this.pal.night) {
      this.nextFirework -= dt;
      if (this.nextFirework <= 0) {
        this.fx.firework(3 + Math.random() * 13, 17 + Math.random() * 5);
        this.nextFirework = 3.5 + Math.random() * 5;
      }
    }
    if (!this.pal.night) {
      this.nextGull -= dt;
      if (this.nextGull <= 0) {
        this.fx.spawnGull(this.cw, this.ch);
        this.nextGull = 5 + Math.random() * 7;
      }
    }
    // the guard kicks up dust while running
    if (p.moving && this.started && !s.over) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        const v = DIRS[p.dir] || [0, 0];
        this.fx.dust(p.x, p.y, p.dash > 0 ? 3 : 1, v[0] - v[1], (v[0] + v[1]) / 2);
        this.dustTimer = p.dash > 0 ? 0.03 : 0.14;
      }
    }
    if (p.dash > 0 || this.dashFx > 0) {
      this.ghosts.push({ x: p.x, y: p.y, life: 0.22 });
    }
    for (const g of this.ghosts) g.life -= dt;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
    this.dashFx = Math.max(0, this.dashFx - dt);
    this.shake = Math.max(0, this.shake - dt * 22);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.punch = Math.max(0, this.punch - dt * 4.5);
    this.grab = Math.max(0, this.grab - dt * 4);
    this.lowPulse = Math.max(0, this.lowPulse - dt * 1.6);
  }

  onSimEvent(e) {
    const t = this.opts.t;
    const coin = this.round.coins[e.i];
    const sym = coin?.symbol || '';
    if (e.type === 'catch') {
      this.shake = 8;
      this.punch = 1;
      this.hitstop = 0.075;
      this.grab = 1;
      this.fx.burst(e.x, e.y, 'catch');
      this.caughtFx.push({ i: e.i, x: e.x, y: e.y, t0: this.t });
      const gap = this.t - this.streak.at;
      this.streak.n = gap < 6 ? this.streak.n + 1 : 1;
      this.streak.at = this.t;
      this.fx.text(e.x, e.y, t('Caught {s}', { s: sym }), 'good');
      if (this.streak.n >= 2) this.fx.text(e.x, e.y, t('Streak x{n}', { n: this.streak.n }), 'streak', 0.3);
      if (!this.opts.overview) this.fx.stamp(t('Busted'), sym);
      this.opts.onEvent?.({ ...e, coin, streak: this.streak.n });
    } else if (e.type === 'wrong') {
      this.flash = 1;
      this.shake = 5;
      this.streak.n = 0;
      this.fx.burst(e.x, e.y, 'wrong');
      this.fx.text(e.x, e.y, t('{s} was honest  -5s', { s: sym || 'Coin' }), 'bad');
      this.opts.onEvent?.({ ...e, coin });
    } else if (e.type === 'dash') {
      this.dashFx = 0.3;
      const v = DIRS[e.dir] || [0, 0];
      this.fx.dust(e.x, e.y, 8, v[0] - v[1], (v[0] + v[1]) / 2);
      this.opts.onEvent?.(e);
    }
  }

  /* ── rendering ─────────────────────────────────────────────────── */

  render() {
    const ctx = this.ctx;
    const pal = this.pal;
    if (!this.groundCanvas) this.buildScene();
    const s = this.sim;
    const sc = this.scale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingQuality = 'low'; // sprites are baked at screen resolution, so bilinear is exact enough and far cheaper
    const z = this.zoomNow();
    const zp = (pt) => [this.cw / 2 + (pt[0] - this.cw / 2) * z, this.ch / 2 + (pt[1] - this.ch / 2) * z];
    const horizon = zp(this.worldToScreen(-RING - 2, -RING - 2))[1] - 40 * sc * z;
    this.body = drawSky(ctx, pal, this.cw, this.ch, this.t, horizon, this.camera.x - this.camera.y);

    ctx.save();
    const shx = (Math.random() - 0.5) * this.shake;
    const shy = (Math.random() - 0.5) * this.shake;
    ctx.translate(this.cw / 2 + shx, this.ch / 2 + shy);
    ctx.scale(z, z);
    ctx.translate(-this.cw / 2, -this.ch / 2);
    const W = (x, y, h = 0) => this.worldToScreen(x, y, h);

    this.drawSea(z);
    const [gx, gy] = W(0, 0);
    ctx.drawImage(this.groundCanvas, gx - this.groundOX * sc, gy - this.groundOY * sc, this.gw * sc, this.gh * sc);
    this.drawShoreAndPuddles();

    // depth-sorted world
    const items = this.props.slice();
    s.coins.forEach((c) => c.alive && items.push({ kind: 'coin', depth: c.x + c.y + 0.5, c }));
    if (!this.idle || this.opts.overview) items.push({ kind: 'player', depth: s.player.x + s.player.y + 0.5 });
    for (const p of this.crowd.people) items.push({ kind: 'person', depth: p.x + p.y + 0.45, p });
    const drift = { kind: 'boat', x: -5 + ((this.t * 0.16) % 30), y: 16.6, color: '#7a5a9a', seed: 9 };
    drift.depth = drift.x + drift.y;
    items.push(drift);
    items.sort((a, b) => a.depth - b.depth);
    this.dyn = [];
    for (const it of items) {
      if (it.kind === 'sprite') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        if (sx < -sp.w * sc || sx > this.cw + sp.w * sc) continue;
        ctx.drawImage(sp.canvas, sx - sp.ax * sc, sy - sp.ay * sc, sp.w * sc, sp.h * sc);
      } else if (it.kind === 'tree') {
        const [sx, sy] = W(it.x, it.y);
        const sp = it.sprite;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.transform(1, 0, Math.sin(this.t * 0.8 + it.seed) * 0.018, 1, 0, 0);
        ctx.drawImage(sp.canvas, -sp.ax * sc, -sp.ay * sc, sp.w * sc, sp.h * sc);
        ctx.restore();
      } else if (it.kind === 'lamp') {
        const [sx, sy] = W(it.x, it.y);
        const L = this.lampSprite;
        ctx.drawImage(L.canvas, sx - L.ax * sc, sy - L.ay * sc, L.w * sc, L.h * sc);
        if (pal.night) this.dyn.push({ x: sx, y: sy - (LAMP_H - 5) * sc, r: 26 * sc, c: '#ffcf86', a: 0.5, moth: it.seed });
      } else if (it.kind === 'boat') {
        this.drawBoatItem(it);
      } else if (it.kind === 'coin') {
        this.drawCoinItem(it.c);
      } else if (it.kind === 'player') {
        this.drawPlayer();
      } else if (it.kind === 'person') {
        const p = it.p;
        const [sx, sy] = W(p.x, p.y);
        if (sx < -40 || sx > this.cw + 40 || sy < -60 || sy > this.ch + 60) continue;
        drawPersonCached(ctx, sx, sy, sc, p.look, p.walk, p.moving, p.vx - p.vy, (p.vx + p.vy) / 2, this.spriteRes || 1);
      }
    }
    this.drawCaught();
    if (this.stringLayer) {
      const L = this.stringLayer;
      ctx.drawImage(L.canvas, gx + (L.x - this.groundOX) * sc, gy + (L.y - this.groundOY) * sc, L.w * sc, L.h * sc);
    }
    this.fx.drawSmoke(ctx, W, sc, pal);

    // night grade, then everything that gives off light
    ctx.fillStyle = pal.tint;
    ctx.fillRect(-this.cw, -this.ch, this.cw * 3, this.ch * 3);
    ctx.globalCompositeOperation = 'lighter';
    if (this.lightCanvas) {
      ctx.globalAlpha = 0.9 + Math.sin(this.t * 2.1) * 0.04 + Math.sin(this.t * 7.3) * 0.02;
      ctx.drawImage(this.lightCanvas, gx - this.groundOX * sc, gy - this.groundOY * sc, this.gw * sc, this.gh * sc);
      ctx.globalAlpha = 1;
    }
    this.drawDynamicLights();
    this.fx.drawLights(ctx, W, sc);
    ctx.globalCompositeOperation = 'source-over';

    if (this.opts.showClues) for (const c of s.coins) if (c.alive) this.drawClues(c);
    this.fx.drawFront(ctx, W, sc, pal);
    ctx.restore();

    // screen space: stamp, vignette, last-seconds pulse, wrong-catch flash, film grain
    this.fx.drawScreen(ctx, this.cw, this.ch, pal);
    if (!this.vignette) this.buildVignette();
    ctx.drawImage(this.vignette, 0, 0, this.cw, this.ch);
    if (this.lowPulse > 0 && !this.opts.overview) {
      ctx.globalAlpha = this.lowPulse * 0.55;
      ctx.drawImage(this.redVignette, 0, 0, this.cw, this.ch);
      ctx.globalAlpha = 1;
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,70,60,${this.flash * 0.2})`;
      ctx.fillRect(0, 0, this.cw, this.ch);
    }
    if (!this.low) this.drawGrain();
  }

  buildVignette() {
    const make = (inner, outer) => {
      const v = document.createElement('canvas');
      v.width = Math.max(1, Math.round(this.cw / 2));
      v.height = Math.max(1, Math.round(this.ch / 2));
      const c = v.getContext('2d');
      const r = Math.hypot(v.width, v.height) / 2;
      const g = c.createRadialGradient(v.width / 2, v.height / 2, r * 0.45, v.width / 2, v.height / 2, r);
      g.addColorStop(0, inner);
      g.addColorStop(1, outer);
      c.fillStyle = g;
      c.fillRect(0, 0, v.width, v.height);
      return v;
    };
    this.vignette = make('rgba(0,0,0,0)', this.pal.night ? 'rgba(2,3,14,0.62)' : 'rgba(70,40,60,0.3)');
    this.redVignette = make('rgba(255,40,40,0)', 'rgba(255,40,40,0.55)');
    const n = document.createElement('canvas');
    n.width = n.height = 128;
    const nc = n.getContext('2d');
    const img = nc.createImageData(128, 128);
    // white and black specks whose alpha carries the noise: plain alpha blending then
    // lightens and darkens about equally, like an overlay grain, without a costly blend mode
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 2 - 1;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0 ? 255 : 0;
      img.data[i + 3] = Math.abs(v) * 255;
    }
    nc.putImageData(img, 0, 0);
    this.grain = this.ctx.createPattern(n, 'repeat');
  }

  drawGrain() {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = this.pal.night ? 0.06 : 0.045;
    ctx.translate((Math.random() * 128) | 0, (Math.random() * 128) | 0);
    ctx.fillStyle = this.grain;
    ctx.fillRect(-128, -128, this.cw + 256, this.ch + 256);
    ctx.restore();
  }

  isSea(sx, sy) {
    const [cx, cy] = iso(this.camera.x, this.camera.y);
    const ix = (sx - this.cw / 2) / this.scale + cx;
    const iy = (sy - this.ch / 2) / this.scale + cy;
    return (iy / (TH / 2) - ix / (TW / 2)) / 2 >= 14.05;
  }

  drawSea() {
    const ctx = this.ctx;
    const pal = this.pal;
    const sc = this.scale;
    const W = (x, y) => this.worldToScreen(x, y);
    const a = W(-60, 14);
    const b = W(MAP_W + 60, 14);
    const c = W(MAP_W + 60, 90);
    const d = W(-60, 90);
    const m = W(MAP_W / 2, 14);
    const g = ctx.createLinearGradient(m[0], m[1], m[0] - 120 * sc, m[1] + 460 * sc);
    g.addColorStop(0, pal.water);
    g.addColorStop(0.4, mix(pal.water, pal.waterDeep, 0.55));
    g.addColorStop(1, pal.waterDeep);
    ctx.fillStyle = g;
    poly(ctx, [a, b, c, d]);
    ctx.fill();
    // waves: hundreds of short strokes, grouped by opacity and depth so each group is one stroke call
    const vb = this.visibleWorld();
    const t = this.t;
    ctx.lineCap = 'round';
    const step = this.low ? 1.3 : 0.9;
    const groups = new Map();
    for (let y = 14.3, row = 0; y < Math.min(vb.y1, 36); y += 0.6, row++) {
      const depth = Math.min(1, (y - 14) / 16);
      const di = Math.min(2, Math.floor(depth * 3));
      for (let x = Math.floor(vb.x0) + (row % 2) * 0.45; x < vb.x1; x += step) {
        const tw = Math.sin(t * 1.2 + x * 1.7 + y * 2.3);
        if (tw < -0.1) continue;
        const [sx, sy] = W(x + Math.sin(t * 0.45 + y) * 0.3, y);
        if (sx < -20 || sx > this.cw + 20 || sy < -20 || sy > this.ch + 20) continue;
        const a = (0.08 + 0.2 * (tw + 0.1)) * (1 - depth * 0.65);
        const key = Math.min(7, Math.round(a * 24)) * 3 + di;
        let g2 = groups.get(key);
        if (!g2) groups.set(key, (g2 = []));
        g2.push(sx, sy, depth);
      }
    }
    for (const [key, arr] of groups) {
      const di = key % 3;
      const dd = (di + 0.5) / 3;
      ctx.strokeStyle = alpha(pal.waterHi, Math.floor(key / 3) / 24);
      ctx.lineWidth = (1.2 - dd * 0.5) * sc;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 3) {
        const len = (7 - arr[i + 2] * 3) * sc;
        ctx.moveTo(arr[i] - len, arr[i + 1]);
        ctx.quadraticCurveTo(arr[i], arr[i + 1] - 1.8 * sc, arr[i] + len, arr[i + 1]);
      }
      ctx.stroke();
    }
    // the moon (or sun) laying a path of light across the water
    if (this.body) {
      const z = this.zoomNow();
      const bx = this.cw / 2 + (this.body[0] - this.cw / 2) / z;
      const col = pal.night ? '255,244,214' : '255,236,190';
      const glints = [[], [], [], []];
      for (let k = 0; k < 70; k++) {
        const sy = ((k * 37) % 97) / 97 * this.ch + Math.sin(t * 0.7 + k) * 3;
        if (!this.isSea(bx, sy)) continue;
        const spread = 18 + (sy / this.ch) * 70;
        const sx = bx + Math.sin(k * 12.9898 + t * 0.9) * spread;
        const tw = Math.abs(Math.sin(t * 2.2 + k * 1.7));
        glints[Math.min(3, Math.floor(tw * 4))].push(sx - (4 + tw * 8) * sc, sy, (8 + tw * 16) * sc);
      }
      glints.forEach((arr, gi) => {
        if (!arr.length) return;
        ctx.fillStyle = `rgba(${col},${0.12 + ((gi + 0.5) / 4) * 0.4})`;
        ctx.beginPath();
        for (let i = 0; i < arr.length; i += 3) ctx.rect(arr[i], arr[i + 1], arr[i + 2], 1.2 * sc);
        ctx.fill();
      });
    }
  }

  drawShoreAndPuddles() {
    const ctx = this.ctx;
    const pal = this.pal;
    const sc = this.scale;
    const [ox, oy] = this.worldToScreen(0, 0);
    // foam lapping at docks and the quay
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([4 * sc, 7 * sc]);
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineDashOffset = -this.t * (pass ? 6 : 10) * sc;
      ctx.strokeStyle = alpha(pal.waterHi, (pass ? 0.18 : 0.32) + Math.sin(this.t * 1.6) * 0.06);
      ctx.lineWidth = (pass ? 1.2 : 1.6) * sc;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of this.shore) {
        const d = (pass ? 5 : 2) + Math.sin(this.t * 1.8 + x0 * 0.05) * 1.2;
        ctx.moveTo(ox + x0 * sc, oy + (y0 + d) * sc);
        ctx.lineTo(ox + x1 * sc, oy + (y1 + d) * sc);
      }
      ctx.stroke();
    }
    ctx.restore();
    // puddles mirror the sky and nearby lamps
    const glows = [];
    ctx.fillStyle = pal.night ? 'rgba(160,180,255,0.14)' : 'rgba(255,240,220,0.28)';
    ctx.beginPath();
    for (const p of this.puddles) {
      const [sx, sy] = this.worldToScreen(p.x, p.y);
      if (sx < -60 || sx > this.cw + 60 || sy < -30 || sy > this.ch + 30) continue;
      const sh = Math.sin(this.t * 0.8 + p.x) * 0.25 * p.rx * sc;
      const rx = p.rx * 0.42 * sc;
      ctx.moveTo(sx + sh + rx, sy - 1.2 * sc);
      ctx.ellipse(sx + sh, sy - 1.2 * sc, rx, 0.7 * sc, 0, 0, Math.PI * 2);
      if (p.near === undefined) p.near = LAMPS.some(([lx, ly]) => Math.abs(lx - p.x) + Math.abs(ly - p.y) < 3);
      if (pal.night && p.near) glows.push([sx, sy, p]);
    }
    ctx.fill();
    if (glows.length) {
      ctx.globalCompositeOperation = 'lighter';
      const img = glowSprite('#ffb85c');
      for (const [sx, sy, p] of glows) {
        ctx.globalAlpha = 0.35 + Math.sin(this.t * 3 + p.y) * 0.05;
        const r = p.rx * sc;
        ctx.drawImage(img, sx - r * 0.8, sy - r * 0.36, r * 1.6, r * 0.72);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  boatSprite(color) {
    if (!this.boatCache) this.boatCache = new Map();
    let B = this.boatCache.get(color);
    if (B) return B;
    const d = this.spriteRes || 1;
    const w = 58;
    const h = 52;
    const ax = 28;
    const ay = 42;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * d);
    cv.height = Math.ceil(h * d);
    const g = cv.getContext('2d');
    g.scale(d, d);
    drawBoat(g, ax, ay, color, this.pal, 0, 0);
    B = { canvas: cv, w, h, ax, ay };
    this.boatCache.set(color, B);
    return B;
  }

  /** A moored boat: the cached hull bobs and rolls, ripples spread, its stern lantern lights the water. */
  drawBoatItem(it) {
    const ctx = this.ctx;
    const sc = this.scale;
    const [sx, sy] = this.worldToScreen(it.x, it.y);
    if (sx < -80 || sx > this.cw + 80 || sy < -80 || sy > this.ch + 80) return;
    const B = this.boatSprite(it.color);
    const bob = Math.sin(this.t * 1.6 + it.seed) * 1.8;
    const tilt = Math.sin(this.t * 1.1 + it.seed) * 0.045;
    ctx.lineWidth = sc;
    for (let k = 0; k < 2; k++) {
      const ph = (this.t * 0.4 + k * 0.5 + it.seed) % 1;
      ctx.strokeStyle = alpha(this.pal.waterHi, 0.28 * (1 - ph));
      ctx.beginPath();
      ctx.ellipse(sx, sy + 6 * sc, (26 + ph * 22) * sc, (5 + ph * 4) * sc, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // faint upside-down reflection
    ctx.save();
    ctx.translate(sx, sy + 8 * sc);
    ctx.scale(sc, -sc * 0.55);
    ctx.globalAlpha = 0.16;
    ctx.drawImage(B.canvas, -B.ax, -B.ay, B.w, B.h);
    ctx.restore();
    ctx.save();
    ctx.translate(sx, sy + bob * sc);
    ctx.rotate(tilt);
    ctx.scale(sc, sc);
    ctx.drawImage(B.canvas, -B.ax, -B.ay, B.w, B.h);
    ctx.restore();
    if (this.pal.night) {
      const lx = sx + 22.5 * sc;
      const ly = sy + (bob - 10) * sc;
      this.dyn.push({ x: lx, y: ly, r: 30 * sc, c: '#ffc46b', a: 0.7 });
      this.dyn.push({ x: lx, y: sy + 16 * sc, r: 22 * sc, c: '#ffb04a', a: 0.28 + Math.sin(this.t * 4 + it.seed) * 0.08, squash: 0.25 });
    }
  }

  drawCoinItem(c) {
    const coin = this.round.coins[c.i];
    const run = this.t * (8 + c.speed * 3) + c.i;
    const wob = Math.sin(this.t * (3 + c.speed * 2) + c.i) * 0.08 * c.speed; // volatile coins zig-zag more
    const [sx, sy] = this.worldToScreen(c.x + wob, c.y - wob);
    if (sx < -60 || sx > this.cw + 60 || sy < -80 || sy > this.ch + 60) return;
    const hop = Math.abs(Math.sin(run)) * 3 * this.scale;
    const label = (coin?.symbol || '?').replace('$', '').slice(0, 4).toUpperCase();
    drawCoin(this.ctx, sx, sy, this.scale, this.coinImgs[c.i], label, hashColor(coin?.symbol), {
      run: c.fleeing ? run * 1.35 : run, hop, flee: c.fleeing, t: this.t, i: c.i, immune: c.immune > 0, d: this.spriteRes || 1,
    });
  }

  drawCaught() {
    const ctx = this.ctx;
    const sc = this.scale;
    for (const f of this.caughtFx) {
      const age = this.t - f.t0;
      if (age > 1.3) continue;
      const coin = this.round.coins[f.i];
      const [sx, sy] = this.worldToScreen(f.x, f.y);
      const label = (coin?.symbol || '?').replace('$', '').slice(0, 4).toUpperCase();
      const rise = age < 0.25 ? 0 : (age - 0.25) * (age - 0.25) * 260 * sc;
      drawCoin(ctx, sx, sy, sc * (1 + Math.min(0.15, age)), this.coinImgs[f.i], label, hashColor(coin?.symbol), {
        run: 0, hop: 0, t: this.t, i: f.i, mask: age / 0.15, spin: age < 0.25 ? 1 : Math.cos((age - 0.25) * 16), rise: rise || 0.001,
        alpha: age < 0.9 ? 1 : Math.max(0, 1 - (age - 0.9) / 0.4),
      });
    }
    this.caughtFx = this.caughtFx.filter((f) => this.t - f.t0 <= 1.3);
  }

  drawPlayer() {
    const ctx = this.ctx;
    const p = this.sim.player;
    const sc = this.scale;
    for (const g of this.ghosts) {
      const [gx, gy] = this.worldToScreen(g.x, g.y);
      drawGhost(ctx, gx, gy, sc, (g.life / 0.22) * 0.22);
    }
    const [sx, sy] = this.worldToScreen(p.x, p.y);
    const v = p.dir >= 0 ? DIRS[p.dir] : DIRS[p.face] || [0, 1];
    const fx = v[0] - v[1];
    const fy = (v[0] + v[1]) / 2;
    const walk = this.t * (p.dash > 0 ? 20 : 12);
    const [lx, ly] = drawGuard(ctx, sx, sy, sc, this.pal, {
      walk, moving: p.moving, dash: p.dash > 0 ? 1 : 0, grab: this.grab, fx, fy,
    });
    this.lantern = [lx, ly];
    if (p.dash > 0) {
      // speed lines behind the guard
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.4 * sc;
      for (let k = 0; k < 4; k++) {
        const o = (k - 1.5) * 7 * sc;
        ctx.beginPath();
        ctx.moveTo(sx - fx * 18 * sc + o * 0.3, sy - 20 * sc + o);
        ctx.lineTo(sx - fx * 34 * sc + o * 0.3, sy - 20 * sc + o - fy * 8 * sc);
        ctx.stroke();
      }
    }
  }

  drawDynamicLights() {
    const ctx = this.ctx;
    const pal = this.pal;
    const sc = this.scale;
    const night = pal.night;
    // the guard's lantern
    if (this.lantern && (this.started || this.opts.overview)) {
      const [px, py] = this.lantern;
      const r = (night ? 110 : 60) * sc;
      ctx.globalAlpha = night ? 0.5 : 0.18;
      ctx.drawImage(glowSprite('#ffc46b'), px - r, py - r * 0.8, r * 2, r * 1.6);
      ctx.globalAlpha = night ? 0.9 : 0.4;
      const rr = 10 * sc;
      ctx.drawImage(glowSprite('#fff1c9'), px - rr, py - rr, rr * 2, rr * 2);
    }
    for (const l of this.dyn) {
      ctx.globalAlpha = l.a * (0.9 + Math.sin(this.t * 7 + l.x) * 0.05);
      const sq = l.squash || 1;
      ctx.drawImage(glowSprite(l.c), l.x - l.r, l.y - l.r * sq, l.r * 2, l.r * 2 * sq);
    }
    // two moths circling every lamp, all in one fill
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath();
    for (const l of this.dyn) {
      if (l.moth === undefined) continue;
      for (let k = 0; k < 2; k++) {
        const an = this.t * (3 + k) + l.moth + k * 3;
        ctx.rect(l.x + Math.cos(an) * 7 * sc, l.y + Math.sin(an * 1.3) * 4 * sc, 1.2 * sc, 1.2 * sc);
      }
    }
    ctx.fill();
    if (night && this.bulbPts) {
      // every bulb already glows in the baked light map; one in four twinkles on top
      const [gx, gy] = this.worldToScreen(0, 0);
      const r = 9 * sc;
      for (let i = 0; i < this.bulbPts.length; i += 4) {
        const [bx, by, c, ph] = this.bulbPts[i];
        const a = Math.sin(this.t * 2.4 + ph);
        if (a < 0.25) continue;
        const x = gx + (bx - this.groundOX) * sc;
        const y = gy + (by - this.groundOY) * sc;
        if (x < -r || x > this.cw + r || y < -r || y > this.ch + r) continue;
        ctx.globalAlpha = 0.4 * a;
        ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2);
      }
    }
    if (night && this.tvs) {
      for (const tv of this.tvs) {
        const [sx, sy] = this.worldToScreen(tv.x, tv.y);
        const f = 0.5 + 0.5 * Math.sin(this.t * 13 + tv.seed) * Math.sin(this.t * 7.3 + tv.seed * 2);
        ctx.globalAlpha = 0.22 + f * 0.25;
        const r = 9 * sc;
        ctx.drawImage(glowSprite('#7fa8ff'), sx + tv.ox * sc - r, sy + tv.oy * sc - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawClues(c) {
    const sp = this.clueSprite(c.i);
    if (!sp) return;
    const s = this.scale;
    const hop = Math.abs(Math.sin(this.t * (8 + c.speed * 3) + c.i)) * 3 * s;
    const [sx, sy0] = this.worldToScreen(c.x, c.y);
    if (sx < -60 || sx > this.cw + 60 || sy0 < -40 || sy0 > this.ch + 90) return;
    const sy = sy0 - 50 * s - hop;
    this.ctx.drawImage(sp.canvas, sx - sp.ax * s, sy - sp.ay * s, sp.w * s, sp.h * s);
  }

  /** The clue bubble over a coin never changes during a round, so it is drawn once and reused. */
  clueSprite(i) {
    if (!this.clueCache) this.clueCache = new Map();
    if (this.clueCache.has(i)) return this.clueCache.get(i);
    const coin = this.round.coins[i];
    if (!coin) return null;
    const flags = coin.flags || [];
    const d = this.spriteRes || 1;
    const n = Math.max(1, flags.length);
    const icon = 13;
    const pad = 3;
    const w = flags.length ? n * icon + (n + 1) * pad : icon + pad * 2;
    const h = icon + pad * 2;
    const ax = w / 2 + 1.5;
    const ay = h + 1.5;
    const cw = w + 4.5;
    const chh = h + 7;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(cw * d);
    cv.height = Math.ceil(chh * d);
    const ctx = cv.getContext('2d');
    ctx.scale(d, d);
    const sx = ax;
    const sy = ay;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, sx - w / 2 + 1.2, sy - h + 1.6, w, h, 5);
    ctx.fill();
    ctx.fillStyle = this.pal.paper;
    ctx.strokeStyle = this.pal.paperEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, sx - w / 2, sy - h, w, h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 3.2, sy - 0.5);
    ctx.lineTo(sx, sy + 4);
    ctx.lineTo(sx + 3.2, sy - 0.5);
    ctx.closePath();
    ctx.fill();
    if (!flags.length) {
      // no warning signs: a green tick
      const cy = sy - h / 2;
      ctx.fillStyle = '#2f9a62';
      ctx.beginPath();
      ctx.arc(sx, cy, icon / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - 3, cy + 0.2);
      ctx.lineTo(sx - 0.8, cy + 2.4);
      ctx.lineTo(sx + 3.2, cy - 2.2);
      ctx.stroke();
    } else {
      flags.forEach((f, k) => {
        const ix = sx - w / 2 + pad + k * (icon + pad) + icon / 2;
        drawFlagIcon(ctx, f.id, ix, sy - h / 2, icon, SEVERE.has(f.id));
      });
    }
    const sp = { canvas: cv, w: cw, h: chh, ax, ay };
    this.clueCache.set(i, sp);
    return sp;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Small clue icons. Red = a severe flag (one is enough to be a thief), amber = a warning sign. */
export function drawFlagIcon(ctx, id, x, y, size, severe) {
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = severe ? '#d64541' : '#e0952f';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = Math.max(1.2, size * 0.11);
  ctx.lineCap = 'round';
  const k = r * 0.55;
  ctx.beginPath();
  switch (id) {
    case 'mint': // plus: can print more
      ctx.moveTo(-k, 0); ctx.lineTo(k, 0); ctx.moveTo(0, -k); ctx.lineTo(0, k); ctx.stroke();
      break;
    case 'freeze': // snowflake
      for (let a = 0; a < 3; a++) {
        const an = (a * Math.PI) / 3;
        ctx.moveTo(Math.cos(an) * -k, Math.sin(an) * -k);
        ctx.lineTo(Math.cos(an) * k, Math.sin(an) * k);
      }
      ctx.stroke();
      break;
    case 'honeypot': // cross: cannot sell
      ctx.moveTo(-k * 0.8, -k * 0.8); ctx.lineTo(k * 0.8, k * 0.8); ctx.moveTo(k * 0.8, -k * 0.8); ctx.lineTo(-k * 0.8, k * 0.8); ctx.stroke();
      break;
    case 'top10': // pie slice: concentrated supply
      ctx.moveTo(0, 0); ctx.arc(0, 0, k, -Math.PI / 2, Math.PI * 0.9); ctx.closePath(); ctx.fill();
      break;
    case 'dev': // person
      ctx.arc(0, -k * 0.45, k * 0.38, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, k * 0.75, k * 0.7, Math.PI, 0); ctx.fill();
      break;
    case 'score': // low gauge
      ctx.arc(0, k * 0.3, k, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k * 0.3); ctx.lineTo(-k * 0.75, -k * 0.1); ctx.stroke();
      break;
    case 'thin': // droplet: thin liquidity
      ctx.moveTo(0, -k); ctx.quadraticCurveTo(k, k * 0.2, 0, k); ctx.quadraticCurveTo(-k, k * 0.2, 0, -k); ctx.stroke();
      break;
    case 'crash': // down arrow
      ctx.moveTo(0, -k); ctx.lineTo(0, k); ctx.moveTo(-k * 0.6, k * 0.35); ctx.lineTo(0, k); ctx.lineTo(k * 0.6, k * 0.35); ctx.stroke();
      break;
    case 'exit': // arrow out of a door
      ctx.rect(-k, -k, k * 0.9, k * 2); ctx.moveTo(-k * 0.2, 0); ctx.lineTo(k, 0); ctx.moveTo(k * 0.5, -k * 0.45); ctx.lineTo(k, 0); ctx.lineTo(k * 0.5, k * 0.45); ctx.stroke();
      break;
    default: // unknown: question mark
      ctx.font = `800 ${Math.round(size * 0.8)}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, size * 0.04);
  }
  ctx.restore();
}

export { ROUND_TICKS, softShadow };
