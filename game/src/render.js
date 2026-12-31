// Rendering: an aurora-night rink seen from above. Everything is drawn with
// canvas paths (no images), so the sheet, house, stones and brush trail in
// the screenshots are the game's own live art.
import { VIEW, SHEET, TEAMS, WEIGHT, clamp } from './config.js';
import { scoreHouse, distToButton } from './physics.js';

export const SHEET_PX = { x: 54, y: 158, w: 1172, h: 408 };
export const mapX = (x) => SHEET_PX.x + (x / SHEET.x1) * SHEET_PX.w;
export const mapY = (y) => SHEET_PX.y + SHEET_PX.h / 2 + y * (SHEET_PX.h / (SHEET.halfWidth * 2));
export const unmapX = (px) => ((px - SHEET_PX.x) / SHEET_PX.w) * SHEET.x1;
export const unmapY = (py) => (py - SHEET_PX.y - SHEET_PX.h / 2) / (SHEET_PX.h / (SHEET.halfWidth * 2));
const FONT = '"Avenir Next","Segoe UI",system-ui,sans-serif';
const RING_COLORS = ['#1d7fb8', '#f4fbff', '#e2483d', '#f4fbff'];

let iceCache = null;
function iceTexture() {
  if (iceCache) return iceCache;
  const c = document.createElement('canvas'); c.width = SHEET_PX.w; c.height = SHEET_PX.h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#dceef7'); grad.addColorStop(0.5, '#eef7fb'); grad.addColorStop(1, '#d7e9f4');
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  // Pebbled ice: thousands of tiny frozen droplets catching the light.
  let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,205,0.28)';
    g.beginPath(); g.arc(rnd() * c.width, rnd() * c.height, 0.7 + rnd() * 1.5, 0, 7); g.fill();
  }
  for (let i = 0; i < 46; i++) { // faint skate scratches along the sheet
    g.strokeStyle = 'rgba(255,255,255,0.20)'; g.lineWidth = 1;
    const y = rnd() * c.height, x = rnd() * c.width * 0.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90 + rnd() * 240, y + (rnd() - 0.5) * 14); g.stroke();
  }
  iceCache = c; return c;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function text(g, str, x, y, size, color, align = 'left', weight = 700) {
  g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle'; g.fillText(str, x, y);
}

function drawBackground(g, t) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a1730'); grad.addColorStop(0.55, '#10264a'); grad.addColorStop(1, '#0a1a33');
  g.fillStyle = grad; g.fillRect(0, 0, VIEW.w, VIEW.h);
  // Aurora ribbons drifting over the rink roof line.
  for (let band = 0; band < 3; band++) {
    g.beginPath();
    for (let x = 0; x <= VIEW.w; x += 16) {
      const y = 26 + band * 22 + Math.sin(x / 210 + t * 0.25 + band * 1.7) * 16 + Math.sin(x / 67 + band) * 5;
      x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.strokeStyle = ['rgba(64,255,190,0.20)', 'rgba(80,200,255,0.15)', 'rgba(180,120,255,0.12)'][band];
    g.lineWidth = 17 - band * 4; g.lineCap = 'round'; g.stroke();
  }
  let s = 777; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 90; i++) { const y = rnd() * 140; g.globalAlpha = 0.25 + rnd() * 0.6; g.fillRect(rnd() * VIEW.w, y, 1.6, 1.6); }
  g.globalAlpha = 1;
  // Pine silhouettes along the bottom boards.
  g.fillStyle = '#071224';
  for (let x = -10; x < VIEW.w; x += 34) {
    const h = 34 + ((x * 37) % 23);
    g.beginPath(); g.moveTo(x, VIEW.h); g.lineTo(x + 13, VIEW.h - h); g.lineTo(x + 26, VIEW.h); g.closePath(); g.fill();
  }
}

function drawSheet(g) {
  const { x, y, w, h } = SHEET_PX;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 26; g.shadowOffsetY = 10;
  roundRect(g, x - 14, y - 14, w + 28, h + 28, 20); g.fillStyle = '#5d4028'; g.fill(); // wooden boards
  g.restore();
  roundRect(g, x - 14, y - 14, w + 28, h + 28, 20); g.strokeStyle = '#8a6238'; g.lineWidth = 3; g.stroke();
  g.save(); roundRect(g, x, y, w, h, 10); g.clip();
  g.drawImage(iceTexture(), x, y);
  // House rings (ellipses: the sheet's length is compressed for the screen).
  const hx = mapX(SHEET.house.x), hy = mapY(0);
  const scaleX = w / SHEET.x1, scaleY = h / (SHEET.halfWidth * 2);
  SHEET.rings.forEach((r, i) => {
    g.beginPath(); g.ellipse(hx, hy, r * scaleX, r * scaleY, 0, 0, 7);
    g.fillStyle = RING_COLORS[i]; g.globalAlpha = i === 1 || i === 3 ? 0.92 : 0.85; g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(20,60,90,0.35)'; g.lineWidth = 1.5; g.stroke();
  });
  g.beginPath(); g.arc(hx, hy, 5, 0, 7); g.fillStyle = '#123a56'; g.fill(); // button
  const line = (wx, color, width = 3, dash = []) => {
    g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash);
    g.beginPath(); g.moveTo(mapX(wx), y + 4); g.lineTo(mapX(wx), y + h - 4); g.stroke(); g.setLineDash([]);
  };
  line(SHEET.nearHogX, 'rgba(226,72,61,0.75)');
  line(SHEET.farHogX, 'rgba(226,72,61,0.95)', 5);
  line(SHEET.teeX, 'rgba(18,58,86,0.45)', 2);
  line(SHEET.backX, 'rgba(18,58,86,0.45)', 2);
  g.strokeStyle = 'rgba(18,58,86,0.30)'; g.lineWidth = 2; // centre line
  g.beginPath(); g.moveTo(x + 6, hy); g.lineTo(x + w - 6, hy); g.stroke();
  // Hack: the foothold the thrower pushes from.
  g.fillStyle = '#31465e'; roundRect(g, mapX(SHEET.hackX) - 16, hy - 22, 10, 44, 4); g.fill();
  text(g, 'HOG LINE', mapX(SHEET.farHogX), y + 16, 11, 'rgba(160,40,32,0.85)', 'center', 800);
  text(g, 'HOUSE', hx, y + h - 16, 11, 'rgba(18,58,86,0.7)', 'center', 800);
  g.restore();
}

function drawTrail(g, trail) {
  if (trail.length < 2) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    trail.forEach((p, i) => i === 0 ? g.moveTo(mapX(p.x), mapY(p.y)) : g.lineTo(mapX(p.x), mapY(p.y)));
  };
  path(); g.strokeStyle = 'rgba(70,150,205,0.35)'; g.lineWidth = 19; g.stroke();
  path(); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 12; g.stroke();
  path(); g.strokeStyle = 'rgba(190,230,250,0.55)'; g.lineWidth = 5; g.stroke();
  g.restore();
}

function drawStone(g, s, isShot, t) {
  const x = mapX(s.x), y = mapY(s.y), team = TEAMS[s.team];
  g.save();
  g.beginPath(); g.ellipse(x + 3, y + 6, 15, 7, 0, 0, 7); g.fillStyle = 'rgba(10,40,60,0.28)'; g.fill();
  if (isShot) { g.beginPath(); g.arc(x, y, 20 + Math.sin(t * 5) * 2, 0, 7); g.strokeStyle = 'rgba(255,209,102,0.85)'; g.lineWidth = 3; g.stroke(); }
  const body = g.createRadialGradient(x - 5, y - 6, 3, x, y, 16);
  body.addColorStop(0, '#9fb2bd'); body.addColorStop(0.55, '#5d707c'); body.addColorStop(1, '#33424c');
  g.beginPath(); g.arc(x, y, 15, 0, 7); g.fillStyle = body; g.fill();
  g.strokeStyle = 'rgba(10,25,35,0.6)'; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(x, y, 10.5, 0, 7); g.fillStyle = '#7e939f'; g.fill();
  // Coloured handle, rotated by the stone's spin so rotation reads on screen.
  const ang = (s.handleAngle ?? 0);
  g.save(); g.translate(x, y); g.rotate(ang);
  roundRect(g, -9, -3.4, 18, 6.8, 3.4); g.fillStyle = team.color; g.fill();
  g.strokeStyle = team.dark; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.arc(0, 0, 3.2, 0, 7); g.fillStyle = team.dark; g.fill();
  g.restore();
  g.beginPath(); g.ellipse(x - 6, y - 8, 5, 3, -0.6, 0, 7); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
  g.restore();
}

// A tiny club curler: round parka body, bobble hat, broom in both hands.
function drawCurler(g, x, y, team, pose, t) {
  const bob = Math.sin(t * 9) * (pose === 'sweep' ? 2.4 : 0.8);
  g.save(); g.translate(x, y + bob);
  g.beginPath(); g.ellipse(0, 20, 15, 5, 0, 0, 7); g.fillStyle = 'rgba(10,40,60,0.25)'; g.fill();
  g.fillStyle = '#243447'; roundRect(g, -10, 8, 8, 13, 3); g.fill(); roundRect(g, 3, 8, 8, 13, 3); g.fill(); // legs
  const parka = g.createLinearGradient(0, -16, 0, 14);
  parka.addColorStop(0, team.light); parka.addColorStop(1, team.color);
  g.beginPath(); g.ellipse(0, 0, 14, 16, 0, 0, 7); g.fillStyle = parka; g.fill();
  g.strokeStyle = team.dark; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(0, -19, 9.5, 0, 7); g.fillStyle = '#ffd9b8'; g.fill(); // face
  g.beginPath(); g.arc(0, -23, 9.5, Math.PI, 0); g.fillStyle = team.dark; g.fill(); // hat
  g.beginPath(); g.arc(0, -33, 3.4, 0, 7); g.fillStyle = '#fff'; g.fill(); // bobble
  g.fillStyle = '#243447';
  g.beginPath(); g.arc(3.4, -19, 1.3, 0, 7); g.fill();
  g.strokeStyle = '#243447'; g.lineWidth = 1.4;
  g.beginPath(); g.arc(3, -15.5, 3, 0.2, 1.6); g.stroke(); // smile
  // Broom: shaft to the ice ahead, brush head scrubbing when sweeping.
  const sweepSwing = pose === 'sweep' ? Math.sin(t * 22) * 7 : 0;
  g.strokeStyle = '#8a6238'; g.lineWidth = 3.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(6, -4); g.lineTo(26 + sweepSwing, 16); g.stroke();
  g.save(); g.translate(28 + sweepSwing, 18); g.rotate(0.5);
  roundRect(g, -9, -3, 18, 6, 3); g.fillStyle = team.dark; g.fill(); g.restore();
  g.restore();
}

function drawPreview(g, state) {
  if (!state.preview?.length) return;
  g.save();
  state.preview.forEach((p, i) => {
    g.beginPath(); g.arc(mapX(p.x), mapY(p.y), 3.2, 0, 7);
    g.fillStyle = `rgba(255,180,60,${0.25 + 0.65 * (i / state.preview.length)})`; g.fill();
  });
  const end = state.preview[state.preview.length - 1];
  g.beginPath(); g.arc(mapX(end.x), mapY(end.y), 15, 0, 7);
  g.strokeStyle = 'rgba(255,160,40,0.9)'; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.stroke();
  g.restore();
}

function drawScoreboard(g, state) {
  const x = 470, y = 34, cellW = 52, rowH = 34;
  const cols = state.endsTotal + 1;
  roundRect(g, x - 118, y - 8, 118 + cols * cellW + 14, rowH * 2 + 34, 14);
  g.fillStyle = 'rgba(8,22,42,0.82)'; g.fill(); g.strokeStyle = 'rgba(140,220,255,0.35)'; g.lineWidth = 1.5; g.stroke();
  text(g, 'END', x - 104, y + 8, 11, '#9fd8ef', 'left', 800);
  for (let e = 0; e < state.endsTotal; e++) text(g, String(e + 1), x + e * cellW + cellW / 2, y + 8, 13, e + 1 === state.end ? '#ffd166' : '#9fd8ef', 'center', 800);
  text(g, 'TOTAL', x + state.endsTotal * cellW + cellW / 2, y + 8, 11, '#ffd166', 'center', 800);
  TEAMS.forEach((team, ti) => {
    const ry = y + 26 + ti * rowH;
    g.beginPath(); g.arc(x - 100, ry + 8, 8, 0, 7); g.fillStyle = team.color; g.fill();
    text(g, team.short, x - 86, ry + 8, 14, '#fff', 'left', 800);
    if (state.hammer === ti) { // hammer badge: last stone of the end
      roundRect(g, x - 52, ry - 1, 40, 18, 9); g.fillStyle = '#ffd166'; g.fill();
      text(g, 'HAMMER', x - 32, ry + 8, 8.5, '#5a3d00', 'center', 900);
    }
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[ti][e];
      text(g, v == null ? '·' : String(v), x + e * cellW + cellW / 2, ry + 8, 16, v ? '#fff' : '#5f7d99', 'center', 800);
    }
    text(g, String(state.totals[ti]), x + state.endsTotal * cellW + cellW / 2, ry + 8, 20, '#ffd166', 'center', 900);
  });
}

function drawHud(g, state) {
  text(g, 'AURORA HOUSE', 56, 44, 30, '#ffffff', 'left', 900);
  text(g, 'a tiny curling club under the northern lights', 57, 72, 13, '#9fd8ef', 'left', 600);
  const turnTeam = TEAMS[state.turn];
  const banner = state.phase === 'title' ? 'First to the button wins the night'
    : `END ${state.end}/${state.endsTotal} · ${state.turn === 0 ? 'Your stone' : 'Foxes to play'}`;
  roundRect(g, 56, 92, 300, 34, 17); g.fillStyle = 'rgba(8,22,42,0.82)'; g.fill();
  g.beginPath(); g.arc(78, 109, 9, 0, 7); g.fillStyle = turnTeam.color; g.fill();
  text(g, banner, 96, 110, 14.5, '#fff', 'left', 800);
  drawScoreboard(g, state);
  // Stones remaining this end, as little granite pips.
  TEAMS.forEach((team, ti) => {
    const left = state.stonesPerEnd - state.thrown[ti];
    const baseX = 1010, baseY = 52 + ti * 40;
    text(g, team.name, baseX, baseY, 13, '#cfe9f7', 'left', 700);
    for (let i = 0; i < state.stonesPerEnd; i++) {
      g.beginPath(); g.arc(baseX + 118 + i * 17, baseY, 6.5, 0, 7);
      g.fillStyle = i < left ? team.color : 'rgba(255,255,255,0.14)'; g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.stroke();
    }
  });
  const live = scoreHouse(state.stones);
  const shotLine = live.team === -1 ? 'House is empty — draw one in'
    : `Counting: ${TEAMS[live.team].name} × ${live.count}`;
  text(g, shotLine, 1010, 140, 14, live.team === 0 ? '#8ff3e8' : live.team === 1 ? '#ffb3a3' : '#9fd8ef', 'left', 800);
  if (state.message && state.phase !== 'title') {
    g.font = `900 24px ${FONT}`;
    const w = g.measureText(state.message).width + 44;
    roundRect(g, (VIEW.w - w) / 2, 176, w, 42, 21);
    g.fillStyle = 'rgba(8,22,42,0.88)'; g.fill();
    g.strokeStyle = 'rgba(255,209,102,0.65)'; g.lineWidth = 1.5; g.stroke();
    text(g, state.message, VIEW.w / 2, 198, 24, '#ffd166', 'center', 900);
  }
}

function drawControls(g, state, buttons) {
  const y = 642;
  if (state.phase === 'aim' && state.turn === 0) {
    // Weight meter with the three classic calls marked as zones.
    const mx = 430, mw = 380;
    text(g, 'WEIGHT', mx, y - 26, 11, '#9fd8ef', 'left', 800);
    roundRect(g, mx, y - 9, mw, 18, 9); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill();
    const zones = [[WEIGHT.guard, 'GUARD', '#7fd4ff'], [WEIGHT.draw, 'DRAW', '#8ff3e8'], [WEIGHT.takeout, 'TAKE-OUT', '#ffb3a3']];
    for (const [w, label, color] of zones) {
      const zx = mx + ((w - WEIGHT.min) / (WEIGHT.max - WEIGHT.min)) * mw;
      g.fillStyle = color; g.fillRect(zx - 1.5, y - 13, 3, 26);
      text(g, label, zx, label === 'GUARD' ? y - 26 : y + 24, 10.5, color, 'center', 800);
    }
    const px = mx + ((state.aim.weight - WEIGHT.min) / (WEIGHT.max - WEIGHT.min)) * mw;
    g.beginPath(); g.moveTo(px, y - 20); g.lineTo(px - 8, y - 32); g.lineTo(px + 8, y - 32); g.closePath();
    g.fillStyle = '#ffd166'; g.fill();
    roundRect(g, mx, y - 9, px - mx, 18, 9); g.fillStyle = 'rgba(255,209,102,0.75)'; g.fill();
    const spinLabel = state.aim.spin < 0 ? '◀ in-turn (curls left)' : state.aim.spin > 0 ? 'out-turn (curls right) ▶' : 'no turn';
    text(g, `SPIN  ${spinLabel}`, mx + mw + 26, y - 6, 14, '#fff', 'left', 800);
    text(g, 'Mouse aims · wheel / W S weight · Q E spin · click throws', mx + mw + 26, y + 18, 12, '#9fd8ef', 'left', 600);
  } else if (state.phase === 'sliding') {
    const mine = state.delivered?.team === 0;
    text(g, mine ? 'HOLD mouse / SPACE to sweep — sweeping straightens and stretches the stone. ← → steer it.'
      : `Foxes called: ${state.aiCall || 'a quiet draw'}`, VIEW.w / 2, y + 4, 16, '#eaf6ff', 'center', 700);
    if (mine) { // brush heat: sweep in bursts, not forever
      const mx = 490, mw = 300;
      roundRect(g, mx, y + 22, mw, 12, 6); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill();
      roundRect(g, mx, y + 22, mw * clamp(state.sweepHeat, 0, 1), 12, 6);
      g.fillStyle = state.sweeping ? '#ffd166' : '#7fd4ff'; g.fill();
      text(g, state.sweeping ? 'SWEEPING!' : 'brush ready', VIEW.w / 2, y + 52, 12, '#9fd8ef', 'center', 800);
    }
  } else if (state.phase !== 'title') {
    text(g, 'H help · P pause · R restart match · M sound', VIEW.w / 2, y + 16, 13, '#9fd8ef', 'center', 600);
  }
  for (const b of buttons) {
    roundRect(g, b.x, b.y, b.w, b.h, 12);
    g.fillStyle = b.primary ? '#ffd166' : b.active ? 'rgba(127,212,255,0.85)' : 'rgba(16,42,72,0.92)';
    g.fill(); g.strokeStyle = 'rgba(160,225,255,0.5)'; g.lineWidth = 1.5; g.stroke();
    text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.size || 15, b.primary ? '#4a3200' : b.active ? '#08263f' : '#eaf6ff', 'center', 800);
  }
}

function panel(g, w, h) {
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  g.fillStyle = 'rgba(4,12,26,0.55)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  roundRect(g, x, y, w, h, 22); g.fillStyle = 'rgba(10,28,52,0.96)'; g.fill();
  g.strokeStyle = 'rgba(140,220,255,0.45)'; g.lineWidth = 2; g.stroke();
  return { x, y };
}

function drawOverlays(g, state) {
  if (state.phase === 'title') {
    const { y } = panel(g, 640, 430);
    text(g, 'AURORA HOUSE', VIEW.w / 2, y + 62, 46, '#fff', 'center', 900);
    text(g, 'Curling under the northern lights', VIEW.w / 2, y + 102, 17, '#9fd8ef', 'center', 600);
    const lines = [
      'You skip the Teal Otters against the Coral Foxes.',
      `${state.endsTotal} ends · ${state.stonesPerEnd} stones each · hammer throws last.`,
      'Draw to the button, hide behind guards, or smash theirs out —',
      'then sweep like your supper depends on it.',
    ];
    lines.forEach((l, i) => text(g, l, VIEW.w / 2, y + 148 + i * 26, 15.5, '#eaf6ff', 'center', 600));
    text(g, 'Mouse aims · wheel sets weight · Q/E spin · click throws · hold to sweep', VIEW.w / 2, y + 272, 13.5, '#ffd166', 'center', 700);
    text(g, 'Pick your Foxes, then take the ice:', VIEW.w / 2, y + 306, 13, '#9fd8ef', 'center', 700);
  } else if (state.phase === 'endSummary' && state.lastEnd) {
    const { y } = panel(g, 520, 300);
    const r = state.lastEnd;
    text(g, `END ${r.end} COMPLETE`, VIEW.w / 2, y + 54, 30, '#fff', 'center', 900);
    text(g, r.team === -1 ? 'Blank end — hammer stays put.'
      : `${TEAMS[r.team].name} score ${r.count}`, VIEW.w / 2, y + 102, 22,
      r.team === 0 ? '#8ff3e8' : r.team === 1 ? '#ffb3a3' : '#eaf6ff', 'center', 800);
    text(g, `Otters ${state.totals[0]}  —  ${state.totals[1]} Foxes`, VIEW.w / 2, y + 146, 20, '#ffd166', 'center', 800);
    text(g, r.team === -1 ? 'Same hammer next end.' : `${TEAMS[1 - r.team].name} take the hammer.`,
      VIEW.w / 2, y + 184, 14.5, '#9fd8ef', 'center', 600);
  } else if (state.phase === 'matchEnd') {
    const { y } = panel(g, 560, 330);
    const won = state.winner === 0;
    text(g, won ? '🏆 THE BUTTON IS YOURS' : 'THE FOXES TAKE THE NIGHT', VIEW.w / 2, y + 66, 32, '#ffd166', 'center', 900);
    text(g, `Teal Otters ${state.totals[0]}  —  ${state.totals[1]} Coral Foxes`, VIEW.w / 2, y + 122, 22, '#fff', 'center', 800);
    text(g, won ? 'Aurora, applause, and hot chocolate on the house.' : 'Shake hands, sweep up, run it back.',
      VIEW.w / 2, y + 166, 15, '#9fd8ef', 'center', 600);
  }
  if (state.help) {
    const { x, y } = panel(g, 660, 440);
    text(g, 'HOW TO PLAY', VIEW.w / 2, y + 46, 28, '#fff', 'center', 900);
    const rows = [
      ['Aim', 'Move the mouse. The dotted line is the stone\'s honest path.'],
      ['Weight', 'Mouse wheel or W/S. Guard stops short, Draw reaches the button,'],
      ['', 'Take-out weight smashes a stone out of the house.'],
      ['Spin', 'Q / E. Rotation makes the stone curl late, as it slows.'],
      ['Throw', 'Click or SPACE. Keys 1/2/3 call Guard / Draw / Take-out.'],
      ['Sweep', 'Hold mouse or SPACE while it slides: less friction, less curl,'],
      ['', 'so the stone runs straighter and farther. ←/→ steer.'],
      ['Scoring', 'Only the team closest to the button scores, one per stone'],
      ['', 'closer than the other team\'s best. Hammer throws last.'],
      ['Keys', 'H help · P pause · R restart · M mute'],
    ];
    rows.forEach(([k, v], i) => {
      text(g, k, x + 56, y + 96 + i * 32, 15, '#ffd166', 'left', 800);
      text(g, v, x + 150, y + 96 + i * 32, 15, '#eaf6ff', 'left', 600);
    });
  }
  if (state.paused) {
    panel(g, 380, 190);
    text(g, 'PAUSED', VIEW.w / 2, VIEW.h / 2 - 24, 34, '#fff', 'center', 900);
    text(g, 'Press P to keep curling', VIEW.w / 2, VIEW.h / 2 + 22, 15, '#9fd8ef', 'center', 600);
  }
}

export function drawGame(g, state, buttons) {
  const t = state.time;
  drawBackground(g, t);
  drawSheet(g);
  drawTrail(g, state.trail);
  if (state.phase === 'aim' && state.turn === 0) {
    // Aim line from the hack through the chosen line.
    g.save(); g.strokeStyle = 'rgba(255,209,102,0.55)'; g.lineWidth = 2; g.setLineDash([7, 7]);
    g.beginPath(); g.moveTo(mapX(SHEET.hackX), mapY(0));
    g.lineTo(mapX(SHEET.hackX + Math.cos(state.aim.angle) * 27), mapY(Math.sin(state.aim.angle) * 27));
    g.stroke(); g.restore();
    drawPreview(g, state);
    drawStone(g, { team: 0, x: SHEET.hackX, y: 0, handleAngle: state.aim.spin * 0.7 }, true, t);
    drawCurler(g, mapX(SHEET.hackX) - 34, mapY(0) + 6, TEAMS[0], 'ready', t);
  }
  if (state.phase === 'aiAim') {
    drawStone(g, { team: 1, x: SHEET.hackX, y: 0, handleAngle: 0.4 }, true, t);
    drawCurler(g, mapX(SHEET.hackX) - 34, mapY(0) + 6, TEAMS[1], 'ready', t);
    text(g, `Foxes call: ${state.aiCall}`, mapX(9), mapY(-1.9), 17, '#ffb3a3', 'center', 800);
  }
  const sorted = [...state.stones].filter((s) => !s.out).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(g, s, s === state.delivered && state.phase === 'sliding', t);
  // The sweeper runs beside the delivered stone, brush on the ice.
  if (state.phase === 'sliding' && state.delivered && !state.delivered.out) {
    const d = state.delivered;
    const side = d.y > 1.2 ? -1 : 1;
    drawCurler(g, mapX(d.x) - 8, mapY(d.y + side * 0.74), TEAMS[d.team], state.sweeping ? 'sweep' : 'run', t);
    if (state.sweeping) {
      g.save(); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.5; g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const px = mapX(d.x) + 26 + Math.sin(t * 22 + i) * 8, py = mapY(d.y) + 14 + i * 3;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + 14, py + 4); g.stroke();
      }
      g.restore();
    }
  }
  for (const p of state.particles) {
    g.globalAlpha = clamp(p.life, 0, 1);
    g.beginPath(); g.arc(mapX(p.x), mapY(p.y), p.r, 0, 7); g.fillStyle = p.color; g.fill();
  }
  g.globalAlpha = 1;
  // Ring the shot stone so the counting picture reads at a glance.
  const live = scoreHouse(state.stones);
  if (live.shotStone && state.phase !== 'title') {
    g.beginPath(); g.arc(mapX(live.shotStone.x), mapY(live.shotStone.y), 21, 0, 7);
    g.strokeStyle = TEAMS[live.team].light; g.lineWidth = 2.5; g.setLineDash([4, 5]); g.stroke(); g.setLineDash([]);
  }
  drawHud(g, state);
  drawOverlays(g, state);
  drawControls(g, state, buttons);
  if (state.muted) text(g, 'muted (M)', VIEW.w - 56, 612, 12, '#9fd8ef', 'right', 700);
}
export { distToButton };
