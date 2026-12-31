// =====================================================================
//  CAFÉ PEOPLE: soft, misty, faceless figures. Each body is one smooth
//  shape moved by simple joints; the hands and feet are told where to go
//  and the elbows and knees follow.
// =====================================================================
import * as THREE from 'three';
import { blobMesh, blobDist, clamp, smooth } from './cafe-parts.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NAMES = ['pel', 'che', 'nek', 'hed', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hiL', 'knL', 'anL', 'toL', 'hiR', 'knR', 'anR', 'toR'];
export const BONES = [['pel', 'che'], ['che', 'nek'], ['nek', 'hed'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['hiL', 'knL'], ['knL', 'anL'], ['hiR', 'knR'], ['knR', 'anR'], ['anL', 'toL'], ['anR', 'toR']];
export const joints = () => Object.fromEntries(NAMES.map(n => [n, V()]));
const d = V(), side = V(), up = V();
function limb(a, target, l1, l2, pole, mid, end) {   // bend a two-part limb so it reaches the target
  d.copy(target).sub(a); const L = clamp(d.length(), 0.08, l1 + l2 - 0.002); d.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  side.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  mid.copy(a).addScaledVector(d, x).addScaledVector(side, h); end.copy(a).addScaledVector(d, L);
}
const pole = V();
// pose: { y, lean, sway, nod, haL, haR, anL, anR } in metres, facing +z
export function solve(o, J) {
  J.pel.set(o.sway || 0, o.y, o.z || 0); up.set((o.side || 0), Math.cos(o.lean || 0), Math.sin(o.lean || 0)).normalize();
  J.che.copy(J.pel).addScaledVector(up, 0.33); J.nek.copy(J.che).addScaledVector(up, 0.17);
  const n = (o.lean || 0) * 0.6 + (o.nod || 0); J.hed.copy(J.nek).add(d.set((o.side || 0) + (o.tilt || 0), Math.cos(n), Math.sin(n)).normalize().multiplyScalar(0.13));
  for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
    J['sh' + S].copy(J.che).addScaledVector(up, 0.11).add(d.set(s * 0.175, 0, 0));
    limb(J['sh' + S], o['ha' + S], 0.28, 0.27, pole.set(s * 0.28, -1, -0.5), J['el' + S], J['ha' + S]);
    J['hi' + S].set(J.pel.x + s * 0.09, J.pel.y - 0.03, J.pel.z);
    limb(J['hi' + S], o['an' + S], 0.44, 0.43, pole.set(s * 0.1, 0.15, 1), J['kn' + S], J['an' + S]);
    J['to' + S].copy(J['an' + S]).add(d.set(s * 0.02, -0.035, 0.13));
  }
  return J;
}
export const REST = {
  stand: { y: 0.93, lean: 0.02, haL: V(0.25, 0.87, 0.08), haR: V(-0.25, 0.87, 0.08), anL: V(0.1, 0.075, 0), anR: V(-0.1, 0.075, 0) },
  sit: { y: 0.57, lean: 0.08, haL: V(0.16, 0.8, 0.36), haR: V(-0.16, 0.8, 0.36), anL: V(0.12, 0.075, 0.44), anR: V(-0.12, 0.075, 0.4) },
};
export function body(kind, look, cell = 0.024, skirt = true) {
  const J = solve(REST[kind], joints()), P = [], c = (a, b, ra, rb, bone, flat) => P.push({ a, b, ra, rb, bone, flat }), off = (p, x, y, z) => p.clone().add(V(x, y, z));
  const w = look === 'broad' ? 1.12 : 1, sk = look !== 'broad';
  c(off(J.pel, 0, -0.05, 0), J.che, 0.142, 0.138 * w, 0, 1.4); c(J.che, off(J.nek, 0, -0.05, 0), 0.142 * w, 0.075, 1, 1.35); c(J.shL, J.shR, 0.062 * w, 0.062 * w, 1);
  c(off(J.nek, 0, -0.03, 0), J.hed, 0.058, 0.055, 2); c(off(J.hed, 0, 0.005, 0.015), off(J.hed, 0, 0.075, 0), 0.08, 0.1, 2);
  if (look === 'bun') c(off(J.hed, 0, 0.17, -0.07), off(J.hed, 0, 0.18, -0.08), 0.045, 0.045, 2);
  if (look === 'long') { c(off(J.hed, 0, 0.1, -0.03), off(J.hed, 0, -0.16, -0.08), 0.09, 0.07, 2, 1.3); }
  if (look === 'broad') c(off(J.hed, 0, 0.12, -0.01), off(J.hed, 0, 0.13, -0.02), 0.088, 0.088, 2);
  for (const [S, a, l, f] of [['L', 3, 7, 11], ['R', 5, 9, 12]]) {
    c(J['sh' + S], J['el' + S], 0.062 * w, 0.05 * w, a); c(J['el' + S], J['ha' + S], 0.05, 0.036, a + 1); d.copy(J['ha' + S]).sub(J['el' + S]).normalize(); c(J['ha' + S], J['ha' + S].clone().addScaledVector(d, 0.07), 0.031, 0.024, a + 1);
    c(J['hi' + S], J['kn' + S], sk ? 0.09 : 0.082, 0.057, l); c(J['kn' + S], J['an' + S], 0.054, 0.034, l + 1); c(J['an' + S], J['to' + S], 0.038, 0.03, f);
  }
  if (!sk && kind === 'stand') c(off(J.pel, 0, 0.05, 0), off(J.pel, 0, -0.2, 0), 0.15, 0.165, 0, 1.3);   // a jacket
  if (sk && skirt && kind === 'stand') c(off(J.pel, 0, 0.02, 0), V(0, 0.52, 0), 0.13, 0.19, 0, 1.25);
  if (sk && kind === 'sit') c(J.hiL.clone().lerp(J.hiR, 0.5), J.knL.clone().lerp(J.knR, 0.5), 0.11, 0.1, 0, 1);
  const g = blobMesh(P, cell, 0.05), p = g.attributes.position, si = new Float32Array(p.count * 4), sw = new Float32Array(p.count * 4), v = V(), best = new Float32Array(13);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); best.fill(9);
    for (const q of P) best[q.bone] = Math.min(best[q.bone], Math.max(0, blobDist(v, q)));
    const top = [...best.keys()].sort((a, b) => best[a] - best[b]).slice(0, 4), ws = top.map(b => 1 / Math.pow(best[b] + 0.018, 4)), sum = ws.reduce((a, b) => a + b);
    top.forEach((b, k) => { si[i * 4 + k] = b; sw[i * 4 + k] = ws[k] / sum; });
  }
  g.setAttribute('aBone', new THREE.BufferAttribute(si, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(sw, 4)); g.userData.bind = J; return g;
}
const VERT = `
  uniform mat4 uBones[13]; uniform float uTime; uniform float uSeed; attribute vec4 aBone; attribute vec4 aWeight; varying vec3 vN; varying vec3 vW; varying vec3 vL;
  void main(){
    mat4 m = uBones[int(aBone.x)] * aWeight.x + uBones[int(aBone.y)] * aWeight.y + uBones[int(aBone.z)] * aWeight.z + uBones[int(aBone.w)] * aWeight.w;
    vec4 p = m * vec4(position, 1.0); vec3 n = normalize(mat3(m) * normal);
    p.xyz += n * (sin(p.y * 13.0 + uTime * 1.1 + uSeed) + sin(p.x * 17.0 - uTime * 0.8 + p.z * 11.0)) * 0.0045;
    vL = p.xyz; vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = `
  uniform vec3 uTint; uniform vec3 uBody; uniform vec3 uRim; uniform vec3 uSun; uniform float uSolid; uniform float uFade; uniform float uTime; uniform float uSeed; uniform float uFeet; varying vec3 vN; varying vec3 vW; varying vec3 vL;
  float h(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main(){
    vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float f = clamp(dot(n, v), 0.0, 1.0);
    float mist = n3(vL * 4.5 + vec3(uSeed, -uTime * 0.22, uTime * 0.1)) * 0.6 + n3(vL * 11.0 - vec3(0.0, uTime * 0.35, uSeed)) * 0.4;
    float a = pow(smoothstep(0.02, 0.95, f), 1.25) * mix(0.42 + uSolid, 0.9 + uSolid * 0.2, mist) * mix(1.0, smoothstep(0.0, 0.75, vL.y), uFeet);
    float sun = max(0.0, dot(n, normalize(uSun))), top = n.y * 0.5 + 0.5;
    vec3 c = uTint * uBody * (0.22 + 0.24 * top + 0.5 * sun + 0.18 * mist) + uRim * pow(1.0 - f, 2.0) * 0.4;
    gl_FragColor = vec4(c, a * uFade);
  }`;
const shapes = {};
const TINTS = ['#ffe9cc', '#f6d9bd', '#ffdcb4', '#e9dcc8', '#f3cfb4', '#e6dcd2', '#f7e2b8', '#eccfc4'];
let count = 0;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), d0 = V(), d1 = V(), t0 = V();

export class Person {
  // the last part sets the light they stand in: { body, rim, sun, solid }
  constructor(scene, kind, look, { body: glow = [1.12, 0.76, 0.4], rim = [1, 0.6, 0.28], sun = [1, 0.55, -0.35], solid = 0 } = {}) {
    const key = kind + look, geo = shapes[key] || (shapes[key] = body(kind, look)), id = count++;
    this.J = joints(); this.bind = geo.userData.bind; this.seed = id * 7.31; this.group = new THREE.Group(); scene.add(this.group);
    this.pose = { ...REST[kind] }; for (const k of ['haL', 'haR', 'anL', 'anR']) this.pose[k] = REST[kind][k].clone();
    this.kind = kind; this.fade = 1; this.near = 1; this.phase = 0; this.bones = BONES.map(() => new THREE.Matrix4());
    this.u = { uBones: { value: this.bones }, uTime: { value: 0 }, uSeed: { value: this.seed }, uTint: { value: new THREE.Color(TINTS[id % TINTS.length]) }, uBody: { value: V(...glow) }, uRim: { value: V(...rim) }, uSun: { value: V(...sun) }, uSolid: { value: solid }, uFade: { value: 1 }, uFeet: { value: kind === 'stand' ? 0.85 : 0.35 } };
    const mat = o => { const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, ...o }); m.uniforms = this.u; return m; };
    // the first pass only marks the shape, so the arms don't show through the body
    const a = new THREE.Mesh(geo, mat({ colorWrite: false })), b = new THREE.Mesh(geo, mat({ depthWrite: false })); a.renderOrder = 10; b.renderOrder = 11;
    for (const m of [a, b]) { m.frustumCulled = false; this.group.add(m); }
  }
  hold(obj, hand = 'haR') { this.held = obj; this.hand = hand; this.group.add(obj); }
  update(t, dt, cam) {
    if (this.act) this.act(this, t, dt);
    solve(this.pose, this.J);
    BONES.forEach(([a, b], i) => {
      d0.copy(this.bind[b]).sub(this.bind[a]).normalize(); d1.copy(this.J[b]).sub(this.J[a]).normalize(); q.setFromUnitVectors(d0, d1);
      this.bones[i].makeRotationFromQuaternion(q).setPosition(this.J[a]).multiply(m4.makeTranslation(t0.copy(this.bind[a]).negate()));
    });
    if (this.held && this.hand) { d1.copy(this.J[this.hand]).sub(this.J[this.hand === 'haR' ? 'elR' : 'elL']).normalize(); this.held.position.copy(this.J[this.hand]).addScaledVector(d1, 0.06); if (this.holdAt) this.held.position.add(this.holdAt); }
    const g = this.group.position, dist = Math.hypot(cam.x - g.x, cam.z - g.z), sameFloor = Math.abs(cam.y - 1.85 - g.y) < 1.9;
    this.near += ((sameFloor ? 0.12 + 0.88 * smooth(0.45, 1.25, dist) : 1) - this.near) * Math.min(1, dt * 4);
    this.u.uFade.value = this.near * this.fade; this.u.uTime.value = t; this.group.visible = this.fade > 0.01;
  }
}

// ---------- what they do ----------
const breathe = (p, t, s = 1) => { p.pose.y = REST[p.kind].y + Math.sin(t * 1.3 + p.seed) * 0.004 * s; };
const pulse = (t, period, len, seed) => { const x = ((t + seed * 3.7) % period) / len; return x > 1 ? 0 : smooth(0, 0.3, x) * (1 - smooth(0.7, 1, x)); };
const TABLE = { L: V(0.15, 0.785, 0.4), R: V(-0.17, 0.785, 0.4) };
export const acts = {
  drink(p, t) {
    breathe(p, t); const k = pulse(t, 11 + (p.seed % 5), 4.6, p.seed), o = p.pose;
    o.haR.copy(TABLE.R).lerp(d.set(-0.03, 1.13 + 0.0, 0.2), k); o.haR.y += Math.sin(k * Math.PI) * 0.03; o.haL.copy(TABLE.L); o.lean = 0.1 - k * 0.04; o.nod = 0.1 - k * 0.12; o.side = Math.sin(t * 0.3 + p.seed) * 0.02;
    if (p.held) p.held.rotation.x = -k * 0.45;
  },
  talk(p, t) {
    breathe(p, t); const o = p.pose, k = 0.5 + 0.5 * Math.sin(t * 0.37 + p.seed), g = pulse(t, 7.3, 3.4, p.seed);
    o.lean = 0.12 + k * 0.14; o.nod = Math.sin(t * 1.7 + p.seed) * 0.05 * k; o.tilt = Math.sin(t * 0.6 + p.seed) * 0.1; o.haL.copy(TABLE.L).setX(0.12);
    o.haR.copy(TABLE.R).add(d.set(-0.06 * g, g * (0.13 + 0.03 * Math.sin(t * 3.1)), 0.02 * g));
  },
  chin(p, t) { breathe(p, t); const o = p.pose; o.lean = 0.24 + Math.sin(t * 0.21 + p.seed) * 0.03; o.nod = 0.06 + Math.sin(t * 0.4 + p.seed) * 0.05; o.haR.set(-0.045, 1.05, 0.27 + (o.lean - 0.24) * 0.4); o.haL.copy(TABLE.L).setX(0.08); o.tilt = -0.08 + Math.sin(t * 0.17) * 0.05; },
  read(p, t) {
    breathe(p, t); const o = p.pose, c = (t + p.seed) % (p.slow || 12), k = clamp(c / 1.8, 0, 1), a = p.armchair ? 0.03 : 0, y = p.armchair ? 0.86 : 0.8, z = p.armchair ? 0.36 : 0.38;
    o.lean = p.armchair ? -0.16 : 0.16; o.nod = 0.42; o.haL.set(0.15, y, z); o.haR.set(-0.15 + (k < 1 ? Math.sin(k * Math.PI) * 0.2 : 0), y + (k < 1 ? Math.sin(k * Math.PI) * 0.07 : 0), z + a);
    if (p.page) p.page.rotation.z = k < 1 ? smooth(0, 1, k) * Math.PI : 0;
  },
  idle(p, t) { breathe(p, t); const o = p.pose, s = Math.sin(t * 0.45 + p.seed); o.sway = s * 0.035; o.side = -s * 0.04; o.tilt = Math.sin(t * 0.33 + p.seed) * 0.08; o.nod = 0.05 + Math.sin(t * 0.27 + p.seed) * 0.08; o.haL.set(0.24 + s * 0.02, 0.86, 0.1); o.haR.set(-0.24 + s * 0.02, 0.86, 0.1); },
  rail(p, t) { breathe(p, t); const o = p.pose, k = p.leanMore ? 1 : 0; o.y = 0.9; o.lean = 0.32 + k * 0.16 + Math.sin(t * 0.25 + p.seed) * 0.03; o.nod = 0.2 + k * 0.25 + Math.sin(t * 0.31 + p.seed) * 0.12; o.tilt = Math.sin(t * 0.19 + p.seed) * 0.12; o.z = -0.12; o.haL.set(0.17, 1.06, 0.36); o.haR.set(-0.14, 1.06, 0.38); },
};
// walk towards a point; returns true once there
export function walkTo(p, x, z, dt, speed = 0.85) {
  const g = p.group, dx = x - g.position.x, dz = z - g.position.z, L = Math.hypot(dx, dz);
  p.go = p.go || 0; p.go += ((L > 0.05 ? 1 : 0) - p.go) * Math.min(1, dt * 5);
  if (L > 0.05) { const s = Math.min(L, speed * dt * Math.max(0.3, p.go)); g.position.x += dx / L * s; g.position.z += dz / L * s; turnTo(p, Math.atan2(dx, dz), dt, 5); }
  stride(p, dt, speed); return L <= 0.05;
}
export function turnTo(p, a, dt, k = 3) { const r = p.group.rotation; let e = (a - r.y) % (Math.PI * 2); if (e > Math.PI) e -= Math.PI * 2; if (e < -Math.PI) e += Math.PI * 2; r.y += e * Math.min(1, dt * k); }
export function stride(p, dt, speed = 0.85) {
  const k = p.go || 0, o = p.pose; p.phase += dt * speed * 5.6 * k;
  for (const [s, S] of [[1, 'L'], [-1, 'R']]) { const a = p.phase + (s > 0 ? 0 : Math.PI); o['an' + S].set(s * 0.09, 0.075 + Math.max(0, Math.cos(a)) * 0.09 * k, Math.sin(a) * 0.23 * k); if (!p.busy) o['ha' + S].set(s * 0.235, 0.88, 0.06 - Math.sin(a) * 0.17 * k); }
  o.y = 0.925 - 0.012 * k + Math.cos(p.phase * 2) * 0.012 * k; o.lean = 0.02 + 0.04 * k; o.sway = Math.sin(p.phase) * 0.012 * k;
}
