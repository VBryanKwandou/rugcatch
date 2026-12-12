import { useEffect, useState } from 'react';

export function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0f0d1c' : '#f4efe4');
    try {
      localStorage.setItem('rc-theme', theme);
    } catch {}
    window.dispatchEvent(new CustomEvent('rc-theme', { detail: theme }));
  }, [theme]);
  return [theme, setTheme];
}

export function useThemeValue() {
  const [t, setT] = useState(() => document.documentElement.dataset.theme || 'dark');
  useEffect(() => {
    const on = (e) => setT(e.detail);
    window.addEventListener('rc-theme', on);
    return () => window.removeEventListener('rc-theme', on);
  }, []);
  return t;
}
