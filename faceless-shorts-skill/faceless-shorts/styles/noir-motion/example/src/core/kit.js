// Noir Motion Pro Graphic Design Kit — ZERO BLUR, razor-sharp editorial motion graphics.
import {
  ctx, W, H, C, TAU, clamp, lerp, seg, expoOut, quintOut, backOut, spring,
  stagger, rr, fillRR, circle, line, fillAll, revealText,
} from './lib.js';

// 1. Architectural Editorial Grid + Telemetry HUD Background
export function drawGridBg(t, {
  accent = C.gold,
  bg = C.bg,
  gridSize = 90,
  tagLeft = 'CASE FILE // 018',
  tagRight = 'LUXURY ECONOMICS',
  showHUD = true,
  panX = 0,
  panY = 0,
  dotMatrix = false,
} = {}) {
  fillAll(bg);

  // Subtle architectural grid or crisp dot matrix with slow parallax drift
  const ox = ((panX + t * 14) % gridSize + gridSize) % gridSize;
  const oy = ((panY + t * 10) % gridSize + gridSize) % gridSize;

  ctx.save();
  if (dotMatrix) {
    ctx.fillStyle = '#1E2433';
    for (let x = ox - gridSize; x < W + gridSize; x += gridSize / 2) {
      for (let y = oy - gridSize; y < H + gridSize; y += gridSize / 2) {
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
      }
    }
  } else {
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox - gridSize; x < W + gridSize; x += gridSize) {
      const rx = Math.round(x) + 0.5;
      ctx.moveTo(rx, 0); ctx.lineTo(rx, H);
    }
    for (let y = oy - gridSize; y < H + gridSize; y += gridSize) {
      const ry = Math.round(y) + 0.5;
      ctx.moveTo(0, ry); ctx.lineTo(W, ry);
    }
    ctx.stroke();

    // Crisp intersection crosshairs every 3rd cell
    ctx.strokeStyle = '#232A3A';
    ctx.lineWidth = 1.5;
    for (let x = ox; x < W; x += gridSize * 3) {
      for (let y = oy; y < H; y += gridSize * 3) {
        ctx.beginPath();
        ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    }
  }

  // Crisp editorial outer frame hairlines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 76, W - 84, H - 152);

  // Corner viewfinder brackets (sharp graphic polish)
  const bLen = 28;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  const corners = [
    [42, 76, 1, 1], [W - 42, 76, -1, 1],
    [42, H - 76, 1, -1], [W - 42, H - 76, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bLen, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * bLen);
    ctx.stroke();
  }

  // Top Editorial Telemetry Bar
  if (showHUD) {
    ctx.font = '700 22px FreeMono';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    // Live pulsing dot
    const blink = Math.sin(t * 6) > -0.2;
    circle(72, 112, 6, blink ? accent : C.muted);
    ctx.fillStyle = C.silver;
    ctx.fillText(tagLeft, 92, 113);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    const mins = String(Math.floor(t / 60)).padStart(2, '0');
    const secs = String(Math.floor(t % 60)).padStart(2, '0');
    const fr = String(Math.floor((t % 1) * 60)).padStart(2, '0');
    ctx.fillText(`${tagRight}  ·  ${mins}:${secs}:${fr}`, W - 72, 113);

    // Subtle divider hairline below HUD
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(64, 140); ctx.lineTo(W - 64, 140); ctx.stroke();
  }
  ctx.restore();
}

// 2. Crisp Editorial Badge / Pill Tag
export function drawTag(x, y, text, {
  bg = C.gold, color = C.ink, border = null, align = 'center', size = 26,
} = {}) {
  ctx.save();
  ctx.font = `700 ${size}px FreeMono`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 36, ph = size + 22;
  const rx = align === 'center' ? x - pw / 2 : align === 'right' ? x - pw : x;
  const ry = y - ph / 2;
  fillRR(rx, ry, pw, ph, 6, bg, border, 2);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + pw / 2, y + 1);
  ctx.restore();
}

// 3. Pro Editorial Card (sharp hard-offset shadow, zero blur, corner accents)
export function drawCard(x, y, w, h, p, {
  bg = C.surface, border = C.border, accent = C.gold, shadowOffset = 14,
  title = '', tag = '', rot = 0, radius = 14,
} = {}) {
  const sc = lerp(0.88, 1, p);
  const alpha = clamp(p * 2.2);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.globalAlpha = alpha;

  // Hard editorial offset shadow (crisp, zero blur)
  fillRR(-w / 2 + shadowOffset, -h / 2 + shadowOffset, w, h, radius, '#030406');
  // Main card surface
  fillRR(-w / 2, -h / 2, w, h, radius, bg, border, 2.5);
  // Top accent bar
  ctx.fillStyle = accent;
  rr(-w / 2, -h / 2, w, 8, [radius, radius, 0, 0]);
  ctx.fill();

  if (title || tag) {
    ctx.font = '700 22px FreeMono';
    ctx.fillStyle = C.silver;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (title) ctx.fillText(title, -w / 2 + 28, -h / 2 + 44);
    if (tag) {
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.fillText(tag, w / 2 - 28, -h / 2 + 44);
    }
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 24, -h / 2 + 70);
    ctx.lineTo(w / 2 - 24, -h / 2 + 70);
    ctx.stroke();
  }
  ctx.restore();
}

// 4. Authentic Newspaper / Annual Report Cutout with Live Animated Gold Highlighter Sweep
export function drawNewspaperCutout(x, y, w, h, {
  masthead = 'ANNUAL FINANCIAL REPORT · 2018',
  date = 'JULY 19, 2018  |  LONDON',
  headline1 = 'LUXURY GIANT ADMITS',
  headline2 = 'DESTROYING £28.6M',
  headline3 = 'OF UNSOLD LUXURY GOODS',
  highlightLine = 2,
  highlightProg = 1,
  enterProg = 1,
  rot = -0.025,
  highlightColor = C.gold,
  stamp = '',
  stampProg = 0,
} = {}) {
  const sc = lerp(0.84, 1, enterProg);
  const slideY = (1 - enterProg) * 90;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + slideY);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp(enterProg * 2);

  // Crisp brutalist drop shadow + second stacked page underneath
  fillRR(-w / 2 + 20, -h / 2 + 22, w, h, 4, '#030406');
  ctx.save();
  ctx.rotate(0.022);
  fillRR(-w / 2 + 6, -h / 2 + 8, w, h, 4, C.paperShade, '#BFB6A2', 2);
  ctx.restore();

  // Main tactile cream paper sheet
  fillRR(-w / 2, -h / 2, w, h, 4, C.paper, '#CFC7B5', 2);

  // Crisp top & bottom double-rule newspaper borders
  const pad = 42;
  const topY = -h / 2 + 34;
  ctx.fillStyle = C.paperInk;
  ctx.fillRect(-w / 2 + pad, topY, w - pad * 2, 5);
  ctx.fillRect(-w / 2 + pad, topY + 9, w - pad * 2, 2);

  ctx.font = '700 22px FreeMono';
  ctx.fillStyle = '#4A4842';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(masthead, -w / 2 + pad, topY + 36);
  ctx.textAlign = 'right';
  ctx.fillText(date, w / 2 - pad, topY + 36);

  ctx.fillStyle = '#14161A';
  ctx.fillRect(-w / 2 + pad, topY + 58, w - pad * 2, 2);

  // Headlines with animated highlighter marker sweep behind target line!
  const lines = [headline1, headline2, headline3].filter(Boolean);
  const startY = topY + 118;
  const lineGap = 72;

  lines.forEach((ln, idx) => {
    const ly = startY + idx * lineGap;
    ctx.font = idx === 1 ? '900 56px Inter' : '700 46px Caladea';
    const tw = ctx.measureText(ln).width;

    // Animated highlighter bar drawn BEFORE text so text stays razor sharp
    if (idx + 1 === highlightLine && highlightProg > 0) {
      const hp = expoOut(highlightProg);
      const hx = -w / 2 + pad - 10;
      const hw = (tw + 24) * hp;
      ctx.save();
      ctx.fillStyle = highlightColor;
      ctx.fillRect(hx, ly - 32, hw, 62);
      // Crisp leading marker edge
      ctx.fillStyle = C.paperInk;
      if (hp < 0.98) ctx.fillRect(hx + hw - 4, ly - 32, 4, 62);
      ctx.restore();
    }

    ctx.fillStyle = C.paperInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ln, -w / 2 + pad, ly);
  });

  // Authentic redacted / editorial body columns below headline
  const bodyY = startY + lines.length * lineGap + 18;
  ctx.fillStyle = '#14161A';
  ctx.fillRect(-w / 2 + pad, bodyY - 12, w - pad * 2, 2);
  const colW = (w - pad * 2 - 28) / 2;
  for (let col = 0; col < 2; col++) {
    const cx = -w / 2 + pad + col * (colW + 28);
    for (let r = 0; r < 6; r++) {
      const rw = colW * (r === 5 ? 0.62 : 0.88 + ((r * 37 + col * 19) % 12) * 0.01);
      ctx.fillStyle = r === 0 && col === 0 ? '#5C584F' : '#C9C1B0';
      ctx.fillRect(cx, bodyY + 14 + r * 22, rw, 10);
    }
  }

  // Optional crisp rubber stamp (e.g. "VERIFIED" or "BANNED")
  if (stamp && stampProg > 0) {
    const sp = backOut(stampProg, 2.2);
    ctx.save();
    ctx.translate(w / 2 - 170, h / 2 - 110);
    ctx.rotate(-0.22);
    ctx.scale(lerp(2.4, 1, sp), lerp(2.4, 1, sp));
    ctx.globalAlpha = clamp(stampProg * 3);
    ctx.strokeStyle = C.crimson;
    ctx.lineWidth = 7;
    rr(-130, -40, 260, 80, 8);
    ctx.stroke();
    ctx.font = '900 42px Inter';
    ctx.fillStyle = C.crimson;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stamp, 0, 2);
    ctx.restore();
  }

  ctx.restore();
}

// 5. Animated Live Data Line Chart (Stock / Margin / Crash Curve)
export function drawLineChart(x, y, w, h, points, prog, {
  accent = C.emerald,
  fillAlpha = 0.16,
  yLabels = ['$0', '$1,000', '$2,500'],
  xLabels = ['COST', 'MARKUP', 'RETAIL'],
  title = 'PRICE MULTIPLIER',
  tipLabel = '',
} = {}) {
  const p = clamp(prog);
  ctx.save();

  // Horizontal gridlines + Y labels
  const rows = yLabels.length;
  ctx.font = '700 22px FreeMono';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < rows; i++) {
    const gy = y + h - (i / (rows - 1)) * h;
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(yLabels[i], x + 6, i === 0 ? gy - 26 : gy - 16);
  }

  // Compute polyline coordinates
  const coords = points.map((v, idx) => [
    x + (idx / (points.length - 1)) * w,
    y + h - clamp(v) * h,
  ]);

  // Progressive polyline interpolation up to `p`
  const totalSegs = coords.length - 1;
  const fIdx = p * totalSegs;
  const whole = Math.min(totalSegs - 1, Math.floor(fIdx));
  const frac = fIdx - whole;
  const active = coords.slice(0, whole + 1);
  if (p > 0) {
    const a = coords[whole], b = coords[Math.min(totalSegs, whole + 1)];
    active.push([lerp(a[0], b[0], frac), lerp(a[1], b[1], frac)]);
  }

  if (active.length >= 2) {
    // Crisp flat tinted area under curve (zero blur)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(active[0][0], y + h);
    for (const pt of active) ctx.lineTo(pt[0], pt[1]);
    ctx.lineTo(active[active.length - 1][0], y + h);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.globalAlpha = fillAlpha;
    ctx.fill();
    ctx.restore();

    // Main razor-sharp line stroke
    line(active, accent, 7);

    // Leading vector target rings + callout badge
    const tip = active[active.length - 1];
    circle(tip[0], tip[1], 18, null, accent, 3);
    circle(tip[0], tip[1], 9, C.white, accent, 4);

    if (tipLabel) {
      drawTag(Math.min(x + w - 80, Math.max(x + 90, tip[0])), tip[1] - 48, tipLabel, {
        bg: accent, color: accent === C.crimson ? C.white : C.ink, size: 26,
      });
    }
  }

  // X labels
  ctx.font = '700 22px FreeMono';
  ctx.fillStyle = C.silver;
  ctx.textBaseline = 'top';
  xLabels.forEach((lb, idx) => {
    const lx = x + (idx / Math.max(1, xLabels.length - 1)) * w;
    ctx.textAlign = idx === 0 ? 'left' : idx === xLabels.length - 1 ? 'right' : 'center';
    ctx.fillText(lb, lx, y + h + 18);
  });

  if (title) {
    ctx.font = '700 24px FreeMono';
    ctx.fillStyle = C.silver;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(title, x, y - 22);
  }
  ctx.restore();
}

// 6. Staggered Editorial Bar Comparison with Live Rolling Numbers
export function drawBarChart(x, y, w, h, bars, lt) {
  ctx.save();
  const gap = 36;
  const bw = (w - gap * (bars.length - 1)) / bars.length;

  // Baseline axis
  ctx.strokeStyle = C.borderHi;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 16, y + h); ctx.lineTo(x + w + 16, y + h); ctx.stroke();

  bars.forEach((b, idx) => {
    const p = stagger(lt, idx, 0.12, 0.55);
    const bh = Math.max(8, b.frac * h * p);
    const bx = x + idx * (bw + gap);
    const by = y + h - bh;

    // Crisp bar fill + sharp top highlight edge
    fillRR(bx, by, bw, bh, [10, 10, 0, 0], b.color || C.gold);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(bx, by, bw, 6);

    // Animated rolling value on top
    const val = Math.round((b.value || 0) * p);
    const valStr = `${b.prefix || ''}${val.toLocaleString()}${b.suffix || ''}`;
    ctx.font = '900 44px Inter';
    ctx.fillStyle = b.color || C.white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(valStr, bx + bw / 2, by - 16);

    // Label below axis
    ctx.font = '700 24px FreeMono';
    ctx.fillStyle = C.silver;
    ctx.textBaseline = 'top';
    ctx.fillText(b.label, bx + bw / 2, y + h + 18);
  });
  ctx.restore();
}

// 7. Giant Kinetic Counter / Odometer Stat
export function drawBigStat(x, y, targetVal, prog, {
  prefix = '$', suffix = '', label = '', accent = C.gold, size = 148,
} = {}) {
  const p = quintOut(prog);
  const cur = Math.round(targetVal * p);
  const str = `${prefix}${cur.toLocaleString()}${suffix}`;
  ctx.save();
  ctx.font = `900 ${size}px Inter`;
  ctx.letterSpacing = '-4px';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Crisp offset shadow (zero blur)
  ctx.fillStyle = '#030406';
  ctx.fillText(str, x + 8, y + 8);
  ctx.fillStyle = accent;
  ctx.fillText(str, x, y);

  // Crisp animated underline bar
  const tw = ctx.measureText(str).width;
  const uw = Math.min(860, tw) * expoOut(seg(prog, 0.15, 0.75));
  ctx.fillStyle = accent;
  ctx.fillRect(x - uw / 2, y + size * 0.56, uw, 7);

  if (label) {
    ctx.letterSpacing = '3px';
    ctx.font = '700 28px FreeMono';
    ctx.fillStyle = C.silver;
    ctx.fillText(label, x, y + size * 0.56 + 44);
  }
  ctx.letterSpacing = '0px';
  ctx.restore();
}

// 8. Dark Vector Radar / Map Card (Europe -> Paris with Animated Arc & Ping)
export function drawRadarMap(x, y, w, h, lt, {
  routeProg = 1,
  pingProg = 1,
  stamp = 'BANNED · 2020',
  stampProg = 0,
} = {}) {
  ctx.save();
  fillRR(x + 12, y + 12, w, h, 14, '#030406');
  fillRR(x, y, w, h, 14, '#0B0F17', C.borderHi, 2.5);

  // Clip inside map viewport
  ctx.save();
  rr(x, y, w, h, 14);
  ctx.clip();

  // Map lat/lon grid
  ctx.strokeStyle = '#172032';
  ctx.lineWidth = 1.5;
  for (let gx = x + 60; gx < x + w; gx += 70) {
    ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
  }
  for (let gy = y + 60; gy < y + h; gy += 70) {
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
  }

  // Crisp editorial Western Europe coastlines (UK, Ireland, France, Spain, Italy, Germany/Benelux)
  const poly = (pts, fill, stroke = '#2D3C59', lw = 2) => {
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(x + px * w, y + py * h) : ctx.lineTo(x + px * w, y + py * h)));
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
  };
  // Ireland
  poly([[0.11, 0.22], [0.16, 0.20], [0.18, 0.27], [0.15, 0.32], [0.10, 0.30]], '#151E2E');
  // Great Britain
  poly([[0.22, 0.08], [0.28, 0.09], [0.31, 0.17], [0.36, 0.25], [0.38, 0.33], [0.31, 0.36], [0.21, 0.37], [0.20, 0.32], [0.24, 0.27], [0.20, 0.20]], '#182235');
  // Benelux & Germany
  poly([[0.50, 0.26], [0.62, 0.20], [0.76, 0.22], [0.78, 0.38], [0.72, 0.48], [0.58, 0.46], [0.50, 0.37]], '#161F30');
  // France (highlighted focal country!)
  poly([[0.28, 0.44], [0.36, 0.40], [0.46, 0.38], [0.53, 0.41], [0.59, 0.48], [0.57, 0.59], [0.60, 0.68], [0.51, 0.72], [0.41, 0.71], [0.32, 0.68], [0.31, 0.56], [0.25, 0.49]], '#1E2D48', C.cyan, 2.8);
  // Spain & Portugal
  poly([[0.11, 0.68], [0.31, 0.68], [0.41, 0.72], [0.37, 0.85], [0.25, 0.91], [0.11, 0.88], [0.09, 0.77]], '#161F30');
  // Italy
  poly([[0.61, 0.56], [0.72, 0.55], [0.76, 0.61], [0.85, 0.76], [0.90, 0.84], [0.84, 0.88], [0.76, 0.77], [0.66, 0.66]], '#161F30');

  // Animated route arc: London -> Paris -> Milan
  const london = [x + 0.32 * w, y + 0.31 * h];
  const paris = [x + 0.44 * w, y + 0.51 * h];
  const milan = [x + 0.70 * w, y + 0.63 * h];

  const drawArc = (a, b, p, col) => {
    if (p <= 0) return;
    const steps = 32;
    const n = Math.max(2, Math.floor(steps * clamp(p)));
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - 48;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / steps;
      const px = (1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * mx + u * u * b[0];
      const py = (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * my + u * u * b[1];
      pts.push([px, py]);
    }
    line(pts, col, 5, [12, 8]);
  };
  drawArc(london, paris, seg(routeProg, 0, 0.55), C.gold);
  drawArc(paris, milan, seg(routeProg, 0.45, 1.0), C.gold);

  // Expanding concentric radar pings on Paris
  if (pingProg > 0) {
    for (let r = 0; r < 3; r++) {
      const rp = ((lt * 0.9 + r * 0.33) % 1);
      ctx.save();
      ctx.globalAlpha = (1 - rp) * 0.85;
      circle(paris[0], paris[1], 14 + rp * 110, null, C.crimson, 3);
      ctx.restore();
    }
  }

  // City pins + crisp mono labels
  const pin = (pt, name, col) => {
    circle(pt[0], pt[1], 10, col, C.white, 3);
    drawTag(pt[0], pt[1] - 34, name, { bg: C.bg, color: C.white, border: col, size: 20 });
  };
  pin(london, 'LONDON', C.gold);
  pin(paris, 'PARIS · 48.8°N', C.crimson);
  pin(milan, 'MILAN', C.gold);

  // Crisp Law Stamp overlay
  if (stamp && stampProg > 0) {
    const sp = backOut(stampProg, 2.0);
    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.84);
    ctx.scale(lerp(1.8, 1, sp), lerp(1.8, 1, sp));
    ctx.globalAlpha = clamp(stampProg * 3);
    drawTag(0, 0, stamp, { bg: C.crimson, color: C.white, size: 30 });
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

// 9. Crisp Stroke-Animated Geometric Vector Icons
export function drawIcon(type, cx, cy, size, color = C.gold, prog = 1) {
  const s = size / 2;
  const p = expoOut(prog);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(p, p);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(4, size * 0.08);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.85, -s * 0.25, s * 0.9, s * 0.65, 0, s);
    ctx.bezierCurveTo(-s * 0.9, s * 0.65, -s * 0.85, -s * 0.25, 0, -s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.bezierCurveTo(s * 0.35, s * 0.15, s * 0.35, s * 0.65, 0, s * 0.72);
    ctx.bezierCurveTo(-s * 0.35, s * 0.65, -s * 0.35, s * 0.15, 0, -s * 0.2);
    ctx.fill();
  } else if (type === 'bag') {
    // Luxury handbag geometric silhouette
    rr(-s * 0.82, -s * 0.25, s * 1.64, s * 1.15, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.25, s * 0.44, Math.PI, 0);
    ctx.stroke();
    // Crisp clasp
    fillRR(-s * 0.16, s * 0.05, s * 0.32, s * 0.24, 4, color);
  } else if (type === 'tag') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.8, -s * 0.8);
    ctx.lineTo(s * 0.1, -s * 0.8);
    ctx.lineTo(s * 0.85, -s * 0.05);
    ctx.lineTo(s * 0.05, s * 0.75);
    ctx.lineTo(-s * 0.8, -s * 0.1);
    ctx.closePath();
    ctx.stroke();
    circle(-s * 0.38, -s * 0.38, s * 0.14, color);
  } else if (type === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, s * 0.55);
    ctx.lineTo(-s * 0.9, -s * 0.35);
    ctx.lineTo(-s * 0.35, s * 0.1);
    ctx.lineTo(0, -s * 0.65);
    ctx.lineTo(s * 0.35, s * 0.1);
    ctx.lineTo(s * 0.9, -s * 0.35);
    ctx.lineTo(s * 0.85, s * 0.55);
    ctx.closePath();
    ctx.stroke();
  } else if (type === 'gavel') {
    ctx.rotate(-0.55);
    fillRR(-s * 0.55, -s * 0.55, s * 1.1, s * 0.42, 6, null, color, ctx.lineWidth);
    line([[0, -s * 0.12], [0, s * 0.85]], color, ctx.lineWidth);
  } else if (type === 'check') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.65, 0);
    ctx.lineTo(-s * 0.15, s * 0.52);
    ctx.lineTo(s * 0.72, -s * 0.55);
    ctx.stroke();
  } else if (type === 'x') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.6, -s * 0.6); ctx.lineTo(s * 0.6, s * 0.6);
    ctx.moveTo(s * 0.6, -s * 0.6); ctx.lineTo(-s * 0.6, s * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

// 10. Luxury Price Tag Hero Card (with 2.5D horizontal flip!)
export function drawPriceTag(cx, cy, w, h, flipProg, {
  frontTop = 'RETAIL PRICE',
  frontBig = '$2,400',
  frontSub = 'MADE IN ITALY · LEATHER',
  backTop = 'WHAT YOU ACTUALLY BUY',
  backBig = 'SCARCITY',
  backSub = 'ARTIFICIAL SUPPLY CONTROL',
} = {}) {
  // flipProg 0 -> 1 flips 180 degrees along Y axis using crisp horizontal scale
  const angle = expoOut(flipProg) * Math.PI;
  const scaleX = Math.cos(angle);
  const showBack = scaleX < 0;
  const absX = Math.max(0.02, Math.abs(scaleX));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(absX, 1);

  // Offset shadow
  fillRR(-w / 2 + 16, -h / 2 + 18, w, h, 22, '#030406');

  if (!showBack) {
    fillRR(-w / 2, -h / 2, w, h, 22, C.paper, '#BFB6A2', 3);
    // Tag eyelet hole at top
    circle(0, -h / 2 + 52, 20, C.bg, '#BFB6A2', 4);
    ctx.strokeStyle = '#BFB6A2';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 24, -h / 2 + 96, w - 48, h - 120);

    ctx.font = '700 26px FreeMono';
    ctx.fillStyle = '#5B564C';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(frontTop, 0, -68);

    ctx.font = '900 124px Inter';
    ctx.fillStyle = C.paperInk;
    ctx.fillText(frontBig, 0, 36);

    ctx.font = '700 22px FreeMono';
    ctx.fillStyle = '#6E685D';
    ctx.fillText(frontSub, 0, 145);
  } else {
    fillRR(-w / 2, -h / 2, w, h, 22, C.surface, C.gold, 4);
    circle(0, -h / 2 + 52, 20, C.bg, C.gold, 4);
    ctx.strokeStyle = C.goldDim;
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 24, -h / 2 + 96, w - 48, h - 120);

    ctx.font = '700 24px FreeMono';
    ctx.fillStyle = C.silver;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(backTop, 0, -68);

    ctx.font = 'italic 700 108px Caladea';
    ctx.fillStyle = C.gold;
    ctx.fillText(backBig, 0, 36);

    ctx.font = '700 22px FreeMono';
    ctx.fillStyle = C.white;
    ctx.fillText(backSub, 0, 145);
  }

  ctx.restore();
}

export { revealText };
