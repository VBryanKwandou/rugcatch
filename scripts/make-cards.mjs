// Renders public/og.png (1200x630), public/blink-card.png (1080x1080) and public/token.png (512x512)
// from a real gameplay screenshot plus the logo. Run: node scripts/make-cards.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shot = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'docs/e2e/02-playing.png')).toString('base64');
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, 'public/logo.svg')).toString('base64');

const css = `*{margin:0;box-sizing:border-box}body{font-family:'Bricolage Grotesque','Segoe UI',system-ui,sans-serif;color:#1A1530}
.bg{position:absolute;inset:0;background:url(${shot}) center/cover}
.shade{position:absolute;inset:0;background:linear-gradient(100deg,#F6F0E2 0%,#F6F0E2ee 38%,#F6F0E200 70%)}
.box{position:absolute;display:flex;flex-direction:column;gap:18px}
h1{font-size:68px;line-height:.98;letter-spacing:-2px;font-weight:800}
h1 em{font-style:normal;color:#D9480F}
p{font-size:25px;line-height:1.35;color:#3d3656;max-width:520px}
.brand{display:flex;align-items:center;gap:12px;font-size:34px;font-weight:800}
.brand img{width:54px;height:54px}
.foot{font-size:19px;color:#5b5476;font-family:ui-monospace,Consolas,monospace}`;

const cards = [
  {
    file: 'og.png', w: 1200, h: 630,
    html: `<div class="bg"></div><div class="shade"></div><div class="box" style="left:64px;top:64px;bottom:56px;justify-content:space-between">
      <div class="brand"><img src="${logo}">rugcatch</div>
      <h1>Stop replying<br>for airdrops.<br><em>Catch the thieves.</em></h1>
      <p>Real Solana tokens, live CoinGecko clues, a 60-second round and a reward on devnet.</p>
      <div class="foot">rugcatch.vercel.app</div></div>`,
  },
  {
    file: 'blink-card.png', w: 1080, h: 1080,
    html: `<div class="bg" style="background-position:62% center"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,#F6F0E2 0%,#F6F0E2f0 34%,#F6F0E200 62%)"></div>
      <div class="box" style="left:72px;right:72px;top:72px">
      <div class="brand"><img src="${logo}">rugcatch</div>
      <h1 style="font-size:84px">Is this token<br><em>a thief?</em></h1>
      <p style="max-width:none;font-size:30px">Paste a Solana address. Get a plain answer from live CoinGecko data.</p></div>`,
  },
  {
    file: 'token.png', w: 512, h: 512,
    html: `<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 40%,#FFE9B8,#E8A13A 70%,#9A5A16);display:grid;place-items:center">
      <img src="${logo}" style="width:400px;height:400px;filter:drop-shadow(0 14px 18px #0005)"></div>`,
  },
];

const browser = await chromium.launch({ channel: 'chrome' });
for (const c of cards) {
  const page = await browser.newPage({ viewport: { width: c.w, height: c.h } });
  await page.setContent(`<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&display=swap" rel="stylesheet"><style>${css}</style></head><body>${c.html}</body></html>`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(ROOT, 'public', c.file) });
  await page.close();
  console.log('wrote', c.file);
}
await browser.close();

fs.writeFileSync(path.join(ROOT, 'public/token.json'), JSON.stringify({
  name: 'Rugcatch Catch',
  symbol: 'CATCH',
  description: 'Devnet reward token for Rugcatch, a game where you catch risky Solana tokens using live CoinGecko data. No cash value.',
  image: 'https://rugcatch.vercel.app/token.png',
  external_url: 'https://rugcatch.vercel.app',
}, null, 2));
console.log('wrote token.json');
