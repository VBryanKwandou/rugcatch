import { verifyRound } from './_lib/round.js';
import { replay, qualifies, ROUND_TICKS, TICK_RATE, INPUT_DASH } from '../src/shared/sim.js';
import { parseWallet, rewardBalance, buildRewardTx, recentCatches } from './_lib/solana.js';
import { json, body, fail } from './_lib/http.js';

const MAX_AGE_MS = 15 * 60_000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Use POST.' });
  try {
    const b = await body(req);
    const round = verifyRound(b.token);
    if (!round) return json(res, 400, { error: 'This round was not issued by Rugcatch.' });
    const owner = parseWallet(b.wallet);
    if (!owner) return json(res, 400, { error: 'Connect a valid Solana wallet first.' });
    const inputs = Array.isArray(b.inputs) ? b.inputs : [];
    if (inputs.length > 4000 || !inputs.every((x) => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]) && ((x[1] >= -1 && x[1] <= 15) || x[1] === INPUT_DASH) && x[0] >= 0 && x[0] <= ROUND_TICKS)) {
      return json(res, 400, { error: 'The recorded moves are not valid.' });
    }
    const age = Date.now() - round.iat;
    if (age > MAX_AGE_MS) return json(res, 410, { error: 'This round expired. Play a new one to claim.' });

    // Replay the whole round on the server from the recorded moves.
    const result = replay({ seed: round.seed, coins: round.coins.map((c) => ({ thief: c.thief, speed: c.speed })) }, inputs);
    const playedMs = (result.ticks / TICK_RATE) * 1000;
    if (age + 2000 < playedMs) return json(res, 400, { error: 'That round finished faster than real time.' });
    if (!qualifies(result)) {
      return json(res, 403, { error: 'Catch at least 3 thieves with no more than 1 wrong catch to earn the reward.', result });
    }
    // One reward per wallet and one per round, checked against the chain itself:
    // the wallet's CATCH balance and the memos of earlier campaign payouts.
    const [balance, history] = await Promise.all([rewardBalance(owner), recentCatches(100)]);
    if (balance > 0 || history.some((h) => h.wallet === owner.toBase58())) {
      return json(res, 409, { error: 'This wallet already claimed its reward for this campaign.', result });
    }
    if (history.some((h) => h.round === round.id)) {
      return json(res, 409, { error: 'This round was already claimed. Play a new one.', result });
    }
    const amount = result.caught * 10;
    const memo = `rugcatch:claim:${round.id}:${result.caught}/${result.thieves}:${owner.toBase58()}`;
    const built = await buildRewardTx({ owner, amount, memo });
    json(res, 200, { ...built, amount, result }, { 'cache-control': 'no-store' });
  } catch (e) {
    fail(res, e);
  }
}
