import { checkToken } from './_lib/round.js';
import { json, fail, query } from './_lib/http.js';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default async function handler(req, res) {
  const { address } = query(req);
  if (!address || !BASE58.test(address.trim())) return json(res, 400, { error: 'Paste a Solana token address (32 to 44 characters).' });
  try {
    const coin = await checkToken(address.trim());
    json(res, 200, coin, { 'cache-control': 's-maxage=120, stale-while-revalidate=300' });
  } catch (e) {
    fail(res, e);
  }
}
