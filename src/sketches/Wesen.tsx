/**
 * Sketch A, "Wesen": the assistant is a being that lives on the table. It opens a fan of skin and shows the day in
 * it as an octopus shows its mood; it reaches for the lamp itself, and sheds the way to the door as glowing spores.
 */
import { useFrame, useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, FileLoader, MeshBasicNodeMaterial, SphereGeometry, Vector3, type Mesh } from 'three/webgpu'
import { useRef } from 'react'
import { onWay } from '../parts/way.ts'
import { Subtitle } from '../parts/Subtitle.tsx'
import { lit } from '../parts/surface.ts'
import { bezier, Tubes } from '../parts/Tubes.ts'
import { Word } from '../parts/Word.tsx'
import { directionTo, useLight, type Light } from '../room/light.ts'
import { LAMP, TABLE } from '../room/places.ts'
import { KIND, Room, type Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { fbm2, hash21, noise2, T, type N } from '../tsl.ts'

const { vec2, vec3, float, mix, smoothstep, attribute, positionWorld, positionLocal, normalLocal, normalWorld, sin, dot, normalize, cameraPosition, atan, acos, fract, floor, length, max } = T

const HOME = new Vector3(0.02, TABLE.y, -1.62)
const FONT = 'italic 300 SIZE Newsreader'
const HOURS = [8, 20] as const
const RIBS = 11
const SPREAD = (80 * Math.PI) / 180

const teal = vec3(0.30, 0.62, 0.66)
const window_ = teal.mul(1.0)
const fill = vec3(0.30, 0.36, 0.36)
const amber = vec3(1.0, 0.52, 0.16)

const value = (n: { value: unknown }) => n.value as number

// --- the body ------------------------------------------------------------------------------------------------------

const useBody = () => {
  const data = useLoader(FileLoader, `${import.meta.env.BASE_URL}room/wesen.bin`, (l) => (l as FileLoader).setResponseType('arraybuffer')) as unknown as ArrayBuffer
  return useMemo(() => {
    const [count = 0, indices = 0] = new Uint32Array(data, 0, 2)
    let at = 8
    const g = new BufferGeometry()
    g.setIndex(new BufferAttribute(new Uint32Array(data, at, indices), 1))
    g.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(data, (at += indices * 4), count * 3), (v) => v / 100000), 3))
    g.setAttribute('normal', new BufferAttribute(Float32Array.from(new Int8Array(data, (at += count * 6), count * 3), (v) => v / 127), 3))
    const ao = new Uint8Array(data, (at += count * 3), count)
    const kind = new Uint8Array(data, at + count, count)
    const skin = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) skin.set([(ao[i] as number) / 255, kind[i] === 0 ? 1 : 0, kind[i] === 1 ? 1 : 0, kind[i] === 3 ? 1 : 0], i * 4)
    g.setAttribute('skin', new BufferAttribute(skin, 4))
    return g
  }, [data])
}

const bodyMaterial = (light: Light) => {
  const m = new MeshBasicNodeMaterial()
  const skin = attribute('skin', 'vec4')
  const p = positionLocal
  const breath = sin(now.life.mul(1.7).sub(p.y.mul(14))).mul(0.5).add(0.5)
  // Shells lift a little when it breathes in; the flesh swells.
  m.positionNode = p.add(normalLocal.mul(breath.mul(0.0011).mul(float(1).add(skin.z)))).mul(vec3(1, float(1).add(breath.mul(0.008)), 1))
  const grain = noise2(vec2(atan(p.x, p.z).mul(26), p.y.mul(420)))
  const stain = fbm2(vec2(atan(p.x, p.z).mul(3), p.y.mul(38)))
  const shell = mix(vec3(0.62, 0.55, 0.43), vec3(0.16, 0.19, 0.17), smoothstep(0.35, 0.75, stain)).mul(float(0.72).add(grain.mul(0.4)))
  const flesh = mix(vec3(0.44, 0.13, 0.10), vec3(0.52, 0.30, 0.22), stain)
  const metal = vec3(0.12, 0.11, 0.10)
  const base = shell.mul(skin.y).add(flesh.mul(skin.z)).add(metal.mul(float(1).sub(skin.y).sub(skin.z)))
  const lights = lit(light, {
    base,
    ao: skin.x,
    rough: skin.y.mul(0.28).add(skin.z.mul(0.22)).add(0.12),
    mirror: skin.y.mul(-0.05).add(float(1).sub(skin.y).sub(skin.z).mul(0.35)).add(0.09),
    through: vec3(0.55, 0.13, 0.05).mul(skin.z).add(vec3(0.10, 0.07, 0.04).mul(skin.y)),
    window: window_,
    fill,
  })
  // The light of its lens falls on the lids and shimmers through the throat.
  const lens = length(p.sub(vec3(0, 0.144, 0.045)))
  const inner = amber.mul(float(0.0011).div(lens.mul(lens).add(0.0007))).mul(skin.z.mul(0.8).add(0.25)).mul(skin.x)
  const throat = amber.mul(smoothstep(0.09, 0.0, length(p.sub(vec3(0, 0.055, 0.05))))).mul(skin.z).mul(float(1).sub(skin.x)).mul(breath.mul(0.8).add(0.5))
  m.colorNode = vec3(lights.add(inner).add(throat).mul(smoothstep(0.0, 0.022, p.y)))
  return m
}

const eyeMaterial = (light: Light) => {
  const m = new MeshBasicNodeMaterial()
  const n = normalize(normalWorld)
  const look = normalize(mix(vec3(0, 0.33, 1), vec3(-1, 0.45, 0.35), now.gaze.clamp(0, 1)))
  const a = acos(dot(n, look).clamp(-1, 1))
  const right = normalize(vec3(look.z, 0, look.x.negate()))
  const up = vec3(0, 1, 0)
  const round = atan(dot(n, up), dot(n, right))
  const open = float(0.30).sub(now.ask.mul(0.13)).add(sin(now.life.mul(0.8)).mul(0.02))
  // An opening of seven leaves, neither camera nor cat.
  const leaves = open.mul(float(1).add(sin(round.mul(7).add(now.life.mul(0.12))).mul(0.10)))
  const fibre = noise2(vec2(round.mul(24), a.mul(9))).mul(0.6).add(noise2(vec2(round.mul(60), a.mul(4))).mul(0.4))
  const iris = smoothstep(leaves, leaves.add(0.05), a).mul(smoothstep(0.92, 0.72, a))
  const glow = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.78, 0.36), fibre).mul(iris).mul(fibre.mul(1.5).add(0.25)).mul(float(0.85).add(now.ask.mul(0.8)))
  const white = vec3(0.10, 0.045, 0.035).mul(smoothstep(0.75, 1.0, a))
  m.colorNode = vec3(glow.add(lit(light, { base: white, rough: float(0.03), mirror: float(0.06), window: window_, fill })))
  return m
}

// --- limbs ---------------------------------------------------------------------------------------------------------

const limbMaterial = (light: Light, reach = false) => {
  const m = new MeshBasicNodeMaterial()
  const along = attribute('along', 'vec3')
  const ring = sin(along.x.mul(reach ? 520 : 150)).mul(0.5).add(0.5)
  const under = smoothstep(0.2, -0.6, normalWorld.y)
  const pulse = fract(along.x.mul(reach ? 3 : 1.6).sub(now.life.mul(0.55)).add(along.z.mul(0.31)))
  const spark = smoothstep(0.90, 0.99, pulse).mul(smoothstep(1, 0.995, pulse))
  const base = mix(vec3(0.10, 0.075, 0.065), vec3(0.42, 0.17, 0.12), smoothstep(0.35, 1, along.x).mul(0.8)).mul(ring.mul(0.6).add(0.4))
  const c = lit(light, { base, rough: float(0.25), ao: float(1).sub(under.mul(0.6)), mirror: float(0.12), through: vec3(0.35, 0.08, 0.03).mul(along.x), window: window_, fill })
  m.colorNode = vec3(c.add(amber.mul(spark).mul(reach ? 1.1 : 0.5)).add(amber.mul(smoothstep(0.965, 1, along.x)).mul(0.9)))
  return m
}

const LEGS = 11
const legs = Array.from({ length: LEGS }, (_, i) => {
  const a = -1.95 + (3.9 * i) / (LEGS - 1) + Math.sin(i * 7.3) * 0.12
  const far = 0.17 + 0.09 * Math.abs(Math.sin(i * 2.9))
  return { a, far, phase: i * 1.7, lift: 0.045 + 0.03 * Math.abs(Math.sin(i * 5.1)) }
})

const [A, B, C, D] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
const NECK = new Vector3(LAMP.x, LAMP.y + 0.30, LAMP.z)
/** Where the reaching limb ends: beside the shade, on the person's side. */
const TIP = new Vector3(LAMP.x + 0.30, LAMP.y + 0.42, LAMP.z + 0.13)

/** From the body over the edge of the table, up to the lamp, around its neck and out to the tip. */
const reachAt = (t: number, life: number, out: Vector3): void => {
  if (t < 0.62) {
    A.set(HOME.x - 0.05, HOME.y + 0.07, HOME.z + 0.03)
    B.set(-0.45, HOME.y + 0.30 + Math.sin(life * 0.9) * 0.012, HOME.z + 0.20)
    C.set(-0.98, HOME.y + 0.06, HOME.z - 0.02)
    D.set(NECK.x + 0.045, NECK.y - 0.03, NECK.z + 0.02)
    bezier(A, B, C, D, t / 0.62, out)
  } else if (t < 0.86) {
    const k = (t - 0.62) / 0.24
    const a = 0.42 + k * Math.PI * 3.2
    const r = 0.049 - 0.012 * Math.sin(k * Math.PI)
    out.set(NECK.x + Math.cos(a) * r, NECK.y - 0.03 + k * 0.055, NECK.z + Math.sin(a) * r)
  } else {
    const k = (t - 0.86) / 0.14
    const a = 0.42 + Math.PI * 3.2
    A.set(NECK.x + Math.cos(a) * 0.049, NECK.y + 0.025, NECK.z + Math.sin(a) * 0.049)
    B.set(NECK.x - 0.05, NECK.y + 0.03, NECK.z + 0.10)
    C.set(TIP.x + 0.06, TIP.y - 0.20, TIP.z + 0.04)
    D.set(TIP.x, TIP.y + Math.sin(life * 1.3) * 0.006, TIP.z)
    bezier(A, B, C, D, k, out)
  }
}

const Limbs = ({ light }: { light: Light }) => {
  const { small, reach, m1, m2 } = useMemo(
    () => ({ small: new Tubes(LEGS, 44, 9), reach: new Tubes(1, 420, 10), m1: limbMaterial(light), m2: limbMaterial(light, true) }),
    [light],
  )
  useFrame(() => {
    const life = value(now.life)
    const day = value(now.day)
    legs.forEach(({ a, far, phase, lift }, i) => {
      const w = Math.sin(life * 0.6 + phase)
      const f = far * (1 + 0.25 * day) + w * 0.008
      const dir = a + w * 0.05
      A.set(HOME.x + Math.sin(a) * 0.045, HOME.y + 0.022, HOME.z + Math.cos(a) * 0.04)
      B.set(HOME.x + Math.sin(a) * 0.10, HOME.y + lift + 0.03, HOME.z + Math.cos(a) * 0.09)
      C.set(HOME.x + Math.sin(dir) * f * 0.8, HOME.y - 0.012, HOME.z + Math.cos(dir) * f * 0.8)
      D.set(HOME.x + Math.sin(dir + 0.35) * f, HOME.y + 0.022 + 0.018 * Math.max(0, Math.sin(life * 1.1 + phase)), HOME.z + Math.cos(dir + 0.35) * f)
      small.set(i, (t, out) => {
        bezier(A, B, C, D, t, out)
        out.y = Math.max(out.y, HOME.y + 0.011 * (1 - t) + 0.003)
      }, (t) => 0.0115 * (1 - t) ** 0.8 + 0.0016 + 0.0007 * Math.sin(t * 90) * (1 - t))
    })
    small.done()
    const g = Math.max(0, value(now.gaze))
    const shown = Math.min(1, g)
    reach.set(0, (t, out) => reachAt(t * shown, life, out), (t) => (shown < 0.004 ? 0 : (0.0085 * (1 - t * shown) ** 0.6 + 0.003) * (1 + 0.10 * Math.sin(t * shown * 520)) * Math.min(1, (1 - t) * 40 + 0.25)))
    reach.done()
  })
  return (
    <>
      <mesh geometry={small.geometry} material={m1} frustumCulled={false} />
      <mesh geometry={reach.geometry} material={m2} frustumCulled={false} />
    </>
  )
}

// --- the fan: the day ------------------------------------------------------------------------------------------------

const COLUMNS = (RIBS - 1) * 9
const ROWS = 30
const REACH = 0.47

/** A point of the fan: u from morning to evening, r from the back to the rim. */
const fanAt = (u: number, r: number, open: number, life: number, out: Vector3): Vector3 => {
  const wide = Math.max(0, open)
  const a = (u * 2 - 1) * SPREAD * (0.10 + 0.90 * wide)
  const base = (u * 2 - 1) * (78 * Math.PI) / 180
  const v = (u * (RIBS - 1)) % 1
  const scallop = 1 - (0.10 * wide + 0.02) * Math.sin(v * Math.PI) * r * r
  const l = REACH * (0.22 + 0.78 * wide) * r * scallop * (1 + 0.05 * Math.sin(u * 23))
  const wave = Math.sin(life * 1.1 + u * 7 - r * 3) * 0.010 * r * wide
  // Closed it lies along the back; open it stands like a sail, cupped towards the person.
  const back = (1 - wide) * 0.9
  const x = 0.044 * Math.sin(base) + Math.sin(a) * l
  const y = 0.110 + 0.066 * Math.cos(base) + Math.cos(a) * l * Math.cos(back)
  const z = -0.036 - Math.cos(a) * l * Math.sin(back) - 0.05 * Math.sin(r * Math.PI) * wide + 0.09 * r * r * wide + wave + 0.012 * Math.sin(v * Math.PI) * r * wide
  return out.set(HOME.x + x, HOME.y + y, HOME.z + z)
}

const shareOf = (hour: number) => (hour - HOURS[0]) / (HOURS[1] - HOURS[0])

const fanMaterial = (light: Light) => {
  const m = new MeshBasicNodeMaterial({ side: 2, transparent: true })
  const at = attribute('at', 'vec2')
  const u = at.x
  const r = at.y
  const p = positionWorld
  const hour = u.mul(HOURS[1] - HOURS[0]).add(HOURS[0])
  const shown = now.day.clamp(0, 1)
  const storm = hour.sub(15.4).div(1.35).pow(2).negate().exp().mul(now.rain).toVar()
  const noon = hour.sub(12).div(2.2).pow(2).negate().exp()

  const q = vec2(u.mul(46), r.mul(13))
  const cloudy = fbm2(vec2(u.mul(13).sub(now.life.mul(0.05)), r.mul(5))).toVar()
  const vein = (s: number, w: number) => smoothstep(w, 0, noise2(q.mul(s).add(s * 7)).sub(0.5).abs())
  const veins = vein(0.35, 0.03).mul(0.9).add(vein(0.9, 0.045).mul(0.65)).add(vein(2.1, 0.07).mul(0.45)).add(vein(4.7, 0.09).mul(0.25)).min(1).toVar()
  const rib = smoothstep(0.10, 0.0, fract(u.mul(RIBS - 1).add(0.5)).sub(0.5).abs().mul(2).sub(0).mul(1)).mul(0.8)

  // Behind the skin the room shines through, bent and blurred.
  const bend = vec2(noise2(q.mul(0.8)).sub(0.5), noise2(q.mul(0.8).add(9)).sub(0.5)).mul(0.05)
  const behind = light.seen(normalize(directionTo(p).add(vec3(bend, 0))), float(3.2))
  const dawn = vec3(0.40, 0.36, 0.30)
  const day = vec3(0.95, 0.42, 0.12)
  const rain = vec3(0.05, 0.13, 0.26)
  const dusk = vec3(0.50, 0.12, 0.08)
  const tint = mix(mix(mix(dawn, day, smoothstep(8.5, 11.5, hour)), dusk, smoothstep(14, 18.5, hour)), rain, storm.mul(0.93))

  // Colour cells as an octopus has them: dots that open and close.
  const cells = vec2(u.mul(150), r.mul(62))
  const cell = floor(cells)
  const inCell = fract(cells).sub(0.5).add(vec2(hash21(cell), hash21(cell.add(31))).sub(0.5).mul(0.45))
  const sun = smoothstep(0.17, 0.02, length(vec2(hour.sub(12).mul(0.065), r.sub(0.74))))
  const cloud = storm.mul(smoothstep(0.50, 0.74, r.add(cloudy.sub(0.5).mul(0.5))))
  const twinkle = hash21(cell.add(5)).mul(0.5).add(0.5)
  const wide = max(noon.mul(0.25).add(0.12), max(sun, cloud.mul(0.9))).mul(twinkle).mul(0.62)
  const dot_ = smoothstep(wide, wide.sub(0.12), length(inCell))
  const pigment = mix(mix(vec3(0.75, 0.30, 0.10), vec3(1.7, 1.05, 0.38), sun), vec3(0.30, 0.52, 0.72), cloud)

  // Rain runs down inside the skin, onto what lies there at three.
  const drops = (n: number, speed: number) => {
    const lane = vec2(p.x.mul(n), 0)
    const id = floor(lane.x)
    const y = p.y.mul(9).add(now.life.mul(speed).mul(hash21(vec2(id, 3)).mul(0.5).add(0.75))).add(hash21(vec2(id, 1)).mul(9))
    const w = fract(lane.x).sub(0.5).abs()
    return smoothstep(0.16, 0.02, w).mul(smoothstep(0.72, 0.98, fract(y))).mul(smoothstep(1.0, 0.985, fract(y)))
  }
  const falling = drops(150, 2.6).add(drops(95, 3.4)).mul(storm).mul(smoothstep(0.66, 0.5, r)).mul(smoothstep(0.08, 0.2, r))

  const body = lit(light, {
    base: tint.mul(0.10),
    rough: float(0.22),
    mirror: float(0.03),
    through: tint.mul(0.20),
    normal: normalize(normalWorld.add(vec3(bend.mul(5), 0))),
    window: window_,
    fill,
  })
  // Thicker towards the ribs and the back, thin and glowing in the middle of each field.
  const field = fract(u.mul(RIBS - 1)).sub(0.5).abs().mul(2)
  const thin = float(1).sub(field.pow(2.5).mul(0.65)).mul(mix(float(0.35), float(1), smoothstep(0.1, 0.75, r)))
  const wrinkle = noise2(vec2(u.mul(300), r.mul(16))).mul(0.35).add(noise2(vec2(u.mul(40), r.mul(90))).mul(0.25)).add(0.62)
  let c = behind.mul(tint).mul(0.75).add(body).add(tint.mul(tint).mul(0.16)).mul(thin).mul(wrinkle)
  c = c.mul(float(1).sub(veins.mul(0.8))).add(vec3(0.30, 0.04, 0.02).mul(veins).mul(0.22))
  c = c.mul(float(1).sub(cloud.mul(cloudy).mul(0.6)))
  c = c.add(pigment.mul(dot_).mul(0.55).mul(shown))
  c = c.add(vec3(0.55, 0.85, 1.05).mul(falling).mul(1.3))
  c = c.mul(float(1).sub(rib.mul(0.35)))
  // The rim glows where the skin ends.
  c = c.add(mix(amber, vec3(0.35, 0.7, 0.95), storm).mul(smoothstep(0.86, 0.97, r)).mul(0.16).mul(shown))
  // Lamp light comes from the left and dies away over the skin; the air of the room lies over it.
  c = c.mul(mix(float(1.12), float(0.72), smoothstep(-0.5, 0.5, p.x.sub(HOME.x))))
  c = mix(c, light.seen(directionTo(p), float(5)), float(0.16))
  // The rim is thin, frayed skin that ends in the air.
  const fray = noise2(vec2(u.mul(210), r.mul(30))).mul(0.6).add(noise2(vec2(u.mul(70), r.mul(9))).mul(0.4))
  m.opacityNode = smoothstep(1.0, 0.90, r.add(fray.sub(0.5).mul(0.10))).mul(smoothstep(1.0, 0.965, r))
  c = c.mul(mix(float(0.35), float(1), smoothstep(0.0, 0.25, r)))
  m.colorNode = vec3(c)
  return m
}

const Fan = ({ light }: { light: Light }) => {
  const { skin, ribs, m, mr } = useMemo(() => {
    const skin = new BufferGeometry()
    const n = (COLUMNS + 1) * (ROWS + 1)
    const at = new Float32Array(n * 2)
    const index: number[] = []
    for (let j = 0, v = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLUMNS; i++, v++) {
        at.set([i / COLUMNS, j / ROWS], v * 2)
        if (i < COLUMNS && j < ROWS) index.push(v, v + 1, v + COLUMNS + 1, v + 1, v + COLUMNS + 2, v + COLUMNS + 1)
      }
    skin.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage))
    skin.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage))
    skin.setAttribute('at', new BufferAttribute(at, 2))
    skin.setIndex(index)
    return { skin, ribs: new Tubes(RIBS, 36, 8), m: fanMaterial(light), mr: limbMaterial(light) }
  }, [light])
  const q = useMemo(() => new Vector3(), [])
  useFrame(() => {
    const open = value(now.day)
    const life = value(now.life)
    const position = skin.attributes.position as BufferAttribute
    for (let j = 0, v = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLUMNS; i++, v++) {
        fanAt(i / COLUMNS, j / ROWS, open, life, q)
        position.setXYZ(v, q.x, q.y, q.z)
      }
    position.needsUpdate = true
    skin.computeVertexNormals()
    for (let k = 0; k < RIBS; k++) ribs.set(k, (t, out) => fanAt(k / (RIBS - 1), t * 1.045, open, life, out), (t) => (0.0052 * (1 - t) ** 0.7 + 0.0014) * (1 + 0.35 * Math.max(0, Math.sin(t * 38)) ** 6))
    ribs.done()
  })
  return (
    <>
      <mesh geometry={skin} material={m} frustumCulled={false} renderOrder={1} />
      <mesh geometry={ribs.geometry} material={mr} frustumCulled={false} />
    </>
  )
}

// --- what lies in the day ----------------------------------------------------------------------------------------------

const eggMaterial = (light: Light, wet: boolean) => {
  const m = new MeshBasicNodeMaterial()
  const n = normalize(normalWorld)
  const v = normalize(cameraPosition.sub(positionWorld))
  const face = max(dot(n, v), 0)
  const p = positionLocal.mul(60)
  const seed = smoothstep(0.25, 0.75, noise2(p.xy.add(now.life.mul(0.12))).mul(0.5).add(face.mul(0.6)))
  const wall = smoothstep(0.04, 0, noise2(p.xy.mul(1.6).add(4)).sub(0.5).abs())
  const cold = wet ? now.rain.mul(float(1).sub(now.earlier)) : float(0)
  const heart = mix(vec3(1.35, 0.62, 0.17), vec3(0.22, 0.50, 0.75), cold)
  const beat = sin(now.life.mul(2.4)).mul(0.12).add(0.95)
  const c = heart.mul(face.pow(1.3).mul(0.55).add(float(1).sub(face).pow(2).mul(0.5))).mul(float(1.05).sub(seed.mul(0.85))).mul(beat).mul(float(1).sub(wall.mul(0.5)))
  m.colorNode = vec3(c.add(lit(light, { base: vec3(0.10, 0.04, 0.03), rough: float(0.05), mirror: float(0.06), through: heart.mul(0.4), window: window_, fill })))
  return m
}

const ball = new SphereGeometry(1, 40, 28)
const EVENTS = [
  { hour: 9.5, text: '9:30\nZahnarzt', r: 0.62, size: 0.021 },
  { hour: 12, text: '12 Uhr\nEssen mit Anna', r: 0.50, size: 0.023 },
  { hour: 15.4, text: '15 Uhr\nBesprechung', r: 0.42, size: 0.030 },
]
const words = vec3(1.25, 1.12, 0.92)

const Event = ({ light, hour, text, r, size }: { light: Light } & (typeof EVENTS)[number]) => {
  const egg = useRef<Mesh>(null)
  const material = useMemo(() => eggMaterial(light, hour > 14), [light, hour])
  const u = shareOf(hour)
  useFrame(() => {
    if (!egg.current) return
    const open = value(now.day)
    fanAt(u, r, open, value(now.life), egg.current.position)
    egg.current.position.z += 0.012
    egg.current.scale.setScalar(size * Math.min(1.1, Math.max(0.0001, open * 1.4 - 0.4)))
  })
  return (
    <>
      <mesh ref={egg} geometry={ball} material={material} frustumCulled={false} />
      <Word
        text={text}
        font="400 SIZE Newsreader"
        size={0.034}
        position={[0, 0, 0]}
        colour={words}
        shown={smoothstep(0.75, 1, now.day)}
        onFrame={(mesh) => {
          fanAt(u, 1, value(now.day), value(now.life), mesh.position)
          const a = (u * 2 - 1) * SPREAD
          mesh.position.x += Math.sin(a) * 0.115
          mesh.position.y += Math.cos(a) * 0.088
        }}
      />
    </>
  )
}

/** The person in their own day: a spark on a thread that sets out before the rain. */
const Leave = ({ light }: { light: Light }) => {
  const spark = useRef<Mesh>(null)
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    m.colorNode = vec3(mix(vec3(0.5, 0.8, 1.0), vec3(1.6, 0.95, 0.35), now.earlier).mul(1.4)).add(light.lampColour.mul(0))
    return m
  }, [light])
  const place = (out: Vector3) => fanAt(shareOf(14.75 - 1.35 * value(now.earlier)), 0.66, value(now.day), value(now.life), out)
  const before = float(1).sub(smoothstep(0, 0.35, now.earlier))
  const after = smoothstep(0.5, 0.95, now.earlier)
  return (
    <>
      <mesh
        ref={spark}
        geometry={ball}
        material={material}
        frustumCulled={false}
      />
      <Mover target={spark} place={place} />
      {(['14:30 los', '14:20 los'] as const).map((text, i) => (
        <Word
          key={text}
          text={text}
          font="400 SIZE Newsreader"
          size={0.032}
          position={[0, 0, 0]}
          colour={i ? vec3(1.6, 1.05, 0.5) : vec3(0.75, 0.95, 1.1)}
          shown={now.warn.mul(i ? after : before)}
          onFrame={(mesh) => {
            place(mesh.position)
            mesh.position.y += 0.040
            mesh.position.z += 0.03
          }}
        />
      ))}
    </>
  )
}

const Mover = ({ target, place }: { target: React.RefObject<Mesh | null>; place: (out: Vector3) => void }) => {
  useFrame(() => {
    if (!target.current) return
    place(target.current.position)
    target.current.position.z += 0.016
    target.current.scale.setScalar(Math.max(0.0001, 0.0085 * value(now.warn)))
  })
  return null
}

/** The bud at the end of the limb: the control for the lamp. It opens as the light gets warmer. */
const Bud = ({ light }: { light: Light }) => {
  const bud = useRef<Mesh>(null)
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial()
    const n = normalize(normalWorld)
    const face = max(dot(n, normalize(cameraPosition.sub(positionWorld))), 0)
    const slit = smoothstep(0.35, 0.0, sin(atan(positionLocal.x, positionLocal.y).mul(5)).abs().sub(now.warm.mul(0.55)))
    const inner = mix(vec3(1.0, 0.72, 0.42), vec3(1.7, 0.62, 0.14), now.warm)
    m.colorNode = vec3(lit(light, { base: vec3(0.40, 0.14, 0.10), rough: float(0.15), through: vec3(0.6, 0.15, 0.05), window: window_, fill }).mul(float(1).sub(slit.mul(0.8))).add(inner.mul(slit).mul(face.mul(1.4).add(0.2))))
    return m
  }, [light])
  useFrame(() => {
    if (!bud.current) return
    const g = Math.min(1, Math.max(0, value(now.gaze)))
    const life = value(now.life)
    reachAt(g, life, bud.current.position)
    const s = 0.030 * Math.max(0.0001, (g - 0.86) / 0.14) * (1 + 0.35 * value(now.warm))
    bud.current.scale.set(s, s * 1.15, s)
  })
  return (
    <>
      <mesh ref={bud} geometry={ball} material={material} frustumCulled={false} />
      <Word text="wärmer" font="400 SIZE Newsreader" size={0.046} position={[TIP.x + 0.15, TIP.y + 0.015, TIP.z + 0.03]} colour={vec3(1.5, 1.0, 0.5)} shown={smoothstep(0.9, 1, now.gaze)} />
    </>
  )
}

// --- the room around it --------------------------------------------------------------------------------------------------

const shade = ({ p, kind }: Place): N => {
  const onTable = smoothstep(0.06, 0.02, p.y.sub(TABLE.y).abs())
  const d = vec2(p.x.sub(HOME.x), p.z.sub(HOME.z))
  const contact = length(d.div(vec2(0.115, 0.10))).pow(2).negate().exp().mul(0.85)
  // The lamp throws its shadow to the right.
  const along = dot(d, vec2(0.93, 0.36))
  const across = dot(d, vec2(-0.36, 0.93))
  const cast = smoothstep(0, 0.08, along).mul(along.mul(-3.6).exp()).mul(across.div(along.mul(0.35).add(0.075)).pow(2).negate().exp()).mul(0.6)
  // Veins of the being grow into the shade while it holds the lamp.
  const q = vec2(atan(p.x.sub(LAMP.x), p.z.sub(LAMP.z)).mul(5), p.y.mul(26))
  const veins = smoothstep(0.05, 0, noise2(q).sub(0.5).abs()).max(smoothstep(0.06, 0, noise2(q.mul(2.3).add(3)).sub(0.5).abs()).mul(0.6))
  const grown = smoothstep(0, 0.12, now.warm.mul(1.2).mul(float(1).sub(now.home)).mul(0.32).sub(p.y.sub(0.86)))
  const onShade = smoothstep(0.4, 0, kind.sub(KIND.shade).abs())
  return float(1).sub(max(contact, cast).mul(onTable)).mul(float(1).sub(onShade.mul(0.5))).mul(float(1).sub(veins.mul(grown).mul(onShade).mul(0.7)))
}

const glow = ({ p }: Place): N => {
  const way = onWay(p)
  const q = p.xz.mul(34)
  const cell = floor(q)
  const inCell = fract(q).sub(0.5).add(vec2(hash21(cell), hash21(cell.add(7))).sub(0.5).mul(0.6))
  const id = hash21(cell.add(19))
  const width = float(0.12).add(sin(way.s.mul(17)).mul(0.03))
  const dense = way.off.div(width).pow(2).negate().exp()
  const blink = sin(now.life.mul(2).add(id.mul(40))).mul(0.3).add(0.8)
  const spores = smoothstep(id.mul(0.24).add(0.05), 0.0, length(inCell)).mul(smoothstep(float(1).sub(dense), float(1.15).sub(dense), id.add(0.12))).mul(blink)
  const slime = way.off.div(0.05).add(sin(way.s.mul(30)).mul(0.3)).pow(2).negate().exp()
  const colour = mix(vec3(0.35, 0.95, 0.85), amber.mul(1.3), smoothstep(0.1, 0.9, way.s))
  const path = colour.mul(spores.mul(30).add(dense.mul(1.2)).add(slime.mul(3.2))).mul(way.there).add(colour.mul(way.head).mul(dense).mul(9))
  // Light of its lens and of the open fan on the table.
  const table = smoothstep(0.06, 0.02, p.y.sub(TABLE.y).abs())
  const d = length(vec2(p.x.sub(HOME.x), p.z.sub(HOME.z).sub(0.12)))
  const lens = amber.mul(float(0.012).div(d.mul(d).add(0.012))).mul(0.5).mul(table)
  // The open fan colours the table in front of it.
  const x = p.x.sub(HOME.x)
  const fan = mix(mix(vec3(0.9, 0.45, 0.14), vec3(0.10, 0.30, 0.55).mul(now.rain).add(vec3(0.5, 0.2, 0.08)), smoothstep(0.0, 0.14, x)), vec3(0.55, 0.10, 0.06), smoothstep(0.2, 0.42, x))
  const spill = fan.mul(x.div(0.42).pow(2).negate().exp()).mul(p.z.sub(HOME.z).sub(0.02).div(0.30).pow(2).negate().exp()).mul(now.day.clamp(0, 1)).mul(1.1).mul(table)
  return path.add(lens).add(spill)
}

const Wesen = () => {
  const light = useLight('a')
  const body = useBody()
  const { skin, eye } = useMemo(() => ({ skin: bodyMaterial(light), eye: eyeMaterial(light) }), [light])
  return (
    <>
      <Room look="a" shade={shade} glow={glow} />
      <mesh geometry={body} material={skin} position={HOME} frustumCulled={false} />
      <mesh geometry={ball} material={eye} position={[HOME.x, HOME.y + 0.1445, HOME.z + 0.0335]} scale={0.0208} />
      <Limbs light={light} />
      <Fan light={light} />
      {EVENTS.map((e) => (
        <Event key={e.hour} light={light} {...e} />
      ))}
      <Leave light={light} />
      <Bud light={light} />
      <Subtitle text="Wie wird mein Tag?" font={FONT} colour={vec3(1.1, 1.05, 0.95)} shown={now.ask} />
      <Subtitle text="Mach das etwas wärmer." font={FONT} colour={vec3(1.1, 1.05, 0.95)} shown={now.say} />
      <Subtitle text="Regen um drei. Zehn Minuten früher bleibst du trocken." font={FONT} colour={vec3(1.5, 0.95, 0.45)} shown={now.warn} />
    </>
  )
}
export default Wesen
