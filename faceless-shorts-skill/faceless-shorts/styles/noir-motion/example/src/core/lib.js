// Noir Motion core: razor-sharp zero-blur palette, After Effects motion math,
// spring physics, deterministic camera drift/shake, and crisp vector primitives.
export const W = 1080, H = 1920, FPS = 60;
export let ctx = null;
export function setCtx(c) { ctx = c; }

// Obsidian Editorial Palette — high-contrast, razor-sharp, zero muddy gradients
export const C = {
  bg: '#08090C',
  bgDeep: '#050608',
  surface: '#11141B',
  surface2: '#191E29',
  surface3: '#222838',
  border: '#2A3142',
  borderHi: '#3E4861',
  grid: '#141923',
  white: '#F7F8FA',
  silver: '#9AA3B5',
  muted: '#5D667A',
  gold: '#F5B731',
  goldDim: '#7A5B14',
  goldBright: '#FFD369',
  crimson: '#FF334B',
  crimsonDim: '#5E1320',
  emerald: '#00E599',
  emeraldDim: '#0A4D38',
  cyan: '#38BDF8',
  cyanDim: '#0F3D57',
  paper: '#F1EDE4',
  paperShade: '#DFD8C8',
  paperInk: '#14161A',
  ink: '#08090C',
};

// ---------- After Effects Motion Math ----------
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / ((b - a) || 1e-6));
export const remap = (v, a, b, c, d) => lerp(c, d, seg(v, a, b));

// Snappy editorial speed-graph curves
export const eo = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const eio = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const expoOut = (t) => { t = clamp(t); return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
export const expoInOut = (t) => {
  t = clamp(t);
  if (t === 0 || t === 1) return t;
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
};
export const quintOut = (t) => 1 - Math.pow(1 - clamp(t), 5);
export const backOut = (t, s = 1.65) => { t = clamp(t); const c3 = s + 1; return 1 + c3 * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); };
export const eob = backOut;

// Damped spring physics solver (t in seconds since trigger, returns 0 -> ~1 with organic overshoot)
export function spring(t, stiffness = 260, damping = 18) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness);
  const zeta = damping / (2 * w0);
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

// Stagger helper for multi-element editorial cascades
export const stagger = (lt, idx, delay = 0.06, dur = 0.42) => expoOut(seg(lt, idx * delay, idx * delay + dur));
export const staggerSpring = (lt, idx, delay = 0.06, k = 260, d = 19) => spring(lt - idx * delay, k, d);

// Deterministic pseudo-random & organic camera motion
export const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export function drift(t, ampX = 8, ampY = 6) {
  return [
    Math.sin(t * 1.15) * ampX + Math.sin(t * 2.3 + 1.4) * (ampX * 0.35),
    Math.cos(t * 0.92 + 0.7) * ampY + Math.sin(t * 1.9) * (ampY * 0.35),
  ];
}
export function shake(lt, dur = 0.28, amp = 18, seed = 1) {
  if (lt < 0 || lt > dur) return [0, 0, 0];
  const decay = Math.pow(1 - lt / dur, 2.2);
  const f = Math.floor(lt * 60);
  return [
    (rnd(f * 3.1 + seed) * 2 - 1) * amp * decay,
    (rnd(f * 5.7 + seed + 19) * 2 - 1) * amp * decay,
    (rnd(f * 7.3 + seed + 41) * 2 - 1) * 0.018 * decay,
  ];
}

// ---------- Crisp Vector Primitives (ZERO BLUR) ----------
export function rr(x, y, w, h, r = 0, c = ctx) {
  c.beginPath();
  if (r <= 0) c.rect(x, y, w, h);
  else c.roundRect(x, y, w, h, r);
}

export function fillRR(x, y, w, h, r, fill, stroke = null, lw = 2) {
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function circle(x, y, r, fill, stroke = null, lw = 2) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function line(pts, color, w = 3, dash = null) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

export function fillAll(color = C.bg) {
  ctx.fillStyle = color;
  ctx.fillRect(-100, -100, W + 200, H + 200);
}

// Masked slide-up text reveal (classic After Effects track-matte reveal, razor sharp)
export function revealText(text, x, y, prog, {
  font = '900 72px Inter',
  color = C.white,
  align = 'left',
  baseline = 'alphabetic',
  slide = 64,
  padTop = 80,
  padBot = 24,
  letterSpacing = '-1px',
} = {}) {
  const p = expoOut(prog);
  if (p <= 0.001) return;
  ctx.save();
  ctx.font = font;
  ctx.letterSpacing = letterSpacing;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  const clipTop = baseline === 'middle' ? y - padTop * 0.65 : y - padTop;
  const clipH = padTop + padBot;
  ctx.beginPath();
  ctx.rect(-200, clipTop, W + 400, clipH);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.globalAlpha = clamp(p * 1.6);
  ctx.fillText(text, x, y + (1 - p) * slide);
  ctx.letterSpacing = '0px';
  ctx.restore();
}

// Pre-baked crisp monochrome film grain tile (zero blur, 12fps tactile cinema texture)
let _grainCanvas = null;
function getGrainTile() {
  if (_grainCanvas) return _grainCanvas;
  const s = 256;
  const g = document.createElement('canvas');
  g.width = s; g.height = s;
  const gc = g.getContext('2d');
  const img = gc.createImageData(s, s);
  const d = img.data;
  for (let i = 0; i < s * s; i++) {
    const v = rnd(i * 1.37 + 7) > 0.5 ? 255 : 0;
    const o = i * 4;
    d[o] = v; d[o + 1] = v; d[o + 2] = v; d[o + 3] = 255;
  }
  gc.putImageData(img, 0, 0);
  _grainCanvas = g;
  return g;
}

export function drawFilmGrain(t, alpha = 0.032) {
  const tile = getGrainTile();
  const f = Math.floor(t * 12); // cinema 12fps grain cadence
  const ox = -Math.floor(rnd(f * 13.7) * 128);
  const oy = -Math.floor(rnd(f * 29.3 + 5) * 128);
  ctx.save();
  ctx.globalAlpha = alpha;
  const pat = ctx.createPattern(tile, 'repeat');
  ctx.translate(ox, oy);
  ctx.fillStyle = pat;
  ctx.fillRect(-ox, -oy, W + 256, H + 256);
  ctx.restore();
}
