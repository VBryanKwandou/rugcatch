import { newRound } from './_lib/round.js';
import { json, fail } from './_lib/http.js';

export default async function handler(req, res) {
  try {
    const round = await newRound();
    json(res, 200, round, { 'cache-control': 'no-store' });
  } catch (e) {
    console.error("[round]", e && (e.stack || e));
    fail(res, e);
  }
}
