// Aurora House — match flow, input and the turn-by-turn drama.
// A complete curling match: ends, hammer, guards, draws, take-outs,
// sweeping, an AI skip, scoring and a winner under the aurora.
import { VIEW, SHEET, TEAMS, MATCH, WEIGHT, DIFFICULTY, clamp, makeRng } from './config.js';
import { makeStone, stepStones, anyMoving, applyHogRule, scoreHouse, simulateShot, speedOf } from './physics.js';
import { chooseAiShot } from './ai.js';
import { drawGame, unmapX, unmapY } from './render.js';
import { ensureAudio, setSlide, clack, chime, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed') || 7));

const state = {
  phase: 'title', time: 0, stones: [], delivered: null, trail: [], particles: [],
  end: 1, endsTotal: MATCH.ends, stonesPerEnd: MATCH.stonesPerEnd,
  endScores: [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)],
  totals: [0, 0], hammer: 0, turn: 1, thrown: [0, 0],
  aim: { angle: 0.04, weight: WEIGHT.draw, spin: -1 }, preview: [],
  sweeping: false, sweepHeat: 1, sweepSpent: false, steer: 0,
  message: '', messageTimer: 0, aiCall: '', aiTimer: 0, aiShot: null,
  difficulty: 'club', lastEnd: null, winner: -1, help: false, paused: false,
  muted: false, frozen: false, settleTimer: 0,
};
const keys = new Set();
let mouse = { x: 900, y: 360, down: false };

function say(msg, seconds = 2.6) {
  state.message = msg; state.messageTimer = seconds;
  if (statusEl) statusEl.textContent = msg;
}
function burst(x, y, color, n = 16, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = (0.4 + rng() * 1.4) * power;
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, r: 1.6 + rng() * 2.6, life: 0.9, color });
  }
}

function refreshPreview() {
  if (state.phase !== 'aim') { state.preview = []; return; }
  const sim = simulateShot(state.stones, 0, state.aim.angle, state.aim.weight, state.aim.spin);
  state.preview = sim.path;
}
function callPreset(kind) {
  const foeBest = scoreHouse(state.stones).shotStone;
  if (kind === 'guard') { state.aim.weight = WEIGHT.guard; state.aim.angle = Math.atan2(0.1, 24.6 - SHEET.hackX) - state.aim.spin * 0.03; say('Call: centre guard'); }
  if (kind === 'draw') { state.aim.weight = WEIGHT.draw; state.aim.angle = -state.aim.spin * 0.04; say('Call: draw to the button'); }
  if (kind === 'takeout') {
    state.aim.weight = WEIGHT.takeout;
    const target = foeBest && foeBest.team === 1 ? foeBest : state.stones.find((s) => !s.out && s.team === 1);
    state.aim.angle = target ? Math.atan2(target.y, target.x - SHEET.hackX) - state.aim.spin * 0.012 : 0;
    say(target ? 'Call: take-out!' : 'No Fox stone to hit yet');
  }
  refreshPreview();
}

function startMatch() {
  state.end = 1; state.endsTotal = MATCH.ends;
  state.endScores = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
  state.totals = [0, 0]; state.hammer = rng() > 0.5 ? 0 : 1;
  startEnd();
  say(state.hammer === 0 ? 'You have the hammer — last stone is yours' : 'Foxes have the hammer this end', 3.4);
}
function startEnd() {
  state.stones = []; state.delivered = null; state.trail = []; state.particles = [];
  state.thrown = [0, 0]; state.turn = 1 - state.hammer; state.sweepHeat = 1;
  beginTurn();
}
function beginTurn() {
  state.delivered = null; state.trail = []; state.sweeping = false;
  if (state.turn === 0) {
    state.phase = 'aim';
    state.aim = { angle: -state.aim.spin * 0.04, weight: WEIGHT.draw, spin: state.aim.spin || -1 };
    refreshPreview();
  } else {
    state.phase = 'aiAim'; state.aiTimer = 1.15;
    state.aiShot = chooseAiShot(state, rng);
    state.aiCall = state.aiShot.call;
  }
}
function deliver(team, angle, weight, spin) {
  ensureAudio();
  const s = makeStone(team, SHEET.hackX, 0);
  s.vx = Math.cos(angle) * weight; s.vy = Math.sin(angle) * weight;
  s.spin = spin; s.moving = true; s.handleAngle = spin * 0.7;
  state.stones.push(s); state.delivered = s; state.thrown[team]++;
  state.phase = 'sliding'; state.trail = []; state.sweepHeat = 1; state.sweepSpent = false;
  state.preview = [];
}
function resolveShot() {
  const d = state.delivered;
  const hogged = applyHogRule(d);
  if (hogged) say(d.team === 0 ? 'Hogged! It never crossed the line — stone removed' : 'Foxes hogged it — stone removed', 3);
  else if (d.out) say(d.team === 0 ? 'Through the house and gone' : 'Fox stone slides out the back', 2.4);
  else {
    const live = scoreHouse(state.stones);
    if (live.shotStone === d) say(d.team === 0 ? 'Shot stone! Sitting pretty on the button' : 'Foxes sit shot stone', 2.4);
    else if (d.hitSomething) say('Granite on granite — the house is rearranged', 2.2);
  }
  setSlide(0, false);
  if (state.thrown[0] >= state.stonesPerEnd && state.thrown[1] >= state.stonesPerEnd) finishEnd();
  else { state.turn = 1 - state.turn; beginTurn(); }
}
function finishEnd() {
  const r = scoreHouse(state.stones);
  state.endScores[0][state.end - 1] = r.team === 0 ? r.count : 0;
  state.endScores[1][state.end - 1] = r.team === 1 ? r.count : 0;
  if (r.team !== -1) state.totals[r.team] += r.count;
  state.lastEnd = { end: state.end, team: r.team, count: r.count };
  if (r.team !== -1) state.hammer = 1 - r.team;
  chime(r.team === 0);
  if (r.team !== -1) burst(SHEET.house.x, 0, TEAMS[r.team].light, 42, 1.6);
  if (state.end >= state.endsTotal) {
    if (state.totals[0] === state.totals[1]) {
      state.endsTotal++; state.endScores[0].push(null); state.endScores[1].push(null);
      state.phase = 'endSummary'; say('Tied! One extra end decides the night', 4);
    } else {
      state.winner = state.totals[0] > state.totals[1] ? 0 : 1;
      state.phase = 'matchEnd';
      say(state.winner === 0 ? 'You win the Aurora House trophy!' : 'Foxes win — shake hands', 5);
    }
  } else state.phase = 'endSummary';
}

function updateSliding(dt) {
  const d = state.delivered;
  const wantSweep = mouse.down || keys.has(' ');
  if (d.team === 0) {
    if (state.sweepSpent && state.sweepHeat > 0.3) state.sweepSpent = false;
    state.sweeping = wantSweep && !state.sweepSpent && state.sweepHeat > 0;
    state.steer = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
    state.sweepHeat = clamp(state.sweepHeat + (state.sweeping ? -dt * 0.42 : dt * 0.3), 0, 1);
    if (state.sweepHeat <= 0) state.sweepSpent = true;
  } else {
    // Fox sweepers jump on a stone dying short, and hold its line.
    state.sweeping = d.x > 13 && d.x < SHEET.house.x && speedOf(d) < 3.6 && !d.hitSomething;
    state.steer = Math.abs(d.y) > 0.45 ? -Math.sign(d.y) : 0;
  }
  const events = stepStones(state.stones, dt, d, { active: state.sweeping, steer: state.steer });
  for (const s of state.stones) if (s.moving) s.handleAngle = (s.handleAngle || 0) + s.spin * speedOf(s) * dt * 0.55;
  if (state.sweeping && d.moving) {
    const last = state.trail[state.trail.length - 1];
    if (!last || Math.hypot(d.x - last.x, d.y - last.y) > 0.22) state.trail.push({ x: d.x, y: d.y });
    if (state.trail.length > 90) state.trail.shift();
  }
  for (const e of events) {
    if (e.type === 'hit') { clack(e.power); burst(e.x, e.y, '#ffffff', Math.min(22, 6 + e.power * 3), 0.8); }
    if (e.type === 'out') burst(clamp(e.stone.x, 1, 30), clamp(e.stone.y, -2.2, 2.2), '#bfe6f7', 10, 0.6);
  }
  setSlide(speedOf(d), state.sweeping);
  if (!anyMoving(state.stones)) {
    state.settleTimer += dt;
    if (state.settleTimer > 0.55) { state.settleTimer = 0; resolveShot(); }
  } else state.settleTimer = 0;
}

function update(dt) {
  if (state.frozen || state.paused) return;
  state.time += dt;
  if (state.messageTimer > 0) { state.messageTimer -= dt; if (state.messageTimer <= 0) state.message = ''; }
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 0.4; p.life -= dt * 1.1; }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) deliver(1, state.aiShot.angle, state.aiShot.weight, state.aiShot.spin);
  } else if (state.phase === 'sliding') updateSliding(dt);
  else if (state.phase === 'aim') {
    const fine = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
    if (fine) { state.aim.angle = clamp(state.aim.angle + fine * dt * 0.02, -0.13, 0.13); refreshPreview(); }
  }
}

// ---- buttons (drawn by render.js, hit-tested here) ----
function getButtons() {
  if (state.frozen) return state.phase === 'endSummary'
    ? [{ id: 'next', label: 'Next end ▶', x: 540, y: 432, w: 200, h: 48, primary: true }] : [];
  const b = [];
  if (state.phase === 'title') {
    Object.keys(DIFFICULTY).forEach((key, i) => b.push({
      id: 'diff:' + key, label: DIFFICULTY[key].label, x: 430 + i * 150, y: 468, w: 132, h: 42,
      active: state.difficulty === key,
    }));
    b.push({ id: 'play', label: '▶  Take the ice', x: 530, y: 522, w: 220, h: 52, primary: true, size: 18 });
  } else if (state.phase === 'aim' && state.turn === 0) {
    b.push({ id: 'call:guard', label: '1 Guard', x: 56, y: 636, w: 104, h: 40 });
    b.push({ id: 'call:draw', label: '2 Draw', x: 170, y: 636, w: 104, h: 40 });
    b.push({ id: 'call:takeout', label: '3 Take-out', x: 284, y: 636, w: 118, h: 40 });
    b.push({ id: 'throw', label: 'Throw ▶', x: 56, y: 586, w: 150, h: 42, primary: true });
  } else if (state.phase === 'endSummary') {
    b.push({ id: 'next', label: state.end >= state.endsTotal ? 'Extra end ▶' : 'Next end ▶', x: 540, y: 432, w: 200, h: 48, primary: true });
  } else if (state.phase === 'matchEnd') {
    b.push({ id: 'play', label: '↻ Rematch', x: 530, y: 470, w: 220, h: 52, primary: true, size: 18 });
  }
  return b;
}
function pressButton(id) {
  ensureAudio();
  if (id.startsWith('diff:')) state.difficulty = id.slice(5);
  else if (id === 'play') startMatch();
  else if (id === 'next') { state.end++; startEnd(); say(`End ${state.end} — ${state.hammer === 0 ? 'your hammer' : 'Fox hammer'}`, 3); }
  else if (id.startsWith('call:')) callPreset(id.slice(5));
  else if (id === 'throw') deliver(0, state.aim.angle, state.aim.weight, state.aim.spin);
}

// ---- input ----
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * VIEW.w, y: ((e.clientY - r.top) / r.height) * VIEW.h };
}
canvas.addEventListener('mousemove', (e) => {
  mouse = { ...mouse, ...toLogical(e) };
  if (state.phase === 'aim' && !state.frozen) {
    const wx = unmapX(mouse.x), wy = unmapY(mouse.y);
    if (wx > SHEET.hackX + 2) {
      state.aim.angle = clamp(Math.atan2(wy, wx - SHEET.hackX), -0.13, 0.13);
      refreshPreview();
    }
  }
});
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const p = toLogical(e); mouse = { ...mouse, ...p, down: true };
  const hit = getButtons().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) { pressButton(hit.id); return; }
  if (state.phase === 'aim' && state.turn === 0 && !state.frozen) {
    deliver(0, state.aim.angle, state.aim.weight, state.aim.spin);
    mouse.down = false; // the throw click must not instantly become sweeping
  }
});
window.addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('wheel', (e) => {
  if (state.phase !== 'aim') return;
  e.preventDefault();
  state.aim.weight = clamp(state.aim.weight - Math.sign(e.deltaY) * 0.14, WEIGHT.min, WEIGHT.max);
  refreshPreview();
}, { passive: false });
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k); ensureAudio();
  if (k === 'h') state.help = !state.help;
  else if (k === 'p') state.paused = !state.paused;
  else if (k === 'm') state.muted = toggleMute();
  else if (k === 'r' && state.phase !== 'title') startMatch();
  else if (state.phase === 'title' && (k === 'enter' || k === ' ')) startMatch();
  else if (state.phase === 'aim' && state.turn === 0) {
    if (k === 'q') { state.aim.spin = -1; refreshPreview(); }
    else if (k === 'e') { state.aim.spin = 1; refreshPreview(); }
    else if (k === 'w' || k === 'arrowup') { state.aim.weight = clamp(state.aim.weight + 0.14, WEIGHT.min, WEIGHT.max); refreshPreview(); }
    else if (k === 's' || k === 'arrowdown') { state.aim.weight = clamp(state.aim.weight - 0.14, WEIGHT.min, WEIGHT.max); refreshPreview(); }
    else if (k === '1') callPreset('guard');
    else if (k === '2') callPreset('draw');
    else if (k === '3') callPreset('takeout');
    else if (k === ' ' || k === 'enter') deliver(0, state.aim.angle, state.aim.weight, state.aim.spin);
  } else if ((state.phase === 'endSummary' || state.phase === 'matchEnd') && (k === ' ' || k === 'enter')) {
    pressButton(state.phase === 'endSummary' ? 'next' : 'play');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.w * dpr; canvas.height = VIEW.h * dpr;
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${VIEW.w * scale}px`; canvas.style.height = `${VIEW.h * scale}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

// ---- screenshot staging: ?shot=cover|aim|takeout|score renders a real,
// frozen moment of the game (same code path, seeded) for the dossier. ----
function stageShot(name) {
  state.frozen = true; state.time = 2.35;
  const put = (team, x, y, ang = 0.4) => { const s = makeStone(team, x, y); s.handleAngle = ang; state.stones.push(s); return s; };
  if (name === 'cover') {
    state.phase = 'sliding'; state.end = 3; state.hammer = 0; state.turn = 0; state.thrown = [5, 5];
    state.endScores = [[2, 1, null, null], [0, 2, null, null]]; state.totals = [3, 2];
    put(0, 27.05, 0.28); put(0, 26.15, -0.95, 1.2); put(0, 24.65, 0.12, 2.1); put(0, 28.0, 0.95, 0.2);
    put(1, 26.65, -0.48, 1.7); put(1, 27.6, 0.78, 0.9); put(1, 25.85, 1.18, 2.6); put(1, 24.9, -0.82, 0.1); put(1, 28.15, -0.72, 1.4);
    const d = put(0, 19.4, -0.58, 2.4); d.moving = true; d.vx = 4.6; d.vy = 0.35; d.spin = -1;
    state.delivered = d; state.sweeping = true; state.sweepHeat = 0.62;
    for (let i = 0; i <= 26; i++) { const t = i / 26; state.trail.push({ x: 3 + t * 16.2, y: -0.05 - Math.sin(t * 2.4) * 0.62 }); }
    say('SWEEP! Bend it around the guard', 99);
  } else if (name === 'aim') {
    state.phase = 'aim'; state.end = 2; state.hammer = 1; state.turn = 0; state.thrown = [3, 3];
    state.endScores = [[2, null, null, null], [0, null, null, null]]; state.totals = [2, 0];
    put(1, 24.6, 0.1, 1.1); put(0, 26.8, 0.52, 0.3); put(1, 27.35, -0.42, 2.0);
    put(0, 25.8, -1.12, 1.5); put(1, 28.05, -1.0, 0.7); put(0, 24.15, 0.92, 2.8);
    state.aim = { angle: 0.04, weight: WEIGHT.draw, spin: -1 };
    refreshPreview(); say('Draw around the guard — dotted line is honest', 99);
  } else if (name === 'takeout') {
    state.phase = 'sliding'; state.end = 4; state.hammer = 1; state.turn = 0; state.thrown = [6, 5];
    state.endScores = [[2, 1, 0, null], [0, 2, 2, null]]; state.totals = [3, 4];
    put(0, 26.2, 1.05, 0.8); put(0, 24.7, -0.15, 1.9); put(1, 27.7, 0.85, 0.2); put(1, 25.9, -1.2, 2.4);
    const d = put(0, 26.62, -0.18, 1.3); d.moving = true; d.vx = 2.2; d.spin = 1;
    const victim = put(1, 27.28, 0.08, 2.9); victim.moving = true; victim.vx = 5.4; victim.vy = 0.9;
    state.delivered = d; state.sweeping = false;
    burst(26.95, -0.05, '#ffffff', 26, 1.1);
    for (const p of state.particles) p.life = 0.75;
    say('TAKE-OUT! Fox stone is leaving the house', 99);
  } else if (name === 'score') {
    state.phase = 'endSummary'; state.end = 3; state.hammer = 1; state.turn = 0; state.thrown = [6, 6];
    state.endScores = [[2, 1, 2, null], [0, 2, 0, null]]; state.totals = [5, 2];
    state.lastEnd = { end: 3, team: 0, count: 2 };
    put(0, 26.95, 0.18); put(0, 27.45, -0.55, 1.4); put(1, 26.3, -0.85, 2.2);
    put(0, 25.7, 0.9, 0.6); put(1, 28.1, 0.7, 1.0); put(1, 24.8, 0.05, 2.7);
    say('', 99);
  }
}
if (params.get('shot')) stageShot(params.get('shot'));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  update(dt);
  drawGame(ctx, state, getButtons());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
