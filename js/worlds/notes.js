// =====================================================================
//  NOTES you can read without clicking: a paper card that grows with the
//  text. Short notes get a small card, long letters a big one; the writing
//  always stays the same comfortable size.
// =====================================================================
import * as THREE from 'three';
import { drawTex, clamp } from './cafe-parts.js';

const HAND = '"Booth Hand", "Segoe Print", "Bradley Hand", cursive', FONT = 50, LEAD = 1.16, PAD = 54, PX = 0.00135;   // PX = metres for one dot of the picture
export const fontReady = (async () => { try { await document.fonts.load('600 40px "Booth Hand"'); } catch (e) { /* the fallback is fine */ } })();
const wrap = (g, text, w) => { const out = []; for (const para of String(text).split('\n')) { let l = ''; for (const word of para.split(/\s+/)) { if (l && g.measureText(l + ' ' + word).width > w) { out.push(l); l = word; } else l = l ? l + ' ' + word : word; } out.push(l); } return out; };
// draws the card. maxW / maxH in metres; gives back the picture and its real size
export function noteCard(text, { maxW = 1.5, maxH = 1.9, minW = 0.42, shape = 1.25, size = 1 } = {}) {
  maxW /= size; maxH /= size; minW /= size;
  const g = document.createElement('canvas').getContext('2d'); g.font = `600 ${FONT}px ${HAND}`; let k = 1, w, lines, h;
  const fit = scale => { const top = maxW / PX / scale - 2 * PAD; for (let t = minW / PX - 2 * PAD; ; t = Math.min(top, t + 50)) { lines = wrap(g, text, t); h = lines.length * FONT * LEAD + 2 * PAD; w = t + 2 * PAD; if (h * shape <= w || t >= top) break; } return h * PX * scale <= maxH; };
  while (!fit(k) && k > 0.35) k *= 0.93;
  const wide = Math.max(...lines.map(l => g.measureText(l).width)); w = Math.max(wide + 2 * PAD, minW / PX); const q = Math.min(1, 2048 / Math.max(w, h));
  const map = drawTex(Math.ceil(w * q), Math.ceil(h * q), c => { c.scale(q, q); c.beginPath(); c.roundRect(5, 5, w - 10, h - 10, 20); const r = c.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#fffaf0'); r.addColorStop(1, '#f8ead0'); c.fillStyle = r; c.fill(); c.strokeStyle = 'rgba(190,140,80,.65)'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#3c2a1c'; c.font = `600 ${FONT}px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * FONT * LEAD)); });
  return { map, w: w * PX * k * size, h: h * PX * k * size };
}

// notes that appear beside a photo when you come near it. Only one shows at a time, and nothing covers it
export class NearNotes {
  constructor(scene, camera, { range = 5.5, bright = 0.92 } = {}) { Object.assign(this, { scene, camera, range, bright, list: [], now: null }); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); }
  // at = middle of the photo, half = half its width
  add(text, at, half, { floor = 0, above = false, max = {} } = {}) { if (!text) return; this.list.push({ text, at: at.clone(), half, floor, above, max, k: 0, mesh: null }); }
  make(n) { const card = noteCard(n.text, { maxW: 1.6, maxH: 2, shape: 0.95, size: 1.3, ...n.max }), m = n.mesh = new THREE.Mesh(new THREE.PlaneGeometry(card.w, card.h), new THREE.MeshBasicMaterial({ map: card.map, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false })); m.material.color.setScalar(this.bright); m.renderOrder = 60; n.w = card.w; n.h = card.h; this.scene.add(m); }
  update(t, dt) {
    const cam = this.camera, p = cam.position, d = cam.getWorldDirection(this.a); let best = null, score = 0.8;
    for (const n of this.list) { const v = this.b.copy(n.at).sub(p), l = v.length(); if (l > this.range || Math.abs(p.y - n.floor - 1.85) > 1.2) continue; const s = v.dot(d) / l + (n === this.now ? 0.2 : 0) - l * 0.012; if (s > score) { score = s; best = n; } } this.now = best;
    for (const n of this.list) {
      n.k = clamp(n.k + (n === best ? dt * 3.2 : -dt * 4), 0, 1); if (n === best && !n.mesh) this.make(n); const m = n.mesh; if (!m) continue; m.visible = n.k > 0.01; m.material.opacity = n.k; if (!m.visible) continue;
      // to the right of the photo as you see it, a little nearer to you, never in the floor
      const to = this.b.copy(p).sub(n.at).setY(0), l = to.length() || 1; to.divideScalar(l); const right = this.c.set(to.z, 0, -to.x), pull = 0.06;
      m.position.copy(n.at).addScaledVector(to, pull); if (n.above) m.position.y = n.at.y + n.h / 2 + 0.03; else m.position.addScaledVector(right, n.half + n.w / 2 + 0.07);
      m.position.y = Math.max(n.floor + n.h / 2 + 0.25, n.above ? m.position.y : Math.min(m.position.y, p.y + 0.55 - n.h / 2 + 0.3)) + Math.sin(t * 1.1) * 0.012; m.lookAt(p.x, m.position.y, p.z);
    }
  }
}
