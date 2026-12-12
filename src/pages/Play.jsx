import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { api } from '../api.js';
import { Game } from '../game/engine.js';
import { sfx } from '../game/sound.js';
import { qualifies, ROUND_SECONDS, TICK_RATE } from '../shared/sim.js';
import { useThemeValue } from '../theme.js';
import { useI18n } from '../i18n/index.jsx';
import { Link } from '../router.jsx';
import { useWalletModal } from '../ui/WalletModal.jsx';
import { FlagIcon, FLAG_INFO, SEVERE, CoinCard, TokenLogo } from '../ui/bits.jsx';
import { CgAttribution } from '../ui/CgAttribution.jsx';

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Recording builds only (VITE_PILOT=1): ?pilot lets the built-in chase AI play the round,
// so the demo video and the end-to-end test can run without a person at the keyboard.
// Public builds never include it, because the AI knows which coins are thieves.
const PILOT = import.meta.env.VITE_PILOT === '1' && typeof location !== 'undefined' && new URLSearchParams(location.search).has('pilot');

export default function Play() {
  const { t } = useI18n();
  const theme = useThemeValue();
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [round, setRound] = useState(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('loading'); // loading | brief | countdown | playing | result
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ time: ROUND_SECONDS, caught: 0, thieves: 0, wrong: 0 });
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);

  const load = useCallback(() => {
    setPhase('loading');
    setError('');
    setResult(null);
    api
      .round()
      .then((r) => {
        setRound(r);
        setPhase('brief');
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  // build the game whenever a new round arrives
  useEffect(() => {
    if (!round || !canvasRef.current) return;
    const g = new Game(canvasRef.current, round, {
      theme: theme === 'dark' ? 'night' : 'dusk',
      autopilot: PILOT,
      loop: false,
      onEvent: (e) => (e.type === 'catch' ? sfx.catch() : sfx.wrong()),
      onEnd: (r) => {
        const ok = qualifies(r);
        sfx.end(ok);
        setResult({ ...r, ok, caughtSet: new Set(gameRef.current.sim.caught) });
        setTimeout(() => setPhase('result'), 700);
      },
    });
    g.paused = true;
    gameRef.current = g;
    g.start();
    return () => g.destroy();
  }, [round]);

  useEffect(() => {
    gameRef.current?.setTheme(theme === 'dark' ? 'night' : 'dusk');
  }, [theme]);

  // HUD sampling
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      const s = gameRef.current?.sim;
      if (!s) return;
      setHud({ time: Math.ceil(s.timeLeft / TICK_RATE), caught: s.caught.length, thieves: s.coins.filter((c) => c.thief).length, wrong: s.wrong });
      setPaused(gameRef.current.paused);
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  const begin = () => {
    sfx.unlock();
    setPhase('countdown');
    setCount(3);
    let n = 3;
    sfx.count(false);
    const id = setInterval(() => {
      n--;
      if (n > 0) {
        setCount(n);
        sfx.count(false);
      } else {
        clearInterval(id);
        sfx.count(true);
        setCount(0);
        setPhase('playing');
        if (gameRef.current) gameRef.current.paused = false;
        canvasRef.current?.focus();
      }
    }, 750);
  };

  const togglePause = () => {
    const g = gameRef.current;
    if (!g) return;
    g.paused = !g.paused;
    setPaused(g.paused);
  };

  return (
    <div className={`play phase-${phase}`}>
      <div className="play-stage">
        <canvas ref={canvasRef} className="play-canvas" tabIndex={0} aria-label={t('Game board')} />
        {phase === 'playing' && (
          <div className="hud" role="status">
            <div className={`hud-box time ${hud.time <= 10 ? 'low' : ''}`}>
              <span>{t('Time')}</span>
              <b className="mono">0:{String(Math.max(0, hud.time)).padStart(2, '0')}</b>
            </div>
            <div className="hud-box">
              <span>{t('Thieves caught')}</span>
              <b className="mono">{hud.caught} / {hud.thieves}</b>
            </div>
            <div className={`hud-box ${hud.wrong ? 'warn' : ''}`}>
              <span>{t('Wrong catches')}</span>
              <b className="mono">{hud.wrong}</b>
            </div>
            <div className="hud-tools">
              <button onClick={togglePause} aria-label={paused ? t('Resume') : t('Pause')}>
                {paused ? (
                  <svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5l11 7-11 7z" fill="currentColor" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" /></svg>
                )}
              </button>
              <button onClick={() => { sfx.setMuted(!muted); setMuted(!muted); }} aria-label={muted ? t('Sound on') : t('Sound off')}>
                {muted ? (
                  <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9h4l5-4v14l-5-4H4zM17 8.5c1.5 2 1.5 5 0 7M19.5 6c3 3.5 3 8.5 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                )}
              </button>
            </div>
            <CgAttribution compact />
          </div>
        )}
        {phase === 'playing' && paused && (
          <div className="overlay soft">
            <div className="panel small">
              <h2>{t('Paused')}</h2>
              <button className="btn btn-primary" onClick={togglePause}>{t('Resume')}</button>
            </div>
          </div>
        )}
        {phase === 'playing' && <p className="touch-hint">{t('Hold where you want to run. Keys: WASD or arrows. P pauses.')}</p>}

        {phase === 'loading' && (
          <div className="overlay">
            <div className="panel small">
              {error ? (
                <>
                  <h2>{t('The market is slow to open')}</h2>
                  <p>{error}</p>
                  <button className="btn btn-primary" onClick={load}>{t('Try again')}</button>
                </>
              ) : (
                <>
                  <div className="spinner" aria-hidden="true" />
                  <p className="loading-dots">{t('Reading live Solana tokens from CoinGecko')}</p>
                </>
              )}
            </div>
          </div>
        )}

        {phase === 'brief' && round && <Brief round={round} onStart={begin} />}

        {phase === 'countdown' && (
          <div className="overlay clear">
            <span className="countdown" key={count}>{count || t('Go')}</span>
          </div>
        )}

        {phase === 'result' && result && round && <Result round={round} result={result} onAgain={load} />}
      </div>
    </div>
  );
}

function Brief({ round, onStart }) {
  const { t } = useI18n();
  const thieves = round.coins.filter((c) => c.thief).length;
  useEffect(() => {
    const k = (e) => e.key === 'Enter' && onStart();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onStart]);
  return (
    <div className="overlay">
      <div className="panel brief">
        <p className="eyebrow">{t('Your briefing')}</p>
        <h2>{t('{n} thieves are hiding among {m} coins.', { n: thieves, m: round.coins.length })}</h2>
        <p className="brief-rule">
          <FlagIcon id="mint" size={20} /> {t('One red clue is enough.')} <span className="sep" /> <FlagIcon id="top10" size={20} /><FlagIcon id="thin" size={20} /> {t('Two amber clues make a thief.')}
        </p>
        <div className="brief-legend">
          {Object.entries(FLAG_INFO).map(([id, info]) => (
            <span key={id} className={SEVERE.has(id) ? 'severe' : ''}>
              <FlagIcon id={id} size={18} /> {t(info.title)}
            </span>
          ))}
        </div>
        <div className="brief-coins">
          {round.coins.map((c) => (
            <span key={c.token} className="brief-coin">
              <TokenLogo coin={c} size={30} />
              <b>{c.symbol}</b>
            </span>
          ))}
        </div>
        <p className="brief-controls">{t('Move with WASD or the arrow keys, or hold your finger where you want to go. Catch at least three thieves with one mistake at most to earn the reward.')}</p>
        <button className="btn btn-primary btn-lg" onClick={onStart} autoFocus>{t('Start the 60-second round')}</button>
        <CgAttribution compact />
      </div>
    </div>
  );
}

function Result({ round, result, onAgain }) {
  const { t } = useI18n();
  const { publicKey, signTransaction, connected } = useWallet();
  const { connection } = useConnection();
  const { open } = useWalletModal();
  const [claim, setClaim] = useState({ state: 'idle' });
  const caughtSet = result.caughtSet;

  const doClaim = async () => {
    if (!publicKey) return open();
    setClaim({ state: 'checking' });
    try {
      const res = await api.claim({ token: round.token, inputs: result.inputs, wallet: publicKey.toBase58() });
      setClaim({ state: 'signing', amount: res.amount });
      const tx = Transaction.from(b64ToBytes(res.tx));
      const signed = await signTransaction(tx);
      setClaim({ state: 'sending', amount: res.amount });
      const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false });
      await connection.confirmTransaction({ signature: sig, blockhash: res.blockhash, lastValidBlockHeight: res.lastValidBlockHeight }, 'confirmed');
      sfx.claim();
      setClaim({ state: 'done', sig, amount: res.amount });
    } catch (e) {
      const msg = e?.message?.includes('User rejected') ? t('You closed the signing request.') : e.message || t('The claim did not go through.');
      setClaim({ state: 'error', msg });
    }
  };

  const shareText = encodeURIComponent(
    t('I caught {a} of {b} token thieves in Rugcatch. The clues come from live CoinGecko data. Your turn:', { a: result.caught, b: result.thieves }),
  );
  const shareUrl = encodeURIComponent('https://rugcatch.vercel.app/play');

  return (
    <div className="overlay scroll">
      <div className="panel result">
        <div className="result-head">
          <p className="eyebrow">{result.ok ? t('Round cleared') : t('Round over')}</p>
          <h2>{t('You caught {a} of {b} thieves', { a: result.caught, b: result.thieves })}</h2>
          <div className="result-stats">
            <span><b className="mono">{result.score}</b> {t('points')}</span>
            <span><b className="mono">{result.wrong}</b> {t('wrong catches')}</span>
            <span><b className="mono">{Math.round(result.ticks / TICK_RATE)}s</b> {t('played')}</span>
          </div>
        </div>

        <div className="claim-box">
          {!result.ok && <p>{t('Catch at least three thieves with one mistake at most to earn the devnet reward. The cards below show what you missed.')}</p>}
          {result.ok && claim.state === 'idle' && (
            <>
              <p>{t('You earned {n} CATCH on Solana devnet. The server replays your round before it pays.', { n: result.caught * 10 })}</p>
              <button className="btn btn-primary btn-lg" onClick={doClaim}>{connected ? t('Claim reward') : t('Connect wallet to claim')}</button>
            </>
          )}
          {['checking', 'signing', 'sending'].includes(claim.state) && (
            <div className="claim-progress">
              <ol>
                <li className={claim.state === 'checking' ? 'on' : 'done'}>{t('Replaying your round on the server')}</li>
                <li className={claim.state === 'signing' ? 'on' : claim.state === 'sending' ? 'done' : ''}>{t('Waiting for your wallet signature')}</li>
                <li className={claim.state === 'sending' ? 'on' : ''}>{t('Confirming on Solana devnet')}</li>
              </ol>
            </div>
          )}
          {claim.state === 'done' && (
            <div className="claim-done">
              <svg viewBox="0 0 52 52" className="big-check" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
              <p>{t('{n} CATCH landed in your wallet.', { n: claim.amount })}</p>
              <a className="btn btn-ghost" href={`https://explorer.solana.com/tx/${claim.sig}?cluster=devnet`} target="_blank" rel="noreferrer">{t('Open the transaction')}</a>
            </div>
          )}
          {claim.state === 'error' && (
            <>
              <p className="err">{claim.msg}</p>
              {claim.msg && !claim.msg.includes('already') && <button className="btn btn-primary" onClick={doClaim}>{t('Try again')}</button>}
            </>
          )}
        </div>

        <div className="result-actions">
          <button className="btn btn-primary" onClick={onAgain}>{t('Play another round')}</button>
          <a className="btn btn-ghost" href={`https://x.com/intent/post?text=${shareText}&url=${shareUrl}`} target="_blank" rel="noreferrer">{t('Share on X')}</a>
          <Link className="btn btn-ghost" to="/check">{t('Check a token')}</Link>
        </div>

        <h3 className="result-sub">{t('What each coin was hiding')}</h3>
        <div className="card-grid">
          {round.coins.map((c, i) => (
            <CoinCard key={c.token} coin={c} index={i} caught={caughtSet.has(i)} wrong={false} />
          ))}
        </div>
        <div className="center-row"><CgAttribution /></div>
      </div>
    </div>
  );
}
