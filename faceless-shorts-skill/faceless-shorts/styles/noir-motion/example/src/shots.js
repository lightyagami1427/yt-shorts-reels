// WHY LUXURY BRANDS BURN $37M OF UNSOLD BAGS — 10-Shot Pro Editorial Choreography
// Zero blur. Razor-sharp typography, spring physics, data viz, map telemetry, and After Effects transitions.
import {
  ctx, W, H, C, clamp, lerp, seg, expoOut, quintOut, backOut, spring,
  stagger, drift, shake, rr, fillRR, circle, line, revealText,
} from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import {
  drawGridBg, drawTag, drawCard, drawNewspaperCutout, drawLineChart,
  drawBarChart, drawBigStat, drawRadarMap, drawIcon, drawPriceTag,
} from './core/kit.js';

export function buildShots() {
  const S = [], CUES = [];
  const add = (o) => (S.push(o), o);
  const cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : Math.max(0, L(i) - 0.08));

  // ── S01 · HERO HOOK: "$37,000,000 BURNED" (Full-screen kinetic editorial) ─────────
  {
    const st = cut(0);
    const burnT = Wd('burned', 0);
    add({
      id: 'S01', at: st, note: 'Hero Hook: kinetic typography + $37,000,000 counter + crimson slash',
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 6, 5);
        const [sx, sy, sr] = shake(t - burnT, 0.32, 16, 1);
        drawGridBg(t, { accent: C.crimson, tagLeft: 'EXHIBIT A // 2018', tagRight: 'LUXURY SECRETS', panX: dx, panY: dy });

        ctx.save();
        ctx.translate(W / 2 + sx + dx * 0.4, H / 2 + sy + dy * 0.4);
        ctx.rotate(sr);
        ctx.translate(-W / 2, -H / 2);

        // Top editorial kicker pill
        const pTag = spring(lt - 0.05, 320, 22);
        ctx.save();
        ctx.translate(W / 2, 420);
        ctx.scale(pTag, pTag);
        drawTag(0, 0, '2018 FINANCIAL DISCLOSURE', { bg: C.surface2, color: C.gold, border: C.gold, size: 24 });
        ctx.restore();

        // Editorial mixed-font kinetic title
        revealText('ONE LUXURY BRAND', W / 2, 560, seg(lt, 0.12, 0.55), {
          font: '900 72px Inter', color: C.white, align: 'center', baseline: 'middle',
        });

        // Dramatic "BURNED" accent block landing right on the spoken word (ghosted reticle before impact)
        const bp = spring(t - burnT + 0.04, 380, 19);
        ctx.save();
        ctx.translate(W / 2, 685);
        ctx.rotate(-0.025);
        if (bp > 0.01) {
          ctx.scale(lerp(1.45, 1, bp), lerp(1.45, 1, bp));
          fillRR(-280, -56, 560, 112, 10, C.crimson);
          ctx.font = 'italic 700 84px Caladea';
          ctx.fillStyle = C.white;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('BURNED', 0, 4);
        } else {
          const gp = expoOut(seg(lt, 0.22, 0.6));
          ctx.globalAlpha = gp * 0.45;
          fillRR(-280, -56, 560, 112, 10, C.surface, C.borderHi, 2);
          ctx.font = '700 32px FreeMono';
          ctx.fillStyle = C.silver;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('DESTROYED INVENTORY', 0, 2);
        }
        ctx.restore();

        // Giant kinetic rolling counter: $37,000,000 (starts counting early, slams to $37M on burnT)
        const statProg = clamp(seg(lt, 0.25, burnT + 0.95));
        if (statProg > 0) {
          drawBigStat(W / 2, 950, 37000000, statProg, {
            prefix: '$', label: 'IN BRAND-NEW UNSOLD BAGS', accent: C.gold, size: 126,
          });
        }

        // Bottom crisp vector icons row (3 handbags + flame)
        const rowY = 1280;
        for (let i = 0; i < 3; i++) {
          const ip = spring(lt - 0.45 - i * 0.10, 300, 20);
          const ix = W / 2 + (i - 1) * 230;
          fillRR(ix - 82, rowY - 82, 164, 164, 16, C.surface, i === 1 ? C.crimson : C.border, 2.5);
          drawIcon(i === 1 ? 'flame' : 'bag', ix, rowY, 84, i === 1 ? C.crimson : C.gold, ip);
        }

        ctx.restore();
      },
    });
    cue(st + 0.05, 'riser', { dur: Math.max(0.35, burnT - st - 0.05) });
    cue(burnT, 'subdrop');
    cue(burnT + 0.05, 'slam', { gain: 0.7 });
  }

  // ── S02 · NOT BROKEN: Crisp Inspection Card with Red X ──────────────────────────
  {
    const st = cut(1);
    const brokenT = Wd('broken', 1);
    add({
      id: 'S02', at: st, note: 'Quality Inspection Card: Mint condition, red X slam on "broken"',
      trans: { type: 'venetian', dur: 0.28, accent: C.gold },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 5);
        const [sx, sy] = shake(t - brokenT, 0.22, 12, 2);
        drawGridBg(t, { accent: C.gold, tagLeft: 'QUALITY AUDIT', tagRight: 'DEFECT CHECK', panX: dx, panY: dy, dotMatrix: true });

        ctx.save();
        ctx.translate(sx, sy);

        // Main inspection card
        const cp = spring(lt - 0.04, 280, 21);
        drawCard(100, 310, 880, 920, cp, {
          title: 'FACTORY QC REPORT', tag: 'GRADE A+', accent: C.emerald,
        });

        // Large central crisp handbag emblem inside reticle
        const cx = W / 2, cy = 670;
        circle(cx, cy, 175 * expoOut(seg(lt, 0.08, 0.42)), C.surface2, C.borderHi, 3);
        circle(cx, cy, 140 * expoOut(seg(lt, 0.12, 0.48)), null, C.goldDim, 2);
        drawIcon('bag', cx, cy, 150, C.white, seg(lt, 0.1, 0.45));

        // 3 crisp QC checklist rows
        const rows = [
          ['STITCHING', '100% PERFECT'],
          ['ITALIAN LEATHER', 'UNTOUCHED'],
          ['DEFECTS FOUND', 'ZERO (0)'],
        ];
        rows.forEach(([k, v], idx) => {
          const rp = stagger(lt, idx + 1, 0.09, 0.35);
          const ry = 935 + idx * 82;
          ctx.save();
          ctx.globalAlpha = rp;
          fillRR(155, ry - 30, 770, 62, 8, C.surface2, C.border, 1.5);
          ctx.font = '700 26px FreeMono';
          ctx.fillStyle = C.silver; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(k, 185, ry + 1);
          ctx.fillStyle = C.emerald; ctx.textAlign = 'right';
          ctx.fillText(v, 895, ry + 1);
          ctx.restore();
        });

        // Dramatic crimson X stamp over "BROKEN" myth
        const xp = spring(t - brokenT, 380, 18);
        if (xp > 0.01) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-0.14);
          ctx.scale(lerp(1.9, 1, xp), lerp(1.9, 1, xp));
          fillRR(-220, -54, 440, 108, 10, C.crimson, C.white, 4);
          ctx.font = '900 54px Inter';
          ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('NOT BROKEN', 0, 3);
          ctx.restore();
        }
        ctx.restore();
      },
    });
    cue(st, 'shutter');
    cue(brokenT, 'stamp');
  }

  // ── S03 · DIDN'T SELL: Unsold Inventory Grid Flashing Red ───────────────────────
  {
    const st = cut(2);
    const sellT = Wd('sell', 2);
    add({
      id: 'S03', at: st, note: 'Warehouse Inventory Grid: unsold units locking into red alert',
      trans: { type: 'wipe-right', dur: 0.24, accent: C.crimson },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 6, 4);
        drawGridBg(t, { accent: C.crimson, tagLeft: 'WAREHOUSE LEDGER', tagRight: 'Q4 INVENTORY', panX: dx, panY: dy });

        revealText('UNSOLD INVENTORY', W / 2, 315, seg(lt, 0.02, 0.35), {
          font: '900 68px Inter', color: C.white, align: 'center', baseline: 'middle',
        });

        // 4x3 crisp inventory vault tiles lighting up in crimson cascade
        const cols = 4, rows = 3, tw = 196, th = 196, gap = 22;
        const startX = (W - (cols * tw + (cols - 1) * gap)) / 2;
        const startY = 420;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const p = stagger(lt, idx, 0.04, 0.32);
            const isAlert = t >= sellT - 0.1 + idx * 0.03;
            const x = startX + c * (tw + gap);
            const y = startY + r * (th + gap);
            ctx.save();
            ctx.translate(x + tw / 2, y + th / 2);
            ctx.scale(lerp(0.7, 1, p), lerp(0.7, 1, p));
            ctx.globalAlpha = p;
            fillRR(-tw / 2, -th / 2, tw, th, 14, isAlert ? C.crimsonDim : C.surface, isAlert ? C.crimson : C.border, 2.5);
            drawIcon('bag', 0, -14, 72, isAlert ? C.crimson : C.silver, 1);
            ctx.font = '700 20px FreeMono';
            ctx.fillStyle = isAlert ? C.white : C.muted;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(isAlert ? 'UNSOLD' : `SKU-${104 + idx}`, 0, 58);
            ctx.restore();
          }
        }

        // Bottom alert bar
        const bp = spring(t - sellT + 0.05, 340, 20);
        if (bp > 0.01) {
          ctx.save();
          ctx.translate(W / 2, 1170);
          ctx.scale(bp, bp);
          drawTag(0, 0, 'STATUS: MARKED FOR INCINERATION', { bg: C.crimson, color: C.white, size: 28 });
          ctx.restore();
        }
      },
    });
    cue(st, 'whoosh');
    cue(sellT, 'slam', { gain: 0.75 });
  }

  // ── S04 · NEWSPAPER CUTOUT: Burberry 2018 Report + Live Highlighter Sweep ───────
  {
    const st = cut(3);
    const exposedT = Wd('exposed', 3);
    const ashT = Wd('ash', 3);
    add({
      id: 'S04', at: st, note: 'Burberry 2018 Financial Report cutout + live gold highlighter sweep',
      trans: { type: 'card-slide', dur: 0.28, accent: C.gold },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 6);
        const [sx, sy] = shake(t - ashT, 0.25, 14, 4);
        drawGridBg(t, { accent: C.gold, tagLeft: 'PUBLIC FILING // FY18', tagRight: 'LONDON STOCK EXCH.', panX: dx, panY: dy });

        ctx.save();
        ctx.translate(sx + dx * 0.5, sy + dy * 0.5);

        // Slow dramatic editorial push-in on the paper document
        const zoom = lerp(0.96, 1.04, expoOut(clamp(lt / d)));
        ctx.translate(W / 2, 780);
        ctx.scale(zoom, zoom);
        ctx.translate(-W / 2, -780);

        drawNewspaperCutout(80, 340, 920, 820, {
          masthead: 'BURBERRY GROUP PLC · ANNUAL REPORT',
          date: 'FY 2017 / 2018',
          headline1: 'BRAND ADMITS DESTROYING',
          headline2: '£28.6 MILLION',
          headline3: 'OF UNSOLD CLOTHES & BAGS',
          highlightLine: 2,
          highlightProg: seg(t, exposedT - 0.1, exposedT + 0.65),
          enterProg: spring(lt, 240, 20),
          rot: lerp(-0.04, -0.015, clamp(lt / d)),
          highlightColor: C.gold,
          stamp: 'TURNED TO ASH',
          stampProg: seg(t, ashT - 0.04, ashT + 0.28),
        });

        ctx.restore();
      },
    });
    cue(st, 'whoosh');
    cue(exposedT - 0.05, 'marker', { dur: 0.55 });
    cue(ashT, 'stamp');
  }

  // ── S05 · $40 COST vs $2,400 RETAIL: Animated Line Chart Surge ──────────────────
  {
    const st = cut(4);
    const fortyT = Wd('forty', 4);
    const retailT = Wd('twenty', 4);
    add({
      id: 'S05', at: st, note: 'Live animated price surge chart: $40 cost -> $2,400 retail',
      trans: { type: 'split-open', dur: 0.28, accent: C.emerald },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 4);
        drawGridBg(t, { accent: C.emerald, tagLeft: 'UNIT ECONOMICS', tagRight: 'MARGIN BREAKDOWN', panX: dx, panY: dy });

        // Top dual comparison mini-cards
        const pL = spring(t - fortyT + 0.1, 320, 20);
        const pR = spring(t - retailT + 0.05, 320, 20);

        drawCard(80, 230, 435, 250, pL, { title: 'FACTORY COST', tag: 'UNIT', accent: C.emerald });
        if (pL > 0.05) {
          ctx.save();
          ctx.globalAlpha = clamp(pL * 2);
          ctx.font = '900 96px Inter';
          ctx.fillStyle = C.emerald; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('$40', 298, 392);
          ctx.restore();
        }

        drawCard(565, 230, 435, 250, pR, { title: 'BOUTIQUE TAG', tag: 'RETAIL', accent: C.gold });
        if (pR > 0.05) {
          ctx.save();
          ctx.globalAlpha = clamp(pR * 2);
          ctx.font = '900 84px Inter';
          ctx.fillStyle = C.gold; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('$2,400', 782, 392);
          ctx.restore();
        }

        // Main animated chart card
        const cp = spring(lt - 0.05, 260, 22);
        drawCard(80, 540, 920, 720, cp, { title: 'LUXURY MARKUP CURVE', tag: 'LIVE DATA', accent: C.gold });

        const chartProg = seg(t, fortyT, retailT + 0.65);
        drawLineChart(140, 680, 800, 470, [0.04, 0.06, 0.09, 0.16, 0.34, 0.68, 0.94], chartProg, {
          accent: chartProg > 0.6 ? C.gold : C.emerald,
          yLabels: ['$0', '$1,200', '$2,400'],
          xLabels: ['LEATHER', 'LABOR', 'BRANDING', 'BOUTIQUE'],
          title: '',
          tipLabel: chartProg > 0.65 ? '$2,400' : '$40',
        });
      },
    });
    cue(st, 'shutter');
    cue(fortyT, 'tick');
    cue(retailT, 'cash');
  }

  // ── S06 · 60X MARKUP: Massive Kinetic Multiplier + Bar Breakdown ────────────────
  {
    const st = cut(5);
    const sixtyT = Wd('sixty', 5);
    add({
      id: 'S06', at: st, note: 'Giant 60X multiplier + staggered bar chart breakdown',
      trans: { type: 'snap-zoom', dur: 0.28, accent: C.gold },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 6, 5);
        const [sx, sy] = shake(t - sixtyT, 0.24, 14, 6);
        drawGridBg(t, { accent: C.gold, tagLeft: 'VALUATION ENGINE', tagRight: '60X MULTIPLIER', panX: dx, panY: dy, dotMatrix: true });

        ctx.save();
        ctx.translate(sx, sy);

        drawBigStat(W / 2, 410, 60, seg(t, sixtyT - 0.15, sixtyT + 0.65), {
          prefix: '', suffix: 'X', label: 'MARKUP BUILT ON EXCLUSIVITY', accent: C.gold, size: 210,
        });

        // Staggered comparison bars
        drawCard(80, 640, 920, 630, spring(lt - 0.08, 280, 22), {
          title: 'WHAT MAKES UP THE PRICE', tag: '% SHARE', accent: C.gold,
        });
        drawBarChart(155, 790, 770, 370, [
          { label: 'MATERIALS', value: 2, suffix: '%', frac: 0.10, color: C.silver },
          { label: 'LABOR', value: 5, suffix: '%', frac: 0.18, color: C.cyan },
          { label: 'STATUS', value: 93, suffix: '%', frac: 0.96, color: C.gold },
        ], lt - 0.1);

        ctx.restore();
      },
    });
    cue(st, 'subdrop', { gain: 0.85 });
    cue(sixtyT + 0.15, 'chime');
  }

  // ── S07 · PUT IT ON SALE: Brand Value Crash Chart ───────────────────────────────
  {
    const st = cut(6);
    const collapseT = Wd('collapses', 6);
    add({
      id: 'S07', at: st, note: 'Discount Trap: brand prestige chart crashing hard in crimson',
      trans: { type: 'wipe-up', dur: 0.26, accent: C.crimson },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 5);
        const [sx, sy, sr] = shake(t - collapseT, 0.35, 18, 7);
        drawGridBg(t, { accent: C.crimson, tagLeft: 'SCENARIO 01 // DISCOUNT', tagRight: 'PRESTIGE INDEX', panX: dx, panY: dy });

        ctx.save();
        ctx.translate(W / 2 + sx, H / 2 + sy);
        ctx.rotate(sr);
        ctx.translate(-W / 2, -H / 2);

        // Top warning tag
        drawTag(W / 2, 260, 'IF THEY PUT IT ON 50% SALE', { bg: C.crimson, color: C.white, size: 28 });

        // Crash chart
        drawCard(80, 340, 920, 880, spring(lt, 280, 22), {
          title: 'PERCEIVED BRAND PRESTIGE', tag: 'CRITICAL DROP', accent: C.crimson,
        });

        const crashProg = seg(lt, 0.1, d * 0.82);
        drawLineChart(145, 500, 790, 560, [0.92, 0.90, 0.88, 0.72, 0.42, 0.14, 0.06], crashProg, {
          accent: C.crimson,
          yLabels: ['LOW', 'MID', 'ELITE'],
          xLabels: ['FULL PRICE', 'OUTLET', '50% OFF', 'COLLAPSE'],
          title: '',
          tipLabel: crashProg > 0.55 ? '-86% PRESTIGE' : 'ELITE',
        });

        ctx.restore();
      },
    });
    cue(st, 'whoosh');
    cue(collapseT, 'subdrop');
    cue(collapseT + 0.04, 'slam', { gain: 0.8 });
  }

  // ── S08 · SPLIT-SCREEN VS: DISCOUNT vs BURN IT ──────────────────────────────────
  {
    const st = cut(7);
    const untouchT = Wd('untouchable', 7);
    add({
      id: 'S08', at: st, note: 'Crisp Split-Screen VS: Discount (Crash) vs Burn It (Untouchable Gold)',
      trans: { type: 'split-open', dur: 0.28, accent: C.gold },
      draw(lt, d, t) {
        drawGridBg(t, { accent: C.gold, tagLeft: 'THE STRATEGY', tagRight: 'SCARCITY MATH', showHUD: true });

        const pTop = spring(lt - 0.04, 300, 22);
        const pBot = spring(lt - 0.18, 300, 22);

        // Top Half Card: DISCOUNT (Red / Loser)
        drawCard(80, 220, 920, 450, pTop, {
          bg: '#160D11', border: C.crimson, accent: C.crimson, title: 'OPTION A', tag: 'REJECTED',
        });
        ctx.save();
        ctx.globalAlpha = clamp(pTop * 2);
        drawIcon('x', 200, 470, 110, C.crimson, pTop);
        ctx.font = '900 62px Inter'; ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('DISCOUNT IT', 300, 420);
        ctx.font = '700 28px FreeMono'; ctx.fillStyle = C.crimson;
        ctx.fillText('MYSTIQUE DESTROYED · LOW MARGINS', 300, 490);
        // Shrinking bar
        fillRR(300, 540, 620, 28, 6, C.surface2);
        fillRR(300, 540, 620 * lerp(0.85, 0.16, expoOut(seg(lt, 0.15, 0.9))), 28, 6, C.crimson);
        ctx.restore();

        // Crisp center VS badge
        const pVs = spring(lt - 0.12, 380, 18);
        ctx.save();
        ctx.translate(W / 2, 710);
        ctx.scale(pVs, pVs);
        circle(0, 0, 52, C.bg, C.gold, 4);
        ctx.font = '900 34px Inter'; ctx.fillStyle = C.gold; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('VS', 0, 2);
        ctx.restore();

        // Bottom Half Card: BURN IT (Gold / Chosen by brands)
        drawCard(80, 750, 920, 500, pBot, {
          bg: '#15120A', border: C.gold, accent: C.gold, title: 'OPTION B', tag: 'CHOSEN',
        });
        ctx.save();
        ctx.globalAlpha = clamp(pBot * 2);
        drawIcon('flame', 200, 1020, 118, C.gold, pBot);
        ctx.font = '900 62px Inter'; ctx.fillStyle = C.gold; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('BURN IT', 300, 965);
        ctx.font = '700 28px FreeMono'; ctx.fillStyle = C.white;
        ctx.fillText('SUPPLY LOCKED · PRICE UNTOUCHABLE', 300, 1035);
        // Full 100% gold bar
        fillRR(300, 1085, 620, 28, 6, C.surface2);
        fillRR(300, 1085, 620 * expoOut(seg(lt, 0.25, 0.95)), 28, 6, C.gold);
        // Untouchable badge pop
        const up = spring(t - untouchT, 380, 18);
        if (up > 0.01) {
          ctx.save();
          ctx.translate(770, 965);
          ctx.scale(up, up);
          drawTag(0, 0, '100% LOCKED', { bg: C.gold, color: C.ink, size: 22 });
          ctx.restore();
        }
        ctx.restore();
      },
    });
    cue(st, 'shutter');
    cue(untouchT, 'chime');
  }

  // ── S09 · FRANCE 2020 BAN: Dark Vector Radar Map + Law Stamp ────────────────────
  {
    const st = cut(8);
    const banT = Wd('banned', 8);
    add({
      id: 'S09', at: st, note: 'Dark Vector Europe Radar Map zooming on Paris + 2020 BAN stamp',
      trans: { type: 'venetian', dur: 0.28, accent: C.cyan },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 5);
        const [sx, sy] = shake(t - banT, 0.28, 15, 9);
        drawGridBg(t, { accent: C.cyan, tagLeft: 'LOI AGEC // FRANCE', tagRight: 'LEGISLATION 2020', panX: dx, panY: dy });

        ctx.save();
        ctx.translate(sx, sy);

        revealText('THE 2020 CRACKDOWN', W / 2, 260, seg(lt, 0.02, 0.38), {
          font: '900 66px Inter', color: C.white, align: 'center', baseline: 'middle',
        });

        drawRadarMap(80, 340, 920, 740, lt, {
          routeProg: seg(lt, 0.08, 0.95),
          pingProg: seg(lt, 0.2, 0.6),
          stamp: 'DESTRUCTION BANNED · 2020',
          stampProg: seg(t, banT - 0.04, banT + 0.30),
        });

        // Crisp Law Dossier strip below map
        const lp = spring(t - banT + 0.1, 280, 22);
        drawCard(80, 1125, 920, 175, lp, {
          bg: C.surface, border: C.cyan, accent: C.cyan,
        });
        ctx.save();
        ctx.globalAlpha = clamp(lp * 2);
        drawIcon('gavel', 165, 1218, 72, C.cyan, lp);
        ctx.font = '900 34px Inter'; ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('FRENCH ANTI-WASTE LAW (AGEC)', 235, 1192);
        ctx.font = '700 24px FreeMono'; ctx.fillStyle = C.silver;
        ctx.fillText('WORLD-FIRST BAN ON DESTROYING UNSOLD GOODS', 235, 1242);
        ctx.restore();

        ctx.restore();
      },
    });
    cue(st, 'whoosh');
    cue(st + 0.35, 'ping');
    cue(banT, 'stamp');
  }

  // ── S10 · HERO OUTRO: Flipping Luxury Price Tag ("SCARCITY") ────────────────────
  {
    const st = cut(9);
    const scarcityT = Wd('scarcity', 9);
    add({
      id: 'S10', at: st, note: 'Hero Outro: 2.5D flipping price tag ($2,400 -> SCARCITY)',
      trans: { type: 'flash-cut', dur: 0.22, accent: C.gold },
      draw(lt, d, t) {
        const [dx, dy] = drift(t, 5, 5);
        const [sx, sy] = shake(t - scarcityT, 0.24, 12, 10);
        drawGridBg(t, { accent: C.gold, tagLeft: 'FINAL VERDICT', tagRight: 'LUXURY ECONOMICS', panX: dx, panY: dy, dotMatrix: true });

        ctx.save();
        ctx.translate(sx + dx * 0.4, sy + dy * 0.4);

        revealText("YOU AREN'T PAYING FOR LEATHER.", W / 2, 390, seg(lt, 0.08, 0.55), {
          font: '700 34px FreeMono', color: C.silver, align: 'center', baseline: 'middle', letterSpacing: '2px',
        });

        // 2.5D Price Tag flipping right onto the word "SCARCITY"
        const flipProg = seg(t, scarcityT - 0.38, scarcityT + 0.22);
        const tagScale = spring(lt, 240, 20);
        ctx.save();
        ctx.translate(W / 2, 920);
        ctx.scale(tagScale, tagScale);
        drawPriceTag(0, 0, 740, 560, flipProg);
        ctx.restore();

        // Final kinetic punchline below tag
        const fp = seg(t, scarcityT - 0.05, scarcityT + 0.45);
        revealText("YOU'RE PAYING FOR", W / 2, 1345, fp, {
          font: '900 54px Inter', color: C.white, align: 'center', baseline: 'middle',
        });
        revealText('Scarcity.', W / 2, 1465, seg(t, scarcityT + 0.05, scarcityT + 0.55), {
          font: 'italic 700 132px Caladea', color: C.gold, align: 'center', baseline: 'middle', padTop: 120, padBot: 40,
        });

        ctx.restore();
      },
    });
    cue(st, 'subdrop');
    cue(scarcityT - 0.35, 'whoosh', { dur: 0.35 });
    cue(scarcityT, 'chime');
    cue(scarcityT, 'subdrop', { gain: 0.7 });
  }

  return { shots: S, cues: CUES };
}
