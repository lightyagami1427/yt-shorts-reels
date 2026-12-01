// Part 8: Export the frozen engine's full capability catalog to engine/catalog.json
import fs from 'node:fs';
import path from 'node:path';
import {
  SHOT_TYPES, TIMES_OF_DAY, PALETTE_IDS, PALETTES, SET_IDS, CHARACTER_IDS,
  ACTION_IDS, EXPRESSION_IDS, PROP_IDS, CAMERA_MOVES, EASE_IDS,
  TRANSITION_IDS, VFX_IDS, SFX_IDS, SCREEN_TEXT_IDS,
} from '../src/core/registry.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'engine', 'catalog.json');

export function buildCatalog() {
  return {
    version: '1.1',
    generatedAt: new Date().toISOString(),
    sets: SET_IDS,
    timesOfDay: TIMES_OF_DAY,
    palettes: PALETTE_IDS.map((id) => ({ id, accent: PALETTES[id].accent, bg: PALETTES[id].bg })),
    characters: CHARACTER_IDS,
    actions: ACTION_IDS,
    expressions: EXPRESSION_IDS,
    props: PROP_IDS,
    screenTextTypes: SCREEN_TEXT_IDS,
    shotTypes: SHOT_TYPES,
    cameraMoves: CAMERA_MOVES,
    easings: EASE_IDS,
    transitions: TRANSITION_IDS,
    vfx: VFX_IDS,
    sfx: SFX_IDS,
    fallbacks: [
      'insert_similar_prop',
      'silhouette_character',
      'neon_noir_screen_text',
      'kinetic_keyword_text',
    ],
  };
}

if (process.argv[1] && process.argv[1].endsWith('export-catalog.mjs')) {
  const cat = buildCatalog();
  fs.writeFileSync(OUT, JSON.stringify(cat, null, 2) + '\n', 'utf8');
  console.log(
    `CATALOG OK -> ${OUT} (${cat.sets.length} sets, ${cat.props.length} props, ` +
    `${cat.actions.length} actions, ${cat.expressions.length} expressions, ` +
    `${cat.vfx.length} vfx, ${cat.screenTextTypes.length} screenTextTypes)`
  );
}
