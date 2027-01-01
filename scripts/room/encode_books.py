"""
Turns the renders of books.py into what the browser loads: pictures as encode.py makes them, the shadow of the open book as
the share of light it leaves, and the light on the white ball as six colours, one for each side.

  python encode_books.py <folder with .exr> <public/room>
"""
import json
import math
import os
import sys

import numpy as np
import OpenEXR
from PIL import Image

SRC, OUT = sys.argv[1:3]
BALL = dict(at=np.array((0.42, 3.38, 0.60)), r=0.09, view=(4, 9, -12.5, -7.5), white=0.8)


def read(name):
    return next(v.pixels[..., :3] for k, v in OpenEXR.File(f'{SRC}/{name}.exr').channels().items() if 'Combined' in k)


def save(a, name, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('u1')).save(f'{OUT}/{name}.webp', quality=q, method=6)


def smaller(a, shape):
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype('f4')).resize(shape[1::-1], Image.BOX)) for i in range(3)], -1)


def blur(a, r):
    k = np.exp(-np.linspace(-2, 2, 2 * r + 1) ** 2)
    for axis in (0, 1):
        pad = [(r, r) if i == axis else (0, 0) for i in range(2)]
        a = np.apply_along_axis(lambda v: np.convolve(v, k / k.sum(), 'valid'), axis, np.pad(a, pad, 'edge'))
    return a


# The weather in the window of B, if it has been rendered too.
LAYERS = ['day', 'lamp'] + [l for l in ('overcast', 'evening') if os.path.exists(f'{SRC}/row_{l}.exr')]
info = {}
sheets = {}
for what, name in (('room', 'shelf'), ('row', 'row')):
    for layer in LAYERS:
        a = read(f'{what}_{layer}')
        if what == 'room':
            # Long edges that run nearly level come out of the denoiser in steps, which the view close to a book would show.
            a = (np.roll(a, 1, 0) + 2 * a + np.roll(a, -1, 0)) / 4
        peak = float(np.percentile(a, 99.9))
        info[f'{name}_{layer}'] = round(peak, 4)
        sheets[f'{name}_{layer}'] = (np.maximum(a, 0) / peak) ** (1 / 4)
    sheets[f'{name}_albedo'] = np.clip(read(f'{what}_albedo'), 0, 1) ** (1 / 2.2)
    open_ = read(f'open_{what}')
    day = smaller(read(f'{what}_day'), open_.shape)
    share = (open_.mean(2) + 0.002) / (day.mean(2) + 0.002)
    share = blur(np.clip(share, 0, 1), 2)
    print(name, 'shadow', share.min(), np.median(share))
    sheets[f'{name}_cast'] = np.repeat(share[..., None], 3, 2)

for name, a in sheets.items():
    if name.startswith('row'):
        save(a, name, {'day': 90, 'lamp': 90, 'cast': 88}.get(name[4:], 84))
# The sideboard is drawn with everything else that lies on the room, and a shader may read no more than 16 pictures. So its
# own are two: day above colour, and at half the size lamp, shadow, overcast and evening.
half = sheets['shelf_lamp'].shape
even = lambda a: np.stack([np.asarray(Image.fromarray(a[..., i].astype('f4')).resize(half[1::-1], Image.BOX if a.shape[0] > half[0] else Image.BILINEAR)) for i in range(3)], -1)
save(np.concatenate([sheets['shelf_day'], sheets['shelf_albedo']]), 'shelf_fine', 90)
rest = [even(sheets.get(f'shelf_{n}', sheets['shelf_day'])) for n in ('lamp', 'cast', 'overcast', 'evening')]
save(np.concatenate([np.concatenate(rest[:2], 1), np.concatenate(rest[2:], 1)]), 'shelf_half', 90)

# Which way the ball looks at each pixel, then the six sides that explain what is seen best. Axes as in three.js.
for layer in LAYERS:
    a = read(f'probe_{layer}')
    h, w = a.shape[:2]
    lon, lat = np.meshgrid(np.radians(np.linspace(*BALL['view'][:2], w * 2 + 1)[1::2]), np.radians(np.linspace(*BALL['view'][:1:-1], h * 2 + 1)[1::2]))
    d = np.stack([np.sin(lon) * np.cos(lat), np.cos(lon) * np.cos(lat), np.sin(lat)], -1)
    to = BALL['at'] - np.array((0, 0, 1.2))
    b = d @ to
    hit = b * b - (to @ to - BALL['r'] ** 2)
    on = hit > 0.0006
    n = ((d * (b - np.sqrt(np.maximum(hit, 0)))[..., None]) - to)[on] / BALL['r']
    n = n[:, [0, 2, 1]] * (1, 1, -1)
    basis = np.concatenate([np.maximum(n, 0) ** 2, np.maximum(-n, 0) ** 2], 1)
    seen = basis.sum(0) > 20
    side = np.zeros((6, 3))
    side[seen] = np.maximum(np.linalg.lstsq(basis[:, seen], a[on] / BALL['white'], rcond=None)[0], 0)
    side[5] = side[2] if not seen[5] else side[5]
    info[f'ball_{layer}'] = [[round(float(v), 4) for v in s] for s in side]
    print(layer, info[f'ball_{layer}'])
json.dump(info, open(f'{OUT}/../../src/room/shelf.json', 'w'))
