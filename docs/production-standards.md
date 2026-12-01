# Standing Production Standards (Locked)

Every episode produced by this engine must meet all 8 criteria:

1. **Duration:** Strict **45–60 seconds** (target 47–54s, zero filler or silence padding).
2. **Gripping Story & Killer 0–3s Hook:** Immediate impossible or deeply intriguing premise in the first sentence. Zero cliché openings.
3. **Crazy Twists & Crazy Ending:** Clear on first watch (no convoluted riddle math), building to a jaw-dropping visual gut-punch twist in the final 3–5 seconds.
4. **Fast-Paced Engaging Lineup:** ~14–22 distinct shots (~2.5–3.5s per beat) with varied environments (daytime, sunset, warm indoor, night, storm — never locked to night-only).
5. **High-Quality Assets:** Fluid 30fps jointed character rigs (`engine/src/core/characters.js` with breathing squash-and-stretch, overlapping follow-through, rounded joints, blinking, lip-sync) + `-14 LUFS` mastered Kokoro voiceover, score, and beat-synced SFX.
6. **100% Dynamically Drawn Script-Matched Visuals:** Every episode includes bespoke `custom.js` Canvas layers + parametric character poses so **whatever the narrator says is literally shown on screen** — verified via `capture.mjs keyframes` before final render.
7. **HD Quality Rendering:** `1080×1920`, `30fps`, `libx264` (`-crf 18`, `yuv420p`, `+faststart`).
8. **YouTube Upload:** Upload via `engine/tools/youtube_upload.py` (requires OAuth credentials per `docs/youtube-setup.md`).
