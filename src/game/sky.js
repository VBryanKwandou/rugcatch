// Sky behind the town: night with stars and a moon, or a golden-hour dusk with a low sun
// and drifting clouds. Distant hills sit on the horizon with a few village lights.
import { mulberry32 } from '../shared/sim.js';
import { mix, alpha } from './art.js';

const STARS = (() => {
  const r = mulberry32(31);
  return Array.from({ length: 170 }, () => [r(), r(), 0.5 + r() * 1.2, r() * 6.28, 0.5 + r() * 2.2]);
})();
const CLOUDS = (() => {
  const r = mulberry32(77);
  return Array.from({ length: 7 }, () => ({
    x: r(), y: 0.1 + r() * 0.5, w: 0.12 + r() * 0.16, s: 0.003 + r() * 0.005,
    puffs: Array.from({ length: 7 }, () => [r() - 0.5, (r() - 0.5) * 0.25, 0.35 + r() * 0.5]),
  }));
})();
const HILLS = (() => {
  const r = mulberry32(5);
  return Array.from({ length: 40 }, () => r());
})();

const dprOf = (ctx) => ctx.getTransform().a || 1;

// The moon with its halo and craters, drawn once per size.
let moonCache = null;
function moonSprite(pal, u, dpr) {
  const key = `${u.toFixed(3)}|${dpr}|${pal.moon}`;
  if (moonCache && moonCache.key === key) return moonCache;
  const half = 170 * u;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(half * 2 * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const mx = half;
  const my = half;
  const halo = ctx.createRadialGradient(mx, my, 0, mx, my, half);
  halo.addColorStop(0, 'rgba(255,246,220,0.32)');
  halo.addColorStop(0.25, 'rgba(200,210,255,0.10)');
  halo.addColorStop(1, 'rgba(200,210,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, half * 2, half * 2);
  const mr = 21 * u;
  const mg = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
  mg.addColorStop(0, '#fffaf0');
  mg.addColorStop(1, pal.moon);
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,140,120,0.16)';
  for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [0.05, 0.42, 0.12], [-0.42, 0.3, 0.1]]) {
    ctx.beginPath();
    ctx.arc(mx + dx * mr, my + dy * mr, rr * mr, 0, Math.PI * 2);
    ctx.fill();
  }
  moonCache = { key, canvas: cv, half };
  return moonCache;
}

// Each cloud is a cluster of soft puffs, rendered once per width and time of day.
const cloudCache = new Map();
function cloudSprite(i, night, w, dpr) {
  const key = `${i}|${night ? 1 : 0}|${Math.round(w)}|${dpr}`;
  const hit = cloudCache.get(key);
  if (hit) return hit;
  if (cloudCache.size > 40) cloudCache.clear();
  const c = CLOUDS[i];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [dx, dy, r] of c.puffs) {
    const rr = r * w * 0.35;
    x0 = Math.min(x0, dx * w - rr);
    y0 = Math.min(y0, dy * w - rr);
    x1 = Math.max(x1, dx * w + rr);
    y1 = Math.max(y1, dy * w + rr);
  }
  const cw = Math.max(1, x1 - x0);
  const chh = Math.max(1, y1 - y0);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(cw * dpr);
  cv.height = Math.ceil(chh * dpr);
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.translate(-x0, -y0);
  for (const [dx, dy, r] of c.puffs) {
    const px = dx * w;
    const py = dy * w;
    const rr = r * w * 0.35;
    const cg = ctx.createRadialGradient(px - rr * 0.3, py - rr * 0.4, rr * 0.1, px, py, rr);
    if (night) {
      cg.addColorStop(0, 'rgba(120,125,170,0.16)');
      cg.addColorStop(1, 'rgba(60,62,110,0)');
    } else {
      cg.addColorStop(0, 'rgba(255,240,228,0.55)');
      cg.addColorStop(0.6, 'rgba(240,190,180,0.25)');
      cg.addColorStop(1, 'rgba(230,170,170,0)');
    }
    ctx.fillStyle = cg;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  const out = { canvas: cv, ox: -x0, oy: -y0, w: cw, h: chh };
  cloudCache.set(key, out);
  return out;
}

/**
 * Paints the sky for the whole canvas. `horizonY` is where the far edge of the town sits on screen.
 * Returns the moon (or sun) position so the sea can reflect it.
 */
export function drawSky(ctx, pal, cw, ch, t, horizonY, camX) {
  const hz = Math.max(0.18, Math.min(0.92, horizonY / ch));
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(hz * 0.55, pal.skyMid);
  g.addColorStop(hz, pal.skyLow);
  g.addColorStop(Math.min(1, hz + 0.06), pal.horizon);
  g.addColorStop(1, pal.fog);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  const u = Math.max(0.6, Math.min(cw, ch) / 800);
  const par = (camX || 0) * 3;
  let body;
  if (pal.night) {
    // stars: twinkle levels are quantised so each level is one fill call
    if (horizonY > 4) {
      const lv = [[], [], [], [], []];
      const fl = [[], [], [], [], []];
      for (const [x, y, sz, ph, sp] of STARS) {
        const yy = y * horizonY * 0.95;
        const fade = 1 - (yy / Math.max(1, horizonY)) * 0.75;
        const a = (0.3 + 0.7 * Math.abs(Math.sin(t * sp * 0.5 + ph))) * fade;
        const li = Math.min(4, Math.floor(a * 5));
        const px = (((x * cw - par * 0.25) % cw) + cw) % cw;
        const r = sz * u;
        lv[li].push(px - r / 2, yy - r / 2, r);
        if (sz > 1.55) fl[li].push(px, yy, r);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i + 0.5) / 5;
        if (lv[i].length) {
          ctx.fillStyle = `rgba(232,238,255,${a})`;
          ctx.beginPath();
          for (let k = 0; k < lv[i].length; k += 3) ctx.rect(lv[i][k], lv[i][k + 1], lv[i][k + 2], lv[i][k + 2]);
          ctx.fill();
        }
        if (fl[i].length) {
          ctx.fillStyle = `rgba(232,238,255,${a * 0.3})`;
          ctx.beginPath();
          for (let k = 0; k < fl[i].length; k += 3) {
            const [px, yy, r] = [fl[i][k], fl[i][k + 1], fl[i][k + 2]];
            ctx.rect(px - r * 1.6, yy - 0.3, r * 3.2, 0.6);
            ctx.rect(px - 0.3, yy - r * 1.6, 0.6, r * 3.2);
          }
          ctx.fill();
        }
      }
    }
    const mx = cw * 0.15 - par * 0.15;
    const my = Math.max(46 * u, Math.min(horizonY * 0.42, ch * 0.22));
    const moon = moonSprite(pal, u, dprOf(ctx));
    ctx.drawImage(moon.canvas, mx - moon.half, my - moon.half, moon.half * 2, moon.half * 2);
    body = [mx, my];
  } else {
    const sx = cw * 0.13 - par * 0.15;
    const sy = Math.max(60 * u, horizonY - 26 * u);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 340 * u);
    glow.addColorStop(0, 'rgba(255,236,190,0.75)');
    glow.addColorStop(0.18, 'rgba(255,200,140,0.32)');
    glow.addColorStop(1, 'rgba(255,190,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 340 * u, sy - 340 * u, 680 * u, 680 * u);
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.arc(sx, sy, 26 * u, 0, Math.PI * 2);
    ctx.fill();
    body = [sx, sy];
  }
  // clouds drifting across, lit from the moon or sun side (each cloud is one cached image)
  for (let ci = 0; ci < CLOUDS.length; ci++) {
    const c = CLOUDS[ci];
    const x = ((((c.x + t * c.s) % 1.3) - 0.15) * cw) - par * 0.4;
    const y = c.y * horizonY;
    if (y > horizonY - 20 || y < -cw * 0.2) continue;
    const img = cloudSprite(ci, pal.night, c.w * cw, dprOf(ctx));
    ctx.drawImage(img.canvas, x - img.ox, y - img.oy, img.w, img.h);
  }
  // distant hills on the horizon
  const base = horizonY + 8 * u;
  const hillCol = mix(pal.fog, pal.skyMid, pal.night ? 0.25 : 0.35);
  ctx.fillStyle = hillCol;
  ctx.beginPath();
  ctx.moveTo(-10, base + 40 * u);
  const n = HILLS.length;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * (cw + 40) - 20 - ((par * 0.6) % (cw / n));
    const hgt = (Math.sin(i * 0.55) * 0.5 + 0.5) * 34 * u + HILLS[i % n] * 16 * u;
    ctx.lineTo(x, base - hgt);
  }
  ctx.lineTo(cw + 10, base + 40 * u);
  ctx.closePath();
  ctx.fill();
  if (pal.night) {
    const lv = [[], [], []];
    for (let i = 0; i < 26; i++) {
      const x = (HILLS[i] * 1.1 - 0.05) * cw - par * 0.6;
      const y = base - HILLS[(i + 7) % n] * 14 * u;
      lv[Math.min(2, Math.floor(Math.abs(Math.sin(t * 0.7 + i)) * 3))].push(x, y);
    }
    lv.forEach((arr, i) => {
      if (!arr.length) return;
      ctx.fillStyle = alpha('#ffcf80', 0.35 + 0.35 * ((i + 0.5) / 3));
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 2) ctx.rect(arr[k], arr[k + 1], 1.6, 1.6);
      ctx.fill();
    });
  }
  return body;
}
