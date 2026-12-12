export function json(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export function query(req) {
  return Object.fromEntries(new URL(req.url, 'http://x').searchParams);
}

export function fail(res, e) {
  const status = e.status && e.status >= 400 && e.status < 600 ? (e.status === 429 ? 503 : e.status === 404 ? 404 : 502) : 500;
  json(res, status, { error: e.publicMessage || friendly(e) });
}

function friendly(e) {
  const m = String(e.message || e);
  if (m.includes('CoinGecko 404')) return 'CoinGecko has no data for that token on Solana.';
  if (m.includes('CoinGecko')) return 'Market data is busy right now. Try again in a few seconds.';
  if (m.includes('is not set')) return 'The server is missing configuration.';
  return 'Something went wrong on our side.';
}

// Solana Actions spec: these headers must be on every Action response, including OPTIONS.
export const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids',
  'X-Action-Version': '2.4',
  'X-Blockchain-Ids': 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
};
