// =====================================================================
//  THE CAFÉ CAT: asleep on the window seat. Stroke her and she lifts her
//  head, looks at you, blinks slowly, yawns, stretches and goes back to sleep.
// =====================================================================
import * as THREE from 'three';
import { blobMesh, rnd, clamp, smooth } from './cafe-parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), ORANGE = C('#c97a38'), DARK = C('#8f4a1c'), CREAM = C('#f3dfc2'), PINK = C('#d98a80');
const rod = (a, b, ra, rb) => ({ a: V(...a), b: V(...b), ra, rb });
const arc = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

// a smooth shape, coloured point by point, with a coat of little hairs lying along "flow"
function furry(prims, colour, flow, { cell = 0.0065, k = 0.02, hair = 0.011, bald } = {}) {
  const g = blobMesh(prims, cell, k), p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), group = new THREE.Group();
  const hp = [], hn = [], hc = [], a = V(0, 0, 0), m = V(0, 0, 0), d = V(0, 0, 0), s = V(0, 0, 0), q = V(0, 0, 0), t = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i); m.fromBufferAttribute(n, i); colour(a, m, c); c.toArray(col, i * 3);
    if (!bald || !bald(a)) for (let j = 0; j < 4; j++) {
      s.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); q.copy(s).addScaledVector(m, -s.dot(m)).multiplyScalar(cell * 0.8); flow(a, d); d.addScaledVector(m, -d.dot(m)).normalize(); d.addScaledVector(s, 0.25).addScaledVector(m, 0.42).normalize();
      const l = hair * rnd(0.6, 1.25), w = 0.0011; t.crossVectors(d, m).normalize().multiplyScalar(w); q.add(a).addScaledVector(m, -0.001);
      hp.push(q.x - t.x, q.y - t.y, q.z - t.z, q.x + t.x, q.y + t.y, q.z + t.z, q.x + d.x * l, q.y + d.y * l, q.z + d.z * l); const b = rnd(0.82, 1.2); for (let e = 0; e < 3; e++) { hn.push(m.x, m.y, m.z); hc.push(c.r * b, c.g * b, c.b * b); }
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const skin = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); skin.castShadow = skin.receiveShadow = true;
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(hn, 3)); h.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
  group.add(skin, new THREE.Mesh(h, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }))); return group;
}
const wave = (x, sharp = 0.35) => smooth(-sharp, sharp, Math.sin(x));

export function makeCat() {
  const cat = new THREE.Group(), body = new THREE.Group(); cat.add(body);
  // ---------- the curled-up body: shoulders on the left, along the back, round to the hips on the right ----------
  const stripes = (p, n, c) => { const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z); c.copy(ORANGE).lerp(DARK, 0.75 * wave(a * 13 + Math.sin(p.y * 60) * 0.5) * smooth(0.035, 0.1, p.y) * smooth(0.05, 0.09, r)); c.lerp(CREAM, (1 - smooth(0.02, 0.05, p.y)) * 0.75); };
  body.add(furry([rod(arc(-2.95, 0.105, 0.078), arc(-2.2, 0.11, 0.085), 0.064, 0.077), rod(arc(-2.2, 0.11, 0.085), arc(-1.2, 0.102, 0.088), 0.077, 0.085), rod(arc(-1.2, 0.102, 0.088), arc(-0.3, 0.1, 0.08), 0.085, 0.082), rod(arc(-0.3, 0.1, 0.08), arc(0.5, 0.098, 0.066), 0.078, 0.062), rod([-0.02, 0.045, 0], [0.03, 0.045, 0.02], 0.07, 0.07)], stripes, (p, d) => d.set(-p.z, -0.25, p.x), { k: 0.024 }));
  body.add(furry([rod([0.088, 0.066, 0.035], [0.06, 0.05, 0.09], 0.058, 0.036), rod([0.05, 0.026, 0.118], [0.0, 0.022, 0.13], 0.023, 0.021)], (p, n, c) => { c.copy(ORANGE).lerp(DARK, 0.6 * wave(p.y * 95 + p.x * 30) * smooth(0.05, 0.08, p.y)); c.lerp(CREAM, 1 - smooth(0.02, 0.055, p.x + (p.y - 0.03) * 0.6)); }, (p, d) => d.set(-1, -0.5, 0.5), { k: 0.016, hair: 0.009 }));
  // ---------- the tail, wrapped round the front; only its tip moves ----------
  const tailColour = (p, n, c) => { const a = Math.atan2(p.z, p.x); c.copy(ORANGE).lerp(DARK, 0.85 * wave(a * 15)); if (a > 1.95) c.copy(CREAM); }, along = (p, d) => d.set(-p.z, 0, p.x), T = [0.25, 0.6, 0.95, 1.3, 1.6, 1.85, 2.1], tr = [0.028, 0.029, 0.029, 0.028, 0.026, 0.023, 0.016], seg = (i0, i1) => T.slice(i0, i1).map((a, i) => rod(arc(a, 0.166 - Math.max(0, a - 1.5) * 0.03, 0.03), arc(T[i0 + i + 1], 0.166 - Math.max(0, T[i0 + i + 1] - 1.5) * 0.03, 0.03), tr[i0 + i], tr[i0 + i + 1]));
  body.add(furry(seg(0, 4), tailColour, along, { k: 0.01, hair: 0.014 })); const tip = new THREE.Group(), hinge = V(...arc(1.6, 0.163, 0.03)), tg = furry(seg(4, 6), tailColour, along, { k: 0.01, hair: 0.015 }); tg.position.copy(hinge).negate(); tip.position.copy(hinge); tip.add(tg); body.add(tip);
  // ---------- front legs: tucked under the chin until she stretches ----------
  const legs = [-1, 1].map(s => { const l = new THREE.Group(); l.add(furry([rod([0, 0, -0.03], [0, -0.004, 0.06], 0.024, 0.017), rod([0, -0.006, 0.072], [0, -0.007, 0.086], 0.0205, 0.018)], (p, n, c) => { c.copy(ORANGE).lerp(DARK, 0.6 * wave(p.z * 190)).lerp(CREAM, smooth(0.035, 0.052, p.z)); }, (p, d) => d.set(0, -0.1, 1), { cell: 0.005, k: 0.01, hair: 0.007 })); l.position.set(-0.078 + s * 0.024, 0.028, 0.075); cat.add(l); return l; });
  // ---------- the head ----------
  const head = new THREE.Group(), face = new THREE.Group(); head.add(face); cat.add(head);
  const headColour = (p, n, c) => {
    c.copy(ORANGE); const top = smooth(0.012, 0.03, p.y); c.lerp(DARK, 0.85 * top * wave(p.x * 270 + 1.57, 0.5) * smooth(0.034, 0.02, Math.abs(p.x)) * smooth(-0.05, 0.0, p.z));   // the M on her forehead
    c.lerp(DARK, 0.7 * smooth(0.026, 0.036, Math.abs(p.x)) * wave(p.y * 210 + 0.6) * (1 - smooth(0.02, 0.03, p.y)));                                                                         // stripes on her cheeks
    c.lerp(CREAM, smooth(0.0, -0.014, p.y) * smooth(0.0, 0.03, p.z)); c.lerp(CREAM, 0.7 * smooth(0.03, 0.0, Math.hypot((Math.abs(p.x) - 0.021) * 1.1, p.y - 0.012) * 2.2) * smooth(0.02, 0.035, p.z)); };
  face.add(furry([rod([0, 0.004, -0.008], [0, 0.004, 0.002], 0.05, 0.05), rod([-0.026, -0.013, 0.014], [0.026, -0.013, 0.014], 0.032, 0.032), rod([-0.0095, -0.0165, 0.045], [0.0095, -0.0165, 0.045], 0.0145, 0.0145), rod([0, 0.006, 0.036], [0, -0.006, 0.05], 0.015, 0.0105), rod([0, -0.03, 0.036], [0, -0.029, 0.04], 0.012, 0.011)], headColour, (p, d) => d.set(p.x * 14, p.y * 9 + 0.1, -1), { cell: 0.005, k: 0.014, hair: 0.0085, bald: p => p.z > 0.02 && (Math.hypot(Math.abs(p.x) - 0.022, p.y - 0.0085) < 0.0165 || Math.abs(p.x) < 0.013 && p.y < 0.001 && p.y > -0.026 && p.z > 0.045) }));
  const plain = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
  const earShape = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.quadraticCurveTo(-w * 0.75, h * 0.65, 0, h); s.quadraticCurveTo(w * 0.75, h * 0.65, w, 0); return s; };
  const bend = (g, w) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - Math.pow(p.getX(i) / w, 2) * 0.014); g.computeVertexNormals(); return g; };
  const ears = [-1, 1].map(s => { const e = new THREE.Group(), out = new THREE.Mesh(bend(new THREE.ShapeGeometry(earShape(0.024, 0.046), 14), 0.024), plain('#b96a2e')), inn = new THREE.Mesh(bend(new THREE.ShapeGeometry(earShape(0.0165, 0.034), 14), 0.024), plain('#e3a595')); inn.position.set(0, 0.002, 0.0016); out.castShadow = true; e.add(out, inn);
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), plain('#b5682d')); back.scale.set(0.021, 0.026, 0.011); back.position.set(0, 0.008, -0.008); e.add(back); const tuft = []; for (let i = 0; i < 26; i++) { const x = rnd(-0.014, 0.004) * s * -1, y = rnd(0, 0.006); tuft.push(x - 0.0007, y, 0.003, x + 0.0007, y, 0.003, x + rnd(-0.004, 0.006) * -s, y + rnd(0.014, 0.024), 0.007); } const tg2 = new THREE.BufferGeometry(); tg2.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3)); tg2.computeVertexNormals(); e.add(new THREE.Mesh(tg2, plain('#f6e6cd')));
    e.position.set(s * 0.029, 0.036, -0.002); e.rotation.set(-0.12, s * 0.35, -s * 0.34); face.add(e); return e; });
  // eyes: a closed lid that opens
  const eyeM = new THREE.MeshPhysicalMaterial({ color: '#b9c24a', roughness: 0.12, clearcoat: 1, emissive: '#3d4a10', emissiveIntensity: 0.5 }), black = new THREE.MeshStandardMaterial({ color: '#0c0806', roughness: 0.15 }), lid = new THREE.MeshStandardMaterial({ color: '#4a2410', roughness: 0.9 }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [-1, 1].map(s => { const e = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0148, 28, 20), eyeM), pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), black), glint = new THREE.Mesh(new THREE.SphereGeometry(0.0019, 8, 6), white); pupil.scale.set(0.0072, 0.0108, 0.0022); pupil.position.z = 0.0138; glint.scale.setScalar(1.35); glint.position.set(0.0038, 0.0052, 0.0152); e.add(ball, pupil, glint); e.position.set(s * 0.0222, 0.0085, 0.0345); e.rotation.y = s * 0.3; face.add(e);
    const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 - 1; pts.push(V(a * 0.0135, -0.005 * (1 - a * a) + a * s * 0.002, 0.0112 - a * a * 0.0034)); } const shut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0014, 6), lid); shut.position.set(s * 0.0222, 0.0068, 0.0385); shut.rotation.y = s * 0.3; face.add(shut); return { e, shut, pupil }; });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.45 })); nose.scale.set(0.0068, 0.0048, 0.0045); nose.position.set(0, -0.0082, 0.0615); face.add(nose);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.0125, 0.0622), V(0, -0.0165, 0.062), V(s * 0.0055, -0.0212, 0.0612), V(s * 0.0125, -0.0185, 0.0578)]), 14, 0.001, 5), lid); face.add(m); }
  const mouth = new THREE.Group(), gape = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshStandardMaterial({ color: '#6d2320', roughness: 0.7 })), tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: '#e58c8c', roughness: 0.5 })); gape.scale.set(0.0115, 0.015, 0.011); tongue.scale.set(0.007, 0.0045, 0.008); tongue.position.set(0, -0.0085, 0.0065); mouth.add(gape, tongue); for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.0013, 0.006, 6), white); f.rotation.x = Math.PI; f.position.set(s * 0.006, 0.006, 0.0095); mouth.add(f); } mouth.position.set(0, -0.027, 0.0535); mouth.visible = false; face.add(mouth);
  const wp = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y = -0.013 - i * 0.0024, e = V(s * rnd(0.056, 0.068), y + 0.012 - i * 0.0062, rnd(0.03, 0.042)); let a = V(s * 0.013, y, 0.056); for (let j = 1; j <= 5; j++) { const k2 = j / 5, b = V(s * 0.013, y, 0.056).lerp(e, k2); b.y -= k2 * k2 * 0.006; wp.push(a.x, a.y, a.z, b.x, b.y, b.z); a = b; } } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); face.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#fff6e6', transparent: true, opacity: 0.85 })));
  // the neck always reaches from the shoulders to the head
  const bib = furry([rod([0, -0.03, -0.012], [0, 0.03, -0.006], 0.043, 0.034)], (p, n, c) => c.copy(CREAM).lerp(ORANGE, smooth(0.012, -0.012, p.z)), (p, d) => d.set(p.x * 6, -1, 0.3), { cell: 0.006, hair: 0.015 }); bib.visible = false; cat.add(bib);
  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 1, 8, 20), plain('#bd6f33', 1)), SH = V(-0.088, 0.074, 0.02); neck.castShadow = true; cat.add(neck);

  const DOWN = V(-0.084, 0.068, 0.096), UP = V(-0.085, 0.158, 0.092), qDown = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, -0.1, 0.26)), qUp = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), to = V(0, 0, 0), dir = V(0, 0, 0), yAxis = V(0, 1, 0);
  let clock = -1, lift = 0, open = 0, yawn = 0, reach = 0, earAt = 4; const LAST = 10.5, near = (a, b, c, d) => smooth(a, b, clock) * (1 - smooth(c, d, clock));
  return {
    group: cat, get awake() { return clock >= 0; },
    touch() { if (clock < 0) clock = 0; else if (clock > 7) clock = 2.1; },   // strokes while she's dozing off wake her again
    update(t, dt, camera) {
      if (clock >= 0 && (clock += dt) > LAST) clock = -1; const on = clock >= 0;
      const wantLift = on ? near(0.25, 1.5, 7.3, 9.6) : 0, blink = on ? Math.max(near(2.5, 2.9, 3.1, 3.6), near(6.3, 6.7, 6.9, 7.4)) : 0, wantYawn = on ? near(3.9, 4.5, 5.1, 5.7) : 0, wantOpen = on ? near(0.7, 1.5, 7.3, 8.5) * (1 - blink) * (1 - 0.97 * smooth(0.1, 0.6, wantYawn)) : 0, wantReach = on ? near(3.7, 4.9, 5.9, 7.6) : 0;
      lift = wantLift; open = wantOpen; yawn = wantYawn; reach = wantReach;
      const breath = Math.sin(t * 1.5); body.scale.set(1 + breath * 0.008, 1 + breath * 0.032, 1 + breath * 0.011);
      // the head: resting on her paws, or up and looking at you
      to.copy(camera.position); cat.worldToLocal(to); to.sub(UP); const yaw = clamp(Math.atan2(to.x, to.z), -1.15, 1.15), pitch = clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.75, 0.35); e.set(pitch * (1 - yawn) - yawn * 0.45, yaw, Math.sin(t * 0.9) * 0.05 + 0.1 * near(1.6, 2.3, 3.4, 3.9) * (on ? 1 : 0)); qUp.setFromEuler(e);
      head.position.lerpVectors(DOWN, UP, lift); head.position.y += breath * 0.0022 * (1 - lift) - reach * 0.022; head.position.z += reach * 0.028; head.quaternion.slerpQuaternions(qDown, qUp, lift);
      for (const y of eyes) { y.e.visible = open > 0.06; y.e.scale.set(1, clamp(open, 0.08, 1), 0.55 + 0.45 * open); y.shut.visible = open < 0.35; }
      mouth.visible = yawn > 0.03; mouth.scale.set(0.5 + 0.5 * yawn, Math.max(0.05, yawn), 0.6 + 0.4 * yawn); mouth.position.y = -0.0235 - yawn * 0.0065;
      if (t > earAt) { earAt = t + rnd(4, 9); ears.flick = 1; } ears.flick = Math.max(0, (ears.flick || 0) - dt * 2.6); ears.forEach((r, i) => { r.rotation.x = -0.12 - yawn * 0.5 + 0.1 * lift + (i ? Math.sin(ears.flick * 19) * 0.22 * ears.flick : 0); });
      legs.forEach((l, i) => { l.position.z = 0.075 + reach * (0.075 + i * 0.012); l.position.y = 0.028 + Math.sin(reach * Math.PI) * 0.014; l.rotation.x = -0.05 - 0.12 * Math.sin(reach * Math.PI); l.rotation.y = (i ? 0.25 : -0.05) * (1 - reach); l.scale.z = 1 + reach * 0.35; });
      tip.rotation.y = Math.sin(t * 0.7) * 0.06 + (on ? Math.sin(clock * 2.6) * 0.34 * near(0.5, 1.4, 7, 9) : 0); tip.rotation.x = on ? -0.25 * near(0.5, 1.4, 7, 9) : 0;
      dir.copy(head.position).add(V(0, -0.012, -0.012)).sub(SH); const len = dir.length(); neck.position.copy(SH).addScaledVector(dir, 0.5); neck.quaternion.setFromUnitVectors(yAxis, dir.normalize()); neck.scale.set(1, len, 1); neck.visible = false; bib.visible = lift > 0.12; bib.position.set(-0.08, 0.055 + 0.03 * lift, 0.062); bib.scale.set(1, 0.6 + 0.4 * lift, 1);
    },
  };
}
