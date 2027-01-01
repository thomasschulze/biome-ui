"""How much the recordings sound like the sample the voice was chosen by: the cosine between speaker vectors, from the speaker
encoder of Qwen3-TTS Base. Nothing is spoken or copied with it. All its vectors point about the same way, so the middle of some
other voices is taken off first: then the same voice gives nearly 1 and another one nearly 0 or less.

python alike.py <model folder> <voice.flac> <folder> <other.wav> <other.wav> ..."""
import json
import pathlib
import sys

import numpy as np
import soundfile as sf
import torch
import torchaudio
from qwen_tts import Qwen3TTSModel

torch.set_num_threads(4)
model = Qwen3TTSModel.from_pretrained(sys.argv[1], device_map="cpu", dtype=torch.float32, attn_implementation="sdpa").model


def vector(path):
    a, rate = sf.read(path, dtype="float32")
    a = torchaudio.functional.resample(torch.from_numpy(a), rate, 24000).numpy()
    v = model.extract_speaker_embedding(a, 24000).detach().numpy().ravel()
    return v / np.linalg.norm(v)


folder = pathlib.Path(sys.argv[3])
others = {pathlib.Path(p).stem: vector(p) for p in sys.argv[4:]}
middle = np.mean(list(others.values()), 0)


def alike(a, b):
    a, b = a - middle, b - middle
    return round(float(a @ b / np.linalg.norm(a) / np.linalg.norm(b)), 2)


sample = vector(sys.argv[2])
found = {p.stem: alike(vector(p), sample) for p in sorted(folder.glob("*-*.wav"), key=lambda p: [int(x) for x in p.stem.split("-")])}
(folder / "alike.json").write_text(json.dumps(found))
print("recordings", found)
print("others", {k: alike(v, sample) for k, v in others.items()})
