import crypto from 'node:crypto';
import { trendingPools, newPools, tokenInfo, volatility, tokenTopPool } from './coingecko.js';
import { judge } from '../../src/shared/rules.js';

const COINS_PER_ROUND = 8;
let deckCache = null;

function secret() {
  const s = process.env.ROUND_SECRET;
  if (!s || s.length < 16) throw new Error('ROUND_SECRET is not set');
  return s;
}

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function signRound(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verifyRound(token) {
  const [body, mac] = String(token || '').split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * Speed factor from volatility (std dev of 5-minute log returns). Calm tokens stroll,
 * wild ones sprint. 0.5% per 5 minutes or less = slowest, 8% or more = fastest.
 */
export function speedFromVol(vol) {
  if (vol == null || !isFinite(vol)) return 1;
  const x = Math.max(0, Math.min(1, (vol - 0.005) / 0.075));
  return Math.round((0.8 + 0.6 * x) * 100) / 100;
}

const FLAG_WEIGHT = { mint: 3, freeze: 3, honeypot: 3, top10: 2, dev: 2, score: 2, exit: 2, crash: 1.5, thin: 1, unknown: 0.5 };

/** How much evidence a verdict carries; used to show the clearest thieves first. */
export function evidence(verdict) {
  return verdict.flags.reduce((s, f) => s + (FLAG_WEIGHT[f.id] || 1), 0);
}

export function profileToken(row, info) {
  const t = {
    ...info,
    symbol: info.symbol || row.symbol,
    name: info.name || row.name,
    image: info.image || row.image,
    pool: row.pool,
    priceUsd: row.priceUsd,
    liquidityUsd: row.liquidityUsd,
    volume24h: row.volume24h,
    change24h: row.change24h,
    buys1h: row.buys1h,
    sells1h: row.sells1h,
    createdAt: row.createdAt,
  };
  return { ...t, verdict: judge(t) };
}

async function withMotion(p) {
  let m = { vol: null, spark: [] };
  if (p.pool) m = await volatility(p.pool).catch(() => m);
  const { vol, spark } = m;
  return { ...p, vol, spark, speed: speedFromVol(vol) };
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        try {
          out[k] = await fn(items[k]);
        } catch {
          out[k] = null;
        }
      }
    }),
  );
  return out.filter(Boolean);
}

/** Builds the current line-up of 8 live Solana tokens, mixing thieves and honest coins. */
let deckBuilding = null;

/** Returns the cached line-up, building it once even when several requests arrive together. */
export async function buildDeck() {
  if (deckCache && deckCache.until > Date.now()) return deckCache.deck;
  if (!deckBuilding) deckBuilding = makeDeck().finally(() => (deckBuilding = null));
  // serve the previous line-up (up to 15 minutes old) while a fresh one builds
  if (deckCache && deckCache.until > Date.now() - 12 * 60_000) {
    deckBuilding.catch(() => {});
    return deckCache.deck;
  }
  return deckBuilding;
}

async function makeDeck() {
  const [trend, fresh] = await Promise.all([trendingPools(), newPools().catch(() => [])]);
  const seen = new Set();
  const pick = (rows) => rows.filter((r) => r.token && !seen.has(r.token) && seen.add(r.token));
  let profiled = await mapLimit([...pick(trend).slice(0, 10), ...pick(fresh).slice(0, 10)], 10, async (row) => profileToken(row, await tokenInfo(row.token)));
  if (profiled.filter((p) => p.verdict.thief).length < 3) {
    const more = await mapLimit(pick(await newPools(2).catch(() => [])).slice(0, 12), 10, async (row) => profileToken(row, await tokenInfo(row.token)));
    profiled = profiled.concat(more);
  }
  if (profiled.filter((p) => p.verdict.thief).length < 3) {
    const more = await mapLimit(pick(await newPools(3).catch(() => [])).slice(0, 12), 10, async (row) => profileToken(row, await tokenInfo(row.token)));
    profiled = profiled.concat(more);
  }
  // clearest evidence first, and no two thieves with the same symbol in one round
  const symbols = new Set();
  const unique = (p) => !symbols.has(p.symbol) && symbols.add(p.symbol);
  const thieves = profiled.filter((p) => p.verdict.thief).sort((a, b) => evidence(b.verdict) - evidence(a.verdict)).filter(unique);
  const honest = profiled.filter((p) => !p.verdict.thief).sort((a, b) => (b.verdict.level === 'watch') - (a.verdict.level === 'watch') || (b.liquidityUsd || 0) - (a.liquidityUsd || 0)).filter(unique);
  const nThieves = Math.min(thieves.length, Math.max(4, COINS_PER_ROUND - honest.length));
  // two "watch" coins at most: honest coins with one or two warnings teach that warnings alone are not enough
  const watch = honest.filter((p) => p.verdict.level === 'watch').slice(0, 2);
  const clean = honest.filter((p) => p.verdict.level !== 'watch');
  const honestPick = [...watch, ...clean].slice(0, COINS_PER_ROUND - nThieves);
  const lineup = await mapLimit([...thieves.slice(0, nThieves), ...honestPick], 8, withMotion);
  const deck = { builtAt: new Date().toISOString(), coins: lineup };
  deckCache = { deck, until: Date.now() + 3 * 60_000 };
  return deck;
}

export function publicCoin(c) {
  return {
    token: c.token,
    pool: c.pool,
    symbol: c.symbol,
    name: c.name,
    image: c.image,
    priceUsd: c.priceUsd,
    liquidityUsd: c.liquidityUsd,
    change24h: c.change24h,
    holders: c.holders,
    top10: c.top10,
    gtScore: c.gtScore,
    mintAuthority: c.mintAuthority,
    freezeAuthority: c.freezeAuthority,
    thief: c.verdict.thief,
    level: c.verdict.level,
    flags: c.verdict.flags,
    good: c.verdict.good,
    vol: c.vol,
    speed: c.speed,
    spark: c.spark,
  };
}

export async function newRound() {
  const deck = await buildDeck();
  const seed = crypto.randomBytes(4).readUInt32LE(0);
  const id = crypto.randomBytes(6).toString('hex');
  const iat = Date.now();
  const coins = deck.coins.map(publicCoin);
  const token = signRound({
    v: 1,
    id,
    seed,
    iat,
    coins: coins.map((c) => ({ t: c.token, s: c.symbol, thief: c.thief, speed: c.speed })),
  });
  return { id, seed, iat, builtAt: deck.builtAt, coins, token };
}

export async function checkToken(address) {
  const [info, row] = await Promise.all([tokenInfo(address), tokenTopPool(address).catch(() => null)]);
  const base = row || { pool: null, symbol: info.symbol, name: info.name };
  return publicCoin(await withMotion(profileToken(base, info)));
}
