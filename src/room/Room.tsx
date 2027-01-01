/**
 * The room: its real geometry, with the light rendered from the eyes projected back onto it. A sketch can let light
 * fall on it (`glow`, multiplied with the colour of the thing), darken it (`shade`) and take things out (`without`).
 */
import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import { BackSide, BufferAttribute, BufferGeometry, FileLoader, MeshBasicNodeMaterial, SphereGeometry } from 'three/webgpu'
import { T, type N } from '../tsl.ts'
import type { Look } from '../story/story.ts'
import { directionTo, useLight, type Light } from './light.ts'

const { positionWorld, normalWorld, vec3, float, attribute } = T

/** Kinds of things in room.bin, and in room_b.bin for B, whose furniture was set right after the choice. */
export const KIND = { other: 0, table: 1, floor: 2, rug: 3, shade: 4, lamp: 5, wall: 6, door: 7, curtain: 8 } as const

export interface Place {
  p: N
  n: N
  kind: N
}

interface Props {
  look: Look
  glow?: (at: Place) => N
  shade?: (at: Place) => N
  without?: readonly number[]
  /** Another light than the one of the look, and a place that something else draws now. */
  light?: Light
  cleared?: (x: number, y: number, z: number) => boolean
}

const parse = (data: ArrayBuffer, without: readonly number[], cleared?: Props['cleared']) => {
  const [count = 0, indices = 0] = new Uint32Array(data, 0, 2)
  let at = 8
  const index = new Uint32Array(data, at, indices)
  const position = new Int16Array(data, (at += indices * 4), count * 3)
  const normal = new Int8Array(data, (at += count * 6), count * 3)
  const kind = new Uint8Array(data, at + count * 3, count)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position, (v) => v / 1000), 3))
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(normal, (v) => v / 127), 3))
  geometry.setAttribute('kind', new BufferAttribute(Float32Array.from(kind), 1))
  let kept: Uint32Array = index
  if (without.length) {
    const list: number[] = []
    for (let i = 0; i < indices; i += 3) {
      const [a, b, c] = [index[i] as number, index[i + 1] as number, index[i + 2] as number]
      if (!without.includes(kind[a] as number)) list.push(a, b, c)
    }
    kept = Uint32Array.from(list)
  }
  if (cleared) {
    const inside = (i: number) => cleared((position[i * 3] as number) / 1000, (position[i * 3 + 1] as number) / 1000, (position[i * 3 + 2] as number) / 1000)
    kept = kept.filter((_, i) => !inside(kept[i - (i % 3)] as number))
  }
  geometry.setIndex(new BufferAttribute(kept, 1))
  return geometry
}

const nothing: readonly number[] = []

export const Room = ({ look, glow, shade, without = nothing, light: given, cleared }: Props) => {
  const plain = useLight(look)
  const light = given ?? plain
  const data = useLoader(FileLoader, `${import.meta.env.BASE_URL}room/${look === 'b' ? 'room_b' : 'room'}.bin`, (l) => (l as FileLoader).setResponseType('arraybuffer')) as unknown as ArrayBuffer
  const geometry = useMemo(() => parse(data, without, cleared), [data, without, cleared])
  const { room, outside, sky } = useMemo(() => {
    const room = new MeshBasicNodeMaterial({ side: 2 })
    const p = positionWorld
    const dir = directionTo(p)
    const at: Place = { p, n: normalWorld, kind: attribute('kind', 'float') }
    let c = light.seen(dir)
    if (shade) c = c.mul(shade(at))
    if (glow) c = c.add(light.albedo(dir).max(0.02).mul(glow(at)))
    room.colorNode = vec3(c)
    room.fog = false
    // What is seen through the window and between leaves lies far away.
    const outside = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false })
    outside.colorNode = vec3(light.seen(directionTo(p))).mul(float(1))
    return { room, outside, sky: new SphereGeometry(40, 48, 32) }
  }, [light, glow, shade])
  return (
    <>
      <mesh geometry={sky} material={outside} renderOrder={-2} frustumCulled={false} />
      <mesh geometry={geometry} material={room} renderOrder={-1} frustumCulled={false} />
    </>
  )
}
