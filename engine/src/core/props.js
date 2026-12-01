// Frozen Engine: 15 Reusable Parameterised 2D Props with States
import { ctx, INK, TAU, clamp, lerp, poly, fillRR, ell, line } from './lib.js';

const PROPS = {
  phone(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-90, -150, 180, 300, 24, '#1A202D', INK, 4);
    const scrCol = state === 'off' ? '#090C12' : state === 'voicemail' ? '#1A1118' : '#101F33';
    fillRR(-76, -132, 152, 264, 16, scrCol, INK, 2.5);
    if (state === 'voicemail' || state === 'ringing') {
      ell(0, -40, 26, 26, pal.danger, INK, 2.5);
      for (let i = -3; i <= 3; i++) {
        const h = 14 + Math.abs(Math.sin(t * 9 + i)) * 38;
        fillRR(i * 18 - 4, 45 - h / 2, 8, h, 3, pal.danger, null, 0);
      }
    } else if (state === 'selfie') {
      ell(0, -10, 30, 36, '#3B4D66', INK, 2);
      ell(-52, -108, 7, 7, pal.danger, null, 0);
    }
    ctx.restore();
  },

  laptop(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-160, -110, 320, 200, 12, '#1A202E', INK, 4);
    fillRR(-144, -94, 288, 168, 4, state === 'off' ? '#080B12' : '#12253E', INK, 2.5);
    if (state === 'alert') {
      fillRR(-90, -34, 180, 56, 6, pal.danger, INK, 2.5);
      ctx.font = '900 26px Inter'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('ALERT', 0, -6);
    } else if (state === 'playback' || state === 'glow') {
      fillRR(-110, 44, 220, 8, 4, '#2A3852', null, 0);
      fillRR(-110, 44, 220 * ((t * 0.25) % 1), 8, 4, pal.accent, null, 0);
    }
    poly([[-195, 90], [195, 90], [220, 120], [-220, 120]], '#262F40', INK, 3.5);
    ctx.restore();
  },

  door(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-110, -230, 220, 460, 4, '#050810', INK, 4);
    const openK = state === 'open' ? 0.72 : state === 'ajar' ? 0.28 : 0;
    ctx.save(); ctx.translate(-110, -230); ctx.scale(Math.max(0.18, 1 - openK), 1);
    fillRR(0, 0, 220, 460, 2, '#2B2320', INK, 4);
    fillRR(28, 34, 164, 170, 3, '#201A18', INK, 2.5);
    fillRR(28, 234, 164, 190, 3, '#201A18', INK, 2.5);
    ell(184, 240, 11, 11, pal.accent, INK, 2.4);
    if (state === 'locked' || state === 'unlocked') {
      ctx.save(); ctx.translate(184, 196); ctx.rotate(state === 'unlocked' ? Math.PI / 2 : 0);
      fillRR(-18, -6, 36, 12, 4, pal.accent, INK, 2);
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  },

  mirror(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-130, -210, 260, 420, 14, '#2B2320', INK, 4.5);
    fillRR(-112, -192, 224, 384, 8, state === 'glowing' ? '#253E5C' : '#18283B', pal.accent, 2.5);
    if (state === 'fogged') {
      fillRR(-112, -192, 224, 384, 8, 'rgba(184,199,214,0.68)', null, 0);
    } else if (state === 'wiped') {
      ell(0, 0, 74, 88, 'rgba(130,178,214,0.22)', '#DCE8F7', 2.5);
    }
    ctx.restore();
  },

  photo(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.08);
    fillRR(-96, -112, 192, 224, 4, state === 'aged' ? '#D6C8AC' : '#E6E2D8', INK, 3.5);
    fillRR(-80, -96, 160, 156, 2, '#1F2A3A', INK, 2);
    ell(0, -26, 22, 26, '#090D14', null, 0);
    if (state === 'circled') {
      ctx.strokeStyle = pal.danger; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -22, 44, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  },

  red_balloon(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (state === 'burst') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        poly([[Math.cos(a) * 30, Math.sin(a) * 30], [Math.cos(a) * 75, Math.sin(a) * 75], [Math.cos(a + 0.25) * 45, Math.sin(a + 0.25) * 45]], '#C92A37', INK, 2);
      }
    } else {
      line([[0, 62], [Math.sin(t * 2) * 14, 195]], '#C8D0DC', 2.4);
      ell(0, 0, 52, 62, '#C92A37', INK, 3.5);
      ell(-18, -22, 9, 16, '#F06A75', null, 0, -0.35);
    }
    ctx.restore();
  },

  knife(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (state === 'dropped') ctx.rotate(1.2);
    fillRR(-12, 10, 24, 62, 5, '#1B202A', INK, 3);
    poly([[-10, 10], [10, 10], [18, -96], [-8, -78]], '#C4D0DE', INK, 3);
    if (state === 'glint') line([[0, -70], [10, -20]], '#FFFFFF', 4);
    ctx.restore();
  },

  monitor(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-160, -120, 320, 220, 12, '#1D2432', INK, 4);
    fillRR(-142, -102, 284, 184, 4, state === 'alert' ? '#2A1016' : '#112030', INK, 2.5);
    for (let sy = -96; sy < 80; sy += 12) line([[-140, sy], [140, sy]], 'rgba(0,0,0,0.25)', 2);
    ell(118, -80, 7, 7, pal.danger, null, 0);
    ctx.restore();
  },

  handcuffs(x, y, s, state) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ell(-36, 0, 26, 26, null, '#A8B6C8', 7);
    ell(36, 0, 26, 26, null, '#A8B6C8', 7);
    if (state !== 'broken') line([[-10, 0], [10, 0]], '#C8D3E3', 6);
    ctx.restore();
  },

  clock(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ell(0, 0, 72, 72, '#161D2B', pal.accent, 5);
    const dir = state === 'backwards' ? -1 : state === 'stopped' ? 0 : 1;
    const ang = dir * t * 2.4;
    line([[0, 0], [Math.cos(ang - 1.57) * 48, Math.sin(ang - 1.57) * 48]], '#F2F5FA', 4);
    line([[0, 0], [Math.cos(ang * 0.2 - 1.57) * 32, Math.sin(ang * 0.2 - 1.57) * 32]], pal.accent, 5);
    ctx.restore();
  },

  flashlight(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-60, -14, 110, 28, 6, '#262E3D', INK, 3);
    if (state === 'beam' || (state === 'flicker' && Math.sin(t * 40) > -0.2)) {
      ctx.save(); ctx.globalAlpha = 0.26;
      poly([[50, -14], [50, 14], [380, 150], [380, -150]], pal.accent, null, 0);
      ctx.restore();
    }
    ctx.restore();
  },

  briefcase(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-110, -70, 220, 140, 10, '#222733', INK, 4);
    fillRR(-36, -92, 72, 24, 6, null, '#3A4356', 5);
    if (state === 'open_gold') fillRR(-90, -50, 180, 96, 6, pal.accent, INK, 3);
    ctx.restore();
  },

  keycard(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-70, -44, 140, 88, 8, '#DCE4EE', INK, 3.2);
    fillRR(-70, -24, 140, 18, 0, '#1B2230', null, 0);
    const col = state === 'scan_green' ? '#00E599' : state === 'scan_red' ? pal.danger : pal.accent;
    fillRR(-50, 8, 42, 22, 3, col, INK, 2);
    ctx.restore();
  },

  evidence_folder(x, y, s, state, t, pal) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    fillRR(-105, -75, 210, 150, 6, '#B89B64', INK, 3.5);
    fillRR(-105, -94, 88, 22, 4, '#A48752', INK, 3);
    if (state === 'open') fillRR(-85, -55, 170, 110, 2, '#EAE4D7', INK, 2.5);
    ctx.restore();
  },

  shadow_figure(x, y, s, state) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * (state === 'lunging' ? 1.45 : 1), s * (state === 'lunging' ? 1.45 : 1));
    const S = '#05070C';
    poly([[-26, -170], [-8, -170], [-10, 0], [-26, 0]], S, null, 0);
    poly([[8, -170], [26, -170], [26, 0], [10, 0]], S, null, 0);
    poly([[-52, -310], [52, -310], [44, -158], [-44, -158]], S, null, 0);
    ell(0, -356, 33, 38, S, null, 0);
    if (state === 'raising_knife' || state === 'lunging') {
      poly([[42, -300], [56, -300], [105, -420], [88, -425]], S, null, 0);
      poly([[94, -420], [108, -420], [134, -495], [96, -475]], S, '#9AB0C8', 2.5);
    }
    ctx.restore();
  },
};

export function drawProp(prop, t, pal) {
  const fn = PROPS[prop.id];
  if (!fn) return;
  const x = prop.position?.x ?? 540;
  const y = prop.position?.y ?? 1080;
  const s = prop.position?.scale ?? 1.0;
  fn(x, y, s, prop.state || 'default', t, pal);
}
