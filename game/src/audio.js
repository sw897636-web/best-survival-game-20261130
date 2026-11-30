// audio.js — all of Emberfall's sound: tiny WebAudio bleeps and growls, no assets.
// The context is created lazily on the first user gesture, so the page stays
// silent (and autoplay-safe) until the player actually plays.
let ctx = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

// A soft plucked-note loop that only plays at night: sparse, low, a little tense.
const NIGHT_NOTES = [110, 0, 130.8, 0, 98, 0, 110, 0, 87.3, 0, 98, 0, 130.8, 0, 164.8, 0];

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopNightMusic();
  return muted;
}

function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, lowFreq) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.5, 900); tone(180, 0.07, 'triangle', 0.25, 0, 90); },
  rock() { noiseBurst(0.07, 0.4, 500); tone(120, 0.06, 'square', 0.12, 0, 70); },
  pickup() { tone(660, 0.09, 'sine', 0.22, 0, 990); },
  eat() { tone(300, 0.08, 'sine', 0.25, 0, 180); tone(300, 0.08, 'sine', 0.2, 0.12, 180); },
  craft() { tone(523, 0.12, 'triangle', 0.22); tone(784, 0.18, 'triangle', 0.2, 0.09); },
  fire() { noiseBurst(0.35, 0.25, 1200); tone(220, 0.3, 'sawtooth', 0.08, 0, 110); },
  swing() { noiseBurst(0.12, 0.3, 2400); },
  hitWolf() { tone(200, 0.15, 'sawtooth', 0.3, 0, 60); noiseBurst(0.1, 0.35, 700); },
  hurt() { tone(140, 0.25, 'sawtooth', 0.35, 0, 55); },
  growl() { tone(70, 0.7, 'sawtooth', 0.22, 0, 48); tone(93, 0.5, 'sawtooth', 0.12, 0.1, 60); },
  denied() { tone(160, 0.12, 'square', 0.15, 0, 120); },
  dawn() { tone(392, 0.25, 'triangle', 0.2); tone(523, 0.25, 'triangle', 0.2, 0.18); tone(659, 0.4, 'triangle', 0.2, 0.36); },
  dusk() { tone(330, 0.3, 'triangle', 0.18); tone(262, 0.4, 'triangle', 0.18, 0.22); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.22, i * 0.16)); },
  lose() { [330, 262, 196, 131].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, i * 0.2)); },
};

export function startNightMusic() {
  if (!ctx || muted || musicTimer) return;
  musicStep = 0;
  musicTimer = window.setInterval(() => {
    if (muted || !ctx) { stopNightMusic(); return; }
    const f = NIGHT_NOTES[musicStep % NIGHT_NOTES.length];
    musicStep++;
    if (f > 0) tone(f, 0.9, 'sine', 0.07);
  }, 420);
}

export function stopNightMusic() {
  if (musicTimer) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}
