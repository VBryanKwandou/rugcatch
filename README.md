# Rugcatch

**A devnet practice reward you earn by catching the tokens with red flags, not by replying to posts.**

Rugcatch is a 60-second browser game set in an isometric harbour night market. Every coin walking around is a real Solana token pulled from CoinGecko's trending and new pools. The ones with red flags in their CoinGecko data (mint authority still on, freeze authority, honeypot signs, top-10 wallets holding most of the supply, and so on) play as thieves. Catch at least 3 thieves with at most 1 wrong catch, and the server replays your round and pays a CATCH reward on Solana devnet.

Demo video (1 min 16 s): https://x.com/nayrbryanGaming/status/2132010068610809877

Live: https://rugcatch.vercel.app · Repo: https://github.com/VBryanKwandou/rugcatch · Track: Consumer

## Why

- 76,469 of 100,063 new Solana tokens launched on Orca, Raydium and Meteora in the first half of 2025 were flagged as rug pulls in a research study ([arXiv 2603.24625](https://arxiv.org/abs/2603.24625)). That number is about the whole market. A thief in this game is a token with red flags, not a proven rug pull.
- In nine large airdrops, up to 66% of dropped tokens were sold soon after landing ([arXiv 2312.02752](https://arxiv.org/abs/2312.02752)).
- Short games that make people practise spotting risk work better than reading about it (Anti-Phishing Phil, SOUPS 2007; Bad News, 2019).

Reply-to-earn campaigns reward whoever runs the most accounts. Rugcatch rewards people who can tell a risky token from a clean one, and a full round costs a bot far more than a reply.

## How CoinGecko API is used

All calls run on the server (`api/_lib/coingecko.js`); the key never reaches the browser.

| Endpoint | What it drives |
| --- | --- |
| `/onchain/networks/solana/trending_pools` | Half of each round's line-up |
| `/onchain/networks/solana/new_pools` | The other half; fresh launches carry most of the risk |
| `/onchain/networks/solana/tokens/{address}/info` | Mint/freeze authority, holder concentration, GT score: the clues each coin wears |
| `/onchain/networks/solana/tokens/{address}/pools` | Liquidity and price for the token check page and the Blink |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | 5-minute volatility sets how fast each coin runs, plus the sparkline on its card |

The rules that turn this data into a verdict live in `src/shared/rules.js` and are the same in the game, the token check page and the Blink.

### Thief versus warning

**Serious** flags are mint authority still on, freeze authority still on, or a honeypot. One Serious flag is enough to play as a thief. **Warning** flags are a thin pool (under $5,000), a price drop of more than 60% in 24 hours, sellers outnumbering buyers, a low GeckoTerminal score, or a few wallets holding most of the supply. Two warnings never make a thief: a thin pool and a low GeckoTerminal score usually move together. A coin needs three measured warnings to play as a thief, labelled THIEF · Warning. We use warnings at all because Serious flags are rare on live Solana pools: on 13 December, 0 of 80 trending and new-pool tokens still had mint or freeze authority, and we keep the line-up live instead of switching to a static list. Missing data (no holders, no top-10 share, no GT score) is shown with a question mark as "holder data not in this response" and never changes a coin's role. Every THIEF badge carries the line "It does not prove the team is dishonest.", and the result screen always shows: "Warning is missing or thin data. It is not a verdict that the team stole funds." 

## How Solana is used

- **CATCH reward token**: Token-2022 mint `8RsbSntrsLL9osKeC8j47RBs5B1bSgL3xnEs1xDtkGaX` on devnet, fixed supply of 1,000,000, mint authority revoked. Claims transfer pre-minted CATCH from the campaign treasury rather than minting new tokens.
- **Server-replayed claims** (`api/claim.js`): the round is signed (HMAC) when issued; on claim the server replays every recorded move with the same deterministic simulation (`src/shared/sim.js`), checks the round was not faster than real time, then builds a transfer from the campaign wallet. The player co-signs; the campaign wallet pays the fee.
- **One claim per wallet, no database**: the server checks the wallet's CATCH balance and the memos on recent campaign transactions (`rugcatch:claim:<round>:<caught>/<thieves>:<wallet>`). The "Recent catches" feed on the landing page is built from the same memos.
- **Blink / Solana Action** (`api/actions/check.js`, `public/actions.json`): paste a token address in a Blink, sign a free memo, get a plain-language verdict inside the post.
- **Wallets**: Wallet Standard plus Phantom, Solflare, Coinbase, Trust and Ledger adapters.

## Proof

End-to-end run (`npm run e2e`) on a production build with a test wallet: play a round, connect, claim, check a token, switch theme and language, sign a Blink.

| | |
| --- | --- |
| ![gameplay](docs/e2e/02-playing.png) | ![briefing](docs/e2e/01-briefing.png) |
| ![claimed](docs/e2e/05-claimed.png) | ![token check](docs/e2e/06-token-check.png) |

More screenshots from that run: [Result](docs/e2e/03-result.png) · [Wallet modal](docs/e2e/04-wallet-modal.png) · [Light mode](docs/e2e/07-light-mode.png)

Devnet transactions from that run:
- Reward claim: [5y6H9U…D7bXA](https://explorer.solana.com/tx/5y6H9UrNxhM9Ji71i4c48JvrtiHKFiZEzzxmrJpCk2RoRmsLHMz4o6gAr7zxbqC3kTtqYFzxuBvHC8pDXvdD7bXA?cluster=devnet)
- Blink check: [HbrtJr…5JQH1](https://explorer.solana.com/tx/HbrtJrXJJpyvFvJyFF6k1Xau1VZMTnuyWUCiVyCRVUsRYKP31hmMj56LGL1XSyQboPEGPqWSU5s8Swhu5B5JQH1?cluster=devnet)

## Features

- Isometric canvas game with keyboard and touch controls, sound, pause, and a result screen that turns every card over to show what each coin was hiding.
- Token check page and Blink that use the same rules as the game.
- Light and dark themes.
- 197 languages in the picker. English is the source, Indonesian is checked by hand, the rest are machine translated and labelled as such.
- Animated wallet connect modal with real wallet logos.

## Run it

```bash
npm install
cp .env.example .env        # add COINGECKO_API_KEY and ROUND_SECRET
npm run setup:mint          # optional: creates the campaign wallet + CATCH mint (needs FUNDER_KEYPAIR with devnet SOL)
npm run dev                 # Vite + API on http://localhost:5173
npm test                    # unit tests: rules, replay determinism, round signing, translations
npm run build && npm run serve
npm run e2e -- http://127.0.0.1:5173
```

`npm run i18n` regenerates `public/i18n/*.json` from every `t('...')` string in `src/`.

## Stack

Vite 5, React 18, Canvas 2D, Solana web3.js, spl-token (Token-2022), wallet-adapter, Node functions on Vercel, Playwright for the end-to-end run.

## Limits

Rewards are devnet tokens with no cash value. A red flag is a reason to look closer, not proof that a team is dishonest. Data is cached for up to 3 minutes.

Data powered by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com).

## Built during the hackathon

Rugcatch was built from 1 December 2026 onwards for the Long Tail hackathon Consumer Apps track on Solana. All code, artwork, rules, and tests live in this repository.
