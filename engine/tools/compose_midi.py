"""Part 3: Algorithmic 6-Genre MIDI Score Composer with Recurring 4-Note Channel Theme Motif.

Usage:
  python engine/tools/compose_midi.py <episode-dir> [genre]
Writes:
  <episode-dir>/data/score.mid
  <episode-dir>/data/score_meta.json

Genre templates: thriller, mystery, scifi, heist, horror, irony
Structure follows script.json beats + data/lines.json timestamps:
  - 0.0-1.5s: 4-note CHANNEL THEME motif sting
  - Act-by-act instrument layering (setup -> escalation_1 -> mini_twist_1 -> escalation_2 -> false_resolution -> climax)
  - HARD STOP (silence) on final_twist
  - Soft CHANNEL THEME motif return on button (rewatch loop)
"""
import json, sys
from pathlib import Path
import mido
from mido import Message, MidiFile, MidiTrack, MetaMessage

# Recurring 4-note CHANNEL THEME motif (intervals in semitones from root: 0, +3, +2, -5 -> minor iconic hook!)
CHANNEL_MOTIF_INTERVALS = [0, 3, 2, -5]

# 6 Genre Templates (GM Program numbers 0-127)
GENRES = {
    'thriller': {
        'bpm': 120, 'root': 62, # D4
        'chords': [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], # Dm Bb Gm A
        'pad': 48, 'bass': 33, 'lead': 49, 'motif': 10, 'drums': True, # Strings, Finger Bass, Slow Strings, Music Box
    },
    'mystery': {
        'bpm': 108, 'root': 60, # C4
        'chords': [[48, 51, 55], [44, 48, 51], [41, 44, 48], [43, 47, 50]], # Cm Ab Fm G
        'pad': 89, 'bass': 32, 'lead': 0, 'motif': 8, 'drums': True, # Warm Pad, Acoustic Bass, Grand Piano, Celesta
    },
    'scifi': {
        'bpm': 124, 'root': 64, # E4
        'chords': [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 51, 54]], # Em C D B
        'pad': 90, 'bass': 38, 'lead': 81, 'motif': 80, 'drums': True, # Polysynth, Synth Bass 1, Saw Lead, Square
    },
    'heist': {
        'bpm': 122, 'root': 62, # D4
        'chords': [[50, 53, 57, 60], [43, 46, 50, 53], [46, 50, 53, 57], [45, 49, 52, 55]], # Dm7 Gm7 Bbmaj7 A7
        'pad': 4, 'bass': 32, 'lead': 61, 'motif': 11, 'drums': True, # Electric Piano, Upright Bass, Brass Section, Vibraphone
    },
    'horror': {
        'bpm': 96, 'root': 58, # Bb3
        'chords': [[46, 49, 53], [47, 50, 54], [46, 49, 53], [45, 48, 52]], # Bbm Bm (semitone dread)
        'pad': 51, 'bass': 43, 'lead': 44, 'motif': 10, 'drums': False, # Synth Strings, Contrabass, Tremolo Strings, Music Box
    },
    'irony': {
        'bpm': 114, 'root': 60, # C4 (3/4 dark waltz feel)
        'chords': [[48, 51, 55], [43, 47, 50], [44, 48, 51], [43, 47, 50]],
        'pad': 48, 'bass': 45, 'lead': 7, 'motif': 12, 'drums': True, # Strings, Pizzicato, Clavinet, Marimba
    },
}


def pick_genre(raw_genre):
    g = str(raw_genre or 'thriller').lower().replace('-', '')
    for k in ['heist', 'scifi', 'mystery', 'horror', 'irony', 'thriller']:
        if k in g:
            return k
    return 'thriller'


def extract_beat_windows(script, lines_data):
    dur = float(lines_data['duration'])
    lines = lines_data['lines']
    beat_start = {}
    escalation_times = []
    for i, ln in enumerate(script.get('lines', [])):
        b = str(ln.get('beat') or '').lower()
        if i < len(lines):
            t = float(lines[i]['start'])
            if b and b not in beat_start:
                beat_start[b] = t
            if b.startswith('escalation'):
                escalation_times.append(t)
    # Support v3.0 6-beat high-concept (hook, world_rule, anomaly, turning_point, revelation, mic_drop),
    # v2.0 suspense beats (hook, protagonist_objective, escalation, twist, ending),
    # and legacy 9-beat tags (cold_open, setup, escalation_1, ..., final_twist, button)
    esc1 = beat_start.get('escalation_1', beat_start.get('anomaly', escalation_times[0] if escalation_times else dur * 0.22))
    esc2 = beat_start.get('escalation_2', beat_start.get('turning_point', escalation_times[1] if len(escalation_times) > 1 else dur * 0.48))
    climax = beat_start.get('climax', beat_start.get('turning_point', escalation_times[-1] if len(escalation_times) > 2 else dur * 0.68))
    final_twist = beat_start.get('final_twist', beat_start.get('revelation', beat_start.get('twist', dur * 0.82)))
    button = beat_start.get('button', beat_start.get('mic_drop', beat_start.get('ending', max(dur - 3.2, dur * 0.91))))
    return {
        'dur': dur,
        'setup': beat_start.get('setup', beat_start.get('world_rule', beat_start.get('protagonist_objective', min(2.5, dur * 0.08)))),
        'esc1': esc1,
        'mini_twist': beat_start.get('mini_twist_1', dur * 0.36),
        'esc2': esc2,
        'false_res': beat_start.get('false_resolution', dur * 0.60),
        'climax': climax,
        'final_twist': final_twist,
        'button': button,
    }


def sec_to_ticks(sec, bpm, tpb):
    return max(0, int(round(sec * (bpm / 60.0) * tpb)))


def write_events_to_track(track, events):
    """events: list of (abs_tick, Message). Sorts and writes delta-timed MIDI messages."""
    events.sort(key=lambda x: (x[0], 0 if x[1].type == 'program_change' else 1 if x[1].type == 'note_off' else 2))
    cur = 0
    for tick, msg in events:
        delta = max(0, tick - cur)
        track.append(msg.copy(time=delta))
        cur = tick


def compose_midi(ep_dir: Path, genre_override=None):
    script = json.loads((ep_dir / 'script.json').read_text(encoding='utf-8'))
    lines_data = json.loads((ep_dir / 'data/lines.json').read_text(encoding='utf-8'))
    raw_genre = genre_override or (script.get('storyMeta') or {}).get('genre') or script.get('music') or 'thriller'
    gname = pick_genre(raw_genre)
    G = GENRES[gname]
    W = extract_beat_windows(script, lines_data)

    tpb = 480
    bpm = G['bpm']
    tempo = mido.bpm2tempo(bpm)
    mid = MidiFile(ticks_per_beat=tpb)

    # Track 0: Tempo & metadata
    meta_tr = MidiTrack()
    meta_tr.append(MetaMessage('set_tempo', tempo=tempo, time=0))
    mid.tracks.append(meta_tr)

    # Helper to schedule a note with absolute seconds
    def add_note(ev, ch, note, vel, t0, t1):
        if t1 <= t0 + 0.01:
            return
        ev.append((sec_to_ticks(t0, bpm, tpb), Message('note_on', channel=ch, note=int(note), velocity=int(max(1, min(127, vel))))))
        ev.append((sec_to_ticks(t1, bpm, tpb), Message('note_off', channel=ch, note=int(note), velocity=0)))

    # Hard-stop silence window on final_twist (~0.95s of pure dramatic silence right when final_twist hits!)
    hard_stop_start = W['final_twist']
    hard_stop_end = min(W['button'], hard_stop_start + 1.05)

    def in_silence(t):
        return hard_stop_start <= t < hard_stop_end

    # Track 1 (ch 0): CHANNEL THEME MOTIF (Cold Open 0.0-1.4s + Soft Return on Button!)
    motif_ev = [(0, Message('program_change', channel=0, program=G['motif']))]
    motif_notes = [G['root'] + iv for iv in CHANNEL_MOTIF_INTERVALS]
    # Cold open 4-note signature motif sting (0.05s -> 1.45s)
    for idx, n in enumerate(motif_notes):
        t0 = 0.05 + idx * 0.28
        add_note(motif_ev, 0, n + 12, 92 - idx * 4, t0, t0 + 0.45)
    # Soft Channel Theme return on Button (rewatch loop!)
    if W['button'] < W['dur'] - 0.5:
        for idx, n in enumerate(motif_notes):
            t0 = W['button'] + 0.12 + idx * 0.34
            if t0 < W['dur'] - 0.2:
                add_note(motif_ev, 0, n + 12, 64 - idx * 5, t0, min(W['dur'] - 0.1, t0 + 0.55))

    # Track 2 (ch 1): Harmonic Pad / Chords (enters at Setup, swells through Climax, stops on Final Twist)
    pad_ev = [(0, Message('program_change', channel=1, program=G['pad']))]
    beat_sec = 60.0 / bpm
    bar_sec = beat_sec * 4.0
    t = 0.0
    bar_idx = 0
    while t < hard_stop_start:
        ch = G['chords'][bar_idx % len(G['chords'])]
        t_end = min(t + bar_sec, hard_stop_start)
        # Intensity by act
        if t < W['setup']:
            vel = 48
        elif t < W['esc1']:
            vel = 62
        elif t < W['false_res']:
            vel = 74
        elif t < W['climax']:
            vel = 52  # brief false-resolution pullback
        else:
            vel = 96  # full climax intensity!
        for n in ch:
            add_note(pad_ev, 1, n, vel, t, t_end - 0.04)
            if t >= W['climax']:
                add_note(pad_ev, 1, n + 12, 74, t, t_end - 0.04)
        t += bar_sec
        bar_idx += 1

    # Track 3 (ch 2): Driving Bassline (eighth-note groove from Escalation 1 -> Climax)
    bass_ev = [(0, Message('program_change', channel=2, program=G['bass']))]
    step = beat_sec / 2.0
    k = 0
    while k * step < hard_stop_start:
        tk = k * step
        if tk >= W['setup'] and not in_silence(tk):
            ch = G['chords'][(k // 8) % len(G['chords'])]
            root = ch[0] - 12
            fifth = root + 7
            # Sparse in setup, driving 8th-note groove in escalation & climax
            if tk < W['esc1'] and k % 4 != 0:
                k += 1
                continue
            if W['false_res'] <= tk < W['climax'] and k % 4 != 0:
                k += 1
                continue
            note = fifth if (k % 4 == 2 and tk >= W['esc1']) else root
            vel = 98 if tk >= W['climax'] else (84 if k % 4 == 0 else 66)
            add_note(bass_ev, 2, note, vel, tk, min(tk + step * 0.82, hard_stop_start))
        k += 1

    # Track 4 (ch 3): Tension Melody / Arpeggio / Brass Stabs (enters Escalation 1, peaks at Climax)
    lead_ev = [(0, Message('program_change', channel=3, program=G['lead']))]
    k = 0
    arp = [0, 1, 2, 1, 2, 0, 2, 1]
    while k * step < hard_stop_start:
        tk = k * step
        if tk >= W['esc1'] and not (W['false_res'] <= tk < W['climax']):
            ch = G['chords'][(k // 8) % len(G['chords'])]
            n = ch[arp[k % len(arp)] % len(ch)] + 12
            if tk >= W['climax'] or (k % 2 == 0):
                vel = 88 if tk >= W['climax'] else 66
                add_note(lead_ev, 3, n, vel, tk, min(tk + step * 0.75, hard_stop_start))
        k += 1

    # Track 5 (ch 9): Percussion / Drums (kick, rimshot/snare, closed hat)
    drum_ev = []
    if G['drums']:
        k = 0
        while k * step < hard_stop_start:
            tk = k * step
            if tk >= W['esc1'] and not (W['false_res'] <= tk < W['climax']):
                if k % 4 == 0:
                    add_note(drum_ev, 9, 36, 96 if tk >= W['climax'] else 78, tk, tk + 0.12)  # Kick
                if k % 8 == 4 and tk >= W['esc2']:
                    add_note(drum_ev, 9, 37 if tk < W['climax'] else 38, 86, tk, tk + 0.12)  # Rim/Snare
                if k % 2 == 1:
                    add_note(drum_ev, 9, 42, 64 if tk >= W['climax'] else 48, tk, tk + 0.08)  # Closed Hat
            k += 1

    for ev in (motif_ev, pad_ev, bass_ev, lead_ev, drum_ev):
        tr = MidiTrack()
        write_events_to_track(tr, ev)
        mid.tracks.append(tr)

    out_mid = ep_dir / 'data/score.mid'
    mid.save(str(out_mid))
    meta = {
        'genre': gname,
        'bpm': bpm,
        'motifNotes': motif_notes,
        'hardStopStart': round(hard_stop_start, 3),
        'hardStopEnd': round(hard_stop_end, 3),
        'miniTwistAt': round(W['mini_twist'], 3),
        'climaxAt': round(W['climax'], 3),
        'buttonAt': round(W['button'], 3),
        'duration': round(W['dur'], 3),
    }
    (ep_dir / 'data/score_meta.json').write_text(json.dumps(meta, indent=2), encoding='utf-8')
    print(f"MIDI composed: {out_mid} (genre={gname}, {bpm} BPM, hardStop={hard_stop_start:.2f}-{hard_stop_end:.2f}s)")
    return out_mid, meta


if __name__ == '__main__':
    ep = Path(sys.argv[1])
    g = sys.argv[2] if len(sys.argv) > 2 else None
    compose_midi(ep, g)
