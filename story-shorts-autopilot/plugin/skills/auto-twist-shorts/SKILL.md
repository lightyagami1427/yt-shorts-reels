---
name: auto-twist-shorts
description: Create, QA, render, and upload a complete ~30-second 100% 2D animated story Short across rotating genres (sci-fi, heist, mystery, time-travel, psychological thriller, dark irony, survival) with a strong hook, gripping plot, crazy twist ending, local AI voiceover, genre-matched background music, and automatic YouTube upload via Zapier.
---

# 2D Twist Shorts Autopilot

Build and publish a brand-new, original ~30-second vertical (`1080x1920`, 30 FPS) 2D animated story Short with **$0 in API costs** using the installed workspace at `~/story-shorts-autopilot/`.

## 1. Story & Genre Rotation (Never Horror-Only)
1. Inspect `~/story-shorts-autopilot/episodes/` so you **never repeat a previous episode**.
2. Rotate across diverse genres (pick a different genre from the most recent episode):
   - Sci-fi mind-bender · Time-travel paradox · Heist / con-artist twist · Detective mystery · Psychological thriller · Glitch-in-the-matrix · Survival escape · Dark irony / comedy · Supernatural twist
3. Every episode MUST be **Medium-Fast paced** (high retention, zero dead air, zero lag):
   - **Word count & speed:** **105–125 words** packed with rich plot, voiced at `"speed": 1.14` (`"lead": 0.20`, `"gap": 0.14–0.18`, `"outro": 1.1`) → **30–35 seconds** total.
   - **Visual shot density:** **At least 12–15 distinct visual cuts/shots** in `src/shots.js` — a fresh camera angle, close-up, POV, cutaway, or action beat **every 1.8–2.5 seconds** (never linger on a static shot for 4+ seconds!).
   - **Story arc:** Instant 0–3s hook → escalating clues & tension → mid-story reversal/fakeout → rapid-fire climax → crazy, unforgettable complete twist ending (NO "Part 2" cliffhanger!).

## 2. Visual & Character Rules (Zero 3D, Zero Blur)
- **100% 2D hand-drawn vector animation** in HTML5 Canvas — NO 3D, NO CGI, NO `ctx.filter = 'blur(...)'` or muddy `shadowBlur`.
- Keep the recurring main character **Arin** visually consistent across episodes (26yo man, messy black hair, pale skin, dark eyes, black hoodie, grey trousers, white sneakers) and design crisp supporting characters & detailed 2D environments with a color palette tailored to the episode's genre.
- **Subtitles (`src/core/captions.js`):** Consistent `Inter 800`, `50px`, crisp white with subtle dark outline, fixed bottom-center (`y = 1660`), showing only the currently spoken phrase.

## 3. Build Pipeline
1. Copy `~/story-shorts-autopilot/template/` into `~/story-shorts-autopilot/episodes/<episode-slug>/`.
2. Write `script.json` (`"voice": "am_michael"`, `"speed": 1.14`, `"lead": 0.20`, `"gap": 0.15`, `"outro": 1.1`, 105–125 words, 12–15 lines, exact narration + tight 2–4 word `"caps"` chunks).
3. Generate local voiceover + word timings:
   - `python ~/story-shorts-autopilot/scripts/voice.py <episode-dir>`
   - `python ~/story-shorts-autopilot/scripts/words.py <episode-dir>`
4. Build `src/core/characters.js`, `src/core/backgrounds.js`, and `src/shots.js` (**12–15+ distinct shots/cuts**, snappy camera motion, expressive acting, cut every 1.8–2.5s).
5. Build `tools/mix.py` with **custom driving Medium-Fast (122–128 BPM) genre-matched background music** (sci-fi synth pulse, heist groove, mystery ostinato, thriller strings) ducked cleanly under Arin's narration (`-14.5 dB` master), cutting silent on the final shock/twist beat + crisp beat-synced SFX.
6. Set `FFMPEG` from `python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"`, then run:
   - `node tools/capture.mjs check` (must print `CHECK OK`)
   - `node tools/capture.mjs cues`
   - `python tools/mix.py .`
   - `node tools/capture.mjs sheet review/all.jpg 1.0 6`
7. Visually inspect `review/all.jpg` with `read_file` and fix any visual, framing, or subtitle issues before rendering.
8. Render final MP4: `FPS=30 node tools/capture.mjs video renders/<episode-slug>.mp4`.

## 4. Automatic YouTube Upload (via Zapier)
1. Stage the MP4 on a temporary auto-expiring host (`https://uguu.se/upload` via `curl.exe` / `curl`) and verify HTTP `200` with `video/mp4`.
2. Inspect the user's connected YouTube channel via Zapier (`youtube_find_channel`) so the description links their actual channel handle.
3. Upload via Zapier `youtube_upload_video`:
   - `privacy_status`: `"public"` (unless the user asked for `"unlisted"`)
   - `category_id`: `"1"` (Film & Animation)
   - `made_for_kids`: `false`, `embeddable`: `true`, `notify_subscribers`: `true`
   - Viral curiosity-gap `title` ending with `#shorts`, engaging `description`, and 10–12 high-discovery genre tags.
4. Report the episode genre, title, local MP4 path, and live YouTube Shorts link.
