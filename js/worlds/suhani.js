// =====================================================================
//  SUHANI: the one and only. Loads her model and her moves, and adds what
//  the moves don't have: blinking, smiling, looking at you, pointing the
//  way, and one very specific finger.
//  Used by the hill (the main door), the club (the dance) and the balcony.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { surface, drawTex, clamp, smooth, blobDist } from './cafe-parts.js';
import { hand as handShape } from './club-people.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
export const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
export const SIMPLE = '"Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

let file = null;
export async function loadSuhani() { file ||= new GLTFLoader().loadAsync('models/suhani.glb'); return new Suhani(await file); }

// a frame of reference from two directions, to turn "point this way, bend that way" into a rotation
function frame(out, d, h) { const x = a4.copy(d).normalize(), z = a5.crossVectors(x, h).normalize(); const y = h.clone().copy(z).cross(x); m1.makeBasis(x, y, z); return out.setFromRotationMatrix(m1); }

class Suhani {
  constructor(gltf) {
    const model = clone(gltf.scene); this.group = new THREE.Group(); this.group.add(model); this.group.visible = false; this.group.updateMatrixWorld(true);
    this.bones = {}; this.rest = {}; this.faces = []; model.traverse(o => { if (o.isBone) { this.bones[o.name] = o; this.rest[o.name] = { q: o.getWorldQuaternion(Q()), p: o.getWorldPosition(V()), l: o.quaternion.clone() }; } if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.material = o.material.clone(); if (o.morphTargetDictionary) this.faces.push(o); } });
    this.mixer = new THREE.AnimationMixer(model); this.clips = {}; this.hips = {}; const up = this.bones.Hips.parent; up.updateWorldMatrix(true, false); const upM = up.matrixWorld.clone();
    for (const c of gltf.animations) { this.clips[c.name] = c; const tr = c.tracks.find(k => k.name === 'Hips.position'); const f = tr.createInterpolant(new Float32Array(3)); this.hips[c.name] = t => a1.fromArray(f.evaluate(clamp(t, 0, c.duration))).applyMatrix4(upM).clone(); }
    this.playing = []; this.now = null; this.face = {}; this.want = {}; this.blink = 2; this.lookK = 0; this.lookWant = 0; this.lookAt = V(); this.yawL = this.pitL = 0; this.arms = { Left: { k: 0, want: 0 }, Right: { k: 0, want: 0 } }; this.bend = 0; this.speedK = 3;
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.9, 0.6), new THREE.MeshBasicMaterial({ visible: false })); this.hit.userData = { hint: () => '', use: null, range: 3 };
  }
  materials(fn) { this.group.traverse(o => { if (o.isMesh) fn(o.material, o); }); }
  // where: { x, y, z, yaw }. Without it, the new move carries on from where her hips are now.
  play(name, { fade = 0.3, speed = 1, loop = true, from = 0, where = null } = {}) {
    const clip = this.clips[name]; let act = null; for (const p of this.playing) if (p.name === name && p.w < 0.01) act = p;
    if (!act) { const c = this.playing.some(p => p.name === name) ? clip.clone() : clip; act = { name, a: this.mixer.clipAction(c), root: { x: 0, y: 0, z: 0, yaw: 0 }, w: 0 }; this.playing.push(act); }
    if (where) Object.assign(act.root, { y: 0 }, where); else { const yaw = this.group.rotation.y, h = this.hipsAt(a2), k = this.hips[name](from); k.applyAxisAngle(a3.set(0, 1, 0), yaw); Object.assign(act.root, { x: h.x - k.x, y: this.now ? this.now.root.y : 0, z: h.z - k.z, yaw }); }
    act.a.reset(); act.a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.a.clampWhenFinished = true; act.a.time = from; act.a.timeScale = speed; act.a.play(); act.a.setEffectiveWeight(act.w); act.fade = fade; this.now = act; if (fade <= 0) { for (const p of this.playing) p.w = p === act ? 1 : 0; this.group.visible = true; this.update(0.0001); } this.group.visible = true; return act;
  }
  hipsAt(out) { this.group.updateWorldMatrix(true, true); return this.bones.Hips.getWorldPosition(out); }
  headAt(out) { return this.bones.Head.getWorldPosition(out); }
  get time() { return this.now.a.time; }
  // turn on the spot (around her hips) towards an angle
  turn(yaw, dt, rate = 3) { const r = this.now.root, d = wrapA(yaw - r.yaw), s = d * (1 - Math.exp(-dt * rate)); const h = this.hipsAt(a2), dx = r.x - h.x, dz = r.z - h.z, c = Math.cos(s), n = Math.sin(s); for (const p of this.playing) { p.root.yaw += s; } r.x = h.x + dx * c + dz * n; r.z = h.z - dx * n + dz * c; return Math.abs(d); }
  faceTo(p, dt, slack = 0.35, rate = 2.5) { const h = this.hipsAt(a2), yaw = Math.atan2(p.x - h.x, p.z - h.z), d = Math.abs(wrapA(yaw - this.now.root.yaw)); if (d > slack) this.turning = true; if (d < 0.05) this.turning = false; if (this.turning) this.turn(yaw, dt, rate); }
  look(p, k = 1) { this.lookWant = p ? k : 0; if (p) this.lookAt.copy(p); }
  mood(o) { this.want = o; }
  // reach: hand target, in her own space (x: her left is +, y up, z forward); f = where fingers point, p = where the palm faces
  arm(side, o) { const A = this.arms[side]; if (o) { Object.assign(A, { curl: {}, pole: null }, o); A.want = 1; } else A.want = 0; }
  update(dt) {
    if (!this.group.visible || !this.now) return;
    let sum = 0; for (const p of this.playing) { const goal = p === this.now ? 1 : 0, f = Math.max(this.now.fade, 0.001); p.w = clamp(p.w + Math.sign(goal - p.w) * dt / f, 0, 1); sum += p.w; }
    const r = { x: 0, y: 0, z: 0 }; let yaw = 0; for (const p of this.playing) { const w = p.w / (sum || 1); p.a.setEffectiveWeight(w); if (p.w <= 0 && p !== this.now) { if (p.a.isRunning()) p.a.stop(); continue; } r.x += p.root.x * w; r.y += p.root.y * w; r.z += p.root.z * w; yaw += wrapA(p.root.yaw - this.now.root.yaw) * w; }
    this.group.position.set(r.x, r.y, r.z); this.group.rotation.y = this.now.root.yaw + yaw; this.mixer.update(dt); const B = this.bones;
    if (this.bend) for (const [n, k] of [['Spine', 0.4], ['Spine1', 0.35], ['Spine2', 0.25]]) this.tilt(B[n], a1.set(1, 0, 0), this.bend * k);
    this.group.updateWorldMatrix(true, true);
    // look at someone: a bit of neck, a bit of head, and the eyes do the rest
    this.lookK += (this.lookWant - this.lookK) * (1 - Math.exp(-dt * 3)); if (this.lookK > 0.01) {
      this.headAt(a1); a1.y += 0.09; const chest = B.Spine2; q1.copy(this.rest.Spine2.q).invert(); chest.getWorldQuaternion(q2).multiply(q1); a2.copy(this.lookAt).sub(a1).applyQuaternion(q3.copy(q2).invert()); let y = Math.atan2(a2.x, a2.z), p = Math.atan2(a2.y, Math.hypot(a2.x, a2.z)); if (Math.abs(y) > 2.2) { y = 0; p = 0; } y = clamp(y, -1.15, 1.15); p = clamp(p, -0.6, 0.6); const k = 1 - Math.exp(-dt * 7); this.yawL += (y - this.yawL) * k; this.pitL += (p - this.pitL) * k;
      for (const [n, s] of [['Neck', 0.35], ['Head', 0.55]]) { const b = B[n]; q1.setFromEuler(eu.set(-this.pitL * s, this.yawL * s, 0)); const want = q2.clone().multiply(q1).multiply(q3.copy(q2).invert()); this.worldTurn(b, want, this.lookK); }
    }
    this.group.updateWorldMatrix(true, true); for (const s of ['Left', 'Right']) { const A = this.arms[s]; A.k += clamp(A.want - A.k, -dt * this.speedK, dt * this.speedK); if (A.k > 0.001) this.reach(s, A, smooth(0, 1, A.k)); }
    // face
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 3.6; const bl = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.16, 0, 1) * Math.PI) : 0, k = 1 - Math.exp(-dt * 7);
    for (const n of new Set([...Object.keys(this.face), ...Object.keys(this.want)])) this.face[n] = (this.face[n] || 0) + ((this.want[n] || 0) - (this.face[n] || 0)) * k;
    for (const m of this.faces) for (const [n, i] of Object.entries(m.morphTargetDictionary)) { let v = this.face[n] || 0; if (n === 'eyeBlinkLeft' || n === 'eyeBlinkRight') v = Math.max(v, bl * (1 - (this.face.eyesClosed || 0))); m.morphTargetInfluences[i] = v; }
    this.bones.Hips.getWorldPosition(this.hit.position); this.bones.Head.getWorldPosition(a1); a1.sub(this.hit.position).normalize(); this.hit.quaternion.setFromUnitVectors(a2.set(0, 1, 0), a1); this.hit.updateMatrixWorld();
  }
  worldTurn(b, turn, k) { b.getWorldQuaternion(q1); const w = turn.clone().multiply(q1); b.parent.getWorldQuaternion(q1).invert(); b.quaternion.slerp(q1.multiply(w), k); b.updateWorldMatrix(false, true); }
  tilt(b, axis, a) { const r = this.rest[b.name].q; q1.setFromAxisAngle(a2.copy(axis).applyQuaternion(q2.copy(r).invert()), a); b.quaternion.multiply(q1); }
  // two-bone reach: works out the elbow, then points the upper arm, the forearm and the hand
  reach(side, A, k) {
    const B = this.bones, R = this.rest, s = side === 'Left' ? 1 : -1, U = side + 'Arm', F = side + 'ForeArm', H = side + 'Hand', inv = this.group.matrixWorld.clone().invert(), gq = this.group.getWorldQuaternion(Q()), S0 = B[U].getWorldPosition(V()).applyMatrix4(inv), la = R[U].p.distanceTo(R[F].p), lb = R[F].p.distanceTo(R[H].p);
    const T = A.at.clone(), d = T.clone().sub(S0); let L = clamp(d.length(), 0.12, la + lb - 0.004); d.normalize(); const x = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - x * x)), pole = (A.pole || V(s * 0.5, -1, -0.25)).clone(); pole.addScaledVector(d, -pole.dot(d)).normalize(); const E = S0.clone().addScaledVector(d, x).addScaledVector(pole, h), end = S0.clone().addScaledVector(d, L), du = E.clone().sub(S0).normalize(), df = end.clone().sub(E).normalize(), hinge = du.clone().cross(df).normalize(); if (!isFinite(hinge.x) || hinge.lengthSq() < 0.5) hinge.set(0, -s, 0);
    const set = (n, dir, h0, dir0) => { const goal = frame(Q(), dir, h0).multiply(frame(Q(), dir0, V(0, -s, 0)).invert()).multiply(R[n].q); const pq = B[n].parent.getWorldQuaternion(Q()); goal.premultiply(gq).premultiply(pq.invert()); B[n].quaternion.slerp(goal, k); B[n].updateWorldMatrix(false, true); };
    set(U, du, hinge, R[F].p.clone().sub(R[U].p)); set(F, df, hinge, R[H].p.clone().sub(R[F].p));
    // the hand: in the T-pose its fingers point sideways and the palm faces down
    if (A.f) { const goal = frame(Q(), A.f, A.p.clone().negate()).multiply(frame(Q(), V(s, 0, 0), V(0, 1, 0)).invert()).multiply(R[H].q), pq = B[H].parent.getWorldQuaternion(Q()); goal.premultiply(gq).premultiply(pq.invert()); B[H].quaternion.slerp(goal, k); B[H].updateWorldMatrix(false, true); }
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let j = 1; j <= 3; j++) { const n = H + f + j, b = B[n]; if (!b) continue; const c = (A.curl[f] ?? 0.12) * (f === 'Thumb' ? [0.55, 0.7, 0.8][j - 1] : [1.45, 1.65, 1.1][j - 1]); a1.set(0, 0, -s); if (f === 'Thumb') a1.set(0.5, -s * 0.8, 0).normalize(); q1.copy(R[n].q).invert(); a1.applyQuaternion(q1); q2.copy(R[n].l).multiply(q3.setFromAxisAngle(a1, c)); b.quaternion.slerp(q2, k); }
  }
  // the famous one
  finger(on = true, side = 'Right') { const s = side === 'Left' ? 1 : -1; this.arm(side, on ? { at: V(s * 0.2, 1.4, 0.36), f: V(s * 0.06, 1, 0.02), p: V(-s * 0.15, 0, -1), pole: V(s * 0.75, -1, -0.2), curl: { Index: 1, Middle: 0, Ring: 1, Pinky: 1, Thumb: 0.9 } } : null); }
  // "this way, please": an open hand towards a point in the world
  gesture(p) { if (!p) { this.arm('Left', null); this.arm('Right', null); return; } this.group.updateWorldMatrix(true, false); const q = this.group.worldToLocal(p.clone()), side = q.x > 0 ? 'Left' : 'Right', s = side === 'Left' ? 1 : -1; const d = V(q.x, 0, q.z).normalize(); d.z = Math.max(d.z, -0.35); d.normalize(); this.arm(side, { at: V(s * 0.17 + d.x * 0.5, 1.2, d.z * 0.5 + 0.06), f: V(d.x, 0.1, d.z), p: V(-d.z * s * 0.25, 1, d.x * s * 0.25 + 0.35), pole: V(s * 0.25, -1, -0.35), curl: { Index: 0.06, Middle: 0.08, Ring: 0.12, Pinky: 0.16, Thumb: 0 } }); }
}

// simple writing in the air with a soft glow
export function glowText(text, { size = 0.5, color = '#fff4e2', glow = 'rgba(255,196,120,.95)', font = SIMPLE, weight = 400, shade = 0 } = {}) {
  const px = 120, c = document.createElement('canvas').getContext('2d'); c.font = `${weight} ${px}px ${font}`; const w = Math.ceil(c.measureText(text).width) + 160, h = 280, k = Math.min(1, 4000 / w);
  const map = drawTex(Math.round(w * k), Math.round(h * k), g => { g.scale(k, k); g.font = `${weight} ${px}px ${font}`; g.textAlign = 'center'; if (shade) { g.filter = `blur(${26 * k}px)`; g.lineWidth = 60; g.lineJoin = 'round'; g.strokeStyle = `rgba(20,8,16,${shade})`; g.strokeText(text, w / 2, 178); g.filter = 'none'; } g.fillStyle = color; g.shadowColor = glow; for (const b of [60, 26, 0]) { g.shadowBlur = b * k; g.fillText(text, w / 2, 178); } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * w / h, size), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.renderOrder = 30; m.visible = false; return m;
}

// little sounds, made on the spot
export function makeSounds(ac) {
  const ok = () => ac && ac.state === 'running', out = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(ac.destination); };
  const tone = (type, f0, f1, len, v, wait = 0) => { if (!ok()) return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); out(g, t, 0.01, len, v); o.connect(g); o.start(t); o.stop(t + len + 0.1); };
  const hiss = (f0, f1, q, len, v, type = 'bandpass', a = 0.01, wait = 0) => { if (!ok()) return; const t = ac.currentTime + wait, n = Math.ceil(ac.sampleRate * (len + a)), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); out(g, t, a, len, v); s.connect(f).connect(g); s.start(t); };
  return {
    whistle(len) { tone('sine', 1500, 320, len, 0.09); }, thud() { tone('sine', 95, 34, 0.38, 0.75); hiss(420, 70, 0.6, 0.3, 0.5, 'lowpass'); hiss(2400, 700, 0.8, 0.5, 0.09); }, swing() { hiss(500, 2600, 1.2, 0.17, 0.35, 'bandpass', 0.06); }, stop() { tone('triangle', 210, 160, 0.09, 0.2); }, ding() { tone('sine', 1568, 1568, 1.3, 0.12); tone('sine', 3136, 3136, 0.8, 0.05); tone('sine', 2093, 2093, 1.1, 0.05, 0.03); },
    chime() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('sine', f, f, 1.8, 0.05, i * 0.13)); }, paper() { hiss(1800, 3600, 0.7, 0.9, 0.07, 'bandpass', 0.35); hiss(2600, 1500, 0.7, 0.8, 0.05, 'bandpass', 0.3, 0.7); }, puff() { hiss(260, 900, 0.6, 0.9, 0.16, 'bandpass', 0.25); }, pour() { hiss(900, 300, 0.7, 0.35, 0.2, 'lowpass'); },
  };
}

// your hand, swinging in from the right... and stopping just short of her face
export class SlapGag {
  constructor(scene, camera, her, sounds) {
    Object.assign(this, { camera, her, sounds, t: -1, n: 0 }); const skin = new THREE.MeshStandardMaterial({ color: '#c68a63', roughness: 0.62 }), f = handShape([0.05, 0.03, 0.05, 0.09]), arm = p => blobDist(p, { a: { x: 0, y: 0.002, z: -0.02 }, b: { x: 0, y: 0.01, z: -1.25 }, ra: 0.027, rb: 0.055 }), geo = surface(p => { const a = f(p), b = arm(p), h = clamp(0.5 + 0.5 * (b - a) / 0.03, 0, 1); return b + (a - b) * h - 0.03 * h * (1 - h); }, V(-0.08, -0.08, -1.32), V(0.085, 0.08, 0.18), 0.0068);
    this.hand = new THREE.Mesh(geo, skin); this.hand.castShadow = false; this.hand.visible = false; scene.add(this.hand);
  }
  get busy() { return this.t >= 0; }
  go() { if (this.busy) return; this.t = 0; this.n++; this.sounds.swing(); }
  update(dt) {
    if (this.t < 0) return; const T0 = this.t, t = this.t += dt, her = this.her, cam = this.camera, at = k => T0 < k && t >= k; if (at(0.17)) this.sounds.stop();
    // the hand, in the space of your own view
    const face = her.headAt(V()); face.y += 0.05; const flat = cam.position.distanceTo(face), reach = clamp(flat - 0.13, 0.5, 1.5), k = t < 0.17 ? smooth(0, 1, t / 0.17) : 1, drop = smooth(1.5, 2.3, t), tip = face.clone().sub(cam.position).normalize().multiplyScalar(reach), right = V(1, 0, 0).applyQuaternion(cam.quaternion), up = V(0, 1, 0), away = 0.17 + (1 - k) * 0.95; tip.addScaledVector(right, away + drop * 0.15).addScaledVector(up, -0.02 - (1 - k) * 0.1 - drop * 0.9 + (t > 0.17 && t < 1.5 ? Math.sin(t * 38) * 0.0025 : 0)).add(cam.position);
    this.hand.visible = t < 2.25; const elbow = cam.position.clone().addScaledVector(right, 0.42).addScaledVector(up, -0.52 - drop * 0.4), dir = tip.clone().sub(elbow).normalize(), palm = right.clone().negate(), y = palm.clone().negate().addScaledVector(dir, palm.dot(dir)).normalize(), x = y.clone().cross(dir); this.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, dir)); this.hand.position.copy(tip).addScaledVector(dir, -0.1);
    // and her answer
    const v = this.n % 3, both = this.n % 4 === 0; if (at(0.17)) her.mood({ eyeWideLeft: 0.9, eyeWideRight: 0.9, browInnerUp: 0.8, browOuterUpLeft: 0.6, browOuterUpRight: 0.6, mouthPucker: 0.25 });
    if (at(0.95)) her.mood(v === 1 ? { mouthSmileLeft: 0.85, browOuterUpRight: 1, browDownLeft: 0.6, eyeSquintLeft: 0.6, eyeSquintRight: 0.4 } : v === 2 ? { mouthSmile: 0.9, eyeSquintLeft: 0.9, eyeSquintRight: 0.9, browOuterUpLeft: 0.8, browOuterUpRight: 0.8 } : { eyeSquintLeft: 0.75, eyeSquintRight: 0.75, eyeBlinkLeft: 0.38, eyeBlinkRight: 0.38, mouthSmileRight: 0.4 });
    if (at(1.15)) { her.speedK = 2.6; her.finger(true); if (both) her.finger(true, 'Left'); } if (at(1.5)) this.sounds.ding(); if (at(4.3)) { her.finger(false); her.finger(false, 'Left'); } if (t > 4.9) { this.t = -1; her.speedK = 3; her.mood({ mouthSmile: 0.45 }); if (this.done) this.done(); }
  }
}
export { V };
