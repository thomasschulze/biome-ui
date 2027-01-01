/**
 * The window: the land outside with the weather of the hour over it, curtains of rain, and the water on its pane.
 * The land is a photograph taken under an even sky (scripts/room/land.py), so sun and cloud shadow are laid over it here.
 */
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { ClampToEdgeWrapping, LinearMipmapLinearFilter, MeshBasicNodeMaterial, NoColorSpace, PlaneGeometry, TextureLoader, type Texture, type WebGPURenderer } from 'three/webgpu'
import { film } from '../parts/Film.tsx'
import { directionTo } from '../room/light.ts'
import { now } from '../story/story.ts'
import { hash21, noise2, T, type N } from '../tsl.ts'
import { haze, lit, outward, Sky, ZOOM } from './clouds.ts'
import { tides } from './director.ts'
import { hours, NOW, sky } from './hours.ts'
import { LEVELS, sharpness, type Quality } from './quality.ts'
import { write } from './written.ts'

const { Fn, If, vec2, vec3, vec4, float, mix, smoothstep, sin, atan, asin, dot, exp, floor, fract, length, max, step, texture, positionWorld } = T

const life = now.life as N
const deg = 180 / Math.PI
/** The glass: between the bars of the frame, metres. */
const GLASS = { x: 0.15, y: 1.5, z: -4.032, wide: 1.5, high: 1.32 }
const FAR = 4.03
/** What land.py cut out, in degrees of the world, and the brightest light it holds. */
const LAND = { left: -26, right: 26, down: -13, up: 12, peak: 0.6, middle: 2 }

/** Water on the pane. Gives how it bends the view (degrees), how much of the pane it covers, and how dark its rim is. */
const water = (close: N, px: N): N =>
  Fn(([q]: N[]) => {
    const bend = vec2(0).toVar()
    const over = float(0).toVar()
    const rim = float(0).toVar()
    // Drops that sit: each has its size and its moment to come and to dry.
    const sit = (cell: number, least: number, most: number, seed: number, much: N) => {
      const g = q.div(cell).add(seed).toVar()
      const id = floor(g).toVar()
      const [a, b, c] = [hash21(id.add(seed)).toVar(), hash21(id.add(seed + 31.7)).toVar(), hash21(id.add(seed + 77.3)).toVar()]
      const r = mix(float(least), float(most), c.mul(c)).mul(smoothstep(a, a.add(0.25), much)).toVar()
      const room = float(0.5).sub(r.div(cell)).max(0)
      const way = fract(g).sub(0.5).sub(vec2(b, hash21(id.add(seed + 9.1))).sub(0.5).mul(2).mul(room)).mul(cell).toVar()
      // Not round: the weight of the water pulls them down, and the glass holds them unevenly.
      way.y.mulAssign(way.y.greaterThan(0).select(0.72, 1))
      way.x.mulAssign(float(1).add(way.y.div(r.max(0.0002)).mul(0.16)))
      const wob = sin(atan(way.y, way.x).mul(3).add(b.mul(40))).mul(0.07).add(1)
      const d = length(way).div(r.mul(wob).max(0.0002)).toVar()
      If(d.lessThan(1).and(r.greaterThan(0.0004)), () => {
        bend.assign(way.div(r).mul(d.mul(d).mul(0.6).add(0.55)).mul(-17))
        over.assign(smoothstep(1, 0.86, d).mul(smoothstep(0.4, 3, r.mul(px))))
        rim.assign(smoothstep(0.62, 1, d))
      })
    }
    // Close up there are also very small ones, which from the chair are finer than a pixel.
    If(close.greaterThan(0.01), () => {
      sit(0.0058, 0.0006, 0.0022, 3, sky.wet.mul(0.95).mul(close))
    })
    sit(0.0135, 0.0016, 0.0052, 11, sky.wet.mul(0.85))
    sit(0.034, 0.0035, 0.0085, 23, sky.wet.mul(0.62).sub(0.05))
    // Drops that run: they wait, let go, and leave a wet path with small drops in it.
    const run = (wide: number, seed: number, much: N) => {
      const lane = floor(q.x.div(wide)).toVar()
      const a = hash21(vec2(lane, seed)).toVar()
      const b = hash21(vec2(lane, seed + 5)).toVar()
      If(a.lessThan(much), () => {
        const tall = 1.75
        const clock = life.mul(b.mul(0.10).add(0.10)).add(a.mul(17)).toVar()
        const turn = floor(clock)
        const k = fract(clock).toVar()
        const fall = k.add(sin(k.mul(21).add(b.mul(9))).mul(0.030)).add(sin(k.mul(47).add(a.mul(30))).mul(0.008))
        const head = float(GLASS.y + GLASS.high / 2 + 0.05).sub(fall.mul(tall)).toVar()
        const path = (y: N) => lane.add(0.5).add(noise2(vec2(y.mul(11), turn.mul(7.3).add(lane))).sub(0.5).mul(0.62)).add(noise2(vec2(y.mul(47), lane)).sub(0.5).mul(0.12)).mul(wide)
        const up = q.y.sub(head).toVar()
        const x = q.x.sub(path(q.y)).toVar()
        const size = mix(float(0.0038), float(0.0062), b).toVar()
        // The head, long and heavy at its foot.
        const way = vec2(x, up.greaterThan(0).select(up.mul(0.42), up)).toVar()
        const d = length(way).div(size).toVar()
        If(d.lessThan(1), () => {
          bend.assign(way.div(size).mul(-17))
          over.assign(smoothstep(1, 0.86, d).mul(smoothstep(0.4, 3, size.mul(px))))
          rim.assign(smoothstep(0.6, 1, d))
        }).ElseIf(up.greaterThan(0).and(up.lessThan(0.55)), () => {
          const thin = size.mul(mix(float(0.62), float(0.25), up.div(0.55))).mul(noise2(vec2(q.y.mul(90), lane)).mul(0.7).add(0.6)).toVar()
          const e = x.div(thin).toVar()
          If(e.abs().lessThan(1), () => {
            const there = smoothstep(0.55, 0.30, up).mul(smoothstep(1, 0.7, e.abs())).mul(smoothstep(0.2, 2, thin.mul(px))).toVar()
            bend.assign(mix(bend, vec2(e.mul(-9), noise2(vec2(q.y.mul(60), 3)).sub(0.5).mul(5)), there))
            over.assign(max(over, there))
            rim.assign(mix(rim, smoothstep(0.5, 1, e.abs()).mul(0.6), there))
          })
        })
      })
    }
    run(0.062, 1, sky.rain.mul(0.75))
    run(0.041, 2, sky.rain.mul(0.5))
    return vec4(bend, over, rim)
  })

/** The land, the sky and the rain between them, for a direction in degrees from the eyes. */
const outside = (world: Sky, land: Texture, far: Texture): N =>
  Fn(([at, blur]: N[]) => {
    const v = outward(at).toVar()
    const s = world.seen(at, blur).toVar()
    const c = s.rgb.toVar()
    const toSun = dot(v, sky.sun).toVar()
    // The sun itself, as far as the clouds let it through.
    const off = length(at.mul(ZOOM).sub(sky.place)).toVar()
    c.addAssign(sky.colour.mul(smoothstep(0.62, 0.50, off).mul(14).add(exp(off.mul(-1.1)).mul(1.4))).mul(s.a.pow(2)).mul(sky.shine))
    const q = at.sub(vec2(LAND.middle, 0)).mul(ZOOM).sub(vec2(LAND.left, LAND.down)).div(vec2(LAND.right - LAND.left, LAND.up - LAND.down)).clamp(0.002, 0.998).toVar()
    const grey = texture(far, q).level(blur).r.toVar()
    const metres = float(2).pow(grey.min(0.75).div(0.075)).mul(5).toVar()
    const isLand = smoothstep(0.97, 0.80, grey).toVar()
    If(isLand.greaterThan(0.003), () => {
      const colour = texture(land, q).level(blur).rgb.pow(2.2).mul(LAND.peak).toVar()
      const sun = lit(v.mul(metres.mul(0.001))).mul(sky.shine.mul(0.75).add(smoothstep(0.95, 0.6, sky.clouds).mul(0.25))).toVar()
      // Against a low sun the leaves glow at their edges and the rest is long shadow.
      const warm = sky.colour.mul(mix(float(3.1), float(2.0), sky.late))
      const sheer = mix(vec3(0.92, 1.03, 1.18), vec3(0.52, 0.52, 0.60), sky.late).mul(mix(float(1.5), float(1.02), smoothstep(0.5, 1, sky.clouds))).mul(sky.rain.mul(0.25).oneMinus())
      const g = colour.mul(sheer.add(warm.mul(sun).mul(mix(float(1), smoothstep(0.02, 0.16, colour.g).mul(1.2), sky.late))))
      g.mulAssign(mix(vec3(1), vec3(0.86, 0.64, 0.42), sky.late))
      // Wet grass is darker and greener.
      g.mulAssign(mix(vec3(1), vec3(0.80, 0.92, 0.78), sky.wet.mul(0.8)))
      const clear = mix(float(17000), float(1500), sky.rain.mul(0.9).add(sky.veil.mul(0.1)))
      const through = exp(metres.negate().div(clear))
      const glow = sky.colour.mul(max(toSun, 0).pow(30)).mul(sky.shine).mul(sky.late).mul(0.5)
      c.assign(mix(c, mix(haze.add(glow).mul(0.86), g, through), isLand))
    }).Else(() => {
      metres.assign(9000)
    })
    // Curtains under the clouds, one behind the other, each before what is further away.
    If(sky.veil.greaterThan(0.01), () => {
      const wet = vec3(0.33, 0.38, 0.43).mul(sky.rain.mul(0.28).oneMinus())
      for (const [away, wide, fast, seed, strong] of [[3600, 0.34, 0.9, 3, 0.95], [900, 0.20, 1.6, 17, 0.75], [260, 0.13, 3.2, 41, 0.42]] as const) {
        // Slanted by the wind, torn at the sides, denser where the cloud hangs lowest.
        const x = at.x.add(at.y.mul(0.16)).mul(wide).add(sky.drift.mul(fast)).add(seed).toVar()
        const sheet = noise2(vec2(x, life.mul(0.03).add(seed))).mul(0.66).add(noise2(vec2(x.mul(3.1), at.y.mul(0.05).add(life.mul(0.07)))).mul(0.34))
        const some = smoothstep(mix(float(0.66), float(0.12), sky.veil), mix(float(0.95), float(0.72), sky.veil), sheet)
        const threads = noise2(vec2(x.mul(26), at.y.mul(0.22).add(life.mul(fast * 0.8)))).mul(0.3).add(0.85)
        const before = smoothstep(away * 0.55, away * 1.3, metres)
        const fades = smoothstep(21, 7, at.y)
        c.assign(mix(c, wet.mul(at.y.mul(0.018).add(1)), some.mul(threads).mul(before).mul(fades).mul(strong).mul(smoothstep(0, 0.5, sky.veil)).clamp(0, 0.93)))
      }
    })
    return c
  })

/** Single drops just outside: what the eye sees of them is a short fine line. */
const streaks: N = Fn(([at]: N[]) => {
  const sum = float(0).toVar()
  for (const [wide, tall, fast, seed, much] of [[0.055, 3.4, 52, 5, 0.22], [0.034, 2.0, 34, 19, 0.30]] as const) {
    const x = at.x.add(at.y.mul(0.07)).div(wide).toVar()
    const lane = floor(x).toVar()
    const y = at.y.add(life.mul(fast)).div(tall).add(hash21(vec2(lane, seed)).mul(61)).toVar()
    const there = step(hash21(vec2(lane, floor(y).add(seed))), sky.rain.mul(much))
    const e = fract(x).sub(0.5).abs()
    sum.addAssign(there.mul(smoothstep(0.34, 0.08, e)).mul(smoothstep(0, 0.35, fract(y))).mul(smoothstep(1, 0.65, fract(y))))
  }
  return sum
})

export const Window = ({ quality }: { quality: Quality }) => {
  const renderer = useThree((s) => s.renderer) as unknown as WebGPURenderer
  const base = import.meta.env.BASE_URL
  const maps = useLoader(TextureLoader, ['land', 'far'].map((n) => `${base}room/b_${n}.webp`)) as Texture[]
  const level = LEVELS[quality]
  const world = useMemo(() => new Sky(level.sky, level.follow), [level])
  useEffect(() => () => world.dispose(), [world])
  const { pane, material } = useMemo(() => {
    const [land, far] = maps as [Texture, Texture]
    for (const m of maps) {
      m.colorSpace = NoColorSpace
      m.wrapS = m.wrapT = ClampToEdgeWrapping
      m.minFilter = LinearMipmapLinearFilter
      m.needsUpdate = true
    }
    const pane = new PlaneGeometry(GLASS.wide, GLASS.high)
    const material = new MeshBasicNodeMaterial()
    material.colorNode = Fn(() => {
      const p = positionWorld
      const v = directionTo(p).toVar()
      const at = vec2(atan(v.x, v.z.negate()), asin(v.y)).mul(deg).toVar()
      const bend = vec2(0).toVar()
      const over = float(0).toVar()
      const rim = float(0).toVar()
      If(sky.wet.greaterThan(0.01), () => {
        // Pixels for a metre of glass: with too few of them, small drops would only flicker.
        const px = sharpness.mul(1 / FAR).toVar()
        const close = smoothstep(350, 1100, px)
        const w = water(close, px)(p.xy).toVar()
        bend.assign(w.xy)
        over.assign(w.z)
        rim.assign(w.w)
        // Between the drops a thin film lets everything swim a little.
        const film = vec2(noise2(p.xy.mul(vec2(60, 24)).add(vec2(0, life.mul(0.5)))), noise2(p.xy.mul(vec2(52, 30)).add(vec2(9, life.mul(0.4))))).sub(0.5)
        bend.assign(mix(film.mul(sky.rain.mul(0.9)), bend, over))
      })
      const to = at.add(bend).toVar()
      const c = outside(world, land, far)(to, over.mul(1.6).add(sky.rain.mul(0.8))).toVar()
      // Light is lost at the rim of a drop, and its body gathers the sky.
      c.mulAssign(rim.mul(rim).mul(0.62).mul(over).oneMinus())
      c.mulAssign(over.mul(0.12).add(1))
      If(sky.rain.greaterThan(0.01), () => {
        c.assign(mix(c, vec3(0.60, 0.65, 0.70), streaks(at).mul(mix(float(0.04), float(0.10), smoothstep(1500, 700, sharpness.div(FAR)))).mul(over.oneMinus()).clamp(0, 0.4)))
      })
      // Who looks out gets used to the light there; from the room it is dazzling.
      c.mulAssign(mix(float(1.30), float(0.98), sky.used))
      return c.div(c.mul(0.42).add(1)).mul(1.38)
    })()
    return { pane, material }
  }, [maps, world])
  useEffect(() => () => material.dispose(), [material])
  useFrame(
    () => {
      const busy = film.time !== null || tides.window.raw > 0 || hours.hour !== NOW
      write()
      world.draw(renderer, busy ? level.skyEvery : level.skyEvery * 14)
    },
    // After the director has moved the hour, before the picture is drawn.
    { phase: 'update' },
  )
  return <mesh geometry={pane} material={material} position={[GLASS.x, GLASS.y, GLASS.z]} renderOrder={-1} />
}
