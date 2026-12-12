// Tiny synthesized sound effects (WebAudio). No audio files, nothing to license.
let ctx;
let muted = false;
try {
  muted = localStorage.getItem('rc-mute') === '1';
} catch {}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'triangle', gain = 0.14, when = 0, slide = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  catch() {
    tone(660, 0.12, 'triangle', 0.16);
    tone(990, 0.16, 'triangle', 0.14, 0.07);
    tone(1320, 0.22, 'sine', 0.1, 0.14);
  },
  wrong() {
    tone(220, 0.28, 'sawtooth', 0.08, 0, -90);
  },
  count(final) {
    tone(final ? 880 : 520, final ? 0.3 : 0.12, 'square', 0.07);
  },
  end(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.12, i * 0.11));
  },
  claim() {
    [784, 988, 1175, 1568].forEach((n, i) => tone(n, 0.25, 'sine', 0.12, i * 0.08));
  },
  unlock() {
    ac();
  },
  get muted() {
    return muted;
  },
  setMuted(m) {
    muted = m;
    try {
      localStorage.setItem('rc-mute', m ? '1' : '0');
    } catch {}
  },
};
