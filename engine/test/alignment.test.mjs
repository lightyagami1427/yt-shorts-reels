import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildCatalog } from '../tools/export-catalog.mjs';
import { validateBeats } from '../tools/beats.mjs';
import { runAlignmentQA } from '../tools/alignment-qa.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('engine/catalog.json exports all 10 Neon Noir screenTextTypes and engine capabilities', () => {
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'catalog.json'), 'utf8'));
  const expected = [
    'phone_chat', 'incoming_call', 'sticky_note', 'letter', 'newspaper',
    'tv_news', 'countdown', 'police_report', 'door_sign', 'calendar_date',
  ];
  for (const t of expected) {
    assert.ok(cat.screenTextTypes.includes(t), `missing screenTextType: ${t}`);
  }
  assert.ok(cat.sets.length >= 12);
  assert.ok(cat.props.length >= 15);
  assert.ok(cat.actions.length >= 25);
  assert.ok(cat.expressions.length >= 12);
  assert.ok(cat.vfx.length >= 12);
});

test('visual beats validator enforces >= 1 beat per sentence and rejects unmapped assets without fallback', () => {
  const script = { lines: [{ text: 'First sentence.' }, { text: 'Second sentence.' }] };
  const cat = buildCatalog();

  const badMissingSentence = validateBeats({
    beats: [{ sentenceId: 0, subject: 'arin', action: 'walk', object: 'briefcase', place: 'vault', emotion: 'neutral', keyWords: ['First'] }],
  }, script, cat);
  assert.equal(badMissingSentence.ok, false);

  const badNoFallback = validateBeats({
    beats: [
      { sentenceId: 0, subject: 'arin', action: 'walk', object: 'helicopter_prop', place: 'vault', emotion: 'neutral', keyWords: ['First'] },
      { sentenceId: 1, subject: 'arin', action: 'idle', object: 'none', place: 'vault', emotion: 'neutral', keyWords: ['Second'] },
    ],
  }, script, cat);
  assert.equal(badNoFallback.ok, false);

  const okWithFallback = validateBeats({
    beats: [
      { sentenceId: 0, subject: 'arin', action: 'walk', object: 'helicopter_prop', place: 'vault', emotion: 'neutral', keyWords: ['First'], fallback: 'door_sign' },
      { sentenceId: 1, subject: 'arin', action: 'idle', object: 'countdown', place: 'vault', emotion: 'neutral', keyWords: ['Second'] },
    ],
  }, script, cat);
  assert.equal(okWithFallback.ok, true);
  assert.equal(okWithFallback.missingAssets.length, 1);
});

test('alignment QA passes >= 95% on test-vault-heist-60s and writes review/alignment.md', () => {
  const epDir = path.join(ROOT, 'episodes', 'test-vault-heist-60s');
  const rep = runAlignmentQA(epDir, { requireKeyframes: false });
  assert.equal(rep.passed, true, `expected >=95% pass, got ${(rep.passRate * 100).toFixed(1)}%`);
  assert.ok(rep.passRate >= 0.95);
  assert.ok(fs.existsSync(path.join(epDir, 'review', 'alignment.md')));
  const md = fs.readFileSync(path.join(epDir, 'review', 'alignment.md'), 'utf8');
  assert.match(md, /PASS \(Upload Allowed\)/);
});
