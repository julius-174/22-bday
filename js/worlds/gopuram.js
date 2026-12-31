// =====================================================================
//  THE GOPURAM: a painted South Indian temple tower, sculpted in code.
//  Six tiers of niches with figures, pilasters, curved cornices with
//  little horseshoe arches, small shrines along every ledge, and a
//  ribbed barrel roof with seven golden finials.
//  Also holds the sculpted figures and elephants the mandir's walls use.
// =====================================================================
import * as THREE from 'three';
import * as P from './cafe-parts.js';
const { rnd, clamp, Batch, box, cyl, ball, lathe, tube } = P;

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// sweeps a profile [[how far out, height], ...] round a rectangle, with neat corners: mouldings, cornices, frames
export function skirt(w, d, prof) {
  const pos = [], uv = [], idx = []; let run = 0;
  for (let i = 1; i < prof.length; i++) {
    const [o0, y0] = prof[i - 1], [o1, y1] = prof[i], l = Math.hypot(o1 - o0, y1 - y0); if (l < 1e-5) continue;
    const c = o => [[-w / 2 - o, d / 2 + o], [w / 2 + o, d / 2 + o], [w / 2 + o, -d / 2 - o], [-w / 2 - o, -d / 2 - o]], a = c(o0), b = c(o1); let u = 0;
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, len = e % 2 ? d : w, n = pos.length / 3; pos.push(a[e][0], y0, a[e][1], a[f][0], y0, a[f][1], b[f][0], y1, b[f][1], b[e][0], y1, b[e][1]); uv.push(u, run, u + len, run, u + len, run + l, u, run + l); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); u += len; }
    run += l;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const KAPOTA = [[0, 0], [0.4, -0.07], [0.5, -0.03], [0.5, 0.05], [0.45, 0.15], [0.34, 0.25], [0.18, 0.31], [0, 0.33]];

// ---------- sculpted figures, one metre tall, facing +z ----------
const p = (a, b, ra, rb, c, flat) => ({ a: V(...a), b: V(...b), ra, rb, c, flat });
const mir = (a, s) => [a[0] * s, a[1], a[2]];
function head(x, y, z, s = 1) {
  return [p([x, y, z], [x, y + 0.02, z], 0.048, 0.052, 'skin'), p([x, y - 0.07, z - 0.005], [x, y - 0.02, z], 0.026, 0.026, 'skin'), p([x, y + 0.055, z], [x, y + 0.085, z], 0.056, 0.05, 'gold'), p([x, y + 0.1, z], [x, y + 0.19 * s, z], 0.043, 0.012, 'gold'), p([x, y + 0.2 * s, z], [x, y + 0.215 * s, z], 0.014, 0.008, 'gold'),
    p([x - 0.055, y - 0.02, z + 0.005], [x - 0.055, y - 0.045, z + 0.005], 0.014, 0.018, 'gold'), p([x + 0.055, y - 0.02, z + 0.005], [x + 0.055, y - 0.045, z + 0.005], 0.014, 0.018, 'gold'), ...(fine ? [p([x, y + 0.012, z + 0.048], [x, y - 0.012, z + 0.056], 0.006, 0.0105, 'skin'), p([x - 0.012, y - 0.03, z + 0.046], [x + 0.012, y - 0.03, z + 0.046], 0.0065, 0.0065, 'cloth'), ...[-1, 1].flatMap(s => [p([x + s * 0.02, y + 0.006, z + 0.044], [x + s * 0.024, y + 0.006, z + 0.043], 0.0085, 0.0075, 'white'), p([x + s * 0.01, y + 0.024, z + 0.047], [x + s * 0.034, y + 0.025, z + 0.039], 0.0055, 0.004, 'dark')])] : [p([x, y, z + 0.05], [x, y - 0.01, z + 0.052], 0.009, 0.011, 'skin')]), p([x - 0.03, y - 0.01, z - 0.045], [x + 0.03, y - 0.01, z - 0.045], 0.04, 0.04, 'dark')];
}
function torso(hx, hy, cx, cy) {
  return [p([hx, hy, 0], [(hx + cx) / 2, (hy + cy) / 2, 0], 0.072, 0.054, 'skin', 1.25), p([(hx + cx) / 2, (hy + cy) / 2, 0], [cx, cy, 0.005], 0.054, 0.08, 'skin', 1.3), p([cx - 0.09, cy + 0.045, 0], [cx + 0.09, cy + 0.045, 0], 0.038, 0.038, 'skin'), p([cx - 0.045, cy + 0.04, 0.052], [cx, cy + 0.005, 0.072], 0.011, 0.015, 'gold'), p([cx + 0.045, cy + 0.04, 0.052], [cx, cy + 0.005, 0.072], 0.011, 0.015, 'gold'), p([cx - 0.035, cy, 0.066], [cx, cy - 0.05, 0.072], 0.007, 0.009, 'gold'), p([cx + 0.035, cy, 0.066], [cx, cy - 0.05, 0.072], 0.007, 0.009, 'gold'), p([hx - 0.065, hy + 0.012, 0.022], [hx + 0.065, hy + 0.012, 0.022], 0.03, 0.03, 'gold'), p([hx, hy, 0.062], [hx, hy - 0.05, 0.07], 0.018, 0.012, 'gold')];
}
const arm = (s, sh, el, ha) => [p(mir(sh, s), mir(el, s), 0.03, 0.025, 'skin'), p(mir(el, s), mir(ha, s), 0.024, 0.018, 'skin'), p(mir(ha, s), mir([ha[0], ha[1] + 0.02, ha[2] + 0.008], s), 0.021, 0.015, 'skin'), p(mir([(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, (sh[2] + el[2]) / 2], s), mir([(sh[0] + el[0]) / 2 + 0.004, (sh[1] + el[1]) / 2 - 0.012, (sh[2] + el[2]) / 2], s), 0.034, 0.034, 'gold')];
const leg = (hip, kn, an, toe) => [p(hip, kn, 0.062, 0.047, 'cloth'), p(kn, an, 0.045, 0.028, 'cloth'), p(an, [an[0], an[1] + 0.015, an[2]], 0.033, 0.033, 'gold'), p([an[0], an[1] - 0.02, an[2]], toe, 0.024, 0.018, 'skin')];
const POSES = {
  stand: () => [...torso(0, 0.5, 0, 0.69), ...head(0, 0.835, 0.01), ...leg([0.055, 0.47, 0], [0.065, 0.26, 0.015], [0.062, 0.06, 0], [0.075, 0.025, 0.06]), ...leg([-0.055, 0.47, 0], [-0.065, 0.26, 0.015], [-0.062, 0.06, 0], [-0.075, 0.025, 0.06]), p([0, 0.44, 0.045], [0, 0.12, 0.05], 0.022, 0.034, 'cloth2'), ...arm(1, [0.115, 0.73, 0], [0.165, 0.59, 0.03], [0.12, 0.66, 0.12]), ...arm(-1, [0.115, 0.73, 0], [0.165, 0.58, 0.03], [0.13, 0.47, 0.1]), ...arm(1, [0.115, 0.735, -0.01], [0.215, 0.68, -0.01], [0.21, 0.83, 0.01]), ...arm(-1, [0.115, 0.735, -0.01], [0.215, 0.68, -0.01], [0.21, 0.83, 0.01]), p([0.21, 0.9, 0.01], [0.21, 0.905, 0.01], 0.042, 0.042, 'gold', 2.4), p([-0.21, 0.875, 0.01], [-0.21, 0.93, 0.01], 0.03, 0.012, 'white')],
  dance: () => [...torso(0.02, 0.47, -0.02, 0.66), ...head(0.01, 0.805, 0.01), ...leg([0.07, 0.45, 0], [0.205, 0.38, 0.05], [0.1, 0.23, 0.08], [0.06, 0.2, 0.12]), ...leg([-0.03, 0.44, 0], [-0.085, 0.24, 0.05], [-0.03, 0.06, 0], [-0.055, 0.025, 0.06]), p([0.02, 0.42, 0.05], [0.0, 0.2, 0.06], 0.02, 0.032, 'cloth2'), ...arm(1, [0.095, 0.7, 0], [0.21, 0.72, 0.02], [0.26, 0.86, 0.04]), ...arm(-1, [0.135, 0.7, 0], [0.24, 0.63, 0.02], [0.13, 0.57, 0.11]), p([0.1, 0.6, -0.05], [0.27, 0.36, -0.05], 0.018, 0.026, 'cloth2'), p([-0.13, 0.6, -0.05], [-0.28, 0.4, -0.05], 0.018, 0.026, 'cloth2')],
  guard: () => [...torso(-0.02, 0.5, 0.015, 0.69), ...head(0.01, 0.835, 0.015, 1.1), ...leg([0.05, 0.47, 0], [0.1, 0.27, 0.05], [0.0, 0.1, 0.07], [0.02, 0.06, 0.12]), ...leg([-0.07, 0.47, 0], [-0.08, 0.25, 0.01], [-0.075, 0.06, 0], [-0.1, 0.025, 0.06]), p([0, 0.44, 0.05], [0, 0.14, 0.07], 0.024, 0.036, 'cloth2'), p([0.19, 0.03, 0.09], [0.19, 0.16, 0.09], 0.052, 0.034, 'gold'), p([0.19, 0.16, 0.09], [0.185, 0.55, 0.08], 0.018, 0.015, 'gold'), ...arm(1, [0.13, 0.73, 0], [0.225, 0.62, 0.03], [0.185, 0.56, 0.08]), ...arm(-1, [0.1, 0.73, 0], [0.2, 0.62, 0.02], [0.12, 0.7, 0.12]), ...arm(1, [0.125, 0.74, -0.01], [0.25, 0.75, -0.01], [0.28, 0.89, 0.01]), ...arm(-1, [0.105, 0.74, -0.01], [0.235, 0.74, -0.01], [0.27, 0.88, 0.01])],
  sit: () => [...torso(0, 0.1, 0, 0.3), ...head(0, 0.445, 0.01), p([0.05, 0.075, 0.02], [0.185, 0.06, 0.09], 0.062, 0.05, 'cloth'), p([0.185, 0.06, 0.09], [-0.02, 0.04, 0.15], 0.045, 0.03, 'cloth'), p([-0.05, 0.075, 0.02], [-0.185, 0.06, 0.09], 0.062, 0.05, 'cloth'), p([-0.185, 0.06, 0.09], [0.02, 0.04, 0.155], 0.045, 0.03, 'cloth'), ...arm(1, [0.115, 0.34, 0], [0.175, 0.2, 0.03], [0.12, 0.28, 0.12]), ...arm(-1, [0.115, 0.34, 0], [0.175, 0.2, 0.03], [0.13, 0.12, 0.13]), ...arm(1, [0.115, 0.345, -0.01], [0.215, 0.29, -0.01], [0.21, 0.44, 0.01]), ...arm(-1, [0.115, 0.345, -0.01], [0.215, 0.29, -0.01], [0.21, 0.44, 0.01]), p([-0.17, 0.0, 0.04], [0.17, 0.0, 0.04], 0.045, 0.045, 'gold')],
  pray: () => [...torso(0, 0.5, 0, 0.69), ...head(0, 0.835, 0.01, 0.8), ...leg([0.05, 0.47, 0], [0.055, 0.26, 0.015], [0.05, 0.06, 0], [0.06, 0.025, 0.06]), ...leg([-0.05, 0.47, 0], [-0.055, 0.26, 0.015], [-0.05, 0.06, 0], [-0.06, 0.025, 0.06]), p([0, 0.44, 0.045], [0, 0.12, 0.05], 0.03, 0.04, 'cloth2'), ...arm(1, [0.11, 0.73, 0], [0.16, 0.6, 0.05], [0.014, 0.69, 0.125]), ...arm(-1, [0.11, 0.73, 0], [0.16, 0.6, 0.05], [0.014, 0.69, 0.125])],
};
const PALETTES = [{ skin: '#dba981', cloth: '#b23f33', cloth2: '#e2b04a' }, { skin: '#4b8fa6', cloth: '#dca03a', cloth2: '#b9443a' }, { skin: '#e8d3b2', cloth: '#2f8378', cloth2: '#d98a3a' }, { skin: '#cf8379', cloth: '#41609c', cloth2: '#ecd9b0' }];
POSES.guard2 = () => POSES.guard().map(q => ({ ...q, a: V(-q.a.x, q.a.y, q.a.z), b: V(-q.b.x, q.b.y, q.b.z) }));
let fine = false;   // big statues get eyes, lips and brows
const grainUV = g => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i) * 0.7, p.getY(i)); return g; };
const cache = {};
export function figureShape(pose, cell = 0.0185) {   // the bare shape plus which part each point belongs to
  const key = pose + cell; if (cache[key]) return cache[key]; fine = cell < 0.015; const prims = POSES[pose](), g = grainUV(P.blobMesh(prims, cell, fine ? 0.009 : 0.014)); fine = false; const q = g.attributes.position, v = V(0, 0, 0), part = [];
  for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); let best = 9, c = ''; for (const s of prims) { const e = P.blobDist(v, s) - (s.c === 'gold' ? 0.004 : 0); if (e < best) { best = e; c = s.c; } } part.push(c); }
  return cache[key] = { g, part };
}
function painted(pose, pal, cell) {
  const { g, part } = figureShape(pose, cell), o = g.clone(), c = new THREE.Color(), col = new Float32Array(part.length * 3), full = { gold: '#d9a23a', dark: '#2a211e', white: '#f2e8d5', ...PALETTES[pal] };
  part.forEach((k, i) => { c.set(full[k]); const n = g.attributes.normal, shade = 0.72 + 0.28 * clamp(n.getZ(i) * 0.7 + n.getY(i) * 0.4 + 0.4, 0, 1); c.multiplyScalar(shade).toArray(col, i * 3); }); o.setAttribute('color', new THREE.BufferAttribute(col, 3)); return o;
}
// an elephant walking towards +x, one metre tall
export function elephant(cell = 0.026) {
  const b = [p([-0.28, 0.62, 0], [0.18, 0.66, 0], 0.235, 0.225, 'a', 1.15), p([0.42, 0.78, 0], [0.48, 0.74, 0], 0.15, 0.13, 'a'), p([0.4, 0.88, 0.05], [0.4, 0.88, -0.05], 0.075, 0.075, 'a'), p([0.58, 0.7, 0], [0.68, 0.46, 0], 0.08, 0.055, 'a'), p([0.68, 0.46, 0], [0.68, 0.24, 0], 0.055, 0.04, 'a'), p([0.68, 0.24, 0], [0.76, 0.17, 0], 0.04, 0.032, 'a')];
  for (const s of [-1, 1]) { b.push(p([0.3, 0.8, s * 0.17], [0.24, 0.6, s * 0.2], 0.12, 0.085, 'a', 2.2), p([0.55, 0.64, s * 0.07], [0.7, 0.62, s * 0.09], 0.022, 0.008, 'w'), p([-0.36, 0.5, s * 0.12], [-0.36 - s * 0.05, 0.07, s * 0.12], 0.1, 0.078, 'a'), p([0.2, 0.5, s * 0.12], [0.2 + s * 0.06, 0.07, s * 0.12], 0.095, 0.075, 'a')); } if (cell < 0.02) { b.push(p([0.52, 0.93, 0], [0.6, 0.78, 0], 0.045, 0.02, 'a'), p([0.5, 0.95, -0.06], [0.5, 0.95, 0.06], 0.03, 0.03, 'a')); for (const s of [-1, 1]) { b.push(p([0.545, 0.8, s * 0.118], [0.56, 0.797, s * 0.12], 0.016, 0.013, 'a')); for (const x of [-0.42, -0.36, -0.3, 0.14, 0.2, 0.26]) b.push(p([x + (x < 0 ? -s * 0.05 : s * 0.06), 0.02, s * 0.12 + 0.05 * s], [x + (x < 0 ? -s * 0.05 : s * 0.06), 0.03, s * 0.12 + 0.05 * s], 0.026, 0.02, 'a')); for (let i = 0; i < 9; i++) b.push(p([-0.34 + i * 0.065, 0.52 + 0.03 * Math.sin(i * 0.8), s * 0.205], [-0.335 + i * 0.065, 0.51, s * 0.206], 0.018, 0.014, 'a')); } } b.push(p([-0.5, 0.7, 0], [-0.56, 0.36, 0], 0.022, 0.014, 'a'), p([-0.12, 0.86, 0], [0.02, 0.87, 0], 0.13, 0.13, 'a', 0.8)); return grainUV(P.blobMesh(b, cell, 0.045));
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export const place = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)).clone(), Array.isArray(s) ? V(...s) : V(s, s, s));
export function scatter(geo, mat, ms, colors) { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => { im.setMatrixAt(i, m); if (colors) im.setColorAt(i, new THREE.Color(colors[i])); }); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; return im; }

// ---------- the tower. x = width, facing +z, bottom at 0 ----------
export function createGopuram(M, grain) {
  const out = new THREE.Group(), B = new Batch(), paint = (c, r = 0.78) => new THREE.MeshStandardMaterial({ color: c, roughness: r, map: grain });
  const C = { teal: paint('#5fa79c'), deep: paint('#2f6468'), cream: paint('#efdfbf'), ochre: paint('#cf9c4c'), brick: paint('#a9574a'), rose: paint('#d2a190'), blue: paint('#5a83a0'), green: paint('#7f9f78'), dark: new THREE.MeshStandardMaterial({ color: '#1c1512', roughness: 1 }) }, white = new THREE.MeshStandardMaterial({ roughness: 0.75, side: 2 }), gold = new THREE.MeshStandardMaterial({ color: '#e0a63c', metalness: 0.9, roughness: 0.28 });
  const TR = [C.teal, C.cream, C.brick, C.teal, C.ochre, C.rose], hex = ['#5fa79c', '#cf9c4c', '#a9574a', '#d2a190', '#5a83a0', '#7f9f78', '#efdfbf'];
  const figs = {}, fig = (pose, pal, m) => { const small = Math.hypot(m.elements[4], m.elements[5], m.elements[6]) < 1.15, k = [pose, pal, small ? 0.027 : 0.022].join('|'); (figs[k] || (figs[k] = [])).push(m); }, L = { kudu: [], kc: [], pil: [], pc: [], dent: [], bead: [], bc: [], kuta: [], kuc: [], fin: [], leaf: [], lc: [], nich: [], nc: [] };
  const TIERS = 6, w0 = 16.4, w1 = 9.4, d0 = 8.6, d1 = 4.4; let y = 0;
  // a stone foot, mostly hidden behind the roofs
  B.add(C.cream, skirt(w0 + 0.5, d0 + 0.5, [[0.3, 0], [0.3, 0.3], [0.1, 0.4], [0.1, 0.9], [0.35, 1.0], [0.35, 1.2], [0, 1.35], [-3, 1.35]])); y = 1.3;
  for (let i = 0; i < TIERS; i++) {
    const k = i / TIERS, w = w0 + (w1 - w0) * k, d = d0 + (d1 - d0) * k, h = 3.05 - i * 0.2, wall = h * 0.6, foot = h * 0.13, y1 = y + foot, y2 = y1 + wall, base = i % 2 ? C.cream : C.teal, alt = i % 2 ? C.teal : C.cream;
    // foot mouldings
    const low = (mat, prof) => B.add(mat, skirt(w, d, prof.map(q => [q[0], q[1] * foot])), 0, y, 0);
    low(TR[i], [[0.26, 0], [0.26, 0.3], [0.12, 0.4]]); low(C.cream, [[0.12, 0.4], [0.2, 0.52], [0.22, 0.66], [0.18, 0.8]]); low(TR[(i + 2) % 6], [[0.18, 0.8], [0.24, 0.84], [0.24, 1], [0, 1]]);
    B.add(base, box(w, wall, d), 0, y1 + wall / 2, 0);
    // the cornice: a curved eave with beads and dentils under it
    const lift = (mat, g) => B.add(mat, g, 0, y2, 0); lift(TR[(i + 1) % 6], skirt(w, d, [[0, -0.2], [0.1, -0.18], [0.1, -0.08], [0, -0.07]])); lift(TR[(i + 4) % 6], skirt(w, d, KAPOTA.map(q => [q[0] * 1.12, q[1]]))); lift(C.cream, skirt(w, d, [[0, 0.33], [0.24, 0.33], [0.26, 0.39], [0.2, 0.44], [-0.9, 0.44]]));
    const faces = [[w, d / 2, 0, 1], [d, w / 2, Math.PI / 2, 0], [d, w / 2, -Math.PI / 2, 0]];
    for (const [len, off, ry, main] of faces) {
      const F = place(0, 0, 0, ry), at3 = (x, yy, z, s = 1, r = 0) => F.clone().multiply(place(x, yy, off + z, r, s)), put = (mat, g, x, yy, z) => B.addM(mat, g, at3(x, yy, z));
      for (let x = -len / 2 - 0.2; x <= len / 2 + 0.2; x += 0.2) { L.bead.push(at3(x, y2 - 0.13, 0.12)); L.bc.push(hex[(Math.round(x * 5) % 2) ? 6 : 1]); } for (let x = -len / 2; x <= len / 2; x += 0.26) L.dent.push(at3(x, y2 - 0.03, 0.2));
      const nk = Math.max(3, Math.round(len / 0.95)); for (let a = 0; a < nk; a++) { L.kudu.push(at3((a + 0.5) / nk * len - len / 2, y2 + 0.05, 0.5, 0.95)); L.kc.push(hex[(a + i) % 6]); }
      // bays: niches between paired pilasters, every other one stepping forward
      const n = main ? (i < 2 ? 9 : i < 4 ? 7 : 5) : (i < 3 ? 5 : 3), bw = len / n;
      for (let a = 0; a < n; a++) {
        const x = (a + 0.5) * bw - len / 2, mid = main && a === (n - 1) / 2, near = main && Math.abs(a - (n - 1) / 2) === 1, out2 = mid ? 0.34 : (a + i) % 2 ? 0.1 : 0.24, W = bw * (mid ? 0.96 : 0.84), col = mid ? C.cream : TR[(a * 2 + i) % 6];
        put(alt, box(W, wall * 0.97, out2), x, y1 + wall * 0.485, out2 / 2); put(mid ? C.dark : col, box(W * 0.62, wall * (mid ? 0.8 : 0.72), 0.03), x, y1 + wall * (mid ? 0.4 : 0.42), out2 + 0.012);
        for (const s of [-1, 1]) { L.pil.push(at3(x + s * W * 0.4, y1, out2 + 0.05, [0.9, wall, 0.9])); L.pc.push(hex[(a + i * 2 + (mid ? 1 : 0)) % 7]); if (mid) { L.pil.push(at3(x + s * W * 0.31, y1, out2 + 0.09, [0.7, wall * 0.9, 0.7])); L.pc.push('#e0a63f'); } }
        L.nich.push(at3(x, y1 + wall * (mid ? 0.8 : 0.76), out2 + 0.04, [W * 0.72, W * 0.5, 1])); L.nc.push(hex[(a + i + 2) % 6]);
        const fz = out2 + 0.13;
        if (mid) { fig('sit', (i + 1) % 4, at3(x, y1 + wall * 0.83, out2 + 0.12, wall * 0.36)); }
        else if (near) { fig(x > 0 ? 'guard2' : 'guard', i % 4, at3(x, y1 + 0.02, fz, wall * 0.96)); }
        else fig(['stand', 'dance', 'stand', 'sit', 'pray'][(a * 3 + i * 2 + (main ? 0 : 1)) % 5], (a + i) % 4, at3(x, y1 + 0.03, fz, wall * ((a * 3 + i * 2 + (main ? 0 : 1)) % 5 === 3 ? 1.12 : 0.78)));
        // small attendants filling the gaps between bays
        if (a && Math.abs(a - n / 2) > 1.1) fig('pray', (a + i + 2) % 4, at3(a * bw - len / 2, y1 + 0.02, 0.2, wall * 0.52));
        // little shrines along the ledge above
        const top = y2 + 0.44, end = a === 0 || a === n - 1, sz = Math.min(0.62, bw * 0.36); L.kuta.push(at3(x, top, -0.02, [sz * (end ? 1 : 1.35), sz * (end ? 1.25 : 1.05), sz])); L.kuc.push(hex[(a + i * 3) % 6]); L.fin.push(at3(x, top + sz * (end ? 1.25 : 1.05) * 1.22, -0.02, 0.5));
        if (!end) for (const s of [-1, 1]) L.fin.push(at3(x + s * sz * 0.42, top + sz * 1.2, -0.02, 0.34)); if (a) fig('sit', (a + i) % 4, at3(a * bw - len / 2, top, 0.08, 0.72));
      }
    }
    y = y2 + 0.44;
  }
  // neck and barrel roof
  const rw = w1 - 0.5, rd = d1 - 0.7; B.add(C.deep, box(rw - 0.6, 0.95, rd - 0.6), 0, y + 0.47, 0); for (let x = -rw / 2 + 0.6; x <= rw / 2 - 0.5; x += 0.8) { fig('sit', Math.abs(Math.round(x * 3)) % 4, place(x, y, rd / 2 - 0.14, 0, 1.12)); } y += 0.9; B.add(C.ochre, skirt(rw - 0.4, rd - 0.4, KAPOTA.map(q => [q[0], q[1] * 0.8])), 0, y, 0); y += 0.2;
  const prof = []; for (let i = 0; i <= 26; i++) { const a = i / 26, s = a < 0.5 ? -1 : 1, q = a < 0.5 ? a * 2 : (1 - a) * 2, z = (rd / 2) * (1 + 0.2 * Math.sin(q * Math.PI * 0.62)) * Math.pow(Math.cos(q * Math.PI / 2), 0.62), yy = 2.75 * Math.pow(q, 0.85) + 0.42 * Math.pow(q, 9); prof.push([s * z, yy]); }
  const shape = new THREE.Shape(prof.map(q => new THREE.Vector2(q[0], q[1]))); B.add(C.teal, new THREE.ExtrudeGeometry(shape, { depth: rw, bevelEnabled: false }).translate(0, 0, -rw / 2), 0, y, 0, 0, Math.PI / 2);
  for (let x = -rw / 2 + 0.12, k = 0; x <= rw / 2; x += 0.31, k++) B.add([C.deep, C.cream, C.ochre, C.cream][k % 4], tube(prof.map(q => [x, q[1] + y, -q[0]]), k % 2 ? 0.05 : 0.085, 30, 6));
  for (let r = 0; r < 5; r++) for (let x = -rw / 2 + 0.28, k = 0; x < rw / 2 - 0.1; x += 0.31, k++) { const q = prof[25 - r * 3]; L.leaf.push(place(x, y + q[1], -q[0] * -1 + 0.03, 0, 1)); L.lc.push((k + r) % 2 ? '#efdfbf' : '#cf9c4c'); }
  // the big horseshoe windows on the roof's face, and the flared crowns at both ends
  const arch = (x, s, m) => { const g = new Batch(); g.add(C.ochre, new THREE.TorusGeometry(0.62, 0.13, 10, 30, Math.PI * 1.36).rotateZ(-Math.PI * 0.18), 0, 0.62, 0); g.add(C.brick, new THREE.TorusGeometry(0.44, 0.07, 8, 26, Math.PI * 1.36).rotateZ(-Math.PI * 0.18), 0, 0.62, 0.04); g.add(C.deep, new THREE.CircleGeometry(0.46, 26), 0, 0.62, 0.0); g.add(C.ochre, cyl(0.02, 0.13, 0.42, 8), 0, 1.52, 0); for (let a = 0; a < 11; a++) { const t = -0.5 + a / 10 * 4.14; g.add(a % 2 ? C.cream : C.brick, new THREE.ConeGeometry(0.09, 0.26, 6), Math.cos(t) * 0.82, 0.62 + Math.sin(t) * 0.82, 0, 0, 0, t - Math.PI / 2); } B.merge(g, m.clone().multiply(place(0, 0, 0, 0, s))); };
  for (const [x, s] of [[0, 1.5], [-rw * 0.3, 1], [rw * 0.3, 1]]) { const m = place(x, y + 0.05, rd / 2 * 1.16, 0, 1); arch(0, s, m); fig('sit', x ? 2 : 1, place(x, y + 0.05 + s * 0.3, rd / 2 * 1.16 + 0.1, 0, s * 1.05)); }
  for (const s of [-1, 1]) { const m = place(s * (rw / 2 + 0.06), y + 0.2, 0, s * Math.PI / 2); arch(0, 2.05, m); fig('stand', 1, place(s * (rw / 2 + 0.2), y + 0.35, 0, s * Math.PI / 2, 1.7));
    // horned guardian heads at the ends of the ridge
    const hd = P.blobMesh([p([0, 0, 0], [0, 0.06, 0.05], 0.3, 0.26, 'a'), p([-0.13, 0.1, 0.24], [-0.12, 0.11, 0.26], 0.09, 0.07, 'a'), p([0.13, 0.1, 0.24], [0.12, 0.11, 0.26], 0.09, 0.07, 'a'), p([-0.13, -0.16, 0.2], [0.13, -0.16, 0.2], 0.09, 0.09, 'a'), p([-0.22, 0.2, 0], [-0.42, 0.55, -0.02], 0.1, 0.03, 'a'), p([-0.42, 0.55, -0.02], [-0.3, 0.8, 0], 0.045, 0.015, 'a'), p([0.22, 0.2, 0], [0.42, 0.55, -0.02], 0.1, 0.03, 'a'), p([0.42, 0.55, -0.02], [0.3, 0.8, 0], 0.045, 0.015, 'a'), p([0, 0.26, 0.02], [0, 0.5, 0], 0.12, 0.03, 'a')], 0.035, 0.05); B.add(C.ochre, hd, s * (rw / 2 - 0.12), y + 3.12, 0.1, 0, s * 0.35, 0, 1.15); }
  B.add(C.ochre, box(rw - 0.5, 0.2, 0.42), 0, y + 3.18, 0); const kal = lathe([[0, 0], [0.24, 0], [0.26, 0.05], [0.14, 0.12], [0.12, 0.2], [0.27, 0.34], [0.33, 0.5], [0.28, 0.66], [0.12, 0.78], [0.1, 0.84], [0.2, 0.9], [0.2, 0.95], [0.07, 1.02], [0.09, 1.1], [0.05, 1.2], [0.015, 1.55], [0, 1.58]], 22), ks = []; for (let i = 0; i < 7; i++) ks.push(place((i - 3) * (rw - 1.5) / 6.6, y + 3.26, 0, 0, i === 3 ? 1.02 : 0.9)); out.add(scatter(kal, gold, ks));
  // everything that repeats is drawn as instances
  const kudu = new Batch(); kudu.add(white, new THREE.TorusGeometry(0.17, 0.05, 8, 20, Math.PI * 1.4).rotateZ(-Math.PI * 0.2), 0, 0.16, 0.02); kudu.add(white, new THREE.ConeGeometry(0.05, 0.16, 6), 0, 0.42, 0.02); kudu.add(white, new THREE.CircleGeometry(0.13, 14), 0, 0.16, 0.01); kudu.add(white, ball(0.055, 8, 6), 0, 0.17, 0.03);
  const kg = kudu.geometries()[0][1], pil = lathe([[0.11, 0], [0.11, 0.05], [0.075, 0.07], [0.07, 0.4], [0.085, 0.42], [0.07, 0.44], [0.068, 0.68], [0.1, 0.72], [0.07, 0.76], [0.115, 0.83], [0.115, 0.86], [0.08, 0.88], [0.14, 0.93], [0.14, 0.97], [0, 0.97]], 10);
  const kuta = new Batch(); kuta.add(white, box(0.86, 0.5, 0.7), 0, 0.25, 0); kuta.add(white, skirt(0.86, 0.7, [[0, 0.44], [0.12, 0.42], [0.13, 0.5], [0.03, 0.58]])); kuta.add(white, new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 0.84), 0, 0.56, 0); for (const x of [-0.28, 0.28]) kuta.add(white, cyl(0.05, 0.05, 0.46, 8), x, 0.23, 0.37); kuta.add(white, kg, 0, 0.6, 0.44, 0, 0, 0, 1.1);
  const nich = new THREE.TorusGeometry(0.5, 0.07, 6, 22, Math.PI), fin = lathe([[0, 0], [0.12, 0], [0.07, 0.08], [0.17, 0.2], [0.17, 0.28], [0.06, 0.38], [0.1, 0.44], [0.02, 0.7], [0, 0.72]], 10), leaf = new THREE.SphereGeometry(0.062, 7, 5).scale(1, 1.6, 0.6);
  out.add(scatter(kg, white, L.kudu, L.kc), scatter(pil, white, L.pil, L.pc), scatter(box(0.11, 0.09, 0.12), C.cream, L.dent), scatter(ball(0.055, 7, 5), white, L.bead, L.bc), scatter(kuta.geometries()[0][1], white, L.kuta, L.kuc), scatter(nich, white, L.nich, L.nc), scatter(fin, gold, L.fin), scatter(leaf, white, L.leaf, L.lc));
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: 2 }); for (const k in figs) { const [pose, pal, cell] = k.split('|'); out.add(scatter(painted(pose, +pal, +cell), fm, figs[k])); }
  out.add(B.build()); out.userData.height = y + 4.8; return out;
}
