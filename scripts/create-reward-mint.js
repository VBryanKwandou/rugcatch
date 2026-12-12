// One-time setup for the devnet campaign. It never calls a faucet or requests an airdrop.
//  1. makes a fresh campaign wallet
//  2. moves a little devnet SOL into it from a funder keypair you already hold
//  3. creates the CATCH reward mint (Token-2022 with on-chain metadata, 0 decimals)
//  4. mints the fixed supply to the campaign wallet, then removes the mint authority
//  5. writes CAMPAIGN_SECRET_KEY and REWARD_MINT into .env (secrets are never printed)
//
//   FUNDER_KEYPAIR=C:/path/devnet-keypair.json npm run setup:mint
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, TransactionInstruction, sendAndConfirmTransaction } from '@solana/web3.js';
import {
  TOKEN_2022_PROGRAM_ID,
  ExtensionType,
  AuthorityType,
  LENGTH_SIZE,
  TYPE_SIZE,
  getMintLen,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
} from '@solana/spl-token';
import { createInitializeInstruction, pack } from '@solana/spl-token-metadata';
import bs58 from 'bs58';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
if (/^REWARD_MINT=/m.test(env)) {
  console.log('REWARD_MINT is already set in .env. Nothing to do.');
  process.exit(0);
}

const funderPath = process.env.FUNDER_KEYPAIR;
if (!funderPath || !fs.existsSync(funderPath)) {
  console.error('Set FUNDER_KEYPAIR to a devnet keypair JSON file that already holds devnet SOL.');
  process.exit(1);
}
const rpc = process.env.SOLANA_RPC || (env.match(/^SOLANA_RPC=(.*)$/m) || [])[1] || 'https://api.devnet.solana.com';
if (!rpc.includes('devnet')) {
  console.error('This script only runs against Solana devnet.');
  process.exit(1);
}
const SITE = process.env.SITE_URL || 'https://rugcatch.vercel.app';
const FUND_SOL = Number(process.env.FUND_SOL || 1);
const SUPPLY = 1_000_000n;
const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

const connection = new Connection(rpc, 'confirmed');
const funder = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(funderPath, 'utf8'))));
const funderBal = await connection.getBalance(funder.publicKey);
console.log(`Funder ${funder.publicKey.toBase58()} holds ${(funderBal / LAMPORTS_PER_SOL).toFixed(3)} devnet SOL.`);
if (funderBal < (FUND_SOL + 0.01) * LAMPORTS_PER_SOL) {
  console.error('Not enough devnet SOL in the funder wallet.');
  process.exit(1);
}

const campaign = Keypair.generate();
const mint = Keypair.generate();
const backup = path.join(os.homedir(), '.config', 'solana', 'rugcatch-campaign.json');
fs.mkdirSync(path.dirname(backup), { recursive: true });
fs.writeFileSync(backup, JSON.stringify(Array.from(campaign.secretKey)));

// 1 + 2: fund the campaign wallet
const fundTx = new Transaction().add(
  SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: campaign.publicKey, lamports: Math.round(FUND_SOL * LAMPORTS_PER_SOL) }),
  new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from('rugcatch:setup:fund-campaign') }),
);
const fundSig = await sendAndConfirmTransaction(connection, fundTx, [funder]);
console.log(`Funded campaign ${campaign.publicKey.toBase58()} with ${FUND_SOL} SOL: ${fundSig}`);

// 3: Token-2022 mint with metadata pointer + metadata
const metadata = {
  mint: mint.publicKey,
  name: 'Rugcatch Catch',
  symbol: 'CATCH',
  uri: `${SITE}/token.json`,
  additionalMetadata: [['game', SITE]],
};
const mintLen = getMintLen([ExtensionType.MetadataPointer]);
const metadataLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;
const lamports = await connection.getMinimumBalanceForRentExemption(mintLen + metadataLen);
const mintTx = new Transaction().add(
  SystemProgram.createAccount({ fromPubkey: campaign.publicKey, newAccountPubkey: mint.publicKey, space: mintLen, lamports, programId: TOKEN_2022_PROGRAM_ID }),
  createInitializeMetadataPointerInstruction(mint.publicKey, campaign.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
  createInitializeMintInstruction(mint.publicKey, 0, campaign.publicKey, null, TOKEN_2022_PROGRAM_ID),
  createInitializeInstruction({
    programId: TOKEN_2022_PROGRAM_ID,
    metadata: mint.publicKey,
    updateAuthority: campaign.publicKey,
    mint: mint.publicKey,
    mintAuthority: campaign.publicKey,
    name: metadata.name,
    symbol: metadata.symbol,
    uri: metadata.uri,
  }),
);
const mintSig = await sendAndConfirmTransaction(connection, mintTx, [campaign, mint]);
console.log(`Created CATCH mint ${mint.publicKey.toBase58()}: ${mintSig}`);

// 4: fixed supply, then no one can print more (Rugcatch's own rule for an honest coin)
const ata = getAssociatedTokenAddressSync(mint.publicKey, campaign.publicKey, false, TOKEN_2022_PROGRAM_ID);
const supplyTx = new Transaction().add(
  createAssociatedTokenAccountIdempotentInstruction(campaign.publicKey, ata, campaign.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
  createMintToInstruction(mint.publicKey, ata, campaign.publicKey, SUPPLY, [], TOKEN_2022_PROGRAM_ID),
  createSetAuthorityInstruction(mint.publicKey, campaign.publicKey, AuthorityType.MintTokens, null, [], TOKEN_2022_PROGRAM_ID),
);
const supplySig = await sendAndConfirmTransaction(connection, supplyTx, [campaign]);
console.log(`Minted ${SUPPLY} CATCH to the campaign and removed the mint authority: ${supplySig}`);

// 5: secrets go to .env only
const lines = [`CAMPAIGN_SECRET_KEY=${bs58.encode(campaign.secretKey)}`, `REWARD_MINT=${mint.publicKey.toBase58()}`];
fs.writeFileSync(envFile, env.replace(/\s*$/, '\n') + lines.join('\n') + '\n');
console.log('Wrote CAMPAIGN_SECRET_KEY and REWARD_MINT to .env (backup keypair saved outside the repo).');
console.log(`Campaign: https://explorer.solana.com/address/${campaign.publicKey.toBase58()}?cluster=devnet`);
console.log(`Mint:     https://explorer.solana.com/address/${mint.publicKey.toBase58()}?cluster=devnet`);
