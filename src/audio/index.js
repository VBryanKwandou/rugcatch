/**
 * Rugcatch audio: original music and sound effects synthesised with the Web Audio API.
 * No audio files, nothing to license. Both tracks grow out of one motif,
 * "catch the THIEF": two quick notes on the tonic, a leap up, then a walk back down.
 *
 *   "harbour" : the landing page and menus, a slow night-market groove (90 BPM, D minor)
 *   "chase"   : the round itself (128 BPM, A minor), with a harder layer for the last ten seconds
 *
 * Nothing plays until unlockAudio() runs inside a user gesture (browser autoplay rules).
 * Settings { music, sfx, muted } persist in localStorage.
 */

const KEY = 'rc-audio';
const DEFAULTS = { music: 0.6, sfx: 0.85, muted: false };

/* ── settings store ─────────────────────────────────────────────── */

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return { music: clamp01(raw.music ?? DEFAULTS.music), sfx: clamp01(raw.sfx ?? DEFAULTS.sfx), muted: !!raw.muted };
    }
    if (localStorage.getItem('rc-mute') === '1') return { ...DEFAULTS, muted: true };
  } catch {}
  return { ...DEFAULTS };
}
function clamp01(n) {
  n = Number(n);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

let settings = typeof window === 'undefined' ? { ...DEFAULTS } : loadSettings();
const listeners = new Set();
let snapshot = { ...settings, playing: false };
function changed() {
  snapshot = { ...settings, playing: !!(ctx && ctx.state === 'running' && current && !settings.muted && settings.music > 0) };
  listeners.forEach((f) => f());
}

export const getAudioSettings = () => snapshot;
export function subscribeAudio(f) {
  listeners.add(f);
  return () => listeners.delete(f);
}
export function setAudioSettings(patch) {
  settings = { ...settings, ...patch, music: clamp01(patch.music ?? settings.music), sfx: clamp01(patch.sfx ?? settings.sfx) };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
  applyVolumes();
  changed();
}
export const toggleMute = () => setAudioSettings({ muted: !settings.muted });

/* ── engine ─────────────────────────────────────────────────────── */

let ctx = null;
let master;
let musicBus;
let sfxBus;
let revIn;
let delayIn;
let noise;

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.04);
  musicBus.gain.setTargetAtTime(settings.music * 0.5, t, 0.08);
  sfxBus.gain.setTargetAtTime(settings.sfx * 0.9, t, 0.03);
}

function impulse(seconds, decay) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function ensure() {
  if (ctx) return ctx;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  comp.attack.value = 0.005;
  comp.release.value = 0.2;
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.connect(master);
  // a small hall for depth
  const rev = ctx.createConvolver();
  rev.buffer = impulse(2.4, 2.8);
  const revOut = ctx.createGain();
  revOut.gain.value = 0.32;
  revIn = ctx.createGain();
  revIn.connect(rev).connect(revOut).connect(master);
  // a dotted-eighth echo for the lead lines
  delayIn = ctx.createGain();
  const dl = ctx.createDelay(1.5);
  dl.delayTime.value = 0.35;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  delayIn.connect(dl);
  dl.connect(fb).connect(dl);
  dl.connect(wet).connect(musicBus);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  applyVolumes();
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (unlocked) ctx.resume().then(changed).catch(() => {});
  });
  window.__rcAudio = { state: () => ctx?.state, track: () => current };
  return ctx;
}

let unlocked = false;
/** Call from a user gesture. Safe to call many times. */
export function unlockAudio() {
  const c = ensure();
  if (!c) return Promise.resolve();
  unlocked = true;
  const go = () => {
    if (wanted && !current) startTrack(wanted);
    changed();
  };
  if (c.state === 'suspended') return c.resume().then(go).catch(() => {});
  go();
  return Promise.resolve();
}

/* ── voices ─────────────────────────────────────────────────────── */

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function voice(dest, o) {
  const { type = 'sine', midi, at, dur, vol = 0.1, attack = 0.008, release = 0.12, cutoff, q = 0.8, detune = 0, glide = 0, vibrato = 0, send = 0, echo = 0, filterEnv = 0 } = o;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz(midi + glide), at);
  if (glide) osc.frequency.exponentialRampToValueAtTime(hz(midi), at + 0.05);
  osc.detune.value = detune;
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, at);
    lg.gain.linearRampToValueAtTime(hz(midi) * 0.006 * vibrato, at + 0.25);
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(at);
    lfo.stop(at + dur + release + 0.05);
  }
  let node = osc;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(cutoff + filterEnv, at);
    if (filterEnv) f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff), at + Math.min(dur, 0.25));
    osc.connect(f);
    node = f;
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.setValueAtTime(vol, at + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  node.connect(g);
  g.connect(dest);
  if (send) {
    const s = ctx.createGain();
    s.gain.value = send;
    g.connect(s).connect(revIn);
  }
  if (echo) {
    const e = ctx.createGain();
    e.gain.value = echo;
    g.connect(e).connect(delayIn);
  }
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// electric piano: fundamental plus a soft bell partial, gentle decay
function epiano(dest, midi, at, dur, vol) {
  voice(dest, { type: 'sine', midi, at, dur, vol, attack: 0.006, release: dur * 0.8, send: 0.35 });
  voice(dest, { type: 'sine', midi: midi + 12, at, dur: dur * 0.4, vol: vol * 0.22, attack: 0.004, release: dur * 0.35, send: 0.2 });
  voice(dest, { type: 'triangle', midi, at, dur: dur * 0.6, vol: vol * 0.25, attack: 0.004, release: dur * 0.5, cutoff: 1600 });
}

// marimba-like pluck
function pluck(dest, midi, at, vol, bright = 2600) {
  voice(dest, { type: 'triangle', midi, at, dur: 0.32, vol, attack: 0.003, release: 0.3, cutoff: bright, filterEnv: 1800, send: 0.25 });
  voice(dest, { type: 'sine', midi: midi + 24, at, dur: 0.05, vol: vol * 0.25, attack: 0.002, release: 0.04 });
}

function flute(dest, midi, at, dur, vol) {
  voice(dest, { type: 'sine', midi, at, dur, vol, attack: 0.07, release: Math.min(0.25, dur * 0.5), vibrato: 1, send: 0.5, echo: 0.6 });
  hiss(dest, at, 0.09, vol * 0.5, 2500, 'bandpass');
}

function kick(dest, at, vol = 0.9) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(160, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.13);
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + 0.32);
  hiss(dest, at, 0.012, vol * 0.25, 3000);
}

function hiss(dest, at, dur, vol, freq, type = 'highpass', send = 0) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  if (type === 'bandpass') f.Q.value = 1.4;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f).connect(g).connect(dest);
  if (send) {
    const sg = ctx.createGain();
    sg.gain.value = send;
    g.connect(sg).connect(revIn);
  }
  s.start(at, Math.random() * 0.5);
  s.stop(at + dur + 0.02);
}

function snare(dest, at, vol = 0.32) {
  hiss(dest, at, 0.16, vol, 1700, 'bandpass', 0.3);
  hiss(dest, at, 0.08, vol * 0.6, 5000);
  voice(dest, { type: 'triangle', midi: 52, at, dur: 0.09, vol: vol * 0.5, attack: 0.002, release: 0.08 });
}

function clap(dest, at, vol = 0.28) {
  for (let k = 0; k < 3; k++) hiss(dest, at + k * 0.011, 0.05, vol * (k === 2 ? 1 : 0.6), 1400, 'bandpass', k === 2 ? 0.4 : 0);
}

/* ── music ──────────────────────────────────────────────────────── */

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const _ = null;
const deg = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

// the motif and its answers, one bar of sixteenths each (scale degrees)
const M1 = [0, _, 0, _, 4, _, _, _, 3, _, 2, _, 0, _, _, _];
const M2 = [0, _, 0, _, 4, _, _, _, 5, _, 4, _, 7, _, _, _];
const M3 = [7, _, _, _, 6, _, 4, _, 5, _, 4, _, 2, _, _, _];
const M4 = [4, _, 3, _, 2, _, 1, _, 0, _, _, _, _, _, _, _];
const REST = Array(16).fill(_);

const TRACKS = {
  harbour: {
    bpm: 90,
    root: 62, // D
    // Dm9  Bbmaj7  Fmaj7  Cadd9 (as scale degrees of D minor)
    chords: [[0, 2, 4, 6, 8], [5, 7, 9, 11], [2, 4, 6, 8], [6, 8, 10, 12]],
    bars: 8,
    step(out, s, at, sixteenth) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const ch = this.chords[bar % 4];
      const r = this.root;
      // swing the off-beat sixteenths a little
      const sw = i % 2 ? sixteenth * 0.18 : 0;
      const t = at + sw;
      if (i === 0) ch.forEach((d, k) => epiano(out, r - 12 + deg(MINOR, d), t + k * 0.012, sixteenth * 14, 0.05));
      if (i === 10) ch.slice(1, 4).forEach((d) => epiano(out, r - 12 + deg(MINOR, d), t, sixteenth * 5, 0.03));
      if (i % 2 === 0) {
        const arp = [0, 2, 1, 3, 2, 1, 3, 2];
        const d = ch[arp[(i / 2) % arp.length] % ch.length];
        pluck(out, r + deg(MINOR, d), t, i % 4 === 0 ? 0.06 : 0.04, 2200);
      }
      const bassAt = { 0: 0, 6: 4, 8: 0, 14: 7 };
      if (bassAt[i] !== undefined) voice(out, { type: 'sine', midi: r - 24 + deg(MINOR, ch[0]) + bassAt[i], at: t, dur: sixteenth * (i === 14 ? 2 : 5), vol: 0.2, attack: 0.01, release: 0.12 });
      if (i === 0 || i === 11) kick(out, t, 0.5);
      if (i === 4 || i === 12) {
        hiss(out, t, 0.12, 0.09, 2400, 'bandpass', 0.35);
        hiss(out, t, 0.05, 0.05, 6000);
      }
      hiss(out, t, 0.03, i % 4 === 2 ? 0.03 : 0.016, 7500);
      // the motif on a flute, every second half of the eight-bar phrase
      const phrase = bar % 8;
      if (phrase >= 4) {
        const line = [M1, M2, M3, M4][phrase - 4];
        const n = line[i];
        if (n !== null && n !== undefined) flute(out, r + 12 + deg(MINOR, n), t, sixteenth * 2.6, 0.045);
      }
      // a crackle of old vinyl now and then
      if (Math.random() < 0.08) hiss(out, t + Math.random() * sixteenth, 0.006, 0.02 + Math.random() * 0.03, 3000);
    },
  },
  chase: {
    bpm: 128,
    root: 57, // A
    // Am  F  G  Em
    chords: [[0, 2, 4], [5, 7, 9], [6, 8, 10], [4, 6, 8]],
    bars: 8,
    step(out, s, at, sixteenth, hot) {
      const bar = Math.floor(s / 16);
      const i = s % 16;
      const ch = this.chords[bar % 4];
      const r = this.root;
      // drums
      if (i % 4 === 0) kick(out, at, 0.85);
      if (i === 4 || i === 12) {
        snare(out, at, 0.26);
        clap(out, at, 0.18);
      }
      if (i % 4 === 2) hiss(out, at, 0.05, 0.09, 7000);
      if (hot && i % 2 === 1) hiss(out, at, 0.025, 0.05, 9000);
      if (i === 14) hiss(out, at, 0.18, 0.06, 6000);
      if (bar % 8 === 7 && i >= 12) voice(out, { type: 'sine', midi: 50 - (i - 12) * 2, at, dur: 0.14, vol: 0.3, glide: 7, attack: 0.002, release: 0.12 });
      // rolling bass: root and octave in sixteenths
      const bn = r - 24 + deg(MINOR, ch[0]) + (i % 4 === 2 ? 12 : 0);
      if (i % 2 === 0 || hot) voice(out, { type: 'sawtooth', midi: bn, at, dur: sixteenth * 0.9, vol: 0.12, attack: 0.004, release: 0.06, cutoff: hot ? 1100 : 650, filterEnv: 900, q: 2 });
      // plucked arpeggio
      const arp = [0, 1, 2, 1, 2, 0, 1, 2];
      if (i % 2 === 1 || hot) pluck(out, r + deg(MINOR, ch[arp[i % 8] % 3]) + (i % 8 > 4 ? 12 : 0), at, 0.035, hot ? 4200 : 3000);
      // pad: two detuned saws per chord tone, held for the bar
      if (i === 0) {
        ch.forEach((d) => {
          for (const det of [-7, 7]) voice(out, { type: 'sawtooth', midi: r - 12 + deg(MINOR, d), at, dur: sixteenth * 16, vol: 0.016, attack: 0.25, release: 0.4, cutoff: hot ? 2200 : 1300, detune: det, send: 0.4 });
        });
      }
      // lead: the motif, an octave up when time is running out
      const phrase = bar % 8;
      const line = [M1, M2, M1, M4, M3, M2, M3, phrase === 7 ? M4 : REST][phrase];
      const n = line[i];
      if (n !== null && n !== undefined) {
        voice(out, { type: 'square', midi: r + 12 + (hot ? 12 : 0) + deg(MINOR, n), at, dur: sixteenth * 1.8, vol: 0.05, attack: 0.004, release: 0.08, cutoff: 3400, glide: -1, echo: 0.5, send: 0.2 });
      }
    },
  },
};

let wanted = null;
let current = null;
let hot = false;
let trackGain = null;
let timer;
let stepN = 0;
let nextAt = 0;

function tick() {
  if (!ctx || !current || !trackGain) return;
  const tr = TRACKS[current];
  const bpm = tr.bpm + (hot && current === 'chase' ? 8 : 0);
  const sixteenth = 60 / bpm / 4;
  while (nextAt < ctx.currentTime + 0.14) {
    tr.step(trackGain, stepN, nextAt, sixteenth, hot);
    nextAt += sixteenth;
    stepN++;
  }
}

function startTrack(name) {
  if (!ctx || ctx.state !== 'running' || !TRACKS[name]) return;
  const now = ctx.currentTime;
  if (trackGain) {
    const old = trackGain;
    old.gain.setTargetAtTime(0, now, 0.2);
    setTimeout(() => old.disconnect(), 1600);
  }
  trackGain = ctx.createGain();
  trackGain.gain.setValueAtTime(0, now);
  trackGain.gain.linearRampToValueAtTime(1, now + 0.9);
  trackGain.connect(musicBus);
  current = name;
  stepN = 0;
  nextAt = now + 0.08;
  if (timer === undefined) timer = setInterval(tick, 25);
  tick();
  changed();
}

/** Ask for a track ("harbour", "chase" or null). It starts as soon as audio is unlocked. */
export function setTrack(name) {
  if (name === wanted) return;
  wanted = name;
  if (!name) {
    hot = false;
    if (trackGain && ctx) {
      const g = trackGain;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => g.disconnect(), 1200);
    }
    trackGain = null;
    current = null;
    changed();
    return;
  }
  if (ctx && ctx.state === 'running') startTrack(name);
}

/** The harder layer of the chase for the last seconds of a round. */
export function setIntensity(on) {
  hot = !!on;
}

/* ── sound effects ──────────────────────────────────────────────── */

function bell(dest, midi, at, vol, dur = 0.6) {
  voice(dest, { type: 'sine', midi, at, dur, vol, attack: 0.002, release: dur * 0.9, send: 0.3 });
  voice(dest, { type: 'sine', midi: midi + 17.6, at, dur: dur * 0.35, vol: vol * 0.3, attack: 0.002, release: dur * 0.3 });
}

/** One-shot effect. `level` raises the pitch of a catch streak. Silent before the first gesture. */
export function playSfx(name, level = 1) {
  const c = ensure();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.005;
  const out = sfxBus;
  switch (name) {
    case 'catch': {
      const up = Math.min(10, Math.max(0, level - 1) * 2);
      [0, 4, 7, 12].forEach((d, k) => bell(out, 76 + up + d, t + k * 0.055, 0.12, 0.5));
      hiss(out, t, 0.25, 0.05, 7000, 'highpass', 0.3);
      voice(out, { type: 'sine', midi: 40, at: t, dur: 0.18, vol: 0.35, glide: 12, attack: 0.003, release: 0.15 });
      break;
    }
    case 'wrong':
      voice(out, { type: 'square', midi: 57, at: t, dur: 0.16, vol: 0.09, cutoff: 1200, attack: 0.004, release: 0.1 });
      voice(out, { type: 'square', midi: 52, at: t + 0.14, dur: 0.3, vol: 0.09, cutoff: 900, glide: 1, attack: 0.004, release: 0.25 });
      hiss(out, t, 0.12, 0.06, 900, 'lowpass');
      break;
    case 'dash': {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(500, t);
      f.frequency.exponentialRampToValueAtTime(3800, t + 0.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      s.connect(f).connect(g).connect(out);
      s.start(t, Math.random() * 0.4);
      s.stop(t + 0.3);
      break;
    }
    case 'count':
      voice(out, { type: 'triangle', midi: 81, at: t, dur: 0.09, vol: 0.18, attack: 0.002, release: 0.08 });
      hiss(out, t, 0.02, 0.06, 4000);
      break;
    case 'go':
      [57, 64, 69, 72].forEach((m) => voice(out, { type: 'sawtooth', midi: m, at: t, dur: 0.5, vol: 0.05, cutoff: 3000, filterEnv: 2000, attack: 0.004, release: 0.4, send: 0.3 }));
      hiss(out, t, 0.5, 0.08, 6000, 'highpass', 0.4);
      kick(out, t, 0.7);
      break;
    case 'heartbeat': {
      const lift = Math.max(0, 10 - level) * 0.4;
      voice(out, { type: 'sine', midi: 31 + lift, at: t, dur: 0.14, vol: 0.5, glide: 5, attack: 0.003, release: 0.12 });
      voice(out, { type: 'sine', midi: 29 + lift, at: t + 0.17, dur: 0.18, vol: 0.38, glide: 5, attack: 0.003, release: 0.15 });
      break;
    }
    case 'win': {
      const notes = [0, 0, 7, 5, 4, 2, 12];
      notes.forEach((d, k) => voice(out, { type: 'sawtooth', midi: 69 + d, at: t + k * 0.11, dur: k === 6 ? 0.9 : 0.14, vol: 0.06, cutoff: 3200, filterEnv: 1500, attack: 0.006, release: k === 6 ? 0.7 : 0.1, send: 0.35, echo: 0.3 }));
      [57, 61, 64, 69].forEach((m) => voice(out, { type: 'triangle', midi: m, at: t + 0.66, dur: 1.4, vol: 0.06, attack: 0.02, release: 1.2, send: 0.5 }));
      hiss(out, t + 0.66, 1.2, 0.07, 6500, 'highpass', 0.5);
      kick(out, t + 0.66, 0.6);
      break;
    }
    case 'lose':
      [7, 3, 0, -5].forEach((d, k) => voice(out, { type: 'triangle', midi: 64 + d, at: t + k * 0.18, dur: k === 3 ? 0.8 : 0.2, vol: 0.14, attack: 0.006, release: k === 3 ? 0.7 : 0.15, send: 0.4 }));
      break;
    case 'claim': {
      const penta = [0, 2, 4, 7, 9, 12, 14, 16];
      for (let k = 0; k < 9; k++) bell(out, 79 + penta[Math.floor(Math.random() * penta.length)], t + k * 0.07, 0.08, 0.5);
      [72, 76, 79, 84].forEach((m) => bell(out, m, t + 0.7, 0.07, 1.2));
      break;
    }
    case 'tap':
      voice(out, { type: 'sine', midi: 88, at: t, dur: 0.05, vol: 0.06, attack: 0.002, release: 0.04 });
      break;
    case 'firework':
      hiss(out, t, 0.8, 0.22, 300, 'lowpass', 0.6);
      voice(out, { type: 'sine', midi: 38, at: t, dur: 0.5, vol: 0.3, glide: 10, attack: 0.003, release: 0.45 });
      for (let k = 0; k < 14; k++) hiss(out, t + 0.15 + Math.random() * 0.7, 0.02, 0.05 + Math.random() * 0.05, 5000);
      break;
  }
}
