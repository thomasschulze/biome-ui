/**
 * three's shading language builds its types from strings, which for free-form sketch shaders costs more than it
 * finds. So its nodes are untyped here, and only here.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as tsl from 'three/tsl'

export type N = any
export const T = tsl as unknown as Record<string, any>

const { Fn, vec2, vec3, float, floor, fract, dot, mix, sin } = T

export const hash21: N = Fn(([p]: N[]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar()
  q.addAssign(dot(q, q.yzx.add(33.33)))
  return fract(q.x.add(q.y).mul(q.z))
})

export const noise2: N = Fn(([p]: N[]) => {
  const i = floor(p).toVar()
  const f = fract(p).toVar()
  const w = f.mul(f).mul(float(3).sub(f.mul(2))).toVar()
  return mix(
    mix(hash21(i), hash21(i.add(vec2(1, 0))), w.x),
    mix(hash21(i.add(vec2(0, 1))), hash21(i.add(vec2(1, 1))), w.x),
    w.y,
  )
})

export const fbm2: N = Fn(([p]: N[]) =>
  noise2(p).mul(0.55).add(noise2(p.mul(2.03).add(17.1)).mul(0.28)).add(noise2(p.mul(4.1).add(5.3)).mul(0.17)),
)

/** The bright net that moving water throws on the ground. */
export const caustic: N = Fn(([p, time]: N[]) => {
  const q = p.toVar()
  const sum = float(0).toVar()
  for (let i = 1; i <= 4; i++) {
    q.assign(
      p.add(vec2(sin(q.y.mul(1.9).add(time.mul(0.55)).add(i * 1.7)), sin(q.x.mul(2.1).sub(time.mul(0.45)).add(i * 2.3))).mul(0.75)),
    )
    const w = sin(q.x.mul(1.35).add(i)).add(sin(q.y.mul(1.5).sub(i))).abs()
    sum.addAssign(float(0.055).div(w.add(0.045)))
  }
  return sum.mul(0.25).pow(1.5).min(3)
})
