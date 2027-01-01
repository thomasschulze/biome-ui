/**
 * The room: its real geometry, with the light rendered from the eyes projected back onto it. A sketch can let light
 * fall on it (`glow`, multiplied with the colour of the thing), darken it (`shade`) and take things out (`without`).
 */
import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import { BackSide, BufferAttribute, BufferGeometry, FileLoader, MeshBasicNodeMaterial, SphereGeometry } from 'three/webgpu'
import { T, type N } from '../tsl.ts'
import type { Look } from '../story/story.ts'
import { directionTo, useLight } from './light.ts'

const { positionWorld, normalWorld, vec3, float, attribute } = T

/** Kinds of things in room.bin. */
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
  /** The small picture beside the window is not in the light of every look, so its shape has to go as well. */
  bare?: boolean
}

const parse = (data: ArrayBuffer, without: readonly number[], bare: boolean) => {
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
  const picture = (v: number) => {
    const [x = 0, y = 0, z = 0] = position.subarray(v * 3, v * 3 + 3)
    return x > -1560 && x < -880 && y > 1250 && y < 1900 && z > -3898 && z < -3780
  }
  if (without.length || bare) {
    const list: number[] = []
    for (let i = 0; i < indices; i += 3) {
      const [a, b, c] = [index[i] as number, index[i + 1] as number, index[i + 2] as number]
      if (!without.includes(kind[a] as number) && !(bare && (picture(a) || picture(b) || picture(c)))) list.push(a, b, c)
    }
    kept = Uint32Array.from(list)
  }
  geometry.setIndex(new BufferAttribute(kept, 1))
  return geometry
}

const nothing: readonly number[] = []

export const Room = ({ look, glow, shade, without = nothing, bare = false }: Props) => {
  const light = useLight(look)
  const data = useLoader(FileLoader, `${import.meta.env.BASE_URL}room/room.bin`, (l) => (l as FileLoader).setResponseType('arraybuffer')) as unknown as ArrayBuffer
  const geometry = useMemo(() => parse(data, without, bare), [data, without, bare])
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
