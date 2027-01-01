// =====================================================================
//  THE HILL: the sky, the land far below, the summit with its grass,
//  the ring of five doors, the decorated path and the main door.
// =====================================================================
import * as THREE from 'three';
import { createDoorScene } from './hill-door.js';
import { noteCard, fontReady } from './notes.js';
import { createLand } from './land.js';
import { SETTINGS } from '../settings.js';

// =====================================================================
//  small helpers: seeded random, noise
// =====================================================================
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry(20270101);
const rr = (a, b) => a + rnd() * (b - a);
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const perm = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const GR = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
function noise(x, y) {   // 2D simplex noise, about -1..1
  const F2 = 0.3660254, G2 = 0.2113249;
  const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
  const x0 = x - (i - t), y0 = y - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
  const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
  const ii = i & 255, jj = j & 255;
  let n = 0, c;
  c = 0.5 - x0 * x0 - y0 * y0; if (c > 0) { c *= c; const g = GR[perm[ii + perm[jj]] & 7]; n += c * c * (g[0] * x0 + g[1] * y0); }
  c = 0.5 - x1 * x1 - y1 * y1; if (c > 0) { c *= c; const g = GR[perm[ii + i1 + perm[jj + j1]] & 7]; n += c * c * (g[0] * x1 + g[1] * y1); }
  c = 0.5 - x2 * x2 - y2 * y2; if (c > 0) { c *= c; const g = GR[perm[ii + 1 + perm[jj + 1]] & 7]; n += c * c * (g[0] * x2 + g[1] * y2); }
  return 70 * n;
}
function fbm(x, y, oct = 5) { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }

// =====================================================================
//  the shape of the world
// =====================================================================
const HILL_TOP = 300;      // metres above the plains
const PLATEAU_R = 46;      // radius of the summit
const WALK_R = 41;         // invisible boundary
const BRIDGES = [
  [[-2300, -950], [1500, -1750]],
  [[-1100, -2700], [2900, -3150]],
  [[-3300, -1700], [-1700, -4100]],
];
const LAKES = [[400, -1350, 900, 360], [-2500, -2900, 700, 600], [2000, -2500, 650, 420], [-700, 2100, 1000, 520], [2900, 500, 700, 420], [-3200, 400, 600, 500]];
function distSeg(px, pz, a, b) {
  const vx = b[0] - a[0], vz = b[1] - a[1], wx = px - a[0], wz = pz - a[1];
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (a[0] + t * vx), pz - (a[1] + t * vz));
}
function waterAmount(x, z) {
  let w = 0;
  for (const [a, b] of BRIDGES) w = Math.max(w, 1 - smooth(160, 480, distSeg(x, z, a, b) + noise(x * 0.003, z * 0.003) * 110));
  for (const [cx, cz, rx, rz] of LAKES) { const q = Math.hypot((x - cx) / rx, (z - cz) / rz) + noise(x * 0.002, z * 0.002) * 0.25; w = Math.max(w, 1 - smooth(0.72, 1.12, q)); }
  return w;
}
function terrainHeight(x, z) {
  let h = 16 + fbm(x * 0.00045, z * 0.00045, 5) * 60 + fbm(x * 0.0024 + 5, z * 0.0024, 3) * 9;
  const d = Math.hypot(x, z);
  h += Math.pow(Math.max(0, (d - 3600) / 4400), 1.5) * 760 * (0.55 + 0.45 * (fbm(x * 0.00032, z * 0.00032, 4) + 0.5));
  const w = waterAmount(x, z);
  h = h * (1 - w) - 22 * w;
  h = lerp(10, h, smooth(380, 1000, d));      // flat ground at the foot of the hill
  return h;
}
function hillEdge(a) { return fbm(Math.cos(a) * 2.2 + 7, Math.sin(a) * 2.2, 3); }
function hillHeight(x, z) {
  const r = Math.hypot(x, z);
  const bumps = fbm(x * 0.028, z * 0.028, 3) * 1.5 + noise(x * 0.13, z * 0.13) * 0.15;
  if (r <= PLATEAU_R) return HILL_TOP + bumps - Math.pow(r / PLATEAU_R, 2) * 4.5;   // gently domed
  const a = Math.atan2(z, x), e = hillEdge(a);
  const lip = PLATEAU_R + 8 + e * 4;
  if (r <= lip) { const k = (r - PLATEAU_R) / (lip - PLATEAU_R); return HILL_TOP + bumps * (1 - k) - 4.5 - k * 3 - k * k * 14; }
  const base = lip + 190 + e * 50;
  const k = Math.min(1, (r - lip) / (base - lip));
  const cliff = 10 + (HILL_TOP - 25) * (1 - Math.pow(k, 0.5)) - 12 * smooth(0.72, 1, k);   // the foot of the hill dips under the meadow
  const rock = fbm(x * 0.018 + 3, z * 0.018, 4) * 22 * Math.sin(Math.min(1, k) * Math.PI) + noise(a * 38, r * 0.04) * 7 * (1 - k);
  return Math.max(cliff + rock, terrainHeight(x, z) - 2);
}
// faint dirt paths: a ring, plus three paths leading out
// a faint worn track inside the ring of doors, and soft dirt along the stone path
function pathMask(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  let m = 1 - smooth(0.5, 1.4, Math.abs(r - (9.5 + noise(a * 2.5, 1.3) * 0.6)));
  if (z < -10 && z > -37) m = Math.max(m, 1 - smooth(1.3, 2.2, Math.abs(x)));
  return m * (0.55 + 0.4 * noise(x * 0.25, z * 0.25));
}

// =====================================================================
//  renderer, scene, camera, light
// =====================================================================
let renderer, camera;   // given by the engine in createHill()
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 1, 2);   // only switches fog on; the real fog is dreamFog() below

// The sky photo (Poly Haven "Kloofendal 48d Partly Cloudy", CC0). The sun is part of the photo,
// so the sunlight is pointed wherever the photo's sun is, and both turn slowly together.
const SUN_IN_PHOTO = { phi: (0.5951 - 0.5) * Math.PI * 2, elevation: THREE.MathUtils.degToRad(47.86) };
const skyU = {
  tSky: { value: null },
  uRot: { value: THREE.MathUtils.degToRad(SETTINGS.sunStartAngle) - SUN_IN_PHOTO.phi },
  uSkyGain: { value: SETTINGS.skyBrightness },
};
const sunDir = new THREE.Vector3();
function updateSunDir() {
  const phi = SUN_IN_PHOTO.phi + skyU.uRot.value, el = SUN_IN_PHOTO.elevation;
  sunDir.set(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
}
updateSunDir();
// haze colour = the photo's horizon colour, so the land melts into the sky
const hazeColor = new THREE.Color(0.446, 0.479, 0.581).multiplyScalar(SETTINGS.skyBrightness).multiply(new THREE.Color(SETTINGS.hazeTint));
const sunColor = new THREE.Color(SETTINGS.sunColor);

const sun = new THREE.DirectionalLight(sunColor, SETTINGS.sunStrength);
sun.target.position.set(0, HILL_TOP, 0);
sun.castShadow = SETTINGS.shadows;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 50, far: 600 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.radius = 4;
scene.add(sun, sun.target);
function placeSun() { sun.position.copy(sun.target.position).addScaledVector(sunDir, 260); }
placeSun();

// ---- shared shader code ----
// reads the sky photo in any direction (also used by the lakes for reflections)
const SKY_GLSL = `
  uniform sampler2D tSky; uniform float uRot; uniform float uSkyGain;
  vec3 skyColor(vec3 d) {
    float u = (atan(d.z, d.x) - uRot) / 6.2831853 + 0.5;
    float v = 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
    vec3 s = pow(texture2D(tSky, vec2(fract(u), v)).rgb, vec3(2.2));
    return min(s / max(1.0 - s, 0.004), vec3(60.0)) * uSkyGain;   // the photo was packed as c/(1+c)
  }`;
// haze that is thicker low down, bluish away from the sun and warm towards it
const fogU = { uFogSun: { value: sunDir }, uFogTime: { value: 0 } };   // uFogTime > 0 switches on the moving cloud shadows
const v3 = c => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
const FOG_GLSL = `
  uniform vec3 uFogSun; uniform float uFogTime;
  float csHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float csNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(csHash(i), csHash(i + vec2(1.0, 0.0)), f.x), mix(csHash(i + vec2(0.0, 1.0)), csHash(i + 1.0), f.x), f.y); }
  // soft shadows of clouds drifting over the land far below (never on the hilltop)
  float cloudShade(vec3 wp) {
    if (uFogTime <= 0.0 || wp.y > 200.0) return 1.0;
    vec2 p = wp.xz * 0.0014 + vec2(uFogTime * 0.0045, uFogTime * 0.0018);
    float n = csNoise(p) * 0.55 + csNoise(p * 2.07 + 3.7) * 0.3 + csNoise(p * 4.3 + 9.1) * 0.15;
    return 1.0 - 0.36 * smoothstep(0.5, 0.68, n) * smoothstep(200.0, 120.0, wp.y);
  }
  vec3 hazeCol(vec3 dir) {
    float s = max(dot(dir, uFogSun), 0.0);
    return ${v3(hazeColor)} + ${v3(sunColor.clone().multiplyScalar(SETTINGS.hazeSunGlow))} * (pow(s, 5.0) * 0.7 + pow(s, 32.0) * 0.6);
  }
  vec3 dreamFog(vec3 col, vec3 wp) {
    col *= cloudShade(wp);
    vec3 d = wp - cameraPosition; float dist = length(d); vec3 dir = d / max(dist, 0.001);
    float b = ${(1 / SETTINGS.hazeHeight).toFixed(6)};
    float k = abs(d.y) > 0.5 ? (1.0 - exp(-b * d.y)) / (b * d.y) : 1.0;
    float amt = ${SETTINGS.haze.toExponential(4)} * exp(-b * cameraPosition.y) * dist * k;
    return mix(col, hazeCol(dir), 1.0 - exp(-amt));
  }`;
// use the same haze for all of three.js's built-in materials
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vFogWorld;\n' + FOG_GLSL + '\n#endif';
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = dreamFog(gl_FragColor.rgb, vFogWorld);\n#endif';

// ---- the textures (photo-scanned, from Poly Haven, CC0) ----
const TEX = {};   // filled in by loadTextures()
const TEX_AVG = { rock: 0.072, ground: 0.251, plains: 0.127, brick: 0.111 };   // average brightness of each photo
async function loadTextures(progress) {
  const names = ['sky', 'rock_diff', 'rock_nor', 'ground_diff', 'ground_nor', 'plains_diff', 'plains_nor', 'brick_diff', 'brick_nor'];
  const loader = new THREE.TextureLoader();
  let done = 0;
  await Promise.all(names.map(async name => {
    const t = await loader.loadAsync(`textures/${name}.${name === 'sky' ? 'jpg' : 'webp'}`);
    if (name === 'sky') {
      t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;   // no mipmaps: avoids a seam in the sky
    } else {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (name.endsWith('_diff')) t.colorSpace = THREE.SRGBColorSpace;
    }
    TEX[name] = t;
    progress(0.5 * ++done / names.length, 'loading textures');
  }));
  skyU.tSky.value = TEX.sky;
}

// every built-in material goes through here so it gets the haze uniform and the sky light
function std({ key = '', ...params }, extra) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: SETTINGS.skyLight, ...params });
  m.onBeforeCompile = sh => { sh.uniforms.uFogSun = fogU.uFogSun; sh.uniforms.uFogTime = fogU.uFogTime; if (extra) extra(sh); };
  m.customProgramCacheKey = () => 'hill' + key + (extra ? extra.toString() : '');   // so that different materials never share one shader by mistake
  return m;
}

// "triplanar" material: wraps a photo texture around any shape without needing UVs
// opts: tex = 'rock' | 'ground' | 'plains' | 'concrete' | 'brick', scale = tiles per metre,
//       tint = colour, sat = how much of the photo's own colour to keep (0..1), bump = normal strength
//       tex2/tint2/... = a second texture blended in with the 'aBlend' vertex attribute (used by the hill)
function triMat(o) {
  const two = !!o.tex2;
  const u = {
    tA: { value: TEX[o.tex + '_diff'] }, nA: { value: TEX[o.tex + '_nor'] },
    sA: { value: o.scale }, cA: { value: new THREE.Color(o.tint || '#ffffff') }, satA: { value: o.sat ?? 1 }, avgA: { value: TEX_AVG[o.tex] }, bA: { value: o.bump ?? 1 },
  };
  if (two) Object.assign(u, {
    tB: { value: TEX[o.tex2 + '_diff'] }, nB: { value: TEX[o.tex2 + '_nor'] },
    sB: { value: o.scale2 }, cB: { value: new THREE.Color(o.tint2 || '#ffffff') }, satB: { value: o.sat2 ?? 1 }, avgB: { value: TEX_AVG[o.tex2] }, bB: { value: o.bump2 ?? 1 },
  });
  const m = std({ key: two ? 'two' : 'one', color: '#ffffff', roughness: o.roughness ?? 0.92, vertexColors: !!o.vertexColors, map: o.map || null }, sh => {
    Object.assign(sh.uniforms, u);
    if (two) sh.defines = { ...sh.defines, TRI_TWO: '' };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTriPos; varying vec3 vTriN;
        #ifdef TRI_TWO
          attribute float aBlend; varying float vBlend;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 triW = vec4(transformed, 1.0); vec3 triN = objectNormal;
        #ifdef USE_INSTANCING
          triW = instanceMatrix * triW; triN = mat3(instanceMatrix) * triN;
        #endif
        vTriPos = (modelMatrix * triW).xyz; vTriN = normalize(mat3(modelMatrix) * triN);
        #ifdef TRI_TWO
          vBlend = aBlend;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTriPos; varying vec3 vTriN;
        uniform sampler2D tA, nA; uniform float sA, satA, avgA, bA; uniform vec3 cA;
        #ifdef TRI_TWO
          uniform sampler2D tB, nB; uniform float sB, satB, avgB, bB; uniform vec3 cB; varying float vBlend;
        #endif
        vec3 triCol(sampler2D t, vec3 p, vec3 w, float s, float avg, float sat, vec3 tint) {
          vec3 c = vec3(0.0), q = p * s, dx = dFdx(q), dy = dFdy(q);   // only the sides that can be seen are looked up
          if (w.x > 0.0) c += textureGrad(t, q.zy, dx.zy, dy.zy).rgb * w.x; if (w.y > 0.0) c += textureGrad(t, q.xz, dx.xz, dy.xz).rgb * w.y; if (w.z > 0.0) c += textureGrad(t, q.xy, dx.xy, dy.xy).rgb * w.z;
          float big = dot(texture2D(t, p.xz * s * 0.093 + 0.37).rgb, vec3(0.333)) / avg;   // large blotches hide the tiling
          c *= mix(1.0, clamp(big, 0.6, 1.5), 0.5);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          return mix(vec3(l), c, sat) / avg * tint;
        }
        vec3 triNor(sampler2D t, vec3 p, vec3 w, vec3 n, float s, float k) {
          vec3 tx = vec3(0.0), ty = tx, tz = tx, q = p * s, dx = dFdx(q), dy = dFdy(q);
          if (w.x > 0.0) tx = textureGrad(t, q.zy, dx.zy, dy.zy).xyz * 2.0 - 1.0; if (w.y > 0.0) ty = textureGrad(t, q.xz, dx.xz, dy.xz).xyz * 2.0 - 1.0; if (w.z > 0.0) tz = textureGrad(t, q.xy, dx.xy, dy.xy).xyz * 2.0 - 1.0;
          tx.xy *= k; ty.xy *= k; tz.xy *= k;
          tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x); ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y); tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
          return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 triWn = normalize(vTriN);
        vec3 triW3 = pow(abs(triWn), vec3(4.0)); triW3 /= triW3.x + triW3.y + triW3.z; triW3 = max(triW3 - 0.02, 0.0); triW3 /= triW3.x + triW3.y + triW3.z;
        vec3 triC = triCol(tA, vTriPos, triW3, sA, avgA, satA, cA);
        #ifdef TRI_TWO
          triC = mix(triC, triCol(tB, vTriPos, triW3, sB, avgB, satB, cB), vBlend);
        #endif
        diffuseColor.rgb *= triC;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 triNw = triNor(nA, vTriPos, triW3, triWn, sA, bA);
        #ifdef TRI_TWO
          triNw = normalize(mix(triNw, triNor(nB, vTriPos, triW3, triWn, sB, bB), vBlend));
        #endif
        normal = normalize((viewMatrix * vec4(triNw, 0.0)).xyz);`);
  });
  return m;
}

// the sky dome: the photo, wrapped around you, turning very slowly
function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { ...skyU, ...fogU, uClamp: { value: 60 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uClamp; ${SKY_GLSL} ${FOG_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = min(skyColor(d), vec3(uClamp));
        // below the horizon the photo is empty, so fade into the haze there
        vec3 haze = hazeCol(d);
        c = mix(haze, c, smoothstep(-0.035, 0.03, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 96, 48), mat);
  dome.frustumCulled = false; dome.renderOrder = 8;   // the sky comes last, only where nothing else is
  scene.add(dome);
  // soft light from the whole sky (the sun itself is left out: the sunlight already does that part)
  const envScene = new THREE.Scene(), envMat = mat.clone();
  envMat.uniforms = { ...skyU, ...fogU, uClamp: { value: 2.5 } };
  envScene.add(new THREE.Mesh(dome.geometry, envMat));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  pm.dispose();
  return dome;
}

// =====================================================================
//  procedural textures (only the big field patchwork and the windows are drawn in code now)
// =====================================================================
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function speckle(g, w, h, n, cols, size = 1) { for (let i = 0; i < n; i++) { g.fillStyle = pick(cols); g.fillRect(rnd() * w, rnd() * h, size, size); } }

const TERRAIN_SIZE = 18000;
let fieldsTex, windowTex;
function makeCanvasTextures() {
  // the patchwork of fields and woods seen from far above (1 pixel is about 9 metres)
  fieldsTex = canvasTex(2048, 2048, (g, w, h) => {
    g.fillStyle = '#76a043'; g.fillRect(0, 0, w, h);
    const fieldCols = ['#7fa646', '#8dae4e', '#9eb357', '#6f9a3e', '#668f3a', '#aeb062', '#90a64c', '#b9b272', '#86a447', '#97b958', '#a8a35e'];
    for (let i = 0; i < 3400; i++) {
      g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(pick([0, 0.2, -0.3, 0.5, 1.2, 1.57]) + rr(-0.08, 0.08));
      g.globalAlpha = rr(0.35, 0.75); g.fillStyle = pick(fieldCols);
      g.fillRect(-rr(8, 34), -rr(6, 24), rr(16, 68), rr(12, 48));
      g.restore();
    }
    g.globalAlpha = 1;
    // blur the fields so their edges are soft, like from a great height
    g.filter = 'blur(1.6px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
    // woods: soft dark clumps made of many tree-crowns, each lit a little from one side
    for (let i = 0; i < 230; i++) {
      const x = rnd() * w, y = rnd() * h, r = rr(10, 60);
      for (let k = 0; k < r * 3; k++) {
        const a = rnd() * 6.28, d = Math.pow(rnd(), 0.7) * r * (0.7 + 0.3 * noise(Math.cos(a) * 2 + i, Math.sin(a) * 2));
        const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, cr = rr(1.6, 3.6);
        g.fillStyle = pick(['#24461f', '#2b5124', '#22421d', '#305a27']); g.beginPath(); g.arc(cx, cy, cr, 0, 7); g.fill();
        g.fillStyle = 'rgba(150,180,90,.22)'; g.beginPath(); g.arc(cx - cr * 0.3, cy - cr * 0.3, cr * 0.5, 0, 7); g.fill();
      }
    }
    // little country lanes
    g.strokeStyle = 'rgba(205,190,145,.45)'; g.lineWidth = 1.2;
    for (let i = 0; i < 60; i++) {
      g.beginPath(); let x = rnd() * w, y = rnd() * h, a = rnd() * 6.28; g.moveTo(x, y);
      for (let k = 0; k < 40; k++) { a += rr(-0.25, 0.25); x += Math.cos(a) * 12; y += Math.sin(a) * 12; g.lineTo(x, y); }
      g.stroke();
    }
  });
  windowTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#efe6d6'; g.fillRect(0, 0, w, h);
    for (let y = 14; y < h - 10; y += 26) for (let x = 12; x < w - 12; x += 26) {
      g.fillStyle = pick(['#3b4a5c', '#2e3b4a', '#4a5868', '#5c6a78']); g.fillRect(x, y, 12, 16);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 12, 2);
    }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, h - 10, w, 10);
    speckle(g, w, h, 1500, ['rgba(0,0,0,.06)']);
  });
}

// =====================================================================
//  far terrain: plains, fields, mountains, lakes
// =====================================================================
function buildTerrain() {
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 640, 640);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), rock = new THREE.Color('#8f948a'), shore = new THREE.Color('#c9c09a'), white = new THREE.Color('#ffffff');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = terrainHeight(x, z);
    pos.setY(i, y);
    c.copy(white);
    if (y > 120) c.lerp(rock, smooth(120, 520, y) * 0.75);
    if (y < 3) c.lerp(shore, 1 - smooth(-6, 3, y));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // fields from above (the patchwork) with real photo detail on top
  const mesh = new THREE.Mesh(geo, triMat({ map: fieldsTex, vertexColors: true, tex: 'plains', scale: 1 / 70, sat: 0.25, tint: '#ffffff', bump: 1.2 }));
  mesh.renderOrder = 6;   // drawn after the things in front of it, so nothing hidden is coloured in for nothing
  scene.add(mesh);
}

// lakes: one big water surface at height 0, showing wherever the land dips below it.
// It reflects the real sky photo, so the clouds show up in the water.
function buildWater() {
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSun: { value: sunDir }, uSunColor: { value: sunColor }, ...skyU, ...fogU },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSun; uniform vec3 uSunColor; varying vec3 vW; ${SKY_GLSL} ${FOG_GLSL}
      float wave(vec2 p){ return sin(p.x + sin(p.y*0.7)*1.3)*cos(p.y*0.9 - p.x*0.4) + 0.5*sin(p.x*2.3 - p.y*1.9 + uTime*0.5) + 0.25*sin(p.y*3.7 + p.x*0.6 - uTime*0.8); }
      void main(){
        vec2 p = vW.xz * 0.035;
        float e = 0.6;
        float h0 = wave(p + uTime*0.15), hx = wave(p + vec2(e,0.) + uTime*0.15), hz = wave(p + vec2(0.,e) + uTime*0.15);
        vec3 n = normalize(vec3((h0-hx)*0.018, 1.0, (h0-hz)*0.018));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        vec3 refl = min(skyColor(R), vec3(8.0));
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 deep = vec3(0.025, 0.09, 0.12);
        vec3 col = mix(deep, refl, clamp(fres * 1.1 + 0.15, 0.0, 1.0));
        col += uSunColor * pow(max(dot(R, uSun), 0.0), 600.0) * 8.0;
        col = dreamFog(col, vW);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 7;
  scene.add(mesh);
  return mat;
}

// =====================================================================
//  the hill
// =====================================================================
function buildHill() {
  const radii = [];
  for (let r = 0; r <= PLATEAU_R; r += 1.2) radii.push(r);
  for (let r = PLATEAU_R + 0.6; r <= PLATEAU_R + 16; r += 0.8) radii.push(r);
  for (let r = PLATEAU_R + 19; r <= 520; r += 4) radii.push(r);
  const seg = 400, rows = radii.length;
  const positions = new Float32Array(rows * seg * 3), colors = new Float32Array(rows * seg * 3), blend = new Float32Array(rows * seg);
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
    const a = j / seg * Math.PI * 2, r = radii[i];
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r > PLATEAU_R + 16) {   // make the cliffs a little ragged sideways
      const wob = fbm(Math.cos(a) * 4, Math.sin(a) * 4 + r * 0.01, 3) * 14;
      x += Math.cos(a) * wob; z += Math.sin(a) * wob;
    }
    positions.set([x, hillHeight(x, z), z], (i * seg + j) * 3);
  }
  const idx = [];
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg, c = (i + 1) * seg + j, d = (i + 1) * seg + (j + 1) % seg;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  // vertex colours are a gentle tint on top of the photo textures
  const grassTint = new THREE.Color('#5a7436'), dirt = new THREE.Color('#a88b66'), rockTint = new THREE.Color('#c9c3b8'), mossTint = new THREE.Color('#8fa060'), c = new THREE.Color();
  for (let i = 0; i < rows * seg; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2], r = Math.hypot(x, z), ny = nrm.getY(i);
    // 0 = rock, 1 = grassy ground
    let top = r < PLATEAU_R + 10 ? 1 - smooth(PLATEAU_R + 4, PLATEAU_R + 10, r) : 0;
    top = Math.max(top, smooth(0.82, 0.93, ny) * 0.9, 1 - smooth(8, 45, y));
    blend[i] = top;
    if (r < PLATEAU_R + 6) {
      c.copy(grassTint).offsetHSL(noise(x * 0.05, z * 0.05) * 0.02, 0, noise(x * 0.2, z * 0.2) * 0.04);
      c.lerp(dirt, pathMask(x, z) * 0.9);
    } else {
      c.copy(rockTint).multiplyScalar(0.85 + 0.25 * (noise(x * 0.01, y * 0.06) * 0.5 + 0.5));
      c.lerp(mossTint, top);
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aBlend', new THREE.BufferAttribute(blend, 1));
  const mat = triMat({ vertexColors: true, tex: 'rock', scale: 1 / 9, sat: 0.35, tint: '#9a948a', bump: 1.4,
                       tex2: 'ground', scale2: 1 / 3.5, sat2: 0.8, tint2: '#c8c8c8', bump2: 1.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// =====================================================================
//  grass and flowers (thousands of blades swaying in the wind)
// =====================================================================
const WIND_GLSL = `
  uniform float uTime; uniform float uWind;
  // big slow gusts that roll across the hill like waves
  float windGust(vec2 p) {
    float g = sin(uTime * 0.55 + dot(p, vec2(0.11, 0.07))) * 0.5 + 0.5;
    g *= sin(uTime * 0.23 + dot(p, vec2(-0.03, 0.05)) + 1.3) * 0.35 + 0.65;
    return smoothstep(0.45, 1.0, g);
  }
  vec2 windBend(vec2 p, float gust) {
    float w = sin(uTime * 1.25 + p.x * 0.12 + p.y * 0.08) * 0.5 + sin(uTime * 2.3 + p.x * 0.33 - p.y * 0.27) * 0.22;
    float b = (w * 0.3 + gust * 0.75 + 0.12) * uWind;
    return vec2(b, b * 0.55);
  }`;
function bladeGeometry() {
  // a tapering blade, 4 rows high
  const ys = [0, 0.35, 0.68, 1], ws = [1, 0.8, 0.5, 0];
  const pos = [], idx = [];
  ys.forEach((y, i) => { if (i < 3) { pos.push(-0.5 * ws[i], y, 0, 0.5 * ws[i], y, 0); } else pos.push(0, y, 0); });
  idx.push(0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function flowerGeometry() {
  // a thin stem (colour 0) and a little five-petal head (colour 1)
  const pos = [], mix = [], idx = [];
  pos.push(-0.06, 0, 0, 0.06, 0, 0, 0, 0.96, 0); mix.push(0, 0, 0); idx.push(0, 1, 2);
  const c0 = pos.length / 3; pos.push(0, 1.0, 0); mix.push(1);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.45 : 1.0; pos.push(Math.cos(a) * r, 1.0 + (i % 2 ? 0 : 0.18), Math.sin(a) * r); mix.push(1); }
  for (let i = 0; i < 10; i++) idx.push(c0, c0 + 1 + i, c0 + 1 + (i + 1) % 10);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 1));
  g.setIndex(idx);
  return g;
}
const grassMats = [];
function grassMaterial(flower) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uWind: { value: SETTINGS.wind }, uSun: { value: sunDir }, uSunColor: { value: sunColor },
      uBase: { value: new THREE.Color(SETTINGS.grassBase) }, uTip: { value: new THREE.Color(SETTINGS.grassTip) }, uDry: { value: new THREE.Color(SETTINGS.grassDry) },
      uAmb: { value: hazeColor }, ...fogU },
    vertexShader: `
      attribute vec3 iPos; attribute vec4 iShape; ${flower ? 'attribute vec3 iColor; attribute float aMix; varying vec3 vCol; varying float vMix;' : ''}
      varying float vT; varying float vVar; varying vec3 vWorld; varying vec3 vN; varying float vGust; varying float vPatch;
      ${WIND_GLSL}
      void main(){
        float t = position.y;
        // iShape: x = height, y = width, z = yaw, w = colour variation
        vec3 p = vec3(position.x * iShape.y, t * iShape.x, position.z * iShape.y);
        ${flower ? '' : 'p.z += 0.25 * t * t * iShape.x;'}
        float c = cos(iShape.z), s = sin(iShape.z);
        p.xz = mat2(c, -s, s, c) * p.xz;
        float gust = windGust(iPos.xz);
        vec2 b = windBend(iPos.xz, gust);
        float k = t * t * iShape.x;
        p.x += b.x * k; p.z += b.y * k; p.y -= length(b) * k * 0.28;
        vec4 w = modelMatrix * vec4(iPos + p, 1.0);
        vT = t; vVar = iShape.w; vWorld = w.xyz; vGust = gust;
        vPatch = smoothstep(0.35, 0.9, sin(iPos.x * 0.21 + sin(iPos.z * 0.13) * 2.0) * sin(iPos.z * 0.17 - iPos.x * 0.05) * 0.5 + 0.5);
        vN = normalize(vec3(-s * 0.6 + b.x * 0.3, 1.0, c * 0.6 + b.y * 0.3));
        ${flower ? 'vCol = iColor; vMix = aMix;' : ''}
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uSun; uniform vec3 uSunColor; uniform vec3 uBase; uniform vec3 uTip; uniform vec3 uDry; uniform vec3 uAmb;
      varying float vT; varying float vVar; varying vec3 vWorld; varying vec3 vN; varying float vGust; varying float vPatch;
      ${flower ? 'varying vec3 vCol; varying float vMix;' : ''}
      ${FOG_GLSL}
      void main(){
        vec3 tip = mix(uTip, uDry, vPatch * 0.55 + clamp(vVar - 0.8, 0.0, 1.0));
        vec3 col = mix(uBase, tip, smoothstep(0.0, 1.0, vT));
        col *= 0.82 + vVar * 0.36;
        ${flower ? 'col = mix(col, vCol, vMix);' : ''}
        vec3 V = normalize(cameraPosition - vWorld);
        float sunL = max(dot(normalize(vN), uSun), 0.0) * 0.6 + 0.4;
        float ao = mix(0.35, 1.0, smoothstep(0.0, 0.75, vT));
        vec3 lit = col * (uAmb * 0.9 + uSunColor * sunL * 1.05) * ao;
        // sunlight glowing through the blades when you look towards the sun
        float back = pow(max(dot(-V, uSun), 0.0), 3.0);
        lit += col * uSunColor * back * vT * 0.9;
        // the gusts make the grass shimmer lighter as they pass
        lit *= 1.0 + vGust * vT * 0.35;
        lit = dreamFog(lit, vWorld);
        gl_FragColor = vec4(lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.uniforms.uFogSun = fogU.uFogSun;
  grassMats.push(mat);
  return mat;
}
function scatterOnHill(count, perPoint) {
  // split into a grid of chunks so the ones behind you are skipped
  const N = 6, cell = (PLATEAU_R + 8) * 2 / N, chunks = [];
  for (let i = 0; i < N * N; i++) chunks.push([]);
  let made = 0, guard = 0;
  while (made < count && guard < count * 4) {
    guard++;
    const r = Math.sqrt(rnd()) * (PLATEAU_R + 6), a = rnd() * 6.28, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (rnd() < pathMask(x, z) * 1.3 || noGrass(x, z)) continue;
    const cx = Math.min(N - 1, Math.floor((x + PLATEAU_R + 8) / cell)), cz = Math.min(N - 1, Math.floor((z + PLATEAU_R + 8) / cell));
    chunks[cz * N + cx].push(perPoint(x, hillHeight(x, z) - 0.03, z));
    made++;
  }
  return chunks.filter(c => c.length);
}
function buildGrass() {
  const base = bladeGeometry(), mat = grassMaterial(false);
  const chunks = scatterOnHill(SETTINGS.grassCount, (x, y, z) => [x, y, z, rr(0.22, 0.5) * (0.75 + 0.5 * (noise(x * 0.08, z * 0.08) + 0.5)), rr(0.028, 0.05), rnd() * 6.28, rnd()]);
  for (const list of chunks) {
    const g = base.clone();
    const iPos = new Float32Array(list.length * 3), iShape = new Float32Array(list.length * 4);
    list.forEach((b, i) => { iPos.set(b.slice(0, 3), i * 3); iShape.set(b.slice(3), i * 4); });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
    g.setAttribute('iShape', new THREE.InstancedBufferAttribute(iShape, 4));
    g.instanceCount = list.length;
    setChunkBounds(g, iPos);
    scene.add(new THREE.Mesh(g, mat));
  }
}
function buildFlowers() {
  const base = flowerGeometry(), mat = grassMaterial(true), cols = SETTINGS.flowerColors.map(c => new THREE.Color(c));
  const chunks = scatterOnHill(SETTINGS.flowerCount, (x, y, z) => { const c = pick(cols); return [x, y, z, rr(0.25, 0.55), rr(0.04, 0.07), rnd() * 6.28, rnd(), c.r, c.g, c.b]; });
  for (const list of chunks) {
    const g = base.clone();
    const iPos = new Float32Array(list.length * 3), iShape = new Float32Array(list.length * 4), iColor = new Float32Array(list.length * 3);
    list.forEach((b, i) => { iPos.set(b.slice(0, 3), i * 3); iShape.set(b.slice(3, 7), i * 4); iColor.set(b.slice(7), i * 3); });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
    g.setAttribute('iShape', new THREE.InstancedBufferAttribute(iShape, 4));
    g.setAttribute('iColor', new THREE.InstancedBufferAttribute(iColor, 3));
    g.instanceCount = list.length;
    setChunkBounds(g, iPos);
    scene.add(new THREE.Mesh(g, mat));
  }
}
function setChunkBounds(g, iPos) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < iPos.length; i += 3) box.expandByPoint(v.set(iPos[i], iPos[i + 1], iPos[i + 2]));
  box.expandByScalar(1.5);
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
}

// =====================================================================
//  stone bridges with tiny houses on them
// =====================================================================
let houseMat, roofMat;
const HOUSE_WALLS = ['#ffffff', '#fff3dc', '#f6e3c6', '#e9d9c0', '#f3ead9', '#e8cdb0'];
const ROOFS = ['#a84a2f', '#9b3f2a', '#b85a36', '#7a4a3a', '#5d6b7a', '#8a3b2b', '#6f7f8f'];
// the sky city is quieter: pale walls and mostly slate-grey roofs
const CITY_WALLS = ['#e6e3dc', '#d9d6cf', '#cfcbc2', '#ece6da', '#c8c6c0'];
const CITY_ROOFS = ['#5d6670', '#6b7480', '#545c66', '#7a828c', '#6a5f58', '#8a4e3c'];
function buildBridges() {
  houseMat = std({ map: windowTex, roughness: 0.85 }); roofMat = std({ color: '#ffffff', roughness: 0.75 });
  const SPAN = 46, WIDTH = 16, DECK_Y = 38;
  const shape = new THREE.Shape();
  shape.moveTo(-SPAN / 2, -60); shape.lineTo(SPAN / 2, -60); shape.lineTo(SPAN / 2, DECK_Y); shape.lineTo(-SPAN / 2, DECK_Y); shape.lineTo(-SPAN / 2, -60);
  const hole = new THREE.Path();
  const hw = SPAN / 2 - 5, springY = 6;
  hole.moveTo(-hw, -60); hole.lineTo(hw, -60); hole.lineTo(hw, springY); hole.absarc(0, springY, hw, 0, Math.PI, false); hole.lineTo(-hw, -60);
  shape.holes.push(hole);
  const archGeo = new THREE.ExtrudeGeometry(shape, { depth: WIDTH, bevelEnabled: false });
  archGeo.translate(0, 0, -WIDTH / 2);
  const parapet = new THREE.BoxGeometry(SPAN, 2.2, 1.2);
  const archMat = triMat({ tex: 'brick', scale: 1 / 5, sat: 0.4, tint: '#b8ab98', bump: 1.0 });
  let spans = 0;
  const bridgeSpans = BRIDGES.map(([a, b]) => { const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / SPAN); spans += n; return n; });
  const arches = new THREE.InstancedMesh(archGeo, archMat, spans);
  const rails = new THREE.InstancedMesh(parapet, archMat, spans * 2);
  const houseBox = new THREE.BoxGeometry(1, 1, 1); houseBox.translate(0, 0.5, 0);
  const roofGeo = new THREE.ConeGeometry(0.75, 1, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, 0.5, 0);
  const maxHouses = spans * 6;
  const houses = new THREE.InstancedMesh(houseBox, houseMat, maxHouses), roofs = new THREE.InstancedMesh(roofGeo, roofMat, maxHouses);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let ai = 0, ri = 0, hi = 0;
  BRIDGES.forEach(([a, b], bi) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx);
    q.setFromAxisAngle(up, ang);
    const n = bridgeSpans[bi], dirX = dx / len, dirZ = dz / len, sideX = -dirZ, sideZ = dirX;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * SPAN, x = a[0] + dirX * t, z = a[1] + dirZ * t;
      m.compose(p.set(x, 0, z), q, s.set(1, 1, 1)); arches.setMatrixAt(ai++, m);
      for (const sd of [-1, 1]) { m.compose(p.set(x + sideX * sd * (WIDTH / 2 - 0.6), DECK_Y + 1.1, z + sideZ * sd * (WIDTH / 2 - 0.6)), q, s.set(1, 1, 1)); rails.setMatrixAt(ri++, m); }
      // a few small houses along both sides of the deck
      for (const sd of [-1, 1]) {
        let along = -SPAN / 2 + rr(0, 3);
        while (along < SPAN / 2 - 4 && hi < maxHouses) {
          const w = rr(4.5, 8), d = rr(4, 5.5), h = rr(6, 15);
          if (rnd() < 0.85) {
            const hx = x + dirX * (along + w / 2) + sideX * sd * (WIDTH / 2 - d / 2 - 1.3), hz = z + dirZ * (along + w / 2) + sideZ * sd * (WIDTH / 2 - d / 2 - 1.3);
            m.compose(p.set(hx, DECK_Y, hz), q, s.set(w, h, d)); houses.setMatrixAt(hi, m); houses.setColorAt(hi, col.set(pick(HOUSE_WALLS)));
            const rh = rr(3, 6);
            m.compose(p.set(hx, DECK_Y + h, hz), q, s.set(w * 0.98, rh, d * 0.98)); roofs.setMatrixAt(hi, m); roofs.setColorAt(hi, col.set(pick(ROOFS)));
            hi++;
          }
          along += w + rr(0.3, 2.5);
        }
      }
    }
  });
  houses.count = roofs.count = hi;
  scene.add(arches, rails, houses, roofs);
}

// =====================================================================
// =====================================================================
//  floating specks of light around you
// =====================================================================
let specks;
function buildSpecks() {
  const tex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,235,170,.6)'); gr.addColorStop(1, 'rgba(255,235,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const n = SETTINGS.lightSpecks, pos = new Float32Array(n * 3);
  const base = [];
  for (let i = 0; i < n; i++) base.push([rr(-35, 35), rr(0.3, 9), rr(-35, 35), rnd() * 6.28, rr(0.2, 0.6)]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  specks = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size: 0.22, color: new THREE.Color(2.2, 2.0, 1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  specks.userData.base = base;
  specks.frustumCulled = false;
  scene.add(specks);
}
function updateSpecks(t) {
  const pos = specks.geometry.attributes.position, base = specks.userData.base, cp = camera.position;
  base.forEach(([bx, by, bz, ph, sp], i) => {
    let x = bx + Math.sin(t * sp * 0.5 + ph) * 2 + t * 0.3, z = bz + Math.cos(t * sp * 0.4 + ph) * 2;
    x = ((x - cp.x + 35) % 70 + 70) % 70 - 35 + cp.x; z = ((z - cp.z + 35) % 70 + 70) % 70 - 35 + cp.z;
    const ground = Math.hypot(x, z) < PLATEAU_R ? hillHeight(x, z) : HILL_TOP - 10;
    pos.setXYZ(i, x, ground + by + Math.sin(t * sp + ph) * 0.6, z);
  });
  pos.needsUpdate = true;
}

let waterMat, skyDome;

// =====================================================================
//  the doors: five in a ring, a decorated path, and the main door
// =====================================================================
const DOOR_RING = 13;          // radius of the ring of doors
const MAIN_DOOR_Z = -36;       // the main door stands at the end of the path, by the edge
const PATH_START = -11, PATH_HALF = 1.6;
const usables = [];            // things you can click (the engine reads this list)
const obstacles = [];          // things you can't walk through: [x, z, radius]
const doorSpots = {};          // where each room's door stands (to come back out in front of it)
let mainDoor;
const animated = [];           // little things that move every frame

function usable(obj, hint, use, range = 4.5) { obj.userData.hint = hint; obj.userData.use = use; obj.userData.range = range; usables.push(obj); }

// the shape of an arched doorway: w wide, h tall to the top of the arch
function archShape(w, h) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  return s;
}
function archFrame(w, h, t) {   // a stone frame around an arched opening
  const s = new THREE.Shape(), R = w / 2 + t;
  s.moveTo(-R, -0.15); s.lineTo(R, -0.15); s.lineTo(R, h - w / 2); s.absarc(0, h - w / 2, R, 0, Math.PI, false); s.lineTo(-R, -0.15);
  s.holes.push(archShape(w, h));
  return s;
}
let woodTex, noteFont = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
function makeWoodTex() {
  woodTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#d9c2a0'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 4; p++) {   // four vertical planks with grain
      const x0 = p * w / 4;
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = `rgba(90,55,25,${rr(0.05, 0.18)})`; g.lineWidth = rr(0.5, 2);
        g.beginPath(); let x = x0 + rr(2, w / 4 - 2); g.moveTo(x, 0);
        for (let y = 0; y < h; y += 16) { x += rr(-0.8, 0.8); g.lineTo(x, y); }
        g.stroke();
      }
      g.fillStyle = 'rgba(60,35,15,.45)'; g.fillRect(x0, 0, 2, h);
    }
    g.fillStyle = 'rgba(60,35,15,.25)'; g.fillRect(0, h * 0.18, w, 6); g.fillRect(0, h * 0.78, w, 6);   // cross boards
  });
}
function textTex(lines, { w = 512, h = 128, bg = '#f4ecdb', fg = '#4a3823', font = 'Georgia, serif', size = 54, border = '#b89a6a', rotate = 0 } = {}) {
  return canvasTex(w, h, g => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${size}px ${font}`;
    // wrap long text
    const out = [];
    for (const line of [].concat(lines)) {
      let cur = '';
      for (const word of String(line).split(' ')) { if (g.measureText(cur + word).width > w * 0.84 && cur) { out.push(cur.trim()); cur = ''; } cur += word + ' '; }
      out.push(cur.trim());
    }
    const lh = size * 1.25;
    out.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (out.length - 1) / 2) * lh));
  });
}
function goldMat() { return std({ color: '#e2b956', metalness: 0.85, roughness: 0.32 }); }

function buildDoor(room, angle, ctx) {
  const x = Math.cos(angle) * DOOR_RING, z = Math.sin(angle) * DOOR_RING, y = hillHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); g.lookAt(0, y, 0); scene.add(g);
  const W = 1.5, H = 2.75;
  const stone = triMat({ tex: 'rock', scale: 1 / 1.3, sat: 0.35, tint: '#a99f8c', bump: 1.4 });
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(archFrame(W, H, 0.32), { depth: 0.42, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 24 }), stone);
  frame.position.z = -0.21; frame.castShadow = frame.receiveShadow = true; g.add(frame);
  const wood = std({ map: woodTex, color: room.color, roughness: 0.7 });
  const panelGeo = new THREE.ExtrudeGeometry(archShape(W, H), { depth: 0.09, bevelEnabled: false, curveSegments: 24 });
  // ExtrudeGeometry's UVs are in metres: scale them so the planks fit the door
  const uv = panelGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + 0.5, uv.getY(i) / H);
  const panel = new THREE.Mesh(panelGeo, wood); panel.position.z = -0.05; panel.castShadow = true; g.add(panel);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), goldMat()); knob.position.set(0.52, 1.1, 0.08); g.add(knob);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.2), goldMat()); plate.position.set(0.52, 1.02, 0.045); g.add(plate);
  // name above the arch
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.36), std({ map: textTex(room.name, { size: 58 }), roughness: 0.8 }));
  sign.position.set(0, H + 0.62, 0.22); g.add(sign);
  // the little paper note stuck on the door
  const noteText = (ctx.content.doorNotes || {})[room.id] || '';
  if (noteText) {
    // pinned to the door, as big as its text needs, so it can be read just by walking up
    const card = noteCard(noteText, { maxW: 1.0, maxH: 1.55, minW: 0.5, shape: 0.9, size: 1.45 }), note = new THREE.Mesh(new THREE.PlaneGeometry(card.w, card.h), std({ map: card.map, transparent: true, roughness: 0.9, emissive: '#ffffff', emissiveMap: card.map, emissiveIntensity: 0.25 }));
    note.position.set(-0.08, Math.max(1.55, 0.45 + card.h / 2), 0.06); note.rotation.z = rr(-0.03, 0.03); g.add(note);
  }
  // a small stone step
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.9), stone); step.position.set(0, 0.0, 0.5); step.receiveShadow = true; g.add(step);
  // a gold key floats above the doors whose key you've found
  const done = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 20), std({ color: '#ffd56a', emissive: '#ffb627', emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.3 }));
  done.position.set(0, H + 1.05, 0.25); done.visible = false; g.add(done);
  animated.push(t => { done.visible = ctx.keys.has(room.id); done.rotation.y = t * 1.5; });
  usable(panel, () => ctx.keys.has(room.id) ? `${room.name} (key found) · click to go in again` : `click to open the ${room.name} door`, () => ctx.goTo(room.id), 4.5);
  obstacles.push([x, z, 1.15]);
  doorSpots[room.id] = { x, z };
}

function buildPath() {
  // flat stones laid in a winding double row
  const stone = triMat({ tex: 'rock', scale: 1 / 1.1, sat: 0.3, tint: '#8f887b', bump: 1.4 });
  const slab = new THREE.CylinderGeometry(1, 1, 0.12, 9);
  const list = [];
  for (let z = PATH_START; z > MAIN_DOOR_Z + 2.5; z -= 0.62) {
    for (const side of [-0.55, 0.55]) list.push([side + rr(-0.12, 0.12), z + rr(-0.1, 0.1), rr(0.34, 0.46), rr(0.26, 0.36)]);
  }
  const mesh = new THREE.InstancedMesh(slab, stone, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach(([x, z, sx, sz], i) => {
    e.set(rr(-0.03, 0.03), rnd() * 6.28, rr(-0.03, 0.03)); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, hillHeight(x, z) + 0.02, z), q, new THREE.Vector3(sx, 1, sz)); mesh.setMatrixAt(i, m);
  });
  mesh.receiveShadow = true; scene.add(mesh);

  // lanterns on both sides
  const metal = std({ color: '#2d2a27', metalness: 0.6, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#ffbf5e', emissiveIntensity: 2.4, roughness: 0.3 });
  for (let z = PATH_START - 1.5; z > MAIN_DOOR_Z + 3; z -= 4.2) {
    for (const s of [-1, 1]) {
      const x = s * 2.3, y = hillHeight(x, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.55, 8), metal); post.position.set(x, y + 0.78, z); post.castShadow = true; scene.add(post);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), glass); lamp.position.set(x, y + 1.68, z); scene.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 4), metal); cap.rotation.y = Math.PI / 4; cap.position.set(x, y + 1.9, z); scene.add(cap);
      obstacles.push([x, z, 0.25]);
      const ph = rnd() * 10; animated.push(t => { glass.emissiveIntensity = 2.2 + Math.sin(t * 3.1 + ph) * 0.15; });
    }
  }

  // flowery arches over the path
  const white = std({ color: '#f1ece2', roughness: 0.6 });
  const leaf = std({ color: '#5f9444', roughness: 0.95, envMapIntensity: 0.4 });
  const bloomCols = ['#ffb3cf', '#ffffff', '#ffd1e3', '#f7a6c4', '#fff3c4'].map(c => std({ color: c, roughness: 0.85, envMapIntensity: 0.5 }));
  const bud = new THREE.IcosahedronGeometry(1, 0);   // little faceted leaves and blossoms
  for (const z of [-16.5, -23.5, -30.5]) {
    const y = hillHeight(0, z), R = 1.75;
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), white); p.position.set(s * R, y + 0.8, z); p.castShadow = true; scene.add(p); obstacles.push([s * R, z, 0.2]); }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.06, 8, 40, Math.PI), white); arc.position.set(0, y + 1.6, z); arc.castShadow = true; scene.add(arc);
    // leaves and blossoms climbing all over it
    const leaves = new THREE.InstancedMesh(bud, leaf, 520), blooms = bloomCols.map(c => new THREE.InstancedMesh(bud, c, 60));
    const counts = blooms.map(() => 0);
    for (let i = 0; i < 520; i++) {
      const a = rnd(), onArc = a < 0.62;
      let px, py;
      if (onArc) { const th = rnd() * Math.PI; px = Math.cos(th) * R; py = 1.6 + Math.sin(th) * R; } else { const s = rnd() < 0.5 ? -1 : 1; px = s * R; py = rnd() * 1.6; }
      const pos = new THREE.Vector3(px + rr(-0.12, 0.12), y + py + rr(-0.1, 0.1), z + rr(-0.12, 0.12));
      m.compose(pos, q.setFromEuler(e.set(rnd() * 6, rnd() * 6, 0)), new THREE.Vector3(rr(0.05, 0.08), rr(0.025, 0.04), rr(0.05, 0.08)));
      leaves.setMatrixAt(i, m);
      if (rnd() < 0.45) {
        const k = Math.floor(rnd() * blooms.length);
        if (counts[k] < 60) { m.compose(pos.add(new THREE.Vector3(rr(-0.08, 0.08), rr(-0.04, 0.08), rr(-0.08, 0.08))), q, new THREE.Vector3().setScalar(rr(0.045, 0.07))); blooms[k].setMatrixAt(counts[k]++, m); }
      }
    }
    blooms.forEach((b, k) => { b.count = counts[k]; scene.add(b); });
    leaves.castShadow = true; scene.add(leaves);
  }
}

function buildMainDoor(ctx) {
  const z = MAIN_DOOR_Z, y = hillHeight(0, z);
  const g = new THREE.Group(); g.position.set(0, y, z); scene.add(g);   // faces +z, towards the ring
  const W = 3.0, H = 4.8;
  const stone = triMat({ tex: 'rock', scale: 1 / 1.6, sat: 0.3, tint: '#b5ab97', bump: 1.3 });
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(archFrame(W, H, 0.6), { depth: 0.8, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 32 }), stone);
  frame.position.z = -0.4; frame.castShadow = frame.receiveShadow = true; g.add(frame);
  // two steps up to it
  for (let i = 0; i < 2; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(4.6 - i * 0.6, 0.18, 1.2 - i * 0.35), stone); st.position.set(0, 0.0 + i * 0.18, 0.75 - i * 0.18); st.receiveShadow = true; g.add(st); }
  // the two door leaves, hinged at the sides
  const wood = std({ map: woodTex, color: '#7a4b2a', roughness: 0.6 });
  const gold = goldMat();
  const leaves = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(s * W / 2, 0, 0); g.add(hinge);
    const half = new THREE.Shape(), r = W / 2;
    // each leaf is half of the arched opening
    if (s < 0) { half.moveTo(0, 0); half.lineTo(r, 0); half.lineTo(r, H); half.absarc(r, H - r, r, Math.PI / 2, Math.PI, false); half.lineTo(0, 0); }
    else { half.moveTo(0, 0); half.lineTo(-r, 0); half.lineTo(-r, H); half.absarc(-r, H - r, r, Math.PI / 2, 0, true); half.lineTo(0, 0); }
    const geo = new THREE.ExtrudeGeometry(half, { depth: 0.12, bevelEnabled: false, curveSegments: 24 });
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / r * s * -1, uv.getY(i) / H);
    const leafMesh = new THREE.Mesh(geo, wood); leafMesh.position.z = -0.06; leafMesh.castShadow = true; hinge.add(leafMesh);
    for (const by of [0.7, 2.2, 3.6]) { const band = new THREE.Mesh(new THREE.BoxGeometry(r * 0.92, 0.07, 0.03), gold); band.position.set(-s * r * 0.5, by, 0.07); hinge.add(band); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 20), gold); ring.position.set(-s * (r - 0.25), 1.35, 0.1); hinge.add(ring);
    leaves.push({ hinge, s });
    usable(leafMesh, () => ctx.keys.size >= ctx.rooms.length ? (mainDoor.opening ? 'go on in' : mainDoor.scene.step && mainDoor.scene.step !== 'stand' ? '' : 'click to open the main door') : `the main door needs ${ctx.rooms.length - ctx.keys.size} more key${ctx.rooms.length - ctx.keys.size === 1 ? '' : 's'}`, () => tryMainDoor(ctx), 5);
  }
  // behind the doors: soft starlight waiting
  const starTex = canvasTex(256, 512, (gg, w, h) => {
    const gr = gg.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1230'); gr.addColorStop(1, '#2a3a78'); gg.fillStyle = gr; gg.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { gg.fillStyle = `rgba(255,255,255,${rr(0.3, 1)})`; gg.beginPath(); gg.arc(rnd() * w, rnd() * h, rr(0.5, 1.8), 0, 7); gg.fill(); }
  });
  const night = new THREE.Mesh(new THREE.ShapeGeometry(archShape(W, H), 24), new THREE.MeshBasicMaterial({ map: starTex, fog: false }));
  const nuv = night.geometry.attributes.uv; for (let i = 0; i < nuv.count; i++) nuv.setXY(i, nuv.getX(i) / W + 0.5, nuv.getY(i) / H);
  night.position.z = -0.3; g.add(night);
  // the keyholes in an arc above the doors, one for each room's key
  const holes = [];
  ctx.rooms.forEach((room, i) => {
    const a = Math.PI * (0.82 - i * 0.64 / (ctx.rooms.length - 1)) - 0.25 * 0;
    const rr2 = W / 2 + 0.3;
    const px = Math.cos(a) * rr2, py = H - W / 2 + Math.sin(a) * rr2 + 0.05;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 24), gold); rim.position.set(px, py, 0.5); g.add(rim);
    const glow = new THREE.MeshStandardMaterial({ color: '#1a120a', emissive: '#ffb627', emissiveIntensity: 0, roughness: 0.4 });
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), glow); dot.position.set(px, py, 0.49); g.add(dot);
    holes.push({ room, glow });
  });
  // big lanterns either side
  const metal = std({ color: '#2d2a27', metalness: 0.6, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#ffbf5e', emissiveIntensity: 2.6 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), metal); p.position.set(s * 2.9, 1.3, 0.6); g.add(p);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), glass); l.position.set(s * 2.9, 2.8, 0.6); g.add(l);
    obstacles.push([s * 2.9, z + 0.6, 0.3]);
  }
  const shut = [[0, z, 1.9], [-1.6, z, 1.2], [1.6, z, 1.2]]; obstacles.push(...shut);
  mainDoor = { leaves, holes, open: 0, opening: false, shut, night };
  // the first time it opens, someone drops in (js/worlds/hill-door.js)
  mainDoor.scene = createDoorScene({ ctx, scene, usables, door: { x: 0, z, y: hillHeight, open: () => openMainDoor() } });
  animated.push((t, dt) => {
    holes.forEach(h => { const want = ctx.keys.has(h.room.id) ? 3 : 0; h.glow.emissiveIntensity += (want - h.glow.emissiveIntensity) * Math.min(1, dt * 3); h.glow.color.set(ctx.keys.has(h.room.id) ? '#ffd56a' : '#1a120a'); });
    if (mainDoor.opening) mainDoor.open = Math.min(1, mainDoor.open + dt * 0.45);
    const k = mainDoor.open * mainDoor.open * (3 - 2 * mainDoor.open);
    leaves.forEach(({ hinge, s }) => { hinge.rotation.y = -s * k * 1.7; });
  });
}
function tryMainDoor(ctx) {
  const left = ctx.rooms.length - ctx.keys.size;
  if (left > 0) { ctx.flash(`You still need ${left} more key${left === 1 ? '' : 's'}.`); return; }
  if (mainDoor.opening) return;
  if (!mainDoor.scene.start()) openMainDoor();
}
function openMainDoor() {   // swings open; now you can walk through
  if (mainDoor.opening) return;
  mainDoor.opening = true;
  const [mid, l, r] = mainDoor.shut; mid[2] = -9; l[0] = -2.35; r[0] = 2.35; l[2] = r[2] = 0.55;
}
function throughMainDoor(ctx) {
  const p = camera.position; if (mainDoor.open > 0.6 && !mainDoor.gone && Math.abs(p.x) < 1.5 && p.z < MAIN_DOOR_Z + 0.95 && p.z > MAIN_DOOR_Z - 1.5) { mainDoor.gone = true; ctx.goTo('balcony'); }
}
// no grass on the path, the door steps or under the main door
function noGrass(x, z) {
  if (Math.abs(x) < PATH_HALF && z < PATH_START + 0.5 && z > MAIN_DOOR_Z - 1) return true;
  if (Math.abs(x) < 2.6 && z < MAIN_DOOR_Z + 1.6 && z > MAIN_DOOR_Z - 1) return true;
  for (const k in doorSpots) { const d = doorSpots[k]; if (Math.hypot(x - d.x, z - d.z) < 1.3) return true; }
  return false;
}

// =====================================================================
//  the world object the engine uses
// =====================================================================
export async function createHill(ctx) {
  renderer = ctx.renderer; camera = ctx.camera;
  await loadTextures(ctx.progress); await fontReady;
  const steps = [
    ['the sky', () => { makeCanvasTextures(); makeWoodTex(); skyDome = buildSky(); }],
    ['the plains', () => { buildTerrain(); waterMat = buildWater(); }],
    ['the hill', () => buildHill()],
    ['the doors', () => {
      ctx.rooms.forEach((room, i) => buildDoor(room, Math.PI / 2 + (i - (ctx.rooms.length - 1) / 2) * 0.6, ctx));
      buildPath(); buildMainDoor(ctx);
    }],
    ['the grass', () => { buildGrass(); buildFlowers(); }],
    ['the bridges', () => buildBridges()],
    ['light', () => buildSpecks()],
  ];
  // the land below: forests, villages, windmills, the train, balloons... (js/worlds/land.js)
  let land = null;
  steps.push(['the land below', async () => {
    land = await createLand({
      scene, renderer, camera, std, fogU, FOG_GLSL, sunDir, sun,
      terrainHeight, waterAmount, groundAt: (x, z) => Math.hypot(x, z) < 520 ? hillHeight(x, z) : terrainHeight(x, z),
      progress: (k, label) => ctx.progress(0.5 + 0.5 * (steps.length - 1 + k) / steps.length, label),
    });
  }]);
  for (let i = 0; i < steps.length; i++) {
    ctx.progress(0.5 + 0.5 * i / steps.length, 'building ' + steps[i][0]);
    await new Promise(r => setTimeout(r, 15));
    await steps[i][1]();
  }
  ctx.progress(1, 'ready');
  return {
    name: 'hill', scene, exposure: SETTINGS.exposure, usables, obstacles,
    // where you appear: in the middle looking down the path, or in front of the door you came out of
    spawn(from) {
      const d = doorSpots[from];
      if (!d) return { x: 0, z: -3, yaw: 0 };
      const k = (DOOR_RING - 2.4) / DOOR_RING;
      return { x: d.x * k, z: d.z * k, yaw: Math.atan2(d.x, d.z) };
    },
    groundY: (x, z) => hillHeight(x, z),
    clamp(p) { const r = Math.hypot(p.x, p.z); if (r > WALK_R) { p.x *= WALK_R / r; p.z *= WALK_R / r; } },
    update(t, dt) {
      for (const m of grassMats) m.uniforms.uTime.value = t;
      waterMat.uniforms.uTime.value = t;
      skyU.uRot.value += THREE.MathUtils.degToRad(SETTINGS.skyTurnSpeed) * dt;   // the sky and the sun turn slowly
      updateSunDir(); placeSun();
      skyDome.position.copy(camera.position);
      updateSpecks(t);
      fogU.uFogTime.value = t + 1;
      if (land) land.update(t, dt);
      for (const f of animated) f(t, dt);
      mainDoor.scene.update(t, dt); throughMainDoor(ctx);
    },
    mainDoor,
    resetMainDoor() { mainDoor.opening = mainDoor.gone = false; mainDoor.open = 0; mainDoor.scene.reset(); const [mid, l, r] = mainDoor.shut; mid[2] = 1.9; l[0] = -1.6; r[0] = 1.6; l[2] = r[2] = 1.2; },
  };
}
