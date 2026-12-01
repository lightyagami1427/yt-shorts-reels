# UPGRADE PLAN: 60–90 Second Premium Shorts

Implement **ONE part per session** when instructed (`"Do Part N"`).
After each part: run the full pipeline once on a test story, generate the contact sheet, and report what changed.

**Recommended order:** Part 1 → 5 → 6 (reliability & safety) → 2 → 3 → 4 (quality) → 7 (lock it in).

**Visual style for the whole channel:** **Neon Noir Motion Comic** (see Part 4).

---

## PART 1 — FROZEN ENGINE + SHOT LIST (do this first)

**Goal:** Stop writing new animation code per episode.

1. Turn `characters.js`, `backgrounds.js`, `shots.js`, `captions.js` into a fixed, tested engine. Per episode, the AI may **ONLY** produce data: `script.json` and `shotlist.json`. No per-episode JS.
2. `shotlist.json` schema (validate it): for each shot:
   - `start` / `end` (from `words.json`)
   - `shotType` (`ecu`, `cu`, `medium`, `wide`, `pov`, `insert`, `low`, `high`, `dutch`, `ots`)
   - `set` id + `timeOfDay` + `accentColour` (from the episode's genre, see Part 4.1)
   - `keyLight` `{source: window|screen|sign|lamp|lightning|fire|moon, colour, direction}`
   - `characters` `[{id, pose/action, expression, position}]`
   - `props` `[{id, state}]`
   - `camera` `{move: push|pull|pan|tilt|whip|drift|punch|shake, from, to, ease}`
   - `vfx[]`
   - `comic` `{panelSplit?, speedLines?, halftone?, impactFrame?, freezeFrame?, glitch?}`
   - `transitionOut`
   - `sfx[]` and the spoken word it syncs to.
3. Engine library:
   - At least **12 sets** (each with `night` / `dusk` / `storm` variants; night is the default)
   - **25+ character actions**
   - **12 expressions**
   - **15 props**
   - **10 transitions**
   - **12 VFX**
   - Each set/prop/action is a reusable, parameterised function.
4. Validator: rejects unknown ids, gaps in the timeline, shots longer than 3 s, and shots with no `keyLight`. Tests for all of it.

---

## PART 2 — 60–90 SECOND GRIPPING STORY

1. **Length:** 60–90 s final video. Script **180–250 words** at `speed` `1.12–1.16`; **30–45 shots** (one every 1.8–2.5 s).
2. **Structure** (save in `docs/story-rules.md`):
   - `0–3 s` **COLD OPEN**: the most intriguing moment or question first
   - `3–12 s` **SETUP**: who, the strange rule/situation, clear stakes
   - `12–25 s` **ESCALATION 1**: clue + danger rises
   - `~25 s` **MINI-TWIST 1**: a reversal that changes what we believe
   - `25–45 s` **ESCALATION 2**: new open question, higher stakes, ticking clock
   - `~45 s` **FALSE RESOLUTION**: it seems solved... it isn't
   - `45–70 s` **CLIMAX**: fastest pacing, shortest shots
   - `70–85 s` **FINAL TWIST**: recontextualises the cold open (callback)
   - `last 2–4 s` **BUTTON**: last line loops back to the first line (rewatch loop)
3. **Retention rules:** open a new question at least every 10 s and close older ones; every line is either a clue, a reversal, a stake, or a reaction (no filler); `"but / then / until"` momentum; no repeated sentence structure; first sentence `<= 9 words`.
4. **Writer → Critic loop:** critic scores hook, every-10-seconds curiosity, twist surprise, twist fairness (clues planted), callback quality, clarity. Any score `< 8` → targeted rewrite (max 3).
5. **Never repeat concepts:** compare with all past episodes (premise, twist type, setting); rotate genre AND twist type AND setting.

---

## PART 3 — MUSIC AS A HIGHLIGHT

Replace raw numpy synthesis with composed, instrument-quality music:

1. Compose MIDI in code (`pretty_midi` or `mido`): genre templates (thriller strings, mystery piano, sci-fi synth, heist groove, horror drones, dark irony waltz) with real chord progressions, bass, drums, melody, and a recurring **4-note CHANNEL THEME motif**. Add a **dark synthwave / neon** template to match the Neon Noir look.
2. Render MIDI with **FluidSynth** + a free commercial-OK SoundFont (**MuseScore General**, MIT licence); record the licence in `assets/audio/LICENSES.md`. Add effects (reverb, compression, EQ) with a mixing library.
3. Music follows the story structure: motif sting in the first `1.5 s`; layers added per act; riser into each mini-twist; tempo/intensity peak at the climax; **HARD STOP (silence)** on the final twist word; then the theme returns softly on the button.
4. **Mix:** duck under voice (sidechain), music audible but never masking words, integrated loudness about `-14 LUFS`, true peak `<= -1 dB`. SFX on every cut, impact, and reveal, beat-snapped within 3 frames.

---

## PART 4 — TOP-NOTCH VISUALS: "NEON NOIR MOTION COMIC"

Replace the current look across the whole engine. Update `docs/style-bible.md` and the design tokens.

### 4.1 Colour & light
- Dark base palettes (deep navy, charcoal, purple-black) lit by strong **neon accents**: cyan, magenta, hot red, electric yellow.
- **One accent colour per episode, by genre:** thriller = red, mystery = teal, sci-fi = cyan, horror = green, heist = yellow, supernatural = magenta.
- Every shot has a **key light source** (window, screen, sign, lamp, lightning) casting coloured light and hard shadow shapes.
- **Rim light** on all characters in the accent colour; glow/bloom on every light source, screen, and eye reflection.

### 4.2 Characters
- Crisp clean line art with line-weight variation, **2-tone cel shading**, coloured shadows (never grey).
- Reflective highlights in eyes and hair; stylish, expressive faces; strong silhouettes readable at phone size.
- Arin stays 100% identical in every frame and episode.

### 4.3 World
- Every set has **3+ parallax layers** and atmosphere: rain or mist, floating particles, light streaks, flickering signs, reflections on wet floors.
- Night and dusk by default; day scenes use strong golden or cold light.
- Keep crisp shapes; use blur ONLY for far-depth layers.

### 4.4 Motion
- Easing/springs everywhere (no linear motion), anticipation, overshoot, squash & stretch, arcs.
- Secondary motion (hair, hoodie strings, clothes) with spring physics.
- Strong held poses with moving holds; the camera does the heavy lifting (slow push, drift, whip pans, zoom punches).
- **Never a static frame:** light, particles, or camera always moving.

### 4.5 Acting
- Expression blending, eye darts, blinks, head tilts.
- Gestures on stressed words from `words.json`.
- Silent characters react within 4–8 frames.

### 4.6 Cinematography
- Shot types and camera moves from Part 1; faces on the upper third; close-ups with faces `>= 25%` of frame height.
- Zoom punch + shake on key words; freeze-frame before reveals.

### 4.7 Motion-comic energy
- **Panel splits** for simultaneous action; **speed lines** on fast moments.
- **Halftone texture** on dramatic close-ups.
- **Impact frames** (3 frames: inverted colours or white flash) on twists.
- **Glitch effect** for "something is wrong" moments.

### 4.8 Kinetic captions
- Bold white word-by-word captions; **keywords glow in the episode's accent colour**; subtle glow; pop bounce.
- Never over faces (auto-reposition).

### 4.9 Before/after check
- Render the same 10 s scene and the same full story in the old and new style.
- Generate the contact sheet; fix any frame that looks flat, dull, or unlit.

---

## PART 5 — SAFE PUBLISHING (replace uguu.se + Zapier)

1. Upload directly with the **YouTube Data API v3** (official OAuth, resumable upload) from the local machine; store tokens securely, never in the repo.
2. Upload as `PRIVATE` with `status.publishAt` = the scheduled time (5 PM / 8 PM US Eastern). The video goes public automatically.
3. **Metadata:** curiosity title that truthfully matches the story (no misleading claims), description with `#shorts` + genre tags, 10–12 tags, category **Film & Animation**, `madeForKids = false`.
4. Remove the `uguu.se` and Zapier steps completely.

---

## PART 6 — RELIABLE SCHEDULING + ALERTS

1. Generate videos during daytime (India time), well before publish; YouTube handles the publish time.
2. **Keep a buffer:** always 2 finished episodes ready ahead.
3. After every run send a **Telegram message** (bot token in `.env`):
   - **Success:** title, duration, publish time, contact sheet image
   - **Failure:** stage + reason
4. Retry a failed stage once automatically; never upload a video that failed QA.

---

## PART 7 — QUALITY GATE (blocks upload on failure)

1. Duration `60–90 s`, `1080×1920`, `30 fps`; `30–45` shots; no shot `> 3 s`; a visual change at least every `1.5 s`; `>= 95%` frames show motion.
2. Captions synced within 2 frames of `words.json`; never over faces.
3. Audio: `-14 LUFS ±1`, true peak `<= -1 dB`, music present from `0 s`, silence hit on the final twist, SFX on every cut.
4. Story: critic scores `>= 8`, a cold-open callback exists, the concept is not similar to any past episode.
5. **Style:** every shot has a lit key light source, the episode accent colour is used, and at least one element (camera, light, or particles) is moving.
6. Output `review/all.jpg` (1 frame per second) and a QA report JSON. If any check fails: fix and re-render (max 2), else alert.

---

## PART 8 — SHOW WHAT IS SAID (narration-visual sync)

1. **Visual beats:** before the shot list, convert every sentence of `script.json` into visual beats `{sentenceId, subject, action, object, place, emotion, keyWords[]}`. Every sentence needs `>= 1` beat.
2. **Capability catalog:** export the engine's sets, props, character actions, expressions, VFX, and on-screen text types to `engine/catalog.json`. Every beat maps to catalog items; missing items use a literal fallback (similar prop insert, silhouette, Neon Noir on-screen text, or big kinetic keyword text) and are logged to `docs/asset-backlog.md`.
3. **Shot list from beats:** each beat becomes `1–2` shots. Important objects get an `insert` shot. Key words must be visible on screen from `0.3 s` before to the end of the word (`words.json`). Character actions start on the verb's word.
4. **On-screen text types (reusable Neon Noir):** `phone_chat`, `incoming_call`, `sticky_note`, `letter`, `newspaper`, `tv_news`, `countdown`, `police_report`, `door_sign`, `calendar_date`.
5. **Visual QA:** render one keyframe per shot (middle of shot) and inspect each against its sentence (`>= 15%` frame height, readable on a phone). Failing shots are revised and re-checked (max 2 rounds).
6. **Alignment report:** `review/alignment.md` table of every sentence, shots, what is shown, pass/fail, and fix applied. Upload is blocked if fewer than `95%` of sentences pass.
7. **Backlog session:** implement the most requested items from `docs/asset-backlog.md` as reusable engine assets, update `engine/catalog.json`, and remove them from the backlog.

---

## LICENCES & COSTS

- All tools in this plan are free: Canvas, headless Chrome, FFmpeg, Kokoro, faster-whisper, pretty_midi, FluidSynth, MuseScore General SoundFont (MIT), YouTube Data API (free quota), Telegram bots, Inter font.
- Before adding any new asset (SoundFont, SFX pack, font, AI model), confirm its licence allows commercial use and record it in `assets/LICENSES.md`.
- The only ongoing cost is the existing AI subscription used by the agent.
