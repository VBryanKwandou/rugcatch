// Characters: the harbour guard, the walking coins and the people at the market.
// All drawn in code at any scale `s` (1 = native size).
import { shade } from './art.js';

let shadowImg = null;
function shadowSprite() {
  if (shadowImg) return shadowImg;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(0,0,0,1)');
  rg.addColorStop(0.6, 'rgba(0,0,0,0.55)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  return (shadowImg = c);
}

/** A soft contact shadow, from one cached image. */
export function softShadow(ctx, x, y, rx, ry, a = 0.38) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * a;
  ctx.drawImage(shadowSprite(), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prev;
}

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// The coin's edge, rim and face (logo or ticker) with its gloss.
function paintCoinBody(ctx, s, R, img, label, fallback) {
  ctx.fillStyle = '#7d4f10';
  dot(ctx, 2.6 * s, 1.4 * s, R + 2.7 * s);
  ctx.strokeStyle = 'rgba(40,24,4,0.55)';
  ctx.lineWidth = 0.6 * s;
  ctx.beginPath();
  for (let k = -5; k <= 6; k++) {
    const an = k * 0.2;
    const x = 2.6 * s + Math.cos(an) * (R + 2.7 * s);
    const y = 1.4 * s + Math.sin(an) * (R + 2.7 * s);
    ctx.moveTo(x - Math.cos(an) * 1.6 * s, y - Math.sin(an) * 1.6 * s);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  const rg = ctx.createLinearGradient(-R, -R, R, R);
  rg.addColorStop(0, '#fff3c4');
  rg.addColorStop(0.32, '#f2c552');
  rg.addColorStop(0.68, '#c98d22');
  rg.addColorStop(1, '#8a5810');
  ctx.fillStyle = rg;
  dot(ctx, 0, 0, R + 2.7 * s);
  ctx.strokeStyle = 'rgba(88,52,8,0.7)';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.arc(0, 0, R + 0.5 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.clip();
  if (img && img.complete && img.naturalWidth) {
    ctx.drawImage(img, -R, -R, R * 2, R * 2);
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(9 * s)}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.textBaseline = 'alphabetic';
  }
  const sh = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.2, 0, 0, R);
  sh.addColorStop(0, 'rgba(255,255,255,0.18)');
  sh.addColorStop(0.7, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = sh;
  ctx.fillRect(-R, -R, R * 2, R * 2);
  ctx.restore();
}

const coinCache = new Map();
/** A coin's body rendered once at `d` pixels per unit; redrawn when its logo finishes loading. */
function coinSprite(img, label, fallback, d) {
  const ready = !!(img && img.complete && img.naturalWidth);
  const key = `${img ? img.src : ''}|${label}|${fallback}|${ready ? 1 : 0}|${d.toFixed(2)}`;
  let sp = coinCache.get(key);
  if (sp) return sp;
  if (coinCache.size > 120) coinCache.clear();
  const w = 40;
  const h = 38;
  const ax = 18.5;
  const ay = 18.5;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * d);
  cv.height = Math.ceil(h * d);
  const g = cv.getContext('2d');
  g.scale(d, d);
  g.translate(ax, ay);
  paintCoinBody(g, 1, 14, img, label, fallback);
  sp = { canvas: cv, w, h, ax, ay };
  coinCache.set(key, sp);
  return sp;
}

const personCache = new Map();
const lookIds = new WeakMap();
let nextLook = 1;
const TAU = Math.PI * 2;
/**
 * A market visitor from a small cache of pre-drawn walk frames (8 per stride), mirrored for direction.
 * Same arguments as drawPerson plus `d`, the pixel density the frames are drawn at.
 */
export function drawPersonCached(ctx, sx, sy, s0, look, walk, moving, fx, fy, d) {
  if (!lookIds.has(look)) lookIds.set(look, nextLook++);
  const back = fy < -0.3;
  const flip = fx < -0.08 ? -1 : 1;
  const frame = moving ? Math.floor(((((walk % TAU) + TAU) % TAU) / TAU) * 8) % 8 : 0;
  const key = `${lookIds.get(look)}|${frame}|${back ? 1 : 0}|${moving ? 1 : 0}|${d.toFixed(2)}`;
  let sp = personCache.get(key);
  if (!sp) {
    if (personCache.size > 600) personCache.clear();
    const k = look.size;
    const w = 28 * k;
    const h = 54 * k;
    const ax = 14 * k;
    const ay = 47 * k;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * d);
    cv.height = Math.ceil(h * d);
    const g = cv.getContext('2d');
    g.scale(d, d);
    drawPerson(g, ax, ay, 1, look, ((frame + 0.5) / 8) * TAU, moving, 1, back ? -1 : 0.3);
    sp = { canvas: cv, w, h, ax, ay };
    personCache.set(key, sp);
  }
  if (flip < 0) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(-1, 1);
    ctx.drawImage(sp.canvas, -sp.ax * s0, -sp.ay * s0, sp.w * s0, sp.h * s0);
    ctx.restore();
  } else {
    ctx.drawImage(sp.canvas, sx - sp.ax * s0, sy - sp.ay * s0, sp.w * s0, sp.h * s0);
  }
}

/**
 * The harbour guard with a lantern.
 * pose: { walk, moving, dash (0..1), grab (0..1), fx, fy } where fx/fy is the screen direction of travel.
 * Returns the lantern position in screen space.
 */
export function drawGuard(ctx, sx, sy, s, pal, pose) {
  const { walk, moving, dash = 0, grab = 0, fx = 1, fy = 0.3 } = pose;
  const back = fy < -0.3;
  const flip = fx < -0.08 ? -1 : 1;
  const run = moving ? 1 : 0;
  const bob = moving ? Math.abs(Math.sin(walk)) * 2.2 * s : Math.sin(walk * 0.25) * 0.4 * s;
  const lean = (moving ? 0.1 : 0) + dash * 0.22;
  softShadow(ctx, sx, sy, 13 * s, 5.5 * s, 0.45);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(flip, 1);
  ctx.transform(1, 0, -lean, 1, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const S = s;
  // legs and boots
  const lg = Math.sin(walk) * 4.6 * S * run;
  const lift = (k) => Math.max(0, Math.sin(walk + k)) * 2.2 * S * run;
  ctx.strokeStyle = '#1b263d';
  ctx.lineWidth = 3.6 * S;
  line(ctx, -2.7 * S, -13 * S - bob, -2.7 * S + lg, -2.2 * S - lift(0));
  line(ctx, 2.7 * S, -13 * S - bob, 2.7 * S - lg, -2.2 * S - lift(Math.PI));
  ctx.fillStyle = '#0f0d14';
  ctx.beginPath();
  ctx.ellipse(-1.6 * S + lg, -1.4 * S - lift(0), 2.9 * S, 1.5 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(3.8 * S - lg, -1.4 * S - lift(Math.PI), 2.9 * S, 1.5 * S, 0, 0, Math.PI * 2);
  ctx.fill();
  // coat
  const yb = -12 * S - bob;
  const yt = -31 * S - bob;
  const coat = '#23406b';
  const g = ctx.createLinearGradient(-8 * S, 0, 8 * S, 0);
  g.addColorStop(0, shade(coat, 0.22));
  g.addColorStop(0.5, coat);
  g.addColorStop(1, shade(coat, -0.4));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-8.4 * S, yb + 1.4 * S);
  ctx.quadraticCurveTo(0, yb + 3 * S, 8.4 * S, yb + 1.4 * S);
  ctx.lineTo(6.6 * S, yt);
  ctx.quadraticCurveTo(0, yt - 1.6 * S, -6.6 * S, yt);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.8 * S;
  ctx.stroke();
  // belt and buckle
  ctx.fillStyle = '#4a2f1f';
  ctx.fillRect(-7.7 * S, yb - 4.4 * S, 15.4 * S, 2.4 * S);
  ctx.fillStyle = '#e4bb55';
  ctx.fillRect(-1.3 * S, yb - 4.7 * S, 2.6 * S, 3 * S);
  if (!back) {
    ctx.strokeStyle = shade(coat, 0.4);
    ctx.lineWidth = 1 * S;
    ctx.beginPath();
    ctx.moveTo(-3.2 * S, yt + 0.4 * S);
    ctx.lineTo(0, yt + 6.5 * S);
    ctx.lineTo(3.2 * S, yt + 0.4 * S);
    ctx.stroke();
    ctx.fillStyle = '#f2c95f';
    dot(ctx, 0, yt + 9 * S, 1 * S);
    dot(ctx, 0, yt + 13 * S, 1 * S);
    // shield badge on the chest
    ctx.beginPath();
    ctx.moveTo(-4.8 * S, yt + 4 * S);
    ctx.lineTo(-2.2 * S, yt + 4 * S);
    ctx.lineTo(-2.2 * S, yt + 6.6 * S);
    ctx.lineTo(-3.5 * S, yt + 8 * S);
    ctx.lineTo(-4.8 * S, yt + 6.6 * S);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.8 * S;
    line(ctx, 0, yt + 2 * S, 0, yb - 4.5 * S);
  }
  // arms: a free arm swinging, the lantern arm held out; both reach forward on a grab
  const sw = Math.sin(walk) * run;
  const sh = yt + 2.6 * S;
  const sleeve = shade(coat, -0.12);
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = 3.2 * S;
  const handA = [-6.8 * S - sw * 3 * S + grab * 13 * S, sh + 9.5 * S - grab * 5 * S];
  line(ctx, -6.4 * S, sh, handA[0], handA[1]);
  const handB = [8.6 * S + grab * 5 * S, sh + 7.5 * S + sw * 1.2 * S - grab * 4 * S];
  line(ctx, 6.4 * S, sh, handB[0], handB[1]);
  ctx.fillStyle = '#e3b08c';
  dot(ctx, handA[0], handA[1], 1.7 * S);
  dot(ctx, handB[0], handB[1], 1.7 * S);
  // lantern
  const swing = Math.sin(walk * 0.5) * 1.4 * S * run;
  const lx = handB[0] + swing;
  const ly = handB[1] + 6.4 * S;
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 0.7 * S;
  line(ctx, handB[0], handB[1], lx, ly - 3.6 * S);
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(lx - 2.6 * S, ly - 4.2 * S, 5.2 * S, 1.2 * S);
  ctx.fillRect(lx - 2.6 * S, ly + 3 * S, 5.2 * S, 1.2 * S);
  const lg2 = ctx.createRadialGradient(lx, ly, 0.3 * S, lx, ly, 3.5 * S);
  lg2.addColorStop(0, pal.night ? '#fffbe8' : '#fff4d6');
  lg2.addColorStop(1, pal.night ? '#ffb347' : '#f4cf8c');
  ctx.fillStyle = lg2;
  ctx.fillRect(lx - 2.2 * S, ly - 3 * S, 4.4 * S, 6 * S);
  // head
  const hy = yt - 6.6 * S;
  ctx.fillStyle = '#e3b08c';
  dot(ctx, 0.4 * S, hy, 6.1 * S);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.arc(0.4 * S, hy, 6.1 * S, -0.4, 1.6);
  ctx.fill();
  if (!back) {
    ctx.fillStyle = '#1e1a22';
    dot(ctx, 2.4 * S, hy - 0.2 * S, 0.85 * S);
    dot(ctx, 5 * S, hy - 0.2 * S, 0.85 * S);
    ctx.fillStyle = 'rgba(220,110,100,0.35)';
    dot(ctx, 1.8 * S, hy + 2.2 * S, 1.2 * S);
    ctx.strokeStyle = '#7a4a3a';
    ctx.lineWidth = 0.7 * S;
    ctx.beginPath();
    ctx.arc(3.8 * S, hy + 2.2 * S, 1.3 * S, 0.2, Math.PI - 0.6);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#3a2a22';
    ctx.beginPath();
    ctx.arc(0.4 * S, hy + 0.6 * S, 5.8 * S, 0, Math.PI);
    ctx.fill();
  }
  // cap: crown, band, visor and a gold badge
  ctx.fillStyle = '#16264a';
  ctx.beginPath();
  ctx.ellipse(0.4 * S, hy - 4.4 * S, 7 * S, 3.6 * S, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-6.2 * S, hy - 4.6 * S, 13.2 * S, 2.6 * S);
  ctx.fillStyle = '#0d1630';
  if (!back) {
    ctx.beginPath();
    ctx.ellipse(5.4 * S, hy - 2 * S, 4.4 * S, 1.5 * S, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c95f';
    dot(ctx, 2 * S, hy - 5.6 * S, 1.3 * S);
  }
  ctx.restore();
  return [sx + flip * (lx - lean * (ly)), sy + ly];
}

/** Simple silhouette left behind during a dash. */
export function drawGhost(ctx, sx, sy, s, a) {
  ctx.fillStyle = `rgba(120,170,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(sx, sy - 21 * s, 7 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  dot(ctx, sx, sy - 38 * s, 5.6 * s);
}

/**
 * A walking coin: a thick metal disc with the token logo on its face, legs, sneakers and gloves.
 * pose: { run, hop, flee, t, i, immune, mask (0..1), spin (scaleX), alpha }
 */
export function drawCoin(ctx, sx, sy, s, img, label, fallback, pose) {
  const R = 14 * s;
  const cy = sy - 22 * s - (pose.hop || 0) - (pose.rise || 0);
  const a = pose.alpha ?? 1;
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  if (!pose.rise) softShadow(ctx, sx, sy, 12.5 * s, 5 * s, 0.42);
  ctx.lineCap = 'round';
  if (!pose.rise) {
    const lg = Math.sin(pose.run) * 4.6 * s;
    ctx.strokeStyle = '#272030';
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 4 * s, cy + R * 0.75);
    ctx.lineTo(sx - 4 * s + lg, sy - 2.2 * s);
    ctx.moveTo(sx + 4 * s, cy + R * 0.75);
    ctx.lineTo(sx + 4 * s - lg, sy - 2.2 * s);
    ctx.stroke();
    const f1 = sx - 4 * s + lg;
    const f2 = sx + 4 * s - lg;
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.moveTo(f1 + 4 * s, sy - 1.6 * s);
    ctx.ellipse(f1 + 1 * s, sy - 1.6 * s, 3 * s, 1.6 * s, 0, 0, Math.PI * 2);
    ctx.moveTo(f2 + 4 * s, sy - 1.6 * s);
    ctx.ellipse(f2 + 1 * s, sy - 1.6 * s, 3 * s, 1.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8433a';
    ctx.fillRect(f1 - 0.4 * s, sy - 2.6 * s, 2.6 * s, 0.9 * s);
    ctx.fillStyle = '#3a6fd8';
    ctx.fillRect(f2 - 0.4 * s, sy - 2.6 * s, 2.6 * s, 0.9 * s);
  }
  ctx.save();
  ctx.translate(sx, cy);
  ctx.scale(pose.spin ?? 1, 1);
  if (pose.d && pose.spin === undefined) {
    const f = coinSprite(img, label, fallback, pose.d);
    ctx.drawImage(f.canvas, -f.ax * s, -f.ay * s, f.w * s, f.h * s);
  } else {
    paintCoinBody(ctx, s, R, img, label, fallback);
  }
  // a glint sweeping across the face now and then
  const gp = ((pose.t * 0.45 + (pose.i || 0) * 0.37) % 2.6) / 0.6;
  if (gp < 1) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();
    const x = -R * 1.8 + gp * R * 3.6;
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.moveTo(x - 3 * s, -R);
    ctx.lineTo(x + 2 * s, -R);
    ctx.lineTo(x - 4 * s, R);
    ctx.lineTo(x - 9 * s, R);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // bandit mask once caught
  if (pose.mask > 0) {
    ctx.globalAlpha = a * Math.min(1, pose.mask);
    ctx.fillStyle = '#121018';
    ctx.beginPath();
    ctx.moveTo(-R - 1.5 * s, -R * 0.38);
    ctx.quadraticCurveTo(0, -R * 0.58, R + 1.5 * s, -R * 0.38);
    ctx.lineTo(R + 1.5 * s, R * 0.18);
    ctx.quadraticCurveTo(0, R * 0.02, -R - 1.5 * s, R * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-R * 0.42, -R * 0.14, R * 0.2, R * 0.13, 0.1, 0, Math.PI * 2);
    ctx.ellipse(R * 0.42, -R * 0.14, R * 0.2, R * 0.13, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121018';
    ctx.beginPath();
    ctx.moveTo(R + 1 * s, -R * 0.2);
    ctx.lineTo(R + 7 * s, -R * 0.55);
    ctx.lineTo(R + 6 * s, R * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = a;
  }
  ctx.restore();
  if (!pose.rise) {
    // arms with white gloves
    const lg = Math.sin(pose.run) * 4.6 * s;
    ctx.strokeStyle = '#272030';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx - R, cy + 2 * s);
    ctx.lineTo(sx - R - 5 * s, cy + 6.5 * s - lg * 0.6);
    ctx.moveTo(sx + R + 2 * s, cy + 2 * s);
    ctx.lineTo(sx + R + 7 * s, cy + 6.5 * s + lg * 0.6);
    ctx.stroke();
    ctx.fillStyle = '#f7f4ee';
    ctx.beginPath();
    ctx.moveTo(sx - R - 3.2 * s, cy + 6.8 * s - lg * 0.6);
    ctx.arc(sx - R - 5.4 * s, cy + 6.8 * s - lg * 0.6, 2.2 * s, 0, Math.PI * 2);
    ctx.moveTo(sx + R + 9.6 * s, cy + 6.8 * s + lg * 0.6);
    ctx.arc(sx + R + 7.4 * s, cy + 6.8 * s + lg * 0.6, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
    if (pose.flee) {
      // sweat drops flying off a coin on the run
      for (let k = 0; k < 2; k++) {
        const ph = (pose.t * 2.2 + k * 0.5 + (pose.i || 0) * 0.3) % 1;
        const x = sx + R * 0.9 + ph * 7 * s * (k ? 1 : -0.4);
        const y = cy - R * 0.9 - ph * 5 * s + ph * ph * 10 * s;
        ctx.fillStyle = `rgba(150,210,255,${0.9 - ph * 0.9})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 1.3 * s, 1.9 * s, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (pose.immune) {
      ctx.strokeStyle = 'rgba(140,230,170,0.75)';
      ctx.lineWidth = 1.4 * s;
      ctx.setLineDash([3 * s, 3 * s]);
      ctx.lineDashOffset = -pose.t * 12;
      ctx.beginPath();
      ctx.arc(sx, cy, R + 7 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

const TOPS = ['#c8484a', '#3f7da8', '#e3b44c', '#5e9a5a', '#8a5aa8', '#e6dccb', '#2f5d50', '#d97a3a', '#4a4a5a'];
const BOTTOMS = ['#2a2e3e', '#4a3a2e', '#3a4a5e', '#1f2a24', '#5a4a6a'];
const HAIR = ['#1e1612', '#4a2f1f', '#8a5a2f', '#c9a46a', '#2a2a2a', '#7a7a7a'];

export function makeLook(r, pal) {
  return {
    skin: pal.skin[Math.floor(r() * pal.skin.length)],
    top: TOPS[Math.floor(r() * TOPS.length)],
    bottom: BOTTOMS[Math.floor(r() * BOTTOMS.length)],
    hair: HAIR[Math.floor(r() * HAIR.length)],
    dress: r() < 0.3,
    hat: r() < 0.28 ? ['#e8dcc0', '#2a2a36', '#8a3a2a'][Math.floor(r() * 3)] : null,
    bag: r() < 0.35 ? ['#7a4a2a', '#d9c49a', '#3a5a8a'][Math.floor(r() * 3)] : null,
    size: 0.8 + r() * 0.12,
  };
}

/** A person strolling through the market. */
export function drawPerson(ctx, sx, sy, s0, look, walk, moving, fx, fy) {
  const s = s0 * look.size;
  const back = fy < -0.3;
  const flip = fx < -0.08 ? -1 : 1;
  const run = moving ? 1 : 0;
  const bob = moving ? Math.abs(Math.sin(walk)) * 1.6 * s : 0;
  softShadow(ctx, sx, sy, 9 * s, 4 * s, 0.36);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(flip, 1);
  ctx.lineCap = 'round';
  const lg = Math.sin(walk) * 3.6 * s * run;
  if (look.dress) {
    ctx.strokeStyle = shade(look.skin, -0.1);
    ctx.lineWidth = 2 * s;
    line(ctx, -1.8 * s, -9 * s, -1.8 * s + lg * 0.6, -1.5 * s);
    line(ctx, 1.8 * s, -9 * s, 1.8 * s - lg * 0.6, -1.5 * s);
  } else {
    ctx.strokeStyle = look.bottom;
    ctx.lineWidth = 3 * s;
    line(ctx, -2 * s, -12 * s - bob, -2 * s + lg, -1.5 * s);
    line(ctx, 2 * s, -12 * s - bob, 2 * s - lg, -1.5 * s);
  }
  ctx.fillStyle = '#16141a';
  dot(ctx, -1.6 * s + lg * (look.dress ? 0.6 : 1), -1 * s, 1.5 * s);
  dot(ctx, 2.4 * s - lg * (look.dress ? 0.6 : 1), -1 * s, 1.5 * s);
  const yt = -27 * s - bob;
  const g = ctx.createLinearGradient(-6 * s, 0, 6 * s, 0);
  g.addColorStop(0, shade(look.top, 0.15));
  g.addColorStop(1, shade(look.top, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  if (look.dress) {
    ctx.moveTo(-8 * s, -8 * s - bob);
    ctx.lineTo(8 * s, -8 * s - bob);
    ctx.lineTo(4.6 * s, yt);
    ctx.lineTo(-4.6 * s, yt);
  } else {
    ctx.moveTo(-5.6 * s, -11 * s - bob);
    ctx.lineTo(5.6 * s, -11 * s - bob);
    ctx.lineTo(5 * s, yt);
    ctx.lineTo(-5 * s, yt);
  }
  ctx.closePath();
  ctx.fill();
  const sw = Math.sin(walk) * 3 * s * run;
  ctx.strokeStyle = shade(look.top, -0.1);
  ctx.lineWidth = 2.4 * s;
  line(ctx, -5 * s, yt + 2 * s, -6 * s - sw, yt + 11 * s);
  line(ctx, 5 * s, yt + 2 * s, 6 * s + sw, yt + 11 * s);
  ctx.fillStyle = look.skin;
  dot(ctx, -6 * s - sw, yt + 11.5 * s, 1.4 * s);
  dot(ctx, 6 * s + sw, yt + 11.5 * s, 1.4 * s);
  if (look.bag) {
    ctx.fillStyle = look.bag;
    ctx.fillRect(6 * s + sw - 2.2 * s, yt + 11 * s, 4.4 * s, 5 * s);
  }
  const hy = yt - 5.2 * s;
  ctx.fillStyle = look.skin;
  dot(ctx, 0, hy, 4.8 * s);
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  if (back) ctx.arc(0, hy, 4.9 * s, Math.PI * 0.9, Math.PI * 2.1, false);
  else ctx.arc(0, hy - 0.6 * s, 4.9 * s, Math.PI * 1.02, Math.PI * 1.98, false);
  ctx.fill();
  if (back) {
    ctx.beginPath();
    ctx.arc(0, hy + 0.5 * s, 4.6 * s, 0, Math.PI);
    ctx.fill();
  } else {
    ctx.fillStyle = '#1e1a22';
    dot(ctx, 1.6 * s, hy, 0.7 * s);
    dot(ctx, 3.6 * s, hy, 0.7 * s);
  }
  if (look.hat) {
    ctx.fillStyle = look.hat;
    ctx.beginPath();
    ctx.ellipse(0, hy - 3.6 * s, 7 * s, 1.9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, hy - 4.6 * s, 4 * s, 3 * s, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}
