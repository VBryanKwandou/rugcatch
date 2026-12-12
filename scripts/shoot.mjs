// Screenshots of every page for review and for the README.
//   node scripts/shoot.mjs [baseUrl] [outDir] [--quick]
// Long pages are captured in viewport-sized slices while scrolling, so scroll-triggered
// animations have played before each capture.
import { chromium } from 'playwright';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const base = args[0] || 'http://localhost:4173';
const out = args[1] || 'docs/screenshots';
const quick = process.argv.includes('--quick');
const pages = [['landing', '/'], ['play', '/play'], ['check', '/check'], ['projects', '/projects']];
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const sizes = quick ? [[1440, 900, 'desktop']] : [[1440, 900, 'desktop'], [390, 844, 'mobile']];
const themes = quick ? ['dark'] : ['dark', 'light'];
for (const [vw, vh, tag] of sizes) {
  for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: tag === 'mobile' ? 2 : 1 });
    await ctx.addInitScript((t) => localStorage.setItem('rc-theme', t), theme);
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(`${tag}/${theme} ${page.url()}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${tag}/${theme} ${page.url()}: ${e.message}`));
    for (const [name, path] of pages) {
      await page.goto(base + path, { waitUntil: 'load' });
      await page.waitForTimeout(name === 'play' ? 6000 : 6000);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      const slices = name === 'landing' ? Math.ceil(height / vh) : 1;
      for (let i = 0; i < slices; i++) {
        await page.evaluate((y) => window.scrollTo(0, y), i * vh);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${out}/${name}-${tag}-${theme}${slices > 1 ? `-${String(i + 1).padStart(2, '0')}` : ''}.png`, timeout: 60000 });
      }
    }
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? [...new Set(errors)].join('\n') : 'no console errors');
