// Automated Story Critic & Structural Validator
// Supports both:
//   1. Upgraded v2.0 45-60s Suspenseful 2D Short Film format (110-170 words, 5-part suspense arc,
//      cliché bans, protagonist objective/obstacle, foreshadowing clues, 10-point critic >= 8)
//   2. Legacy v1 60-90s 9-beat format (preserved for backward compatibility with older episodes/tests)
import fs from 'node:fs';
import path from 'node:path';

const LEGACY_REQUIRED_BEATS = [
  'cold_open', 'setup', 'escalation_1', 'mini_twist_1',
  'escalation_2', 'false_resolution', 'climax', 'final_twist', 'button',
];

const V2_REQUIRED_BEATS = ['hook', 'protagonist_objective', 'escalation', 'twist', 'ending'];
const V3_REQUIRED_BEATS = ['hook', 'world_rule', 'anomaly', 'turning_point', 'revelation', 'mic_drop'];

const V2_CRITIC_DIMS = [
  'immediateHook', 'firstWatchClarity', 'clearProtagonistObjective', 'logicalProgression',
  'escalatingSuspense', 'surprisingTwist', 'properForeshadowing', 'memorableEnding',
  'visualShowability', 'durationFit45to60s',
];

const BANNED_OPENERS = [
  /^\s*once\s+upon\s+a\s+time\b/i,
  /^\s*there\s+(was|were)\s+(a|an|one)\s+(man|woman|boy|girl|person|guy)\b/i,
  /^\s*let\s+me\s+tell\s+you\s+about\b/i,
  /^\s*in\s+a\s+world\s+where\b/i,
  /^\s*my\s+name\s+is\b/i,
];

const BANNED_ENDINGS = [
  /everything\s+went\s+back\s+to\s+normal/i,
  /happily\s+ever\s+after/i,
  /it\s+was\s+all\s+(just\s+)?a\s+dream/i,
];

const MOMENTUM_WORDS = /\b(but|then|until|except|because|instead|yet|suddenly|before)\b/i;

function isV2Script(script) {
  return script?.engineVersion === '2.0' || script?.format === 'suspense-45-60s';
}

function critiqueV2(script) {
  const issues = [];
  const lines = script?.lines || [];
  if (lines.length < 6) {
    return { ok: false, issues: ['v2 script must have at least 6 lines'], stats: {} };
  }

  const fullText = lines.map((l) => l.text).join(' ');
  const words = fullText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  if (wordCount < 110 || wordCount > 170) {
    issues.push(`wordCount is ${wordCount} (must be 110-170 words for 45-60s suspense short)`);
  }

  const firstLine = String(lines[0].text || '').trim();
  const firstSentence = firstLine.split(/[.!?]/)[0].trim();
  const firstWords = firstSentence.split(/\s+/).filter(Boolean).length;
  if (firstWords === 0 || firstWords > 12) {
    issues.push(`first sentence has ${firstWords} words (must be 1-12 words for 0-3s hook): "${firstSentence}"`);
  }
  for (const rx of BANNED_OPENERS) {
    if (rx.test(firstLine)) issues.push(`opening uses banned cliché: "${firstLine}"`);
  }

  const lastLine = String(lines[lines.length - 1].text || '').trim();
  for (const rx of BANNED_ENDINGS) {
    if (rx.test(lastLine)) issues.push(`ending uses banned generic cliché: "${lastLine}"`);
  }

  const beats = lines.map((l) => String(l.beat || '').toLowerCase());
  const seenBeats = new Set(beats);
  const isV3 = seenBeats.has('world_rule') || seenBeats.has('mic_drop');
  const reqBeats = isV3 ? V3_REQUIRED_BEATS : V2_REQUIRED_BEATS;
  for (const b of reqBeats) {
    if (!seenBeats.has(b)) issues.push(`missing required story beat: "${b}"`);
  }
  const escCount = beats.filter((b) => b.startsWith('escalation') || b === 'anomaly' || b === 'turning_point').length;
  if (escCount < 2) issues.push(`need at least 2 escalation beats (found ${escCount})`);

  const protag = script.protagonist || {};
  if (!protag.name || !protag.objective || !protag.obstacle) {
    issues.push('missing protagonist.name, protagonist.objective, or protagonist.obstacle');
  }

  const twist = script.twist || {};
  if (!twist.revelation) issues.push('missing twist.revelation');
  if (!Array.isArray(twist.foreshadowingClues) || twist.foreshadowingClues.length < 2) {
    issues.push('twist.foreshadowingClues must list at least 2 foreshadowed visual clues');
  }

  const momentumHits = lines.filter((l) => MOMENTUM_WORDS.test(l.text)).length;
  if (!isV3 && momentumHits < 3) issues.push(`only ${momentumHits} momentum connectors (need >= 3)`);

  if (/\broblox\b/i.test(fullText)) {
    issues.push('story contains Roblox reference; engine is general 2D cinematic animation');
  }

  const scores = (script.storyMeta || {}).criticScores || {};
  for (const d of V2_CRITIC_DIMS) {
    const val = scores[d];
    if (typeof val !== 'number' || val < 8) {
      issues.push(`critic score "${d}" is ${val ?? 'missing'} (must be >= 8)`);
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    stats: {
      engineVersion: '2.0',
      wordCount,
      lineCount: lines.length,
      firstSentenceWords: firstWords,
      momentumHits,
      speed: script.speed ?? 1.08,
    },
  };
}

export function critiqueStory(script) {
  if (isV2Script(script)) return critiqueV2(script);

  const issues = [];
  const lines = script?.lines || [];
  if (!lines.length) return { ok: false, issues: ['script.lines is empty'], stats: {} };

  const fullText = lines.map((l) => l.text).join(' ');
  const words = fullText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  if (wordCount < 180 || wordCount > 250) {
    issues.push(`wordCount is ${wordCount} (must be 180-250 for 60-90s Medium-Fast Short)`);
  }
  const speed = script.speed ?? 1.0;
  if (speed < 1.12 || speed > 1.16) {
    issues.push(`speed is ${speed} (must be 1.12-1.16)`);
  }

  const firstSentence = lines[0].text.split(/[.!?]/)[0].trim();
  const firstWords = firstSentence.split(/\s+/).filter(Boolean).length;
  if (firstWords > 9) {
    issues.push(`first sentence has ${firstWords} words (must be <= 9 words): "${firstSentence}"`);
  }

  const seenBeats = new Set(lines.map((l) => l.beat).filter(Boolean));
  for (const b of LEGACY_REQUIRED_BEATS) {
    if (!seenBeats.has(b)) issues.push(`missing required story beat: "${b}"`);
  }

  const momentumHits = lines.filter((l) => MOMENTUM_WORDS.test(l.text)).length;
  if (momentumHits < 5) {
    issues.push(`only ${momentumHits} momentum connectors (but/then/until/except/because) — need at least 5`);
  }

  const openers = lines.map((l) => (l.text.trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z]/g, ''));
  for (let i = 2; i < openers.length; i++) {
    if (openers[i] && openers[i] === openers[i - 1] && openers[i] === openers[i - 2]) {
      issues.push(`repeated sentence opener "${openers[i]}" 3 times in a row at line ${i}`);
    }
  }

  const meta = script.storyMeta || {};
  if (!Array.isArray(meta.cluesPlanted) || meta.cluesPlanted.length < 2) {
    issues.push('storyMeta.cluesPlanted must list at least 2 planted clues for twist fairness');
  }
  if (!meta.coldOpenCallback) issues.push('missing storyMeta.coldOpenCallback');
  if (!meta.rewatchLoop) issues.push('missing storyMeta.rewatchLoop');

  const scores = meta.criticScores || {};
  const dims = ['hook', 'curiosityEvery10s', 'twistSurprise', 'twistFairness', 'callbackQuality', 'clarity'];
  for (const d of dims) {
    const val = scores[d];
    if (typeof val !== 'number' || val < 8) {
      issues.push(`critic score "${d}" is ${val ?? 'missing'} (must be >= 8)`);
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    stats: { wordCount, lineCount: lines.length, firstSentenceWords: firstWords, momentumHits, speed },
  };
}

if (process.argv[1] && process.argv[1].endsWith('story-critic.mjs')) {
  const epDir = path.resolve(process.argv[2] || '.');
  const script = JSON.parse(fs.readFileSync(path.join(epDir, 'script.json'), 'utf8'));
  const res = critiqueStory(script);
  if (!res.ok) {
    console.error('STORY CRITIC FAILED:\n - ' + res.issues.join('\n - '));
    process.exit(1);
  }
  console.log(`STORY CRITIC OK: ${res.stats.wordCount} words · ${res.stats.lineCount} lines · hook=${res.stats.firstSentenceWords}w · momentum=${res.stats.momentumHits} · speed=${res.stats.speed}`);
}
