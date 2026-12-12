// Local server that runs the /api functions the same way Vercel does.
//   npm run dev    -> Vite with hot reload, API on the same port (http://localhost:5173)
//   npm run serve  -> the production build in dist/ plus the API (http://localhost:4173)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnv(path.join(root, '.env'));

const prod = process.argv.includes('--prod');
// --dist <folder> serves another build, e.g. the recording build made with VITE_PILOT=1
const distArg = process.argv.indexOf('--dist');
const distDir = path.join(root, distArg > 0 ? process.argv[distArg + 1] : 'dist');
const port = Number(process.env.PORT) || (prod ? 4173 : 5173);

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const handlers = new Map();
async function findHandler(pathname) {
  const rel = pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  if (!/^[a-z0-9/_-]+$/i.test(rel) || rel.split('/').some((s) => !s || s.startsWith('_'))) return null;
  const file = path.join(root, 'api', `${rel}.js`);
  if (!fs.existsSync(file)) return null;
  if (!handlers.has(file)) handlers.set(file, (await import(pathToFileURL(file).href)).default);
  return handlers.get(file);
}

async function api(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const fn = await findHandler(pathname);
  if (!fn) {
    res.statusCode = 404;
    res.setHeader('content-type', 'application/json');
    return res.end('{"error":"Not found"}');
  }
  const t0 = Date.now();
  res.on('finish', () => console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - t0}ms`));
  try {
    await fn(req, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('{"error":"Server error"}');
    }
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res) {
  const dist = distDir;
  const { pathname } = new URL(req.url, 'http://localhost');
  let file = path.normalize(path.join(dist, decodeURIComponent(pathname)));
  if (!file.startsWith(dist)) {
    res.statusCode = 403;
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  const ext = path.extname(file);
  res.setHeader('content-type', TYPES[ext] || 'application/octet-stream');
  if (pathname === '/actions.json') res.setHeader('access-control-allow-origin', '*');
  if (pathname.startsWith('/assets/')) res.setHeader('cache-control', 'public, max-age=31536000, immutable');
  const stat = fs.statSync(file);
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    const [a, b] = range.slice(6).split('-');
    const start = a ? Number(a) : 0;
    const end = b ? Math.min(Number(b), stat.size - 1) : stat.size - 1;
    res.statusCode = 206;
    res.setHeader('content-range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('accept-ranges', 'bytes');
    res.setHeader('content-length', end - start + 1);
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.setHeader('content-length', stat.size);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer();

if (prod) {
  server.on('request', (req, res) => (req.url.startsWith('/api/') ? api(req, res) : serveStatic(req, res)));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  server.on('request', (req, res) => (req.url.startsWith('/api/') ? api(req, res) : vite.middlewares(req, res)));
}

server.listen(port, () => console.log(`Rugcatch ${prod ? 'production build' : 'dev server'}: http://localhost:${port}`));
