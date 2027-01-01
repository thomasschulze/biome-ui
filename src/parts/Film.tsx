/** The eye, the clock and the film stock: moves the camera, tells the story and grades the picture. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { MathUtils, PerspectiveCamera, RenderPipeline, Vector2, Vector3, type WebGPURenderer } from 'three/webgpu'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { BULB, EYE } from '../room/places.ts'
import { camera as cameraAt, now, tell, Teller, type Look } from '../story/story.ts'
import { eyes } from './eyes.ts'
import { hash21, T, type N } from '../tsl.ts'

const { pass, uv, vec2, vec3, vec4, float, dot, mix, smoothstep, length, uniform } = T

/** Filmed, the time comes from outside and not from a clock. */
interface Still {
  value: number
}
export const film: {
  time: number | null
  /** Sketch B: what is played, and a fixed view instead of the director's, for a close look. */
  act: 'day' | 'shower' | 'rain' | 'books' | 'window'
  view: Record<'yaw' | 'pitch' | 'fov' | 'far', Still> | null
} = { time: null, act: 'day', view: null }

const STOCK = {
  // Teal shadows, amber lights, heavy grain, dark corners.
  a: { exposure: 1.0, lift: [0.0, 0.010, 0.012], gain: [1.04, 1.0, 0.92], contrast: 1.12, saturation: 0.95, grain: 0.055, corner: 0.75, bloom: 0.55, threshold: 0.9 },
  b: { exposure: 1.0, lift: [0.006, 0.007, 0.009], gain: [1.0, 1.0, 1.0], contrast: 1.0, saturation: 1.0, grain: 0.012, corner: 0.18, bloom: 0.18, threshold: 1.3 },
  c: { exposure: 1.05, lift: [0.005, 0.004, 0.004], gain: [1.0, 1.0, 1.0], contrast: 1.06, saturation: 0.88, grain: 0.025, corner: 0.45, bloom: 0.28, threshold: 1.1 },
} as const

export const Film = ({ look }: { look: Look }) => {
  const renderer = useThree((s) => s.renderer) as unknown as WebGPURenderer
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const teller = useMemo(() => new Teller(), [])
  const pointer = useRef(new Vector2())
  const gaze = useRef(new Vector2())

  const pipeline = useMemo(() => {
    const s = STOCK[look]
    const picture = pass(scene, camera)
    const c = picture.getTextureNode('output')
    const glow = bloom(c, s.bloom, 0.55, s.threshold) as N
    const at = uv()
    const aspect = uniform(16 / 9)
    let x: N = c.rgb.add(glow.rgb).mul(s.exposure)
    const off = length(at.sub(0.5).mul(vec2(aspect, 1)))
    x = x.mul(mix(float(1), smoothstep(1.15, 0.25, off), s.corner))
    // Filmic curve, then the colours of the stock.
    x = x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)).clamp(0, 1)
    x = x.mul(vec3(...s.gain)).add(vec3(...s.lift))
    x = mix(vec3(dot(x, vec3(0.2126, 0.7152, 0.0722))), x, s.saturation)
    x = x.clamp(0, 1).pow(1 / 2.2)
    x = x.sub(0.5).mul(s.contrast).add(0.5)
    const noise = hash21(at.mul(vec2(1280, 720)).floor().add(now.life.mul(24).floor().mul(vec2(37.7, 17.3))))
    x = x.add(noise.sub(0.5).mul(s.grain))
    const p = new RenderPipeline(renderer, vec4(x.clamp(0, 1), 1))
    p.outputColorTransform = false
    return p
  }, [renderer, scene, camera, look])

  useEffect(() => {
    const move = (e: PointerEvent) => pointer.current.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    const gesture = () => teller.gesture()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') teller.gesture()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('click', gesture)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('click', gesture)
      window.removeEventListener('keydown', key)
      pipeline.dispose()
    }
  }, [teller, pipeline])

  const lamp = useMemo(() => new Vector3(), [])
  useFrame(
    (_, delta) => {
      const filmed = film.time
      const dt = Math.min(delta, 0.05)
      let t = filmed ?? 0
      if (filmed === null) {
        // The gaze is on the lamp when the pointer is, or when Enter is all somebody has.
        lamp.copy(BULB).project(camera)
        t = teller.step(dt, Math.hypot((lamp.x - pointer.current.x) * 1.6, lamp.y - pointer.current.y) < 0.38 || pointer.current.x < -0.85)
        now.life.value = (now.life.value as number) + dt
        gaze.current.lerp(pointer.current, 1 - Math.exp(-dt * 3))
      } else now.life.value = filmed + 20
      tell(t)
      const { yaw, pitch, fov } = cameraAt(t, look)
      const life = now.life.value as number
      // A head is never quite still.
      const y = yaw + Math.sin(life * 0.7) * 0.22 + Math.sin(life * 1.63) * 0.08 + gaze.current.x * 3
      const p = pitch + Math.sin(life * 0.9 + 1) * 0.16 + gaze.current.y * 2
      camera.position.set(EYE.x + Math.sin(life * 0.5) * 0.008, EYE.y + Math.sin(life * 1.1) * 0.005, EYE.z)
      camera.rotation.set(MathUtils.degToRad(p), MathUtils.degToRad(-y), MathUtils.degToRad(Math.sin(life * 0.43) * 0.15), 'YXZ')
      camera.fov = fov * (size.width / size.height < 16 / 9 ? 1 + (16 / 9 - size.width / size.height) * 0.15 : 1)
      camera.near = 0.05
      camera.far = 100
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      eyes.camera = camera
    },
    { phase: 'start' },
  )
  useFrame(() => pipeline.render(), { phase: 'render' })
  return null
}
