/**
 * One small repeating picture that every surface samples, so the shader does
 * not have to compute noise for each pixel.
 *
 * red: soft cloud, green: distance to the nearest cell wall, blue: another cloud, alpha: fine grain
 */
export const TISSUE_SIZE = 256

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const wrap = (i: number, n: number) => ((i % n) + n) % n
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Value noise that repeats after `n` cells. `u` and `v` run from 0 to 1. */
const cloud = (u: number, v: number, n: number, seed: number): number => {
  const x = u * n
  const y = v * n
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const at = (i: number, j: number) => hash(wrap(xi + i, n), wrap(yi + j, n), seed)
  const fx = ease(x - xi)
  const fy = ease(y - yi)
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx
  const low = at(0, 1) + (at(1, 1) - at(0, 1)) * fx
  return top + (low - top) * fy
}

const layered = (u: number, v: number, n: number, octaves: number, seed: number): number => {
  let sum = 0
  let weight = 0
  for (let o = 0, a = 1; o < octaves; o++, a /= 2) {
    sum += a * cloud(u, v, n * 2 ** o, seed + o)
    weight += a
  }
  return sum / weight
}

/** 0 on the wall between two cells, rising towards their middle. */
const cells = (u: number, v: number, n: number): number => {
  const x = u * n
  const y = v * n
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  let near = 9
  let next = 9
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(xi + i, n)
      const cy = wrap(yi + j, n)
      const d = Math.hypot(xi + i + hash(cx, cy, 71) - x, yi + j + hash(cx, cy, 72) - y)
      if (d < near) [near, next] = [d, near]
      else if (d < next) next = d
    }
  return Math.min(1, (next - near) * 2)
}

export const growTissue = (size = TISSUE_SIZE): Uint8Array<ArrayBuffer> => {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const i = (y * size + x) * 4
      data[i] = 255 * layered(u, v, 5, 4, 1)
      data[i + 1] = 255 * cells(u, v, 9)
      data[i + 2] = 255 * layered(u, v, 4, 3, 40)
      data[i + 3] = 255 * hash(x, y, 90)
    }
  return data
}
