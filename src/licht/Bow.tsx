/** The light of the lamp, opened to an arc from cool to warm. It leaves the shade as light and goes back into it. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, MeshBasicNodeMaterial, PlaneGeometry, type Mesh } from 'three/webgpu'
import { BULB } from '../room/places.ts'
import { T, type N } from '../tsl.ts'
import { tides } from './director.ts'

const { vec2, vec3, float, mix, smoothstep, atan, length, positionLocal, exp } = T

const plane = new PlaneGeometry(0.9, 0.9)

export const Bow = () => {
  const m = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
    const arc = tides.arc.node as N
    const q = positionLocal.xy
    const r = length(q)
    const R = mix(float(0.13), float(0.31), arc).toVar()
    // While it is young it is wide and soft, light around a shade; then it gathers to a line.
    const width = mix(float(0.05), float(0.0085), arc.pow(0.7))
    const across = r.sub(R).div(width).toVar()
    const t = atan(q.x, q.y).div(2.3).add(0.5).toVar()
    const open = mix(float(0.05), float(0.5), arc)
    const ends = smoothstep(open, open.sub(0.10), t.sub(0.5).abs())
    const colour = mix(mix(vec3(0.62, 0.84, 1.2), vec3(1.2, 1.12, 0.95), smoothstep(0, 0.45, t)), vec3(1.5, 0.60, 0.16), smoothstep(0.45, 0.95, t))
    const split = vec3(exp(across.add(0.5).pow(2).negate()), exp(across.pow(2).negate()), exp(across.sub(0.5).pow(2).negate()))
    const band = colour.mul(split).mul(1.25)
    const veil = colour.mul(smoothstep(0.12, 0.3, r)).mul(smoothstep(R.add(0.004), R.sub(0.06), r)).mul(0.10)
    // A bead of light on it shows how warm it is.
    const a = tides.warm.node.mul(1.15).sub(0.62)
    const bead = length(q.sub(vec2(a.sin(), a.cos()).mul(R)))
    const drop = exp(bead.div(0.0135).pow(2).negate()).mul(3.2).add(exp(bead.div(0.045).pow(2).negate()).mul(0.55))
    const tone = mix(vec3(1.0, 0.97, 0.92), vec3(1.4, 0.80, 0.40), tides.warm.node)
    m.colorNode = band.add(veil).mul(ends).add(tone.mul(drop)).mul(smoothstep(0, 0.35, arc))
    return m
  }, [])
  const mesh = useRef<Mesh>(null)
  useFrame(({ camera }) => {
    if (!mesh.current) return
    mesh.current.quaternion.copy(camera.quaternion)
    mesh.current.visible = tides.arc.value > 0.0005
  })
  return <mesh ref={mesh} geometry={plane} material={m} position={BULB} renderOrder={6} />
}
