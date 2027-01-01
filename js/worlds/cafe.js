// =====================================================================
//  THE CAFÉ: a sunny garden café under a ceiling of blossom.
//  Metres, centre at 0,0. North (the counter) is -z, east (the sun) is +x.
//  You come in through the south door. Photos, notes and the chalkboard
//  texts come from content.js. Furniture is in cafe-parts.js, the misty
//  people in cafe-people.js.
// =====================================================================
import * as THREE from 'three';
import { NearNotes, fontReady } from './notes.js';
import { loadGLB } from '../loader.js';
import { makeKey } from './placeholder.js';
import * as P from './cafe-parts.js';
import { Person, acts, walkTo, turnTo, stride } from './cafe-people.js';
import { Greenery } from './greenery.js';
import { cafeSounds } from './cafe-sound.js';

const { rnd, clamp, smooth, Batch, box, cyl, ball, soft, lathe, tube, ring, at, arch, drawTex } = P;
const W = 15, D = 11, H = 7, MZ = 3.6, MX = -10;             // half width, half depth, ceiling, mezzanine height and edge
const STAIR = { x: -13.1, z: 9.05, r: 1.7, from: 0, turn: Math.PI * 5 / 3 };   // climbs 300 degrees; the open 60 degrees face north-east
const SUN = { y: 0.55, z: 0.35 };                            // sunlight drops this much per metre going west, and drifts south
const EAST = [-7.5, -2.5, 2.5, 7.5];                         // window centres
const HAND = '"Segoe Print","Bradley Hand","Chalkboard SE","Comic Sans MS",cursive', SERIF = 'Georgia, "Times New Roman", serif';
const front = x => -7.2 - 0.036 * x * x;                     // the curved front edge of the counter

// where photos can go, in the order they fill up
const MENUS = [ { x: 13.5, z: 0, ry: -Math.PI / 2, top: 0.742 }, { x: 5.9, z: -4 }, { x: -5.6, z: -0.6 }, { x: 5.6, z: 4.4 }, { x: -5.2, z: 4.6 } ];
const FRAMES = [ { z: -6.4, y: 5.35, s: 1.15, c: 'gold' }, { z: -4.75, y: 5.0, s: 0.85, c: 'black' }, { z: -3.2, y: 5.5, s: 1.25, c: 'walnut' }, { z: -1.55, y: 5.05, s: 0.9, c: 'gold' }, { z: 0.05, y: 5.4, s: 1.1, c: 'black' } ];
const TABLES = [[-5.3, -4.4], [-8.3, -2.6], [-5.6, -0.6], [-8, 2.2], [-5.2, 4.6], [-7.4, 7.4], [5.9, -4], [9.1, -4.9], [6.7, -0.6], [9.6, 1.2], [5.6, 4.4], [8.9, 6.6]];
const BOOTHS = [-8, -4, 0, 4, 8];

export async function createCafe(ctx) {
  const { content } = ctx, scene = new THREE.Scene(); scene.background = new THREE.Color('#f3e2bd'); scene.fog = new THREE.FogExp2('#f0dcb4', 0.004);
  const usables = [], animated = [], circles = [[], []], boxes = [], sits = [];
  const pause = (f, label) => { ctx.progress(f, label); return new Promise(r => setTimeout(r, 0)); };
  await pause(0.1, 'warming up the coffee machine…');
  const M = { ...P.makeMaterials() }, paint = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, ...o }), light = (m, r, g, b) => { const k = m.clone(); k.color.setRGB(r, g, b); return k; };
  const wash = (m, much, gain) => { const k = m.clone(); k.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15))), ${much.toFixed(2)}) * vec3(${gain.join(',')});`); }; k.customProgramCacheKey = () => 'wash' + much + gain.join(); return k; };   // like a coat of thin white paint
  // a sunny garden café: pale oak, white plaster, sage and olive paint
  Object.assign(M, { tiles: wash(light(M.planks, 1.6, 1.6, 1.6), 0.6, ['1.5', '1.42', '1.2']), planks: wash(light(M.planks, 1.2, 1.2, 1.2), 0.4, ['1.2', '1.08', '0.9']), sage: paint('#8d9f78'), olive: paint('#79826a', { roughness: 0.8 }), white: paint('#f3ede0'), bent: light(M.oak, 1.25, 1.12, 0.95), plaster: wash(light(M.plaster, 1.2, 1.2, 1.2), 0.6, ['1.04', '1.02', '0.96']), brick: wash(light(M.brick, 1.8, 1.8, 1.8), 0.72, ['1.5', '1.42', '1.3']), walnut: light(M.walnut, 1.05, 0.95, 0.82), sack: paint('#e2b9a4', { roughness: 0.95 }), leather: light(M.leather, 0.9, 1.15, 0.72), velvet: Object.assign(M.velvet.clone(), { color: new THREE.Color('#cfe0b0'), sheenColor: new THREE.Color('#dfeac2') }) });
  const S = new Batch(), sound = cafeSounds(ctx, content.cafe?.ambience);
  const glb = (await loadGLB('cafe')).scene;
  await pause(0.45, 'setting the tables…');
  const add = (...a) => S.add(...a), block = (x0, x1, z0, z1, floor = 0) => boxes.push([x0, x1, z0, z1, floor]);
  const usable = (mesh, hint, use, range = 4) => { mesh.userData = { hint: typeof hint === 'function' ? hint : () => hint, use, range }; usables.push(mesh); return mesh; };
  const hitbox = (w, h, d, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };

  // ---------- the room ----------
  const slab = (mat, w, d, x, z, y = 0) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + x, p.getZ(i) + z); add(mat, g, x, y, z); };
  slab(M.tiles, 25, 22, 2.5, 0); slab(M.terra, 5.4, 2.6, 0, 9.7, 0.004); slab(M.terra, 10.8, 3, 0, -9.5, 0.003);
  slab(M.planks, 5, 12.8, -12.5, 4.6); slab(M.tiles, 5, 9.2, -12.5, -6.4); add(M.walnut, box(0.09, 0.02, 12.8), MX, 0.005, 4.6);
  const wall = (len, holes, place) => { const s = new THREE.Shape(); s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, H); s.lineTo(-len / 2, H); s.closePath(); s.holes.push(...holes); add(M.plaster, new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 28 }), ...place); };
  const hole = (u, y, w, h) => { const p = arch(w, h, THREE.Path), pts = p.getPoints(28).map(q => new THREE.Vector2(q.x + u, q.y + y)).reverse(); return new THREE.Path(pts); };
  const doorHole = new THREE.Path([[-0.95, 0], [-0.95, 3], [0.95, 3], [0.95, 0]].map(p => new THREE.Vector2(...p)));
  wall(22, EAST.map(z => hole(-z, 0.6, 2.4, 4.5)), [W, 0, 0, 0, Math.PI / 2]);
  wall(31, [doorHole, hole(-4.5, 0.6, 2.4, 4.5), hole(4.5, 0.6, 2.4, 4.5)], [0, 0, D]);
  wall(31, [], [0, 0, -D - 0.4]); wall(22, [], [-W - 0.4, 0, 0, 0, Math.PI / 2]);
  add(M.olive, box(31, 0.3, 23), 0, H + 0.15, 0);
  for (let z = -9; z <= 9; z += 3) add(M.olive, box(30, 0.36, 0.28), 0, H - 0.18, z);
  add(M.walnut, box(30, 0.22, 0.14), 0, H - 0.11, -D + 0.07); add(M.walnut, box(30, 0.22, 0.14), 0, H - 0.11, D - 0.07); add(M.walnut, box(0.14, 0.22, 22), W - 0.07, H - 0.11, 0); add(M.walnut, box(0.14, 0.22, 22), -W + 0.07, H - 0.11, 0); for (const x of [-W, W]) for (const z of [-D, D]) add(M.walnut, box(0.14, H, 0.14), x - Math.sign(x) * 0.05, H / 2, z - Math.sign(z) * 0.05);
  // walnut panelling, 1.2 m (it stops at the window sills)
  const panel = (len, x, z, ry, h = 1.2) => { const g = new Batch(), n = Math.max(1, Math.round(len / 0.75)), w = len / n; g.add(M.sage, box(len, h, 0.05), 0, h / 2, 0.025); g.add(M.sage, box(len, 0.06, 0.11), 0, h, 0.055); g.add(M.sage, box(len, 0.16, 0.08), 0, 0.08, 0.04);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const cx = -len / 2 + w * (i + 0.5); g.add(M.sage, box(0.03, h - 0.42, 0.03), cx + s * (w / 2 - 0.1), h / 2 + 0.06, 0.06); g.add(M.sage, box(w - 0.2, 0.03, 0.03), cx, h / 2 + 0.06 + s * (h / 2 - 0.21), 0.06); } S.merge(g, at(x, 0, z, ry)); };
  panel(22, W, 0, -Math.PI / 2, 0.56); for (const z of [-10, -5, 0, 5, 10]) panel(z % 10 ? 2.5 : z ? 1.9 : 2.5, W - 0.002, z ? z * (z % 10 ? 1 : 1.005) : 0, -Math.PI / 2);
  panel(9.2, -10.35, D, Math.PI); panel(2.3, -2.12, D, Math.PI); panel(2.3, 2.12, D, Math.PI); panel(9.2, 10.35, D, Math.PI); for (const x of [-4.5, 4.5]) panel(2.5, x, D, Math.PI, 0.56);
  panel(8.4, -10.7, -D, 0); panel(8.4, 10.7, -D, 0); panel(22, -W, 0, Math.PI / 2);
  slab(M.brick, 0, 0, 0, 0); const bw = new THREE.PlaneGeometry(13, H); for (let i = 0; i < 4; i++) bw.attributes.uv.setXY(i, bw.attributes.position.getX(i), bw.attributes.position.getY(i)); add(M.brick, bw, 0, H / 2, -D + 0.03);
  for (const x of [-6.5, 6.5]) add(M.walnut, box(0.2, H, 0.14), x, H / 2, -D + 0.07);

  // ---------- windows and the street outside ----------
  const win = P.archWindow({ iron: M.olive }, 2.4, 4.5), winAt = [...EAST.map(z => at(W + 0.1, 0.6, z, Math.PI / 2)), at(-4.5, 0.6, D + 0.1), at(4.5, 0.6, D + 0.1)];
  for (const m of winAt) S.merge(win, m);
  for (const z of EAST) add(M.walnut, box(0.34, 0.05, 2.6), W - 0.05, 0.585, z); for (const x of [-4.5, 4.5]) add(M.walnut, box(2.6, 0.05, 0.34), x, 0.585, D - 0.05);
  const gold = drawTex(1024, 320, (g, w, h) => { g.translate(w, 0); g.scale(-1, 1); g.textAlign = 'center'; g.font = `bold 210px ${SERIF}`; g.lineWidth = 12; g.strokeStyle = '#5b3a10'; g.strokeText('CAFÉ', w / 2, 240); g.fillStyle = '#f0bf55'; g.fillText('CAFÉ', w / 2, 240); });
  for (const z of [-2.5, 2.5]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshBasicMaterial({ map: gold, transparent: true, side: 2, depthWrite: false })); m.position.set(W + 0.03, 3.05, z); m.rotation.y = -Math.PI / 2; m.renderOrder = 4; scene.add(m); }
  const street = streetTexture(), streetMat = new THREE.MeshBasicMaterial({ map: street, fog: false, color: new THREE.Color(1.75, 1.75, 1.65) });
  for (const [x, z, ry] of [[W + 9, 0, -Math.PI / 2], [0, D + 9, Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 16), streetMat); m.position.set(x, 6.7, z); m.rotation.y = ry; scene.add(m); }
  const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 70).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#c79560', fog: false })); road.position.y = -0.15; scene.add(road);
  // a few birds cross the sky now and then
  const wing = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.1, 0, 0, 0.12, 0.42, 0.05, 0], 3)), birdMat = new THREE.MeshBasicMaterial({ color: '#4a3528', side: 2, fog: false });
  const birds = [...Array(5)].map((_, i) => { const g = new THREE.Group(), l = new THREE.Mesh(wing, birdMat), r = new THREE.Mesh(wing, birdMat); r.scale.x = -1; g.add(l, r); g.userData = { l, r, i }; scene.add(g); return g; });
  animated.push(t => birds.forEach(b => { const k = ((t + 8) % 34) / 11, i = b.userData.i; b.visible = k < 1; b.position.set(W + 6 + i * 0.4, 4.6 + i * 0.35 + Math.sin(t + i), -24 + k * 48 - i * 1.3); b.rotation.y = Math.PI; const f = Math.sin(t * 11 + i) * 0.7; b.userData.l.rotation.z = f; b.userData.r.rotation.z = -f; }));

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight('#fdf8ee', '#b3b8a2', 1.25));
  const sun = new THREE.DirectionalLight('#fff0d4', 10); sun.position.set(26, 26 * SUN.y, -26 * SUN.z); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 15, bottom: -15, near: 2, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target);   // nothing big moves, so the shadows are drawn once
  const lamp = (x, y, z, i, r = 13, c = '#ffe0b8') => { const l = new THREE.PointLight(c, i * 0.34, r, 1.8); l.position.set(x, y, z); scene.add(l); return l; };
  lamp(0, 3.7, -6.2, 26); lamp(-6, 3.1, 1.2, 20); lamp(6.8, 3.1, 1.2, 14); lamp(0, 3.6, 7.6, 16); lamp(-12.2, 6.2, -2.6, 20); lamp(-12.4, 2.6, -6, 9, 8);
  const fireLight = lamp(-13.7, 0.8, 3, 16, 9, '#ff7a2c');
  // ceramic bell lamps, hanging at different heights out of the flowers
  const shadeM = [paint('#eebf4e', { roughness: 0.35, side: 2, emissive: '#d98a1c', emissiveIntensity: 0.35 }), paint('#fff3da', { roughness: 0.35, side: 2, emissive: '#ffcf8a', emissiveIntensity: 0.35 })];
  shadeM.forEach((m, k) => { const b = new Batch(); b.add(m, lathe([[0.03, 0.27], [0.07, 0.25], [0.115, 0.16], [0.13, 0.05], [0.15, 0]], 24)); b.add(M.brass, cyl(0.032, 0.036, 0.07, 14), 0, 0.29, 0); b.add(M.black, cyl(0.005, 0.005, 3.4, 5), 0, 2, 0); b.add(M.bulb, ball(0.045, 12, 9), 0, 0.06, 0);
    scene.add(b.instances([[-5.3, -4.4, 3], [-8, 2.2, 3.1], [-5.2, 4.6, 2.9], [5.9, -4, 3], [9.6, 1.2, 3.1], [5.6, 4.4, 3], [-2.3, -1.4, 2.9], [-2.6, -0.5, 3.4], [-2.1, 0.5, 3.05], [-2.4, 1.4, 3.6], [2.3, -1.4, 3.3], [2.0, -0.5, 2.9], [2.6, 0.5, 3.5], [2.3, 1.4, 3], [-6.6, -0.6, 3.5], [7.4, -0.8, 3.4], [8.9, 6.4, 3.1], [-7.2, 7.2, 3.2], [0, -4.6, 3.9], [0.5, 6.9, 3.8]].filter((_, i) => i % 2 === k).map(q => at(q[0], q[2], q[1], q[0])), false)); });
  const sconce = new Batch(); sconce.add(M.brass, lathe([[0, 0], [0.06, 0], [0.05, 0.02], [0, 0.03]], 20), 0, 0, 0, Math.PI / 2); sconce.add(M.brass, tube([[0, 0, 0.02], [0, -0.06, 0.1], [0, 0, 0.17], [0, 0.05, 0.17]], 0.01, 14)); sconce.add(M.globe, ball(0.085, 20, 14), 0, 0.13, 0.17); sconce.add(M.bulb, ball(0.03, 10, 8), 0, 0.13, 0.17);
  scene.add(sconce.instances([...[-10, -5, 0, 5, 10].map(z => at(W - 0.02, 2.7, z, -Math.PI / 2)), at(-7.6, 2.7, D - 0.02, Math.PI), at(7.6, 2.7, D - 0.02, Math.PI), at(-1.7, 2.7, D - 0.02, Math.PI), at(1.7, 2.7, D - 0.02, Math.PI), at(8.4, 2.7, -D + 0.02), at(-8.4, 2.7, -D + 0.02), at(-W + 0.02, 5.4, -8.2, Math.PI / 2), at(-W + 0.02, 5.4, 1.9, Math.PI / 2), at(-W + 0.02, 5.4, 5, Math.PI / 2)], false));
  // two slow ceiling fans
  for (const [x, z] of [[-3, 1.5], [7, 1.5]]) { const f = new Batch(); f.add(M.brass, lathe([[0, -0.1], [0.07, -0.08], [0.12, 0], [0.1, 0.08], [0, 0.1]], 24)); f.add(M.brass, cyl(0.02, 0.02, 0.9, 10), 0, 0.5, 0); for (let i = 0; i < 4; i++) { const b = new Batch(); b.add(M.walnut, box(0.95, 0.015, 0.17), 0.68, 0, 0, 0.16); b.add(M.brass, box(0.2, 0.02, 0.04), 0.17, 0, 0); f.merge(b, at(0, 0, 0, i * Math.PI / 2)); } const g = f.build(false); g.position.set(x, 6, z); scene.add(g); animated.push(t => { g.rotation.y = t * 0.9; }); }
  await pause(0.55, 'polishing the counter…');

  // ---------- mezzanine, pillars, railing ----------
  const ms = new THREE.Shape([[-W, -D], [MX, -D], [MX, D], [-W, D]].map(p => new THREE.Vector2(p[0], p[1]))), hp = new THREE.Path(); hp.absarc(STAIR.x, STAIR.z, STAIR.r + 0.03, 0, Math.PI * 2, true); ms.holes.push(hp);
  add(M.planks, new THREE.ExtrudeGeometry(ms, { depth: 0.16, bevelEnabled: false, curveSegments: 40 }), 0, MZ, 0, Math.PI / 2);
  add(M.walnut, box(0.26, 0.4, 22), MX - 0.02, MZ - 0.22, 0); for (let z = -10; z < 7.2; z += 1.4) add(M.walnut, box(4.9, 0.2, 0.14), -12.5, MZ - 0.25, z);
  for (const z of [-9, -3.4, 2.2, 7.8]) {
    add(M.iron, lathe([[0, 0], [0.17, 0], [0.17, 0.1], [0.12, 0.16], [0.1, 0.24], [0.075, 0.3], [0.066, 2.75], [0.09, 2.82], [0.075, 2.88], [0.1, 2.98], [0.17, 3.12], [0.17, 3.18], [0, 3.18]], 24), MX + 0.02, 0, z); circles[0].push([MX, z, 0.15]);
    for (const s of [-1, 1]) add(M.iron, tube([[0, 2.6, s * 0.07], [0, 2.85, s * 0.18], [0, 3.05, s * 0.45], [0, 3.17, s * 0.6]], 0.022, 14), MX, 0, z); }
  const bal = new Batch(), I = M.iron; bal.add(I, box(0.02, 0.9, 0.02), 0, 0.45, 0); bal.add(I, tube([[0, 0.12, 0.02], [0, 0.3, 0.09], [0, 0.42, 0.03], [0, 0.36, 0.0], [0, 0.32, 0.04]], 0.007, 18, 6)); bal.add(I, tube([[0, 0.78, -0.02], [0, 0.6, -0.09], [0, 0.48, -0.03], [0, 0.54, 0], [0, 0.58, -0.04]], 0.007, 18, 6)); bal.add(I, ball(0.022, 10, 8), 0, 0.45, 0);
  const balAt = []; for (let z = -10.9; z <= 10.95; z += 0.2) balAt.push(at(MX + 0.02, MZ, z)); scene.add(bal.instances(balAt, false));
  add(I, box(0.04, 0.025, 22), MX + 0.02, MZ + 0.08, 0); add(M.walnut, soft(0.09, 0.05, 22, 0.02), MX + 0.02, MZ + 0.93, 0);
  const fl = [], wirePts = []; for (let z = -11; z <= 11.01; z += 0.1) { const y = MZ + 0.86 - 0.2 * Math.abs(Math.sin(z * Math.PI / 2)); wirePts.push([MX + 0.07, y, z]); if (Math.round(z * 10) % 3 === 0) fl.push(at(MX + 0.08, y - 0.02, z)); }
  add(M.black, tube(wirePts, 0.004, 330, 4)); const fb = new Batch(); fb.add(M.fairy, ball(0.017, 8, 6)); scene.add(fb.instances(fl, false));

  // spiral staircase. angle 0 = the first step, going round to the landing
  const A0 = -Math.PI / 4 + Math.PI / 6, sx = a => STAIR.x + Math.cos(A0 + a) , ang = a => A0 + a;   // the gap is centred on north-east
  const sp = (a, r, y) => [STAIR.x + Math.cos(ang(a)) * r, y, STAIR.z + Math.sin(ang(a)) * r];
  // one solid step: a slice of a ring, with its top, its underside and all its sides (top at height 0)
  const wedge = (span, r1, h, n = 6) => { const P2 = [], U = [], tri = (...q) => { for (const [x, y, z] of q) { P2.push(x, y, z); U.push(x * 0.6, (Math.abs(y) < 1e-6 || y === -h ? z : y) * 0.6); } }, quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); }, pt = (i, r, y) => { const a = (i / n - 0.5) * span; return [Math.cos(a) * r, y, Math.sin(a) * r]; }, r0 = 0.05; for (let i = 0; i < n; i++) { quad(pt(i, r0, 0), pt(i + 1, r0, 0), pt(i + 1, r1, 0), pt(i, r1, 0)); quad(pt(i, r1, -h), pt(i + 1, r1, -h), pt(i + 1, r0, -h), pt(i, r0, -h)); quad(pt(i, r1, 0), pt(i + 1, r1, 0), pt(i + 1, r1, -h), pt(i, r1, -h)); } quad(pt(0, r0, 0), pt(0, r1, 0), pt(0, r1, -h), pt(0, r0, -h)); quad(pt(n, r1, 0), pt(n, r0, 0), pt(n, r0, -h), pt(n, r1, -h)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g; };
  M.stairs = new THREE.MeshStandardMaterial({ color: '#b88a5c', roughness: 0.7 });
  const N = 18, stepA = STAIR.turn / N, tread = wedge(stepA * 1.16, STAIR.r - 0.02, 0.045), riser = wedge(stepA * 0.985, STAIR.r - 0.07, MZ / 18 + 0.012), railP = [], railIn = [];
  for (let i = 0; i < N; i++) { const a = (i + 0.5) * stepA, y = (i + 1) / N * MZ; add(M.walnut, tread, STAIR.x, y, STAIR.z, 0, -ang(a)); add(M.stairs, riser, STAIR.x, y - 0.044, STAIR.z, 0, -ang(a + stepA * 0.06));
    for (const o of [-0.25, 0.25]) { const p = sp(a + o * stepA, STAIR.r - 0.08, y); add(I, cyl(0.009, 0.009, 0.95, 6), p[0], y + 0.46, p[2]); } }
  for (let i = 0; i <= 40; i++) { const a = i / 40 * STAIR.turn; railP.push(sp(a, STAIR.r - 0.08, i / 40 * MZ + 1.02)); }
  add(M.walnut, tube(railP, 0.026, 120, 10)); add(I, cyl(0.06, 0.06, MZ + 1.1, 18), STAIR.x, (MZ + 1.1) / 2, STAIR.z); add(M.brass, ball(0.09, 18, 12), STAIR.x, MZ + 1.16, STAIR.z);
  const gap = Math.PI * 2 - STAIR.turn; add(M.planks, wedge(gap, STAIR.r + 0.03, 0.1), STAIR.x, MZ, STAIR.z, 0, -ang(-gap / 2));
  const top = []; for (let i = 0; i <= 30; i++) { const a = 0.05 + i / 30 * (STAIR.turn - 0.1), p = sp(a, STAIR.r + 0.08, MZ); top.push([p[0], MZ + 0.93, p[2]]); if (Math.abs(p[0] + W) > 0.1 && p[2] < D - 0.08) add(I, cyl(0.01, 0.01, 0.93, 6), p[0], MZ + 0.46, p[2]); } add(M.walnut, tube(top.map(p => [Math.max(p[0], -W + 0.05), p[1], Math.min(p[2], D - 0.05)]), 0.026, 90, 8));
  add(M.walnut, box(0.05, 0.05, 1), sp(0, 0.85, 0)[0], MZ + 0.93, sp(0, 0.85, 0)[2], 0, Math.PI / 2 - ang(0), 0, [1, 1, 1.55]);   // a rail so nobody steps off the landing the wrong way
  for (const r of [0.4, 0.8, 1.2, 1.6]) { const p = sp(0, r, MZ); add(I, cyl(0.01, 0.01, 0.93, 6), p[0], MZ + 0.46, p[2]); }
  const inStair = (x, z) => Math.hypot(x - STAIR.x, z - STAIR.z) < STAIR.r;
  let fy = 0, px = 0, pz = 9;                                  // the floor you're on, and where you just were
  function floorAt(x, z) {
    if (inStair(x, z)) { let a = Math.atan2(z - STAIR.z, x - STAIR.x) - A0; a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return a <= STAIR.turn ? a / STAIR.turn * MZ : fy > 1.8 ? MZ : 0; }
    return x < MX && fy > 1.8 ? MZ : 0;
  }

  // ---------- the counter ----------
  const curve = (off, x0 = -5, x1 = 5, n = 32) => [...Array(n + 1)].map((_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, front(x) + off]; });
  const slabShape = (f, b, e) => new THREE.Shape([...curve(f, -5 - e, 5 + e), ...curve(b, -5 - e, 5 + e).reverse()].map(p => new THREE.Vector2(p[0], p[1])));
  add(M.white, new THREE.ExtrudeGeometry(slabShape(0, -0.68, 0), { depth: 1.04, bevelEnabled: false }), 0, 1.04, 0, Math.PI / 2);
  add(M.marble, new THREE.ExtrudeGeometry(slabShape(0.13, -0.74, 0.1), { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), 0, 1.088, 0, Math.PI / 2);
  for (let i = 0; i <= 14; i++) { const x = -4.95 + i * 9.9 / 14, a = Math.atan(-0.072 * x); add(M.white, box(0.09, 0.9, 0.05), x, 0.54, front(x) + 0.02, 0, -a); if (i < 14) { const c = x + 0.354, ca = -Math.atan(-0.072 * c); for (const s of [-1, 1]) { add(M.white, box(0.5, 0.035, 0.03), c, 0.55 + s * 0.33, front(c) + 0.015, 0, ca); add(M.white, box(0.035, 0.66, 0.03), c + s * 0.24, 0.55, front(c) + 0.015, 0, ca); } } }
  add(M.brass, tube(curve(0.2, -4.9, 4.9, 20).map(p => [p[0], 0.2, p[1]]), 0.024, 80, 10)); for (let i = 0; i < 8; i++) { const x = -4.7 + i * 1.343; add(M.brass, cyl(0.012, 0.012, 0.2, 8), x, 0.2, front(x) + 0.1, Math.PI / 2); }
  add(M.brass, tube(curve(0.02, -5, 5, 20).map(p => [p[0], 1.02, p[1]]), 0.01, 80, 6));
  const T = 1.1, cz = x => front(x) - 0.34;
  scene.add(P.fromModel(glb, 'bar_chair_round_01').instances([0, 1, 2, 3, 4, 5].map(i => { const x = 1.55 + i * 0.64; circles[0].push([x, front(x) + 0.62, 0.16]); return at(x, 0, front(x) + 0.62, Math.PI / 2 + rnd(-0.3, 0.3), 1.06); })));
  S.merge(P.espresso(M), at(2.3, T, cz(2.3) - 0.05));   // its front faces the baristas
  const puffs = steam(scene, [[2.75, T + 0.32, cz(2.3) - 0.3]], 0.16, 3); animated.push(t => { const c = t % 19, k = c < 2.6 ? Math.sin(c / 2.6 * Math.PI) : 0; puffs(t * 2.2, k * 1.6); if (c < 0.1 && !animated.hissed) { animated.hissed = true; sound.play('hiss', 2.3, 1.3, -8); } if (c > 1) animated.hissed = false; });
  // the pastry case
  const kc = P.fromModel(glb, 'croissant'), pc = new Batch(), PX = -3.7, pz0 = cz(PX);
  for (const [w, h, d, x, y, z] of [[1.6, 0.05, 0.56, 0, 0.025, 0], [1.6, 0.03, 0.56, 0, 0.55, 0]]) pc.add(M.walnut, box(w, h, d), x, y, z); for (const x of [-0.79, 0.79]) for (const z of [-0.27, 0.27]) pc.add(M.brass, box(0.02, 0.5, 0.02), x, 0.3, z);
  pc.add(M.glass, box(1.56, 0.49, 0.008), 0, 0.3, 0.27); pc.add(M.glass, box(1.56, 0.008, 0.46), 0, 0.29, 0); for (const x of [-0.78, 0.78]) pc.add(M.glass, box(0.008, 0.49, 0.54), x, 0.3, 0); pc.add(M.bulb, box(1.45, 0.008, 0.014), 0, 0.53, 0.24);
  for (let i = 0; i < 9; i++) pc.merge(kc, at(-0.64 + (i % 3) * 0.19, 0.052, -0.16 + Math.floor(i / 3) * 0.14, rnd(-0.3, 0.3), 0.8)); const tt = P.tart(M); for (let i = 0; i < 15; i++) pc.merge(tt, at(0.1 + (i % 5) * 0.135, 0.052, -0.15 + Math.floor(i / 5) * 0.14));
  const macs = [M.pink, M.mint, M.lilac, M.cream, M.pastry].map(m => P.macaron(M, m)); for (let i = 0; i < 48; i++) pc.merge(macs[Math.floor(i / 4) % 5], at(-0.68 + (i % 12) * 0.062, 0.296, -0.15 + Math.floor(i / 12) * 0.1, 0, 1.15)); for (let i = 0; i < 8; i++) pc.merge(kc, at(0.2 + (i % 4) * 0.16, 0.296, -0.1 + Math.floor(i / 4) * 0.2, 1.3, 0.7));
  S.merge(pc, at(PX, T, pz0, 0)); lamp(PX, T + 0.42, pz0 + 0.1, 0.9, 2.2);
  for (const [x, c] of [[-1.15, M.pink], [1.1, M.pastryDark]]) { S.merge(P.cakeStand(M, c), at(x, T, cz(x))); S.merge(P.dome(M, 0.165, 0.3), at(x, T + 0.122, cz(x))); }
  add(M.brass, soft(0.34, 0.2, 0.36, 0.03), -2.25, T + 0.1, cz(-2.25)); add(M.brass, soft(0.3, 0.16, 0.2, 0.03), -2.25, T + 0.28, cz(-2.25) + 0.05); add(M.china, box(0.2, 0.08, 0.01), -2.25, T + 0.41, cz(-2.25) + 0.05); for (let i = 0; i < 12; i++) add(M.china, cyl(0.013, 0.013, 0.02, 10), -2.35 + (i % 4) * 0.066, T + 0.2 + Math.floor(i / 4) * 0.03, cz(-2.25) - 0.13 + Math.floor(i / 4) * 0.03);
  add(M.glass, cyl(0.06, 0.055, 0.17, 24, true), -1.72, T + 0.085, cz(-1.7) + 0.1); for (let i = 0; i < 26; i++) add(i % 3 ? M.brass : M.steel, cyl(0.013, 0.013, 0.003, 10), -1.72 + rnd(-0.035, 0.035), T + 0.006 + i * 0.0022, cz(-1.7) + 0.1 + rnd(-0.035, 0.035), rnd(-0.4, 0.4));
  const tips = plate('tips', 0.13, 0.06); tips.position.set(-1.72, T + 0.08, cz(-1.7) + 0.166); scene.add(tips);
  S.merge(P.flowers(M, 1.7), at(4.45, T, cz(4.45))); S.merge(P.fromModel(glb, 'potted_plant_04'), at(-4.8, T, cz(-4.8) - 0.1, 1, 0.9));
  block(-5.45, 5.45, -D, front(5.2) - 0.1); for (let x = -5; x <= 5; x += 0.5) circles[0].push([x, front(x) - 0.42, 0.5]);
  // behind it: cabinet, shelves, jars, bottles, cups and sacks
  add(M.walnut, box(10, 0.92, 0.5), 0, 0.46, -D + 0.28); add(M.marble, box(10.1, 0.04, 0.56), 0, 0.94, -D + 0.29); for (let i = 0; i < 10; i++) { add(M.walnut, box(0.86, 0.72, 0.03), -4.5 + i, 0.48, -D + 0.54); add(M.brass, ball(0.018, 10, 8), -4.5 + i + 0.34, 0.6, -D + 0.57); }
  const cupK = P.cupOnly(M), jars = [], cups = [], bott = [];
  for (const [y, i] of [[1.5, 0], [2.05, 1], [2.6, 2]]) { add(M.walnut, box(9.6, 0.045, 0.3), 0, y, -D + 0.19); for (let x = -4.4; x <= 4.5; x += 2.2) add(M.brass, tube([[x, y - 0.22, -D + 0.05], [x, y - 0.05, -D + 0.12], [x, y - 0.025, -D + 0.3]], 0.009, 10));
    for (let x = -4.65; x < 4.7; x += 0.155) { const sec = (Math.floor((x + 4.7) / 1.55) + i) % 3; if (rnd() < 0.08) continue; (sec === 0 ? jars : sec === 1 ? cups : bott).push(at(x, y + 0.023, -D + 0.18 + rnd(-0.03, 0.03), rnd(0, 6), rnd(0.9, 1.15))); } }
  const jar = new Batch(); jar.add(M.glass, cyl(0.055, 0.055, 0.17, 18), 0, 0.085, 0); jar.add(M.coffee, cyl(0.049, 0.049, 0.11, 16), 0, 0.058, 0); jar.add(M.walnut, cyl(0.058, 0.058, 0.025, 18), 0, 0.182, 0); scene.add(jar.instances(jars, false));
  const c2 = new Batch(); c2.merge(cupK, at(0, 0, 0)); c2.merge(cupK, at(0, 0.055, 0, 0.5)); scene.add(c2.instances(cups, false));
  const bottle = new Batch(), bGlass = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.1 }); bottle.add(bGlass, lathe([[0, 0], [0.038, 0], [0.04, 0.17], [0.015, 0.23], [0.014, 0.29], [0, 0.29]], 18)); bottle.add(M.brass, cyl(0.016, 0.016, 0.03, 12), 0, 0.3, 0); bottle.add(M.paper, cyl(0.0405, 0.0405, 0.07, 18, true), 0, 0.09, 0);
  const bi = bottle.instances(bott, false); bi.children[0].material = bGlass; const bc = ['#3f5a2a', '#5a2413', '#8a5a1e', '#26402f', '#6a1f22']; bott.forEach((_, i) => bi.children[0].setColorAt(i, new THREE.Color(bc[i % 5]))); scene.add(bi);
  for (const [x, z, s] of [[-7.4, -10.4, 1], [-6.85, -10.45, 0.85], [-7.1, -9.95, 0.7]]) { add(M.sack, lathe([[0, 0], [0.24, 0], [0.3, 0.12], [0.29, 0.4], [0.2, 0.55], [0.12, 0.6], [0.16, 0.7], [0, 0.66]], 20), x, 0, z, 0, rnd(0, 6), 0, s); circles[0].push([x, z, 0.28 * s]); }
  S.merge(P.fromModel(glb, 'CoffeeCart_01', ['cart', 'mugs', 'props']), at(8.3, 0, -10.35, 0)); block(6.8, 9.2, -D, -9.75);
  // chalkboard menu, with her note as today's special
  const list = Array.isArray(content.photos?.cafe) ? content.photos.cafe : [];
  const special = content.cafe?.special || '', notes = new NearNotes(scene, ctx.camera); await fontReady;
  const cb = drawTex(2048, 800, (g, w, h) => chalk(g, w, h, special)); add(M.walnut, box(5.3, 2.15, 0.06), 0, 4.15, -D + 0.07);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.99), new THREE.MeshStandardMaterial({ map: cb, roughness: 0.95, emissiveMap: cb, emissive: '#ffffff', emissiveIntensity: 0.25 })); board.position.set(0, 4.15, -D + 0.11); scene.add(board);
  // the key, on its own little stand under glass
  S.merge(P.cakeStand(M), at(0, T, cz(0))); const lid = P.dome(M, 0.165, 0.46).build(false); lid.position.set(0, T + 0.122, cz(0)); scene.add(lid);
  const holder = new THREE.Group(); holder.scale.setScalar(0.5); holder.position.set(0, 0.67, cz(0)); scene.add(holder); const before = usables.length; holder.add(makeKey(ctx, 'cafe', usables, animated)); let lift = 0, lifting = false;
  if (usables.length > before) { const hit = usables[before], take = hit.userData.use; hit.scale.setScalar(1.4); hit.userData.use = () => { if (lifting) return; lifting = true; sound.play('clink', 0, 1.4, -7.5); setTimeout(() => { take(); usables.splice(usables.indexOf(hit), 1); }, 900); setTimeout(() => { lifting = false; }, 3200); }; }
  animated.push((t, dt) => { lift += ((lifting ? 1 : 0) - lift) * Math.min(1, dt * 2.6); lid.position.y = T + 0.122 + lift * 0.5; lid.position.x = lift * 0.12; lid.rotation.z = -lift * 0.35; });
  await pause(0.65, 'putting out the chairs…');

  // ---------- tables and chairs ----------
  const chairs = [], rounds = [], woods = [], carved = [], cupsAt = [], saucers = [], seats = {}, steamAt = [];
  const seat = (name, x, z, a, dist, floor = 0, list = chairs) => { const cx = x + Math.sin(a) * dist, cz2 = z + Math.cos(a) * dist, m = at(cx, floor, cz2, a + Math.PI + (list === chairs ? 0 : 0)); list.push(m); (seats[name] || (seats[name] = [])).push({ x: cx, z: cz2, ry: a + Math.PI, y: floor }); circles[floor ? 1 : 0].push([cx, cz2, 0.1]); };
  TABLES.forEach(([x, z], i) => { rounds.push(at(x, 0, z, i)); circles[0].push([x, z, 0.42]); const n = i % 3 === 1 ? 3 : 2, a0 = i * 1.1; for (let k = 0; k < n; k++) seat('t' + i, x, z, a0 + k * Math.PI * 2 / n, 0.66); });
  for (const z of BOOTHS) { woods.push(at(13.5, 0, z, z, 0.742)); circles[0].push([13.5, z, 0.5]); if (z) for (const s of [-0.5, 0.5]) seat('b' + z, 13.5, z, -Math.PI / 2 + s, 0.86); }
  for (const z of [-8, -4.6, -1.2, 2.2]) { woods.push(at(-10.95, MZ, z, z, 0.742)); circles[1].push([-10.95, z, 0.5]); seat('m' + z, -10.95, z, 0, 0.84, MZ); seat('m' + z, -10.95, z, Math.PI, 0.84, MZ); }
  const ct = P.communal(M, 4.2); for (const x of [-2.3, 2.3]) { S.merge(ct, at(x, 0, 0)); block(x - 0.55, x + 0.55, -2.15, 2.15); for (const z of [-1.35, -0.45, 0.45, 1.35]) for (const s of [-1, 1]) seat('c' + x, x, z, s * Math.PI / 2, 0.74, 0); for (const s of [-1, 1]) seat('ce', x, s * 2.05, s > 0 ? 0 : Math.PI, 0.62, 0); }
  scene.add(P.chair(M).instances(chairs), P.roundTable(M).instances(rounds), P.fromModel(glb, 'round_wooden_table_01').instances(woods), (b => { [...b.parts.keys()].forEach(m => m.color.setRGB(2.6, 2.1, 1.5)); return b.instances(carved); })(P.fromModel(glb, 'gallinera_chair')));
  // window seats: green velvet benches, with cushions
  add(M.white, box(0.58, 0.36, 21.6), W - 0.36, 0.18, 0); for (let i = 0; i < 12; i++) { add(M.velvet, soft(0.6, 0.14, 1.76, 0.05), W - 0.37, 0.43, -9.9 + i * 1.8); add(M.velvet, soft(0.1, 0.24, 1.76, 0.045), W - 0.1, 0.6, -9.9 + i * 1.8, 0, 0, 0.12); }
  for (const [z, m, r] of [[-9.6, M.clothRed, 0.3], [-5.4, M.cloth, -0.2], [-1.4, M.clothRed, 0.2], [2.6, M.cloth, 0.35], [6.6, M.clothRed, -0.25], [10.2, M.cloth, 0.1]]) add(m, soft(0.14, 0.36, 0.36, 0.065, 5), W - 0.24, 0.68, z, 0, r, 0.3);
  block(W - 0.72, W, -D, D);
  // things on the tables
  const top1 = 0.747, tea = P.fromModel(glb, 'tea_set_01', ['cup_small_01']), saucer = P.fromModel(glb, 'tea_set_01', ['saucer_circular_04']);
  const centred = (b, y = 0) => { const bb = new THREE.Box3(); for (const [, g] of b.geometries()) { g.computeBoundingBox(); bb.union(g.boundingBox); } const c = bb.getCenter(new THREE.Vector3()), o = new Batch(); o.merge(b, new THREE.Matrix4().makeTranslation(-c.x, y - bb.min.y, -c.z)); return o; };
  const cupB = new Batch(); cupB.merge(centred(saucer), at(0, 0, 0)); const cup1 = new Batch(); cup1.merge(centred(tea), at(0, 0, 0)); cup1.add(M.coffee, cyl(0.036, 0.036, 0.002, 18), 0, 0.056, 0); cupB.merge(cup1, at(0, 0.008, 0));
  const sugar = P.sugar(M), vase = P.flowers(M), print = new THREE.MeshStandardMaterial({ map: newsTex(), roughness: 0.9 }), news = P.newspaper(M, print);
  const menuAt = MENUS.map(m => m.x + ',' + m.z), free = TABLES.filter(p => !menuAt.includes(p.join()));
  free.forEach(([x, z], i) => { S.merge(vase, at(x + 0.02, top1, z + 0.03, i)); if (i % 2) S.merge(sugar, at(x + 0.12, top1, z - 0.09)); if (i === 3 || i === 5) S.merge(news, at(x - 0.14, top1, z + 0.08, 0.6)); });
  BOOTHS.filter(z => z).forEach((z, i) => { S.merge(vase, at(13.55, 0.744, z, i)); if (i % 2 === 0) S.merge(sugar, at(13.62, 0.744, z + 0.14)); else S.merge(news, at(13.3, 0.744, z + 0.2, 1)); });
  const lan = P.fromModel(glb, 'Lantern_01'), lanAt = [];
  for (const x of [-2.3, 2.3]) { for (const z of [-1.5, 0.9]) S.merge(P.flowers(M, 1.3), at(x, 0.765, z)); lanAt.push(at(x, 0.763, -0.35)); S.merge(sugar, at(x + 0.1, 0.763, 0.2)); S.merge(news, at(x - 0.25, 0.763, 1.5, 1.6)); for (const z of [-1.3, 0.5]) { cupsAt.push(at(x + 0.24, 0.763, z, z)); S.merge(kc, at(x + 0.26, 0.768, z + 0.25, 1, 0.8)); } steamAt.push([x + 0.24, 0.83, 0.5]); }
  for (const z of [-8, -4.6, -1.2, 2.2]) { S.merge(vase, at(-10.95, MZ + 0.744, z)); if (z > -5) lanAt.push(at(-10.75, MZ + 0.744, z + 0.18)); } lanAt.push(at(-14.72, 1.44, 3.75), at(-14.72, 1.44, 2.25));
  S.merge(lan, at(8.9, 0, 9.9)); lanAt.push(at(-9.1, 0, 9.9)); scene.add(lan.instances(lanAt, false)); const fm = new Batch(); fm.add(M.bulb, ball(0.011, 8, 8), 0, 0.09, 0, 0, 0, 0, [1, 1.9, 1]); scene.add(fm.instances(lanAt, false));
  for (const z of EAST) for (const s of [-1, 1]) S.merge(P.fromModel(glb, 'potted_plant_04'), at(W + 0.02, 0.61, z + s * 0.95, z + s, 0.75));
  // plants by the pillars and in the corners
  const ferns = [[-9.35, -9], [-9.4, 2.2], [13.9, 10.3], [-10.6, -10.3], [2.5, 8.35], [6, -10.2]], olives = [[-9.4, -3.4], [-9.4, 7.8], [-2.5, 8.35], [10.2, -10.2], [10.6, 10.2]];
  scene.add(P.fern(M).instances(ferns.map((p, i) => at(p[0], 0, p[1], i, 1.1))), P.oliveTree(M).instances([...olives.map((p, i) => at(p[0], 0, p[1], i, 1.05)), at(-14.4, MZ, 3.4, 2, 0.95), at(-14.4, MZ, -10.4, 1, 0.95)])); for (const p of [...ferns, ...olives]) circles[0].push([...p, 0.28]); circles[1].push([-14.4, 3.4, 0.3], [-14.4, -10.4, 0.3]);

  // ---------- the entrance ----------
  const leafs = [-1, 1].map(s => { const b = new Batch(), w = 0.92; for (const x of [0.05, w - 0.05]) b.add(M.walnut, box(0.1, 2.5, 0.06), -s * x, 1.25, 0); for (const [y, h] of [[0.45, 0.9], [2.44, 0.12]]) b.add(M.walnut, box(w, h, 0.055), -s * w / 2, y, 0); b.add(M.walnut, box(0.6, 0.55, 0.075), -s * w / 2, 0.46, 0); b.add(M.walnut, box(0.03, 1.5, 0.04), -s * w / 2, 1.65, 0); b.add(M.walnut, box(w, 0.03, 0.04), -s * w / 2, 1.65, 0); b.add(M.glass, box(w - 0.18, 1.5, 0.01), -s * w / 2, 1.65, 0); b.add(M.brass, tube([[0, -0.14, 0], [0, -0.12, -0.05], [0, 0.12, -0.05], [0, 0.14, 0]], 0.01, 14), -s * (w - 0.05), 1.15, -0.03); const g = b.build(); g.position.set(s * 0.93, 0, D + 0.12); scene.add(g); return { g, s }; });
  add(M.walnut, box(0.12, 3.05, 0.5), -0.98, 1.52, D + 0.15); add(M.walnut, box(0.12, 3.05, 0.5), 0.98, 1.52, D + 0.15); add(M.walnut, box(2.1, 0.1, 0.5), 0, 3.02, D + 0.15); add(M.walnut, box(1.9, 0.07, 0.1), 0, 2.55, D + 0.12); add(M.glass, box(1.84, 0.4, 0.01), 0, 2.78, D + 0.12);
  const bell = new Batch(); bell.add(M.brass, lathe([[0.075, 0], [0.06, 0.02], [0.045, 0.08], [0.02, 0.11], [0, 0.115]], 24)); bell.add(M.brass, ball(0.014, 10, 8), 0, 0, 0); bell.add(M.brass, tube([[0, 0.11, 0], [0, 0.2, 0.02], [0, 0.22, 0.12]], 0.007, 10)); const bg = bell.build(false); bg.position.set(0.45, 2.68, D - 0.1); scene.add(bg);
  let ringing = 0, opening = 0; const ringBell = () => { ringing = 1; sound.play('bell', 0.45, 2.6, D); };
  animated.push((t, dt) => { ringing = Math.max(0, ringing - dt * 0.45); bg.rotation.z = Math.sin(t * 17) * 0.5 * ringing * ringing; opening = Math.max(0, opening - dt * 0.5); for (const { g, s } of leafs) g.rotation.y = -s * smooth(0, 1, Math.min(1, opening)) * 0.9; });
  const goOut = () => { opening = 1.6; ringBell(); ctx.goTo('hill'); }; usable(hitbox(1.9, 2.6, 0.2, 0, 1.3, D + 0.1), 'click to go back out', goOut, 4);
  const matTex = drawTex(512, 256, (g, w, h) => { g.fillStyle = '#6d5030'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '180,140,90' : '40,25,12'},.35)`; g.fillRect(rnd(0, w), rnd(0, h), 2, 5); } g.strokeStyle = '#2b1c10'; g.lineWidth = 10; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = '#2b1c10'; g.textAlign = 'center'; g.font = `italic 92px ${SERIF}`; g.fillText('bonjour', w / 2, 158); });
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.025, 0.8), new THREE.MeshStandardMaterial({ map: matTex, roughness: 1 })); mat.position.set(0, 0.015, 10.35); mat.rotation.y = Math.PI; mat.receiveShadow = true; scene.add(mat);
  for (const s of [-1, 1]) { add(M.walnut, box(0.06, 1.1, 1.9), s * 2.7, 0.55, 10.05); add(M.brass, box(0.08, 0.03, 1.9), s * 2.7, 1.115, 10.05); add(M.walnut, box(0.1, 1.25, 0.1), s * 2.7, 0.62, 9.08); add(M.brass, ball(0.05, 16, 12), s * 2.7, 1.3, 9.08); block(s * 2.7 - 0.05, s * 2.7 + 0.05, 9.05, D); }
  // coat stand with two coats and an umbrella
  const cx = 2.1, czz = 10.2; add(M.bent, cyl(0.022, 0.03, 1.85, 14), cx, 0.95, czz); add(M.brass, ball(0.035, 14, 10), cx, 1.9, czz); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, c = Math.cos(a), s = Math.sin(a); add(M.bent, tube([[cx, 0.2, czz], [cx + c * 0.15, 0.12, czz + s * 0.15], [cx + c * 0.27, 0.0, czz + s * 0.27]], 0.016, 10)); add(M.bent, tube([[cx, 1.65, czz], [cx + c * 0.13, 1.63, czz + s * 0.13], [cx + c * 0.2, 1.76, czz + s * 0.2]], 0.013, 10)); }
  circles[0].push([cx, czz, 0.25]);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [m, a] of [[M.cloth, 0.4], [M.clothRed, 0.4 + Math.PI]]) add(m, P.blobMesh([{ a: V(0, 1.6, 0), b: V(0, 0.75, 0), ra: 0.07, rb: 0.17, flat: 1.7 }, { a: V(-0.1, 1.52, 0), b: V(-0.19, 0.95, 0.02), ra: 0.06, rb: 0.045 }, { a: V(0.1, 1.52, 0), b: V(0.19, 0.95, 0.02), ra: 0.06, rb: 0.045 }, { a: V(-0.07, 1.6, 0.03), b: V(0.07, 1.6, 0.03), ra: 0.05, rb: 0.05 }], 0.025, 0.03), cx + Math.cos(a) * 0.2, 0.06, czz + Math.sin(a) * 0.2, 0, Math.PI / 2 - a);
  add(M.black, lathe([[0, 0], [0.012, 0.05], [0.04, 0.4], [0.03, 0.62], [0.008, 0.66], [0.008, 0.8], [0, 0.8]], 12), cx - 0.24, 0.03, czz - 0.2, 0, 0, -0.12); add(M.bent, new THREE.TorusGeometry(0.035, 0.009, 8, 16, Math.PI), cx - 0.11, 0.83, czz - 0.2);
  // the little chalkboard easel
  const es = drawTex(512, 700, (g, w, h) => { slate(g, w, h); g.fillStyle = '#f4ead6'; g.textAlign = 'center'; fit(g, content.cafe?.easel || '', w / 2, h * 0.42, w - 90, 74, HAND, 1.25); g.strokeStyle = 'rgba(244,234,214,.7)'; g.lineWidth = 4; g.strokeRect(34, 34, w - 68, h - 68); g.font = `34px ${HAND}`; g.fillStyle = '#e8b06a'; g.fillText('open till golden hour', w / 2, h - 90); });
  const ea = new THREE.Group(), eb = new Batch(); eb.add(M.oak, box(0.62, 0.05, 0.04), 0, 0.27, 0.01); eb.add(M.oak, box(0.62, 0.05, 0.04), 0, 1.08, 0.01); for (const s of [-1, 1]) { eb.add(M.oak, box(0.05, 1.15, 0.04), s * 0.29, 0.56, 0.01); eb.add(M.oak, box(0.04, 1.12, 0.03), s * 0.27, 0.54, -0.25, 0.44); } const ef = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.78), new THREE.MeshStandardMaterial({ map: es, roughness: 0.95, emissive: '#ffffff', emissiveMap: es, emissiveIntensity: 0.2 })); ef.position.set(0, 0.67, 0.025); ea.add(eb.build(), ef); ea.position.set(-1.55, 0, 7.75); ea.rotation.set(-0.1, 0.35, 0); scene.add(ea); circles[0].push([-1.55, 7.7, 0.25]);

  // ---------- the reading nook ----------
  const F = new Batch(); // the fireplace faces +x; built facing +z
  F.add(M.brick, wuv(new THREE.BoxGeometry(0.55, 1.35, 0.5)), -0.85, 0.675, 0.25); F.add(M.brick, wuv(new THREE.BoxGeometry(0.55, 1.35, 0.5)), 0.85, 0.675, 0.25); F.add(M.brick, wuv(new THREE.BoxGeometry(2.25, 0.4, 0.5)), 0, 1.15, 0.25); F.add(M.brick, wuv(new THREE.BoxGeometry(1.7, 2, 0.28)), 0, 2.4, 0.14); F.add(M.black, box(1.2, 1, 0.02), 0, 0.5, 0.02); F.add(M.walnut, soft(2.5, 0.09, 0.62, 0.02), 0, 1.395, 0.29); F.add(M.marble, box(2.5, 0.06, 0.95), 0, 0.03, 0.47);
  for (const [x, z, r] of [[-0.12, 0.3, 0.2], [0.14, 0.26, -0.3], [0, 0.2, 0.05]]) F.add(M.bark, cyl(0.06, 0.065, 0.62, 12), x * 0.4, 0.16 + (0.3 - z) * 0.9, z, 0, r, Math.PI / 2); for (const x of [-0.3, 0.3]) { F.add(I, box(0.02, 0.05, 0.36), x, 0.09, 0.27); F.add(M.brass, cyl(0.014, 0.018, 0.32, 10), x, 0.2, 0.46); F.add(M.brass, ball(0.028, 12, 8), x, 0.38, 0.46); }
  S.merge(F, at(-W, 0, 3, Math.PI / 2)); block(-W, -14.0, 1.7, 4.3);
  const fireU = { uTime: { value: 0 } }; for (const [z, s, o] of [[0.24, 1, 0], [0.33, 0.8, 3.3]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * s, 0.82 * s), new THREE.ShaderMaterial({ uniforms: { ...fireU, uOff: { value: o } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: FIRE })); m.position.set(-W + z + 0.06, 0.14 + 0.41 * s, 3); m.rotation.y = Math.PI / 2; m.renderOrder = 6; scene.add(m); }
  animated.push(t => { fireU.uTime.value = t; fireLight.intensity = 15 + Math.sin(t * 9) * 1.6 + Math.sin(t * 23.7) * 1.4 + Math.sin(t * 5.3) * 1.6; });
  const arm = P.armchair(M), arms = [[-12.55, 1.75, Math.PI * -0.3], [-12.55, 4.25, Math.PI * -0.7]]; for (const [x, z, r] of arms) { S.merge(arm, at(x, 0, z, r, 1.02)); circles[0].push([x, z, 0.46]); }
  scene.add(P.fromModel(glb, 'gallinera_table', null, '#dca070').instances([at(-13.05, 0, 3, Math.PI / 2, 0.86)])); circles[0].push([-13.05, 3, 0.32]);
  const pot = centred(P.fromModel(glb, 'tea_set_01', ['teapot'])); S.merge(pot, at(-13.1, 0.424, 3.12, 0.6)); cupsAt.push(at(-12.95, 0.424, 2.93)); steamAt.push([-12.95, 0.5, 2.93]);
  const single = centred(P.fromModel(glb, 'book_encyclopedia_set_01', ['book14'])), flat = new Batch(); for (let i = 0; i < 4; i++) flat.merge(single, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, i * 0.4 - 0.4, Math.PI / 2, 'YXZ')).setPosition(0.1, 0.02 + i * 0.037, 0)); S.merge(flat, at(-13.12, 0.424, 2.72, 0.5));
  const shelfB = P.fromModel(glb, 'wooden_display_shelves_01', null, '#7a4c34'); S.merge(shelfB, new THREE.Matrix4().compose(V(-W + 0.35, 0, 0.35), new THREE.Quaternion(), V(1.65, 2.1, 2.1))); S.merge(shelfB, new THREE.Matrix4().compose(V(-W + 0.35, 0, -1.92), new THREE.Quaternion(), V(1.65, 2.1, 2.1))); block(-W, -14.35, -3.1, 1.5);
  add(M.walnut, box(0.02, 3.2, 4.4), -W + 0.07, 1.62, -0.78); const rowB = centred(P.fromModel(glb, 'book_encyclopedia_set_01', null, null, 'paper')); rowB.add(M.paper, box(0.53, 0.225, 0.135), 0, 0.118, -0.008);   // simple pages: there are 18 rows
  const bk = []; for (const z0 of [0.35, -1.92]) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) bk.push(at(-W + 0.42, 0.9 + r * 0.795, z0 + (c - 1) * 0.74, Math.PI / 2, 1.18 + (r + c) % 2 * 0.06)); scene.add(rowB.instances(bk, false));
  add(M.brass, lathe([[0, 0], [0.16, 0], [0.15, 0.02], [0.02, 0.05], [0.012, 0.1], [0.012, 1.5], [0, 1.5]], 24), -14.4, 0, 4.95); add(M.globe, cyl(0.13, 0.23, 0.28, 28, true), -14.4, 1.6, 4.95); add(M.bulb, ball(0.04, 12, 8), -14.4, 1.58, 4.95); circles[0].push([-14.4, 4.95, 0.18]); lamp(-14.1, 1.7, 4.95, 3.5, 5);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.7).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 })); rug.position.set(-12.4, 0.008, 3); rug.rotation.y = Math.PI / 2; rug.receiveShadow = true; scene.add(rug);
  // record player: click to pause or play the café song
  const rx = -14.45, rz = 5.95; add(M.walnut, box(0.6, 0.04, 0.5), rx, 0.62, rz); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(M.walnut, cyl(0.02, 0.014, 0.6, 10), rx + a * 0.25, 0.3, rz + b * 0.2); add(M.walnut, soft(0.48, 0.13, 0.4, 0.015), rx, 0.705, rz); add(M.brass, tube([[rx - 0.15, 0.77, rz + 0.15], [rx - 0.15, 0.83, rz + 0.15], [rx - 0.05, 0.825, rz + 0.1], [rx + 0.04, 0.8, rz + 0.06]], 0.006, 16)); circles[0].push([rx, rz, 0.35]);
  const lpT = drawTex(256, 256, (g, w) => { g.fillStyle = '#0f0d0c'; g.fillRect(0, 0, w, w); for (let r = 50; r < 126; r += 3) { g.strokeStyle = `rgba(255,255,255,${0.05 + (r % 9) * 0.01})`; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } g.fillStyle = '#b5482f'; g.beginPath(); g.arc(128, 128, 42, 0, 7); g.fill(); g.fillStyle = '#f7e6c6'; g.font = `italic 18px ${SERIF}`; g.textAlign = 'center'; g.fillText('for you', 128, 118); g.beginPath(); g.arc(128, 128, 4, 0, 7); g.fill(); });
  const lp = new THREE.Mesh(new THREE.CircleGeometry(0.155, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: lpT, roughness: 0.25 })); lp.position.set(rx, 0.785, rz); scene.add(lp); let playing = true, spin = 1; usable(hitbox(0.6, 0.4, 0.5, rx, 0.8, rz), () => playing ? 'click to pause the music' : 'click to play the music', () => { playing = ctx.toggleMusic(); }); animated.push((t, dt) => { spin += ((playing ? 1 : 0) - spin) * Math.min(1, dt * 2); lp.rotation.y -= dt * 3.4 * spin; });
  // under the north end of the mezzanine: a sideboard and the tall carved chair
  add(M.walnut, box(0.5, 0.9, 2.6), -W + 0.3, 0.45, -7); add(M.marble, box(0.56, 0.035, 2.7), -W + 0.31, 0.915, -7); for (let i = 0; i < 4; i++) { add(M.walnut, box(0.03, 0.7, 0.58), -W + 0.56, 0.47, -7.95 + i * 0.64); add(M.brass, ball(0.018, 10, 8), -W + 0.59, 0.55, -7.75 + i * 0.64); } block(-W, -W + 0.6, -8.4, -5.6); S.merge(P.flowers(M, 2), at(-W + 0.32, 0.93, -7)); for (let i = 0; i < 6; i++) S.merge(c2, at(-W + 0.3, 0.93, -7.9 + i * 0.12)); for (const z of [-6.3, -6, -5.85]) S.merge(jar, at(-W + 0.28, 0.93, z, 0, 1.2));
  S.merge(P.fromModel(glb, 'WoodenChair_01'), at(-14.3, MZ, 1.35, Math.PI / 2, 0.92)); circles[1].push([-14.3, 1.35, 0.35]);
  await pause(0.75, 'waking up the cat…');

  // a cat asleep on the window seat
  const cat = new THREE.Group(), fur = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }), Pm = (a, b, ra, rb, flat) => ({ a: V(...a), b: V(...b), ra, rb, flat });
  // curled up: the back is an arc, the chin rests on the tail
  const arc = (a, r, y = 0.075) => [Math.cos(a) * r, y, Math.sin(a) * r], cb2 = new THREE.Group(), blobPart = (list, c, k = 0.022) => { const m = new THREE.Mesh(P.blobMesh(list, 0.008, k), fur(c)); m.castShadow = true; cb2.add(m); };
  blobPart([Pm(arc(-0.2, 0.1), arc(-1.1, 0.1, 0.08), 0.078, 0.085), Pm(arc(-1.1, 0.1, 0.08), arc(-2.1, 0.11, 0.082), 0.085, 0.08), Pm(arc(-2.1, 0.11, 0.08), arc(-2.9, 0.12, 0.08), 0.078, 0.06), Pm(arc(-0.2, 0.1, 0.06), arc(0.5, 0.1, 0.05), 0.078, 0.055), Pm([-0.03, 0.045, 0.01], [0.03, 0.045, 0.02], 0.08, 0.08)], '#c4803f');
  blobPart([Pm([-0.105, 0.085, 0.085], [-0.075, 0.08, 0.1], 0.056, 0.05), Pm([-0.055, 0.066, 0.135], [-0.045, 0.062, 0.142], 0.026, 0.022), Pm([-0.145, 0.125, 0.085], [-0.158, 0.165, 0.083], 0.022, 0.004), Pm([-0.09, 0.128, 0.06], [-0.088, 0.168, 0.048], 0.022, 0.004)], '#cf9050', 0.014);
  blobPart([0.35, 0.8, 1.25, 1.65].map((q, i, l) => Pm(arc(q, 0.155, 0.032), arc(l[i + 1] || 1.95, 0.155, 0.03), 0.028 - i * 0.002, 0.026 - i * 0.002)), '#a9652c');
  blobPart([Pm([-0.042, 0.03, 0.13], [0.0, 0.025, 0.12], 0.021, 0.02)], '#f1e2cc');
  for (const q of [-0.75, -1.2, -1.65, -2.1]) blobPart([Pm([Math.cos(q) * 0.135, 0.148, Math.sin(q) * 0.135], [Math.cos(q) * 0.178, 0.09, Math.sin(q) * 0.178], 0.0095, 0.007)], '#8a4d20', 0.004);
  cat.add(cb2); cat.position.set(W - 0.42, 0.5, 5.5); cat.rotation.y = -Math.PI / 2; cat.scale.setScalar(1.3); scene.add(cat);
  animated.push(t => { const k = Math.sin(t * 1.5); cb2.scale.set(1 + k * 0.008, 1 + k * 0.035, 1 + k * 0.012); });
  usable(hitbox(0.6, 0.4, 0.6, W - 0.42, 0.65, 5.5), 'shh, she’s sleeping', () => { sound.play('purr', W - 0.4, 0.6, 5.5); ctx.flash('purrrr…'); }, 3);

  // ---------- photos and notes ----------
  const spots = { menu: [], wall: [], fireplace: [] }, room = { menu: 5, wall: 5, fireplace: 1 }, rest = [];
  for (const p of list) (p.where in room && spots[p.where].length < room[p.where] ? spots[p.where] : rest).push(p);
  for (const p of rest) { const k = Object.keys(room).find(s => spots[s].length < room[s]); if (k) spots[k].push(p); else console.warn('café: no room left for', p.photo); }
  if (!list.length) for (const k in room) while (spots[k].length < room[k]) spots[k].push({ sample: true, note: 'your note goes here' });
  const open = p => () => ctx.showPhoto(p.photo || '', ''), image = p => p.photo ? new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.warn(`café: couldn't load "${p.photo}", check the name in content.js`); r(null); }; i.src = p.photo; }) : Promise.resolve(null);
  const menuGeo = new THREE.PlaneGeometry(0.4, 0.56);
  spots.menu.forEach((p, i) => { const s = MENUS[i], g = new THREE.Group(), y = s.top || top1, ry = s.ry ?? Math.atan2(-s.x, 1.2); g.position.set(s.x, y, s.z); g.rotation.y = ry; scene.add(g);
    const cover = new Batch(); for (const k of [-1, 1]) { const m = new THREE.Matrix4().makeRotationY(-k * 0.42); cover.addM(M.leather, soft(0.43, 0.6, 0.014, 0.006).translate(k * 0.215, 0.3, -0.008), m); for (const cy of [0.03, 0.57]) cover.addM(M.brass, box(0.05, 0.045, 0.018).translate(k * 0.41, cy, -0.008), m); } cover.add(M.leather, cyl(0.014, 0.014, 0.6, 12), 0, 0.3, -0.008); g.add(cover.build());
    const pages = [-1, 1].map(k => { const h = new THREE.Group(); h.rotation.y = -k * 0.42; const m = new THREE.Mesh(menuGeo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.85 })); m.position.set(k * 0.212, 0.3, 0.002); h.add(m); g.add(h); return m; });
    image(p).then(im => { [0, 1].forEach(k => { const t = drawTex(720, 1008, (c, w, h) => k ? menuRight(c, w, h, p, i) : menuLeft(c, w, h, p, im)); Object.assign(pages[k].material, { map: t, emissive: new THREE.Color('#ffffff'), emissiveMap: t, emissiveIntensity: 0.28 }); pages[k].material.needsUpdate = true; }); });
    notes.add(p.note, new THREE.Vector3(s.x, y + 0.34, s.z), 0.42, { above: true }); if (p.photo) usable(hitbox(0.85, 0.62, 0.22, s.x, y + 0.31, s.z, ry), 'click to see the photo bigger', open(p), 3.6); });
  if (spots.menu.length) { const r = drawTex(512, 220, (g, w, h) => { g.fillStyle = '#fbf2de'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b98a3a'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#4b2f1a'; g.textAlign = 'center'; g.font = `italic 60px ${SERIF}`; g.fillText('reserved for you', w / 2, h / 2 + 18); }); const c = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.086), new THREE.MeshStandardMaterial({ map: r, side: 2, roughness: 0.8 })); c.position.set(13.17, 0.744 + 0.043, 0.3); c.rotation.set(-0.2, -Math.PI / 2 + 0.25, 0, 'YXZ'); scene.add(c); }
  const goldM = new THREE.MeshStandardMaterial({ color: '#c79a4a', metalness: 0.85, roughness: 0.38 }), frameMats = { gold: goldM, black: M.black, walnut: M.walnut };
  const hang = async (p, x, y, z, max, c, wide) => { const im = await image(p), a = im ? clamp(im.width / im.height, 0.5, 2) : 0.8, h = a > 1 ? max / a : max, w = h * a, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.PI / 2;
    const b = new Batch(), m = frameMats[c], f = wide, o = 0.05; for (const s of [-1, 1]) { b.add(m, soft(w + 2 * (o + f), f, 0.05, 0.012), 0, s * (h / 2 + o + f / 2), 0.03); b.add(m, soft(f, h + 2 * o, 0.05, 0.012), s * (w / 2 + o + f / 2), 0, 0.03); b.add(m, box(w + 2 * o, 0.012, 0.02), 0, s * (h / 2 + o - 0.004), 0.05); } b.add(M.paper, box(w + 2 * o, h + 2 * o, 0.02), 0, 0, 0.015); g.add(b.build(false));
    const t = im ? imageTex(im) : drawTex(400, 500, sample), ph = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: '#b5aca0' })); ph.position.z = 0.028; g.add(ph);
    scene.add(g); notes.add(p.note, new THREE.Vector3(x + 0.08, y, z), w / 2 + wide + 0.06, { floor: y > MZ ? MZ : 0 }); if (p.photo) usable(hitbox(0.12, h + 0.2, w + 0.2, x + 0.05, y, z), 'click to see the photo bigger', open(p), 4.5); };
  spots.wall.forEach((p, i) => hang(p, -W + 0.01, FRAMES[i].y, FRAMES[i].z, FRAMES[i].s, FRAMES[i].c, i % 2 ? 0.05 : 0.08)); if (spots.fireplace[0]) hang(spots.fireplace[0], -W + 0.29, 2.35, 3, 1.35, 'gold', 0.09);
  animated.push((t, dt) => notes.update(t, dt)); await pause(0.85, 'the regulars are arriving…');

  // ---------- flowers, vines and more plants ----------
  await pause(0.82, 'watering the plants…');
  const G = new Greenery(), V3 = (x, y, z) => new THREE.Vector3(x, y, z), CREAM = ['#fff6e6', '#fdeccb', '#fffaf0', '#f9e3c4'], BLUSH = ['#f7c9c0', '#f3b0ad', '#fbdcd0', '#ee9f9f'], ROSE = ['#d9566f', '#c23a5b', '#e27a8c', '#b02a4c'], some = l => l[Math.floor(rnd(0, l.length - 0.01))];
  const tone = x => { const k = (x + 8) / 18 + rnd(-0.28, 0.28); return some(k < 0.42 ? CREAM : k < 0.7 ? BLUSH : ROSE); }, fanAt = (x, z) => Math.min(Math.hypot(x + 3, z - 1.5), Math.hypot(x - 7, z - 1.5)) < 1.45;
  // two blossom trees by the long tables, whose branches run out over the ceiling
  const TREES = [[-2.5, 4.15], [2.5, 4.35]], puff = (x, y, z, r, n) => { for (let i = 0; i < n; i++) { const d = V3(rnd(-1, 1), rnd(-1, 0.6), rnd(-1, 1)), q = V3(x, y, z).addScaledVector(d, r); if (q.y > H - 0.25 || fanAt(q.x, q.z)) continue; G.flower(q, d.clone().add(V3(0, -0.5, 0)), rnd(0.16, 0.28), tone(q.x)); if (i % 2) G.leaf(q.clone().addScaledVector(d, -0.12), d.clone().add(V3(0, -0.3, 0)), rnd(0.13, 0.22)); } };
  for (const [x, z] of TREES) { add(M.terracotta, lathe([[0, 0], [0.36, 0], [0.46, 0.46], [0.5, 0.47], [0.5, 0.56], [0.43, 0.56], [0.42, 0.5], [0, 0.5]], 32), x, 0, z); add(M.soil, cyl(0.42, 0.42, 0.02, 24), x, 0.5, z); circles[0].push([x, z, 0.5]);
    for (let k = 0; k < 3; k++) add(M.bark, tube([[x + Math.cos(k * 2.1) * 0.1, 0.45, z + Math.sin(k * 2.1) * 0.1], [x + Math.cos(k * 2.1 + 1.2) * 0.11, 1.6, z + Math.sin(k * 2.1 + 1.2) * 0.11], [x + Math.cos(k * 2.1 + 2.6) * 0.08, 2.9, z + Math.sin(k * 2.1 + 2.6) * 0.08], [x, 4.1, z]], 0.075, 26, 8));
    for (let i = 0; i < 13; i++) { const a = i * 2.4, l = rnd(2.2, 5.6), ex = clamp(x + Math.cos(a) * l, -9, 11), ez = clamp(z + Math.sin(a) * l, -6, 9.4), pts = [[x, 3.7, z], [x + (ex - x) * 0.25, 5.0, z + (ez - z) * 0.25], [x + (ex - x) * 0.6, 5.95, z + (ez - z) * 0.6], [ex, 6.2, ez]]; add(M.bark, tube(pts, 0.035, 20, 6)); for (let k = 0; k < 7; k++) { const q = 0.22 + k * 0.13; puff(x + (ex - x) * q + rnd(-0.4, 0.4), 4.8 + q * 1.5, z + (ez - z) * q + rnd(-0.4, 0.4), rnd(0.45, 0.75), 22); } } }
  for (let i = 0; i < 260; i++) { const x = rnd(-9.3, 11), z = rnd(-6.4, 9.3), d = Math.sin(x * 0.7 + 1) * Math.cos(z * 0.6) + rnd(-0.7, 0.7); if (d > -0.35) puff(x, 6.15 - Math.max(0, d) * 0.25, z, rnd(0.45, 0.85), 20); if (rnd() < 0.3 && !fanAt(x, z)) G.hang(V3(x, 6, z), rnd(0.7, 2.1), M.bark, { bloom: 0.28, colors: x < 1 ? CREAM : x < 6 ? BLUSH : ROSE }); }
  // ivy climbing the walls between the windows
  const east = { o: V3(W - 0.07, 0, -D), u: V3(0, 0, 1), v: V3(0, 1, 0), n: V3(-1, 0, 0) }, clear = (list, lim) => (x, y) => y > 0.7 && y < 6.6 && x > 0.1 && x < lim - 0.1 && !list.some(c => Math.abs(x - c) < 1.3 && y < 5.25), okE = clear(EAST.map(z => z + D), 22);
  for (const z of [-10, -5, 0, 5, 10]) for (let k = 0; k < 8; k++) G.climb(east, z + D + rnd(-0.8, 0.8), 0.8 + rnd(0, 1.4), rnd(3.5, 7), Math.PI / 2 + rnd(-0.25, 0.25), okE, M.bark, { bloom: 0.09, colors: CREAM, thick: 1.6 }); for (let k = 0; k < 5; k++) G.climb(east, 1 + k * 4.4, 5.6, 4.5, rnd(-0.2, 0.2), okE, M.bark, { bloom: 0.12, colors: BLUSH, thick: 1.3 });
  const south = { o: V3(W, 0, D - 0.07), u: V3(-1, 0, 0), v: V3(0, 1, 0), n: V3(0, 0, -1) }, okS = clear([10.5, 15, 19.5], 24.8); for (const x of [2, 4.6, 6.8, 7.8, 12.6, 12.9, 17.2, 17.6, 22, 23.4]) for (let k = 0; k < 4; k++) G.climb(south, x + rnd(-0.4, 0.4), 0.8 + rnd(0, 1), rnd(3.5, 6.5), Math.PI / 2 + rnd(-0.3, 0.3), okS, M.bark, { bloom: 0.08, colors: CREAM, thick: 1.6 });
  const north = { o: V3(-W, 0, -D + 0.07), u: V3(1, 0, 0), v: V3(0, 1, 0), n: V3(0, 0, 1) }, okN = (x, y) => y > 0.7 && y < 6.7 && (x > 21.6 ? x < 29.9 : x > 5.2 && x < 8.3); for (const x of [5.8, 6.8, 7.8, 22, 23.2, 24.6, 26, 27.4, 28.8]) for (let k = 0; k < 5; k++) G.climb(north, x + rnd(-0.4, 0.4), 0.8 + rnd(0, 2), rnd(4, 7), Math.PI / 2 + rnd(-0.35, 0.35), okN, M.bark, { bloom: 0.1, colors: x > 20 ? BLUSH : CREAM });
  // greenery spilling over the mezzanine edge, and winding up the pillars
  for (let z = -10.8; z < 7; z += 0.17) { const l = 0.35 + 0.75 * Math.abs(Math.sin(z * 0.9)) + rnd(0, 0.45); G.hang(V3(MX + 0.14, MZ + 0.05, z), l, M.bark, { bloom: 0.1, colors: CREAM }); }
  for (const z of [-9, -3.4, 2.2, 7.8]) for (const o of [0, 3.1]) for (let y = 0.2; y < 3.2; y += 0.045) { const a = y * 3.3 + o, d = V3(Math.cos(a), 0, Math.sin(a)); G.leaf(V3(MX + 0.02, y, z).addScaledVector(d, 0.1 + rnd(0, 0.07)), d.clone().add(V3(0, rnd(-0.6, 0.1), 0)), rnd(0.08, 0.14)); if (rnd() < 0.05) G.flower(V3(MX + 0.02, y, z).addScaledVector(d, 0.17), d, 0.13, some(CREAM)); }
  // hanging baskets in the window light, and trailing plants on the shelves and mantelpiece
  for (const z of [-10, -5, 0, 5, 9.7]) { add(M.terracotta, lathe([[0, 0], [0.12, 0], [0.2, 0.2], [0.21, 0.24], [0.17, 0.24], [0, 0.2]], 24), 12.4, 3.75, z); for (let k = 0; k < 3; k++) add(M.black, tube([[12.4 + Math.cos(k * 2.1) * 0.2, 3.97, z + Math.sin(k * 2.1) * 0.2], [12.4, 4.6, z], [12.4, 6.9, z]], 0.005, 8, 4)); for (let k = 0; k < 13; k++) { const a = k * 0.48; G.hang(V3(12.4 + Math.cos(a) * 0.2, 4.02, z + Math.sin(a) * 0.2), rnd(0.4, 1.2), M.bark, { bloom: 0.12, colors: BLUSH }); } puff(12.4, 4.08, z, 0.2, 14); }
  for (const x of [-4.6, -1.5, 1.6, 4.6]) for (let k = 0; k < 4; k++) G.hang(V3(x + rnd(-0.2, 0.2), 2.66, -D + 0.36), rnd(0.5, 1.2), M.bark, { bloom: 0.03 }); for (let z = 1.9; z < 4.2; z += 0.14) if (Math.abs(z - 3) > 0.5) G.hang(V3(-W + 0.6, 1.46, z), rnd(0.12, 0.4), M.bark, { bloom: 0.15 });
  // pots everywhere, and two little orange trees
  const pots = [[12.2, -10.1], [14.2, -10.2], [8.6, 10.2], [12.4, 10.2], [-3.6, 10.2], [3.6, 10.2], [-7, 10.3], [-9.3, 5], [-9.3, -6.2], [11.6, -9.6], [-10.7, -3.2]], orange = [[7.2, 10.1], [-5.9, -9.9]], upstairs = [[-14.4, 4.7], [-14.5, -8.9], [-10.7, 4], [-14.4, 6.6]];
  scene.add(P.fern(M).instances([...pots.map((p, i) => at(p[0], 0, p[1], i * 1.7, 1.15 + (i % 3) * 0.2)), ...upstairs.map((p, i) => at(p[0], MZ, p[1], i * 2, 0.8))])); for (const p of pots) circles[0].push([...p, 0.25]); for (const p of upstairs) circles[1].push([...p, 0.25]);
  const ot = P.oliveTree(M), fruit = paint('#f08a24', { roughness: 0.45 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = rnd(0.25, 0.62); ot.add(fruit, ball(0.043, 10, 8), Math.cos(a) * q, rnd(1.45, 2.25), Math.sin(a) * q); } scene.add(ot.instances(orange.map((p, i) => at(p[0], 0, p[1], i, 1.15)))); for (const p of orange) circles[0].push([...p, 0.3]);
  G.build(scene);

  // ---------- people ----------
  const people = [], person = (kind, look, x, z, ry, act, y = 0) => { const p = new Person(scene, kind, look, { body: [0.34, 0.24, 0.16], rim: [1.7, 1.15, 0.6], solid: 0.3 }); p.group.position.set(x, y, z); p.group.rotation.y = ry; p.act = act; people.push(p); return p; };
  const mini = () => cup1.build(false), openBook = () => { const g = new THREE.Group(), b = new Batch(); for (const k of [-1, 1]) { b.add(M.clothRed, box(0.15, 0.01, 0.21), k * 0.075, 0, 0, 0, 0, k * 0.12); b.add(M.paper, box(0.14, 0.012, 0.2), k * 0.073, 0.011, 0, 0, 0, k * 0.12); } g.add(b.build(false)); const page = new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.195).rotateX(-Math.PI / 2).translate(-0.068, 0.022, 0), new THREE.MeshStandardMaterial({ color: '#f5ead2', side: 2, roughness: 0.9 })); g.add(page); return { g, page }; };
  // [seat group, which chair, look, what they do]
  const SIT = [['t0', 0, 'long', 'drink'], ['t0', 1, 'broad', 'talk'], ['t3', 0, 'bun', 'read'], ['t9', 0, 'broad', 'drink'], ['t9', 1, 'bun', 'drink'], ['t8', 0, 'long', 'chin'], ['b-4', 0, 'long', 'drink'], ['b-4', 1, 'broad', 'talk'], ['c2.3', 4, 'bun', 'drink'], ['b4', 1, 'long', 'drink'], ['t11', 0, 'broad', 'drink']];
  for (const [g, n, look, act] of SIT) { const s = seats[g][n], p = person('sit', look, s.x, s.z, s.ry, acts[act], s.y), m = at(s.x, 0, s.z, s.ry), v = V(-0.17, 0.746, 0.44).applyMatrix4(m);
    if (act === 'drink') { p.hold(mini()); p.holdAt = V(0, -0.045, 0); const w = V(-0.17, 0.746, 0.47).applyMatrix4(m); S.merge(centred(saucer), at(w.x, 0.747, w.z)); } else if (act === 'read') { const b = openBook(); b.g.position.set(0, 0.775, 0.44); b.g.rotation.x = 0.12; p.group.add(b.g); p.page = b.page; } else { cupsAt.push(at(v.x, act === 'chin' && g[0] === 'c' ? 0.763 : 0.747, v.z, s.ry)); steamAt.push([v.x, 0.82, v.z]); } }
  { const [x, z, r] = arms[1], b = openBook(), p = person('sit', 'long', x, z, r, acts.read); p.group.position.y = -0.03; p.armchair = true; p.slow = 15; b.g.position.set(0, 0.88, 0.42); b.g.rotation.x = 0.55; p.group.add(b.g); p.page = b.page; }
  person('stand', 'long', MX - 0.42, -6.3, Math.PI / 2, acts.rail, MZ).leanMore = true; person('stand', 'broad', MX - 0.42, 0.45, Math.PI / 2, acts.rail, MZ);
  // baristas: one wipes the counter and works the machine, the other serves
  const steps = (list) => { let i = 0, left = 0; return (p, t, dt) => { const s = list[i]; p.busy = false; if (walkTo(p, s.x, front(s.x) - 1.12, dt, 0.7)) { turnTo(p, s.ry ?? 0, dt, 5); left += dt; if (s.do) { p.busy = true; s.do(p, t); } p.pose.y = 0.925 + Math.sin(t * 1.3) * 0.004; if (left > s.for) { left = 0; i = (i + 1) % list.length; } } }; };
  const wipe = (p, t) => { const o = p.pose; o.lean = 0.2; o.haR.set(-0.12 + Math.cos(t * 3.2) * 0.13, 1.15, 0.42 + Math.sin(t * 3.2) * 0.06); o.haL.set(0.2, 1.15, 0.34); }, brew = (p, t) => { const o = p.pose; o.lean = 0.1; o.nod = 0.2; o.haR.set(-0.12, 1.32 + Math.sin(t * 1.4) * 0.04, 0.42); o.haL.set(0.16, 1.3, 0.4); }, till = (p, t) => { const o = p.pose; o.lean = 0.08; o.nod = 0.15; o.haR.set(-0.08, 1.33 + Math.max(0, Math.sin(t * 5)) * 0.03, 0.4); o.haL.set(0.2, 1.14, 0.32); }, serve = p => { const o = p.pose; o.lean = 0.22; o.nod = 0.3; o.haR.set(-0.1, 1.28, 0.44); o.haL.set(0.14, 1.25, 0.42); };
  person('stand', 'broad', 0.8, front(0.8) - 1.12, 0, steps([{ x: 0.9, for: 9, do: wipe }, { x: 2.3, for: 12, do: brew }, { x: 3.7, for: 6, do: wipe }, { x: 2.3, for: 7, do: brew }])); person('stand', 'bun', -2.2, front(-2.2) - 1.12, 0, steps([{ x: -2.25, for: 11, do: till }, { x: -3.7, for: 7, do: serve }, { x: -2.25, for: 5, do: till }, { x: -4.2, for: 5, do: serve }]));
  // the queue: every minute or so the front one leaves and someone new joins
  const slot = i => [-2.25 + i * 0.1, front(-2.25) + 0.75 + i * 0.95], queue = ['long', 'broad', 'bun'].map((l, i) => { const p = person('stand', l, ...slot(i), Math.PI, null); p.state = 'wait'; p.slot = i; return p; }); let nextTurn = 38;
  const idleOr = (p, t, dt, x, z, ry) => { if (walkTo(p, x, z, dt)) { turnTo(p, ry, dt); if (p.go < 0.1) acts.idle(p, t); } };
  for (const p of queue) p.act = (q, t, dt) => {
    if (q.state === 'wait') { q.fade = Math.min(1, q.fade + dt * 0.7); idleOr(q, t, dt, ...slot(q.slot), Math.PI); }
    else if (q.state === 'leave') { const way = [[-3.85, -5.2], [-3.85, -2.6], [-6.8, -2.0]]; if (walkTo(q, ...way[q.leg], dt) && ++q.leg === way.length) q.state = 'gone'; if (q.leg === 2) q.fade = Math.max(0, q.fade - dt * 0.3); }
    else if (q.state === 'gone') { q.fade = Math.max(0, q.fade - dt * 0.6); if (!q.fade) { q.group.position.set(0.3, 0, 8.6); q.group.rotation.y = Math.PI; q.state = 'join'; q.leg = 0; } }
    else { q.fade = Math.min(1, q.fade + dt * 0.5); const way = [[0.2, 3], [-0.2, -3.2]]; if (walkTo(q, ...way[q.leg], dt) && ++q.leg === way.length) { q.state = 'wait'; q.slot = 2; } } };
  animated.push(t => { if (t < nextTurn && nextTurn - t < 90) return; nextTurn = t + rnd(45, 70); if (queue.some(p => p.state !== 'wait')) return; for (const p of queue) if (--p.slot < 0) { p.state = 'leave'; p.leg = 0; } });
  // the waiter's round
  const tray = new Batch(); tray.add(M.brass, lathe([[0, 0], [0.17, 0], [0.18, 0.015], [0.175, 0.015], [0.168, 0.005], [0, 0.005]], 32)); tray.merge(cupB, at(0.05, 0.005, 0.04)); tray.merge(cupB, at(-0.07, 0.005, -0.05)); const waiter = person('stand', 'broad', 3.85, -3.3, 0, null), loop = [[3.85, -3.2], [3.85, 0.6, 5, 1], [3.85, 5.9], [-3.75, 6.1], [-3.8, 3.2, 5, -1], [-3.8, -3.1], [0, -3.35]]; waiter.hold(tray.build(false)); waiter.holdAt = V(0, 0.035, 0.02); let leg = 0, stay = 0;
  waiter.act = (p, t, dt) => { const s = loop[leg]; p.busy = true; if (stay > 0) { stay -= dt; p.go += -p.go * Math.min(1, dt * 5); stride(p, dt); turnTo(p, s[3] * Math.PI / 2, dt); p.pose.lean = 0.16; p.pose.nod = 0.15; if (stay <= 0) leg = (leg + 1) % loop.length; } else { p.pose.nod = 0; if (walkTo(p, s[0], s[1], dt, 0.8)) { if (s[2]) { stay = s[2]; sound.play('clink', s[0], 0.8, s[1]); } else leg = (leg + 1) % loop.length; } } p.pose.haR.set(-0.27, 1.27, 0.24); p.pose.haL.set(0.235, 0.88, 0.06 + Math.sin(p.phase) * 0.15 * p.go); };
  scene.add(cupB.instances(cupsAt, false)); const curls = steam(scene, steamAt.slice(0, 8), 0.075, 3); animated.push(t => curls(t, 0.55));

  // ---------- sunbeams, dust and soft contact shadows ----------
  const beams = EAST.map(z => sunbeam(scene, z)); animated.push(t => { const c = ctx.camera.position; for (const b of beams) { b.u.uTime.value = t; const s = W - c.x, u = c.z - SUN.z * s - b.z, v = c.y + SUN.y * s - 0.6, inside = s > -0.2 && s < 14 && Math.abs(u) < 1.75 && v > -0.3 && v < 5.1; b.front.visible = !inside; b.back.visible = inside; } });
  scene.add(dust(animated));
  const blob = new THREE.MeshBasicMaterial({ map: drawTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(10,4,0,.62)'); r.addColorStop(0.5, 'rgba(10,4,0,.32)'); r.addColorStop(1, 'rgba(10,4,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const spotsAt = [...rounds.map(m => [m, 1.0]), ...woods.map(m => [m, 1.7]), ...chairs.map(m => [m, 0.75]), ...carved.map(m => [m, 1.0]), ...[...ferns, ...olives].map(p => [at(p[0], 0, p[1]), 0.95]), ...arms.map(a => [at(a[0], 0.004, a[1]), 1.5])], sm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blob, spotsAt.length), sv = V(0, 0, 0); spotsAt.forEach(([m, s], i) => { sv.setFromMatrixPosition(m); sm.setMatrixAt(i, new THREE.Matrix4().compose(V(sv.x, sv.y + 0.011, sv.z), new THREE.Quaternion(), V(s, 1, s))); }); sm.frustumCulled = false; sm.renderOrder = 1; scene.add(sm);

  scene.add(S.build());
  // one look around the finished room gives the brass, marble and floor something to reflect
  await pause(0.93, 'letting the light in…');
  scene.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = 1.05; });
  const hide = people.map(p => p.group); hide.forEach(g => { g.visible = false; }); for (const b of beams) b.front.visible = b.back.visible = false;
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(0.1, 100, target); cube.position.set(0, 2.6, 1); await ctx.warm(scene, 256); cube.update(ctx.renderer, scene); const pm = new THREE.PMREMGenerator(ctx.renderer); scene.environment = pm.fromCubemap(target.texture).texture; pm.dispose(); target.dispose(); hide.forEach(g => { g.visible = true; }); sun.shadow.needsUpdate = true;

  // ---------- sitting down ----------
  let sitting = null, sitK = 0; const sitAt = (x, y, z, yaw, hx, hy, hz, w, h, d) => usable(hitbox(w, h, d, hx, hy, hz), 'click to sit', () => { sitting = { x, y, z, yaw }; sitK = 0; ctx.flash('walk to stand up'); }, 3);
  sitAt(arms[0][0], 1.22, arms[0][1], null, arms[0][0], 0.6, arms[0][1], 0.9, 1, 0.9); for (const z of [-2.2, 2.2, 9.6]) sitAt(W - 0.42, 1.27, z, null, W - 0.35, 0.5, z, 0.6, 0.4, 1.5);
  const cam = ctx.camera, from = V(0, 0, 0);
  let nearDoor = false, clinkAt = 6;

  return {
    name: 'cafe', scene, exposure: 1.5, usables,
    get obstacles() { return circles[fy > 1.8 ? 1 : 0]; },
    spawn() { fy = 0; px = 0; pz = 9.6; sitting = null; return { x: 0, z: 9.6, yaw: 0 }; },
    enter() { playing = true; sound.start(); setTimeout(ringBell, 700); opening = 1.5; },
    leave() { sound.stop(); ctx.setPrompt(null); },
    groundY: (x, z) => floorAt(x, z),
    clamp(p) {
      const up = fy > 1.8, m = 0.4;
      p.x = clamp(p.x, -W + m, W - m); p.z = clamp(p.z, -D + m, D - m);
      for (const [x0, x1, z0, z1, f] of boxes) if (!f === !up && !inStair(p.x, p.z)) { const a = p.x - x0 + 0.32, b = x1 + 0.32 - p.x, c = p.z - z0 + 0.32, d = z1 + 0.32 - p.z; if (a > 0 && b > 0 && c > 0 && d > 0) { const k = Math.min(a, b, c, d); if (k === a) p.x -= a; else if (k === b) p.x += b; else if (k === c) p.z -= c; else p.z += d; } }
      if (up && !inStair(p.x, p.z)) p.x = Math.min(p.x, MX - 0.3);
      // the staircase: only walk on or off where the floors meet, and keep off the pole
      let dx = p.x - STAIR.x, dz = p.z - STAIR.z, r = Math.hypot(dx, dz) || 0.01; const was = inStair(px, pz);
      if (was && Math.abs(floorAt(p.x, p.z) - fy) > 0.55) { const out = r >= STAIR.r; if (out) { const k = (STAIR.r - 0.05) / r; p.x = STAIR.x + dx * k; p.z = STAIR.z + dz * k; } if (Math.abs(floorAt(p.x, p.z) - fy) > 0.55) { p.x = px; p.z = pz; } }
      else if (!was && r < STAIR.r && Math.abs(floorAt(p.x, p.z) - fy) > 0.55) { const k = (STAIR.r + 0.02) / r; p.x = STAIR.x + dx * k; p.z = STAIR.z + dz * k; if (p.x < -W + m || p.z > D - m) { p.x = px; p.z = pz; } }
      dx = p.x - STAIR.x; dz = p.z - STAIR.z; r = Math.hypot(dx, dz) || 0.01;
      if (inStair(p.x, p.z)) { const on = floorAt(p.x, p.z), rail = on > 0.5 && on < MZ - 0.5 ? STAIR.r - 0.3 : 9, k = clamp(r, 0.5, rail) / r; p.x = STAIR.x + dx * k; p.z = STAIR.z + dz * k; }
      fy = floorAt(p.x, p.z); px = p.x; pz = p.z;
    },
    onUse() { if (nearDoor && !sitting) { goOut(); return true; } return false; },
    onJump() { if (sitting) { sitting.stand = true; return true; } return false; },
    overrideMove(dt) {
      if (!sitting) return false; const s = sitting, p = cam.position;
      if (!s.on) { from.copy(p); s.on = true; }
      if (ctx.walking() && sitK > 0.95) s.stand = true;
      sitK = clamp(sitK + (s.stand ? -dt * 1.8 : dt * 1.3), 0, 1); const k = smooth(0, 1, sitK); p.set(from.x + (s.x - from.x) * k, from.y + (s.y - from.y) * k, from.z + (s.z - from.z) * k);
      if (s.stand && sitK <= 0) sitting = null; return true;
    },
    update(t, dt) {
      for (const f of animated) f(t, dt); for (const p of people) p.update(t, dt, cam.position);
      cam.getWorldDirection(from2); const c = cam.position, n = Math.hypot(c.x, c.z - D) < 2.4 && from2.z > 0.55; if (n !== nearDoor) { nearDoor = n; ctx.setPrompt(n ? 'click to go back out' : null); }
      sound.update(cam); if (t > clinkAt) { clinkAt = t + rnd(3, 9); const [x, z] = TABLES[Math.floor(rnd(0, 11.9))]; sound.play('clink', x, 0.8, z, rnd(0.25, 0.7)); }
    },
  };
}
const from2 = new THREE.Vector3();

// ---------- drawing the street, chalkboards, menus and rug ----------
function wuv(g) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)) > 0.5, y = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, x ? p.getZ(i) : p.getX(i), y ? p.getZ(i) : p.getY(i)); } return g; }
function imageTex(im) { const k = Math.min(1, 1400 / Math.max(im.width, im.height)); return drawTex(Math.round(im.width * k), Math.round(im.height * k), (g, w, h) => g.drawImage(im, 0, 0, w, h)); }
function sample(g, w, h) { const r = g.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#e8c79c'); r.addColorStop(1, '#b9805a'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = '#5a3820'; g.textAlign = 'center'; g.font = `italic ${Math.round(w * 0.1)}px ${SERIF}`; g.fillText('your photo here', w / 2, h / 2); }
// writes wrapped text centred on x, y; shrinks it until it fits
function fit(g, text, x, y, width, size, font, lead = 1.3, height = 1e9) {
  let lines; for (; size > 12; size -= 2) { g.font = `${size}px ${font}`; lines = []; for (const para of String(text).split('\n')) { let l = ''; for (const w of para.split(/\s+/)) { if (l && g.measureText(l + ' ' + w).width > width) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l); } if (lines.length * size * lead <= height && lines.every(l => g.measureText(l).width <= width)) break; }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * lead + size * 0.33));
}
function plate(text, w, h) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: drawTex(256, 118, (g, W2, H2) => { g.fillStyle = '#fbf1dc'; g.fillRect(0, 0, W2, H2); g.fillStyle = '#4b2f1a'; g.textAlign = 'center'; g.font = `60px ${HAND}`; g.fillText(text, W2 / 2, 78); }), roughness: 0.9 })); }
function slate(g, w, h) { g.fillStyle = '#23261f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const x = rnd(0, w), y = rnd(0, h), r = g.createRadialGradient(x, y, 0, x, y, rnd(60, 240)); r.addColorStop(0, 'rgba(230,225,205,.035)'); r.addColorStop(1, 'rgba(230,225,205,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); } }
function chalk(g, w, h, special) {
  slate(g, w, h); const cream = '#f3ead5', amber = '#f0b56a'; g.strokeStyle = 'rgba(243,234,213,.75)'; g.lineWidth = 5; g.strokeRect(28, 28, w - 56, h - 56); g.lineWidth = 2; g.strokeRect(42, 42, w - 84, h - 84); g.textAlign = 'center'; g.fillStyle = amber;
  const col = (x, title, rows) => { g.textAlign = 'center'; g.fillStyle = amber; g.font = `62px ${HAND}`; g.fillText(title, x, 140); g.strokeStyle = amber; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 130, 166); g.quadraticCurveTo(x, 184, x + 130, 164); g.stroke(); g.fillStyle = cream; g.font = `42px ${HAND}`; rows.forEach(([a, b], i) => { const y = 250 + i * 76; g.textAlign = 'left'; g.fillText(a, x - 255, y); g.textAlign = 'right'; g.fillText(b, x + 255, y); }); };
  col(350, 'Café', [['espresso', '2'], ['café crème', '3'], ['cappuccino', '3.5'], ['mocha', '4'], ['chocolat chaud', '4'], ['thé à la menthe', '3']]); col(w - 350, 'Pâtisserie', [['croissant', '2'], ['pain au chocolat', '2.5'], ['macarons', '5'], ['tarte aux fraises', '4.5'], ['madeleine', '1.5'], ['gâteau du jour', '5']]);
  g.textAlign = 'center'; g.fillStyle = amber; g.font = `66px ${HAND}`; g.fillText("today's special", w / 2, 150); g.strokeStyle = 'rgba(243,234,213,.6)'; g.lineWidth = 4; g.setLineDash([14, 10]); g.strokeRect(w / 2 - 330, 200, 660, 400); g.setLineDash([]); g.fillStyle = cream; fit(g, special, w / 2, 400, 600, 64, HAND, 1.3, 360);
  g.strokeStyle = cream; g.lineWidth = 5; const cx = w / 2, cy = 690; g.beginPath(); g.moveTo(cx - 45, cy - 30); g.quadraticCurveTo(cx - 40, cy + 30, cx, cy + 30); g.quadraticCurveTo(cx + 40, cy + 30, cx + 45, cy - 30); g.closePath(); g.stroke(); g.beginPath(); g.arc(cx + 52, cy - 6, 16, -1.4, 1.6); g.stroke();
}
function parchment(g, w, h) { const r = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, h * 0.72); r.addColorStop(0, '#fbf1da'); r.addColorStop(1, '#ead6ae'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.strokeStyle = '#a77b3c'; g.lineWidth = 5; g.strokeRect(30, 30, w - 60, h - 60); g.lineWidth = 1.5; g.strokeRect(42, 42, w - 84, h - 84); }
function menuLeft(g, w, h, p, im) {
  parchment(g, w, h); g.fillStyle = '#6b3d1f'; g.textAlign = 'center'; g.font = `italic 58px ${SERIF}`; g.fillText('dish of the day', w / 2, 128); const bw = w - 130, bh = h - 290, a = im ? im.width / im.height : 0.8, pw = Math.min(bw, bh * a), ph = pw / a, x = (w - pw) / 2, y = 175 + (bh - ph) / 2; g.fillStyle = '#fffaf0'; g.fillRect(x - 12, y - 12, pw + 24, ph + 24);
  if (im) g.drawImage(im, x, y, pw, ph); else { g.save(); g.translate(x, y); sample(g, pw, ph); g.restore(); } g.fillStyle = '#a77b3c'; g.font = `34px ${SERIF}`; g.fillText('❦', w / 2, h - 62);
}
function menuRight(g, w, h, p, i) { parchment(g, w, h); g.textAlign = 'center'; g.fillStyle = '#6b3d1f'; g.font = `46px ${SERIF}`; g.fillText(['À la carte', 'Les douceurs', 'Le petit déjeuner', 'Les spécialités', 'Le dessert'][i], w / 2, 128); g.strokeStyle = '#a77b3c'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - 120, 160); g.lineTo(w / 2 + 120, 160); g.stroke(); g.fillStyle = '#3f2817'; fit(g, p.note || '', w / 2, h * 0.5, w - 150, 56, `Georgia, serif`, 1.42, h - 400); g.fillStyle = '#8a6330'; g.font = `italic 32px ${SERIF}`; g.fillText('served warm  ·  price: one smile', w / 2, h - 82); }
function newsTex() { return drawTex(300, 420, (g, w, h) => { g.fillStyle = '#eadfc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a221a'; g.textAlign = 'center'; g.font = `bold 34px ${SERIF}`; g.fillText('Le Petit Matin', w / 2, 44); g.fillRect(16, 56, w - 32, 2); g.fillStyle = '#8d8069'; g.fillRect(18, 70, 128, 96); g.fillStyle = 'rgba(42,34,26,.6)'; for (let c = 0; c < 2; c++) for (let y = c ? 72 : 178; y < 404; y += 8) g.fillRect(18 + c * 138, y, rnd(100, 128), 2.5); }); }
function rugTex() { return drawTex(1024, 768, (g, w, h) => { g.fillStyle = '#5f1f1c'; g.fillRect(0, 0, w, h); for (const [i, c] of [[24, '#c79a56'], [40, '#23392f'], [92, '#c79a56'], [104, '#7a2b24']]) { g.fillStyle = c; g.fillRect(i, i, w - i * 2, h - i * 2); } const d = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.7, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.7, y); g.fill(); }; for (let x = 66; x < w; x += 54) for (const y of [66, h - 66]) d(x, y, 20, '#d8b06c'); for (let y = 66; y < h; y += 53) for (const x of [66, w - 66]) d(x, y, 20, '#d8b06c'); for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const x = 160 + i * 88, y = 144 + j * 80; d(x, y, 34, (i + j) % 2 ? '#c79a56' : '#2d4a3c'); d(x, y, 18, '#5f1f1c'); } for (const [r, c] of [[230, '#23392f'], [205, '#c79a56'], [190, '#5f1f1c'], [110, '#d8b06c'], [80, '#23392f'], [40, '#c79a56']]) d(w / 2, h / 2, r, c); for (let i = 0; i < 40000; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,220,170' : '0,0,0'},.07)`; g.fillRect(rnd(0, w), rnd(0, h), 2, 3); } }); }
function streetTexture() {   // drawn small and stretched, which gives the hazy, out-of-focus look
  return drawTex(2048, 512, (g, w, h) => {
    const K = 32, ground = h - 1.4 * K - 14; let s = g.createLinearGradient(0, 0, 0, ground); s.addColorStop(0, '#f3c98d'); s.addColorStop(0.6, '#ffdfa6'); s.addColorStop(1, '#ffe9bd'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let x = -10, n = 0; x < w; n++) { const bw = rnd(210, 300), bh = rnd(300, 350), y = ground - bh, c = ['#e6cda0', '#dcc096', '#ead5ae', '#d9bb8f'][n % 4]; g.fillStyle = '#8b7a70'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14, y - 58); g.lineTo(x + bw - 14, y - 58); g.lineTo(x + bw, y); g.fill(); for (let i = 0; i < 3; i++) { const dx = x + bw * (i + 0.5) / 3; g.fillStyle = '#cdb390'; g.fillRect(dx - 15, y - 46, 30, 44); g.fillStyle = '#7c6a5c'; g.fillRect(dx - 9, y - 38, 18, 34); }
      g.fillStyle = c; g.fillRect(x, y, bw, bh); g.fillStyle = 'rgba(120,80,40,.25)'; g.fillRect(x + bw - 5, y, 5, bh); for (let f = 0; f < 3; f++) { const fy = y + 16 + f * 82; g.fillStyle = 'rgba(255,240,205,.6)'; g.fillRect(x, fy + 72, bw, 5); for (let i = 0; i < 4; i++) { const wx = x + bw * (i + 0.5) / 4; g.fillStyle = '#f0dcb4'; g.fillRect(wx - 18, fy - 5, 36, 70); g.fillStyle = (n + i + f) % 4 ? '#6d655c' : '#ffcf7a'; g.fillRect(wx - 11, fy, 22, 62); g.fillStyle = '#a9b4a0'; g.fillRect(wx - 23, fy, 10, 62); g.fillRect(wx + 13, fy, 10, 62); g.strokeStyle = '#3a312a'; g.lineWidth = 1.5; for (let k = -20; k <= 20; k += 5) { g.beginPath(); g.moveTo(wx + k, fy + 44); g.lineTo(wx + k, fy + 66); g.stroke(); } g.fillStyle = '#3a312a'; g.fillRect(wx - 23, fy + 43, 46, 3); if ((n + i + f) % 3 === 0) for (let k = 0; k < 14; k++) { g.fillStyle = ['#c9493f', '#6f8a44', '#e58a7c', '#56733a'][k % 4]; g.beginPath(); g.arc(wx - 21 + k * 3.2, fy + 41 + rnd(-4, 4), 3.6, 0, 7); g.fill(); } } }
      const sy = ground - 78; g.fillStyle = ['#4d5d48', '#6e3a30', '#3f4d5a', '#70552f'][n % 4]; g.fillRect(x + 8, sy, bw - 16, 78); g.fillStyle = '#ffdd9a'; g.fillRect(x + 20, sy + 22, bw * 0.55, 46); g.fillStyle = '#5a3c26'; g.fillRect(x + bw - 62, sy + 14, 32, 64); if (n % 2) { const aw = bw * 0.62; for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#f6ead0' : '#b5483a'; g.beginPath(); g.moveTo(x + 14 + i * aw / 12, sy + 2); g.lineTo(x + 14 + (i + 1) * aw / 12, sy + 2); g.lineTo(x + 6 + (i + 1) * (aw + 16) / 12, sy + 32); g.lineTo(x + 6 + i * (aw + 16) / 12, sy + 32); g.fill(); } } x += bw + 1; }
    s = g.createLinearGradient(0, ground, 0, h); s.addColorStop(0, '#d9a66c'); s.addColorStop(1, '#a87a4e'); g.fillStyle = s; g.fillRect(0, ground, w, h - ground); for (let y = ground + 6, r = 0; y < h; y += 5 + r * 0.8, r++) for (let x = (r % 2) * 7; x < w; x += 14) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,225,170,.28)' : 'rgba(90,55,30,.22)'; g.beginPath(); g.ellipse(x, y, 6, 2.4, 0, 0, 7); g.fill(); }
    for (const x of [430, 960, 1500]) { g.fillStyle = '#2f2824'; g.fillRect(x - 3, ground - 168, 6, 180); g.fillRect(x - 9, ground + 4, 18, 9); g.fillStyle = '#ffe9b0'; g.fillRect(x - 11, ground - 196, 22, 28); g.fillStyle = '#2f2824'; g.fillRect(x - 14, ground - 202, 28, 6); }
    for (const x of [760, 1240]) { g.strokeStyle = '#3a2c26'; g.lineWidth = 3; for (const k of [0, 44]) { g.beginPath(); g.arc(x + k, ground, 16, 0, 7); g.stroke(); } g.strokeStyle = '#a8483a'; g.beginPath(); g.moveTo(x, ground); g.lineTo(x + 13, ground - 24); g.lineTo(x + 36, ground - 24); g.lineTo(x + 20, ground); g.lineTo(x + 13, ground - 24); g.moveTo(x + 44, ground); g.lineTo(x + 34, ground - 34); g.lineTo(x + 44, ground - 36); g.stroke(); }
    s = g.createRadialGradient(w * 0.5, 60, 10, w * 0.5, 60, 900); s.addColorStop(0, 'rgba(255,240,190,.55)'); s.addColorStop(1, 'rgba(255,205,130,.1)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  });
}
const FIRE = `uniform float uTime; uniform float uOff; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23)))*43758.5); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  void main(){ vec2 p=vUv; float t=uTime+uOff; float q=n(vec2(p.x*5.+uOff, p.y*3.-t*2.4))*.6+n(vec2(p.x*11., p.y*7.-t*4.1))*.4; float x=(p.x-.5)*2.+ (q-.5)*.5*p.y;
    float tongues=.62+.38*n(vec2(p.x*6.+uOff*3., t*1.3)); float f=smoothstep(0.,.45, tongues*(1.-x*x)-p.y*1.05-q*.33+.12); f*=smoothstep(0.,.06,p.y);
    vec3 c=mix(vec3(1.,.16,.02), vec3(1.,.62,.16), smoothstep(.2,.8,f)); c=mix(c, vec3(1.,.9,.55), smoothstep(.75,1.,f)*.8); gl_FragColor=vec4(c*f*2.1,f); }`;

// a slanted shaft of light behind one window; the brightness is added up along your view through it
function sunbeam(scene, z) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const s = p.getX(i) > 0 ? 0.02 : 14, u = p.getZ(i) * 3.4, v = 0.35 + (p.getY(i) + 0.5) * 5.1; p.setXYZ(i, W - s, v - SUN.y * s, z + u + SUN.z * s); }
  const u = { uTime: { value: 0 }, uZ: { value: z } }, mat = o => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform float uZ; varying vec3 vP;
      vec3 aff(vec3 p){ float s=${W.toFixed(1)}-p.x; return vec3(s, p.z-uZ-${SUN.z}*s, p.y+${SUN.y}*s-0.6); }
      float win(vec2 q, float w){ float d = q.y<3.3 ? max(abs(q.x)-1.2, -q.y) : length(vec2(q.x,q.y-3.3))-1.2; return smoothstep(w,-w,d); }
      void main(){ vec3 ro=cameraPosition, rd=normalize(vP-ro), o=aff(ro), d=vec3(-rd.x, rd.z+${SUN.z}*rd.x, rd.y-${SUN.y}*rd.x);
        vec3 lo=vec3(.02,-1.7,-.25), hi=vec3(14.,1.7,4.85), a=(lo-o)/d, b=(hi-o)/d, mn=min(a,b), mx=max(a,b); float t0=max(max(mn.x,max(mn.y,mn.z)),0.), t1=min(mx.x,min(mx.y,mx.z)); if(rd.y<0.) t1=min(t1,-ro.y/rd.y); if(t1<=t0) discard;
        float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5), sum=0., st=(t1-t0)/12.;
        for(int i=0;i<12;i++){ vec3 q=o+d*(t0+st*(float(i)+j)), w=ro+rd*(t0+st*(float(i)+j)); float bars=.8+.2*smoothstep(.02,.1+q.x*.02,abs(fract(q.y/.6)-.5)); float haze=.75+.25*sin(w.x*.9+uTime*.13)*sin(w.y*1.7-uTime*.17+w.z*1.1);
          sum+=win(q.yz,.05+q.x*.035)*bars*haze*exp(-q.x*.1)*smoothstep(14.,10.,q.x); }
        float glow=.75+.9*pow(max(0.,dot(rd,normalize(vec3(1.,${SUN.y},-${SUN.z})))),4.); gl_FragColor=vec4(vec3(1.,.9,.7)*sum*st*.06*glow,1.); }`, ...o }); m.uniforms = u; return m; };
  const front = new THREE.Mesh(g, mat({ side: THREE.FrontSide })), back = new THREE.Mesh(g, mat({ side: THREE.BackSide, depthTest: false })); for (const m of [front, back]) { m.renderOrder = 20; m.frustumCulled = false; scene.add(m); } back.visible = false; return { front, back, u, z };
}
function dust(animated) {   // specks that only shine inside the light
  const pos = [], sd = []; for (let i = 0; i < 1500; i++) { const s = rnd(0.3, 11), z = EAST[i % 4] + rnd(-1.15, 1.15) + SUN.z * s, y = 0.6 + rnd(0, 4.3) - SUN.y * s; if (y < 0.1) continue; pos.push(W - s, y, z); sd.push(rnd(0, 100)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 1)); const u = { uTime: { value: 0 }, uH: { value: innerHeight } };
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aS; uniform float uTime,uH; varying float vA; void main(){ vec3 p=position+vec3(sin(uTime*.11+aS),sin(uTime*.09+aS*1.7)*.8,cos(uTime*.1+aS*2.3))*.28; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(uH*.0065/-m.z,1.5,7.); vA=(.35+.65*pow(.5+.5*sin(uTime*.7+aS*3.),3.))*smoothstep(14.,3.,-m.z); }', fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.8,.5)*1.3,smoothstep(.5,0.,d)*vA*.8); }' })); p.frustumCulled = false; p.renderOrder = 21; animated.push(t => { u.uTime.value = t; u.uH.value = innerHeight * Math.min(2, devicePixelRatio || 1); }); return p;
}
let puffTex; function steam(scene, at, size, n) {
  puffTex = puffTex || drawTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,248,235,.5)'); r.addColorStop(1, 'rgba(255,248,235,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  const list = at.flatMap((p, i) => [...Array(n)].map((_, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); s.renderOrder = 12; scene.add(s); return { s, p, o: k / n + i * 0.37 }; }));
  return (t, a) => { for (const { s, p, o } of list) { const k = (t * 0.28 + o) % 1; s.position.set(p[0] + Math.sin(t * 1.1 + o * 20 + k * 5) * size * 0.35 * k, p[1] + k * size * 3.4, p[2] + Math.cos(t * 0.9 + o * 13) * size * 0.2 * k); s.scale.setScalar(size * (0.35 + k * 1.1)); s.material.opacity = Math.sin(k * Math.PI) * a * 0.6; s.visible = a > 0.01; } };
}
