/** The light of the room, rendered once from the eyes, looked up by direction. */
import { useLoader } from '@react-three/fiber'
import { ClampToEdgeWrapping, Color, LinearMipmapLinearFilter, NoColorSpace, TextureLoader, type Texture } from 'three/webgpu'
import { T, type N } from '../tsl.ts'
import { now, type Look } from '../story/story.ts'
import { EYE, VIEW } from './places.ts'
import peaks from './light.json'

const { vec2, vec3, float, atan, asin, texture, uniform, normalize, mix } = T
const rad = Math.PI / 180

/** How each film is exposed: the brightest it shows, the day, the lamp before and after "etwas wärmer", and how much the day steps back for it. */
const GRADE = {
  a: { cap: 1.5, day: 11, lamp: 1.5, cool: '#ffd9a8', warm: '#ff9a45', more: 1.55, dim: 0.75, sky: '#ffffff' },
  b: { cap: 1.2, day: 2.1, lamp: 0.8, cool: '#fff1e0', warm: '#ffb066', more: 2.6, dim: 0.42, sky: '#ffffff' },
  c: { cap: 2.0, day: 23, lamp: 0.85, cool: '#fff0dc', warm: '#ffa04e', more: 1.9, dim: 0.6, sky: '#d6ecff' },
} as const

export interface Light {
  /** Light that reaches the eye from a direction, without what the interface adds. `blur` in mipmap steps. */
  seen: (dir: N, blur?: N) => N
  day: (dir: N, blur?: N) => N
  lamp: (dir: N, blur?: N) => N
  albedo: (dir: N) => N
  /** Colour and strength of the lamp right now. */
  lampColour: N
  dayGain: N
}

const eye = vec3(EYE.x, EYE.y, EYE.z)
export const directionTo = (p: N): N => normalize(p.sub(eye))

export const useLight = (look: Look): Light => {
  const base = import.meta.env.BASE_URL
  const maps = useLoader(TextureLoader, ['day', 'lamp', 'albedo'].map((n) => `${base}room/${look}_${n}.webp`)) as Texture[]
  return lightOf(look, maps)
}

const made = new WeakMap<Texture, Light>()
const lightOf = (look: Look, maps: Texture[]): Light => {
  const [day, lamp, albedo] = maps as [Texture, Texture, Texture]
  const known = made.get(day)
  if (known) return known
  for (const m of maps) {
    m.colorSpace = NoColorSpace
    m.wrapS = m.wrapT = ClampToEdgeWrapping
    m.minFilter = LinearMipmapLinearFilter
    m.anisotropy = 4
  }
  const g = GRADE[look]
  const at = (dir: N) =>
    vec2(
      atan(dir.x, dir.z.negate()).div(rad).sub(VIEW[0]).div(VIEW[1] - VIEW[0]),
      asin(dir.y.clamp(-1, 1)).div(rad).sub(VIEW[2]).div(VIEW[3] - VIEW[2]),
    )
  // Level given by hand: at the seam behind the person the automatic one would jump.
  const read = (map: Texture, peak: number, power = 4) => (dir: N, blur: N = float(0)) => texture(map, at(dir)).level(blur).rgb.pow(power).mul(peak)
  const cool = new Color(g.cool)
  const warm = new Color(g.warm)
  const lampColour = mix(uniform(cool), uniform(warm), now.warm).mul(mix(float(g.lamp), float(g.lamp * g.more), now.warm))
  const dayGain = uniform(new Color(g.sky)).mul(mix(float(g.day), float(g.day * g.dim), now.warm))
  const rawDay = read(day, peaks[look].day)
  const rawLamp = read(lamp, peaks[look].lamp)
  const light: Light = {
    day: (d, b) => rawDay(d, b).mul(dayGain),
    lamp: (d, b) => rawLamp(d, b).mul(lampColour),
    seen: (d, b) => {
      const all = rawDay(d, b).mul(dayGain).add(rawLamp(d, b).mul(lampColour))
      // Bright things keep their drawing instead of burning out.
      return all.div(all.div(g.cap).add(1)).mul(1.15)
    },
    albedo: read(albedo, 1, 2.2),
    lampColour,
    dayGain,
  }
  made.set(day, light)
  return light
}
