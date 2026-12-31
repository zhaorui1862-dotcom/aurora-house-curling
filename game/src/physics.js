// Stone physics: sliding friction, rotation curl, sweeping and collisions.
// Pure functions over plain stone objects so the AI can simulate shots with
// exactly the same rules the player plays under.
import { SHEET, STONE_R, PHYSICS, clamp } from './config.js';

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, out: false, hitSomething: false, id: Math.random() };
}
export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const distToButton = (s) => Math.hypot(s.x - SHEET.house.x, s.y - SHEET.house.y);
export const inHouse = (s) => !s.out && distToButton(s) <= SHEET.rings[0] + STONE_R;

// Advance every stone by dt. `sweep` = {active, steer:-1|0|1} applies to the
// delivered stone only. Returns collision events for sound and particles.
export function stepStones(stones, dt, delivered = null, sweep = null) {
  const events = [];
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const sp = speedOf(s);
    if (sp <= PHYSICS.stopSpeed) { s.vx = s.vy = 0; s.moving = false; continue; }
    const swept = sweep?.active && s === delivered;
    // Curl grows as the stone slows: late break is the soul of the sport.
    const lateBreak = clamp(1.25 - sp / 7, 0.25, 1.15);
    const curlAccel = s.spin * PHYSICS.curl * lateBreak * (swept ? 1 - PHYSICS.sweepCurlCut : 1);
    // Lateral direction is perpendicular to travel.
    const px = -s.vy / sp, py = s.vx / sp;
    s.vx += px * curlAccel * dt;
    s.vy += py * curlAccel * dt;
    if (swept && sweep.steer) s.vy += sweep.steer * PHYSICS.sweepSteer * dt;
    const decel = PHYSICS.friction * (swept ? 1 - PHYSICS.sweepFrictionCut : 1);
    const ns = Math.max(0, sp - decel * dt);
    const k = sp > 0 ? ns / sp : 0;
    s.vx *= k; s.vy *= k;
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (ns <= PHYSICS.stopSpeed) { s.vx = s.vy = 0; s.moving = false; }
  }
  // Equal-mass elastic collisions, a few relaxation passes for packed houses.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = STONE_R * 2;
      if (d === 0 || d >= min) continue;
      const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const closing = rvx * nx + rvy * ny;
      if (closing < 0) {
        const impulse = -(1 + PHYSICS.restitution) * closing / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // A glancing hit picks up a whisper of the shooter's rotation.
        if (a === delivered) b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
        if (b === delivered) a.spin = clamp(a.spin + b.spin * 0.25, -1, 1);
        a.moving = b.moving = true;
        if (a === delivered || b === delivered) { a.hitSomething = b.hitSomething = true; }
        if (pass === 0) events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.abs(closing) });
      }
    }
  }
  for (const s of stones) {
    if (s.out) continue;
    if (Math.abs(s.y) > SHEET.halfWidth + STONE_R * 0.4 || s.x > SHEET.backX + STONE_R || s.x < 0) {
      if (s.moving || Math.abs(s.y) > SHEET.halfWidth) { s.out = true; s.moving = false; events.push({ type: 'out', stone: s }); }
    }
  }
  return events;
}

export const anyMoving = (stones) => stones.some((s) => s.moving && !s.out);

// Hog-line rule: a delivered stone that stops short of the far hog line
// without touching a stone in play is removed.
export function applyHogRule(delivered) {
  if (delivered && !delivered.out && !delivered.hitSomething && delivered.x + STONE_R < SHEET.farHogX) {
    delivered.out = true;
    return true;
  }
  return false;
}

// Who is counting right now: {team, count, shotStone} or a blank.
export function scoreHouse(stones) {
  const live = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return { team: -1, count: 0, shotStone: null };
  const team = live[0].team;
  let count = 0;
  for (const s of live) { if (s.team === team) count++; else break; }
  return { team, count, shotStone: live[0] };
}

// Simulate one delivery on cloned stones; used for the aim preview and AI.
export function simulateShot(stones, team, angle, weight, spin, sweepPlan = null) {
  const clones = stones.filter((s) => !s.out).map((s) => ({ ...s, moving: false, vx: 0, vy: 0 }));
  const shot = makeStone(team, SHEET.hackX, 0);
  shot.vx = Math.cos(angle) * weight; shot.vy = Math.sin(angle) * weight;
  shot.spin = spin; shot.moving = true;
  clones.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  let t = 0;
  while (anyMoving(clones) && t < 14) {
    const sweep = sweepPlan ? sweepPlan(t, shot) : null;
    stepStones(clones, 1 / 60, shot, sweep);
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 0.55) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  applyHogRule(shot);
  return { stones: clones, shot, path };
}
