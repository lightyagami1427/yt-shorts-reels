// Frozen Engine Director — Part 4 Neon Noir Motion Comic Edition
// Enforces 1 signature genre neon accent per episode, halftone on CU/ECU, 3-frame impact frames on twists, and continuous motion!
import { ctx } from './lib.js';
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

export function compileShotlist(shotlist, script = {}) {
  const shots = [];
  const cues = [];
  const epPalId = episodePalette(script);
  const cast = shotlist.cast || null;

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

    const palId = epPalId || raw.palette || 'noir';
    const palObj = PALETTES[palId] || PALETTES.noir;

    shots.push({
      id: raw.id,
      at,
      end,
      shotType: raw.shotType || 'medium',
      pal: palObj,
      note: raw.note || `${raw.shotType} · ${raw.set} (${raw.timeOfDay})`,
      transitionOut: raw.transitionOut || 'cut',
      draw(lt, d, t) {
        ctx.save();
        applyCamera(raw.shotType, raw.camera, lt, d, t);
        const pal = drawSet(raw.set, t, raw.timeOfDay || 'night', palId);
        for (const p of raw.props || []) drawProp(p, t, pal);
        for (const ch of raw.characters || []) drawCharacter(ch, lt, t, pal, d, cast);
        ctx.restore();

        // Motion-comic halftone dots on dramatic CU / ECU close-ups
        if (raw.shotType === 'cu' || raw.shotType === 'ecu') drawHalftone(palObj);

        // Part 8: Reusable Neon Noir on-screen text overlays (phone chat, countdown, police report, etc.)
        if (raw.screenText) drawScreenText(raw.screenText, t, lt, palObj);

        // Always keep subtle dust atmosphere + explicit shot VFX
        drawVfxList(raw.vfx, t, lt, palObj);
        if (!(raw.vfx || []).includes('dust') && !(raw.vfx || []).includes('rain')) {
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
