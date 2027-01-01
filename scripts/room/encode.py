"""
Turns the renders of room.py into the pictures the browser loads.

  python encode.py <folder with .exr> <out> [preview]

A picture holds linear light as (light / peak) ^ (1 / 4), so 8 bits are enough for a dim room as well.
The peaks go into light.json. With `preview`, one tone-mapped jpg per look is written instead.
"""
import json
import os
import sys

import numpy as np
import OpenEXR
from PIL import Image

SRC, OUT = sys.argv[1:3]
PREVIEW = len(sys.argv) > 3
LAMP = {'a': (1.0, 0.56, 0.24), 'b': (1.0, 0.8, 0.6), 'c': (1.0, 0.68, 0.38)}


def read(path):
    """Linear RGB, or None if it has not been rendered."""
    if not os.path.exists(path):
        return None
    return next(v.pixels[..., :3] for k, v in OpenEXR.File(path).channels().items() if 'Combined' in k)


def save(a, name, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('u1')).save(f'{OUT}/{name}', quality=q, method=6)


os.makedirs(OUT, exist_ok=True)
PEAKS = f'{OUT}/../../src/room/light.json'
# Looks that are not in the folder keep the pictures and peaks they have.
info = json.load(open(PEAKS)) if not PREVIEW and os.path.exists(PEAKS) else {}
for look in 'abc':
    if not os.path.exists(f'{SRC}/{look}_day.exr'):
        continue
    day, lamp, albedo = (read(f'{SRC}/{look}_{layer}.exr') for layer in ('day', 'lamp', 'albedo'))
    lamp = day * 0 if lamp is None else lamp
    print(look, 'day', np.percentile(day, [5, 50, 95, 99.7]), 'lamp', np.percentile(lamp, [5, 50, 95, 99.7]))
    if PREVIEW:
        x = day + lamp * LAMP[look]
        x = x * 0.18 / max(np.exp(np.log(x.mean(2) + 1e-3).mean()), 1e-4)
        x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14)
        Image.fromarray((np.clip(x, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(f'{OUT}/{look}.jpg', quality=88)
        continue
    info[look] = {}
    for name, a in (('day', day), ('lamp', lamp)):
        peak = float(np.percentile(a, 99.8))
        info[look][name] = round(peak, 4)
        save((np.maximum(a, 0) / peak) ** (1 / 4), f'{look}_{name}.webp', 90)
    small = Image.fromarray((np.clip(albedo, 0, 1) ** (1 / 2.2) * 255).astype('u1'))
    small.save(f'{OUT}/{look}_albedo.webp', quality=82, method=6)
# The weather in the window of B comes from a folder of its own, if that is all that has been made anew.
for layer, q in (('overcast', 84), ('evening', 84)):
    a = read(f'{SRC}/b_{layer}.exr')
    if a is None or PREVIEW:
        continue
    peak = float(np.percentile(a, 99.8))
    info['b'][layer] = round(peak, 4)
    save((np.maximum(a, 0) / peak) ** (1 / 4), f'b_{layer}.webp', q)
if not PREVIEW:
    json.dump(info, open(PEAKS, 'w'))
