// Frozen Engine Registry — Part 4 "Neon Noir Motion Comic" Design Tokens
export const SHOT_TYPES = [
  'ecu', 'cu', 'medium', 'wide', 'pov', 'insert', 'low', 'high', 'dutch', 'ots',
];

export const TIMES_OF_DAY = ['day', 'morning', 'sunset', 'indoor', 'night', 'storm'];

// 8 Neon Noir Genre Palettes: dark base + coloured shadows (never grey) + 1 strong neon accent
export const PALETTES = {
  thriller:     { bg: '#08070F', wall: '#141122', floor: '#0D0B18', shadow: '#1E1128', accent: '#FF2A4B', glow: '#FF6B81', rim: '#FF2A4B', danger: '#FF2A4B' },
  mystery:      { bg: '#060C14', wall: '#0F1D2C', floor: '#09131E', shadow: '#102436', accent: '#00E5CC', glow: '#72F5E8', rim: '#00E5CC', danger: '#FF3355' },
  scifi:        { bg: '#050A16', wall: '#0C1A33', floor: '#081224', shadow: '#0E2040', accent: '#00D9FF', glow: '#7AEBFF', rim: '#00D9FF', danger: '#FF2A4B' },
  horror:       { bg: '#060B09', wall: '#101D17', floor: '#09120E', shadow: '#11261B', accent: '#39FF74', glow: '#8DFFAF', rim: '#39FF74', danger: '#FF2A4B' },
  heist:        { bg: '#0B0907', wall: '#1C1712', floor: '#120F0C', shadow: '#241B10', accent: '#FFD426', glow: '#FFF099', rim: '#FFD426', danger: '#FF2A4B' },
  supernatural: { bg: '#0C0614', wall: '#1B0F2B', floor: '#11091C', shadow: '#26123B', accent: '#FF2BD6', glow: '#FF88E8', rim: '#FF2BD6', danger: '#FF2A4B' },
  noir:         { bg: '#060914', wall: '#11192E', floor: '#0A101E', shadow: '#141F38', accent: '#00D9FF', glow: '#66E8FF', rim: '#00D9FF', danger: '#FF2A4B' },
  irony:        { bg: '#0A0C14', wall: '#181C2E', floor: '#101320', shadow: '#1D2138', accent: '#FFD426', glow: '#FFE985', rim: '#FFD426', danger: '#FF2A4B' },
  daylight:     { bg: '#152033', wall: '#25354E', floor: '#1A2538', shadow: '#1F2A44', accent: '#FFBA38', glow: '#FFE199', rim: '#FFBA38', danger: '#FF2A4B' },
};
export const PALETTE_IDS = Object.keys(PALETTES);

export const SET_IDS = [
  'apartment', 'hallway', 'bedroom', 'interrogation',
  'street', 'subway', 'rooftop', 'forest',
  'office', 'vault', 'lab', 'elevator',
  'basement', 'kitchen',
];

export const CHARACTER_IDS = [
  'arin', 'detective', 'stranger', 'girl', 'scientist', 'civilian',
  'nora', 'landlord',
];

export const ACTION_IDS = [
  'idle', 'walk', 'run', 'turn_head', 'look_down', 'look_up',
  'point', 'reach', 'wave', 'cuffed', 'check_hands', 'hold_phone',
  'type_laptop', 'sit', 'sit_tense', 'step_back', 'freeze', 'lunge',
  'crouch', 'knock_door', 'open_door', 'wipe_glass', 'hold_knife',
  'hold_flashlight', 'gasp_recoil', 'lean_in', 'hand_object', 'stomp',
];

export const EXPRESSION_IDS = [
  'neutral', 'curious', 'suspicious', 'worried', 'shocked', 'terrified',
  'angry', 'smug', 'eerie_smile', 'entity', 'relieved', 'determined',
];

export const PROP_IDS = [
  'phone', 'laptop', 'door', 'mirror', 'photo',
  'red_balloon', 'knife', 'monitor', 'handcuffs', 'clock',
  'flashlight', 'briefcase', 'keycard', 'evidence_folder', 'shadow_figure',
];

export const CAMERA_MOVES = [
  'push', 'pull', 'pan', 'tilt', 'whip', 'drift', 'punch', 'shake',
];

export const EASE_IDS = [
  'linear', 'easeOut', 'easeInOut', 'expoOut', 'quintOut', 'backOut', 'spring',
];

export const TRANSITION_IDS = [
  'cut', 'fade', 'wipe-left', 'wipe-right', 'wipe-up',
  'flash', 'iris', 'venetian', 'split', 'glitch',
];

export const VFX_IDS = [
  'rain', 'lightning', 'dust', 'flicker', 'scanlines', 'vignette',
  'speedlines', 'impact_ring', 'blood_tint', 'static_noise', 'light_beam', 'embers',
];

export const SFX_IDS = [
  'whoosh', 'click', 'knock', 'creak', 'slam', 'lock_snap', 'footstep',
  'ding', 'buzz', 'static', 'handcuffs', 'knife_shing', 'heartbeat',
  'subdrop', 'riser', 'sting', 'balloon_burst', 'phone_buzz', 'alarm', 'shutter',
  'clock_ticking', 'door_creak', 'footsteps', 'distant_breathing',
  'electrical_buzz', 'sudden_impact', 'glass_breaking',
];

export const SCREEN_TEXT_IDS = [
  'phone_chat', 'incoming_call', 'sticky_note', 'letter', 'newspaper',
  'tv_news', 'countdown', 'police_report', 'door_sign', 'calendar_date',
];
