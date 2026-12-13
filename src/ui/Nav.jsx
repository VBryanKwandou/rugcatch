import { useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { Logo } from './Logo.jsx';
import { LangPicker } from './LangPicker.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import { SoundToggle } from './SoundToggle.jsx';
import { WalletButton } from './WalletModal.jsx';
import { useI18n } from '../i18n/index.jsx';

export function Nav({ path }) {
  const { t, machine } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  const links = [
    ['/play', t('Play')],
    ['/check', t('Check a token')],
    ['/projects', t('For projects')],
    ['/#how', t('How it works')],
  ];
  return (
    <>
      <a className="skip" href="#main">{t('Skip to content')}</a>
      <header className={`nav ${scrolled ? 'scrolled' : ''} ${open ? 'open' : ''}`}>
        <Link to="/" className="nav-logo" aria-label="Rugcatch home">
          <Logo />
        </Link>
        <nav className="nav-links" aria-label="Main">
          {links.map(([to, label]) => (
            <Link key={to} to={to} className={path === to ? 'active' : ''}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="nav-tools">
          <LangPicker />
          <SoundToggle />
          <ThemeToggle />
          <WalletButton compact={false} />
          <button className="nav-burger" aria-label={t('Menu')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <span /><span />
          </button>
        </div>
      </header>
      {machine && <div className="mt-note">{t('This page was machine translated. Switch to English for the original wording.')}</div>}
    </>
  );
}
