// Part 4 Kinetic Neon Captions:
// - Bold white word-by-word captions with spring pop-bounce on active spoken word
// - Keywords glow in the episode's genre neon accent colour
// - Auto-reposition away from faces (shifts cleanly lower on CU/ECU close-ups)
import { ctx, W, clamp, lerp, ease, rr } from './lib.js';
import { lineWords } from './timing.js';

export const SUB = { y: 1655, size: 58, maxW: 920 };
let subs = [];
const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'of', 'for', 'with', 'was', 'is', 'it', 'my', 'i', 'me', 'he', 'she', 'his', 'her', 'into', 'this', 'that', 'one']);

export function buildCaptions(script) {
  subs = [];
  script.lines.forEach((ln, i) => {
    const ws = lineWords(i);
    if (!ws.length) return;

    // Collect any explicit *keyword highlights hinted in ln.caps
    const explicitSet = new Set();
    if (ln.caps) {
      for (const tok of ln.caps.split(/[\s|]+/)) {
        if (tok.startsWith('*')) explicitSet.add(norm(tok.slice(1)));
      }
    }

    // ALWAYS render 100% of spoken words verbatim from words.json in snappy 3-word chunks
    const CHUNK = 3;
    for (let k = 0; k < ws.length; k += CHUNK) {
      // Avoid leaving a lonely 1-word orphan at the end of a line
      const remaining = ws.length - k;
      const take = remaining === 4 ? 2 : Math.min(CHUNK, remaining);
      const slice = ws.slice(k, k + take);
      if (remaining === 4) {
        // handled cleanly as 2 + 2 by adjusting loop step below
      }
      const words = slice.map((w) => ({
        txt: String(w.w).toUpperCase(),
        s: w.s,
        e: w.e,
        hi: explicitSet.has(norm(w.w)),
      }));

      // Auto-pick the strongest keyword in the chunk to glow in the episode's neon accent colour
      if (!words.some((w) => w.hi) && words.length > 0) {
        let best = 0;
        words.forEach((w, idx) => {
          const score = (STOP.has(norm(w.txt)) ? 0 : 10) + norm(w.txt).length;
          const bScore = (STOP.has(norm(words[best].txt)) ? 0 : 10) + norm(words[best].txt).length;
          if (score > bScore) best = idx;
        });
        words[best].hi = true;
      }

      const nextW = ws[k + take];
      const chunkEnd = nextW ? nextW.s : words[words.length - 1].e + 0.14;
      subs.push({ line: i, s: words[0].s, e: chunkEnd, words });
      if (take !== CHUNK) k -= (CHUNK - take);
    }
  });

  for (let i = 0; i < subs.length - 1; i++) {
    if (subs[i].e > subs[i + 1].s) subs[i].e = subs[i + 1].s;
  }
  subs.forEach((c) => {
    c.words.forEach((w, wi) => { w.activeEnd = c.words[wi + 1] ? c.words[wi + 1].s : c.e; });
  });
  return subs;
}

export const captionList = () => subs.map((c) => ({ s: c.s, e: c.e, text: c.words.map((w) => w.txt).join(' ') }));

export function drawCaption(t, pal = { accent: '#FFD426', glow: '#FFF099' }, shotType = 'medium') {
  const c = subs.find((x) => t >= x.s && t < x.e);
  if (!c) return;

  // Auto-reposition safely below face zone on CU/ECU close-ups
  const baseY = (shotType === 'cu' || shotType === 'ecu') ? 1710 : SUB.y;
  const size = SUB.size;
  const sp = size * 0.46;

  ctx.save();
  ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;
  c.words.forEach((w) => { w.w = ctx.measureText(w.txt).width; });
  const rowW = (ws) => ws.reduce((a, w) => a + w.w, 0) + sp * Math.max(0, ws.length - 1);

  let rows = [c.words];
  if (rowW(c.words) > SUB.maxW && c.words.length > 1) {
    let best = null;
    for (let i = 1; i < c.words.length; i++) {
      const a = c.words.slice(0, i), b = c.words.slice(i), m = Math.max(rowW(a), rowW(b));
      if (!best || m < best.m) best = { m, rows: [a, b] };
    }
    rows = best.rows;
  }

  const fit = Math.min(1, SUB.maxW / Math.max(...rows.map(rowW)));
  const enter = ease('spring', clamp((t - c.s) / 0.18));
  ctx.translate(W / 2, baseY);
  ctx.scale(lerp(0.92, 1, enter) * fit, lerp(0.92, 1, enter) * fit);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';

  const lh = size * 1.28;
  const y0 = -((rows.length - 1) * lh) / 2;

  rows.forEach((row, ri) => {
    let x = -rowW(row) / 2;
    const y = y0 + ri * lh;
    row.forEach((w) => {
      const isActive = t >= w.s - 0.02 && t < w.activeEnd;
      const pop = isActive ? ease('spring', clamp((t - w.s + 0.02) / 0.16)) : 1;
      const sc = isActive ? lerp(0.95, 1.09, pop) : 1;
      const cx = x + w.w / 2;

      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(sc, sc);
      ctx.font = `900 ${size}px Inter, system-ui, sans-serif`;

      // Crisp dark comic outline
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(5, 7, 14, 0.96)';
      ctx.strokeText(w.txt, -w.w / 2, 0);

      // Clean neon glow on keywords and active word (no stroke bloat)
      if (w.hi || isActive) {
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = isActive ? 22 : 12;
      }

      ctx.fillStyle = w.hi ? pal.accent : (isActive ? '#FFFFFF' : 'rgba(242, 245, 250, 0.90)');
      ctx.fillText(w.txt, -w.w / 2, 0);
      ctx.restore();
      x += w.w + sp;
    });
  });

  ctx.restore();
}
