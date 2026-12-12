// Records the demo walkthrough as one clip per scene (Playwright video), using a pilot build
// (VITE_PILOT=1) so the chase AI plays the round, and a fresh devnet test wallet for the claim.
//   node scripts/record-demo.mjs http://127.0.0.1:5192 ../rugcatch-video/raw
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { attachTestWallet } from '../tests/e2e/wallet-bridge.mjs';

const base = process.argv[2] || 'http://127.0.0.1:5192';
const out = path.resolve(process.argv[3] || '../rugcatch-video/raw');
fs.mkdirSync(out, { recursive: true });
const W = 1600, H = 900;
const marks = {};

const CURSOR = `
(() => {
  const add = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:26px;margin:-4px 0 0 -4px;z-index:2147483647;pointer-events:none;transition:transform .12s ease;';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.6L9.6 19z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => (c.style.transform = 'scale(.8)'), true);
    addEventListener('mouseup', () => (c.style.transform = ''), true);
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', add) : add();
})();`;

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: out, size: { width: W, height: H } }, deviceScaleFactor: 1 });
await context.addInitScript(CURSOR);
await attachTestWallet(context);

const only = process.argv[4] ? process.argv[4].split(',') : null;
async function scene(name, fn) {
  if (only && !only.includes(name)) return;
  const page = await context.newPage();
  const t0 = Date.now();
  const mark = (k) => ((marks[name] ||= {})[k] = (Date.now() - t0) / 1000);
  page.mark = mark;
  try {
    await fn(page, mark);
  } finally {
    mark('end');
    const v = page.video();
    await page.close();
    await v.saveAs(path.join(out, `${name}.webm`));
    await v.delete();
    console.log('scene', name, JSON.stringify(marks[name]));
  }
}

async function glide(page, locator, opts = {}) {
  const box = await locator.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: opts.steps || 25 });
  await page.waitForTimeout(opts.pause ?? 250);
  if (opts.click !== false) await locator.click();
}

// warm the server so the first scene is not waiting on CoinGecko
await (await fetch(`${base}/api/round`)).json();

await scene('landing', async (page, mark) => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.mouse.move(W / 2, H / 2);
  await page.waitForSelector('.hero-canvas');
  await page.waitForTimeout(1500);
  mark('ready');
  await page.waitForTimeout(5200);
  mark('scroll');
  for (let i = 0; i < 26; i++) {
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(2500);
});

await scene('game', async (page, mark) => {
  await page.goto(`${base}/play?pilot`, { waitUntil: 'load' });
  const start = page.getByRole('button', { name: 'Start the 60-second round' });
  await start.waitFor({ timeout: 60000 });
  await page.mouse.move(W * 0.7, H * 0.3);
  mark('briefing');
  await page.waitForTimeout(5000);
  await glide(page, start);
  mark('play');
  await page.waitForSelector('.panel.result', { timeout: 90000 });
  mark('result');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 70);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(2500);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -70);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(600);
  mark('claim');
  const claimBtn = page.getByRole('button', { name: /Connect wallet to claim|Claim reward/ });
  await glide(page, claimBtn);
  await page.waitForSelector('.wm', { timeout: 5000 });
  await page.waitForTimeout(1600);
  await glide(page, page.getByRole('button', { name: /Devnet Test Wallet/ }));
  await page.waitForSelector('.wm', { state: 'detached', timeout: 15000 });
  await page.waitForTimeout(600);
  await glide(page, page.getByRole('button', { name: 'Claim reward' }));
  await page.locator('.claim-done').waitFor({ timeout: 90000 });
  mark('claimed');
  await glide(page, page.locator('.claim-done a').first(), { click: false });
  await page.waitForTimeout(3500);
});

await scene('check', async (page, mark) => {
  await page.goto(`${base}/check`, { waitUntil: 'load' });
  const s = page.locator('.suggest button').first();
  await s.waitFor({ timeout: 45000 });
  await page.mouse.move(W / 2, 200);
  mark('ready');
  await page.waitForTimeout(1200);
  await glide(page, s);
  await page.locator('.check-out').waitFor({ timeout: 45000 });
  await page.waitForTimeout(800);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 50);
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(3500);
});

await scene('blink', async (page, mark) => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('.blink-card', { state: 'attached' });
  await page.evaluate(() => { const el = document.querySelector('.blink-card'); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 160, behavior: 'instant' }); });
  await page.waitForTimeout(1200);
  mark('ready');
  await page.waitForTimeout(1000);
  await page.mouse.move(W * 0.62, H * 0.5, { steps: 30 });
  await page.waitForTimeout(4500);
});

await scene('lang', async (page, mark) => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('.hero-canvas');
  await page.waitForTimeout(1200);
  mark('ready');
  await glide(page, page.locator('.theme-toggle').first());
  await page.waitForTimeout(1100);
  const pick = async (query) => {
    await glide(page, page.locator('.lang-btn').first());
    await page.waitForTimeout(450);
    await page.locator('input.lang-search').pressSequentially(query, { delay: 85 });
    await page.waitForTimeout(450);
    const first = page.locator('.lang-list button').first();
    const box = await first.boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    await first.click({ force: true, timeout: 5000 });
  };
  await pick('Span');
  mark('es');
  await page.waitForTimeout(2300);
  await pick('Japan');
  mark('ja');
  await page.waitForTimeout(2300);
  await pick('English');
  mark('en');
  await page.waitForTimeout(1800);
  // leave the browser state clean for the next run
  await page.evaluate(() => localStorage.clear());
});

const mf = path.join(out, 'marks.json');
fs.writeFileSync(mf, JSON.stringify({ ...(fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {}), ...marks }, null, 2));
await context.close();
await browser.close();
console.log('done');
