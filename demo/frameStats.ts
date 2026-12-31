export interface FrameStats {
  fps: number
  /** Milliseconds between two frames. */
  median: number
  p95: number
}

export const summarise = (intervals: readonly number[]): FrameStats | null => {
  const sorted = intervals.toSorted((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  if (sorted.length === 0) return null
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length
  return { fps: 1000 / mean, median: at(0.5), p95: at(0.95) }
}
