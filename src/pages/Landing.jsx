import { useEffect, useRef, useState } from 'react';
import { Link } from '../router.jsx';
import { api } from '../api.js';
import { Game } from '../game/engine.js';
import { useThemeValue } from '../theme.js';
import { useI18n } from '../i18n/index.jsx';
import { FlagIcon, FLAG_INFO, SEVERE, Reveal, CountUp, Tilt, TokenLogo, Sparkline, Verdict, CoinCard } from '../ui/bits.jsx';
import { CgAttribution } from '../ui/CgAttribution.jsx';
import { fmtPrice } from '../shared/rules.js';

function useRound() {
  const [round, setRound] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.round().then(setRound).catch((e) => setError(e.message));
  }, []);
  return { round, error };
}

function HeroDemo({ round }) {
  const ref = useRef(null);
  const theme = useThemeValue();
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const game = useRef(null);
  // the town is alive straight away; the live line-up joins as soon as CoinGecko answers
  useEffect(() => {
    if (!ref.current) return;
    const g = new Game(ref.current, { seed: 7, coins: [] }, {
      autopilot: true, theme: theme === 'dark' ? 'night' : 'dusk', zoom: 1.35, overview: true, fireworks: true,
      t: (s, v) => tRef.current(s, v),
    });
    game.current = g;
    g.start();
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? g.start() : g.stop()));
    io.observe(ref.current);
    return () => {
      io.disconnect();
      g.destroy();
    };
  }, []);
  useEffect(() => {
    if (round && game.current) game.current.setRound({ ...round, seed: round.seed ^ 0x9e3779b9 });
  }, [round]);
  useEffect(() => {
    game.current?.setTheme(theme === 'dark' ? 'night' : 'dusk');
  }, [theme]);
  return <canvas ref={ref} className="hero-canvas" aria-label={t('Animated demo of the game: a guard chases masked coins through a night market')} />;
}

function Ticker({ coins }) {
  const { t } = useI18n();
  const row = [...coins, ...coins];
  return (
    <div className="ticker" aria-label={t("Today's line-up")}>
      <div className="ticker-track">
        {row.map((c, i) => (
          <span className="ticker-item" key={i}>
            <TokenLogo coin={c} size={22} />
            <b>{c.symbol}</b>
            <span className="mono">{c.priceUsd != null ? fmtPrice(c.priceUsd) : ''}</span>
            <span className={`tick-v ${c.thief ? 'thief' : 'honest'}`}>{c.thief ? t('thief') : t('honest')}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function FlipCard({ coin, index }) {
  const { t } = useI18n();
  const [flipped, setFlipped] = useState(false);
  return (
    <button className={`flip ${flipped ? 'flipped' : ''}`} style={{ '--i': index }} onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} aria-label={`${coin.symbol}: ${t('show verdict')}`}>
      <span className="flip-inner">
        <span className="flip-front">
          <TokenLogo coin={coin} size={52} />
          <strong>{coin.symbol}</strong>
          <span className="mono">{coin.priceUsd != null ? fmtPrice(coin.priceUsd) : '–'}</span>
          <Sparkline data={coin.spark} width={130} height={36} />
          <span className="flip-clues">
            {coin.flags.length ? coin.flags.map((f) => <FlagIcon key={f.id} id={f.id} size={18} />) : <span className="ok-tag">OK</span>}
          </span>
          <span className="flip-hint">{t('Thief or honest? Tap to check.')}</span>
        </span>
        <span className="flip-back">
          <Verdict coin={coin} />
          <span className="flip-reasons">
            {(coin.flags.length ? coin.flags.map((f) => f.text) : coin.good).slice(0, 3).map((x) => (
              <span key={x}>{t(x)}</span>
            ))}
          </span>
        </span>
      </span>
    </button>
  );
}

function Feed() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.feed().then((d) => setRows(d.catches)).catch(() => setRows([]));
  }, []);
  if (rows === null) return <div className="feed-skel" aria-busy="true" />;
  if (!rows.length) return <p className="feed-empty">{t('No rewarded catches on chain yet. Play a round and yours shows up here.')}</p>;
  return (
    <ul className="feed">
      {rows.slice(0, 8).map((r, i) => (
        <li key={r.signature} style={{ '--i': i }}>
          <span className="mono">{r.wallet.slice(0, 4)}…{r.wallet.slice(-4)}</span>
          <span>{t('caught {a} of {b} thieves', { a: r.caught, b: r.thieves })}</span>
          <span className="feed-time">{r.time ? ago(r.time, t) : ''}</span>
          <a href={`https://explorer.solana.com/tx/${r.signature}?cluster=devnet`} target="_blank" rel="noreferrer">{t('Transaction')}</a>
        </li>
      ))}
    </ul>
  );
}

function ago(ms, t) {
  const s = Math.max(1, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return t('{n}s ago', { n: s });
  if (s < 3600) return t('{n}m ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('{n}h ago', { n: Math.round(s / 3600) });
  return t('{n}d ago', { n: Math.round(s / 86400) });
}

const FAQ = [
  ['Is the reward real money?', 'No. During this pilot the reward is a Solana devnet token with no cash value. A project running a real campaign would fund its own pool on mainnet.'],
  ['Where does the data come from?', 'From the CoinGecko API: trending and newly created Solana pools, each token\'s safety record (mint and freeze authority, holder spread, developer holdings, honeypot check, GeckoTerminal trust score), price history and liquidity.'],
  ['Why is a thief a thief?', 'A coin runs as a thief when it has one Serious flag (the creator can mint or freeze, or it cannot be sold) or three measured warning signs. One or two warnings never make a thief, and missing data never counts. It does not prove the team is dishonest.'],
  ['Does a thief mean the token is a rug pull?', 'No. It means the token shows signs that often come before a rug pull. Plenty of flagged tokens survive, and plenty of clean-looking ones still fail. Use it as a reason to look closer.'],
  ['Can a bot farm the reward?', 'It is far harder than replying to a post. The server replays your full round from the recorded moves and checks it took real time. Each wallet can claim once per campaign.'],
  ['Do I need SOL to play?', 'No. Playing is free. When you claim, your wallet only signs; the campaign wallet pays the network fee.'],
];

export default function Landing() {
  const { t } = useI18n();
  const { round, error } = useRound();
  const coins = round?.coins || [];
  const thieves = coins.filter((c) => c.thief).length;
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-copy">
          <p className="kicker">{t('Solana · live CoinGecko data · devnet rewards')}</p>
          <h1 className="hero-title">
            <span className="line"><span>{t('Practise before you buy.')}</span></span>
            <span className="line accent"><span>{t('Catch the thieves.')}</span></span>
          </h1>
          <p className="hero-sub">
            {t('Every coin in this night market is a real Solana token. The ones with red flags in their CoinGecko data run as thieves. Catch them in 60 seconds, learn what gave them away, and claim a devnet practice reward that a reply bot cannot farm.')}
          </p>
          <div className="hero-cta">
            <Link to="/play" className="btn btn-primary btn-lg magnetic">
              <span>{t('Play a round')}</span>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
            <Link to="/check" className="btn btn-ghost btn-lg">{t('Check a token')}</Link>
          </div>
          <p className="hero-proof">
            {round ? (
              <>
                {t('Right now: {a} live tokens in the line-up, {b} of them thieves.', { a: coins.length, b: thieves })} <CgAttribution compact />
              </>
            ) : error ? (
              <span className="err">{t('Live data is loading slowly. The demo will start as soon as it arrives.')}</span>
            ) : (
              <span className="loading-dots">{t('Pulling live tokens from CoinGecko')}</span>
            )}
          </p>
        </div>
        <Tilt className="hero-stage" max={5}>
          <div className="stage-frame">
            <div className="stage-bar">
              <span className="stage-title">{t('Harbour night market')}</span>
              <span className="stage-sub">{t('demo on autopilot')}</span>
            </div>
            <HeroDemo round={round} />
            <div className="stage-glare" aria-hidden="true" />
          </div>
        </Tilt>
      </section>

      {coins.length > 0 && <Ticker coins={coins} />}

      <section className="section problem" id="why">
        <Reveal className="section-head">
          <p className="eyebrow">{t('Why this exists')}</p>
          <h2>{t('Airdrops pay bots. Rug pulls take beginners. Both start with nobody looking at the token.')}</h2>
        </Reveal>
        <div className="stats">
          <Reveal className="stat" delay={0}>
            <b><CountUp to={76469} /></b>
            <span className="stat-of">{t('of {n}', { n: '100,063' })}</span>
            <p>{t('new Solana tokens launched in the first half of 2025 were detected as rug pulls in a research study. A thief in this game is a token with red flags, not a proven rug pull.')}</p>
            <a href="https://arxiv.org/abs/2603.24625" target="_blank" rel="noreferrer">arXiv 2603.24625</a>
          </Reveal>
          <Reveal className="stat" delay={120}>
            <b>{t('up to')} <CountUp to={66} />%</b>
            <span className="stat-of">{t('sold soon after')}</span>
            <p>{t('of airdropped tokens across nine large airdrops were sold shortly after they landed.')}</p>
            <a href="https://arxiv.org/abs/2312.02752" target="_blank" rel="noreferrer">arXiv 2312.02752</a>
          </Reveal>
          <Reveal className="stat live" delay={240}>
            <b>{round ? <><CountUp to={thieves} duration={900} /> / {coins.length}</> : '…'}</b>
            <span className="stat-of">{t('live, updated every 3 minutes')}</span>
            <p>{t("tokens in today's trending and new-pool line-up carry one Serious flag or three warning signs.")}</p>
            <CgAttribution compact />
          </Reveal>
        </div>
      </section>

      <section className="section how" id="how">
        <Reveal className="section-head">
          <p className="eyebrow">{t('How it works')}</p>
          <h2>{t('One minute, three moves.')}</h2>
        </Reveal>
        <div className="steps">
          {[
            ['01', t('Read the clues'), t('Each coin carries a tag of icons pulled from its CoinGecko safety data. One red icon, or three amber ones, means thief.'), ['mint', 'top10', 'thin']],
            ['02', t('Catch the thieves'), t('Use WASD, the arrow keys, or hold your finger where you want to go. Grab an honest coin and you lose five seconds.'), ['crash', 'exit']],
            ['03', t('Claim and share'), t('Catch three thieves with one mistake at most. The server replays your round, your wallet signs, and the reward lands on Solana devnet.'), ['dev']],
          ].map(([n, title, body, icons], i) => (
            <Reveal className="step" delay={i * 110} key={n}>
              <span className="step-n">{n}</span>
              <div className="step-icons">{icons.map((id) => <FlagIcon key={id} id={id} size={30} />)}</div>
              <h3>{title}</h3>
              <p>{body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section clues" id="clues">
        <Reveal className="section-head">
          <p className="eyebrow">{t('The clue sheet')}</p>
          <h2>{t('Ten signs, each one read straight from CoinGecko.')}</h2>
          <p className="section-sub">{t('Red signs are serious on their own. Amber signs count when three show up together.')}</p>
        </Reveal>
        <div className="clue-grid">
          {Object.entries(FLAG_INFO).map(([id, info], i) => (
            <Reveal className={`clue ${SEVERE.has(id) ? 'severe' : ''}`} delay={(i % 5) * 70} key={id}>
              <FlagIcon id={id} size={34} />
              <div>
                <h3>{t(info.title)}</h3>
                <code>{info.field.split(/(?<=[._ ])/).map((part, i) => <span key={i}>{part}<wbr /></span>)}</code>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section lineup" id="lineup">
        <Reveal className="section-head">
          <p className="eyebrow">{t("Today's line-up")}</p>
          <h2>{t('Make your own call before you play.')}</h2>
          <p className="section-sub">{t('These are the live tokens running in the market right now. Read the clues, guess, then flip the card.')}</p>
        </Reveal>
        <div className="flip-grid">
          {coins.length ? coins.map((c, i) => <FlipCard key={c.token} coin={c} index={i} />) : Array.from({ length: 8 }, (_, i) => <div className="flip skeleton" key={i} />)}
        </div>
        <div className="center-row">
          <CgAttribution onchain />
        </div>
      </section>

      <section className="section split" id="onchain">
        <Reveal className="split-copy">
          <p className="eyebrow">{t('Proof on Solana')}</p>
          <h2>{t('Every reward is a transaction you can open.')}</h2>
          <p>{t('When you claim, the server replays your round from the recorded moves, then builds a transfer from the campaign wallet. You co-sign a memo that names the round and your score. That memo is how this list is built: no database, just the chain.')}</p>
          <Link to="/play" className="btn btn-primary">{t('Earn a spot on this list')}</Link>
        </Reveal>
        <Reveal className="split-panel" delay={120}>
          <h3>{t('Recent catches')}</h3>
          <Feed />
        </Reveal>
      </section>

      <section className="section split reverse" id="blink">
        <Reveal className="split-copy">
          <p className="eyebrow">{t('Blink')}</p>
          <h2>{t('Check a token without leaving X.')}</h2>
          <p>{t('Rugcatch ships a Solana Action. Paste a token address into the Blink, sign a free memo, and get the verdict in plain words right inside the post. The fee is covered by the campaign wallet.')}</p>
          <a className="btn btn-ghost" href="https://dial.to/?action=solana-action:https://rugcatch.vercel.app/api/actions/check&cluster=devnet" target="_blank" rel="noreferrer">{t('Open the Blink on dial.to')}</a>
        </Reveal>
        <Reveal className="blink-mock" delay={120}>
          <div className="blink-card">
            <img src="/blink-card.png" alt="" className="blink-img" />
            <div className="blink-body">
              <span className="blink-host">rugcatch.vercel.app</span>
              <strong>{t('Rugcatch: is this token a thief?')}</strong>
              <span className="blink-input">{t('Solana token address')}</span>
              <span className="blink-btn">{t('Check token')}</span>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="section research" id="research">
        <Reveal className="section-head">
          <p className="eyebrow">{t('Why a game')}</p>
          <h2>{t('People catch the tokens with red flags better after they practise on them.')}</h2>
        </Reveal>
        <div className="cards3">
          {[
            ['Anti-Phishing Phil', 'Sheng et al., SOUPS 2007', t('A short game about spotting fake web links improved how well people caught phishing URLs, compared with reading the usual training material.'), 'https://cups.cs.cmu.edu/soups/2007/proceedings/p88_sheng.pdf'],
            ['Bad News', 'Roozenbeek & van der Linden, 2019', t('Players who spent 15 minutes producing fake news in a game rated real misinformation as less reliable afterwards. The authors call it a psychological vaccine.'), 'https://www.nature.com/articles/s41599-019-0279-9'],
            ['The Sybil Attack', 'Douceur, IPTPS 2002', t('Without a cost per identity, one person can pose as thousands. A full round of play is that cost, and it is far higher than writing a reply.'), 'https://www.microsoft.com/en-us/research/publication/the-sybil-attack/'],
          ].map(([title, cite, body, href], i) => (
            <Reveal className="paper" delay={i * 100} key={title}>
              <h3>{title}</h3>
              <span className="cite">{cite}</span>
              <p>{body}</p>
              <a href={href} target="_blank" rel="noreferrer">{t('Read the source')}</a>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section faq" id="faq">
        <Reveal className="section-head">
          <p className="eyebrow">{t('Questions')}</p>
          <h2>{t('Straight answers.')}</h2>
        </Reveal>
        <div className="faq-list">
          {FAQ.map(([q, a], i) => (
            <div className={`faq-item ${openFaq === i ? 'open' : ''}`} key={q}>
              <button onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}>
                <span>{t(q)}</span>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
              <div className="faq-a"><p>{t(a)}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="final-cta">
        <Reveal className="final-inner">
          <h2>{t('The market opens every three minutes with new thieves.')}</h2>
          <div className="hero-cta">
            <Link to="/play" className="btn btn-primary btn-lg">{t('Play a round')}</Link>
            <Link to="/projects" className="btn btn-ghost btn-lg">{t('Run your token drop as a hunt')}</Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
