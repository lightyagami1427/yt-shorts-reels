// Frozen Engine Core Math, Easings, and Crisp 2D Drawing Primitives
export const W = 1080, H = 1920, FPS = 30;
export let ctx = null;
export function setCtx(c) { ctx = c; }

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / ((b - a) || 1e-6));
export const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export const EASINGS = {
  linear: (t) => clamp(t),
  easeOut: (t) => 1 - Math.pow(1 - clamp(t), 3),
  easeInOut: (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  expoOut: (t) => { t = clamp(t); return t >= 1 ? 1 : 1 - Math.pow(2, -9 * t); },
  quintOut: (t) => 1 - Math.pow(1 - clamp(t), 5),
  backOut: (t) => { t = clamp(t); const s = 1.6; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); },
  spring: (t) => {
    t = clamp(t);
    if (t <= 0) return 0;
    return 1 - Math.exp(-7 * t) * Math.cos(14 * t);
  },
};

export function ease(name, t) {
  return (EASINGS[name] || EASINGS.easeInOut)(t);
}

export function drift(t, ax = 6, ay = 4) {
  return [
    Math.sin(t * 1.05) * ax + Math.sin(t * 2.1 + 1.2) * (ax * 0.35),
    Math.cos(t * 0.85 + 0.5) * ay + Math.sin(t * 1.7) * (ay * 0.35),
  ];
}

export function shake(lt, dur = 0.32, amp = 16, seed = 1) {
  if (lt < 0 || lt > dur) return [0, 0, 0];
  const d = Math.pow(1 - lt / dur, 2.0);
  const f = Math.floor(lt * 30);
  return [
    (rnd(f * 3.1 + seed) * 2 - 1) * amp * d,
    (rnd(f * 5.7 + seed + 17) * 2 - 1) * amp * d,
    (rnd(f * 7.3 + seed + 31) * 2 - 1) * 0.014 * d,
  ];
}

export const INK = '#070A10';

export function poly(pts, fill, stroke = INK, lw = 3.2, close = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (close) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw > 0) {
    ctx.strokeStyle = stroke; ctx.lineWidth = lw;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
}

export function rr(x, y, w, h, r = 0, c = ctx) {
  c.beginPath();
  if (r <= 0) c.rect(x, y, w, h);
  else c.roundRect(x, y, w, h, r);
}

export function fillRR(x, y, w, h, r, fill, stroke = INK, lw = 3.2) {
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}

export function ell(x, y, rx, ry, fill, stroke = INK, lw = 3.2, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function line(pts, color = INK, lw = 3.2, dash = null) {
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

export function fillAll(color = '#070C16') {
  ctx.fillStyle = color;
  ctx.fillRect(-160, -160, W + 320, H + 320);
}
