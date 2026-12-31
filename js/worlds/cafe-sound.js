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
    purr: make(2.6, d => { let l = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; l += (Math.random() * 2 - 1 - l) * 0.04; d[i] = l * 1.6 * Math.pow(0.5 + 0.5 * Math.sin(6.28 * 25 * t), 2) * Math.sin(Math.PI * t / 2.6); } }),
    fire: make(9, d => { let l = 0; for (let i = 0; i < d.length; i++) { l += (Math.random() * 2 - 1 - l) * 0.02; d[i] = l * 0.35; } for (let k = 0; k < 70; k++) { const at = Math.floor(Math.random() * (d.length - 2500)), a = 0.05 + Math.random() ** 3 * 0.3, n = 200 + Math.random() * 1500; for (let i = 0; i < n; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / n * 6); } }),
  };
  const live = new Set(); let fire = null, room = null, cam = null;
  const place = (s) => { if (!cam) return; const dx = s.x - cam.position.x, dy = s.y - cam.position.y, dz = s.z - cam.position.z, r = Math.hypot(dx, dy, dz), e = cam.matrixWorld.elements; s.gain.gain.setTargetAtTime(s.vol / (1 + (r * r) / 9), ac.currentTime, 0.05); if (s.pan) s.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, (dx * e[0] + dy * e[1] + dz * e[2]) / (r + 0.5))), ac.currentTime, 0.05); };
  const spot = (buf, x, y, z, vol, loop) => { const src = ac.createBufferSource(), gain = ac.createGain(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null; src.buffer = buf; src.loop = !!loop; gain.gain.value = 0; src.connect(gain); if (pan) gain.connect(pan).connect(out); else gain.connect(out); const s = { src, gain, pan, x, y, z, vol }; if (cam) place(s); live.add(s); src.onended = () => live.delete(s); src.start(); return s; };
  let on = false, stopAt = 0;
  return {
    play(name, x, y, z, vol = 1) { if (on) spot(S[name], x, y, z, vol); },
    start() {
      on = true; clearTimeout(stopAt); out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0.8, ac.currentTime, 0.5); if (!fire) fire = spot(S.fire, -14.6, 0.5, 3, 1.1, true);
      if (ambience && !room) { room = { gain: ac.createGain() }; fetch(ambience).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(room.gain).connect(out); s.start(); }).catch(() => console.warn(`café: couldn't load "${ambience}"`)); }
    },
    stop() { on = false; out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(0, ac.currentTime, 0.4); },
    update(c) { cam = c; for (const s of live) place(s); if (room) { const p = c.position; room.gain.gain.setTargetAtTime(p.y > 4 ? 0.3 : 0.65 - Math.min(0.35, Math.hypot(p.x, p.z) * 0.025), ac.currentTime, 0.3); } },
  };
}
