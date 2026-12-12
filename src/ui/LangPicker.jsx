import { useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES } from '../i18n/languages.js';
import { useI18n } from '../i18n/index.jsx';

export function LangPicker() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef(null);
  const input = useRef(null);
  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return LANGUAGES;
    return LANGUAGES.filter((l) => l.name.toLowerCase().includes(s) || l.native.toLowerCase().includes(s) || l.code.toLowerCase().startsWith(s));
  }, [q]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus(), 30);
    const close = (e) => !box.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="lang" ref={box}>
      <button className="lang-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} title={t('Language')}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" />
        </svg>
        <span className="lang-code">{current.code.split('-')[0].toUpperCase()}</span>
      </button>
      {open && (
        <div className="lang-pop" role="dialog" aria-label={t('Choose a language')}>
          <input ref={input} className="lang-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search {n} languages', { n: LANGUAGES.length })} />
          <ul role="listbox" className="lang-list">
            {list.map((l, i) => (
              <li key={l.code} style={{ '--i': Math.min(i, 14) }}>
                <button
                  role="option"
                  aria-selected={l.code === lang}
                  className={l.code === lang ? 'on' : ''}
                  onClick={() => {
                    setLang(l.code);
                    setOpen(false);
                    setQ('');
                  }}
                >
                  <span className="lang-native">{l.native}</span>
                  <span className="lang-name">{l.name}{!l.reviewed && l.code !== 'en' ? ` · ${t('machine')}` : ''}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="lang-empty">{t('No language matches that.')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
