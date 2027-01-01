// =====================================================================
//  CAFÉ SOUNDS: small sounds made in code (bell, cups, steam, fire, purr),
//  each coming from its own place in the room. The café SONG is separate:
//  it's set in content.js, under music.
// =====================================================================
export function cafeSounds(ctx, ambience) {
  const ac = ctx.audio, rate = ac.sampleRate, out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
  const make = (len, fn) => { const b = ac.createBuffer(1, Math.floor(len * rate), rate), d = b.getChannelData(0); fn(d); return b; };
  const ringing = (parts, len) => make(len, d => { for (let i = 0; i < d.length; i++) { const t = i / rate; let v = 0; for (const [f, a, k] of parts) v += Math.sin(6.2832 * f * t) * a * Math.exp(-t * k); d[i] = v * Math.min(1, t * 900); } });
  const S = {
    bell: ringing([[2093, 0.16, 3], [4210, 0.09, 5], [5630, 0.05, 7], [2101, 0.1, 2.6]], 2.2),
    clink: ringing([[3340, 0.1, 22], [5210, 0.06, 30], [7480, 0.04, 42]], 0.35),
    hiss: make(2.4, d => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, w = Math.random() * 2 - 1; l += (w - l) * 0.35; d[i] = (w - l) * 0.12 * Math.min(1, t * 4) * Math.min(1, (2.4 - t) * 2); } }),
    fire: make(9, d => { let l = 0; for (let i = 0; i < d.length; i++) { l += (Math.random() * 2 - 1 - l) * 0.02; d[i] = l * 0.35; } for (let k = 0; k < 70; k++) { const at = Math.floor(Math.random() * (d.length - 2500)), a = 0.05 + Math.random() ** 3 * 0.3, n = 200 + Math.random() * 1500; for (let i = 0; i < n; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / n * 6); } }),
  };
  const live = new Set(); let fire = null, room = null, cam = null;
  const place = (s) => { if (!cam) return; const dx = s.x - cam.position.x, dy = s.y - cam.position.y, dz = s.z - cam.position.z, r = Math.hypot(dx, dy, dz), e = cam.matrixWorld.elements; s.gain.gain.setTargetAtTime(s.vol / (1 + (r * r) / 9), ac.currentTime, 0.05); if (s.pan) s.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, (dx * e[0] + dy * e[1] + dz * e[2]) / (r + 0.5))), ac.currentTime, 0.05); };
  const spot = (buf, x, y, z, vol, loop) => { const src = ac.createBufferSource(), gain = ac.createGain(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null; src.buffer = buf; src.loop = !!loop; gain.gain.value = 0; src.connect(gain); if (pan) gain.connect(pan).connect(out); else gain.connect(out); const s = { src, gain, pan, x, y, z, vol }; if (cam) place(s); live.add(s); src.onended = () => live.delete(s); src.start(); return s; };
  let on = false, stopAt = 0, purring = null, purrBuf = null;
  // a real recording is used if there is one: put it in the sounds folder as purr.mp3
  fetch('sounds/purr.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { purrBuf = b; }).catch(() => {});
  return {
    purr(x, y, z) { if (!on) return; purrBuf ||= purrSound(ac); const now = ac.currentTime; if (purring && now < purring.end - 1.5) return;
      const s = spot(purrBuf, x, y, z, 1.5, purrBuf.duration < 10), g = ac.createGain(); s.gain.disconnect(); s.gain.connect(g); if (s.pan) g.connect(s.pan); else g.connect(out); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 0.7); g.gain.setValueAtTime(1, now + 8.5); g.gain.linearRampToValueAtTime(0, now + 11.5); s.src.stop(now + 11.6); purring = { end: now + 11.5 }; },
    play(name, x, y, z, vol = 1) { if (on) spot(S[name], x, y, z, vol); },
    start() {
      on = true; clearTimeout(stopAt); out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0.8, ac.currentTime, 0.5); if (!fire) fire = spot(S.fire, -14.6, 0.5, 3, 1.1, true);
      if (ambience && !room) { room = { gain: ac.createGain() }; fetch(ambience).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(room.gain).connect(out); s.start(); }).catch(() => console.warn(`café: couldn't load "${ambience}"`)); }
    },
    stop() { on = false; out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, 0.4); },
    update(c) { cam = c; for (const s of live) place(s); if (room) { const p = c.position; room.gain.gain.setTargetAtTime(p.y > 4 ? 0.3 : 0.65 - Math.min(0.35, Math.hypot(p.x, p.z) * 0.025), ac.currentTime, 0.3); } },
  };
}

// A purr: about 26 soft throat flutters a second, going on while she breathes in and out.
// Breathing out is lower and fuller, breathing in a little quicker, lighter and airier.
function purrSound(ac) {
  const R = ac.sampleRate, out = 1.35, inn = 1.05, cycle = out + inn, N = Math.floor(R * cycle * 4), b = ac.createBuffer(1, N, R), d = b.getChannelData(0), ring = [[115, 45, 0.6], [210, 60, 1], [350, 90, 0.8], [590, 150, 0.42], [980, 260, 0.17], [1700, 500, 0.06]];   // [pitch, width, loudness] of the chest and throat (kept high enough for laptop speakers)
  const ex = new Float32Array(N); let next = 0;
  while (next < N) { const t = next / R, c = t % cycle, ina = c > out, k = ina ? (c - out) / inn : c / out, env = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, k))), 0.45) * (ina ? 0.62 : 1), len = Math.floor(R * 0.009), v = env * (0.85 + Math.random() * 0.3); for (let i = 0; i < len && next + i < N; i++) { const q = i / len; ex[next + i] += v * (Math.sin(Math.PI * 2 * q) * (1 - q) + (Math.random() * 2 - 1) * 1.1 * (1 - q)); } next += Math.floor(R / ((ina ? 28.5 : 25.5) * (0.975 + Math.random() * 0.05))); }
  for (const [f, w, a] of ring) { const r = Math.exp(-Math.PI * w / R), k1 = 2 * r * Math.cos(6.28318 * f / R), k2 = -r * r, o = new Float32Array(N); let y1 = 0, y2 = 0, sum = 0; for (let i = 0; i < N; i++) { const y = ex[i] + k1 * y1 + k2 * y2; o[i] = y - y2; sum += o[i] * o[i]; y2 = y1; y1 = y; } const g = a * 0.1 / Math.sqrt(sum / N); for (let i = 0; i < N; i++) d[i] += o[i] * g; }
  let l = 0, l2 = 0; for (let i = 0; i < N; i++) { const c = (i / R) % cycle, ina = c > out, k = ina ? (c - out) / inn : c / out, w = Math.random() * 2 - 1; l += (w - l) * 0.3; l2 += (l - l2) * 0.05; d[i] += (l - l2) * Math.pow(Math.sin(Math.PI * k), 1.4) * (ina ? 0.03 : 0.017); }   // her breath
  let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < N; i++) d[i] *= 0.8 / top; return b;
}
