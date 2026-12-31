// =====================================================================
//  PLACEHOLDER WORLDS: a simple room for each door (with its key and a
//  way back) and a simple balcony. Each one gets replaced by the real
//  world in its own session.
// =====================================================================
import * as THREE from 'three';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sign(text, sub, w = 4, h = 1.4) {
  const tex = canvasTex(1024, 360, (g, W, H) => {
    g.fillStyle = '#f4ecdb'; g.fillRect(0, 0, W, H); g.strokeStyle = '#b89a6a'; g.lineWidth = 10; g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#4a3823'; g.textAlign = 'center'; g.font = '96px Georgia, serif'; g.fillText(text, W / 2, 160);
    g.font = 'italic 44px Georgia, serif'; g.fillStyle = '#7a6345'; g.fillText(sub, W / 2, 260);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
}

// the glowing key every world has; ctx.takeKey(id) is called when it's clicked
export function makeKey(ctx, roomId, usables, animated) {
  const g = new THREE.Group();
  if (ctx.keys.has(roomId)) return g;
  const gold = new THREE.MeshStandardMaterial({ color: '#ffd56a', emissive: '#ffae1f', emissiveIntensity: 1.6, metalness: 0.7, roughness: 0.28 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 12, 32), gold); bow.position.y = 0.22; g.add(bow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 10), gold); shaft.position.y = -0.08; g.add(shaft);
  for (const [y, w] of [[-0.26, 0.13], [-0.17, 0.09]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.04), gold); t.position.set(w / 2, y, 0); g.add(t); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ffcf6e', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.6); g.add(halo);
  const light = new THREE.PointLight('#ffcf6e', 4, 7); g.add(light);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial({ visible: false })); g.add(hit);
  hit.userData = { hint: () => 'click to take the key', use: () => { ctx.takeKey(roomId); g.visible = false; hit.userData.use = null; }, range: 4 };
  usables.push(hit);
  const y0 = 1.5;
  animated.push(t => { g.rotation.y = t * 1.4; g.position.y = y0 + Math.sin(t * 1.8) * 0.08; halo.material.opacity = 0.75 + Math.sin(t * 2.6) * 0.2; });
  return g;
}
let _glow;
function glowTex() {
  return _glow || (_glow = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }));
}
// a door that takes you back to the hill
export function makeExitDoor(ctx, usables) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.9, 0.2), new THREE.MeshStandardMaterial({ color: '#3b2a1c', roughness: 0.8 })); frame.position.y = 1.45; g.add(frame);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.6, 0.12), new THREE.MeshStandardMaterial({ color: '#d9c7a5', roughness: 0.7 })); panel.position.set(0, 1.32, 0.08); g.add(panel);
  const s = sign('back to the hill', '', 1.6, 0.42); s.position.set(0, 3.15, 0.12); g.add(s);
  panel.userData = { hint: () => 'click to go back to the hill', use: () => ctx.goTo('hill'), range: 4 };
  usables.push(panel);
  return g;
}

export function createPlaceholder(ctx, room) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1b1712');
  const usables = [], animated = [];
  const W = 22, D = 22, H = 6.5;
  const wallMat = new THREE.MeshStandardMaterial({ color: room.color, roughness: 0.9 });
  wallMat.color.lerp(new THREE.Color('#efe6d6'), 0.65);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), new THREE.MeshStandardMaterial({ color: '#7a5a40', roughness: 0.8 })); floor.position.y = -0.1; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), new THREE.MeshStandardMaterial({ color: '#f3ede2' })); ceil.position.y = H; scene.add(ceil);
  for (const [w, d, x, z] of [[W, 0.3, 0, -D / 2], [W, 0.3, 0, D / 2], [0.3, D, -W / 2, 0], [0.3, D, W / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat); m.position.set(x, H / 2, z); scene.add(m);
  }
  scene.add(new THREE.HemisphereLight('#fff4e0', '#5a4632', 1.4));
  const lamp = new THREE.PointLight('#ffe2b0', 60, 30); lamp.position.set(0, H - 1, 0); scene.add(lamp);
  const s = sign(room.name, 'this world is built in a later session', 6, 2.1); s.position.set(0, 3.6, -D / 2 + 0.2); scene.add(s);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.9, 24), new THREE.MeshStandardMaterial({ color: '#e9e2d4', roughness: 0.6 })); pedestal.position.set(0, 0.45, -2); scene.add(pedestal);
  const key = makeKey(ctx, room.id, usables, animated); key.position.set(0, 1.5, -2); scene.add(key);
  const exit = makeExitDoor(ctx, usables); exit.position.set(0, 0, D / 2 - 0.2); exit.rotation.y = Math.PI; scene.add(exit);
  return {
    name: room.id, scene, exposure: 1.0, usables, obstacles: [[0, -2, 0.7]],
    spawn: () => ({ x: 0, z: D / 2 - 2.5, yaw: 0 }),
    groundY: () => 0,
    clamp(p) { p.x = Math.max(-W / 2 + 0.6, Math.min(W / 2 - 0.6, p.x)); p.z = Math.max(-D / 2 + 0.6, Math.min(D / 2 - 0.6, p.z)); },
    update(t, dt) { for (const f of animated) f(t, dt); },
  };
}

export function createBalconyPlaceholder(ctx) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#060b1e');
  scene.fog = null;
  const usables = [], animated = [];
  const stars = [];
  for (let i = 0; i < 5000; i++) { const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.95 + 0.05, Math.random() * 2 - 1).normalize().multiplyScalar(900); stars.push(v.x, v.y, v.z); }
  scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(stars, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false })));
  scene.add(new THREE.HemisphereLight('#7a8cd0', '#141a2c', 0.9));
  const floor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.4, 8), new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.8 })); floor.position.y = -0.2; scene.add(floor);
  const railMat = new THREE.MeshStandardMaterial({ color: '#ece6d8' });
  for (let k = 0; k <= 28; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), railMat); p.position.set(-7 + k * 0.5, 0.5, -3.9); scene.add(p); }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.12, 0.3), railMat); rail.position.set(0, 1.05, -3.9); scene.add(rail);
  const s = sign('The balcony', 'the finale is built in the last session', 6, 2.1); s.position.set(0, 4, -12); scene.add(s);
  const scroll = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), new THREE.MeshBasicMaterial({ map: canvasTex(512, 300, (g, w, h) => { g.fillStyle = '#f1e2bf'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a3a1c'; g.font = '40px Georgia, serif'; g.textAlign = 'center'; g.fillText('click to read the letter', w / 2, h / 2); }) }));
  scroll.position.set(0, 7, -14); scene.add(scroll);
  scroll.userData = { hint: () => 'click to read the letter', use: () => ctx.showLetter(), range: 40 };
  usables.push(scroll);
  const exit = makeExitDoor(ctx, usables); exit.position.set(0, 0, 3.8); exit.rotation.y = Math.PI; scene.add(exit);
  return {
    name: 'balcony', scene, exposure: 1.0, usables, obstacles: [],
    spawn: () => ({ x: 0, z: 2, yaw: 0 }),
    groundY: () => 0,
    clamp(p) { p.x = Math.max(-6.6, Math.min(6.6, p.x)); p.z = Math.max(-3.3, Math.min(3.4, p.z)); },
    update(t, dt) { for (const f of animated) f(t, dt); },
  };
}
