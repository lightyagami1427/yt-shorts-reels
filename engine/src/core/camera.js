// Frozen Engine: 10 Shot Types + 8 Camera Moves
import { ctx, W, H, clamp, lerp, ease, drift, shake } from './lib.js';

const SHOT_PRESETS = {
  wide:   { scale: 1.00, ox: 0,   oy: 0,    rot: 0 },
  medium: { scale: 1.18, ox: 0,   oy: -40,  rot: 0 },
  cu:     { scale: 1.55, ox: 0,   oy: -120, rot: 0 },
  ecu:    { scale: 2.10, ox: 0,   oy: -180, rot: 0 },
  pov:    { scale: 1.24, ox: 0,   oy: -60,  rot: 0 },
  insert: { scale: 1.65, ox: 0,   oy: 60,   rot: 0 },
  low:    { scale: 1.15, ox: 0,   oy: 80,   rot: 0 },
  high:   { scale: 1.12, ox: 0,   oy: -110, rot: 0 },
  dutch:  { scale: 1.18, ox: 0,   oy: -30,  rot: -0.09 },
  ots:    { scale: 1.32, ox: -70, oy: -60,  rot: 0 },
};

export function applyCamera(shotType, cam = {}, lt, dur, t) {
  const base = SHOT_PRESETS[shotType] || SHOT_PRESETS.medium;
  const p = ease(cam.ease || 'easeInOut', clamp(lt / Math.max(0.05, dur)));
  const move = cam.move || 'drift';
  const from = cam.from ?? 0;
  const to = cam.to ?? 1;

  let sc = base.scale, tx = base.ox, ty = base.oy, rot = base.rot;
  const [dx, dy] = drift(t, 4, 3);

  if (move === 'push') {
    sc *= lerp(from || 1.0, to || 1.14, p);
  } else if (move === 'pull') {
    sc *= lerp(from || 1.16, to || 1.0, p);
  } else if (move === 'pan') {
    tx += lerp(from || -55, to || 55, p);
  } else if (move === 'tilt') {
    ty += lerp(from || -65, to || 65, p);
  } else if (move === 'whip') {
    tx += lerp(from || -180, to || 0, ease('expoOut', p));
  } else if (move === 'punch') {
    sc *= 1 + Math.sin(clamp(lt / 0.25) * Math.PI) * 0.14;
  } else if (move === 'shake') {
    const [sx, sy, sr] = shake(lt, Math.min(dur, 0.5), to || 18, 7);
    tx += sx; ty += sy; rot += sr;
  } else {
    tx += dx; ty += dy;
  }

  ctx.translate(W / 2 + tx, H / 2 + ty);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.translate(-W / 2, -H / 2);
}
