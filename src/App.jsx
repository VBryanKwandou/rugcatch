import { useEffect, useMemo, lazy, Suspense } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import { CoinbaseWalletAdapter } from '@solana/wallet-adapter-coinbase';
import { TrustWalletAdapter } from '@solana/wallet-adapter-trust';
import { LedgerWalletAdapter } from '@solana/wallet-adapter-ledger';
import { I18nProvider } from './i18n/index.jsx';
import { usePath } from './router.jsx';
import { Nav } from './ui/Nav.jsx';
import { Footer } from './ui/Footer.jsx';
import { WalletModalProvider } from './ui/WalletModal.jsx';
import Landing from './pages/Landing.jsx';
import { unlockAudio, setTrack, setIntensity } from './audio/index.js';

const Play = lazy(() => import('./pages/Play.jsx'));
const Check = lazy(() => import('./pages/Check.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));

export const RPC = 'https://api.devnet.solana.com';

// Music follows the page: the harbour theme everywhere, the chase during a round (set by the Play page).
// Browsers only allow sound after a gesture, so the first tap or key press starts it.
function MusicDirector({ path }) {
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  useEffect(() => {
    if (!path.startsWith('/play')) {
      setIntensity(false);
      setTrack('harbour');
    }
  }, [path]);
  return null;
}

function Routes() {
  const path = usePath();
  let page = <Landing />;
  if (path.startsWith('/play')) page = <Play />;
  else if (path.startsWith('/check')) page = <Check />;
  else if (path.startsWith('/projects')) page = <Projects />;
  return (
    <>
      <MusicDirector path={path} />
      <Nav path={path} />
      <main id="main" key={path} className="page-enter">
        <Suspense fallback={<div className="page-loading" aria-busy="true" />}>{page}</Suspense>
      </main>
      {!path.startsWith('/play') && <Footer />}
    </>
  );
}

export default function App() {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter(), new CoinbaseWalletAdapter(), new TrustWalletAdapter(), new LedgerWalletAdapter()],
    [],
  );
  return (
    <I18nProvider>
      <ConnectionProvider endpoint={RPC}>
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>
            <Routes />
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </I18nProvider>
  );
}
