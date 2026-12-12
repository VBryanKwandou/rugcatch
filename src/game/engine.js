import { createSim, step, scoreOf, TICK_RATE, MAP, MAP_W, MAP_H, walkable, ROUND_TICKS } from '../shared/sim.js';
import {
  TW, TH, iso, PALETTES, drawGround, buildingSprite, stallSprite, treeSprite,
  LAMPS, drawLamp, BOATS, drawBoat,
} from './art.js';

const SEVERE = new Set(['mint', 'freeze', 'honeypot']);

// Screen-relative keyboard directions mapped onto the isometric grid (dir index 0..15).
const KEY_DIRS = {
  '0,-1': 10, '1,-1': 12, '1,0': 14, '1,1': 0, '0,1': 2, '-1,1': 4, '-1,0': 6, '-1,-1': 8,
};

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

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{coins:any[], seed:number}} round
   * @param {{theme?:'night'|'dusk', autopilot?:boolean, onEvent?:(e:any)=>void, onEnd?:(r:any)=>void, zoom?:number, showClues?:boolean}} opts
   */
  constructor(canvas, round, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.round = round;
    this.opts = { theme: 'night', autopilot: false, zoom: 1, showClues: true, ...opts };
    this.sim = createSim({ seed: round.seed, coins: round.coins.map((c) => ({ thief: c.thief, speed: c.speed })) });
    this.inputs = [];
    this.lastDir = -1;
    this.keys = new Set();
    this.pointer = null;
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.running = false;
    this.paused = false;
    this.t = 0;
    this.acc = 0;
    this.camera = { x: this.sim.player.x, y: this.sim.player.y };
    this.coinImgs = round.coins.map((c) => loadImg(c.image));
    this.setTheme(this.opts.theme);
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    if (!this.opts.autopilot) this.bindInput();
  }

  setTheme(theme) {
    this.opts.theme = theme;
    this.pal = PALETTES[theme] || PALETTES.night;
    this.groundCanvas = null;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cw * this.dpr);
    this.canvas.height = Math.round(this.ch * this.dpr);
    // fit the district comfortably; zoom in on small screens so coins stay readable
    const mapPxW = (MAP_W + MAP_H) * (TW / 2);
    const fit = this.cw / (mapPxW * 0.62);
    this.scale = Math.max(0.7, Math.min(1.6, fit)) * this.opts.zoom;
    if (this.opts.overview) {
      // landing demo: show most of the district so the board never looks cropped
      const mapPxH = (MAP_W + MAP_H) * (TH / 2) + TH * 3;
      this.scale = Math.min(this.cw / (mapPxW * 0.8), this.ch / (mapPxH * 0.8)) * this.opts.zoom;
    }
    this.groundCanvas = null;
  }

  buildGround() {
    const w = (MAP_W + MAP_H) * (TW / 2) + TW;
    const h = (MAP_W + MAP_H) * (TH / 2) + TH * 2;
    const cv = document.createElement('canvas');
    const d = this.dpr * this.scale;
    cv.width = Math.ceil(w * d);
    cv.height = Math.ceil(h * d);
    const ctx = cv.getContext('2d');
    ctx.scale(d, d);
    this.groundOX = MAP_H * (TW / 2) + TW / 2;
    this.groundOY = TH;
    drawGround(ctx, this.pal, this.groundOX, this.groundOY);
    this.groundCanvas = cv;
    // static props list (sorted later with moving actors)
    this.props = [];
    const spriteDpr = this.dpr * this.scale;
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const c = MAP[y][x];
        if (c === 'B') this.props.push({ kind: 'sprite', depth: x + y + 1.0, x: x + 0.5, y: y + 0.5, sprite: buildingSprite(x, y, this.pal, this.opts.theme, spriteDpr) });
        if (c === 'S') this.props.push({ kind: 'sprite', depth: x + y + 1.0, x: x + 0.5, y: y + 0.5, sprite: stallSprite(x, y, this.pal, this.opts.theme, spriteDpr) });
        if (c === 'T') this.props.push({ kind: 'sprite', depth: x + y + 1.0, x: x + 0.5, y: y + 0.5, sprite: treeSprite(x, y, this.pal, this.opts.theme, spriteDpr) });
      }
    }
    for (const [lx, ly] of LAMPS) this.props.push({ kind: 'lamp', depth: lx + ly + 0.2, x: lx + 0.15, y: ly + 0.15 });
    this.lights = [];
    for (const [lx, ly] of LAMPS) this.lights.push({ x: lx + 0.15, y: ly + 0.15, lift: 50, r: 120, seed: lx * 3 + ly });
    for (const p of this.props) {
      if (p.kind !== 'sprite') continue;
      if (p.sprite.windows) for (const [wx, wy] of p.sprite.windows) this.lights.push({ x: p.x, y: p.y, ox: wx, oy: wy, r: 26, seed: wx + wy, window: true });
      if (p.sprite.lantern) this.lights.push({ x: p.x, y: p.y, ox: p.sprite.lantern[0], oy: p.sprite.lantern[1], r: 60, seed: p.x * 7, lantern: true });
    }
    this.bakeLights(w, h, d);
  }

  // Static lights are baked once into a light map in ground space. Only the player's
  // lantern is drawn per frame, which keeps the glow soft and the frame cheap.
  bakeLights(w, h, d) {
    const padTop = 220;
    const lc = document.createElement('canvas');
    lc.width = Math.ceil(w * d);
    lc.height = Math.ceil((h + padTop) * d);
    const lx = lc.getContext('2d');
    lx.scale(d, d);
    lx.globalCompositeOperation = 'lighter';
    const night = this.opts.theme === 'night';
    const glow = this.pal.lampGlow;
    const blob = (x, y, r, a, squash = 1) => {
      lx.save();
      lx.translate(x, y);
      lx.scale(1, squash);
      const g = lx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `${glow}${a})`);
      g.addColorStop(0.4, `${glow}${a * 0.42})`);
      g.addColorStop(1, `${glow}0)`);
      lx.fillStyle = g;
      lx.fillRect(-r, -r, r * 2, r * 2);
      lx.restore();
    };
    for (const L of this.lights) {
      const [ix, iy] = iso(L.x, L.y);
      const x = this.groundOX + ix + (L.ox || 0);
      const y = this.groundOY + padTop + iy + (L.oy || 0);
      if (L.window) blob(x, y, 22, night ? 0.09 : 0.025);
      else if (L.lantern) {
        blob(x, y, 44, night ? 0.26 : 0.07);
        blob(x, y + 20, 64, night ? 0.12 : 0.04, 0.5);
      } else {
        blob(x, y - (L.lift || 0), 40, night ? 0.3 : 0.08);
        blob(x, y, 86, night ? 0.16 : 0.05, 0.5); // pool of light on the cobbles
      }
    }
    this.lightCanvas = lc;
    this.lightPadTop = padTop;
  }

  bindInput() {
    this._kd = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
      if (k === 'p' || k === 'escape') this.paused = !this.paused;
    };
    this._ku = (e) => this.keys.delete(e.key.toLowerCase());
    this._pd = (e) => {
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
      const [px, py] = this.worldToScreen(this.sim.player.x, this.sim.player.y);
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

  // Simple chase AI for the landing page demo: BFS to the nearest thief.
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
    let tx;
    let ty;
    if (!found) return -1;
    let cur = key(found[0], found[1]);
    let path = [cur];
    while (prev.get(cur) !== -1 && prev.get(cur) !== undefined) {
      cur = prev.get(cur);
      path.push(cur);
    }
    path.reverse();
    if (path.length >= 2) {
      tx = (path[1] % MAP_W) + 0.5;
      ty = Math.floor(path[1] / MAP_W) + 0.5;
    } else {
      const c = targets.find((c) => key(Math.floor(c.x), Math.floor(c.y)) === path[0]);
      tx = c.x;
      ty = c.y;
    }
    let a = Math.atan2(ty - p.y, tx - p.x);
    if (a < 0) a += Math.PI * 2;
    return Math.round(a / (Math.PI / 8)) % 16;
  }

  worldToScreen(x, y, z = 0) {
    const [sx, sy] = iso(x, y);
    const [cx, cy] = iso(this.camera.x, this.camera.y);
    return [(sx - cx) * this.scale + this.cw / 2, (sy - cy) * this.scale + this.ch / 2 - z * this.scale];
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (!this.paused) this.update(dt);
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
    this.t += dt;
    const s = this.sim;
    if (!s.over) {
      this.acc += dt;
      const stepDt = 1 / TICK_RATE;
      while (this.acc >= stepDt && !s.over) {
        this.acc -= stepDt;
        const dir = this.currentDir();
        if (dir !== this.lastDir) {
          this.inputs.push([s.tick, dir]);
          this.lastDir = dir;
        }
        step(s, dir);
        for (const e of s.events) this.onSimEvent(e);
        s.events.length = 0;
        if (s.over) {
          const r = scoreOf(s);
          this.opts.onEnd?.({ ...r, inputs: this.inputs.slice() });
        }
      }
      if (this.opts.autopilot && this.opts.loop !== false && s.over && !this._restarting) {
        // loop the demo forever on the landing page
        this._restarting = true;
        setTimeout(() => {
          this.restartDemo();
          this._restarting = false;
        }, 1800);
      }
    }
    // camera eases toward the player
    const k = 1 - Math.pow(0.002, dt);
    const ov = this.opts.overview ? 0.4 : 1;
    const tx = MAP_W / 2 + (s.player.x - MAP_W / 2) * ov;
    const ty = MAP_H / 2 + (s.player.y - MAP_H / 2) * ov;
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) f.life -= dt;
    this.floaters = this.floaters.filter((f) => f.life > 0);
    this.shake = Math.max(0, this.shake - dt * 18);
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }

  restartDemo() {
    if (this.sim.over) {
      this.sim = createSim({ seed: (this.sim.tick * 2654435761) >>> 0, coins: this.round.coins.map((c) => ({ thief: c.thief, speed: c.speed })) });
    }
  }

  onSimEvent(e) {
    const coin = this.round.coins[e.i];
    const [sx, sy] = this.worldToScreen(e.x, e.y, 14);
    if (e.type === 'catch') {
      this.shake = 6;
      for (let k = 0; k < 26; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = 80 + Math.random() * 180;
        this.particles.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.6 + Math.random() * 0.5, c: k % 3 ? '#ffcf73' : '#ff6b5a', r: 2 + Math.random() * 2.5 });
      }
      this.floaters.push({ wx: e.x, wy: e.y, text: `Caught ${coin?.symbol || ''}`, life: 1.4, max: 1.4, good: true });
    } else {
      this.flash = 1;
      this.shake = 3;
      this.floaters.push({ wx: e.x, wy: e.y, text: `${coin?.symbol || 'Coin'} was honest  -5s`, life: 1.6, max: 1.6, good: false });
    }
    this.opts.onEvent?.({ ...e, coin });
  }

  render() {
    const ctx = this.ctx;
    const pal = this.pal;
    if (!this.groundCanvas) this.buildGround();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, this.ch);
    bg.addColorStop(0, pal.sky);
    bg.addColorStop(0.55, pal.sky);
    bg.addColorStop(1, pal.water);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.cw, this.ch);
    const shx = (Math.random() - 0.5) * this.shake;
    const shy = (Math.random() - 0.5) * this.shake;
    ctx.save();
    ctx.translate(shx, shy);

    // ground
    const [gx, gy] = this.worldToScreen(0, 0);
    const [o0x, o0y] = iso(0, 0);
    const d = this.dpr * this.scale;
    ctx.drawImage(
      this.groundCanvas,
      gx - (this.groundOX + o0x) * this.scale,
      gy - (this.groundOY + o0y) * this.scale,
      this.groundCanvas.width / this.dpr,
      this.groundCanvas.height / this.dpr,
    );

    // water shimmer
    ctx.strokeStyle = this.opts.theme === 'night' ? 'rgba(160,200,255,0.25)' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 26; k++) {
      const wx = (k * 0.73) % MAP_W;
      const wy = 14.2 + ((k * 0.37) % 1.7);
      if (MAP[Math.floor(wy)]?.[Math.floor(wx)] !== 'W') continue;
      const [sx, sy] = this.worldToScreen(wx, wy);
      const ph = Math.sin(this.t * 1.5 + k) * 4;
      ctx.beginPath();
      ctx.moveTo(sx - 8 + ph, sy);
      ctx.lineTo(sx + 6 + ph, sy);
      ctx.stroke();
    }
    for (const [bx, by, color] of BOATS) {
      const [sx, sy] = this.worldToScreen(bx, by);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(this.scale, this.scale);
      drawBoat(ctx, 0, 0, color, pal, this.t, bx);
      ctx.restore();
    }

    // depth-sorted props and actors
    const items = [...this.props];
    const s = this.sim;
    s.coins.forEach((c) => {
      if (c.alive) items.push({ kind: 'coin', depth: c.x + c.y + 0.5, c });
    });
    items.push({ kind: 'player', depth: s.player.x + s.player.y + 0.5 });
    items.sort((a, b) => a.depth - b.depth);
    for (const it of items) {
      if (it.kind === 'sprite') {
        const [sx, sy] = this.worldToScreen(it.x, it.y);
        const sp = it.sprite;
        ctx.drawImage(sp.canvas, sx - sp.ax * this.scale, sy - sp.ay * this.scale, sp.w * this.scale, sp.h * this.scale);
      } else if (it.kind === 'lamp') {
        const [sx, sy] = this.worldToScreen(it.x, it.y);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(this.scale, this.scale);
        drawLamp(ctx, 0, 0, pal, this.t, true);
        ctx.restore();
      } else if (it.kind === 'coin') {
        this.drawCoin(it.c);
      } else if (it.kind === 'player') {
        this.drawPlayer();
      }
    }

    // night tint + additive lights
    ctx.fillStyle = pal.tint;
    ctx.fillRect(-20, -20, this.cw + 40, this.ch + 40);
    ctx.globalCompositeOperation = 'lighter';
    const night = this.opts.theme === 'night';
    if (this.lightCanvas) {
      ctx.globalAlpha = 0.92 + Math.sin(this.t * 2.1) * 0.04 + Math.sin(this.t * 7.3) * 0.02;
      ctx.drawImage(
        this.lightCanvas,
        gx - (this.groundOX + o0x) * this.scale,
        gy - (this.groundOY + this.lightPadTop + o0y) * this.scale,
        this.lightCanvas.width / this.dpr,
        this.lightCanvas.height / this.dpr,
      );
      ctx.globalAlpha = 1;
    }
    // the player's lantern
    {
      const [px, py] = this.worldToScreen(s.player.x, s.player.y, 18);
      const r = 80 * this.scale;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `${pal.lampGlow}${night ? 0.22 : 0.08})`);
      g.addColorStop(1, `${pal.lampGlow}0)`);
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // clue tags above coins (drawn after lighting so they stay readable)
    if (this.opts.showClues) for (const c of s.coins) if (c.alive) this.drawClues(c);

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of this.floaters) {
      const prog = 1 - f.life / f.max;
      const [sx, sy] = this.worldToScreen(f.wx, f.wy, 40 + prog * 40);
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.font = `700 ${Math.round(15 * Math.max(1, this.scale))}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = pal.ink;
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.good ? '#ffd57a' : '#ff8a7a';
      ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,70,60,${this.flash * 0.22})`;
      ctx.fillRect(0, 0, this.cw, this.ch);
    }
  }

  drawCoin(c) {
    const ctx = this.ctx;
    const pal = this.pal;
    const coin = this.round.coins[c.i];
    const run = this.t * (8 + c.speed * 3) + c.i;
    const wob = Math.sin(this.t * (3 + c.speed * 2) + c.i) * 0.08 * c.speed; // volatile coins zig-zag more
    const [sx, sy] = this.worldToScreen(c.x + wob, c.y - wob);
    const s = this.scale;
    const hop = Math.abs(Math.sin(run)) * 3 * s;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 12 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // legs
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.2 * s;
    ctx.lineCap = 'round';
    const lg = Math.sin(run) * 4 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 4 * s, sy - 8 * s - hop);
    ctx.lineTo(sx - 4 * s + lg, sy - 1 * s);
    ctx.moveTo(sx + 4 * s, sy - 8 * s - hop);
    ctx.lineTo(sx + 4 * s - lg, sy - 1 * s);
    ctx.stroke();
    // body disc with token logo
    const cy = sy - 20 * s - hop;
    const R = 14 * s;
    ctx.fillStyle = '#e9b949';
    ctx.beginPath();
    ctx.arc(sx, cy, R + 2.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();
    const img = this.coinImgs[c.i];
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, sx - R, cy - R, R * 2, R * 2);
    } else {
      ctx.fillStyle = hashColor(coin?.symbol);
      ctx.fillRect(sx - R, cy - R, R * 2, R * 2);
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(9 * s)}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((coin?.symbol || '?').replace('$', '').slice(0, 4).toUpperCase(), sx, cy);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(sx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = pal.ink;
    ctx.stroke();
    // little arms swinging
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx - R, cy + 2 * s);
    ctx.lineTo(sx - R - 5 * s, cy + 6 * s - lg * 0.6);
    ctx.moveTo(sx + R, cy + 2 * s);
    ctx.lineTo(sx + R + 5 * s, cy + 6 * s + lg * 0.6);
    ctx.stroke();
    if (c.immune > 0) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#9fe0b0';
      ctx.setLineDash([3 * s, 3 * s]);
      ctx.beginPath();
      ctx.arc(sx, cy, R + 6 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
  }

  drawClues(c) {
    const coin = this.round.coins[c.i];
    if (!coin) return;
    const flags = coin.flags || [];
    const ctx = this.ctx;
    const s = this.scale;
    const hop = Math.abs(Math.sin(this.t * (8 + c.speed * 3) + c.i)) * 3 * s;
    const [sx, sy0] = this.worldToScreen(c.x, c.y);
    const sy = sy0 - 46 * s - hop;
    const n = Math.max(1, flags.length);
    const icon = 13 * s;
    const pad = 3 * s;
    const w = flags.length ? n * icon + (n + 1) * pad : 30 * s;
    const h = icon + pad * 2;
    ctx.fillStyle = this.pal.paper;
    ctx.strokeStyle = this.pal.ink;
    ctx.lineWidth = 1.2 * s;
    roundRect(ctx, sx - w / 2, sy - h, w, h, 4 * s);
    ctx.fill();
    ctx.stroke();
    // pointer notch
    ctx.beginPath();
    ctx.moveTo(sx - 3 * s, sy);
    ctx.lineTo(sx, sy + 4 * s);
    ctx.lineTo(sx + 3 * s, sy);
    ctx.fill();
    ctx.stroke();
    if (!flags.length) {
      ctx.fillStyle = '#2f8f5b';
      ctx.font = `800 ${Math.round(9 * s)}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('OK', sx, sy - h / 2 + 3.5 * s);
      return;
    }
    flags.forEach((f, k) => {
      const ix = sx - w / 2 + pad + k * (icon + pad) + icon / 2;
      const iy = sy - h / 2;
      drawFlagIcon(ctx, f.id, ix, iy, icon, SEVERE.has(f.id));
    });
  }

  drawPlayer() {
    const ctx = this.ctx;
    const pal = this.pal;
    const p = this.sim.player;
    const [sx, sy] = this.worldToScreen(p.x, p.y);
    const s = this.scale;
    const walk = p.moving ? this.t * 12 : 0;
    const bob = p.moving ? Math.abs(Math.sin(walk)) * 2 * s : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 11 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4 * s;
    ctx.lineCap = 'round';
    // legs
    const lg = Math.sin(walk) * 4 * s;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 3 * s, sy - 12 * s - bob);
    ctx.lineTo(sx - 3 * s + lg, sy - 1 * s);
    ctx.moveTo(sx + 3 * s, sy - 12 * s - bob);
    ctx.lineTo(sx + 3 * s - lg, sy - 1 * s);
    ctx.stroke();
    // coat
    ctx.lineWidth = 1.4 * s;
    ctx.fillStyle = '#2d4f7c';
    ctx.beginPath();
    ctx.moveTo(sx - 8 * s, sy - 12 * s - bob);
    ctx.lineTo(sx + 8 * s, sy - 12 * s - bob);
    ctx.lineTo(sx + 6 * s, sy - 30 * s - bob);
    ctx.lineTo(sx - 6 * s, sy - 30 * s - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // badge
    ctx.fillStyle = '#ffcf73';
    ctx.beginPath();
    ctx.arc(sx - 2.5 * s, sy - 24 * s - bob, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();
    // head
    ctx.fillStyle = '#e8b998';
    ctx.beginPath();
    ctx.arc(sx, sy - 36 * s - bob, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // cap
    ctx.fillStyle = '#1f3557';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 41 * s - bob, 7.5 * s, 3.5 * s, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(sx - 8 * s, sy - 41.5 * s - bob, 16 * s, 2 * s);
    // lantern in hand
    const lx = sx + 10 * s;
    const ly = sy - 18 * s - bob + Math.sin(walk) * 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(sx + 6 * s, sy - 24 * s - bob);
    ctx.lineTo(lx, ly - 5 * s);
    ctx.stroke();
    ctx.fillStyle = pal.window;
    roundRect(ctx, lx - 3 * s, ly - 5 * s, 6 * s, 8 * s, 1.5 * s);
    ctx.fill();
    ctx.stroke();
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

export { ROUND_TICKS };
