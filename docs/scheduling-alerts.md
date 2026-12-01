# Daytime Scheduling, 2-Episode Buffer & Telegram Alerts (Part 6)

## 1. India Daytime Generation Schedule
The Antigravity automation sidecar (`~/.gemini/config/sidecars/daily-horror-shorts/sidecar.json`) runs during **India daytime**:
- **Schedule:** `CRON_TZ=Asia/Kolkata 0 10,14 * * *` (**10:00 AM IST** and **2:00 PM IST**).
- **Publish timing:** Videos are uploaded as `PRIVATE` with `status.publishAt` set to the next available **5:00 PM** or **8:00 PM US Eastern** slot — YouTube flips them public automatically even if your PC is asleep at night.

## 2. Two-Episode Buffer (`engine/tools/buffer.py`)
Always keeps **2 finished episodes** ready/scheduled ahead:
```powershell
python engine/tools/buffer.py status
```
Returns `readyCount`, `needed` (`max(0, 2 - readyCount)`), `bufferHealthy`, and the next available US Eastern slots.

## 3. Telegram Alerts (`engine/tools/telegram_notify.py`)
1. Message `@BotFather` on Telegram → `/newbot` → copy the bot token.
2. Message `@userinfobot` on Telegram to get your numeric chat ID, and send `/start` to your new bot.
3. Copy `.env.example` to `.env` (already in `.gitignore`) and fill in:
   ```dotenv
   TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
   TELEGRAM_CHAT_ID=987654321
   ```
- **On success:** sends your contact sheet image (`review/all.jpg`) with title, duration, publish time, and YouTube link.
- **On failure:** sends the exact failed **stage** and **reason**.

## 4. Auto-Retry & QA Gate (`engine/tools/run_pipeline.py`)
```powershell
python engine/tools/run_pipeline.py episodes/<slug> [--dry-run] [--slot 17|20]
```
- Runs all stages in order (`story_critic` → `validate_shotlist` → `audio_mix` → `visual_check` → `contact_sheet` → `render_video` → `qa_gate` → `youtube_upload`).
- **Auto-retries** any failed stage **once** automatically.
- **Never uploads** if `qa_gate` (or any prior stage) fails — aborts before `youtube_upload` and sends a Telegram failure alert.
