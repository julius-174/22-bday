// =====================================================================
//  THE BEAT: listens to the whole club song once (while the loading bar is
//  up), works out its tempo and where every beat falls, and then tells the
//  dancers, lights and screens where in the music we are.
// =====================================================================
import { clamp } from './cafe-parts.js';

const RATE = 100;   // envelope samples per second
export function analyse(buf) {
  const sr = buf.sampleRate, hop = Math.floor(sr / RATE), chans = [...Array(Math.min(2, buf.numberOfChannels))].map((_, i) => buf.getChannelData(i)), n = Math.floor(buf.length / hop), low = new Float32Array(n), all = new Float32Array(n);
  const k = 1 - Math.exp(-6.28318 * 150 / sr); let y = 0, z = 0;
  for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let j = i * hop; j < (i + 1) * hop; j++) { let x = chans[0][j]; if (chans[1]) x = (x + chans[1][j]) * 0.5; y += (x - y) * k; z += (y - z) * k; a += z * z; b += x * x; } low[i] = Math.sqrt(a / hop); all[i] = Math.sqrt(b / hop); }
  const flux = new Float32Array(n); let mean = 0; for (let i = 2; i < n; i++) { flux[i] = Math.max(0, low[i] - low[i - 2]) + 0.35 * Math.max(0, all[i] - all[i - 2]); mean += flux[i]; } mean /= n || 1; for (let i = 0; i < n; i++) flux[i] -= mean;
  // tempo: the gap between beats at which the song looks most like itself
  let best = 0, period = 0.5; const from = Math.floor(n * 0.15), to = Math.min(n, from + RATE * 90), at = l => { const f = Math.floor(l), q = l - f; let s = 0; for (let i = from; i + f + 1 < to; i += 1) s += flux[i] * (flux[i + f] * (1 - q) + flux[i + f + 1] * q); return s; };
  for (let bpm = 78; bpm <= 178; bpm += 0.5) { const l = 60 / bpm * RATE, s = (at(l) + 0.6 * at(l * 2) + 0.4 * at(l * 4)) * Math.exp(-0.5 * Math.pow(Math.log2(bpm / 122) / 0.55, 2)); if (s > best) { best = s; period = 60 / bpm; } }
  for (const step of [0.1, 0.02]) { let b0 = -1e9, p0 = period; for (let i = -6; i <= 6; i++) { const bpm = 60 / period + i * step, l = 60 / bpm * RATE, s = at(l * 4) + at(l * 8) + at(l * 16); if (s > b0) { b0 = s; p0 = 60 / bpm; } } period = p0; }
  // a fast song can look like one at half its speed: if the beats don't line up, try twice as fast
  const tidy = per => { let c = 0, s = 0, sum = 0; for (let i = from; i < Math.min(to, from + RATE * 30); i++) { const a = 6.28318 * i / RATE / per, f = Math.max(0, flux[i]); c += Math.cos(a) * f; s += Math.sin(a) * f; sum += f; } return Math.hypot(c, s) / (sum || 1); };
  if (120 / period < 190 && tidy(period) < 0.15 && tidy(period / 2) > 0.3) period /= 2;
  // the beats can drift a little against a fixed clock, so their position is measured again every two seconds
  const step = 2, marks = Math.max(2, Math.ceil(n / RATE / step) + 1), phase = new Float32Array(marks), loud = new Float32Array(marks); let last = 0, sure = false;
  for (let m = 0; m < marks; m++) { let c = 0, s = 0, e = 0, q = 0, sum = 0; for (let i = Math.max(0, (m * step - 5) * RATE | 0); i < Math.min(n, (m * step + 5) * RATE); i++) { const a = 6.28318 * i / RATE / period, f = Math.max(0, flux[i]); c += Math.cos(a) * f; s += Math.sin(a) * f; sum += f; e += all[i]; q++; } let p = Math.atan2(s, c) / 6.28318; if (Math.hypot(c, s) < sum * 0.12) p = last; else if (!sure) sure = true; else p = last + (((p - last + 0.5) % 1) + 1) % 1 - 0.5; phase[m] = last = p; loud[m] = e / (q || 1); }
  const top = [...loud].sort((a, b) => b - a)[Math.floor(marks * 0.1)] || 1, peak = low.reduce((a, b) => Math.max(a, b), 1e-4);
  return { period, bpm: 60 / period, duration: buf.duration, pick(t) { const x = clamp(t / step, 0, marks - 1.001), i = Math.floor(x), k2 = x - i, w = t * RATE, j = clamp(Math.floor(w), 0, n - 1); return { beats: t / period - (phase[i] + (phase[i + 1] - phase[i]) * k2), energy: clamp((loud[i] + (loud[i + 1] - loud[i]) * k2) / top, 0, 1), bass: clamp(low[j] / peak, 0, 1) }; } };
}
export class Beat {   // with no song (or before it starts) it keeps a steady 122 beats a minute
  constructor(song) { this.song = song; this.beats = 0; this.energy = 0.75; this.kick = 0; this.bass = 0; }
  update(dt, time) {
    const s = this.song; let want = null; if (s && time !== null && time >= 0) { const q = s.pick(time % s.duration); want = q.beats; this.energy += (q.energy - this.energy) * Math.min(1, dt * 1.5); this.bass = q.bass; } else this.energy += (0.75 - this.energy) * Math.min(1, dt);
    const before = Math.floor(this.beats); this.beats += dt / (s ? s.period : 60 / 122);
    if (want !== null) { let e = (want - this.beats) % 1; if (e > 0.5) e -= 1; if (e < -0.5) e += 1; this.beats += e * Math.min(1, dt * 6); }   // slide into step rather than jump
    if (Math.floor(this.beats) > before) this.kick = 1; else this.kick *= Math.exp(-dt * 5.5); if (want === null) this.bass = this.kick * 0.7;
  }
}
