"""Hears the finished files as they are shipped, and holds the word times against them.

python final.py <whisper model folder> <folder with texts.json> <repository>
Prints for each book: words heard differently, how far its word times are from Whisper's own (which never saw them), and for every
rest of a fifth of a second or more how far the sound after it is from the word that begins there."""
import difflib
import json
import pathlib
import re
import sys

import numpy as np
from faster_whisper import WhisperModel

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sound import load, rests  # noqa: E402

RATE = 16000
repo = pathlib.Path(sys.argv[3])
pieces = json.loads((pathlib.Path(sys.argv[2]) / "texts.json").read_text())
starts = json.loads((repo / "src/licht/books/times.json").read_text())
model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
plain = lambda w: re.sub(r"[^a-zäöüß]", "", w.lower()).replace("ß", "ss")

for book, times in starts.items():
    a = load(repo / f"public/voice/{book}.webm", RATE)
    say = [w for p in pieces if p["book"] == book for w in p["say"]]
    assert len(say) == len(times), book
    spoken = [i for i, w in enumerate(say) if w]
    # Piece by piece: over a whole file it skips words now and then where its windows of 30 s meet.
    heard = []
    for p in pieces:
        if p["book"] == book:
            s = max(0, times[p["first"]] - 0.1)
            e = times[p["last"] + 1] - 0.15 if p["last"] + 1 < len(times) else len(a) / RATE
            got = model.transcribe(a[int(s * RATE):int(e * RATE)], language="de", beam_size=5, word_timestamps=True, condition_on_previous_text=False)[0]
            heard += [(plain(w.word), s + w.start) for g in got for w in g.words]
    heard = [h for h in heard if h[0]]
    x, y = [plain(say[i]) for i in spoken], [h[0] for h in heard]
    off, where = [], []
    print(f"{book}: {len(a) / RATE:.1f} s, {len(times)} words")
    for op, i, j, k, m in difflib.SequenceMatcher(None, x, y, False).get_opcodes():
        if op == "equal":
            off += [times[spoken[i + n]] - heard[k + n][1] for n in range(j - i)]
            where += spoken[i:j]
        elif "".join(x[i:j]) != "".join(y[k:m]):
            at = times[spoken[min(i, len(spoken) - 1)]]
            print(f"  {at:.1f} s: '{' '.join(say[s] for s in spoken[i:j])}' heard as '{' '.join(y[k:m])}'")
    d = np.abs(off)
    print(f"  {len(d)} words against Whisper: half within {np.median(d):.2f} s, nine of ten within {np.percentile(d, 90):.2f} s, over 0.4 s: {', '.join(f'{say[i]} {times[i]:.1f} s ({o:+.2f})' for i, o in zip(where, off) if abs(o) > 0.4) or 'none'}")
    begins = np.array([times[i] for i in spoken])
    ends = [e for s, e in rests(a, RATE) if e - s >= 0.2 and e < len(a) / RATE - 0.05]
    gap = [float(begins[np.abs(begins - e).argmin()] - e) for e in ends]
    far = [f"{e:.2f} s ({g:+.2f})" for e, g in zip(ends, gap) if abs(g) > 0.08]
    print(f"  {len(ends)} rests, the word begins with the sound after them within {np.median(np.abs(gap)):.3f} s in the middle; more than 0.08 s off: {', '.join(far) or 'none'}", flush=True)
