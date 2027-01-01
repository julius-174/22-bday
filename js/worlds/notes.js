// =====================================================================
//  NOTES you can read without clicking: a paper card that grows with the
//  text. Short notes get a small card, long letters a big one; the writing
//  always stays the same comfortable size.
// =====================================================================
import * as THREE from 'three';
import { drawTex } from './cafe-parts.js';

const HAND = '"Booth Hand", "Segoe Print", "Bradley Hand", cursive', FONT = 50, LEAD = 1.16, PAD = 54, PX = 0.00135;   // PX = metres for one dot of the picture
export const fontReady = (async () => { try { await document.fonts.load('600 40px "Booth Hand"'); } catch (e) { /* the fallback is fine */ } })();
const wrap = (g, text, w) => { const out = []; for (const para of String(text).split('\n')) { let l = ''; for (const word of para.split(/\s+/)) { if (l && g.measureText(l + ' ' + word).width > w) { out.push(l); l = word; } else l = l ? l + ' ' + word : word; } out.push(l); } return out; };
// draws the card. maxW / maxH in metres; gives back the picture and its real size
export function noteCard(text, { maxW = 1.5, maxH = 1.9, minW = 0.42, shape = 1.25, size = 1, style = 'card' } = {}) {
  maxW /= size; maxH /= size; minW /= size;
  const g = document.createElement('canvas').getContext('2d'); g.font = `600 ${FONT}px ${HAND}`; let k = 1, w, lines, h;
  const fit = scale => { const top = maxW / PX / scale - 2 * PAD; for (let t = minW / PX - 2 * PAD; ; t = Math.min(top, t + 50)) { lines = wrap(g, text, t); h = lines.length * FONT * LEAD + 2 * PAD; w = t + 2 * PAD; if (h * shape <= w || t >= top) break; } return h * PX * scale <= maxH; };
  while (!fit(k) && k > 0.08) k *= 0.96;
  const wide = Math.max(...lines.map(l => g.measureText(l).width)); w = Math.max(wide + 2 * PAD, minW / PX); const q = Math.min(1, 2048 / Math.max(w, h));
  const map = drawTex(Math.ceil(w * q), Math.ceil(h * q), c => { c.scale(q, q); if (style === 'plaque') { const r = c.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#fffaf0'); r.addColorStop(1, '#f6e9d2'); c.fillStyle = r; c.fillRect(0, 0, w, h); c.strokeStyle = '#b08a45'; c.lineWidth = 3; c.strokeRect(18, 18, w - 36, h - 36); } else { c.beginPath(); c.roundRect(5, 5, w - 10, h - 10, 20); const r = c.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#fffaf0'); r.addColorStop(1, '#f8ead0'); c.fillStyle = r; c.fill(); c.strokeStyle = 'rgba(190,140,80,.65)'; c.lineWidth = 4; c.stroke(); } c.fillStyle = '#3c2a1c'; c.font = `600 ${FONT}px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * FONT * LEAD)); });
  return { map, w: w * PX * k * size, h: h * PX * k * size };
}

const shadow = (w, h) => drawTex(Math.ceil((w + 0.16) * 200), Math.ceil((h + 0.16) * 200), (g, W, H) => { g.shadowColor = 'rgba(70,38,12,.75)'; g.shadowBlur = 15; g.fillStyle = '#5a3616'; g.beginPath(); g.roundRect(17, 17, W - 34, H - 34, 8); g.fill(); });
// a note fixed flat on a wall, in the free space it is given (w, h in metres). It faces +z and its middle is at 0,0
export function wallNote(text, w, h, { size = 2, bright = 0.92, style = 'card' } = {}) {
  const card = noteCard(text, { maxW: w, maxH: h, minW: Math.min(0.5, w), shape: 0.95, size, style }), m = new THREE.Mesh(new THREE.PlaneGeometry(card.w, card.h), new THREE.MeshBasicMaterial({ map: card.map, transparent: style === 'card', fog: false }));
  m.material.color.setScalar(bright); m.userData = { w: card.w, h: card.h };
  if (style === 'card') { const shade = new THREE.Mesh(new THREE.PlaneGeometry(card.w + 0.16, card.h + 0.16), new THREE.MeshBasicMaterial({ map: shadow(card.w, card.h), transparent: true, depthWrite: false })); shade.position.set(0.012, -0.022, -0.006); m.add(shade); }
  return m;
}
