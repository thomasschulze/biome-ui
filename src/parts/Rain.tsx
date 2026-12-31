import { useMemo } from 'react'
import { InstancedBufferAttribute, InstancedBufferGeometry, MeshBasicNodeMaterial, PlaneGeometry, type BufferAttribute } from 'three/webgpu'
import { now } from '../story/story.ts'
import { T } from '../tsl.ts'

const { vec3, float, mix, smoothstep, attribute, positionLocal, fract, uv, instanceIndex } = T

interface Props {
  x: number
  z: number
  /** Where it begins, how far it falls, how wide it is, in metres. */
  top: number
  fall: number
  wide: [number, number]
  count: number
  strength?: number
}

/** Threads of rain that fall on one place. */
export const Rain = ({ x, z, top, fall: depth, wide, count, strength = 0.8 }: Props) => {
  const { g, m } = useMemo(() => {
    const g = new InstancedBufferGeometry()
    const thread = new PlaneGeometry(0.0021, 1)
    g.index = thread.index
    g.setAttribute('position', thread.attributes.position as BufferAttribute)
    g.setAttribute('uv', thread.attributes.uv as BufferAttribute)
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const f = (k: number) => (((Math.sin(i * k) * 43758.5453) % 1) + 1) % 1
      seed.set([(f(12.9) + f(78.2) - 1) * wide[0], (f(39.4) - 0.5) * wide[1], f(93.9), 0.7 + f(27.1) * 0.6], i * 4)
    }
    g.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
    g.instanceCount = count
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const s = attribute('seed', 'vec4')
    const fall = fract(s.z.add(now.life.mul(1.15).mul(s.w)))
    const long = float(0.055)
    m.positionNode = vec3(positionLocal.x.add(s.x).add(x), positionLocal.y.mul(long).add(top).sub(fall.mul(fall.mul(0.4).add(0.6)).mul(depth)), s.y.add(z))
    // A thread of water is bright on one side and dark on the other.
    m.colorNode = vec3(mix(vec3(0.16, 0.20, 0.25), vec3(1.5), smoothstep(0.35, 0.65, uv().x)))
    m.opacityNode = smoothstep(0, 0.4, uv().y).mul(smoothstep(1, 0.7, uv().y)).mul(now.rain).mul(strength).mul(smoothstep(0, 0.08, fall)).add(instanceIndex.toFloat().mul(0))
    return { g, m }
  }, [x, z, top, depth, wide, count, strength])
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={5} />
}
