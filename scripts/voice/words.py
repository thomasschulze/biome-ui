"""Finds when each word begins, by letters: a German CTC model says how likely each letter is in every 20 ms, and the known
text is laid along that (Viterbi). Needs the output of check.py and compares with Whisper's times in it.

python words.py <folder of oliverguhr/wav2vec2-large-xlsr-53-german-cv13> <folder> [piece-seed ...]
Writes "words" into <piece>-<seed>.json: start and end of each word in seconds. Also prints the words whose letters it hears
differently: unlike Whisper it knows no words, so it does not put a usual one for a rare one."""
import json
import pathlib
import re
import sys

import numpy as np
import torch
from transformers import Wav2Vec2ForCTC

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sound import load, rests  # noqa: E402

RATE, FRAME = 16000, 0.02
home, folder = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
pieces = json.loads((folder / "texts.json").read_text())
letters = json.loads((home / "vocab.json").read_text())
sign = {i: c for c, i in letters.items() if len(c) == 1}
blank, gap = letters.get("<pad>", letters.get("[PAD]", 0)), letters["|"]
torch.set_num_threads(4)
model = Wav2Vec2ForCTC.from_pretrained(home, use_safetensors=True).eval()


def lay(logp, ids):
    """For each of `ids` the first and last frame it holds on the best way through."""
    states = [blank] + [x for i in ids for x in (i, blank)]
    n, t = len(states), len(logp)
    score, back = np.full(n, -np.inf), np.zeros((t, n), "i1")
    score[0], score[1] = logp[0, blank], logp[0, states[1]]
    for f in range(1, t):
        stay, one, two = score, np.r_[-np.inf, score[:-1]], np.r_[-np.inf, -np.inf, score[:-2]]
        two = np.array([two[s] if s % 2 and s > 1 and states[s] != states[s - 2] else -np.inf for s in range(n)])
        ways = np.stack([stay, one, two])
        back[f] = ways.argmax(0)
        score = ways.max(0) + logp[f, states]
    s = n - 1 if score[n - 1] > score[n - 2] else n - 2
    held = {}
    for f in range(t - 1, -1, -1):
        if s % 2:
            held[s // 2] = (f, held.get(s // 2, (f, f))[1])
        s -= int(back[f, s])
    return [held[i] for i in range(len(ids))]


apart = []
for take in sys.argv[3:] or sorted(p.stem for p in folder.glob("*-*.wav")):
    a = load(folder / f"{take}.wav", RATE)
    with torch.inference_mode():
        x = torch.from_numpy((a - a.mean()) / (a.std() + 1e-7))[None]
        logp = torch.log_softmax(model(x).logits[0], -1).numpy()
    say = [w for w in pieces[int(take.split("-")[0])]["say"] if w]
    ids, first = [], []
    for w in say:
        spelt = [letters[c] for c in re.sub(r"[^a-zäöüß]", "", w.lower()) if c in letters]
        if ids:
            ids.append(gap)
        first.append((len(ids), len(ids) + len(spelt) - 1))
        ids += spelt
    held = lay(logp, ids)
    quiet = rests(a, RATE)
    words = []
    for n, (i, j) in enumerate(first):
        # The model answers in the middle of a sound: a word begins where its letter does, or where the rest before it ends.
        start, end = held[i][0] * FRAME, (held[j][1] + 1) * FRAME
        before = words[-1][0] + 0.06 if words else 0.0
        near = [e for s, e in quiet if start - 0.2 <= e <= start + 0.08 and e > before]
        start = near[-1] if near else max(before, start - 0.03)
        if words:
            words[-1][1] = min(words[-1][1], start)
        words.append([round(start, 3), round(max(end, start + 0.04), 3)])
    # It lets go of a last vowel long before the sound ends.
    words[-1][1] = round(max(words[-1][1], next((s for s, e in quiet if s >= words[-1][0] + 0.12 and e - s > 0.12), len(a) / RATE)), 3)
    best = logp.argmax(-1)
    heard = []
    for w, (i, j) in zip(say, first):
        part = best[max(0, held[i][0] - 2):held[j][1] + 3]
        got = "".join(sign.get(int(x), "") for n, x in enumerate(part) if x not in (blank, gap) and (n == 0 or x != part[n - 1]))
        want = "".join(sign[x] for x in ids[i:j + 1])
        if re.sub(r"(.)\1", r"\1", got) != re.sub(r"(.)\1", r"\1", want):
            heard.append(f"{want}/{got}")
    sure = float(np.mean([logp[held[i][0], ids[i]] for i in range(len(ids))]))
    file = folder / f"{take}.json"
    result = json.loads(file.read_text())
    off = [w[0] - t[0] for w, t in zip(words, result["times"])]
    apart += off
    result.update(words=words, off=[round(x, 2) for x in off])
    file.write_text(json.dumps(result, ensure_ascii=False))
    far = [f"{w} {o:+.2f}" for w, o in zip(say, off) if abs(o) > 0.25]
    print(f"{take}: sure {sure:.2f}, away from Whisper in the middle {np.median(np.abs(off)):.2f} s, far: {', '.join(far) or 'none'}; letters: {', '.join(heard) or 'as written'}", flush=True)
d = np.abs(apart)
print(f"all {len(d)} words: half within {np.median(d):.2f} s, nine of ten within {np.percentile(d, 90):.2f} s")
