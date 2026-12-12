// Node side of the test wallet: holds a throwaway devnet keypair and signs for the page.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Keypair, VersionedTransaction } from '@solana/web3.js';
import { ed25519 } from '@noble/curves/ed25519';

const here = path.dirname(fileURLToPath(import.meta.url));
export const WALLET_SCRIPT = fs.readFileSync(path.join(here, 'test-wallet.js'), 'utf8');

/** Gives a Playwright context a fresh wallet. The keypair holds no SOL; the campaign pays fees. */
export async function attachTestWallet(context, keypair = Keypair.generate()) {
  await context.exposeFunction('__rcWalletInfo', () => ({ address: keypair.publicKey.toBase58(), publicKey: Array.from(keypair.publicKey.toBytes()) }));
  await context.exposeFunction('__rcWalletSignTx', (bytes) => {
    const tx = VersionedTransaction.deserialize(Uint8Array.from(bytes));
    tx.sign([keypair]);
    return Array.from(tx.serialize());
  });
  await context.exposeFunction('__rcWalletSignMsg', (bytes) => Array.from(ed25519.sign(Uint8Array.from(bytes), keypair.secretKey.slice(0, 32))));
  await context.addInitScript(WALLET_SCRIPT);
  return keypair;
}
