import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function runPy(code) {
  return execFileSync('python', ['-c', code], { cwd: ROOT, encoding: 'utf8' }).trim();
}

test('next_publish_slot schedules 5 PM and 8 PM US Eastern (DST-aware) and skips booked slots', () => {
  const out = runPy(`
import json, datetime as dt, sys
sys.path.insert(0, 'engine/tools')
import youtube_upload as yt

# Summer (EDT = UTC-4): 2026-07-10 15:00 UTC is 11:00 AM EDT -> next slot is 5:00 PM EDT = 21:00Z
s1, l1 = yt.next_publish_slot(now_utc=dt.datetime(2026, 7, 10, 15, 0, tzinfo=dt.timezone.utc), booked_utc=set())
# If 21:00Z is already booked -> next slot is 8:00 PM EDT = 00:00Z next day
s2, l2 = yt.next_publish_slot(now_utc=dt.datetime(2026, 7, 10, 15, 0, tzinfo=dt.timezone.utc), booked_utc={s1})
# Winter (EST = UTC-5): 2026-12-01 15:00 UTC is 10:00 AM EST -> next slot is 5:00 PM EST = 22:00Z
s3, l3 = yt.next_publish_slot(now_utc=dt.datetime(2026, 12, 1, 15, 0, tzinfo=dt.timezone.utc), booked_utc=set())
print(json.dumps([s1, s2, s3]))
`);
  const [s1, s2, s3] = JSON.parse(out);
  assert.equal(s1, '2026-07-10T21:00:00Z');
  assert.equal(s2, '2026-07-11T00:00:00Z');
  assert.equal(s3, '2026-12-01T22:00:00Z');
});

test('metadata builder enforces truthful title, #shorts + genre, 10-12 tags, category 1, madeForKids=false', () => {
  const out = runPy(`
import json, pathlib, sys
sys.path.insert(0, 'engine/tools')
import youtube_upload as yt

script = json.loads(pathlib.Path('episodes/test-vault-heist-60s/script.json').read_text(encoding='utf-8'))
body = yt.build_metadata(script, '2026-12-01T22:00:00Z')
errs = yt.validate_metadata(body, script)
bad = yt.build_metadata(script, '2026-12-01T22:00:00Z', override_title='100% REAL GONE WRONG YOU WONT BELIEVE')
bad_errs = yt.validate_metadata(bad, script)
print(json.dumps({'body': body, 'errs': errs, 'bad_errs': bad_errs}))
`);
  const res = JSON.parse(out);
  assert.deepEqual(res.errs, []);
  assert.equal(res.body.snippet.categoryId, '1');
  assert.equal(res.body.status.privacyStatus, 'private');
  assert.equal(res.body.status.selfDeclaredMadeForKids, false);
  assert.ok(res.body.snippet.tags.length >= 10 && res.body.snippet.tags.length <= 12);
  assert.match(res.body.snippet.description.toLowerCase(), /#shorts/);
  assert.ok(res.bad_errs.length >= 1, 'should reject misleading clickbait titles');
});

test('OAuth token storage refuses paths inside the repo and .gitignore blocks secrets', () => {
  const out = runPy(`
import os, sys
sys.path.insert(0, 'engine/tools')
import youtube_upload as yt

default_dir = str(yt.get_secrets_dir())
os.environ['YOUTUBE_SECRETS_DIR'] = os.path.abspath('.')
rejected = False
try:
    yt.get_secrets_dir()
except ValueError:
    rejected = True
print(default_dir + '|' + str(rejected))
`);
  const [defaultDir, rejected] = out.split('|');
  assert.ok(!defaultDir.toLowerCase().startsWith(ROOT.toLowerCase()), 'default secrets dir must be outside repo');
  assert.equal(rejected, 'True', 'must refuse storing tokens inside repo');

  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(gi, /client_secret/);
  assert.match(gi, /token/);
  assert.match(gi, /\.env/);
});

test('uguu.se and Zapier upload steps are completely removed from engine tools and desc.md', () => {
  const desc = fs.readFileSync(path.join(ROOT, 'desc.md'), 'utf8');
  assert.doesNotMatch(desc, /uguu\.se/i);
  assert.doesNotMatch(desc, /youtube_upload_video/i);
  assert.doesNotMatch(desc, /Zapier MCP/i);

  const toolsDir = path.join(ROOT, 'engine', 'tools');
  for (const f of fs.readdirSync(toolsDir)) {
    const full = path.join(toolsDir, f);
    if (!fs.statSync(full).isFile()) continue;
    const content = fs.readFileSync(full, 'utf8');
    assert.doesNotMatch(content, /https?:\/\/uguu\.se/i, `${f} must not call uguu.se`);
    assert.doesNotMatch(content, /youtube_upload_video/i, `${f} must not call Zapier upload`);
  }
});
