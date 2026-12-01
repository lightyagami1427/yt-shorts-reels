import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SET_IDS, ACTION_IDS, EXPRESSION_IDS, PROP_IDS, TRANSITION_IDS, VFX_IDS, SHOT_TYPES, CAMERA_MOVES,
} from '../src/core/registry.js';
import { validateShotlist } from '../tools/validate.mjs';

const WORDS = [
  { w: 'The', line: 0, s: 0.2, e: 0.4 },
  { w: 'elevator', line: 0, s: 0.4, e: 1.0 },
  { w: 'stopped', line: 0, s: 1.0, e: 1.5 },
  { w: 'at', line: 1, s: 2.0, e: 2.2 },
  { w: 'floor', line: 1, s: 2.2, e: 2.7 },
  { w: 'zero', line: 1, s: 2.7, e: 3.4 },
];

const validShotlist = () => ({
  shots: [
    {
      id: 'S01', start: 0, end: { word: 'at', line: 1, offset: 0 },
      shotType: 'medium', set: 'elevator', timeOfDay: 'night', palette: 'noir',
      characters: [{ id: 'arin', action: 'idle', expression: 'curious', position: { x: 540, y: 1400, scale: 1.4 } }],
      props: [{ id: 'phone', state: 'ringing', position: { x: 800, y: 1100, scale: 0.6 } }],
      camera: { move: 'push', from: 1.0, to: 1.12, ease: 'easeInOut' },
      vfx: ['flicker', 'vignette'],
      transitionOut: 'wipe-right',
      sfx: [{ id: 'ding', syncWord: 'stopped', line: 0 }],
    },
    {
      id: 'S02', start: { word: 'at', line: 1, offset: 0 }, end: { endOfVideo: true },
      shotType: 'cu', set: 'elevator', timeOfDay: 'night', palette: 'thriller',
      characters: [{ id: 'arin', action: 'gasp_recoil', expression: 'shocked', position: { x: 540, y: 1400, scale: 1.5 } }],
      props: [],
      camera: { move: 'shake', from: 0, to: 14, ease: 'expoOut' },
      vfx: ['vignette'],
      transitionOut: 'cut',
      sfx: [{ id: 'sting', syncWord: 'zero', line: 1 }],
    },
  ],
});

test('engine library meets all Part 1 minimum counts', () => {
  assert.ok(SET_IDS.length >= 12, `sets: ${SET_IDS.length}`);
  assert.ok(ACTION_IDS.length >= 25, `actions: ${ACTION_IDS.length}`);
  assert.ok(EXPRESSION_IDS.length >= 12, `expressions: ${EXPRESSION_IDS.length}`);
  assert.ok(PROP_IDS.length >= 15, `props: ${PROP_IDS.length}`);
  assert.ok(TRANSITION_IDS.length >= 10, `transitions: ${TRANSITION_IDS.length}`);
  assert.ok(VFX_IDS.length >= 12, `vfx: ${VFX_IDS.length}`);
  assert.equal(SHOT_TYPES.length, 10);
  assert.equal(CAMERA_MOVES.length, 8);
});

test('validates a well-formed word-synced shotlist', () => {
  const res = validateShotlist(validShotlist(), WORDS, 4.0);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.equal(res.resolved.length, 2);
  assert.equal(res.resolved[0].end, 2.0);
  assert.equal(res.resolved[1].end, 4.0);
});

test('rejects unknown set, action, expression, prop, vfx, transition, and sfx IDs', () => {
  const sl = validShotlist();
  sl.shots[0].set = 'mars_base';
  sl.shots[0].characters[0].action = 'backflip';
  sl.shots[0].characters[0].expression = 'bored';
  sl.shots[0].props[0].id = 'lightsaber';
  sl.shots[0].vfx.push('confetti');
  sl.shots[0].transitionOut = 'star_wipe';
  sl.shots[0].sfx[0].id = 'laser_pew';
  const res = validateShotlist(sl, WORDS, 4.0);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 7);
});

test('rejects gaps in timeline', () => {
  const sl = validShotlist();
  sl.shots[1].start = 2.5; // 0.5s gap after S01 ends at 2.0
  const res = validateShotlist(sl, WORDS, 4.0);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('timeline gap')));
});

test('rejects overlaps in timeline', () => {
  const sl = validShotlist();
  sl.shots[1].start = 1.5; // 0.5s overlap with S01 ending at 2.0
  const res = validateShotlist(sl, WORDS, 4.0);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('timeline overlap')));
});

test('rejects any shot longer than 3.0 seconds', () => {
  const sl = validShotlist();
  sl.shots[0].end = 3.5;
  sl.shots[1].start = 3.5;
  const res = validateShotlist(sl, WORDS, 4.5);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('exceeds maximum 3.0s')));
});

test('rejects missing syncWord in words.json', () => {
  const sl = validShotlist();
  sl.shots[0].sfx[0].syncWord = 'nonexistent';
  const res = validateShotlist(sl, WORDS, 4.0);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('not found')));
});
