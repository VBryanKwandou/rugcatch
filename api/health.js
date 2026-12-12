import { ping } from './_lib/coingecko.js';
import { connection, campaignKeypair, rewardMint, rpcUrl } from './_lib/solana.js';
import { json } from './_lib/http.js';

export default async function handler(req, res) {
  const out = { coingecko: false, solana: false, cluster: rpcUrl().includes('devnet') ? 'devnet' : 'custom' };
  try { await ping(); out.coingecko = true; } catch {}
  try {
    const bal = await connection().getBalance(campaignKeypair().publicKey);
    out.solana = true;
    out.campaign = campaignKeypair().publicKey.toBase58();
    out.campaignSol = bal / 1e9;
    out.mint = rewardMint().toBase58();
  } catch {}
  json(res, 200, out, { 'cache-control': 'no-store' });
}
