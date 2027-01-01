"""
Cuts the land outside the window of B out of a panorama, without its sky, and says how far away everything is.

  python land.py <small_rural_road 16k .hdr> <out>

`b_land.webp` holds the colour as (light / PEAK) ^ (1 / 2.2); the photograph was taken under an even sky, so sun and cloud
shadow can be laid over it. `b_far.webp` holds the distance as log2(metres / 5) / 10 * 0.75, and 1 where the sky is.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw

SRC, OUT = sys.argv[1:3]
# Degrees of the panorama: middle across, and what is cut out (left, right, down, up). In the window it is shown
# smaller by ZOOM, so that more of the land fits in. The numbers in src/licht/outside.ts follow from these.
MIDDLE = 92.9 - 12.0
CUT = (-26, 26, -13, 12)
SIZE = (1440, 692)


def rows(path, first, last):
    """Lines of a Radiance picture, light in linear numbers."""
    with open(path, 'rb') as f:
        while f.readline().strip():
            pass
        _, h, _, w = f.readline().split()
        h, w = int(h), int(w)
        data = np.frombuffer(f.read(), 'u1')
    at, out = 0, []
    for y in range(last(h)):
        assert data[at] == 2 and data[at + 1] == 2
        at += 4
        line = np.empty((4, w), 'u1')
        for c in range(4):
            x = 0
            while x < w:
                n = int(data[at])
                if n > 128:
                    line[c, x:x + n - 128] = data[at + 1]
                    x += n - 128
                    at += 2
                else:
                    line[c, x:x + n] = data[at + 1:at + 1 + n]
                    x += n
                    at += 1 + n
        if y >= first(h):
            out.append(line.T)
    a = np.stack(out).astype('f4')
    return a[..., :3] * np.exp2(a[..., 3:] - 136), h, w


def soft(a, r):
    """Blurred by about r pixels: two running means each way."""
    for axis in (0, 0, 1, 1):
        edge = [(0, 0)] * a.ndim
        edge[axis] = (r + 1, r)
        sums = np.cumsum(np.pad(a, edge, mode='edge').astype('f8'), axis)
        n = a.shape[axis]
        a = ((np.take(sums, range(2 * r + 1, n + 2 * r + 1), axis) - np.take(sums, range(n), axis)) / (2 * r + 1)).astype('f4')
    return a


if __name__ == '__main__':
    top, low = (lambda h: int(h * (90 - CUT[3]) / 180)), (lambda h: int(h * (90 - CUT[2]) / 180))
    a, h, w = rows(SRC, top, low)
    x0 = int(w * (0.5 + (MIDDLE + CUT[0]) / 360))
    a = a[:, x0:x0 + int(w * (CUT[1] - CUT[0]) / 360)]

    def area(x, size=SIZE):
        """Smaller, every channel on its own, in linear light."""
        q = [np.asarray(Image.fromarray(x[..., i]).resize(size, Image.LANCZOS)) for i in range(x.shape[2])]
        return np.maximum(np.stack(q, 2), 0)

    a = area(a)
    w, h = SIZE
    # The sky is far brighter than any leaf before it.
    sky = np.clip((a[..., 2] - 0.22) / 0.45, 0, 1)
    sky[345:] = 0
    # Under half-covered pixels lies the colour of the leaves beside them.
    keep = (soft(sky[..., None], 2) < 0.01).astype('f4')
    near, had = a * keep, keep.copy()
    for r in (2, 5, 12, 30, 80, 200):
        b, k = soft(a * keep, r), soft(keep, r)
        fill = (had[..., 0] < 0.5) & (k[..., 0] > 0.02)
        near[fill] = (b / np.maximum(k, 1e-4))[fill]
        had[fill] = 1
    PEAK = 0.6
    Image.fromarray((np.clip(near / PEAK, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype('u1')).save(f'{OUT}/b_land.webp', quality=72, method=6)

    # How far: drawn by hand over the photograph, in metres, from the back to the front.
    far = Image.new('F', SIZE, 5000)
    d = ImageDraw.Draw(far)
    for metres, line in (
        (1800, [(0, 60), (190, 65), (340, 155), (530, 195), (600, 177), (720, 220), (900, 262), (900, 300)]),
        (700, [(0, 255), (300, 245), (600, 262), (900, 258), (1440, 262)]),
        (130, [(0, 330), (40, 250), (70, 170), (130, 122), (200, 118), (260, 160), (300, 220), (310, 262), (360, 300), (440, 310), (460, 272),
               (500, 272), (520, 296), (585, 290), (640, 252), (705, 254), (712, 300), (770, 290), (800, 268), (880, 268), (940, 238), (1000, 234),
               (1040, 190), (1100, 160), (1200, 136), (1300, 160), (1350, 220), (1360, 290), (1400, 250), (1440, 236)]),
    ):
        d.polygon([(line[0][0], h), *line, (line[-1][0], h)], fill=metres)
    far = soft(np.asarray(far), 1)
    edge = np.interp(np.arange(w), (0, 400, 900, 1180, 1440), (365, 385, 408, 440, 432))
    y = np.arange(h)[:, None]
    down = np.radians((y / h) * (CUT[3] - CUT[2]) - CUT[3])
    meadow = np.minimum(1.7 / np.tan(np.maximum(down, 0.004)), 120)
    far = np.where(y > edge, meadow, far)
    grey = np.clip(np.log2(far / 5) / 10 * 0.75, 0, 0.75)
    grey = grey + (1 - grey) * sky
    Image.fromarray((grey * 255 + 0.5).astype('u1')).save(f'{OUT}/b_far.webp', quality=70, method=6)
