import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAudioSettings, setAudioSettings, subscribeAudio, unlockAudio, playSfx } from '../audio/index.js';
import { useI18n } from '../i18n/index.jsx';

export function useAudio() {
  return useSyncExternalStore(subscribeAudio, getAudioSettings, getAudioSettings);
}

/** Music and sound-effect controls in the header. The bars move while music is playing. */
export function SoundToggle() {
  const { t } = useI18n();
  const a = useAudio();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const off = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', off);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', off);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const silent = a.muted || (a.music === 0 && a.sfx === 0);
  return (
    <div className="sound" ref={ref}>
      <button
        className={`sound-btn ${a.playing ? 'is-playing' : ''} ${silent ? 'is-muted' : ''}`}
        onClick={() => {
          unlockAudio();
          setOpen((o) => !o);
        }}
        aria-label={t('Sound settings')}
        aria-expanded={open}
        title={t('Sound settings')}
      >
        {silent ? (
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
            <path d="M17 9l4 6M21 9l-4 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
          </svg>
        ) : (
          <span className="eq" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
        )}
      </button>
      {open && (
        <div className="sound-pop" role="dialog" aria-label={t('Sound settings')}>
          <p className="sound-title">{t('Sound')}</p>
          <label className="sound-row">
            <span>{t('Music')}</span>
            <input
              type="range" min="0" max="1" step="0.05" value={a.music}
              onChange={(e) => setAudioSettings({ music: +e.target.value, muted: false })}
              aria-label={t('Music volume')}
            />
          </label>
          <label className="sound-row">
            <span>{t('Effects')}</span>
            <input
              type="range" min="0" max="1" step="0.05" value={a.sfx}
              onChange={(e) => setAudioSettings({ sfx: +e.target.value, muted: false })}
              onPointerUp={() => playSfx('tap')}
              aria-label={t('Effects volume')}
            />
          </label>
          <button className="btn btn-ghost sound-mute" onClick={() => setAudioSettings({ muted: !a.muted })}>
            {a.muted ? t('Turn sound on') : t('Mute everything')}
          </button>
          <p className="sound-note">{t('Original soundtrack, played live in your browser.')}</p>
        </div>
      )}
    </div>
  );
}
