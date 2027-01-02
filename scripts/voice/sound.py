"""Small measures of speech that check.py and join.py share. Sound is mono, float, at the rate given."""
import subprocess

import imageio_ffmpeg
import numpy as np

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
STEP = 0.01


def load(path, rate):
    raw = subprocess.run([FFMPEG, "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, "f4").copy()


def level(a, rate):
    """Decibels for each hundredth of a second."""
    n = int(rate * STEP)
    return 20 * np.log10(np.sqrt((a[: len(a) // n * n].reshape(-1, n) ** 2).mean(1)) + 1e-6)


def rests(a, rate, least=0.06):
    """Silent stretches as (start, end) in seconds: 32 dB below the loud parts."""
    db = level(a, rate)
    quiet = np.concatenate([[False], db < np.percentile(db, 92) - 32, [False]])
    edges = np.flatnonzero(np.diff(quiet.astype(int)))
    return [(s * STEP, e * STEP) for s, e in zip(edges[::2], edges[1::2]) if (e - s) * STEP >= least]


def pitch(a, rate):
    """Hertz of each voiced frame, by autocorrelation."""
    n, out, db = int(rate * 0.04), [], level(a, rate)
    loud = np.percentile(db, 92) - 14
    for k in range(0, len(a) - n, n):
        s = a[k:k + n] - a[k:k + n].mean()
        if 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-6) < loud:
            continue
        c = np.correlate(s, s, "full")[n - 1:]
        lo, hi = rate // 400, rate // 70
        i = lo + int(np.argmax(c[lo:hi]))
        if c[i] > 0.55 * c[0]:
            out.append(rate / i)
    return np.array(out or [0.0])
