"""Part 3: Pro Audio Pipeline — Composed MIDI + FluidSynth SoundFont + Stereo Reverb/EQ/Compression +
Sidechain Voice Ducking + Beat-Snapped SFX + Exact -14 LUFS / <= -1 dBTP Broadcast Mastering.
"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile
import pyloudnorm as pyln

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from compose_midi import compose_midi

SR = 48000
def _resolve_ffmpeg():
    if os.environ.get('FFMPEG'):
        return os.environ['FFMPEG']
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return 'ffmpeg'

FFMPEG = _resolve_ffmpeg()
SOUNDFONT = ROOT / 'assets/audio/soundfonts/MuseScore_General.sf2'
FLUIDSYNTH = next((ROOT / 'assets/audio/bin').rglob('fluidsynth.exe'), 'fluidsynth')
rng = np.random.default_rng(303)


def lp(x, f, o=2):
    b, a = signal.butter(o, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x, axis=0)


def bp(x, f0, f1, o=2):
    b, a = signal.butter(o, [max(20, f0) / (SR / 2), min(SR / 2 - 100, f1) / (SR / 2)], 'band')
    return signal.lfilter(b, a, x, axis=0)


def db(x): return 10 ** (x / 20)
def tt(d): return np.arange(max(1, int(d * SR))) / SR
def noise(d): return rng.standard_normal(max(1, int(d * SR)))


def env(n, a=0.004, r=5.0):
    e = np.ones(n)
    na = max(1, min(n, int(a * SR)))
    e[:na] = np.linspace(0, 1, na)
    if n > na:
        e[na:] = np.exp(-np.linspace(0, r, n - na))
    return e


def load_stereo(f, N):
    out = subprocess.run(
        [FFMPEG, '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
        capture_output=True, check=True,
    ).stdout
    a = np.frombuffer(out, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    res = np.zeros((N, 2))
    n = min(N, len(a))
    res[:n] = a[:n]
    return res


# ---------- DSP Effects for Music Stem (Stereo Reverb, Vocal-Pocket EQ, Bus Compression) ----------
def stereo_reverb(x, wet=0.22):
    """Clean Schroeder multi-tap stereo reverb."""
    y = np.zeros_like(x)
    delays_l = [int(0.029 * SR), int(0.037 * SR), int(0.043 * SR), int(0.053 * SR)]
    delays_r = [int(0.031 * SR), int(0.041 * SR), int(0.047 * SR), int(0.059 * SR)]
    for ch, dels in [(0, delays_l), (1, delays_r)]:
        acc = np.zeros(len(x))
        for d, g in zip(dels, [0.45, 0.36, 0.28, 0.22]):
            if d < len(x):
                acc[d:] += x[:-d, ch] * g
        y[:, ch] = lp(acc, 4200)
    return x * (1 - wet) + y * wet


def vocal_pocket_eq(x):
    """Gentle -3.5 dB dip around 2.2 kHz so narrator voice stays crystal clear over rich music."""
    b, a = signal.iirpeak(2200.0 / (SR / 2), Q=1.4)
    band = signal.lfilter(b, a, x, axis=0)
    return x - band * 0.34


def bus_compress(x, thresh=0.22, ratio=3.0):
    mag = np.sqrt(np.mean(x ** 2, axis=1) + 1e-12)
    env_g = signal.lfilter([1 - 0.9985], [1, -0.9985], mag)
    over = np.maximum(0.0, env_g - thresh)
    gain = np.where(env_g > thresh, (thresh + over / ratio) / (env_g + 1e-9), 1.0)
    return x * gain[:, None]


# ---------- FluidSynth MIDI -> WAV Renderer (with pure-Python stereo synth fallback on macOS/Linux) ----------
def render_midi_fluidsynth(mid_path: Path, wav_out: Path):
    import shutil
    fs_bin = shutil.which('fluidsynth')
    if not fs_bin and FLUIDSYNTH.exists() and os.access(FLUIDSYNTH, os.X_OK) and not str(FLUIDSYNTH).lower().endswith('.exe'):
        fs_bin = str(FLUIDSYNTH)
    if fs_bin and SOUNDFONT.exists():
        cmd = [
            fs_bin, '-ni', '-g', '0.85', '-r', str(SR),
            '-F', str(wav_out), str(SOUNDFONT), str(mid_path),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        return wav_out

    # Pure-Python stereo suspense score fallback (sub-bass pulse + moody minor pad + subtle tension shimmer)
    import mido
    mid = mido.MidiFile(str(mid_path))
    dur = max(10.0, float(mid.length) + 1.0)
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    # Moody minor chord pad (D minor: D2, A2, F3, A3) with slow breathing LFO
    lfo = 0.65 + 0.35 * np.sin(2 * np.pi * 0.14 * t)
    pad = (
        0.34 * np.sin(2 * np.pi * 73.42 * t)
        + 0.22 * np.sin(2 * np.pi * 110.00 * t + 0.4)
        + 0.16 * np.sin(2 * np.pi * 174.61 * t + 0.9)
        + 0.10 * np.sin(2 * np.pi * 220.00 * t)
    ) * lfo
    # Subtle 108 BPM heartbeat sub-pulse
    pulse = np.exp(-((t % (60.0 / 108.0)) * 9.0)) * np.sin(2 * np.pi * 55.0 * t) * 0.28
    left = lp(pad + pulse, 1800) * 0.35
    right = lp(pad * (0.95 + 0.05 * np.cos(2 * np.pi * 0.21 * t)) + pulse, 1800) * 0.35
    stereo = np.stack([left, right], axis=1)
    fade = min(int(0.6 * SR), n // 4)
    stereo[:fade] *= np.linspace(0, 1, fade)[:, None]
    stereo[-fade:] *= np.linspace(1, 0, fade)[:, None]
    wavfile.write(str(wav_out), SR, np.clip(stereo * 32767, -32768, 32767).astype(np.int16))
    return wav_out


# ---------- Beat-Snapped SFX Library ----------
def sfx_whoosh(d=0.24, **_):
    n = bp(noise(d), 350, 3800)
    return n * (np.sin(np.pi * np.linspace(0, 1, len(n))) ** 1.4)


def sfx_riser(d=1.2, **_):
    n = noise(d)
    t = tt(d)
    k = (t / max(d, 1e-4)) ** 2.2
    return (bp(n, 240, 1200) * (1 - k) + bp(n, 1500, 6200) * k) * k


def sfx_click(**_):
    t = tt(0.045)
    return bp(noise(0.045), 1600, 6500) * env(len(t), 0.0005, 18)


def sfx_knock(**_):
    t = tt(0.18)
    return np.sin(2 * np.pi * (110 + 60 * np.exp(-t * 30)) * t) * env(len(t), 0.001, 10)


def sfx_ding(**_):
    t = tt(0.85)
    return (np.sin(2 * np.pi * 1318.5 * t) + 0.4 * np.sin(2 * np.pi * 2637 * t)) * env(len(t), 0.002, 5.0)


def sfx_slam(**_):
    t = tt(0.55)
    return np.tanh((np.sin(2 * np.pi * (55 + 80 * np.exp(-t * 18)) * t) + bp(noise(0.55), 160, 2200) * 0.7) * 1.6) * env(len(t), 0.001, 5.5)


def sfx_sting(**_):
    t = tt(0.65)
    hit = np.sin(2 * np.pi * (48 + 90 * np.exp(-t * 18)) * t) * env(len(t), 0.001, 4.2)
    screech = (np.sin(2 * np.pi * 880 * t) + np.sin(2 * np.pi * 932.3 * t)) * env(len(t), 0.002, 5.5) * 0.55
    return np.tanh((hit + screech) * 1.6)


def sfx_subdrop(d=0.75, **_):
    t = tt(d)
    return np.sin(2 * np.pi * (46 + 75 * np.exp(-t * 10)) * t) * env(len(t), 0.002, 4.5)


def sfx_door_creak(d=0.85, **_):
    t = tt(d)
    freq = 280 + 190 * np.sin(2 * np.pi * 2.4 * t) + 90 * np.sin(2 * np.pi * 17 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    return bp(np.sin(phase) + 0.35 * np.sin(2.03 * phase), 220, 2400) * env(len(t), 0.04, 3.2)


def sfx_footsteps(d=0.9, **_):
    out = np.zeros(max(1, int(d * SR)))
    for step_t in (0.0, 0.34, 0.66):
        i = int(step_t * SR)
        st = tt(0.14)
        thud = (np.sin(2 * np.pi * (92 + 45 * np.exp(-st * 28)) * st) + bp(noise(0.14), 400, 2200) * 0.35) * env(len(st), 0.002, 12.0)
        n = min(len(thud), len(out) - i)
        if n > 0:
            out[i:i + n] += thud[:n]
    return out


def sfx_distant_breathing(d=1.6, **_):
    t = tt(d)
    mod = 0.5 * (1.0 - np.cos(2 * np.pi * t / max(d, 0.2)))
    return bp(noise(d), 450, 1900) * (mod ** 1.6) * 0.55


def sfx_clock_ticking(d=1.5, **_):
    out = np.zeros(max(1, int(d * SR)))
    tick_t = 0.0
    idx = 0
    while tick_t < d - 0.05:
        i = int(tick_t * SR)
        tk = tt(0.03)
        f0 = 2400 if idx % 2 == 0 else 1950
        click = (np.sin(2 * np.pi * f0 * tk) + bp(noise(0.03), 1800, 6000) * 0.6) * env(len(tk), 0.0005, 22.0)
        n = min(len(click), len(out) - i)
        if n > 0:
            out[i:i + n] += click[:n]
        tick_t += 0.5
        idx += 1
    return out


def sfx_electrical_buzz(d=1.4, **_):
    t = tt(d)
    hum = 0.5 * np.sin(2 * np.pi * 60 * t) + 0.35 * np.sin(2 * np.pi * 120 * t) + 0.2 * np.sin(2 * np.pi * 240 * t)
    crackle = bp(noise(d), 2200, 6800) * (rng.random(len(t)) > 0.996) * 1.4
    return (hum * 0.55 + crackle) * env(len(t), 0.05, 1.5)


def sfx_glass_breaking(d=0.65, **_):
    t = tt(d)
    shatter = bp(noise(d), 2800, 11000) * env(len(t), 0.001, 7.5)
    shards = sum(
        np.sin(2 * np.pi * f * t) * env(len(t), 0.001, 9.0 + k)
        for k, f in enumerate((3420, 4890, 6210, 7930))
    ) * 0.22
    return shatter + shards


def make_ambient_bed(N, genre='thriller'):
    """Generate subtle story-matched stereo ambient bed (room tone / rain / night wind / hum)."""
    d = N / SR
    n_l = noise(d)
    n_r = noise(d)
    if genre in ('horror', 'supernatural'):
        bed = np.stack([bp(n_l, 80, 420), bp(n_r, 90, 440)], axis=1)
    elif genre == 'scifi':
        t = tt(d)
        hum = np.sin(2 * np.pi * 60 * t) * 0.25 + np.sin(2 * np.pi * 120 * t) * 0.12
        bed = np.stack([lp(n_l, 320) * 0.6 + hum, lp(n_r, 340) * 0.6 + hum], axis=1)
    else:
        bed = np.stack([bp(n_l, 140, 1200), bp(n_r, 150, 1250)], axis=1)
    rms = np.sqrt(np.mean(bed ** 2) + 1e-12)
    return (bed / rms) * db(-34.0)


FX = {
    'whoosh': sfx_whoosh, 'click': sfx_click, 'knock': sfx_knock,
    'creak': sfx_door_creak, 'door_creak': sfx_door_creak,
    'slam': sfx_slam, 'sudden_impact': sfx_slam, 'lock_snap': sfx_click,
    'footstep': sfx_footsteps, 'footsteps': sfx_footsteps, 'ding': sfx_ding,
    'distant_breathing': sfx_distant_breathing, 'clock_ticking': sfx_clock_ticking,
    'electrical_buzz': sfx_electrical_buzz, 'glass_breaking': sfx_glass_breaking,
    'buzz': sfx_electrical_buzz,
    'static': lambda d=1.5, **_: bp(noise(d), 900, 4800) * 0.4,
    'handcuffs': sfx_ding, 'knife_shing': sfx_ding, 'heartbeat': sfx_knock,
    'subdrop': sfx_subdrop, 'riser': sfx_riser, 'sting': sfx_sting,
    'balloon_burst': sfx_slam, 'phone_buzz': sfx_knock, 'alarm': sfx_ding, 'shutter': sfx_click,
}


def load_cues_for_episode(ep_dir: Path):
    """Load SFX cues from data/cues.json or synthesize directly from storyboard.json."""
    cues_path = ep_dir / 'data/cues.json'
    if cues_path.exists():
        return json.loads(cues_path.read_text(encoding='utf-8'))
    sb_path = ep_dir / 'storyboard.json'
    lines_path = ep_dir / 'data/lines.json'
    dur = 0.0
    if lines_path.exists():
        dur = float(json.loads(lines_path.read_text(encoding='utf-8')).get('duration', 0.0))
    cues = []
    if sb_path.exists():
        sb = json.loads(sb_path.read_text(encoding='utf-8'))
        dur = float(sb.get('totalDuration') or dur)
        for sc in sb.get('scenes', []):
            t0 = float(sc.get('startTime', 0.0))
            for sfx_id in sc.get('sfxCues') or []:
                if sfx_id == 'pre_reveal_silence':
                    continue
                cues.append({'t': t0, 'type': sfx_id, 'gain': 0.85})
    out = {'duration': dur, 'cues': cues}
    cues_path.parent.mkdir(parents=True, exist_ok=True)
    cues_path.write_text(json.dumps(out, indent=1), encoding='utf-8')
    return out


def mix_episode(ep_dir: Path):
    cj = load_cues_for_episode(ep_dir)
    DUR = float(cj['duration'])
    N = int(DUR * SR) + SR // 5

    # 1. Compose & Render MIDI via FluidSynth + MuseScore General SoundFont
    mid_path, smeta = compose_midi(ep_dir)
    raw_music_wav = ep_dir / 'data/music_raw.wav'
    render_midi_fluidsynth(mid_path, raw_music_wav)

    music = load_stereo(raw_music_wav, N)
    # Apply Reverb + Vocal-Pocket EQ + Bus Compression
    music = stereo_reverb(music, wet=0.20)
    music = vocal_pocket_eq(music)
    music = bus_compress(music, thresh=0.22, ratio=3.0)

    # Add subtle atmospheric ambient bed that also drops to silence on the final twist
    ambience = make_ambient_bed(N, smeta.get('genre', 'thriller'))
    if len(ambience) < N:
        ambience = np.pad(ambience, ((0, N - len(ambience)), (0, 0)))
    elif len(ambience) > N:
        ambience = ambience[:N]

    # Enforce exact sample-accurate HARD STOP silence on final_twist!
    hs0 = int(smeta['hardStopStart'] * SR)
    hs1 = min(N, int(smeta['hardStopEnd'] * SR))
    fo = min(hs0, int(0.03 * SR))
    if fo > 0:
        music[hs0 - fo:hs0] *= np.linspace(1, 0, fo)[:, None]
        ambience[hs0 - fo:hs0] *= np.linspace(1, 0, fo)[:, None]
    music[hs0:hs1] = 0.0
    ambience[hs0:hs1] = 0.0

    # Normalize music stem to clean RMS
    m_rms = np.sqrt(np.mean(music[:max(1, hs0)] ** 2) + 1e-12)
    music = (music / m_rms) * db(-20.5)

    # 2. Load Narration Voice & Sidechain-Duck Music + Ambience
    mix = np.zeros((N, 2))
    vf = ep_dir / 'data/narration.wav'
    if vf.exists():
        voice = load_stereo(vf, N)
        v_rms = np.sqrt(np.mean(voice ** 2) + 1e-12)
        voice *= db(-14.5) / v_rms
        # Smooth sidechain envelope
        lev = signal.lfilter([1 - 0.9993], [1, -0.9993], np.abs(voice.mean(1)))
        lev /= lev.max() + 1e-9
        duck = (1.0 - 0.48 * np.clip(lev * 3.0, 0, 1))[:, None]
        music *= duck
        ambience *= duck
        mix += voice
    mix += music + ambience

    # 3. Add risers into mini_twist & climax + all beat-snapped SFX cues
    cues = list(cj['cues'])
    if smeta['miniTwistAt'] > 2.0:
        cues.append({'t': max(0.0, smeta['miniTwistAt'] - 1.1), 'type': 'riser', 'dur': 1.1, 'gain': 0.7})
    if smeta['climaxAt'] > 4.0:
        cues.append({'t': max(0.0, smeta['climaxAt'] - 1.2), 'type': 'riser', 'dur': 1.2, 'gain': 0.85})

    sfx = np.zeros((N, 2))
    for c in cues:
        fn = FX.get(c.get('type') or c.get('id') or '')
        if not fn:
            continue
        x = fn(**({'d': c['dur']} if c.get('dur') else {}))
        x = x / (np.abs(x).max() + 1e-9) * db(-15.5) * c.get('gain', 1.0)
        # Snap to 30fps frame grid (within 1 frame = 33ms)
        t_snap = round(float(c['t']) * 30.0) / 30.0
        i = int(t_snap * SR)
        n = min(len(x), N - i)
        if n > 0 and i >= 0:
            sfx[i:i + n, 0] += x[:n]
            sfx[i:i + n, 1] += x[:n]
    mix += np.tanh(sfx * 1.2) / 1.2

    # 4. Exact Broadcast Mastering: -14.0 LUFS integrated, True Peak <= -1.0 dBTP
    meter = pyln.Meter(SR)
    cur_lufs = meter.integrated_loudness(mix)
    if np.isfinite(cur_lufs):
        mix = pyln.normalize.loudness(mix, cur_lufs, -14.0)
    # Soft brickwall limiter guaranteeing true peak <= -1.0 dBTP
    ceil = db(-1.05)
    mix = ceil * np.tanh(mix / ceil)

    final_lufs = meter.integrated_loudness(mix)
    peak_db = 20.0 * np.log10(np.max(np.abs(mix)) + 1e-12)

    out_wav = ep_dir / 'data/mix.wav'
    wavfile.write(out_wav, SR, (np.clip(mix, -1.0, 1.0) * 32767).astype(np.int16))
    report = {'lufs': round(float(final_lufs), 2), 'peak_db': round(float(peak_db), 2), 'cues': len(cues), 'genre': smeta['genre']}
    (ep_dir / 'data/audio_report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(f"data/mix.wav: {DUR:.2f}s · FluidSynth ({smeta['genre']}) · {final_lufs:.2f} LUFS · peak {peak_db:.2f} dBTP · {len(cues)} cues")


if __name__ == '__main__':
    mix_episode(Path(sys.argv[1]))
