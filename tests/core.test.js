import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { judge } from '../src/shared/rules.js';
import { replay, qualifies, createSim, step, scoreOf, ROUND_TICKS, INPUT_DASH, DASH_TICKS, DASH_COOLDOWN, PLAYER_SPEED, TICK_RATE } from '../src/shared/sim.js';

process.env.ROUND_SECRET = 'test-secret-for-unit-tests';
const { signRound, verifyRound, speedFromVol, evidence } = await import('../api/_lib/round.js');

test('one severe flag makes a thief', () => {
  const v = judge({ mintAuthority: 'yes', freezeAuthority: 'no' });
  assert.equal(v.thief, true);
  assert.equal(v.level, 'thief');
  assert.ok(v.flags.some((f) => f.id === 'mint'));
});

test('clean token stays honest', () => {
  const v = judge({ mintAuthority: 'no', freezeAuthority: 'no', top10Pct: 10, liquidityUsd: 2_000_000, gtScore: 80 });
  assert.equal(v.thief, false);
});

test('evidence ranks severe flags higher', () => {
  assert.ok(evidence({ flags: [{ id: 'mint' }] }) > evidence({ flags: [{ id: 'thin' }] }));
});

test('speed follows volatility and is bounded', () => {
  assert.equal(speedFromVol(null), 1);
  assert.equal(speedFromVol(0), 0.8);
  assert.equal(speedFromVol(1), 1.4);
  assert.ok(speedFromVol(0.04) > speedFromVol(0.01));
});

test('round tokens verify and reject tampering', () => {
  const tok = signRound({ id: 'abc', seed: 7, coins: [{ thief: true, speed: 1 }] });
  assert.equal(verifyRound(tok).id, 'abc');
  const [body, mac] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ id: 'abc', seed: 7, coins: [{ thief: false, speed: 1 }] })).toString('base64url');
  assert.equal(verifyRound(`${forged}.${mac}`), null);
  assert.equal(verifyRound(`${body}.x`), null);
  assert.equal(verifyRound(''), null);
});

const cfg = { seed: 1234, coins: [true, true, true, true, false, false, false, false].map((thief, i) => ({ thief, speed: 0.8 + i * 0.05 })) };

test('replay is deterministic', () => {
  const inputs = [[0, 2], [40, 4], [90, 0], [200, 6], [400, -1]];
  assert.deepEqual(replay(cfg, inputs), replay(cfg, inputs));
});

test('replay matches a live run with the same moves', () => {
  const inputs = [[0, 1], [60, 3], [150, 5], [300, 7]];
  const s = createSim(cfg);
  let k = 0, dir = -1;
  while (!s.over && s.tick < ROUND_TICKS + 5) {
    while (k < inputs.length && inputs[k][0] <= s.tick) dir = inputs[k++][1];
    step(s, dir);
  }
  assert.deepEqual(scoreOf(s), replay(cfg, inputs));
});

test('a dash covers more ground and the replay reproduces it', () => {
  const inputs = [[0, 0], [10, INPUT_DASH], [100, 2], [130, INPUT_DASH], [131, INPUT_DASH], [260, 4]];
  const s = createSim(cfg);
  let k = 0, dir = -1;
  while (!s.over && s.tick < ROUND_TICKS + 5) {
    let dash = false;
    while (k < inputs.length && inputs[k][0] <= s.tick) {
      const v = inputs[k++][1];
      if (v === INPUT_DASH) dash = true; else dir = v;
    }
    step(s, dir, dash);
  }
  assert.deepEqual(scoreOf(s), replay(cfg, inputs));
  // a dash right after another one is ignored until the cooldown ends
  const a = createSim({ seed: 5, coins: [{ thief: true, speed: 0.1 }] });
  step(a, 0, true);
  assert.equal(a.player.dashCd, DASH_COOLDOWN - 1);
  step(a, 0, true);
  assert.equal(a.player.dashCd, DASH_COOLDOWN - 2);
  // dashing moves the guard further than walking for the same ticks
  const walk = createSim({ seed: 5, coins: [{ thief: true, speed: 0.1 }] });
  const run = createSim({ seed: 5, coins: [{ thief: true, speed: 0.1 }] });
  for (let i = 0; i < DASH_TICKS; i++) { step(walk, 0); step(run, 0, i === 0); }
  assert.ok(run.player.x - walk.player.x > (PLAYER_SPEED / TICK_RATE) * DASH_TICKS * 0.5);
});

test('reward rule: 3 thieves, at most 1 mistake', () => {
  assert.equal(qualifies({ caught: 3, wrong: 1, thieves: 4, allCaught: false }), true);
  assert.equal(qualifies({ caught: 3, wrong: 2, thieves: 4, allCaught: false }), false);
  assert.equal(qualifies({ caught: 2, wrong: 0, thieves: 4, allCaught: false }), false);
});

test('every translation keeps its placeholders', () => {
  const dir = new URL('../public/i18n/', import.meta.url);
  if (!fs.existsSync(dir)) return;
  const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const f of fs.readdirSync(dir)) {
    const d = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    for (const [k, v] of Object.entries(d)) assert.equal(vars(v), vars(k), `${f}: ${k}`);
  }
});

test('two warnings from missing data do not make a thief', () => {
  const v = judge({ mintAuthority: 'no', freezeAuthority: 'no', liquidityUsd: 3000, top10: null, gtScore: null });
  assert.equal(v.thief, false);
  assert.equal(v.serious, false);
  assert.equal(v.level, 'watch');
  assert.ok(v.flags.find((f) => f.id === 'unknown').hint);
});

test('missing data alone stays honest with a question mark', () => {
  const v = judge({ mintAuthority: 'no', freezeAuthority: 'no', liquidityUsd: 900000, top10: null, gtScore: null });
  assert.equal(v.thief, false);
  assert.equal(v.level, 'honest');
});

test('only mint, freeze and honeypot are Serious', () => {
  for (const k of ['mintAuthority', 'freezeAuthority', 'isHoneypot']) {
    const v = judge({ [k]: 'yes' });
    assert.equal(v.serious, true);
    assert.equal(v.thief, true);
  }
  const w = judge({ mintAuthority: 'no', freezeAuthority: 'no', liquidityUsd: 3000, change24h: -80, top10: 10, gtScore: 50 });
  assert.equal(w.serious, false);
});

test('two measured warnings stay honest, three make a Warning thief', () => {
  const two = judge({ mintAuthority: 'no', freezeAuthority: 'no', liquidityUsd: 3000, gtScore: 12, top10: 20 });
  assert.equal(two.thief, false);
  assert.equal(two.level, 'watch');
  const three = judge({ mintAuthority: 'no', freezeAuthority: 'no', liquidityUsd: 3000, gtScore: 12, top10: 20, change24h: -80 });
  assert.equal(three.thief, true);
  assert.equal(three.serious, false);
});
