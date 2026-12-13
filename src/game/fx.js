// Effects: sparks, dust, smoke, embers, fireworks, floating text and the "busted" stamp.
// World-anchored effects store a world point (wx, wy) plus a pixel offset at scale 1,
// so they stay glued to the street while the camera moves.
import { glowSprite } from './art.js';

// One soft puff, reused for every wisp of chimney smoke.
const puffs = {};
function puffSprite(night) {
  const key = night ? 'n' : 'd';
  if (puffs[key]) return puffs[key];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const col = night ? '150,150,175' : '245,240,240';
  const rg = g.createRadialGradient(28, 26, 2, 32, 32, 32);
  rg.addColorStop(0, `rgba(${col},1)`);
  rg.addColorStop(0.55, `rgba(${col},0.7)`);
  rg.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  return (puffs[key] = c);
}

const FIREWORK_COLORS = ['#ffd36b', '#ff6b6b', '#6be3ff', '#c08bff', '#ffffff', '#7dff9e', '#ff9ad5'];

export class Fx {
  constructor() {
    this.parts = []; // sparks, stars, dust, confetti
    this.smoke = [];
    this.embers = [];
    this.rockets = [];
    this.flashes = [];
    this.texts = [];
    this.stamps = [];
    this.gulls = [];
  }

  burst(wx, wy, kind) {
    const n = kind === 'catch' ? 34 : 16;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = (kind === 'catch' ? 90 : 60) + Math.random() * 170;
      const star = kind === 'catch' && k % 4 === 0;
      this.parts.push({
        wx, wy, ox: 0, oy: -22, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, g: 300, drag: 0.9,
        life: 0.6 + Math.random() * 0.55, max: 1.1,
        c: kind === 'catch' ? (k % 3 ? '#ffd36b' : k % 2 ? '#ff7a5a' : '#fff6d8') : k % 2 ? '#ff6b5a' : '#ffb3a8',
        r: star ? 3.4 : 1.6 + Math.random() * 2.2, star, spin: Math.random() * 6,
      });
    }
    // a quick ring of light
    this.flashes.push({ wx, wy, oy: -22, life: 0.35, max: 0.35, r: kind === 'catch' ? 120 : 70, c: kind === 'catch' ? '#ffd88a' : '#ff6b5a' });
  }

  dust(wx, wy, n = 1, dirx = 0, diry = 0) {
    for (let k = 0; k < n; k++) {
      this.parts.push({
        wx, wy, ox: (Math.random() - 0.5) * 6, oy: -1, vx: -dirx * 30 + (Math.random() - 0.5) * 30, vy: -diry * 10 - 10 - Math.random() * 14,
        g: -6, drag: 0.82, life: 0.45 + Math.random() * 0.35, max: 0.8, c: 'dust', r: 2 + Math.random() * 2.4, grow: 7,
      });
    }
  }

  puff(wx, wy, ox, oy) {
    this.smoke.push({ wx, wy, ox, oy, life: 3.6 + Math.random() * 1.6, max: 5, r: 2.5, drift: 4 + Math.random() * 5 });
  }

  ember(wx, wy, ox, oy) {
    this.embers.push({ wx, wy, ox: ox + (Math.random() - 0.5) * 8, oy, vx: (Math.random() - 0.5) * 8, vy: -12 - Math.random() * 16, life: 1.6 + Math.random() * 1.6, max: 3, ph: Math.random() * 6 });
  }

  firework(wx, wy, height = 220 + Math.random() * 90) {
    this.rockets.push({ wx, wy, ox: (Math.random() - 0.5) * 60, oy: 0, vy: -height * 1.9, target: -height, color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)], trail: [] });
  }

  explode(r) {
    const n = 64;
    const big = Math.random() < 0.35;
    const second = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.1;
      const v = (big ? 150 : 110) * (0.75 + Math.random() * 0.4);
      this.parts.push({
        wx: r.wx, wy: r.wy, ox: r.ox, oy: r.oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 46, drag: 0.94,
        life: 1.2 + Math.random() * 0.7, max: 1.9, c: k % 3 ? r.color : second, r: 1.6, add: true, twinkle: Math.random() < 0.4,
      });
    }
    this.flashes.push({ wx: r.wx, wy: r.wy, ox: r.ox, oy: r.oy, life: 0.6, max: 0.6, r: 340, c: r.color, sky: true });
    this.lastBoom = { color: r.color, at: performance.now() };
  }

  text(wx, wy, text, kind, delay = 0) {
    this.texts.push({ wx, wy, text, kind, life: 1.5 + delay, max: 1.5, delay });
  }

  stamp(text, sub) {
    this.stamps.push({ text, sub, life: 1.1, max: 1.1, rot: (Math.random() - 0.5) * 0.18 });
  }

  spawnGull(cw, ch) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.gulls.push({ x: dir > 0 ? -30 : cw + 30, y: ch * (0.08 + Math.random() * 0.22), v: dir * (40 + Math.random() * 30), ph: Math.random() * 6, s: 0.7 + Math.random() * 0.5 });
  }

  update(dt, cw) {
    for (const p of this.parts) {
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.g * dt;
      p.ox += p.vx * dt;
      p.oy += p.vy * dt;
      p.life -= dt;
      if (p.grow) p.r += p.grow * dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const s of this.smoke) {
      s.oy -= 15 * dt;
      s.ox += s.drift * dt;
      s.r += 2.6 * dt;
      s.life -= dt;
    }
    this.smoke = this.smoke.filter((s) => s.life > 0);
    for (const e of this.embers) {
      e.ox += e.vx * dt + Math.sin(e.life * 3 + e.ph) * 6 * dt;
      e.oy += e.vy * dt;
      e.life -= dt;
    }
    this.embers = this.embers.filter((e) => e.life > 0);
    for (const r of this.rockets) {
      r.trail.push([r.ox, r.oy]);
      if (r.trail.length > 10) r.trail.shift();
      r.vy += 260 * dt;
      r.oy += r.vy * dt;
      if (r.oy <= r.target || r.vy >= 0) {
        r.done = true;
        this.explode(r);
      }
    }
    this.rockets = this.rockets.filter((r) => !r.done);
    for (const f of this.flashes) f.life -= dt;
    this.flashes = this.flashes.filter((f) => f.life > 0);
    for (const t of this.texts) t.life -= dt;
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const s of this.stamps) s.life -= dt;
    this.stamps = this.stamps.filter((s) => s.life > 0);
    for (const g of this.gulls) {
      g.x += g.v * dt;
      g.ph += dt * 7;
    }
    this.gulls = this.gulls.filter((g) => g.x > -60 && g.x < cw + 60);
  }

  /** Smoke rises above the roofs; drawn after the world, before the night grade. */
  drawSmoke(ctx, toScreen, scale, pal) {
    const img = puffSprite(pal.night);
    for (const s of this.smoke) {
      const [bx, by] = toScreen(s.wx, s.wy);
      const a = Math.min(1, s.life / 1.5) * Math.min(1, (s.max - s.life) * 2) * (pal.night ? 0.3 : 0.4);
      const r = s.r * scale * 1.3;
      ctx.globalAlpha = a;
      ctx.drawImage(img, bx + s.ox * scale - r, by + s.oy * scale - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Light-emitting effects, drawn in 'lighter' mode after the night grade. */
  drawLights(ctx, toScreen, scale) {
    for (const f of this.flashes) {
      const [bx, by] = toScreen(f.wx, f.wy);
      const k = f.life / f.max;
      const r = f.r * scale * (f.sky ? 1 : 1.4 - k * 0.6);
      ctx.globalAlpha = k * (f.sky ? 0.3 : 0.55);
      ctx.drawImage(glowSprite(f.c), bx + (f.ox || 0) * scale - r, by + (f.oy || 0) * scale - r, r * 2, r * 2);
    }
    for (const e of this.embers) {
      const [bx, by] = toScreen(e.wx, e.wy);
      const a = Math.min(1, e.life) * (0.55 + 0.45 * Math.sin(e.life * 14 + e.ph));
      const r = 5 * scale;
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprite('#ffb35a'), bx + e.ox * scale - r, by + e.oy * scale - r, r * 2, r * 2);
    }
    for (const r of this.rockets) {
      const [bx, by] = toScreen(r.wx, r.wy);
      r.trail.forEach(([ox, oy], i) => {
        ctx.globalAlpha = (i / r.trail.length) * 0.8;
        const rr = 3 * scale;
        ctx.drawImage(glowSprite('#ffe2a0'), bx + ox * scale - rr, by + oy * scale - rr, rr * 2, rr * 2);
      });
    }
    for (const p of this.parts) {
      if (!p.add) continue;
      const [bx, by] = toScreen(p.wx, p.wy);
      let a = Math.min(1, p.life / 0.6);
      if (p.twinkle) a *= 0.5 + 0.5 * Math.sin(p.life * 40);
      const r = 4.5 * scale;
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprite(p.c), bx + p.ox * scale - r, by + p.oy * scale - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Solid particles and floating text, drawn on top of everything in the world. */
  drawFront(ctx, toScreen, scale, pal) {
    for (const p of this.parts) {
      if (p.add) continue;
      const [bx, by] = toScreen(p.wx, p.wy);
      const x = bx + p.ox * scale;
      const y = by + p.oy * scale;
      const a = Math.max(0, Math.min(1, p.life / (p.max * 0.5)));
      if (p.c === 'dust') {
        ctx.fillStyle = pal.night ? `rgba(120,118,140,${a * 0.28})` : `rgba(210,200,190,${a * 0.45})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r * scale, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.c;
      if (p.star) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.spin + p.life * 6);
        const r = p.r * scale;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const rr = k % 2 ? r * 0.42 : r;
          const an = (k * Math.PI) / 5;
          (k ? ctx.lineTo : ctx.moveTo).call(ctx, Math.cos(an) * rr, Math.sin(an) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, p.r * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      if (t.life > t.max) continue;
      const prog = 1 - t.life / t.max;
      const [bx, by] = toScreen(t.wx, t.wy);
      const pop = prog < 0.12 ? 0.6 + (prog / 0.12) * 0.5 : 1.1 - Math.min(0.1, (prog - 0.12) * 0.5);
      const size = Math.round((t.kind === 'streak' ? 17 : 15) * Math.max(1, scale) * pop);
      ctx.globalAlpha = Math.min(1, t.life * 2.2);
      ctx.font = `800 ${size}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      const y = by - (56 + prog * 46 + (t.kind === 'streak' ? 20 : 0)) * scale;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(14,10,24,0.9)';
      ctx.strokeText(t.text, bx, y);
      ctx.fillStyle = t.kind === 'good' ? '#ffd67a' : t.kind === 'streak' ? '#8ff0ff' : '#ff8f80';
      ctx.fillText(t.text, bx, y);
    }
    ctx.globalAlpha = 1;
  }

  /** Screen-space pieces: gulls in the sky and the stamp across the screen. */
  drawScreen(ctx, cw, ch, pal) {
    if (!pal.night) {
      ctx.strokeStyle = 'rgba(60,50,70,0.7)';
      ctx.lineCap = 'round';
      for (const g of this.gulls) {
        const f = Math.sin(g.ph) * 4 * g.s;
        ctx.lineWidth = 1.4 * g.s;
        ctx.beginPath();
        ctx.moveTo(g.x - 7 * g.s, g.y - f);
        ctx.quadraticCurveTo(g.x - 3 * g.s, g.y - 3 * g.s, g.x, g.y);
        ctx.quadraticCurveTo(g.x + 3 * g.s, g.y - 3 * g.s, g.x + 7 * g.s, g.y - f);
        ctx.stroke();
      }
    }
    for (const s of this.stamps) {
      const prog = 1 - s.life / s.max;
      const sc = prog < 0.14 ? 1.9 - (prog / 0.14) * 0.9 : 1;
      const a = prog > 0.72 ? Math.max(0, 1 - (prog - 0.72) / 0.28) : 1;
      ctx.save();
      ctx.translate(cw / 2, ch * 0.26);
      ctx.rotate(s.rot);
      ctx.scale(sc, sc);
      ctx.globalAlpha = a;
      const size = Math.round(Math.min(64, cw / 9));
      ctx.font = `900 ${size}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(s.text).width + size * 0.8;
      ctx.lineWidth = Math.max(3, size / 12);
      ctx.strokeStyle = '#ff5a4a';
      ctx.fillStyle = 'rgba(255,90,74,0.12)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-w / 2, -size * 0.66, w, size * 1.32, size * 0.18) : ctx.rect(-w / 2, -size * 0.66, w, size * 1.32);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5a4a';
      ctx.fillText(s.text, 0, 2);
      if (s.sub) {
        ctx.font = `800 ${Math.round(size * 0.32)}px Manrope, system-ui, sans-serif`;
        ctx.fillStyle = '#fff1e6';
        ctx.strokeStyle = 'rgba(20,10,20,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText(s.sub, 0, size * 0.98);
        ctx.fillText(s.sub, 0, size * 0.98);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
