import { useI18n } from '../i18n/index.jsx';

/** Shown next to every block of CoinGecko data, per the CoinGecko attribution guide. */
export function CgAttribution({ compact, onchain }) {
  const { t } = useI18n();
  if (onchain) {
    return (
      <span className="cg-attr-stack">
        <CgAttribution compact={compact} />
        <small className="cg-onchain">{t('On-chain data provided by GeckoTerminal')}</small>
      </span>
    );
  }
  return (
    <a className={`cg-attr ${compact ? 'compact' : ''}`} href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
      <span>{t('Data powered by')}</span>
      <img className="cg-logo" src="/coingecko.svg" alt="CoinGecko" width="107" height="30" />
    </a>
  );
}
