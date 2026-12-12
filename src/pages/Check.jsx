import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.jsx';
import { CoinCard, TokenLogo, Reveal } from '../ui/bits.jsx';
import { CgAttribution } from '../ui/CgAttribution.jsx';
import { Link } from '../router.jsx';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default function Check() {
  const { t } = useI18n();
  const [address, setAddress] = useState(() => new URLSearchParams(location.search).get('address') || '');
  const [state, setState] = useState({ status: 'idle' });
  const [suggest, setSuggest] = useState([]);

  useEffect(() => {
    api.round().then((r) => setSuggest(r.coins)).catch(() => {});
    if (address && BASE58.test(address)) run(address);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(a) {
    const v = (a ?? address).trim();
    if (!BASE58.test(v)) {
      setState({ status: 'error', msg: t('That does not look like a Solana token address. It should be 32 to 44 letters and numbers.') });
      return;
    }
    setState({ status: 'loading' });
    history.replaceState({}, '', `/check?address=${v}`);
    try {
      const coin = await api.check(v);
      setState({ status: 'done', coin });
    } catch (e) {
      setState({ status: 'error', msg: e.message });
    }
  }

  return (
    <div className="check">
      <section className="check-hero">
        <Reveal>
          <p className="eyebrow">{t('Token check')}</p>
          <h1>{t('Would this token run as a thief?')}</h1>
          <p className="section-sub">{t('Paste any Solana token address. Rugcatch reads its live safety record and pool from CoinGecko and applies the same rule the game uses.')}</p>
        </Reveal>
        <form
          className="check-form"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('Paste a Solana token address')} spellCheck="false" autoComplete="off" aria-label={t('Solana token address')} />
          <button className="btn btn-primary" disabled={state.status === 'loading'}>{state.status === 'loading' ? t('Reading…') : t('Check')}</button>
        </form>
        {suggest.length > 0 && (
          <div className="suggest">
            <span>{t('Or try one from the live line-up:')}</span>
            {suggest.map((c) => (
              <button key={c.token} onClick={() => { setAddress(c.token); run(c.token); }}>
                <TokenLogo coin={c} size={20} /> {c.symbol}
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="check-result">
        {state.status === 'loading' && <div className="coin-card skeleton tall" aria-busy="true" />}
        {state.status === 'error' && <p className="err center">{state.msg}</p>}
        {state.status === 'done' && (
          <div className="check-out">
            <CoinCard coin={state.coin} />
            <div className="check-side">
              <h3>{t('What this means')}</h3>
              <p>
                {state.coin.thief
                  ? t('This token shows one serious flag or two warning signs. That pattern often comes before a rug pull. It does not prove the team is dishonest, but it is a reason to stop and look again.')
                  : state.coin.level === 'watch'
                    ? t('One warning sign on its own does not make a thief. Keep an eye on it, especially if a second sign appears.')
                    : t('No warning signs in its CoinGecko data right now. That is a good start, not a guarantee.')}
              </p>
              <div className="check-links">
                <a className="btn btn-ghost" href={`https://www.geckoterminal.com/solana/tokens/${state.coin.token}`} target="_blank" rel="noreferrer">{t('Open on GeckoTerminal')}</a>
                <a className="btn btn-ghost" href={`https://dial.to/?action=solana-action:https://rugcatch.vercel.app/api/actions/check&cluster=devnet`} target="_blank" rel="noreferrer">{t('Check from a Blink')}</a>
                <Link className="btn btn-primary" to="/play">{t('Practise in a round')}</Link>
              </div>
              <CgAttribution />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
