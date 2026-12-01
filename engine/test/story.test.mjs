import test from 'node:test';
import assert from 'node:assert/strict';
import { critiqueStory } from '../tools/story-critic.mjs';
import { checkHistory } from '../tools/check-history.mjs';

const sampleGoodScript = () => ({
  title: 'Test Heist',
  speed: 1.14,
  storyMeta: {
    genre: 'heist-thriller',
    twistType: 'double-cross-loop',
    setting: 'vault',
    premise: 'A vault courier unlocks a gilded briefcase only to realize the stolen blueprint was his own trap.',
    cluesPlanted: ['The brass keycard already had his thumbprint', 'The security clock lagged by four minutes'],
    coldOpenCallback: 'Explains why the briefcase was already unlocked in line 0',
    rewatchLoop: 'Last line leads directly back into the opening line about the briefcase',
    criticScores: { hook: 9, curiosityEvery10s: 9, twistSurprise: 9, twistFairness: 8, callbackQuality: 9, clarity: 9 },
  },
  lines: [
    { beat: 'cold_open', text: 'The vault briefcase was already empty.' },
    { beat: 'setup', text: 'Ten minutes ago, a stranger paid me fifty thousand dollars in cash just to carry this locked case past midnight security and drop it on platform four without asking a single question.' },
    { beat: 'escalation_1', text: 'But when I swiped the brass keycard at the steel door, the scanner flashed my own employee ID, even though I had never stepped foot inside this bank before tonight.' },
    { beat: 'mini_twist_1', text: 'Then the hallway monitor flickered on, and the live camera feed showed me already standing inside the vault, calmly packing gold bars into the exact same case.' },
    { beat: 'escalation_2', text: 'Until the alarm siren screamed red across the corridor and a detective blocked the exit, shouting that my fingerprints were found on the broken security clock four minutes ago.' },
    { beat: 'false_resolution', text: 'I threw the briefcase open to prove my innocence, and for one breathless second the detective froze because there was nothing inside except a blank receipt.' },
    { beat: 'climax', text: 'Except the receipt had my signature dated tomorrow morning, and the detective slowly peeled off his badge while pulling a familiar brass keycard from his pocket.' },
    { beat: 'final_twist', text: 'Because I was never the courier — I hired myself to deliver the decoy while my twin walked out the front door with the real gold.' },
    { beat: 'button', text: 'Which is why, when I opened it...' },
  ],
});

test('story critic accepts a valid 180-250 word 9-beat script', () => {
  const res = critiqueStory(sampleGoodScript());
  assert.equal(res.ok, true, res.issues.join('; '));
});

test('story critic rejects short scripts, long hooks, missing beats, and low critic scores', () => {
  const bad = sampleGoodScript();
  bad.lines[0].text = 'This opening sentence is definitely way too long to hook mobile viewers effectively.';
  bad.storyMeta.criticScores.twistSurprise = 6;
  bad.lines.pop(); // remove button
  const res = critiqueStory(bad);
  assert.equal(res.ok, false);
  assert.ok(res.issues.some((i) => i.includes('first sentence')));
  assert.ok(res.issues.some((i) => i.includes('twistSurprise')));
  assert.ok(res.issues.some((i) => i.includes('button')));
});

test('history checker enforces genre, twistType, and setting rotation + premise uniqueness', () => {
  const past = [
    { slug: 'ep1', title: 'Lab', genre: 'sci-fi', twistType: 'simulation-reboot', setting: 'lab', premise: 'Elevator stops at floor zero revealing a glowing lab simulation.' },
  ];
  assert.equal(checkHistory({ slug: 'ep2', genre: 'heist', twistType: 'double-cross', setting: 'vault', premise: 'Bank vault courier discovers he robbed himself.' }, past).ok, true);
  assert.equal(checkHistory({ slug: 'ep2', genre: 'sci-fi', twistType: 'double-cross', setting: 'vault', premise: 'Different story.' }, past).ok, false);
  assert.equal(checkHistory({ slug: 'ep2', genre: 'heist', twistType: 'double-cross', setting: 'vault', premise: 'Elevator stops at floor zero revealing a glowing lab simulation reboot.' }, past).ok, false);
});
