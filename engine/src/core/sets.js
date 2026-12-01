// Part 4 Neon Noir Motion Comic Sets:
// 12 Reusable Parameterised Sets with 3-Layer Parallax (far 0.35x, mid 1.0x, fg wet-floor reflections 1.25x),
// radial neon bloom on light sources, flickering neon signs, coloured shadows, and day/night/storm variants.
import { ctx, W, H, INK, poly, fillRR, ell, line, fillAll } from './lib.js';
import { PALETTES } from './registry.js';

function drawNeonBloom(x, y, r, color, alpha = 0.28) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWetFloor(fy, pal, t, px, env = {}) {
  const isBright = env.isDay || env.isSunset;
  const g = ctx.createLinearGradient(0, fy, 0, H);
  g.addColorStop(0, env.floorTop || pal.floor);
  g.addColorStop(1, env.floorBot || (isBright ? '#4A5B73' : '#04050A'));
  ctx.fillStyle = g; ctx.fillRect(-160, fy, W + 320, H - fy + 160);
  line([[-160, fy], [W + 160, fy]], INK, 4);

  ctx.save();
  ctx.globalAlpha = isBright ? 0.18 : 0.14;
  for (let i = 0; i < 6; i++) {
    const rx = ((i * 210 + px * 1.25) % (W + 200)) - 100;
    const rw = 65 + (i % 3) * 40;
    fillRR(rx, fy + 36 + i * 74, rw, 10, 5, isBright ? '#FFFFFF' : pal.accent, null, 0);
  }
  ctx.restore();
}

function drawNeonSky(env, pal, t, px) {
  const g = ctx.createLinearGradient(0, 0, 0, 1280);
  g.addColorStop(0, env.skyTop);
  if (env.skyMid) g.addColorStop(0.55, env.skyMid);
  g.addColorStop(1, env.skyBot);
  ctx.fillStyle = g; ctx.fillRect(-160, -160, W + 320, H + 320);

  // Far parallax layer (0.35x): sun/clouds in day/sunset, moon/neon in night
  ctx.save();
  ctx.translate(px * 0.35, 0);
  if (env.sun) {
    drawNeonBloom(820, env.isSunset ? 420 : 250, 260, env.isSunset ? '#FF9F43' : '#FFF3B0', 0.42);
    ell(820, env.isSunset ? 420 : 250, 56, 56, env.isSunset ? '#FFD166' : '#FFFBE0', null, 0);
    // Soft stylized 2D graphic-novel clouds
    const cloudCol = env.isSunset ? 'rgba(255, 195, 145, 0.45)' : 'rgba(255, 255, 255, 0.72)';
    for (const [cx, cy, cw] of [[240, 290, 110], [660, 190, 95], [460, 390, 130]]) {
      const driftX = (t * 8) % 180;
      ell(cx + driftX, cy, cw, 28, cloudCol, null, 0);
      ell(cx + driftX - 36, cy + 8, cw * 0.55, 22, cloudCol, null, 0);
      ell(cx + driftX + 42, cy + 10, cw * 0.5, 20, cloudCol, null, 0);
    }
  } else if (env.moon) {
    drawNeonBloom(820, 260, 180, pal.glow || pal.accent, 0.24);
    ell(820, 260, 48, 48, '#EEF4FC', null, 0);
  }
  if (env.storm && Math.sin(t * 29) > 0.93) {
    ctx.fillStyle = 'rgba(220, 240, 255, 0.35)';
    ctx.fillRect(-160, -160, W + 320, H + 320);
  }
  if (!env.isDay) {
    drawNeonBloom(W / 2, 1180, 620, env.isSunset ? '#FF8C42' : pal.accent, env.isSunset ? 0.22 : 0.16);
  }
  ctx.restore();
}

function envFor(timeOfDay, pal) {
  if (timeOfDay === 'day' || timeOfDay === 'morning') {
    return {
      isDay: true, isSunset: false, sun: true, moon: false, storm: false,
      skyTop: '#3E94D8', skyMid: '#7AC2F0', skyBot: '#CBEBFF',
      wall: '#D6DFE9', floorTop: '#96A6BA', floorBot: '#6B7D94',
      light: 0.26,
    };
  }
  if (timeOfDay === 'sunset' || timeOfDay === 'dusk') {
    return {
      isDay: false, isSunset: true, sun: true, moon: false, storm: false,
      skyTop: '#2E184A', skyMid: '#B84A5E', skyBot: '#FF9E53',
      wall: '#3F2B40', floorTop: '#2B1F2E', floorBot: '#16101B',
      light: 0.24,
    };
  }
  if (timeOfDay === 'indoor' || timeOfDay === 'warm') {
    return {
      isDay: true, isSunset: false, sun: false, moon: false, storm: false,
      skyTop: '#5FA8DF', skyBot: '#C4E4F8',
      wall: '#C9B9A6', floorTop: '#8C745C', floorBot: '#5C4A3A',
      light: 0.22,
    };
  }
  if (timeOfDay === 'storm') {
    return { isDay: false, isSunset: false, sun: false, skyTop: '#050814', skyBot: '#10182E', wall: pal.shadow || '#111626', light: 0.18, moon: false, storm: true };
  }
  return { isDay: false, isSunset: false, sun: false, skyTop: pal.bg, skyBot: pal.shadow || '#141B30', wall: pal.wall, light: 0.20, moon: true, storm: false };
}

const SETS = {
  apartment(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    const fy = 1180;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    // Wall paneling + baseboard trim
    for (let x = -40; x < W + 80; x += 180) line([[x, 0], [x, fy]], 'rgba(4,7,14,0.28)', 2);
    fillRR(-100, fy - 24, W + 200, 24, 0, pal.shadow, INK, 3);
    // Framed picture silhouette on wall
    fillRR(410, 390, 170, 220, 4, '#0B1020', INK, 3.6);
    fillRR(424, 404, 142, 192, 2, pal.shadow, null, 0);
    // Glowing neon window left with venetian blind slats
    fillRR(65, 240, 240, 460, 4, env.skyTop, INK, 4.2);
    drawNeonBloom(185, 470, 300, pal.accent, 0.28);
    for (let sy = 264; sy < 690; sy += 26) line([[70, sy], [300, sy]], 'rgba(7,10,18,0.52)', 4);
    line([[185, 240], [185, 700]], '#101522', 8); line([[65, 470], [305, 470]], '#101522', 8);
    // Volumetric venetian light shaft
    ctx.save(); ctx.globalAlpha = 0.15;
    poly([[65, 240], [305, 700], [760, H], [210, H]], pal.accent, null, 0);
    ctx.restore();
    // Side table & moody lamp silhouette
    fillRR(380, 940, 210, 240, 6, '#0E1424', INK, 3.6);
    fillRR(468, 860, 16, 80, 3, '#1E273B', INK, 2.8);
    poly([[436, 864], [516, 864], [500, 814], [452, 814]], '#182236', INK, 3.0);
    drawNeonBloom(476, 858, 120, pal.accent, 0.22);
    // Detailed Doorway right with trim & glowing crack
    fillRR(694, 424, 272, 756, 4, pal.shadow, INK, 4.0);
    fillRR(712, 442, 236, 738, 3, '#05070E', INK, 4.2);
    line([[712, 442], [712, 1180]], pal.accent, 3.5);
    ell(744, 840, 7, 7, '#A0AEC0', INK, 2.2);
    drawWetFloor(fy, pal, t, px, env);
  },

  hallway(t, pal, env, px) {
    fillAll(pal.bg);
    const vx = W / 2, vy = 820, bw = 340, bh = 540, bx = vx - bw / 2, by = vy - bh / 2;
    poly([[0, 0], [W, 0], [bx + bw, by], [bx, by]], '#070B16', INK, 3.5);
    poly([[0, 0], [bx, by], [bx, by + bh], [0, H]], env.wall, INK, 4);
    poly([[W, 0], [bx + bw, by], [bx + bw, by + bh], [W, H]], pal.shadow, INK, 4);
    // Perspective wall seams & side door frames for real corridor depth!
    for (const frac of [0.22, 0.52, 0.78]) {
      const lx = bx * frac, rx = W - (W - (bx + bw)) * frac;
      const ty = by * frac, byy = H - (H - (by + bh)) * frac;
      line([[lx, ty], [lx, byy]], 'rgba(5,8,16,0.55)', 3);
      line([[rx, ty], [rx, byy]], 'rgba(5,8,16,0.55)', 3);
    }
    // Receding subway/corridor tile line
    line([[0, 740], [bx, by + 230]], 'rgba(6,10,20,0.45)', 3);
    line([[W, 740], [bx + bw, by + 230]], 'rgba(6,10,20,0.45)', 3);
    // Back wall
    fillRR(bx, by, bw, bh, 0, env.wall, INK, 4);
    // Glowing red EXIT sign above back door
    drawNeonBloom(vx, by + 68, 95, '#FF2A4B', 0.34);
    fillRR(vx - 54, by + 50, 108, 34, 4, '#2A0A12', '#FF2A4B', 2.8);
    ctx.save(); ctx.font = '800 18px Inter, sans-serif'; ctx.fillStyle = '#FF6B81'; ctx.textAlign = 'center';
    ctx.fillText('EXIT', vx, by + 73); ctx.restore();
    // End door with neon threshold glow & frame
    fillRR(vx - 108, by + bh - 418, 216, 418, 3, pal.shadow, INK, 3.6);
    fillRR(vx - 98, by + bh - 406, 196, 406, 2, '#171924', INK, 4);
    fillRR(vx - 72, by + bh - 372, 144, 150, 2, '#0E121E', INK, 2.6);
    ell(vx + 72, by + bh - 195, 6, 6, '#9AA6BA', INK, 2.0);
    line([[vx - 100, by + bh - 2], [vx + 100, by + bh - 2]], pal.accent, 6);
    // Perspective overhead fluorescent tubes
    drawNeonBloom(vx, 175, 290, pal.accent, 0.32);
    fillRR(vx - 102, 150, 204, 16, 4, pal.glow || pal.accent, INK, 2.5);
    fillRR(vx - 58, 380, 116, 10, 3, pal.glow || pal.accent, INK, 2.0);
    ctx.save(); ctx.globalAlpha = env.light;
    poly([[vx - 90, 166], [vx + 90, 166], [vx + 510, 1560], [vx - 510, 1560]], pal.accent, null, 0);
    ctx.restore();
    drawWetFloor(by + bh, pal, t, px);
  },

  bedroom(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    const fy = 1230;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    fillRR(730, 230, 250, 500, 4, env.skyTop, INK, 4);
    const rayCol = env.isDay ? '#FFF4C4' : pal.accent;
    drawNeonBloom(855, 480, 290, rayCol, env.isDay ? 0.30 : 0.24);
    ctx.save(); ctx.globalAlpha = env.isDay ? 0.22 : 0.14;
    poly([[730, 230], [980, 730], [560, H], [140, H]], rayCol, null, 0);
    ctx.restore();
    fillRR(40, 860, 44, 400, 6, env.isDay ? '#8C6D50' : '#1E1824', INK, 4);
    fillRR(80, 1050, 320, 130, 10, env.isDay ? '#B0C2D6' : pal.shadow, INK, 4);
    drawWetFloor(fy, pal, t, px, env);
  },

  interrogation(t, pal, env, px) {
    fillAll(pal.bg);
    const fy = 1220;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    for (let y = 160; y < fy; y += 110) line([[0, y], [W, y]], 'rgba(7,10,16,0.38)', 2);
    fillRR(70, 360, 290, 410, 4, '#080D1A', pal.accent, 3);
    fillRR(760, 430, 230, 790, 3, pal.shadow, INK, 4);
    drawNeonBloom(W / 2, 160, 300, pal.accent, 0.30);
    fillRR(W / 2 - 140, 140, 280, 20, 4, pal.glow || pal.accent, INK, 3);
    ctx.save(); ctx.globalAlpha = env.light;
    poly([[W / 2 - 120, 160], [W / 2 + 120, 160], [W + 80, H], [-80, H]], pal.accent, null, 0);
    ctx.restore();
    drawWetFloor(fy, pal, t, px, env);
    poly([[120, 1150], [960, 1150], [1030, 1310], [50, 1310]], '#2D364D', INK, 4);
  },

  street(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    ctx.save(); ctx.translate(px * 0.7, 0);
    const bldgs = [[-60, 420, 280, 840], [210, 310, 290, 950], [490, 470, 270, 790], [750, 350, 380, 910]];
    bldgs.forEach(([x, y, w, h], idx) => {
      const bCol = env.isDay
        ? (idx % 2 === 0 ? '#8DA3BC' : '#A4B8CE')
        : env.isSunset
          ? (idx % 2 === 0 ? '#2D213B' : '#3C2A4C')
          : (idx % 2 === 0 ? '#0F1526' : '#161F36');
      fillRR(x, y, w, h, 2, bCol, INK, 4);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
        const lit = ((idx * 7 + r * 3 + c) % 4) === 0;
        const winCol = env.isDay
          ? (lit ? '#D6F0FF' : '#6A839E')
          : (lit ? pal.accent : '#090D18');
        fillRR(x + 28 + c * 70, y + 48 + r * 110, 42, 66, 2, winCol, INK, 2);
      }
    });
    // Neon street sign (only glows at night/sunset)
    const signOn = !env.isDay && Math.sin(t * 21) > -0.65;
    if (signOn) drawNeonBloom(185, 920, 190, pal.accent, 0.28);
    fillRR(95, 880, 180, 78, 8, env.isDay ? '#E4ECF4' : '#090C14', signOn ? pal.accent : (env.isDay ? INK : '#2A3042'), 4);
    ctx.restore();
    drawWetFloor(1260, pal, t, px, env);
    // Streetlamp (off in daytime, glowing cone at night/sunset)
    fillRR(880, 520, 16, 740, 2, env.isDay ? '#4A586B' : '#1A2133', INK, 3.5);
    if (!env.isDay) {
      drawNeonBloom(815, 530, 210, pal.accent, 0.30);
      ctx.save(); ctx.globalAlpha = env.light;
      poly([[780, 535], [850, 535], [1000, 1460], [620, 1460]], pal.accent, null, 0);
      ctx.restore();
    }
  },

  subway(t, pal, env, px) {
    fillAll(pal.bg);
    const fy = 1260;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    for (let y = 260; y < fy; y += 90) line([[0, y], [W, y]], 'rgba(255,255,255,0.06)', 2);
    // Glowing neon platform sign
    drawNeonBloom(W / 2, 462, 340, pal.accent, 0.22);
    fillRR(0, 420, W, 84, 0, '#101C33', pal.accent, 3.5);
    ctx.font = '900 38px Inter'; ctx.fillStyle = pal.glow || '#F2F5FA'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('LINE 4  ·  PLATFORM B', W / 2, 462);
    fillRR(110, 120, 74, fy - 120, 3, pal.shadow, INK, 4);
    fillRR(896, 120, 74, fy - 120, 3, pal.shadow, INK, 4);
    drawWetFloor(fy, pal, t, px, env);
    fillRR(0, fy + 14, W, 24, 0, pal.accent, INK, 2.5);
  },

  rooftop(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    ctx.save(); ctx.translate(px * 0.55, 0);
    const sky = [[-40, 740, 190, 560], [150, 620, 210, 680], [350, 700, 190, 600], [530, 560, 230, 740], [750, 670, 180, 630], [920, 600, 200, 700]];
    sky.forEach(([x, y, w, h], i) => {
      fillRR(x, y, w, h, 0, i % 2 === 0 ? '#0D1324' : '#141D36', INK, 3.5);
      if (i % 2 === 1) line([[x, y], [x + w, y]], pal.accent, 4);
    });
    ctx.restore();
    fillRR(-100, 1140, W + 200, 90, 0, pal.shadow, INK, 4);
    drawWetFloor(1230, pal, t, px);
  },

  forest(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    ctx.save(); ctx.translate(px * 0.65, 0);
    [70, 230, 390, 690, 850, 1010].forEach((tx, i) => {
      const h = 760 + (i % 2) * 140;
      fillRR(tx - 16, 1240 - h * 0.35, 32, h * 0.35, 2, '#14111A', INK, 3.5);
      for (let k = 0; k < 3; k++) {
        const ty = 1240 - h * (0.35 + k * 0.22), tw = 155 - k * 30;
        poly([[tx, ty - 220], [tx + tw, ty], [tx - tw, ty]], i % 2 === 0 ? '#0B1A26' : '#102430', INK, 3.5);
      }
    });
    ctx.restore();
    drawWetFloor(1220, pal, t, px);
  },

  office(t, pal, env, px) {
    drawNeonSky(env, pal, t, px);
    const fy = 1240;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    // Floor-to-ceiling noir office window with distant skyline + Venetian blind bars
    fillRR(80, 180, 920, 820, 6, env.skyTop, pal.accent, 3.5);
    ctx.save(); ctx.translate(px * 0.45, 0);
    [[140, 520, 150, 480], [320, 420, 180, 580], [540, 490, 160, 510], [740, 380, 190, 620]].forEach(([x, y, w, h]) => {
      fillRR(x, y, w, h, 0, '#0C1222', INK, 3);
      for (let wy = y + 36; wy < 960; wy += 52) {
        fillRR(x + 22, wy, 26, 28, 2, pal.accent, null, 0);
        fillRR(x + w - 48, wy, 26, 28, 2, '#1E2942', null, 0);
      }
    });
    ctx.restore();
    for (let y = 210; y < 990; y += 34) line([[84, y], [996, y]], 'rgba(6,8,16,0.55)', 3);
    drawNeonBloom(W / 2, 560, 440, pal.accent, 0.24);
    drawWetFloor(fy, pal, t, px, env);
    // Executive desk with neon edge rim + glowing desk lamp
    fillRR(110, 1060, 860, 185, 8, pal.shadow, INK, 4.2);
    line([[114, 1064], [966, 1064]], pal.accent, 3);
    fillRR(760, 950, 110, 110, 8, '#101829', pal.accent, 3);
    drawNeonBloom(815, 970, 140, pal.accent, 0.25);
  },

  vault(t, pal, env, px) {
    fillAll(pal.bg);
    const fy = 1260;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    // Giant neon-backlit steel bank vault wheel!
    drawNeonBloom(W / 2, 740, 420, pal.accent, 0.32);
    ell(W / 2, 740, 320, 320, '#1E263A', pal.accent, 5);
    ell(W / 2, 740, 250, 250, '#131826', INK, 4);
    ell(W / 2, 740, 84, 84, pal.accent, INK, 4.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.08;
      line([[W / 2 + Math.cos(a) * 84, 740 + Math.sin(a) * 84], [W / 2 + Math.cos(a) * 235, 740 + Math.sin(a) * 235]], '#3C4A68', 11);
    }
    drawWetFloor(fy, pal, t, px, env);
  },

  lab(t, pal, env, px) {
    fillAll(pal.bg);
    const fy = 1240;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    for (let x = 90; x < W; x += 180) line([[x, 0], [x, fy]], pal.accent, 1.2);
    drawNeonBloom(W / 2, 650, 380, pal.accent, 0.32);
    fillRR(390, 260, 300, 780, 14, '#081829', pal.accent, 4.5);
    ctx.save(); ctx.globalAlpha = 0.24;
    fillRR(410, 280, 260, 740, 8, pal.accent, null, 0);
    ctx.restore();
    drawWetFloor(fy, pal, t, px, env);
  },

  elevator(t, pal, env, px) {
    fillAll(pal.bg);
    const fy = 1280;
    fillRR(-100, -100, W + 200, fy + 100, 0, env.wall, null, 0);
    fillRR(110, 220, 860, fy - 220, 4, pal.shadow, INK, 4.2);
    line([[W / 2, 220], [W / 2, fy]], INK, 5);
    // Glowing neon LED floor display
    drawNeonBloom(W / 2, 150, 220, pal.accent, 0.32);
    fillRR(W / 2 - 120, 110, 240, 76, 10, '#070910', pal.accent, 3.5);
    ctx.font = '900 46px Inter'; ctx.fillStyle = pal.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`B${Math.max(1, 13 - Math.floor((t * 0.4) % 13))}`, W / 2, 150);
    fillRR(130, 880, 820, 22, 6, '#3A4660', INK, 3.2);
    fillRR(860, 620, 84, 210, 8, '#101420', pal.accent, 3);
    for (let r = 0; r < 4; r++) ell(902, 665 + r * 42, 12, 12, r === 3 ? pal.accent : '#2E384D', INK, 2);
    drawWetFloor(fy, pal, t, px, env);
  },

  basement(t, pal, env, px) {
    // Moody storm-lit cellar stairs with silver-bolted 3rd step & dark crawlspace gap underneath
    fillAll('#05080D');
    const fy = 1480;
    fillRR(-100, -100, W + 200, fy + 100, 0, '#0D151D', null, 0);
    // Damp concrete wall seams
    for (let y = 180; y < fy; y += 170) line([[0, y], [W, y]], 'rgba(255,255,255,0.04)', 2);
    // High cellar storm window casting cold blue moonlight / lightning
    const flash = env.storm && Math.sin(t * 17) > 0.88 ? 0.55 : 0.22;
    drawNeonBloom(W / 2, 230, 320, '#38BDF8', flash);
    fillRR(360, 140, 360, 170, 6, flash > 0.4 ? '#A5D8FF' : '#0E243B', INK, 4.5);
    line([[540, 140], [540, 310]], INK, 5); line([[360, 225], [720, 225]], INK, 5);
    // Wooden basement staircase treads descending toward viewer
    for (let i = 0; i < 6; i++) {
      const sy = 440 + i * 165;
      const sw = 540 + i * 74;
      const sx = (W - sw) / 2;
      // Dark crawlspace gap beneath step 3 (i === 2)
      if (i === 2) {
        fillRR(sx + 20, sy + 54, sw - 40, 108, 4, '#020306', INK, 3);
        // Subtle eerie unblinking pale eyes peeking from under step 3!
        const pulse = 0.55 + 0.45 * Math.sin(t * 3.2);
        ctx.save(); ctx.globalAlpha = pulse;
        ell(W / 2 - 42, sy + 106, 11, 6, '#E2F8FF', null, 0);
        ell(W / 2 + 42, sy + 106, 11, 6, '#E2F8FF', null, 0);
        ell(W / 2 - 42, sy + 106, 3.5, 3.5, '#05070B', null, 0);
        ell(W / 2 + 42, sy + 106, 3.5, 3.5, '#05070B', null, 0);
        ctx.restore();
      }
      fillRR(sx, sy, sw, 56, 6, i === 2 ? '#2D241E' : '#231C18', INK, 4.2);
      // Gleaming new silver steel bolts on step 3!
      if (i === 2) {
        for (const bx of [sx + 48, sx + sw / 2, sx + sw - 48]) {
          ell(bx, sy + 28, 10, 10, '#DCE6F2', INK, 2.5);
          line([[bx - 5, sy + 28], [bx + 5, sy + 28]], '#526075', 2);
        }
      }
    }
    drawWetFloor(fy, pal, t, px, env);
  },

  kitchen(t, pal, env, px) {
    const isDay = env.moon === false && !env.storm;
    const fy = 1280;
    if (isDay) {
      // Crisp warm evening kitchen (ref_2 aesthetic): cream wall, glowing orange window, cabinets, table & chair!
      fillAll('#F3E6C8');
      fillRR(-100, -100, W + 200, fy + 100, 0, '#F3E6C8', null, 0);
      // Warm glowing sunset window
      const wg = ctx.createLinearGradient(0, 340, 0, 760);
      wg.addColorStop(0, '#FF9E44'); wg.addColorStop(1, '#FFE29A');
      fillRR(540, 340, 380, 420, 8, wg, INK, 5);
      line([[730, 340], [730, 760]], INK, 5); line([[540, 550], [920, 550]], INK, 5);
      // Upper wooden cabinets
      fillRR(40, 260, 190, 240, 6, '#B87A4B', INK, 4.5);
      fillRR(250, 260, 190, 240, 6, '#B87A4B', INK, 4.5);
      ell(205, 445, 6, 6, INK, null, 0); ell(275, 445, 6, 6, INK, null, 0);
      // Hanging green pendant lamps
      for (const lx of [220, 680]) {
        line([[lx, 0], [lx, 620]], INK, 4);
        ctx.beginPath(); ctx.arc(lx, 650, 56, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = '#5BA37A'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
        drawNeonBloom(lx, 680, 170, '#FFE499', 0.22);
      }
      // Warm wood floor
      fillRR(-100, fy, W + 200, H - fy + 160, 0, '#B57B4C', INK, 5);
      for (let y = fy + 90; y < H; y += 95) line([[0, y], [W, y]], 'rgba(40,20,10,0.18)', 3);
      // Kitchen table & chair on left for seated character interactions!
      fillRR(120, 1080, 390, 32, 8, '#8C522E', INK, 4.5);
      fillRR(145, 1112, 24, 210, 4, '#6E3E20', INK, 4);
      fillRR(465, 1112, 24, 210, 4, '#6E3E20', INK, 4);
      return;
    }
    // Moody midnight kitchen (ref_1 aesthetic): glowing open fridge casting warm light cone + table!
    fillAll('#070E14');
    fillRR(-100, -100, W + 200, fy + 100, 0, '#0E1B24', null, 0);
    // Moonlight window left
    fillRR(80, 250, 220, 310, 6, '#153447', INK, 4.5);
    ell(230, 330, 28, 28, '#EAF6FF', null, 0);
    line([[190, 250], [190, 560]], INK, 4.5); line([[80, 405], [300, 405]], INK, 4.5);
    drawNeonBloom(190, 380, 220, '#6EE7F5', 0.18);
    // Wall clock
    ell(510, 360, 48, 48, '#EEF4F8', INK, 4.5);
    line([[510, 360], [510, 330]], INK, 4.5); line([[510, 360], [534, 368]], INK, 3.8);
    // Glowing open fridge on right casting warm light cone across floor
    ctx.save();
    const fc = ctx.createLinearGradient(730, 740, 200, 1520);
    fc.addColorStop(0, 'rgba(255, 240, 190, 0.36)');
    fc.addColorStop(1, 'rgba(255, 240, 190, 0.0)');
    ctx.fillStyle = fc;
    poly([[730, 620], [730, 1280], [160, 1560], [310, 940]], fc, null, 0);
    ctx.restore();
    fillRR(730, 520, 280, 760, 12, '#1C2E36', INK, 4.5);
    fillRR(750, 660, 240, 590, 8, '#FFF4CC', INK, 3.5);
    drawNeonBloom(870, 950, 260, '#FFE499', 0.28);
    // Table on left
    fillRR(100, 1080, 380, 30, 8, '#20333F', INK, 4.5);
    fillRR(125, 1110, 22, 200, 4, '#14222B', INK, 4);
    fillRR(435, 1110, 22, 200, 4, '#14222B', INK, 4);
    drawWetFloor(fy, pal, t, px, env);
  },
};

export function drawSet(id, t, timeOfDay = 'night', paletteId = 'noir') {
  const pal = PALETTES[paletteId] || PALETTES.noir;
  const env = envFor(timeOfDay, pal);
  const px = Math.sin(t * 0.65) * 28; // continuous subtle parallax drift
  (SETS[id] || SETS.apartment)(t, pal, env, px);
  return pal;
}
