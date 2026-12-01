"""The Shadow That Got Arrested — 5-Stage Evolving Cinematic Suspense Score + Atmospheric SFX
- 0–5s: Low atmospheric drone + slow heartbeat pulse
- 5–10s: Tense minor strings + subtle rhythmic ticking
- 10–16s: Rising low-frequency tension pulse
- 16–23s: Drops completely SILENT when the light goes out -> returns with dissonant string swell
- 23–30s: Powerful cinematic build -> sharp horror STING on lunge -> dead silence!
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

P = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SR = 48000
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
rng = np.random.default_rng(77)
cj = json.loads((P / 'data/cues.json').read_text(encoding='utf-8'))
lines = json.loads((P / 'data/lines.json').read_text(encoding='utf-8'))['lines']
DUR = float(cj['duration'])
N = int(DUR * SR) + SR // 5


def lp(x, f, o=2):
    b, a = signal.butter(o, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x)


def bp(x, f0, f1, o=2):
    b, a = signal.butter(o, [max(20, f0) / (SR / 2), min(SR / 2 - 100, f1) / (SR / 2)], 'band')
    return signal.lfilter(b, a, x)


def db(x): return 10 ** (x / 20)
def tt(d): return np.arange(max(1, int(d * SR))) / SR
def noise(d): return rng.standard_normal(max(1, int(d * SR)))


def env(n, a=0.004, r=5.0):
    e = np.ones(n)
    na = max(1, min(n, int(a * SR)))
    e[:na] = np.linspace(0, 1, na)
    rest = n - na
    if rest > 0:
        e[na:] = np.exp(-np.linspace(0, r, rest))
    return e


# ---------- 5-Stage Evolving Cinematic Suspense Music ----------
def music_evolving_suspense(t_s2, t_s3, t_dark, t_light_back, t_s5, t_lunge):
    t = np.arange(N) / SR
    x = np.zeros(N)

    # 1. Base dark drone (0 -> t_lunge, drops out during blackout!)
    drone = (
        np.sin(2 * np.pi * 55.0 * t) * 0.45
        + np.sin(2 * np.pi * 82.41 * t) * 0.28
        + np.sin(2 * np.pi * 110.0 * t + np.sin(t * 0.5) * 0.3) * 0.20
    )
    x += lp(drone, 500) * 0.55

    # Stage 1 (0 -> t_s2): Slow heartbeat pulse
    pos = 0.35
    while pos < t_s2:
        for off, amp, freq in [(0.0, 0.55, 58), (0.20, 0.38, 50)]:
            st = int((pos + off) * SR)
            dn = min(int(0.18 * SR), N - st)
            if dn > 0:
                bt = np.arange(dn) / SR
                x[st:st + dn] += np.sin(2 * np.pi * freq * bt) * env(dn, 0.004, 8.5) * amp
        pos += 1.05

    # Stage 2 (t_s2 -> t_s3): Tense minor strings + subtle rhythmic ticking
    s2_mask = np.clip((t - t_s2) / 0.3, 0, 1) * np.clip((t_dark - t) / 0.15, 0, 1)
    strings = (
        np.sin(2 * np.pi * 220.0 * t) * 0.22
        + np.sin(2 * np.pi * 261.63 * t) * 0.20
        + np.sin(2 * np.pi * 329.63 * t) * 0.14
    ) * s2_mask
    x += strings * 0.55
    pos = t_s2
    while pos < t_s3:
        st = int(pos * SR)
        dn = min(int(0.03 * SR), N - st)
        if dn > 0:
            tick = bp(noise(dn / SR), 2200, 6200) * env(dn, 0.001, 18) * 0.28
            x[st:st + dn] += tick
        pos += 0.36

    # Stage 3 (t_s3 -> t_dark): Rising low-frequency tension pulse
    pos = t_s3
    while pos < t_dark:
        k = (pos - t_s3) / max(0.5, t_dark - t_s3)
        st = int(pos * SR)
        dn = min(int(0.24 * SR), N - st)
        if dn > 0:
            bt = np.arange(dn) / SR
            f0 = 73.42 * (1 + 0.12 * k)
            x[st:st + dn] += (np.sin(2 * np.pi * f0 * bt) + 0.45 * np.sin(2 * np.pi * f0 * 2 * bt)) * env(dn, 0.004, 7.5) * (0.32 + 0.32 * k)
        pos += 0.28

    # Stage 4 & 5 (t_light_back -> t_lunge): Dissonant string swell building to powerful impact!
    s45_mask = np.clip((t - t_light_back) / 0.25, 0, 1) * (t < t_lunge)
    build = np.clip((t - t_light_back) / max(1.0, t_lunge - t_light_back), 0, 1) ** 1.3
    dissonance = (
        np.sin(2 * np.pi * 293.66 * t) * 0.24
        + np.sin(2 * np.pi * 311.13 * t) * 0.24  # eerie minor-second semitone clash!
        + np.sin(2 * np.pi * 466.16 * t) * 0.20
        + np.sin(2 * np.pi * 622.25 * t) * 0.16 * build
    ) * s45_mask * (0.45 + 0.65 * build)
    x += dissonance

    # Accelerating cinematic bass hits in Stage 5
    pos = t_s5
    while pos < t_lunge - 0.1:
        st = int(pos * SR)
        dn = min(int(0.26 * SR), N - st)
        if dn > 0:
            bt = np.arange(dn) / SR
            x[st:st + dn] += np.sin(2 * np.pi * (62 + 50 * np.exp(-bt * 18)) * bt) * env(dn, 0.002, 7.0) * 0.62
        pos += 0.34

    # DROP MUSIC COMPLETELY SILENT DURING BLACKOUT (t_dark -> t_light_back)!
    i_d0 = max(0, min(N, int(t_dark * SR)))
    i_d1 = max(i_d0, min(N, int(t_light_back * SR)))
    fo = min(i_d0, int(0.05 * SR))
    if fo > 0:
        x[i_d0 - fo:i_d0] *= np.linspace(1, 0, fo)
    x[i_d0:i_d1] = 0.0

    # Cut dead-silent right after final lunge sting!
    i_end = min(N, int((t_lunge + 0.55) * SR))
    x[i_end:] = 0.0

    fi = min(N, int(0.35 * SR))
    x[:fi] *= np.linspace(0, 1, fi)
    x = lp(x, 5400)
    rms = np.sqrt(np.mean(x[:max(1, i_end)] ** 2) + 1e-12)
    return np.tanh((x / rms) * 0.24)


# ---------- Atmospheric Thriller SFX ----------
def buzz(d=4.0, **_):
    t = tt(d)
    return (np.sin(2 * np.pi * 60 * t) * 0.4 + np.sin(2 * np.pi * 120 * t) * 0.3 + lp(noise(d), 320) * 0.35)


def handcuffs(**_):
    d = 0.32
    t = tt(d)
    c1 = (np.sin(2 * np.pi * 3400 * t) + 0.6 * np.sin(2 * np.pi * 5120 * t)) * env(len(t), 0.001, 14)
    c2 = np.zeros_like(c1)
    sh = int(0.09 * SR)
    t2 = tt(d - 0.09)
    c2[sh:sh + len(t2)] = (np.sin(2 * np.pi * 3850 * t2) + 0.5 * np.sin(2 * np.pi * 5600 * t2)) * env(len(t2), 0.001, 16)
    return c1 * 0.6 + c2 * 0.7


def static(d=3.0, **_):
    return bp(noise(d), 900, 4800) * 0.4


def switch_click(**_):
    d = 0.07
    t = tt(d)
    return bp(noise(d), 1400, 6200) * env(len(t), 0.0005, 18) + np.sin(2 * np.pi * 420 * t) * env(len(t), 0.0005, 22) * 0.5


def shadow_whoosh(d=1.4, **_):
    n = bp(noise(d), 140, 880)
    k = np.sin(np.pi * np.linspace(0, 1, len(n))) ** 1.3
    return n * k


def knife_shing(**_):
    d = 0.42
    t = tt(d)
    metal = (np.sin(2 * np.pi * 3100 * t) + 0.7 * np.sin(2 * np.pi * 4750 * t) + 0.5 * np.sin(2 * np.pi * 6300 * t)) * env(len(t), 0.004, 7.5)
    scrape = bp(noise(d), 2400, 7800) * env(len(t), 0.005, 10) * 0.45
    return metal + scrape


def sting(**_):
    d = 0.65
    t = tt(d)
    hit = np.sin(2 * np.pi * (48 + 90 * np.exp(-t * 18)) * t) * env(len(t), 0.001, 4.2)
    screech = (np.sin(2 * np.pi * 880 * t) + np.sin(2 * np.pi * 932.3 * t) + np.sin(2 * np.pi * 1244.5 * t)) * env(len(t), 0.002, 5.5) * 0.55
    return np.tanh((hit + screech) * 1.6)


FX = dict(
    buzz=buzz, handcuffs=handcuffs, static=static, switch_click=switch_click,
    shadow_whoosh=shadow_whoosh, knife_shing=knife_shing, sting=sting,
)
LEVEL = dict(
    buzz=-28, handcuffs=-18, static=-26, switch_click=-14,
    shadow_whoosh=-18, knife_shing=-12, sting=-7,
)


def load_audio(f):
    out = subprocess.run(
        [FFMPEG, '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(out, dtype=np.float32).reshape(-1, 2).astype(np.float64)


mix = np.zeros((N, 2))
vf = P / 'data/narration.wav'
voice = None
if vf.exists():
    v = load_audio(vf)[:N]
    voice = np.zeros((N, 2))
    voice[:len(v)] = v
    rms = np.sqrt(np.mean(voice ** 2) + 1e-12)
    voice *= db(-14) / rms
    mix += voice

# Extract exact scene timing anchors for the 5-stage evolving score
t_s2 = lines[1]['start']
t_s3 = lines[3]['start']
t_dark = lines[5]['start'] + 0.05
t_light_back = lines[6]['start'] - 0.10
t_s5 = lines[7]['start']
t_lunge = lines[9]['end'] + 0.12

m = music_evolving_suspense(t_s2, t_s3, t_dark, t_light_back, t_s5, t_lunge)
m = np.stack([m, m], 1) * db(-17.5)
if voice is not None:
    lev = np.abs(voice.mean(1))
    lev = signal.lfilter([1 - 0.9994], [1, -0.9994], lev)
    lev /= lev.max() + 1e-9
    m *= (1 - 0.52 * np.clip(lev * 3.0, 0, 1))[:, None]
mix += m

sfx = np.zeros((N, 2))
for c in cj['cues']:
    fn = FX.get(c['type'])
    if not fn:
        continue
    x = fn(**({'d': c['dur']} if c.get('dur') else {}))
    x = x / (np.abs(x).max() + 1e-9) * db(LEVEL[c['type']]) * c.get('gain', 1.0)
    i = int(c['t'] * SR)
    n = min(len(x), N - i)
    if n > 0 and i >= 0:
        sfx[i:i + n, 0] += x[:n]
        sfx[i:i + n, 1] += x[:n]

mix += np.tanh(sfx * 1.25) / 1.25
mix = np.tanh(mix * 1.2) / 1.2
mix *= db(-1) / (np.abs(mix).max() + 1e-9)
wavfile.write(P / 'data/mix.wav', SR, (mix * 32767).astype(np.int16))
print(f"data/mix.wav: {DUR:.2f} s · voice: YES · music: 5-stage evolving_suspense · {len(cj['cues'])} cues")
