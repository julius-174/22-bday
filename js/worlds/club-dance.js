// =====================================================================
//  THE DANCE: click on the dance floor and the crowd opens up, Suhani
//  dives out of it, does one dance, and dives back in.
//  Every click brings the next dance on the list, round and round.
// =====================================================================
import * as THREE from 'three';
import { loadSuhani, makeSounds, V, wrapA } from './suhani.js';
import { smooth, clamp } from './cafe-parts.js';
import { light } from './club-light.js';
import { SMILE } from './hill-door.js';

export const DANCES = [{ clip: 'dance1', times: 1 }, { clip: 'dance2', times: 3 }, { clip: 'dance3', times: 1 }];   // twerking, salsa, dancing
const R = 2.95, ROOM = { x0: -3.1, x1: 7.3, z0: -5.4, z1: 8.7 }, RUN = 3.75, inRoom = (x, z, m = 0) => x > ROOM.x0 - m && x < ROOM.x1 + m && z > ROOM.z0 - m && z < ROOM.z1 + m;

export async function createDance({ ctx, scene, crowd }) {
  const her = await loadSuhani(), cam = ctx.camera, sounds = makeSounds(ctx.audio), gap = crowd.gap = { x: 0, z: 0, r: R, k: 0, px: 0, pz: 0 }; scene.add(her.group);
  her.materials(m => { m.envMapIntensity = 0.8; light.wrap(m); }); const spot = new THREE.SpotLight('#ffd9ae', 0, 12, 0.5, 0.7, 1.2); spot.position.set(0, 5.6, 0); scene.add(spot, spot.target);
  let step = '', t = 0, next = 0, way = 0, open = 0, len = 0; const go = s => { step = s; t = 0; }, dir = V(), at = V();
  return {
    her, gap, get step() { return step; }, get busy() { return !!step; },
    stop() { step = ''; open = gap.k = 0; her.group.visible = false; spot.intensity = 0; },
    start() {
      if (step) return false; cam.getWorldDirection(dir); const a0 = Math.atan2(dir.x, dir.z), p = cam.position; let a = a0; for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3.1]) { a = a0 + d; if (inRoom(p.x + Math.sin(a) * 3.2, p.z + Math.cos(a) * 3.2)) break; }
      gap.x = clamp(p.x + Math.sin(a) * 3.2, ROOM.x0, ROOM.x1); gap.z = clamp(p.z + Math.cos(a) * 3.2, ROOM.z0, ROOM.z1); at.set(gap.x, 0, gap.z);
      // she comes in from the side, across your view, and leaves the same way
      way = a - Math.PI / 2; for (const d of [-1.57, 1.57, -1.1, 1.1, -0.6, 0.6]) { const w = a + d, s = Math.sin(w) * 4.6, c = Math.cos(w) * 4.6; if (inRoom(gap.x - s, gap.z - c, 2.8) && inRoom(gap.x + s, gap.z + c, 2.8)) { way = w; break; } }
      this.swing = Math.abs(wrapA(a - a0)) > 0.5; open = 1; go('part'); return true;
    },
    update(time, dt) {
      gap.k += clamp(open - gap.k, -dt * 0.75, dt * 0.9); gap.px = cam.position.x; gap.pz = cam.position.z; if (!step) { spot.intensity = Math.max(0, spot.intensity - dt * 60); return; } t += dt; const k = smooth(0, 1, gap.k);
      const hips = her.group.visible ? her.hipsAt(V()) : at; { const px = cam.position.x - at.x, pz = cam.position.z - at.z, l = Math.hypot(px, pz) || 1; spot.position.set(at.x + px / l * 3, 4.9, at.z + pz / l * 3); } spot.target.position.set(hips.x, 0.6, hips.z); spot.intensity = 85 * k;
      // if there was no room in front of you, your view swings round to where it happens
      if (step === 'part' && this.swing) { const e = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(cam.quaternion), d = wrapA(Math.atan2(cam.position.x - at.x, cam.position.z - at.z) - e.y); e.y += d * (1 - Math.exp(-dt * 4)); cam.quaternion.setFromEuler(e); }
      if (step === 'part' && t > 1.25) { go('dive'); her.play('dive', { fade: 0, loop: false, where: { x: at.x - Math.sin(way) * RUN, y: 0, z: at.z - Math.cos(way) * RUN, yaw: way } }); her.mood(SMILE); her.look(null); sounds.puff(); }
      else if (step === 'dive') { her.now.root.y = 0.25 * Math.sin(clamp((t - 0.42) / 0.42, 0, 1) * Math.PI); if (t > 0.8) { go('slide'); const p = her.play('fall', { fade: 0.16, loop: false, from: 0.62, speed: 0.8 }); p.root.y = 0; } }
      else if (step === 'slide') { const v = 3.6 * Math.max(0, 1 - t / 0.55); for (const p of her.playing) { p.root.x += Math.sin(way) * v * dt; p.root.z += Math.cos(way) * v * dt; } if (t > 0.1 && t - dt <= 0.1) { sounds.thud(); ctx.jolt?.(0.05); } if (t > 0.8) { go('up'); her.play('getup', { fade: 0.25, loop: false, from: 0.5, speed: 2.7 }); } }
      else if (step === 'up') { if (t > 0.9) her.turn(Math.atan2(cam.position.x - at.x, cam.position.z - at.z), dt, 4); if (t > 2.05) { const d = DANCES[next]; next = (next + 1) % DANCES.length; go('dance'); const yaw = Math.atan2(cam.position.x - at.x, cam.position.z - at.z); her.play(d.clip, { fade: 0.4 }); her.now.root.yaw = yaw; this.home = { ...her.now.root }; len = her.clips[d.clip].duration * d.times - 0.35; } }
      else if (step === 'dance') { const r = her.now.root, q = 1 - Math.exp(-dt * 1.5), back = her.now.name === 'dance3' ? 0.5 : 0; r.x += (at.x - Math.sin(r.yaw) * back - r.x) * q; r.z += (at.z - Math.cos(r.yaw) * back - r.z) * q; if (t > len) go('leave'); }
      else if (step === 'leave') { const d = her.turn(way, dt, 11); if (d < 0.12 || t > 0.7) { go('out'); her.play('dive', { fade: 0.22, loop: false }); her.now.root.yaw = way; sounds.puff(); } }
      else if (step === 'out') { her.now.root.y = 0.62 * smooth(0.35, 0.72, t) * (1 - smooth(0.85, 1.15, t) * 0.4); if (t > 0.95) open = 0; if (t > 1.19) { her.group.visible = false; if (t > 2.4) { step = ''; } } }
      her.update(dt);
    },
  };
}
