"""Hears every recording again and finds the time of each word.

python check.py <whisper model folder> <folder> [piece-seed ...]
For each <piece>-<seed>.wav it writes <piece>-<seed>.json: the words as recognised without knowing the text, where they differ
from it, and the start and end of each word of the known text (Whisper's alignment, set to the end of the rest before the word)."""
import difflib
import json
import pathlib
import re
import sys

import numpy as np
import pyloudnorm
from faster_whisper import WhisperModel
from faster_whisper.tokenizer import Tokenizer

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sound import load, pitch, rests  # noqa: E402

RATE = 16000
folder = pathlib.Path(sys.argv[2])
pieces = json.loads((folder / "texts.json").read_text())
takes = sys.argv[3:] or sorted((p.stem for p in folder.glob("*-*.wav")), key=lambda s: [int(x) for x in s.split("-")])
model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
tokens = Tokenizer(model.hf_tokenizer, True, task="transcribe", language="de")
plain = lambda w: re.sub(r"[^a-zäöüß]", "", w.lower()).replace("ß", "ss")


def aligned(a, words):
    """Start and end of each word, in seconds."""
    features = model.feature_extractor(a)
    frames = min(features.shape[-1], 3000)
    seen = model.encode(np.pad(features[:, :frames], ((0, 0), (0, 3000 - frames))))
    ids = [tokens.encode(" " + w) for w in words]
    got = model.find_alignment(tokens, [sum(ids, [])], seen, frames)[0]
    # It splits at spaces and signs on its own: count tokens to come back to our words.
    first, n = {}, 0
    for g in got:
        for _ in g["tokens"]:
            first[n] = (float(g["start"]), float(g["end"]))
            n += 1
    out, n = [], 0
    for i in ids:
        out.append([first[n][0], first[n + len(i) - 1][1]])
        n += len(i)
    return out


for take in takes:
    say = [w for w in pieces[int(take.split("-")[0])]["say"] if w]
    a = load(folder / f"{take}.wav", RATE)
    times = aligned(a, say)
    quiet = rests(a, RATE)
    moved = 0
    for i, t in enumerate(times):
        # A word begins where the rest before it ends.
        near = [e for s, e in quiet if s <= t[0] + 0.15 and e >= t[0] - 0.25 and e < max(t[1], t[0] + 0.15) and e <= t[0] + 1.6]
        if near:
            moved = max(moved, abs(near[-1] - t[0]) if near[-1] - t[0] < 0 else 0)
            t[0] = near[-1]
        if i:
            t[0] = max(t[0], times[i - 1][0] + 0.04)
            times[i - 1][1] = min(times[i - 1][1], t[0])
    last = next((s for s, e in quiet if s >= times[-1][0] + 0.12 and e - s > 0.12), len(a) / RATE)
    times[-1][1] = last
    # What sounds after the last word.
    loud = np.ones(int(len(a) / RATE * 100) + 1, bool)
    for s, e in quiet:
        loud[int(s * 100):int(e * 100) + 1] = False
    tail = float(loud[int(last * 100) + 2:].sum() / 100)
    heard = [w.word.strip() for s in model.transcribe(a, language="de", beam_size=5, word_timestamps=True, condition_on_previous_text=False)[0] for w in s.words]
    x, y = [plain(w) for w in say], [p for p in map(plain, heard) if p]
    odd = [(" ".join(say[i:j]), " ".join(y[k:m])) for op, i, j, k, m in difflib.SequenceMatcher(None, x, y, False).get_opcodes()
           if op != "equal" and "".join(x[i:j]) != "".join(y[k:m])]
    f = pitch(a, RATE)
    spoken = len(a) / RATE - sum(e - s for s, e in quiet if e - s > 0.15)
    result = {"odd": odd, "times": [[round(s, 3), round(e, 3)] for s, e in times], "seconds": round(len(a) / RATE, 2),
              "tail": round(tail, 2), "pitch": round(float(np.median(f))), "pace": round(float(len(" ".join(say)) / spoken), 1),
              "loudness": round(float(pyloudnorm.Meter(RATE).integrated_loudness(a)), 1)}
    (folder / f"{take}.json").write_text(json.dumps(result, ensure_ascii=False))
    print(take, {k: v for k, v in result.items() if k != "times"}, flush=True)
