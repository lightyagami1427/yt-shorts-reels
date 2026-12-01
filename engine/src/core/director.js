// Frozen Engine Director — Part 4 Neon Noir Motion Comic Edition
// Enforces 1 signature genre neon accent per episode, halftone on CU/ECU, 3-frame impact frames on twists, and continuous motion!
import { ctx, W, H, INK, clamp, lerp, ease, poly, fillRR, ell, line, fillAll } from './lib.js';
import { T, resolveTimeAnchor } from './timing.js';
import { PALETTES } from './registry.js';
import { drawSet } from './sets.js';
import { drawProp } from './props.js';
import { drawCharacter } from './characters.js';
import { applyCamera } from './camera.js';
import { drawVfxList, drawHalftone, drawImpactFrame, drawGrain } from './vfx.js';
import { drawScreenText } from './screentext.js';

function episodePalette(script) {
  const g = String((script?.storyMeta?.genre) || '').toLowerCase().replace('-', '');
  for (const k of ['heist', 'scifi', 'mystery', 'horror', 'supernatural', 'irony', 'thriller']) {
    if (g.includes(k)) return k;
  }
  return null;
}

export function compileShotlist(shotlist, script = {}, customLayers = {}) {
  const shots = [];
  const cues = [];
  const epPalId = episodePalette(script);
  const cast = shotlist.cast || null;

  const makeKit = (lt, d, t, palObj, raw) => {
    // Defensive wrappers so custom.js never silently fails with NaN if an AI passes ctx first or omits trailing args
    const safeFillRR = (a, b, c, dd, e, f, g, h) => {
      if (a && typeof a === 'object' && typeof a.fillRect === 'function') {
        return fillRR(b, c, dd, e, f ?? 8, typeof g === 'string' ? g : ctx.fillStyle, typeof h === 'string' ? h : INK, 3.5);
      }
      return fillRR(a, b, c, dd, e, f, g, h);
    };
    const safeEll = (a, b, c, dd, e, f, g, h) => {
      if (a && typeof a === 'object' && typeof a.beginPath === 'function') {
        return ell(b, c, dd, e, typeof f === 'string' ? f : (typeof h === 'string' ? h : ctx.fillStyle), INK, 3.2);
      }
      return ell(a, b, c, dd, e, f, g, h);
    };
    const safeLine = (a, b, c, dd, e, f) => {
      if (a && typeof a === 'object' && typeof a.beginPath === 'function') {
        return line([[b, c], [dd, e]], typeof f === 'string' ? f : (ctx.strokeStyle || INK), ctx.lineWidth || 3.2);
      }
      if (typeof a === 'number' && typeof b === 'number' && typeof c === 'number' && typeof dd === 'number') {
        return line([[a, b], [c, dd]], typeof e === 'string' ? e : INK, typeof f === 'number' ? f : 3.2);
      }
      return line(a, b, c, dd);
    };
    const safePoly = (a, ...rest) => {
      if (a && typeof a === 'object' && !Array.isArray(a) && typeof a.beginPath === 'function') {
        const pts = rest.filter((x) => Array.isArray(x) && x.length === 2);
        const col = rest.find((x) => typeof x === 'string') || ctx.fillStyle || INK;
        return poly(pts, col, INK, 3.2);
      }
      return poly(a, ...rest);
    };
    const safeDrawChar = (spec, _lt = lt, _t = t, _pal = palObj, _d = d, _cast = cast) => {
      const clean = { id: 'arin', ...spec };
      return drawCharacter(clean, _lt, _t, _pal, _d, _cast);
    };

    return {
      ctx, W, H, INK, clamp, lerp, ease,
      poly: safePoly, fillRR: safeFillRR, ell: safeEll, line: safeLine, fillAll,
      drawCharacter: safeDrawChar, drawSet, drawProp, drawScreenText, drawVfxList,
      lt, d, t, pal: palObj, shot: raw, cast,
    };
  };

  for (const raw of shotlist.shots) {
    const at = resolveTimeAnchor(raw.start, T.words, T.dur);
    const end = resolveTimeAnchor(raw.end, T.words, T.dur);
    let impactAt = null;

    let hasCutSfx = false;
    for (const s of raw.sfx || []) {
      const tCue = s.syncWord
        ? resolveTimeAnchor({ word: s.syncWord, line: s.line, offset: s.offset || 0 }, T.words, T.dur)
        : +(at + (s.offset || 0)).toFixed(3);
      if (Math.abs(tCue - at) <= 0.25) hasCutSfx = true;
      if (s.id === 'sting') impactAt = tCue;
      cues.push({
        t: Math.max(0, tCue),
        type: s.id,
        ...(s.gain != null ? { gain: s.gain } : {}),
        ...(s.dur != null ? { dur: s.dur } : {}),
      });
    }
    // Part 7 guarantee: subtle beat-snapped cut SFX on every shot transition
    if (at > 0.05 && !hasCutSfx) {
      cues.push({ t: +at.toFixed(3), type: 'whoosh', gain: 0.16 });
    }

    const palId = raw.palette || epPalId || 'noir';
    const palObj = PALETTES[palId] || PALETTES.noir;

    shots.push({
      id: raw.id,
      at,
      end,
      shotType: raw.shotType || 'medium',
      pal: palObj,
      note: raw.note || `${raw.shotType} · ${raw.set || raw.customShot || 'custom'} (${raw.timeOfDay || 'night'})`,
      transitionOut: raw.transitionOut || 'cut',
      draw(lt, d, t) {
        const kit = makeKit(lt, d, t, palObj, raw);

        if (raw.customShot && typeof customLayers[raw.customShot] === 'function') {
          ctx.save();
          if (!raw.skipCamera) applyCamera(raw.shotType, raw.camera, lt, d, t);
          customLayers[raw.customShot](kit);
          ctx.restore();
        } else {
          ctx.save();
          applyCamera(raw.shotType, raw.camera, lt, d, t);
          let pal = palObj;
          if (raw.set === 'blackout') {
            fillAll('#030408');
          } else if (raw.set === 'void') {
            fillAll('#05070E');
            const g = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, 520);
            g.addColorStop(0, palObj.shadow || '#121B30');
            g.addColorStop(1, 'rgba(5,7,14,0)');
            ctx.fillStyle = g;
            ctx.fillRect(-160, -160, W + 320, H + 320);
          } else if (raw.customBg && typeof customLayers[raw.customBg] === 'function') {
            customLayers[raw.customBg](kit);
          } else {
            pal = drawSet(raw.set, t, raw.timeOfDay || 'night', palId);
          }
          if (raw.customMid && typeof customLayers[raw.customMid] === 'function') {
            customLayers[raw.customMid]({ ...kit, pal });
          }
          for (const p of raw.props || []) drawProp(p, t, pal);
          for (const ch of raw.characters || []) drawCharacter(ch, lt, t, pal, d, cast);
          if (raw.customFg && typeof customLayers[raw.customFg] === 'function') {
            customLayers[raw.customFg]({ ...kit, pal });
          }
          ctx.restore();
        }

        // Motion-comic halftone dots on dramatic CU / ECU close-ups
        if (raw.shotType === 'cu' || raw.shotType === 'ecu') drawHalftone(palObj);

        // Part 8: Reusable Neon Noir on-screen text overlays
        if (raw.screenText) drawScreenText(raw.screenText, t, lt, palObj);

        // Always keep subtle dust atmosphere + explicit shot VFX (skip dust on pure blackout)
        drawVfxList(raw.vfx, t, lt, palObj);
        if (raw.set !== 'blackout' && !(raw.vfx || []).includes('dust') && !(raw.vfx || []).includes('rain')) {
          drawVfxList(['dust'], t, lt, palObj);
        }

        // 3-frame high-contrast Impact Frame on major twists (sting cues)
        if (impactAt != null) {
          const dt = t - impactAt;
          if (dt >= 0 && dt < 0.10) drawImpactFrame(palObj, Math.min(2, Math.floor(dt * 30)));
        }

        drawGrain(t, 0.025);
      },
    });
  }

  shots.sort((a, b) => a.at - b.at);
  return { shots, cues };
}
