// =====================================================================
//  CAFÉ PARTS: textures, materials and furniture, all made in code.
//  cafe.js decides where everything goes; this file is what it's made of.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- random numbers that are the same on every visit ----------
let seed = 7;
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ---------- textures ----------
const lattice = new Float32Array(65536); for (let i = 0; i < 65536; i++) lattice[i] = rnd();
function noise(x, y, px, py) {   // smooth noise that repeats every px, py
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const g = (a, b) => lattice[((((b % py) + py) % py) * 251 + (((a % px) + px) % px)) & 65535];
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * ux + (c - a + (a - b - c + d) * ux) * uy;
}
function fbm(u, v, px, py, oct = 4) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(u * px, v * py, px, py); n += a; a *= 0.5; px *= 2; py *= 2; } return s / n; }
function paint(size, fn) {       // fn(u, v) gives [r, g, b] from 0 to 255
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), im = g.createImageData(size, size);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) { const p = fn(x / size, y / size); im.data[i] = p[0]; im.data[i + 1] = p[1]; im.data[i + 2] = p[2]; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function wrap(c, rx, ry, color = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function drawTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const woodCanvas = (dark, light) => paint(512, (u, v) => {
  const warp = fbm(u, v, 2, 6, 3), rings = 0.5 + 0.5 * Math.sin((v * 9 + warp * 2.4) * Math.PI * 2);
  const k = 0.45 * fbm(u, v, 3, 40, 3) + 0.3 * rings * 0.7 + 0.35 * fbm(u, v, 6, 128, 2);
  return mix3(dark, light, clamp(k * 1.35 - 0.2, 0, 1));
});

export function makeMaterials() {
  const std = o => new THREE.MeshStandardMaterial(o);
  const pbr = (n, r, o = {}) => std({ map: load(`cafe_${n}_dif.webp`, r, r, true), normalMap: load(`cafe_${n}_nor.webp`, r, r), ...o });
  const load = (f, rx, ry, color) => { const t = new THREE.TextureLoader().load('textures/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const walnut = woodCanvas([38, 21, 12], [112, 68, 40]), oak = woodCanvas([84, 52, 30], [158, 108, 66]);

  // chequerboard: 4 m of floor, 8 x 8 tiles, each with its own marbling
  const tiles = paint(1024, (u, v) => {
    const tx = Math.floor(u * 8), ty = Math.floor(v * 8), fx = u * 8 - tx, fy = v * 8 - ty, e = Math.min(fx, fy, 1 - fx, 1 - fy);
    if (e < 0.014) return [92, 80, 66];
    const o = lattice[tx * 37 + ty * 91], n = fbm(u + o, v, 24, 24, 3), vein = Math.pow(1 - Math.abs(2 * fbm(u, v + o, 14, 14, 3) - 1), 9);
    const c = (tx + ty) % 2 ? mix3([28, 25, 24], [66, 58, 54], n * 0.7 + vein * 0.5) : mix3([196, 178, 146], [236, 222, 194], n + o * 0.25 - vein * 0.25);
    const worn = 0.86 + 0.14 * smooth(0.014, 0.06, e); return [c[0] * worn, c[1] * worn, c[2] * worn];
  });
  const marble = paint(512, (u, v) => {
    const w = fbm(u, v, 4, 4, 4), a = Math.pow(1 - Math.abs(Math.sin((u + v + w * 1.6) * Math.PI * 3)), 5), b = Math.pow(1 - Math.abs(2 * fbm(u, v, 7, 7, 4) - 1), 14);
    return mix3([240, 234, 224], [140, 130, 122], clamp(a * 0.45 + b * 0.55, 0, 0.8));
  });
  const plaster = paint(512, (u, v) => { const k = fbm(u, v, 5, 5, 5), s = fbm(u, v, 60, 60, 2); return mix3([214, 192, 154], [240, 224, 192], k * 0.8 + s * 0.25); });
  const grain = paint(256, (u, v) => { const k = 90 + 150 * fbm(u, v, 40, 40, 2); return [k, k, k]; });
  const weave = paint(256, (u, v) => { const k = 150 + 70 * Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64) + 30 * fbm(u, v, 30, 30, 2); return [k, k, k]; });

  const M = {
    walnut: pbr('darkwood', 0.6, { color: '#8f8780', roughnessMap: load('cafe_darkwood_rou.webp', 0.6, 0.6), roughness: 0.85 }),
    bent: std({ map: wrap(walnut, 2, 1), color: '#e8b48c', roughness: 0.34 }),
    oak: std({ map: wrap(oak, 1, 1), roughness: 0.55 }),
    tiles: std({ map: wrap(tiles, 0.25, 0.25), roughness: 0.3 }),
    terra: pbr('marble', 0.55, { color: '#f0c9a4', roughness: 0.55 }),
    planks: pbr('planks', 0.4, { color: '#a8968a', roughness: 0.62 }),
    marble: std({ map: wrap(marble, 1, 1), roughness: 0.18 }),
    plaster: std({ map: wrap(plaster, 0.4, 0.4), bumpMap: wrap(plaster, 0.4, 0.4, false), bumpScale: 1.2, roughness: 0.94 }),
    brick: std({ map: load('brick_diff.webp', 0.5, 0.5, true), normalMap: load('brick_nor.webp', 0.5, 0.5), color: '#d9cbbb', roughness: 0.92 }),
    brass: std({ color: '#c99a48', metalness: 1, roughness: 0.27 }),
    iron: std({ color: '#1d1b1a', metalness: 0.6, roughness: 0.5 }),
    steel: std({ color: '#cfcac2', metalness: 1, roughness: 0.25 }),
    velvet: new THREE.MeshPhysicalMaterial({ color: '#17513a', map: load('cafe_velvet_dif.webp', 2, 2, true), normalMap: load('cafe_velvet_nor.webp', 2, 2), roughness: 0.85, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#4f9a70') }),
    leather: pbr('leather', 2, { color: '#2c6b49', roughnessMap: load('cafe_leather_rou.webp', 2, 2), roughness: 0.8 }),
    cloth: std({ color: '#6b5a48', roughness: 0.95, bumpMap: wrap(weave, 4, 4, false), bumpScale: 1 }),
    clothRed: std({ color: '#7a2f28', roughness: 0.95, bumpMap: wrap(weave, 4, 4, false), bumpScale: 1 }),
    sack: std({ color: '#a98d62', map: wrap(weave, 5, 5), roughness: 1 }),
    china: std({ color: '#f6efe2', roughness: 0.16 }),
    coffee: std({ color: '#2a1509', roughness: 0.15 }),
    paper: std({ color: '#efe4cc', roughness: 0.9 }),
    black: std({ color: '#12100f', roughness: 0.4 }),
    terracotta: std({ color: '#b0653f', roughness: 0.85 }),
    soil: std({ color: '#2a1c12', roughness: 1 }),
    pastry: std({ color: '#c98a45', roughness: 0.55 }), pastryDark: std({ color: '#8f5522', roughness: 0.6 }),
    cream: std({ color: '#fbefd6', roughness: 0.6 }), pink: std({ color: '#e59aa6', roughness: 0.6 }), mint: std({ color: '#a9cf9f', roughness: 0.6 }), lilac: std({ color: '#b9a0d0', roughness: 0.6 }), berry: std({ color: '#a3182b', roughness: 0.2 }),
    petalA: std({ color: '#f0c0b8', roughness: 0.8, side: 2 }), petalB: std({ color: '#fff2dc', roughness: 0.8, side: 2 }),
    glass: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0.2, depthWrite: false }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc477').multiplyScalar(3.4) }),
    globe: new THREE.MeshStandardMaterial({ color: '#ffe2b4', emissive: '#ffb866', emissiveIntensity: 1.15, transparent: true, opacity: 0.55, roughness: 0.2, depthWrite: false }),
    fairy: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc978').multiplyScalar(3) }),
    leaf: std({ map: leafTex(), alphaTest: 0.4, side: 2, roughness: 0.7 }),
    olive: std({ color: '#7d8f62', side: 2, roughness: 0.65 }),
    bark: std({ color: '#6b5a46', roughness: 0.95 }),
  };
  return M;
}
function leafTex() {   // one fern frond
  return drawTex(128, 512, (g, w, h) => {
    g.strokeStyle = '#4f6b2c'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 8); g.stroke();
    for (let i = 0; i < 34; i++) for (const s of [-1, 1]) {
      const y = h - 24 - i * 14, l = (w / 2 - 4) * Math.sin(Math.PI * (0.16 + 0.82 * (1 - i / 34))) + 4;
      g.fillStyle = `hsl(${88 + (i * 7) % 16},44%,${24 + i * 0.4}%)`; g.beginPath(); g.moveTo(w / 2, y + 5); g.quadraticCurveTo(w / 2 + s * l * 0.5, y - 12, w / 2 + s * l, y - 14); g.quadraticCurveTo(w / 2 + s * l * 0.5, y + 6, w / 2, y + 5); g.fill();
    }
  });
}

// ---------- shapes ----------
export function box(w, h, d) {   // wood grain runs along the longest side, 1 texture per metre
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, dim = [w, h, d], o = rnd(), long = dim.indexOf(Math.max(...dim));
  for (let i = 0; i < p.count; i++) {
    const na = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2, ax = [0, 1, 2].filter(a => a !== na);
    if (ax[1] === long) ax.reverse(); uv.setXY(i, p.getComponent(i, ax[0]) + o, p.getComponent(i, ax[1]) + o * 3);
  } return g;
}
export const cyl = (r1, r2, h, s = 20, open = false) => new THREE.CylinderGeometry(r1, r2, h, s, 1, open);
export const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const soft = (w, h, d, r = 0.05, s = 4) => new RoundedBoxGeometry(w, h, d, s, r);
export const lathe = (pts, s = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
export const tube = (pts, r, seg = 24, rad = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, rad, closed);
export const ring = (r, t, a = 10, b = 32) => new THREE.TorusGeometry(r, t, a, b).rotateX(Math.PI / 2);

// collects shapes by material and merges them, so a whole room is only a few draw calls
export class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    return this.addM(mat, geo, m);
  }
  addM(mat, geo, m) {
    const g = new THREE.BufferGeometry(); if (geo.index) g.setIndex([...geo.index.array]);
    for (const k of ['position', 'normal', 'uv']) { const a = geo.attributes[k]; if (!a) { g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); continue; } const n = a.itemSize, get = [a.getX, a.getY, a.getZ], d = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) d[i * n + c] = get[c].call(a, i); g.setAttribute(k, new THREE.BufferAttribute(d, n)); }
    g.applyMatrix4(m);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(g); return this;
  }
  merge(other, m) { for (const [mat, list] of other.parts) for (const g of list) this.addM(mat, g, m); return this; }
  geometries() { return this.done || (this.done = [...this.parts].map(([mat, list]) => [mat, mergeGeometries(list)])); }
  build(cast = true) { const out = new THREE.Group(); for (const [mat, g] of this.geometries()) out.add(dress(new THREE.Mesh(g, mat), cast)); return out; }
  instances(ms, cast = true) {
    const out = new THREE.Group();
    for (const [mat, g] of this.geometries()) { const im = new THREE.InstancedMesh(g, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; out.add(dress(im, cast)); }
    return out;
  }
}
const dress = (m, cast) => { m.castShadow = cast && !m.material.transparent && !m.material.isMeshBasicMaterial; m.receiveShadow = !m.material.transparent; if (m.material.transparent) m.renderOrder = 5; return m; };
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export const at = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)).clone(), new THREE.Vector3(s, s, s));

// turns a downloaded model (or some named pieces of it) into a batch, ready to place
export function fromModel(root, name, only, tint, skip) {
  const b = new Batch(), node = root.getObjectByName('m_' + name); node.updateWorldMatrix(true, true);
  const inv = node.matrixWorld.clone().invert();
  node.traverse(o => { if (!o.isMesh || (skip && o.material.name.includes(skip)) || (only && !only.some(k => o.name.includes(k) || o.parent.name.includes(k)))) return; if (tint) o.material.color.set(tint); if (o.material.transmission) o.material.transmission = 0;   /* that kind of glass makes three.js draw the whole room twice */ if (o.material.transparent) o.material.depthWrite = false; b.addM(o.material, o.geometry, inv.clone().multiply(o.matrixWorld)); });
  return b;
}

// an upright arch (used for windows, holes and frames), bottom centre at 0,0
export function arch(w, h, Cls = THREE.Shape) {
  const s = new Cls(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s;
}
export function archWindow(M, w, h) {   // black frame and thin bars, facing z
  const b = new Batch(), outer = arch(w + 0.02, h + 0.01), r = w / 2, spring = h - r;
  const inner = new THREE.Path(); inner.moveTo(-r + 0.07, 0.07); inner.lineTo(-r + 0.07, spring); inner.absarc(0, spring, r - 0.07, Math.PI, 0, true); inner.lineTo(r - 0.07, 0.07); inner.closePath(); outer.holes.push(inner);
  b.add(M.iron, new THREE.ExtrudeGeometry(outer, { depth: 0.09, bevelEnabled: false, curveSegments: 28 }), 0, 0, -0.045);
  for (const x of [-r / 2, 0, r / 2]) { const top = spring + Math.sqrt(r * r - x * x); b.add(M.iron, box(0.03, top, 0.04), x, top / 2, 0); }
  for (let y = spring; y > 0.3; y -= spring / 6) b.add(M.iron, box(w, 0.03, 0.04), 0, y, 0);
  b.add(M.iron, new THREE.TorusGeometry(r / 2, 0.015, 6, 24, Math.PI), 0, spring, 0);
  return b;
}

// ---------- furniture ----------
export function chair(M) {   // bentwood café chair; sits at the origin, facing +z
  const b = new Batch(), W = M.bent;
  b.add(W, new THREE.TorusGeometry(0.195, 0.02, 10, 36).rotateX(Math.PI / 2), 0, 0.455, 0);
  b.add(M.sack, cyl(0.19, 0.19, 0.012, 32), 0, 0.462, 0);
  for (const s of [-1, 1]) b.add(W, tube([[s * 0.14, 0.45, 0.13], [s * 0.155, 0.25, 0.155], [s * 0.18, 0, 0.19]], 0.015, 10));
  b.add(W, tube([[-0.2, 0, -0.24], [-0.17, 0.25, -0.18], [-0.165, 0.46, -0.16], [-0.18, 0.7, -0.2], [-0.13, 0.89, -0.245], [0, 0.94, -0.26], [0.13, 0.89, -0.245], [0.18, 0.7, -0.2], [0.165, 0.46, -0.16], [0.17, 0.25, -0.18], [0.2, 0, -0.24]], 0.0155, 60));
  b.add(W, tube([[-0.1, 0.46, -0.17], [-0.105, 0.66, -0.2], [-0.07, 0.79, -0.23], [0, 0.82, -0.24], [0.07, 0.79, -0.23], [0.105, 0.66, -0.2], [0.1, 0.46, -0.17]], 0.011, 34));
  b.add(W, ring(0.165, 0.01, 8, 30), 0, 0.24, 0);
  return b;
}
export function roundTable(M, r = 0.38) {
  const b = new Batch();
  b.add(M.marble, lathe([[0, 0], [r - 0.012, 0], [r, 0.008], [r, 0.022], [r - 0.008, 0.03], [0, 0.03]], 48), 0, 0.715, 0);
  b.add(M.brass, new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.014, 48, 1, true), 0, 0.73, 0);
  b.add(M.iron, lathe([[0.0, 0.715], [0.15, 0.71], [0.05, 0.68], [0.028, 0.6], [0.024, 0.45], [0.042, 0.4], [0.026, 0.35], [0.034, 0.2], [0.06, 0.13], [0.03, 0.1], [0, 0.1]], 18));
  for (let i = 0; i < 3; i++) { const g = new Batch(); g.add(M.iron, tube([[0.02, 0.15, 0], [0.12, 0.15, 0], [0.2, 0.07, 0], [0.27, 0.015, 0], [0.3, 0.03, 0]], 0.017, 16)); b.merge(g, at(0, 0, 0, i * Math.PI * 2 / 3)); }
  return b;
}
export function communal(M, L = 4) {   // runs along z
  const b = new Batch();
  for (let i = 0; i < 4; i++) b.add(M.oak, box(0.236, 0.055, L), -0.36 + i * 0.24, 0.735, 0);
  for (const z of [-L / 2 + 0.35, L / 2 - 0.35]) { for (const x of [-0.36, 0.36]) b.add(M.walnut, cyl(0.045, 0.032, 0.7, 14), x, 0.35, z); b.add(M.walnut, box(0.78, 0.09, 0.05), 0, 0.66, z); }
  b.add(M.walnut, box(0.05, 0.05, L - 0.7), 0, 0.2, 0); for (const z of [-L / 2 + 0.35, L / 2 - 0.35]) b.add(M.walnut, box(0.72, 0.05, 0.05), 0, 0.2, z);
  return b;
}
export function armchair(M) {
  const b = new Batch(), L = M.leather;
  b.add(L, soft(0.62, 0.2, 0.66, 0.07), 0, 0.37, 0.06); b.add(L, soft(0.9, 0.2, 0.84, 0.06), 0, 0.22, 0);
  b.add(L, soft(0.72, 0.72, 0.2, 0.09), 0, 0.72, -0.34, -0.17);
  for (const s of [-1, 1]) { b.add(L, soft(0.17, 0.42, 0.82, 0.08), s * 0.39, 0.42, 0); b.add(L, soft(0.12, 0.42, 0.24, 0.06), s * 0.36, 0.86, -0.3, -0.17, s * 0.25);
    for (const z of [-0.33, 0.33]) b.add(M.walnut, cyl(0.028, 0.018, 0.13, 10), s * 0.35, 0.065, z);
    for (let i = 0; i < 8; i++) b.add(M.brass, ball(0.009, 6, 5), s * 0.39 + (i - 3.5) * 0.018, 0.25 + 0.0 * i, 0.425); }
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4 - (y % 2); x++) b.add(M.brass, ball(0.011, 8, 6), (x - (3 - (y % 2)) / 2) * 0.16, 0.6 + y * 0.14, -0.215 - y * 0.024);
  return b;
}
export function pendant(M, drop) {   // the lamp hangs with its globe at the origin
  const b = new Batch();
  b.add(M.black, cyl(0.006, 0.006, drop, 6), 0, drop / 2 + 0.2, 0); b.add(M.brass, lathe([[0, 0.29], [0.02, 0.29], [0.03, 0.22], [0.075, 0.17], [0.08, 0.13], [0, 0.13]], 20)); b.add(M.brass, cyl(0.06, 0.06, 0.03, 20), 0, drop + 0.19, 0);
  b.add(M.globe, ball(0.16, 28, 20)); b.add(M.bulb, ball(0.042, 14, 10)); return b;
}
export function cup(M) {
  const b = new Batch();
  b.add(M.china, lathe([[0, 0.012], [0.045, 0.012], [0.075, 0.022], [0.077, 0.018], [0.05, 0.004], [0, 0.002]], 26));
  return b.merge(cupOnly(M), at(0, 0.012, 0));
}
export function cupOnly(M) {
  const b = new Batch();
  b.add(M.china, lathe([[0, 0.003], [0.022, 0], [0.03, 0.012], [0.042, 0.045], [0.044, 0.06], [0.04, 0.058], [0.037, 0.045], [0, 0.045]], 24));
  b.add(M.china, new THREE.TorusGeometry(0.016, 0.004, 8, 16), 0.052, 0.034, 0); b.add(M.coffee, cyl(0.039, 0.039, 0.002, 20), 0, 0.052, 0); return b;
}
export function sugar(M) { const b = new Batch(); b.add(M.china, lathe([[0, 0], [0.03, 0], [0.05, 0.03], [0.048, 0.06], [0.035, 0.07], [0.02, 0.082], [0.008, 0.086], [0.011, 0.1], [0, 0.104]], 20)); return b; }
export function flowers(M, s = 1) {
  const b = new Batch(); b.add(M.china, lathe([[0, 0], [0.03, 0], [0.042, 0.04], [0.02, 0.1], [0.024, 0.13], [0.018, 0.13], [0.014, 0.1], [0, 0.1]], 18), 0, 0, 0, 0, 0, 0, s);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, l = 0.05 + (i % 3) * 0.02, x = Math.cos(a) * l * s, z = Math.sin(a) * l * s, y = (0.24 + (i % 4) * 0.025) * s;
    b.add(M.olive, tube([[0, 0.11 * s, 0], [x * 0.5, 0.18 * s, z * 0.5], [x, y, z]], 0.0025 * s, 5, 4));
    for (let k = 0; k < 6; k++) b.add(i % 2 ? M.petalA : M.petalB, ball(0.017, 7, 5), x + Math.cos(k * 1.05) * 0.014 * s, y, z + Math.sin(k * 1.05) * 0.014 * s, 0, 0, 0, [s, s * 0.6, s]); b.add(M.pastry, ball(0.009 * s, 7, 5), x, y + 0.009 * s, z); }
  return b;
}
export function newspaper(M, print) { const b = new Batch(); b.add(M.paper, box(0.2, 0.012, 0.28), 0, 0.006, 0); const p = new THREE.PlaneGeometry(0.2, 0.28).rotateX(-Math.PI / 2); b.add(print, p, 0, 0.0128, 0); return b; }
export function fern(M) {
  const b = new Batch(); pot(b, M, 0.24, 0.42);
  for (let i = 0; i < 34; i++) { const l = rnd(0.6, 1.05), g = new THREE.PlaneGeometry(0.2, l, 1, 8).translate(0, l / 2, 0), p = g.attributes.position, up = rnd(0.35, 1.15);
    for (let k = 0; k < p.count; k++) { const q = p.getY(k) / l; p.setY(k, l * up * (q - 0.62 * q * q)); p.setZ(k, l * 0.85 * q * (0.35 + 0.65 * q)); } g.computeVertexNormals(); b.add(M.leaf, g, 0, 0.4, 0, 0, i * 2.4 + rnd(0, 0.4)); }
  return b;
}
function pot(b, M, r, h) { b.add(M.terracotta, lathe([[0, 0], [r * 0.68, 0], [r * 0.94, h * 0.82], [r, h * 0.83], [r, h], [r * 0.88, h], [r * 0.86, h * 0.88], [0, h * 0.88]], 30)); b.add(M.soil, cyl(r * 0.87, r * 0.87, 0.01, 24), 0, h * 0.9, 0); }
export function oliveTree(M) {
  const b = new Batch(); pot(b, M, 0.26, 0.46); b.add(M.bark, tube([[0, 0.4, 0], [0.03, 0.8, 0.02], [-0.02, 1.2, 0], [0.01, 1.5, 0]], 0.03, 14));
  const leaf = new THREE.CircleGeometry(0.5, 6).scale(0.026, 0.1, 1), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = rnd(0.25, 0.5), y = rnd(1.55, 2.25), e = [Math.cos(a) * r, y, Math.sin(a) * r]; b.add(M.bark, tube([[0, 1.2 + (i % 4) * 0.08, 0], [e[0] * 0.4, (y + 1.4) / 2 + 0.1, e[2] * 0.4], e], 0.008, 8, 5));
    for (let k = 0; k < 58; k++) { q.setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))); m.compose(new THREE.Vector3(e[0] + rnd(-1, 1) * 0.2, e[1] + rnd(-1, 1) * 0.17, e[2] + rnd(-1, 1) * 0.2), q, new THREE.Vector3(1, 1, 1)); b.addM(M.olive, leaf, m); } }
  return b;
}
export function macaron(M, mat) { const b = new Batch(); for (const s of [0, 1]) b.add(mat, lathe([[0, 0.012], [0.016, 0.01], [0.022, 0.003], [0.022, 0], [0, 0]], 16), 0, s ? 0.018 : 0.013, 0, s ? 0 : Math.PI); b.add(M.cream, cyl(0.019, 0.019, 0.006, 16), 0, 0.0155, 0); return b; }
export function tart(M) { const b = new Batch(); b.add(M.pastry, lathe([[0, 0], [0.035, 0], [0.045, 0.025], [0.04, 0.025], [0.038, 0.018], [0, 0.018]], 20)); b.add(M.cream, cyl(0.038, 0.038, 0.004, 18), 0, 0.02, 0); for (let i = 0; i < 6; i++) b.add(M.berry, ball(0.011, 8, 6), Math.cos(i * 1.05) * 0.022, 0.028, Math.sin(i * 1.05) * 0.022); b.add(M.berry, ball(0.012, 8, 6), 0, 0.031, 0); return b; }
export function cakeStand(M, cake) {
  const b = new Batch(); b.add(M.china, lathe([[0, 0], [0.075, 0], [0.07, 0.012], [0.018, 0.03], [0.016, 0.09], [0.05, 0.108], [0.165, 0.112], [0.168, 0.122], [0, 0.12]], 36));
  if (cake) { b.add(cake, cyl(0.12, 0.12, 0.09, 32), 0, 0.167, 0); b.add(M.cream, cyl(0.123, 0.123, 0.022, 32), 0, 0.216, 0); b.add(M.cream, cyl(0.122, 0.122, 0.01, 32), 0, 0.165, 0); for (let i = 0; i < 9; i++) b.add(M.berry, ball(0.014, 10, 8), Math.cos(i * 0.7) * 0.09, 0.236, Math.sin(i * 0.7) * 0.09); }
  return b;
}
export function dome(M, r = 0.15, h = 0.24) { const b = new Batch(), p = [[r, 0]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; p.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); } b.add(M.glass, lathe(p, 36)); b.add(M.brass, ball(0.016, 12, 8), 0, h + 0.014, 0); b.add(M.brass, ring(r, 0.004, 6, 40), 0, 0.003, 0); return b; }
export function espresso(M) {
  const b = new Batch(), B = M.brass;
  b.add(B, soft(1.05, 0.42, 0.42, 0.04), 0, 0.36, 0); b.add(M.black, soft(1.0, 0.12, 0.46, 0.03), 0, 0.08, 0.02); b.add(M.steel, box(0.86, 0.02, 0.24), 0, 0.15, -0.18);
  for (const s of [-1, 1]) for (const z of [-0.15, 0.15]) b.add(B, cyl(0.02, 0.026, 0.05, 12), s * 0.45, 0.025, z);
  b.add(B, lathe([[0.2, 0], [0.2, 0.05], [0.17, 0.18], [0.1, 0.26], [0.03, 0.29], [0.02, 0.33], [0.035, 0.36], [0, 0.39]], 30), 0, 0.56, 0);
  b.add(B, tube([[-0.05, 0.94, 0], [-0.1, 1.02, 0], [0, 1.06, 0], [0.1, 1.02, 0], [0.05, 0.94, 0]], 0.012, 20)); b.add(B, ring(0.202, 0.012), 0, 0.6, 0);
  for (const x of [-0.28, 0.28]) { b.add(M.steel, cyl(0.05, 0.05, 0.08, 20), x, 0.29, -0.24); b.add(M.black, cyl(0.014, 0.018, 0.17, 12), x, 0.26, -0.36, Math.PI / 2 - 0.15); b.add(M.steel, cyl(0.045, 0.035, 0.03, 18), x, 0.24, -0.24); }
  for (const x of [-0.48, 0.48]) b.add(M.steel, tube([[x, 0.42, -0.2], [x * 1.04, 0.38, -0.3], [x * 1.04, 0.16, -0.32]], 0.008, 12));
  b.add(M.china, cyl(0.045, 0.045, 0.02, 24), 0, 0.42, 0.212, Math.PI / 2); b.add(B, ring(0.047, 0.007), 0, 0.42, 0.22, Math.PI / 2); b.add(M.black, box(0.003, 0.032, 0.003), 0.006, 0.43, 0.226, 0, 0, -0.5);
  for (let i = 0; i < 8; i++) b.merge(cupOnly(M), at(-0.42 + (i % 4) * 0.095, 0.57, i < 4 ? -0.1 : 0.03)); return b;
}

// ---------- smooth shapes from blobs (used for the people and the cat) ----------
// prims: { a, b, ra, rb, flat, bone } = a rounded cone from a to b. Returns points, normals and the bone distances.
export function blobDist(p, q) {
  const f = q.flat || 1, bx = q.b.x - q.a.x, by = q.b.y - q.a.y, bz = (q.b.z - q.a.z) * f, px = p.x - q.a.x, py = p.y - q.a.y, pz = (p.z - q.a.z) * f;
  const l = bx * bx + by * by + bz * bz, t = l > 1e-8 ? clamp((px * bx + py * by + pz * bz) / l, 0, 1) : 0;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (q.ra + (q.rb - q.ra) * t);
}
export function blobMesh(prims, cell = 0.02, k = 0.035) {
  const lo = new THREE.Vector3(9, 9, 9), hi = new THREE.Vector3(-9, -9, -9), v = new THREE.Vector3();
  for (const q of prims) for (const e of [q.a, q.b]) { const r = Math.max(q.ra, q.rb) + cell * 2.5; lo.min(v.copy(e).subScalar(r)); hi.max(v.copy(e).addScalar(r)); }
  return surface(p => { let d = 9; for (const q of prims) { const e = blobDist(p, q), h = clamp(0.5 + 0.5 * (e - d) / k, 0, 1); d = e + (d - e) * h - k * h * (1 - h); } return d; }, lo, hi, cell);
}
// turns any "how far am I from the skin" function into a mesh
export function surface(f, lo, hi, cell) {
  const v = new THREE.Vector3(), n = [0, 1, 2].map(i => Math.ceil((hi.getComponent(i) - lo.getComponent(i)) / cell) + 1), [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) val[id(x, y, z)] = f(v.set(lo.x + x * cell, lo.y + y * cell, lo.z + z * cell));
  const vert = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, i = e & 1, j = (e >> 1) & 1, A = [0, 0, 0]; A[(ax + 1) % 3] = i; A[(ax + 2) % 3] = j; const B = [...A]; B[ax] = 1;
      const a = val[id(x + A[0], y + A[1], z + A[2])], b = val[id(x + B[0], y + B[1], z + B[2])]; if ((a < 0) !== (b < 0)) { const t = a / (a - b); sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; c++; } }
    if (c) { vert[id(x, y, z)] = pos.length / 3; pos.push(lo.x + (x + sx / c) * cell, lo.y + (y + sy / c) * cell, lo.z + (z + sz / c) * cell); }
  }
  const step = [1, nx, nx * ny];
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const i = id(x, y, z); for (let ax = 0; ax < 3; ax++) { const a = val[i] < 0, b = val[i + step[ax]] < 0; if (a === b) continue;
    const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], q = [vert[i], vert[i - u], vert[i - u - w], vert[i - w]]; if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const nor = new Float32Array(pos.length), e = 0.004, p = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]; v.set(f(p.set(x + e, y, z)) - f(p.set(x - e, y, z)), f(p.set(x, y + e, z)) - f(p.set(x, y - e, z)), f(p.set(x, y, z + e)) - f(p.set(x, y, z - e))).normalize().toArray(nor, i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
