// Upgraded 30fps Graphic-Novel / Anime-Noir Rigged 2D Vector Character System
// Features:
// - Sculpted 3/4 graphic-novel head/jaw, cel-shadow planes, neon rim light, anime-noir expressive eyes & smooth blink
// - True 2-segment jointed arms (shoulder -> elbow -> forearm -> articulated hand) & 2-segment jointed legs (hip -> knee -> shin)
// - Tapered athletic torso silhouettes with 8 outfit styles, swaying spring drawstrings & layered swaying hair with specular shine
// - Live prop glow (phone screen illuminating face/hoodie, flashlight beam), lip-sync talking animation, and lateral stage movement
import { ctx, INK, clamp, lerp, ease, poly, fillRR, ell, line } from './lib.js';

const CHAR_STYLES = {
  arin:      { skin: '#F0C7A8', shade: '#C99677', hairColor: '#12151E', hairHi: '#2C3A52', hairStyle: 'spiky', outfit: 'hoodie', top: '#14232E', topShade: '#0B141C', pants: '#1D273B', shoe: '#E8EDF5', shoeStyle: 'sneakers' },
  detective: { skin: '#E6BA96', shade: '#BE8E6B', hairColor: '#36251E', hairHi: '#5A3F33', hairStyle: 'parted', outfit: 'suit', top: '#20385C', topShade: '#13233D', shirt: '#EBF0F7', tie: '#C93A48', pants: '#172236', shoe: '#1C2029', shoeStyle: 'loafers', badge: true, glasses: 'rect' },
  stranger:  { skin: '#DFCFC6', shade: '#B29D94', hairColor: '#11131A', hairHi: '#2A3040', hairStyle: 'parted', outfit: 'coat', top: '#242938', topShade: '#151822', pants: '#151821', shoe: '#13151C', shoeStyle: 'boots', build: 'tall' },
  girl:      { skin: '#F2CCB0', shade: '#CE9B7A', hairColor: '#2B1A14', hairHi: '#4D2F24', hairStyle: 'long_straight', outfit: 'sweater', top: '#D99422', topShade: '#A66D12', pants: '#273859', shoe: '#EEF2F7', shoeStyle: 'sneakers', build: 'slim' },
  scientist: { skin: '#EDCBAD', shade: '#C59A7C', hairColor: '#455063', hairHi: '#6E7C94', hairStyle: 'curly', outfit: 'labcoat', top: '#DCE4EE', topShade: '#AEBCD0', shirt: '#2E5A8A', pants: '#243047', shoe: '#1E232E', shoeStyle: 'loafers', glasses: 'round' },
  civilian:  { skin: '#D4A07A', shade: '#A87450', hairColor: '#1B1615', hairHi: '#382E2B', hairStyle: 'buzz', outfit: 'jacket', top: '#5D3C85', topShade: '#412761', shirt: '#EEF2F7', pants: '#343947', shoe: '#EEF2F7', shoeStyle: 'sneakers', glasses: 'rect' },
  nora:      { skin: '#F2CCB0', shade: '#CE9B7A', hairColor: '#2E1C14', hairHi: '#523326', hairStyle: 'ponytail', outfit: 'jacket', top: '#1E6E52', topShade: '#134D38', shirt: '#F5EFE0', pants: '#222E47', shoe: '#472D20', shoeStyle: 'boots', build: 'slim' },
  landlord:  { skin: '#E5BDA0', shade: '#BD8F70', hairColor: '#6C7585', hairHi: '#959EB0', hairStyle: 'bald_ring', outfit: 'plaid', top: '#9E3030', topShade: '#701E1E', pants: '#2F3340', shoe: '#22252E', shoeStyle: 'boots', facialHair: 'full_beard', build: 'broad' },
};

const EXPRESSIONS = {
  neutral:     { eyeH: 1.0,  pupil: 1.0,  brow: 0.0,   mouth: 'flat',       blush: false, tilt: 0 },
  curious:     { eyeH: 1.1,  pupil: 1.0,  brow: 0.45,  mouth: 'small',      blush: false, tilt: 0.05 },
  suspicious:  { eyeH: 0.52, pupil: 0.85, brow: -0.65, mouth: 'flat',       blush: false, tilt: -0.04 },
  worried:     { eyeH: 1.08, pupil: 0.9,  brow: 0.72,  mouth: 'frown',      blush: false, tilt: -0.05 },
  shocked:     { eyeH: 1.32, pupil: 0.65, brow: 0.92,  mouth: 'open',       blush: false, tilt: 0.04 },
  terrified:   { eyeH: 1.42, pupil: 0.52, brow: 1.0,   mouth: 'scream',     blush: false, tilt: -0.06 },
  angry:       { eyeH: 0.78, pupil: 0.82, brow: -0.95, mouth: 'grit',       blush: false, tilt: 0.05 },
  smug:        { eyeH: 0.78, pupil: 0.95, brow: -0.22, mouth: 'smile',      blush: false, tilt: 0.05 },
  eerie_smile: { eyeH: 1.15, pupil: 0.72, brow: -0.15, mouth: 'wide_smile', blush: false, tilt: 0.07 },
  entity:      { eyeH: 1.2,  pupil: 0.7,  brow: -0.2,  mouth: 'wide_smile', entity: true, tilt: 0.05 },
  relieved:    { eyeH: 0.88, pupil: 1.0,  brow: 0.25,  mouth: 'smile',      blush: true,  tilt: 0.02 },
  determined:  { eyeH: 0.82, pupil: 0.92, brow: -0.58, mouth: 'flat',       blush: false, tilt: -0.02 },
};

function darkenHex(hex, factor = 0.76) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length !== 7) return '#1B202C';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lightenHex(hex, factor = 1.28) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length !== 7) return '#3B4860';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * factor + 14)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * factor + 16)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * factor + 22)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function resolveStyle(spec, cast = null) {
  const custom = (cast && cast[spec.id]) || spec.style || null;
  const base = CHAR_STYLES[spec.id] || CHAR_STYLES.arin;
  const merged = custom ? { ...base, ...custom } : { ...base };
  merged.hairColor = merged.hairColor || merged.hair || '#141720';
  merged.hairHi = merged.hairHi || lightenHex(merged.hairColor, 1.45);
  merged.shade = merged.shade || darkenHex(merged.skin || '#F0C7A8', 0.82);
  merged.topShade = merged.topShade || darkenHex(merged.top || '#14232E', 0.68);
  merged.pantsShade = merged.pantsShade || darkenHex(merged.pants || '#1D273B', 0.72);
  merged.shoe = merged.shoe || '#E8EDF5';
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

function drawRadialGlow(x, y, r, color, alpha = 0.35) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeldProp(propId, pal, t = 0) {
  if (!propId) return;
  ctx.save();
  if (propId === 'phone') {
    const glowCol = pal?.accent || '#00D9FF';
    const pulse = 0.34 + Math.sin(t * 4.5) * 0.06;
    drawRadialGlow(0, -4, 92, glowCol, pulse);
    fillRR(-13, -24, 26, 46, 5, '#131824', INK, 3.2);
    fillRR(-9.5, -19, 19, 36, 2.5, glowCol, null, 0);
    // Screen UI lines
    line([[-6, -12], [6, -12]], '#FFFFFF', 2.0);
    line([[-6, -5], [3, -5]], 'rgba(255,255,255,0.75)', 1.8);
    ell(0, 20, 2, 2, '#4A5568', null, 0);
  } else if (propId === 'cash_bill' || propId === 'money') {
    fillRR(-26, -14, 52, 28, 4, '#6EDB88', INK, 3.2);
    ell(0, 0, 8, 8, '#3B9E56', INK, 2);
  } else if (propId === 'key') {
    ell(-14, 0, 11, 11, '#F2C94C', INK, 3.0);
    ell(-14, 0, 3.5, 3.5, '#14161D', null, 0);
    fillRR(-3, -3.5, 32, 7, 2, '#F2C94C', INK, 2.8);
    fillRR(17, 3.5, 4.5, 8, 1, '#F2C94C', INK, 2.2);
    fillRR(24, 3.5, 4.5, 10, 1, '#F2C94C', INK, 2.2);
  } else if (propId === 'letter' || propId === 'envelope') {
    fillRR(-24, -16, 48, 32, 3, '#F8F4E6', INK, 3.2);
    line([[-24, -16], [0, 4], [24, -16]], INK, 2.6);
  } else if (propId === 'flashlight') {
    fillRR(-8, -18, 16, 36, 4, '#2C3444', INK, 3.0);
    fillRR(-10, 14, 20, 7, 2, '#D9A63B', INK, 2.6);
    ctx.save();
    const cone = ctx.createLinearGradient(0, 20, 0, 380);
    cone.addColorStop(0, 'rgba(255, 236, 150, 0.52)');
    cone.addColorStop(1, 'rgba(255, 220, 110, 0.0)');
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(-10, 20); ctx.lineTo(10, 20); ctx.lineTo(160, 380); ctx.lineTo(-160, 380); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (propId === 'knife') {
    fillRR(-4.5, -14, 9, 18, 3, '#2E1F1A', INK, 2.8);
    poly([[-4.5, 4], [4.5, 4], [7, 54], [-3.5, 46]], '#DCE6F2', INK, 2.8);
    line([[1, 8], [3, 46]], '#FFFFFF', 1.8);
  } else if (propId === 'clipboard' || propId === 'folder') {
    fillRR(-20, -26, 40, 52, 4, '#B87E3C', INK, 3.0);
    fillRR(-15, -18, 30, 38, 2, '#F7F4EA', INK, 2.0);
    fillRR(-8, -30, 16, 10, 2, '#9AA4B4', INK, 2.2);
  } else if (propId === 'coffee' || propId === 'cup') {
    poly([[-12, -16], [12, -16], [9, 16], [-9, 16]], '#F4F1EA', INK, 2.8);
    fillRR(-14, -20, 28, 7, 3, '#2B201A', INK, 2.4);
    fillRR(-11, -4, 22, 10, 1, '#C98A54', INK, 1.8);
  } else if (propId === 'bag' || propId === 'briefcase') {
    fillRR(-24, -14, 48, 34, 5, '#3E2B20', INK, 3.0);
    fillRR(-9, -22, 18, 10, 4, 'rgba(0,0,0,0)', INK, 3.0);
    fillRR(-5, -2, 10, 8, 2, '#F2C94C', INK, 2.0);
  } else {
    fillRR(-15, -11, 30, 22, 4, '#6EDB88', INK, 2.8);
  }
  ctx.restore();
}

function drawShoe(x, y, style, color) {
  ctx.save();
  ctx.translate(x, y);
  if (style === 'boots') {
    fillRR(-13, -10, 28, 20, 5, color, INK, 3.4);
    fillRR(-13, 2, 42, 18, 7, color, INK, 3.6);
    fillRR(-14, 15, 44, 7, 3, '#13161E', INK, 2.4);
  } else if (style === 'loafers') {
    fillRR(-13, 3, 40, 16, 8, color, INK, 3.4);
    fillRR(-13, 15, 41, 5, 2, '#141720', INK, 2.2);
  } else if (style === 'heels') {
    poly([[-13, 2], [23, 13], [25, 20], [-13, 20]], color, INK, 3.2);
    fillRR(-13, 11, 7, 12, 2, '#161922', INK, 2.4);
  } else {
    // Sleek graphic-novel sneakers
    poly([[-13, 2], [14, 1], [29, 10], [29, 19], [-13, 19]], color, INK, 3.4);
    fillRR(-14, 14, 44, 7, 3, '#F4F7FC', INK, 2.6);
    line([[9, 4], [15, 7]], INK, 2.0);
    line([[13, 8], [19, 11]], INK, 2.0);
  }
  ctx.restore();
}

function drawHand(x, y, skin, shade, poseType = 'open', isFront = true) {
  ctx.save();
  ctx.translate(x, y);
  if (poseType === 'point') {
    poly([[-8, -6], [6, -6], [10, 2], [6, 10], [-7, 9]], skin, INK, 3.0);
    fillRR(4, -2, 18, 6.5, 3, skin, INK, 2.6);
    ell(-4, -5, 4.5, 3.5, shade, INK, 2.2);
  } else if (poseType === 'fist') {
    fillRR(-9, -7, 18, 16, 6, skin, INK, 3.0);
    line([[-4, 2], [6, 2]], INK, 2.0);
    ell(5, -3, 4.5, 4, shade, INK, 2.2);
  } else if (poseType === 'grip') {
    fillRR(-9, -7, 17, 16, 6, skin, INK, 3.0);
    line([[-2, -2], [7, -2]], INK, 2.0);
    line([[-2, 3], [7, 3]], INK, 2.0);
  } else {
    poly([[-8, -6], [7, -5], [9, 6], [4, 12], [-6, 11]], skin, INK, 3.0);
    ctx.save();
    ctx.translate(isFront ? 7 : -7, -1);
    ctx.rotate(isFront ? -0.5 : 0.5);
    ell(0, 0, 5.5, 3.6, skin, INK, 2.6);
    ctx.restore();
    line([[-2, 6], [-2, 11]], INK, 1.8);
    line([[3, 6], [3, 11]], INK, 1.8);
  }
  ctx.restore();
}

// 2-segment jointed limb: rounded shoulder + upper arm + elbow joint + forearm + cuff + hand
function drawJointedArm({
  sx, sy, upperAngle, elbowBend, upperLen = 54, foreLen = 50,
  sleeveColor, cuffColor, skinColor, shadeColor, shortSleeves = false,
  handPose = 'open', isFront = true, heldProp = null, pal = null, t = 0, rimColor = null,
}) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(upperAngle);

  const uW = 20;
  // Smooth rounded shoulder cap so upper arm never detaches on big rotations
  ell(0, 0, uW * 0.52, uW * 0.52, sleeveColor, INK, 3.4);

  // Upper arm (tapered sleeve)
  poly([
    [-uW * 0.50, 0], [uW * 0.50, 0],
    [uW * 0.43, upperLen + 3], [-uW * 0.43, upperLen + 3],
  ], sleeveColor, INK, 3.6);

  // Smooth elbow cap (masks seam cleanly at any bend angle)
  ell(0, upperLen, uW * 0.43, uW * 0.43, sleeveColor, null, 0);

  // Forearm pivot at elbow
  ctx.translate(0, upperLen);
  ctx.rotate(elbowBend);

  const foreFill = shortSleeves ? skinColor : sleeveColor;
  poly([
    [-uW * 0.42, -2], [uW * 0.42, -2],
    [uW * 0.34, foreLen], [-uW * 0.34, foreLen],
  ], foreFill, INK, 3.4);
  ell(0, 0, uW * 0.40, uW * 0.40, foreFill, null, 0);

  if (!shortSleeves) {
    fillRR(-uW * 0.37, foreLen - 10, uW * 0.74, 10, 3, cuffColor, INK, 2.4);
  }
  if (rimColor && isFront) {
    ctx.save(); ctx.globalAlpha = 0.55;
    line([[uW * 0.36, 4], [uW * 0.28, foreLen - 6]], rimColor, 2.4);
    ctx.restore();
  }

  // Hand at wrist
  drawHand(0, foreLen + 7, skinColor, shadeColor, handPose, isFront);

  if (heldProp) {
    ctx.save();
    ctx.translate(6, foreLen + 4);
    ctx.rotate(-0.35);
    drawHeldProp(heldProp, pal, t);
    ctx.restore();
  }

  ctx.restore();
}

// 2-segment jointed leg: thigh + smooth knee cap + shin + ankle-tilted shoe
function drawJointedLeg({
  hx, hy, hipAngle, kneeBend, thighLen = 68, shinLen = 64,
  legW = 25, pantsFill, skinFill, bottomStyle, shoeStyle, shoeColor, rimColor = null,
}) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(hipAngle);

  // Thigh
  poly([
    [-legW * 0.52, -4], [legW * 0.52, -4],
    [legW * 0.44, thighLen + 4], [-legW * 0.44, thighLen + 4],
  ], pantsFill, INK, 3.8);
  ell(0, thighLen, legW * 0.43, legW * 0.43, pantsFill, null, 0);

  // Knee pivot
  ctx.translate(0, thighLen);
  ctx.rotate(kneeBend);

  const shinFill = bottomStyle === 'shorts' ? skinFill : pantsFill;
  poly([
    [-legW * 0.43, -2], [legW * 0.43, -2],
    [legW * 0.36, shinLen], [-legW * 0.36, shinLen],
  ], shinFill, INK, 3.8);
  ell(0, 0, legW * 0.41, legW * 0.41, shinFill, null, 0);

  if (bottomStyle !== 'shorts') {
    line([[-legW * 0.36, shinLen - 8], [legW * 0.36, shinLen - 8]], INK, 2.2);
  }
  if (rimColor) {
    ctx.save(); ctx.globalAlpha = 0.45;
    line([[legW * 0.36, 2], [legW * 0.29, shinLen - 6]], rimColor, 2.2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(2, shinLen - 2);
  ctx.rotate(-hipAngle * 0.45 - kneeBend * 0.35);
  drawShoe(0, 0, shoeStyle, shoeColor);
  ctx.restore();
  ctx.restore();
}

// Tapered graphic-novel torso outfit renderer with cel-shading & neon rim edge
function drawTorsoOutfit(st, bodyW, bodyH, t, pal) {
  const shW = bodyW * 0.56;   // broader shoulders
  const waistW = bodyW * 0.44; // athletic taper at waist
  const topY = -bodyH;
  const rimCol = pal?.rim || pal?.accent || '#00D9FF';

  // Draped hood behind shoulders for hoodie
  if (st.outfit === 'hoodie') {
    poly([
      [-shW * 0.85, topY + 6], [-shW * 0.48, topY - 14],
      [shW * 0.48, topY - 14], [shW * 0.85, topY + 6],
      [shW * 0.55, topY + 26], [-shW * 0.55, topY + 26],
    ], st.topShade, INK, 3.8);
  }

  // Sculpted tapered torso polygon
  const torsoPts = [
    [-shW * 0.86, topY + 2],
    [-shW * 0.35, topY - 6],
    [shW * 0.35, topY - 6],
    [shW * 0.86, topY + 2],
    [shW, topY + 24],
    [waistW, -4],
    [-waistW, -4],
    [-shW, topY + 24],
  ];
  poly(torsoPts, st.top, INK, 4.2);

  // Deep cel-shaded shadow plane on back/left half of torso
  poly([
    [-shW * 0.84, topY + 3],
    [-shW * 0.35, topY - 5],
    [-shW * 0.08, topY - 4],
    [-waistW * 0.35, -5],
    [-waistW, -5],
    [-shW, topY + 24],
  ], st.topShade, null, 0);

  // Fabric fold crease lines
  line([[-waistW * 0.55, -36], [-waistW * 0.15, -26]], INK, 2.0);
  line([[waistW * 0.25, -52], [waistW * 0.58, -42]], INK, 1.8);

  // Outfit-specific details
  if (st.outfit === 'hoodie') {
    // Kangaroo pocket
    poly([
      [-waistW * 0.62, -48], [waistW * 0.62, -48],
      [waistW * 0.72, -16], [-waistW * 0.72, -16],
    ], st.topShade, INK, 2.8);
    // Spring-swaying hood drawstrings!
    const sway = Math.sin(t * 3.1) * 3.5;
    line([[-9, topY + 4], [-11 + sway * 0.6, topY + 26], [-10 + sway, topY + 44]], '#D8E2F0', 2.8);
    line([[10, topY + 4], [12 + sway * 0.5, topY + 24], [11 + sway, topY + 40]], '#D8E2F0', 2.8);
    // Aglets
    ell(-10 + sway, topY + 45, 2.2, 3.2, '#8896AB', INK, 1.4);
    ell(11 + sway, topY + 41, 2.2, 3.2, '#8896AB', INK, 1.4);
    // Ribbed hem
    fillRR(-waistW, -13, waistW * 2, 11, 4, st.topShade, INK, 2.6);
  } else if (st.outfit === 'jacket' || st.outfit === 'labcoat') {
    const inner = st.shirt || '#EEF2F7';
    poly([[-14, topY - 2], [14, topY - 2], [11, -5], [-11, -5]], inner, INK, 2.6);
    poly([[-14, topY - 2], [-30, topY + 34], [-13, topY + 48]], st.topShade, INK, 2.6);
    poly([[14, topY - 2], [30, topY + 34], [13, topY + 48]], st.top, INK, 2.6);
    if (st.outfit === 'labcoat') {
      fillRR(14, -52, 16, 18, 3, st.topShade, INK, 2.2);
      line([[20, -60], [20, -50]], '#FF3355', 2.6);
    }
  } else if (st.outfit === 'suit') {
    const inner = st.shirt || '#EEF2F7';
    const tie = st.tie || '#C93A48';
    poly([[-15, topY - 3], [15, topY - 3], [0, topY + 58]], inner, INK, 2.6);
    poly([[-3.5, topY + 4], [3.5, topY + 4], [5.5, topY + 48], [0, topY + 56], [-5.5, topY + 48]], tie, INK, 2.2);
    poly([[-15, topY - 3], [-30, topY + 28], [-11, topY + 54]], st.topShade, INK, 2.6);
    poly([[15, topY - 3], [30, topY + 28], [11, topY + 54]], st.top, INK, 2.6);
  } else if (st.outfit === 'coat' || st.outfit === 'trench') {
    // Dramatic long trench tail
    poly([
      [-waistW - 4, -22], [waistW + 4, -22],
      [waistW + 14, 46], [-waistW - 14, 46],
    ], st.top, INK, 4.0);
    poly([[-16, topY - 3], [-32, topY + 30], [-10, topY + 46]], st.topShade, INK, 2.6);
    poly([[16, topY - 3], [32, topY + 30], [10, topY + 46]], st.top, INK, 2.6);
    fillRR(-waistW - 3, -24, (waistW + 3) * 2, 10, 3, st.topShade, INK, 2.8);
    fillRR(-6, -26, 12, 14, 2, '#D9A63B', INK, 2.2);
  } else if (st.outfit === 'plaid') {
    line([[-waistW, -84], [waistW, -84]], INK, 2.2);
    line([[-waistW, -44], [waistW, -44]], INK, 2.2);
    line([[0, topY + 2], [0, -5]], INK, 2.2);
    poly([[-16, topY - 2], [0, topY + 16], [16, topY - 2]], st.topShade, INK, 2.4);
  } else if (st.outfit === 'tshirt') {
    ctx.beginPath(); ctx.arc(0, topY, 15, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  } else {
    fillRR(-16, topY - 6, 32, 12, 5, st.topShade, INK, 2.8);
    fillRR(-waistW, -13, waistW * 2, 11, 4, st.topShade, INK, 2.6);
  }

  // Crisp neon rim highlight along front shoulder & torso edge
  ctx.save();
  ctx.globalAlpha = 0.72;
  line([[shW * 0.36, topY - 4], [shW * 0.84, topY + 3], [shW * 0.96, topY + 24], [waistW - 2, -6]], rimCol, 3.0);
  ctx.restore();

  // Re-stroke crisp outer torso ink
  poly(torsoPts, null, INK, 4.2);

  if (st.badge) fillRR(12, -96, 17, 19, 3, '#FFD426', INK, 2.4);
  if (Array.isArray(st.accessories) && st.accessories.includes('scarf')) {
    const scarfColor = st.scarfColor || '#D94350';
    fillRR(-26, topY - 9, 52, 19, 8, scarfColor, INK, 3.2);
    fillRR(8, topY + 5, 15, 44, 5, scarfColor, INK, 3.0);
  }
}

// Back hair layer (drawn behind sculpted head)
function drawHairBack(st, sway = 0) {
  const c = st.hairColor;
  if (st.hairStyle === 'long_straight') {
    poly([
      [-44, -22], [42, -22], [46 + sway, 68], [24 + sway, 76],
      [-28 + sway, 76], [-48 + sway, 66],
    ], c, INK, 4.0);
  } else if (st.hairStyle === 'bob') {
    fillRR(-45, -24, 90, 62, 24, c, INK, 4.0);
  } else if (st.hairStyle === 'ponytail') {
    poly([[-32, -22], [-66, -10 + sway], [-74 + sway, 30], [-48 + sway, 40], [-30, 8]], c, INK, 3.8);
    fillRR(-42, -22, 13, 17, 5, st.accentColor || '#E85D75', INK, 2.6);
  } else if (st.hairStyle === 'bun') {
    ell(-28, -46, 19, 17, c, INK, 3.8);
  } else if (st.hairStyle === 'curly') {
    for (const [cx, cy, r] of [[-38, -20, 17], [-24, -44, 18], [0, -50, 20], [24, -44, 18], [38, -20, 17]]) {
      ell(cx, cy, r, r, c, INK, 3.6);
    }
  } else if (st.hairStyle === 'spiky') {
    // Nape/back hair volume for anime-noir silhouette
    poly([
      [-42, -8], [-48, -28], [-32, -52], [4, -56], [34, -44], [44, -18],
      [38, 12], [-34, 16], [-44, 6],
    ], c, INK, 3.8);
  }
}

// Layered anime/graphic-novel front hair with specular highlight & neon rim
function drawHairFront(st, sway = 0, pal = null) {
  const c = st.hairColor;
  const hi = st.hairHi;
  const rim = pal?.rim || pal?.accent || '#00D9FF';

  switch (st.hairStyle) {
    case 'spiky': {
      // Messy swept anime-noir hair tufts (instead of geometric triangles!)
      poly([
        [-43, -4], [-46, -24], [-36, -48], [-18, -58], [0, -61], [20, -56],
        [38, -44], [47 + sway * 0.5, -24], [42, -4],
        [34, -16], [24 + sway * 0.4, -4], [18, -22],
        [7 + sway * 0.5, -6], [2, -24],
        [-10 + sway * 0.4, -7], [-18, -24],
        [-30 + sway * 0.3, -10], [-36, -18],
      ], c, INK, 3.8);
      // Specular anime hair shine arc
      ctx.save(); ctx.globalAlpha = 0.55;
      poly([[-20, -40], [-4, -45], [14, -42], [6, -34], [-10, -35]], hi, null, 0);
      ctx.restore();
      // Crisp neon rim accent on front hair crown
      ctx.save(); ctx.globalAlpha = 0.82;
      line([[4, -59], [21, -54], [38, -42], [45 + sway * 0.4, -24]], rim, 3.0);
      ctx.restore();
      break;
    }
    case 'parted': {
      poly([
        [-42, -4], [-41, -34], [-20, -52], [8, -55], [34, -46], [43, -22], [40, -4],
        [28, -22], [10, -14], [-2, -28], [-22, -18], [-35, -14],
      ], c, INK, 3.8);
      ctx.save(); ctx.globalAlpha = 0.5;
      poly([[-16, -40], [10, -44], [24, -36], [4, -34]], hi, null, 0);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.72;
      line([[8, -54], [33, -45], [42, -22]], rim, 2.8);
      ctx.restore();
      break;
    }
    case 'curly':
      for (const [cx, cy, r] of [[-28, -32, 14], [-10, -37, 15], [10, -37, 15], [28, -30, 14]]) {
        ell(cx, cy, r, r * 0.85, c, INK, 3.4);
      }
      break;
    case 'bob':
    case 'long_straight':
      poly([
        [-43, -4], [-42, -36], [-20, -53], [6, -54], [30, -47], [43, -28], [42, -2],
        [30, -22], [14, -14], [0, -26], [-18, -16], [-34, -20],
      ], c, INK, 3.8);
      ctx.save(); ctx.globalAlpha = 0.7;
      line([[8, -53], [30, -46], [42, -28]], rim, 2.8);
      ctx.restore();
      break;
    case 'ponytail':
    case 'bun':
      poly([
        [-42, -8], [-38, -36], [-16, -52], [10, -52], [34, -42], [42, -18], [40, -8],
        [24, -24], [0, -28], [-24, -24],
      ], c, INK, 3.8);
      break;
    case 'buzz':
      ctx.beginPath();
      ctx.arc(0, -6, 41, Math.PI + 0.16, -0.16);
      ctx.quadraticCurveTo(0, -26, -40, -12);
      ctx.closePath();
      ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke();
      break;
    case 'bald_ring':
      ell(-38, -10, 9, 13, c, INK, 3.2);
      ell(38, -10, 9, 13, c, INK, 3.2);
      ctx.save(); ctx.globalAlpha = 0.35;
      ell(-8, -30, 10, 4.5, '#FFFFFF', null, 0);
      ctx.restore();
      break;
    case 'cap': {
      const capColor = st.hatColor || st.top || '#2B5B9E';
      ctx.beginPath(); ctx.arc(0, -14, 42, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = capColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke();
      fillRR(6, -22, 48, 11, 5, darkenHex(capColor, 0.78), INK, 3.4);
      break;
    }
    case 'beanie': {
      const hatColor = st.hatColor || '#C94444';
      ctx.beginPath(); ctx.arc(0, -14, 42, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = hatColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke();
      fillRR(-43, -24, 86, 17, 7, darkenHex(hatColor, 0.82), INK, 3.4);
      break;
    }
    default:
      poly([
        [-42, -6], [-40, -34], [-22, -50], [0, -54], [24, -50], [40, -32], [42, -6],
        [26, -22], [0, -24], [-26, -22],
      ], c, INK, 3.8);
      break;
  }
}

// Fluid 30fps Jointed Pose Controller with continuous overlapping motion (never freezes mid-shot!)
function computeActionPose(action, lt, t) {
  const sp = clamp(ease('backOut', clamp(lt / 0.38)));
  const breath = Math.sin(t * 2.7);
  const breathLag = Math.sin(t * 2.7 - 0.65); // delayed head/arm follow-through!
  const sway = Math.sin(t * 1.45);
  const gesture = Math.sin(lt * 4.2);

  const p = {
    seated: false, walk: 0,
    armL: 0.14 + sway * 0.05,
    elbowL: -0.26 + breathLag * 0.07,
    armR: -0.10 - sway * 0.05,
    elbowR: -0.32 + breathLag * 0.07,
    lean: sway * 0.022,
    dy: breath * 3.8,
    swayX: sway * 3.0,
    squashY: 1 + breath * 0.014,
    squashX: 1 - breath * 0.008,
    headNod: breathLag * 0.035,
    lookX: Math.sin(t * 1.1) * 0.18,
    lookY: Math.cos(t * 0.9) * 0.08,
    heldProp: null, handPose: 'open',
  };

  switch (action) {
    case 'walk': {
      p.walk = lt * 8.2;
      const wSin = Math.sin(p.walk);
      const wCos = Math.cos(p.walk);
      p.lean = 0.05 + Math.abs(wSin) * 0.025;
      p.armL = wSin * 0.42;
      p.elbowL = -0.38 - Math.max(0, -wCos) * 0.35;
      p.armR = -wSin * 0.42;
      p.elbowR = -0.42 - Math.max(0, wCos) * 0.35;
      p.headNod = Math.sin(p.walk * 2 - 0.5) * 0.03;
      break;
    }
    case 'run': {
      p.walk = lt * 13.8;
      const rSin = Math.sin(p.walk);
      p.lean = 0.17 + Math.abs(rSin) * 0.04;
      p.armL = rSin * 0.72; p.elbowL = -1.18;
      p.armR = -rSin * 0.72; p.elbowR = -1.25;
      p.handPose = 'fist';
      break;
    }
    case 'sit':
      p.seated = true;
      p.armL = 0.35 + sway * 0.04; p.elbowL = -0.85 + breathLag * 0.05;
      p.armR = -0.35 - sway * 0.04; p.elbowR = -0.85 + breathLag * 0.05;
      break;
    case 'sit_tense':
      p.seated = true; p.lean = 0.09 + Math.sin(t * 6) * 0.01;
      p.armL = 0.45; p.elbowL = -1.05;
      p.armR = -0.45; p.elbowR = -1.05;
      p.handPose = 'fist';
      break;
    case 'type_laptop':
      p.seated = true;
      p.armL = -0.35; p.elbowL = -1.1 + Math.sin(lt * 18) * 0.11;
      p.armR = -0.45; p.elbowR = -1.15 + Math.cos(lt * 18) * 0.11;
      p.lookY = 0.55;
      break;
    case 'hold_phone':
      // Living bent-elbow hold: gentle hand bounce + looking down at item
      p.armR = -0.28 * sp + Math.sin(t * 2.2) * 0.05;
      p.elbowR = -1.62 * sp + Math.sin(t * 3.4) * 0.09;
      p.armL = 0.18 + sway * 0.06; p.elbowL = -0.36 + breathLag * 0.08;
      p.heldProp = 'phone';
      p.handPose = 'grip';
      p.lookY = 0.42 + breathLag * 0.08;
      p.headNod = 0.08 * sp + breathLag * 0.04;
      break;
    case 'hold_flashlight':
      p.armR = -0.85 + Math.sin(t * 1.9) * 0.08;
      p.elbowR = -0.55 + Math.sin(t * 2.7) * 0.10;
      p.heldProp = 'flashlight';
      p.handPose = 'grip';
      break;
    case 'hold_knife':
      p.armR = -0.68 * sp + Math.sin(t * 3.0) * 0.06;
      p.elbowR = -0.92 * sp + Math.cos(t * 3.0) * 0.08;
      p.lean = 0.06 * sp + sway * 0.02;
      p.heldProp = 'knife'; p.handPose = 'fist';
      break;
    case 'point':
      // Expressive warning gesture: rhythmic speaking emphasis with forearm + head nod!
      p.armR = -1.22 * sp + gesture * 0.09;
      p.elbowR = -0.26 * sp + Math.sin(lt * 4.2 - 0.5) * 0.16;
      p.armL = 0.22 + sway * 0.05; p.elbowL = -0.42 + breathLag * 0.06;
      p.lean = 0.05 * sp + gesture * 0.025;
      p.headNod = Math.sin(lt * 4.2 - 0.4) * 0.065;
      p.handPose = 'point';
      break;
    case 'reach':
    case 'hand_object':
      p.armR = -1.02 * sp + Math.sin(lt * 2.8) * 0.07;
      p.elbowR = -0.38 * sp + Math.sin(lt * 2.8 - 0.5) * 0.10;
      p.armL = 0.15 + sway * 0.05; p.elbowL = -0.42;
      p.lean = 0.06 * sp + sway * 0.02;
      break;
    case 'wave':
      p.armR = -2.02 + Math.sin(lt * 9.5) * 0.14;
      p.elbowR = -0.62 + Math.sin(lt * 9.5 - 0.4) * 0.42;
      p.headNod = Math.sin(lt * 4.7) * 0.06;
      break;
    case 'wave_both':
      p.armL = 2.05 + Math.sin(lt * 10.5) * 0.16; p.elbowL = 0.65 + Math.sin(lt * 10.5 - 0.4) * 0.42;
      p.armR = -2.05 - Math.sin(lt * 10.5 + 0.3) * 0.16; p.elbowR = -0.65 - Math.sin(lt * 10.5 - 0.1) * 0.42;
      p.lookY = -0.35;
      p.dy = Math.abs(Math.sin(lt * 5.2)) * -7;
      break;
    case 'climb': {
      const cyc = lt * 6.5;
      p.walk = cyc;
      p.armL = 2.1 + Math.sin(cyc) * 0.48; p.elbowL = 0.85 + Math.cos(cyc) * 0.25;
      p.armR = -2.1 - Math.sin(cyc) * 0.48; p.elbowR = -0.85 - Math.cos(cyc) * 0.25;
      p.lookY = -0.55;
      p.handPose = 'grip';
      break;
    }
    case 'turn_head':
      p.lookX = lerp(-0.9, 0.9, sp);
      p.headNod = -0.04 * sp + breathLag * 0.03;
      break;
    case 'look_down':
      p.lookY = 0.85;
      p.headNod = 0.14 * sp + Math.sin(t * 8.0) * 0.015;
      p.armL = 0.20 + Math.sin(t * 7.0) * 0.03; p.elbowL = -0.55;
      p.armR = -0.22 - Math.sin(t * 7.0) * 0.03; p.elbowR = -0.65;
      break;
    case 'look_up':
      p.lookY = -0.85; p.headNod = -0.10 + breathLag * 0.03;
      break;
    case 'step_back':
      p.walk = lt * 5.2; p.lean = -0.11;
      p.armL = -0.25 + Math.sin(lt * 5.2) * 0.12; p.elbowL = -0.95;
      p.armR = -0.32 - Math.sin(lt * 5.2) * 0.12; p.elbowR = -1.05;
      break;
    case 'gasp_recoil': {
      // Shocked recoil + subtle terrified trembling!
      const tremble = Math.sin(t * 24.0) * 0.016;
      p.lean = -0.14 * sp + tremble;
      p.dy = -10 * sp + breath * 3.0;
      p.armL = -0.36 * sp + tremble * 2; p.elbowL = -1.55 * sp + Math.sin(t * 5.0) * 0.08;
      p.armR = -0.44 * sp - tremble * 2; p.elbowR = -1.65 * sp + Math.cos(t * 5.0) * 0.08;
      p.headNod = -0.08 * sp + tremble * 1.5;
      break;
    }
    case 'lunge':
      p.lean = 0.22 * sp;
      p.armR = -1.35 * sp; p.elbowR = -0.25 * sp;
      p.armL = 0.55 * sp; p.elbowL = -0.85 * sp;
      p.handPose = 'fist';
      break;
    case 'crouch':
      p.dy = 58 + breath * 3.0; p.lean = 0.15;
      p.armR = -0.45; p.elbowR = -0.95;
      break;
    case 'knock_door':
      p.armR = -0.75; p.elbowR = -1.25 + Math.sin(lt * 16) * 0.32;
      p.handPose = 'fist';
      break;
    case 'open_door':
      p.armR = -0.95 * sp; p.elbowR = -0.45 * sp;
      break;
    case 'stomp': {
      const s = Math.sin(Math.min(Math.PI, lt * 7.5));
      p.walk = s * 1.5; p.dy = -s * 16;
      p.elbowL = -0.8; p.elbowR = -0.9; p.handPose = 'fist';
      break;
    }
    case 'freeze':
      p.dy = breath * 1.4;
      p.elbowL = -0.42; p.elbowR = -0.48;
      break;
    default:
      break;
  }
  return p;
}

export function drawCharacter(spec, lt, t, pal, d = 2.0, cast = null) {
  const st = resolveStyle(spec, cast);
  const ex = EXPRESSIONS[spec.expression] || EXPRESSIONS.neutral;
  const pose = computeActionPose(spec.action || 'idle', lt, t);

  // Open parametric pose overrides so any script can drive exact custom joint angles dynamically!
  const ov = spec.pose || null;
  if (ov) {
    if (ov.armL != null) pose.armL = ov.armL + (ov.waveL ? Math.sin(lt * (ov.waveFreq || 10)) * ov.waveL : 0);
    if (ov.elbowL != null) pose.elbowL = ov.elbowL + (ov.waveL ? Math.sin(lt * (ov.waveFreq || 10) + 0.5) * ov.waveL * 0.6 : 0);
    if (ov.armR != null) pose.armR = ov.armR + (ov.waveR ? Math.sin(lt * (ov.waveFreq || 10)) * ov.waveR : 0);
    if (ov.elbowR != null) pose.elbowR = ov.elbowR + (ov.waveR ? Math.sin(lt * (ov.waveFreq || 10) + 0.5) * ov.waveR * 0.6 : 0);
    if (ov.lean != null) pose.lean = ov.lean;
    if (ov.headNod != null) pose.headNod = ov.headNod;
    if (ov.lookX != null) pose.lookX = ov.lookX;
    if (ov.lookY != null) pose.lookY = ov.lookY;
    if (ov.dy != null) pose.dy = ov.dy;
    if (ov.walk != null) pose.walk = lt * ov.walk;
    if (ov.seated != null) pose.seated = Boolean(ov.seated);
    if (ov.handPose != null) pose.handPose = ov.handPose;
  }

  const heldPropR = spec.heldPropR || spec.heldProp || ov?.heldPropR || pose.heldProp;
  const heldPropL = spec.heldPropL || ov?.heldPropL || null;
  const handPoseL = ov?.handPoseL || pose.handPose;
  const handPoseR = ov?.handPoseR || pose.handPose;
  const rimCol = pal?.rim || pal?.accent || '#00D9FF';

  const build = st.build || (st.tall ? 'tall' : 'average');
  const buildScale = build === 'kid' ? 0.78 : build === 'tall' ? 1.09 : build === 'elderly' ? 0.96 : 1.0;
  const bodyW = build === 'broad' ? 98 : build === 'slim' ? 76 : 86;
  const bodyH = build === 'kid' ? 110 : 132;
  const headScale = build === 'kid' ? 1.12 : 0.96;
  const elderlyStoop = build === 'elderly' ? 0.05 : 0;

  // Support both spec.position.{x,y,scale} AND shorthand spec.{x,y,scale}
  const prog = clamp(lt / Math.max(0.25, d));
  const moveE = ease('easeInOut', prog);
  const startX = spec.from?.x ?? spec.position?.x ?? spec.x ?? 540;
  const startY = spec.from?.y ?? spec.position?.y ?? spec.y ?? 1380;
  const endX = spec.to?.x ?? spec.position?.x ?? spec.x ?? startX;
  const endY = spec.to?.y ?? spec.position?.y ?? spec.y ?? startY;
  const x = lerp(startX, endX, moveE);
  const y = lerp(startY, endY, moveE) + pose.dy;

  const flipX = spec.facing === 'left' ? -1 : 1;
  const baseScale = (spec.position?.scale ?? spec.scale ?? 1.48) * buildScale;

  // Natural smooth blinking every ~3.1s + subtle eye darts
  const blinkCycle = (t + startX * 0.007) % 3.1;
  const blink = blinkCycle > 2.95 ? Math.sin(((blinkCycle - 2.95) / 0.15) * Math.PI) : 0;
  const eyeDart = Math.sin(t * 1.4 + startX) > 0.86 ? 2.0 : 0.0;
  const hairSway = Math.sin(t * 2.8 + startX * 0.01) * 3.0;

  ctx.save();
  ctx.translate(x + (pose.swayX || 0), y);
  ctx.scale(flipX * baseScale * (pose.squashX || 1), baseScale * (pose.squashY || 1));
  ctx.rotate(pose.lean + elderlyStoop);

  const bob = Math.abs(Math.sin(pose.walk)) * -7;
  const stride = Math.sin(pose.walk);
  const seated = Boolean(spec.seated || pose.seated);
  const legW = build === 'broad' ? 28 : build === 'slim' ? 22 : 25;
  const shortSleeves = st.outfit === 'tshirt';

  // Soft ground contact shadow
  ell(0, 6, 56, 12, 'rgba(6, 10, 20, 0.45)', null, 0);

  // 2-Segment Jointed Legs
  if (!seated) {
    for (const side of [-1, 1]) {
      const hipAng = side * stride * 0.36;
      const kneeAng = Math.max(0, -side * stride * 0.45) + 0.04;
      drawJointedLeg({
        hx: side * 17,
        hy: -146 + bob,
        hipAngle: hipAng,
        kneeBend: kneeAng,
        legW,
        pantsFill: side < 0 ? st.pantsShade : st.pants,
        skinFill: st.skin,
        bottomStyle: st.bottomStyle,
        shoeStyle: st.shoeStyle,
        shoeColor: st.shoe,
        rimColor: side > 0 ? rimCol : null,
      });
    }
    if (st.bottomStyle === 'skirt') {
      poly([[-36, -152 + bob], [36, -152 + bob], [48, -84 + bob], [-48, -84 + bob]], st.pants, INK, 4.0);
    }
  } else {
    fillRR(-36, -148, 78, 32, 13, st.pants, INK, 4.0);
    fillRR(18, -136, 26, 114, 11, st.pants, INK, 4.0);
    drawShoe(30, -26, st.shoeStyle, st.shoe);
  }

  ctx.save();
  ctx.translate(0, -142 + bob);

  // Back 2-segment jointed arm (+ optional left-hand prop)
  drawJointedArm({
    sx: -bodyW * 0.44,
    sy: -bodyH + 18,
    upperAngle: pose.armL + stride * 0.30,
    elbowBend: pose.elbowL,
    sleeveColor: st.topShade,
    cuffColor: darkenHex(st.topShade, 0.8),
    skinColor: st.shade,
    shadeColor: darkenHex(st.shade, 0.85),
    shortSleeves,
    handPose: handPoseL,
    isFront: false,
    heldProp: heldPropL,
    pal,
    t,
  });

  // Tapered Graphic-Novel Torso
  drawTorsoOutfit(st, bodyW, bodyH, t, pal);

  // Front 2-segment jointed arm (+ right-hand prop & glow)
  drawJointedArm({
    sx: bodyW * 0.38,
    sy: -bodyH + 18,
    upperAngle: pose.armR - stride * 0.30,
    elbowBend: pose.elbowR,
    sleeveColor: st.top,
    cuffColor: st.topShade,
    skinColor: st.skin,
    shadeColor: st.shade,
    shortSleeves,
    handPose: handPoseR,
    isFront: true,
    heldProp: heldPropR,
    pal,
    t,
    rimColor: rimCol,
  });

  // Sculpted neck + collar shadow
  poly([[-11, -bodyH - 18], [11, -bodyH - 18], [13, -bodyH + 4], [-13, -bodyH + 4]], st.skin, INK, 3.4);
  poly([[-11, -bodyH - 18], [11, -bodyH - 18], [8, -bodyH - 4], [-11, -bodyH - 1]], st.shade, null, 0);

  // Sculpted Graphic-Novel Head
  ctx.save();
  ctx.translate(2, -bodyH - 50);
  ctx.scale(headScale, headScale);
  ctx.rotate(ex.tilt + pose.headNod);

  drawHairBack(st, hairSway);

  // Back ear with inner fold
  ell(-37, 4, 7.5, 10.5, st.shade, INK, 3.4);
  line([[-39, 1], [-35, 7]], INK, 2.0);

  // Sculpted 3/4 anime-noir jaw & head silhouette (instead of a plain circle!)
  const headPts = [
    [-36, -16], [-32, -38], [-12, -46], [14, -46], [34, -34],
    [39, -12], [38, 12], [28, 30], [10, 42], [-10, 40],
    [-28, 28], [-37, 10],
  ];
  poly(headPts, st.skin, INK, 4.2);

  // Coloured 2-tone cel shadow plane on back/left cheek & jawline
  poly([
    [-35, -14], [-31, -35], [-16, -43], [-12, -10], [-14, 18],
    [4, 39], [-10, 39], [-27, 27], [-36, 10],
  ], st.shade, null, 0);

  // Phone-screen upward cyan glow on face when holding phone!
  if (heldPropR === 'phone' || heldPropL === 'phone') {
    drawRadialGlow(18, 22, 48, pal?.accent || '#00D9FF', 0.28);
  }

  // Crisp neon rim highlight along front cheek & jaw
  ctx.save();
  ctx.globalAlpha = 0.78;
  line([[35, -24], [38, -8], [36, 12], [26, 29], [10, 40]], rimCol, 3.2);
  ctx.restore();

  // Re-stroke crisp outer head ink
  poly(headPts, null, INK, 4.2);

  const fx = 8 + pose.lookX * 5.5;
  const fy = 1 + pose.lookY * 4.0;

  // Sculpted nose bridge + shadow
  line([[fx + 2, fy + 2], [fx + 6, fy + 11], [fx + 1, fy + 13]], INK, 2.5);

  // Anime-Noir Expressive Eyes with smooth eyelid blink & iris/catchlights
  for (const dx of [-13, 13]) {
    const exX = fx + dx;
    const eyeW = 8.8;
    const eyeH = Math.max(1.2, 6.8 * ex.eyeH * (1 - blink * 0.92));

    if (blink > 0.72) {
      ctx.beginPath();
      ctx.moveTo(exX - 8, fy + 1);
      ctx.quadraticCurveTo(exX, fy + 4, exX + 8, fy + 1);
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
    } else if (ex.entity) {
      ell(exX, fy, 8.5, 7.5, '#090C14', INK, 2.6);
      ell(exX, fy, 3.2, 3.2, '#FF2A4B', null, 0);
    } else {
      // Crisp white sclera
      ell(exX, fy, eyeW, eyeH, '#F8FAFF', INK, 2.4);
      // Dark anime iris + pupil
      const pr = 4.2 * ex.pupil;
      ell(exX + 1.2 + eyeDart * 0.6, fy, pr, Math.min(eyeH * 0.92, pr * 1.15), '#141A29', null, 0);
      // Dual crisp catchlights
      ell(exX - 0.8 + eyeDart * 0.4, fy - 2.0, 1.8, 1.8, '#FFFFFF', null, 0);
      ell(exX + 2.6 + eyeDart * 0.4, fy + 1.5, 0.9, 0.9, rimCol, null, 0);
      // Bold graphic-novel upper lash line
      ctx.beginPath();
      ctx.moveTo(exX - eyeW - 1, fy - eyeH * 0.35);
      ctx.quadraticCurveTo(exX, fy - eyeH - 2.2, exX + eyeW + 1, fy - eyeH * 0.25);
      ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke();
    }

    // Dynamic angled eyebrows
    const by = fy - 13 - ex.brow * 5.2;
    const tiltB = dx < 0 ? ex.brow * 3.4 : -ex.brow * 3.4;
    line([[exX - 9, by + tiltB], [exX + 9, by - tiltB]], INK, 3.4);
  }

  // Glasses variants
  if (st.glasses === 'round') {
    ell(fx - 13, fy, 12, 11, 'rgba(255,255,255,0.12)', INK, 3.0);
    ell(fx + 13, fy, 12, 11, 'rgba(255,255,255,0.12)', INK, 3.0);
    line([[fx - 1, fy], [fx + 1, fy]], INK, 3.0);
  } else if (st.glasses === 'rect') {
    fillRR(fx - 25, fy - 9, 23, 18, 3, 'rgba(255,255,255,0.12)', INK, 3.0);
    fillRR(fx + 2, fy - 9, 23, 18, 3, 'rgba(255,255,255,0.12)', INK, 3.0);
    line([[fx - 2, fy], [fx + 2, fy]], INK, 3.0);
  } else if (st.glasses === 'sunglasses') {
    fillRR(fx - 25, fy - 9, 23, 17, 4, '#111520', INK, 3.0);
    fillRR(fx + 2, fy - 9, 23, 17, 4, '#111520', INK, 3.0);
    line([[fx - 2, fy - 2], [fx + 2, fy - 2]], INK, 3.0);
  }

  if (ex.blush) {
    ell(fx - 21, fy + 11, 6.5, 3.5, 'rgba(255, 110, 125, 0.4)', null, 0);
    ell(fx + 21, fy + 11, 6.5, 3.5, 'rgba(255, 110, 125, 0.4)', null, 0);
  }

  // Facial hair
  if (st.facialHair === 'full_beard') {
    ctx.beginPath(); ctx.arc(fx - 2, 12, 32, 0.15, Math.PI - 0.15); ctx.closePath();
    ctx.fillStyle = st.hairColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  } else if (st.facialHair === 'goatee') {
    poly([[fx - 10, 22], [fx + 10, 22], [fx + 7, 36], [fx, 40], [fx - 7, 36]], st.hairColor, INK, 2.8);
  }

  // Expressive mouth (with subtle live talking pulse if spec.speaking)
  const my = fy + 22;
  const talkPulse = spec.speaking ? Math.abs(Math.sin(t * 16.0)) : 0;
  if (talkPulse > 0.35) {
    ell(fx, my + 1, 8.5, 3.5 + talkPulse * 5.0, '#2B141C', INK, 2.8);
    line([[fx - 5, my - 1], [fx + 5, my - 1]], '#FFFFFF', 2.0);
  } else if (ex.mouth === 'smile' || ex.mouth === 'wide_smile') {
    const w = ex.mouth === 'wide_smile' ? 15 : 10;
    ctx.beginPath(); ctx.moveTo(fx - w, my - 2);
    ctx.quadraticCurveTo(fx, my + (ex.mouth === 'wide_smile' ? 12 : 8), fx + w, my - 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  } else if (ex.mouth === 'frown') {
    ctx.beginPath(); ctx.moveTo(fx - 9, my + 4);
    ctx.quadraticCurveTo(fx, my - 4, fx + 9, my + 4);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  } else if (ex.mouth === 'grit') {
    fillRR(fx - 10, my - 3, 20, 7, 2, '#F4F7FC', INK, 2.6);
    line([[fx - 9, my + 0.5], [fx + 9, my + 0.5]], INK, 1.8);
  } else if (ex.mouth === 'open' || ex.mouth === 'scream') {
    const rx = ex.mouth === 'scream' ? 10 : 7.5;
    const ry = ex.mouth === 'scream' ? 11 : 7.5;
    ell(fx, my + 1, rx, ry, '#28121B', INK, 2.8);
    // Upper teeth hint for graphic-novel realism
    fillRR(fx - rx * 0.6, my - ry * 0.65, rx * 1.2, 3.2, 1, '#F4F7FC', null, 0);
  } else if (ex.mouth === 'small') {
    ell(fx, my + 1, 4.2, 4.2, '#28121B', INK, 2.2);
  } else {
    line([[fx - 8, my + 1], [fx + 8, my + 1]], INK, 3.0);
  }

  // Front hair layer (swaying tufts + neon rim!)
  drawHairFront(st, hairSway, pal);

  // Floating emotion icons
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
      ctx.fillStyle = '#6AE3FF'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
  ctx.restore();
}
