/**
 * Sketch C, "Materie": nothing is laid over the room. Its things change: the table top swells into the day, the
 * shade of the lamp folds, the plaster behind it breathes, the boards lift along the way to the door.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { LatheGeometry, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, Vector2, type Mesh } from 'three/webgpu'
import { onWay } from '../parts/way.ts'
import { Rain } from '../parts/Rain.tsx'
import { printed } from '../parts/print.ts'
import { lit, mirrored } from '../parts/surface.ts'
import { directionTo, useLight, type Light } from '../room/light.ts'
import { BULB, LAMP, TABLE, WINDOW } from '../room/places.ts'
import { KIND, Room, type Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { fbm2, hash21, noise2, T, type N } from '../tsl.ts'

const { Fn, vec2, vec3, float, mix, smoothstep, positionWorld, positionLocal, normalLocal, sin, cos, dot, normalize, cameraPosition, atan, fract, floor, length, max, reflect, varying } = T

const FONT = '400 SIZE Marcellus'
const value = (n: { value: unknown }) => n.value as number
const xOf = (hour: number) => ((hour - 14) / 6) * 0.68
const RAIN = { x: xOf(15.3), z: -1.60 }

const hollow: [number, number] = [0.105, 0.15]

const EVENTS = [
  { hour: 9.5, text: '9:30\nZahnarzt' },
  { hour: 12, text: '12 Uhr\nEssen mit Anna' },
  { hour: 15.3, text: '15 Uhr\nBesprechung' },
]
const leaveX = float(xOf(14.35)).add(now.earlier.mul(xOf(13.25) - xOf(14.35)))

const bump = (d: N, w: number | N): N => d.div(w).pow(2).negate().exp()

/** The table top as a country: how high it stands at a place, in metres. */
const land: N = Fn(([q]: N[]) => {
  const reach = now.day.clamp(0, 1.15)
  const x = q.x
  const z = q.y
  // It swells out of the knot in the wood, where the assistant lives.
  const from = length(q.sub(vec2(RAIN.x, RAIN.z)))
  const swell = smoothstep(from.mul(0.75), from.mul(0.75).add(0.35), reach.mul(1.05)).mul(reach)
  const edge = smoothstep(0.77, 0.60, x.abs()).mul(smoothstep(-1.955, -1.85, z)).mul(smoothstep(-1.36, -1.50, z))
  const ridge = z.add(1.70).add(sin(x.mul(5.2)).mul(0.03))
  const morning = bump(x.sub(xOf(9.3)), 0.13).mul(0.055)
  const noon = bump(x.sub(xOf(12.2)), 0.17).mul(0.165)
  const evening = bump(x.sub(xOf(18)), 0.16).mul(0.075)
  const folds = fbm2(q.mul(vec2(9, 13))).sub(0.42)
  const hills = morning.add(noon).add(evening).add(0.022).mul(bump(ridge, 0.125)).mul(float(1).add(folds.mul(0.95)))
  // The rain has worn a hollow into the afternoon.
  const d = length(vec2(x.sub(RAIN.x), z.sub(RAIN.z).mul(1.15)))
  const bowl = bump(d.sub(0.155), 0.045).mul(0.040).mul(float(1).add(folds.mul(0.6))).mul(now.rain)
  const inside = smoothstep(0.15, 0.09, d).mul(now.rain)
  const rest = bump(from, 0.062).mul(0.021).add(bump(from.sub(fract(now.life.mul(0.28)).mul(0.24)), 0.016).mul(0.0055).mul(float(1).sub(fract(now.life.mul(0.28))))).mul(sin(now.life.mul(1.5)).mul(0.35).add(0.75)).mul(float(1).sub(reach.min(1)))
  let h: N = hills.mul(float(1).sub(inside.mul(0.95))).add(bowl).mul(edge).mul(swell)
  // The path of the person: a groove that leads out of the hollow.
  const groove = bump(z.add(1.475), 0.012).mul(smoothstep(-0.01, 0.02, x.sub(leaveX))).mul(smoothstep(0.02, 0, x.sub(RAIN.x)))
  h = h.sub(groove.mul(0.012).mul(now.warn))
  return h.add(rest).max(0)
})

/** The boards of the floor, lifted along the way as by a root growing under them. */
const root: N = Fn(([q]: N[]) => {
  const way = onWay(vec3(q.x, 0, q.y))
  const wide = float(0.10).add(sin(way.s.mul(21)).mul(0.014))
  const body = bump(way.off, wide)
  const fibre = sin(way.off.mul(250).add(noise2(vec2(way.s.mul(16), way.off.mul(20))).mul(9))).mul(0.5).add(0.5)
  const wave = sin(way.s.mul(26).sub(now.life.mul(3.2))).mul(0.18).add(1)
  return body.mul(float(0.050).mul(wave).add(fibre.mul(0.0065))).mul(way.there.add(way.head.mul(0.7)).min(1.3))
})

/** Wood that has moved: the light it had when it lay flat, bent by how it stands now. */
const relief = (light: Light, ground: number, height: N, step: number, colour: (q: N, h: N, c: N, n: N) => N) => {
  const m = new MeshBasicNodeMaterial()
  const flat = varying(positionLocal.xz)
  m.positionNode = vec3(positionLocal.x, height(positionLocal.xz).add(ground), positionLocal.z)
  const h = height(flat).toVar()
  const e = float(step)
  const n = normalize(vec3(h.sub(height(flat.add(vec2(e, 0)))), e, h.sub(height(flat.add(vec2(0, e)))))).toVar()
  const p = vec3(flat.x, ground, flat.y)
  const dir = directionTo(p)
  const w = normalize(vec3(WINDOW.x, WINDOW.y, WINDOW.z).sub(p)).toVar()
  const l = normalize(vec3(BULB.x, BULB.y + 0.1, BULB.z).sub(p)).toVar()
  // Its own shadows: is there land between here and the window?
  let dark: N = float(0)
  for (let i = 1; i <= 7; i++) {
    const s = i * 0.022
    dark = dark.max(height(flat.add(w.xz.mul(s))).sub(h).sub(w.y.mul(s)).mul(28))
  }
  const sunlit = float(1).sub(dark.clamp(0, 1).mul(0.75))
  const side = (d: N) => max(dot(n, d), 0).div(d.y.max(0.2))
  const day = light.day(dir).mul(side(w).mul(0.70).add(0.16).mul(sunlit).add(max(dot(n, normalize(vec3(-0.35, 0.5, 0.8))), 0).mul(0.62)))
  const lamp = light.lamp(dir).mul(side(l).mul(0.80).add(0.35))
  const all = day.add(lamp)
  m.colorNode = vec3(colour(flat, h, all.div(all.div(1.8).add(1)).mul(1.15), n))
  return m
}

const Table = ({ light }: { light: Light }) => {
  const { g, m } = useMemo(() => {
    const g = new PlaneGeometry(1.55, 0.835, 430, 240)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0, (TABLE.near + TABLE.far) / 2)
    const m = relief(light, TABLE.y + 0.0012, land, 0.0022, (q, h, c, n) => {
      const reach = now.day.clamp(0, 1)
      // Cut through, the wood shows its years: one line for every few millimetres of height.
      const warp = noise2(q.mul(vec2(7, 30))).mul(0.0022)
      const year = h.add(warp).div(0.0058)
      const line = smoothstep(0.30, 0.02, fract(year).sub(0.5).abs()).mul(smoothstep(0.002, 0.008, h))
      const tone = hash21(vec2(floor(year), 3)).mul(0.5).add(0.72)
      let wood: N = c.mul(vec3(1.22, 1.02, 0.80)).mul(mix(float(1), tone, smoothstep(0.002, 0.01, h))).mul(float(1).sub(line.mul(0.5)))
      // The knot: rings that turn slowly, as an eye that is only half open.
      const k = q.sub(vec2(RAIN.x, RAIN.z))
      const r = length(k.mul(vec2(1, 1.25))).add(noise2(k.mul(30)).mul(0.006)).add(sin(atan(k.y, k.x).mul(3).add(now.life.mul(0.25))).mul(0.003))
      const rings = sin(r.mul(390).sub(now.life.mul(1.1))).mul(0.5).add(0.5)
      const knot = smoothstep(0.150, 0.03, r).mul(float(1).sub(reach.mul(0.9)))
      wood = wood.mul(float(1).sub(knot.mul(rings.mul(0.55).add(0.16)))).mul(float(1).sub(smoothstep(0.026, 0.018, r).mul(0.85).mul(float(1).sub(reach))))
      wood = wood.add(vec3(1.0, 0.45, 0.13).mul(bump(r.sub(0.0225), 0.0032)).mul(float(1).sub(reach)).mul(sin(now.life.mul(1.5)).mul(0.45).add(1.0)))
      // Wet wood is dark and mirrors the window.
      const d = length(vec2(q.x.sub(RAIN.x), q.y.sub(RAIN.z).mul(1.15))).add(fbm2(q.mul(22)).mul(0.05))
      const wet = smoothstep(0.255, 0.15, d).mul(now.rain).toVar()
      const cell = q.mul(105)
      const id = floor(cell)
      const o = fract(cell).sub(0.5).add(vec2(hash21(id), hash21(id.add(9))).sub(0.5).mul(0.5)).toVar()
      const size = hash21(id.add(3)).mul(0.36)
      const bead = smoothstep(size, size.mul(0.6), length(o)).mul(wet).mul(smoothstep(0.25, 0.6, hash21(id.add(17))))
      const p = positionWorld
      const v = normalize(p.sub(cameraPosition))
      const skin = normalize(n.add(vec3(o.x, 0, o.y).mul(bead).mul(2.4)))
      const mirror = light.seen(mirrored(reflect(v, skin)), float(2.5))
      wood = mix(wood, wood.mul(vec3(0.36, 0.38, 0.42)), wet).add(mirror.mul(wet).mul(bead.mul(0.42).add(0.10)))
      // Words are let into the wood in pale maple.
      const at = vec2(q.x, q.y.negate())
      const there = smoothstep(0.7, 1, now.day)
      const letters = (shift: N) => {
        let ink: N = printed(at, { text: 'Wie wird mein Tag?', font: FONT, x: 0, y: 1.30, size: 0.058, stretch: 1.75, shown: now.ask }, shift)
        for (const e of EVENTS) ink = ink.max(printed(at, { text: e.text, font: FONT, x: xOf(e.hour), y: 1.285, size: 0.037, stretch: 1.8, shown: there }, shift))
        ink = ink.max(printed(at, { text: 'Regen um drei. Zehn Minuten früher bleibst du trocken.', font: FONT, x: 0, y: 1.163, size: 0.031, stretch: 1.75, shown: now.warn }, shift))
        const early = smoothstep(0.5, 0.95, now.earlier)
        ink = ink.max(printed(at, { text: '14:30 los', font: FONT, x: leaveX, y: 1.415, size: 0.029, stretch: 1.8, shown: now.warn.mul(float(1).sub(smoothstep(0, 0.35, now.earlier))) }, shift))
        return ink.max(printed(at, { text: '14:20 los', font: FONT, x: leaveX, y: 1.415, size: 0.029, stretch: 1.8, shown: now.warn.mul(early) }, shift))
      }
      const ink = letters(vec2(0, 0)).toVar()
      const cut = letters(vec2(0.0012, 0.0028)).sub(ink).clamp(0, 1)
      const grey = dot(c, vec3(0.3, 0.5, 0.2))
      const maple = vec3(1.0, 0.80, 0.52).mul(grey.mul(2.6).add(0.30))
      return mix(wood.mul(float(1).sub(cut.mul(0.6))), maple, ink)
    })
    return { g, m }
  }, [light])
  return <mesh geometry={g} material={m} frustumCulled={false} />
}

/** Rain water in the hollow. */
const Pool = ({ light }: { light: Light }) => {
  const mesh = useRef<Mesh>(null)
  const { g, m } = useMemo(() => {
    const g = new PlaneGeometry(0.34, 0.30, 1, 1)
    g.rotateX(-Math.PI / 2)
    const m = new MeshBasicNodeMaterial({ transparent: true })
    const q = positionLocal.xz
    // Drops fall here and there; every one sends out a ring.
    let slope: N = vec2(0, 0)
    for (let i = 0; i < 7; i++) {
      const time = now.life.mul(0.9).add(i / 7)
      const id = floor(time)
      const age = fract(time)
      const c = vec2(hash21(vec2(id, i * 3.1)), hash21(vec2(id.add(40), i * 5.7))).sub(0.5).mul(vec2(0.22, 0.17))
      const d = q.sub(c)
      const r = length(d).add(0.0005)
      const ring = sin(r.sub(age.mul(0.10)).mul(520)).mul(bump(r.sub(age.mul(0.10)), 0.011)).mul(float(1).sub(age))
      slope = slope.add(d.div(r).mul(ring))
    }
    const v = normalize(positionWorld.sub(cameraPosition))
    const n = normalize(vec3(slope.x.mul(0.8), 1, slope.y.mul(0.8)))
    const back = reflect(v, n)
    const sky = light.seen(normalize(vec3(back.x, back.y.abs().mul(0.75), back.z)), float(1.5))
    const face = max(dot(n, v.negate()), 0)
    m.colorNode = vec3(vec3(0.010, 0.012, 0.014).add(sky.mul(float(0.34).add(float(1).sub(face).pow(3).mul(0.95)))))
    m.opacityNode = now.rain.mul(0.94).mul(smoothstep(0.142, 0.128, length(q.mul(vec2(1, 1.15)))))
    return { g, m }
  }, [light])
  useFrame(() => {
    if (!mesh.current) return
    mesh.current.visible = value(now.rain) > 0.01
    mesh.current.position.set(RAIN.x, TABLE.y + 0.0035 + 0.0125 * value(now.rain), RAIN.z)
  })
  return <mesh ref={mesh} geometry={g} material={m} frustumCulled={false} renderOrder={2} />
}

const ball = new SphereGeometry(1, 48, 36)

/** Knots of pale, polished wood that rise where something is planned; a small one is the person. */
const Stones = ({ light }: { light: Light }) => {
  const m = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    const grain = sin(positionLocal.y.mul(34).add(noise2(positionLocal.xz.mul(3)).mul(4))).mul(0.5).add(0.5)
    m.colorNode = vec3(lit(light, { base: mix(vec3(0.42, 0.25, 0.12), vec3(0.62, 0.42, 0.22), grain), rough: float(0.3), window: vec3(0.95, 0.78, 0.58), fill: vec3(0.12, 0.09, 0.07) }))
    return m
  }, [light])
  const stones = useRef<(Mesh | null)[]>([])
  useFrame(() => {
    const day = Math.max(0, value(now.day))
    EVENTS.forEach(({ hour }, i) => {
      const s = 0.034 * Math.min(1.1, Math.max(0.0001, day * 1.5 - 0.5))
      const inPool = i === 2
      stones.current[i]?.position.set(xOf(hour), TABLE.y + s * (inPool ? 0.5 : 0.25), inPool ? RAIN.z : -1.44)
      stones.current[i]?.scale.set(s, s * 0.85, s)
    })
    const s = Math.max(0.0001, 0.0135 * value(now.warn))
    stones.current[3]?.position.set(xOf(14.35) + (xOf(13.25) - xOf(14.35)) * value(now.earlier), TABLE.y + s, -1.475)
    stones.current[3]?.scale.setScalar(s)
    if (stones.current[3]) stones.current[3].rotation.z = value(now.earlier) * 9
  })
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(o) => void (stones.current[i] = o)} geometry={ball} material={m} frustumCulled={false} />
      ))}
    </>
  )
}

/** The shade itself is the control: its cloth folds, turns and opens downwards as the light gets warmer. */
const Shade = ({ light }: { light: Light }) => {
  const { g, m } = useMemo(() => {
    const profile = Array.from({ length: 49 }, (_, i) => new Vector2(0.195 - 0.055 * (i / 48) ** 1.3, 0.345 + (0.25 * i) / 48))
    const g = new LatheGeometry(profile, 360)
    g.translate(LAMP.x, LAMP.y, LAMP.z)
    const m = new MeshBasicNodeMaterial({ side: 2 })
    const p = positionLocal
    const o = p.sub(vec3(LAMP.x, 0, LAMP.z))
    const up = p.y.sub(LAMP.y + 0.345).div(0.25)
    const g1 = now.gaze.clamp(0, 1.1).max(now.warm.mul(float(1).sub(now.home)).mul(0.55))
    const angle = atan(o.x, o.z).add(up.mul(now.warm.mul(1.3).add(0.15)).mul(g1))
    const fold = cos(angle.mul(22))
    const flare = float(1).sub(up).pow(2).mul(0.16).mul(g1)
    const out = normalize(vec3(o.x, 0, o.z))
    m.positionNode = p.add(out.mul(fold.mul(0.0125).mul(g1).add(flare.mul(0.19)))).add(normalLocal.mul(0.0004))
    const f = varying(fold)
    const deep = f.mul(-0.5).add(0.5).mul(g1)
    const cloth = light.seen(directionTo(p), float(1.5))
    // Light stays longer in a fold and comes out redder.
    m.colorNode = vec3(cloth.mul(0.72).mul(mix(vec3(1), vec3(0.60, 0.30, 0.13), deep.clamp(0, 1))))
    return { g, m }
  }, [light])
  return <mesh geometry={g} material={m} frustumCulled={false} />
}

const shade = ({ p, kind }: Place): N => {
  // Rings in the plaster go out from the lamp, slowly, as breath.
  const wall = smoothstep(0.4, 0, kind.sub(KIND.wall).abs())
  const d = length(p.sub(vec3(BULB.x, BULB.y, BULB.z)))
  const wave = sin(d.mul(30).sub(now.life.mul(1.7)).add(fbm2(p.yz.add(p.x).mul(2.4)).mul(3))).mul(d.mul(-0.55).exp())
  const breath = wave.mul(0.42).mul(now.gaze.clamp(0, 1)).add(1)
  // "wärmer" stands in the wall beside it, pressed into the plaster.
  const left = smoothstep(-2.46, -2.49, p.x)
  const at = vec2(p.z.negate(), p.y)
  const word = (o: N) => printed(at, { text: 'wärmer', font: FONT, x: 2.72, y: 1.30, size: 0.18, stretch: 0.72, shown: smoothstep(0.8, 1, now.gaze) }, o)
  const ink = word(vec2(0, 0))
  const lip = word(vec2(-0.012, 0.006)).sub(ink)
  // Where the plaster is thin, the lamp shines through it.
  const pressed = float(1).add(ink.mul(2.6)).sub(lip.clamp(0, 1).mul(0.7))
  return mix(float(1), breath.mul(mix(float(1), pressed, left)), wall)
}

const Floor = ({ light }: { light: Light }) => {
  const { g, m } = useMemo(() => {
    const g = new PlaneGeometry(1.5, 3.75, 260, 420)
    g.rotateX(-Math.PI / 2)
    g.translate(1.38, 0, -2.58)
    const m = relief(light, 0.0, root, 0.003, (q, h, c) => {
      const way = onWay(vec3(q.x, 0, q.y))
      // Between the lifted fibres there is light under the wood.
      const fibre = sin(way.off.mul(250).add(noise2(vec2(way.s.mul(16), way.off.mul(20))).mul(9))).mul(0.5).add(0.5)
      const seam = smoothstep(0.24, 0.0, fibre).mul(bump(way.off, 0.075)).mul(way.there)
      const flow = sin(way.s.mul(34).sub(now.life.mul(4))).mul(0.35).add(0.75)
      return c.mul(smoothstep(0, 0.006, h).mul(0.1).add(1)).add(vec3(1.9, 0.75, 0.20).mul(seam).mul(flow)).add(vec3(1.0, 0.45, 0.14).mul(way.head).mul(bump(way.off, 0.08)).mul(0.6))
    })
    m.maskNode = root(varying(positionLocal.xz)).greaterThan(0.0012)
    return { g, m }
  }, [light])
  const mesh = useRef<Mesh>(null)
  useFrame(() => {
    if (mesh.current) mesh.current.visible = value(now.way) > 0.002
  })
  return <mesh ref={mesh} geometry={g} material={m} frustumCulled={false} />
}

/** The lifted wood lights up the floor beside it a little. */
const glow = ({ p }: Place): N => {
  const way = onWay(p)
  return vec3(1.0, 0.45, 0.14).mul(bump(way.off, 0.20)).mul(way.there.mul(0.55).add(way.head))
}

const without = [KIND.shade]

const Materie = () => {
  const light = useLight('c')
  return (
    <>
      <Room look="c" shade={shade} glow={glow} without={without} />
      <Table light={light} />
      <Pool light={light} />
      <Rain x={RAIN.x} z={RAIN.z + 0.01} top={TABLE.y + 0.205} fall={0.19} wide={hollow} count={95} strength={0.7} />
      <Stones light={light} />
      <Shade light={light} />
      <Floor light={light} />
    </>
  )
}
export default Materie
