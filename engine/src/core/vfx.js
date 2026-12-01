// Part 4 Neon Noir Motion Comic VFX:
// 12 VFX + Halftone close-up texture + 3-frame Impact Frames + subtle 12fps cinema grain
import { ctx, W, H, TAU, clamp, rnd, ell } from './lib.js';

const VFX = {
  rain(t, lt, pal) {
    ctx.save(); ctx.strokeStyle = pal.glow || 'rgba(180,220,255,0.42)'; ctx.globalAlpha = 0.42; ctx.lineWidth = 2.4;
    for (let i = 0; i < 75; i++) {
      const x = (rnd(i * 3.1) * W + t * 210) % W;
      const y = (rnd(i * 7.3) * H + t * 1550) % H;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 12, y + 54); ctx.stroke();
    }
    ctx.restore();
  },

  lightning(t, lt, pal) {
    if (Math.sin(t * 23) * Math.sin(t * 9.7) > 0.85) {
      ctx.save(); ctx.fillStyle = pal.glow || '#DCEEFF'; ctx.globalAlpha = 0.36; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  },

  dust(t, lt, pal) {
    ctx.save();
    for (let i = 0; i < 42; i++) {
      const x = (rnd(i * 5.1) * W + Math.sin(t * 0.9 + i) * 34 + W) % W;
      const y = (rnd(i * 9.7) * H - t * (18 + (i % 5) * 7) + H * 10) % H;
      ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
      ctx.fillStyle = i % 3 === 0 ? pal.accent : '#E4ECFA';
      ctx.fillRect(x, y, 4.5, 4.5);
    }
    ctx.restore();
  },

  flicker(t) {
    if (Math.sin(t * 37) * Math.sin(t * 13) > 0.72) {
      ctx.save(); ctx.fillStyle = 'rgba(4, 7, 13, 0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  },

  scanlines() {
    ctx.save(); ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < H; y += 8) ctx.fillRect(0, y, W, 3);
    ctx.restore();
  },

  vignette(t, lt, pal) {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.26, W / 2, H * 0.5, H * 0.72);
    g.addColorStop(0, 'rgba(4,6,14,0)');
    g.addColorStop(1, 'rgba(4,6,14,0.58)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Subtle top/bottom neon comic gutter accent lines
    ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = pal.accent; ctx.lineWidth = 3;
    ctx.strokeRect(24, 54, W - 48, H - 108);
    ctx.restore();
  },

  speedlines(t, lt, pal) {
    ctx.save(); ctx.strokeStyle = pal.accent; ctx.globalAlpha = 0.34; ctx.lineWidth = 3.5;
    const f = Math.floor(t * 15);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU + rnd(f + i) * 0.08;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * 390, H / 2 + Math.sin(a) * 480);
      ctx.lineTo(W / 2 + Math.cos(a) * 1120, H / 2 + Math.sin(a) * 1320);
      ctx.stroke();
    }
    ctx.restore();
  },

  impact_ring(t, lt, pal) {
    const p = clamp(lt / 0.42);
    if (p >= 1) return;
    ctx.save(); ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = pal.accent; ctx.lineWidth = 10 * (1 - p);
    ctx.beginPath(); ctx.arc(W / 2, H * 0.45, 55 + p * 460, 0, TAU); ctx.stroke();
    ctx.restore();
  },

  blood_tint(t) {
    ctx.save(); ctx.fillStyle = `rgba(255, 32, 62, ${0.15 + 0.07 * Math.sin(t * 6)})`;
    ctx.fillRect(0, 0, W, H); ctx.restore();
  },

  static_noise(t, lt, pal) {
    const f = Math.floor(t * 24);
    ctx.save();
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 5 === 0 ? pal.accent : 'rgba(220,235,255,0.22)';
      ctx.globalAlpha = 0.24;
      ctx.fillRect(rnd(f * 3 + i) * W, rnd(f * 7 + i * 2) * H, 26, 4);
    }
    ctx.restore();
  },

  light_beam(t, lt, pal) {
    ctx.save(); ctx.globalAlpha = 0.16;
    ctx.fillStyle = pal.accent;
    ctx.beginPath(); ctx.moveTo(W * 0.22, 0); ctx.lineTo(W * 0.78, 0); ctx.lineTo(W * 0.96, H); ctx.lineTo(W * 0.04, H);
    ctx.closePath(); ctx.fill(); ctx.restore();
  },

  embers(t, lt, pal) {
    ctx.save();
    for (let i = 0; i < 32; i++) {
      const x = (rnd(i * 4.3) * W + Math.sin(t * 2.1 + i) * 45 + W) % W;
      const y = (rnd(i * 8.1) * H - t * (120 + (i % 4) * 35) + H * 10) % H;
      ell(x, y, 4.5, 4.5, i % 2 === 0 ? pal.accent : '#FFD166', null, 0);
    }
    ctx.restore();
  },
};

// Motion-Comic Halftone Dot-Screen Overlay for dramatic CU / ECU close-ups
export function drawHalftone(pal) {
  ctx.save();
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.12;
  const step = 28;
  for (let y = 70; y < 440; y += step) {
    const r = Math.max(1.5, 6.5 * (1 - (y - 70) / 380));
    for (let x = 40; x < W - 40; x += step) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// 3-Frame Motion-Comic Impact Frame (high-contrast accent/white flash on twists!)
export function drawImpactFrame(pal, frameIdx) {
  ctx.save();
  if (frameIdx === 0) {
    ctx.fillStyle = pal.accent; ctx.globalAlpha = 0.72; ctx.fillRect(0, 0, W, H);
  } else if (frameIdx === 1) {
    ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.85; ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#05060C'; ctx.globalAlpha = 0.45; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// Subtle 12 fps monochrome grain so no frame is ever static
let _grain = null;
export function drawGrain(t, alpha = 0.026) {
  if (!_grain) {
    const s = 256, g = document.createElement('canvas'); g.width = s; g.height = s;
    const gc = g.getContext('2d'), img = gc.createImageData(s, s);
    for (let i = 0; i < s * s; i++) {
      const v = rnd(i * 1.7 + 3) > 0.5 ? 255 : 0, o = i * 4;
      img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v; img.data[o + 3] = 255;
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

export function drawVfxList(list, t, lt, pal) {
  if (!Array.isArray(list)) return;
  for (const id of list) {
    const fn = VFX[id];
    if (fn) fn(t, lt, pal);
  }
}
