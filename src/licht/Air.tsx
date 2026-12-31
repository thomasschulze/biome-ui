/** What the sun shows in the air: its beam, the dust in it, and the small cloud over the afternoon. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, InstancedBufferAttribute, InstancedBufferGeometry, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, type BufferAttribute, type Mesh } from 'three/webgpu'
import { EYE, TABLE } from '../room/places.ts'
import { now } from '../story/story.ts'
import { fbm2, hash21, noise2, T, type N } from '../tsl.ts'
import { DEPTH, HEIGHT, inBeam, RAIN, SUN } from './day.ts'
import { sunward } from './water.ts'
import { tides } from './director.ts'

const { Fn, If, Loop, vec2, vec3, float, mix, smoothstep, step, abs, length, normalize, sin, uv, attribute, positionLocal, positionWorld, cameraPosition, cameraViewMatrix, modelViewMatrix, cameraProjectionMatrix, screenCoordinate, vec4, instanceIndex } = T

const around = new SphereGeometry(0.3, 24, 16)

export const Beam = ({ steps }: { steps: number }) => {
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ side: BackSide, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending })
    m.colorNode = Fn(() => {
      const v = normalize(positionWorld.sub(cameraPosition)).toVar()
      const sum = float(0).toVar()
      If(v.z.lessThan(-0.3), () => {
        const dt = float(3.3 / steps).div(v.z.negate()).toVar()
        const t = float(0.6).div(v.z.negate()).add(dt.mul(hash21(screenCoordinate.xy))).toVar()
        Loop(steps, () => {
          const p = cameraPosition.add(v.mul(t)).toVar()
          const over = step(TABLE.far, p.z).mul(step(p.z, TABLE.near)).mul(step(abs(p.x), TABLE.right))
          const free = step(over.mul(TABLE.y), p.y)
          const smoke = noise2(p.xy.mul(3.1).add(vec2(p.z.mul(2.3), now.life.mul(0.09)))).mul(0.9).add(0.45)
          sum.addAssign(inBeam(p, 0.03).mul(free).mul(smoke).mul(dt))
          t.addAssign(dt)
        })
      })
      return vec3(1, 0.93, 0.82).mul(sum).mul(sunward(v).pow(4).mul(0.055).add(0.010))
    })()
    return m
  }, [steps])
  const mesh = useRef<Mesh>(null)
  useFrame(({ camera }) => mesh.current?.position.copy(camera.position))
  return <mesh ref={mesh} geometry={around} material={material} frustumCulled={false} renderOrder={8} position={EYE} />
}

export const Dust = ({ count }: { count: number }) => {
  const { g, m } = useMemo(() => {
    const g = new InstancedBufferGeometry()
    const card = new PlaneGeometry(1, 1)
    g.index = card.index
    g.setAttribute('position', card.attributes.position as BufferAttribute)
    g.setAttribute('uv', card.attributes.uv as BufferAttribute)
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) [12.9, 78.2, 39.4, 93.9].forEach((k, j) => (seed[i * 4 + j] = (((Math.sin((i + 1) * k) * 43758.5453) % 1) + 1) % 1))
    g.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
    g.instanceCount = count
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
    const s = attribute('seed', 'vec4')
    // Spread over the beam between window and table, and drifting in it.
    const along = s.z.mul(0.95).add(0.12)
    const at = vec3(s.x.sub(0.5).mul(1.1).add(0.15), s.y.mul(1.3).add(0.84), -3.95)
      .sub(vec3(SUN.x, SUN.y, SUN.z).mul(along.mul(2.86 * 0.62)))
      .add(vec3(sin(now.life.mul(s.w.mul(0.3).add(0.1)).add(s.x.mul(40))).mul(0.05), sin(now.life.mul(0.21).add(s.z.mul(50))).mul(0.04), sin(now.life.mul(0.17).add(s.y.mul(60))).mul(0.05)))
      .toVar()
    const size = s.w.mul(s.w).mul(0.0022).add(0.0011)
    const view = cameraViewMatrix.mul(vec4(at, 1))
    m.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionLocal.xy.mul(size), 0, 0)))
    const lit = T.varying(inBeam(at, 0.03).mul(step(TABLE.y + 0.01, at.y)).mul(sin(now.life.mul(s.x.add(0.5)).add(s.y.mul(30))).mul(0.4).add(0.6)))
    const r = length(uv().sub(0.5)).mul(2)
    m.colorNode = vec3(1, 0.94, 0.84).mul(lit).mul(smoothstep(1, 0.2, r)).mul(0.9).add(instanceIndex.toFloat().mul(0)).add(modelViewMatrix.element(0).x.mul(0))
    return { g, m }
  }, [count])
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={7} />
}

export const CLOUD = HEIGHT + 0.27

export const Cloud = () => {
  const { plane, m } = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const q = uv().sub(0.5).mul(2).toVar()
    const come = tides.rain.node as N
    const puff = (o: N) => {
      const p = q.add(o).div(come.mul(0.5).add(0.5))
      const base = length(p.sub(vec2(-0.36, -0.12)).mul(vec2(1.7, 2.2))).oneMinus().max(0)
        .add(length(p.sub(vec2(0.04, 0.06)).mul(vec2(1.5, 1.7))).oneMinus().max(0))
        .add(length(p.sub(vec2(0.42, -0.10)).mul(vec2(1.8, 2.4))).oneMinus().max(0))
      const drift = vec2(now.life.mul(0.05), now.life.mul(-0.02))
      return base.add(fbm2(p.mul(2.8).add(drift)).sub(0.5).mul(0.95)).add(fbm2(p.mul(7).sub(drift)).sub(0.5).mul(0.35))
    }
    const d = puff(vec2(0, 0)).toVar()
    const lit = d.sub(puff(vec2(0.03, 0.14))).mul(0.8).add(0.5).clamp(0, 1)
    m.colorNode = vec3(mix(vec3(0.12, 0.145, 0.19), vec3(0.80, 0.80, 0.79), lit.mul(smoothstep(-0.5, 0.5, q.y)).mul(0.85).add(0.08)))
    m.opacityNode = smoothstep(0.22, 0.95, d).mul(smoothstep(1, 0.7, length(q))).mul(smoothstep(0, 0.6, come)).mul(0.88)
    return { plane: new PlaneGeometry(0.40, 0.21), m }
  }, [])
  const mesh = useRef<Mesh>(null)
  useFrame(({ camera }) => {
    if (!mesh.current) return
    mesh.current.quaternion.copy(camera.quaternion)
    mesh.current.visible = tides.rain.value > 0.001
  })
  return <mesh ref={mesh} geometry={plane} material={m} position={[RAIN, CLOUD + 0.03, DEPTH]} renderOrder={6} />
}
