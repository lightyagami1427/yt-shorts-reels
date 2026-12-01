# Noir Motion (`noir-motion`) — Pro Editorial Motion Graphics Style

Razor-sharp, zero-blur dark documentary motion graphics inspired by *MagnatesMedia*, *Iman Gadzhi*, and *Vox* dark-mode explainers. Built for **60 FPS** crisp vector design, damped spring physics, live data visualization, and Editorial Hybrid per-word kinetic captions.

## 1. Visual Rules (Zero Blur)
- **NEVER use `ctx.filter = 'blur(...)'` or muddy `shadowBlur`.** Depth comes from crisp hard-offset drop shadows (`#030406`), 1–3px vector hairlines, corner registration brackets, and subtle 12fps monochrome film grain (`drawFilmGrain`).
- **Palette (`C` in `src/core/lib.js`):**
  - Obsidian Matte `#08090C` · Surface `#11141B` · Hairline `#2A3142`
  - Editorial Gold `#F5B731` (wealth, highlights, key stats)
  - Alert Crimson `#FF334B` (danger, crashes, bans, losses)
  - Electric Emerald `#00E599` (profits, verified checks, cost baselines)
  - Ice Cyan `#38BDF8` (telemetry, maps, legislation)
  - Tactile Paper Cream `#F1EDE4` (authentic newspaper cutouts & price tags)
- **Typography Trio (100% bundled locally in `fonts/`):**
  - `Inter` (800/900) — bold grotesque headlines & data numbers
  - `Caladea` (700 italic/bold) — editorial serif emphasis (`~word` in captions, dramatic punchlines)
  - `FreeMono` (700) — HUD telemetry, timestamps, coordinates, axis labels

## 2. Motion & Transitions (`src/core/transitions.js`)
- **After Effects curves:** `spring(t, stiffness, damping)`, `expoOut`, `expoInOut`, `quintOut`, `backOut`, `stagger`.
- **Camera juice:** Subtle `drift(t)` breathing on every shot + `shake()` micro-impact on slams/stamps.
- **Zero-blur dual-canvas transitions** (set `trans: { type, dur, accent }` on any shot):
  - `wipe-right` · `wipe-up` · `venetian` (6-strip shutter) · `split-open` · `snap-zoom` · `card-slide` · `flash-cut`

## 3. Editorial Hybrid Captions (`src/core/captions.js`)
- Driven by exact per-word timestamps in `data/words.json`.
- Inline tokens in `script.json` `"caps"`:
  - `*WORD` → Gold active pill
  - `!WORD` → Crimson active pill
  - `+WORD` → Emerald active pill
  - `~word` → Italic Serif (`Caladea`)
- Set `"mode": "hero"` on a script line to suppress bottom captions during full-screen kinetic title/stat shots.

## 4. Component Kit (`src/core/kit.js`)
`drawGridBg` · `drawTag` · `drawCard` · `drawNewspaperCutout` (with live animated highlighter sweep) · `drawLineChart` · `drawBarChart` · `drawBigStat` · `drawRadarMap` · `drawIcon` · `drawPriceTag` (2.5D flip) · `revealText`

## 5. Audio Cues (`tools/mix.py`)
`subdrop` · `riser` · `whoosh` · `shutter` · `slam` · `stamp` · `marker` · `tick` · `cash` · `ping` · `chime`
Default music bed: `"music": "noir"` (112 BPM dark pulsing documentary synth with voice sidechain ducking).
