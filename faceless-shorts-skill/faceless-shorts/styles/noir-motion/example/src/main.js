// Boot & Frame-Exact Renderer with Zero-Blur Dual-Canvas Transition Compositing
import { W, H, setCtx, ctx, clamp, C, drawFilmGrain } from './core/lib.js';
import { T, loadTiming } from './core/timing.js';
import { buildCaptions, drawCaption, captionList } from './core/captions.js';
import { compositeTransition } from './core/transitions.js';
import { buildShots } from './shots.js';

const mainCv = document.getElementById('cv');
const mainCtx = mainCv.getContext('2d');

// Dual offscreen canvases for razor-sharp zero-blur transitions
const cvA = document.createElement('canvas'); cvA.width = W; cvA.height = H;
const ctxA = cvA.getContext('2d');
const cvB = document.createElement('canvas'); cvB.width = W; cvB.height = H;
const ctxB = cvB.getContext('2d');

const OP = (window.OP = { ready: false });

function renderShotTo(targetCtx, sh, t, nextAt) {
  setCtx(targetCtx);
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalAlpha = 1;
  targetCtx.letterSpacing = '0px';
  const d = Math.max(0.05, nextAt - sh.at);
  const lt = t - sh.at;
  targetCtx.save();
  sh.draw(lt, d, t);
  targetCtx.restore();
}

function draw(t) {
  t = clamp(t, 0, T.dur - 1e-4);
  const S = OP._shots;
  let i = S.length - 1;
  while (i > 0 && S[i].at > t) i--;
  const sh = S[i];
  const nextAt = i < S.length - 1 ? S[i + 1].at : T.dur;
  const lt = t - sh.at;

  // Check if we're inside an incoming transition window from shot i-1 -> shot i
  const tr = i > 0 && sh.trans ? sh.trans : null;
  const trDur = tr ? (tr.dur ?? 0.28) : 0;

  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.globalAlpha = 1;

  if (tr && lt >= 0 && lt < trDur) {
    const prev = S[i - 1];
    renderShotTo(ctxA, prev, t, sh.at + trDur);
    renderShotTo(ctxB, sh, t, nextAt);
    compositeTransition(mainCtx, cvA, cvB, lt / trDur, tr.type || 'wipe-right', tr.accent || C.gold);
  } else {
    renderShotTo(mainCtx, sh, t, nextAt);
  }

  // Global editorial layer on mainCtx
  setCtx(mainCtx);
  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.globalAlpha = 1;
  mainCtx.letterSpacing = '0px';

  // Crisp subtle 12fps monochrome film grain (zero blur)
  drawFilmGrain(t, 0.032);

  // Subtle top/bottom fade only on very start & end
  const fade = Math.min(clamp(t / 0.18), clamp((T.dur - t) / 0.35));
  if (fade < 1) {
    mainCtx.fillStyle = '#050608';
    mainCtx.globalAlpha = 1 - fade;
    mainCtx.fillRect(0, 0, W, H);
    mainCtx.globalAlpha = 1;
  }

  // Editorial Hybrid word-synced captions
  drawCaption(t);
}

(async () => {
  try {
    await Promise.all([
      document.fonts.load('900 100px Inter'),
      document.fonts.load('800 100px Inter'),
      document.fonts.load('italic 700 100px Caladea'),
      document.fonts.load('700 100px Caladea'),
      document.fonts.load('700 60px FreeMono'),
    ]);
    const script = await (await fetch('script.json', { cache: 'no-store' })).json();
    await loadTiming();
    buildCaptions(script);
    const { shots, cues } = buildShots();
    shots.sort((a, b) => a.at - b.at);
    OP._shots = shots;
    OP.script = script;
    OP.duration = () => T.dur;
    OP.draw = draw;
    OP.frame = (t, q = 0.94) => { draw(t); return mainCv.toDataURL('image/jpeg', q); };
    OP.shots = () => shots.map((s, i) => ({
      id: s.id,
      at: +s.at.toFixed(3),
      end: +(i < shots.length - 1 ? shots[i + 1].at : T.dur).toFixed(3),
      note: s.note || '',
    }));
    OP.captions = () => captionList().map((c) => ({
      s: +c.s.toFixed(3),
      e: +c.e.toFixed(3),
      text: c.words.map((w) => w.txt).join(' '),
    }));
    OP.cues = () => cues.slice().sort((a, b) => a.t - b.t);
    OP.ready = true;

    const q = new URLSearchParams(location.search);
    if (!q.has('capture')) {
      if (q.has('t')) draw(+q.get('t'));
      else {
        const audio = new Audio('data/mix.wav');
        let t0 = null;
        const btn = document.getElementById('play');
        btn.hidden = false;
        btn.onclick = () => {
          btn.hidden = true;
          t0 = performance.now();
          audio.currentTime = 0;
          audio.play().catch(() => {});
        };
        const loop = (now) => {
          const t = t0 == null ? 0 : (now - t0) / 1000;
          draw(t);
          if (t0 != null && t > T.dur) { t0 = null; btn.hidden = false; }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      }
    }
  } catch (e) {
    OP.bootError = String((e && e.stack) || e);
    console.error(e);
  }
})();
