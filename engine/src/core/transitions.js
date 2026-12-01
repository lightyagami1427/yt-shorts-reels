// Frozen Engine: 10 Zero-Blur Transitions
import { W, H, TAU, clamp, lerp, ease, rnd } from './lib.js';

export function applyTransition(outCtx, cvA, cvB, rawP, type = 'cut', accent = '#E6C86E') {
  const p = clamp(rawP);
  const e = ease('easeInOut', p);

  if (type === 'cut') { outCtx.drawImage(p < 0.5 ? cvA : cvB, 0, 0); return; }

  if (type === 'fade') {
    outCtx.drawImage(cvA, 0, 0);
    outCtx.save(); outCtx.globalAlpha = e; outCtx.drawImage(cvB, 0, 0); outCtx.restore();
    return;
  }

  if (type === 'wipe-right' || type === 'wipe-left') {
    outCtx.drawImage(cvA, 0, 0);
    const x = type === 'wipe-right' ? Math.round(e * W) : Math.round((1 - e) * W);
    outCtx.save(); outCtx.beginPath();
    if (type === 'wipe-right') outCtx.rect(0, 0, x, H);
    else outCtx.rect(x, 0, W - x, H);
    outCtx.clip(); outCtx.drawImage(cvB, 0, 0); outCtx.restore();
    if (p > 0.02 && p < 0.98) { outCtx.fillStyle = accent; outCtx.fillRect(x - 3, 0, 6, H); }
    return;
  }

  if (type === 'wipe-up') {
    outCtx.drawImage(cvA, 0, 0);
    const y = Math.round((1 - e) * H);
    outCtx.save(); outCtx.beginPath(); outCtx.rect(0, y, W, H - y); outCtx.clip();
    outCtx.drawImage(cvB, 0, 0); outCtx.restore();
    if (p > 0.02 && p < 0.98) { outCtx.fillStyle = accent; outCtx.fillRect(0, y - 3, W, 6); }
    return;
  }

  if (type === 'flash') {
    outCtx.drawImage(p < 0.4 ? cvA : cvB, 0, 0);
    const a = p < 0.4 ? p / 0.4 : 1 - (p - 0.4) / 0.6;
    outCtx.save(); outCtx.globalAlpha = clamp(a * 0.85);
    outCtx.fillStyle = accent; outCtx.fillRect(0, 0, W, H); outCtx.restore();
    return;
  }

  if (type === 'iris') {
    outCtx.drawImage(cvA, 0, 0);
    outCtx.save(); outCtx.beginPath(); outCtx.arc(W / 2, H / 2, e * 1200, 0, TAU); outCtx.clip();
    outCtx.drawImage(cvB, 0, 0); outCtx.restore();
    return;
  }

  if (type === 'venetian') {
    outCtx.drawImage(cvA, 0, 0);
    const strips = 6, sw = W / strips;
    for (let i = 0; i < strips; i++) {
      const sp = ease('expoOut', clamp((p - i * 0.05) / 0.7));
      if (sp <= 0) continue;
      outCtx.save(); outCtx.beginPath(); outCtx.rect(i * sw, 0, sw * sp, H); outCtx.clip();
      outCtx.drawImage(cvB, 0, 0); outCtx.restore();
    }
    return;
  }

  if (type === 'split') {
    outCtx.drawImage(cvB, 0, 0);
    const off = Math.round(e * W * 0.52);
    outCtx.save(); outCtx.beginPath(); outCtx.rect(0, 0, W / 2 - off, H); outCtx.clip();
    outCtx.drawImage(cvA, -off, 0); outCtx.restore();
    outCtx.save(); outCtx.beginPath(); outCtx.rect(W / 2 + off, 0, W / 2 - off, H); outCtx.clip();
    outCtx.drawImage(cvA, off, 0); outCtx.restore();
    return;
  }

  if (type === 'glitch') {
    outCtx.drawImage(p < 0.5 ? cvA : cvB, 0, 0);
    const f = Math.floor(p * 24);
    for (let s = 0; s < 8; s++) {
      const sy = Math.floor(rnd(f * 7 + s) * H);
      const sh = 24 + Math.floor(rnd(f * 13 + s) * 90);
      const dx = Math.floor((rnd(f * 19 + s) - 0.5) * 140);
      outCtx.drawImage(s % 2 === 0 ? cvB : cvA, 0, sy, W, sh, dx, sy, W, sh);
    }
    return;
  }

  outCtx.drawImage(p < 0.5 ? cvA : cvB, 0, 0);
}
