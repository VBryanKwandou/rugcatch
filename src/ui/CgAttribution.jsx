import { useI18n } from '../i18n/index.jsx';

/** Shown next to every block of CoinGecko data, per the CoinGecko attribution guide. */
export function CgAttribution({ compact }) {
  const { t } = useI18n();
  return (
    <a className={`cg-attr ${compact ? 'compact' : ''}`} href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
      <span>{t('Data provided by')}</span>
      <img className="cg-logo" src="/coingecko.png" alt="CoinGecko" width="86" height="24" />
    </a>
  );
}
