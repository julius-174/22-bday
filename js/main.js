// =====================================================================
//  THE ENGINE: screen, walking, jumping, doors and keys, music, the
//  loading bar and the photo/letter viewer. Every world plugs into it.
// =====================================================================
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SETTINGS, ROOMS } from './settings.js';
import { CONTENT } from '../content.js';

// which file builds each world. A world's code and models are only fetched when they are needed
const BUILDERS = { hill: ['hill', 'createHill'], balcony: ['balcony', 'createBalcony'], tree: ['tree', 'createTree'], cafe: ['cafe', 'createCafe'], museum: ['museum', 'createMuseum'], mandir: ['mandir', 'createMandir'], club: ['club', 'createClub'] };

const $ = id => document.getElementById(id);

// ---------- a safety net for the graphics card ----------
// raising a number just below zero to a power gives "not a number" on many cards, and the glow would
// then smear that one broken pixel into a big black blot. So every shader here uses a safe pow().
THREE.ShaderMaterial.prototype.onBeforeCompile = function (sh) {
  const fix = src => /\bpow\s*\(/.test(src) && !src.includes('safePow') ? 'float safePow(float a, float b){ return pow(max(a, 0.), b); }\nvec2 safePow(vec2 a, vec2 b){ return pow(max(a, vec2(0.)), b); }\nvec3 safePow(vec3 a, vec3 b){ return pow(max(a, vec3(0.)), b); }\n' + src.replace(/\bpow\s*\(/g, 'safePow(') : src;
  sh.fragmentShader = fix(sh.fragmentShader); sh.vertexShader = fix(sh.vertexShader);
};
const CLEAN = 'vec3 clean(vec3 c){ return vec3(c.r >= 0. && c.r < 1e5 ? c.r : 0., c.g >= 0. && c.g < 1e5 ? c.g : 0., c.b >= 0. && c.b < 1e5 ? c.b : 0.); }';

// ---------- screen ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(SETTINGS.maxPixelRatio, devicePixelRatio || 1));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = SETTINGS.exposure;
renderer.shadowMap.enabled = SETTINGS.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(SETTINGS.fieldOfView, innerWidth / innerHeight, 0.15, 30000);
camera.rotation.order = 'YXZ';

// the final "film look": cool shadows, warm highlights, a little more colour, soft vignette and grain
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
              uAmt: { value: SETTINGS.colorGrade }, uVig: { value: SETTINGS.vignette }, uGrain: { value: SETTINGS.grain }, uSharp: { value: 0.15 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    ${CLEAN}
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uAmt; uniform float uVig; uniform float uGrain; uniform float uSharp; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = clean(texture2D(tDiffuse, vUv).rgb);
      // a little crispness; it can't go brighter or darker than what is right next to it, so there are no outlines
      vec2 px = 1.0 / uRes; vec3 a1 = clean(texture2D(tDiffuse, vUv + vec2(px.x, 0.)).rgb), a2 = clean(texture2D(tDiffuse, vUv - vec2(px.x, 0.)).rgb), a3 = clean(texture2D(tDiffuse, vUv + vec2(0., px.y)).rgb), a4 = clean(texture2D(tDiffuse, vUv - vec2(0., px.y)).rgb);
      c = clamp(c + (c - (a1 + a2 + a3 + a4) * 0.25) * uSharp * 2.0, min(c, min(min(a1, a2), min(a3, a4))), max(c, max(max(a1, a2), max(a3, a4))));
      c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 g = mix(c * vec3(0.94, 0.98, 1.07), c * vec3(1.06, 1.0, 0.9), smoothstep(0.1, 0.85, l));
      g = mix(vec3(l), g, 1.12);
      g = g * 0.98 + 0.008;
      c = mix(c, g, uAmt);
      float v = smoothstep(0.4, 1.15, length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0)) * 1.25);
      c *= 1.0 - v * uVig;
      c += (hash(vUv * uRes + fract(uTime * 7.0) * 91.0) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
const pr = renderer.getPixelRatio();
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples: SETTINGS.antialias }));
const renderPass = new RenderPass(new THREE.Scene(), camera);
composer.addPass(renderPass);
if (SETTINGS.bloom) {
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), SETTINGS.bloomStrength, 0.45, 1.4);
  const hp = bloom.materialHighPassFilter; hp.fragmentShader = CLEAN + hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = vec4(min(clean(texture2D( tDiffuse, vUv ).rgb), vec3(80.)), 1.);'); if (!hp.fragmentShader.includes('min(clean(')) console.warn('the glow filter changed');
  const size = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => size(w / 2, h / 2);   // glow is soft anyway, so it is worked out small (a quarter of the work)
  composer.addPass(bloom);
}
// light trails: smears the picture while you turn your head, and clears when you stop (only in worlds that ask for it)
const smearPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() }, uZoom: { value: 0 } }, vertexShader: GradeShader.vertexShader, fragmentShader: `${CLEAN}
  uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uZoom; varying vec2 vUv;
  void main(){ vec2 d = uDir + (vUv - .5) * uZoom; vec4 sum = vec4(0.); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - .5;
    for (int i = 0; i < 18; i++) { float k = (float(i) + .5 + j) / 18. - .5; vec3 c = min(clean(texture2D(tDiffuse, clamp(vUv + d * k, 0., 1.)).rgb), 9.); float w = (1. + 2.5 * dot(c, vec3(.3, .5, .2))) * (1. - abs(k)); sum += vec4(c * w, w); }
    gl_FragColor = vec4(sum.rgb / sum.a, 1.); }` });
smearPass.enabled = false; composer.addPass(smearPass);
const turn = new THREE.Vector2(), lastLook = new THREE.Euler(0, 0, 0, 'YXZ'), nowLook = new THREE.Euler(0, 0, 0, 'YXZ');
function updateSmear(dt) {
  const k = (world && world.smear || 0) * SETTINGS.turnBlur; nowLook.setFromQuaternion(camera.quaternion); let dy = nowLook.y - lastLook.y; if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; const dx = nowLook.x - lastLook.x; lastLook.copy(nowLook);
  if (!k || dt <= 0) { smearPass.enabled = false; turn.set(0, 0); return; }
  const tan = Math.tan(camera.fov * Math.PI / 360) * 2, a = 1 - Math.exp(-dt * 13), lim = 0.13; turn.x += (Math.max(-lim, Math.min(lim, dy / dt * 0.05 / (tan * camera.aspect))) - turn.x) * a; turn.y += (Math.max(-lim, Math.min(lim, -dx / dt * 0.05 / tan)) - turn.y) * a;
  const zoom = Math.min(1, vel.length() / 8.5) * 0.028; smearPass.uniforms.uDir.value.copy(turn).multiplyScalar(k); smearPass.uniforms.uZoom.value = zoom * k; smearPass.enabled = turn.length() * k > 0.0015 || zoom * k > 0.004;
}
const gradePass = new ShaderPass(GradeShader);
gradePass.uniforms.uRes.value.set(innerWidth * pr, innerHeight * pr);
composer.addPass(gradePass);

// ---------- music: one looping track per world, faded in and out ----------
const music = {
  ctx: new (window.AudioContext || window.webkitAudioContext)(),
  buffers: {}, current: null, token: 0,
  init() { this.master = this.ctx.createGain(); this.master.gain.value = SETTINGS.musicVolume; this.master.connect(this.ctx.destination); },
  async load(url) {
    if (!url) return null;
    if (!(url in this.buffers)) {
      this.buffers[url] = fetch(url)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => this.ctx.decodeAudioData(data))
        .catch(() => { console.warn(`music: couldn't load "${url}" — check the file name in content.js`); return null; });
    }
    return this.buffers[url];
  },
  async play(url, loop = true) {
    const token = ++this.token, now = this.ctx.currentTime, fade = SETTINGS.musicFade;
    if (this.current) {   // fade the old track out, then stop it
      const old = this.current; this.current = null;
      old.gain.gain.cancelScheduledValues(now); old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade); old.src.stop(now + fade + 0.1);
    }
    const buf = await this.load(url);
    if (!buf || token !== this.token) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = loop;   // buffer looping has no gap
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(gain).connect(this.master);
    const t0 = this.ctx.currentTime + 0.05;
    src.start(t0); gain.gain.setValueAtTime(0, t0); gain.gain.linearRampToValueAtTime(1, t0 + fade);
    this.current = { src, gain, url, t0, length: buf.duration };
  },
  keep(list) { for (const url in this.buffers) if (!list.includes(url) && !url.startsWith('own:')) delete this.buffers[url]; },   // songs of other worlds don't have to stay in memory
  fadeOut(sec) { const g = this.master.gain, now = this.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + sec); },
  // the record player in the café: quietly pauses and plays the song
  toggle(on = this.paused) { this.paused = !on; const g = this.master.gain, now = this.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(on ? SETTINGS.musicVolume : 0, now + 0.8); return on; },
};
music.init();

// ---------- keys, hints and messages ----------
const keys = new Set();
function updateHud() { $('keyCount').textContent = `${keys.size} / ${ROOMS.length}`; }
let flashTimer = 0;
function flash(msg) { $('hint').textContent = msg; flashTimer = 2.6; }

// ---------- photo, note and letter viewer ----------
let reading = false;
function openReader(id) { reading = true; $(id).classList.add('show'); if (controls.isLocked) controls.unlock(); }
function closeReader() { reading = false; for (const id of ['viewer', 'letter', 'strip']) $(id).classList.remove('show'); if (started) lockMouse(); }
function showPhoto(src, note) { $('viewerImg').src = src; $('viewerImg').style.display = src ? '' : 'none'; $('viewerNote').textContent = note || ''; openReader('viewer'); }
function showNote(text) { showPhoto('', text); }
function showLetter(onDone) {   // onDone: what happens when the button under the letter is clicked
  const paras = String(CONTENT.letter || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const box = $('letterText'); box.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = CONTENT.letterTitle || ''; box.appendChild(h);
  for (const p of paras) { const el = document.createElement('p'); el.textContent = p; box.appendChild(el); }
  if (onDone) { const b = document.createElement('button'); b.id = 'letterDone'; b.textContent = CONTENT.balcony?.button || "you're the best <3"; b.addEventListener('click', () => { closeReader(); onDone(); }); box.appendChild(b); }
  box.scrollTop = 0; openReader('letter');
}
// the photo booth's strip: a long print you can scroll through
function showStrip(list, title) {
  const box = $('stripPaper'); box.innerHTML = ''; const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  list.forEach((p, i) => { const row = el('div', 'frame'), pic = el('div', 'pic'); if (p.photo) { const im = el('img'); im.src = p.photo; im.alt = ''; pic.appendChild(im); } else pic.appendChild(el('div', 'sample s' + i % 4, 'your photo here')); row.appendChild(pic); if (p.note) row.appendChild(el('div', 'note', p.note)); box.appendChild(row); });
  box.appendChild(el('div', 'foot', title)); $('stripScroll').scrollTop = 0; box.classList.remove('drop'); void box.offsetWidth; box.classList.add('drop'); openReader('strip');
}
$('stripClose').addEventListener('click', closeReader);
$('viewer').addEventListener('click', closeReader);
$('prompt').addEventListener('click', e => { e.stopPropagation(); if (world && !(world.onUse && world.onUse()) && world.onKey) world.onKey('KeyQ'); });
$('letterClose').addEventListener('click', closeReader);

// ---------- worlds ----------
const ctx = {
  renderer, camera, keys, rooms: ROOMS, content: CONTENT, warm, prepare,
  progress: () => {}, goTo, flash, showPhoto, showNote, showLetter,
  audio: music.ctx, toggleMusic: () => music.toggle(), playMusic: url => music.play(url), loadMusic: url => music.load(url), ownMusic: (name, buf) => { music.buffers['own:' + name] = Promise.resolve(buf); return 'own:' + name; }, canUse: () => canMove(), showStrip,
  songTime: () => music.current && !music.paused ? (music.ctx.currentTime - music.current.t0) : null,   // seconds since the world's song started
  walking: () => canMove() && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some(k => held[k]),
  // the finale's song: the old music fades out, this one plays once. Gives back how long it is (0 without a song)
  async playOnce(url) { music.play(url || '', false); const b = await music.load(url); return b ? b.duration : 0; },
  // the end: everything fades to black, slowly, and a few last words appear
  blackout(text, seconds = 8) { const el = $('end'); ending = true; if (controls.isLocked) controls.unlock(); for (const id of ['hud', 'hint', 'dot', 'prompt']) $(id).style.display = 'none'; $('endText').textContent = text; el.style.transition = `opacity ${seconds}s ease-in`; el.classList.add('show'); music.fadeOut(seconds); setTimeout(() => $('endText').classList.add('show'), seconds * 1000 + 1200); setTimeout(() => renderer.setAnimationLoop(null), seconds * 1000 + 800); },
  setPrompt(text) { const el = $('prompt'); if (text) { el.textContent = ''; text.split(/\[(.+?)\]/).forEach((part, i) => { if (i % 2) { const k = document.createElement('kbd'); k.textContent = part; el.appendChild(k); } else if (part) el.append(part); }); } el.classList.toggle('show', !!text); },   // [Q] is drawn as a key
  // throw the player through the air from where the camera is now (used when jumping off the swing)
  launch(vx, upV, vz) {
    const p = camera.position; eyeY = world.groundY(p.x, p.z) + SETTINGS.eyeHeight;
    jumpY = Math.max(0, p.y - eyeY); vy = upV; airborne = true; launched = true; vel.set(vx, vz);
  },
  jolt(k) { landDip = Math.max(landDip, k); },   // a little shake of the view
  // hushes the music for a moment, then lets it back in
  duck(on, level = 0) { const g = music.master.gain, now = music.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(music.paused ? 0 : on ? SETTINGS.musicVolume * level : SETTINGS.musicVolume, now + (on ? 0.5 : 2.5)); },
  takeKey(id) { keys.add(id); updateHud(); flash(`You found the ${ROOMS.find(r => r.id === id)?.name || ''} key!`); },
};
const cache = {};
let world = null, busy = false;
function setLoading(frac, label) { $('barFill').style.width = (frac * 100).toFixed(0) + '%'; if (label) $('loadLabel').textContent = label; }
async function buildWorld(name) {
  if (!cache[name]) {
    ctx.progress = setLoading; const [file, fn] = BUILDERS[name], code = await import(`./worlds/${file}.js`), w = cache[name] = await code[fn](ctx);
    w.scene.traverse(o => { if (o.isLight && o.castShadow && o.shadow.autoUpdate) { o.shadow.autoUpdate = false; (w.shadowLights ||= []).push(o); } });   // moving shadows are redrawn every third frame, still ones once
    await prepare(w.scene);
  }
  return cache[name];
}
// gets all the materials ready at once, in the background, instead of one by one while you look around
async function prepare(scene) { const old = renderer.getRenderTarget(); renderer.setRenderTarget(composer.renderTarget1); const done = renderer.compileAsync(scene, camera); renderer.setRenderTarget(old); await Promise.race([done, wait(20000)]); }
// worlds that photograph their own surroundings for the reflections call this just before (an empty picture stands in for it)
async function warm(scene, size = 256) { const t = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(t.texture).texture; pm.dispose(); t.dispose(); await prepare(scene); }
// a world you left gives its pictures and shapes back to the graphics card (they are sent again if you return)
function putAway(w) {
  const tex = v => { if (v && v.isTexture && !v.isRenderTargetTexture && v.image) v.dispose(); };
  w.scene.traverse(o => {
    if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; o.shadow.needsUpdate = true; }
    for (const m of [].concat(o.material || [])) { for (const k in m) tex(m[k]); if (m.uniforms) for (const k in m.uniforms) tex(m.uniforms[k].value); }
  });
}
// while you walk on the hill, the other worlds' files are quietly fetched, one at a time
const FILES = { cafe: 'cafe', museum: 'museum', mandir: 'mandir', club: 'club', balcony: 'balcony' };
async function fetchAhead() { for (const f of Object.values(FILES)) { while (busy || !started || landing > 0) await wait(1500); await fetch(`models/${f}.glb`, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => {}); await wait(400); } }

async function goTo(name) {
  if (busy) return;
  busy = true;
  const from = world ? world.name : null; let song = CONTENT.music?.[name];
  music.play('');      // the old song fades out as you leave
  music.load(song);    // and the new one gets ready
  // fade to the loading screen, build if needed, then fade into the new world
  $('loading').classList.add('show'); setLoading(0.05, name === 'hill' ? 'back to the hill…' : 'opening the door…');
  await wait(600);
  const w = await buildWorld(name); song = CONTENT.music?.[name] || w.ownSong;
  const left = world; enterWorld(w, from); if (left && left !== w) putAway(left); music.keep([CONTENT.music?.hill, song, name === 'balcony' && CONTENT.balcony?.song]);
  if (music.paused) music.toggle(true);
  music.play(song);    // fades in as you arrive, and loops for as long as you stay
  setLoading(1);
  await wait(250);
  $('loading').classList.remove('show');
  busy = false;
  if (name === 'hill' && w.resetMainDoor) w.resetMainDoor();
}
function enterWorld(w, from) {
  if (world && world.leave) world.leave();
  world = w;
  if (w.enter) w.enter();
  ctx.setPrompt(null);
  renderPass.scene = w.scene;
  renderer.toneMappingExposure = w.exposure ?? 1;
  const s = w.spawn(from);
  camera.position.set(s.x, w.groundY(s.x, s.z) + SETTINGS.eyeHeight, s.z);
  camera.rotation.set(0, s.yaw, 0);
  eyeY = camera.position.y; vy = 0; airborne = false; launched = false; jumpY = 0; vel.set(0, 0);
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- looking around ----------
const controls = new PointerLockControls(camera, renderer.domElement);
let dragMode = false, dragging = false, started = false, landing = 0;
const look = new THREE.Euler(0, 0, 0, 'YXZ');
let everLocked = false, ending = false;
// there is no pause screen: after Esc everything simply goes on, and the next click gives the mouse back to the game
function lockMouse() {
  if (ending || controls.isLocked) return; const failed = () => { if (!everLocked) dragMode = true; };
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(failed); } catch (e) { failed(); }
}
document.addEventListener('pointerlockerror', () => { if (!everLocked) dragMode = true; });
controls.addEventListener('lock', () => { everLocked = true; dragMode = false; });
renderer.domElement.addEventListener('mousedown', e => { if (dragMode) { dragging = true; dragStart = [e.clientX, e.clientY]; } });
let dragStart = [0, 0];
addEventListener('mouseup', e => { if (dragMode && dragging && Math.hypot(e.clientX - dragStart[0], e.clientY - dragStart[1]) < 5) useThing(); dragging = false; });
addEventListener('mousemove', e => {
  if (!dragMode || !dragging || reading) return;
  look.setFromQuaternion(camera.quaternion);
  look.y -= e.movementX * 0.0035; look.x = Math.max(-1.5, Math.min(1.5, look.x - e.movementY * 0.0035));
  camera.quaternion.setFromEuler(look);
});
renderer.domElement.addEventListener('click', () => { if (controls.isLocked) useThing(); else if (started && !reading && !dragMode) lockMouse(); });

// ---------- walking and jumping ----------
const held = {};
addEventListener('keydown', e => {
  held[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); if (!(world && world.onJump && world.onJump())) jump(); }
  if (e.code === 'KeyE') useThing();
  if (e.code === 'Escape') { if (reading) closeReader(); }
  if (world && world.onKey && !e.repeat && canMove()) world.onKey(e.code);
});
addEventListener('keyup', e => { held[e.code] = false; });
addEventListener('blur', () => { for (const k in held) held[k] = false; });
const canMove = () => started && landing <= 0 && !busy && !reading;

const vel = new THREE.Vector2(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
let bobPhase = 0, eyeY = 0, vy = 0, airborne = false, jumpY = 0, landDip = 0, launched = false;
const GRAVITY = 18;
function jump() {
  if (!canMove() || airborne) return;
  vy = Math.sqrt(2 * GRAVITY * SETTINGS.jumpHeight); airborne = true;
}
function move(dt) {
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  right.crossVectors(fwd, camera.up).normalize();
  const go = canMove();
  const f = go ? (held.KeyW || held.ArrowUp ? 1 : 0) - (held.KeyS || held.ArrowDown ? 1 : 0) : 0;
  const s = go ? (held.KeyD || held.ArrowRight ? 1 : 0) - (held.KeyA || held.ArrowLeft ? 1 : 0) : 0;
  const speed = held.ShiftLeft || held.ShiftRight ? SETTINGS.runSpeed : SETTINGS.walkSpeed;
  let tx = fwd.x * f + right.x * s, tz = fwd.z * f + right.z * s;
  const l = Math.hypot(tx, tz); if (l > 0) { tx = tx / l * speed; tz = tz / l * speed; }
  const k = launched ? 0 : 1 - Math.exp(-dt * (airborne ? 2 : 7));   // less steering in the air, none when thrown
  vel.x += (tx - vel.x) * k; vel.y += (tz - vel.y) * k;
  const p = camera.position;
  p.x += vel.x * dt; p.z += vel.y * dt;
  for (const [ox, oz, or] of world.obstacles || []) {   // slide around things you can't walk through
    const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz), min = or + 0.35;
    if (d < min && d > 0.0001) { p.x = ox + dx / d * min; p.z = oz + dz / d * min; }
  }
  world.clamp(p);
  // jump: a soft arc, then a small dip when you land
  if (airborne) {
    vy -= GRAVITY * dt; jumpY += vy * dt;
    if (jumpY <= 0) { jumpY = 0; airborne = false; landDip = Math.min(launched ? 0.35 : 0.12, -vy * 0.03); vy = 0; if (launched) { launched = false; vel.multiplyScalar(0.2); } }
  }
  landDip += (0 - landDip) * (1 - Math.exp(-dt * 9));
  const sp = airborne ? 0 : vel.length();
  bobPhase += sp * dt * 1.7;
  const ground = world.groundY(p.x, p.z) + SETTINGS.eyeHeight;
  eyeY += (ground - eyeY) * (1 - Math.exp(-dt * 10));
  p.y = eyeY + jumpY - landDip + Math.sin(bobPhase * Math.PI) * 0.025 * Math.min(1, sp / SETTINGS.walkSpeed);
}

// ---------- using things (doors, keys, photos) ----------
const ray = new THREE.Raycaster(), center = new THREE.Vector2(0, 0);
function lookedAt() {
  if (!world || !world.usables.length) return null;
  ray.setFromCamera(center, camera); ray.far = 500;
  const hit = ray.intersectObjects(world.usables, false)[0];
  const o = hit && hit.object;
  return o && o.userData.use && hit.distance <= (o.userData.range || 4) ? o : null;
}
function useThing() {
  if (!canMove()) return;
  if (world.onUse && world.onUse()) return;   // e.g. jumping off the swing
  const o = lookedAt(); if (o) o.userData.use();
}

// ---------- the start: a button, then you drift gently down onto the hill ----------
$('startBtn').textContent = CONTENT.startButton;
$('startBtn').addEventListener('click', () => {
  if (started) return;
  music.ctx.resume();
  music.play(CONTENT.music?.hill);
  lockMouse();
  $('start').classList.add('gone');
  setTimeout(() => $('start').remove(), 2500);
  started = true; landing = 1;
});
function updateLanding(dt) {
  if (landing <= 0) return;
  landing = Math.max(0, landing - dt / 6);           // about six seconds of drifting down
  const k = 1 - landing, e = 1 - Math.pow(1 - k, 3);  // eases out as you touch down
  const p = camera.position, ground = world.groundY(p.x, p.z) + SETTINGS.eyeHeight;
  p.y = ground + (1 - e) * 55;
  eyeY = p.y;
}

// ---------- every frame ----------
const clock = new THREE.Clock();
let hintTimer = 0, count = 0, next = 0;
// if it runs slowly the picture may get a tiny bit softer, never blurry: at least one drawn pixel for every
// normal screen pixel, always with smooth edges. If that doesn't make it faster, it goes straight back to full.
const FULL = renderer.getPixelRatio(), LEVELS = [[1, 4], [0.9, 4], [0.8, 4], [0.8, 2]].map(([k, n]) => [Math.max(Math.min(1, FULL), FULL * k), n]).filter((l, i, a) => !i || l[0] !== a[i - 1][0] || l[1] !== a[i - 1][1]);
let level = 0, sumT = 0, sumN = 0, calm = 0, skip = 0, slowest = 0, settled = null;
function setLevel(l) {
  level = l; const [ratio, samples] = LEVELS[l], n = Math.min(SETTINGS.antialias, samples); for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); }
  renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); gradePass.uniforms.uRes.value.set(innerWidth * ratio, innerHeight * ratio); gradePass.uniforms.uSharp.value = ratio < Math.min(2, devicePixelRatio || 1) - 0.01 ? 0.45 : 0.15; sumT = sumN = calm = 0; skip = 600;
}
function checkSpeed(ms) {
  if (!SETTINGS.autoQuality || !canMove() || document.hidden || ms > 400 || settled === world) return; if (skip > 0) { skip -= ms; return; } sumT += ms; sumN++; if (sumT < 2000) return;
  const avg = sumT / sumN; sumT = sumN = 0;
  if (avg > 1000 / 38) { calm = 0; if (!level) slowest = avg; if (level < LEVELS.length - 1) setLevel(level + 1); else { if (avg > slowest * 0.85) setLevel(0); settled = world; } }
  else if (level && avg < 1000 / 56 && ++calm > 6) { setLevel(level - 1); settled = null; }
}
function frame() {
  // never more than about 60 pictures a second (24 behind a letter or photo): faster screens would only make the laptop hot
  const now = performance.now(), gap = 1000 / (reading ? 24 : SETTINGS.maxFps); if (now < next - 1.5) return; next = Math.max(next + gap, now - gap * 0.5);
  const raw = clock.getDelta(), dt = Math.min(0.1, raw), t = clock.elapsedTime; count++;
  if (world) {
    if (world.shadowLights && count % 3 === 0) for (const l of world.shadowLights) l.shadow.needsUpdate = true;
    if (landing > 0) updateLanding(dt);
    else if (started && !(world.overrideMove && world.overrideMove(dt))) move(dt);
    world.update(t, dt);
    if (flashTimer > 0) { flashTimer -= dt; if (flashTimer <= 0) $('hint').textContent = ''; }
    else if ((hintTimer += dt) > 0.12) { hintTimer = 0; const o = canMove() ? lookedAt() : null; $('hint').textContent = o ? o.userData.hint() : ''; }
  }
  gradePass.uniforms.uTime.value = t; updateSmear(dt);
  checkSpeed(raw * 1000);
  composer.render();
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  const p = renderer.getPixelRatio(); gradePass.uniforms.uRes.value.set(innerWidth * p, innerHeight * p);
});

// ---------- go ----------
async function boot() {
  $('loading').classList.add('show'); setLoading(0, 'loading…');
  music.load(CONTENT.music?.hill);   // fetch the first song early so it starts right away
  const hill = await buildWorld('hill');
  enterWorld(hill, null);
  camera.position.y += 55; eyeY = camera.position.y;   // start high above the hill
  camera.rotation.x = -0.12;
  updateHud();
  renderer.setAnimationLoop(frame);
  await wait(300);
  $('loading').classList.remove('show');
  $('start').classList.add('ready'); fetchAhead();
}
boot().catch(err => { $('loadLabel').textContent = 'something went wrong: ' + err.message; console.error(err); });
window.dream = { camera, goTo, keys, get world() { return world; } };   // handy for testing in the browser console
