// Thin CoinGecko API client used only on the server. The key never reaches the browser.
const BASE = 'https://pro-api.coingecko.com/api/v3';
const NET = 'solana';

const cache = new Map();

async function cg(path, ttlMs = 60_000) {
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.value;
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error('COINGECKO_API_KEY is not set');
  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
    } catch (e) {
      if (attempt >= 2) throw e;
      continue;
    }
    if (res.status !== 429 || attempt >= 2) break;
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`CoinGecko ${res.status} on ${path.split('?')[0]}: ${body.slice(0, 120)}`);
    err.status = res.status;
    throw err;
  }
  const value = await res.json();
  cache.set(path, { value, until: Date.now() + ttlMs });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return value;
}

function poolRows(json) {
  const inc = {};
  for (const t of json.included || []) inc[t.id] = t.attributes;
  return (json.data || []).map((p) => {
    const a = p.attributes;
    const baseId = p.relationships?.base_token?.data?.id || '';
    const base = inc[baseId] || {};
    const tx1h = a.transactions?.h1 || {};
    return {
      pool: a.address,
      poolName: a.name,
      token: baseId.replace(/^solana_/, ''),
      symbol: base.symbol || (a.name || '').split(' / ')[0],
      name: base.name || base.symbol || '',
      image: base.image_url && base.image_url !== 'missing.png' ? base.image_url : null,
      priceUsd: num(a.base_token_price_usd),
      liquidityUsd: num(a.reserve_in_usd),
      volume24h: num(a.volume_usd?.h24),
      change24h: num(a.price_change_percentage?.h24),
      createdAt: a.pool_created_at,
      buys1h: tx1h.buys ?? null,
      sells1h: tx1h.sells ?? null,
    };
  });
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

export async function trendingPools() {
  return poolRows(await cg(`/onchain/networks/${NET}/trending_pools?include=base_token&duration=24h`, 120_000));
}

export async function newPools(page = 1) {
  return poolRows(await cg(`/onchain/networks/${NET}/new_pools?include=base_token&page=${page}`, 90_000));
}

export async function tokenTopPool(address) {
  const rows = poolRows(await cg(`/onchain/networks/${NET}/tokens/${address}/pools?include=base_token&page=1`, 120_000));
  // keep the pool where this token is the base token and liquidity is deepest
  const own = rows.filter((r) => r.token === address);
  const list = own.length ? own : rows;
  list.sort((a, b) => (b.liquidityUsd || 0) - (a.liquidityUsd || 0));
  return list[0] || null;
}

export async function tokenInfo(address) {
  const j = await cg(`/onchain/networks/${NET}/tokens/${address}/info`, 300_000);
  const a = j.data?.attributes || {};
  const d = a.holders?.distribution_percentage || {};
  return {
    token: address,
    name: a.name,
    symbol: a.symbol,
    image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null,
    gtScore: num(a.gt_score),
    mintAuthority: a.mint_authority || 'unknown',
    freezeAuthority: a.freeze_authority || 'unknown',
    isHoneypot: a.is_honeypot || 'unknown',
    top10: num(d.top_10),
    holders: num(a.holders?.count),
    devHolding: num(a.developer_holding_percentage),
    coingeckoId: a.coingecko_coin_id || null,
    website: (a.websites || [])[0] || null,
    twitter: a.twitter_handle || null,
  };
}

/** Standard deviation of 5-minute log returns over the last ~4 hours. */
export async function volatility(pool) {
  try {
    const j = await cg(`/onchain/networks/${NET}/pools/${pool}/ohlcv/minute?aggregate=5&limit=48&currency=usd`, 120_000);
    const list = (j.data?.attributes?.ohlcv_list || []).slice().sort((a, b) => a[0] - b[0]);
    const closes = list.map((r) => Number(r[4])).filter((v) => v > 0);
    if (closes.length < 6) return { vol: null, spark: closes };
    const rets = [];
    for (let i = 1; i < closes.length; i++) rets.push(Math.log(closes[i] / closes[i - 1]));
    const m = rets.reduce((s, v) => s + v, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((s, v) => s + (v - m) ** 2, 0) / rets.length);
    return { vol: sd, spark: closes.slice(-36) };
  } catch {
    return { vol: null, spark: [] };
  }
}

export async function ping() {
  return cg('/ping', 10_000);
}
