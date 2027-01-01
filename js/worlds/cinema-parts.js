// =====================================================================
//  CINEMA PARTS: the glow of the lamps and the film, gold carvings,
//  velvet armchairs, curtains and chandeliers. cinema.js places them.
// =====================================================================
import * as THREE from 'three';
import { Batch, at, ball, cyl, lathe, tube, drawTex, rnd, clamp, smooth } from './cafe-parts.js';

// ---------- the hall's measurements, in metres ----------
export const W = 10, BACK = 13, STAGE = -10.5, SPRING = 7.5, RISE = 5, ROWS = 6, ROW0 = -5.2, GAP = 2.15, STEP = 0.26;
export const SCREEN = { w: 14.6, h: 7.86, y: 5.36, z: -12.3 }, OPEN = 7.4, OPEN_H = 8.5, DECK = 1.1;
export const TABLES = [1.17, 6.35], rowZ = k => ROW0 + k * GAP;
export const rowOf = z => clamp(Math.floor((z - ROW0) / GAP + 0.5), 0, ROWS);   // which step of the floor you're on

// ---------- light ----------
// Twenty-four table lamps, the wall lamps, the hidden lights under the ceiling and the glow of the film are
// worked out in here, for every material. Real lights for all of them would be far too slow.
export const glow = { uHouse: { value: 1 }, uLamp: { value: 1 }, uFilm: { value: new THREE.Color(0, 0, 0) }, uFoot: { value: 1 } };
const GLOW = `
  uniform float uHouse; uniform float uLamp; uniform vec3 uFilm; uniform float uFoot;
  float lit(vec3 to, vec3 n, float wrap){ float d2 = dot(to, to); return max(0., (dot(to / sqrt(d2), n) + wrap) / (1. + wrap)) / (d2 + .12); }
  vec3 hallGlow(vec3 p, vec3 n){
    vec3 warm = vec3(1., .56, .24), c = vec3(0.);
    float k = clamp(floor((p.z - ${ROW0.toFixed(2)}) / ${GAP.toFixed(2)} + .5), 0., ${(ROWS - 1).toFixed(1)}), sx = p.x < 0. ? -1. : 1., ax = abs(p.x) < 3.76 ? ${TABLES[0]} : ${TABLES[1]};
    for (int i = -1; i <= 1; i++) { float r = clamp(k + float(i), 0., ${(ROWS - 1).toFixed(1)}); if (i != 0 && r == k) continue; vec3 l = vec3(sx * ax, r * ${STEP} + .98, r * ${GAP.toFixed(2)} + (${ROW0.toFixed(2)})); c += lit(l - p, n, .35) * .62;
      if (i == 0 && ax < 2.) { l.x = -l.x; c += lit(l - p, n, .35) * .62; } }
    c *= warm * uLamp;
    float bay = clamp(floor((p.z - 1.34) / 3.88), 0., 2.); vec3 s = vec3(sx * ${(W - 0.42).toFixed(2)}, 4.85, 3.28 + bay * 3.88);
    float cove = 0.; for (int i = 0; i < 2; i++) { vec2 v = vec2((i == 0 ? -1. : 1.) * ${(W - 0.5).toFixed(2)}, 7.85) - p.xy; float d2 = dot(v, v); cove += max(0., dot(v / sqrt(d2), n.xy) + .45) / (d2 * .55 + 1.1); }
    c += (warm * lit(s - p, n, .4) * 2.6 + vec3(1., .55, .22) * cove * smoothstep(7.2, 7.9, p.y) * 1.7) * uHouse;
    vec2 f = vec2(1.15, -9.0) - p.yz; float fd = dot(f, f); c += vec3(1., .58, .27) * uFoot * max(0., dot(f / sqrt(fd), n.yz) + .25) / (fd + .35) * 2.2 * smoothstep(9.2, 6.5, abs(p.x)) * step(p.z, -7.4);
    vec3 to = vec3(clamp(p.x, -5., 5.), ${SCREEN.y.toFixed(2)}, ${(SCREEN.z + 0.1).toFixed(2)}) - p; float d2 = dot(to, to); vec3 u = to / sqrt(d2);
    c += uFilm * max(0., (dot(u, n) + .3) / 1.3) * max(0., -u.z + .12) * 46. / (d2 + 22.);
    return c * 3.14159;
  }`;
export function hall(m) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, glow); if (m.userData.more) m.userData.more(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLOW).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { mat3 vm = mat3(viewMatrix); vec3 wp = cameraPosition - vViewPosition * vm; irradiance += hallGlow(wp, normalize(normal * vm)); radiance *= uHouse; iblIrradiance *= uHouse; }
      #ifdef USE_CLEARCOAT
        clearcoatRadiance *= uHouse;
      #endif`);
  };
  m.customProgramCacheKey = () => 'hall' + (m.userData.key || ''); return m;
}

// ---------- carving: draw a height picture, then press it into gold ----------
function blur(a, w, h, r) { for (let pass = 0; pass < 2; pass++) for (const [n, m, s, t] of [[h, w, 1, w], [w, h, w, 1]]) for (let j = 0; j < n; j++) { const line = new Float32Array(m); let sum = 0; for (let i = -r; i <= r; i++) sum += a[j * t + clamp(i, 0, m - 1) * s]; for (let i = 0; i < m; i++) { line[i] = sum / (2 * r + 1); sum += a[j * t + clamp(i + r + 1, 0, m - 1) * s] - a[j * t + clamp(i - r, 0, m - 1) * s]; } for (let i = 0; i < m; i++) a[j * t + i * s] = line[i]; } }
export function carve(w, h, draw, soft = 2) {   // gives { height(u, v), map } ; map is a normal map
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; draw(g, w, h);
  const im = g.getImageData(0, 0, w, h), a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = b[i] = im.data[i * 4] / 255; blur(a, w, h, soft); blur(b, w, h, soft * 4); for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.55 + b[i] * 0.45;
  const S = (x, y) => a[((y + h) % h) * w + ((x + w) % w)]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const nx = (S(x - 1, y) - S(x + 1, y)) * 9, ny = (S(x, y + 1) - S(x, y - 1)) * 9, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4; im.data[i] = 127.5 + nx / l * 127; im.data[i + 1] = 127.5 + ny / l * 127; im.data[i + 2] = 127.5 + 127 / l; }
  g.putImageData(im, 0, 0); const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return { map, height: (u, v) => S(Math.floor(((u % 1) + 1) % 1 * w), clamp(Math.floor((1 - v) * h), 0, h - 1)) };
}
export function acanthus(g, x, y, s, a, lobes = 4) {   // one curling leaf, drawn from its stem
  g.save(); g.translate(x, y); g.rotate(a); for (let i = lobes; i >= 0; i--) { const k = i / lobes; for (const m of i === lobes ? [0] : [-1, 1]) { g.save(); g.translate(0, -s * k * 0.62); g.rotate(m * (1.05 - k * 0.5)); const l = s * (0.52 - k * 0.14), r = s * 0.13; const q = g.createLinearGradient(-r, 0, r, 0); q.addColorStop(0, '#555'); q.addColorStop(0.5, '#eee'); q.addColorStop(1, '#666'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-r * 1.6, -l * 0.6, 0, -l); g.quadraticCurveTo(r * 1.6, -l * 0.6, 0, 0); g.fill(); g.restore(); } } g.strokeStyle = '#fff'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * 0.8); g.stroke(); g.restore();
}
export function scroll(g, x, y, r, dir, from, lw) {   // a spiral stem with leaves springing off it and a flower in its eye
  for (let i = 0; i < 90; i++) { const k = i / 90, a = from + dir * k * 8.2, q = r * Math.pow(1 - k, 0.85), a2 = from + dir * (k + 1 / 90) * 8.2, q2 = r * Math.pow(Math.max(0, 1 - k - 1 / 90), 0.85); g.strokeStyle = '#e8e8e8'; g.lineWidth = lw * (1 - k * 0.55); g.beginPath(); g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.lineTo(x + Math.cos(a2) * q2, y + Math.sin(a2) * q2); g.stroke(); }
  for (const k of [0.06, 0.2, 0.36]) { const a = from + dir * k * 8.2, q = r * Math.pow(1 - k, 0.85); acanthus(g, x + Math.cos(a) * q, y + Math.sin(a) * q, r * (0.55 - k * 0.5), a + (dir > 0 ? 2.5 : 0.64), 3); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; g.fillStyle = '#ddd'; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, r * 0.11, r * 0.07, a, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r * 0.08, 0, 7); g.fill();
}
export const rinceau = () => carve(1024, 256, (g, w, h) => {   // the running scroll band; it repeats
  for (let i = -1; i < 3; i++) { const x = (i + 0.5) * w / 2; scroll(g, x - w / 8, h * 0.5, h * 0.4, 1, Math.PI, 15); scroll(g, x + w / 8, h * 0.5, h * 0.4, -1, 0, 15); acanthus(g, x, h * 0.93, h * 0.62, 0, 4); acanthus(g, x + w / 4, h * 0.07, h * 0.62, Math.PI, 4); }
});
export function relief(w, h, cut, nx, ny, depth, reps = 1) {   // a carved strip facing +z, centred
  const g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const u = uv.getX(i) * reps, v = uv.getY(i); p.setZ(i, cut.height(u, v) * depth); uv.setX(i, u); } g.computeVertexNormals(); return g;
}
// a moulding that runs around a rectangle: profile = [how far out, how far forward]; w and h are half width and height
export function frame(w, h, profile, closed = true) {
  const pos = [], uv = [], idx = [], sides = closed ? 4 : 3, C = o => [[-w - o, closed ? -h - o : 0], [-w - o, h + (closed ? 0 : h) + o], [w + o, h + (closed ? 0 : h) + o], [w + o, closed ? -h - o : 0]];
  for (let s = 0; s < sides; s++) for (let i = 0; i < profile.length - 1; i++) { const [o0, d0] = profile[i], [o1, d1] = profile[i + 1], a = C(o0), b = C(o1), e = (s + 1) % 4, n = pos.length / 3, L = Math.hypot(a[e][0] - a[s][0], a[e][1] - a[s][1]); pos.push(...a[s], d0, ...a[e], d0, ...b[s], d1, ...b[e], d1); uv.push(0, i, L, i, 0, i + 1, L, i + 1); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); smoothNormals(g, 0.55); if (g.attributes.normal.getZ(0) + g.attributes.normal.getZ(g.attributes.normal.count >> 1) < -0.2) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; smoothNormals(g, 0.55); } return g;
}
export const ogee = (w, d, n = 6) => { const out = [[0, 0], [0, d * 0.45]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([w * (0.06 + 0.34 * (i / n)), d * (0.45 + 0.4 * Math.sin(a * 0.5))]); } for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([w * (0.42 + 0.36 * (1 - Math.cos(a)) / 2), d * (0.72 + 0.28 * Math.sin(a))]); } out.push([w * 0.82, d * 0.6], [w, d * 0.5], [w, 0]); return out; };
export function run(profile, len) {   // the same kind of moulding in a straight line along x; profile = [up, forward]
  const pos = [], uv = [], idx = []; for (let i = 0; i < profile.length - 1; i++) { const [y0, z0] = profile[i], [y1, z1] = profile[i + 1], n = pos.length / 3; pos.push(-len / 2, y0, z0, len / 2, y0, z0, -len / 2, y1, z1, len / 2, y1, z1); uv.push(0, y0, len, y0, 0, y1, len, y1); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); smoothNormals(g, 0.55); return g;
}
// smooths across seams, but keeps edges sharper than the limit (a cosine)
export function smoothNormals(g, limit = -1) {
  const p = g.attributes.position, ix = g.index.array, key = i => `${Math.round(p.getX(i) * 5e3)},${Math.round(p.getY(i) * 5e3)},${Math.round(p.getZ(i) * 5e3)}`, own = new Float32Array(p.count * 3), near = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const j = ix[i + k] * 3; own[j] += b.x; own[j + 1] += b.y; own[j + 2] += b.z; } }
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!near.has(k)) near.set(k, []); near.get(k).push(i); }
  const n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a.set(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]); b.copy(a).normalize(); c.set(0, 0, 0); for (const j of near.get(key(i))) { const x = own[j * 3], y = own[j * 3 + 1], z = own[j * 3 + 2], l = Math.hypot(x, y, z) || 1; if ((x * b.x + y * b.y + z * b.z) / l >= limit) c.add(a.set(x, y, z)); } c.normalize(); n.set([c.x, c.y, c.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
export function acanthusLeaf(w, h, curl) {   // a small standing leaf whose tip bends forward (for capitals)
  const g = new THREE.PlaneGeometry(1, 1, 8, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + 0.5, edge = Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.18 + v * 0.8)))) * (1 - 0.16 * Math.abs(Math.sin(v * 15))); p.setXYZ(i, u * w / 2 * edge, h * (v - Math.pow(v, 4) * curl * 0.55), (1 - Math.abs(u)) * 0.12 * w + Math.pow(v, 3) * h * curl - Math.abs(Math.sin(u * 7)) * 0.03 * w); } g.computeVertexNormals(); return g;
}

// ---------- upholstery ----------
// a rounded, stuffed cushion. shape(p) can push the cloth about afterwards (buttons, curves)
export function stuffed(w, h, d, r, bulge = 0, shape, seg = [18, 14, 8]) {
  const g = new THREE.BoxGeometry(w, h, d, ...seg), p = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3(), q = new THREE.Vector3(), H = [w / 2, h / 2, d / 2], nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(nn.getX(i)) > 0.5 ? 0 : Math.abs(nn.getY(i)) > 0.5 ? 1 : 2, o = [0, 1, 2].filter(k => k !== ax); uv.setXY(i, p.getComponent(i, o[0]), p.getComponent(i, o[1]));
    v.fromBufferAttribute(p, i); q.set(clamp(v.x, -H[0] + r, H[0] - r), clamp(v.y, -H[1] + r, H[1] - r), clamp(v.z, -H[2] + r, H[2] - r)); v.sub(q).normalize(); const fat = bulge * o.reduce((s, k) => s * (1 - Math.pow(p.getComponent(i, k) / H[k], 2)), 1); q.addScaledVector(v, r + fat); if (shape) shape(q); p.setXYZ(i, q.x, q.y, q.z);
  }
  return smoothNormals(g);
}
export function tuft(cols, rows, sx, sy, depth, y0 = 0) {   // deep buttons in a diamond pattern, with folds between them
  const pts = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols - (r % 2); c++) pts.push([(c - (cols - 1 - (r % 2)) / 2) * sx, y0 + (r - (rows - 1) / 2) * sy]);
  const dent = (x, y) => { let s = 0; for (const [a, b] of pts) { const e = Math.hypot(x - a, y - b); s = Math.max(s, Math.exp(-e * e / (0.0011))); } const u = x / sx + (y - y0) / (sy * 2), v = x / sx - (y - y0) / (sy * 2), o = (cols - 1) / 2 + (rows - 1) / 4, f = t => { const k = Math.abs(((t + o + 0.5) % 1 + 1) % 1 - 0.5); return Math.exp(-k * k * 160); }, inside = smooth(1, 0.72, Math.abs(x) / (cols * sx / 2 + 0.03)) * smooth(1, 0.8, Math.abs(y - y0) / (rows * sy / 2 + 0.05)); return s * 0.8 + Math.max(f(u), f(v)) * 0.34 * inside; };
  return { pts, dent: (x, y) => dent(x, y) * depth };
}
export function armchair(M) {   // sits at the origin, facing +z; 1.06 m wide, 1.02 m tall
  const b = new Batch(), V = M.velvet, T = tuft(4, 4, 0.15, 0.125, 0.045, 0.02), B = tuft(6, 3, 0.15, 0.13, 0.03, 0.02), wrapBack = q => { q.z += q.x * q.x * 0.34; };
  b.add(V, stuffed(0.98, 0.25, 0.9, 0.05, 0, null, [8, 6, 8]), 0, 0.225, 0.0); b.add(V, stuffed(0.66, 0.19, 0.74, 0.075, 0.045, null, [14, 8, 14]), 0, 0.42, 0.07);
  b.add(V, stuffed(0.72, 0.6, 0.2, 0.09, 0.035, q => { if (q.z > 0) q.z -= T.dent(q.x, q.y); q.z += q.x * q.x * 0.3; }, [32, 28, 5]), 0, 0.74, -0.29, -0.17);
  b.add(V, stuffed(1.0, 0.72, 0.13, 0.055, 0.02, q => { if (q.z < 0) q.z += B.dent(q.x, q.y); wrapBack(q); }, [32, 24, 3]), 0, 0.57, -0.44, -0.1);
  for (const s of [-1, 1]) { b.add(V, stuffed(0.17, 0.46, 0.86, 0.07, 0.015, null, [8, 8, 10]), s * 0.44, 0.4, 0.02); b.add(V, ball(0.093, 18, 12), s * 0.46, 0.625, 0.44, 0, 0, 0, [1, 1, 0.45]); b.add(M.gold, ball(0.02, 12, 8), s * 0.46, 0.625, 0.482); for (let i = 0; i < 13; i++) b.add(M.gold, ball(0.0085, 6, 4), s * (0.372 + 0.006), 0.2 + i * 0.027, 0.452); for (let i = 0; i < 13; i++) b.add(M.gold, ball(0.0085, 6, 4), s * 0.502, 0.2 + i * 0.027, 0.452); }
  // the roll that runs up one arm, over the back and down the other
  b.add(V, tube([[-0.46, 0.625, 0.44], [-0.465, 0.63, 0.15], [-0.47, 0.66, -0.14], [-0.46, 0.8, -0.36], [-0.36, 0.95, -0.46], [-0.16, 0.985, -0.51], [0.16, 0.985, -0.51], [0.36, 0.95, -0.46], [0.46, 0.8, -0.36], [0.47, 0.66, -0.14], [0.465, 0.63, 0.15], [0.46, 0.625, 0.44]], 0.092, 46, 10));
  b.add(M.gold, tube([[-0.52, 0.56, 0.4], [-0.535, 0.57, 0.1], [-0.54, 0.62, -0.17], [-0.51, 0.76, -0.42], [-0.38, 0.875, -0.545], [-0.16, 0.9, -0.585], [0.16, 0.9, -0.585], [0.38, 0.875, -0.545], [0.51, 0.76, -0.42], [0.54, 0.62, -0.17], [0.535, 0.57, 0.1], [0.52, 0.56, 0.4]], 0.007, 44, 4));
  for (const [x, y] of T.pts) b.add(M.gold, ball(0.011, 8, 6), x, 0.755 + y * 0.985, -0.243 - y * 0.17 + x * x * 0.3); for (const [x, y] of B.pts) b.add(M.gold, ball(0.011, 8, 6), x, 0.573 + y, -0.488 - y * 0.1 + x * x * 0.34);
  b.add(M.gold, stuffed(1.0, 0.018, 0.92, 0.008, 0, null, [2, 1, 2]), 0, 0.108, 0); for (const x of [-0.4, 0.4]) for (const z of [-0.36, 0.38]) { b.add(M.wood, lathe([[0.02, 0], [0.034, 0.02], [0.03, 0.04], [0.042, 0.07], [0.04, 0.1]], 14), x, 0, z); }
  return b;
}

// ---------- cloth ----------
// one half of the big curtain. width(k) of it is drawn together as it opens: k = 0 closed, 1 open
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
export function swag(w, drop, nx = 26, ny = 16) {   // cloth hung between two points: folds that sag in the middle
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = 1 - uv.getY(i), s = 1 - Math.pow(Math.abs(u * 2 - 1), 2.1), y = -v * drop * (0.24 + 0.76 * s), f = Math.sin(v * Math.PI * 9) * 0.5 + 0.5; p.setXYZ(i, (u - 0.5) * w * (1 + 0.02 * v), y, 0.05 + s * (0.1 + 0.16 * Math.sin(v * Math.PI * 0.85)) + f * 0.055 * (0.35 + s)); uv.setXY(i, u * w, v * drop); } g.computeVertexNormals(); return g;
}

// ---------- chandelier ----------
export function chandelier(M) {   // hangs from the origin; about 2.6 m across
  const b = new Batch(), drops = [], bulbs = []; const loop = (r, y, n, size, len) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; for (let k = 0; k < len; k++) drops.push([Math.cos(a) * r, y - 0.05 - k * size * 2.15, Math.sin(a) * r, size * (k === len - 1 ? 1.5 : 0.9), a + k]); } };
  b.add(M.gold, cyl(0.022, 0.022, 1.7, 10), 0, -0.85, 0); b.add(M.gold, lathe([[0, 0], [0.34, 0], [0.3, -0.06], [0.14, -0.1], [0.05, -0.2], [0, -0.2]].map(q => [q[0], q[1]]).reverse(), 30)); b.add(M.gold, lathe([[0, -3.42], [0.05, -3.4], [0.09, -3.3], [0.04, -3.2], [0.13, -3.05], [0.17, -2.9], [0.08, -2.7], [0.06, -2.4], [0.15, -2.2], [0.1, -2.05], [0.045, -1.7], [0, -1.7]], 28));
  for (const [r, y, n, len] of [[0.42, -1.75, 26, 3], [0.8, -2.15, 44, 4], [1.22, -2.65, 64, 5], [0.72, -2.95, 40, 4], [0.34, -3.15, 20, 4]]) { b.add(M.gold, new THREE.TorusGeometry(r, 0.018, 8, 64).rotateX(Math.PI / 2), 0, y, 0); b.add(M.gold, new THREE.TorusGeometry(r, 0.01, 6, 64).rotateX(Math.PI / 2), 0, y + 0.07, 0); loop(r, y, n, 0.024, len); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, c = Math.cos(a), s = Math.sin(a), low = i % 2, r = low ? 1.22 : 0.86, y = low ? -2.58 : -2.08; b.add(M.gold, tube([[c * 0.08, y - 0.22, s * 0.08], [c * r * 0.45, y - 0.32, s * r * 0.45], [c * r * 0.85, y - 0.2, s * r * 0.85], [c * r, y + 0.02, s * r]], 0.013, 16, 6)); b.add(M.gold, lathe([[0, 0], [0.05, 0.02], [0.062, 0.045], [0.03, 0.05], [0, 0.05]], 14), c * r, y, s * r); b.add(M.cream, cyl(0.014, 0.014, 0.11, 8), c * r, y + 0.1, s * r); bulbs.push([c * r, y + 0.2, s * r]); for (let k = 1; k < 9; k++) { const q = k / 9; drops.push([c * (0.1 + (r - 0.1) * q), y + 0.35 * (1 - q) * (1 - q) - 0.16 * Math.sin(q * 3.14) + 0.35 * (1 - q), s * (0.1 + (r - 0.1) * q), 0.017, a]); } }
  return { frame: b, drops, bulbs };
}
