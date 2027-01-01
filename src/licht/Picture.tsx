/** The eye and the picture it sees: head, focus, depth of field, bloom and grade. Runs the director. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { GPUTimer, MathUtils, PerspectiveCamera, RenderPipeline, Vector3, type WebGPURenderer } from 'three/webgpu'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js'
import { eyes } from '../parts/eyes.ts'
import { film } from '../parts/Film.tsx'
import { EYE } from '../room/places.ts'
import { now } from '../story/story.ts'
import { hash21, T, type N } from '../tsl.ts'
import { DEPTH } from './day.ts'
import { Director, Film, stage } from './director.ts'
import { over, sharpAt } from './Shower.tsx'
import { reading } from './books/reading.ts'
import { LEVELS, pace, sharpness, type Quality } from './quality.ts'
import { writeSpeech } from './speech.ts'
import { BASE, weather } from './weather.ts'

const { Fn, If, pass, screenUV, screenSize, uv, vec2, vec3, vec4, uniform, float, dot, mix, smoothstep, length } = T

const far = uniform(2.5)
/** Where the cloud ends below, from the top of the picture, 0 to 1. */
const underside = uniform(0) as N
const below = new Vector3()

const filmed = new Film(() => {
  const d = new Director()
  d.onSentence = writeSpeech
  return d
})

export const Picture = ({ quality }: { quality: Quality }) => {
  const renderer = useThree((s) => s.renderer) as unknown as WebGPURenderer
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)

  const level = LEVELS[quality]

  const pipeline = useMemo(() => {
    const picture = pass(scene, camera, { samples: level.samples })
    const flat = picture.getTextureNode('output')
    // Sharp for about a hand's breadth around what the person looks at, softer the further away.
    const room = level.depthOfField ? (dof(flat, picture.getViewZNode(), far as N, float(1.7) as N, float(1.15) as N) as N) : flat
    const falling = pass(over, camera, { samples: 0, depthBuffer: false }).getTextureNode('output') as N
    const rain = Fn(() => {
      const here = screenUV
      const c = falling.sample(here).toVar()
      // The grain of the cloud is smoothed, the threads of rain below it stay sharp.
      If(here.y.lessThan(underside).and(c.a.greaterThan(0.004)), () => {
        const o = vec2(1.3).div(screenSize).toVar()
        const round = [[1, 0.4], [-0.4, 1], [-1, -0.4], [0.4, -1]].map(([x, y]) => falling.sample(here.add(o.mul(vec2(x, y))))).reduce((a, b) => a.add(b))
        c.assign(c.add(round).mul(0.2))
      })
      return c
    })().toVar()
    const c = vec4(room.rgb.mul(rain.a.oneMinus()).add(rain.rgb), 1) as N
    const shine = bloom(c, 0.16, 0.55, 1.25) as N
    const at = uv()
    let x: N = c.rgb.add(shine.rgb)
    x = x.mul(mix(float(1), smoothstep(1.2, 0.25, length(at.sub(0.5).mul(vec2(16 / 9, 1)))), 0.16))
    x = x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)).clamp(0, 1)
    x = x.add(vec3(0.004, 0.005, 0.007))
    x = mix(vec3(dot(x, vec3(0.2126, 0.7152, 0.0722))), x, 1.04)
    x = x.clamp(0, 1).pow(1 / 2.2)
    const grain = hash21(at.mul(vec2(1280, 720)).floor().add(now.life.mul(24).floor().mul(vec2(37.7, 17.3))))
    const p = new RenderPipeline(renderer, vec4(x.add(grain.sub(0.5).mul(0.012)).clamp(0, 1), 1))
    p.outputColorTransform = false
    return p
  }, [renderer, scene, camera, level])
  useEffect(() => () => pipeline.dispose(), [pipeline])

  useFrame(
    (_, delta) => {
      let d = stage.director
      if (film.time !== null) {
        filmed.act = film.act
        reading.mute = true
        d = filmed.at(film.time)
      }
      else d.step(Math.min(delta, 0.05), stage.calm)
      const { yaw, pitch, fov, far: focus } = film.view ?? d.view
      const life = now.life.value as number
      const sway = stage.calm
      camera.position.set(EYE.x + Math.sin(life * 0.5) * 0.010 * sway, EYE.y + Math.sin(life * 0.8) * 0.005 * sway, EYE.z)
      camera.rotation.set(MathUtils.degToRad(pitch.value + Math.sin(life * 0.6 + 1) * 0.14 * sway), MathUtils.degToRad(-yaw.value - Math.sin(life * 0.47) * 0.2 * sway), 0, 'YXZ')
      // On narrow screens the whole width of the day has to fit.
      const narrow = Math.max(1, 16 / 9 / (size.width / size.height))
      camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov.value) / 2) * Math.min(narrow, 2.4)))
      camera.near = 0.05
      camera.far = 100
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      far.value = focus.value
      sharpAt.value = Math.max(focus.value, 1.8)
      sharpness.value = (size.height * dpr) / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2))
      eyes.camera = camera
      underside.value = 0.5 - below.set(weather.x, BASE, DEPTH).project(camera).y / 2
    },
    { phase: 'start' },
  )
  const last = useRef({ at: 0, times: [] as number[], asked: false })
  const timer = useMemo(() => new GPUTimer(renderer), [renderer])
  useFrame(
    () => {
      const l = last.current
      const measured = film.time === null && !l.asked
      if (measured) timer.begin()
      pipeline.render()
      if (measured) {
        l.asked = true
        void timer
          .end()
          .then((r) => {
            if (r?.delta) pace.card = pace.card ? pace.card * 0.9 + r.delta * 0.1 : r.delta
          })
          .catch(() => undefined)
          .finally(() => (l.asked = false))
      }
      if (film.time !== null) return
      const t = performance.now()
      if (l.at) l.times.push(t - l.at)
      l.at = t
      if (l.times.length > 90) l.times.shift()
      const sorted = [...l.times].sort((a, b) => a - b)
      pace.frame = l.times.reduce((a, b) => a + b, 0) / Math.max(1, l.times.length)
      pace.slow = sorted[Math.floor(sorted.length * 0.95)] ?? 0
    },
    { phase: 'render' },
  )
  return null
}
