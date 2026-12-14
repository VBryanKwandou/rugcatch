import { useI18n } from '../i18n/index.jsx';

/** Shown next to every block of CoinGecko data, per the CoinGecko attribution guide. */
export function CgAttribution({ compact, onchain }) {
  const { t } = useI18n();
  const logoLink = (
    <a className={`cg-attr ${compact ? 'compact' : ''}`} href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" aria-label="Powered by CoinGecko API">
      <span>{t('Data powered by')}</span>
      <img className="cg-logo cg-logo-dark" src="/brand/coingecko-dark.png" alt="CoinGecko API" width="512" height="89" />
      <img className="cg-logo cg-logo-light" src="/brand/coingecko-light.png" alt="CoinGecko API" width="512" height="89" />
    </a>
  );
  if (onchain) {
    return (
      <span className="cg-attr-stack">
        {logoLink}
        <a className="cg-onchain" href="https://www.geckoterminal.com" target="_blank" rel="noopener noreferrer">
          <img src="/brand/geckoterminal-symbol.svg" alt="" aria-hidden="true" width="15" height="15" />
          <span>{t('On-chain data provided by GeckoTerminal')}</span>
        </a>
      </span>
    );
  }
  return logoLink;
}
