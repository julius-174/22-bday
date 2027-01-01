// =====================================================================
//  SETTINGS: change these to tune the look and the speed
//  (your photos, notes and music go in content.js, not here)
// =====================================================================
export const SETTINGS = {
  // performance
  maxPixelRatio: 1.25,     // sharpness: 1 = normal, 1.25 = crisp, 2 = very sharp but much heavier
  maxFps: 60,              // pictures per second; 30 keeps an old laptop extra cool
  autoQuality: true,       // lowers the sharpness a little by itself when it runs slowly, and raises it again when it can
  antialias: 4,            // smooth edges: 0 = off (faster), 4 = smooth
  grassCount: 200000,      // grass blades on the hilltop (lower = faster)
  flowerCount: 3500,
  // the land below the hill (lower = faster on weak laptops)
  forestTrees: 38000,      // far-off trees (very cheap, drawn as flat cut-outs)
  nearTrees: 420,          // full 3D trees around the villages
  balloons: 15,            // hot-air balloons in the sky
  birds: 70,
  reflections: true,       // the shiny museum floor (turn off if the museum runs slowly)
  shadows: true,
  crowd: 560,              // dancers in the club (lower = faster)
  turnBlur: 1,             // light trails when you turn your head in the club; 0 = off
  bloom: true,             // soft glow on bright things
  bloomStrength: 0.22,

  // walking
  eyeHeight: 1.85,         // metres
  walkSpeed: 3.6,
  runSpeed: 8.5,           // with Shift
  jumpHeight: 0.55,        // metres
  fieldOfView: 65,

  // music
  musicVolume: 0.8,        // 0 to 1
  musicFade: 2.2,          // seconds to fade between worlds

  // sky and light (the hill)
  skyBrightness: 1.0,
  skyTurnSpeed: 0.05,      // degrees per second the sky (and sun) slowly turn; 0 = still
  sunStartAngle: 25,       // where the sun starts, in degrees (0 = to your right, 90 = behind you)
  sunColor: '#ffe9cf',
  sunStrength: 2.7,
  skyLight: 0.75,
  exposure: 0.95,

  // haze
  haze: 0.0002,
  hazeHeight: 380,
  hazeTint: '#ffffff',
  hazeSunGlow: 0.55,

  // colour grade (the "film look")
  colorGrade: 1.0,
  vignette: 0.28,
  grain: 0.018,

  // colours
  grassBase: '#2c5219',
  grassTip: '#b3c95e',
  grassDry: '#c9b56a',
  flowerColors: ['#ffffff', '#fff3a6', '#ffb3d6', '#d6c2ff', '#ffd27a'],

  // world
  wind: 1.0,
  lightSpecks: 320,
};

// the six doors in the ring, in order around the circle
export const ROOMS = [
  { id: 'cafe', name: 'Café', color: '#b5653c' },
  { id: 'museum', name: 'Museum', color: '#5d6f8a' },
  { id: 'mandir', name: 'Mandir', color: '#c98a2c' },
  { id: 'cinema', name: 'Cinema', color: '#8a2f3a' },
  { id: 'tree', name: 'Wishing tree', color: '#4f7a4a' },
  { id: 'club', name: 'Club', color: '#5b3a8a' },
];
