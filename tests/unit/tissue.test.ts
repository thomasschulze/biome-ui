import { expect, it } from 'vitest'
import { summarise } from '../../demo/frameStats.ts'
import { growTissue } from '../../src/surface/tissue.ts'

it('repeats without a seam', () => {
  const size = 128
  const data = growTissue(size)
  const step = (channel: number, x0: number, x1: number) => {
    let sum = 0
    for (let y = 0; y < size; y++) sum += Math.abs(data[(y * size + x0) * 4 + channel]! - data[(y * size + x1) * 4 + channel]!)
    return sum / size
  }
  // red, green and blue; alpha is grain and jumps everywhere
  for (const channel of [0, 1, 2]) {
    let widest = 0
    for (let x = 1; x < size; x++) widest = Math.max(widest, step(channel, x - 1, x))
    expect(step(channel, size - 1, 0)).toBeLessThanOrEqual(widest * 1.2)
  }
})

it('sums up frame times', () => {
  expect(summarise([])).toBeNull()
  expect(summarise([10, 10, 10, 10, 60])).toEqual({ fps: 50, median: 10, p95: 60 })
})
