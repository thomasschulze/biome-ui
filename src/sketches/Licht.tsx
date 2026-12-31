/**
 * Sketch B, "Licht": an ordinary bright room. The assistant is a drop of water in the air and the light it throws.
 * It stretches into the day, a stream that hangs above the table; the words are the shadows it casts.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, MeshBasicNodeMaterial, PlaneGeometry, RingGeometry, SphereGeometry, Vector3, type Mesh } from 'three/webgpu'
import { onWay } from '../parts/way.ts'
import { printed } from '../parts/print.ts'
import { Subtitle } from '../parts/Subtitle.tsx'
import { mirrored } from '../parts/surface.ts'
import { Tubes } from '../parts/Tubes.ts'
import { Word } from '../parts/Word.tsx'
import { useLight, type Light } from '../room/light.ts'
import { BULB, TABLE } from '../room/places.ts'
import { Room, type Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { caustic, fbm2, noise2, T, type N } from '../tsl.ts'

const { vec2, vec3, float, mix, smoothstep, attribute, positionWorld, positionLocal, normalWorld, sin, dot, normalize, cameraPosition, atan, fract, length, max, refract, reflect, uv, instanceIndex } = T

const FONT = '500 SIZE "Hanken Grotesk"'
const value = (n: { value: unknown }) => n.value as number
const white = vec3(1.7, 1.68, 1.62)

const HALF = 0.70
const HEIGHT = 0.80
const DEPTH = -1.60
const xOf = (hour: number) => ((hour - 14) / 6) * HALF
/** The drop at rest, out of which all of it comes. */
const SEED = { hour: 15.2, x: xOf(15.2) }

const EVENTS = [
  { hour: 9.5, text: '9:30\nZahnarzt', r: 0.040 },
  { hour: 12, text: '12 Uhr\nEssen mit Anna', r: 0.046 },
  { hour: 15.2, text: '15 Uhr\nBesprechung', r: 0.060 },
]

const sun = vec3(0.14, 0.52, -0.84)

/** The room seen through water, the sun and the window on its skin. */
const water = (light: Light, tint: N, normal: N = normalWorld, clear = 0.35, shine = 1): N => {
  const n = normalize(normal).toVar()
  const v = normalize(positionWorld.sub(cameraPosition)).toVar()
  const inside = refract(v, n, 1 / 1.33).toVar()
  const exit = n.sub(inside.mul(dot(n, inside).mul(2)))
  const out = normalize(refract(inside, exit.negate(), 1.33).add(inside.mul(0.15)))
  const face = max(dot(n, v.negate()), 0).toVar()
  const edge = float(0.03).add(float(1).sub(face).pow(5).mul(0.55 * shine))
  // Water in air is mostly clear: some of the room comes straight through, some turned over.
  const bent = light.seen(normalize(vec3(out.x.clamp(-0.75, 0.62), out.y.clamp(-0.62, 0.45), out.z.abs().negate().sub(0.3))), float(0.6))
  const straight = light.seen(normalize(v.add(n.mul(-0.12))), float(0.8))
  const through = mix(bent, straight, float(clear)).mul(tint)
  const around = light.seen(mirrored(reflect(v, n)), float(1))
  const h = normalize(sun.sub(v))
  const glint = max(dot(n, h), 0).pow(260).mul(9).add(max(dot(n, h), 0).pow(30).mul(0.35 * shine))
  const inner = max(dot(n, sun.negate()), 0).pow(6).mul(0.5 * shine)
  return mix(through.mul(float(0.80).add(face.mul(0.28))), around, edge).add(vec3(1, 0.96, 0.88).mul(glint.add(inner)))
}

// --- the stream ------------------------------------------------------------------------------------------------------

const reachOf = (day: number) => Math.min(1, Math.max(0, day))
const lineAt = (t: number, day: number, life: number, out: Vector3): Vector3 => {
  // It grows out of the drop to both sides.
  const x = SEED.x + ((t * 2 - 1) * HALF - SEED.x) * reachOf(day)
  return out.set(x, HEIGHT + 0.022 * Math.sin(x * 5 + life * 0.7) + 0.012 * Math.sin(x * 11 - life * 1.1), DEPTH + 0.05 * Math.sin(x * 3.1 + 1 + life * 0.35))
}

const Stream = ({ light }: { light: Light }) => {
  const { tube, material } = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    const p = positionWorld
    const t = p.x.div(HALF)
    const storm = p.x.sub(SEED.x).div(0.17).pow(2).negate().exp().mul(now.rain)
    const evening = smoothstep(0.35, 1, t)
    const morning = smoothstep(-0.55, -1, t)
    const tint = mix(mix(mix(vec3(0.93, 0.98, 1.0), vec3(1.12, 0.80, 0.52), evening), vec3(1.02, 0.95, 0.84), morning), vec3(0.42, 0.52, 0.62), storm.mul(0.8))
    const q = vec2(p.x.mul(46).sub(now.life.mul(1.3)), p.y.mul(60).add(p.z.mul(40)))
    // Rain stirs the skin of the stream under the cloud.
    const strength = float(0.10).add(storm.mul(0.5))
    const ripple = vec2(noise2(q), noise2(q.add(31))).sub(0.5).mul(strength)
    m.colorNode = vec3(water(light, tint, normalWorld.add(vec3(ripple.x, ripple.y, 0)), 0.94, 0.35))
    return { tube: new Tubes(1, 300, 28), material: m }
  }, [light])
  useFrame(() => {
    const day = value(now.day)
    const life = value(now.life)
    const open = reachOf(day)
    const at = new Vector3()
    tube.set(0, (t, out) => lineAt(t, day, life, out), (t) => {
      const x = lineAt(t, day, life, at).x
      let r = Math.min(1, open * 8) * open * (0.0175 + 0.0035 * Math.sin(x * 38 + life * 1.5) + 0.002 * Math.sin(x * 71 - life * 2.1)) * Math.min(1, (1 - Math.abs(x) / HALF) * 9 + 0.05)
      for (const e of EVENTS) {
        const d = (x - xOf(e.hour)) / (e.r * 1.08)
        const there = e.hour === SEED.hour ? 0.62 + 0.38 * open : Math.max(0, open * 1.6 - 0.6)
        if (Math.abs(d) < 1) r = Math.max(r, e.r * there * Math.sqrt(1 - d * d), r + 0.4 * e.r * there * (1 - Math.abs(d)))
      }
      // Alone it is a drop, closed at both ends.
      if (open < 0.02) r = 0
      return Math.max(0.00001, r)
    })
    tube.done()
  })
  return <mesh geometry={tube.geometry} material={material} frustumCulled={false} />
}

const ball = new SphereGeometry(1, 64, 48)

/** The assistant at rest: one drop that breathes. */
const Drop = ({ light }: { light: Light }) => {
  const mesh = useRef<Mesh>(null)
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    const q = positionLocal.xy.mul(2.2).add(now.life.mul(0.4))
    m.colorNode = vec3(water(light, vec3(0.95, 0.99, 1.0), normalWorld.add(vec3(noise2(q).sub(0.5), noise2(q.add(9)).sub(0.5), 0).mul(0.22))))
    return m
  }, [light])
  useFrame(() => {
    if (!mesh.current) return
    const life = value(now.life)
    const s = 0.043 * (1 - Math.min(1, Math.max(0, value(now.day) * 14)) * 0.35)
    mesh.current.position.set(SEED.x + 0.01 * Math.sin(life * 0.6), HEIGHT + 0.012 * Math.sin(life * 0.9), DEPTH)
    mesh.current.scale.set(s * (1 + 0.05 * Math.sin(life * 1.9)), s * (1 - 0.05 * Math.sin(life * 1.9)), s)
    mesh.current.visible = value(now.day) < 0.5
  })
  return <mesh ref={mesh} geometry={ball} material={material} frustumCulled={false} />
}

// --- the weather over it -------------------------------------------------------------------------------------------------

const Cloud = () => {
  const { plane, m } = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const q = uv().sub(0.5).mul(vec2(2, 2)).toVar()
    const puff = (o: N) => {
      const p = q.add(o)
      const base = float(0)
        .add(length(p.sub(vec2(-0.42, -0.10)).mul(vec2(1.5, 2.1))).oneMinus().max(0))
        .add(length(p.sub(vec2(0.05, 0.10)).mul(vec2(1.4, 1.6))).oneMinus().max(0))
        .add(length(p.sub(vec2(0.46, -0.08)).mul(vec2(1.7, 2.3))).oneMinus().max(0))
      const drift = vec2(now.life.mul(0.05), now.life.mul(-0.02))
      return base.add(fbm2(p.mul(3.2).add(drift)).sub(0.5).mul(1.25)).add(fbm2(p.mul(8.5).sub(drift)).sub(0.5).mul(0.45))
    }
    const d = puff(vec2(0, 0)).toVar()
    // Lit by the window behind and above it, dark below where the rain is.
    const lightSide = d.sub(puff(vec2(0.03, 0.13))).mul(0.75).add(0.5).clamp(0, 1)
    m.colorNode = vec3(mix(vec3(0.20, 0.24, 0.29), vec3(0.98, 0.98, 0.96), lightSide.mul(smoothstep(-0.55, 0.45, q.y)).mul(0.9).add(0.08)))
    m.opacityNode = smoothstep(0.24, 0.85, d).mul(smoothstep(1, 0.72, length(q))).mul(now.rain).mul(0.93)
    return { plane: new PlaneGeometry(0.50, 0.27), m }
  }, [])
  const mesh = useRef<Mesh>(null)
  useFrame(({ camera }) => mesh.current?.quaternion.copy(camera.quaternion))
  return <mesh ref={mesh} geometry={plane} material={m} position={[SEED.x, HEIGHT + 0.30, DEPTH]} renderOrder={6} />
}

const Rain = () => {
  const { g, m } = useMemo(() => {
    const count = 130
    const g = new InstancedBufferGeometry()
    const thread = new PlaneGeometry(0.0021, 1)
    g.index = thread.index
    g.setAttribute('position', thread.attributes.position as BufferAttribute)
    g.setAttribute('uv', thread.attributes.uv as BufferAttribute)
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const f = (k: number) => (((Math.sin(i * k) * 43758.5453) % 1) + 1) % 1
      seed.set([(f(12.9) + f(78.2) - 1) * 0.17, (f(39.4) - 0.5) * 0.09, f(93.9), 0.7 + f(27.1) * 0.6], i * 4)
    }
    g.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
    g.instanceCount = count
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const s = attribute('seed', 'vec4')
    const fall = fract(s.z.add(now.life.mul(1.15).mul(s.w)))
    const long = float(0.055)
    const top = HEIGHT + 0.245
    m.positionNode = vec3(positionLocal.x.add(s.x).add(SEED.x), positionLocal.y.mul(long).add(top).sub(fall.mul(fall.mul(0.4).add(0.6)).mul(0.23)), s.y.add(DEPTH))
    // A thread of water is bright on one side and dark on the other.
    m.colorNode = vec3(mix(vec3(0.16, 0.20, 0.25), vec3(1.5), smoothstep(0.35, 0.65, uv().x)))
    m.opacityNode = smoothstep(0, 0.4, uv().y).mul(smoothstep(1, 0.7, uv().y)).mul(now.rain).mul(0.8).mul(smoothstep(0, 0.08, fall)).add(instanceIndex.toFloat().mul(0))
    return { g, m }
  }, [])
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={5} />
}

/** Noon: the sun gathered in one point over the stream. */
const Noon = () => {
  const { plane, m } = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
    const q = uv().sub(0.5).mul(2)
    const r = length(q)
    const a = atan(q.y, q.x)
    const rays = sin(a.mul(9).add(now.life.mul(0.2))).mul(sin(a.mul(5).sub(now.life.mul(0.31)))).mul(0.5).add(0.5)
    const core = r.div(0.085).pow(2).negate().exp().mul(3)
    const halo = r.mul(-6).exp().mul(0.6).add(rays.mul(r.mul(-4.2).exp()).mul(0.32))
    m.colorNode = vec3(1.0, 0.80, 0.46).mul(core.add(halo)).mul(smoothstep(1, 0.5, r)).mul(smoothstep(0.6, 1, now.day)).mul(float(1).sub(now.rain.mul(0.25)))
    return { plane: new PlaneGeometry(0.5, 0.5), m }
  }, [])
  const mesh = useRef<Mesh>(null)
  useFrame(({ camera }) => mesh.current?.quaternion.copy(camera.quaternion))
  return <mesh ref={mesh} geometry={plane} material={m} position={[xOf(12), HEIGHT + 0.19, DEPTH]} renderOrder={6} />
}

// --- what it throws on the room --------------------------------------------------------------------------------------------

const LINE = -1.66
const hourOfLeave = float(xOf(14.45)).add(now.earlier.mul(xOf(13.35) - xOf(14.45)))

const shade = ({ p }: Place): N => {
  const table = smoothstep(0.03, 0.01, p.y.sub(TABLE.y).abs())
  const reach = now.day.clamp(0, 1)
  const at = vec2(p.x, p.z.negate())
  const words = smoothstep(0.7, 1, now.day)
  let letters: N = float(0)
  for (const e of EVENTS) letters = letters.max(printed(at, { text: e.text, font: FONT, x: xOf(e.hour), y: 1.43, size: 0.038, stretch: 2.0, shown: words }))
  const before = float(1).sub(smoothstep(0, 0.35, now.earlier))
  const after = smoothstep(0.5, 0.95, now.earlier)
  letters = letters.max(printed(at, { text: '14:30 los', font: FONT, x: hourOfLeave, y: 1.79, size: 0.030, stretch: 2.1, shown: now.warn.mul(before) }))
  letters = letters.max(printed(at, { text: '14:20 los', font: FONT, x: hourOfLeave, y: 1.79, size: 0.030, stretch: 2.1, shown: now.warn.mul(after) }))
  // The shadow of the stream, wide and soft, under the bright line it gathers.
  const inX = smoothstep(reach.mul(HALF + 0.04), reach.mul(HALF - 0.06), p.x.sub(SEED.x * 1).abs().sub(SEED.x).max(p.x.abs().sub(0.001)))
  const soft = p.z.sub(LINE).div(0.065).pow(2).negate().exp().mul(0.30).mul(inX).mul(reach)
  const cloud = vec2(p.x.sub(SEED.x).div(0.22), p.z.sub(LINE).div(0.15)).length().pow(2).negate().exp().mul(now.rain).mul(0.42)
  return float(1).sub(max(letters.mul(0.86), max(soft, cloud)).mul(table))
}

const glow = ({ p }: Place): N => {
  const table = smoothstep(0.03, 0.01, p.y.sub(TABLE.y).abs())
  const reach = now.day.clamp(0, 1)
  const net = caustic(p.xz.mul(26), now.life.mul(2.2)).toVar()
  // At rest a small patch of moving light under the drop.
  const own = vec2(p.x.sub(SEED.x), p.z.sub(LINE)).length()
  const patch = own.div(0.085).pow(2).negate().exp().mul(net.mul(1.6).add(0.25)).mul(float(1).sub(reach.mul(0.7)))
  const inX = smoothstep(reach.mul(HALF), reach.mul(HALF - 0.12), p.x.abs())
  const wobble = sin(p.x.mul(16).add(now.life.mul(0.9))).mul(0.007).add(sin(p.x.mul(37).sub(now.life.mul(1.3))).mul(0.003))
  const line = p.z.sub(LINE).add(wobble).div(0.0085).pow(2).negate().exp().mul(1.7).add(p.z.sub(LINE).div(0.04).pow(2).negate().exp().mul(net).mul(0.9)).mul(inX).mul(reach)
  let rings: N = float(0)
  for (const e of EVENTS) {
    const d = vec2(p.x.sub(xOf(e.hour)), p.z.sub(LINE).mul(0.9)).length()
    rings = rings.add(d.sub(e.r * 0.8).div(0.006).pow(2).negate().exp().mul(1.3).add(d.div(e.r * 0.45).pow(2).negate().exp().mul(1.2))).mul(1)
  }
  const colour = mix(vec3(1, 0.95, 0.86), vec3(1, 0.70, 0.40), smoothstep(0.2, 0.7, p.x))
  const onTable = colour.mul(patch.add(line).add(rings.mul(smoothstep(0.5, 1, reach)))).mul(1.5).mul(table)
  // The way: sun as it falls through moving water.
  const way = onWay(p)
  const wide = way.off.div(float(0.19).add(sin(way.s.mul(13).add(now.life.mul(0.5))).mul(0.025))).pow(2).negate().exp()
  const river = caustic(vec2(way.off.mul(13), way.s.mul(38).sub(now.life.mul(1.4))), now.life.mul(1.6))
  const path = vec3(1.0, 0.90, 0.70).mul(wide.mul(river.mul(6.5).add(1.5)).mul(way.there).add(way.head.mul(wide).mul(3.5)))
  return onTable.add(path)
}

// --- the lamp -------------------------------------------------------------------------------------------------------------

/** A bow of split light around the shade, from cool to warm, and a drop on it that the gaze moves. */
const Bow = ({ light }: { light: Light }) => {
  const R = 0.30
  const { ring, m, md } = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const a = atan(positionLocal.x, positionLocal.y)
    const t = a.div(2.3).add(0.5)
    const r = length(positionLocal.xy)
    const across = r.sub(R).div(0.011)
    const cold = vec3(0.62, 0.86, 1.25)
    const mid = vec3(1.25, 1.18, 1.0)
    const hot = vec3(1.5, 0.62, 0.16)
    const colour = mix(mix(cold, mid, smoothstep(0, 0.45, t)), hot, smoothstep(0.45, 0.95, t))
    // Colours part a little at the edges, as in a prism.
    const split = vec3(across.add(0.5).pow(2).negate().exp(), across.pow(2).negate().exp(), across.sub(0.5).pow(2).negate().exp())
    const ends = smoothstep(0, 0.1, t).mul(smoothstep(1, 0.9, t))
    const drawn = smoothstep(now.gaze.clamp(0, 1).mul(1.1), now.gaze.clamp(0, 1).mul(1.1).sub(0.1), t)
    m.colorNode = vec3(colour.mul(split.mul(0.9).add(0.25)))
    m.opacityNode = across.mul(0.8).pow(2).negate().exp().mul(ends).mul(drawn).mul(0.95)
    const md = new MeshBasicNodeMaterial()
    md.colorNode = vec3(water(light, mix(vec3(1), vec3(1.15, 0.78, 0.48), now.warm)))
    return { ring: new RingGeometry(R - 0.04, R + 0.04, 128, 1), m, md }
  }, [light])
  const mesh = useRef<Mesh>(null)
  const drop = useRef<Mesh>(null)
  useFrame(({ camera }) => {
    if (!mesh.current || !drop.current) return
    mesh.current.quaternion.copy(camera.quaternion)
    const a = -0.75 + 1.45 * value(now.warm)
    drop.current.position.set(Math.sin(a) * R, Math.cos(a) * R, 0.01).applyQuaternion(camera.quaternion).add(BULB)
    drop.current.scale.setScalar(Math.max(0.0001, 0.027 * Math.min(1.1, value(now.gaze))))
  })
  return (
    <>
      <mesh ref={mesh} geometry={ring} material={m} position={BULB} renderOrder={6} />
      <mesh ref={drop} geometry={ball} material={md} />
      <Word text="wärmer" font={FONT} size={0.052} position={[BULB.x + 0.47, BULB.y + 0.21, BULB.z]} colour={white} halo={0.5} shown={smoothstep(0.85, 1, now.gaze)} />
    </>
  )
}

/** The person in the day: a small drop that runs ahead of the rain. */
const Leave = ({ light }: { light: Light }) => {
  const mesh = useRef<Mesh>(null)
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    m.colorNode = vec3(water(light, vec3(1.25, 0.95, 0.62)))
    return m
  }, [light])
  useFrame(() => {
    if (!mesh.current) return
    const x = xOf(14.45) + (xOf(13.35) - xOf(14.45)) * value(now.earlier)
    lineAt((x / HALF + 1) / 2, value(now.day), value(now.life), mesh.current.position)
    mesh.current.position.y += 0.036
    mesh.current.scale.setScalar(Math.max(0.0001, 0.019 * value(now.warn)))
  })
  return <mesh ref={mesh} geometry={ball} material={material} frustumCulled={false} />
}

const Licht = () => {
  const light = useLight('b')
  return (
    <>
      <Room look="b" shade={shade} glow={glow} />
      <Drop light={light} />
      <Stream light={light} />
      <Cloud />
      <Rain />
      <Noon />
      <Bow light={light} />
      <Leave light={light} />
      <Subtitle text="Wie wird mein Tag?" font={FONT} colour={white} halo={0.55} shown={now.ask} />
      <Subtitle text="Mach das etwas wärmer." font={FONT} colour={white} halo={0.55} shown={now.say} />
      <Subtitle text="Regen um drei. Zehn Minuten früher bleibst du trocken." font={FONT} colour={white} halo={0.55} shown={now.warn} />
    </>
  )
}
export default Licht
