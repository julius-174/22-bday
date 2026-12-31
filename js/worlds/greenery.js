// =====================================================================
//  GREENERY: blossoms, leaves and climbing vines, each kind drawn in one go.
//  Used by the café; any other world can use it too.
// =====================================================================
import * as THREE from 'three';
import { rnd, tube, Batch } from './cafe-parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function petals(rings) {   // each petal is a small cupped kite
  const pos = [], col = [], idx = [];
  for (const [n, len, wide, lift, turn, shade] of rings) for (let i = 0; i < n; i++) {
    const a = turn + i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), b = pos.length / 3, put = (r, w, y, k) => { pos.push(c * r - s * w, s * r + c * w, y); col.push(k, k, k); };
    put(0, 0, 0, shade * 0.66); put(len * 0.6, wide, lift * 0.6, shade * 0.93); put(len * 0.95, wide * 0.5, lift, shade); put(len * 0.95, -wide * 0.5, lift, shade); put(len * 0.6, -wide, lift * 0.6, shade * 0.93);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2, b, b + 4, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const BLOSSOM = petals([[5, 0.5, 0.27, 0.16, 0, 1], [4, 0.33, 0.2, 0.27, 0.6, 0.93]]);
const LEAF = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.3, 0.3, 0.07, 0.17, 0.72, 0.03, 0, 1, -0.08, -0.17, 0.72, 0.03, -0.3, 0.3, 0.07, 0, 0.4, 0], 3)); g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]); g.computeVertexNormals(); return g; })();
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Z = V(0, 0, 1), m = new THREE.Matrix4(), c = new THREE.Color();

export class Greenery {
  constructor() { this.flowers = []; this.leaves = []; this.stems = new Batch(); }
  flower(p, n, size, color) { this.flowers.push([p.clone(), n.clone(), size, color]); }
  leaf(p, n, size, color) { this.leaves.push([p.clone(), n.clone(), size, color || this.green()]); }
  green() { return `hsl(${rnd(78, 118)},${rnd(34, 52)}%,${rnd(20, 38)}%)`; }
  // a vine that wanders over a flat surface. o = corner, u/v = directions along it, n = out of it
  climb({ o, u, v, n }, x, y, length, angle, ok, bark, { thick = 1, bloom = 0, colors = ['#fff4e2'], wander = 0.55 } = {}) {
    const pts = [], step = 0.09; let a = angle, k = 0;
    const at = (x, y, h) => o.clone().addScaledVector(u, x).addScaledVector(v, y).addScaledVector(n, h);
    for (; k < length / step; k++) {
      a += rnd(-wander, wander) * 0.7 + (angle - a) * 0.07; const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
      if (!ok(nx, ny)) { a += rnd() > 0.5 ? 1.3 : -1.3; if (rnd() < 0.12) break; continue; }
      x = nx; y = ny; if (k % 3 === 0) pts.push(at(x, y, 0.02 + rnd(0, 0.02)).toArray());
      for (let i = 0; i < 2 * thick; i++) this.leaf(at(x + rnd(-0.11, 0.11) * thick, y + rnd(-0.09, 0.09) * thick, rnd(0.03, 0.12)), n.clone().add(V(rnd(-0.6, 0.6), rnd(-0.7, 0.2), rnd(-0.6, 0.6))), rnd(0.07, 0.14));
      if (rnd() < bloom) this.flower(at(x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), rnd(0.09, 0.16)), n.clone().add(V(rnd(-0.4, 0.4), rnd(-0.4, 0.3), rnd(-0.4, 0.4))), rnd(0.1, 0.18), colors[Math.floor(rnd(0, colors.length - 0.01))]);
    }
    if (pts.length > 3) this.stems.add(bark, tube(pts, 0.008 * thick, pts.length * 2, 4));
  }
  // a strand hanging straight down
  hang(p, length, bark, { bloom = 0.1, colors = ['#fff4e2'], size = 1 } = {}) {
    const pts = []; let x = 0, z = 0; for (let y = 0; y < length; y += 0.07) { x += rnd(-0.012, 0.012); z += rnd(-0.012, 0.012); if (Math.round(y / 0.07) % 3 === 0) pts.push([p.x + x, p.y - y, p.z + z]); const s = 1 - y / length * 0.45, w = V(p.x + x + rnd(-0.05, 0.05), p.y - y, p.z + z + rnd(-0.05, 0.05));
      this.leaf(w, V(rnd(-1, 1), rnd(-0.6, 0.3), rnd(-1, 1)), rnd(0.07, 0.12) * s * size); if (rnd() < bloom) this.flower(w, V(rnd(-1, 1), rnd(-0.8, 0.1), rnd(-1, 1)), rnd(0.09, 0.15) * size, colors[Math.floor(rnd(0, colors.length - 0.01))]); }
    if (pts.length > 2) this.stems.add(bark, tube(pts, 0.005, pts.length, 3));
  }
  build(scene) {
    const make = (list, geo, mat, down) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([p, n, s, color], i) => { q.setFromUnitVectors(Z, n.normalize()); q2.setFromAxisAngle(Z, down ? Math.PI + rnd(-0.9, 0.9) : rnd(0, 6.28)); m.compose(p, q.multiply(q2), V(s, s, s)); im.setMatrixAt(i, m); im.setColorAt(i, c.set(color)); }); im.frustumCulled = false; im.receiveShadow = true; scene.add(im); return im; };
    if (this.flowers.length) make(this.flowers, BLOSSOM, new THREE.MeshStandardMaterial({ side: 2, roughness: 0.75, vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.05 }));
    if (this.leaves.length) make(this.leaves, LEAF, new THREE.MeshStandardMaterial({ side: 2, roughness: 0.55, emissive: '#3d5a1c', emissiveIntensity: 0.16 }), true);
    scene.add(this.stems.build(false));
  }
}
