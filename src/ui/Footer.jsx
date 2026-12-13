import { Link } from '../router.jsx';
import { Logo } from './Logo.jsx';
import { useI18n } from '../i18n/index.jsx';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="footer-brand">
          <Logo size={40} />
          <p>{t('A devnet practice reward you earn by catching the tokens with red flags, not by replying to posts.')}</p>
        </div>
        <div className="footer-cols">
          <div>
            <h4>{t('Product')}</h4>
            <Link to="/play">{t('Play a round')}</Link>
            <Link to="/check">{t('Check a token')}</Link>
            <Link to="/projects">{t('Run a campaign')}</Link>
          </div>
          <div>
            <h4>{t('Build')}</h4>
            <a href="https://github.com/bryankwandou/rugcatch" target="_blank" rel="noreferrer">GitHub</a>
            <a href="https://dial.to/?action=solana-action:https://rugcatch.vercel.app/api/actions/check&cluster=devnet" target="_blank" rel="noreferrer">{t('Open the Blink')}</a>
            <a href="/api/health" target="_blank" rel="noreferrer">{t('System status')}</a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <a className="cg-attr" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
          <span>{t('Data powered by')}</span>
          <img className="cg-logo" src="/coingecko.svg" alt="CoinGecko" width="107" height="30" />
        </a>
        <span>{t('Rewards are Solana devnet tokens with no cash value.')}</span>
      </div>
    </footer>
  );
}
