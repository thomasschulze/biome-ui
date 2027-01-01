/**
 * The stream: its shape as a distance field, and the light that comes through it. Shape and light use the same curve
 * and thickness, so the bright net on the table always belongs to the water above it.
 */
import { uniformArray } from 'three/tsl'
import { Vector4 } from 'three/webgpu'
import { TABLE } from '../room/places.ts'
import { now } from '../story/story.ts'
import { T, type N } from '../tsl.ts'
import { ASIDE, CAST, DEPTH, EVENTS, HALF, HEIGHT, inBeam, RAIN, SEED, SUN, xOf } from './day.ts'
import { tides } from './director.ts'
import { RINGS } from './weather.ts'

const { Fn, Loop, vec2, vec3, vec4, float, mix, smoothstep, sin, cos, length, max, min, abs, dot, exp } = T

const life = now.life
const open = tides.day.node as N
const rain = tides.rain.node as N

export const DROPS = 9
/** Droplets beside the stream: place and radius. A negative radius is no droplet yet. */
export const drops = Array.from({ length: DROPS }, () => new Vector4(0, 0, 0, -1))
const dropNodes = uniformArray(drops, 'vec4') as N

/** Rings where drops have landed: place (x, z), age in seconds and height. */
export const rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, 9, 0))
const ringNodes = uniformArray(rings, 'vec4') as N
/** How much they tilt the skin of the water: a few short waves that run outwards and die away. */
export const rippled: N = Fn(([p]: N[]) => {
  const tilt = vec2(0).toVar()
  Loop(RINGS, ({ i }: { i: N }) => {
    const r = ringNodes.element(i)
    const way = p.xz.sub(r.xy).toVar()
    const d = length(way).max(0.0005).toVar()
    const off = d.sub(r.z.mul(0.17)).toVar()
    const wave = sin(off.mul(820)).mul(exp(off.div(0.0058).pow(2).negate())).mul(r.w)
    tilt.addAssign(way.div(d).mul(wave))
  })
  return tilt
})

const bump = (x: N, at: number, wide: number): N => x.sub(at).div(wide).pow(2).negate().exp()
/** Where the rain falls now, and how much is left of it. */
export const rainAt = float(RAIN).add(tides.dry.node.mul(ASIDE)) as N
export const wet = rain.mul(tides.dry.node.mul(0.45).oneMinus()) as N
export const storm = (x: N): N => x.sub(rainAt).div(0.115).pow(2).negate().exp().mul(wet)

/** Height and depth of the middle of the stream. It rises out of the light on the table. */
const middle = (x: N): N => {
  const up = smoothstep(0, 0.4, open)
  return vec2(
    mix(float(TABLE.y + 0.004), float(HEIGHT), up).add(sin(x.mul(4).add(life.mul(0.7))).mul(0.014).add(sin(x.mul(9.3).sub(life)).mul(0.006)).mul(up)),
    float(DEPTH).add(sin(x.mul(3.1).add(1).add(life.mul(0.3))).mul(0.03).mul(open)).add(up.oneMinus().mul(CAST.z - DEPTH)),
  )
}

const left = mix(float(SEED - 0.02), float(-HALF), open)
const right = mix(float(SEED + 0.02), float(HALF), open)

const thick = (x: N): N => {
  // Waves of thickness run through it with the day, from morning to evening; between them it is thin.
  const slow = sin(x.mul(13).sub(life.mul(0.9)).add(sin(x.mul(5.3).add(life.mul(0.31))).mul(1.4)))
  let r: N = float(0.0235).add(slow.mul(0.0062)).add(sin(x.mul(29).sub(life.mul(2.1))).mul(0.0030)).add(sin(x.mul(52).sub(life.mul(3.3)).add(slow)).mul(0.0016))
  for (const e of EVENTS) r = r.add(bump(x, xOf(e.hour), e.r * 1.15).mul(e.r - 0.022).mul(smoothstep(0.35, 0.95, open)))
  // The ends run out into a thread with beads on it.
  const end = min(x.sub(left), right.sub(x)).max(0).toVar()
  const body = smoothstep(0, 0.30, end.add(slow.mul(0.03)))
  const bead = sin(end.mul(74).add(life.mul(1.2))).mul(0.5).add(0.5).pow(3).mul(0.0042)
  return r.mul(body.mul(0.95)).add(float(0.0022).add(bead).mul(body.oneMinus())).mul(smoothstep(0, 0.02, end)).mul(smoothstep(0, 0.12, open))
}

const smin = (a: N, b: N, k: number): N => {
  const h = max(float(k).sub(abs(a.sub(b))), 0).div(k)
  return min(a, b).sub(h.mul(h).mul(k * 0.25))
}

/** Metres from a point to the skin of the water, negative inside. */
export const distance: N = Fn(([p]: N[]) => {
  const x = p.x.clamp(left, right).toVar()
  const c = middle(x).toVar()
  const q = vec3(p.x.sub(x), p.y.sub(c.x), p.z.sub(c.y).mul(0.82)).toVar()
  const s = storm(x).toVar()
  const d = length(q).sub(thick(x)).toVar()
  // Small waves that run along; where it rains they are short, steep and restless.
  const slow = sin(p.x.mul(47).sub(life.mul(2.1)).add(sin(p.z.mul(40).add(life)).mul(1.3)).add(p.y.mul(22)))
  const quick = sin(p.x.mul(171).add(life.mul(9)).add(sin(p.z.mul(120).sub(life.mul(5))).mul(1.6))).mul(sin(p.y.mul(150).add(p.z.mul(133)).sub(life.mul(8))))
  d.subAssign(slow.mul(0.0014).add(sin(p.x.mul(83).sub(life.mul(3.7)).add(p.z.mul(70))).mul(0.0007)).mul(smoothstep(0.008, 0.025, thick(x))).add(quick.mul(s).mul(0.0007)))
  for (let i = 0; i < DROPS; i++) {
    const b = dropNodes.element(i)
    d.assign(smin(d, length(p.sub(b.xyz)).sub(b.w), 0.02))
  }
  return d
})

const WAVES = [
  [1.0, 0.25, 0.9, 0.0],
  [-0.62, 0.86, 1.15, 1.7],
  [0.38, -1.12, 0.8, 4.1],
  [1.31, 0.74, 1.4, 2.6],
  [-1.22, -0.93, 1.25, 5.2],
  [0.2, 1.75, 1.6, 3.3],
] as const

/**
 * The bright net under moving water. A wavy surface bends light aside by its slope; where neighbouring rays meet, the
 * mapping folds and the light is bright. That fold is the determinant below.
 */
export const net: N = Fn(([p, t]: N[]) => {
  const q = p.add(vec2(sin(p.y.mul(0.37).add(t.mul(0.21))), sin(p.x.mul(0.43).sub(t.mul(0.17)))).mul(1.1)).toVar()
  const xx = float(0).toVar()
  const yy = float(0).toVar()
  const xy = float(0).toVar()
  for (const [kx, ky, w, o] of WAVES) {
    const h = cos(q.x.mul(kx).add(q.y.mul(ky)).add(t.mul(w)).add(o)).mul(0.40)
    xx.addAssign(h.mul(kx * kx))
    yy.addAssign(h.mul(ky * ky))
    xy.addAssign(h.mul(kx * ky))
  }
  const fold = xx.add(1).mul(yy.add(1)).sub(xy.mul(xy))
  return float(0.30).div(abs(fold).add(0.16)).mul(1.1).min(2.6)
})

/** What the water does to the sun on the table: x takes light away (0 to 1), yzw is the light it gathers. */
export const cast: N = Fn(([p]: N[]) => {
  const sun = inBeam(p, 0.02).mul(0.94).add(0.06).toVar()
  const c0 = middle(p.x).x.sub(TABLE.y).toVar()
  // From the table back up along the sun to the stream.
  const x = p.x.add(c0.mul(SUN.x / SUN.y)).toVar()
  const c = middle(x).toVar()
  const w = thick(x).mul(1.5).add(0.0004).toVar()
  const u = p.z.sub(c.y.add(c0.mul(-SUN.z / SUN.y))).toVar()
  const s = storm(x).toVar()
  const k = u.div(w).add(sin(p.x.mul(31).add(life.mul(0.9))).mul(0.16)).toVar()
  const size = smoothstep(0.002, 0.02, w).toVar()
  const near = smoothstep(1.5, 0.75, abs(k)).toVar()
  const mesh = mix(net(p.xz.mul(vec2(44, 60)), life.mul(1.25)), net(p.xz.mul(95), life.mul(4)), s.mul(0.8)).toVar()
  const focus = exp(k.div(0.24).pow(2).negate()).mul(1.5).mul(sin(p.x.mul(53).sub(life.mul(1.6))).mul(0.3).add(0.8))
  const rim = exp(abs(k).sub(1.3).div(0.2).pow(2).negate()).mul(0.35)
  const spill = exp(k.div(2.6).pow(2).negate()).mul(mesh).mul(0.42)
  const bright = focus.add(rim).add(near.mul(mesh).mul(1.25)).add(spill).mul(size).mul(s.mul(0.72).oneMinus()).toVar()
  // Noon: a full round of water gathers the sun to one point.
  const noon = length(vec2(x.sub(xOf(12)), u.mul(0.8))).toVar()
  const heart = exp(noon.div(0.020).pow(2).negate()).mul(2.2).add(exp(noon.div(0.085).pow(2).negate()).mul(mesh.mul(0.5).add(0.75))).mul(smoothstep(0.6, 1, open)).toVar()
  const cloud = exp(length(vec2(x.sub(rainAt).div(0.19), p.z.sub(CAST.z + 0.01).div(0.17))).pow(2).negate()).mul(wet).mul(0.72)
  // The sun of the day is strongest at noon; morning and evening are quieter.
  const quiet = exp(length(vec2(x.sub(xOf(12)).div(0.17), p.z.sub(CAST.z + 0.03).div(0.17))).pow(2).negate()).oneMinus().mul(0.40).mul(smoothstep(0.4, 1, open))
  const dark = max(near.mul(0.72).mul(size).mul(heart.mul(0.8).oneMinus().max(0)), max(cloud, quiet)).toVar()
  for (let i = 0; i < DROPS; i++) {
    const b = dropNodes.element(i)
    const h = b.y.sub(TABLE.y)
    const o = length(p.xz.sub(vec2(b.x.sub(h.mul(SUN.x / SUN.y)), b.z.sub(h.mul(SUN.z / SUN.y)))).mul(vec2(1, 0.7))).div(max(b.w, 0.0005)).toVar()
    const on = smoothstep(0.001, 0.006, b.w).mul(smoothstep(0.30, 0.19, h))
    dark.assign(max(dark, smoothstep(1.4, 0.8, o).mul(0.5).mul(on)))
    bright.addAssign(exp(o.div(0.4).pow(2).negate()).mul(1.1).mul(on))
  }
  const light = vec3(0.98, 0.95, 0.90).mul(bright).add(vec3(1, 0.88, 0.66).mul(heart)).mul(sun)
  return vec4(dark.mul(mix(sun, float(1), s)), light.mul(1.3))
})

export const sunward = (d: N): N => max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0)
