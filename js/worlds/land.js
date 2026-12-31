// =====================================================================
//  THE LAND BELOW THE HILL
//  forests, villages, windmills and tulip fields, a little train going
//  round, a fair with a Ferris wheel, a lighthouse and ships on the lake,
//  hot-air balloons, birds, and cloud shadows drifting over it all.
//  The 3D models are in models/ (see CREDITS.txt for who made them).
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SETTINGS } from '../settings.js';

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry(424242);
const rr = (a, b) => a + rnd() * (b - a);
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const TAU = Math.PI * 2;
// everything down here is drawn larger than life, so it reads well from the hilltop 300 m up
const S = 2.3;
// smooth value noise (0..1) for placing woods
function vhash(i, j) { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (vhash(i, j) * (1 - u) + vhash(i + 1, j) * u) * (1 - v) + (vhash(i, j + 1) * (1 - u) + vhash(i + 1, j + 1) * u) * v; }
const vfbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.3, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3 + 2.2) * 0.15;

let H;                     // things the hill shares with us (scene, terrain height, haze...)
const updates = [];        // functions to run every frame
// circles where nothing else should go (houses, fields, the fair...), kept in a grid so checks are fast
const CELL = 100, blockGrid = new Map();
const blocked = { push([x, z, r]) {
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
    const key = i * 100000 + j; if (!blockGrid.has(key)) blockGrid.set(key, []); blockGrid.get(key).push([x, z, r]);
  } } };
const PAD_MAX = 10;
function isBlocked(x, z, pad = 0) {
  const list = blockGrid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
  if (list && list.some(([bx, bz, br]) => (x - bx) ** 2 + (z - bz) ** 2 < (br + pad) ** 2)) return true;
  if (pad > 0) for (const [dx, dz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
    const l2 = blockGrid.get(Math.floor((x + dx) / CELL) * 100000 + Math.floor((z + dz) / CELL));
    if (l2 && l2 !== list && l2.some(([bx, bz, br]) => (x - bx) ** 2 + (z - bz) ** 2 < (br + pad) ** 2)) return true;
  }
  return false;
}
const ground = (x, z) => H.groundAt(x, z);
const dry = (x, z) => H.waterAmount(x, z) < 0.03 && ground(x, z) > 2;

// ---------------------------------------------------------------------
//  helpers for the models
// ---------------------------------------------------------------------
const loader = new GLTFLoader();
async function load(name) { return loader.loadAsync(`models/${name}.glb`); }

// every model material gets the dreamy haze, the cloud shadows and the sky light
function prep(root, fn) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (m.userData.prepped) return;
      m.userData.prepped = true;
      m.fog = true;
      if ('envMapIntensity' in m) m.envMapIntensity = SETTINGS.skyLight;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => { sh.uniforms.uFogSun = H.fogU.uFogSun; sh.uniforms.uFogTime = H.fogU.uFogTime; if (prev) prev.call(m, sh, r); };
      if (fn) fn(m, o);
    });
  });
  return root;
}

// a copy of one part of a model, with its origin at the bottom centre
function extract(root, name, skinned = false) {
  root.updateMatrixWorld(true);
  const src = name ? root.getObjectByName(name) : root;
  const obj = skinned ? SkeletonUtils.clone(src) : src.clone(true);
  const holder = new THREE.Group(); holder.add(obj);
  if (src !== root) src.matrixWorld.decompose(obj.position, obj.quaternion, obj.scale);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  obj.position.x -= (box.min.x + box.max.x) / 2; obj.position.z -= (box.min.z + box.max.z) / 2; obj.position.y -= box.min.y;
  holder.userData.size = box.getSize(new THREE.Vector3());
  return holder;
}
// scale a holder from extract() to a height in metres
function fitHeight(holder, h) { holder.scale.setScalar(h / holder.userData.size.y); return holder; }

// turn a part of a model into plain geometry pieces (one per material), for drawing many copies at once
function pieces(root, name) {
  root.updateMatrixWorld(true);
  const node = root.getObjectByName(name);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const byMat = new Map();
  node.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (o.material.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));
    if (!o.material.vertexColors && g.attributes.color) g.deleteAttribute('color');
    if (g.attributes.color && g.attributes.color.itemSize === 3) {   // all colours as RGBA, so pieces can be joined
      const c3 = g.attributes.color, c4 = new Float32Array(c3.count * 4);
      for (let i = 0; i < c3.count; i++) { c4[i * 4] = c3.getX(i); c4[i * 4 + 1] = c3.getY(i); c4[i * 4 + 2] = c3.getZ(i); c4[i * 4 + 3] = 1; }
      g.setAttribute('color', new THREE.BufferAttribute(c4, 4));
    }
    if (g.attributes.color && g.attributes.color.normalized) {   // plain floats, so pieces can be joined
      const c = g.attributes.color, f = new Float32Array(c.count * 4);
      for (let i = 0; i < c.count; i++) { f[i * 4] = c.getX(i); f[i * 4 + 1] = c.getY(i); f[i * 4 + 2] = c.getZ(i); f[i * 4 + 3] = c.getW(i); }
      g.setAttribute('color', new THREE.BufferAttribute(f, 4));
    }
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g.index ? g : g);
  });
  const out = [];
  for (const [mat, geos] of byMat) out.push({ geo: geos.length > 1 ? mergeGeometries(geos) : geos[0], mat });
  return out;
}

// draw many copies of one set of pieces. items: [{ m: Matrix4, color?: Color, colorMats?: Set of material names }]
function instances(parts, items, { tintNames = null } = {}) {
  if (!items.length) return [];
  return parts.map(({ geo, mat }) => {
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    const tint = tintNames && tintNames.some(n => mat.name.includes(n));
    items.forEach((it, i) => { im.setMatrixAt(i, it.m); if (tint || (!tintNames && it.color)) im.setColorAt(i, it.color || new THREE.Color(1, 1, 1)); });
    im.computeBoundingSphere();
    H.scene.add(im);
    return im;
  });
}
const M4 = (x, y, z, ry = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// =====================================================================
//  the map: where everything goes (the hill is at 0,0; you first look towards -z)
// =====================================================================
const FAIR = [-760, -560];
const LIGHTHOUSE = [130, -1160];
const VILLAGES = [
  { at: [720, -800], n: 24, r: 120 },
  { at: [-1250, -330], n: 20, r: 110 },
  { at: [1350, 320], n: 22, r: 115 },
  { at: [-560, 1150], n: 18, r: 100 },
  { at: [1000, 1450], n: 16, r: 95 },
  { at: [-1750, 900], n: 16, r: 100 },
  { at: [2300, -900], n: 18, r: 110 },
  { at: [-2100, -1700], n: 14, r: 90 },
];
const WINDMILLS = [[1080, -420], [-1100, -880], [380, 960], [1900, -250], [-1500, 380]];
const trackR = a => 640 + 70 * Math.sin(3 * a + 1) + 30 * Math.sin(5 * a + 2);

// =====================================================================
//  fields: tulips, wheat, lavender, sunflowers... draped over the ground
// =====================================================================
const FIELD_TYPES = {
  tulipRed: ['#c8323a', '#4f7a34', 7], tulipPink: ['#e77fa3', '#4f7a34', 7], tulipYellow: ['#f0c419', '#567d33', 7], tulipWhite: ['#f4efe6', '#4f7a34', 7],
  tulipOrange: ['#ec7a2c', '#4f7a34', 7], lavender: ['#8b78c2', '#5d7a48', 9], wheat: ['#d9b45a', '#c39a44', 14], green: ['#7da344', '#5f8a35', 10],
  sunflower: ['#f2c12e', '#5b7c2e', 8], plowed: ['#8a6a4a', '#6f5238', 12],
};
const fieldTex = {};
function getFieldTex(type) {
  if (fieldTex[type]) return fieldTex[type];
  const [a, b, rows] = FIELD_TYPES[type];
  fieldTex[type] = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = b; g.fillRect(0, 0, w, h);
    const rowH = h / rows;
    for (let i = 0; i < rows; i++) {
      g.fillStyle = a; g.fillRect(0, i * rowH + rowH * 0.18, w, rowH * 0.64);
      for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rr(0.04, 0.12)})`; g.fillRect(rnd() * w, i * rowH + rnd() * rowH, rr(1, 3), rr(1, 3)); }
    }
  });
  return fieldTex[type];
}
const fields = [];
function addField(cx, cz, w, d, ang, type) {
  // keep fields on dry land
  for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const x = cx + Math.cos(ang) * u * w - Math.sin(ang) * v * d, z = cz + Math.sin(ang) * u * w + Math.cos(ang) * v * d;
    if (!dry(x, z) || isBlocked(x, z)) return false;
  }
  fields.push({ cx, cz, w, d, ang, type });
  blocked.push([cx, cz, Math.hypot(w, d) / 2 * 0.95]);
  return true;
}
function buildFields() {
  const byType = {};
  for (const f of fields) (byType[f.type] = byType[f.type] || []).push(f);
  for (const type in byType) {
    const geos = byType[type].map(f => {
      const nx = Math.max(2, Math.round(f.w / 12)), nz = Math.max(2, Math.round(f.d / 12));
      const g = new THREE.PlaneGeometry(f.w, f.d, nx, nz); g.rotateX(-Math.PI / 2); g.rotateY(-f.ang);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + f.cx, z = p.getZ(i) + f.cz;
        p.setXYZ(i, x, ground(x, z) + 0.35, z);
        uv.setXY(i, uv.getX(i) * f.w / 30, uv.getY(i) * f.d / 30);
      }
      g.computeVertexNormals();
      return g;
    });
    const mat = H.std({ map: getFieldTex(type), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    H.scene.add(new THREE.Mesh(mergeGeometries(geos), mat));
  }
  // round hay bales on the wheat fields
  const straw = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#d6b264'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.strokeStyle = pick(['#e8c97c', '#b8913f', '#caa556', '#f0d68e']); g.lineWidth = 1; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + rr(-6, 6), y + rr(-2, 2)); g.stroke(); }
  });
  const baleGeo = new THREE.CylinderGeometry(1, 1, 1.5, 16, 1); baleGeo.rotateZ(Math.PI / 2);
  const bales = [];
  for (const f of fields) if (f.type === 'wheat') {
    const n = Math.floor(rr(5, 14));
    for (let i = 0; i < n; i++) {
      const u = rr(-0.42, 0.42) * f.w, v = rr(-0.42, 0.42) * f.d;
      const x = f.cx + Math.cos(f.ang) * u - Math.sin(f.ang) * v, z = f.cz + Math.sin(f.ang) * u + Math.cos(f.ang) * v;
      bales.push({ m: M4(x, ground(x, z) + 0.95, z, rr(0, TAU), rr(0.85, 1.05)) });
    }
  }
  instances([{ geo: baleGeo, mat: H.std({ map: straw, roughness: 1 }) }], bales);
}

// =====================================================================
//  trees: real 3D trees near the villages, and thousands of cut-outs further off
// =====================================================================
const TREE_MODELS = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3'];
let natureGltf;

// draws each tree model once into a picture (with the same light as the scene), so far trees can be flat cut-outs
function bakeImpostors() {
  const TILE = 256, COLS = 4, ROWS = 2;
  const rt = new THREE.WebGLRenderTarget(TILE * COLS, TILE * ROWS, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
  const sc = new THREE.Scene();
  sc.environment = H.scene.environment;
  const sun = new THREE.DirectionalLight(H.sun.color, H.sun.intensity);
  sc.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const r = H.renderer;
  const oldTarget = r.getRenderTarget(), oldColor = r.getClearColor(new THREE.Color()), oldAlpha = r.getClearAlpha(), oldAuto = r.autoClear;
  r.setRenderTarget(rt); r.setClearColor(new THREE.Color(0.05, 0.08, 0.035), 0); r.clear();
  r.autoClear = false;
  const tiles = [];
  const el = THREE.MathUtils.degToRad(14);          // seen from a little above, like from the hill
  TREE_MODELS.forEach((name, i) => {
    const tree = extract(natureGltf.scene, name);
    tree.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
    tree.traverse(o => { if (o.isMesh) { o.material.envMapIntensity = SETTINGS.skyLight; o.material.fog = false; } });
    sc.add(tree);
    const size = tree.userData.size, W = Math.max(size.x, size.z) * 1.04, Ht = size.y * 1.04;
    const d = 60;
    cam.position.set(0, size.y * 0.5 + Math.sin(el) * d, Math.cos(el) * d);
    cam.lookAt(0, size.y * 0.5, 0);
    const halfH = (Ht * Math.cos(el) + W * Math.sin(el)) / 2;
    cam.left = -W / 2; cam.right = W / 2; cam.top = halfH; cam.bottom = -halfH; cam.updateProjectionMatrix();
    // light from the scene's sun, as seen from this side
    sun.position.copy(H.sunDir).multiplyScalar(50); sun.target.position.set(0, 0, 0);
    const col = i % COLS, row = Math.floor(i / COLS);
    r.setViewport(col * TILE, row * TILE, TILE, TILE);
    r.setScissor(col * TILE, row * TILE, TILE, TILE); r.setScissorTest(true);
    r.render(sc, cam);
    sc.remove(tree);
    tiles.push(new THREE.Vector4(W, halfH * 2, size.y * 0.5 - halfH / Math.cos(el) * 0 - halfH, 0));
  });
  r.setScissorTest(false); r.setScissor(0, 0, r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio()); r.setRenderTarget(oldTarget); r.setClearColor(oldColor, oldAlpha); r.autoClear = oldAuto;
  r.setViewport(0, 0, r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio());
  return { tex: rt.texture, tiles, COLS, ROWS };
}

function buildForest(imp) {
  const n = SETTINGS.forestTrees;
  const pos = new Float32Array(n * 4), info = new Float32Array(n * 2);
  let k = 0, tries = 0;
  while (k < n && tries < n * 12) {
    tries++;
    const a = rnd() * TAU, d = 420 + Math.pow(rnd(), 0.8) * 4200;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    // woods grow in big soft patches, thinning out far away and up the mountains
    const patch = vfbm(x * 0.0018 + 3.3, z * 0.0018);
    if (patch < 0.5 + rnd() * 0.06) continue;
    if (!dry(x, z) || isBlocked(x, z, 8)) continue;
    const y = ground(x, z);
    if (y > 300) continue;
    if (Math.abs(Math.hypot(x, z) - trackR(Math.atan2(z, x))) < 24) continue;
    const type = Math.floor(rnd() * imp.tiles.length);
    pos.set([x, y - 0.6, z, rr(2.1, 3.3) * (type >= 5 ? 1.15 : 1)], k * 4);
    info.set([type, rnd()], k * 2);
    k++;
  }
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  geo.index = quad.index; geo.attributes.position = quad.attributes.position; geo.attributes.uv = quad.attributes.uv;
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos.subarray(0, k * 4), 4));
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info.subarray(0, k * 2), 2));
  geo.instanceCount = k;
  const mat = new THREE.ShaderMaterial({
    uniforms: { tImp: { value: imp.tex }, uTiles: { value: imp.tiles }, uGrid: { value: new THREE.Vector2(imp.COLS, imp.ROWS) }, ...H.fogU },
    vertexShader: `
      attribute vec4 aPos; attribute vec2 aInfo; uniform vec4 uTiles[8]; uniform vec2 uGrid;
      varying vec2 vUv; varying vec3 vW; varying float vShade;
      void main() {
        vec4 tile = uTiles[int(aInfo.x + 0.5)];
        vec3 toCam = cameraPosition - aPos.xyz; toCam.y = 0.0;
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
        vec3 w = aPos.xyz + right * position.x * tile.x * aPos.w + vec3(0.0, 1.0, 0.0) * (position.y * tile.y + 0.0) * aPos.w;
        vW = w;
        float u = aInfo.y > 0.5 ? uv.x : 1.0 - uv.x;
        vUv = (vec2(mod(aInfo.x, uGrid.x), floor(aInfo.x / uGrid.x)) + vec2(u, uv.y)) / uGrid;
        vShade = 0.82 + 0.3 * fract(aInfo.y * 7.31);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tImp; varying vec2 vUv; varying vec3 vW; varying float vShade;
      ${H.FOG_GLSL}
      void main() {
        vec4 c = texture2D(tImp, vUv);
        if (c.a < 0.5) discard;
        vec3 col = c.rgb / max(c.a, 0.001) * vShade;
        col = dreamFog(col, vW);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  H.scene.add(mesh);
}

// full 3D trees, placed around a point
const nearTrees = [];   // [x, z, scale, model]
function treesAround(cx, cz, r, n, models = TREE_MODELS, minD = 15) {
  let placed = 0;
  for (let t = 0; t < n * 8 && placed < n; t++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!dry(x, z) || isBlocked(x, z, 2)) continue;
    if (nearTrees.some(([tx, tz]) => (tx - x) ** 2 + (tz - z) ** 2 < minD * minD)) continue;
    nearTrees.push([x, z, rr(2.1, 3.1), pick(models)]);
    placed++;
  }
}
function buildNearTrees() {
  for (const name of [...TREE_MODELS, 'Bush_Common', 'Bush_Common_Flowers']) {
    const list = nearTrees.filter(t => t[3] === name);
    if (!list.length) continue;
    const parts = pieces(natureGltf.scene, name);
    instances(parts, list.map(([x, z, s]) => ({ m: M4(x, ground(x, z) - 0.2, z, rr(0, TAU), s, s * rr(0.9, 1.15)) })));
  }
}

// =====================================================================
//  villages, built from the medieval kit's walls, roofs and windows
// =====================================================================
const WALL_COLORS = ['#fff6e6', '#f7e8d0', '#f3dcc4', '#efe3cf', '#fde9e4', '#e8eef2', '#f6efd9', '#efd9b8'];
const ROOF_COLORS = ['#ffffff', '#ffffff', '#e8b0a0', '#c98f80', '#b9c4cc', '#9fb0bc', '#d6a58c', '#ffd2b8'];
function buildVillages(villageGltf) {
  const P = name => pieces(villageGltf.scene, name);
  const kit = {};
  for (const n of ['Wall_Plaster_Straight', 'Wall_Plaster_Window_Wide_Round', 'Wall_Plaster_Window_Thin_Round', 'Wall_Plaster_Door_Round', 'Wall_Plaster_WoodGrid',
    'Wall_UnevenBrick_Straight', 'Wall_UnevenBrick_Window_Wide_Round', 'Wall_UnevenBrick_Door_Round', 'Corner_Exterior_Wood',
    'Roof_RoundTiles_4x4', 'Roof_RoundTiles_4x6', 'Roof_RoundTiles_6x6', 'Roof_RoundTiles_6x8', 'Roof_Front_Brick4', 'Roof_Front_Brick6', 'Prop_Chimney', 'Prop_Wagon', 'Prop_Crate',
    'Prop_WoodenFence_Single', 'Prop_Vine1', 'Prop_Vine4', 'Window_Wide_Round1', 'Window_Thin_Round1', 'Door_1_Round', 'WindowShutters_Wide_Round_Open', 'WindowShutters_Thin_Round_Open']) kit[n] = { parts: P(n), items: [] };
  const put = (name, m, color) => kit[name].items.push({ m, color });
  const tmp = new THREE.Matrix4();

  function house(hx, hz, ang, w, d, floors, brick) {
    const base = M4(hx, ground(hx, hz) - 0.3, hz, ang, S);
    const wallCol = new THREE.Color(pick(WALL_COLORS)), roofCol = new THREE.Color(pick(ROOF_COLORS));
    const local = (x, y, z, ry) => new THREE.Matrix4().multiplyMatrices(base, M4(x, y, z, ry));
    const sides = [[0, d / 2, 0, w], [Math.PI, -d / 2, 0, w], [-Math.PI / 2, 0, -w / 2, d], [Math.PI / 2, 0, w / 2, d]];   // [rotation, z, x, length]
    let doorDone = false;
    for (let f = 0; f < floors; f++) {
      const y = f * 3;
      sides.forEach(([ry, sz, sx, len], si) => {
        const n = len / 2;
        for (let k = 0; k < n; k++) {
          const off = -len / 2 + 1 + k * 2;
          const x = sx + Math.cos(ry) * off, z = sz - Math.sin(ry) * off;
          let kind = 'Straight';
          if (f === 0 && si === 0 && !doorDone && k === Math.floor(n / 2)) { kind = 'Door_Round'; doorDone = true; }
          else if (rnd() < 0.55) kind = rnd() < 0.6 ? 'Window_Wide_Round' : 'Window_Thin_Round';
          else if (!brick && f > 0 && rnd() < 0.5) kind = 'WoodGrid';
          const name = `Wall_${brick && f === 0 ? 'UnevenBrick' : 'Plaster'}_${kind}`;
          const wallName = kit[name] ? name : `Wall_Plaster_${kind}`;
          put(wallName, local(x, y, z, ry), wallCol);
          if (kind === 'Window_Wide_Round') { put('Window_Wide_Round1', local(x, y, z, ry)); if (rnd() < 0.6) put('WindowShutters_Wide_Round_Open', local(x, y, z, ry)); }
          if (kind === 'Window_Thin_Round') { put('Window_Thin_Round1', local(x, y, z, ry)); if (rnd() < 0.5) put('WindowShutters_Thin_Round_Open', local(x, y, z, ry)); }
          if (kind === 'Door_Round') put('Door_1_Round', local(x - Math.cos(ry) * 0.53, y, z + Math.sin(ry) * 0.53, ry));
        }
      });
      for (const [cx, cz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) put('Corner_Exterior_Wood', local(cx, y, cz, 0));
    }
    const top = floors * 3;
    const roof = `Roof_RoundTiles_${w}x${d}`;
    put(roof, local(0, top, 0, 0), roofCol);
    const gable = `Roof_Front_Brick${w}`;
    put(gable, local(0, top, d / 2, 0), wallCol); put(gable, local(0, top, -d / 2, Math.PI), wallCol);
    if (rnd() < 0.6) put('Prop_Chimney', local(w * 0.25 * (rnd() < 0.5 ? 1 : -1), top + 0.6, d * 0.2, 0));
    if (rnd() < 0.35) put(rnd() < 0.5 ? 'Prop_Vine1' : 'Prop_Vine4', local(rr(-w / 2 + 1, w / 2 - 1), top - 0.2, d / 2 + 0.12, 0));
  }

  for (const v of VILLAGES) {
    const [vx, vz] = v.at;
    const streetAng = rr(0, TAU);
    const placed = [];
    v.r *= 1.6;
    for (let t = 0; t < v.n * 10 && placed.length < v.n; t++) {
      // houses line up along two crossing streets, with some scattered around
      const along = rr(-1, 1) * v.r, side = (rnd() < 0.5 ? -1 : 1) * rr(11, 17) * S + (rnd() < 0.3 ? rr(-40, 40) * S : 0);
      const cross = rnd() < 0.45;
      const sa = streetAng + (cross ? Math.PI / 2 : 0);
      const x = vx + Math.cos(sa) * along - Math.sin(sa) * side, z = vz + Math.sin(sa) * along + Math.cos(sa) * side;
      if (!dry(x, z) || isBlocked(x, z, 4)) continue;
      if (Math.abs(Math.hypot(x, z) - trackR(Math.atan2(z, x))) < 40) continue;
      if (placed.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < (13 * S) ** 2)) continue;
      const [w, d] = pick([[4, 4], [4, 6], [4, 6], [6, 6], [6, 8]]);
      // the front faces the street
      const face = (side > 0 ? Math.PI - sa : -sa) + rr(-0.06, 0.06);
      house(x, z, face, w, d, rnd() < 0.55 ? 2 : 1, rnd() < 0.3);
      placed.push([x, z]);
      blocked.push([x, z, 8 * S]);
    }
    // carts, crates and garden fences
    for (let i = 0; i < 3; i++) {
      const along = rr(-0.8, 0.8) * v.r, x = vx + Math.cos(streetAng) * along, z = vz + Math.sin(streetAng) * along;
      if (dry(x, z)) put('Prop_Wagon', M4(x, ground(x, z), z, -streetAng + rr(-0.3, 0.3), 1.2 * S));
    }
    for (let i = 0; i < 10; i++) {
      const [px, pz] = pick(placed.length ? placed : [[vx, vz]]);
      const x = px + rr(-6, 6) * S, z = pz + rr(-6, 6) * S;
      if (dry(x, z)) put('Prop_Crate', M4(x, ground(x, z), z, rr(0, TAU), rr(0.9, 1.3) * S));
    }
    for (let i = 0; i < 6 && placed.length; i++) {
      const [px, pz] = pick(placed), a0 = rr(0, TAU);
      for (let k = 0; k < 6; k++) { const a = a0 + k * 0.23, x = px + Math.cos(a) * 9 * S, z = pz + Math.sin(a) * 9 * S; if (dry(x, z)) put('Prop_WoodenFence_Single', M4(x, ground(x, z), z, -a + Math.PI / 2, S)); }
    }
    blocked.push([vx, vz, v.r * 0.75]);
    // trees, bushes and fields around the village
    treesAround(vx, vz, v.r * 1.4, 30);
    for (let i = 0; i < 30; i++) { const a = rnd() * TAU, d = rr(8, v.r), x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d; if (dry(x, z) && !placed.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < (7 * S) ** 2)) nearTrees.push([x, z, rr(1, 1.6) * S, rnd() < 0.5 ? 'Bush_Common_Flowers' : 'Bush_Common']); }
    for (let i = 0; i < 9; i++) {
      const a = rnd() * TAU, d = v.r * rr(1.2, 2.2);
      addField(vx + Math.cos(a) * d, vz + Math.sin(a) * d, rr(110, 260), rr(70, 170), a + rr(-0.3, 0.3), pick(['wheat', 'wheat', 'green', 'sunflower', 'plowed', 'lavender', 'tulipRed', 'tulipPink', 'tulipYellow']));
    }
  }
  for (const name in kit) instances(kit[name].parts, kit[name].items, { tintNames: ['Plaster', 'RoundTiles'] });
}

// =====================================================================
//  windmills in tulip fields
// =====================================================================
const mixers = [];
function buildWindmills(gltf) {
  prep(gltf.scene);
  const millSrc = gltf.scene.getObjectByName('Mill');
  gltf.scene.updateMatrixWorld(true);
  const mbox = new THREE.Box3().setFromObject(millSrc);
  const k = 30 * S / (mbox.max.y - mbox.min.y);   // windmills stand tall
  const house = extract(gltf.scene, 'Cube014'), coop = extract(gltf.scene, 'Cube008');
  WINDMILLS.forEach(([wx, wz], i) => {
    if (!dry(wx, wz)) return;
    const y = ground(wx, wz);
    const all = SkeletonUtils.clone(gltf.scene);
    all.traverse(o => { if (o.name === 'Cube014' || o.name === 'Cube008') o.visible = false; o.frustumCulled = false; });
    const g = new THREE.Group(); g.add(all);
    all.scale.setScalar(k);
    all.position.set(-(mbox.min.x + mbox.max.x) / 2 * k, -mbox.min.y * k, -(mbox.min.z + mbox.max.z) / 2 * k);
    g.position.set(wx, y - 0.3, wz); g.rotation.y = rr(0, TAU);
    H.scene.add(g);
    if (gltf.animations.length) {
      const mx = new THREE.AnimationMixer(all);
      const act = mx.clipAction(gltf.animations[0]); act.play(); act.time = rr(0, 5); act.timeScale = 0.8;
      mixers.push(mx);
    }
    // the miller's cottage and a chicken coop
    for (const [model, dist] of [[house, 30 * S], [coop, 22 * S]]) {
      const a = rr(0, TAU), x = wx + Math.cos(a) * dist, z = wz + Math.sin(a) * dist;
      if (!dry(x, z)) continue;
      const c = model.clone(); c.scale.setScalar(k); c.position.set(x, ground(x, z) - 0.2, z); c.rotation.y = rr(0, TAU); H.scene.add(c);
      blocked.push([x, z, 10 * S]);
    }
    blocked.push([wx, wz, 16 * S]);
    // a patchwork of tulip fields around it
    const tulips = ['tulipRed', 'tulipPink', 'tulipYellow', 'tulipWhite', 'tulipOrange', 'lavender'];
    const a0 = rr(0, TAU);
    for (let f = 0; f < 7; f++) {
      const a = a0 + f * TAU / 7, d = rr(70, 110) * S * 0.8;
      addField(wx + Math.cos(a) * d, wz + Math.sin(a) * d, rr(60, 95) * S * 0.8, rr(40, 70) * S * 0.8, a + Math.PI / 2 + rr(-0.15, 0.15), tulips[(f + i) % tulips.length]);
    }
  });
}

// =====================================================================
//  the train: a loop of track around the hill, and a little train going round
// =====================================================================
let trainCurve, trainLen;
const TS = 1.8;   // the train and its track are a little larger than life too
function buildTrain(gltf) {
  const pts = [];
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * TAU, r = trackR(a), x = Math.cos(a) * r, z = Math.sin(a) * r;
    pts.push(new THREE.Vector3(x, ground(x, z) + 0.3, z));
  }
  trainCurve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  trainLen = trainCurve.getLength();
  const N = Math.floor(trainLen / (1.5 * TS));
  const frames = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, p = trainCurve.getPointAt(u), t = trainCurve.getTangentAt(u);
    frames.push([p, new THREE.Vector3(-t.z, 0, t.x).normalize(), t]);
  }
  // gravel bed and two steel rails
  const ribbon = (half, h, offset = 0) => {
    const pos = [], idx = [];
    frames.forEach(([p, s], i) => {
      const c = p.clone().addScaledVector(s, offset);
      pos.push(c.x - s.x * half, c.y + h, c.z - s.z * half, c.x + s.x * half, c.y + h, c.z + s.z * half);
      if (i < frames.length - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const gravelTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#8b8176'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = pick(['#a59a8c', '#6f665c', '#9a8f80', '#7c7266']); g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
  const bed = ribbon(2.4 * TS, 0.05); const uv = []; for (let i = 0; i < frames.length; i++) uv.push(0, i * 0.4, 1, i * 0.4); bed.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  H.scene.add(new THREE.Mesh(bed, H.std({ map: gravelTex, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })));
  const railMat = H.std({ color: '#7d7f84', metalness: 0.8, roughness: 0.35 });
  for (const o of [-0.72, 0.72]) H.scene.add(new THREE.Mesh(ribbon(0.07 * TS, 0.32 * TS, o * TS), railMat));
  const sleepers = frames.filter((_, i) => i % 1 === 0).map(([p, s, t]) => ({ m: M4(p.x, p.y + 0.12 * TS, p.z, Math.atan2(t.x, t.z), TS) }));
  instances([{ geo: new THREE.BoxGeometry(2.6, 0.18, 0.32), mat: H.std({ color: '#5b4636' }) }], sleepers);

  // the engine (a model) pulling carriages (made here)
  const engine = prep(extract(gltf.scene, null));
  const winTex = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#f2e6cf'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7c2f2b'; g.fillRect(0, h * 0.72, w, h * 0.28); g.fillRect(0, 0, w, h * 0.08);
    for (let x = 10; x < w - 10; x += 26) { g.fillStyle = '#3c4b57'; g.fillRect(x, h * 0.2, 16, h * 0.38); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, h * 0.2, 16, 3); }
  });
  winTex.wrapS = THREE.ClampToEdgeWrapping;
  const sideMat = H.std({ map: winTex, roughness: 0.6 }), endMat = H.std({ color: '#7c2f2b', roughness: 0.6 }), roofMat = H.std({ color: '#3d3a3a', roughness: 0.7 });
  const carGeo = new THREE.BoxGeometry(3.0, 3.2, 14);
  const carriages = [];
  const cars = [engine];
  for (let i = 0; i < 5; i++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(carGeo, [sideMat, sideMat, roofMat, roofMat, endMat, endMat]); body.position.y = 2.4; car.add(body);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 14.2, 14, 1, false, -Math.PI / 2, Math.PI), roofMat); roof.rotation.x = Math.PI / 2; roof.scale.set(1, 1, 0.35); roof.position.y = 4.0; car.add(roof);
    const under = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 12.5), H.std({ color: '#2a2a2c' })); under.position.y = 0.6; car.add(under);
    car.scale.setScalar(TS); H.scene.add(car); carriages.push(car); cars.push(car);
  }
  engine.scale.setScalar(TS); H.scene.add(engine);
  // puffs of steam
  const puffTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  puffTex.colorSpace = THREE.SRGBColorSpace;
  const puffs = [];
  for (let i = 0; i < 24; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: '#f4f1ec', transparent: true, depthWrite: false, opacity: 0 }));
    H.scene.add(s); puffs.push({ s, age: i / 24 * 4 });
  }
  const gaps = [0, 16.5, 31.2, 45.9, 60.6, 75.3].map(g => g * TS);   // where each car sits behind the engine (metres)
  let sPos = 0;
  const tmpQ = new THREE.Quaternion();
  updates.push((t, dt) => {
    sPos = (sPos + dt * 18) % trainLen;
    cars.forEach((car, i) => {
      const u = (((sPos - gaps[i]) % trainLen) + trainLen) % trainLen / trainLen;
      const p = trainCurve.getPointAt(u), tg = trainCurve.getTangentAt(u);
      car.position.copy(p);
      car.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
    });
    for (const pf of puffs) {
      pf.age += dt;
      if (pf.age > 4) { pf.age -= 4; pf.s.position.copy(engine.position).add(new THREE.Vector3(0, 4.8 * TS, 0)).addScaledVector(new THREE.Vector3(Math.sin(engine.rotation.y), 0, Math.cos(engine.rotation.y)), 5.2 * TS); }
      const k = pf.age / 4;
      pf.s.position.y += dt * 2.2; pf.s.position.x += dt * 1.2;
      pf.s.scale.setScalar((2 + k * 9) * TS);
      pf.s.material.opacity = 0.55 * (1 - k) * Math.min(1, pf.age * 3);
    }
  });
}

// =====================================================================
//  the fair: a big Ferris wheel (its cabins stay level as it turns) and striped tents
// =====================================================================
function buildFair(gltf) {
  const [fx, fz] = FAIR;
  const y = ground(fx, fz);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), k = 40 * S / (box.max.y - box.min.y);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#ffe1a6', emissive: new THREE.Color('#ffc874'), emissiveIntensity: 2.4, roughness: 0.4 });
  prep(root, (m, o) => { m.color && m.color.multiplyScalar(1); });
  const wheel = new THREE.Group(), stand = new THREE.Group();
  const holder = new THREE.Group(); holder.position.set(fx, y, fz); holder.rotation.y = Math.atan2(-fx, -fz); holder.scale.setScalar(k); H.scene.add(holder);   // the wheel faces the hill
  holder.add(stand); holder.add(wheel);
  // the wheel's centre: the middle of the rings, in the model's space
  const ringNode = root.getObjectByName('Rungs_Ring');
  const rbox = new THREE.Box3().setFromObject(ringNode);
  const centre = rbox.getCenter(new THREE.Vector3());
  wheel.position.set(centre.x, centre.y - box.min.y, 0);
  const cabins = [];
  const colors = ['#e05b5b', '#f2b33d', '#5ba6e0', '#7bc96f', '#d77bd1', '#f28b3d'];
  for (const child of root.getObjectByName('Ferris_Wheel_HDA1').children) {
    child.updateMatrixWorld(true);
    child.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      g.translate(0, -box.min.y, 0);
      const name = child.name;
      if (name === 'Support' || name === 'Rungs_On_Sides') { stand.add(new THREE.Mesh(g, o.material)); return; }
      if (name === 'Carriage') {
        // split the cabins apart by their angle around the centre, so each can hang level
        const pos = g.attributes.position, idx = g.index.array, groups = new Map();
        const cy = centre.y - box.min.y;
        for (let i = 0; i < idx.length; i += 3) {
          let x = 0, yy = 0; for (let j = 0; j < 3; j++) { x += pos.getX(idx[i + j]); yy += pos.getY(idx[i + j]); }
          const a = Math.atan2(yy / 3 - cy, x / 3 - centre.x);
          const key = Math.round((a + Math.PI) / TAU * 360);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(idx[i], idx[i + 1], idx[i + 2]);
        }
        // join neighbouring angle buckets into cabins
        const keys = [...groups.keys()].sort((a, b) => a - b), clusters = [];
        for (const key of keys) { const last = clusters[clusters.length - 1]; if (last && key - last.end <= 3) { last.end = key; last.tris.push(...groups.get(key)); } else clusters.push({ start: key, end: key, tris: [...groups.get(key)] }); }
        if (clusters.length > 1 && clusters[0].start <= 2 && 360 - clusters[clusters.length - 1].end <= 2) { const l = clusters.pop(); clusters[0].tris.push(...l.tris); }
        clusters.forEach((c, ci) => {
          const cg = new THREE.BufferGeometry(); cg.setAttribute('position', g.attributes.position); cg.setAttribute('normal', g.attributes.normal); if (g.attributes.uv) cg.setAttribute('uv', g.attributes.uv); cg.setIndex(c.tris);
          cg.computeBoundingBox();
          const bb = cg.boundingBox, hang = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2);
          const shifted = cg.clone(); shifted.translate(-hang.x, -hang.y, -hang.z);
          const mat = o.material.clone(); mat.color = new THREE.Color(colors[ci % colors.length]); prep(new THREE.Mesh(shifted, mat));
          const mesh = new THREE.Mesh(shifted, mat);
          const rel = new THREE.Vector2(hang.x - centre.x, hang.y - cy);
          cabins.push({ mesh, r: rel.length(), a: Math.atan2(rel.y, rel.x), z: hang.z });
          holder.add(mesh);
        });
        return;
      }
      g.translate(-centre.x, -(centre.y - box.min.y), 0);
      wheel.add(new THREE.Mesh(g, name === 'bulbs' ? bulbMat : o.material));
    });
  }
  prep(holder);
  debug.fair = { holder, wheel, stand, cabins, k, box, centre };
  let spin = 0;
  updates.push((t, dt) => {
    spin += dt * 0.045;
    wheel.rotation.z = spin;
    for (const c of cabins) {
      const a = c.a + spin;
      c.mesh.position.set(wheel.position.x + Math.cos(a) * c.r, wheel.position.y + Math.sin(a) * c.r, c.z);
      c.mesh.rotation.z = Math.sin(t * 0.7 + c.a * 3) * 0.04;
    }
  });
  blocked.push([fx, fz, 60 * S]);
  // striped tents around it
  const stripes = cols => canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * w / 16, 0, w / 16 + 1, h); } });
  const tentMats = [stripes(['#d94848', '#fbf3e6']), stripes(['#3d7cc9', '#fbf3e6']), stripes(['#f0b23a', '#fbf3e6']), stripes(['#5aa55a', '#fbf3e6'])].map(t => H.std({ map: t, roughness: 0.85 }));
  for (let i = 0; i < 9; i++) {
    const a = rr(0, TAU), d = rr(55, 100) * S, x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
    if (!dry(x, z)) continue;
    const tent = new THREE.Group(), s = rr(0.8, 1.4) * S, m = pick(tentMats);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 16, 1, true), m); wall.position.y = 1.5; tent.add(wall);
    const top = new THREE.Mesh(new THREE.ConeGeometry(4.6, 4, 16), m); top.position.y = 5; tent.add(top);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.2, 6), H.std({ color: '#f5d26b' })); flag.position.y = 7.6; tent.add(flag);
    tent.position.set(x, ground(x, z), z); tent.scale.setScalar(s); H.scene.add(tent);
  }
  treesAround(fx, fz, 170 * S, 30);
}

// =====================================================================
//  the lighthouse on its rock, and ships sailing on the big lake
// =====================================================================
function buildLake(lightGltf, shipGltf) {
  // the model's own sea (a dark glassy bowl) goes; our lake is the sea
  const drop = []; lightGltf.scene.traverse(o => { if (o.isMesh && o.material.name === 'Material.001') drop.push(o); }); drop.forEach(o => o.parent.remove(o));
  const lh = prep(extract(lightGltf.scene, null), m => {
    if (/Glass/i.test(m.name)) { m.emissive = new THREE.Color('#ffe2a0'); m.emissiveIntensity = 2.2; }
    else if (m.opacity >= 1) { m.transparent = false; m.depthWrite = true; }
  });
  fitHeight(lh, 50 * S);
  lh.position.set(LIGHTHOUSE[0], -lh.userData.size.y * lh.scale.y * 0.3, LIGHTHOUSE[1]);   // the rock sits low in the water
  lh.rotation.y = Math.atan2(LIGHTHOUSE[0], LIGHTHOUSE[1]) + Math.PI * 0.85;
  H.scene.add(lh);
  // ships: a big one on the big lake, smaller ones further off
  const shipSrc = prep(extract(shipGltf.scene, null));
  const routes = [
    { c: [520, -1420], rx: 470, rz: 170, speed: 0.011, s: 1.5, ph: 0.6 },
    { c: [380, -1330], rx: 300, rz: 110, speed: -0.016, s: 1.1, ph: 2.6 },
    { c: [2000, -2500], rx: 330, rz: 200, speed: 0.012, s: 1.3, ph: 1.0 },
    { c: [-700, 2100], rx: 520, rz: 260, speed: 0.009, s: 1.5, ph: 4.0 },
    { c: [2900, 500], rx: 350, rz: 180, speed: -0.012, s: 1.2, ph: 0.2 },
  ];
  for (const r of routes) {
    const ship = shipSrc.clone(); ship.scale.setScalar(r.s * S * 0.8); H.scene.add(ship);
    const sink = shipSrc.userData.size.y * 0.085 * r.s * S * 0.8;
    updates.push(t => {
      const a = r.ph + t * r.speed;
      const x = r.c[0] + Math.cos(a) * r.rx, z = r.c[1] + Math.sin(a) * r.rz;
      const dx = -Math.sin(a) * r.rx * Math.sign(r.speed), dz = Math.cos(a) * r.rz * Math.sign(r.speed);
      ship.position.set(x, -sink + Math.sin(t * 0.8 + r.ph) * 0.12, z);
      ship.rotation.set(Math.sin(t * 0.6 + r.ph) * 0.02, Math.atan2(-dz, dx), Math.sin(t * 0.5 + r.ph * 2) * 0.03);
    });
  }
}

// =====================================================================
//  hot-air balloons, drifting slowly around the hill
// =====================================================================
function buildBalloons(gltf) {
  const kinds = [1, 2, 3].map(n => prep(extract(gltf.scene, `V1_HotAirBalloon_${n}`)));
  const glowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(0.3, 'rgba(255,150,60,.5)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  // [angle (0 = straight ahead), distance, height, size]: a few close by, more further off, mostly in front of you
  const spots = [
    [-0.32, 190, 318, 1.25], [0.45, 260, 284, 1.2], [0.1, 420, 352, 1.3], [-0.8, 480, 300, 1.2], [0.95, 560, 336, 1.25],
    [-0.15, 700, 268, 1.3], [0.38, 860, 395, 1.35], [-0.55, 980, 244, 1.3], [1.4, 760, 290, 1.2], [-1.35, 820, 360, 1.25],
    [0.7, 1250, 330, 1.4], [-0.95, 1400, 410, 1.4], [0.18, 1650, 300, 1.45], [2.3, 900, 330, 1.3], [-2.2, 1100, 280, 1.3],
    [3.1, 700, 350, 1.25], [-0.4, 2100, 380, 1.5], [1.1, 1900, 260, 1.5],
  ].slice(0, SETTINGS.balloons);
  spots.forEach(([a, d, h, s], i) => {
    const b = kinds[i % 3].clone(); b.scale.setScalar(s);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 2, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.position.y = b.userData.size.y * 0.2; glow.scale.setScalar(5); b.add(glow);
    // the directions: angle 0 looks down -z, the way you face when you arrive
    const ax = Math.sin(a) * d, az = -Math.cos(a) * d;
    const wander = rr(30, 90), per = rr(0.006, 0.012), ph = rr(0, TAU), turn = rr(-0.02, 0.02);
    let nextBurn = rr(2, 14), burn = 0;
    H.scene.add(b);
    updates.push((t, dt) => {
      const x = ax + Math.cos(t * per + ph) * wander, z = az + Math.sin(t * per * 0.8 + ph) * wander;
      b.position.set(x, h + Math.sin(t * 0.13 + ph) * 6, z);
      b.rotation.y = ph + t * turn;
      nextBurn -= dt;
      if (nextBurn < 0) { burn = rr(1.2, 2.4); nextBurn = rr(8, 18); }
      burn = Math.max(0, burn - dt);
      glow.material.opacity = burn > 0 ? 0.6 + 0.4 * Math.sin(t * 40) * Math.sin(t * 23) : 0;
    });
  });
}

// =====================================================================
//  birds: little flocks circling the hill
// =====================================================================
function buildBirds() {
  const n = SETTINGS.birds;
  const g = new THREE.BufferGeometry();
  // a body and two wings; the wing tips flap in the shader
  const v = [0, 0, 0.35, 0, 0, -0.35, 0.06, 0.02, 0,   0, 0.02, 0.1, 0, 0.02, -0.15, -0.9, 0, -0.1,   0, 0.02, 0.1, 0.9, 0, -0.1, 0, 0.02, -0.15];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const mat = H.std({ color: '#30302f', side: THREE.DoubleSide, roughness: 1 }, sh => {
    sh.uniforms.uTime = timeU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = 0.0;
      #ifdef USE_INSTANCING
        ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.21;
      #endif
      transformed.y += sin(uTime * 9.0 + ph) * abs(position.x) * 0.55;`);
  });
  const birds = new THREE.InstancedMesh(g, mat, n);
  birds.frustumCulled = false;
  H.scene.add(birds);
  const flocks = [];
  for (let f = 0; f < 6; f++) flocks.push({ r: rr(140, 650), h: rr(220, 330), sp: rr(0.025, 0.05) * (rnd() < 0.5 ? -1 : 1), ph: rr(0, TAU), wob: rr(10, 40) });
  const each = [];
  for (let i = 0; i < n; i++) each.push({ f: flocks[i % flocks.length], dx: rr(-14, 14), dy: rr(-4, 4), dz: rr(-14, 14), ph: rr(0, TAU) });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1.6, 1.6, 1.6), e = new THREE.Euler();
  updates.push(t => {
    each.forEach((b, i) => {
      const f = b.f, a = f.ph + t * f.sp;
      const r = f.r + Math.sin(t * 0.1 + f.ph) * f.wob;
      p.set(Math.cos(a) * r + b.dx + Math.sin(t * 0.7 + b.ph) * 2, f.h + b.dy + Math.sin(t * 0.5 + b.ph) * 1.5, Math.sin(a) * r + b.dz);
      e.set(0, -a + (f.sp > 0 ? 0 : Math.PI), Math.sign(f.sp) * 0.25);
      q.setFromEuler(e);
      birds.setMatrixAt(i, m.compose(p, q, s));
    });
    birds.instanceMatrix.needsUpdate = true;
  });
}
const timeU = { value: 0 };
const debug = { get renderer() { return H.renderer; } }; if (typeof window !== 'undefined') window.__land = debug;

// =====================================================================
//  build it all
// =====================================================================
export async function createLand(env) {
  H = env;
  H.noise = (x, y) => {   // a cheap smooth noise for placing woods (0..1)
    const s = Math.sin(x * 1.7 + Math.sin(y * 1.3) * 1.9) * Math.cos(y * 1.5 - Math.sin(x * 0.8) * 1.4) + 0.5 * Math.sin(x * 3.1 + y * 2.3) * Math.cos(y * 2.9 - x * 1.7);
    return s * 0.33 + 0.5;
  };
  const names = ['nature', 'village', 'windmill', 'train', 'ferris', 'lighthouse', 'ship', 'balloons'];
  let done = 0;
  const g = {};
  await Promise.all(names.map(async n => {
    try { g[n] = await load(n); } catch (err) { console.warn(`couldn't load models/${n}.glb`, err); }
    env.progress(0.7 * ++done / names.length, 'loading the land below');
  }));
  const step = async (k, label, fn) => { env.progress(0.7 + 0.3 * k, label); await new Promise(r => setTimeout(r, 10)); try { fn(); } catch (err) { console.warn('land: ' + label + ' failed', err); } };
  blocked.push([0, 0, 420]);   // nothing grows on the hill itself
  natureGltf = g.nature;
  if (g.nature) prep(g.nature.scene);
  if (g.village) prep(g.village.scene);
  await step(0.05, 'the fair', () => g.ferris && buildFair(g.ferris));
  await step(0.1, 'the lighthouse and ships', () => g.lighthouse && g.ship && buildLake(g.lighthouse, g.ship));
  blocked.push([LIGHTHOUSE[0], LIGHTHOUSE[1], 50]);
  await step(0.2, 'windmills and tulips', () => g.windmill && buildWindmills(g.windmill));
  await step(0.35, 'the villages', () => g.village && buildVillages(g.village));
  await step(0.5, 'the fields', () => buildFields());
  await step(0.6, 'the train', () => g.train && buildTrain(g.train));
  await step(0.7, 'trees', () => {
    if (!g.nature) return;
    // some groves and lines of trees in the open country near the hill
    for (let i = 0; i < 26; i++) { const a = rr(0, TAU), d = rr(450, 1500); treesAround(Math.cos(a) * d, Math.sin(a) * d, rr(25, 60), Math.floor(rr(6, 14))); }
    nearTrees.splice(SETTINGS.nearTrees);
    buildNearTrees();
    buildForest(bakeImpostors());
  });
  await step(0.9, 'balloons and birds', () => { if (g.balloons) buildBalloons(g.balloons); buildBirds(); });
  return {
    update(t, dt) {
      timeU.value = t;
      for (const mx of mixers) mx.update(dt);
      for (const f of updates) f(t, dt);
    },
  };
}
