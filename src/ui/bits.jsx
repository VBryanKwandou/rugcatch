import { useEffect, useRef, useState } from 'react';
import { drawFlagIcon } from '../game/engine.js';
import { fmtPrice, fmtUsd } from '../shared/rules.js';
import { useI18n } from '../i18n/index.jsx';

export const FLAG_INFO = {
  mint: { title: 'Can print more', field: 'mint_authority' },
  freeze: { title: 'Can freeze wallets', field: 'freeze_authority' },
  honeypot: { title: 'Cannot be sold', field: 'is_honeypot' },
  top10: { title: 'A few wallets own it', field: 'holders.distribution_percentage' },
  dev: { title: 'Creator still holds a lot', field: 'developer_holding_percentage' },
  score: { title: 'Low trust score', field: 'gt_score' },
  thin: { title: 'Thin pool', field: 'reserve_in_usd' },
  crash: { title: 'Already crashing', field: 'price_change_percentage.h24' },
  exit: { title: 'Sellers rushing out', field: 'transactions.h1' },
  unknown: { title: 'Nobody can see who owns it', field: 'holders + gt_score missing' },
};
export const SEVERE = new Set(['mint', 'freeze', 'honeypot']);

export function FlagIcon({ id, size = 22 }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    drawFlagIcon(ctx, id, size / 2, size / 2, size - 2, SEVERE.has(id));
  }, [id, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} className="flag-icon" aria-hidden="true" />;
}

export function Sparkline({ data, width = 120, height = 34, up }) {
  if (!data || data.length < 2) return <svg width={width} height={height} className="spark empty" aria-hidden="true" />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const rising = up ?? data[data.length - 1] >= data[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`spark ${rising ? 'up' : 'down'}`} aria-hidden="true">
      <path d={`${d} L ${width} ${height} L 0 ${height} Z`} className="spark-fill" />
      <path d={d} className="spark-line" pathLength="1" />
    </svg>
  );
}

/** Reveal-on-scroll wrapper; adds .in when the element enters the viewport. */
export function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useRef(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) return setIn(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setIn(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${inView ? 'in' : ''} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

export function CountUp({ to, duration = 1600, format = (v) => Math.round(v).toLocaleString('en-US') }) {
  const ref = useRef(null);
  const [val, setVal] = useState(to);
  useEffect(() => {
    setVal(to);
    const el = ref.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(to * eased);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, duration]);
  return <span ref={ref}>{format(val)}</span>;
}

/** 3D tilt that follows the pointer. */
export function Tilt({ className = '', max = 8, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
      el.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
    };
    const leave = () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [max]);
  return (
    <div ref={ref} className={`tilt ${className}`}>
      {children}
    </div>
  );
}

export function TokenLogo({ coin, size = 40 }) {
  const [bad, setBad] = useState(false);
  if (!coin.image || bad) {
    return (
      <span className="token-logo fallback" style={{ width: size, height: size, fontSize: size * 0.3 }}>
        {(coin.symbol || '?').replace('$', '').slice(0, 3).toUpperCase()}
      </span>
    );
  }
  return <img className="token-logo" src={coin.image} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />;
}

export function Verdict({ coin }) {
  const { t } = useI18n();
  const serious = (coin.flags || []).some((f) => SEVERE.has(f.id));
  if (coin.thief) {
    return (
      <span className="verdict-wrap">
        <span className="verdict v-thief">THIEF</span>
        <span className={`verdict-kind ${serious ? 'k-serious' : 'k-warning'}`}>{serious ? t('Serious') : t('Warning')}</span>
        <small className="verdict-note">{t('It does not prove the team is dishonest.')}</small>
      </span>
    );
  }
  const label = coin.level === 'watch' ? t('Honest, watch warning signs') : t('Honest');
  return <span className={`verdict v-${coin.level}`}>{label}</span>;
}

/** Full explanation card for one token: what CoinGecko says and why it plays as it does. */
export function CoinCard({ coin, reveal = true, caught, wrong, index = 0 }) {
  const { t } = useI18n();
  return (
    <article className={`coin-card ${coin.thief ? 'is-thief' : 'is-honest'} ${caught ? 'was-caught' : ''}`} style={{ '--i': index }}>
      <header>
        <TokenLogo coin={coin} size={44} />
        <div className="coin-id">
          <strong>{coin.symbol}</strong>
          <span>{coin.name}</span>
        </div>
        {reveal && <Verdict coin={coin} />}
      </header>
      <div className="coin-stats">
        <div>
          <span>{t('Price')}</span>
          <b className="mono">{coin.priceUsd != null ? fmtPrice(coin.priceUsd) : '–'}</b>
        </div>
        <div>
          <span>{t('Pool')}</span>
          <b className="mono">{coin.liquidityUsd != null ? fmtUsd(coin.liquidityUsd) : '–'}</b>
        </div>
        <div>
          <span>24h</span>
          <b className={`mono ${coin.change24h >= 0 ? 'pos' : 'neg'}`}>{coin.change24h != null ? `${coin.change24h > 0 ? '+' : ''}${coin.change24h.toFixed(1)}%` : '–'}</b>
        </div>
        <Sparkline data={coin.spark} width={110} height={32} />
      </div>
      {reveal && (
        <ul className="coin-reasons">
          {(coin.flags.length ? coin.flags : []).map((f) => (
            <li key={f.id} className={SEVERE.has(f.id) ? 'severe' : f.hint || f.id === 'unknown' ? 'hint' : 'warn'}>
              {f.hint || f.id === 'unknown' ? <span className="hint-q" aria-hidden="true">?</span> : <FlagIcon id={f.id} size={20} />}
              <span><b className="flag-kind">{SEVERE.has(f.id) ? t('Serious') : f.hint || f.id === 'unknown' ? t('Unknown') : t('Warning')}</b> {f.id === 'unknown' ? t('holder data not in this response') : t(f.text)}</span>
            </li>
          ))}
          {!coin.flags.length &&
            coin.good.slice(0, 3).map((g) => (
              <li key={g} className="good">
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" /><path d="M5.5 10.5l3 3 6-6.5" /></svg>
                <span>{t(g)}</span>
              </li>
            ))}
        </ul>
      )}
      {caught != null && (
        <footer className="coin-foot">{caught ? t('You caught it') : wrong ? t('You grabbed an honest coin') : coin.thief ? t('It got away') : t('You let it pass. Correct.')}</footer>
      )}
    </article>
  );
}
