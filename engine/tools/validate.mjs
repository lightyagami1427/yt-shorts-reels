// Strict Shotlist Validator (Part 1): rejects unknown IDs, timeline gaps/overlaps, and shots > 3.0 s.
import fs from 'node:fs';
import path from 'node:path';
import {
  SHOT_TYPES, TIMES_OF_DAY, PALETTE_IDS, SET_IDS, CHARACTER_IDS,
  ACTION_IDS, EXPRESSION_IDS, PROP_IDS, CAMERA_MOVES, EASE_IDS,
  TRANSITION_IDS, VFX_IDS, SFX_IDS, SCREEN_TEXT_IDS,
} from '../src/core/registry.js';
import { resolveTimeAnchor } from '../src/core/timing.js';

const has = (arr, v) => arr.includes(v);

export function validateShotlist(shotlist, words = [], duration = 0) {
  const errors = [];
  if (!shotlist || !Array.isArray(shotlist.shots) || shotlist.shots.length === 0) {
    return { ok: false, errors: ['shotlist.shots must be a non-empty array'], resolved: [] };
  }

  const customCastIds = shotlist.cast && typeof shotlist.cast === 'object' ? Object.keys(shotlist.cast) : [];
  const validCharIds = [...CHARACTER_IDS, ...customCastIds];

  const resolved = [];
  shotlist.shots.forEach((sh, idx) => {
    const tag = `shot[${idx}] (${sh.id || 'unnamed'})`;
    if (!sh.id) errors.push(`${tag}: missing id`);

    let start = null, end = null;
    try { start = resolveTimeAnchor(sh.start, words, duration); }
    catch (e) { errors.push(`${tag}: invalid start — ${e.message}`); }
    try { end = resolveTimeAnchor(sh.end, words, duration); }
    catch (e) { errors.push(`${tag}: invalid end — ${e.message}`); }

    if (start != null && end != null) {
      const len = +(end - start).toFixed(3);
      if (len <= 0) errors.push(`${tag}: end (${end}) must be greater than start (${start})`);
      if (len > 3.001) errors.push(`${tag}: duration ${len}s exceeds maximum 3.0s`);
      resolved.push({ id: sh.id, start, end, len });
    }

    if (!has(SHOT_TYPES, sh.shotType)) errors.push(`${tag}: unknown shotType "${sh.shotType}"`);
    if (!has(SET_IDS, sh.set)) errors.push(`${tag}: unknown set "${sh.set}"`);
    if (!has(TIMES_OF_DAY, sh.timeOfDay)) errors.push(`${tag}: unknown timeOfDay "${sh.timeOfDay}"`);
    if (sh.palette && !has(PALETTE_IDS, sh.palette)) errors.push(`${tag}: unknown palette "${sh.palette}"`);
    if (sh.transitionOut && !has(TRANSITION_IDS, sh.transitionOut)) errors.push(`${tag}: unknown transitionOut "${sh.transitionOut}"`);

    if (sh.camera) {
      if (!has(CAMERA_MOVES, sh.camera.move)) errors.push(`${tag}: unknown camera.move "${sh.camera.move}"`);
      if (sh.camera.ease && !has(EASE_IDS, sh.camera.ease)) errors.push(`${tag}: unknown camera.ease "${sh.camera.ease}"`);
    }

    for (const ch of sh.characters || []) {
      if (!has(validCharIds, ch.id)) errors.push(`${tag}: unknown character.id "${ch.id}"`);
      if (ch.action && !has(ACTION_IDS, ch.action)) errors.push(`${tag}: unknown action "${ch.action}"`);
      if (ch.expression && !has(EXPRESSION_IDS, ch.expression)) errors.push(`${tag}: unknown expression "${ch.expression}"`);
    }

    for (const pr of sh.props || []) {
      if (!has(PROP_IDS, pr.id)) errors.push(`${tag}: unknown prop.id "${pr.id}"`);
    }

    if (sh.screenText) {
      if (!has(SCREEN_TEXT_IDS, sh.screenText.type)) {
        errors.push(`${tag}: unknown screenText.type "${sh.screenText.type}"`);
      }
    }

    for (const v of sh.vfx || []) {
      if (!has(VFX_IDS, v)) errors.push(`${tag}: unknown vfx "${v}"`);
    }

    for (const s of sh.sfx || []) {
      if (!has(SFX_IDS, s.id)) errors.push(`${tag}: unknown sfx.id "${s.id}"`);
      if (s.syncWord) {
        try { resolveTimeAnchor({ word: s.syncWord, line: s.line, offset: s.offset || 0 }, words, duration); }
        catch (e) { errors.push(`${tag}: sfx "${s.id}" — ${e.message}`); }
      }
    }
  });

  // Timeline continuity checks: starts at 0, no gaps, no overlaps, covers full duration
  if (resolved.length > 0) {
    if (resolved[0].start > 0.02) {
      errors.push(`timeline gap at start: first shot starts at ${resolved[0].start}s (must be 0)`);
    }
    for (let i = 1; i < resolved.length; i++) {
      const prev = resolved[i - 1], cur = resolved[i];
      const delta = +(cur.start - prev.end).toFixed(3);
      if (delta > 0.02) errors.push(`timeline gap of ${delta}s between ${prev.id} (${prev.end}s) and ${cur.id} (${cur.start}s)`);
      if (delta < -0.02) errors.push(`timeline overlap of ${Math.abs(delta)}s between ${prev.id} (${prev.end}s) and ${cur.id} (${cur.start}s)`);
    }
    if (duration > 0) {
      const lastEnd = resolved[resolved.length - 1].end;
      if (duration - lastEnd > 0.05) {
        errors.push(`timeline ends early at ${lastEnd}s (audio duration is ${duration}s)`);
      }
    }
  }

  return { ok: errors.length === 0, errors, resolved };
}

// CLI entrypoint: node engine/tools/validate.mjs <episode-dir>
if (process.argv[1] && process.argv[1].endsWith('validate.mjs')) {
  const epDir = path.resolve(process.argv[2] || '.');
  const shotlist = JSON.parse(fs.readFileSync(path.join(epDir, 'shotlist.json'), 'utf8'));
  const words = JSON.parse(fs.readFileSync(path.join(epDir, 'data/words.json'), 'utf8'));
  const lines = JSON.parse(fs.readFileSync(path.join(epDir, 'data/lines.json'), 'utf8'));
  const res = validateShotlist(shotlist, words, lines.duration);
  if (!res.ok) {
    console.error('VALIDATION FAILED:\n - ' + res.errors.join('\n - '));
    process.exit(1);
  }
  console.log(`VALIDATION OK: ${res.resolved.length} shots, ${lines.duration.toFixed(2)}s, max shot ${Math.max(...res.resolved.map((r) => r.len)).toFixed(2)}s`);
}
