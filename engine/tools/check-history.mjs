// Part 2: Anti-Repeat History Checker
// Ensures every new episode rotates genre, twistType, and setting, and never repeats a past premise.
import fs from 'node:fs';
import path from 'node:path';

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'of', 'for', 'with',
  'is', 'are', 'was', 'were', 'his', 'her', 'their', 'arin', 'into', 'from', 'that', 'when',
]);

function tokens(str) {
  return new Set(
    String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w))
  );
}

export function jaccard(aStr, bStr) {
  const a = tokens(aStr), b = tokens(bStr);
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

export function checkHistory(candidate, historyEpisodes = []) {
  const errors = [];
  if (!candidate?.genre || !candidate?.twistType || !candidate?.setting || !candidate?.premise) {
    return { ok: false, errors: ['candidate must include genre, twistType, setting, and premise'] };
  }

  const last = historyEpisodes[historyEpisodes.length - 1];
  if (last) {
    if (candidate.genre === last.genre) errors.push(`genre "${candidate.genre}" repeats the most recent episode (${last.slug})`);
    if (candidate.twistType === last.twistType) errors.push(`twistType "${candidate.twistType}" repeats the most recent episode (${last.slug})`);
    if (candidate.setting === last.setting) errors.push(`setting "${candidate.setting}" repeats the most recent episode (${last.slug})`);
  }

  for (const ep of historyEpisodes) {
    if (ep.slug === candidate.slug) continue;
    const sim = jaccard(candidate.premise, ep.premise);
    if (sim >= 0.45) {
      errors.push(`premise too similar (${(sim * 100).toFixed(0)}%) to past episode "${ep.title}" (${ep.slug})`);
    }
    if (ep.twistType === candidate.twistType && ep.setting === candidate.setting) {
      errors.push(`duplicates twistType "${ep.twistType}" + setting "${ep.setting}" of "${ep.slug}"`);
    }
  }

  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && process.argv[1].endsWith('check-history.mjs')) {
  const epDir = path.resolve(process.argv[2] || '.');
  const histPath = path.resolve(process.argv[3] || 'episodes/history.json');
  const script = JSON.parse(fs.readFileSync(path.join(epDir, 'script.json'), 'utf8'));
  const hist = JSON.parse(fs.readFileSync(histPath, 'utf8')).episodes || [];
  const meta = { slug: path.basename(epDir), title: script.title, ...(script.storyMeta || {}) };
  const res = checkHistory(meta, hist);
  if (!res.ok) {
    console.error('HISTORY CHECK FAILED:\n - ' + res.errors.join('\n - '));
    process.exit(1);
  }
  console.log(`HISTORY OK: fresh genre="${meta.genre}", twistType="${meta.twistType}", setting="${meta.setting}" (checked against ${hist.length} past episodes)`);
}
