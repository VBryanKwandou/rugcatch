// A Wallet Standard wallet for automated browser runs only (end-to-end test and demo
// recording). Playwright injects it with addInitScript; it is never part of the app bundle.
// The page asks Node (window.__rcWallet*) to sign, so the secret key never enters the page.
(() => {
  const ICON =
    'data:image/svg+xml;base64,' +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2b2547"/><path d="M14 22h36v24H14z" fill="none" stroke="#ffb547" stroke-width="4" stroke-linejoin="round"/><path d="M14 28h36" stroke="#ffb547" stroke-width="4"/><circle cx="42" cy="37" r="3.5" fill="#ffb547"/></svg>');
  const chains = ['solana:devnet'];
  let account = null;
  const listeners = { change: new Set() };

  async function ensureAccount() {
    if (account) return account;
    const info = await window.__rcWalletInfo();
    account = {
      address: info.address,
      publicKey: new Uint8Array(info.publicKey),
      chains,
      features: ['solana:signTransaction', 'solana:signMessage'],
      label: 'Devnet test wallet',
      icon: ICON,
    };
    return account;
  }

  const wallet = {
    version: '1.0.0',
    name: 'Devnet Test Wallet',
    icon: ICON,
    chains,
    get accounts() {
      return account ? [account] : [];
    },
    features: {
      'standard:connect': {
        version: '1.0.0',
        connect: async () => {
          await ensureAccount();
          for (const l of listeners.change) l({ accounts: wallet.accounts });
          return { accounts: wallet.accounts };
        },
      },
      'standard:disconnect': { version: '1.0.0', disconnect: async () => { account = null; } },
      'standard:events': {
        version: '1.0.0',
        on: (event, listener) => {
          listeners[event]?.add(listener);
          return () => listeners[event]?.delete(listener);
        },
      },
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy', 0],
        signTransaction: async (...inputs) => {
          const out = [];
          for (const input of inputs) {
            const signed = await window.__rcWalletSignTx(Array.from(input.transaction));
            out.push({ signedTransaction: new Uint8Array(signed) });
          }
          return out;
        },
      },
      'solana:signMessage': {
        version: '1.0.0',
        signMessage: async (...inputs) => {
          const out = [];
          for (const input of inputs) {
            const sig = await window.__rcWalletSignMsg(Array.from(input.message));
            out.push({ signedMessage: input.message, signature: new Uint8Array(sig) });
          }
          return out;
        },
      },
    },
  };

  const register = ({ register }) => register(wallet);
  try {
    window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: register }));
  } catch (e) {
    console.error('test wallet could not register', e);
  }
  window.addEventListener('wallet-standard:app-ready', ({ detail }) => register(detail));
})();
