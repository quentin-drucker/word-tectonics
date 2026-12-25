// Everything is synthesized: a lithophone (tuned stones), grinding rock, rumble and a little wind.
let ctx, out, grind, noise;
export const sound = { on: true };
function start() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = sound.on ? .8 : 0;
  const squash = ctx.createDynamicsCompressor(); out.connect(squash).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = (b + (Math.random() * 2 - 1) * .06) / 1.02; d[i] = b * 3.2; }
  grind = loop(240, 1.1); grind.gain.value = 0;
  const wind = loop(420, .5); wind.gain.value = .018;
  const sway = ctx.createOscillator(), depth = ctx.createGain(); sway.frequency.value = .09; depth.gain.value = .011; sway.connect(depth).connect(wind.gain); sway.start();
}
function loop(freq, q) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; s.connect(f).connect(g).connect(out); s.start(0, Math.random() * 2);
  return g;
}
export const wakeSound = () => { try { start(); } catch { /* no audio device: play silently */ } };
export function setSound(on) { sound.on = on; if (ctx) out.gain.setTargetAtTime(on ? .8 : 0, ctx.currentTime, .03); }
export const grinding = v => { if (ctx) grind.gain.setTargetAtTime(v * .85, ctx.currentTime, .035); };

function burst(freq, length, level, type = 'lowpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * .3, t + length);
  g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + length);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2, length);
}
// Struck stone rings on stretched overtones and dies quickly.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export function stone(step, level = .22, delay = 0) {
  if (!ctx) return;
  const f = 294 * 2 ** (SCALE[Math.min(step, SCALE.length - 1)] / 12), t = ctx.currentTime + delay;
  for (const [ratio, gain, ring] of [[1, 1, .75], [2.76, .38, .3], [5.4, .2, .12]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * ratio;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * gain, t + .003); g.gain.exponentialRampToValueAtTime(.0005, t + ring);
    o.connect(g).connect(out); o.start(t); o.stop(t + ring + .02);
  }
}
export function quake(layer) { if (!ctx) return; burst(150, 1.3, 1.5); burst(2600, .14, .5, 'highpass'); burst(700, .4, .6); stone(layer + 2, .26, .03); stone(layer + 4, .16, .13); }
export function thud() { if (!ctx) return; burst(190, .45, 1.1); burst(900, .12, .4); }
export const tick = g => stone(g, .05);
export function summit() { if (ctx) { burst(110, 2.2, .8); [0, 2, 3, 5, 7, 10].forEach((n, k) => stone(n, .16, .9 + k * .12)); } }
