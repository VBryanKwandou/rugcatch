// Extracts every t('...') string from src/ and writes public/i18n/<code>.json.
// English is the source. Files in src/i18n/locales/<code>.json (hand-reviewed) win over
// machine output. Placeholders such as {n} are protected and checked after translation.
// Usage: node scripts/translate.js [code ...]   (no codes = every language, skips existing files)
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES } from '../src/i18n/languages.js';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'i18n');
const REVIEWED = path.join(ROOT, 'src', 'i18n', 'locales');
fs.mkdirSync(OUT, { recursive: true });

function strings() {
  const set = new Set();
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.jsx?$/.test(f)) {
        const s = fs.readFileSync(p, 'utf8');
        for (const m of s.matchAll(/\bt\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) set.add(m[2].replace(/\\(['"`\\])/g, '$1'));
      }
    }
  };
  walk(path.join(ROOT, 'src'));
  return [...set];
}

const protect = (s) => s.replace(/\{(\w+)\}/g, (_, k) => `[[${k}]]`);
const restore = (s) => s.replace(/[​-‍]/g, '').replace(/\[\[\s*(\w+)\s*\]\]/g, (_, k) => `{${k}}`);
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

async function translate(list, tl) {
  const out = [];
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    const body = new URLSearchParams();
    chunk.forEach((q) => body.append('q', protect(q)));
    let got;
    for (let a = 0; a < 4; a++) {
      try {
        const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${encodeURIComponent(tl)}&dt=t`, { method: 'POST', body, signal: AbortSignal.timeout(20000) });
        if (r.ok) {
          got = await r.json();
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 1500 * (a + 1)));
    }
    if (!Array.isArray(got)) throw new Error(`translate failed for ${tl}`);
    got = got.map((x) => (Array.isArray(x) ? x[0] : x));
    out.push(...got.map((x) => restore(String(x))));
  }
  return out;
}

const src = strings();
const want = process.argv.slice(2);
const langs = LANGUAGES.map((l) => (Array.isArray(l) ? l[0] : l.code)).filter((c) => c !== 'en' && (!want.length || want.includes(c)));
let done = 0, failed = [];
for (const code of langs) {
  const file = path.join(OUT, `${code}.json`);
  const reviewedFile = path.join(REVIEWED, `${code}.json`);
  const reviewed = fs.existsSync(reviewedFile) ? JSON.parse(fs.readFileSync(reviewedFile, 'utf8')) : {};
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = src.filter((s) => !reviewed[s] && !old[s]);
  try {
    const tr = todo.length ? await translate(todo, code) : [];
    const dict = {};
    for (const s of src) {
      let v = reviewed[s] || old[s];
      if (!v) {
        v = tr[todo.indexOf(s)];
        if (!v || vars(v) !== vars(s)) v = undefined; // placeholder lost: fall back to English
      }
      if (v) dict[s] = v;
    }
    fs.writeFileSync(file, JSON.stringify(dict));
    done++;
    process.stdout.write(`${code}:${Object.keys(dict).length} `);
  } catch (e) {
    failed.push(code);
  }
}
console.log(`\n${done} languages written, ${src.length} strings each.${failed.length ? ' Failed: ' + failed.join(',') : ''}`);
