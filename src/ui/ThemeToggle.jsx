import { useTheme } from '../theme.js';
import { useI18n } from '../i18n/index.jsx';

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const { t } = useI18n();
  const dark = theme === 'dark';
  return (
    <button
      className={`theme-toggle ${dark ? 'is-dark' : 'is-light'}`}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      title={dark ? t('Switch to light mode') : t('Switch to dark mode')}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <mask id="tt-mask">
          <rect width="24" height="24" fill="#fff" />
          <circle className="tt-bite" cx="17" cy="7" r="6" fill="#000" />
        </mask>
        <circle className="tt-core" cx="12" cy="12" r="5.2" fill="currentColor" mask="url(#tt-mask)" />
        <g className="tt-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line key={a} x1="12" y1="1.8" x2="12" y2="4" transform={`rotate(${a} 12 12)`} />
          ))}
        </g>
      </svg>
    </button>
  );
}
