// =====================================================================
//  THE SHOW: the film on the screen, the order everything happens in,
//  and the sounds (curtain, crunching, sipping, clapping, whistling).
// =====================================================================
import * as THREE from 'three';
import { drawTex, clamp, smooth } from './cafe-parts.js';
import { glow, SCREEN } from './cinema-parts.js';

export const SCRIPT = '"Cinema Script", "Snell Roundhand", "Brush Script MT", cursive', SERIF = 'Georgia, "Times New Roman", serif';
export function lines(g, text, width) { const out = []; for (const para of String(text).split('\n')) { let l = ''; for (const w of para.split(/\s+/)) { if (l && g.measureText(l + ' ' + w).width > width) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } out.push(l); } return out; }

// ---------- the pictures ----------
const loadImage = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => { console.warn(`cinema: couldn't load "${src}", check the name in content.js`); ok(null); }; im.src = src; });
function average(c) { const s = document.createElement('canvas'); s.width = s.height = 8; const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data, o = [0, 0, 0]; for (let i = 0; i < 256; i += 4) for (let k = 0; k < 3; k++) o[k] += Math.pow(d[i + k] / 255, 2.2) / 64; return new THREE.Color(...o); }
function subtitle(note) {   // the note, under the picture, as big as it can be; long notes get a taller strip
  let out; for (const [band, least] of [[0.15, 104], [0.21, 84], [0.28, 40]]) {
    out = { band }; out.map = drawTex(2048, Math.round(2048 * band * SCREEN.h / SCREEN.w), (g, w, h) => { let size = 124, l; const fit = () => { g.font = `italic 500 ${size}px ${SERIF}`; l = lines(g, note, w - 160); return l.length * size * 1.16 <= h - 14; }; while (!fit() && size > 40) size -= 2; out.size = size; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 14; g.fillStyle = '#fff3d6'; l.forEach((s, i) => { const y = h / 2 + (i - (l.length - 1) / 2) * size * 1.16 + size * 0.3; g.fillText(s, w / 2, y); g.fillText(s, w / 2, y); }); });
    if (out.size >= least) break; out.map.dispose();
  } return out;
}
const sample = i => drawTex(1500, 1000, (g, w, h) => { const c = [['#f7c59f', '#c8553d'], ['#bfd7ea', '#5b7fa6'], ['#f3d1dc', '#a85c7a'], ['#d9e4c1', '#6f8f5a'], ['#ffe5a8', '#d08c3c']][i % 5], r = g.createLinearGradient(0, 0, w, h); r.addColorStop(0, c[0]); r.addColorStop(1, c[1]); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,16,10,.8)'; g.textAlign = 'center'; g.font = `96px ${SCRIPT}`; g.fillText('your photo here', w / 2, h / 2); g.font = `italic 52px ${SERIF}`; g.fillText(`picture ${i + 1}`, w / 2, h / 2 + 90); });
export async function loadFilm(list, progress) {
  const film = []; if (!list.length) { for (let i = 0; i < 5; i++) { const t = sample(i); film.push({ map: t, aspect: 1.5, text: subtitle(['your note goes here, as a subtitle', 'each picture stays for three and a half seconds', 'and then the next one comes by itself', 'the lights in the hall change with every picture', 'add yours in content.js'][i]), colour: average(t.image) }); } return film; }
  for (const [i, { photo, note }] of list.entries()) { progress?.(i / list.length); const im = await loadImage(photo); if (!im) continue; const k = Math.min(1, 1800 / Math.max(im.width, im.height)), t = drawTex(Math.round(im.width * k), Math.round(im.height * k), (g, w, h) => g.drawImage(im, 0, 0, w, h)); film.push({ map: t, aspect: im.width / im.height, text: note ? subtitle(note) : null, colour: average(t.image) }); }
  return film;
}
export const card = (title, small) => drawTex(2048, 1103, (g, w, h) => {   // "Thank you"
  const r = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.62); r.addColorStop(0, '#5a0f1c'); r.addColorStop(1, '#12030a'); g.fillStyle = r; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d9ad5c'; for (const [m, l] of [[60, 6], [82, 2]]) { g.lineWidth = l; g.strokeRect(m, m, w - 2 * m, h - 2 * m); } for (const x of [82, w - 82]) for (const y of [82, h - 82]) { g.fillStyle = '#12030a'; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.lineWidth = 3; g.beginPath(); g.arc(x, y, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, 16, 0, 7); g.stroke(); }
  g.textAlign = 'center'; let size = 330; do { g.font = `${size}px ${SCRIPT}`; size -= 6; } while (g.measureText(title).width > w - 420 && size > 60); const y = h / 2 + size * (small ? 0.18 : 0.3), q = g.createLinearGradient(0, y - size, 0, y + 40); q.addColorStop(0, '#fff2c4'); q.addColorStop(0.55, '#e8bb62'); q.addColorStop(1, '#b57f2d'); g.fillStyle = q; g.shadowColor = 'rgba(255,190,90,.55)'; g.shadowBlur = 46; g.fillText(title, w / 2, y); g.shadowBlur = 0;
  for (const s of [-1, 1]) { g.strokeStyle = '#d9ad5c'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2 + s * 30, y + 130); g.bezierCurveTo(w / 2 + s * 180, y + 80, w / 2 + s * 260, y + 190, w / 2 + s * 460, y + 126); g.stroke(); } g.fillStyle = '#e8bb62'; g.beginPath(); g.arc(w / 2, y + 126, 10, 0, 7); g.fill(); if (small) { g.fillStyle = '#f3dcae'; g.font = `italic 62px ${SERIF}`; g.fillText(small, w / 2, y + 235); }
});

export function makeScreen(exposure) {
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const clear = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); clear.needsUpdate = true;
  const u = { uA: { value: blank }, uB: { value: blank }, uTA: { value: clear }, uTB: { value: clear }, uSA: { value: new THREE.Vector4(1, 0, 0, 0) }, uSB: { value: new THREE.Vector4(1, 0, 0, 0) }, uMix: { value: 0 }, uOn: { value: 0 }, uTime: { value: 0 }, uExp: { value: exposure }, uHouse: glow.uHouse };
  // u?S = (shape of the picture, seconds it has been showing, height of the note, fills the screen)
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `
    uniform sampler2D uA,uB,uTA,uTB; uniform vec4 uSA,uSB; uniform float uMix,uOn,uTime,uExp,uHouse; varying vec2 vUv; const float R=${(SCREEN.w / SCREEN.h).toFixed(4)};
    vec3 soft(sampler2D t, vec2 p){ vec3 c=vec3(0.); for(int i=0;i<9;i++) c+=texture2D(t,p+vec2(float(i/3)-1.,mod(float(i),3.)-1.)*.03,5.).rgb; return c/9.; }
    vec3 pic(sampler2D t, sampler2D n, vec4 s, vec2 v){
      if (s.w>.5) return texture2D(t,(v-.5)*(1.-.012*s.y)+.5).rgb;
      float band=s.z; vec2 b=(v-.5)*(s.x>R?vec2(R/s.x,1.):vec2(1.,s.x/R))*.86+.5; vec3 c=soft(t,b)*.3*(1.-.5*pow(length(v-.5)*1.3,2.));
      vec2 area=vec2(R*.985,1.-band-.03), size=s.x>area.x/area.y?vec2(area.x,area.x/s.x):vec2(area.y*s.x,area.y); vec2 q=(v-vec2(.5,band+.012+area.y*.5))*vec2(R,1.)/size;
      vec2 e=abs(q)-.5; float d=max(e.x*size.x,e.y*size.y); c*=1.-.55*exp(-max(d,0.)*34.); vec2 z=q*(1.-.013*s.y)+.5; vec3 im=texture2D(t,z,-.5).rgb; c=mix(im,c,smoothstep(-.0012,.0012,d));
      if (band>0.) { c*=mix(.42,1.,smoothstep(band-.02,band+.03,v.y)*1.); if (d<0.) c=im; vec4 w=texture2D(n,vec2((v.x-.5)*1.+.5,v.y/band),-.6); c=mix(c,w.rgb/max(w.a,.001),w.a*smoothstep(.15,.6,s.y)); }
      return c; }
    // the screen's own colours would be washed out by the "film look" of the page, so this undoes it first
    vec3 undo(vec3 c){ c=mat3(0.643038,0.059269,0.005962,0.311187,0.931436,0.063929,0.045775,0.009295,0.930118)*c; c=clamp(c,.0,.9); vec3 a=1.-.983729*c, b=.0245786-.432951*c, k=-(.000090537+.238081*c); vec3 v=(-b+sqrt(max(b*b-4.*a*k,0.)))/(2.*a); return max(vec3(0.),mat3(1.764741,-0.147028,-0.036337,-0.675778,1.160252,-0.162436,-0.088963,-0.013224,1.198773)*v)*.6/uExp; }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
    void main(){ vec3 c=pic(uA,uTA,uSA,vUv); if(uMix>0.) c=mix(c,pic(uB,uTB,uSB,vUv),uMix);
      c*=.985+.015*sin(uTime*41.)*sin(uTime*13.); c+=(h(floor(vUv*vec2(900.,480.))+fract(uTime)*77.)-.5)*.05*c; vec2 e=min(vUv,1.-vUv)*vec2(R,1.); c*=smoothstep(0.,.012,min(e.x,e.y));
      gl_FragColor=vec4(undo(clamp(c*.96,0.,1.))*uOn+vec3(.09,.08,.075)*uHouse*(1.-uOn),1.); }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), mat); mesh.position.set(0, SCREEN.y, SCREEN.z); mesh.frustumCulled = false; return { mesh, u, blank, clear };
}

// ---------- the running order ----------
// closed -> opening -> dimming -> film -> thanks -> closing -> clapping -> again
export class Show {
  constructor({ film, thanks, screen, seconds, sounds, music }) { Object.assign(this, { film, thanks, screen, seconds, sounds, music }); this.state = 'closed'; this.t = 0; this.curtain = 0; this.house = 1; this.sign = 1; this.i = -1; this.clap = 0; this.colour = new THREE.Color(); }
  get busy() { return !['closed', 'again'].includes(this.state); }
  go(state) { this.state = state; this.t = 0; }
  start() { if (this.busy) return; this.go('opening'); this.sounds.curtain(5.6); }
  stop() { this.go('closed'); this.curtain = 0; this.house = 1; this.sign = 1; this.clap = 0; this.i = -1; this.screen.u.uOn.value = 0; this.sounds.hush(); }
  put(slide, full) { const u = this.screen.u, first = this.i < 0; u.uA.value = u.uB.value; u.uTA.value = u.uTB.value; u.uSA.value.copy(u.uSB.value); if (first) { u.uA.value = this.screen.blank; u.uSA.value.set(1, 0, 0, 1); } u.uB.value = slide.map; u.uTB.value = slide.text?.map || this.screen.clear; u.uSB.value.set(slide.aspect || 1, 0, slide.text?.band || 0, full ? 1 : 0); this.mixT = 0; this.now = slide; }
  update(t, dt) {
    this.t += dt; const u = this.screen.u, ease = (a, b, k) => a + (b - a) * k, T = this.t; this.moving = 0;
    if (this.state === 'opening') { this.sign = 1 - smooth(0, 1.1, T); const k = smooth(0.9, 6.3, T); this.moving = Math.sin(clamp((T - 0.9) / 5.4, 0, 1) * Math.PI); this.curtain = k; if (T > 6.3) { this.go('dimming'); this.music.stop(); this.from = this.house; } }
    else if (this.state === 'dimming') { this.house = ease(this.from, 0.05, smooth(0, 3, T)); u.uOn.value = smooth(2, 3.2, T); if (T > 3.3 && (this.music.ready() || T > 9)) { this.go('film'); this.i = -1; this.next(); this.music.film(); } }
    else if (this.state === 'film') { if (T >= this.seconds) { this.t -= this.seconds; if (this.i + 1 < this.film.length) this.next(); else { this.go('thanks'); this.put(this.thanks, true); } } }
    else if (this.state === 'thanks') { if (T > 5) { this.go('closing'); this.sounds.curtain(5); this.music.stop(); } }
    else if (this.state === 'closing') { this.curtain = 1 - smooth(0.2, 5, T); this.moving = -Math.sin(clamp((T - 0.2) / 4.8, 0, 1) * Math.PI); this.house = ease(0.05, 0.4, smooth(2.6, 5.6, T)); u.uOn.value = 1 - smooth(3.6, 4.8, T); if (T > 4.1 && !this.clapped) { this.clapped = true; this.sounds.applause(); } this.clap = smooth(4.1, 4.9, T); if (T > 5.6) this.go('clapping'); }
    else if (this.state === 'clapping') { this.clap = 1 - smooth(6.2, 7.6, T); this.sign = smooth(4.5, 6.5, T); if (T > 7.2) { this.clapped = false; this.go('again'); this.music.world(); } }
    if (this.now && u.uOn.value > 0) { this.mixT = (this.mixT || 0) + dt; u.uMix.value = smooth(0, 0.55, this.mixT); u.uSB.value.y += dt; u.uSA.value.y += dt; } u.uTime.value = t;
    if (this.state === 'dimming' || !this.now) this.colour.setRGB(0.2, 0.19, 0.17); else { const c = this.now.colour, k = Math.min(1, dt * 5); this.colour.r += (c.r + 0.03 - this.colour.r) * k; this.colour.g += (c.g + 0.03 - this.colour.g) * k; this.colour.b += (c.b + 0.03 - this.colour.b) * k; }
    glow.uFilm.value.copy(this.colour).multiplyScalar(u.uOn.value * (0.96 + 0.04 * Math.sin(t * 17) * Math.sin(t * 7.3)) * 1.55);
  }
  next() { this.put(this.film[this.i + 1]); this.i++; }
  resetFilm() { const u = this.screen.u; this.now = null; this.i = -1; u.uB.value = this.screen.blank; u.uTB.value = this.screen.clear; u.uMix.value = 0; u.uSB.value.set(1, 0, 0, 1); u.uA.value = this.screen.blank; u.uTA.value = this.screen.clear; u.uSA.value.set(1, 0, 0, 1); }
}

// ---------- sounds, all made here ----------
export function makeSounds(ac) {
  if (!ac) { const no = () => {}; return { curtain: no, crunch: no, sip: no, applause: no, hush: no, clink: no }; }
  const R = ac.sampleRate, out = ac.createGain(); out.connect(ac.destination); let live = [];
  const noise = (() => { const b = ac.createBuffer(1, R * 2, R), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const ok = () => ac.state === 'running', hiss = (t, len, type, f0, f1, q, vol, shape) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); for (const [k, v] of shape) g.gain.linearRampToValueAtTime(Math.max(0.0001, v * vol), t + k * len); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.05); live.push(s); if (live.length > 60) live = live.slice(-40); return g; };
  let crowd; const makeCrowd = () => {   // about seventy people clapping, each at their own pace, with a few whistles
    const len = 8.2, n = Math.floor(R * len), b = ac.createBuffer(2, n, R), L = b.getChannelData(0), Q = b.getChannelData(1), kinds = [];
    for (let k = 0; k < 9; k++) { const m = Math.floor(R * 0.055), c = new Float32Array(m), f = 750 + Math.random() * 1300, w = 6.283 * f / R, rr = 0.955, a1 = 2 * rr * Math.cos(w), a2 = rr * rr; let y1 = 0, y2 = 0; for (let i = 0; i < m; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-i / R * 95), y = x + a1 * y1 - a2 * y2; y2 = y1; y1 = y; c[i] = (y * 0.16 + x * 0.22) * Math.min(1, i / 12); } kinds.push(c); }
    for (let p = 0; p < 72; p++) { const c = kinds[p % 9], pan = Math.random(), far = 0.35 + Math.random() * 0.65, beat = 0.19 + Math.random() * 0.13; let t = Math.random() * 0.9; const end = 5.2 + Math.random() * 2.6; while (t < end) { const at = Math.floor(t * R), v = far * (0.7 + Math.random() * 0.5) * 0.17 * Math.min(1, t / 0.7 + 0.25) * clamp((end + 0.4 - t) / 1.8, 0, 1); for (let i = 0; i < c.length && at + i < n; i++) { L[at + i] += c[i] * v * (1 - pan * 0.7); Q[at + i] += c[i] * v * (0.3 + pan * 0.7); } t += beat * (0.93 + Math.random() * 0.14); } }
    // whistles: "fweet-fweeew"
    for (const [t0, pan, k] of [[0.9, 0.25, 1], [2.3, 0.8, 1.13], [3.5, 0.45, 0.92], [4.9, 0.7, 1.06]]) for (const [o, d, f0, f1, f2] of [[0, 0.24, 1500, 2300, 2450], [0.34, 0.62, 1700, 2700, 1350]]) { let ph = 0; const at = Math.floor((t0 + o) * R), m = Math.floor(d * R); for (let i = 0; i < m && at + i < n; i++) { const x = i / m, f = (x < 0.45 ? f0 + (f1 - f0) * smooth(0, 0.45, x) : f1 + (f2 - f1) * smooth(0.45, 1, x)) * k; ph += 6.28318 * f / R; const v = Math.sin(ph) * Math.min(1, x * 9, (1 - x) * 5) * 0.05 + (Math.random() - 0.5) * 0.006; L[at + i] += v * (1 - pan * 0.7); Q[at + i] += v * (0.3 + pan * 0.7); } }
    return b;
  };
  return {
    prepare() { crowd ||= makeCrowd(); },
    curtain(len) { if (!ok()) return; const t = ac.currentTime + 0.3; hiss(t, len, 'lowpass', 380, 300, 0.4, 0.13, [[0.12, 1], [0.8, 0.8], [1, 0]]); hiss(t, len, 'bandpass', 2300, 1900, 0.7, 0.018, [[0.15, 1], [0.8, 0.7], [1, 0]]); },
    crunch() { if (!ok()) return; const t0 = ac.currentTime + 0.42; for (let i = 0; i < 6; i++) { const t = t0 + i * 0.17 + Math.random() * 0.05; for (let k = 0; k < 4; k++) hiss(t + k * 0.017 + Math.random() * 0.01, 0.025, 'bandpass', 1400 + Math.random() * 2600, 900 + Math.random() * 900, 1.4, 0.34 * (1 - i * 0.12), [[0.1, 1], [1, 0]]); } },
    sip() { if (!ok()) return; const t = ac.currentTime + 0.62; const g = hiss(t, 1.05, 'bandpass', 700, 1500, 3.2, 0.4, [[0.12, 0.8], [0.7, 1], [0.92, 0.7], [1, 0]]); const l = ac.createOscillator(), a = ac.createGain(); l.frequency.setValueAtTime(17, t); l.frequency.linearRampToValueAtTime(27, t + 1); a.gain.value = 0.06; l.connect(a).connect(g.gain); l.start(t); l.stop(t + 1); for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), v = ac.createGain(), s = t + 1.35 + i * 0.09; o.frequency.setValueAtTime(3100 + i * 420, s); v.gain.setValueAtTime(0.012, s); v.gain.exponentialRampToValueAtTime(0.0001, s + 0.16); o.connect(v).connect(out); o.start(s); o.stop(s + 0.2); } },
    applause() { if (!ok()) return; crowd ||= makeCrowd(); const s = ac.createBufferSource(); s.buffer = crowd; const g = ac.createGain(); g.gain.value = 0.85; s.connect(g).connect(out); s.start(); live.push(s); },
    hush() { const g = out.gain, now = ac.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.8); const old = live; live = []; setTimeout(() => { for (const s of old) try { s.stop(); } catch (e) { /* already finished */ } g.cancelScheduledValues(0); g.value = 1; }, 900); },
  };
}
