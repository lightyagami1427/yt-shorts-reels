// Crisp 2D Flat-Vector Cartoon Character Rig (Modular Story-Specific Cast System)
// Supports:
// - Per-episode custom `cast` definitions in shotlist.json (unique characters built for EVERY story!)
// - Crisp ref_2 artstyle: thick #14161D outlines, clean ears/noses/eyes/brows/mouths, 10 hair styles,
//   articulated hands with cuffs & thumbs, 8 outfit styles, 5 shoe styles, body builds (kid/slim/broad/tall/elderly)
// - Full lateral stage movement (from -> to), left/right facing, seated poses, hand-to-hand props, emotion icons
import { ctx, INK, clamp, lerp, ease, poly, fillRR, ell, line } from './lib.js';

// Built-in fallback presets (used only if an episode doesn't define a custom `cast` entry)
const CHAR_STYLES = {
  arin:      { skin: '#F2C9A8', shade: '#DBA782', hairColor: '#2A1E1A', hairStyle: 'spiky', outfit: 'hoodie', top: '#18A08E', topShade: '#117A6C', pants: '#2F466E', shoe: '#F2F4F8', shoeStyle: 'sneakers' },
  detective: { skin: '#E8BD98', shade: '#CF9C76', hairColor: '#4B3328', hairStyle: 'parted', outfit: 'suit', top: '#2B4C7E', topShade: '#1D365C', shirt: '#EBF0F7', tie: '#C93A48', pants: '#1F2C44', shoe: '#222630', shoeStyle: 'loafers', badge: true, glasses: 'rect' },
  stranger:  { skin: '#E6D6CC', shade: '#C4B1A6', hairColor: '#1E2028', hairStyle: 'parted', outfit: 'coat', top: '#3B3F52', topShade: '#262938', pants: '#1D202C', shoe: '#181A22', shoeStyle: 'boots', build: 'tall' },
  girl:      { skin: '#F4CEB0', shade: '#DCA985', hairColor: '#3B2318', hairStyle: 'long_straight', outfit: 'sweater', top: '#E8A825', topShade: '#C48414', pants: '#344B73', shoe: '#F2F4F8', shoeStyle: 'sneakers', build: 'slim' },
  scientist: { skin: '#F0CBB0', shade: '#D4A588', hairColor: '#4E586B', hairStyle: 'curly', outfit: 'labcoat', top: '#E8EEF5', topShade: '#C2CEDE', shirt: '#3B6EA5', pants: '#2F3D57', shoe: '#232833', shoeStyle: 'loafers', glasses: 'round' },
  civilian:  { skin: '#D4A07A', shade: '#B57F59', hairColor: '#211917', hairStyle: 'buzz', outfit: 'jacket', top: '#7A4FA8', topShade: '#5C3885', shirt: '#F2F4F8', pants: '#4A4E5E', shoe: '#F2F4F8', shoeStyle: 'sneakers', glasses: 'rect' },
  nora:      { skin: '#F4CEB0', shade: '#DCA985', hairColor: '#3B2318', hairStyle: 'ponytail', outfit: 'jacket', top: '#268C64', topShade: '#1A6648', shirt: '#F8F2E4', pants: '#2B3A57', shoe: '#5A3A28', shoeStyle: 'boots', build: 'slim' },
  landlord:  { skin: '#E8C0A2', shade: '#C99B7B', hairColor: '#7D8696', hairStyle: 'bald_ring', outfit: 'plaid', top: '#B83A3A', topShade: '#8C2727', pants: '#3A3E4C', shoe: '#2B2E38', shoeStyle: 'boots', facialHair: 'full_beard', build: 'broad' },
};

const EXPRESSIONS = {
  neutral:     { eyeH: 1.0,  brow: 0.0,   mouth: 'flat',       blush: false, tilt: 0 },
  curious:     { eyeH: 1.1,  brow: 0.45,  mouth: 'small',      blush: false, tilt: 0.05 },
  suspicious:  { eyeH: 0.55, brow: -0.6,  mouth: 'flat',       blush: false, tilt: -0.04 },
  worried:     { eyeH: 1.15, brow: 0.7,   mouth: 'frown',      blush: false, tilt: -0.04 },
  shocked:     { eyeH: 1.35, brow: 0.9,   mouth: 'open',       blush: false, tilt: 0.03 },
  terrified:   { eyeH: 1.45, brow: 1.0,   mouth: 'scream',     blush: false, tilt: -0.05 },
  angry:       { eyeH: 0.85, brow: -0.95, mouth: 'frown',      blush: false, tilt: 0.04 },
  smug:        { eyeH: 0.8,  brow: -0.2,  mouth: 'smile',      blush: false, tilt: 0.05 },
  eerie_smile: { eyeH: 1.15, brow: -0.1,  mouth: 'wide_smile', blush: false, tilt: 0.06 },
  entity:      { eyeH: 1.2,  brow: -0.2,  mouth: 'wide_smile', entity: true, tilt: 0.05 },
  relieved:    { eyeH: 0.9,  brow: 0.25,  mouth: 'smile',      blush: true,  tilt: 0.02 },
  determined:  { eyeH: 0.9,  brow: -0.55, mouth: 'flat',       blush: false, tilt: -0.02 },
};

function darkenHex(hex, factor = 0.78) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length !== 7) return '#222630';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function resolveStyle(spec, cast = null) {
  const custom = (cast && cast[spec.id]) || spec.style || null;
  const base = CHAR_STYLES[spec.id] || CHAR_STYLES.arin;
  const merged = custom ? { ...base, ...custom } : { ...base };
  // Normalize legacy & custom aliases
  merged.hairColor = merged.hairColor || merged.hair || '#2A1E1A';
  merged.shade = merged.shade || darkenHex(merged.skin || '#F2C9A8', 0.86);
  merged.topShade = merged.topShade || darkenHex(merged.top || '#18A08E', 0.76);
  merged.pantsShade = merged.pantsShade || darkenHex(merged.pants || '#2F466E', 0.80);
  merged.shoe = merged.shoe || '#F2F4F8';
  merged.shoeStyle = merged.shoeStyle || 'sneakers';
  merged.outfit = merged.outfit || (merged.plaid ? 'plaid' : merged.pocket ? 'hoodie' : 'sweater');
  if (!merged.hairStyle) {
    if (merged.spiky) merged.hairStyle = 'spiky';
    else if (merged.longHair) merged.hairStyle = 'long_straight';
    else merged.hairStyle = 'parted';
  }
  if (!merged.facialHair && merged.beard) merged.facialHair = 'full_beard';
  if (merged.glasses === true) merged.glasses = 'round';
  return merged;
}

function drawHeldProp(propId) {
  if (!propId) return;
  ctx.save();
  if (propId === 'cash_bill' || propId === 'money') {
    fillRR(-26, -14, 52, 28, 4, '#6EDB88', INK, 3.2);
    ell(0, 0, 8, 8, '#3B9E56', INK, 2);
  } else if (propId === 'key') {
    ell(-14, 0, 12, 12, '#F2C94C', INK, 3.2);
    ell(-14, 0, 4, 4, '#14161D', null, 0);
    fillRR(-2, -4, 34, 8, 2, '#F2C94C', INK, 3.0);
    fillRR(18, 4, 5, 8, 1, '#F2C94C', INK, 2.2);
    fillRR(26, 4, 5, 10, 1, '#F2C94C', INK, 2.2);
  } else if (propId === 'phone') {
    fillRR(-14, -24, 28, 48, 5, '#1F2633', INK, 3.2);
    fillRR(-10, -18, 20, 36, 2, '#7DE2FF', null, 0);
  } else if (propId === 'letter' || propId === 'envelope') {
    fillRR(-24, -16, 48, 32, 3, '#F8F4E6', INK, 3.2);
    line([[-24, -16], [0, 4], [24, -16]], INK, 2.6);
  } else if (propId === 'watch') {
    fillRR(-7, -24, 14, 48, 4, '#5C3A21', INK, 2.8);
    ell(0, 0, 13, 13, '#F2C94C', INK, 3.2);
    ell(0, 0, 9, 9, '#FFF8E0', INK, 1.8);
    line([[-6, -5], [6, 6]], '#C92A2A', 2.2);
  } else if (propId === 'box') {
    fillRR(-20, -18, 40, 36, 4, '#8C5A34', INK, 3.2);
    line([[-20, -4], [20, -4]], INK, 3.0);
    fillRR(-5, -8, 10, 8, 2, '#F2C94C', INK, 2.2);
  } else if (propId === 'flashlight') {
    fillRR(-9, -18, 18, 38, 4, '#D9A63B', INK, 3.2);
    ctx.save();
    const cone = ctx.createLinearGradient(0, 20, 0, 360);
    cone.addColorStop(0, 'rgba(255, 232, 140, 0.48)');
    cone.addColorStop(1, 'rgba(255, 220, 110, 0.0)');
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(-10, 20); ctx.lineTo(10, 20); ctx.lineTo(150, 360); ctx.lineTo(-150, 360); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (propId === 'knife') {
    fillRR(-5, -14, 10, 18, 3, '#3B2820', INK, 2.8);
    poly([[-5, 4], [5, 4], [8, 52], [-4, 44]], '#DCE6F2', INK, 3.0);
  } else if (propId === 'ring') {
    ell(0, 0, 12, 12, 'rgba(0,0,0,0)', '#F2C94C', 4.5);
    poly([[0, -18], [6, -12], [0, -6], [-6, -12]], '#9EEBFF', INK, 2.2);
  } else if (propId === 'clipboard' || propId === 'folder') {
    fillRR(-20, -26, 40, 52, 4, '#C88D48', INK, 3.2);
    fillRR(-15, -18, 30, 38, 2, '#F7F4EA', INK, 2.0);
    fillRR(-8, -30, 16, 10, 2, '#9AA4B4', INK, 2.4);
  } else if (propId === 'coffee' || propId === 'cup') {
    poly([[-12, -16], [12, -16], [9, 16], [-9, 16]], '#F4F1EA', INK, 3.0);
    fillRR(-14, -20, 28, 7, 3, '#3A2A22', INK, 2.6);
    fillRR(-11, -4, 22, 10, 1, '#C98A54', INK, 1.8);
  } else if (propId === 'ticket' || propId === 'badge') {
    fillRR(-22, -13, 44, 26, 3, '#FFE066', INK, 3.0);
    line([[-14, -4], [14, -4]], INK, 2.2);
    line([[-14, 4], [8, 4]], INK, 2.2);
  } else if (propId === 'bag' || propId === 'briefcase') {
    fillRR(-24, -14, 48, 34, 5, '#4A3426', INK, 3.2);
    fillRR(-9, -22, 18, 10, 4, 'rgba(0,0,0,0)', INK, 3.2);
    fillRR(-5, -2, 10, 8, 2, '#F2C94C', INK, 2.0);
  } else {
    fillRR(-16, -12, 32, 24, 4, '#6EDB88', INK, 3.0);
  }
  ctx.restore();
}

// Crisp cartoon shoe renderer (5 distinct styles)
function drawShoe(x, y, style, color) {
  ctx.save();
  ctx.translate(x, y);
  if (style === 'boots') {
    fillRR(-15, -10, 32, 22, 6, color, INK, 3.8);
    fillRR(-15, 2, 44, 20, 8, color, INK, 4.0);
    // Chunky tread sole
    fillRR(-16, 17, 46, 8, 3, '#1C1E26', INK, 2.8);
    line([[10, 5], [16, 5]], '#FFFFFF', 2.0);
  } else if (style === 'loafers') {
    fillRR(-14, 4, 42, 18, 9, color, INK, 3.8);
    fillRR(-14, 17, 43, 6, 2, '#1A1C24', INK, 2.4);
    line([[4, 9], [16, 9]], darkenHex(color, 0.55), 2.5);
  } else if (style === 'heels') {
    poly([[-14, 2], [24, 14], [26, 22], [-14, 22]], color, INK, 3.6);
    fillRR(-14, 12, 8, 13, 2, '#1C1E26', INK, 2.6);
  } else if (style === 'sandals') {
    fillRR(-14, 14, 42, 9, 4, color, INK, 3.4);
    fillRR(-8, 6, 24, 8, 4, color, INK, 3.0);
  } else {
    // Crisp sneakers (ref_2 style with white rubber sole, toe cap & laces!)
    fillRR(-14, 0, 42, 22, 10, color, INK, 4.0);
    // White rubber sole
    fillRR(-14, 15, 43, 8, 4, '#F5F7FA', INK, 3.0);
    // Toe cap & lace ticks
    line([[14, 2], [22, 15]], INK, 2.2);
    line([[6, 5], [12, 4]], '#FFFFFF', 2.4);
    line([[10, 9], [16, 8]], '#FFFFFF', 2.4);
  }
  ctx.restore();
}

// Crisp articulated cartoon hand (palm + thumb + fingers, not a plain circle!)
function drawHand(x, y, skin, shade, poseType = 'open', isFront = true) {
  ctx.save();
  ctx.translate(x, y);
  if (poseType === 'point') {
    // Closed palm + extended index finger
    ell(0, 2, 10.5, 10, skin, INK, 3.4);
    fillRR(4, 2, 16, 7.5, 3.5, skin, INK, 3.0);
    ell(-5, -4, 5.5, 4.5, shade, INK, 2.6);
  } else if (poseType === 'fist') {
    fillRR(-10, -8, 20, 18, 7, skin, INK, 3.4);
    line([[-4, 2], [6, 2]], INK, 2.2);
    ell(5, -4, 5, 4.5, shade, INK, 2.4);
  } else {
    // Clean relaxed cartoon hand with distinct thumb & finger division
    ell(0, 3, 10.5, 11.5, skin, INK, 3.4);
    // Thumb pointing forward
    ctx.save();
    ctx.translate(isFront ? 8 : -8, -1);
    ctx.rotate(isFront ? -0.45 : 0.45);
    ell(0, 0, 6.2, 4.2, skin, INK, 3.0);
    ctx.restore();
    // Subtle finger crease lines
    line([[-3, 8], [-3, 13]], INK, 2.0);
    line([[3, 8], [3, 13]], INK, 2.0);
  }
  ctx.restore();
}

// Modular torso outfit renderer (8 distinct clothing styles)
function drawTorsoOutfit(st, bodyW, bodyH) {
  const halfW = bodyW / 2;
  const topY = -bodyH;

  // Base torso silhouette
  fillRR(-halfW, topY, bodyW, bodyH, 22, st.top, INK, 4.6);

  // Subtle cel-shading strip on back edge
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-halfW, topY, Math.round(bodyW * 0.26), bodyH, [22, 0, 0, 22]);
  ctx.fillStyle = st.topShade;
  ctx.fill();
  ctx.restore();

  // Outfit-specific details
  if (st.outfit === 'hoodie') {
    // Kangaroo pocket + hood drawstrings + ribbed bottom hem
    fillRR(-halfW * 0.52, -46, bodyW * 0.52, 28, 8, st.topShade, INK, 3.0);
    line([[-9, topY + 6], [-11, topY + 42]], '#F2F4F8', 3.0);
    line([[9, topY + 6], [11, topY + 40]], '#F2F4F8', 3.0);
    fillRR(-halfW + 2, -14, bodyW - 4, 14, 6, st.topShade, INK, 2.8);
  } else if (st.outfit === 'jacket' || st.outfit === 'labcoat') {
    // Open jacket / labcoat showing inner shirt!
    const inner = st.shirt || '#F2F4F8';
    fillRR(-16, topY + 4, 32, bodyH - 8, 4, inner, INK, 3.0);
    // Lapels
    poly([[-16, topY + 4], [-30, topY + 34], [-16, topY + 46]], st.topShade, INK, 2.8);
    poly([[16, topY + 4], [30, topY + 34], [16, topY + 46]], st.top, INK, 2.8);
    if (st.outfit === 'labcoat') {
      fillRR(16, -54, 18, 20, 3, st.topShade, INK, 2.4);
      line([[22, -62], [22, -52]], '#FF3355', 3.0); // pocket pen
    }
  } else if (st.outfit === 'suit') {
    const inner = st.shirt || '#F2F4F8';
    const tie = st.tie || '#C93A48';
    poly([[-16, topY + 2], [16, topY + 2], [0, topY + 58]], inner, INK, 3.0);
    poly([[-4, topY + 8], [4, topY + 8], [6, topY + 48], [0, topY + 56], [-6, topY + 48]], tie, INK, 2.4);
    // Crisp jacket lapels
    poly([[-16, topY + 2], [-30, topY + 28], [-12, topY + 54]], st.topShade, INK, 2.8);
    poly([[16, topY + 2], [30, topY + 28], [12, topY + 54]], st.top, INK, 2.8);
    ell(0, -48, 3.5, 3.5, INK, null, 0);
    ell(0, -28, 3.5, 3.5, INK, null, 0);
  } else if (st.outfit === 'coat' || st.outfit === 'trench') {
    // Long double-breasted trench/overcoat + waist belt
    fillRR(-halfW - 4, -22, bodyW + 8, 52, 10, st.top, INK, 4.2);
    poly([[-18, topY + 2], [-32, topY + 32], [-10, topY + 46]], st.topShade, INK, 2.8);
    poly([[18, topY + 2], [32, topY + 32], [10, topY + 46]], st.top, INK, 2.8);
    fillRR(-halfW - 2, -26, bodyW + 4, 12, 4, st.topShade, INK, 3.0);
    fillRR(-6, -28, 12, 16, 2, '#D9A63B', INK, 2.4); // belt buckle
  } else if (st.outfit === 'plaid') {
    line([[-halfW + 4, -84], [halfW - 4, -84]], INK, 2.4);
    line([[-halfW + 4, -44], [halfW - 4, -44]], INK, 2.4);
    line([[0, topY + 4], [0, -2]], INK, 2.4);
    line([[-20, topY + 6], [-20, -2]], INK, 1.8);
    line([[20, topY + 6], [20, -2]], INK, 1.8);
    // Shirt collar
    poly([[-16, topY + 2], [0, topY + 18], [16, topY + 2]], st.topShade, INK, 2.6);
  } else if (st.outfit === 'tshirt') {
    // Crew neck collar trim
    ctx.beginPath();
    ctx.arc(0, topY + 2, 16, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  } else {
    // Sweater / default knit collar + ribbed bottom
    fillRR(-16, topY - 4, 32, 12, 6, st.topShade, INK, 3.0);
    fillRR(-halfW + 2, -14, bodyW - 4, 14, 6, st.topShade, INK, 2.8);
  }

  // Re-stroke clean outer torso border
  fillRR(-halfW, topY, bodyW, bodyH, 22, 'rgba(0,0,0,0)', INK, 4.6);

  // Optional accessories
  if (st.badge) fillRR(12, -98, 18, 20, 4, '#FFD426', INK, 2.6);
  if (Array.isArray(st.accessories) && st.accessories.includes('scarf')) {
    const scarfColor = st.scarfColor || '#D94350';
    fillRR(-28, topY - 8, 56, 20, 9, scarfColor, INK, 3.4);
    fillRR(8, topY + 6, 16, 44, 6, scarfColor, INK, 3.2);
  }
  if (Array.isArray(st.accessories) && st.accessories.includes('apron')) {
    fillRR(-28, -96, 56, 98, 8, '#F4F1E8', INK, 3.2);
    line([[-36, -42], [36, -42]], INK, 2.8);
  }
}

// Modular back-hair layer (drawn behind the head)
function drawHairBack(st) {
  const c = st.hairColor;
  if (st.hairStyle === 'long_straight') {
    fillRR(-48, -26, 96, 86, 24, c, INK, 4.4);
  } else if (st.hairStyle === 'bob') {
    fillRR(-47, -24, 94, 64, 26, c, INK, 4.4);
  } else if (st.hairStyle === 'ponytail') {
    // Swept back ponytail behind head
    poly([[-34, -22], [-66, -12], [-72, 26], [-50, 38], [-32, 8]], c, INK, 4.2);
    fillRR(-44, -22, 14, 18, 6, st.accentColor || '#E85D75', INK, 2.8);
  } else if (st.hairStyle === 'bun') {
    ell(-28, -46, 20, 18, c, INK, 4.2);
  } else if (st.hairStyle === 'curly') {
    for (const [cx, cy, r] of [[-38, -22, 18], [-24, -44, 19], [0, -50, 21], [24, -44, 19], [38, -22, 18], [-42, 0, 15], [42, 0, 15]]) {
      ell(cx, cy, r, r, c, INK, 4.0);
    }
  }
}

// Modular front-hair / headwear layer (10 distinct styles!)
function drawHairFront(st) {
  const c = st.hairColor;
  switch (st.hairStyle) {
    case 'spiky':
      poly([
        [-42, -10], [-40, -34], [-22, -58], [-10, -40], [4, -62], [16, -42], [34, -56], [42, -26], [40, -8],
        [28, -22], [10, -24], [-10, -24], [-28, -20],
      ], c, INK, 4.2);
      break;
    case 'parted':
      poly([
        [-43, -6], [-41, -34], [-20, -50], [6, -53], [32, -46], [43, -24], [42, -6],
        [30, -22], [12, -16], [-2, -28], [-22, -20], [-36, -16],
      ], c, INK, 4.2);
      break;
    case 'curly':
      for (const [cx, cy, r] of [[-28, -32, 14], [-10, -36, 15], [10, -36, 15], [28, -30, 14]]) {
        ell(cx, cy, r, r * 0.85, c, INK, 3.6);
      }
      break;
    case 'bob':
    case 'long_straight':
      poly([
        [-44, -6], [-42, -36], [-20, -52], [4, -53], [28, -48], [43, -30], [44, -6],
        [30, -24], [14, -18], [0, -26], [-18, -18], [-34, -22],
      ], c, INK, 4.2);
      break;
    case 'ponytail':
    case 'bun':
      poly([
        [-43, -10], [-38, -36], [-16, -50], [10, -50], [34, -42], [42, -18], [41, -10],
        [24, -24], [0, -28], [-24, -24],
      ], c, INK, 4.2);
      break;
    case 'buzz':
      ctx.beginPath();
      ctx.arc(0, -4, 42, Math.PI + 0.18, -0.18);
      ctx.quadraticCurveTo(0, -26, -41, -12);
      ctx.closePath();
      ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.0; ctx.stroke();
      break;
    case 'bald_ring':
      // Elderly side tufts + gentle scalp shine
      ell(-39, -10, 10, 14, c, INK, 3.4);
      ell(39, -10, 10, 14, c, INK, 3.4);
      ctx.save(); ctx.globalAlpha = 0.45;
      ell(-10, -30, 10, 5, '#FFFFFF', null, 0);
      ctx.restore();
      break;
    case 'cap': {
      const capColor = st.hatColor || st.top || '#2B5B9E';
      ctx.beginPath();
      ctx.arc(0, -14, 43, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = capColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.stroke();
      // Visor brim sticking forward
      fillRR(8, -22, 48, 12, 6, darkenHex(capColor, 0.78), INK, 3.8);
      ell(0, -56, 6, 4, darkenHex(capColor, 0.72), INK, 2.6);
      break;
    }
    case 'beanie': {
      const hatColor = st.hatColor || '#C94444';
      ctx.beginPath();
      ctx.arc(0, -14, 43, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = hatColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.stroke();
      fillRR(-44, -24, 88, 18, 8, darkenHex(hatColor, 0.82), INK, 3.8);
      for (const rx of [-26, -10, 6, 22]) line([[rx, -23], [rx, -7]], INK, 2.2);
      break;
    }
    default:
      poly([
        [-43, -8], [-40, -34], [-22, -48], [0, -52], [24, -48], [40, -32], [43, -8],
        [26, -22], [0, -24], [-26, -22],
      ], c, INK, 4.2);
      break;
  }
}

function computeActionPose(action, lt, t) {
  const sp = clamp(ease('backOut', clamp(lt / 0.35)));
  const p = {
    seated: false, walk: 0, armL: 0.08, armR: 0.08,
    lean: 0, dy: 0, lookX: 0, lookY: 0, heldProp: null, handPose: 'open',
  };
  switch (action) {
    case 'walk': p.walk = lt * 8.5; break;
    case 'run': p.walk = lt * 14.0; p.lean = 0.14; p.handPose = 'fist'; break;
    case 'sit': p.seated = true; p.armL = 0.45; p.armR = 0.45; break;
    case 'sit_tense': p.seated = true; p.lean = 0.08; p.armL = 0.55; p.armR = 0.55; p.handPose = 'fist'; break;
    case 'type_laptop': p.seated = true; p.armL = 0.85 + Math.sin(lt * 16) * 0.08; p.armR = 0.85 + Math.cos(lt * 16) * 0.08; p.lookY = 0.5; break;
    case 'hand_object': p.armR = lerp(0.2, 1.38, sp); break;
    case 'reach': p.armR = lerp(0.15, 1.25, sp); p.armL = 0.25; break;
    case 'point': p.armR = lerp(0.1, 1.42, sp); p.handPose = 'point'; break;
    case 'wave': p.armR = 2.3 + Math.sin(lt * 11) * 0.32; break;
    case 'hold_phone': p.armR = 1.55; p.heldProp = 'phone'; p.lookY = 0.35; break;
    case 'hold_flashlight': p.armR = 1.15 + Math.sin(t * 2.5) * 0.08; p.heldProp = 'flashlight'; break;
    case 'hold_knife': p.armR = 1.28 * sp; p.heldProp = 'knife'; p.handPose = 'fist'; break;
    case 'turn_head': p.lookX = lerp(-0.9, 0.9, sp); break;
    case 'look_down': p.lookY = 0.9; break;
    case 'look_up': p.lookY = -0.85; break;
    case 'step_back': p.walk = lt * 5.0; p.lean = -0.08; break;
    case 'gasp_recoil': p.lean = -0.14 * sp; p.armL = 0.95 * sp; p.armR = 0.95 * sp; p.dy = -10 * sp; break;
    case 'lunge': p.lean = 0.22 * sp; p.armR = 1.5 * sp; p.armL = 0.8 * sp; p.handPose = 'fist'; break;
    case 'crouch': p.dy = 65; p.lean = 0.14; p.armR = 0.9; break;
    case 'knock_door': p.armR = 1.35 + Math.sin(lt * 16) * 0.28; p.handPose = 'fist'; break;
    case 'open_door': p.armR = 1.25 * sp; break;
    case 'stomp': {
      const s = Math.sin(Math.min(Math.PI, lt * 7.5));
      p.walk = s * 1.5; p.dy = -s * 18; p.handPose = 'fist';
      break;
    }
    case 'freeze': break;
    default: p.dy = Math.sin(t * 2.5) * 2.5; break;
  }
  return p;
}

export function drawCharacter(spec, lt, t, pal, d = 2.0, cast = null) {
  const st = resolveStyle(spec, cast);
  const ex = EXPRESSIONS[spec.expression] || EXPRESSIONS.neutral;
  const pose = computeActionPose(spec.action || 'idle', lt, t);
  const heldProp = spec.heldProp || pose.heldProp;

  // Build proportions
  const build = st.build || (st.tall ? 'tall' : 'average');
  const buildScale = build === 'kid' ? 0.78 : build === 'tall' ? 1.09 : build === 'elderly' ? 0.96 : 1.0;
  const bodyW = build === 'broad' ? 96 : build === 'slim' ? 74 : 84;
  const bodyH = build === 'kid' ? 108 : 128;
  const headScale = build === 'kid' ? 1.14 : 1.0;
  const elderlyStoop = build === 'elderly' ? 0.05 : 0;

  // Real lateral stage movement (from -> to) across the shot!
  const prog = clamp(lt / Math.max(0.25, d));
  const moveE = ease('easeInOut', prog);
  const startX = spec.from?.x ?? spec.position?.x ?? 540;
  const startY = spec.from?.y ?? spec.position?.y ?? 1380;
  const endX = spec.to?.x ?? spec.position?.x ?? startX;
  const endY = spec.to?.y ?? spec.position?.y ?? startY;
  const x = lerp(startX, endX, moveE);
  const y = lerp(startY, endY, moveE) + pose.dy;

  const flipX = spec.facing === 'left' ? -1 : 1;
  const baseScale = (spec.position?.scale ?? 1.48) * buildScale;

  // Natural living blink every ~3.2s
  const blinkCycle = (t + startX * 0.007) % 3.2;
  const blink = blinkCycle > 3.06 ? Math.sin(((blinkCycle - 3.06) / 0.14) * Math.PI) : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX * baseScale, baseScale);
  ctx.rotate(pose.lean + elderlyStoop);

  const bob = Math.abs(Math.sin(pose.walk)) * -7;
  const stride = Math.sin(pose.walk);
  const seated = Boolean(spec.seated || pose.seated);
  const legW = build === 'broad' ? 28 : build === 'slim' ? 22 : 26;
  const shortSleeves = st.outfit === 'tshirt';

  // Soft ground shadow
  ell(0, 6, 56, 13, 'rgba(10, 14, 24, 0.35)', null, 0);

  // Legs + Crisp Shoes
  if (!seated) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 18, -148 + bob);
      ctx.rotate(side * stride * 0.34);
      const legFill = side < 0 ? st.pantsShade : st.pants;
      if (st.bottomStyle === 'shorts') {
        fillRR(-legW / 2, 0, legW, 56, 10, legFill, INK, 4.0);
        fillRR(-legW / 2 + 2, 48, legW - 4, 78, 9, st.skin, INK, 3.8);
      } else {
        fillRR(-legW / 2, 0, legW, 126, 12, legFill, INK, 4.2);
        // Clean pant hem cuff
        line([[-legW / 2 + 2, 114], [legW / 2 - 2, 114]], INK, 2.4);
      }
      drawShoe(0, 118, st.shoeStyle, st.shoe);
      ctx.restore();
    }
    if (st.bottomStyle === 'skirt') {
      poly([[-36, -154 + bob], [36, -154 + bob], [48, -86 + bob], [-48, -86 + bob]], st.pants, INK, 4.2);
    }
  } else {
    fillRR(-36, -150, 78, 34, 14, st.pants, INK, 4.2);
    fillRR(18, -138, 28, 116, 12, st.pants, INK, 4.2);
    drawShoe(30, -28, st.shoeStyle, st.shoe);
  }

  ctx.save();
  ctx.translate(0, -144 + bob);

  // Back arm with sleeve cuff + articulated hand
  ctx.save();
  ctx.translate(-bodyW * 0.42, -bodyH + 18);
  ctx.rotate(0.18 + stride * 0.28 - pose.armL);
  if (shortSleeves) {
    fillRR(-11, 0, 22, 42, 10, st.topShade, INK, 4.0);
    fillRR(-9.5, 36, 19, 64, 9, st.shade, INK, 3.6);
  } else {
    fillRR(-11.5, 0, 23, 98, 11, st.topShade, INK, 4.2);
    line([[-10, 86], [10, 86]], INK, 2.4);
  }
  drawHand(0, 104, st.shade, st.shade, pose.handPose, false);
  ctx.restore();

  // Modular Torso Outfit
  drawTorsoOutfit(st, bodyW, bodyH);

  // Front arm with sleeve cuff + articulated hand + prop
  ctx.save();
  ctx.translate(bodyW * 0.36, -bodyH + 20);
  ctx.rotate(-0.15 - stride * 0.28 - pose.armR);
  if (shortSleeves) {
    fillRR(-11, 0, 22, 42, 10, st.top, INK, 4.0);
    fillRR(-9.5, 36, 19, 64, 9, st.skin, INK, 3.6);
  } else {
    fillRR(-11.5, 0, 23, 98, 11, st.top, INK, 4.2);
    line([[-10, 86], [10, 86]], INK, 2.4);
  }
  drawHand(0, 104, st.skin, st.shade, pose.handPose, true);
  if (heldProp) {
    ctx.save();
    ctx.translate(8, 112);
    ctx.rotate(pose.armR * 0.85);
    drawHeldProp(heldProp);
    ctx.restore();
  }
  ctx.restore();

  // Neck connector (subtle crisp cartoon neck)
  fillRR(-11, -bodyH - 14, 22, 20, 6, st.shade, INK, 3.6);

  // Clean rounded cartoon head (crisp ref_2 face!)
  ctx.save();
  ctx.translate(0, -bodyH - 48);
  ctx.scale(headScale, headScale);
  ctx.rotate(ex.tilt);

  // Back hair layer
  drawHairBack(st);

  // Back ear
  ell(-40, 4, 8, 10, st.shade, INK, 3.6);
  line([[-42, 1], [-38, 6]], INK, 2.0);

  // Smooth round head with crisp thick outline
  ell(0, 0, 42, 44, st.skin, INK, 4.6);

  // Subtle moody rim highlight on front edge
  ctx.save(); ctx.globalAlpha = 0.32;
  ctx.beginPath(); ctx.arc(0, 0, 39, -0.7, 0.7); ctx.strokeStyle = pal?.accent || '#FFE28A'; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();

  const fx = 6 + pose.lookX * 6;
  const fy = pose.lookY * 4;

  // Crisp nose detail
  ctx.beginPath();
  ctx.moveTo(fx + 2, fy + 4);
  ctx.quadraticCurveTo(fx + 6, fy + 8, fx + 1, fy + 10);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();

  // Eyes (clean crisp ref_2 eyes with natural blinking & expressions)
  for (const dx of [-13, 13]) {
    const exX = fx + dx;
    if (blink > 0.68) {
      line([[exX - 7, fy], [exX + 7, fy]], INK, 3.6);
    } else if (ex.entity) {
      ell(exX, fy, 8, 8, '#090C14', INK, 2.5);
      ell(exX, fy, 3.2, 3.2, '#FF3355', null, 0);
    } else if (ex.eyeH > 1.25) {
      ell(exX, fy, 8.5, 9.5, '#FFFFFF', INK, 3.0);
      ell(exX + 1.2, fy, 3.5, 3.5, INK, null, 0);
      ell(exX - 0.5, fy - 2, 1.5, 1.5, '#FFFFFF', null, 0);
    } else {
      ell(exX, fy, 5.2, 6.4 * ex.eyeH, INK, null, 0);
      ell(exX - 1.5, fy - 2.2, 1.9, 1.9, '#FFFFFF', null, 0);
    }
    // Expressive eyebrows
    const by = fy - 14 - ex.brow * 5;
    line([[exX - 8, by + (dx < 0 ? ex.brow * 3 : -ex.brow * 3)], [exX + 8, by + (dx < 0 ? -ex.brow * 3 : ex.brow * 3)]], INK, 3.4);
  }

  // Glasses variants (round / rect / sunglasses)
  if (st.glasses === 'round') {
    ell(fx - 13, fy, 12, 11, 'rgba(255,255,255,0.14)', INK, 3.2);
    ell(fx + 13, fy, 12, 11, 'rgba(255,255,255,0.14)', INK, 3.2);
    line([[fx - 1, fy], [fx + 1, fy]], INK, 3.2);
  } else if (st.glasses === 'rect') {
    fillRR(fx - 25, fy - 9, 23, 18, 4, 'rgba(255,255,255,0.14)', INK, 3.2);
    fillRR(fx + 2, fy - 9, 23, 18, 4, 'rgba(255,255,255,0.14)', INK, 3.2);
    line([[fx - 2, fy], [fx + 2, fy]], INK, 3.2);
  } else if (st.glasses === 'sunglasses') {
    fillRR(fx - 25, fy - 9, 23, 17, 5, '#141720', INK, 3.2);
    fillRR(fx + 2, fy - 9, 23, 17, 5, '#141720', INK, 3.2);
    line([[fx - 2, fy - 2], [fx + 2, fy - 2]], INK, 3.2);
    line([[fx - 20, fy - 4], [fx - 12, fy + 2]], 'rgba(255,255,255,0.35)', 2.4);
    line([[fx + 7, fy - 4], [fx + 15, fy + 2]], 'rgba(255,255,255,0.35)', 2.4);
  }

  // Freckles / Blush / Elderly cheek lines
  if (st.freckles) {
    for (const [dx, dy] of [[-19, 9], [-15, 11], [-22, 12], [17, 9], [21, 11], [15, 12]]) {
      ell(fx + dx, fy + dy, 1.3, 1.3, '#8C5B3C', null, 0);
    }
  }
  if (ex.blush) {
    ell(fx - 22, fy + 11, 7, 4, 'rgba(255, 130, 140, 0.45)', null, 0);
    ell(fx + 22, fy + 11, 7, 4, 'rgba(255, 130, 140, 0.45)', null, 0);
  }
  if (build === 'elderly') {
    line([[fx - 24, fy + 14], [fx - 20, fy + 20]], st.shade, 2.2);
    line([[fx + 22, fy + 14], [fx + 18, fy + 20]], st.shade, 2.2);
  }

  // Facial hair variants
  if (st.facialHair === 'full_beard') {
    ctx.beginPath(); ctx.arc(fx, 10, 34, 0.15, Math.PI - 0.15); ctx.closePath();
    ctx.fillStyle = st.hairColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke();
  } else if (st.facialHair === 'goatee') {
    poly([[fx - 11, 20], [fx + 11, 20], [fx + 8, 36], [fx, 40], [fx - 8, 36]], st.hairColor, INK, 3.0);
  } else if (st.facialHair === 'mustache') {
    poly([[fx - 16, fy + 16], [fx - 4, fy + 11], [fx, fy + 14], [fx + 4, fy + 11], [fx + 16, fy + 16], [fx, fy + 18]], st.hairColor, INK, 2.8);
  } else if (st.facialHair === 'stubble') {
    ctx.save(); ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(fx, 10, 33, 0.2, Math.PI - 0.2); ctx.closePath();
    ctx.fillStyle = st.hairColor; ctx.fill();
    ctx.restore();
  }

  // Expressive mouth
  const my = fy + 19;
  if (ex.mouth === 'smile' || ex.mouth === 'wide_smile') {
    const w = ex.mouth === 'wide_smile' ? 16 : 11;
    ctx.beginPath(); ctx.moveTo(fx - w, my - 2); ctx.quadraticCurveTo(fx, my + (ex.mouth === 'wide_smile' ? 14 : 9), fx + w, my - 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  } else if (ex.mouth === 'frown') {
    ctx.beginPath(); ctx.moveTo(fx - 10, my + 4); ctx.quadraticCurveTo(fx, my - 5, fx + 10, my + 4);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  } else if (ex.mouth === 'open' || ex.mouth === 'scream') {
    ell(fx, my + 2, ex.mouth === 'scream' ? 10 : 7, ex.mouth === 'scream' ? 12 : 8, '#2B161E', INK, 3.2);
  } else if (ex.mouth === 'small') {
    ell(fx, my + 1, 4.5, 4.5, '#2B161E', INK, 2.4);
  } else {
    line([[fx - 9, my + 1], [fx + 9, my + 1]], INK, 3.2);
  }

  // Front hair / headwear layer
  drawHairFront(st);

  // Floating animated ref_1 emotion icons above head
  if (spec.emote) {
    const bobE = Math.sin(t * 5.0) * 5;
    ctx.save();
    ctx.scale(flipX, 1);
    ctx.translate(0, -78 + bobE);
    if (spec.emote === 'question') {
      ctx.font = '900 44px Inter, sans-serif'; ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.textAlign = 'center'; ctx.strokeText('?', 28, 0); ctx.fillText('?', 28, 0);
    } else if (spec.emote === 'alert') {
      ctx.font = '900 48px Inter, sans-serif'; ctx.fillStyle = '#FFD426'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.textAlign = 'center'; ctx.strokeText('!', 30, 0); ctx.fillText('!', 30, 0);
    } else if (spec.emote === 'stress') {
      ell(-16, -6, 18, 13, '#4B536B', INK, 3); ell(14, -6, 18, 13, '#4B536B', INK, 3); ell(0, -14, 22, 16, '#5D6682', INK, 3);
      line([[-10, 10], [-14, 22]], '#FF4D5E', 3); line([[0, 12], [-3, 24]], '#FF4D5E', 3); line([[10, 10], [7, 22]], '#FF4D5E', 3);
    } else if (spec.emote === 'sweat') {
      ctx.beginPath(); ctx.moveTo(42, 14); ctx.quadraticCurveTo(51, 28, 42, 34); ctx.quadraticCurveTo(33, 28, 42, 14);
      ctx.fillStyle = '#6AE3FF'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
  ctx.restore();
}
