// audio.js — procedural WebAudio: no audio files, everything is oscillators
// and filtered noise. A soft dusk pad loops under the battle; short blips
// mark selection, steps, strikes, heals and the victory chime.

let ctx = null;
let master = null;
let muted = false;
let padNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { gain = 0.25, freq = 1200, delay = 0 } = {}) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.09, { type: 'triangle', gain: 0.12 }),
  cursor: () => tone(440, 0.05, { type: 'triangle', gain: 0.05 }),
  step: () => noiseBurst(0.07, { gain: 0.08, freq: 500 }),
  swing: () => noiseBurst(0.16, { gain: 0.2, freq: 2200 }),
  hit: () => { tone(160, 0.18, { type: 'square', gain: 0.16, slideTo: 70 }); noiseBurst(0.12, { gain: 0.2, freq: 800 }); },
  crit: () => { tone(880, 0.22, { type: 'sawtooth', gain: 0.14, slideTo: 220 }); noiseBurst(0.2, { gain: 0.3, freq: 1600 }); },
  miss: () => tone(520, 0.16, { type: 'sine', gain: 0.1, slideTo: 240 }),
  heal: () => { tone(523, 0.25, { type: 'sine', gain: 0.14 }); tone(784, 0.35, { type: 'sine', gain: 0.12, delay: 0.09 }); },
  shield: () => tone(392, 0.3, { type: 'triangle', gain: 0.16, slideTo: 587 }),
  fire: () => noiseBurst(0.5, { gain: 0.3, freq: 600 }),
  splash: () => noiseBurst(0.4, { gain: 0.28, freq: 900 }),
  death: () => tone(300, 0.5, { type: 'triangle', gain: 0.18, slideTo: 60 }),
  turn: () => { tone(440, 0.14, { type: 'triangle', gain: 0.12 }); tone(587, 0.2, { type: 'triangle', gain: 0.12, delay: 0.1 }); },
  enemyTurn: () => { tone(233, 0.2, { type: 'triangle', gain: 0.14 }); tone(175, 0.3, { type: 'triangle', gain: 0.14, delay: 0.12 }); },
  denied: () => tone(180, 0.15, { type: 'square', gain: 0.08 }),
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.16, delay: i * 0.14 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.15, delay: i * 0.17 })),
};

// A slow two-oscillator dusk pad in D minor, quiet enough to think over.
export function startAmbientPad() {
  if (!ensureAudio() || padNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  const oscs = [146.83, 220, 293.66].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'sine' : 'triangle';
    osc.frequency.value = freq;
    osc.detune.value = i * 4 - 4;
    osc.connect(filter);
    osc.start();
    return osc;
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 220;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
  filter.connect(gain).connect(master);
  padNodes = { oscs, lfo, gain };
}

export function stopAmbientPad() {
  if (!padNodes) return;
  for (const osc of padNodes.oscs) { try { osc.stop(); } catch { /* already stopped */ } }
  try { padNodes.lfo.stop(); } catch { /* already stopped */ }
  padNodes = null;
}
