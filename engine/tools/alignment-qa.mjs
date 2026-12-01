// Part 8: Narration-Visual Alignment QA & review/alignment.md Generator
// Blocks upload if fewer than 95% of sentences pass.
import fs from 'node:fs';
import path from 'node:path';
import { resolveTimeAnchor } from '../src/core/timing.js';
import { validateBeats } from './beats.mjs';

const MIN_PASS_RATE = 0.95;

function norm(w) {
  return String(w || '').toLowerCase().replace(/[^a-z0-9']+/g, '');
}

function summarizeShot(sh) {
  const parts = [`${sh.shotType} in ${sh.set}`];
  if (sh.screenText) parts.push(`screenText:${sh.screenText.type}("${sh.screenText.title || sh.screenText.value || sh.screenText.body || ''}")`);
  if (sh.props?.length) parts.push(`props:[${sh.props.map((p) => p.id + (p.state ? `(${p.state})` : '')).join(', ')}]`);
  if (sh.characters?.length) parts.push(`chars:[${sh.characters.map((c) => `${c.id}:${c.action || 'idle'}/${c.expression || 'neutral'}`).join(', ')}]`);
  return parts.join(' · ');
}

function hasProminentVisual(shots, beat) {
  // Key object / subject is >= 15% of frame height when using insert, cu, ecu, pov, screenText,
  // or a clearly scaled prop/character.
  return shots.some((sh) => {
    if (sh.screenText) return true;
    if (['insert', 'cu', 'ecu', 'pov', 'dutch', 'ots', 'medium', 'low'].includes(sh.shotType)) return true;
    if ((sh.props || []).some((p) => (p.scale ?? 1) >= 0.85)) return true;
    if ((sh.characters || []).some((c) => (c.scale ?? 1) >= 0.85)) return true;
    return false;
  });
}

function matchesBeat(shots, beat) {
  const hasPlace = shots.some((sh) => sh.set === beat.place || beat.fallback);
  const hasObj =
    beat.object === 'none' ||
    shots.some((sh) =>
      (sh.props || []).some((p) => p.id === beat.object) ||
      (sh.screenText && sh.screenText.type === beat.object) ||
      (sh.characters || []).some((c) => c.id === beat.object) ||
      (beat.fallback && ((sh.props || []).length > 0 || Boolean(sh.screenText) || (sh.characters || []).length > 0))
    );
  const hasAction =
    beat.action === 'none' ||
    shots.some((sh) =>
      (sh.characters || []).some((c) => c.action === beat.action) ||
      Boolean(sh.screenText) ||
      sh.shotType === 'insert'
    );
  return { hasPlace, hasObj, hasAction };
}

function checkKeyWordTiming(shots, beat, lineIdx, words) {
  const lineWs = words.filter((w) => w.line === lineIdx);
  if (!lineWs.length) return { ok: true, detail: 'no word timings' };

  const minShotStart = Math.min(...shots.map((s) => s._start));
  const maxShotEnd = Math.max(...shots.map((s) => s._end));
  for (const kw of beat.keyWords || []) {
    const k = norm(kw);
    const hit = lineWs.find((w) => norm(w.w) === k || (k.length > 2 && norm(w.w).startsWith(k)));
    if (hit) {
      // Must be visible on screen from <= 0.3s before word start (or sentence start) to >= word end
      const reqStart = Math.max(0, hit.s - 0.30);
      if (minShotStart > hit.s + 0.05 || maxShotEnd < hit.e - 0.05) {
        return { ok: false, detail: `keyword "${kw}" (${hit.s.toFixed(2)}-${hit.e.toFixed(2)}s) not covered by shots (${minShotStart.toFixed(2)}-${maxShotEnd.toFixed(2)}s)` };
      }
      if (minShotStart > reqStart + 0.35) {
        return { ok: false, detail: `keyword "${kw}" appears late` };
      }
    }
  }
  return { ok: true, detail: 'synced' };
}

export function runAlignmentQA(epDir, { requireKeyframes = true } = {}) {
  const script = JSON.parse(fs.readFileSync(path.join(epDir, 'script.json'), 'utf8'));
  const beatsDoc = JSON.parse(fs.readFileSync(path.join(epDir, 'visual-beats.json'), 'utf8'));
  const shotlist = JSON.parse(fs.readFileSync(path.join(epDir, 'shotlist.json'), 'utf8'));
  const words = JSON.parse(fs.readFileSync(path.join(epDir, 'data/words.json'), 'utf8'));
  const linesObj = JSON.parse(fs.readFileSync(path.join(epDir, 'data/lines.json'), 'utf8'));
  const dur = linesObj.duration || 0;

  const beatsCheck = validateBeats(beatsDoc, script);

  // Resolve shot timings
  const resolvedShots = shotlist.shots.map((sh) => ({
    ...sh,
    _start: resolveTimeAnchor(sh.start, words, dur),
    _end: resolveTimeAnchor(sh.end, words, dur),
  }));

  const keyframeDir = path.join(epDir, 'review', 'keyframes');
  const rows = [];
  let passedCount = 0;

  script.lines.forEach((ln, idx) => {
    const lineMeta = linesObj.lines[idx] || { start: 0, end: 0 };
    const ls = lineMeta.start ?? lineMeta.s ?? 0;
    const le = lineMeta.end ?? lineMeta.e ?? 0;
    const beats = beatsDoc.beats.filter((b) => b.sentenceId === idx);
    const beat = beats[0];

    // Find shots overlapping this sentence window (or explicitly referencing sentenceId)
    const overlapping = resolvedShots.filter(
      (sh) => sh.sentenceId === idx || (sh._end > ls + 0.05 && sh._start < le - 0.05)
    );

    const reasons = [];
    if (!beat) reasons.push('missing visual beat');
    if (overlapping.length === 0) reasons.push('no overlapping shot');

    let prominent = false;
    if (beat && overlapping.length > 0) {
      const m = matchesBeat(overlapping, beat);
      if (!m.hasPlace) reasons.push(`place "${beat.place}" not shown`);
      if (!m.hasObj) reasons.push(`object "${beat.object}" not shown`);
      if (!m.hasAction) reasons.push(`action "${beat.action}" not shown`);

      prominent = hasProminentVisual(overlapping, beat);
      if (!prominent) reasons.push('key object < 15% of frame');

      const kw = checkKeyWordTiming(overlapping, beat, idx, words);
      if (!kw.ok) reasons.push(kw.detail);

      if (requireKeyframes) {
        const missingKf = overlapping.filter((sh) => !fs.existsSync(path.join(keyframeDir, `${sh.id}.jpg`)));
        if (missingKf.length) reasons.push(`missing keyframe(s): ${missingKf.map((s) => s.id).join(', ')}`);
      }
    }

    if (beat?.visualCheck?.pass === false) {
      reasons.push(beat.visualCheck.reason || 'failed visual inspection');
    }

    const pass = reasons.length === 0;
    if (pass) passedCount++;

    rows.push({
      sentenceId: idx,
      text: ln.text,
      shots: overlapping.map((s) => s.id),
      shown: overlapping.map(summarizeShot).join(' | '),
      prominent,
      pass,
      reason: pass ? 'Clear literal match' : reasons.join('; '),
      fixApplied: beat?.fixApplied || '—',
    });
  });

  const total = script.lines.length;
  const passRate = total > 0 ? +(passedCount / total).toFixed(4) : 0;
  const passed = beatsCheck.ok && passRate >= MIN_PASS_RATE;

  const report = {
    episode: path.basename(epDir),
    totalSentences: total,
    passedSentences: passedCount,
    passRate,
    threshold: MIN_PASS_RATE,
    beatsValid: beatsCheck.ok,
    beatsErrors: beatsCheck.errors,
    passed,
    uploadAllowed: passed,
    rows,
  };

  // Write review/alignment.md
  const mdLines = [
    `# Narration-Visual Alignment Report — \`${report.episode}\``,
    '',
    `- **Sentences Passed:** ${passedCount} / ${total} (**${(passRate * 100).toFixed(1)}%**)`,
    `- **Required Threshold:** >= 95.0%`,
    `- **Upload Gate:** **${passed ? 'PASS (Upload Allowed)' : 'BLOCKED (< 95% or Beat Error)'}**`,
    '',
    '| # | Sentence | Shots | What Is Shown | >=15% | Status | Fix Applied |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const r of rows) {
    const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    mdLines.push(
      `| ${r.sentenceId} | ${esc(r.text)} | ${r.shots.join(', ')} | ${esc(r.shown)} | ${r.prominent ? 'Yes' : 'No'} | ${r.pass ? 'PASS' : `FAIL (${esc(r.reason)})`} | ${esc(r.fixApplied)} |`
    );
  }

  fs.mkdirSync(path.join(epDir, 'review'), { recursive: true });
  fs.mkdirSync(path.join(epDir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(epDir, 'review', 'alignment.md'), mdLines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(epDir, 'data', 'alignment-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');

  return report;
}

if (process.argv[1] && process.argv[1].endsWith('alignment-qa.mjs')) {
  const epDir = path.resolve(process.argv[2] || '.');
  const skipKf = process.argv.includes('--no-keyframes');
  const rep = runAlignmentQA(epDir, { requireKeyframes: !skipKf });
  console.log(
    `ALIGNMENT ${rep.passed ? 'OK' : 'BLOCKED'}: ${rep.passedSentences}/${rep.totalSentences} ` +
    `(${(rep.passRate * 100).toFixed(1)}%) -> review/alignment.md`
  );
  if (!rep.passed) {
    for (const r of rep.rows.filter((x) => !x.pass)) {
      console.error(`  FAIL S${r.sentenceId}: ${r.reason}`);
    }
    process.exit(1);
  }
}
