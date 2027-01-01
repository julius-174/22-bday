// =====================================================================
//  THE MUSEUM: a tall slate-blue picture gallery under a vaulted ceiling,
//  with a T. rex down the middle and two side rooms.
//  Metres, centre at 0,0. You come in from the south (+z) and look north.
//  The key is in the far alcove. Photos and notes come from content.js.
// =====================================================================
import * as THREE from 'three';
import { loadGLB } from '../loader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { SETTINGS } from '../settings.js';
import { makeKey } from './placeholder.js';
import { wallNote, fontReady } from './notes.js';
import * as P from './cafe-parts.js';
import { Person, acts, walkTo, turnTo } from './cafe-people.js';

const { rnd, clamp, smooth, Batch, box, cyl, ball, soft, lathe, tube, at, drawTex } = P;
const X = 8, Z = 21, H = 8.2, RISE = 4.4, BAY = 7;            // half width, half length, wall height, vault height, bay length
const LUN = 2.35, LR = 3.1;                                    // lunette windows: half width and height
const DOOR = { z: -10.5, w: 2.2, h: 3.5 };                     // the doorways to the side rooms
const ROOM = { x0: 8.5, x1: 19.5, z0: -17, z1: -4, h: 5.2 };   // the east room; the west one mirrors it
const ALC = { w: 4.2, d: 4.2, h: 5.6 };                        // the alcove at the far end
const SERIF = 'Georgia, "Times New Roman", serif';
const barrel = x => H + RISE * Math.sqrt(Math.max(0, 1 - (x / X) ** 2)), lunette = s => Math.abs(s) < LUN ? H + LR * Math.sqrt(1 - (s / LUN) ** 2) : 0;

export async function createMuseum(ctx) {
  const { content } = ctx, settings = SETTINGS, scene = new THREE.Scene(); scene.background = new THREE.Color('#0c1016'); scene.fog = new THREE.FogExp2('#8fa3b5', 0.0045);
  const usables = [], animated = [], circles = [], boxes = [], people = [];
  const pause = (f, label) => { ctx.progress(f, label); return new Promise(r => setTimeout(r, 0)); };
  await pause(0.1, 'dusting the bones…');
  const M = P.makeMaterials(), S = zoned(), N = zoned(), std = o => new THREE.MeshStandardMaterial(o);   // S casts shadows, N doesn't
  const glb = (await loadGLB('museum')).scene;
  await pause(0.4, 'hanging the paintings…');
  const tex = (f, r, color) => { const t = new THREE.TextureLoader().load('textures/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const plasterBump = M.plaster.bumpMap;
  const Q = {
    wall: std({ color: '#48525f', roughness: 0.92, bumpMap: plasterBump, bumpScale: 0.8 }),
    room: std({ color: '#5a3034', roughness: 0.92, bumpMap: plasterBump, bumpScale: 0.8 }),
    room2: std({ color: '#2f4a44', roughness: 0.92, bumpMap: plasterBump, bumpScale: 0.8 }),
    vault: std({ color: '#c2cbd3', roughness: 0.95, side: 2, emissive: '#7d9db8', emissiveIntensity: 0.2 }),
    trim: std({ color: '#c3cdd5', roughness: 0.75 }), rose: std({ color: '#d9c0b4', roughness: 0.8 }),
    stone: std({ color: '#d8cdb8', roughness: 0.6, map: M.plaster.map }),
    floor: std({ map: terrazzo(), roughness: 0.34 }), parquet: std({ map: tex('parquet_dif.webp', 0.5, true), normalMap: tex('parquet_nor.webp', 0.5), color: '#a3978a', roughness: 0.4 }),
    gold: std({ color: '#c9973f', metalness: 0.9, roughness: 0.36, bumpMap: carving(), bumpScale: 2.2 }), goldDark: std({ color: '#8f6a2c', metalness: 0.85, roughness: 0.45, bumpMap: carving(), bumpScale: 2.2 }),
    red: std({ color: '#7d1420', roughness: 0.8 }), plinth: std({ color: '#e4e0d6', roughness: 0.55 }), base: std({ color: '#5a5852', roughness: 0.5 }),
    sky: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.75, 2.1) }),
  };
  const block = (x0, x1, z0, z1) => boxes.push([x0, x1, z0, z1]);
  const usable = (mesh, hint, use, range = 4) => { mesh.userData = { hint: () => hint, use, range }; usables.push(mesh); return mesh; };
  const hitbox = (w, h, d, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z); await fontReady;
  // flat pieces with texture in metres
  const plane = (mat, w, h, x, y, z, ry, rx = 0, holes = []) => { const s = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => new THREE.Vector2(...p))); for (const [cx, cy, hw, hh, round] of holes) { const p = new THREE.Path(), l = cx - hw / 2, r = cx + hw / 2, b = cy - h / 2, t = b + hh; p.moveTo(l, b); if (round) { p.lineTo(l, t - hw / 2); p.absarc(cx, t - hw / 2, hw / 2, Math.PI, 0, true); } else { p.lineTo(l, t); p.lineTo(r, t); } p.lineTo(r, b); p.closePath(); s.holes.push(p); } N.add(mat, new THREE.ShapeGeometry(s, 32), x, y, z, rx, ry); };

  // ---------- the great hall ----------
  const floorG = new THREE.PlaneGeometry(X * 2, Z * 2).rotateX(-Math.PI / 2); for (let i = 0; i < 4; i++) floorG.attributes.uv.setXY(i, floorG.attributes.position.getX(i), floorG.attributes.position.getZ(i)); N.add(Q.floor, floorG);
  for (const s of [-1, 1]) plane(Q.wall, Z * 2, H, s * X, H / 2, 0, -s * Math.PI / 2, 0, [[s * DOOR.z, 0, DOOR.w, DOOR.h]]);
  plane(Q.wall, X * 2, H, 0, H / 2, -Z, 0, 0, [[0, 0, ALC.w, ALC.h, true]]); plane(Q.wall, X * 2, H, 0, H / 2, Z, Math.PI, 0, [[0, 0, 2.6, 3.6]]);
  // the vault: a long barrel, with a smaller vault cutting in over each window
  const vault = (() => {
    const nx = 72, nz = 252, pos = [], idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = -X * Math.cos(i / nx * Math.PI), z = -Z + j / nz * Z * 2, s = ((z + Z) % BAY) - BAY / 2; pos.push(x, Math.max(barrel(x), lunette(s)), z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  N.add(Q.vault, vault);
  const lunShape = new THREE.Shape(); lunShape.absellipse(0, 0, X, RISE, 0, Math.PI); for (const s of [-1, 1]) N.add(Q.vault, new THREE.ShapeGeometry(lunShape, 48), 0, H, s * Z, 0, s > 0 ? Math.PI : 0);
  const pane = new THREE.Shape(); pane.absellipse(0, 0, LUN, LR, 0, Math.PI); const paneG = new THREE.ShapeGeometry(pane, 32);
  for (const side of [-1, 1]) for (let b = 0; b < 6; b++) {
    const z = -Z + (b + 0.5) * BAY; N.add(Q.sky, paneG, side * (X + 0.02), H, z, 0, -side * Math.PI / 2);
    for (let k = -3; k <= 3; k++) { const s = k * LUN / 3.5, h = LR * Math.sqrt(1 - (s / LUN) ** 2); N.add(M.iron, box(0.05, h, 0.05), side * (X - 0.02), H + h / 2, z + s); } for (const y of [0.75, 1.5, 2.25]) N.add(M.iron, box(0.05, 0.045, LUN * 2 * Math.sqrt(1 - (y / LR) ** 2)), side * (X - 0.02), H + y, z);
    // mouldings along the crease where the two vaults meet, and round the window
    const edge = [], rim = []; for (let i = 0; i <= 28; i++) { const s = -LUN + i / 28 * LUN * 2, y = lunette(Math.max(-LUN + 0.001, Math.min(LUN - 0.001, s))), k = clamp((y - H) / RISE, 0, 1); edge.push([side * X * Math.sqrt(1 - k * k), y, z + s]); rim.push([side * (X - 0.04), y, z + s]); }
    N.add(Q.rose, tube(edge, 0.09, 56, 8)); N.add(Q.trim, tube(rim, 0.07, 48, 8));
    N.add(M.fairy, new THREE.CircleGeometry(0.11, 18), side * (X - 1.7), Math.max(barrel(X - 1.7), lunette(0)) - 0.03, z, Math.PI / 2);
  }
  // broad ribs across the ceiling, with a round boss at the top
  for (let b = 0; b <= 6; b++) { const z = clamp(-Z + b * BAY, -Z + 0.25, Z - 0.25), out = new THREE.Shape(); out.absellipse(0, 0, X, RISE, 0, Math.PI); const inn = new THREE.Path(); inn.absellipse(0, 0, X - 0.22, RISE - 0.22, Math.PI, 0, true); out.holes.length = 0; const pts = [...out.getPoints(40), ...inn.getPoints(40)], g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.9, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); N.add(Q.trim, g, 0, H, z - 0.45); }
  for (let b = 0; b < 6; b++) { const z = -Z + (b + 0.5) * BAY; N.add(Q.rose, new THREE.TorusGeometry(0.55, 0.06, 10, 40), 0, H + RISE - 0.03, z, Math.PI / 2); N.add(Q.trim, new THREE.TorusGeometry(0.38, 0.04, 8, 36), 0, H + RISE - 0.04, z, Math.PI / 2); }
  // cornice with little blocks, skirting, and a low step along the walls
  const run = (mat, w, h, y, out) => { for (const s of [-1, 1]) { N.add(mat, box(w, h, Z * 2), s * (X - out), y, 0); N.add(mat, box(X * 2, h, w), 0, y, s * (Z - out)); } };
  run(Q.trim, 0.5, 0.16, H + 0.02, 0.25); run(Q.trim, 0.36, 0.16, H - 0.14, 0.18); run(Q.trim, 0.14, 0.34, H - 0.52, 0.07); run(Q.trim, 0.1, 0.08, H - 1.0 + 0.15, 0.05);
  const dent = new Batch(); dent.add(Q.trim, box(0.16, 0.13, 0.14)); const da = []; for (let z = -Z + 0.3; z < Z; z += 0.32) for (const s of [-1, 1]) da.push(at(s * (X - 0.2), H - 0.29, z)); for (let x = -X + 0.4; x < X; x += 0.32) for (const s of [-1, 1]) da.push(at(x, H - 0.29, s * (Z - 0.2), Math.PI / 2)); scene.add(dent.instances(da, false));
  for (const s of [-1, 1]) for (const [z0, z1] of [[-Z, DOOR.z - 1.45], [DOOR.z + 1.45, Z]]) { const l = z1 - z0, c = (z0 + z1) / 2; S.add(Q.base, box(0.8, 0.16, l), s * (X - 0.4), 0.08, c); S.add(Q.trim, box(0.06, 0.24, l), s * (X - 0.03), 0.28, c); S.add(M.brass, box(0.015, 0.015, l - 0.2), s * (X - 0.72), 0.62, c); for (let z = z0 + 0.15; z < z1; z += 1.72) S.add(M.brass, cyl(0.011, 0.011, 0.5, 8), s * (X - 0.72), 0.39, z); block(s > 0 ? X - 0.72 : -X, s > 0 ? X : -X + 0.72, z0, z1); }
  // stone doorways to the side rooms
  const casing = (x, z, ry, w, h, depth) => { const g = new Batch(); for (const s of [-1, 1]) { g.add(Q.stone, box(0.32, h + 0.1, depth), s * (w / 2 + 0.12), h / 2 + 0.05, 0); g.add(Q.stone, box(0.4, 0.3, depth + 0.1), s * (w / 2 + 0.12), 0.15, 0); } g.add(Q.stone, box(w + 0.7, 0.36, depth), 0, h + 0.18, 0); g.add(Q.stone, box(w + 0.95, 0.1, depth + 0.16), 0, h + 0.4, 0); S.merge(g, at(x, 0, z, ry)); };
  for (const s of [-1, 1]) { casing(s * (X + 0.25), DOOR.z, Math.PI / 2, DOOR.w, DOOR.h, 0.7); const g = new THREE.PlaneGeometry(0.7, DOOR.w).rotateX(-Math.PI / 2); N.add(Q.stone, g, s * (X + 0.25), 0.004, DOOR.z); }
  casing(0, Z, 0, 2.6, 3.6, 0.35);

  // ---------- the alcove, with coloured glass and the key ----------
  const az = -Z - ALC.d, vz = -Z - ALC.d / 2, half = ALC.w / 2, spring = ALC.h - half; plane(Q.stone, ALC.d, spring, -half, spring / 2, vz, Math.PI / 2); plane(Q.stone, ALC.d, spring, half, spring / 2, vz, -Math.PI / 2);
  const af = new THREE.PlaneGeometry(ALC.w, ALC.d).rotateX(-Math.PI / 2); N.add(M.marble, af, 0, 0.002, vz); const av = new THREE.CylinderGeometry(half, half, ALC.d, 40, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2); N.add(Q.vault, av, 0, spring, vz);
  const glassT = drawTex(768, 1024, stainedGlass), gl = new THREE.Shape(); gl.moveTo(-half, 0); gl.lineTo(half, 0); gl.lineTo(half, spring); gl.absarc(0, spring, half, 0, Math.PI); gl.closePath(); const gg = new THREE.ShapeGeometry(gl, 40); { const p = gg.attributes.position, uv = gg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / ALC.w + 0.5, p.getY(i) / ALC.h); }
  const gm = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ map: glassT, color: new THREE.Color(1.25, 1.2, 1.1) })); gm.position.set(0, 0, az + 0.01); scene.add(gm);
  const frontArch = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI; frontArch.push([Math.cos(a) * (half + 0.12), spring + Math.sin(a) * (half + 0.12), -Z + 0.06]); } N.add(Q.stone, tube(frontArch, 0.17, 80, 10)); for (const s of [-1, 1]) { S.add(Q.stone, lathe([[0.24, 0], [0.24, 0.2], [0.17, 0.28], [0.155, spring - 0.35], [0.24, spring - 0.12], [0.26, spring], [0, spring]], 26), s * (half + 0.12), 0, -Z + 0.12); circles.push([s * (half + 0.12), -Z + 0.12, 0.2]); }
  block(-X, -half, -30, -Z); block(half, X, -30, -Z);
  const kz = -Z - 1.9; S.add(M.marble, lathe([[0, 0], [0.42, 0], [0.42, 0.1], [0.3, 0.16], [0.26, 0.24], [0.24, 0.86], [0.32, 0.96], [0.36, 0.98], [0.36, 1.04], [0, 1.04]], 36), 0, 0, kz); S.add(Q.red, soft(0.4, 0.09, 0.4, 0.04), 0, 1.08, kz); circles.push([0, kz, 0.36]);
  const kg = new THREE.Group(); kg.scale.setScalar(0.85); kg.position.set(0, 0.2, kz); kg.add(makeKey(ctx, 'museum', usables, animated)); scene.add(kg);

  // ---------- side rooms ----------
  for (const s of [-1, 1]) { const w = ROOM.x1 - ROOM.x0, d = ROOM.z1 - ROOM.z0, cx = s * (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2, mat = s > 0 ? Q.room2 : Q.room, h = ROOM.h;
    const f = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); for (let i = 0; i < 4; i++) f.attributes.uv.setXY(i, f.attributes.position.getX(i), f.attributes.position.getZ(i)); N.add(Q.parquet, f, cx, 0, cz);
    plane(mat, d, h, s * ROOM.x1, h / 2, cz, -s * Math.PI / 2); plane(mat, w, h, cx, h / 2, ROOM.z0, 0); plane(mat, w, h, cx, h / 2, ROOM.z1, Math.PI); plane(mat, d, h, s * ROOM.x0, h / 2, cz, s * Math.PI / 2, 0, [[s * -(DOOR.z - cz), 0, DOOR.w, DOOR.h]]);
    // ceiling with a glowing skylight
    N.add(Q.vault, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), cx, h, cz); N.add(Q.sky, new THREE.PlaneGeometry(4.4, 6.4).rotateX(Math.PI / 2), cx, h - 0.03, cz); for (let i = -2; i <= 2; i++) N.add(Q.trim, box(0.07, 0.08, 6.4), cx + i * 1.1, h - 0.05, cz); for (let i = -3; i <= 3; i++) N.add(Q.trim, box(4.4, 0.08, 0.07), cx, h - 0.05, cz + i * 1.066);
    for (const e of [-1, 1]) { N.add(Q.trim, box(0.22, 0.3, d), cx + e * (w / 2 - 0.1), h - 0.15, cz); N.add(Q.trim, box(w, 0.3, 0.22), cx, h - 0.15, cz + e * (d / 2 - 0.1)); N.add(Q.trim, box(w, 0.2, 0.05), cx, 0.1, cz + e * (d / 2 - 0.02)); } N.add(Q.trim, box(0.05, 0.2, d), cx + s * (w / 2 - 0.02), 0.1, cz); }

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight('#d3e4f2', '#77706a', 1.0));
  const sky = new THREE.DirectionalLight('#dcebfa', 2.3); sky.position.set(-9, 24, 8); sky.castShadow = true; sky.shadow.mapSize.set(4096, 4096); Object.assign(sky.shadow.camera, { left: -24, right: 24, top: 26, bottom: -26, near: 1, far: 50 }); sky.shadow.bias = -0.0005; sky.shadow.normalBias = 0.03; sky.shadow.radius = 5; sky.shadow.autoUpdate = false; sky.shadow.needsUpdate = true; scene.add(sky, sky.target);
  const lamp = (x, y, z, i, r = 15, c = '#ffd3a0') => { const l = new THREE.PointLight(c, i, r, 1.7); l.position.set(x, y, z); scene.add(l); return l; };
  lamp(0, 4.6, 13, 22, 17); lamp(-4.6, 4.4, 1, 14, 14); lamp(4.6, 4.4, 1, 14, 14); lamp(0, 4.6, -13, 20, 17); lamp(0, 3.6, vz + 0.6, 10, 8); lamp(14, 3.8, -10.5, 22, 13, '#ffe2c0'); lamp(-14, 3.8, -10.5, 22, 13, '#ffdcb8');
  await pause(0.55, 'polishing the floor…');

  // ---------- pictures ----------
  const list = Array.isArray(content.photos?.museum) ? content.photos.museum : [];
  const art = [...PAINTERS, ...[0, 1, 4, 5, 6, 7, 0, 4, 5, 6, 7, 2].map((i, n) => Object.assign((g, w, h) => { g.save(); g.translate(w, 0); g.scale(-1, 1); PAINTERS[i](g, w, h); g.restore(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = ['#c06a2a', '#c9a24a', '#2f4f86', '#b0603a', '#5a3a86', '#3a6a8a'][n % 6]; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }, n < 6 ? { w: 560, h: 350 } : { w: 384, h: 490 }))].map((f, i) => { const wide = f.w || 480, high = f.h || 360, t = drawTex(wide, high, (g, w, h) => { f(g, w, h); varnish(g, w, h); }); return { t, a: wide / high, m: std({ map: t, roughness: 0.42, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.1 }) }; });
  let nextArt = 0; const lastArt = [];
  const pick = a => { let best = 0, score = 1e9; art.forEach((p, i) => { const s = Math.abs(Math.log(p.a / a)) * 3 + (lastArt.includes(i) ? 6 - lastArt.indexOf(i) * 0.4 : 0) + rnd(0, 0.9); if (s < score) { score = s; best = i; } }); lastArt.unshift(best); lastArt.length = Math.min(lastArt.length, 9); return art[best]; };
  const pose = (x, y, z, ry, dx = 0, dy = 0, dz = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz));
  const decor = (x, y, z, ry, w, h) => { const f = clamp(Math.min(w, h) * 0.09, 0.06, 0.16), p = pick(w / h), g = new THREE.PlaneGeometry(w, h), r = (w / h) / p.a, uv = g.attributes.uv; for (let i = 0; i < 4; i++) { if (r < 1) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * r); else uv.setY(i, 0.5 + (uv.getY(i) - 0.5) / r); } N.addM(p.m, g, pose(x, y, z, ry, 0, 0, 0.035)); N.addM(nextArt++ % 3 ? Q.gold : Q.goldDark, moulding(w, h, f, 0.09), pose(x, y, z, ry)); };
  // the two downloaded frames come with their own paintings
  const f1 = P.fromModel(glb, 'fancy_picture_frame_01'), f2 = P.fromModel(glb, 'fancy_picture_frame_02'), hung = (b, x, y, z, ry, s) => N.merge(b, pose(x, y, z, ry).multiply(new THREE.Matrix4().makeScale(s, s, s)));
  // each place for a photo: [x, y, z, which way it faces, biggest size, the free wall for its note, the little pictures that
  // hang there when there is no note]. Free wall = [side: -1 left, 1 right, 0 underneath; widest, tallest]
  const spots = { special: [[0, 3.95, az + 0.16, 0, 1.5, [0, 2.6, 1.15]]], hall: [], sculpture: [], fossil: [] };
  // each wall is a patchwork; the big eye-level places are for her photos
  for (const side of [-1, 1]) for (let b = 0; b < 6; b++) {
    const c = -Z + (b + 0.5) * BAY, ry = -side * Math.PI / 2, x = side * (X - 0.01), f = (b + (side > 0)) % 2 ? 1 : -1, put = (dz, y, w, h) => decor(x, y, c + dz * f, ry, w, h);
    if (Math.abs(c - DOOR.z) < 1) { put(-2.45, 2.3, 0.95, 1.35); put(2.45, 2.3, 1.0, 1.3); put(0, 5.15, 2.9, 1.8); put(-2.5, 4.75, 1.1, 1.5); put(2.5, 4.75, 1.1, 1.5); continue; }
    spots.hall.push([x, 2.12, c - 1.65 * f, ry, 1.75, [f * side, 1.62, 2.6], () => { put(0.42, 1.6, 0.8, 0.95); put(0.42, 2.8, 0.8, 0.8); }]); put(2.25, 2.3, 1.55, 2.0);
    if (b % 2) { put(-1.75, 4.75, 2.5, 1.7); put(0.85, 4.75, 1.35, 1.75); hung(f2, x, 4.75, c + 2.45 * f, ry, 2.0); } else { put(-2.3, 4.75, 1.3, 1.8); put(-0.35, 4.75, 1.75, 1.35); put(2.05, 4.75, 2.1, 1.65); }
    put(-1.95, 6.6, 1.9, 1.15); hung(f1, x, 6.6, c + 0.15 * f, ry, 2.45); put(2.25, 6.6, 1.8, 1.15);
  }
  for (const s of [-1, 1]) { spots.hall.push([s * 5.1, 2.35, -Z + 0.01, 0, 1.75, [s, 1.45, 2.6]]); decor(s * 4.0, 5.3, -Z + 0.01, 0, 1.3, 1.6); decor(s * 6.1, 5.3, -Z + 0.01, 0, 1.7, 2.1); decor(s * 3.3, 2.4, Z - 0.01, Math.PI, 1.5, 1.9); decor(s * 5.7, 2.4, Z - 0.01, Math.PI, 2.0, 1.5); decor(s * 4.5, 5.2, Z - 0.01, Math.PI, 2.8, 2.0); } decor(0, 5.6, Z - 0.01, Math.PI, 3.2, 2.2);
  spots.hall.sort((a, b) => b[2] - a[2] || a[0] - b[0]);   // the nearest to the door fill first
  for (const z of [-15.7, -11.5, -7.2]) spots.sculpture.push([-ROOM.x1 + 0.01, 2.2, z, Math.PI / 2, 1.6, [-1, 1.75, 2.7], () => { if (z < -8) decor(-ROOM.x1 + 0.01, 2.2, z + 2.1, Math.PI / 2, 1.0, 1.4); }]);
  spots.sculpture.push([-14, 2.2, ROOM.z1 - 0.01, Math.PI, 1.8, [1, 2.2, 2.7], () => decor(-17, 2.3, ROOM.z1 - 0.01, Math.PI, 1.9, 1.4)]); decor(-11, 2.3, ROOM.z1 - 0.01, Math.PI, 1.9, 1.4);
  spots.fossil.push([11.0, 2.1, ROOM.z0 + 0.01, 0, 1.3, [-1, 1.4, 2.3]], [17.0, 2.1, ROOM.z0 + 0.01, 0, 1.3, [1, 1.4, 2.3]], [14, 2.1, ROOM.z1 - 0.01, Math.PI, 1.7, [1, 2.0, 2.6]]);
  // her photos: a wide gold frame and a brass picture light. Its note hangs right beside it
  const used = { special: [], hall: [], sculpture: [], fossil: [] }, rest = []; for (const p of list) (used[p.where] && used[p.where].length < spots[p.where].length ? used[p.where] : rest).push(p);
  for (const p of rest) { const k = Object.keys(used).find(s => used[s].length < spots[s].length); if (k) used[k].push(p); else console.warn('museum: no room left for', p.photo); }
  if (!list.length) for (const k in used) while (used[k].length < spots[k].length) used[k].push({ sample: true, note: 'your note goes here' });
  const image = p => p.photo ? new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.warn(`museum: couldn't load "${p.photo}", check the name in content.js`); r(null); }; i.src = p.photo; }) : Promise.resolve(null);
  const coneT = drawTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 40, 2, 64, 58, 62); r.addColorStop(0, 'rgba(255,214,150,.6)'); r.addColorStop(0.55, 'rgba(255,214,150,.2)'); r.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }), coneM = new THREE.MeshBasicMaterial({ map: coneT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }), views = [];
  const hang = async (p, [x, y, z, ry, max, [side, nw, nh]], special) => {
    const im = await image(p), a = im ? clamp(im.width / im.height, 0.5, 2) : 1.25, w = a > 1 ? max : max * a, h = w / a, f = 0.15, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const b = new Batch(); b.add(Q.gold, moulding(w + 0.1, h + 0.1, f, 0.12)); b.add(M.paper, new THREE.PlaneGeometry(w + 0.12, h + 0.12), 0, 0, 0.03); if (!special) { b.add(M.brass, tube([[0, h / 2 + 0.2, 0.05], [0, h / 2 + 0.36, 0.12], [0, h / 2 + 0.36, 0.26]], 0.012, 12)); b.add(M.brass, cyl(0.03, 0.03, Math.min(0.7, w * 0.6), 12), 0, h / 2 + 0.34, 0.27, 0, 0, Math.PI / 2); } g.add(b.build(false));
    const t = im ? fitTex(im) : drawTex(600, 480, sample), ph = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: '#bdb6ac' })); ph.position.z = 0.04; g.add(ph);
    if (!special) { const c = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.9, h + 2.0), coneM); c.position.set(0, 0.05, 0.015); c.renderOrder = 3; g.add(c); }
if (p.note) {   // a label in a slim gold frame that grows with the writing
      const n = wallNote(p.note, nw, nh, { size: 2.1, bright: 0.88, style: 'plaque' }), { w: lw, h: lh } = n.userData, lift = Math.max(0, lh / 2 + 0.72 - y), rim = new Batch(); n.position.set(side * (w / 2 + 0.34 + lw / 2), side ? Math.max(lift, 0) : -(h / 2 + 0.34 + lh / 2), 0.04); rim.add(Q.gold, moulding(lw, lh, 0.055, 0.06)); const r = rim.build(false); r.position.set(n.position.x, n.position.y, 0); g.add(n, r); }
    usable(hitbox(w + 0.3, h + 0.9, 0.2, x + Math.sin(ry) * 0.05, y - 0.2, z + Math.cos(ry) * 0.05, ry), '', p.photo ? () => ctx.showPhoto(p.photo, '') : null, 5.5);
  };
  for (const k in spots) spots[k].forEach((s, i) => { if (!used[k][i]?.note && s[6]) s[6](); if (used[k][i]) hang(used[k][i], s, k === 'special'); else if (k !== 'special') decor(s[0], s[1], s[2], s[3], s[4] * 0.95, s[4] * 0.78); });
  await pause(0.68, 'waking up the T. rex…');

  // ---------- the T. rex, on a long plinth behind ropes ----------
  const model = (name, size, along, only) => {   // centred on the floor, scaled so its longest side is "size"
    const b = P.fromModel(glb, name, only), o = new Batch(), bb = new THREE.Box3(), turn = new THREE.Matrix4().makeRotationY(along || 0); o.merge(b, turn); for (const [, g] of o.geometries()) { g.computeBoundingBox(); bb.union(g.boundingBox); }
    const s = bb.getSize(V(0, 0, 0)), c = bb.getCenter(V(0, 0, 0)), k = size / Math.max(s.x, s.y, s.z), r = new Batch(); r.merge(o, new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z))); r.size = s.multiplyScalar(k); return r; };
  const rexTurn = longAxis(P.fromModel(glb, 'tyrannosaurus_rex_skeleton')), rex = model('tyrannosaurus_rex_skeleton', 11.6, rexTurn + REX_FLIP); const rexMat = [...rex.parts.keys()][0]; Object.assign(rexMat, { roughness: 0.7, metalness: 0 }); rexMat.color.set('#ffe9cc');
  const PL = { x: 2.35, z0: -5.6, z1: 7.2 }, plinth = new THREE.Shape(); { const r = 0.8, x = PL.x, a = PL.z0, b = PL.z1; plinth.moveTo(-x + r, a); plinth.lineTo(x - r, a); plinth.absarc(x - r, a + r, r, -Math.PI / 2, 0); plinth.lineTo(x, b - r); plinth.absarc(x - r, b - r, r, 0, Math.PI / 2); plinth.lineTo(-x + r, b); plinth.absarc(-x + r, b - r, r, Math.PI / 2, Math.PI); plinth.lineTo(-x, a + r); plinth.absarc(-x + r, a + r, r, Math.PI, Math.PI * 1.5); }
  S.add(Q.base, new THREE.ExtrudeGeometry(plinth, { depth: 0.3, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 3 }), 0, 0.33, 0, Math.PI / 2); block(-PL.x - 0.5, PL.x + 0.5, PL.z0 - 0.5, PL.z1 + 0.5); S.merge(rex, at(0, 0.36, 0.8));
  for (const [x, z, h] of [[0, 1.5, 3.1], [0, 4, 3.1]]) S.add(M.iron, cyl(0.03, 0.035, h, 12), x, 0.36 + h / 2, z);
  const posts = []; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) posts.push([s * (PL.x + 0.55), PL.z0 - 0.5 + i * (PL.z1 - PL.z0 + 1) / 5]); posts.push([0, PL.z0 - 0.5], [0, PL.z1 + 0.5]); const post = new Batch(); post.add(M.brass, lathe([[0, 0], [0.16, 0], [0.16, 0.02], [0.05, 0.05], [0.024, 0.09], [0.024, 0.88], [0.045, 0.9], [0.05, 0.95], [0.02, 0.99], [0, 1]], 22)); 
  const allPosts = [...posts], rope = ([x0, z0], [x1, z1]) => { const p = []; for (let i = 0; i <= 8; i++) { const k = i / 8; p.push([x0 + (x1 - x0) * k, 0.9 - 0.2 * Math.sin(k * Math.PI), z0 + (z1 - z0) * k]); } S.add(Q.red, tube(p, 0.024, 18, 8)); };
  for (const s of [0, 6]) for (let i = 0; i < 5; i++) rope(posts[s + i], posts[s + i + 1]); rope(posts[0], posts[12]); rope(posts[12], posts[6]); rope(posts[5], posts[13]); rope(posts[13], posts[11]);
  // reading stands, like the ones in the picture
  const stand = (x, z, ry, text) => { const g = new THREE.Group(), b = new Batch(); b.add(M.iron, box(0.6, 0.015, 0.45), 0, 0.01, 0); for (const s of [-0.12, 0.12]) b.add(M.iron, cyl(0.016, 0.016, 0.95, 10), s, 0.48, 0); b.add(M.black, box(0.78, 0.02, 0.5), 0, 0.98, 0.02, 0.85); g.add(b.build()); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.46).rotateX(-Math.PI / 2), std({ map: drawTex(740, 460, (k, W, H2) => { k.fillStyle = '#f4eee0'; k.fillRect(0, 0, W, H2); const [head, ...more] = String(text).split('\n'); k.fillStyle = '#2c3a4e'; k.textAlign = 'center'; fit(k, head, W / 2, 110, W - 80, 60, SERIF, 1.1, 130); k.fillStyle = '#a8833f'; k.fillRect(W / 2 - 80, 170, 160, 4); k.fillStyle = '#2f2820'; fit(k, more.join('\n'), W / 2, 310, W - 70, 54, SERIF, 1.3, 240); }), roughness: 1 })); Object.assign(p.material, { emissiveMap: p.material.map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.3 }); p.position.set(0, 0.99, 0.031); p.rotation.x = 0.85; g.add(p); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); circles.push([x, z, 0.3]); };
  stand(1.5, 8.9, 0.12, content.museum?.sign || 'Tyrannosaurus rex'); stand(-4.6, 11.8, 0.5, 'The great hall\nlook up'); stand(11.2, -7.2, 0.7, 'Triceratops\nshown just as she was found,\nasleep in the sand for 66 million years'); stand(-10.6, -13.4, 2.2, 'The sculpture room\nplease don’t touch the horse');
  const leather = new Batch(); leather.add(M.black, soft(0.75, 0.16, 2.3, 0.05), 0, 0.42, 0); for (let i = -2; i <= 2; i++) leather.add(M.black, cyl(0.012, 0.012, 0.004, 10), 0, 0.502, i * 0.42); for (const s of [-1, 1]) { leather.add(M.steel, box(0.6, 0.03, 0.05), 0, 0.02, s * 0.85); for (const e of [-0.28, 0.28]) leather.add(M.steel, box(0.04, 0.34, 0.05), e, 0.18, s * 0.85); }
  const benches = [[0, 14.6], [0, -13.2]]; for (const [x, z] of benches) { S.merge(leather, at(x, 0, z)); block(x - 0.4, x + 0.4, z - 1.2, z + 1.2); }

  // ---------- sculptures and curiosities ----------
  const pedestal = (x, z, s = 0.6, h = 1) => { const b = new Batch(); b.add(Q.plinth, box(s + 0.16, 0.12, s + 0.16), 0, 0.06, 0); b.add(Q.plinth, box(s, h - 0.2, s), 0, h / 2, 0); b.add(Q.plinth, box(s + 0.12, 0.08, s + 0.12), 0, h - 0.04, 0); S.merge(b, at(x, 0, z)); circles.push([x, z, s * 0.62]); return h; };
  const onPed = (name, x, z, size, ry, s, h, along) => S.merge(model(name, size, along), at(x, pedestal(x, z, s, h), z, ry));
  onPed('marble_bust_01', -5.4, 16.6, 0.78, 0.9, 0.5, 1.15); onPed('horse_statue_01', 5.4, 16.6, 1.5, -0.8, 0.85, 0.95); onPed('gothic_statue', 5.3, -17.4, 2.3, -0.9, 1.5, 0.75); onPed('bronze_whale_statue', -5.3, -17.4, 1.7, 0.8, 1.1, 0.85);
  const clock = model('vintage_grandfather_clock_01', 2.5); S.merge(clock, at(-2.3 - 0.35, 0, Z - 0.32, Math.PI)); block(-3.1, -2.2, Z - 0.6, Z);
  // west room: sculptures; east room: fossils
  onPed('horse_statue_01', -14, -10.5, 2.5, 0.8, 1.5, 0.8); for (const [x, z, r] of [[-10.3, -5.4, 0.8], [-18.4, -4.9, 2.4], [-18.4, -16.1, 0.8]]) onPed('marble_bust_01', x, z, 0.8, r, 0.5, 1.15); onPed('antique_ceramic_vase_01', -10.2, -15.9, 0.95, 0, 0.6, 0.95); onPed('gothic_statue', -14, -15.7, 1.9, 0, 1.3, 0.6);
  const bench = P.fromModel(glb, 'painted_wooden_bench'); for (const [x, z, r] of [[-16.6, -7.4, 2.4], [-11.4, -8.2, -2.4]]) { S.merge(bench, at(x, 0, z, r, 1.15)); circles.push([x, z, 0.55]); }
  const trike = model('triceratops-horridus-marsh', 5.6, TRIKE_TURN), tm = [...trike.parts.keys()][0]; tm.metalness = 0; tm.roughness = Math.max(0.6, tm.roughness); // she's shown as she was found: lying on her side, half out of the sand
  const sand = new THREE.PlaneGeometry(3.5, 6.7, 60, 110).rotateX(-Math.PI / 2), sp = sand.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = sp.getZ(i), e = Math.max(Math.abs(x) / 1.75, Math.abs(z) / 3.35), hole = Math.exp(-(x * x) / 1.1 - (z * z) / 6); sp.setY(i, 0.2 + 0.07 * e ** 4 - hole * 0.07 + Math.sin(x * 5 + z * 2) * 0.012 + Math.sin(z * 7 - x * 3) * 0.01 + rnd(-0.008, 0.008)); } sand.computeVertexNormals();
  S.add(std({ color: '#c2a273', roughness: 1 }), sand, 14, 0, -10.4); for (const e of [-1, 1]) { S.add(M.oak, box(0.12, 0.34, 6.9), 14 + e * 1.78, 0.17, -10.4); S.add(M.oak, box(3.68, 0.34, 0.12), 14, 0.17, -10.4 + e * 3.4); }
  S.merge(trike, at(14, 0.13, -10.4)); for (const [x, z, c] of [[12.7, -12.6, Q.red], [15.3, -8.0, Q.red], [12.65, -9.1, M.cream]]) { S.add(M.oak, cyl(0.008, 0.008, 0.5, 6), x, 0.42, z); S.add(c, box(0.16, 0.1, 0.004), x + 0.08, 0.6, z); }
  for (const [x, z, a] of [[15.25, -12.4, 0.5], [15.35, -12.1, 0.9]]) { S.add(M.walnut, cyl(0.014, 0.018, 0.2, 10), x, 0.27, z, Math.PI / 2, a); S.add(M.cream, box(0.06, 0.02, 0.09), x + Math.sin(a) * 0.14, 0.27, z + Math.cos(a) * 0.14, 0, a); }
  block(12.3, 15.7, -13.7, -7.1);
  for (const x of [12.0, 16.0]) { const ps = [-13.9, -11.55, -9.2, -6.9].map(z => [x, z]); allPosts.push(...ps); for (let i = 0; i < 3; i++) rope(ps[i], ps[i + 1]); } rope([12, -6.9], [16, -6.9]); rope([12, -13.9], [16, -13.9]); scene.add(post.instances(allPosts.map(p => at(p[0], 0, p[1]))));
  // the two real fossil walls, behind glass
  const wallCase = (name, x, y, z, ry, size, along) => { let m = model(name, size, along), f = 0; for (const [, q] of m.geometries()) for (let i = 0; i < q.attributes.normal.count; i += 3) f += q.attributes.normal.getZ(i); if (f > 0) m = model(name, size, along + Math.PI); const s = m.size, g = new Batch(); g.add(M.black, box(s.x + 0.5, s.y + 0.5, 0.06), 0, 0, 0.03); g.merge(m, new THREE.Matrix4().makeTranslation(0, -s.y / 2, 0.07 + s.z / 2)); g.add(Q.gold, moulding(s.x + 0.5, s.y + 0.5, 0.1, s.z + 0.2)); g.add(M.glass, new THREE.PlaneGeometry(s.x + 0.45, s.y + 0.45), 0, 0, s.z + 0.16); N.merge(g, pose(x, y, z, ry)); };
  wallCase('museum_display_jurassic_fossils_mote', ROOM.x1 - 0.02, 2.35, -10.5, -Math.PI / 2, 6.4, JUR_TURN); wallCase('museum_display_cretaceous_fossils_mote', 14, 2.3, ROOM.z0 + 0.02, 0, 3.4, CRE_TURN);
  // glass cases with ammonites, eggs and little bones
  const spiral = (r, turns = 2.6) => { const b = new Batch(), n = 46; for (let i = 0; i < n; i++) { const k = i / n, a = k * turns * 6.283, q = r * (0.12 + 0.88 * Math.pow(k, 1.25)) * 0.72, w = r * 0.3 * (0.16 + 0.84 * k); b.add(Q.fossil || (Q.fossil = std({ color: '#a98a64', roughness: 0.6 })), ball(1, 9, 7), Math.cos(a) * q, w * 0.55, Math.sin(a) * q, 0, -a, 0, [w, w * 0.55, w * 0.42]); } return b; };
  const egg = new THREE.SphereGeometry(0.09, 18, 14).scale(1, 1.35, 1), am = [spiral(0.17), spiral(0.11), spiral(0.24)]; const eggM = std({ color: '#cbbfa6', roughness: 0.85, bumpMap: plasterBump, bumpScale: 3 });
  const showcase = (x, z, ry, fill) => { const b = new Batch(); b.add(M.walnut, box(1.5, 0.82, 0.72), 0, 0.41, 0); b.add(M.brass, box(1.54, 0.03, 0.76), 0, 0.835, 0); b.add(M.velvet, box(1.42, 0.02, 0.64), 0, 0.86, 0); for (const sx of [-0.74, 0.74]) for (const sz of [-0.35, 0.35]) b.add(M.brass, box(0.018, 0.45, 0.018), sx, 1.07, sz); b.add(M.glass, box(1.48, 0.44, 0.7), 0, 1.07, 0); for (const sz of [-0.35, 0.35]) b.add(M.brass, box(1.5, 0.018, 0.018), 0, 1.3, sz); for (const sx of [-0.74, 0.74]) b.add(M.brass, box(0.018, 0.018, 0.7), sx, 1.3, 0); fill(b); S.merge(b, at(x, 0, z, ry)); const c = Math.abs(Math.cos(ry)) > 0.7; block(x - (c ? 0.8 : 0.42), x + (c ? 0.8 : 0.42), z - (c ? 0.42 : 0.8), z + (c ? 0.42 : 0.8)); };
  const fossils = b => { b.merge(am[0], at(-0.42, 0.875, 0.05)); b.merge(am[1], at(-0.08, 0.875, -0.12, 1)); b.merge(am[2], at(0.36, 0.875, 0.02, 2)); b.merge(am[1], at(-0.06, 0.875, 0.17, 2)); }, eggs = b => { for (const [x, z, r] of [[-0.3, 0, 0.3], [-0.12, 0.1, 1.4], [-0.15, -0.12, 0.9], [0.05, 0, 0.2]]) b.add(eggM, egg, x, 0.965, z, r, r * 3, 1.3); b.merge(am[1], at(0.45, 0.875, 0.05, 0.5)); }, vase = model('antique_ceramic_vase_01', 0.38), vases = b => { b.merge(vase, at(-0.4, 0.87, 0)); b.merge(vase, at(0.05, 0.87, 0.02, 2)); b.merge(vase, at(0.45, 0.87, 0, 4)); };
  showcase(10.2, -15, Math.PI / 2, fossils); showcase(18, -4.9, 0, eggs); showcase(5.3, 11.2, Math.PI / 2, fossils); showcase(-5.3, 8.2, Math.PI / 2, vases); showcase(5.3, -5, Math.PI / 2, eggs);
  const chand = model('Chandelier_03', 1.7); for (const x of [-14]) N.merge(chand, at(x, ROOM.h - 1.75, -10.5)); for (const z of [12.5, -13.2]) { N.merge(chand, at(0, 8.3, z, 0, 1.5)); N.add(M.brass, cyl(0.012, 0.012, 1.8, 6), 0, 11.7, z); }
  // the front doors
  const dl = []; for (const s of [-1, 1]) { const b = new Batch(), w = 1.3; b.add(M.walnut, box(w, 3.5, 0.08), -s * w / 2, 1.75, 0); for (const [y, h] of [[0.75, 1.1], [2.35, 1.7]]) { b.add(M.walnut, box(w - 0.36, h, 0.12), -s * w / 2, y, 0); b.add(M.walnut, box(w - 0.6, h - 0.24, 0.15), -s * w / 2, y, 0); } b.add(M.brass, ball(0.05, 16, 12), -s * (w - 0.12), 1.45, -0.1); const g = b.build(false); g.position.set(s * 1.29, 0, Z + 0.08); scene.add(g); dl.push([g, s]); }
  let opening = 0; animated.push((t, dt) => { opening = Math.max(0, opening - dt * 0.5); for (const [g, s] of dl) g.rotation.y = -s * smooth(0, 1, Math.min(1, opening)) * 0.9; });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.45, 1.2) })); glow.position.set(0, 2, Z + 1.6); glow.rotation.y = Math.PI; scene.add(glow);
  const goOut = () => { opening = 1.6; ctx.goTo('hill'); }; usable(hitbox(2.5, 3.2, 0.2, 0, 1.6, Z + 0.05), 'click to go back out', goOut, 4);

  // the shiny floor: a soft mirror laid just over the stone
  if (settings.reflections !== false) { const mir = new Reflector(new THREE.PlaneGeometry(X * 2, Z * 2), { textureWidth: 960, textureHeight: 540, multisample: 0, clipBias: 0.002, shader: { name: 'softMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW; void main(){ vec2 uv = vUv.xy / vUv.w; vec3 v = cameraPosition - vW; float d = length(v), c = v.y / d; vec3 s = vec3(0.0); float n = 0.0; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - 0.5; for (int i = -3; i <= 3; i++) for (int k = -1; k <= 1; k++) { float w = 1.0 - abs(float(i)) * 0.2; s += min(texture2D(tDiffuse, uv + vec2(float(k) * 0.0035, (float(i) + j) * 0.0065)).rgb, vec3(3.0)) * w; n += w; } gl_FragColor = vec4(s / n, 0.13 + 0.5 * pow(1.0 - c, 3.5)); }` } });
    mir.material.transparent = true; mir.material.depthWrite = false; mir.rotation.x = -Math.PI / 2; mir.position.y = 0.006; mir.renderOrder = 2; scene.add(mir); const draw = mir.onBeforeRender; let n = 0; mir.onBeforeRender = (...a) => { if (n++ % 2 === 0) draw.apply(mir, a); }; }   // the mirror is soft, so every second frame is enough
  await pause(0.85, 'letting the visitors in…');

  // ---------- visitors: they stroll from picture to picture ----------
  const LIGHT = { body: [0.42, 0.52, 0.68], rim: [0.75, 0.95, 1.25], sun: [-0.35, 1, 0.3], solid: 0 };
  // places to stop: [x, z, which way to look]
  const stops = [...spots.hall.filter(s => Math.abs(s[0]) > 7).map(s => [s[0] - Math.sign(s[0]) * 2.1, s[2], Math.sign(s[0]) * Math.PI / 2]), ...[-3, 1, 5].flatMap(z => [[4.1, z, -Math.PI / 2], [-4.1, z, Math.PI / 2]]), [0.4, 9.2, Math.PI], [-1.1, 9.5, Math.PI], [5.1, -18.6 + 3.2, Math.PI], [-4.6, -15, Math.PI]];
  const taken = new Set(), side = p => p.group.position.x >= 0 ? 1 : -1;
  const look = (p, t) => { const o = p.pose; o.y = 0.925 + Math.sin(t * 1.3 + p.seed) * 0.004; const s = Math.sin(t * 0.4 + p.seed); o.sway = s * 0.03; o.side = -s * 0.03; o.tilt = Math.sin(t * 0.31 + p.seed) * 0.12; o.nod = p.up + Math.sin(t * 0.23 + p.seed) * 0.08; if (p.hands === 'back') { o.haL.set(0.05, 0.98, -0.19); o.haR.set(-0.05, 0.98, -0.19); } else if (p.hands === 'chin') { o.haR.set(-0.03, 1.4, 0.2); o.haL.set(-0.05, 1.12, 0.2); } else { o.haL.set(0.24, 0.86, 0.06); o.haR.set(-0.24, 0.86, 0.06); } };
  const stroll = (p, t, dt) => {
    if (!p.way) { if (p.at !== undefined) taken.delete(p.at); let n, k = 0; do { n = Math.floor(Math.random() * stops.length); } while (taken.has(n) && ++k < 30); p.at = n; taken.add(n); const [x, z] = stops[n], s = side(p), g = p.group.position; p.way = []; const lane = s * (4.0 + (p.seed % 1) * 0.5);
      if (Math.abs(g.z - z) > 1.5 || Math.sign(x) !== s) { p.way.push([lane, g.z]); if (x * s < 0) { const end = (g.z + z) / 2 > 0.8 ? 9.9 : -8.3; p.way.push([lane, end], [-lane, end], [-lane, z]); } else p.way.push([lane, z]); } p.way.push([x, z]); p.wait = 5 + Math.random() * 13; }
    if (p.way.length) { p.pose.nod = 0; p.pose.tilt = 0; if (walkTo(p, ...p.way[0], dt, p.pace)) p.way.shift(); return; }
    walkTo(p, p.group.position.x, p.group.position.z, dt); turnTo(p, stops[p.at][2], dt); look(p, t); p.wait -= dt; if (p.wait < 0) p.way = null; };
  const person = (kind, l, x, z, ry, act, scale = 1) => { const p = new Person(scene, kind, l, LIGHT); p.group.position.set(x, 0, z); p.group.rotation.y = ry; p.group.scale.setScalar(scale); p.act = act; p.up = -0.12; p.pace = rnd(0.6, 0.85); p.hands = ['back', 'chin', ''][people.length % 3]; people.push(p); return p; };
  const LOOKS = ['long', 'broad', 'bun']; for (let i = 0; i < 9; i++) { const s = stops[(i * 5 + 1) % stops.length], p = person('stand', LOOKS[i % 3], s[0], s[1], s[2], stroll); p.at = (i * 5 + 1) % stops.length; taken.add(p.at); p.way = []; p.wait = rnd(2, 12); }
  // a grown-up and a child, looking up at the T. rex
  const still = (p, t, dt) => { walkTo(p, p.group.position.x, p.group.position.z, dt); look(p, t); }, big = person('stand', 'broad', -0.75, 9.0, Math.PI, still), kid = person('stand', 'long', -0.2, 8.95, Math.PI, (p, t, dt) => { still(p, t, dt); const k = Math.max(0, Math.sin(t * 0.33)); p.pose.haR.set(-0.22 - k * 0.05, 0.86 + k * 0.75, 0.06 + k * 0.3); p.pose.haL.set(0.27, 1.0, 0.02); }, 0.64); big.hands = ''; big.up = -0.25; kid.up = -0.4;
  person('stand', 'bun', -16.6, -10.6, Math.PI / 2, still); person('stand', 'long', 11.0, -10.4, Math.PI / 2, still); person('stand', 'broad', -17.2, -15, -Math.PI / 2, still);
  const rest2 = (p, t) => { const o = p.pose; o.y = 0.57 + Math.sin(t * 1.3 + p.seed) * 0.004; o.lean = 0.02 + Math.sin(t * 0.2 + p.seed) * 0.03; o.nod = p.up + Math.sin(t * 0.27 + p.seed) * 0.1; o.tilt = Math.sin(t * 0.17 + p.seed) * 0.1; o.haL.set(0.12, 0.64, 0.3); o.haR.set(-0.12, 0.64, 0.3); };
  person('sit', 'long', 0.08, 14.2, Math.PI / 2, rest2); person('sit', 'bun', 0.08, 15.1, Math.PI / 2, rest2); person('sit', 'broad', -0.08, -13.6, -Math.PI / 2, rest2);

  // soft daylight falling from the windows, and dust
  const shaftM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; void main(){ float e=smoothstep(0.,.35,vUv.x)*smoothstep(1.,.65,vUv.x); gl_FragColor=vec4(vec3(.62,.82,1.)*e*pow(vUv.y,1.6)*.055,1.); }' });
  for (let b = 0; b < 6; b++) for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { const z = -Z + (b + 0.5) * BAY + k * 1.1, m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 9.5), shaftM); m.position.set(s * 4.7, 6.3, z); m.rotation.set(0, 0, s * -0.72 + 0, 'ZYX'); m.rotateY(Math.PI / 2 * 0.82); m.renderOrder = 20; scene.add(m); }
  { const pos = [], n = 700; for (let i = 0; i < n; i++) pos.push(rnd(-X, X), rnd(0.3, 9), rnd(-Z, Z)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ size: 0.013, color: '#dcecff', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }), p = new THREE.Points(g, m); scene.add(p); animated.push(t => { p.position.set(Math.sin(t * 0.07) * 0.4, Math.sin(t * 0.05) * 0.3, Math.cos(t * 0.06) * 0.4); }); }

  const rooms = [new THREE.Group(), new THREE.Group()]; for (const [b, cast] of [[S, true], [N, false]]) { scene.add(b.main.build(cast)); rooms[0].add(b.west.build(cast)); rooms[1].add(b.east.build(cast)); } scene.add(...rooms);
  await pause(0.94, 'opening the doors…');
  scene.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = 0.55; });
  const mir = scene.children.find(o => o.isReflector); if (mir) mir.visible = false; people.forEach(p => { p.group.visible = false; });
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(0.1, 100, target); cube.position.set(3.5, 3, 9); await ctx.warm(scene, 256); cube.update(ctx.renderer, scene); const pm = new THREE.PMREMGenerator(ctx.renderer); scene.environment = pm.fromCubemap(target.texture).texture; pm.dispose(); target.dispose(); if (mir) mir.visible = true; people.forEach(p => { p.group.visible = true; }); sky.shadow.needsUpdate = true;

  const cam = ctx.camera, dir = V(0, 0, 0), m = 0.4;
  return {
    name: 'museum', scene, exposure: 1.18, usables, obstacles: circles,
    spawn: () => ({ x: 0, z: Z - 2.2, yaw: 0 }),
    enter() { opening = 1.5; }, leave() {},
    groundY: () => 0,
    clamp(p) {
      for (const [x0, x1, z0, z1] of boxes) { const a = p.x - x0 + 0.32, b = x1 + 0.32 - p.x, c = p.z - z0 + 0.32, d = z1 + 0.32 - p.z; if (a > 0 && b > 0 && c > 0 && d > 0) { const k = Math.min(a, b, c, d); if (k === a) p.x -= a; else if (k === b) p.x += b; else if (k === c) p.z -= c; else p.z += d; } }
      const s = Math.sign(p.x) || 1, ax = Math.abs(p.x), gap = Math.abs(p.z - DOOR.z) < DOOR.w / 2 - 0.2;
      if (ax > ROOM.x0 - 0.15) { p.x = s * clamp(ax, gap ? 0 : ROOM.x0 + m, ROOM.x1 - m); p.z = clamp(p.z, ROOM.z0 + m, ROOM.z1 - m); }
      else if (ax > X - m) { if (Math.abs(p.z - DOOR.z) < DOOR.w / 2 + 0.3) p.z = clamp(p.z, DOOR.z - DOOR.w / 2 + 0.25, DOOR.z + DOOR.w / 2 - 0.25); else p.x = s * (X - m); }
      else if (p.z < -Z + m) { if (ax < half) { p.x = clamp(p.x, -half + m, half - m); p.z = Math.max(p.z, az + 0.6); } else p.z = -Z + m; }
      p.z = Math.min(p.z, Z - m);
    },
    
    update(t, dt) {
      for (const f of animated) f(t, dt); for (const p of people) p.update(t, dt, cam.position);
      const c = cam.position; rooms.forEach((g, i) => { const s = i ? 1 : -1; g.visible = c.x * s > 7.5 || (c.x * -s < 7.5 && Math.abs(c.z - DOOR.z) < 12); });
       
    },
  };
}
const REX_FLIP = 0, TRIKE_TURN = 0, JUR_TURN = Math.PI, CRE_TURN = Math.PI / 2;

// ---------- helpers ----------
// sorts pieces into the hall or a side room by where they stand, so a room you can't see isn't drawn
function zoned() { const z = { main: new Batch(), west: new Batch(), east: new Batch() }, of = x => x > 8.3 ? z.east : x < -8.3 ? z.west : z.main;
  z.add = (mat, geo, x = 0, ...a) => (of(x).add(mat, geo, x, ...a), z); z.addM = (mat, geo, m) => (of(m.elements[12]).addM(mat, geo, m), z); z.merge = (b, m) => (of(m.elements[12]).merge(b, m), z); return z; }
function longAxis(b) {   // how far to turn a model so its length runs north-south
  let xx = 0, zz = 0, xz = 0, mx = 0, mz = 0, n = 0; const all = b.geometries().map(p => p[1].attributes.position);
  for (const p of all) for (let i = 0; i < p.count; i += 5) { mx += p.getX(i); mz += p.getZ(i); n++; } mx /= n; mz /= n; for (const p of all) for (let i = 0; i < p.count; i += 5) { const x = p.getX(i) - mx, z = p.getZ(i) - mz; xx += x * x; zz += z * z; xz += x * z; }
  return -(0.5 * Math.atan2(2 * xz, zz - xx));
}
const PROFILE = [[0, 0.35], [0.06, 0.55], [0.14, 0.5], [0.22, 0.42], [0.42, 0.62], [0.6, 0.95], [0.72, 1], [0.84, 0.9], [0.9, 0.7], [1, 0.62], [1, 0]];
function moulding(w, h, f, depth) {   // a picture frame of any size, mitred at the corners
  const pos = [], uv = [], idx = []; for (let e = 0; e < 4; e++) { const len = e % 2 ? h : w; for (let i = 0; i < PROFILE.length; i++) { const [k, d] = PROFILE[i], a = w / 2 + k * f, b = h / 2 + k * f, c = [[-a, -b], [a, -b], [a, b], [-a, b]], p = c[e], q = c[(e + 1) % 4]; pos.push(p[0], p[1], d * depth, q[0], q[1], d * depth); uv.push(-k * f * 4, k, (len + k * f) * 4, k); if (i) { const n = pos.length / 3 - 4; idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function wrapTex(w, h, draw, rx, ry, color) { const t = drawTex(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (!color) t.colorSpace = THREE.NoColorSpace; return t; }
function carving() { return wrapTex(128, 128, (g, w, h) => { g.fillStyle = '#777'; g.fillRect(0, 0, w, h); for (let x = -32; x < 160; x += 32) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.ellipse(x + 16, 70, 11, 17, 0.5, 0, 7); g.stroke(); g.fillStyle = '#ddd'; g.beginPath(); g.arc(x, 70, 5, 0, 7); g.fill(); } for (let x = 4; x < 128; x += 8) { g.fillStyle = '#eee'; g.beginPath(); g.arc(x, 14, 3, 0, 7); g.fill(); } for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, 0.16)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); } }, 1, 1); }
function terrazzo() { return wrapTex(1024, 1024, (g, w, h) => { g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h); const c = ['#6d685f', '#a8a297', '#c2bbad', '#7f7264', '#9a8d80', '#5b5852', '#b3a08e']; for (let i = 0; i < 26000; i++) { g.fillStyle = c[Math.floor(rnd(0, 6.99))]; g.globalAlpha = rnd(0.35, 0.95); const r = rnd(0.8, 3.6); g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), r, r * rnd(0.5, 1), rnd(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = 'rgba(72,66,58,.85)'; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, 0.36, 0.36, true); }
function fitTex(im) { const k = Math.min(1, 1500 / Math.max(im.width, im.height)); return drawTex(Math.round(im.width * k), Math.round(im.height * k), (g, w, h) => g.drawImage(im, 0, 0, w, h)); }
function sample(g, w, h) { const r = g.createLinearGradient(0, 0, w, h); r.addColorStop(0, '#d8c3a0'); r.addColorStop(1, '#a98a66'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = '#4a3524'; g.textAlign = 'center'; g.font = `italic ${Math.round(w * 0.09)}px ${SERIF}`; g.fillText('your photo here', w / 2, h / 2); }
function fit(g, text, x, y, width, size, font, lead, height) {
  let lines; for (; size > 12; size -= 2) { g.font = `${size}px ${font}`; lines = []; for (const para of String(text).split('\n')) { let l = ''; for (const w of para.split(/\s+/)) { if (l && g.measureText(l + ' ' + w).width > width) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l); } if (lines.length * size * lead <= height && lines.every(l => g.measureText(l).width <= width)) break; }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * lead + size * 0.33));
}
function stainedGlass(g, w, h) {   // a sunrise over hills and water, in leaded glass
  const cx = w / 2, cy = h * 0.5, cols = ['#ffcf6b', '#ff9e57', '#f7785c', '#d95d78', '#8d64a8', '#4f77b8', '#3f9ab5']; g.fillStyle = '#2a4a78'; g.fillRect(0, 0, w, h); g.strokeStyle = '#15110e'; g.lineJoin = 'round';
  for (let r = 6; r >= 0; r--) for (let i = 0; i < 22; i++) { const a = Math.PI + i / 22 * Math.PI, b = a + Math.PI / 22, R = 110 + r * 78; g.fillStyle = shade(cols[r], rnd(-22, 22)); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, b); g.closePath(); g.fill(); g.lineWidth = 4; g.stroke(); }
  g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(cx, cy, 92, Math.PI, 0); g.fill(); g.lineWidth = 7; g.stroke();
  for (const [y, c, s] of [[cy, '#5e9a6a', 1], [cy + 70, '#3e7f63', 2.1], [cy + 150, '#2f6a78', 3.2]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, y - 34 * Math.sin(x / w * Math.PI * s + s) - 10); g.lineTo(w, h); g.fill(); g.lineWidth = 6; g.stroke(); }
  for (let y = cy + 200; y < h; y += 38) for (let x = -20; x < w; x += 76) { g.fillStyle = shade(['#3a86a5', '#5aa7b8', '#2f6f98', '#f0b25e'][Math.floor(rnd(0, 3.3))], rnd(-18, 18)); g.beginPath(); g.ellipse(x + rnd(0, 30), y, 46, 17, 0, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); }
  g.lineWidth = 9; for (const x of [w / 3, w * 2 / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (const y of [h * 0.25, h * 0.75]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.strokeRect(4, 4, w - 8, h - 8);
}
const shade = (hex, d) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return '#' + c.setHSL(o.h, o.s, clamp(o.l + d / 100 * 0.6, 0.05, 0.95)).getHexString(); };
function varnish(g, w, h) {   // brush marks, cracks and an old golden glaze
  for (let i = 0; i < 2600; i++) { const x = rnd(0, w), y = rnd(0, h); g.strokeStyle = `rgba(${rnd() > 0.5 ? '255,232,190' : '20,12,6'},${rnd(0.02, 0.09)})`; g.lineWidth = rnd(1, 4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-14, 14), y + rnd(-6, 6)); g.stroke(); }
  g.globalAlpha = 0.35; g.drawImage(g.canvas, 3, 2, w, h); g.drawImage(g.canvas, -3, -2, w, h); g.globalAlpha = 1; g.fillStyle = 'rgba(82,50,20,.24)'; g.fillRect(0, 0, w, h); const r = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.75); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(12,6,2,.6)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
}
// ---------- the other paintings (all made up): skies, seas, forests, flowers, fruit and quiet figures ----------
const grad = (g, w, h, ...c) => { const r = g.createLinearGradient(0, 0, 0, h); c.forEach((k, i) => r.addColorStop(i / (c.length - 1), k)); g.fillStyle = r; g.fillRect(0, 0, w, h); };
const daub = (g, x, y, r, c, n = 40, a = 0.5) => { for (let i = 0; i < n; i++) { const t = rnd(0, 6.28), k = Math.sqrt(rnd()) * r; g.fillStyle = shade(c, rnd(-16, 16)); g.globalAlpha = a; g.beginPath(); g.ellipse(x + Math.cos(t) * k, y + Math.sin(t) * k * 0.75, rnd(0.08, 0.24) * r, rnd(0.05, 0.16) * r, rnd(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1; };
const hills = (g, w, h, y, amp, c, f) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, y - Math.sin(x / w * 6 * f + f * 3) * amp - Math.sin(x / w * 17 * f) * amp * 0.3); g.lineTo(w, h); g.fill(); };
const oak = (g, x, y, s, c = '#3d4a22') => { g.strokeStyle = '#2a1b10'; g.lineWidth = s * 0.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.06, y - s * 0.4, x - s * 0.04, y - s * 0.75); g.stroke(); for (const [dx, dy, r] of [[-0.3, -0.75, 0.33], [0.28, -0.8, 0.35], [0, -1.05, 0.4], [-0.05, -0.75, 0.3]]) { daub(g, x + dx * s, y + dy * s, r * s, shade(c, -8), 60, 0.8); daub(g, x + (dx + 0.06) * s, y + (dy - 0.08) * s, r * s * 0.7, shade(c, 16), 34, 0.55); } };
const clouds = (g, w, y, n, c) => { for (let i = 0; i < n; i++) daub(g, rnd(0, w), y + rnd(-30, 30), rnd(30, 75), c, 30, 0.22); };
const PAINTERS = [
  (g, w, h) => { grad(g, w, h, '#54708c', '#c9a878', '#e8c98d', '#6a5a35'); clouds(g, w, 90, 9, '#f0d5a8'); hills(g, w, h, h * 0.55, 18, '#6f7a68', 1); hills(g, w, h, h * 0.68, 14, '#54602f', 1.6); g.fillStyle = '#b9b08c'; g.beginPath(); g.ellipse(w * 0.62, h * 0.8, 120, 16, 0, 0, 7); g.fill(); oak(g, w * 0.22, h * 0.86, 170); hills(g, w, h, h * 0.92, 8, '#33331a', 2.2); },
  (g, w, h) => { grad(g, w, h, '#39495c', '#8a94a0', '#d9c6a0', '#31505a', '#1d3338'); clouds(g, w, 80, 12, '#c9c4b8'); for (let i = 0; i < 90; i++) { const y = h * 0.62 + rnd(0, h * 0.38); g.strokeStyle = rnd() > 0.6 ? 'rgba(226,224,208,.5)' : 'rgba(16,38,46,.5)'; g.lineWidth = rnd(1, 4); const x = rnd(-20, w); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 9, x + 46, y); g.stroke(); } g.fillStyle = '#2b1c12'; g.beginPath(); g.moveTo(w * 0.38, h * 0.62); g.quadraticCurveTo(w * 0.5, h * 0.76, w * 0.66, h * 0.6); g.lineTo(w * 0.62, h * 0.7); g.lineTo(w * 0.42, h * 0.7); g.fill(); for (const [x, t, s] of [[0.44, 0.24, 34], [0.51, 0.16, 44], [0.58, 0.26, 32]]) { g.fillRect(w * x, h * t, 3, h * (0.64 - t)); g.fillStyle = '#e2d3b0'; for (const k of [0.04, 0.2]) { g.beginPath(); g.moveTo(w * x - s, h * (t + k)); g.quadraticCurveTo(w * x, h * (t + k + 0.02), w * x + s, h * (t + k)); g.quadraticCurveTo(w * x + s * 1.2, h * (t + k + 0.1), w * x + s, h * (t + k + 0.14)); g.lineTo(w * x - s, h * (t + k + 0.14)); g.fill(); } g.fillStyle = '#2b1c12'; } },
  Object.assign((g, w, h) => { grad(g, w, h, '#1c1712', '#2f261c', '#15100c'); g.fillStyle = '#3a2a1a'; g.fillRect(0, h * 0.8, w, h * 0.2); g.fillStyle = '#6d7f86'; g.beginPath(); g.ellipse(w / 2, h * 0.73, 54, 66, 0, 0, 7); g.fill(); g.fillRect(w / 2 - 24, h * 0.58, 48, 30); for (let i = 0; i < 34; i++) { const a = rnd(0, 6.28), k = Math.sqrt(rnd()) * 132, x = w / 2 + Math.cos(a) * k, y = h * 0.36 + Math.sin(a) * k * 0.95; daub(g, x, y, 25, '#3b5230', 10, 0.7); } for (let i = 0; i < 24; i++) { const a = rnd(0, 6.28), k = Math.sqrt(rnd()) * 118, x = w / 2 + Math.cos(a) * k, y = h * 0.36 + Math.sin(a) * k, c = ['#e6d3bd', '#c9737a', '#d99a5b', '#efe6d2', '#8f4a63'][i % 5], r = rnd(15, 29); for (let q = 0; q < 14; q++) { g.fillStyle = shade(c, rnd(-20, 14)); g.beginPath(); g.ellipse(x + Math.cos(q * 0.9) * r * (1 - q / 16) * 0.6, y + Math.sin(q * 0.9) * r * (1 - q / 16) * 0.6, r * 0.5, r * 0.34, q * 0.9, 0, 7); g.fill(); } } }, { w: 384, h: 480 }),
  (g, w, h) => { grad(g, w, h, '#1a1410', '#3a2c1e', '#1a120c'); g.fillStyle = '#5a3a20'; g.fillRect(0, h * 0.7, w, h * 0.3); g.fillStyle = '#d8cbb2'; g.beginPath(); g.moveTo(w * 0.2, h * 0.7); g.quadraticCurveTo(w * 0.35, h * 0.86, w * 0.5, h * 0.94); g.lineTo(w * 0.74, h * 0.86); g.lineTo(w * 0.7, h * 0.7); g.fill(); g.fillStyle = '#8a7a58'; g.beginPath(); g.ellipse(w * 0.5, h * 0.7, 112, 32, 0, 0, Math.PI); g.fill(); for (const [x, y, r, c] of [[0.36, 0.6, 32, '#a83a26'], [0.47, 0.54, 34, '#c9952f'], [0.59, 0.59, 32, '#7a8a34'], [0.53, 0.64, 28, '#b8522a'], [0.76, 0.74, 28, '#c2562c'], [0.24, 0.75, 26, '#a83a26']]) { const q = g.createRadialGradient(w * x - r * 0.35, h * y - r * 0.4, 2, w * x, h * y, r); q.addColorStop(0, shade(c, 38)); q.addColorStop(0.5, c); q.addColorStop(1, shade(c, -34)); g.fillStyle = q; g.beginPath(); g.arc(w * x, h * y, r, 0, 7); g.fill(); } for (let i = 0; i < 24; i++) { g.fillStyle = shade('#4b2a4a', rnd(-10, 22)); g.beginPath(); g.arc(w * 0.67 + rnd(-24, 24), h * 0.67 + rnd(-14, 34), 9, 0, 7); g.fill(); } },
  (g, w, h) => { grad(g, w, h, '#24303c', '#4c5f66', '#a9a07c', '#3a3a20'); for (let i = 0; i < 13; i++) { const x = i / 12 * w; oak(g, x, h * 0.8 + rnd(-6, 26), rnd(110, 190), i % 3 ? '#46562a' : '#7a5a24'); } g.fillStyle = '#b6a27a'; g.beginPath(); g.moveTo(w * 0.47, h * 0.7); g.quadraticCurveTo(w * 0.6, h * 0.84, w * 0.34, h); g.lineTo(w * 0.7, h); g.quadraticCurveTo(w * 0.68, h * 0.84, w * 0.51, h * 0.7); g.fill(); },
  (g, w, h) => { grad(g, w, h, '#6b7f94', '#b9b6ae', '#e4cfa6', '#5c6e74'); for (const [y, c, a] of [[0.5, '#8895a0', 90], [0.6, '#5f707c', 70]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 40) g.lineTo(x, h * y - (x / 40 % 2 ? a : a * 0.2) * rnd(0.6, 1.1)); g.lineTo(w, h); g.fill(); } g.fillStyle = '#6f8488'; g.fillRect(0, h * 0.68, w, h * 0.32); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(232,214,176,${rnd(0.05, 0.3)})`; g.fillRect(rnd(0, w), h * 0.68 + rnd(0, h * 0.3), rnd(20, 90), 2); } oak(g, w * 0.88, h * 0.98, 150); hills(g, w, h, h * 0.96, 8, '#26301c', 1.4); },
  (g, w, h) => { grad(g, w, h, '#16202e', '#33465c', '#5c6c74', '#141c20'); g.fillStyle = '#f0e6c4'; g.beginPath(); g.arc(w * 0.66, h * 0.26, 22, 0, 7); g.fill(); clouds(g, w, h * 0.3, 7, '#7c8b94'); hills(g, w, h, h * 0.66, 16, '#18222a', 1.2); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(240,230,196,${rnd(0.1, 0.5)})`; g.fillRect(w * 0.66 + rnd(-1, 1) * (8 + i), h * 0.72 + i * 2.4, rnd(8, 34), 2); } g.fillStyle = '#0e1316'; for (const [x, s] of [[0.12, 40], [0.24, 54], [0.36, 34]]) { g.fillRect(w * x, h * 0.66 - s * 0.5, s, s * 0.6); g.beginPath(); g.moveTo(w * x - 5, h * 0.66 - s * 0.5); g.lineTo(w * x + s / 2, h * 0.66 - s); g.lineTo(w * x + s + 5, h * 0.66 - s * 0.5); g.fill(); g.fillStyle = '#ffb347'; g.fillRect(w * x + s * 0.4, h * 0.66 - s * 0.3, 6, 8); g.fillStyle = '#0e1316'; } },
  (g, w, h) => { grad(g, w, h, '#8fa6b8', '#d8d2bd', '#c9b06a', '#8a7a34'); clouds(g, w, 70, 8, '#f3ead6'); hills(g, w, h, h * 0.56, 10, '#7d8a5a', 1.3); for (let i = 0; i < 1500; i++) { const y = h * 0.6 + rnd() ** 0.6 * h * 0.4; g.strokeStyle = shade('#c9a540', rnd(-24, 20)); g.lineWidth = 1.6; const x = rnd(0, w); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-3, 5), y - (y / h) * 26); g.stroke(); } for (let i = 0; i < 60; i++) { g.fillStyle = '#b5342a'; g.beginPath(); g.arc(rnd(0, w), h * 0.66 + rnd(0, h * 0.32), rnd(2, 5), 0, 7); g.fill(); } oak(g, w * 0.74, h * 0.64, 90); },
  Object.assign((g, w, h) => { grad(g, w, h, '#2c2119', '#57432d', '#2a1c12'); g.fillStyle = '#d8b878'; g.fillRect(w * 0.12, h * 0.12, w * 0.4, h * 0.44); const q = g.createLinearGradient(0, h * 0.12, 0, h * 0.56); q.addColorStop(0, '#9fb6c4'); q.addColorStop(1, '#e8d09a'); g.fillStyle = q; g.fillRect(w * 0.15, h * 0.14, w * 0.34, h * 0.4); g.fillStyle = '#4a3420'; g.fillRect(w * 0.31, h * 0.12, 7, h * 0.44); g.fillRect(w * 0.12, h * 0.32, w * 0.4, 7); g.fillStyle = 'rgba(240,208,140,.22)'; g.beginPath(); g.moveTo(w * 0.15, h * 0.14); g.lineTo(w * 0.49, h * 0.14); g.lineTo(w * 0.95, h); g.lineTo(w * 0.45, h); g.fill(); g.fillStyle = '#3a2415'; g.fillRect(w * 0.42, h * 0.72, w * 0.5, 12); g.fillRect(w * 0.47, h * 0.72, 10, h * 0.28); g.fillRect(w * 0.85, h * 0.72, 10, h * 0.28); g.fillStyle = '#7f9aa0'; g.beginPath(); g.ellipse(w * 0.62, h * 0.66, 22, 30, 0, 0, 7); g.fill(); daub(g, w * 0.62, h * 0.52, 52, '#5a7038', 50, 0.8); for (let i = 0; i < 9; i++) daub(g, w * 0.62 + rnd(-40, 40), h * 0.52 + rnd(-32, 26), 13, '#e9d6c0', 12, 0.8); }, { w: 384, h: 480 }),
];
