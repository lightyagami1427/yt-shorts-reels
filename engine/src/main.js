// Frozen Engine Main Entrypoint — Part 4 Neon Noir Motion Comic
import { W, H, setCtx, clamp } from './core/lib.js';
import { T, loadTiming } from './core/timing.js';
import { buildCaptions, drawCaption, captionList } from './core/captions.js';
import { compileShotlist } from './core/director.js';
import { applyTransition } from './core/transitions.js';

const mainCv = document.getElementById('cv');
const mainCtx = mainCv.getContext('2d');
const cvA = document.createElement('canvas'); cvA.width = W; cvA.height = H;
const ctxA = cvA.getContext('2d');
const cvB = document.createElement('canvas'); cvB.width = W; cvB.height = H;
const ctxB = cvB.getContext('2d');

const OP = (window.OP = { ready: false });
const TRANS_DUR = 0.22;

function renderShot(targetCtx, sh, t) {
  setCtx(targetCtx);
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalAlpha = 1;
  targetCtx.fillStyle = '#05070C';
  targetCtx.fillRect(0, 0, W, H);
  const d = Math.max(0.05, sh.end - sh.at);
  const lt = Math.max(0, t - sh.at);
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
  const prev = i > 0 ? S[i - 1] : null;
  const lt = t - sh.at;

  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.globalAlpha = 1;

  if (prev && prev.transitionOut && prev.transitionOut !== 'cut' && lt >= 0 && lt < TRANS_DUR) {
    renderShot(ctxA, prev, t);
    renderShot(ctxB, sh, t);
    applyTransition(mainCtx, cvA, cvB, lt / TRANS_DUR, prev.transitionOut, sh.pal?.accent || '#FFD426');
  } else {
    renderShot(mainCtx, sh, t);
  }

  setCtx(mainCtx);
  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.globalAlpha = 1;
  drawCaption(t, sh.pal, sh.shotType);

  // Smooth cinematic fade-out in final 0.45s so the video never cuts off abruptly
  const rem = T.dur - t;
  if (rem < 0.45) {
    mainCtx.save();
    mainCtx.fillStyle = '#04060A';
    mainCtx.globalAlpha = clamp(1 - rem / 0.45, 0, 1);
    mainCtx.fillRect(0, 0, W, H);
    mainCtx.restore();
  }
}

(async () => {
  try {
    await Promise.all([
      document.fonts.load('800 58px Inter'),
      document.fonts.load('900 58px Inter'),
    ]);
    const q = new URLSearchParams(location.search);
    const epBase = q.get('ep') || '/ep/';
    const script = await (await fetch(`${epBase}script.json`, { cache: 'no-store' })).json();
    const shotlist = await (await fetch(`${epBase}shotlist.json`, { cache: 'no-store' })).json();
    let customLayers = {};
    try {
      const customMod = await import(`${epBase}custom.js?v=${Date.now()}`);
      customLayers = customMod.default || customMod || {};
    } catch {
      // Optional per-episode custom.js not present
    }
    await loadTiming(epBase);
    buildCaptions(script);
    const { shots, cues } = compileShotlist(shotlist, script, customLayers);

    OP._shots = shots;
    OP.duration = () => T.dur;
    OP.draw = draw;
    OP.frame = (t, qv = 0.92) => { draw(t); return mainCv.toDataURL('image/jpeg', qv); };
    OP.shots = () => shots.map((s) => ({ id: s.id, at: +s.at.toFixed(3), end: +s.end.toFixed(3), note: s.note }));
    OP.captions = () => captionList().map((c) => ({ s: +c.s.toFixed(3), e: +c.e.toFixed(3), text: c.text }));
    OP.cues = () => cues.slice().sort((a, b) => a.t - b.t);
    OP.ready = true;
  } catch (e) {
    OP.bootError = String((e && e.stack) || e);
    console.error(e);
  }
})();
