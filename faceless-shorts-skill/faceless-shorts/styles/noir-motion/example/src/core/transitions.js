// Zero-Blur After Effects Transition Compositor
// Composites outgoing canvas A and incoming canvas B with razor-sharp geometric motion.
import { W, H, C, clamp, lerp, expoInOut, expoOut, quintOut } from './lib.js';

export function compositeTransition(outCtx, cvA, cvB, rawP, type = 'wipe-right', accent = C.gold) {
  const p = clamp(rawP);
  const e = expoInOut(p);

  if (type === 'wipe-right') {
    outCtx.drawImage(cvA, 0, 0);
    const x = Math.round(e * W);
    // Crisp slanted editorial wipe
    const slant = 90;
    outCtx.save();
    outCtx.beginPath();
    outCtx.moveTo(-slant, 0);
    outCtx.lineTo(x + slant * 0.5, 0);
    outCtx.lineTo(x - slant * 0.5, H);
    outCtx.lineTo(-slant, H);
    outCtx.closePath();
    outCtx.clip();
    outCtx.drawImage(cvB, 0, 0);
    outCtx.restore();
    // Razor-sharp leading accent blade
    if (p > 0.02 && p < 0.98) {
      outCtx.save();
      outCtx.beginPath();
      outCtx.moveTo(x + slant * 0.5, 0);
      outCtx.lineTo(x - slant * 0.5, H);
      outCtx.strokeStyle = accent;
      outCtx.lineWidth = 10;
      outCtx.stroke();
      outCtx.restore();
    }
    return;
  }

  if (type === 'wipe-up') {
    outCtx.drawImage(cvA, 0, 0);
    const y = Math.round((1 - e) * H);
    outCtx.save();
    outCtx.beginPath();
    outCtx.rect(0, y, W, H - y);
    outCtx.clip();
    outCtx.drawImage(cvB, 0, 0);
    outCtx.restore();
    if (p > 0.02 && p < 0.98) {
      outCtx.fillStyle = accent;
      outCtx.fillRect(0, y - 5, W, 10);
    }
    return;
  }

  if (type === 'venetian') {
    // 6-strip staggered vertical shutter slices — crisp editorial energy
    outCtx.drawImage(cvA, 0, 0);
    const strips = 6;
    const sw = W / strips;
    for (let i = 0; i < strips; i++) {
      const sp = expoOut(clamp((p - i * 0.055) / 0.65));
      if (sp <= 0) continue;
      const w = sw * sp;
      const sx = i * sw;
      outCtx.save();
      outCtx.beginPath();
      outCtx.rect(sx, 0, w, H);
      outCtx.clip();
      outCtx.drawImage(cvB, 0, 0);
      outCtx.restore();
      if (sp < 0.98) {
        outCtx.fillStyle = accent;
        outCtx.fillRect(sx + w - 3, 0, 3, H);
      }
    }
    return;
  }

  if (type === 'split-open') {
    // Outgoing frame splits down the vertical center like heavy mechanical doors
    outCtx.drawImage(cvB, 0, 0);
    const offset = Math.round(e * (W * 0.54));
    // Left door
    outCtx.save();
    outCtx.beginPath();
    outCtx.rect(0, 0, W / 2 - offset, H);
    outCtx.clip();
    outCtx.drawImage(cvA, -offset, 0);
    outCtx.restore();
    // Right door
    outCtx.save();
    outCtx.beginPath();
    outCtx.rect(W / 2 + offset, 0, W / 2 - offset, H);
    outCtx.clip();
    outCtx.drawImage(cvA, offset, 0);
    outCtx.restore();
    // Crisp door edges
    if (p > 0.01 && p < 0.96) {
      outCtx.fillStyle = accent;
      outCtx.fillRect(W / 2 - offset - 4, 0, 4, H);
      outCtx.fillRect(W / 2 + offset, 0, 4, H);
    }
    return;
  }

  if (type === 'snap-zoom') {
    // High-energy zero-blur exponential zoom punch (no muddy blur, pure kinetic scale)
    if (p < 0.45) {
      const k = p / 0.45;
      const sc = lerp(1, 1.38, k * k * k);
      outCtx.save();
      outCtx.translate(W / 2, H / 2);
      outCtx.scale(sc, sc);
      outCtx.drawImage(cvA, -W / 2, -H / 2);
      outCtx.restore();
    } else {
      const k = (p - 0.45) / 0.55;
      const sc = lerp(0.82, 1, quintOut(k));
      outCtx.fillStyle = C.bg;
      outCtx.fillRect(0, 0, W, H);
      outCtx.save();
      outCtx.translate(W / 2, H / 2);
      outCtx.scale(sc, sc);
      outCtx.drawImage(cvB, -W / 2, -H / 2);
      outCtx.restore();
      // Crisp frame accent border that snaps outward
      if (k < 0.5) {
        outCtx.strokeStyle = accent;
        outCtx.lineWidth = lerp(14, 0, k / 0.5);
        outCtx.strokeRect(0, 0, W, H);
      }
    }
    return;
  }

  if (type === 'card-slide') {
    // Outgoing recedes slightly as incoming slides in like a heavy editorial board
    const scA = lerp(1, 0.93, e);
    outCtx.fillStyle = C.bgDeep;
    outCtx.fillRect(0, 0, W, H);
    outCtx.save();
    outCtx.translate(W / 2, H / 2);
    outCtx.scale(scA, scA);
    outCtx.globalAlpha = lerp(1, 0.45, e);
    outCtx.drawImage(cvA, -W / 2, -H / 2);
    outCtx.restore();

    const xB = Math.round((1 - e) * W);
    outCtx.drawImage(cvB, xB, 0);
    if (p > 0.01 && p < 0.98) {
      outCtx.fillStyle = accent;
      outCtx.fillRect(xB, 0, 8, H);
    }
    return;
  }

  if (type === 'flash-cut') {
    outCtx.drawImage(p < 0.35 ? cvA : cvB, 0, 0);
    const a = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
    outCtx.save();
    outCtx.globalAlpha = clamp(a * 0.85);
    outCtx.fillStyle = accent;
    outCtx.fillRect(0, 0, W, H);
    outCtx.restore();
    return;
  }

  // Fallback hard cut
  outCtx.drawImage(p < 0.5 ? cvA : cvB, 0, 0);
}
