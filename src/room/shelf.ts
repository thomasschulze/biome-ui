/**
 * The sideboard of B once more, sharper than the rest of the room and with its books apart: rendered by
 * scripts/room/books.py, laid over the picture of the room here. So the row can be looked at closely, and a book can go.
 */
import { useLoader } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, FileLoader, LinearMipmapLinearFilter, NoColorSpace, TextureLoader, Vector3, type Texture } from 'three/webgpu'
import { sharpness } from '../licht/quality.ts'
import { T, type N } from '../tsl.ts'
import { weathered, type Light } from './light.ts'
import type { Corner } from './Room.tsx'
import info from './shelf.json'

const { Fn, If, vec2, vec3, float, asin, atan, texture, mix, smoothstep, uniform, log2, max, min } = T
const rad = Math.PI / 180

/** Degrees the pictures cover, as in books.py, and how many pixels they have for one. */
const SHELF = { view: [-15, 18, -19.5, -3], fine: 62 } as const
const ROW = { view: [1.5, 11.5, -13.5, -7.5], fine: 110 } as const

const NAMES = ['shelf_fine', 'shelf_half', 'row_day', 'row_lamp', 'row_albedo', 'row_cast', 'row_overcast', 'row_evening'] as const
type Maps = Record<(typeof NAMES)[number], Texture>
type Layer = 'day' | 'albedo' | 'lamp' | 'cast' | 'overcast' | 'evening'
/**
 * Those of the sideboard share two files, as WebGPU lets a shader read 16 pictures and the room needs the others. Column and
 * row from above, how many of each there are, and how often the picture was halved.
 */
const SHARED: Record<Layer, readonly [map: 'shelf_fine' | 'shelf_half', column: number, row: number, columns: number, rows: number, halved: number]> = {
  day: ['shelf_fine', 0, 0, 1, 2, 0],
  albedo: ['shelf_fine', 0, 1, 1, 2, 0],
  lamp: ['shelf_half', 0, 0, 2, 2, 1],
  cast: ['shelf_half', 1, 0, 2, 2, 1],
  overcast: ['shelf_half', 0, 1, 2, 2, 1],
  evening: ['shelf_half', 1, 1, 2, 2, 1],
}

/** Borders of the picture of the sideboard as planes through the eyes: how far inside each of them a corner lies. */
const borders = ([x, y, z]: Corner): number[] => {
  const [left, right, foot, head] = SHELF.view.map((a) => a * rad) as [number, number, number, number]
  // A line of equal height in the picture is no plane; the lowest plane that holds it is a little steeper.
  const lowest = Math.tan(foot) / Math.cos(Math.max(-left, right))
  return [x * Math.cos(left) + z * Math.sin(left), -z * Math.sin(right) - x * Math.cos(right), y + z * lowest, -z * Math.tan(head) - y]
}
/** True if a triangle may reach into it: unless all its corners lie beyond the same border. */
export const onShelf = (corners: readonly Corner[]): boolean => {
  const all = corners.map(borders)
  return [0, 1, 2, 3].every((i) => all.some((b) => (b[i] as number) > 0))
}

/** 1 when the open book leans in front of the row: then its shadow lies there. */
export const landed = uniform(0)

export interface Shelf {
  /** The room with the sharper sideboard in it. */
  room: Light
  /** The volumes of the row. */
  row: Pick<Light, 'seen' | 'albedo'>
  /** What a thing of a colour looks like in front of the row, for a side it turns to the light. */
  lit: (albedo: N, normal: N, open: N) => N
}

const made = new WeakMap<Light, Shelf>()

const build = (light: Light, maps: Maps): Shelf => {
  for (const m of Object.values(maps)) {
    m.colorSpace = NoColorSpace
    m.wrapS = m.wrapT = ClampToEdgeWrapping
    m.minFilter = LinearMipmapLinearFilter
    m.anisotropy = 4
  }
  const tone = (all: N) => all.div(all.div(1.2).add(1)).mul(1.15)
  const part = ({ view, fine }: typeof SHELF | typeof ROW, name: 'shelf' | 'row') => {
    const at = (dir: N) =>
      vec2(
        atan(dir.x, dir.z.negate()).div(rad).sub(view[0]).div(view[1] - view[0]),
        asin(dir.y.clamp(-1, 1)).div(rad).sub(view[2]).div(view[3] - view[2]),
      )
    // Levels by hand, as inside a branch nothing can be compared with the pixel beside.
    const level = max(log2(float(fine / rad).div(sharpness)), 0)
    const read = (layer: Layer, q: N, power: number) => {
      if (name === 'row') return texture(maps[`row_${layer}`], q).level(layer === 'cast' ? 0 : layer === 'lamp' || layer === 'evening' ? max(level.sub(1), 0) : level).rgb.pow(power)
      const [map, column, line, columns, rows, halved] = SHARED[layer]
      // A little inside its borders, so that the neighbour in the file does not show.
      const inner = q.clamp(0.002, 0.998).add(vec2(column, rows - 1 - line)).div(vec2(columns, rows))
      return texture(maps[map], inner).level(max(level.sub(halved), 0)).rgb.pow(power)
    }
    return {
      at,
      seen: (q: N) => {
        const shadow = mix(float(1), read('cast', q, 1).r, landed)
        const of = (layer: 'day' | 'overcast' | 'evening') => read(layer, q, 4).mul(info[`${name}_${layer}`])
        const day = weathered(of('day'), () => of('overcast'), () => of('evening')).mul(light.dayGain).mul(shadow)
        return tone(day.add(read('lamp', q, 4).mul(info[`${name}_lamp`]).mul(light.lampColour)))
      },
      albedo: (q: N) => read('albedo', q, 2.2),
    }
  }
  const shelf = part(SHELF, 'shelf')
  const row = part(ROW, 'row')
  /** Soft at its borders, where the two pictures of the room meet. */
  const inside = (q: N) => {
    const edge = min(min(q.x, q.x.oneMinus()).mul(SHELF.view[1] - SHELF.view[0]), min(q.y, q.y.oneMinus()).mul(SHELF.view[3] - SHELF.view[2]))
    return smoothstep(0.05, 0.7, edge)
  }
  const laid = (under: (dir: N) => N, over: (q: N) => N) =>
    Fn(([dir]: N[]) => {
      const q = shelf.at(dir).toVar()
      const there = inside(q).toVar()
      const c = vec3(0).toVar()
      If(there.lessThan(1), () => {
        c.assign(under(dir))
      })
      If(there.greaterThan(0), () => {
        c.assign(mix(c, over(q), there))
      })
      return c
    })
  const seen = laid((d) => light.seen(d), shelf.seen)
  const albedo = laid((d) => light.albedo(d), shelf.albedo)
  const cube = (sides: number[][], n: N) => {
    const [px, py, pz, nx, ny, nz] = sides.map((s) => vec3(...s)) as [N, N, N, N, N, N]
    const w = n.mul(n)
    return mix(nx, px, n.x.greaterThan(0).select(1, 0)).mul(w.x).add(mix(ny, py, n.y.greaterThan(0).select(1, 0)).mul(w.y)).add(mix(nz, pz, n.z.greaterThan(0).select(1, 0)).mul(w.z))
  }
  return {
    room: { ...light, seen: (d) => seen(d), albedo: (d) => albedo(d) },
    row: { seen: (d) => row.seen(row.at(d)), albedo: (d) => row.albedo(row.at(d)) },
    lit: (colour, n, open) => tone(colour.mul(open).mul(weathered(cube(info.ball_day, n), () => cube(info.ball_overcast, n), () => cube(info.ball_evening, n)).mul(light.dayGain).add(cube(info.ball_lamp, n).mul(light.lampColour)))),
  }
}

export const useShelf = (light: Light): Shelf => {
  const base = import.meta.env.BASE_URL
  const list = useLoader(TextureLoader, NAMES.map((n) => `${base}room/${n}.webp`)) as Texture[]
  const known = made.get(light)
  if (known) return known
  const shelf = build(light, Object.fromEntries(NAMES.map((n, i) => [n, list[i]])) as Maps)
  made.set(light, shelf)
  return shelf
}

/** The volumes, in metres. Tenths of a millimetre from the corner of the row in the file. */
export const useVolumes = (corner: Vector3): BufferGeometry => {
  const data = useLoader(FileLoader, `${import.meta.env.BASE_URL}room/books.bin`, (l) => (l as FileLoader).setResponseType('arraybuffer')) as unknown as ArrayBuffer
  const known = volumes.get(data)
  if (known) return known
  const [count = 0, indices = 0] = new Uint32Array(data, 0, 2)
  const geometry = new BufferGeometry()
  const c = corner.toArray()
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(data, 8, count * 3), (v, i) => v / 10000 + (c[i % 3] as number)), 3))
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(new Int8Array(data, 8 + count * 6 + indices * 2, count * 3), (v) => v / 127), 3))
  geometry.setIndex(new BufferAttribute(new Uint16Array(data, 8 + count * 6, indices), 1))
  volumes.set(data, geometry)
  return geometry
}
const volumes = new WeakMap<ArrayBuffer, BufferGeometry>()
