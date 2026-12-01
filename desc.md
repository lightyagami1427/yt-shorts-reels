# End-to-End Architecture: Automated 2D Twist Shorts Pipeline

This document explains **everything that happens from start to finish** when a 30-second animated Short is created and uploaded automatically — at **$0 API cost** with **no AI video models**.

---

## 1. High-Level Pipeline Flow

```text
Scheduled Trigger (5:00 PM & 8:00 PM US Eastern)
  │
  ▼
[1] Story & Genre Selection (rotates genres, never repeats past episodes)
  │
  ▼
[2] Script Writing (script.json — Medium-Fast, 105–125 words, 12–15 cuts)
  │
  ▼
[3] Local AI Voiceover (Kokoro-82M → data/narration.wav + data/lines.json)
  │
  ▼
[4] Word-Level Sync (Whisper / timing alignment → data/words.json)
  │
  ▼
[5] 100% 2D Code Animation (characters.js + backgrounds.js + shots.js)
  │
  ▼
[6] Custom Music & SFX Mix (tools/mix.py → data/mix.wav)
  │
  ▼
[7] Automated Visual QA (capture.mjs check + 1fps contact sheet review/all.jpg)
  │
  ▼
[8] Frame-by-Frame MP4 Render (Headless Chrome → FFmpeg → 1080×1920 MP4)
  │
  ▼
[9] Direct YouTube Data API v3 Scheduled Upload (PRIVATE + status.publishAt 5 PM / 8 PM ET)
```

---

## 2. Step-by-Step Breakdown (Start to End)

### Step 1 — Scheduled Trigger
- An Antigravity background automation (**`Daily 2D Twist Shorts Pipeline`**) runs on a cron schedule:
  - `CRON_TZ=America/New_York 0 17,20 * * *` (**5:00 PM** and **8:00 PM US Eastern**, twice daily).
- Each run starts a fresh agent session with pre-approved workspace, Python, and Node permissions (no third-party temp hosting or Zapier required).

### Step 2 — Original Story & Genre Rotation
- The agent scans existing episode folders so it **never repeats a previous concept**.
- It picks a **fresh genre** different from the most recent video (sci-fi mind-bender, heist/con twist, time-travel paradox, detective mystery, psychological thriller, glitch-in-the-matrix, survival escape, dark irony, or supernatural twist).
- It writes a **Medium-Fast paced** script (`105–125 words`, ~30–35 seconds) structured for high retention:
  - **0–3 s:** Instant scroll-stopping hook
  - **3–20 s:** Escalating clues + mid-story reversal/fakeout
  - **20–32 s:** Rapid-fire climax + crazy complete twist ending (no "Part 2" cliffhanger)

### Step 3 — Local AI Voiceover (`scripts/voice.py`)
- Uses **Kokoro-82M** (`kokoro-onnx`) running **100% locally** on your machine (free, no API key).
- Narrates `script.json` in a consistent young male voice (`am_michael`) at **`speed: 1.14`** (Medium-Fast) with tight `0.12–0.18 s` gaps and zero dead air.
- Outputs:
  - `data/narration.wav` — raw voiceover audio
  - `data/lines.json` — exact start/end timestamp of every line

### Step 4 — Word-Level Timing (`scripts/words.py`)
- Aligns every spoken word to its exact start/end millisecond inside `data/words.json`.
- Both the **subtitles** and **animation beats** (e.g. a door slamming or a twist reveal landing on the exact spoken word) lock directly onto this clock.

### Step 5 — 100% 2D Code Animation (Zero 3D, Zero Blur)
- **No AI video generator is used.** The AI writes deterministic **HTML5 Canvas 2D** JavaScript:
  - `src/core/characters.js` — Parametric 2D hand-inked character rigs keeping the main character **Arin** (26yo, messy black hair, pale skin, dark eyes, black hoodie, grey trousers, white sneakers) 100% identical in every frame, plus supporting characters.
  - `src/core/backgrounds.js` — Detailed illustrated 2D environments with genre-matched lighting and cel shading (strictly zero `blur` filters).
  - `src/shots.js` — **12–15+ distinct visual cuts** (a fresh angle, close-up, POV, cutaway, or action beat every 1.8–2.5 seconds) with smooth camera drift, zoom pushes, impact shakes, and synced sound cues.
  - `src/core/captions.js` — Consistent bottom-center subtitles (`Inter 800`, 50px, crisp white with dark outline), showing only the currently spoken 2–4 word phrase.

### Step 6 — Custom Genre-Matched Music & SFX (`tools/mix.py`)
- Synthesizes **original, genre-matched background music** (122–128 BPM sci-fi synth pulse, heist groove, mystery piano ostinato, or evolving thriller strings) using Python (`numpy` + `scipy`).
- Layers beat-synced sound effects (knocks, clicks, footsteps, door slams, impacts, final twist sting) read from `data/cues.json`.
- Automatically **ducks the music under the narrator's voice**, cuts the music dead-silent right on the final shock/twist beat, and masters the final stereo mix (`data/mix.wav`) to broadcast loudness (~`-14.5 dB` RMS).

### Step 7 — Automated Visual QA (`tools/capture.mjs`)
- Launches **Headless Google Chrome** against `index.html`:
  - `node tools/capture.mjs check` — renders across the full timeline to confirm zero JavaScript errors.
  - `node tools/capture.mjs cues` — exports exact sound cue timestamps to `data/cues.json`.
  - `node tools/capture.mjs sheet review/all.jpg 1.0 6` — generates a timestamped contact sheet of the entire video.
- The agent **visually inspects `review/all.jpg`** to catch and fix any subtitle overlap, framing bug, or visual glitch before rendering.

### Step 8 — Frame-by-Frame MP4 Export (`tools/capture.mjs video`)
- Headless Chrome renders every single frame deterministically at **`1080×1920` (9:16 vertical), 30 FPS** and pipes the crisp frames directly into **FFmpeg** (bundled via `imageio-ffmpeg`) alongside `data/mix.wav`.
- Outputs a ready-to-upload H.264/AAC MP4 (`renders/<episode-slug>.mp4`).

### Step 9 — Direct YouTube Data API v3 Scheduled Upload (`engine/tools/youtube_upload.py`)
- Uploads the local MP4 **directly from your machine** using the official **YouTube Data API v3** (OAuth 2.0 + 8 MB resumable upload with automatic retries).
- OAuth credentials and refresh tokens are stored securely outside the repo in `~/.faceless-shorts/youtube/`.
- Publishes as **`PRIVATE`** with `status.publishAt` set to the next available **5:00 PM** or **8:00 PM US Eastern** slot (DST-aware) so YouTube flips the Short to public automatically:
  - **Category:** Film & Animation (`1`)
  - **Made for Kids:** `false`
  - **Metadata:** Truthful curiosity title matching the story, description with `#shorts` + genre hashtags, and 10–12 validated tags.
- Records the upload receipt in `data/publish.json` and logs the scheduled slot in `episodes/history.json`.

---

## 3. Tech Stack Summary ($0 Cost)

| Component | Technology | Cost |
| --- | --- | --- |
| Story, Script & 2D Animation Code | Antigravity AI (Gemini 4 Neon) | Included |
| 2D Visual Engine | HTML5 Canvas 2D + Headless Chrome | $0 (Local) |
| Voiceover | Kokoro-82M (`kokoro-onnx`) | $0 (Local) |
| Word Sync | `faster-whisper` + exact line alignment | $0 (Local) |
| Background Music & SFX | Python (`numpy` + `scipy`) | $0 (Local) |
| Video Encoding | FFmpeg (`imageio-ffmpeg`) | $0 (Local) |
| YouTube Publishing | Direct YouTube Data API v3 (`engine/tools/youtube_upload.py`) | $0 (Free Quota) |

---

## 4. Workspace Files

- **YouTube OAuth Setup Guide:** `docs/youtube-setup.md` (stores credentials safely in `~/.faceless-shorts/youtube/`, never in the repo).
- **Generated Episodes:**
  - `the-room-that-wasnt-there/`
  - `the-man-in-my-video/`
  - `the-shadow-that-got-arrested/`
  - `the-voicemail-from-tomorrow/`
- **Your Automation Config:** `~/.gemini/config/sidecars/daily-horror-shorts/sidecar.json`
