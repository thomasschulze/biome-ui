"""
Sculpts the body of the being in sketch A out of distance fields and writes it as a mesh.

  python wesen.py <out file> [cells along the longest side]

An own design: something between a seed pod, a deep-sea animal and a porcelain instrument. Overlapping shells open
at the front over a ribbed throat with one wet lens in it; hoses run from the crown into the body; along the back
sit the knuckles the fan grows from. Units are centimetres, y up, +z to the person.
"""
import sys

import numpy as np
from skimage.measure import marching_cubes

OUT = sys.argv[1]
CELLS = int(sys.argv[2]) if len(sys.argv) > 2 else 230
LO, HI = np.array([-10.5, -0.6, -9.5]), np.array([10.5, 23.5, 9.5])
STEP = (HI - LO).max() / CELLS
axes = [np.arange(LO[i], HI[i], STEP, dtype='f4') for i in range(3)]
X, Y, Z = np.meshgrid(*axes, indexing='ij')


def length(*a):
    return np.sqrt(sum(q * q for q in a))


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ellipsoid(c, r):
    x, y, z = (X - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]
    k = length(x, y, z)
    return (k - 1) * min(r) * (0.6 + 0.4 * np.clip(k, 0, 1.5))


def bezier(p, n):
    t = np.linspace(0, 1, n)[:, None]
    p = [np.array(q, float) for q in p]
    return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t ** 3 * p[3]


def hose(p, r, rings, n=26):
    """A tube along a curve with ribs around it; r is the radius at both ends."""
    q = bezier(p, n)
    best = np.full(X.shape, 1e3, 'f4')
    where = np.zeros(X.shape, 'f4')
    for i in range(n - 1):
        a, b = q[i], q[i + 1]
        d = b - a
        h = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / (d @ d), 0, 1)
        l = length(X - a[0] - d[0] * h, Y - a[1] - d[1] * h, Z - a[2] - d[2] * h)
        s = l < best
        best[s] = l[s]
        where[s] = ((i + h) / (n - 1))[s]
    return best - (r[0] + (r[1] - r[0]) * where) - 0.07 * np.sin(where * rings * 2 * np.pi)


# --- flesh: body, neck, throat -----------------------------------------------------------------------------------
flesh = smin(ellipsoid((0, 6.2, -0.4), (5.2, 5.6, 4.9)), ellipsoid((0, 14.6, 0.2), (4.1, 4.4, 4.2)), 2.4)
flesh = smin(flesh, ellipsoid((0, 1.2, 0), (6.6, 1.7, 6.0)), 2.2)
# Ribs of the throat, and folds that run down between them.
front = np.clip(Z / 4, 0, 1)
flesh += 0.20 * np.sin(Y * 4.4 + 0.5 * np.abs(X)) * front + 0.10 * np.sin(np.arctan2(X, Z) * 22) * np.clip(1 - np.abs(Y - 4) / 5, 0, 1)
# The socket and its lids.
eye = (0, 14.4, 3.3)
socket = length(X - eye[0], (Y - eye[1]) * 1.12, Z - eye[2])
flesh = smax(flesh, -(socket - 2.25), 0.5)
lids = np.abs(length(X - eye[0], (Y - eye[1]) * 1.12) - 2.35 - 0.10 * np.sin(np.arctan2(Y - eye[1], X) * 14)) - 0.34
flesh = smin(flesh, length(np.maximum(lids, 0), Z - eye[2] - 0.75) - 0.42, 0.45)

# --- shells: seven plates from the foot to the crown, each over the one below ------------------------------------
shell = np.full(X.shape, 1e3, 'f4')
for i in range(8):
    t = i / 7
    c = (0, 4.0 + 11.8 * t, -0.9 + 0.5 * np.sin(t * 3))
    r = (6.7 - 2.0 * t + 0.5 * np.sin(t * 7), 4.7 - 0.8 * t, 6.3 - 1.6 * t)
    d = np.abs(ellipsoid(c, r)) - 0.17
    # A leaf of the ellipsoid: cut below by a tilted plane, open to the front, the opening narrows to the top.
    tilt = 0.42 - 0.35 * t
    d = smax(d, -((Y - c[1]) + Z * tilt + 0.9), 0.16)
    d = smax(d, (Y - c[1]) + Z * tilt - 3.6, 0.16)
    angle = np.abs(np.arctan2(X, Z))
    opening = 1.02 - 0.22 * t + 0.10 * np.cos(Y * 1.2) + 0.45 * np.exp(-((Y - 14.4) / 2.4) ** 2)
    d = smax(d, (opening - angle) * np.maximum(length(X, Z), 0.5), 0.22)
    # Growth lines and a row of pores along the edge.
    d += 0.035 * np.sin(((Y - c[1]) + Z * tilt) * 9) + 0.05 * np.exp(-((angle - opening - 0.13) * 14) ** 2)
    pores = length((np.mod(Y * 1.6, 1) - 0.5) / 1.6, (angle - opening - 0.24) * length(X, Z)) - 0.13
    d = smax(d, -pores, 0.05)
    shell = np.minimum(shell, d)

# --- hoses and joints ------------------------------------------------------------------------------------------
metal = np.full(X.shape, 1e3, 'f4')
for s in (-1, 1):
    for p, r, rings in (
        (((s * 2.6, 17.0, 2.2), (s * 6.4, 18.5, 3.6), (s * 6.6, 9.0, 5.8), (s * 3.2, 5.6, 4.6)), (0.42, 0.55), 34),
        (((s * 3.4, 15.8, 1.6), (s * 7.8, 16.0, 2.6), (s * 7.6, 7.0, 4.0), (s * 4.4, 3.4, 4.2)), (0.34, 0.46), 38),
        (((s * 1.3, 11.6, 3.7), (s * 3.0, 10.0, 6.4), (s * 2.8, 6.0, 6.2), (s * 1.6, 3.0, 5.0)), (0.24, 0.32), 30),
    ):
        metal = np.minimum(metal, hose(p, r, rings))
# Six small dark lenses around the large one.
beads = np.full(X.shape, 1e3, 'f4')
for i, (a, q, r) in enumerate(((38, 3.5, 0.52), (66, 3.45, 0.36), (142, 3.5, 0.52), (114, 3.45, 0.36), (200, 3.4, 0.40), (-20, 3.4, 0.40))):
    x, y = q * np.cos(np.radians(a)), 14.4 + q * np.sin(np.radians(a))
    z = 3.35 - 0.06 * i
    beads = np.minimum(beads, length(X - x, Y - y, Z - z) - r)
    flesh = smin(flesh, length(X - x, Y - y, Z - z + 0.35) - r * 1.35, 0.5)
# Knuckles along the back, where the fan is rooted.
for i in range(11):
    a = np.radians(-78 + 156 * i / 10)
    c = (4.4 * np.sin(a), 11.0 + 6.6 * np.cos(a), -3.2)
    metal = np.minimum(metal, length(X - c[0], Y - c[1], (Z - c[2]) * 0.8) - 0.72 + 0.05 * np.sin(length(X - c[0], Y - c[1]) * 16))

flesh = np.maximum(flesh, -(shell - 0.05)) if False else flesh
field = smin(np.minimum(shell, metal), flesh, 0.22)
field = np.minimum(field, beads)
field = np.maximum(field, -Y)

v, f, n, _ = marching_cubes(field, 0, spacing=(STEP,) * 3)
f = f[:, ::-1]
at = tuple(np.clip(np.round(v / STEP).astype(int).T, 0, np.array(field.shape)[:, None] - 1))
g = np.stack([np.gradient(field, STEP, axis=i)[at] for i in range(3)], 1)
n = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
# How closed in a point is: the field along the normal says how much room there is.
ao = np.ones(len(v), 'f4')
for d, w in ((0.35, 0.9), (0.8, 0.6), (1.7, 0.35), (3.4, 0.16)):
    q = np.round((v + n * d) / STEP).astype(int)
    q = tuple(np.clip(q, 0, np.array(field.shape) - 1).T)
    ao -= w * np.clip(d - field[q], 0, d) / d * 0.62
ao = np.clip(ao, 0.04, 1)
kinds = np.stack([shell[at], flesh[at] + 0.02, metal[at], beads[at]], 1).argmin(1)
v = v + LO

with open(OUT, 'wb') as h:
    h.write(np.array([len(v), f.size], '<u4').tobytes() + f.astype('<u4').tobytes())
    h.write(np.round(v * 1000).astype('<i2').tobytes() + np.round(n * 127).astype('i1').tobytes())
    h.write(np.round(ao * 255).astype('u1').tobytes() + kinds.astype('u1').tobytes())
print(len(v), 'vertices', len(f), 'triangles')
