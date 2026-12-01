// Part 8: 10 Reusable Neon Noir On-Screen Text Types (drawn 100% in 2D Canvas)
// Every type renders >= 15% of frame height, crisp ink outlines, and genre neon accent glow.
import { ctx, W, H, INK, fillRR, line, ell, rr, clamp, ease } from './lib.js';

function drawWrapped(text, x, y, maxW, lineH, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lineH));
  return lines.length;
}

function panelFrame(x, y, w, h, bg, accent, radius = 18) {
  ctx.save();
  // Comic drop shadow
  ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
  rr(x + 12, y + 14, w, h, radius);
  ctx.fill();
  // Outer neon glow
  ctx.shadowColor = accent;
  ctx.shadowBlur = 26;
  fillRR(x, y, w, h, radius, bg, accent, 4.5);
  ctx.restore();
  fillRR(x, y, w, h, radius, bg, accent, 4.5);
}

export const SCREEN_TEXT_TYPES = [
  'phone_chat',
  'incoming_call',
  'sticky_note',
  'letter',
  'newspaper',
  'tv_news',
  'countdown',
  'police_report',
  'door_sign',
  'calendar_date',
];

export function drawScreenText(st, t, shotT, pal = { accent: '#FFD426', glow: '#FFF099', shadow: '#161C2E' }) {
  if (!st || !st.type) return;
  const enter = ease('spring', clamp(shotT / 0.22));
  const accent = st.accent || pal.accent || '#FFD426';
  const title = st.title || '';
  const body = st.body || '';
  const sub = st.subtitle || '';
  const val = st.value || '';
  const cx = st.x ?? W / 2;
  const cy = st.y ?? 860;
  const scale = (st.scale ?? 1) * (0.88 + 0.12 * enter);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';

  switch (st.type) {
    case 'phone_chat': {
      const pw = 540, ph = 860;
      panelFrame(-pw / 2, -ph / 2, pw, ph, '#0A0F1D', accent, 44);
      // Top bezel + speaker
      fillRR(-pw / 2 + 18, -ph / 2 + 18, pw - 36, ph - 36, 30, '#0E1528', INK, 3);
      fillRR(-65, -ph / 2 + 34, 130, 12, 6, '#1D2842', null, 0);
      // Header bar (stacked cleanly so title and subtitle never collide!)
      fillRR(-pw / 2 + 18, -ph / 2 + 64, pw - 36, 98, 0, '#141E36', null, 0);
      line([[-pw / 2 + 18, -ph / 2 + 162], [pw / 2 - 18, -ph / 2 + 162]], accent, 2.5);
      ctx.font = '800 30px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#F2F5FA';
      ctx.textAlign = 'left';
      ctx.fillText(title || 'UNKNOWN', -pw / 2 + 44, -ph / 2 + 98, pw - 88);
      ctx.font = '700 20px Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.fillText(sub || 'NOW', -pw / 2 + 44, -ph / 2 + 134, pw - 88);

      // Incoming chat bubble
      fillRR(-pw / 2 + 40, -ph / 2 + 200, pw - 120, 210, 22, '#1A2644', accent, 3);
      ctx.font = '800 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      drawWrapped(body || 'Check the vault clock.', -pw / 2 + 66, -ph / 2 + 258, pw - 170, 46, 4);

      // Reply / highlight bubble
      if (val) {
        fillRR(-pw / 2 + 110, -ph / 2 + 455, pw - 150, 145, 22, accent, INK, 3);
        ctx.font = '900 32px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#090C14';
        drawWrapped(val, -pw / 2 + 136, -ph / 2 + 505, pw - 200, 42, 3);
      }
      break;
    }

    case 'incoming_call': {
      const pw = 540, ph = 840;
      panelFrame(-pw / 2, -ph / 2, pw, ph, '#090D18', accent, 44);
      fillRR(-pw / 2 + 18, -ph / 2 + 18, pw - 36, ph - 36, 30, '#0D1324', INK, 3);
      ctx.textAlign = 'center';
      ctx.font = '800 26px Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(sub || 'INCOMING CALL', 0, -ph / 2 + 110);
      // Pulsing neon avatar ring
      const pulse = 1 + Math.sin(t * 9) * 0.08;
      ctx.save(); ctx.globalAlpha = 0.25;
      ell(0, -110, 108 * pulse, 108 * pulse, accent, null, 0);
      ctx.restore();
      ell(0, -110, 82, 82, '#162038', accent, 4.5);
      ctx.font = '900 44px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#F2F5FA';
      ctx.fillText(title || 'UNKNOWN', 0, 26);
      ctx.font = '700 30px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#A8B5CF';
      ctx.fillText(body || '00:00 · VOICEMAIL', 0, 86);
      // Waveform bars
      for (let i = -7; i <= 7; i++) {
        const bh = 18 + Math.abs(Math.sin(t * 10 + i * 0.8)) * 52;
        fillRR(i * 22 - 5, 175 - bh / 2, 10, bh, 5, accent, null, 0);
      }
      // Decline & Accept circles
      ell(-125, 305, 54, 54, '#D92644', INK, 3.5);
      ell(125, 305, 54, 54, '#24C768', INK, 3.5);
      break;
    }

    case 'sticky_note': {
      ctx.rotate(-0.045);
      const nw = 540, nh = 520;
      panelFrame(-nw / 2, -nh / 2, nw, nh, '#F4E07D', accent, 10);
      // Tape strip
      fillRR(-90, -nh / 2 - 22, 180, 44, 4, 'rgba(235, 240, 255, 0.55)', INK, 2.5);
      ctx.textAlign = 'left';
      ctx.font = '900 36px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#141824';
      ctx.fillText(title || 'NOTE:', -nw / 2 + 40, -nh / 2 + 84);
      line([[-nw / 2 + 40, -nh / 2 + 112], [nw / 2 - 40, -nh / 2 + 112]], '#141824', 3.5);
      ctx.font = '800 40px Inter, system-ui, sans-serif';
      drawWrapped(body || 'DO NOT OPEN BEFORE MIDNIGHT', -nw / 2 + 40, -nh / 2 + 178, nw - 80, 56, 5);
      break;
    }

    case 'letter': {
      const lw = 680, lh = 760;
      panelFrame(-lw / 2, -lh / 2, lw, lh, '#EDE6D3', accent, 8);
      fillRR(-lw / 2 + 18, -lh / 2 + 18, lw - 36, lh - 36, 4, '#F5EFE0', '#B6A88A', 2);
      ctx.textAlign = 'left';
      ctx.font = '900 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#121722';
      ctx.fillText(title || 'CONFIDENTIAL', -lw / 2 + 54, -lh / 2 + 94);
      line([[-lw / 2 + 54, -lh / 2 + 128], [lw / 2 - 54, -lh / 2 + 128]], '#2B3242', 3);
      ctx.font = '700 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#1B2230';
      drawWrapped(body || 'The courier has already been paid.', -lw / 2 + 54, -lh / 2 + 195, lw - 108, 52, 7);
      if (sub) {
        ctx.font = '900 32px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#8F1D2C';
        ctx.fillText(sub, -lw / 2 + 54, lh / 2 - 86);
      }
      break;
    }

    case 'newspaper': {
      const nw = 820, nh = 680;
      panelFrame(-nw / 2, -nh / 2, nw, nh, '#E7E2D4', accent, 6);
      ctx.textAlign = 'center';
      ctx.font = '900 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#111520';
      ctx.fillText(sub || 'THE MIDNIGHT CHRONICLE', 0, -nh / 2 + 64);
      line([[-nw / 2 + 36, -nh / 2 + 96], [nw / 2 - 36, -nh / 2 + 96]], '#111520', 5);
      line([[-nw / 2 + 36, -nh / 2 + 108], [nw / 2 - 36, -nh / 2 + 108]], '#111520', 2);
      ctx.font = '900 58px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#0D1018';
      drawWrapped(title || 'VAULT EMPTIED IN 4 MINUTES', 0, -nh / 2 + 195, nw - 84, 68, 3);
      fillRR(-nw / 2 + 44, 65, nw - 88, 220, 4, '#141B2D', '#111520', 3);
      ctx.font = '800 32px Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      drawWrapped(body || 'Security feed looped during lockdown.', 0, 145, nw - 130, 44, 3);
      break;
    }

    case 'tv_news': {
      const tw = 880, th = 540;
      panelFrame(-tw / 2, -th / 2, tw, th, '#0A1020', accent, 14);
      // Scanlines
      for (let y = -th / 2 + 16; y < th / 2 - 120; y += 16) {
        line([[-tw / 2 + 12, y], [tw / 2 - 12, y]], 'rgba(255,255,255,0.04)', 2);
      }
      // LIVE badge
      fillRR(-tw / 2 + 32, -th / 2 + 32, 130, 48, 6, '#E11D48', INK, 3);
      ctx.font = '900 28px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText('LIVE', -tw / 2 + 97, -th / 2 + 56);
      // Lower-third breaking news banner
      fillRR(-tw / 2 + 16, th / 2 - 175, tw - 32, 54, 4, accent, INK, 3);
      ctx.font = '900 30px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#080B12';
      ctx.textAlign = 'left';
      ctx.fillText(sub || 'BREAKING NEWS', -tw / 2 + 36, th / 2 - 148);
      fillRR(-tw / 2 + 16, th / 2 - 118, tw - 32, 102, 4, '#F4F7FC', INK, 3);
      ctx.font = '900 38px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#0A0E17';
      drawWrapped(title || body || 'SUSPECT CAUGHT ON CAMERA', -tw / 2 + 36, th / 2 - 67, tw - 72, 42, 2);
      break;
    }

    case 'countdown': {
      const cw = 760, ch = 340;
      panelFrame(-cw / 2, -ch / 2, cw, ch, '#070A12', accent, 22);
      fillRR(-cw / 2 + 20, -ch / 2 + 20, cw - 40, ch - 40, 14, '#0B101D', INK, 3);
      ctx.textAlign = 'center';
      ctx.font = '800 28px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#A8B5CF';
      ctx.fillText(title || 'TIME OFFSET', 0, -ch / 2 + 68);
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 24;
      ctx.font = '900 112px Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      const blink = Math.floor(t * 2) % 2 === 0;
      const disp = (val || body || '04:00').replace(':', blink ? ':' : ' ');
      ctx.fillText(disp, 0, 22);
      ctx.restore();
      if (sub) {
        ctx.font = '800 26px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#F2F5FA';
        ctx.fillText(sub, 0, ch / 2 - 48);
      }
      break;
    }

    case 'police_report': {
      const rw = 740, rh = 820;
      panelFrame(-rw / 2, -rh / 2, rw, rh, '#E9E2CF', accent, 10);
      // Dark top header band
      fillRR(-rw / 2 + 18, -rh / 2 + 18, rw - 36, 98, 6, '#111829', INK, 3);
      ctx.textAlign = 'left';
      ctx.font = '900 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#F2F5FA';
      ctx.fillText(sub || 'CASE FILE · POLICE REPORT', -rw / 2 + 44, -rh / 2 + 68);
      ctx.font = '900 42px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#111520';
      drawWrapped(title || 'SUBJECT: COURIER #409', -rw / 2 + 44, -rh / 2 + 178, rw - 88, 50, 2);
      line([[-rw / 2 + 44, -rh / 2 + 242], [rw / 2 - 44, -rh / 2 + 242]], '#111520', 3.5);
      ctx.font = '700 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#1F2636';
      drawWrapped(body || 'Badge scan verified inside vault.', -rw / 2 + 44, -rh / 2 + 305, rw - 88, 50, 5);
      // Redacted bars
      fillRR(-rw / 2 + 44, 170, 320, 30, 3, '#121622', null, 0);
      fillRR(-rw / 2 + 44, 218, 460, 30, 3, '#121622', null, 0);
      // Angled red/neon stamp
      ctx.save();
      ctx.translate(145, 275);
      ctx.rotate(-0.18);
      fillRR(-160, -44, 320, 88, 8, 'rgba(225,29,72,0.14)', '#E11D48', 5);
      ctx.textAlign = 'center';
      ctx.font = '900 36px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#E11D48';
      ctx.fillText(val || 'EVIDENCE', 0, 2);
      ctx.restore();
      break;
    }

    case 'door_sign': {
      const sw = 760, sh = 360;
      panelFrame(-sw / 2, -sh / 2, sw, sh, '#121826', accent, 16);
      // Corner rivets
      [[-sw / 2 + 30, -sh / 2 + 30], [sw / 2 - 30, -sh / 2 + 30], [-sw / 2 + 30, sh / 2 - 30], [sw / 2 - 30, sh / 2 - 30]]
        .forEach(([rx, ry]) => ell(rx, ry, 10, 10, '#475569', INK, 2.5));
      ctx.textAlign = 'center';
      ctx.font = '900 30px Inter, system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(sub || 'RESTRICTED ACCESS', 0, -sh / 2 + 86);
      line([[-sw / 2 + 70, -sh / 2 + 118], [sw / 2 - 70, -sh / 2 + 118]], accent, 3.5);
      ctx.font = '900 66px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#F4F7FC';
      ctx.fillText(title || 'VAULT B-04', 0, 20);
      if (body) {
        ctx.font = '700 28px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#A8B5CF';
        ctx.fillText(body, 0, sh / 2 - 64);
      }
      break;
    }

    case 'calendar_date': {
      const cw = 540, ch = 580;
      panelFrame(-cw / 2, -ch / 2, cw, ch, '#F4F1E8', accent, 20);
      fillRR(-cw / 2, -ch / 2, cw, 140, 20, '#D92644', INK, 4);
      fillRR(-cw / 2, -ch / 2 + 95, cw, 45, 0, '#D92644', null, 0);
      // Binder rings
      [-150, 0, 150].forEach((rx) => fillRR(rx - 14, -ch / 2 - 24, 28, 62, 12, '#CBD5E1', INK, 3.5));
      ctx.textAlign = 'center';
      ctx.font = '900 48px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(title || 'OCTOBER', 0, -ch / 2 + 82);
      ctx.font = '900 185px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#111520';
      ctx.fillText(val || '13', 0, 58);
      // Circled highlight
      ctx.strokeStyle = accent;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 52, 138, 118, -0.08, 0, Math.PI * 2);
      ctx.stroke();
      if (body) {
        ctx.font = '800 30px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#334155';
        ctx.fillText(body, 0, ch / 2 - 54);
      }
      break;
    }
  }

  ctx.restore();
}
