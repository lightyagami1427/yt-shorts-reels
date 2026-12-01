import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function runPy(code) {
  return execFileSync('python', ['-c', code], { cwd: ROOT, encoding: 'utf8' }).trim();
}

test('buffer manager counts future scheduled episodes and computes needed episodes for target=2', () => {
  const out = runPy(`
import json, tempfile, pathlib, datetime as dt, sys
sys.path.insert(0, 'engine/tools')
import buffer as buf

with tempfile.TemporaryDirectory() as td:
    tdp = pathlib.Path(td)
    hist = tdp / 'history.json'
    hist.write_text(json.dumps({
        'episodes': [
            {'slug': 'past-ep', 'publishAt': '2026-11-29T22:00:00Z', 'status': 'scheduled'},
            {'slug': 'future-1', 'publishAt': '2026-12-01T22:00:00Z', 'status': 'scheduled'},
        ]
    }), encoding='utf-8')
    now = dt.datetime(2026, 11, 30, 10, 0, tzinfo=dt.timezone.utc)
    st1 = buf.get_buffer_status(now_utc=now, target=2, episodes_dir=tdp, history_path=hist)

    hist.write_text(json.dumps({
        'episodes': [
            {'slug': 'future-1', 'publishAt': '2026-12-01T22:00:00Z', 'status': 'scheduled'},
            {'slug': 'future-2', 'publishAt': '2026-12-02T01:00:00Z', 'status': 'scheduled'},
        ]
    }), encoding='utf-8')
    st2 = buf.get_buffer_status(now_utc=now, target=2, episodes_dir=tdp, history_path=hist)
    print(json.dumps([st1, st2]))
`);
  const [st1, st2] = JSON.parse(out);
  assert.equal(st1.readyCount, 1);
  assert.equal(st1.needed, 1);
  assert.equal(st1.bufferHealthy, false);
  assert.equal(st2.readyCount, 2);
  assert.equal(st2.needed, 0);
  assert.equal(st2.bufferHealthy, true);
});

test('telegram notifier formats success (title, duration, publish time, image) and failure (stage + reason)', () => {
  const out = runPy(`
import json, pathlib, sys
sys.path.insert(0, 'engine/tools')
import telegram_notify as tg

ok = tg.send_success(
    title='The Briefcase That Paid Me Twice #shorts',
    duration_s=67.86,
    publish_at='2026-11-30 05:00 PM EST',
    image_path=pathlib.Path('episodes/test-vault-heist-60s/review/all.jpg'),
    dry_run=True,
)
fail = tg.send_failure(
    episode='test-vault-heist-60s',
    stage='qa_gate',
    reason='Audio loudness out of range',
    dry_run=True,
)
print(json.dumps({'ok': ok, 'fail': fail}))
`);
  const { ok, fail } = JSON.parse(out);
  assert.equal(ok.method, 'sendPhoto');
  assert.match(ok.caption, /The Briefcase That Paid Me Twice/);
  assert.match(ok.caption, /67\.9s/);
  assert.match(ok.caption, /2026-11-30 05:00 PM EST/);
  assert.ok(ok.image.endsWith('all.jpg'));

  assert.equal(fail.method, 'sendMessage');
  assert.match(fail.text, /Stage: qa_gate/);
  assert.match(fail.text, /Reason: Audio loudness out of range/);
});

test('pipeline runner retries failed stage once and blocks upload on QA failure', () => {
  const out = runPy(`
import json, sys
sys.path.insert(0, 'engine/tools')
import run_pipeline as rp

# Case 1: transient failure on attempt 1 recovers on retry (attempt 2)
calls = {'flaky': 0, 'upload': 0}
def flaky():
    calls['flaky'] += 1
    return (calls['flaky'] >= 2, 'ok on retry' if calls['flaky'] >= 2 else 'transient error')
def upload():
    calls['upload'] += 1
    return (True, 'uploaded')

r1 = rp.execute_stages_with_retry([('flaky', flaky), ('youtube_upload', upload)], max_retries=1)

# Case 2: persistent QA failure retries once, then BLOCKS youtube_upload completely
calls2 = {'qa': 0, 'upload': 0}
def qa_fail():
    calls2['qa'] += 1
    return (False, 'Shot exceeds 3.0s')
def upload2():
    calls2['upload'] += 1
    return (True, 'should never run')

r2 = rp.execute_stages_with_retry([('qa_gate', qa_fail), ('youtube_upload', upload2)], max_retries=1)
print(json.dumps({'r1': r1, 'calls': calls, 'r2': r2, 'calls2': calls2}))
`);
  const { r1, calls, r2, calls2 } = JSON.parse(out);
  assert.equal(r1.status, 'ok');
  assert.equal(calls.flaky, 2);
  assert.equal(calls.upload, 1);

  assert.equal(r2.status, 'failed');
  assert.equal(r2.failedStage, 'qa_gate');
  assert.equal(calls2.qa, 2, 'should try once + 1 automatic retry');
  assert.equal(calls2.upload, 0, 'must NEVER call upload after QA failure');
});

test('sidecar automation runs during India daytime (Asia/Kolkata)', () => {
  const sidecarPath = path.join(process.env.USERPROFILE || '', '.gemini', 'config', 'sidecars', 'daily-horror-shorts', 'sidecar.json');
  if (fs.existsSync(sidecarPath)) {
    const sc = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
    const cron = sc.args[0];
    assert.match(cron, /CRON_TZ=Asia\/Kolkata/);
    assert.match(cron, /10,14/);
  }
});
