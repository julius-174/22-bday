// =====================================================================
//  CLUB PEOPLE: the sea of dancers (hundreds of soft dark figures, moved
//  entirely by the graphics card) and two detailed people: the bartender
//  and the DJ.
// =====================================================================
import * as THREE from 'three';
import { blobDist, surface, clamp, smooth, rnd } from './cafe-parts.js';
import { solve, joints, REST, BONES, body } from './cafe-people.js';
import { light, uniforms, LIGHT, HAZE } from './club-light.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = Math.sin, PI2 = Math.PI * 2;
const d0 = V(), d1 = V(), t0 = V(), q0 = new THREE.Quaternion(), mt = new THREE.Matrix4();
function boneMatrix(bind, J, i, out) { const [a, b] = BONES[i]; d0.copy(bind[b]).sub(bind[a]).normalize(); d1.copy(J[b]).sub(J[a]).normalize(); q0.setFromUnitVectors(d0, d1); return out.makeRotationFromQuaternion(q0).setPosition(J[a]).multiply(mt.makeTranslation(t0.copy(bind[a]).negate())); }

// ---------- the moves. b counts beats (each move repeats every four), arms are { x, y, z } from the feet ----------
const hop = b => Math.abs(S(b * Math.PI)), dip = b => 0.5 + 0.5 * Math.cos(b * PI2);   // dip = 1 on the beat
const MOVES = [
  (b, o) => { const s = S(b * Math.PI / 2), k = dip(b); o.sway = s * 0.05; o.side = -s * 0.06; o.y = 0.915 - k * 0.018; o.nod = 0.08 + k * 0.1; o.haL.set(0.24, 0.9 + s * 0.02, 0.12); o.haR.set(-0.24, 0.9 - s * 0.02, 0.12); },                                             // a gentle sway
  (b, o) => { const s = S(b * Math.PI / 2), k = dip(b); o.sway = s * 0.09; o.side = -s * 0.1; o.tilt = s * 0.08; o.y = 0.9 - k * 0.035; o.haL.set(0.2 + s * 0.05, 1.08 + k * 0.05, 0.26); o.haR.set(-0.2 + s * 0.05, 1.08 + (1 - k) * 0.05, 0.26); o.anL.set(0.13 + Math.max(0, s) * 0.09, 0.075 + Math.max(0, S(b * Math.PI)) * 0.03, 0); o.anR.set(-0.13 + Math.min(0, s) * 0.09, 0.075, 0); },   // side to side
  (b, o) => { const k = dip(b), s = S(b * Math.PI); o.y = 0.9 - k * 0.05; o.lean = 0.12 + k * 0.1; o.nod = 0.14 + k * 0.22; o.haL.set(0.17, 1.12 + s * 0.09, 0.3); o.haR.set(-0.17, 1.12 - s * 0.09, 0.3); },                                                             // head down, bouncing
  (b, o) => { const k = dip(b), s = S(b * Math.PI / 2); o.sway = s * 0.04; o.y = 0.905 - k * 0.04; o.nod = -0.05; o.tilt = s * 0.07; o.haR.set(-0.22 + s * 0.05, 1.86 - k * 0.12, 0.13); o.haL.set(0.25, 0.98, 0.18); },                                                         // one hand pumping in the air
  (b, o) => { const s = S(b * Math.PI / 2), k = dip(b); o.sway = s * 0.07; o.side = -s * 0.1; o.y = 0.91 - k * 0.025; o.nod = -0.16; o.haL.set(0.24 + s * 0.17, 1.84, 0.06); o.haR.set(-0.24 + s * 0.17, 1.84, 0.06); },                                                          // both arms up, swaying
  (b, o) => { const h = hop(b); o.y = 0.86 + h * 0.15; o.nod = -0.06; o.haL.set(0.27, 1.72 + h * 0.16, 0.12); o.haR.set(-0.27, 1.72 + h * 0.16, 0.12); const f = 0.075 + Math.max(0, h - 0.35) * 0.17; o.anL.set(0.1, f, -h * 0.03); o.anR.set(-0.1, f, -h * 0.03); },                 // jumping, arms up
  (b, o) => { const h = hop(b), s = S(b * Math.PI / 2); o.y = 0.865 + h * 0.13; o.lean = 0.06; o.haR.set(-0.18, 1.62 + h * 0.27, 0.2); o.haL.set(0.24, 1.02 + h * 0.1, 0.2); o.tilt = s * 0.06; const f = 0.075 + Math.max(0, h - 0.35) * 0.14; o.anL.set(0.11, f, 0); o.anR.set(-0.11, f, 0); },     // jumping, fist up
  (b, o) => { const s = S(b * Math.PI), c = Math.cos(b * Math.PI); o.sway = s * 0.075; o.z = c * 0.03; o.side = -s * 0.12; o.y = 0.89; o.nod = -0.08; o.tilt = -s * 0.1; o.haL.set(0.12 + s * 0.08, 1.78 + c * 0.04, 0.05); o.haR.set(-0.12 + s * 0.08, 1.8 - c * 0.04, 0.02); },              // hips, hands above the head
];
const FRAMES = 48, ROWS = FRAMES + 1;
function bakeMoves(bind) {   // every move, frame by frame, stored as a picture the graphics card can read
  const w = 39, h = MOVES.length * ROWS, d = new Uint16Array(w * h * 4), J = joints(), m = new THREE.Matrix4();
  MOVES.forEach((move, k) => { for (let f = 0; f < ROWS; f++) { const o = { ...REST.stand }; for (const n of ['haL', 'haR', 'anL', 'anR']) o[n] = REST.stand[n].clone(); move(f / FRAMES * 4, o); solve(o, J); for (let i = 0; i < 13; i++) { const e = boneMatrix(bind, J, i, m).elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[((k * ROWS + f) * w + i * 3 + r) * 4 + c] = THREE.DataUtils.toHalfFloat(e[c * 4 + r]); } } });
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const VERT = `
  uniform sampler2D uMoves; uniform float uBeats, uEnergy; attribute vec4 aBone, aWeight; attribute vec4 iAt; attribute vec4 iWho; varying vec3 vN, vW, vL, vTint; varying float vY;
  ${LIGHT}
  mat4 bone(float i, float row){ float y = (row + .5) / ${(MOVES.length * ROWS).toFixed(1)}; vec4 a = texture2D(uMoves, vec2((i * 3. + .5) / 39., y)), b = texture2D(uMoves, vec2((i * 3. + 1.5) / 39., y)), c = texture2D(uMoves, vec2((i * 3. + 2.5) / 39., y)); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
  mat4 pose(float row){ return bone(aBone.x, row) * aWeight.x + bone(aBone.y, row) * aWeight.y + bone(aBone.z, row) * aWeight.z; }
  float hash(float x){ return fract(sin(x * 127.1) * 43758.5); }
  // calm people sway, wild people jump; the louder the song, the more of them go wild. Everyone picks a new move every 8 beats or so
  float choose(float n){ float r = hash(iWho.x * 3.7 + n * 1.31), e = clamp(uEnergy * 1.15 - .2 + iWho.w * .35, 0., 1.); float calm = floor(r * 4.), wild = 3. + floor(r * 4.999); return hash(iWho.x + n * 7.7) < e ? wild : calm; }
  void main(){
    float beats = uBeats + (iWho.x - .5) * .16, turn = beats / 8. + iWho.x * 5., n = floor(turn), f = mod(beats, 4.) / 4. * ${FRAMES.toFixed(1)};
    mat4 m = pose(choose(n) * ${ROWS.toFixed(1)} + f); float k = smoothstep(.93, 1., fract(turn)); if (k > 0.) { mat4 b = pose(choose(n + 1.) * ${ROWS.toFixed(1)} + f); m = m * (1. - k) + b * k; }
    vec3 p = (m * vec4(position, 1.)).xyz, no = normalize(mat3(m) * normal); float s = iWho.y, c = cos(iAt.w), si = sin(iAt.w); mat3 r = mat3(c, 0., -si, 0., 1., 0., si, 0., c);
    vec4 w = vec4(r * (p * s) + iAt.xyz, 1.); vW = w.xyz; vN = r * no; vY = position.y;
    float cloth = iWho.z; vTint = cloth < .16 ? vec3(.62, .54, .48) : cloth < .3 ? vec3(.3, .07, .04) : cloth < .4 ? vec3(.1, .16, .18) : vec3(.075, .058, .052); float skin = max(smoothstep(1.47, 1.5, position.y), smoothstep(.2, .22, abs(position.x)) * step(position.y, 1.12)); vTint = mix(vTint, vec3(.24, .13, .085), skin * .8); if (position.y > 1.62 || (position.y > 1.44 && position.z < -.03)) vTint = vec3(.03, .02, .018); if (position.y < .86 && abs(position.x) < .2) vTint = vec3(.05, .05, .065);
    vL = clubLight(vW, vN); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = `
  varying vec3 vN, vW, vL, vTint; varying float vY; ${HAZE}
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = pow(1. - max(dot(n, v), 0.), 2.2); vec3 c = vTint * vL + vL * rim * .24;
    gl_FragColor = vec4(haze(c, vW), 1.); }`;

export class Crowd {
  constructor(scene, homes, beat) {
    this.homes = homes; this.beat = beat; const n = homes.length, looks = ['long', 'broad', 'bun']; this.u = { ...uniforms({}), uMoves: { value: null }, uBeats: { value: 0 }, uEnergy: { value: 0.7 } };
    this.off = new Float32Array(n * 2); this.sets = [];
    looks.forEach((look, li) => { const mine = homes.map((h, i) => i).filter(i => i % 3 === li); [[0.03, 1], [0.05, 0]].forEach(([cell, near]) => {
      const g = body('stand', look, cell, false); this.u.uMoves.value ||= bakeMoves(g.userData.bind); const ig = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aBone', 'aWeight']) ig.setAttribute(k, g.attributes[k]); ig.setIndex(g.index);
      const w = ig.attributes.aWeight; for (let i = 0; i < w.count; i++) { const s = w.getX(i) + w.getY(i) + w.getZ(i); w.setXYZW(i, w.getX(i) / s, w.getY(i) / s, w.getZ(i) / s, 0); }
      const at = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 4), 4), who = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 4), 4); at.setUsage(THREE.DynamicDrawUsage); who.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('iAt', at); ig.setAttribute('iWho', who);
      const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG }); m.uniforms = this.u; const mesh = new THREE.Mesh(ig, m); mesh.frustumCulled = false; scene.add(mesh); this.sets.push({ mine, near, ig, at, who, tris: ig.index.count / 3 });
    }); });
  }
  // people step out of your way, and out of the lane to the photo booth when it opens
  update(dt, cam, dir, vel, lane) {
    this.u.uBeats.value = this.beat.beats; this.u.uEnergy.value = this.beat.energy; const H = this.homes, off = this.off, k = 1 - Math.exp(-dt * 5), speed = Math.min(1, Math.hypot(vel.x, vel.z) / 3), sx = vel.x / (Math.hypot(vel.x, vel.z) || 1), sz = vel.z / (Math.hypot(vel.x, vel.z) || 1);
    for (let i = 0; i < H.length; i++) {
      const h = H[i], dx = h.x - cam.x, dz = h.z - cam.z, d2 = dx * dx + dz * dz; let ox = 0, oz = 0;
      if (d2 < 6.3) { const d = Math.sqrt(d2) + 1e-4, ahead = (dx * sx + dz * sz) / d, R = 1.12 + speed * Math.max(0, ahead) * 1.0, push = Math.max(0, R - d); let ux = dx / d, uz = dz / d; if (speed > 0.1 && ahead > 0.2) { const side = dx * sz - dz * sx > 0 ? 1 : -1; ux = ux * 0.45 + sz * side * 0.75; uz = uz * 0.45 - sx * side * 0.75; } ox = ux * push; oz = uz * push; }
      if (lane && lane.k > 0) { const lx = lane.bx - lane.ax, lz = lane.bz - lane.az, l2 = lx * lx + lz * lz, t = ((h.x - lane.ax) * lx + (h.z - lane.az) * lz) / l2; if (t > -0.05 && t < 1.05) { const l = Math.sqrt(l2), s = ((h.x - lane.ax) * lz - (h.z - lane.az) * lx) / l, want = Math.max(0, lane.w - Math.abs(s)) * lane.k; ox += lz / l * Math.sign(s || 1) * want; oz -= lx / l * Math.sign(s || 1) * want; } }
      // the clearing for the dance: a circle that also reaches back to where you stand. People squeeze up around its edge
      const g = this.gap; if (g && g.k > 0) { const lx = g.px - g.x, lz = g.pz - g.z, l2 = lx * lx + lz * lz + 1e-4, u = clamp(((h.x - g.x) * lx + (h.z - g.z) * lz) / l2, 0, 1), cx = h.x - g.x - lx * u, cz = h.z - g.z - lz * u, d = Math.hypot(cx, cz) + 1e-4, r = g.r + (1.35 - g.r) * u; if (d < r + 1.2) { const want = (r + 1.2 * d / (r + 1.2) - d) * g.k; if (want > 0) { ox = cx / d * want; oz = cz / d * want; } } }
      off[i * 2] += (ox - off[i * 2]) * k; off[i * 2 + 1] += (oz - off[i * 2 + 1]) * k;
    }
    for (const s of this.sets) { const a = s.at.array, w = s.who.array; let n = 0; for (const i of s.mine) { const h = H[i], x = h.x + off[i * 2], z = h.z + off[i * 2 + 1], dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz), front = dx * dir.x + dz * dir.z; if (front < -0.9 && d > 1.2 || front < d * 0.35 - 1.4) continue; if ((d < 4.6) !== !!s.near) continue; const o = n * 4; a[o] = x; a[o + 1] = h.y || 0; a[o + 2] = z; a[o + 3] = h.ry; w[o] = h.seed; w[o + 1] = h.size; w[o + 2] = h.cloth; w[o + 3] = h.wild; n++; } s.ig.instanceCount = n; s.at.needsUpdate = s.who.needsUpdate = true; }
  }
}

// ---------- a detailed person ----------
const mixK = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
const ell = (p, x, y, z, a, b, c) => { const X = (p.x - x) / a, Y = (p.y - y) / b, Z = (p.z - z) / c, k = Math.hypot(X, Y, Z); return (k - 1) * Math.min(a, b, c) * (k > 1 ? 1 : 1); };
const cap = (p, ax, ay, az, bx, by, bz, ra, rb) => blobDist(p, { a: { x: ax, y: ay, z: az }, b: { x: bx, y: by, z: bz }, ra, rb });
function paintBy(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V(), col = new THREE.Color(); for (let i = 0; i < p.count; i++) { col.set(fn(v.fromBufferAttribute(p, i))); col.toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }

function headShape(p) {   // origin at the top of the neck, looking along +z
  const x = Math.abs(p.x); let d = ell(p, 0, 0.088, -0.012, 0.077, 0.098, 0.096); d = mixK(d, ell(p, 0, 0.022, 0.026, 0.058, 0.062, 0.066), 0.045); d = mixK(d, cap(p, -0.014, -0.03, 0.072, 0.014, -0.03, 0.072, 0.02, 0.02), 0.03); const q = { x, y: p.y, z: p.z };
  d = mixK(d, ell(q, 0.044, 0.043, 0.056, 0.022, 0.02, 0.022), 0.03); d = mixK(d, cap(q, 0.012, 0.092, 0.079, 0.05, 0.094, 0.062, 0.01, 0.008), 0.016);
  d = Math.max(d, -(ell(q, 0.032, 0.071, 0.094, 0.021, 0.014, 0.02)) * 0.9) ; d = mixK(d, cap(p, 0, 0.083, 0.083, 0, 0.044, 0.1, 0.0085, 0.0115), 0.012); d = mixK(d, ell(q, 0.0115, 0.038, 0.094, 0.0075, 0.007, 0.01), 0.008);
  d = mixK(d, cap(q, 0, 0.0125, 0.0915, 0.025, 0.0165, 0.077, 0.0048, 0.0026), 0.007); d = mixK(d, cap(q, 0, 0.0005, 0.0905, 0.022, 0.0125, 0.077, 0.0066, 0.0026), 0.007);
  d = mixK(d, ell(q, 0.079, 0.066, -0.004, 0.009, 0.03, 0.018), 0.01); d = mixK(d, cap(p, 0, -0.13, -0.022, 0, 0.01, -0.02, 0.054, 0.05), 0.03); return d;
}
function hairShape(p, top) { const x = Math.abs(p.x), wave = S(p.x * 95 + S(p.z * 40) * 1.6) * 0.0018 + S(p.z * 120 + p.x * 50) * 0.001; let d = ell(p, 0, 0.094, -0.019, 0.081, 0.099, 0.099); d = mixK(d, ell(p, 0.012, 0.158 + top * 0.008, 0.028, 0.064, 0.026 + top * 0.012, 0.07), 0.03); d += wave; const line = 0.128 + (x > 0.05 ? -(x - 0.05) * 1.6 : 0) - Math.max(0, 0.03 - p.z) * 1.35; d = Math.max(d, line - p.y); return Math.max(d, -ell({ x, y: p.y, z: p.z }, 0.084, 0.06, 0.004, 0.012, 0.04, 0.028)); }
export function hand(curl) {   // reaches along +z, thumb towards +x
  return p => { let d = ell(p, 0, 0, 0.038, 0.036, 0.0155, 0.044); for (let i = 0; i < 4; i++) { const x = -0.027 + i * 0.018, l = [0.034, 0.042, 0.045, 0.039][i], c = curl[Math.min(i, curl.length - 1)], a = c * 0.9, b = c * 2.0, z1 = 0.074, y2 = -S(a) * l, z2 = z1 + Math.cos(a) * l, y3 = y2 - S(b) * l * 0.8, z3 = z2 + Math.cos(b) * l * 0.8; d = mixK(d, cap(p, x, 0, z1 - 0.012, x * 1.06, y2, z2, 0.0088, 0.008), 0.006); d = Math.min(d, mixK(d, cap(p, x * 1.06, y2, z2, x * 1.06, y3, z3, 0.008, 0.0066), 0.003)); } d = mixK(d, cap(p, 0.026, -0.004, 0.022, 0.05, -0.016, 0.052, 0.0115, 0.0095), 0.008); return mixK(d, cap(p, 0.05, -0.016, 0.052, 0.054, -0.022, 0.08, 0.0095, 0.008), 0.004); };
}
const VEST = `#include <color_fragment>
  { vec3 b = vBind; float x = abs(b.x), open = b.z > 0. ? max(0., (b.y - 1.12) * .4) : 0., e = .0025, arm = .172 - max(0., b.y - 1.25) * .1, on = smoothstep(arm + e, arm - e, x) * smoothstep(.895 - e, .895 + e, b.y + (b.z > 0. ? max(0., .035 - abs(x - .05)) * .6 : 0.)) * smoothstep(open - e, open + e, x);
    float edge = b.z > 0. && b.y > 1.12 ? smoothstep(open + .034, open + .03, x) * step(open, x) : 0.; vec3 cloth = mix(uVest, uTrim, edge) * (.88 + .12 * sin((b.x + b.y) * 900.) * sin((b.x - b.y) * 900.)); if (b.z > 0. && x < .0015 && b.y < 1.12) cloth *= .35; diffuseColor.rgb = mix(diffuseColor.rgb, cloth, on);
    if (b.z > 0. && x < .02 && on < .5 && b.y > 1.1 && b.y < 1.42) diffuseColor.rgb *= 1. - .25 * smoothstep(.0015, .0, abs(x - .013)); }`;
const FACE = `#include <color_fragment>
  { vec3 b = vBind; float x = abs(b.x), front = smoothstep(.045, .065, b.z), my = .0068 + x * x * 9.;
    float jaw = smoothstep(.04, .016, b.y - max(0., x - .042) * 1.5) * smoothstep(-.075, -.045, b.y) * smoothstep(-.02, .02, b.z), tash = smoothstep(.040, .034, x) * smoothstep(.0345, .029, b.y) * smoothstep(.013, .017, b.y) * front, grain = .82 + .18 * sin(b.x * 2900.) * sin(b.y * 2600. + b.z * 1900.); diffuseColor.rgb = mix(diffuseColor.rgb, uStub, max(jaw, tash) * uBeard * grain);
    float w = 1. - x * x / .00068, lip = smoothstep(0., .0014, .0092 * sqrt(max(w, 0.)) * (b.y > my ? .72 : 1.) - abs(b.y - my)) * step(0., w) * front; diffuseColor.rgb = mix(diffuseColor.rgb, uLips, lip); diffuseColor.rgb *= 1. - .72 * smoothstep(.0016, .0005, abs(b.y - my)) * smoothstep(.029, .026, x) * front;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .82, .76), smoothstep(.022, .0, length(vec2(x - .043, b.y - .043))) * .5 * front); }`;
const personMat = (o, bones, look = {}) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...o }); light.wrap(m, bones && { key: look.vest ? 'vest' : 'bones', more(sh) { sh.uniforms.uBones = { value: bones }; if (look.vest) { sh.uniforms.uVest = { value: new THREE.Color(look.vest) }; sh.uniforms.uTrim = { value: new THREE.Color(look.trim) }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform vec3 uVest, uTrim;').replace('#include <color_fragment>', VEST); } sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uBones[13]; attribute vec4 aBone; attribute vec4 aWeight; varying vec3 vBind;').replace('#include <beginnormal_vertex>', 'mat4 bm = uBones[int(aBone.x)] * aWeight.x + uBones[int(aBone.y)] * aWeight.y + uBones[int(aBone.z)] * aWeight.z + uBones[int(aBone.w)] * aWeight.w; vec3 objectNormal = mat3(bm) * normal;').replace('#include <begin_vertex>', 'vBind = position; vec3 transformed = (bm * vec4(position, 1.)).xyz;'); } }); return m; };

export class Human {
  // look: { skin, hair, shirt, vest, trousers, sleeves (0 short to 1 long), hood, beard }
  constructor(scene, look) {
    this.J = joints(); const bind = this.bind = solve(REST.stand, joints()), P = [], off = (p, x, y, z) => p.clone().add(V(x, y, z)); this.group = new THREE.Group(); scene.add(this.group); this.bones = BONES.map(() => new THREE.Matrix4()); this.pose = { ...REST.stand }; for (const k of ['haL', 'haR', 'anL', 'anR']) this.pose[k] = REST.stand[k].clone(); this.seed = rnd(0, 9);
    const c = (a, b, ra, rb, bone, part, flat) => P.push({ a, b, ra, rb, bone, part, flat }), B = bind;
    c(off(B.pel, 0, 0.0, 0), off(B.pel, 0, 0.12, 0), 0.142, 0.132, 0, 'shirt', 1.45); c(off(B.pel, 0, 0.12, 0), off(B.che, 0, 0.02, 0.0), 0.132, 0.16, 0, 'shirt', 1.45); c(B.che, off(B.nek, 0, -0.07, -0.01), 0.158, 0.09, 1, 'shirt', 1.5); c(off(B.shL, -0.03, -0.005, 0), off(B.shR, 0.03, -0.005, 0), 0.066, 0.066, 1, 'shirt'); c(off(B.nek, 0, -0.06, -0.015), off(B.nek, 0, 0.03, -0.012), 0.062, 0.056, 2, 'skin');
    c(off(B.che, 0.07, 0.035, 0.045), off(B.che, 0.08, 0.05, 0.045), 0.068, 0.06, 1, 'shirt'); c(off(B.che, -0.07, 0.035, 0.045), off(B.che, -0.08, 0.05, 0.045), 0.068, 0.06, 1, 'shirt'); if (look.hood) { c(off(B.nek, -0.07, -0.02, -0.05), off(B.nek, 0.07, -0.02, -0.05), 0.05, 0.05, 1, 'shirt'); c(off(B.nek, 0, -0.03, -0.09), off(B.nek, 0, -0.09, -0.12), 0.07, 0.05, 1, 'shirt'); }
    for (const [s, a, l, f] of [['L', 3, 7, 11], ['R', 5, 9, 12]]) { const sh = B['sh' + s], el = B['el' + s], ha = B['ha' + s], hi = B['hi' + s], kn = B['kn' + s], an = B['an' + s], q = look.sleeves; c(sh, el, 0.064, 0.05, a, 'shirt'); if (q > 0.15) c(el, el.clone().lerp(ha, q), 0.051, 0.05 - q * 0.012, a + 1, 'shirt'); if (q < 0.8) { const e = el.clone().lerp(ha, q); c(e, e.clone().lerp(ha, 0.06), 0.052, 0.052, a + 1, 'shirt'); } c(el, ha, 0.044, 0.028, a + 1, 'skin'); c(el.clone().lerp(ha, 0.12), el.clone().lerp(ha, 0.42), 0.046, 0.04, a + 1, 'skin'); c(hi, kn, 0.092, 0.062, l, 'legs'); c(kn, an, 0.06, 0.046, l + 1, 'legs'); c(off(an, 0, -0.03, -0.03), B['to' + s], 0.042, 0.036, f, 'shoe'); }
    const dist = p => { let d = 9; for (const e of P) { const q = blobDist(p, e); d = mixK(q, d, 0.028); } const fold = (S(p.y * 62 + S(p.x * 23) * 2.4 + p.z * 18) * 0.5 + S(p.y * 105 - p.x * 47) * 0.3) * 0.0022 * smooth(0.12, 0.2, Math.abs(p.x) + (p.y < 0.86 ? 0.1 : 0)); return d + fold; };
    const g = surface(dist, V(-0.42, -0.02, -0.26), V(0.42, 1.62, 0.3), 0.0125), pos = g.attributes.position, v = V(), si = new Float32Array(pos.count * 4), sw = new Float32Array(pos.count * 4), best = new Float32Array(13), part = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); best.fill(9); let m = 9, w = ''; for (const e of P) { const q = blobDist(v, e); best[e.bone] = Math.min(best[e.bone], Math.max(0, q)); const u = q + (e.part === 'skin' ? 0.004 : 0); if (u < m) { m = u; w = e.part; } } part.push(w); const top = [...best.keys()].sort((a, b) => best[a] - best[b]).slice(0, 4), ws = top.map(b => 1 / Math.pow(best[b] + 0.012, 4)), sum = ws.reduce((a, b) => a + b); top.forEach((b, k) => { si[i * 4 + k] = b; sw[i * 4 + k] = ws[k] / sum; }); }
    g.setAttribute('aBone', new THREE.BufferAttribute(si, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(sw, 4)); let n = 0; paintBy(g, p => { const k = part[n++]; if (k === 'skin') return look.skin; if (k === 'legs') return look.trousers; if (k === 'shoe') return '#0c0a0a'; return p.y < 0.9 ? look.trousers : look.shirt; });
    const mesh = new THREE.Mesh(g, personMat({ roughness: 0.78 }, this.bones, look)); mesh.frustumCulled = false; this.group.add(mesh); this.rig = {}; const rig = (name, bone) => { const r = new THREE.Group(); r.matrixAutoUpdate = false; r.userData.bone = bone; this.group.add(r); return this.rig[name] = r; };
    // head
    const skinM = personMat({ roughness: 0.52 }), hairM = personMat({ roughness: 0.6 }), H = this.head = new THREE.Group(), skin = new THREE.Color(look.skin), lips = skin.clone().lerp(new THREE.Color('#8a3b30'), 0.35), dark = new THREE.Color(look.hair), stub = skin.clone().lerp(dark, 0.62), out = new THREE.Color(); this.group.add(H); H.rotation.order = 'YXZ';
    const face = paintBy(surface(headShape, V(-0.11, -0.13, -0.13), V(0.11, 0.205, 0.13), 0.0058), () => skin); const faceM = light.wrap(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }), { key: 'face', more(sh) { sh.uniforms.uLips = { value: lips }; sh.uniforms.uStub = { value: stub }; sh.uniforms.uBeard = { value: look.beard || 0 }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform vec3 uLips, uStub; uniform float uBeard;').replace('#include <color_fragment>', FACE); } }); H.add(new THREE.Mesh(face, faceM));
    const hair = paintBy(surface(p => hairShape(p, look.top ?? 1), V(-0.11, 0.0, -0.14), V(0.11, 0.25, 0.125), 0.006), p => out.copy(dark).multiplyScalar(0.8 + 0.4 * S(p.x * 90) * S(p.z * 60))); H.add(new THREE.Mesh(hair, hairM));
    const flat = (g2, c2) => paintBy(g2, () => c2), one = (g2, c2, m, x, y, z, rx = 0, ry = 0, rz = 0, to = H) => { const q = new THREE.Mesh(flat(g2, c2), m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); to.add(q); return q; }, shine = personMat({ roughness: 0.08 }); this.lids = [];
    for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.032, 0.071, 0.0722); H.add(e); (this.eyes ||= []).push(e); one(new THREE.SphereGeometry(0.0134, 20, 16), '#b9aa9c', shine, 0, 0, 0, 0, 0, 0, e); one(new THREE.CircleGeometry(0.0066, 20), '#2a150b', shine, 0, 0, 0.0136, 0, 0, 0, e); one(new THREE.CircleGeometry(0.003, 14), '#050303', shine, 0, 0, 0.0139, 0, 0, 0, e); const lid = one(new THREE.SphereGeometry(0.0153, 20, 12, 0, PI2, 0, Math.PI * 0.5), look.skin, skinM, s * 0.032, 0.071, 0.0733); this.lids.push(lid); one(new THREE.SphereGeometry(0.0151, 20, 10, 0, PI2, Math.PI * 0.64, Math.PI * 0.36), look.skin, skinM, s * 0.032, 0.071, 0.0733);
      one(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.014, 0.0945, 0.0895), V(s * 0.03, 0.1005, 0.0845), V(s * 0.05, 0.0945, 0.069)]), 12, 0.0036, 6), look.hair, hairM, 0, 0, 0); }
    // hands: they carry on from the forearms
    const curl = look.curl || { L: [0.35], R: [0.35] }; this.hands = {}; for (const s of ['L', 'R']) { const r = new THREE.Group(), m = new THREE.Mesh(paintBy(surface(hand(curl[s]), V(-0.05, -0.12, -0.02), V(0.075, 0.035, 0.18), 0.0048), () => look.skin), skinM); if (s === 'L') m.scale.x = -1, m.material = skinM.clone(), m.material.side = 2, light.wrap(m.material); r.add(m); this.group.add(r); this.hands[s] = r; }
    if (look.point) { const m = new THREE.Mesh(paintBy(surface(hand([0.06, 1.35, 1.4, 1.45].reverse()), V(-0.05, -0.12, -0.02), V(0.075, 0.035, 0.18), 0.0048), () => look.skin), skinM); m.visible = false; this.hands.R.add(m); this.pointing = m; }
    this.chest = rig('chest', 1); this.belly = rig('belly', 0); this.one = one; this.mats = { skinM, hairM, shine };
  }
  dress(look) {   // collar, bow tie, buttons, rolled cuffs
    const gold = '#c08a3a', on = (...a) => this.onChest(...a); for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.066, 0.036, 0.007, 6, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.066 + 0.5; p.setZ(i, p.getZ(i) - (s > 0 ? u : 1 - u) ** 2 * 0.034); p.setY(i, p.getY(i) * (1.15 - (s > 0 ? u : 1 - u) * 0.35) + (s > 0 ? u : 1 - u) * 0.012); } g.computeVertexNormals(); on(g, look.shirt, s * 0.038, 1.437, 0.056, 0.7, -0.25, 0, s * -0.22).material.side = 2; const b = new THREE.SphereGeometry(0.021, 16, 10).scale(1.25, 0.8, 0.42); on(b, look.tie, s * 0.026, 1.414, 0.08, 0.35, 0, s * 0.2, s * 0.1); }
    on(new THREE.TorusGeometry(0.0605, 0.012, 10, 30).rotateX(Math.PI / 2).scale(1, 1.6, 1), look.shirt, 0, 1.432, -0.012, 0.7, 0.16); on(new THREE.SphereGeometry(0.0095, 12, 8), look.tie, 0, 1.414, 0.088, 0.35);
    for (let i = 0; i < 4; i++) { const y = 1.095 - i * 0.05; on(new THREE.SphereGeometry(0.0068, 12, 8).scale(1, 1, 0.5), gold, 0.012, y, 0.1, 0.25, 0, 0, 0, this.belly).userData.fit = 1; } on(new THREE.BoxGeometry(0.05, 0.018, 0.006), '#d2542a', 0.088, 1.262, 0.123, 0.6, -0.1, 0.3, 0.06);
    for (const [s, b] of [['L', 4], ['R', 6]]) { const r = new THREE.Group(); r.matrixAutoUpdate = false; r.userData.bone = b; this.group.add(r); this.rig['cuff' + s] = r; const e = this.bind['el' + s], h = this.bind['ha' + s], at = e.clone().lerp(h, look.sleeves + 0.02), m = on(new THREE.TorusGeometry(0.046, 0.0105, 10, 26), look.shirt, at.x, at.y, at.z, 0.75, 0, 0, 0, r); m.quaternion.setFromUnitVectors(V(0, 0, 1), h.clone().sub(e).normalize()); m.scale.z = 1.7; }
    // set the buttons right on the cloth
    const mesh = this.group.children[0], p = mesh.geometry.attributes.position; this.belly.traverse(o => { if (!o.userData.fit) return; let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - o.position.x) < 0.013 && Math.abs(p.getY(i) - o.position.y) < 0.013) z = Math.max(z, p.getZ(i)); o.position.z = z + 0.001; });
  }
  onChest(g, c, x, y, z, rough = 0.5, rx = 0, ry = 0, rz = 0, to = this.chest) { return this.one(g, c, personMat({ roughness: rough }), x, y, z, rx, ry, rz, to); }
  update(t, look) {   // look: a point in the world to face, or null
    solve(this.pose, this.J); const J = this.J; for (let i = 0; i < 13; i++) boneMatrix(this.bind, J, i, this.bones[i]); for (const r of Object.values(this.rig)) { r.matrix.copy(this.bones[r.userData.bone]); r.matrixWorldNeedsUpdate = true; }
    const H = this.head; H.position.copy(J.hed); H.position.y -= 0.035; let yaw = this.pose.tilt || 0, pitch = this.pose.nod || 0; if (look) { d0.copy(look); this.group.worldToLocal(d0).sub(H.position); d0.y -= 0.08; yaw = clamp(Math.atan2(d0.x, d0.z), -1.1, 1.1); pitch = clamp(-Math.atan2(d0.y, Math.hypot(d0.x, d0.z)), -0.5, 0.6); } H.rotation.y += (yaw - H.rotation.y) * 0.09; H.rotation.x += (pitch - H.rotation.x) * 0.12; H.rotation.z += ((this.pose.cock || 0) - H.rotation.z) * 0.08;
    const blink = Math.pow(Math.max(0, S(t * 1.7 + this.seed) * S(t * 0.63 + this.seed * 2)), 60); for (const l of this.lids) l.rotation.x = -0.09 + blink * 1.05; for (const e of this.eyes) { e.rotation.y = look ? clamp(yaw - H.rotation.y, -0.4, 0.4) : S(t * 0.4) * 0.15; e.rotation.x = look ? clamp(pitch - H.rotation.x, -0.3, 0.3) : 0.1; }
    for (const [s, k] of [['L', 1], ['R', -1]]) { const r = this.hands[s]; d1.copy(J['ha' + s]).sub(J['el' + s]).normalize(); r.position.copy(J['ha' + s]).addScaledVector(d1, -0.012); r.quaternion.setFromUnitVectors(d0.set(0, 0, 1), d1); r.rotateZ((this.pose['twist' + s] ?? k * 1.2)); }
  }
}
