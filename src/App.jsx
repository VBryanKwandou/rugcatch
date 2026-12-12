import { useMemo, lazy, Suspense } from 'react';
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

const Play = lazy(() => import('./pages/Play.jsx'));
const Check = lazy(() => import('./pages/Check.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));

export const RPC = 'https://api.devnet.solana.com';

function Routes() {
  const path = usePath();
  let page = <Landing />;
  if (path.startsWith('/play')) page = <Play />;
  else if (path.startsWith('/check')) page = <Check />;
  else if (path.startsWith('/projects')) page = <Projects />;
  return (
    <>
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
