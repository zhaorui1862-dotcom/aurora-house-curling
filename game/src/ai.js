// The Coral Foxes' skip: reads the house, imagines draws, guards, freezes
// and take-outs through the real physics, and plays the best plan it finds.
import { SHEET, WEIGHT, DIFFICULTY } from './config.js';
import { simulateShot, scoreHouse, distToButton, inHouse } from './physics.js';

// How good a finished position is for `team`. Counting stones dominate;
// shot stone, guards in front of counters and buried stones add depth.
export function evaluatePosition(stones, team, stonesLeftMine, stonesLeftTheirs) {
  const score = scoreHouse(stones);
  let v = 0;
  if (score.team === team) v += 3.2 + score.count * 2.4;
  else if (score.team !== -1) v -= 3.2 + score.count * 2.4;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToButton(s), mine = s.team === team;
    if (inHouse(s)) v += (mine ? 1 : -1) * Math.max(0, 1.5 - d * 0.62);
    // A guard sitting on the centre line in front of the house is gold.
    if (s.x > SHEET.farHogX && s.x < SHEET.house.x - 1.7 && Math.abs(s.y) < 0.85) {
      v += (mine ? 0.55 : -0.55) * (1 - Math.abs(s.y));
    }
  }
  // With hammer and stones in hand, a blank-ish house is fine; without, press.
  v += (stonesLeftMine - stonesLeftTheirs) * 0.04;
  return v;
}

function angleTo(x, y) { return Math.atan2(y, x - SHEET.hackX); }

// Candidate shot calls a human skip would consider, each with line/weight/spin.
function candidateShots(stones, team) {
  const foe = 1 - team, list = [];
  const add = (kind, angle, weight, spin) => list.push({ kind, angle, weight, spin });
  for (const spin of [-1, 1]) {
    // Draws: to the button, and either side of it to hide behind guards.
    for (const ty of [0, -0.55, 0.55, -1.0, 1.0]) {
      add('draw', angleTo(SHEET.house.x, ty) - spin * 0.04, WEIGHT.draw + Math.abs(ty) * 0.06, spin);
      add('draw', angleTo(SHEET.house.x, ty) - spin * 0.04, WEIGHT.draw - 0.22, spin);
    }
    // Guards on the centre line and corner guards.
    for (const [gx, gy] of [[24.6, 0], [24.1, -0.7], [24.1, 0.7], [25.3, 0]]) {
      add('guard', angleTo(gx, gy) - spin * 0.03, WEIGHT.guard, spin);
    }
    // Raise / come-around weight.
    add('come-around', angleTo(SHEET.house.x - 0.4, spin * 0.8) - spin * 0.04, WEIGHT.draw + 0.35, spin);
  }
  // Take-outs and freezes on every opposing stone that matters.
  for (const s of stones) {
    if (s.out || s.team !== foe) continue;
    const d = distToButton(s);
    if (d > 3.4 && s.x < SHEET.farHogX + 1) continue;
    for (const spin of [-1, 1]) {
      add('take-out', angleTo(s.x, s.y) - spin * 0.012, WEIGHT.takeout, spin);
      add('take-out', angleTo(s.x, s.y) - spin * 0.012, WEIGHT.takeout + 0.9, spin);
      add('hit-and-roll', angleTo(s.x, s.y + spin * 0.14) - spin * 0.012, WEIGHT.takeout - 0.8, spin);
    }
    if (inHouse(s)) add('freeze', angleTo(s.x - 0.34, s.y), WEIGHT.draw - 0.12, s.y > 0 ? -1 : 1);
  }
  // Peel a centre guard when it is strangling the house.
  for (const s of stones) {
    if (!s.out && s.team === foe && s.x > SHEET.farHogX && s.x < SHEET.house.x - 1.6 && Math.abs(s.y) < 0.6) {
      add('peel', angleTo(s.x, s.y), WEIGHT.takeout + 0.4, 1);
    }
  }
  return list;
}

export function chooseAiShot(state, rng) {
  const team = state.turn, diff = DIFFICULTY[state.difficulty];
  const mine = state.thrown[team], theirs = state.thrown[1 - team];
  const per = state.stonesPerEnd;
  let best = null;
  const candidates = candidateShots(state.stones, team).slice(0, diff.candidates + 60);
  for (const c of candidates) {
    // The Foxes sweep their own stone when it is dying short of the house.
    const sweepPlan = (t, shot) => ({ active: shot.x > 14 && shot.x < SHEET.house.x && Math.hypot(shot.vx, shot.vy) < 3.4, steer: 0 });
    const sim = simulateShot(state.stones, team, c.angle, c.weight, c.spin, sweepPlan);
    let v = evaluatePosition(sim.stones, team, per - mine - 1, per - theirs);
    if (sim.shot.out) v -= 1.6;
    v += rng() * 0.12; // tie-break variety
    if (!best || v > best.value) best = { ...c, value: v };
  }
  // Human error, scaled by difficulty: the plan is sound, the hand wobbles.
  best.angle += (rng() * 2 - 1) * diff.aimNoise;
  best.weight += (rng() * 2 - 1) * diff.weightNoise;
  best.call = { draw: 'draw to the button', guard: 'centre guard', 'take-out': 'take-out!',
    'hit-and-roll': 'hit and roll', freeze: 'freeze on it', peel: 'peel the guard',
    'come-around': 'come around' }[best.kind] || best.kind;
  return best;
}
