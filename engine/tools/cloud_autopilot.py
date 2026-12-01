#!/usr/bin/env python3
"""Part 1 & 2 Cloud Autopilot: Agnes AI Autonomous Story + Dynamic 30fps Video Producer.

Generates a brand-new 45-60s gripping 2D animated Short end-to-end using Agnes AI:
  1. Calls Agnes Chat API (agnes-3.0-pro -> fallback agnes-2.5-pro / agnes-3.0-flash)
     to author a fresh, non-repeating 45-60s script + dynamic custom.js + shotlist.
  2. Synthesizes Kokoro neural voiceover + word timings, auto-locking strictly to 45-60s.
  3. Locks every shot's start/end timestamps to exact measured voiceover line times.
  4. Validates custom.js + shotlist via headless Chrome (capture.mjs check), with 1 auto-fix pass.
  5. Mixes -14 LUFS audio (mix.py) + renders 1080x1920 @ 30fps MP4 + keyframe contact sheet.
  6. Optionally uploads to YouTube (unless --no-upload) and sends Telegram alerts
     (including immediate Telegram failure alerts if Agnes fails to generate a story).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
EPISODES_DIR = REPO_ROOT / "episodes"
ENV_PATH = REPO_ROOT / ".env"

VOICE_SCRIPT = REPO_ROOT / "story-shorts-autopilot" / "scripts" / "voice.py"
WORDS_SCRIPT = REPO_ROOT / "story-shorts-autopilot" / "scripts" / "words.py"
MIX_SCRIPT = REPO_ROOT / "engine" / "tools" / "mix.py"
CAPTURE_SCRIPT = REPO_ROOT / "engine" / "tools" / "capture.mjs"
UPLOAD_SCRIPT = REPO_ROOT / "engine" / "tools" / "youtube_upload.py"
TELEGRAM_SCRIPT = REPO_ROOT / "engine" / "tools" / "telegram_notify.py"

DEFAULT_BASE_URL = "https://apihub.agnes-ai.com/v1"
MODEL_CHAIN = ["agnes-3.0-pro", "agnes-2.5-pro", "agnes-3.0-flash"]


def load_dotenv(path: Path = ENV_PATH) -> dict[str, str]:
    vals: dict[str, str] = {}
    if not path.exists():
        return vals
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        vals[k.strip()] = v.strip().strip('"').strip("'")
    return vals


def send_telegram_failure(episode: str, stage: str, reason: str) -> None:
    try:
        subprocess.run(
            [
                sys.executable, str(TELEGRAM_SCRIPT),
                "failure", "--episode", episode, "--stage", stage, "--reason", reason[:400],
            ],
            cwd=str(REPO_ROOT),
            check=False,
        )
    except Exception:
        pass


def send_telegram_success(title: str, duration: float, publish_at: str, image: Path, url: str | None = None) -> None:
    cmd = [
        sys.executable, str(TELEGRAM_SCRIPT),
        "success", "--title", title, "--duration", f"{duration:.2f}",
        "--publish-at", publish_at, "--image", str(image),
    ]
    if url:
        cmd.extend(["--url", url])
    subprocess.run(cmd, cwd=str(REPO_ROOT), check=False)


def agnes_chat(prompt: str, system_prompt: str, api_key: str, base_url: str) -> tuple[str, str]:
    """Call Agnes OpenAI-compatible /v1/chat/completions with model fallback chain."""
    last_err: Exception | None = None
    for model in MODEL_CHAIN:
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.85,
            "max_tokens": 8000,
        }
        req = urllib.request.Request(
            f"{base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "AgnesCloudAutopilot/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=180.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            content = data["choices"][0]["message"]["content"]
            if content and content.strip():
                return content.strip(), model
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")[:400]
            last_err = RuntimeError(f"{model} HTTP {exc.code}: {body}")
        except Exception as exc:
            last_err = RuntimeError(f"{model} error: {exc}")
    raise RuntimeError(f"All Agnes chat models failed. Last error: {last_err}")


def extract_json_block(text: str) -> dict[str, Any]:
    """Extract a JSON object from LLM markdown/text output."""
    fenced = re.search(r"```json\s*(\{.*?\})\s*```", text, re.S)
    if not fenced:
        fenced = re.search(r"```\s*(\{.*?\})\s*```", text, re.S)
    raw = fenced.group(1) if fenced else text[text.find("{") : text.rfind("}") + 1]
    return json.loads(raw)


def extract_js_block(text: str) -> str:
    """Extract a JavaScript ES module block from LLM markdown output (never matching ```json)."""
    m = re.search(r"```(?:js|javascript)\b\s*(.*?)\s*```", text, re.S)
    if m:
        return m.group(1).strip() + "\n"
    idx = text.find("export default")
    if idx != -1:
        return text[idx:].strip() + "\n"
    return "export default {};\n"


def _find_exported_customs(js_src: str) -> set[str]:
    return set(re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*(?:async\s+)?(?:function\s*)?\(|\(\s*\{)", js_src))


def _generate_custom_js_batched(
    story: dict[str, Any],
    lines: list[dict[str, Any]],
    raw_shots: list[dict[str, Any]],
    needed_customs: list[str],
    api_key: str,
    base_url: str,
    batch_size: int = 4,
) -> str:
    """Generate custom.js in small batches (3-4 scenes per call) so every scene is carefully drawn."""
    shot_meta_by_name: dict[str, dict[str, Any]] = {}
    for i, sh in enumerate(raw_shots):
        li = min(int(sh.get("lineIndex", i)), len(lines) - 1)
        for ck in ("customShot", "customBg", "customMid", "customFg"):
            cname = sh.get(ck)
            if cname and cname not in shot_meta_by_name:
                shot_meta_by_name[cname] = {
                    "funcName": cname,
                    "kind": ck,
                    "timeOfDay": sh.get("timeOfDay", "day"),
                    "narration": lines[li]["text"],
                    "visualNote": lines[li].get("visualNote", ""),
                }

    merged_entries: list[str] = []
    for start in range(0, len(needed_customs), batch_size):
        batch = needed_customs[start : start + batch_size]
        batch_specs = [shot_meta_by_name[n] for n in batch if n in shot_meta_by_name]
        print(f"  Drawing custom.js batch {start // batch_size + 1} ({', '.join(batch)})...", flush=True)
        js_prompt = (
            f"Write careful, rich 2D HTML5 Canvas scenes for '{story['title']}'.\n"
            f"Implement ONLY these {len(batch)} functions inside `export default {{ ... }};`:\n"
            + json.dumps(batch_specs, indent=2)
            + "\n\nEXACT HELPER SIGNATURES (DO NOT PASS `ctx` TO THESE HELPERS!):\n"
            "- `fillAll(color)` -> fills entire canvas\n"
            "- `fillRR(x, y, w, h, radius, fillColor, strokeColor=INK, lineWidth=3.5)`\n"
            "- `ell(cx, cy, rx, ry, fillColor, strokeColor=INK, lineWidth=3.2)`\n"
            "- `line([[x1, y1], [x2, y2], ...], color=INK, lineWidth=3.2)`\n"
            "- `poly([[x1, y1], [x2, y2], ...], fillColor, strokeColor=INK, lineWidth=3.2)`\n"
            "- `drawCharacter({ id: 'arin'|'stranger'|'detective'|'nora', x: 540, y: 1420, scale: 1.3, facing: 'right'|'left', action: 'idle'|'walk'|'run'|'hold_phone'|'point'|'wave'|'wave_both'|'gasp_recoil'|'look_down', heldPropR: 'phone'|'cash_bill'|'key'|'knife'|'flashlight', expression: 'neutral'|'curious'|'worried'|'shocked'|'terrified'|'eerie_smile'|'angry' })`\n"
            "- You may also use standard `ctx.fillStyle`, `ctx.fillRect`, `ctx.createLinearGradient`, `ctx.fillText`, etc.\n\n"
            "STRICT QUALITY RULES:\n"
            "1. Function signature: `funcName({ ctx, W, H, INK, clamp, lerp, ease, poly, fillRR, ell, line, fillAll, drawCharacter, lt, d, t, pal }) { ... }`.\n"
            "2. Canvas is W=1080, H=1920. Keep main subjects in y=240..1460 (captions sit at y=1655..1715).\n"
            "3. EVERY scene MUST literally draw the exact objects, characters (via drawCharacter), and environment described in `narration` and `visualNote` — NEVER leave an empty room!\n"
            "4. If `timeOfDay` is 'day'/'morning'/'indoor', use bright daylight colors (#4AA4E2 blue sky, #FFF4C4 sunbeams, #D8CEBE warm walls). Never dark night for daytime!\n"
            "5. Always balance ctx.save()/ctx.restore(). Return ONLY a single ```js ... ``` block."
        )
        js_raw, _ = agnes_chat(
            js_prompt,
            "You are a meticulous 2D HTML5 Canvas illustrator. Return ONLY a valid ```js ... ``` ES module exporting the exact requested functions.",
            api_key,
            base_url,
        )
        block = extract_js_block(js_raw)
        # Extract body inside `export default { ... };`
        m = re.search(r"export\s+default\s*\{(.*)\}\s*;?\s*$", block, re.S)
        body = m.group(1).strip() if m else block.strip()
        if body:
            merged_entries.append(body.rstrip(","))

    return "export default {\n" + ",\n\n".join(merged_entries) + "\n};\n"


def existing_episode_titles() -> list[str]:
    titles: list[str] = []
    if EPISODES_DIR.exists():
        for d in sorted(EPISODES_DIR.iterdir()):
            sp = d / "script.json"
            if sp.exists():
                try:
                    t = json.loads(sp.read_text(encoding="utf-8")).get("title")
                    if t:
                        titles.append(str(t))
                except Exception:
                    pass
    return titles


def run_cmd(cmd: list[str]) -> str:
    proc = subprocess.run(cmd, cwd=str(REPO_ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"Command failed ({' '.join(cmd[:3])}):\n{(proc.stderr or proc.stdout).strip()[-1000:]}")
    return (proc.stdout or "").strip()


STORY_SYSTEM_PROMPT = """You are an elite viral YouTube Shorts thriller & plot-twist writer.
Write ONE 100% original, insanely gripping 45-55 second 1st-person short story (~145-165 words, 14-16 crisp lines).

STRICT RULES:
1. IMMEDIATE 0-3s HOOK: Line 0 must be a short (8-14 word) impossible or jaw-dropping premise that stops the scroll cold. ZERO clichés ("Once upon a time", "Never do X during blackouts", "Unknown caller").
2. CRYSTAL CLEAR ON FIRST WATCH: One unforgettable core concept. Zero confusing riddles or math.
3. VARIED BRIGHT/REALISTIC ENVIRONMENTS: Do NOT default to dark night! Use bright daytime, sunny mornings, warm indoor rooms, cafés, offices, trains, or sunset where natural — shifting to tense/dark only when the twist hits.
4. CRAZY TWIST + MIC-DROP ENDING: Plant 2 concrete visual clues early, then drop a jaw-dropping twist in the final 2 lines that recontextualizes everything.
5. 100% VISUALLY DRAWABLE: Every single line must describe a concrete physical action, object, or visual reveal that our 2D Canvas engine can draw literally.

Return ONLY valid JSON:
{
  "slug": "short-kebab-case-slug",
  "title": "Punchy Curiosity Title (no clickbait)",
  "genre": "mystery|thriller|scifi|supernatural|irony|heist",
  "hook": "Exact line 0 text",
  "lines": [
    {
      "text": "Spoken narration sentence.",
      "caps": "KEY *WORDS IN ALL CAPS WITH *BEFORE HIGHLIGHTED WORDS",
      "visualNote": "Exact literal visual to draw on screen for this line (location, timeOfDay, character action, exact props)"
    }
  ]
}"""


VISUALS_SYSTEM_PROMPT = """You are a 2D HTML5 Canvas director for a 1080x1920 @ 30fps vertical Shorts engine.
Given a 14-16 line script, you MUST output BOTH:
  1. `shots`: an array with ONE shot per narration line (`lineIndex`: 0..N-1) so EVERY spoken line is literally shown!
  2. `customJs`: valid ES module JavaScript (`export default { ... }`) implementing every `customBg` or `customShot` function referenced in `shots`.

ENGINE CAPABILITIES:
- Canvas is 1080x1920 (`W=1080, H=1920`). Characters stand around `y=1410..1460`, captions sit at bottom `y=1655..1715` (keep focal visuals in `y=220..1480`).
- Built-in `set` values: "apartment", "hallway", "bedroom", "interrogation", "street", "subway", "rooftop", "forest", "office", "vault", "lab", "elevator", "basement", "kitchen", "void" (dramatic dark face CU), "blackout".
- `timeOfDay`: "day", "morning", "sunset", "indoor", "night", "storm".
- `palette`: "daylight", "heist", "mystery", "thriller", "scifi", "horror", "supernatural", "noir", "irony".
- `shotType`: "wide", "medium", "cu", "ecu", "dutch".
- `camera`: `{ "move": "push"|"pull"|"pan"|"tilt"|"punch"|"shake"|"drift", "from": ..., "to": ... }`.
- Characters (`id`: "arin", "stranger", "detective", "nora", "girl", "scientist", "civilian", "landlord"):
  `{ "id": "arin", "x": 540, "y": 1420, "scale": 1.28, "facing": "right"|"left", "action": "idle"|"walk"|"run"|"hold_phone"|"hold_flashlight"|"hold_knife"|"point"|"reach"|"hand_object"|"wave"|"wave_both"|"climb"|"gasp_recoil"|"look_down"|"look_up"|"turn_head"|"step_back"|"sit"|"sit_tense"|"knock_door", "heldPropR": "phone"|"cash_bill"|"key"|"letter"|"knife"|"flashlight"|"coffee"|"folder"|"bag", "expression": "neutral"|"curious"|"suspicious"|"worried"|"shocked"|"terrified"|"angry"|"smug"|"eerie_smile"|"relieved"|"determined", "speaking": true|false, "emote": "alert"|"question"|"sweat"|"stress" }`.
- `screenText`: `{ "type": "phone_chat"|"incoming_call"|"sticky_note"|"letter"|"newspaper"|"countdown"|"door_sign", "title": "...", "subtitle": "...", "body": "...", "value": "..." }`.
- `sfx`: `[{ "id": "whoosh"|"footsteps"|"knock"|"door_creak"|"heartbeat"|"riser"|"sting"|"subdrop"|"sudden_impact"|"phone_buzz"|"ding"|"alarm", "offset": 0.2 }]`.
- `vfx`: `["rain"|"dust"|"vignette"|"blood_tint"|"light_beam"|"flicker"|"speedlines"]`.
- Inside `custom.js`, each exported function receives `{ ctx, W, H, INK, clamp, lerp, ease, poly, fillRR, ell, line, fillAll, drawCharacter, drawSet, drawProp, lt, d, t, pal, cast }`.
  - CRITICAL LIGHTING RULE: If the narration says sunny, bright, morning, daytime, afternoon, or warm indoor, you MUST set `"timeOfDay": "day"` (or `"indoor"`) and `"palette": "daylight"` AND draw bright daylight colors (`#4AA4E2` blue sky, `#FFF4C4` sunbeams, `#D8CEBE` warm walls) inside any `customShot` / `customBg`! NEVER draw dark night backgrounds when the script says daytime/sunny!
  - CRITICAL COMPLETENESS RULE: Every single `customShot` or `customBg` name used in `shots` MUST be exported as a real, rich drawing function in `custom.js` (NEVER leave an empty or missing function!).
  - Include at least 6 bespoke `customShot` / `customBg` functions that literally draw the key objects/reveals mentioned in the narration (e.g., close-up of key/note/photo/phone/reflection/doorway/vehicle/object). NEVER use an empty `"void"` shot without a prominent character or custom prop!

Return EXACTLY TWO fenced code blocks (do NOT put JS inside JSON!):

```json
{
  "shots": [
    {
      "id": "S01",
      "lineIndex": 0,
      "shotType": "wide",
      "set": "street",
      "timeOfDay": "day",
      "palette": "daylight",
      "camera": { "move": "push", "from": 1.0, "to": 1.08 },
      "characters": [],
      "sfx": [],
      "vfx": [],
      "transitionOut": "cut"
    }
  ]
}
```

```js
export default {
  // customShot and customBg functions here
};
```"""


def produce_episode(upload: bool = True, notify_telegram: bool = True) -> dict[str, Any]:
    dotenv = load_dotenv()
    api_key = os.environ.get("AGNES_API_KEY") or dotenv.get("AGNES_API_KEY", "")
    base_url = (os.environ.get("AGNES_BASE_URL") or dotenv.get("AGNES_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")

    if not api_key:
        msg = "AGNES_API_KEY is missing in .env / environment."
        if notify_telegram:
            send_telegram_failure("agnes-autopilot", "story_generation", msg)
        raise RuntimeError(msg)

    # 1. Generate gripping story via Agnes AI
    used_titles = existing_episode_titles()
    story_user_prompt = (
        "Write a brand-new, unforgettable 45-55 second 2D animated Short script.\n"
        f"DO NOT repeat any of these existing stories or concepts: {json.dumps(used_titles)}.\n"
        "Make sure the hook hits in 0-3s, the plot is 100% clear on first watch, "
        "the setting feels fresh and vivid (not generic dark rooftop/blackout), "
        "and the ending twist makes viewers immediately rewatch!"
    )
    print("1/5 Asking Agnes AI for a gripping 45-60s story...", flush=True)
    try:
        story_raw, used_model = agnes_chat(story_user_prompt, STORY_SYSTEM_PROMPT, api_key, base_url)
        story = extract_json_block(story_raw)
        lines = story.get("lines") or []
        wc = sum(len(re.findall(r"[A-Za-z0-9']+", str(ln.get("text", "")))) for ln in lines)
        if wc < 142:
            print(f"  Draft had {wc} words (too short for 45-60s); asking Agnes to expand to 150-165 words...", flush=True)
            exp_prompt = (
                f"Expand this story cleanly to 150-165 total words across 15-17 punchy lines (so it speaks in 47-55 seconds) "
                f"by adding 2-3 vivid escalating visual clues—keeping the exact same killer hook and crazy twist ending.\n"
                f"Current JSON:\n{json.dumps(story, indent=2)}"
            )
            story_raw, used_model = agnes_chat(exp_prompt, STORY_SYSTEM_PROMPT, api_key, base_url)
            story = extract_json_block(story_raw)
            lines = story.get("lines") or []
        if len(lines) < 10:
            raise ValueError(f"Story too short ({len(lines)} lines); expected 14-17 lines for 45-60s.")
    except Exception as exc:
        if notify_telegram:
            send_telegram_failure("agnes-autopilot", "agnes_story_generation", f"Agnes failed to generate a gripping story: {exc}")
        raise

    slug = re.sub(r"[^a-z0-9-]+", "-", str(story.get("slug") or story.get("title") or "agnes-ep").lower()).strip("-")[:40]
    ep_dir = EPISODES_DIR / slug
    if ep_dir.exists():
        ep_dir = EPISODES_DIR / f"{slug}-v2"
    ep_dir.mkdir(parents=True, exist_ok=True)
    print(f"Story authored by {used_model}: '{story['title']}' ({len(lines)} lines) -> {ep_dir.name}", flush=True)

    script_obj = {
        "title": story["title"],
        "voice": "am_adam",
        "speed": 1.06,
        "lead": 0.22,
        "gap": 0.22,
        "outro": 0.80,
        "storyMeta": {
            "genre": story.get("genre", "thriller"),
            "hook": story.get("hook") or lines[0]["text"],
            "authoredBy": used_model,
        },
        "lines": [{"text": ln["text"], "caps": ln.get("caps", "")} for ln in lines],
    }
    (ep_dir / "script.json").write_text(json.dumps(script_obj, indent=2) + "\n", encoding="utf-8")

    # 2. Generate Kokoro TTS voiceover + lock strictly to 45-60s
    print("2/5 Generating Kokoro voiceover & locking 45-60s duration...", flush=True)
    try:
        for attempt in range(4):
            run_cmd([sys.executable, str(VOICE_SCRIPT), str(ep_dir)])
            run_cmd([sys.executable, str(WORDS_SCRIPT), str(ep_dir)])
            lines_meta = json.loads((ep_dir / "data" / "lines.json").read_text(encoding="utf-8"))
            dur = float(lines_meta.get("duration", 0.0))
            print(f"  Voiceover attempt {attempt+1}: {dur:.2f}s (speed={script_obj['speed']})", flush=True)
            if 45.0 <= dur <= 59.5:
                break
            target = 51.0
            new_speed = round(max(0.88, min(1.25, script_obj["speed"] * (dur / target))), 3)
            if abs(new_speed - script_obj["speed"]) < 0.005:
                break
            script_obj["speed"] = new_speed
            (ep_dir / "script.json").write_text(json.dumps(script_obj, indent=2) + "\n", encoding="utf-8")
    except Exception as exc:
        if notify_telegram:
            send_telegram_failure(ep_dir.name, "voiceover", str(exc))
        raise

    lines_meta = json.loads((ep_dir / "data" / "lines.json").read_text(encoding="utf-8"))
    dur = float(lines_meta["duration"])
    line_times = lines_meta["lines"]

    # 3a. Generate shotlist.json via Agnes AI
    print("3/5 Asking Agnes AI to design shotlist + bespoke custom.js matching every line...", flush=True)
    vis_prompt = (
        f"Title: {story['title']} (genre: {story.get('genre', 'thriller')})\n"
        "Lines to animate (create ONE shot per lineIndex 0..N-1 so every line is literally shown!):\n"
        + json.dumps([{"lineIndex": i, "text": ln["text"], "visualNote": ln.get("visualNote", "")} for i, ln in enumerate(lines)], indent=2)
    )
    try:
        vis_raw, vis_model = agnes_chat(vis_prompt, VISUALS_SYSTEM_PROMPT, api_key, base_url)
        vis_obj = extract_json_block(vis_raw)
        raw_shots = vis_obj.get("shots") or []
        custom_js = extract_js_block(vis_raw)
        if not raw_shots:
            raise ValueError("Agnes returned empty shots array.")

        # 3b. Always generate bespoke custom.js in small batches (3-4 scenes per call) so ZERO scenes are skipped!
        needed_customs = sorted({
            sh[ck]
            for sh in raw_shots
            for ck in ("customShot", "customBg", "customMid", "customFg")
            if sh.get(ck)
        })
        if needed_customs:
            custom_js = _generate_custom_js_batched(
                story=story,
                lines=lines,
                raw_shots=raw_shots,
                needed_customs=needed_customs,
                api_key=api_key,
                base_url=base_url,
                batch_size=4,
            )
            exported_after = _find_exported_customs(custom_js)
            still_missing = [n for n in needed_customs if n not in exported_after]
            if still_missing:
                raise RuntimeError(
                    f"Zero-waste QA gate blocked episode: Agnes failed to draw {len(still_missing)} custom scene(s): {', '.join(still_missing)}"
                )
    except Exception as exc:
        if notify_telegram:
            send_telegram_failure(ep_dir.name, "agnes_visual_design", f"Agnes failed to generate visuals: {exc}")
        raise

    # Lock every shot's exact start/end times to measured Kokoro voiceover lines + enforce visual QA guards!
    exported_customs = _find_exported_customs(custom_js)
    day_rx = re.compile(r"\b(sunny|sunlight|morning|daylight|bright day|afternoon|noon|sunbeam)\b", re.I)
    sunset_rx = re.compile(r"\b(sunset|dusk|golden hour|evening sky)\b", re.I)

    final_shots: list[dict[str, Any]] = []
    n_lines = len(line_times)
    for idx, sh in enumerate(raw_shots):
        li = int(sh.get("lineIndex", min(idx, n_lines - 1)))
        li = max(0, min(n_lines - 1, li))
        st_t = 0.0 if idx == 0 else round(float(final_shots[-1]["end"]), 3)
        en_t = round(dur, 3) if idx == len(raw_shots) - 1 else round(float(line_times[li].get("e", line_times[li].get("end", dur))) + 0.10, 3)
        if en_t <= st_t + 0.2:
            en_t = round(min(dur, st_t + 1.5), 3)
        sh_clean = dict(sh)
        sh_clean["id"] = f"S{idx+1:02d}"
        sh_clean["start"] = st_t
        sh_clean["end"] = en_t

        # Normalize SFX items so every cue has a valid 'id'
        if isinstance(sh_clean.get("sfx"), list):
            norm_sfx = []
            for s in sh_clean["sfx"]:
                if isinstance(s, str):
                    norm_sfx.append({"id": s, "offset": 0.1})
                elif isinstance(s, dict):
                    sid = s.get("id") or s.get("type") or s.get("name")
                    if sid:
                        norm_sfx.append({**s, "id": sid})
            sh_clean["sfx"] = norm_sfx

        # Enforce daytime/sunset lighting if narration explicitly says sunny/morning/sunset!
        line_text = str(lines[li].get("text", ""))
        if day_rx.search(line_text):
            sh_clean["timeOfDay"] = "day"
            sh_clean["palette"] = "daylight"
        elif sunset_rx.search(line_text):
            sh_clean["timeOfDay"] = "sunset"
            sh_clean["palette"] = "heist"

        # Prevent screenText UI overlays from covering a character's face!
        if sh_clean.get("screenText") and sh_clean.get("characters"):
            sh_clean["characters"] = []

        # Never allow an empty built-in room shot with zero characters, props, screenText, or customShot!
        has_custom = any(sh_clean.get(ck) in exported_customs for ck in ("customShot", "customMid", "customFg"))
        if not has_custom and not sh_clean.get("characters") and not sh_clean.get("props") and not sh_clean.get("screenText"):
            sh_clean["characters"] = [{"id": "arin", "x": 540, "y": 1440, "scale": 1.32, "facing": "right", "action": "idle", "expression": "curious"}]

        final_shots.append(sh_clean)

    (ep_dir / "custom.js").write_text(custom_js, encoding="utf-8")
    (ep_dir / "shotlist.json").write_text(json.dumps({"shots": final_shots}, indent=2) + "\n", encoding="utf-8")

    # 4. Validate in headless Chrome (capture.mjs check) with 1 auto-fix pass if custom.js has any JS error
    print("4/5 Validating dynamic Canvas scenes in headless Chrome...", flush=True)
    try:
        run_cmd(["node", str(CAPTURE_SCRIPT), str(ep_dir), "check"])
    except Exception as first_err:
        print(f"  JS check failed, asking Agnes for 1 auto-fix pass: {first_err}", flush=True)
        try:
            fix_prompt = (
                f"Your custom.js threw this runtime error in headless Chrome:\n{first_err}\n\n"
                f"Current custom.js:\n```js\n{custom_js}\n```\n"
                "Return ONLY a fixed ```js ... ``` ES module block (`export default { ... };`)."
            )
            fix_raw, _ = agnes_chat(fix_prompt, "Fix the JavaScript error cleanly. Return ONLY a ```js ... ``` block.", api_key, base_url)
            fixed_js = extract_js_block(fix_raw)
            (ep_dir / "custom.js").write_text(fixed_js, encoding="utf-8")
            run_cmd(["node", str(CAPTURE_SCRIPT), str(ep_dir), "check"])
        except Exception as second_err:
            if notify_telegram:
                send_telegram_failure(ep_dir.name, "visual_check", str(second_err))
            raise

    # 5. Cues + Audio Mix + Keyframes + Final 1080x1920 @ 30fps MP4
    print("5/5 Mixing -14 LUFS audio and rendering 1080x1920 @ 30fps MP4...", flush=True)
    try:
        run_cmd(["node", str(CAPTURE_SCRIPT), str(ep_dir), "cues"])
        run_cmd([sys.executable, str(MIX_SCRIPT), str(ep_dir)])
        run_cmd(["node", str(CAPTURE_SCRIPT), str(ep_dir), "keyframes", "review/keyframes.jpg", "5"])
        out_mp4 = ep_dir / "renders" / f"{ep_dir.name}.mp4"
        run_cmd(["node", str(CAPTURE_SCRIPT), str(ep_dir), "video", str(out_mp4)])
    except Exception as exc:
        if notify_telegram:
            send_telegram_failure(ep_dir.name, "render_and_mix", str(exc))
        raise

    yt_url = None
    publish_label = "Local Review (--no-upload)"
    if upload:
        try:
            up_out = run_cmd([sys.executable, str(UPLOAD_SCRIPT), str(ep_dir)])
            m = re.search(r"https://youtu\.be/\S+|https://www\.youtube\.com/\S+", up_out)
            yt_url = m.group(0) if m else None
            publish_label = "Scheduled on YouTube"
        except Exception as exc:
            if notify_telegram:
                send_telegram_failure(ep_dir.name, "youtube_upload", str(exc))
            raise

    if notify_telegram:
        send_telegram_success(
            title=story["title"],
            duration=dur,
            publish_at=publish_label,
            image=ep_dir / "review" / "keyframes.jpg",
            url=yt_url,
        )

    return {
        "status": "ok",
        "episode": ep_dir.name,
        "title": story["title"],
        "authoredBy": used_model,
        "duration": round(dur, 2),
        "shotCount": len(final_shots),
        "mp4": str(out_mp4),
        "keyframes": str(ep_dir / "review" / "keyframes.jpg"),
        "youtubeUrl": yt_url,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Agnes AI Cloud Autopilot for 45-60s 2D Animated Shorts")
    ap.add_argument("--no-upload", action="store_true", help="Render & verify locally without uploading to YouTube")
    ap.add_argument("--no-telegram", action="store_true", help="Skip Telegram notifications")
    args = ap.parse_args()
    res = produce_episode(upload=not args.no_upload, notify_telegram=not args.no_telegram)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
