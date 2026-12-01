import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('MuseScore General SoundFont and LICENSES.md exist', () => {
  const sf = path.join(ROOT, 'assets/audio/soundfonts/MuseScore_General.sf2');
  const lic = path.join(ROOT, 'assets/audio/LICENSES.md');
  assert.ok(fs.existsSync(sf), 'MuseScore_General.sf2 missing');
  assert.ok(fs.statSync(sf).size > 10_000_000, 'SoundFont too small');
  assert.ok(fs.existsSync(lic), 'LICENSES.md missing');
  assert.ok(fs.readFileSync(lic, 'utf8').includes('MIT'));
});

test('composed MIDI, score metadata, and -14 LUFS audio report are valid for test-vault-heist-60s', () => {
  const ep = path.join(ROOT, 'episodes/test-vault-heist-60s/data');
  assert.ok(fs.existsSync(path.join(ep, 'score.mid')));
  const smeta = JSON.parse(fs.readFileSync(path.join(ep, 'score_meta.json'), 'utf8'));
  assert.equal(smeta.genre, 'heist');
  assert.equal(smeta.motifNotes.length, 4);
  assert.ok(smeta.hardStopEnd > smeta.hardStopStart);

  const rep = JSON.parse(fs.readFileSync(path.join(ep, 'audio_report.json'), 'utf8'));
  assert.ok(rep.lufs >= -15.0 && rep.lufs <= -13.0, `LUFS out of -14 +/-1 range: ${rep.lufs}`);
  assert.ok(rep.peak_db <= -1.0, `True peak exceeds -1 dB: ${rep.peak_db}`);
});
