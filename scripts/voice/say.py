"""Speaks the pieces of texts.json with VoxCPM2, in the voice of voice.flac. That voice was invented by the same model from the
description below and belongs to nobody. Runs on the processor: about ten seconds of work for a second of sound, 10 GB of memory.

python say.py <model folder> <voice.flac> <folder with texts.json> [piece:seed ...]     default: all, seed 5
Writes <folder>/<piece>-<seed>.wav and leaves out what is there."""
import json
import pathlib
import sys
import time

import soundfile as sf
import torch

# Newer PyTorch has dropped this; VoxCPM only uses it to run a small function faster.
if not hasattr(torch.jit, "script"):
    torch.jit.script = lambda f=None, *a, **k: f
from voxcpm import VoxCPM

STYLE = ("A woman around forty with a warm, soft, gentle female voice, quiet and intimate, "
         "reading a bedtime story slowly, with long pauses")

model, voice, folder = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
pieces = json.loads((folder / "texts.json").read_text())
jobs = [tuple(map(int, j.split(":"))) for j in sys.argv[4:]] or [(k, 5) for k in range(len(pieces))]
jobs = [(k, seed) for k, seed in jobs if not (folder / f"{k}-{seed}.wav").exists()]
torch.set_num_threads(4)
# The weights ask for bfloat16, which processors without AVX-512 only imitate: set "dtype" to "float32" in config.json.
tts = VoxCPM.from_pretrained(model, load_denoiser=False, optimize=False, device="cpu", local_files_only=True)
for k, seed in jobs:
    torch.manual_seed(seed)
    began = time.time()
    text = " ".join(w for w in pieces[k]["say"] if w)
    sound = tts.generate(text=f"({STYLE}){text}", reference_wav_path=voice, cfg_value=2.0, inference_timesteps=10, retry_badcase=False)
    rate = tts.tts_model.sample_rate
    sf.write(folder / f"{k}-{seed}.wav", sound, rate)
    print(f"piece {k} seed {seed}: {len(sound) / rate:.1f} s, took {time.time() - began:.0f} s", flush=True)
