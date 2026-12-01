// Frozen Engine Timing Loader (resolves lines.json & words.json + word anchors for shotlist.json)
export const T = { dur: 0, lines: [], words: [] };
const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');

export async function loadTiming(baseUrl = '') {
  const get = async (f) => {
    const r = await fetch(`${baseUrl}${f}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`missing ${baseUrl}${f}`);
    return r.json();
  };
  const lines = await get('data/lines.json');
  const words = await get('data/words.json');
  T.lines = lines.lines;
  T.words = words;
  T.dur = lines.duration;
  return T;
}

export function resolveTimeAnchor(val, words = T.words, dur = T.dur) {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object') {
    if (val.endOfVideo) return dur;
    const n = norm(val.word || '');
    const hit = words.find((w) => (val.line == null || w.line === val.line) && norm(w.w).startsWith(n));
    if (!hit) throw new Error(`word anchor "${val.word}" not found (line ${val.line ?? 'any'})`);
    const base = val.edge === 'end' ? hit.e : hit.s;
    return +(base + (val.offset || 0)).toFixed(3);
  }
  throw new Error(`invalid time anchor: ${JSON.stringify(val)}`);
}

export const lineWords = (i) => T.words.filter((w) => w.line === i);
