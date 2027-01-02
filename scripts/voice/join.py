"""Puts the chosen recordings together: one Opus file for each book, and the second each word begins.

python join.py <folder> <repository> [piece:seed ...]      the takes to use where it is not seed 5
Every recording gets the same loudness; rests at the end of a verse, a stanza or a sentence are made long enough, never where
the voice reads on without one. Writes public/voice/<book>.webm and src/licht/books/times.json, and <folder>/<book>.wav."""
import json
import pathlib
import subprocess
import sys

import numpy as np
import pyloudnorm
import soundfile as sf

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sound import FFMPEG, load, rests  # noqa: E402

RATE, LOUD, HEAD = 48000, -18, 0.12
folder, repo = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
pieces = json.loads((folder / "texts.json").read_text())
seeds = {int(k): int(s) for k, s in (j.split(":") for j in sys.argv[3:])}


def faded(a, out=0.012):
    """No click at the cuts. In fast, as some recordings begin with their first sound."""
    a = a.copy()
    i, o = int(0.003 * RATE), int(out * RATE)
    a[:i] *= np.linspace(0, 1, i, dtype="f4")
    a[-o:] *= np.linspace(1, 0, o, dtype="f4")
    return a


books, starts, stretched = {}, {}, 0
for k, piece in enumerate(pieces):
    take = f"{k}-{seeds.get(k, 5)}"
    a, times = load(folder / f"{take}.wav", RATE), json.loads((folder / f"{take}.json").read_text())["words"]
    a = a * 10 ** ((LOUD - pyloudnorm.Meter(RATE).integrated_loudness(a)) / 20)
    quiet = rests(a, RATE)
    voiced = [i for i, w in enumerate(piece["say"]) if w]
    # A dash that is not spoken hands its rest to the word before it.
    want = [max(piece["rest"][i:(voiced[n + 1] if n + 1 < len(voiced) else len(piece["say"]))]) for n, i in enumerate(voiced)]
    at, shift = max(0.0, times[0][0] - HEAD), HEAD - times[0][0]
    parts = [np.zeros(int(max(0.0, shift) * RATE), "f4")]
    begins = [times[0][0] + shift]
    for n in range(1, len(voiced)):
        rest = next(((s, e) for s, e in quiet if abs(e - times[n][0]) < 0.03 and s > times[n - 1][0]), None)
        if rest and want[n - 1] and rest[1] - rest[0] < want[n - 1]:
            middle, more = (rest[0] + rest[1]) / 2, want[n - 1] - (rest[1] - rest[0])
            parts += [faded(a[int(at * RATE):int(middle * RATE)]), np.zeros(int(more * RATE), "f4")]
            at, shift, stretched = middle, shift + int(more * RATE) / RATE, stretched + 1
        begins.append(times[n][0] + shift)
    parts += [faded(a[int(at * RATE):int(min(len(a) / RATE, times[-1][1] + 0.2) * RATE)], 0.08), np.zeros(int((want[-1] - HEAD - 0.2) * RATE), "f4")]
    sound = np.concatenate(parts)
    base = sum(map(len, books.setdefault(piece["book"], []))) / RATE
    mine = starts.setdefault(piece["book"], [])
    assert len(mine) == piece["first"]
    for i in range(len(piece["say"])):
        if i in voiced:
            mine.append(round(base + begins[voiced.index(i)], 2))
        else:
            # A bare dash shines in the middle of its rest.
            before, after = mine[-1], next((begins[n] for n, v in enumerate(voiced) if v > i), None)
            mine.append(round(base + after - 0.25, 2) if after is not None and base + after - 0.25 > before + 0.2 else round(base + len(sound) / RATE - want[-1] + 0.3, 2))
    books[piece["book"]].append(sound)

(repo / "public/voice").mkdir(exist_ok=True)
total = 0
for book, parts in books.items():
    a = np.concatenate(parts)
    s = starts[book]
    assert all(y > x for x, y in zip(s, s[1:])) and s[-1] < len(a) / RATE, book
    sf.write(folder / f"{book}.wav", a, RATE)
    out = repo / f"public/voice/{book}.webm"
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(folder / f"{book}.wav"), "-af", "alimiter=limit=0.84:level=false:attack=3:release=80",
                    "-ac", "1", "-c:a", "libopus", "-b:a", "32k", "-application", "audio", "-map_metadata", "-1", "-fflags", "+bitexact",
                    "-cluster_time_limit", "1000", str(out)], check=True)
    total += out.stat().st_size
    print(f"{book}: {len(a) / RATE:.1f} s, {len(s)} words, {out.stat().st_size // 1024} kB")
(repo / "src/licht/books/times.json").write_text(json.dumps(starts, separators=(",", ":")) + "\n")
print(f"{total / 1e6:.2f} MB, {stretched} rests made longer")
