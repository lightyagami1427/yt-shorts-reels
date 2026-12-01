"""Noir Motion Pro Editorial Soundtrack: narration + crisp cinematic documentary SFX + pulsing dark synth score.
  python tools/mix.py [project=.] -> data/mix.wav (48 kHz stereo)
Cue types: subdrop riser whoosh shutter slam stamp marker tick cash ping chime
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

P = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SR = 48000
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
rng = np.random.default_rng(42)
cj = json.loads((P / 'data/cues.json').read_text(encoding='utf-8'))
script = json.loads((P / 'script.json').read_text(encoding='utf-8'))
DUR = float(cj['duration'])
N = int(DUR * SR) + SR // 5


def lp(x, f, o=2):
    b, a = signal.butter(o, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x)


def hp(x, f, o=2):
    b, a = signal.butter(o, max(20, f) / (SR / 2), 'high')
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


def sweep(f0, f1, d):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / max(d, 1e-4))
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


# ---------- Modern Documentary / Editorial SFX ----------
def subdrop(d=0.85, **_):
    t = tt(d)
    f = 44 + 78 * np.exp(-t * 9.5)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.003, 4.2)
    punch = lp(noise(0.08), 420) * env(int(0.08 * SR), 0.001, 12) * 0.45
    x = body.copy()
    x[:len(punch)] += punch
    return np.tanh(x * 1.45)


def riser(d=1.1, **_):
    n = noise(d)
    t = tt(d)
    k = (t / max(d, 1e-4)) ** 2.2
    lo, hi = bp(n, 220, 900), bp(n, 1400, 6200)
    air = (lo * (1 - k) + hi * k) * k
    tone = sweep(90, 520, d) * k * 0.32
    x = air + tone
    return x / (np.abs(x).max() + 1e-9)


def whoosh(d=0.30, **_):
    n = noise(d)
    k = np.sin(np.pi * np.linspace(0, 1, len(n)))
    x = (bp(n, 300, 1200) * (1 - k) + bp(n, 1200, 4800) * k) * (k ** 1.4)
    return x / (np.abs(x).max() + 1e-9)


def shutter(**_):
    a = bp(noise(0.035), 1400, 6500) * env(int(0.035 * SR), 0.001, 14)
    b = bp(noise(0.055), 800, 3800) * env(int(0.055 * SR), 0.001, 10) * 0.7
    gap = np.zeros(int(0.025 * SR))
    return np.concatenate([a, gap, b])


def slam(**_):
    d = 0.48
    t = tt(d)
    sub = np.sin(2 * np.pi * (52 + 85 * np.exp(-t * 22)) * t) * env(len(t), 0.002, 5.5)
    crack = bp(noise(d), 400, 3200) * env(len(t), 0.001, 14) * 0.65
    return np.tanh((sub + crack) * 1.6)


def stamp(**_):
    d = 0.28
    t = tt(d)
    thump = np.sin(2 * np.pi * (68 + 90 * np.exp(-t * 32)) * t) * env(len(t), 0.001, 9)
    slap = bp(noise(d), 900, 5200) * env(len(t), 0.001, 18) * 0.75
    return np.tanh((thump + slap) * 1.5)


def marker(d=0.55, **_):
    n = bp(noise(d), 900, 3600)
    k = np.sin(np.pi * np.linspace(0, 1, len(n))) ** 0.7
    return n * k


def tick(**_):
    d = 0.045
    t = tt(d)
    x = (np.sin(2 * np.pi * 1650 * t) + 0.5 * np.sin(2 * np.pi * 3300 * t)) * env(len(t), 0.0005, 16)
    return x + bp(noise(d), 2400, 6800) * env(len(t), 0.0005, 22) * 0.35


def cash(**_):
    d = 0.55
    t = tt(d)
    c1 = (np.sin(2 * np.pi * 2093 * t) + 0.45 * np.sin(2 * np.pi * 4186 * t)) * env(len(t), 0.001, 7)
    c2 = np.zeros_like(c1)
    sh = int(0.065 * SR)
    t2 = tt(d - 0.065)
    c2[sh:sh + len(t2)] = (np.sin(2 * np.pi * 2637 * t2) + 0.4 * np.sin(2 * np.pi * 5274 * t2)) * env(len(t2), 0.001, 6.5)
    return c1 * 0.6 + c2 * 0.85


def ping(**_):
    d = 0.9
    t = tt(d)
    return (np.sin(2 * np.pi * 1174.66 * t) + 0.28 * np.sin(2 * np.pi * 2349.32 * t)) * env(len(t), 0.002, 5.5)


def chime(**_):
    d = 0.95
    t = tt(d)
    x = sum(np.sin(2 * np.pi * f * t) * g for f, g in [(880, 0.5), (1318.5, 0.35), (1760, 0.25)])
    return x * env(len(t), 0.002, 4.8)


FX = dict(
    subdrop=subdrop, riser=riser, whoosh=whoosh, shutter=shutter, slam=slam,
    stamp=stamp, marker=marker, tick=tick, cash=cash, ping=ping, chime=chime,
)
LEVEL = dict(
    subdrop=-7, riser=-13, whoosh=-14, shutter=-12, slam=-9,
    stamp=-9, marker=-15, tick=-14, cash=-12, ping=-13, chime=-13,
)


# ---------- Dark Editorial Documentary Score (112 BPM Cinematic Noir Groove) ----------
def music_noir():
    bpm = 112.0
    beat = 60.0 / bpm
    step = beat / 2.0  # eighth-note pulse
    x = np.zeros(N)

    # D minor -> Bb major -> G minor -> A7 (classic dramatic documentary progression)
    chords = [
        [146.83, 220.00, 293.66, 349.23, 440.00],  # Dm
        [116.54, 174.61, 233.08, 293.66, 349.23],  # Bb
        [196.00, 233.08, 293.66, 392.00, 466.16],  # Gm
        [110.00, 164.81, 220.00, 277.18, 329.63],  # A
    ]
    bar = beat * 4.0
    nb = int(np.ceil(DUR / bar)) + 1
    for b in range(nb):
        ch = chords[b % 4]
        st = int(b * bar * SR)
        n = min(int(bar * SR), N - st)
        if n <= 0:
            break
        bt = np.arange(n) / SR
        e = np.minimum(1, bt / 0.18) * np.minimum(1, (n / SR - bt) / 0.22)
        # Warm mid-range cinematic pad (audible on phone & laptop speakers!)
        pad = sum(
            (np.sin(2 * np.pi * f * bt) + 0.35 * np.sin(2 * np.pi * f * 2 * bt)) * (0.24 / (1 + i * 0.25))
            for i, f in enumerate(ch[:4])
        ) * e
        x[st:st + n] += pad * 0.55

    # Tight eighth-note arpeggio & muted bass pulse + subtle percussion ticks
    nsteps = int(DUR / step)
    arp_pat = [0, 2, 3, 4, 2, 3, 4, 2]
    for k in range(nsteps):
        ch = chords[(k // 8) % 4]
        st = int(k * step * SR)
        # Warm bass pluck on every eighth note
        bn = min(int(0.24 * SR), N - st)
        if bn > 0:
            bt = np.arange(bn) / SR
            f0 = ch[0]
            accent = 1.0 if k % 4 == 0 else 0.62
            bass = (np.sin(2 * np.pi * f0 * bt) + 0.55 * np.sin(2 * np.pi * f0 * 2 * bt) + 0.2 * np.sin(2 * np.pi * f0 * 3 * bt)) * env(bn, 0.004, 8.0)
            x[st:st + bn] += bass * 0.42 * accent
        # Crisp cinematic piano/bell arpeggio in mid-highs (290-900 Hz)
        pn = min(int(0.42 * SR), N - st)
        if pn > 0:
            pt = np.arange(pn) / SR
            fp = ch[arp_pat[k % 8]] * (2.0 if k % 8 in (3, 6) else 1.0)
            pl = (np.sin(2 * np.pi * fp * pt) + 0.32 * np.sin(2 * np.pi * fp * 2 * pt)) * env(pn, 0.003, 6.5)
            x[st:st + pn] += pl * 0.26
        # Subtle crisp kick on beat 1 & 3, crisp closed hat on off-beats
        if k % 4 == 0:
            kn = min(int(0.14 * SR), N - st)
            if kn > 0:
                kt = np.arange(kn) / SR
                kick = np.sin(2 * np.pi * (55 + 90 * np.exp(-kt * 28)) * kt) * env(kn, 0.002, 10.0)
                x[st:st + kn] += kick * 0.45
        elif k % 2 == 1:
            hn = min(int(0.035 * SR), N - st)
            if hn > 0:
                hat = bp(noise(hn / SR), 4500, 9500) * env(hn, 0.001, 18.0)
                x[st:st + hn] += hat * 0.08

    x = lp(x, 6500)
    fade = np.ones(N)
    fi = min(N, int(0.35 * SR))
    fo = min(N, int(1.2 * SR))
    fade[:fi] *= np.linspace(0, 1, fi)
    fade[-fo:] *= np.linspace(1, 0, fo)
    # Normalize music stem by RMS so it stays consistently full and present
    rms = np.sqrt(np.mean(x ** 2) + 1e-12)
    return np.tanh((x / rms) * 0.22) * fade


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

mus = script.get('music', 'noir')
if mus and mus != 'none':
    if mus == 'noir':
        m = music_noir()
    else:
        a = load_audio(P / mus)[:N]
        m = np.zeros(N)
        m[:len(a)] = a.mean(1)
        m /= (np.sqrt(np.mean(m ** 2)) + 1e-9) * 4.5
    m = np.stack([m, m], 1) * db(-17 if voice is not None else -12)
    if voice is not None:
        lev = np.abs(voice.mean(1))
        lev = signal.lfilter([1 - 0.9994], [1, -0.9994], lev)
        lev /= lev.max() + 1e-9
        m *= (1 - 0.62 * np.clip(lev * 3.2, 0, 1))[:, None]
    mix += m

sfx = np.zeros((N, 2))
for c in cj['cues']:
    fn = FX.get(c['type'])
    if not fn:
        print('unknown cue type, skipped:', c['type'])
        continue
    x = fn(**({'d': c['dur']} if c.get('dur') else {}))
    x = x / (np.abs(x).max() + 1e-9) * db(LEVEL[c['type']] - 4) * c.get('gain', 1.0)
    i = int(c['t'] * SR)
    n = min(len(x), N - i)
    if n > 0 and i >= 0:
        pan = c.get('pan', 0.0)
        sfx[i:i + n, 0] += x[:n] * (1 - max(0, pan))
        sfx[i:i + n, 1] += x[:n] * (1 + min(0, pan))

mix += np.tanh(sfx * 1.4) / 1.4
mix = np.tanh(mix * 1.35) / 1.35
mix *= db(-1) / (np.abs(mix).max() + 1e-9)
wavfile.write(P / 'data/mix.wav', SR, (mix * 32767).astype(np.int16))
print(f"data/mix.wav: {DUR:.2f} s · voice: {'yes' if voice is not None else 'captions-only'} · music: {mus} · {len(cj['cues'])} cues")
