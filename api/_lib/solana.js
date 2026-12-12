import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import {
  TOKEN_2022_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} from '@solana/spl-token';
import bs58 from 'bs58';

export const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const REWARD_DECIMALS = 0;
// CATCH is a Token-2022 mint with on-chain metadata, a fixed supply and no freeze authority.
export const REWARD_PROGRAM = TOKEN_2022_PROGRAM_ID;

export function rpcUrl() {
  return process.env.SOLANA_RPC || 'https://api.devnet.solana.com';
}

let conn;
export function connection() {
  conn ||= new Connection(rpcUrl(), 'confirmed');
  return conn;
}

let kp;
export function campaignKeypair() {
  if (kp) return kp;
  const raw = process.env.CAMPAIGN_SECRET_KEY;
  if (!raw) throw new Error('CAMPAIGN_SECRET_KEY is not set');
  const bytes = raw.trim().startsWith('[') ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw.trim());
  kp = Keypair.fromSecretKey(bytes);
  return kp;
}

export function rewardMint() {
  const m = process.env.REWARD_MINT;
  if (!m) throw new Error('REWARD_MINT is not set');
  return new PublicKey(m);
}

export function parseWallet(v) {
  try {
    const pk = new PublicKey(String(v));
    if (!PublicKey.isOnCurve(pk.toBytes())) return null;
    return pk;
  } catch {
    return null;
  }
}

export function memoIx(text, signer) {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM,
    keys: signer ? [{ pubkey: signer, isSigner: true, isWritable: false }] : [],
    data: Buffer.from(text, 'utf8'),
  });
}

/** Returns the wallet's balance of the reward token (0 if it has no token account yet). */
export async function rewardBalance(owner) {
  const ata = getAssociatedTokenAddressSync(rewardMint(), owner, false, REWARD_PROGRAM);
  try {
    const bal = await connection().getTokenAccountBalance(ata);
    return Number(bal.value.amount);
  } catch {
    return 0;
  }
}

/**
 * Builds the reward transaction. The campaign wallet pays the fee and sends the tokens;
 * the player must co-sign the memo, which proves they own the wallet.
 */
export async function buildRewardTx({ owner, amount, memo }) {
  const payer = campaignKeypair();
  const mint = rewardMint();
  const fromAta = getAssociatedTokenAddressSync(mint, payer.publicKey, false, REWARD_PROGRAM);
  const toAta = getAssociatedTokenAddressSync(mint, owner, false, REWARD_PROGRAM);
  const tx = new Transaction();
  tx.add(createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, toAta, owner, mint, REWARD_PROGRAM));
  tx.add(createTransferCheckedInstruction(fromAta, mint, toAta, payer.publicKey, BigInt(amount), REWARD_DECIMALS, [], REWARD_PROGRAM));
  tx.add(memoIx(memo, owner));
  const { blockhash, lastValidBlockHeight } = await connection().getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer.publicKey;
  tx.partialSign(payer);
  return {
    tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64'),
    lastValidBlockHeight,
    blockhash,
  };
}

/** A sponsored memo-only transaction, used by the Blink so a judge with an empty wallet can still sign. */
export async function buildMemoTx({ owner, memo }) {
  const payer = campaignKeypair();
  const tx = new Transaction();
  tx.add(memoIx(memo, owner));
  const { blockhash } = await connection().getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer.publicKey;
  tx.partialSign(payer);
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
}

/** Reads recent rewarded catches straight from the chain: the memo of each campaign transaction. */
export async function recentCatches(limit = 25) {
  const payer = campaignKeypair().publicKey;
  const sigs = await connection().getSignaturesForAddress(payer, { limit: 100 });
  const out = [];
  for (const s of sigs) {
    if (s.err || !s.memo) continue;
    const m = s.memo.match(/rugcatch:claim:([0-9a-f]+):(\d+)\/(\d+):([A-Za-z0-9]+)/);
    if (!m) continue;
    out.push({
      signature: s.signature,
      time: s.blockTime ? s.blockTime * 1000 : null,
      round: m[1],
      caught: Number(m[2]),
      thieves: Number(m[3]),
      wallet: m[4],
    });
    if (out.length >= limit) break;
  }
  return out;
}
