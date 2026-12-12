// End-to-end run against a live local server and Solana devnet:
// plays a full round, connects a wallet, claims the reward, checks a token, switches theme
// and language, and runs the Blink. Writes screenshots and a JSON report.
//
//   VITE_PILOT=1 npm run dev        (in another terminal)
//   npm run e2e [-- http://localhost:5173]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { Connection, VersionedTransaction } from '@solana/web3.js';
import { attachTestWallet } from './wallet-bridge.mjs';

const base = process.argv[2] || 'http://localhost:5173';
const out = process.argv[3] || 'docs/e2e';
fs.mkdirSync(out, { recursive: true });
const rpc = new Connection('https://api.devnet.solana.com', 'confirmed');
const report = { base, startedAt: new Date().toISOString(), steps: [], errors: [] };
const step = (name, data = {}) => {
  report.steps.push({ name, at: new Date().toISOString(), ...data });
  console.log(`ok  ${name}${Object.keys(data).length ? ' ' + JSON.stringify(data) : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const wallet = await attachTestWallet(context);
const page = await context.newPage();
page.on('pageerror', (e) => report.errors.push(`pageerror ${page.url()}: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && report.errors.push(`console ${page.url()}: ${m.text()}`));
page.on('request', (r) => r.url().includes('/api/claim') && console.log('  -> claim request sent', r.postData()?.length, 'bytes'));
page.on('requestfinished', (r) => r.url().includes('/api/claim') && console.log('  <- claim request finished'));
page.on('requestfailed', (r) => r.url().includes('/api/') && console.log('  !! request failed', r.url(), r.failure()?.errorText));
const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

try {
  // 1. play a full round with the built-in chase AI at the controls
  await page.goto(`${base}/play?pilot`, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Start the 60-second round' }).waitFor({ timeout: 60000 });
  await shot('01-briefing');
  step('round loaded with live CoinGecko line-up', { coins: await page.locator('.brief-coin').count() });
  await page.getByRole('button', { name: 'Start the 60-second round' }).click();
  await page.waitForSelector('.hud', { timeout: 10000 });
  await page.waitForTimeout(6000);
  await shot('02-playing');
  await page.waitForSelector('.panel.result', { timeout: 90000 });
  await page.waitForTimeout(1200);
  const heading = await page.locator('.result-head h2').innerText();
  await shot('03-result');
  step('round finished', { heading });

  // 2. claim with a wallet (fresh devnet keypair, no SOL; the campaign pays the fee)
  const claimBtn = page.getByRole('button', { name: /Connect wallet to claim|Claim reward/ });
  if (await claimBtn.count()) {
    await claimBtn.click();
    await page.waitForSelector('.wm', { timeout: 5000 });
    await page.waitForTimeout(700);
    await shot('04-wallet-modal');
    await page.getByRole('button', { name: /Devnet Test Wallet/ }).click();
    await page.waitForSelector('.wm', { state: 'detached', timeout: 15000 });
    step('wallet connected', { wallet: wallet.publicKey.toBase58() });
    await page.getByRole('button', { name: 'Claim reward' }).click();
    const done = page.locator('.claim-done');
    const err = page.locator('.claim-box .err');
    await Promise.race([done.waitFor({ timeout: 90000 }), err.waitFor({ timeout: 90000 })]);
    if (await err.count()) throw new Error(`claim failed: ${await err.innerText()}`);
    const href = await page.locator('.claim-done a').getAttribute('href');
    const sig = href.match(/tx\/([A-Za-z0-9]+)/)[1];
    await shot('05-claimed');
    const tx = await rpc.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' });
    const memo = (tx?.meta?.logMessages || []).find((l) => l.includes('rugcatch:claim'));
    const post = (tx?.meta?.postTokenBalances || []).find((b) => b.owner === wallet.publicKey.toBase58());
    if (!memo || !post) throw new Error('claim transaction is missing the memo or the token transfer');
    step('reward claimed on devnet', { signature: sig, amount: post.uiTokenAmount.uiAmount, memo: memo.replace(/^.*Memo \(len \d+\): /, '') });
    report.claim = { signature: sig, wallet: wallet.publicKey.toBase58(), amount: post.uiTokenAmount.uiAmount };
  } else {
    step('round did not qualify, claim skipped');
  }

  // 3. token check page with a coin from the live line-up
  await page.goto(`${base}/check`, { waitUntil: 'load' });
  await page.locator('.suggest button').first().waitFor({ timeout: 45000 });
  await page.locator('.suggest button').first().click();
  await page.locator('.check-out').waitFor({ timeout: 45000 });
  await page.waitForTimeout(1200);
  await shot('06-token-check');
  step('token check returned a verdict');

  // 4. light mode + Bahasa Indonesia
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.locator('.theme-toggle').first().click();
  await page.waitForTimeout(600);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  await shot('07-light-mode');
  step('theme switched', { theme });
  await page.locator('.lang-btn').first().click();
  await page.locator('input.lang-search').fill('Indonesia');
  await page.locator('.lang-list button').first().click();
  await page.waitForTimeout(1500);
  const h1 = await page.locator('h1').first().innerText();
  await shot('08-bahasa-indonesia');
  step('language switched', { h1 });

  // 5. Blink: the same Action a wallet or X would call
  const get = await (await fetch(`${base}/api/actions/check`)).json();
  if (get.type !== 'action' || !get.links?.actions?.length) throw new Error('Blink GET is not a valid action');
  const round = await (await fetch(`${base}/api/round`)).json();
  const target = round.coins.find((c) => c.thief) || round.coins[0];
  const post = await (await fetch(`${base}/api/actions/check?address=${target.token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: wallet.publicKey.toBase58() }) })).json();
  if (!post.transaction) throw new Error(`Blink POST failed: ${JSON.stringify(post)}`);
  const btx = VersionedTransaction.deserialize(Buffer.from(post.transaction, 'base64'));
  btx.sign([wallet]);
  const bsig = await rpc.sendRawTransaction(btx.serialize());
  await rpc.confirmTransaction(bsig, 'confirmed');
  step('Blink signed and landed on devnet', { token: target.symbol, message: post.message, signature: bsig });
  report.blink = { signature: bsig, message: post.message, token: target.token };
} catch (e) {
  report.failed = e.message;
  console.error('FAIL', e.message);
  await shot('99-failure').catch(() => {});
} finally {
  report.finishedAt = new Date().toISOString();
  report.errors = [...new Set(report.errors)];
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  console.log(report.failed ? 'E2E FAILED' : `E2E PASSED (${report.steps.length} steps, ${report.errors.length} console errors)`);
  process.exit(report.failed ? 1 : 0);
}
