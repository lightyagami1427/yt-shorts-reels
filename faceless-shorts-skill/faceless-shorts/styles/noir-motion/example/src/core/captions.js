// Editorial Hybrid Kinetic Caption Engine
// - True per-word karaoke sync driven by Whisper word timestamps (data/words.json)
// - Active word snaps in with damped spring physics + razor-sharp animated pill highlight
// - Supports inline style tokens in script.json "caps":
//     *WORD  -> Gold highlight pill (editorial emphasis)
//     !WORD  -> Crimson highlight pill (danger / shock / loss)
//     +WORD  -> Emerald highlight pill (money / growth / verified)
//     ~word  -> Italic Serif (Caladea) editorial accent
// - Supports line.mode === "hero" to suppress bottom captions during full-screen kinetic titles
import { ctx, W, C, clamp, lerp, spring, expoOut, rr } from './lib.js';
import { T, lineWords } from './timing.js';

export const CAP = { y: 1525, size: 78, maxW: 920 };
let caps = [];

const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');

function parseToken(raw) {
  let style = 'normal'; // normal | gold | crimson | emerald
  let serif = false;
  let txt = raw;
  while (txt.length > 1) {
    if (txt.startsWith('*')) { style = 'gold'; txt = txt.slice(1); }
    else if (txt.startsWith('!')) { style = 'crimson'; txt = txt.slice(1); }
    else if (txt.startsWith('+')) { style = 'emerald'; txt = txt.slice(1); }
    else if (txt.startsWith('~')) { serif = true; txt = txt.slice(1); }
    else break;
  }
  return { txt, style, serif };
}

function autoChunks(text) {
  const ws = text.split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < ws.length;) {
    const rem = ws.length - i;
    const n = rem === 4 ? 2 : Math.min(3, rem);
    out.push(ws.slice(i, i + n).join(' '));
    i += n;
  }
  return out;
}

export function buildCaptions(script) {
  caps = [];
  script.lines.forEach((ln, i) => {
    if (ln.mode === 'hero') return; // Full-screen kinetic hero shot owns typography
    const chunks = (ln.caps ? ln.caps.split('|') : autoChunks(ln.text)).map((s) => s.trim()).filter(Boolean);
    const ws = lineWords(i);
    if (!ws.length) return;
    let cursor = 0;

    chunks.forEach((chunkStr, j) => {
      const tokens = chunkStr.split(/\s+/).filter(Boolean).map(parseToken);
      const words = tokens.map((tok, ti) => {
        const clean = norm(tok.txt);
        // Match against spoken words sequentially
        let idx = ws.findIndex((w, k) => k >= cursor && clean && (norm(w.w) === clean || (clean.length > 2 && norm(w.w).startsWith(clean))));
        if (idx < 0) idx = Math.min(ws.length - 1, cursor);
        cursor = Math.min(ws.length - 1, idx + 1);
        return {
          ...tok,
          s: ws[idx].s,
          e: ws[idx].e,
        };
      });
      const chunkStart = Math.max(0, words[0].s - 0.04);
      caps.push({ line: i, s: chunkStart, words });
    });
  });

  caps.forEach((c, k) => {
    const next = caps[k + 1];
    const lineEnd = T.lines[c.line].end;
    const lastWordEnd = c.words[c.words.length - 1].e;
    const naturalEnd = Math.max(lineEnd, lastWordEnd) + 0.14;
    c.e = next ? Math.min(next.s, naturalEnd + 0.30) : Math.min(T.dur, naturalEnd);
    // Ensure word end times flow cleanly to the next word within the chunk
    c.words.forEach((w, wi) => {
      const nw = c.words[wi + 1];
      w.activeEnd = nw ? nw.s : c.e;
    });
  });

  return caps;
}

export const captionList = () => caps;

function wordFont(w, size) {
  return w.serif ? `italic 700 ${Math.round(size * 1.08)}px Caladea` : `900 ${size}px Inter`;
}

export function drawCaption(t) {
  const c = caps.find((x) => t >= x.s && t < x.e);
  if (!c) return;

  const lt = t - c.s;
  const size = CAP.size;
  const sp = size * 0.30;

  // Measure each word with its own editorial font
  c.words.forEach((w) => {
    ctx.font = wordFont(w, size);
    ctx.letterSpacing = w.serif ? '0px' : '-1.5px';
    w.w = ctx.measureText(w.txt).width;
  });

  const rowW = (ws) => ws.reduce((a, w) => a + w.w, 0) + sp * Math.max(0, ws.length - 1);
  let rows = [c.words];
  if (rowW(c.words) > CAP.maxW && c.words.length > 1) {
    let best = null;
    for (let i = 1; i < c.words.length; i++) {
      const a = c.words.slice(0, i), b = c.words.slice(i);
      const m = Math.max(rowW(a), rowW(b));
      if (!best || m < best.m) best = { m, rows: [a, b] };
    }
    rows = best.rows;
  }

  const maxRow = Math.max(...rows.map(rowW));
  const fit = Math.min(1, CAP.maxW / maxRow);
  const enterP = spring(lt, 340, 24);
  const slideY = (1 - expoOut(clamp(lt / 0.14))) * 26;

  // Crisp subtle dark editorial backing bar for guaranteed legibility over busy graphics
  const lh = size * 1.24;
  const totalH = rows.length * lh + 26;
  const boxW = maxRow * fit + 68;

  ctx.save();
  ctx.translate(W / 2, CAP.y + slideY);
  ctx.scale(lerp(0.92, 1, enterP), lerp(0.92, 1, enterP));

  // Crisp matte pill container (zero blur!)
  ctx.fillStyle = 'rgba(8, 9, 12, 0.88)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  rr(-boxW / 2, -totalH / 2, boxW, totalH, 16);
  ctx.fill();
  ctx.stroke();

  // Scale inner text cleanly
  ctx.scale(fit, fit);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const y0 = -((rows.length - 1) * lh) / 2;

  rows.forEach((row, ri) => {
    let x = -rowW(row) / 2;
    const y = y0 + ri * lh;

    row.forEach((w, wi) => {
      const isActive = t >= w.s - 0.03 && t < w.activeEnd;
      const isSpoken = t >= w.activeEnd;
      const wordAge = t - (w.s - 0.03);
      const pop = isActive ? spring(wordAge, 420, 20) : 1;
      const sc = isActive ? lerp(0.92, 1.07, pop) : 1;
      const cx = x + w.w / 2;

      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(sc, sc);

      ctx.font = wordFont(w, size);
      ctx.letterSpacing = w.serif ? '0px' : '-1.5px';

      // Active highlight pill behind the spoken word
      const accentBg =
        w.style === 'crimson' ? C.crimson :
        w.style === 'emerald' ? C.emerald :
        w.style === 'gold' ? C.gold :
        C.gold;

      const hasPermanentAccent = w.style !== 'normal';

      if (isActive) {
        const px = 16, py = 8;
        const pw = w.w + px * 2;
        const ph = size * 1.04 + py;
        ctx.fillStyle = accentBg;
        rr(-pw / 2, -ph / 2, pw, ph, 10);
        ctx.fill();
        ctx.fillStyle = w.style === 'crimson' ? C.white : C.ink;
        ctx.fillText(w.txt, -w.w / 2, 2);
      } else {
        // Unspoken = muted silver; Spoken = crisp white (or colored if token accent)
        if (isSpoken) {
          ctx.fillStyle = hasPermanentAccent ? accentBg : C.white;
        } else {
          ctx.fillStyle = hasPermanentAccent ? 'rgba(245, 183, 49, 0.55)' : 'rgba(247, 248, 250, 0.42)';
        }
        ctx.fillText(w.txt, -w.w / 2, 2);
      }

      ctx.restore();
      x += w.w + sp;
    });
  });

  ctx.letterSpacing = '0px';
  ctx.restore();
}
