import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('Part 7 quality_gate.py passes all checks on test-vault-heist-60s and writes data/qa-report.json', () => {
  const out = execFileSync(
    'python',
    ['engine/tools/quality_gate.py', 'episodes/test-vault-heist-60s'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.match(out, /QUALITY GATE PASS/);

  const repPath = path.join(ROOT, 'episodes', 'test-vault-heist-60s', 'data', 'qa-report.json');
  const rep = JSON.parse(fs.readFileSync(repPath, 'utf8'));
  assert.equal(rep.passed, true);
  assert.equal(rep.uploadAllowed, true);
  assert.equal(rep.checks.video.width, 1080);
  assert.equal(rep.checks.video.height, 1920);
  assert.equal(rep.checks.video.fps, 30);
  assert.ok(rep.checks.video.duration >= 60 && rep.checks.video.duration <= 90);
  assert.ok(rep.checks.motion.motionRatio >= 0.95);
  assert.equal(rep.checks.captions.ok, true);
  assert.equal(rep.checks.audio.ok, true);
  assert.equal(rep.checks.story.ok, true);
  assert.equal(rep.checks.style.ok, true);
  assert.equal(rep.checks.alignment.ok, true);
});
