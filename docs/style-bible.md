# Style Bible — "Neon Noir Motion Comic"

This style bible defines the visual identity, lighting, character rendering, motion-comic effects, and typography across the frozen 2D engine.

---

## 1. Colour & Genre Neon Accents
Every episode uses a deep dark base (**deep navy `#060914`**, **charcoal `#0B0D14`**, or **purple-black `#0C0716`**) lit by **ONE signature genre neon accent**:

| Genre / Palette | Base BG | Coloured Shadow | Signature Neon Accent | Secondary Glow |
| --- | --- | --- | --- | --- |
| `thriller` | `#08070F` | `#1C1024` | **Hot Red** `#FF2A4B` | `#FF6B81` |
| `mystery` | `#060C14` | `#0E1F2E` | **Electric Teal** `#00E5CC` | `#72F5E8` |
| `scifi` | `#050A16` | `#0B1B36` | **Neon Cyan** `#00D9FF` | `#7AEBFF` |
| `horror` | `#060B09` | `#0E2118` | **Toxic Green** `#39FF74` | `#8DFFAF` |
| `heist` | `#0B0907` | `#22190D` | **Electric Yellow** `#FFD426` | `#FFF099` |
| `supernatural` | `#0C0614` | `#240F33` | **Neon Magenta** `#FF2BD6` | `#FF88E8` |
| `noir` | `#060914` | `#121B30` | **Neon Cyan** `#00D9FF` | `#66E8FF` |
| `irony` | `#0A0C14` | `#1B1E30` | **Electric Yellow** `#FFD426` | `#FFE985` |

- **Never use flat grey shadows.** All cel shadows are tinted toward indigo, violet, or deep teal.
- **Every shot has a key light source** (window, screen, sign, lamp, vault halo, lightning) casting coloured volumetric light + hard shadow shapes.
- **Every character gets a crisp neon rim light** in the episode's accent colour + glow/bloom on every light source, screen, and eye catchlight.

---

## 2. Characters & Acting
- **Line-weight variation:** `4.2 px` bold outer silhouette ink, `2.0–2.4 px` crisp interior lines.
- **2-tone cel shading** with coloured shadow planes + reflective specular highlights in hair and eyes.
- **Arin** stays 100% visually identical across every frame and episode (26yo, messy black hair with spring-bouncing tufts, pale skin, dark eyes, black hoodie with swaying drawstrings, grey trousers, white sneakers).
- **Living acting:** automatic natural blinks, subtle eye darts, breathing moving holds, head tilts, and spring secondary motion on hair/drawstrings. Never a completely static frame.

---

## 3. World & 3-Layer Parallax
- Every set renders **3 depth layers** (`far` @ `0.35x`, `mid` @ `1.0x`, `fg` wet-floor reflections & atmosphere @ `1.25x`).
- Atmospheric depth: wet-floor neon reflections, floating dust/rain/embers, glowing signs, volumetric light streaks, subtle 12 fps cinema grain.

---

## 4. Cinematography & Motion-Comic Energy
- **Faces on the upper third**; close-ups (`cu` / `ecu`) frame faces at `>= 25%` of frame height.
- **Halftone dot-screen overlay** on dramatic close-ups (`cu` / `ecu`).
- **3-frame Impact Frames** (high-contrast comic inversion / flash) on major twists & stings.
- **Speed lines** on fast action, **glitch chromatic splits** on reality breaks, **zoom punches + camera shake** on key words.

---

## 5. Kinetic Captions
- Bold white word-by-word captions (`Inter Black`), pop-bounce spring on the active word, **keywords glowing in the episode's neon accent colour**.
- Auto-positioned cleanly below face zones (`y = 1660–1715`) so captions never cover a character's face.
