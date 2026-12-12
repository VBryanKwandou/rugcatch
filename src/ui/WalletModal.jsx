import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useI18n } from '../i18n/index.jsx';

const Ctx = createContext({ open: () => {} });
export const useWalletModal = () => useContext(Ctx);

const INSTALL = {
  Phantom: 'https://phantom.com/download',
  Solflare: 'https://solflare.com/download',
  'Coinbase Wallet': 'https://www.coinbase.com/wallet/downloads',
  Trust: 'https://trustwallet.com/download',
  Ledger: 'https://www.ledger.com/ledger-live',
  Backpack: 'https://backpack.app/download',
};

export function WalletModalProvider({ children }) {
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => setVisible(true), []);
  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {visible && <WalletModal onClose={() => setVisible(false)} />}
    </Ctx.Provider>
  );
}

function WalletModal({ onClose }) {
  const { wallets, select, connect, connected, wallet, connecting } = useWallet();
  const { t } = useI18n();
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 260);
  }, [onClose]);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [close]);

  useEffect(() => {
    if (connected && picked) {
      const id = setTimeout(close, 900);
      return () => clearTimeout(id);
    }
  }, [connected, picked, close]);

  useEffect(() => {
    if (!picked || !wallet || wallet.adapter.name !== picked || connected || connecting) return;
    connect().catch((e) => {
      setError(e?.message?.includes('User rejected') ? t('You closed the request in your wallet.') : t('The wallet did not connect. Try again.'));
      setPicked(null);
    });
  }, [picked, wallet, connected, connecting, connect, t]);

  const sorted = [...wallets].sort((a, b) => rank(a) - rank(b));
  const choose = (w) => {
    setError('');
    if (w.readyState !== WalletReadyState.Installed && w.readyState !== WalletReadyState.Loadable) {
      window.open(INSTALL[w.adapter.name] || w.adapter.url, '_blank', 'noopener');
      return;
    }
    setPicked(w.adapter.name);
    select(w.adapter.name);
  };

  return (
    <div className={`wm-backdrop ${closing ? 'out' : ''}`} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="wm" role="dialog" aria-modal="true" aria-label={t('Connect a wallet')}>
        <div className="wm-orbit" aria-hidden="true">
          {sorted.slice(0, 6).map((w, i) => (
            <img key={w.adapter.name} src={w.adapter.icon} alt="" style={{ '--k': i }} />
          ))}
          <img src="/logo.svg" alt="" className="wm-orbit-center" />
        </div>
        <h2>{connected && picked ? t('Connected') : t('Connect a wallet')}</h2>
        <p className="wm-sub">{t('Rugcatch runs on Solana devnet. Your wallet only signs; it never pays a fee here.')}</p>
        <ul className="wm-list">
          {sorted.map((w, i) => {
            const installed = w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable;
            const busy = picked === w.adapter.name && !connected;
            const done = picked === w.adapter.name && connected;
            return (
              <li key={w.adapter.name} style={{ '--i': i }}>
                <button className={`wm-item ${busy ? 'busy' : ''} ${done ? 'done' : ''}`} onClick={() => choose(w)} disabled={!!picked && !done}>
                  <span className="wm-icon">
                    <img src={w.adapter.icon} alt="" width="32" height="32" />
                    {busy && <span className="wm-ring" />}
                    {done && (
                      <svg className="wm-check" viewBox="0 0 24 24">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    )}
                  </span>
                  <span className="wm-name">{w.adapter.name}</span>
                  <span className="wm-state">{done ? t('Connected') : busy ? t('Waiting for approval') : installed ? t('Detected') : t('Install')}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {error && <p className="wm-error">{error}</p>}
        <button className="wm-close" onClick={close} aria-label={t('Close')}>
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}

function rank(w) {
  if (w.readyState === WalletReadyState.Installed) return 0;
  if (w.readyState === WalletReadyState.Loadable) return 1;
  return 2;
}

export function WalletButton({ compact }) {
  const { publicKey, disconnect, wallet } = useWallet();
  const { open } = useWalletModal();
  const { t } = useI18n();
  const [menu, setMenu] = useState(false);
  if (!publicKey) {
    return (
      <button className="btn btn-wallet" onClick={open}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M16 12.5h2M3 9h15a3 3 0 0 0-3-3H6" />
        </svg>
        {!compact && <span>{t('Connect wallet')}</span>}
      </button>
    );
  }
  const short = `${publicKey.toBase58().slice(0, 4)}…${publicKey.toBase58().slice(-4)}`;
  return (
    <div className="wallet-chip-wrap">
      <button className="btn btn-wallet connected" onClick={() => setMenu((m) => !m)}>
        {wallet && <img src={wallet.adapter.icon} width="18" height="18" alt="" />}
        <span className="mono">{short}</span>
      </button>
      {menu && (
        <div className="wallet-menu" onMouseLeave={() => setMenu(false)}>
          <a href={`https://explorer.solana.com/address/${publicKey.toBase58()}?cluster=devnet`} target="_blank" rel="noreferrer">{t('View on explorer')}</a>
          <button onClick={() => navigator.clipboard?.writeText(publicKey.toBase58())}>{t('Copy address')}</button>
          <button onClick={() => { disconnect(); setMenu(false); }}>{t('Disconnect')}</button>
        </div>
      )}
    </div>
  );
}
