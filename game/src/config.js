// Aurora House — sheet geometry, teams and tuning in one place.
// World units are metres on a compressed sheet: x runs hack -> house,
// y runs across the sheet. The renderer maps metres to screen pixels.
export const VIEW = { w: 1280, h: 720 };
export const SHEET = {
  x0: 0, x1: 31, halfWidth: 2.375, // metres
  hackX: 1.6, nearHogX: 7.2, farHogX: 20.6, teeX: 27, backX: 28.83,
  house: { x: 27, y: 0 }, rings: [1.83, 1.22, 0.61, 0.15],
};
export const STONE_R = 0.16;
export const TEAMS = [
  { id: 0, name: 'Teal Otters', short: 'YOU', color: '#0fb5a8', dark: '#067a72', light: '#8ff3e8' },
  { id: 1, name: 'Coral Foxes', short: 'FOX', color: '#ff6a55', dark: '#c73e2c', light: '#ffb3a3' },
];
export const MATCH = { ends: 4, stonesPerEnd: 6 };
export const PHYSICS = {
  friction: 1.55,          // m/s^2 rolling deceleration on unswept ice
  curl: 0.27,              // peak lateral acceleration from rotation
  restitution: 0.93,       // stone-on-stone bounciness
  sweepFrictionCut: 0.24,  // sweeping removes this share of friction
  sweepCurlCut: 0.65,      // ... and this share of curl, so the line straightens
  sweepSteer: 0.22,        // directional sweeping lateral push
  stopSpeed: 0.045,
};
export const WEIGHT = { min: 4.6, max: 13.6, draw: 8.9, guard: 8.5, takeout: 11.6 };
export const DIFFICULTY = {
  rookie: { label: 'Rookie', aimNoise: 0.010, weightNoise: 0.34, candidates: 46 },
  club: { label: 'Club', aimNoise: 0.005, weightNoise: 0.18, candidates: 84 },
  champion: { label: 'Champion', aimNoise: 0.0022, weightNoise: 0.08, candidates: 140 },
};
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
// Deterministic RNG so screenshot staging and AI tie-breaks are reproducible.
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
