// Part 8: Visual Beats Validator & Asset Backlog Helper
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CATALOG_PATH = path.join(ROOT, 'engine', 'catalog.json');
const BACKLOG_PATH = path.join(ROOT, 'docs', 'asset-backlog.md');

export function loadCatalog(catalogPath = CATALOG_PATH) {
  return JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
}

export function validateBeats(beatsDoc, script, catalog = loadCatalog()) {
  const errors = [];
  const missingAssets = [];

  if (!beatsDoc || !Array.isArray(beatsDoc.beats) || beatsDoc.beats.length === 0) {
    return { ok: false, errors: ['visual-beats.json must have a non-empty beats array'], missingAssets };
  }

  const lines = script?.lines || [];
  const covered = new Set();

  beatsDoc.beats.forEach((b, i) => {
    const tag = `beat[${i}] (S${b.sentenceId})`;
    if (typeof b.sentenceId !== 'number' || b.sentenceId < 0 || b.sentenceId >= lines.length) {
      errors.push(`${tag}: invalid sentenceId ${b.sentenceId} (script has ${lines.length} sentences)`);
    } else {
      covered.add(b.sentenceId);
    }

    for (const field of ['subject', 'action', 'object', 'place', 'emotion']) {
      if (b[field] === undefined || b[field] === null || String(b[field]).trim() === '') {
        errors.push(`${tag}: missing required field "${field}"`);
      }
    }
    if (!Array.isArray(b.keyWords) || b.keyWords.length === 0) {
      errors.push(`${tag}: keyWords must be a non-empty array`);
    }

    // Check catalog mapping
    if (b.place && !catalog.sets.includes(b.place)) {
      if (!b.fallback) errors.push(`${tag}: place "${b.place}" not in catalog.sets and no fallback given`);
      else missingAssets.push({ asset: b.place, category: 'set', fallback: b.fallback });
    }
    if (b.action && b.action !== 'none' && !catalog.actions.includes(b.action)) {
      if (!b.fallback) errors.push(`${tag}: action "${b.action}" not in catalog.actions and no fallback given`);
      else missingAssets.push({ asset: b.action, category: 'action', fallback: b.fallback });
    }
    if (b.emotion && b.emotion !== 'none' && !catalog.expressions.includes(b.emotion)) {
      if (!b.fallback) errors.push(`${tag}: emotion "${b.emotion}" not in catalog.expressions and no fallback given`);
      else missingAssets.push({ asset: b.emotion, category: 'expression', fallback: b.fallback });
    }

    const obj = b.object;
    const isKnownObj =
      obj === 'none' ||
      catalog.props.includes(obj) ||
      catalog.screenTextTypes.includes(obj) ||
      catalog.characters.includes(obj);

    if (obj && !isKnownObj) {
      if (!b.fallback) {
        errors.push(`${tag}: object "${obj}" not in catalog props/screenTextTypes and no fallback given`);
      } else {
        missingAssets.push({ asset: obj, category: 'prop', fallback: b.fallback });
      }
    }
  });

  // Every sentence in script.json needs >= 1 beat
  for (let i = 0; i < lines.length; i++) {
    if (!covered.has(i)) {
      errors.push(`sentence[${i}] ("${lines[i].text}") has no visual beat`);
    }
  }

  return { ok: errors.length === 0, errors, missingAssets };
}

export function logMissingToBacklog(missingAssets, episodeSlug, backlogPath = BACKLOG_PATH) {
  if (!missingAssets.length) return 0;
  let content = fs.existsSync(backlogPath)
    ? fs.readFileSync(backlogPath, 'utf8')
    : '# Engine Asset Backlog (Part 8)\n\n## Open Requests\n\n| Requested Asset | Category | Episode(s) | Fallback Used | Count |\n| --- | --- | --- | --- | --- |\n';

  let added = 0;
  for (const m of missingAssets) {
    const marker = `| \`${m.asset}\` |`;
    if (!content.includes(marker)) {
      content += `| \`${m.asset}\` | \`${m.category}\` | \`${episodeSlug}\` | ${m.fallback} | 1 |\n`;
      added++;
    }
  }
  if (added > 0) fs.writeFileSync(backlogPath, content, 'utf8');
  return added;
}

if (process.argv[1] && process.argv[1].endsWith('beats.mjs')) {
  const epDir = path.resolve(process.argv[2] || '.');
  const script = JSON.parse(fs.readFileSync(path.join(epDir, 'script.json'), 'utf8'));
  const beatsDoc = JSON.parse(fs.readFileSync(path.join(epDir, 'visual-beats.json'), 'utf8'));
  const res = validateBeats(beatsDoc, script);
  if (!res.ok) {
    console.error('BEATS VALIDATION FAILED:\n - ' + res.errors.join('\n - '));
    process.exit(1);
  }
  if (res.missingAssets.length) {
    logMissingToBacklog(res.missingAssets, path.basename(epDir));
  }
  console.log(`BEATS OK: ${beatsDoc.beats.length} beats covering ${script.lines.length}/${script.lines.length} sentences (${res.missingAssets.length} fallback assets logged)`);
}
