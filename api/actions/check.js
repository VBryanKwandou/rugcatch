// Solana Action (Blink): check any token from inside X. GET describes the card,
// POST returns a sponsored memo transaction plus the verdict as the message.
import { checkToken } from '../_lib/round.js';
import { parseWallet, buildMemoTx } from '../_lib/solana.js';
import { json, body, query, ACTION_HEADERS } from '../_lib/http.js';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function origin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 200, {}, ACTION_HEADERS);
  const o = origin(req);
  if (req.method === 'GET') {
    return json(
      res,
      200,
      {
        type: 'action',
        icon: `${o}/blink-card.png`,
        title: 'Rugcatch: is this token a thief?',
        description: 'Paste a Solana token address. Rugcatch reads its live CoinGecko safety data and tells you in plain words whether it plays as a thief. Then go catch the thieves at rugcatch.vercel.app/play.',
        label: 'Check token',
        links: {
          actions: [
            {
              type: 'transaction',
              label: 'Check token',
              href: `${o}/api/actions/check?address={address}`,
              parameters: [{ name: 'address', label: 'Solana token address', required: true }],
            },
          ],
        },
      },
      ACTION_HEADERS,
    );
  }
  if (req.method !== 'POST') return json(res, 405, { message: 'Use GET or POST.' }, ACTION_HEADERS);
  try {
    const { address } = query(req);
    const b = await body(req);
    const owner = parseWallet(b.account);
    if (!owner) return json(res, 400, { message: 'Connect a Solana wallet.' }, ACTION_HEADERS);
    if (!address || !BASE58.test(address)) return json(res, 400, { message: 'That is not a Solana token address.' }, ACTION_HEADERS);
    const c = await checkToken(address);
    const head = c.thief ? `${c.symbol} plays as a THIEF (${(c.flags || []).some((f) => f.severe) ? 'Serious' : 'Warning'}). It does not prove the team is dishonest.` : c.level === 'watch' ? `${c.symbol} is honest, with one thing to watch.` : `${c.symbol} plays as an honest coin.`;
    const why = (c.thief || c.level === 'watch' ? c.flags.map((f) => f.text) : c.good).slice(0, 3).join(' ');
    const tx = await buildMemoTx({ owner, memo: `rugcatch:check:${address}:${c.thief ? 'thief' : c.level}` });
    json(res, 200, { type: 'transaction', transaction: tx, message: `${head} ${why} Data: CoinGecko.` }, ACTION_HEADERS);
  } catch (e) {
    json(res, 502, { message: 'Market data is busy. Try again in a few seconds.' }, ACTION_HEADERS);
  }
}
