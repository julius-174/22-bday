// =====================================================================
//  THE ENGINE: screen, walking, jumping, doors and keys, music, the
//  loading bar and the photo/letter viewer. Every world plugs into it.
// =====================================================================
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SETTINGS, ROOMS } from './settings.js';
import { CONTENT } from '../content.js';
import { createHill } from './worlds/hill.js';
import { createPlaceholder } from './worlds/placeholder.js';
import { createBalcony } from './worlds/balcony.js';
import { createTree } from './worlds/tree.js';
import { createCafe } from './worlds/cafe.js';
import { createMuseum } from './worlds/museum.js';
import { createMandir } from './worlds/mandir.js';
import { createCinema } from './worlds/cinema.js';
import { createClub } from './worlds/club.js';

// which code builds each world (later sessions swap the placeholders for real worlds)
const BUILDERS = {
  hill: ctx => createHill(ctx),
  balcony: ctx => createBalcony(ctx),
};
for (const room of ROOMS) BUILDERS[room.id] = ctx => createPlaceholder(ctx, room);
BUILDERS.tree = ctx => createTree(ctx);
BUILDERS.cafe = ctx => createCafe(ctx);
BUILDERS.museum = ctx => createMuseum(ctx);
BUILDERS.mandir = ctx => createMandir(ctx);
BUILDERS.cinema = ctx => createCinema(ctx);
BUILDERS.club = ctx => createClub(ctx);

const $ = id => document.getElementById(id);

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
              uAmt: { value: SETTINGS.colorGrade }, uVig: { value: SETTINGS.vignette }, uGrain: { value: SETTINGS.grain } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uAmt; uniform float uVig; uniform float uGrain; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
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
if (SETTINGS.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), SETTINGS.bloomStrength, 0.6, 1.4));
// light trails: smears the picture while you turn your head, and clears when you stop (only in worlds that ask for it)
const smearPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() }, uZoom: { value: 0 } }, vertexShader: GradeShader.vertexShader, fragmentShader: `
  uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uZoom; varying vec2 vUv;
  void main(){ vec2 d = uDir + (vUv - .5) * uZoom; vec4 sum = vec4(0.); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - .5;
    for (int i = 0; i < 18; i++) { float k = (float(i) + .5 + j) / 18. - .5; vec3 c = min(texture2D(tDiffuse, clamp(vUv + d * k, 0., 1.)).rgb, 9.); float w = (1. + 2.5 * dot(c, vec3(.3, .5, .2))) * (1. - abs(k)); sum += vec4(c * w, w); }
    gl_FragColor = vec4(sum.rgb / sum.a, 1.); }` });
smearPass.enabled = false; composer.addPass(smearPass);
const turn = new THREE.Vector2(), lastLook = new THREE.Euler(0, 0, 0, 'YXZ'), nowLook = new THREE.Euler(0, 0, 0, 'YXZ');
function updateSmear(dt) {
  const k = (world && world.smear || 0) * SETTINGS.turnBlur; nowLook.setFromQuaternion(camera.quaternion); let dy = nowLook.y - lastLook.y; if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; const dx = nowLook.x - lastLook.x; lastLook.copy(nowLook);
  if (!k || dt <= 0) { smearPass.enabled = false; turn.set(0, 0); return; }
  const tan = Math.tan(camera.fov * Math.PI / 360) * 2, a = 1 - Math.exp(-dt * 13), lim = 0.13; turn.x += (Math.max(-lim, Math.min(lim, dy / dt * 0.05 / (tan * camera.aspect))) - turn.x) * a; turn.y += (Math.max(-lim, Math.min(lim, -dx / dt * 0.05 / tan)) - turn.y) * a;
  const zoom = Math.min(1, vel.length() / 8.5) * 0.028; smearPass.uniforms.uDir.value.copy(turn).multiplyScalar(k); smearPass.uniforms.uZoom.value = zoom * k; smearPass.enabled = turn.length() * k > 0.0015 || zoom * k > 0.004;
}
composer.addPass(new OutputPass());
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
function closeReader() { reading = false; for (const id of ['viewer', 'letter', 'strip']) $(id).classList.remove('show'); if (started) $('pause').classList.add('show'); }
function showPhoto(src, note) { $('viewerImg').src = src; $('viewerImg').style.display = src ? '' : 'none'; $('viewerNote').textContent = note || ''; openReader('viewer'); }
function showNote(text) { showPhoto('', text); }
function showLetter(onDone) {   // onDone: what happens when the button under the letter is clicked
  const paras = String(CONTENT.letter || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const box = $('letterText'); box.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = CONTENT.letterTitle || ''; box.appendChild(h);
  for (const p of paras) { const el = document.createElement('p'); el.textContent = p; box.appendChild(el); }
  if (onDone) { const b = document.createElement('button'); b.id = 'letterDone'; b.textContent = CONTENT.balcony?.button || "you're the best <3"; b.addEventListener('click', () => { closeReader(); $('pause').classList.remove('show'); lockMouse(); onDone(); }); box.appendChild(b); }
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
$('prompt').addEventListener('click', e => { e.stopPropagation(); if (world && !(world.onUse && world.onUse()) && world.onClick) world.onClick(); });
$('letterClose').addEventListener('click', closeReader);

// ---------- worlds ----------
const ctx = {
  renderer, camera, keys, rooms: ROOMS, content: CONTENT,
  progress: () => {}, goTo, flash, showPhoto, showNote, showLetter,
  audio: music.ctx, toggleMusic: () => music.toggle(), playMusic: url => music.play(url), loadMusic: url => music.load(url), canUse: () => canMove(), showStrip,
  songTime: () => music.current && !music.paused ? (music.ctx.currentTime - music.current.t0) : null,   // seconds since the world's song started
  walking: () => canMove() && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some(k => held[k]),
  // the finale's song: the old music fades out, this one plays once. Gives back how long it is (0 without a song)
  async playOnce(url) { music.play(url || '', false); const b = await music.load(url); return b ? b.duration : 0; },
  // the end: everything fades to black, slowly, and a few last words appear
  blackout(text, seconds = 8) { const el = $('end'); $('endText').textContent = text; el.style.transition = `opacity ${seconds}s ease-in`; el.classList.add('show'); music.fadeOut(seconds); setTimeout(() => $('endText').classList.add('show'), seconds * 1000 + 1200); setTimeout(() => renderer.setAnimationLoop(null), seconds * 1000 + 800); },
  setPrompt(text) { const el = $('prompt'); el.textContent = text || ''; el.classList.toggle('show', !!text); },
  // throw the player through the air from where the camera is now (used when jumping off the swing)
  launch(vx, upV, vz) {
    const p = camera.position; eyeY = world.groundY(p.x, p.z) + SETTINGS.eyeHeight;
    jumpY = Math.max(0, p.y - eyeY); vy = upV; airborne = true; launched = true; vel.set(vx, vz);
  },
  jolt(k) { landDip = Math.max(landDip, k); },   // a little shake of the view
  // hushes the music for a moment, then lets it back in
  duck(on) { const g = music.master.gain, now = music.ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(on || music.paused ? 0 : SETTINGS.musicVolume, now + (on ? 0.5 : 2.5)); },
  takeKey(id) { keys.add(id); updateHud(); flash(`You found the ${ROOMS.find(r => r.id === id)?.name || ''} key!`); },
};
const cache = {};
let world = null, busy = false;
function setLoading(frac, label) { $('barFill').style.width = (frac * 100).toFixed(0) + '%'; if (label) $('loadLabel').textContent = label; }
async function buildWorld(name) {
  if (!cache[name]) { ctx.progress = setLoading; cache[name] = await BUILDERS[name](ctx); }
  return cache[name];
}
async function goTo(name) {
  if (busy) return;
  busy = true;
  const from = world ? world.name : null, song = CONTENT.music?.[name];
  music.play('');      // the old song fades out as you leave
  music.load(song);    // and the new one gets ready
  // fade to the loading screen, build if needed, then fade into the new world
  $('loading').classList.add('show'); setLoading(0.05, name === 'hill' ? 'back to the hill…' : 'opening the door…');
  await wait(600);
  const w = await buildWorld(name);
  enterWorld(w, from);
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
function lockMouse() {
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { dragMode = true; }); } catch (e) { dragMode = true; }
}
document.addEventListener('pointerlockerror', () => { dragMode = true; });
controls.addEventListener('unlock', () => { if (started && !reading) $('pause').classList.add('show'); });
controls.addEventListener('lock', () => { $('pause').classList.remove('show'); dragMode = false; });
$('pause').addEventListener('click', () => { $('pause').classList.remove('show'); lockMouse(); });
renderer.domElement.addEventListener('mousedown', e => { if (dragMode) { dragging = true; dragStart = [e.clientX, e.clientY]; } });
let dragStart = [0, 0];
addEventListener('mouseup', e => { if (dragMode && dragging && Math.hypot(e.clientX - dragStart[0], e.clientY - dragStart[1]) < 5) useThing(); dragging = false; });
addEventListener('mousemove', e => {
  if (!dragMode || !dragging || reading) return;
  look.setFromQuaternion(camera.quaternion);
  look.y -= e.movementX * 0.0035; look.x = Math.max(-1.5, Math.min(1.5, look.x - e.movementY * 0.0035));
  camera.quaternion.setFromEuler(look);
});
renderer.domElement.addEventListener('click', () => { if (controls.isLocked) useThing(); });

// ---------- walking and jumping ----------
const held = {};
addEventListener('keydown', e => {
  held[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); if (!(world && world.onJump && world.onJump())) jump(); }
  if (e.code === 'KeyE') useThing();
  if (e.code === 'Escape') { if (reading) closeReader(); else if (dragMode && started) $('pause').classList.add('show'); }
});
addEventListener('keyup', e => { held[e.code] = false; });
addEventListener('blur', () => { for (const k in held) held[k] = false; });
const canMove = () => started && landing <= 0 && !busy && !reading && !$('pause').classList.contains('show');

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
  const o = lookedAt(); if (o) o.userData.use(); else if (world.onClick) world.onClick();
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
let speedTime = 0, speedFrames = 0, speedChecked = !SETTINGS.autoQuality, hintTimer = 0;
function checkSpeed(dt) {   // if it's slow in the first seconds of walking, render fewer pixels
  if (speedChecked || !canMove()) return;
  speedTime += dt; speedFrames++;
  if (speedTime < 4) return;
  speedChecked = true;
  const fps = speedFrames / speedTime;
  if (fps < 40 && renderer.getPixelRatio() > 1) {
    renderer.setPixelRatio(1); composer.setPixelRatio(1); gradePass.uniforms.uRes.value.set(innerWidth, innerHeight);
    console.log('running at', fps.toFixed(0), 'fps: switched to lighter sharpness');
  }
}
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  if (world) {
    if (landing > 0) updateLanding(dt);
    else if (started && !(world.overrideMove && world.overrideMove(dt))) move(dt);
    world.update(t, dt);
    if (flashTimer > 0) { flashTimer -= dt; if (flashTimer <= 0) $('hint').textContent = ''; }
    else if ((hintTimer += dt) > 0.1) { hintTimer = 0; const o = canMove() ? lookedAt() : null; $('hint').textContent = o ? o.userData.hint() : ''; }
  }
  gradePass.uniforms.uTime.value = t; updateSmear(dt);
  checkSpeed(dt);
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
  $('start').classList.add('ready');
}
boot().catch(err => { $('loadLabel').textContent = 'something went wrong: ' + err.message; console.error(err); });
window.dream = { camera, goTo, keys, get world() { return world; } };   // handy for testing in the browser console
