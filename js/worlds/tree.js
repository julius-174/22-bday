// =====================================================================
//  THE WISHING TREE: a garden at dusk around a huge old tree. Photos
//  hang on strings at eye level with their notes floating beside them.
//  A swing hangs from one branch. Butterflies, fireflies, early stars.
// =====================================================================
import * as THREE from 'three';
import { makeKey, makeExitDoor } from './placeholder.js';
import { noteCard, fontReady } from './notes.js';

// ---- settings for this world ----
const TREE = {
  maxPhotos: 15,
  photoRing: 4.7,          // how far from the trunk the photos hang
  photoHeight: 1.72,       // centre of each photo, about eye level
  grass: 62000,
  butterflies: 12,
  fireflies: 160,
  gardenRadius: 15.5,      // where you can walk
};

// ---- small helpers ----
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rnd() * (b - a);
const smoothK = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = a => a[Math.floor(rnd() * a.length)];
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function wrapText(g, text, maxW) {
  const lines = []; let cur = '';
  for (const word of String(text).split(' ')) { if (g.measureText(cur + word).width > maxW && cur) { lines.push(cur.trim()); cur = ''; } cur += word + ' '; }
  lines.push(cur.trim()); return lines;
}
// a curved tube that gets thinner along its length (trunk, branches, roots)
function taperedTube(points, r0, r1, radial = 10, segs = 16) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    curve.getPointAt(t, c);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return { geo, curve };
}

export async function createTree(ctx) {
  const scene = new THREE.Scene();
  const usables = [], obstacles = [], animated = [];
  const loader = new THREE.TextureLoader();
  const load = async (n, srgb) => { const t = await loader.loadAsync(`textures/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  ctx.progress(0.1, 'walking into the garden');
  const [barkMap, barkNor, groundMap, groundNor] = await Promise.all([load('rock_diff', true), load('rock_nor'), load('ground_diff', true), load('ground_nor')]);
  const sunDir = new THREE.Vector3(-0.82, 0.07, -0.56).normalize();   // a low sun in the west
  const step = async (f, label) => { ctx.progress(f, label); await new Promise(r => setTimeout(r, 10)); };

  // ===== sky: dusk gradient, a low warm sun, wisps of pink cloud, a few early stars =====
  await step(0.2, 'painting the dusk');
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: sunDir }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
    fragmentShader: `
      uniform vec3 uSun; uniform float uTime; varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n(p); p *= 2.07; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float y = clamp(d.y, -0.2, 1.0), s = max(dot(d, uSun), 0.0);
        vec3 zen = vec3(0.022, 0.032, 0.125), mid = vec3(0.30, 0.215, 0.46), hor = vec3(1.25, 0.62, 0.42);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, y));
        c = mix(c, zen, smoothstep(0.14, 0.62, y));
        c += vec3(1.4, 0.75, 0.35) * pow(s, 6.0) * 0.8 * (1.0 - smoothstep(0.0, 0.4, y));   // glow around the sun
        c += vec3(4.0, 2.6, 1.4) * smoothstep(0.9985, 0.9993, s);                              // the sun's disc
        // thin streaky clouds near the horizon, lit pink and gold on the sun side
        vec2 cp = d.xz / max(d.y + 0.12, 0.05) * vec2(0.35, 1.2);
        float cl = smoothstep(0.52, 0.82, fbm(cp * 1.3 + vec2(uTime * 0.004, 0.0)));
        cl *= smoothstep(0.02, 0.1, y) * (1.0 - smoothstep(0.3, 0.55, y));
        vec3 cloudCol = mix(vec3(0.55, 0.38, 0.58), vec3(1.5, 0.85, 0.6), pow(s, 2.0));
        c = mix(c, cloudCol, cl * 0.75);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  // lots of twinkling stars, thinning out towards the glow of the sunset
  { const n = 4200, p = new Float32Array(n * 3), a = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color(), cs = new Float32Array(n * 3); for (let i = 0; i < n; i++) { do v.set(rr(-1, 1), rr(0.06, 1), rr(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 0.05); v.normalize(); const low = smoothK(0.05, 0.3, v.y), west = 1 - 0.85 * smoothK(0.55, 0.97, v.dot(sunDir)), b = Math.pow(rnd(), 9); v.multiplyScalar(850).toArray(p, i * 3); a.set([2.7 + b * 6.5, rr(0, 60), (0.7 + 0.8 * rnd() + b * 4) * low * west], i * 3); c.set(pick(['#ffffff', '#dfe8ff', '#fff0d8', '#ffe3ee'])).toArray(cs, i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 3)); g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); const u = { uTime: { value: 0 }, uPx: { value: 1 } };
    const stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 aS, color; uniform float uTime, uPx; varying vec3 vC; void main(){ vC = color * aS.z * (.68 + .32 * sin(uTime * (.9 + fract(aS.y) * 2.) + aS.y)); gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; gl_PointSize = aS.x * uPx; }', fragmentShader: 'varying vec3 vC; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); gl_FragColor = vec4(vC * (exp(-d * d * 30.) + .25 * max(0., .5 - d) * max(0., 1. - 14. * min(abs(q.x), abs(q.y)))), 1.); }' })); stars.frustumCulled = false; stars.renderOrder = -0.99; scene.add(stars); animated.push(t => { u.uTime.value = t; u.uPx.value = ctx.renderer.domElement.height / 1000; stars.position.copy(ctx.camera.position); }); }
  const hazeCol = new THREE.Color(0.95, 0.55, 0.45);

  // ===== light =====
  scene.add(new THREE.HemisphereLight('#b9a6e0', '#3a3a2a', 1.1));
  const sun = new THREE.DirectionalLight('#ffb27a', 2.4);
  sun.position.copy(sunDir).multiplyScalar(60).add(new THREE.Vector3(0, 20, 0)); sun.target.position.set(0, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 }); sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const warm = new THREE.PointLight('#ffc27a', 30, 16, 1.6); warm.position.set(0, 3.4, 0); scene.add(warm);   // glow under the canopy

  // ===== far away: layered hills fading into the dusk =====
  await step(0.3, 'shaping the hills');
  [[170, 18, '#6f5a7e'], [280, 34, '#8a6b8a'], [430, 60, '#b88592']].forEach(([R, H, col], k) => {
    const g = new THREE.CylinderGeometry(R, R, 1, 160, 1, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, H * (0.55 + 0.45 * Math.sin(a * 3 + k) * Math.sin(a * 7.3 + k * 2) + 0.2 * Math.sin(a * 17 + k))); }
      else p.setY(i, -2);
    }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, fog: false }));
    m.renderOrder = -1 + k * 0.01; scene.add(m);
  });

  // ===== ground: the garden lawn and the meadow beyond =====
  await step(0.38, 'laying the lawn');
  const groundGeo = new THREE.CircleGeometry(160, 96); groundGeo.rotateX(-Math.PI / 2);
  groundMap.repeat.set(70, 70); groundNor.repeat.set(70, 70);
  const groundMat = new THREE.MeshStandardMaterial({ map: groundMap, normalMap: groundNor, color: '#8fa36a', roughness: 0.95 });
  groundMat.onBeforeCompile = sh => {   // fade the far meadow into the dusk haze
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDist;').replace('#include <project_vertex>', '#include <project_vertex>\nvDist = length((modelMatrix * vec4(transformed, 1.0)).xz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDist;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(${hazeCol.r * 0.55}, ${hazeCol.g * 0.5}, ${hazeCol.b * 0.6}), smoothstep(30.0, 150.0, vDist));`);
  };
  const ground = new THREE.Mesh(groundGeo, groundMat); ground.receiveShadow = true; scene.add(ground);

  // ===== the tree =====
  await step(0.45, 'growing the tree');
  barkMap.repeat.set(2, 5); barkNor.repeat.set(2, 5);
  const barkMat = new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNor, normalScale: new THREE.Vector2(1.6, 1.6), color: '#9a7a62', roughness: 0.95 });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  // trunk with a flared base, and roots spreading out over the lawn
  add(taperedTube([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.05, 1.2, 0.05), new THREE.Vector3(-0.1, 2.4, 0.1), new THREE.Vector3(0.15, 3.3, -0.05)], 0.95, 0.55, 18, 20).geo, barkMat);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + rr(-0.2, 0.2), L = rr(1.6, 2.6);
    add(taperedTube([new THREE.Vector3(Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4), new THREE.Vector3(Math.cos(a) * 0.9, 0.12, Math.sin(a) * 0.9), new THREE.Vector3(Math.cos(a) * L, -0.05, Math.sin(a) * L)], 0.32, 0.05, 8, 10).geo, barkMat);
  }
  obstacles.push([0, 0, 1.25]);
  // the swing hangs from one long branch; the photos hang all around the rest
  const swingA = THREE.MathUtils.degToRad(215), swingR = 4.3;
  const leafSpots = [];   // where leaf clusters grow
  function branch(start, dir, len, r0, depth) {
    const pts = [start.clone()];
    const d = dir.clone(); let p = start.clone();
    for (let i = 0; i < 4; i++) { d.add(new THREE.Vector3(rr(-0.25, 0.25), rr(-0.12, 0.1), rr(-0.25, 0.25))).normalize(); d.y = Math.max(d.y, -0.15); p = p.clone().addScaledVector(d, len / 4); pts.push(p); }
    add(taperedTube(pts, r0, r0 * 0.35, depth > 1 ? 9 : 6, 10).geo, barkMat);
    if (depth > 0) {
      const kids = depth > 1 ? 3 : 2;
      for (let k = 0; k < kids; k++) {
        const at = pts[2 + Math.floor(rnd() * 3)];
        const nd = d.clone().add(new THREE.Vector3(rr(-0.9, 0.9), rr(0, 0.5), rr(-0.9, 0.9))).normalize();
        branch(at, nd, len * rr(0.45, 0.6), r0 * 0.45, depth - 1);
      }
    } else leafSpots.push(p);
    if (depth <= 1) leafSpots.push(pts[3]);
  }
  for (let i = 0; i < 8; i++) {   // big limbs spreading out wide and fairly low, like an old oak
    const a = i / 8 * Math.PI * 2 + 0.2;
    const start = new THREE.Vector3(Math.cos(a) * 0.3, rr(2.6, 3.2), Math.sin(a) * 0.3);
    branch(start, new THREE.Vector3(Math.cos(a), rr(0.35, 0.55), Math.sin(a)).normalize(), rr(5.2, 6.4), 0.34, 2);
  }
  // a strong, nearly level branch straight over the swing
  const swingTop = new THREE.Vector3(Math.cos(swingA) * swingR, 4.45, Math.sin(swingA) * swingR);
  add(taperedTube([new THREE.Vector3(Math.cos(swingA) * 0.3, 3.0, Math.sin(swingA) * 0.3), new THREE.Vector3(Math.cos(swingA) * 2.2, 4.1, Math.sin(swingA) * 2.2),
    swingTop.clone().add(new THREE.Vector3(0, 0.12, 0)), new THREE.Vector3(Math.cos(swingA) * 6.2, 4.7, Math.sin(swingA) * 6.2)], 0.3, 0.1, 10, 14).geo, barkMat);
  leafSpots.push(new THREE.Vector3(Math.cos(swingA) * 6.2, 4.9, Math.sin(swingA) * 6.2));

  // leaves: thousands of little leaf cards in clusters, swaying in the breeze
  await step(0.58, 'unfolding the leaves');
  const leafTex = canvasTex(256, 256, (g, w, h) => {
    for (let k = 0; k < 7; k++) {   // a small spray of leaves on one card
      g.save(); g.translate(w / 2 + rr(-60, 60), h / 2 + rr(-60, 60)); g.rotate(rr(0, 6.28));
      const L = rr(40, 70);
      g.fillStyle = `hsl(${rr(85, 115)}, ${rr(40, 60)}%, ${rr(30, 48)}%)`;
      g.beginPath(); g.moveTo(0, -L); g.quadraticCurveTo(L * 0.55, 0, 0, L); g.quadraticCurveTo(-L * 0.55, 0, 0, -L); g.fill();
      g.strokeStyle = 'rgba(30,50,20,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -L); g.lineTo(0, L); g.stroke();
      g.restore();
    }
  });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, color: '#ffffff' });
  const leafTime = { value: 0 };
  leafMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = leafTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = instanceMatrix[3].xyz;
      transformed += vec3(sin(uTime * 1.3 + ip.x * 0.7 + ip.y), sin(uTime * 1.7 + ip.z * 0.9) * 0.5, cos(uTime * 1.1 + ip.z * 0.6)) * 0.035 * (1.0 + position.y);`);
  };
  const leafGeo = new THREE.PlaneGeometry(0.75, 0.75);
  const perCluster = 46, leafCount = leafSpots.length * perCluster;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let li = 0;
  for (const s of leafSpots) {
    const rad = rr(1.1, 1.7);
    for (let k = 0; k < perCluster; k++) {
      const v = new THREE.Vector3(rr(-1, 1), rr(-0.55, 0.8), rr(-1, 1)).normalize().multiplyScalar(rad * Math.cbrt(rnd()));
      const p = s.clone().add(v); p.y = Math.max(p.y, 3.35);   // keep the canopy above head height
      m4.compose(p, q.setFromEuler(e.set(rr(0, 6.3), rr(0, 6.3), rr(0, 6.3))), new THREE.Vector3().setScalar(rr(0.75, 1.2)));
      leaves.setMatrixAt(li, m4);
      leaves.setColorAt(li, col.setHSL(rr(0.22, 0.3), rr(0.35, 0.55), rr(0.42, 0.62)));
      li++;
    }
  }
  leaves.castShadow = true; leaves.receiveShadow = true; scene.add(leaves);
  animated.push(t => { leafTime.value = t; });

  // ===== photos hanging on strings, each note floating clearly beside it =====
  await step(0.68, 'hanging the photos'); await fontReady;
  let photos = (ctx.content.photos?.tree || []).slice(0, TREE.maxPhotos);
  const placeholders = !photos.length;
  if (placeholders) photos = Array.from({ length: 10 }, (_, i) => ({ photo: '', note: 'your note for this photo goes here', n: i + 1 }));
  const gapHalf = THREE.MathUtils.degToRad(32);   // keep clear of the swing
  const free = Math.PI * 2 - gapHalf * 2, stepA = free / photos.length;
  const stringMat = new THREE.MeshBasicMaterial({ color: '#efe6d2' });
  const pegMat = new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.7 });
  const hangs = [];
  photos.forEach((ph, i) => {
    const a = swingA + gapHalf + stepA * (i + 0.5);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tangent = new THREE.Vector3(-out.z, 0, out.x);
    const top = 3.75 + rr(-0.15, 0.2);
    // the photo hangs from a pivot high up so it can sway; it faces outwards
    const pivot = new THREE.Group(); pivot.position.copy(out).multiplyScalar(TREE.photoRing).setY(top); pivot.lookAt(pivot.position.clone().add(out)); scene.add(pivot);
    // the sway goes on a child group, so it never fights the facing that lookAt() set (that flipped some photos upside down)
    const sway = new THREE.Group(); pivot.add(sway);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 4), stringMat); sway.add(str);
    const card = new THREE.Group(); sway.add(card);
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.03), pegMat); card.add(peg);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#fbf8f1', roughness: 0.85 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.008), frameMat); frame.castShadow = true; card.add(frame);
    const picMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.34 }), show = m => { picMat.map = picMat.emissiveMap = m; picMat.needsUpdate = true; };
    // the same picture on both sides, the right way round from each
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), picMat); card.add(pic);
    const back = new THREE.Mesh(pic.geometry, picMat); back.rotation.y = Math.PI; card.add(back);
    // the white frame takes the shape of the photo (nothing is cut off)
    let wide = 0.6; const shape = ar => { const w = ar > 1 ? 0.62 : 0.62 * ar, h = ar > 1 ? 0.62 / ar : 0.62; wide = w + 0.09; frame.scale.set(w + 0.09, h + 0.2, 1); pic.scale.set(w, h, 1); back.scale.copy(pic.scale); pic.position.set(0, 0.055, 0.005); back.position.set(0, 0.055, -0.005); const half = (h + 0.2) / 2, len = top - TREE.photoHeight - half; str.scale.y = len; str.position.y = -len / 2; card.position.y = -len - half; peg.position.y = half; place(); };
    // the note hangs beside it: as tall as the text needs, and also readable from both sides
    const noteG = new THREE.Group(), nb = new THREE.Vector3(), slot = 2 * TREE.photoRing * Math.sin(stepA / 2); scene.add(noteG); let nw = 0;
    function place() { if (!nw) return; nb.copy(out).multiplyScalar(TREE.photoRing).addScaledVector(tangent, wide / 2 + nw / 2 + 0.05).setY(Math.max(TREE.photoHeight, nh / 2 + 0.35)); noteG.position.copy(nb); noteG.lookAt(nb.clone().add(out)); }
    let nh = 0; if (ph.note) { const n = noteCard(ph.note, { maxW: Math.min(1.15, Math.max(0.6, slot - 0.85)), maxH: 2.1, minW: 0.5, shape: 0.9 }); nw = n.w; nh = n.h; const m = new THREE.MeshBasicMaterial({ map: n.map, transparent: true, color: '#e6dfd2' }), g = new THREE.PlaneGeometry(n.w, n.h); for (const s of [1, -1]) { const q = new THREE.Mesh(g, m); q.position.z = s * 0.003; if (s < 0) q.rotation.y = Math.PI; noteG.add(q); } }
    shape(1);
    if (ph.photo) {
      const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)); show(canvasTex(Math.round(im.width * k), Math.round(im.height * k), (g, w, h) => g.drawImage(im, 0, 0, w, h))); shape(im.width / im.height); };
      im.onerror = () => { console.warn(`wishing tree: couldn't load "${ph.photo}" — check the file name in content.js`); show(placeholderTex(i + 1)); }; im.src = ph.photo;
      for (const q of [pic, back]) usable(q, () => 'click to see the photo bigger', () => ctx.showPhoto(ph.photo, ''));
    } else show(placeholderTex(ph.n || i + 1));
    const phase = rr(0, 6.28);
    hangs.push({ sway, noteMesh: noteG, nb, phase });
  });
  animated.push(t => {
    for (const h of hangs) {
      h.sway.rotation.z = Math.sin(t * 0.9 + h.phase) * 0.035;             // a gentle sway on the string
      h.noteMesh.position.y = h.nb.y + Math.sin(t * 1.1 + h.phase) * 0.025;  // notes bob softly in the air
    }
  });
  function placeholderTex(n) {
    return canvasTex(256, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, `hsl(${(n * 47) % 360},45%,70%)`); gr.addColorStop(1, `hsl(${(n * 47 + 60) % 360},40%,45%)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.9)'; g.font = 'italic 28px Georgia'; g.textAlign = 'center'; g.fillText('your photo', w / 2, h / 2 - 4); g.fillText('here', w / 2, h / 2 + 28);
    });
  }
  function usable(obj, hint, use, range = 4) { obj.userData = { hint, use, range }; usables.push(obj); }

  // ===== paper lanterns hanging under the canopy =====
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#ffe2b8', emissive: '#ff9f45', emissiveIntensity: 1.6, roughness: 0.6 });
  for (let i = 0; i < 9; i++) {
    const a = swingA + gapHalf + (i + 0.5) * free / 9 + stepA * 0.5, r = rr(2.2, 3.4), y = rr(3.05, 3.3);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), lanternMat); l.scale.y = 1.25; l.position.set(Math.cos(a) * r, y, Math.sin(a) * r); scene.add(l);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.5, 3), stringMat); s.position.set(l.position.x, y + 0.45, l.position.z); scene.add(s);
  }

  // ===== the swing =====
  await step(0.76, 'tying the swing');
  const rope = 3.85, ropeMat = new THREE.MeshStandardMaterial({ color: '#cdb48a', roughness: 0.9 });
  const swing = new THREE.Group(); swing.position.copy(swingTop); scene.add(swing);
  const outS = new THREE.Vector3(Math.cos(swingA), 0, Math.sin(swingA));   // the swing swings in and out along this line
  swing.lookAt(swingTop.clone().add(outS));
  for (const s of [-0.32, 0.32]) { const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rope, 6), ropeMat); rp.position.set(s, -rope / 2, 0); rp.castShadow = true; swing.add(rp); }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.32), new THREE.MeshStandardMaterial({ color: '#8a5a36', roughness: 0.75 }));
  seat.position.y = -rope; seat.castShadow = true; swing.add(seat);
  const seatHit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.8, 0.8), new THREE.MeshBasicMaterial({ visible: false })); seatHit.position.y = -rope + 0.25; swing.add(seatHit);
  usable(seatHit, () => '', () => startRide(), 3);
  const swingBase = new THREE.Vector3(swingTop.x, 0, swingTop.z);
  obstacles.push([swingBase.x, swingBase.z, 0.45]);
  // riding: you sit and push off, a little higher each time, up to a high peak
  const ride = { on: false, angle: 0, amp: 0, phase: 0, eyeUp: 1.0 };
  const OMEGA = Math.sqrt(9.8 / rope), PEAK = 1.05;   // ~60° at the top of the swing
  function startRide() {
    if (ride.on) return;
    ride.on = true; ride.phase = 0; ride.amp = 0.12;
    ctx.camera.rotation.set(0, Math.atan2(-outS.x, -outS.z), 0);   // sit facing out over the garden
    ctx.setPrompt('click to jump off');
  }
  function stopRide(jumpOff) {
    ride.on = false;
    ctx.setPrompt(null);
    const p = ridePos(ride.angle);
    // the higher the swing is going, the farther you fly (but never too far)
    const dir = Math.cos(ride.phase) >= 0 ? 1 : -1;          // swinging outwards or back in
    const height = rope * (1 - Math.cos(ride.angle));        // how high the seat is right now
    const power = ride.amp / PEAK;
    const speed = 0.8 + 2.6 * power + 0.9 * height;
    ctx.camera.position.copy(p);
    ctx.launch(outS.x * speed * dir, 2.2 + 1.6 * power, outS.z * speed * dir);
  }
  function ridePos(angle) {   // where your eyes are when the swing is at this angle
    const seatP = swingTop.clone().addScaledVector(outS, Math.sin(angle) * rope); seatP.y -= Math.cos(angle) * rope;
    return seatP.add(new THREE.Vector3(0, ride.eyeUp, 0));
  }
  let nearSwing = false;
  animated.push((t, dt) => {
    if (ride.on) {
      ride.amp = Math.min(PEAK, ride.amp + dt * 0.055 * (1.3 - ride.amp / PEAK));   // pump higher, slowing as it reaches the peak
      ride.phase += OMEGA * dt;
      ride.angle = ride.amp * Math.sin(ride.phase);
    } else {
      ride.angle *= Math.exp(-dt * 0.5); ride.phase += OMEGA * dt;   // an empty swing slowly settles
      ride.amp *= Math.exp(-dt * 0.5);
      ride.angle = ride.amp * Math.sin(ride.phase);
    }
    swing.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), outS.clone().negate(), new THREE.Vector3(0, 1, 0)));
    swing.rotateX(-ride.angle);
    // show the "ride the swing" prompt when you're close to it
    if (!ride.on) {
      const d = Math.hypot(ctx.camera.position.x - swingBase.x, ctx.camera.position.z - swingBase.z);
      const near = d < 2.4;
      if (near !== nearSwing) { nearSwing = near; ctx.setPrompt(near ? 'click to ride the swing' : null); }
    }
  });

  // ===== the lawn: grass, flowers, a hedge with string lights, stepping stones =====
  await step(0.84, 'planting the flowers');
  const grassTime = { value: 0 };
  const blade = new THREE.PlaneGeometry(0.056, 1, 1, 2); blade.translate(0, 0.5, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = grassTime;
    sh.vertexShader = 'uniform float uTime;\nvarying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = instanceMatrix[3].xyz; float hh = position.y;
      transformed.x *= 1.0 - hh * 0.85;
      float w = sin(uTime * 1.4 + ip.x * 0.35 + ip.z * 0.2) * 0.5 + sin(uTime * 2.3 + ip.x * 0.9) * 0.2;
      transformed.x += w * hh * hh * 0.25; transformed.z += w * hh * hh * 0.12;
      vH = hh;`);
    sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.35, 0.42, 0.3), vec3(1.15, 1.1, 0.85), vH);');
  };
  const grass = new THREE.InstancedMesh(blade, grassMat, TREE.grass);
  let gi = 0;
  while (gi < TREE.grass) {
    const r = Math.sqrt(rnd()) * 22, a = rnd() * 6.28, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < 1.3 || onPath(x, z)) continue;
    m4.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e.set(0, rnd() * 6.28, rr(-0.15, 0.15))), new THREE.Vector3(1, rr(0.15, 0.38) * (r > 17 ? 1.6 : 1), 1));
    grass.setMatrixAt(gi, m4); grass.setColorAt(gi, col.setHSL(rr(0.2, 0.27), rr(0.35, 0.55), rr(0.32, 0.45))); gi++;
  }
  grass.receiveShadow = true; scene.add(grass);
  animated.push(t => { grassTime.value = t; });
  // flowers in drifts
  const flowerGeo = new THREE.IcosahedronGeometry(0.05, 0);
  const flowerCols = ['#ffd1e3', '#ffffff', '#fff1a8', '#d9c2ff', '#ffb38a', '#ff8fb1'];
  const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), 2200);
  for (let i = 0; i < 2200; i++) {
    const cluster = Math.floor(i / 60), ca = cluster * 2.39, cr = 3 + (cluster % 5) * 2.6;
    const x = Math.cos(ca) * cr + rr(-1.4, 1.4), z = Math.sin(ca) * cr + rr(-1.4, 1.4);
    m4.compose(new THREE.Vector3(x, rr(0.12, 0.3), z), q, new THREE.Vector3().setScalar(rr(0.7, 1.3)));
    flowers.setMatrixAt(i, m4); flowers.setColorAt(i, col.set(flowerCols[cluster % flowerCols.length]));
  }
  scene.add(flowers);
  // a soft hedge around the garden, with string lights on little posts
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#3f5f34', roughness: 0.95 });
  const bush = new THREE.IcosahedronGeometry(1, 1);
  const hedge = new THREE.InstancedMesh(bush, hedgeMat, 260);
  for (let i = 0; i < 260; i++) {
    const a = i / 260 * Math.PI * 2, r = TREE.gardenRadius + 1.6 + rr(-0.3, 0.3);
    m4.compose(new THREE.Vector3(Math.cos(a) * r, rr(0.35, 0.6), Math.sin(a) * r), q.setFromEuler(e.set(rnd() * 3, rnd() * 3, 0)), new THREE.Vector3(rr(0.6, 0.85), rr(0.55, 0.8), rr(0.6, 0.85)));
    hedge.setMatrixAt(i, m4); hedge.setColorAt(i, col.setHSL(rr(0.24, 0.3), rr(0.3, 0.45), rr(0.22, 0.32)));
  }
  hedge.castShadow = true; scene.add(hedge);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffc46b', emissiveIntensity: 3 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.8 });
  const posts = 18, bulbsPer = 14, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), bulbMat, posts * bulbsPer);
  let bi = 0;
  for (let i = 0; i < posts; i++) {
    const a0 = i / posts * Math.PI * 2, a1 = (i + 1) / posts * Math.PI * 2, R = TREE.gardenRadius + 1.1;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), postMat); post.position.set(Math.cos(a0) * R, 1.1, Math.sin(a0) * R); scene.add(post);
    for (let k = 0; k < bulbsPer; k++) {   // bulbs hanging in a gentle curve between posts
      const t = (k + 0.5) / bulbsPer, a = a0 + (a1 - a0) * t;
      m4.compose(new THREE.Vector3(Math.cos(a) * R, 2.15 - Math.sin(t * Math.PI) * 0.45, Math.sin(a) * R), q.identity(), new THREE.Vector3(1, 1, 1));
      bulbs.setMatrixAt(bi++, m4);
    }
  }
  scene.add(bulbs);
  // stepping stones from the garden gate to the tree
  const gateA = Math.PI / 2 + 0.0;   // the way in is at +z
  function onPath(x, z) { return z > 2 && Math.abs(x) < 0.7; }
  const stones = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.08, 9), new THREE.MeshStandardMaterial({ color: '#a8a092', roughness: 0.9 }), 22);
  for (let i = 0; i < 22; i++) {
    const z = 2.6 + i * 0.6;
    m4.compose(new THREE.Vector3(rr(-0.15, 0.15), 0.02, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), new THREE.Vector3(rr(0.24, 0.32), 1, rr(0.2, 0.27)));
    stones.setMatrixAt(i, m4);
  }
  stones.receiveShadow = true; scene.add(stones);

  // ===== butterflies and fireflies =====
  await step(0.92, 'waking the butterflies');
  const wingTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(20, 64, 4, 40, 64, 80); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(60, 44, 52, 38, -0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(54, 94, 38, 28, 0.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(72, 40, 9, 0, 7); g.fill();
  });
  const butterflies = [];
  const wingCols = ['#ffd27a', '#ffb3d6', '#bfe3ff', '#ffffff', '#d6c2ff', '#ff9f6e'];
  for (let i = 0; i < TREE.butterflies; i++) {
    const g = new THREE.Group(); scene.add(g);
    const wm = new THREE.MeshStandardMaterial({ map: wingTex, color: pick(wingCols), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12 });
    const wings = [];
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group(); g.add(hinge);
      const wg = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), wm); wg.position.x = s * 0.055; wg.rotation.x = -Math.PI / 2; if (s < 0) wg.scale.x = -1; hinge.add(wg);
      wings.push({ hinge, s });
    }
    butterflies.push({ g, wings, cx: rr(-9, 9), cz: rr(-9, 9), ph: rr(0, 100), sp: rr(0.25, 0.45), h: rr(0.6, 2.4) });
  }
  const flyTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const flyPos = new Float32Array(TREE.fireflies * 3), flyBase = [];
  for (let i = 0; i < TREE.fireflies; i++) flyBase.push([rr(-15, 15), rr(0.3, 3), rr(-15, 15), rr(0, 6.28), rr(0.3, 0.8)]);
  const flyGeo = new THREE.BufferGeometry(); flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ map: flyTex, size: 0.16, color: new THREE.Color(2.4, 2.1, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flies.frustumCulled = false; scene.add(flies);
  animated.push((t, dt) => {
    for (const b of butterflies) {
      const k = t * b.sp + b.ph;
      const x = b.cx + Math.sin(k * 1.3) * 3 + Math.sin(k * 0.37) * 4, z = b.cz + Math.cos(k * 1.1) * 3 + Math.cos(k * 0.29) * 4;
      const y = b.h + Math.sin(k * 3.1) * 0.35;
      const nx = b.cx + Math.sin((k + 0.05) * 1.3) * 3 + Math.sin((k + 0.05) * 0.37) * 4, nz = b.cz + Math.cos((k + 0.05) * 1.1) * 3 + Math.cos((k + 0.05) * 0.29) * 4;
      b.g.position.set(x, y, z); b.g.lookAt(nx, y, nz);
      const flap = Math.sin(t * 14 + b.ph) * 0.9;
      b.wings.forEach(w => { w.hinge.rotation.z = w.s * flap; });
    }
    flyBase.forEach(([bx, by, bz, ph, sp], i) => {
      flyPos[i * 3] = bx + Math.sin(t * sp + ph) * 1.2; flyPos[i * 3 + 1] = by + Math.sin(t * sp * 1.7 + ph) * 0.4; flyPos[i * 3 + 2] = bz + Math.cos(t * sp * 0.8 + ph) * 1.2;
    });
    flyGeo.attributes.position.needsUpdate = true;
    flies.material.opacity = 0.75 + Math.sin(t * 1.7) * 0.2;
    sky.material.uniforms.uTime.value = t;
    sky.position.copy(ctx.camera.position);
  });

  // ===== the key, and the gate back to the hill =====
  const key = makeKey(ctx, 'tree', usables, animated);
  key.position.set(0, 1.5, 2.1); scene.add(key);
  const exit = makeExitDoor(ctx, usables); exit.position.set(0, 0, TREE.gardenRadius + 0.2); exit.rotation.y = Math.PI; scene.add(exit);

  ctx.progress(1, 'ready');
  return {
    name: 'tree', scene, exposure: 1.05, usables, obstacles,
    spawn: () => ({ x: 0, z: TREE.gardenRadius - 1.8, yaw: 0 }),
    groundY: () => 0,
    clamp(p) { const r = Math.hypot(p.x, p.z), R = TREE.gardenRadius; if (r > R) { p.x *= R / r; p.z *= R / r; } },
    update(t, dt) { for (const f of animated) f(t, dt); },
    // while riding the swing the world moves the camera, not the engine
    overrideMove(dt) {
      if (!ride.on) return false;
      ctx.camera.position.copy(ridePos(ride.angle));
      return true;
    },
    onUse() {
      if (ride.on) { stopRide(true); return true; }
      if (nearSwing) { startRide(); return true; }
      return false;
    },
    onJump() { if (ride.on) { stopRide(true); return true; } return false; },
  };
}
