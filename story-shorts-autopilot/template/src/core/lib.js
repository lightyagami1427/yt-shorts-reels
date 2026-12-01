// Cinematic 2D Thriller Core: Dark Blue, Charcoal & Muted Yellow palette, smooth animation math, zero blur.
export const W = 1080, H = 1920, FPS = 30;
export let ctx = null;
export function setCtx(c) { ctx = c; }

// Strict Horror-Thriller Palette: Dark Blue, Charcoal, Muted Yellow, Pale Skin, Crimson Balloon
export const P = {
  ink: '#070A10',
  navyDeep: '#070C16',
  navy: '#0D1626',
  navyMid: '#162338',
  navyLight: '#223450',
  charcoalDeep: '#12151C',
  charcoal: '#1B202A',
  charcoalMid: '#282F3D',
  charcoalLight: '#3B4456',
  wallDark: '#131B29',
  wallMid: '#1C273A',
  floorDark: '#0D1119',
  floorWood: '#1D2029',
  woodDark: '#231D1B',
  woodMid: '#362C27',
  woodLight: '#4C3E36',
  yellowMute: '#C8A84B',
  yellowDark: '#8C7028',
  yellowGlow: '#E6CC7A',
  yellowBulb: '#F0DC9B',
  skin: '#DDD3C8',
  skinShade: '#B2A8B0',
  hair: '#0C0F16',
  hairHi: '#232B3B',
  hoodie: '#151922',
  hoodieShade: '#0B0E14',
  hoodieHi: '#262D3D',
  pants: '#4A5264',
  pantsShade: '#313745',
  shoe: '#E6E9F0',
  shoeShade: '#B6BDCB',
  balloon: '#C92A37',
  balloonDark: '#871822',
  balloonHi: '#F06A75',
  mirrorGlass: '#1B2B3F',
  mirrorGlow: '#7AA4C4',
  fog: '#B8C7D6',
  white: '#F2F5FA',
};

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / ((b - a) || 1e-6));
export const eo = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const eio = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const expoOut = (t) => { t = clamp(t); return t >= 1 ? 1 : 1 - Math.pow(2, -9 * t); };
export const quintOut = (t) => 1 - Math.pow(1 - clamp(t), 5);
export const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function drift(t, ax = 6, ay = 4) {
  return [
    Math.sin(t * 0.9) * ax + Math.sin(t * 1.85 + 1.2) * (ax * 0.3),
    Math.cos(t * 0.75 + 0.4) * ay + Math.sin(t * 1.5) * (ay * 0.3),
  ];
}

export function shake(lt, dur = 0.32, amp = 18, seed = 1) {
  if (lt < 0 || lt > dur) return [0, 0, 0];
  const d = Math.pow(1 - lt / dur, 2.2);
  const f = Math.floor(lt * 30);
  return [
    (rnd(f * 3.1 + seed) * 2 - 1) * amp * d,
    (rnd(f * 5.7 + seed + 17) * 2 - 1) * amp * d,
    (rnd(f * 7.3 + seed + 31) * 2 - 1) * 0.014 * d,
  ];
}

// Crisp hand-drawn 2D polygon / path with clean dark ink outline
export function poly(pts, fill, stroke = P.ink, lw = 3.5, close = true) {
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

export function rr(x, y, w, h, r = 0) {
  ctx.beginPath();
  if (r <= 0) ctx.rect(x, y, w, h);
  else ctx.roundRect(x, y, w, h, r);
}

export function fillRR(x, y, w, h, r, fill, stroke = P.ink, lw = 3.5) {
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}

export function ell(x, y, rx, ry, fill, stroke = P.ink, lw = 3.5, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

export function line(pts, color = P.ink, lw = 3.5) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
}

export function fillAll(color = P.navyDeep) {
  ctx.fillStyle = color;
  ctx.fillRect(-120, -120, W + 240, H + 240);
}

// Crisp subtle 12fps monochrome cinema grain (zero blur)
let _grain = null;
export function drawGrain(t, alpha = 0.03) {
  if (!_grain) {
    const s = 256;
    const g = document.createElement('canvas'); g.width = s; g.height = s;
    const gc = g.getContext('2d'); const img = gc.createImageData(s, s);
    for (let i = 0; i < s * s; i++) {
      const v = rnd(i * 1.7 + 3) > 0.5 ? 255 : 0;
      const o = i * 4; img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v; img.data[o + 3] = 255;
    }
    gc.putImageData(img, 0, 0); _grain = g;
  }
  const f = Math.floor(t * 12);
  const ox = -Math.floor(rnd(f * 11.3) * 128), oy = -Math.floor(rnd(f * 23.7 + 9) * 128);
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(ox, oy);
  ctx.fillStyle = ctx.createPattern(_grain, 'repeat');
  ctx.fillRect(-ox, -oy, W + 256, H + 256);
  ctx.restore();
}

// Crisp cinematic vignette border (hard layered dark edges, zero blur)
export function drawCinemaFrame(darkness = 0.45) {
  const g = ctx.createRadialGradient(W / 2, H * 0.46, W * 0.28, W / 2, H * 0.5, H * 0.72);
  g.addColorStop(0, 'rgba(4, 7, 13, 0)');
  g.addColorStop(1, `rgba(4, 7, 13, ${darkness})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
