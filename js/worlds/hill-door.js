// =====================================================================
//  THE MAIN DOOR'S LITTLE SCENE: all the keys are in, she clicks the door,
//  it goes quiet... and Suhani drops out of the sky, gets up, says hi,
//  can be slapped (she can't), then bows and shows the way in.
//  The timings are all in the update() at the bottom.
// =====================================================================
import * as THREE from 'three';
import { loadSuhani, SlapGag, makeSounds, glowText, V } from './suhani.js';
import { smooth, clamp } from './cafe-parts.js';

export const SMILE = { mouthSmile: 0.75, mouthSmileLeft: 0.45, mouthSmileRight: 0.45, eyeSquintLeft: 0.3, eyeSquintRight: 0.3, browOuterUpLeft: 0.15, browOuterUpRight: 0.15 };

// grass and petals thrown up by the landing
class Burst {
  constructor(scene, n = 130) { this.n = n; const g = new THREE.PlaneGeometry(0.07, 0.11); this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: 2, roughness: 0.8 }), n); this.m.frustumCulled = false; this.m.visible = false; const c = new THREE.Color(); for (let i = 0; i < n; i++) this.m.setColorAt(i, c.set(i % 3 ? ['#7ba648', '#93b955', '#5f8c3a'][i % 7 % 3] : ['#ffd1dc', '#fff3f6', '#ffc06a', '#d9b8ff'][i % 4])); scene.add(this.m); this.p = [...Array(n)].map(() => ({ p: V(), v: V(), r: V(), w: V() })); this.t = 9; this.o = new THREE.Object3D(); }
  go(x, y, z) { this.t = 0; this.floor = y; this.m.visible = true; for (const q of this.p) { const a = Math.random() * 6.283, r = Math.random() * 0.7, s = 1 + Math.random() * 2.4; q.p.set(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); q.v.set(Math.cos(a) * s, 1.6 + Math.random() * 3.6, Math.sin(a) * s); q.r.set(Math.random() * 6, Math.random() * 6, 0); q.w.set(Math.random() * 9 - 4, Math.random() * 9 - 4, Math.random() * 6 - 3); } }
  update(dt) { if (this.t > 7) { this.m.visible = false; return; } this.t += dt; const k = 1 - smooth(5, 7, this.t); this.p.forEach((q, i) => { if (q.p.y > this.floor + 0.02 || q.v.y > 0) { q.v.y -= 6.5 * dt; q.v.multiplyScalar(1 - dt * 1.7); if (q.v.y < -0.75) q.v.y = -0.75; q.p.addScaledVector(q.v, dt); q.r.addScaledVector(q.w, dt); } this.o.position.copy(q.p); this.o.rotation.set(q.r.x, q.r.y, q.r.z); this.o.scale.setScalar(k); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); this.m.instanceMatrix.needsUpdate = true; }
}

// door: { x, z, y(x,z), open() }
export function createDoorScene({ ctx, scene, usables, door }) {
  const cam = ctx.camera, sounds = makeSounds(ctx.audio), burst = new Burst(scene); let her = null, gag = null, hi = null, step = '', t = 0, spot = V(), stood = 0, played = false, extra = 0;
  let ready = null; const fetchHer = () => ready ||= loadSuhani().then(async s => { her = s; her.materials(m => { m.envMapIntensity = 1.35; }); scene.add(her.group, her.hit); gag = new SlapGag(scene, cam, her, sounds); gag.done = () => { stood = Math.min(stood, 3.4); her.mood(SMILE); }; hi = glowText('hi', { size: 1.05, color: '#ffffff', glow: 'rgba(70,40,10,1)', weight: 700 }); scene.add(hi); usables.push(her.hit); her.hit.userData.hint = () => 'click to slap him'; await ctx.prepare(scene); }).catch(e => { console.warn('the door scene could not load:', e.message); });
  const go = s => { step = s; t = 0; };
  return {
    get ready() { return fetchHer(); }, get step() { return step; }, get her() { return her; },
    // returns false if there is nothing to play (then the door simply opens)
    start() {
      if (step) { if (step === 'stand') stood = 99; return true; } if (played) return false; if (!her) { if (!this.waiting) { this.waiting = true; fetchHer().then(() => { if (her) this.start(); else { played = true; door.open(); } }); } return true; } played = true;
      const side = cam.position.x > door.x + 0.1 ? -1 : 1; spot.set(door.x + side * 2.35, 0, door.z + 2.6); spot.y = door.y(spot.x, spot.z); go('quiet'); ctx.duck?.(true); return true;
    },
    reset() { if (her) { her.group.visible = false; her.hit.userData.use = null; } step = ''; if (hi) hi.visible = false; },
    update(clock, dt) {
      if (!ready && ctx.keys.size >= ctx.rooms.length - 1) fetchHer();   // she is only loaded once it's nearly time
      burst.update(dt); if (!step || !her) return; t += dt; const eye = cam.position;
      if (step === 'quiet' && t > 1.1) { go('fall'); sounds.whistle(0.95); const yaw = Math.atan2(eye.x - spot.x, eye.z - spot.z); her.play('fall', { fade: 0, loop: false, where: { x: spot.x, y: spot.y + 26, z: spot.z, yaw } }); her.now.a.timeScale = 0; this.yaw = yaw; }
      if (step === 'fall') { const k = clamp(t / 0.95, 0, 1); her.now.root.y = spot.y + 26 * (1 - k * k); her.now.a.time = 0.5 * smooth(0.55, 1, k); if (k >= 1) { go('thud'); her.now.root.y = spot.y; her.now.a.timeScale = 1.4; sounds.thud(); burst.go(spot.x, spot.y, spot.z); ctx.jolt?.(0.16); ctx.duck?.(false); } }
      if (step === 'thud' && t > 1.9) { go('up'); her.play('getup', { loop: false, speed: 1.75, fade: 0.35 }); }
      if (step === 'up') { if (t > 2.6) her.look(eye); if (t > 4.0) { go('wave'); her.play('wave', { fade: 0.4 }); her.mood(SMILE); her.look(eye); } }
      if (step === 'wave') { her.look(eye); her.faceTo(eye, dt, 0.15); if (t > 0.35 && !this.said) { this.said = true; sounds.ding(); } if (t > 2.9) { go('stand'); stood = 0; her.play('idle', { fade: 0.45 }); her.hit.userData.use = () => { if (!gag.busy && step !== 'bow') gag.go(); }; } }
      if (hi) { const k = step === 'wave' || step === 'stand' ? smooth(0.25, 0.6, step === 'wave' ? t : 3) * (step === 'stand' ? 1 - smooth(0.2, 0.9, t) : 1) : 0; hi.visible = k > 0.01; hi.material.opacity = k; if (hi.visible) { her.headAt(hi.position); hi.position.y += 0.5 + Math.sin(clock * 2) * 0.02; hi.quaternion.copy(cam.quaternion); } }
      if (step === 'stand') { her.look(eye); her.faceTo(eye, dt); if (!gag.busy) stood += dt; if (stood > 7.5 && !gag.busy) { go('bow'); her.play('bow', { loop: false, speed: 0.55, fade: 0.4 }); her.look(null); } }
      if (step === 'bow') { her.faceTo(eye, dt, 0.3); const c = her.now.a; if (c.time > 0.86 && extra < 1.5) { c.timeScale = 0; extra += dt; if (extra > 0.7) door.open(); } else c.timeScale = 0.55; her.bend = 0.42 * smooth(0.15, 0.86, c.time) * (1 - smooth(1.0, 1.75, c.time)); if (c.time > 2.1) { her.bend = 0; go('show'); her.play('idle', { fade: 0.6 }); } }
      if (step === 'show') { her.look(eye); her.faceTo(eye, dt, 0.9); if (!gag.busy) { her.gesture(V(door.x, spot.y + 1.2, door.z)); } else if (gag.t < 0.05) her.gesture(null); }
      gag.update(dt); her.update(dt);
    },
  };
}
