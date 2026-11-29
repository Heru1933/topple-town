// Topple Town — procedural sound. No audio files: every thud, creak and
// chime is synthesised with the Web Audio API when the player does something.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function burst(freq, dur, gain, type = 'sine', slideTo = null) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain, lowFreq) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

// A heavy piece landing: low thump, louder the harder it fell.
export function thud(strength) {
  const s = Math.min(1, Math.max(0.05, strength));
  noiseBurst(0.14, 0.25 * s, 300);
  burst(90, 0.16, 0.3 * s, 'sine', 45);
}

// Wood snapping under load.
export function crack() {
  noiseBurst(0.07, 0.3, 2400);
  burst(320, 0.08, 0.14, 'square', 120);
}

// A joint straining before it gives way.
export function creak() {
  burst(140, 0.35, 0.08, 'sawtooth', 90);
}

export function pluck() {
  burst(520, 0.09, 0.12, 'triangle', 660);
}

export function quakeRumble() {
  noiseBurst(0.9, 0.22, 160);
  burst(55, 0.9, 0.2, 'sine', 38);
}

export function winChime() {
  [523, 659, 784, 1047].forEach((f, i) => {
    setTimeout(() => burst(f, 0.5, 0.16, 'triangle'), i * 110);
  });
}

export function loseThud() {
  burst(160, 0.5, 0.2, 'sawtooth', 60);
}
