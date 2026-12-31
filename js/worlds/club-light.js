// =====================================================================
//  CLUB LIGHT: smoke, sweeping beams, the glowing bar and the mirror ball.
//  Everything in the room asks the same small piece of shader how much
//  light reaches it, so hundreds of dancers can share one set of lights.
// =====================================================================
import * as THREE from 'three';

export const BEAMS = 8, BAR = { x: -8.15, z0: -5.6, z1: 4.4 }, BOOTH = { x: -8.0, z: 9.3 };
const vec = (n, C) => ({ value: [...Array(n)].map(() => new C()) });
export const light = {
  uTime: { value: 0 }, uKick: { value: 0 }, uLevel: { value: 0.8 }, uFlash: { value: 0 }, uLane: { value: 0 }, uWall: { value: new THREE.Color(1, 0.3, 0.08) },
  uBP: vec(BEAMS, THREE.Vector3), uBD: vec(BEAMS, THREE.Vector3), uBC: vec(BEAMS, THREE.Color),
};
const HEAD = `uniform float uTime, uKick, uLevel, uFlash, uLane; uniform vec3 uWall;`;
export const LIGHT = `${HEAD} uniform vec3 uBP[${BEAMS}]; uniform vec3 uBD[${BEAMS}]; uniform vec3 uBC[${BEAMS}];
  vec3 clubLight(vec3 p, vec3 n){
    vec3 c = vec3(.05, .016, .008) * (.6 + .4 * n.y);
    for (int i = 0; i < ${BEAMS}; i++) { vec3 to = p - uBP[i]; float a = dot(to, uBD[i]), r = sqrt(max(dot(to, to) - a * a, 0.)), w = .14 + a * .085; c += uBC[i] * smoothstep(w, w * .25, r) * step(0., a) / (1. + a * .06) * (max(dot(-uBD[i], n), 0.) * .85 + .15) * 2.2; }
    vec3 s = vec3(clamp(p.x, -5., 5.), clamp(p.y + 1.2, 2.4, 5.), -12.2) - p; float d2 = dot(s, s); c += uWall * (max(dot(s, n) / sqrt(d2), 0.) + .08) * 5.2 / (4. + d2 * .3);
    vec3 b = vec3(${(BAR.x - 0.6).toFixed(2)}, 1.7, clamp(p.z, ${BAR.z0.toFixed(1)}, ${BAR.z1.toFixed(1)})) - p; d2 = dot(b, b); c += vec3(.05, .85, .72) * (max(dot(b, n) / sqrt(d2), 0.) + .12) * 1.15 / (.55 + d2 * .75);
    b = vec3(${BOOTH.x.toFixed(2)}, 2.1, ${(BOOTH.z - 1.0).toFixed(2)}) - p; d2 = dot(b, b); c += vec3(1., .74, .45) * (max(dot(b, n) / sqrt(d2), 0.) + .1) * (.95 + uLane * 1.6 + uFlash * 4.5) / (.7 + d2 * .7);
    vec2 f = max(abs(p.xz - vec2(1.2, -1.)) - vec2(6.), 0.); c += vec3(1., .2, .04) * max(-n.y * .75 + .28, 0.) * exp(-p.y * 1.5) * exp(-dot(f, f)) * (.35 + uKick * .5) * uLevel;
    return c; }`;
// smoke: glows orange towards the stage and teal towards the bar
export const HAZE = `${HEAD}
  vec3 smoke(vec3 d){ vec3 c = vec3(.021, .0062, .004); c += uWall * (.10 + .04 * uKick) * uLevel * pow(max(dot(d, normalize(vec3(0., .1, -1.))), 0.), 4.); c += vec3(.0, .05, .043) * pow(max(dot(d, normalize(vec3(-1., -.02, -.05))), 0.), 7.); return c; }
  vec3 haze(vec3 c, vec3 w){ vec3 v = w - cameraPosition; float l = length(v); v /= l; return mix(smoke(v), c, exp(-l * .052)); }`;
const SPECKS = `
  vec3 specks(vec3 p, vec3 n){ vec3 d = p - vec3(1.2, 5.2, -1.); float l = length(d); d /= l; float a = uTime * .16, c = cos(a), s = sin(a); d.xz = mat2(c, -s, s, c) * d.xz; float el = asin(clamp(d.y, -1., 1.)), row = floor(el * 11.), n2 = max(3., floor(cos((row + .5) / 11.) * 34.)), az = (atan(d.z, d.x) / 6.28318 + .5) * n2 + fract(sin(row * 12.9) * 43.7); vec2 q = vec2(fract(az) - .5, fract(el * 11.) - .5); float h = fract(sin(dot(vec2(floor(az), row), vec2(12.98, 78.23))) * 43758.5); return mix(vec3(1., .5, .2), vec3(1., .85, .6), h) * smoothstep(.17, .05, length(q * vec2(1., 1.1))) * step(.45, h) * max(dot(-normalize(p - vec3(1.2, 5.2, -1.)), n), 0.) * .5; }`;
light.wrap = (m, extra) => {   // lets a normal three.js material use the club's light and smoke
  m.fog = false; m.onBeforeCompile = sh => { for (const [k, u] of Object.entries(light)) if (k[0] === 'u') sh.uniforms[k] = u; if (extra) extra.more(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIGHT + HAZE.replace(HEAD, '') + SPECKS)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        mat3 vm3 = mat3(viewMatrix); vec3 wAt = cameraPosition - vViewPosition * vm3, wN = normalize(normal * vm3); irradiance += (clubLight(wAt, wN) + specks(wAt, wN)) * 3.14159;
        { vec3 rv = reflect(normalize(wAt - cameraPosition), wN); float g = 1. - material.roughness; radiance += (smoke(rv) * 2.5 + specks(wAt, wN)) * g * g; }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = haze(gl_FragColor.rgb, cameraPosition - vViewPosition * mat3(viewMatrix));');
  }; m.customProgramCacheKey = () => 'club' + (extra?.key || ''); return m;
};
// for shaders written by hand
export const uniforms = extra => ({ ...Object.fromEntries(Object.entries(light).filter(([k]) => k[0] === 'u')), ...extra });
