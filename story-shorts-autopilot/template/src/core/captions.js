// Strict Thriller Subtitles:
// - Exact narration text, ONE consistent font (Inter 800), ONE consistent size (50px)
// - Crisp white text with subtle dark outline & shadow
// - Fixed bottom-center position (y = 1660) throughout the entire video
// - Shows ONLY the phrase currently being spoken, synced strictly to Whisper timestamps
// - Never appears before spoken, never disappears before finished
import { ctx, W, P } from './lib.js';
import { T, lineWords } from './timing.js';

export const SUB = { y: 1660, size: 50, maxW: 900 };
let subs = [];

const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');

export function buildCaptions(script) {
  subs = [];
  script.lines.forEach((ln, i) => {
    const chunks = (ln.caps ? ln.caps.split('|') : [ln.text]).map((s) => s.trim()).filter(Boolean);
    const ws = lineWords(i);
    if (!ws.length) return;
    let cursor = 0;

    chunks.forEach((chunkText) => {
      const toks = chunkText.split(/\s+/).filter(Boolean);
      let firstIdx = -1, lastIdx = -1;
      for (const tok of toks) {
        const clean = norm(tok);
        if (!clean) continue;
        let idx = ws.findIndex((w, k) => k >= cursor && (norm(w.w) === clean || (clean.length > 2 && norm(w.w).startsWith(clean))));
        if (idx < 0) idx = Math.min(ws.length - 1, cursor);
        if (firstIdx < 0) firstIdx = idx;
        lastIdx = idx;
        cursor = Math.min(ws.length - 1, idx + 1);
      }
      if (firstIdx < 0) { firstIdx = 0; lastIdx = ws.length - 1; }
      const s = ws[firstIdx].s;
      const e = ws[lastIdx].e + 0.08; // hold 80ms after final syllable finishes
      subs.push({ line: i, s, e, text: chunkText });
    });
  });

  // Prevent overlap between consecutive chunks while never cutting off early
  for (let i = 0; i < subs.length - 1; i++) {
    if (subs[i].e > subs[i + 1].s) subs[i].e = subs[i + 1].s;
  }
  return subs;
}

export const captionList = () => subs;

function wrapLines(text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(test).width > maxW) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawCaption(t) {
  const c = subs.find((x) => t >= x.s && t < x.e);
  if (!c) return;

  ctx.save();
  ctx.font = `800 ${SUB.size}px Inter`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const lines = wrapLines(c.text, SUB.maxW);
  const lh = SUB.size * 1.28;
  const y0 = SUB.y - ((lines.length - 1) * lh) / 2;

  lines.forEach((ln, idx) => {
    const y = y0 + idx * lh;
    // Crisp dark drop shadow (zero blur)
    ctx.fillStyle = 'rgba(4, 7, 13, 0.85)';
    ctx.fillText(ln, W / 2 + 3, y + 4);
    // Subtle dark outline for high contrast on every background
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(7, 10, 16, 0.92)';
    ctx.strokeText(ln, W / 2, y);
    // Clean white subtitle text
    ctx.fillStyle = P.white;
    ctx.fillText(ln, W / 2, y);
  });

  ctx.restore();
}
