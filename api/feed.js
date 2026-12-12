import { recentCatches } from './_lib/solana.js';
import { json, fail } from './_lib/http.js';

export default async function handler(req, res) {
  if (!process.env.CAMPAIGN_SECRET_KEY) return json(res, 200, { catches: [], configured: false });
  try {
    json(res, 200, { catches: await recentCatches(20), configured: true }, { 'cache-control': 's-maxage=15, stale-while-revalidate=60' });
  } catch (e) {
    fail(res, e);
  }
}
