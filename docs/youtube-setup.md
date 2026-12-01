# YouTube Data API v3 Direct Upload Setup (One-Time, Free)

This guide sets up official **OAuth 2.0** credentials so `engine/tools/youtube_upload.py` can upload Shorts directly from your local machine as `PRIVATE` with a scheduled `status.publishAt` (5:00 PM / 8:00 PM US Eastern) — **zero third-party hosts (`uguu.se`) and zero Zapier**.

## 1. Create Free Google Cloud OAuth Credentials
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project (e.g. `storyframers-uploader`).
2. Go to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** → fill in App Name (`StoryFramers Uploader`) and your email.
   - Under **Scopes**, add `https://www.googleapis.com/auth/youtube.upload`.
   - Under **Test users**, add the Google account that owns your YouTube channel (`storyframersio` / `@storyframerz`).
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Desktop app**.
   - Click **Create**, then **Download JSON**.

## 2. Save Credentials Outside the Repo
Save the downloaded JSON file as:
```text
C:\Users\<your-user>\.faceless-shorts\youtube\client_secret.json
```
> [!IMPORTANT]
> Never put `client_secret.json` or `token.json` inside `Faceless-Reels/`. The uploader explicitly refuses to read or write tokens inside the repository, and `.gitignore` blocks them as a second safety net.

## 3. Authorize Once
Run:
```powershell
python engine/tools/youtube_upload.py --auth
```
A browser tab will open. Sign in with your YouTube channel account and grant upload permission. Your refresh token is saved securely to `~/.faceless-shorts/youtube/token.json` and auto-refreshes on every future run.

## 4. Usage
- **Dry-run (validate metadata + next 5 PM / 8 PM ET slot without uploading):**
  ```powershell
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s --dry-run
  ```
- **Scheduled upload (next available 5 PM or 8 PM US Eastern slot):**
  ```powershell
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s
  ```
- **Target a specific slot (`17` = 5 PM ET, `20` = 8 PM ET):**
  ```powershell
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s --slot 20
  ```
