// People strolling through the market. Purely cosmetic: they never touch the simulation,
// so the server replay of a round does not depend on them.
import { MAP_W, MAP_H, walkable, mulberry32 } from '../shared/sim.js';
import { makeLook } from './actors.js';

const TILES = [];
for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (walkable(x + 0.5, y + 0.5)) TILES.push([x, y]);
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Crowd {
  constructor(n, seed, pal) {
    this.rnd = mulberry32(seed);
    this.people = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = TILES[Math.floor(this.rnd() * TILES.length)];
      this.people.push({
        x: x + 0.5, y: y + 0.5, path: [], wait: this.rnd() * 2, walk: this.rnd() * 6,
        speed: 0.7 + this.rnd() * 0.45, vx: 0, vy: 1, moving: false, look: makeLook(this.rnd, pal),
      });
    }
  }

  setPalette(pal) {
    const r = mulberry32(99);
    for (const p of this.people) p.look = makeLook(r, pal);
  }

  route(p) {
    const sx = Math.floor(p.x);
    const sy = Math.floor(p.y);
    let goal = null;
    for (let k = 0; k < 20 && !goal; k++) {
      const [gx, gy] = TILES[Math.floor(this.rnd() * TILES.length)];
      const d = Math.abs(gx - sx) + Math.abs(gy - sy);
      if (d >= 4 && d <= 11) goal = [gx, gy];
    }
    if (!goal) return [];
    const key = (x, y) => y * MAP_W + x;
    const prev = new Map([[key(sx, sy), -1]]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === goal[0] && y === goal[1]) break;
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!walkable(nx + 0.5, ny + 0.5) || prev.has(key(nx, ny))) continue;
        prev.set(key(nx, ny), key(x, y));
        q.push([nx, ny]);
      }
    }
    if (!prev.has(key(goal[0], goal[1]))) return [];
    const path = [];
    let cur = key(goal[0], goal[1]);
    while (cur !== -1 && cur !== key(sx, sy)) {
      // walk slightly off the tile centre so a crowd does not march in single file
      const jx = (this.rnd() - 0.5) * 0.36;
      const jy = (this.rnd() - 0.5) * 0.36;
      path.push([(cur % MAP_W) + 0.5 + jx, Math.floor(cur / MAP_W) + 0.5 + jy]);
      cur = prev.get(cur);
    }
    return path.reverse();
  }

  update(dt) {
    for (const p of this.people) {
      if (p.wait > 0) {
        p.wait -= dt;
        p.moving = false;
        continue;
      }
      if (!p.path.length) {
        p.path = this.route(p);
        if (!p.path.length) {
          p.wait = 1;
          continue;
        }
      }
      const [tx, ty] = p.path[0];
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = p.speed * dt;
      if (dist <= stepLen) {
        p.x = tx;
        p.y = ty;
        p.path.shift();
        if (!p.path.length && this.rnd() < 0.45) p.wait = 1.2 + this.rnd() * 3;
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
