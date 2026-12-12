// Red-flag rules that decide whether a token plays as a thief.
// Input is the raw data the API returns from CoinGecko (token info + its top pool).
// Output is a verdict with plain-language reasons. Shared by the game, the token
// checker, the Blink and the server-side score replay, so every surface agrees.

export const RULES = [
  {
    id: 'mint',
    severe: true,
    test: (t) => t.mintAuthority === 'yes',
    text: () => 'The creator can still print new tokens, which dilutes everyone who holds it.',
  },
  {
    id: 'freeze',
    severe: true,
    test: (t) => t.freezeAuthority === 'yes',
    text: () => 'The creator can freeze wallets, so you may not be able to move or sell.',
  },
  {
    id: 'honeypot',
    severe: true,
    test: (t) => t.isHoneypot === 'yes',
    text: () => 'Flagged as a honeypot: buying works, selling does not.',
  },
  {
    id: 'top10',
    severe: false,
    test: (t) => t.top10 != null && t.top10 > 50,
    text: (t) => `The 10 biggest wallets hold ${fmtPct(t.top10)} of the supply. A few people can crash the price.`,
  },
  {
    id: 'dev',
    severe: false,
    test: (t) => t.devHolding != null && t.devHolding > 5,
    text: (t) => `The creator's wallet still holds ${fmtPct(t.devHolding)} of the supply.`,
  },
  {
    id: 'score',
    severe: false,
    test: (t) => t.gtScore != null && t.gtScore < 30,
    text: (t) => `Its GeckoTerminal trust score is ${Math.round(t.gtScore)} out of 100.`,
  },
  {
    id: 'thin',
    severe: false,
    test: (t) => t.liquidityUsd != null && t.liquidityUsd < 5000,
    text: (t) => `Only ${fmtUsd(t.liquidityUsd)} sits in its main pool. Selling even a little moves the price hard.`,
  },
  {
    id: 'crash',
    severe: false,
    test: (t) => t.change24h != null && t.change24h < -60,
    text: (t) => `The price already fell ${fmtPct(Math.abs(t.change24h))} in the last 24 hours.`,
  },
  {
    id: 'exit',
    severe: false,
    test: (t) => t.buys1h != null && t.sells1h > 20 && t.sells1h > t.buys1h * 2,
    text: (t) => `Sellers are rushing out: ${t.sells1h} sells against ${t.buys1h} buys in the last hour.`,
  },
  {
    id: 'unknown',
    severe: false,
    test: (t) => t.top10 == null && t.gtScore == null,
    text: () => 'There is no holder data or trust score for it yet, so nobody can see who owns it.',
  },
];

export const GOOD_SIGNS = [
  { test: (t) => t.mintAuthority === 'no', text: 'Nobody can print more of it.' },
  { test: (t) => t.freezeAuthority === 'no', text: 'Nobody can freeze your wallet.' },
  { test: (t) => t.top10 != null && t.top10 <= 30, text: (t) => `Supply is spread out: the top 10 wallets hold ${fmtPct(t.top10)}.` },
  { test: (t) => t.liquidityUsd != null && t.liquidityUsd >= 100000, text: (t) => `Deep pool: ${fmtUsd(t.liquidityUsd)} of liquidity.` },
  { test: (t) => t.gtScore != null && t.gtScore >= 60, text: (t) => `GeckoTerminal trust score of ${Math.round(t.gtScore)}.` },
];

/** @returns {{thief:boolean, level:'thief'|'watch'|'honest', flags:{id:string,severe:boolean,text:string}[], good:string[]}} */
export function judge(t) {
  const flags = RULES.filter((r) => safe(() => r.test(t))).map((r) => ({ id: r.id, severe: r.severe, text: r.text(t) }));
  const good = GOOD_SIGNS.filter((g) => safe(() => g.test(t))).map((g) => (typeof g.text === 'function' ? g.text(t) : g.text));
  const severe = flags.some((f) => f.severe);
  const thief = severe || flags.length >= 2;
  const level = thief ? 'thief' : flags.length === 1 ? 'watch' : 'honest';
  return { thief, level, flags, good };
}

function safe(fn) {
  try {
    return !!fn();
  } catch {
    return false;
  }
}

export function fmtPct(n) {
  const v = Number(n);
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)}%`;
}

export function fmtUsd(n) {
  const v = Number(n);
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(v < 1 ? 4 : 0)}`;
}

export function fmtPrice(n) {
  const v = Number(n);
  if (!isFinite(v) || v === 0) return '$0';
  if (v >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const digits = Math.min(10, Math.max(2, -Math.floor(Math.log10(v)) + 2));
  return `$${v.toFixed(digits)}`;
}
