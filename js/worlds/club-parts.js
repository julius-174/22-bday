// =====================================================================
//  CLUB PARTS: frames, padded seats, curtains and floating letters.
//  club.js places them.
// =====================================================================
import * as THREE from 'three';
import { drawTex, clamp } from './cafe-parts.js';

const SCRIPT = '"Cinema Script", "Snell Roundhand", "Brush Script MT", cursive';

function smoothNormals(g, limit = -1) {
  const p = g.attributes.position, ix = g.index.array, key = i => `${Math.round(p.getX(i) * 5e3)},${Math.round(p.getY(i) * 5e3)},${Math.round(p.getZ(i) * 5e3)}`, own = new Float32Array(p.count * 3), near = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const j = ix[i + k] * 3; own[j] += b.x; own[j + 1] += b.y; own[j + 2] += b.z; } }
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!near.has(k)) near.set(k, []); near.get(k).push(i); }
  const n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a.set(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]); b.copy(a).normalize(); c.set(0, 0, 0); for (const j of near.get(key(i))) { const x = own[j * 3], y = own[j * 3 + 1], z = own[j * 3 + 2], l = Math.hypot(x, y, z) || 1; if ((x * b.x + y * b.y + z * b.z) / l >= limit) c.add(a.set(x, y, z)); } c.normalize(); n.set([c.x, c.y, c.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}

export function frame(w, h, profile, closed = true) {
  const pos = [], uv = [], idx = [], sides = closed ? 4 : 3, C = o => [[-w - o, closed ? -h - o : 0], [-w - o, h + (closed ? 0 : h) + o], [w + o, h + (closed ? 0 : h) + o], [w + o, closed ? -h - o : 0]];
  for (let s = 0; s < sides; s++) for (let i = 0; i < profile.length - 1; i++) { const [o0, d0] = profile[i], [o1, d1] = profile[i + 1], a = C(o0), b = C(o1), e = (s + 1) % 4, n = pos.length / 3, L = Math.hypot(a[e][0] - a[s][0], a[e][1] - a[s][1]); pos.push(...a[s], d0, ...a[e], d0, ...b[s], d1, ...b[e], d1); uv.push(0, i, L, i, 0, i + 1, L, i + 1); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); smoothNormals(g, 0.55); if (g.attributes.normal.getZ(0) + g.attributes.normal.getZ(g.attributes.normal.count >> 1) < -0.2) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; smoothNormals(g, 0.55); } return g;
}

export const ogee = (w, d, n = 6) => { const out = [[0, 0], [0, d * 0.45]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([w * (0.06 + 0.34 * (i / n)), d * (0.45 + 0.4 * Math.sin(a * 0.5))]); } for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([w * (0.42 + 0.36 * (1 - Math.cos(a)) / 2), d * (0.72 + 0.28 * Math.sin(a))]); } out.push([w * 0.82, d * 0.6], [w, d * 0.5], [w, 0]); return out; };

export function stuffed(w, h, d, r, bulge = 0, shape, seg = [18, 14, 8]) {
  const g = new THREE.BoxGeometry(w, h, d, ...seg), p = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3(), q = new THREE.Vector3(), H = [w / 2, h / 2, d / 2], nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(nn.getX(i)) > 0.5 ? 0 : Math.abs(nn.getY(i)) > 0.5 ? 1 : 2, o = [0, 1, 2].filter(k => k !== ax); uv.setXY(i, p.getComponent(i, o[0]), p.getComponent(i, o[1]));
    v.fromBufferAttribute(p, i); q.set(clamp(v.x, -H[0] + r, H[0] - r), clamp(v.y, -H[1] + r, H[1] - r), clamp(v.z, -H[2] + r, H[2] - r)); v.sub(q).normalize(); const fat = bulge * o.reduce((s, k) => s * (1 - Math.pow(p.getComponent(i, k) / H[k], 2)), 1); q.addScaledVector(v, r + fat); if (shape) shape(q); p.setXYZ(i, q.x, q.y, q.z);
  }
  return smoothNormals(g);
}

export class Drape {
  constructor(mat, full, h, closed, open, folds, seed = 0) {
    Object.assign(this, { full, h, closed, open, folds, seed }); this.nx = folds * 10; this.ny = 14; const g = new THREE.PlaneGeometry(1, 1, this.nx, this.ny), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * full * 1.5, uv.getY(i) * h); g.setAttribute('aFold', new THREE.BufferAttribute(new Float32Array(uv.count), 1)); if (closed[1] < closed[0]) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; } this.geo = g; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.k = -1; this.set(0, 0);
  }
  set(k, t, moving = 0) {
    const p = this.geo.attributes.position, n = this.geo.attributes.normal, F = this.geo.attributes.aFold, { nx, ny, h, folds, seed } = this, [a0, a1] = this.closed, [b0, b1] = this.open, x0 = a0 + (b0 - a0) * k, x1 = a1 + (b1 - a1) * k, wide = Math.abs(x1 - x0), step = wide / folds, deep = Math.min(0.34, 0.11 + 0.34 * (1 - step / (this.full / folds))), dir = Math.sign(x1 - x0) || 1;
    for (let j = 0, i = 0; j <= ny; j++) { const v = 1 - j / ny; for (let q = 0; q <= nx; q++, i++) {
      const u = q / nx, a = u * folds * 6.28318, wob = Math.sin(u * 17 + seed) * 0.7 + Math.sin(u * 41 + seed * 2) * 0.35, d = deep * (0.75 + 0.25 * Math.sin(u * 23 + seed)) * (1.12 - v * 0.2), ph = a + wob + Math.sin(v * 2.4 + u * 9) * 0.12, lag = moving * Math.sin(v * 1.57 + 0.0) * (1 - v) * 0.5 * (1 - u * 0.6), sway = Math.sin(t * 0.5 + u * 8) * 0.012 * (1 - v);
      const x = x0 + (x1 - x0) * u + Math.sin(ph * 2) * step * 0.1 + lag + sway, z = Math.sin(ph) * d * 0.5; p.setXYZ(i, x, v * h, z); F.setX(i, 0.5 + 0.5 * Math.sin(ph));
      const dx = step * folds * dir + Math.cos(ph * 2) * 2 * folds * 6.283 * step * 0.1, dz = Math.cos(ph) * d * 0.5 * folds * 6.283, l = Math.hypot(dx, dz) || 1; n.setXYZ(i, -dz * Math.sign(dx || 1) / l, 0, Math.abs(dx) / l);
    } }
    p.needsUpdate = n.needsUpdate = F.needsUpdate = true; this.k = k;
  }
}

export function floating(text) {   // soft glowing letters that drift like smoke
  const map = drawTex(1024, 512, (g, w, h) => { g.textAlign = 'center'; const [a, b] = /^(.*\bfor)\s+(.+)$/i.exec(text)?.slice(1) || ['', text]; let s = 270; do { g.font = `${s}px ${SCRIPT}`; s -= 6; } while (g.measureText(b).width > w - 150); g.shadowColor = 'rgba(255,190,90,.95)'; g.fillStyle = '#fff'; for (const r of [44, 18, 0]) { g.shadowBlur = r; g.font = `${s}px ${SCRIPT}`; g.fillText(b, w / 2, 400); g.font = `104px ${SCRIPT}`; g.fillText(a, w / 2, 150); } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75, 1, 1).translate(0, 0.1, 0), new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uTime: { value: 0 }, uOn: { value: 1 } }, transparent: true, depthWrite: false, side: 2, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D uMap; uniform float uTime,uOn; varying vec2 vUv; void main(){ float off=1.-uOn; vec2 p=vUv+vec2(sin(vUv.y*9.+uTime*1.1)*.0045,sin(vUv.x*7.-uTime*.9)*.006)+vec2(sin(vUv.y*21.+uTime),0.)*off*.05-vec2(0.,off*.12*vUv.x); vec4 c=texture2D(uMap,p); float a=c.a*uOn; vec3 col=mix(vec3(1.,.52,.16),vec3(1.,.86,.58),smoothstep(.5,1.,c.a)*c.r); gl_FragColor=vec4(col*(.8+.08*sin(uTime*1.6)),a*.97); }' })); m.renderOrder = 24; return m;
}
