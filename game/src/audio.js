// Synthesised rink sounds: stone rumble, brush swish, granite clack, chimes.
// No audio files, so the game stays a handful of static files offline.
let ctx = null, master = null, slideGain = null, sweepGain = null, muted = false;

function noiseBuffer() {
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
  return buf;
}
export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
  const mkLoop = (freq, type) => {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    return g;
  };
  slideGain = mkLoop(420, 'lowpass');   // stone rumbling over pebbled ice
  sweepGain = mkLoop(2600, 'bandpass'); // brush on ice
}
export function setSlide(speed, sweeping) {
  if (!ctx) return;
  const t = ctx.currentTime;
  slideGain.gain.setTargetAtTime(Math.min(0.22, speed * 0.026), t, 0.08);
  sweepGain.gain.setTargetAtTime(sweeping ? 0.10 : 0, t, 0.05);
}
export function clack(power = 1) {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1900 + Math.random() * 500, t);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  g.gain.setValueAtTime(Math.min(0.5, 0.12 + power * 0.09), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.14);
}
export function chime(good = true) {
  if (!ctx) return;
  const notes = good ? [659, 880, 1318] : [440, 349];
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.11, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55);
  });
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}
export const isMuted = () => muted;
