import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { MAX_BODIES, writeBody } from '../look/field.ts'
import type { Light } from '../look/palette.ts'
import { createOrganism } from '../look/organism.ts'
import { BUDDING_S } from './body.ts'
import { advance, motion, snap, spring } from '../motion/spring.ts'
import type { Surface } from './context.ts'
import { currentAt } from './current.ts'
import { Governor, pixelRatio, type Quality } from './quality.ts'

/** One long pause, such as a hidden tab, must not show as a jump. */
const LONGEST_S = 0.1

/** The moment that is shown when nothing may move. */
const STILL_TIME = 21

/** Content appears once its body comes this near to its final outline, in pixels. The padding is wider. */
const CARRY_MARGIN = 22

/** How long the threads between a pod and its cell hold. */
const TEARING_S = 1.15

const levels: Record<Quality, number> = { high: 2, medium: 1, low: 0 }

export interface SceneProps {
  surfaces: readonly Surface[]
  light: Light
  still: boolean
  quality: Quality | 'auto'
  onPainted: () => void
  onWake: (wake: () => void) => void
  onQuality: (quality: Quality) => void
}

export const Scene = ({ surfaces, light, still, quality, onPainted, onWake, onQuality }: SceneProps) => {
  const organism = useMemo(() => createOrganism(), [])
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const setDpr = useThree((s) => s.setDpr)
  const dusk = useRef(spring(light === 'dusk' ? 1 : 0))
  const dive = useRef(spring(0))
  const time = useRef(STILL_TIME)
  const frames = useRef(0)
  const governor = useRef(new Governor())

  useEffect(() => onWake(() => invalidate()), [onWake, invalidate])
  useEffect(() => invalidate(), [invalidate, light, still, surfaces, size, quality])
  useEffect(() => () => organism.dispose(), [organism])

  useEffect(() => {
    const level = quality === 'auto' ? governor.current.quality : quality
    setDpr(pixelRatio(level, devicePixelRatio))
    onQuality(level)
  }, [quality, setDpr, onQuality])

  useFrame(({ renderer }, delta) => {
    if (quality === 'auto' && !still && governor.current.note(delta * 1000)) {
      setDpr(pixelRatio(governor.current.quality, devicePixelRatio))
      onQuality(governor.current.quality)
    }
    const { uniforms: u, field } = organism
    const dt = Math.min(delta, LONGEST_S)
    const sunset = light === 'dusk' ? 1 : 0
    if (still) {
      snap(dusk.current, sunset)
      time.current = STILL_TIME
    } else {
      advance(dusk.current, sunset, motion.light, dt)
      time.current += dt
      u.flow.value += dt * (6 + 3 * currentAt(time.current, 0))
    }
    const now = time.current
    const stage = renderer.domElement.getBoundingClientRect()

    let count = 0
    let deepest = 0
    let loose = true
    for (const { body, anchor, target, tether, onCarry } of surfaces) {
      const a = anchor()?.getBoundingClientRect()
      if (!a || count === MAX_BODIES) continue
      body.age(dt, still)
      const to = target()
      if (!to) continue
      const x = a.left - stage.left
      const y = a.top - stage.top
      const { at, open } = body.mood
      const place = { left: to.left - a.left, top: to.top - a.top, width: to.width, height: to.height }
      body.step(
        place,
        at && { x: at.x - a.left, y: at.y - a.top },
        dt,
        still,
        still ? 0 : currentAt(now, x + to.left - a.left) * 5,
      )
      onCarry?.(open && body.since > BUDDING_S && body.carries(place, CARRY_MARGIN))
      writeBody(field, count++, body, x, y)
      if (tether && open && body.since < TEARING_S) {
        loose = false
        // They hang where both bodies are, not beside the pod.
        const middle = Math.min(body.left.value + body.right.value, tether.left.value + tether.right.value) / 2
        field.tether.value.set(x + middle, y + tether.bottom.value, y + body.top.value, body.since / TEARING_S)
      }
      if (open) {
        deepest = 1
        u.focus.value.set(x + (body.left.value + body.right.value) / 2, y + (body.top.value + body.bottom.value) / 2)
      }
    }
    field.count.value = count
    if (loose) field.tether.value.w = 1
    if (still) snap(dive.current, deepest)
    else advance(dive.current, deepest, motion.camera, dt)

    u.time.value = now
    u.dusk.value = Math.min(1, Math.max(0, dusk.current.value))
    u.dive.value = dive.current.value
    u.camera.value.set(Math.sin(now * 0.17) * 16, Math.sin(now * 0.12 + 1) * 10)
    u.size.value.set(size.width, size.height)
    u.quality.value = levels[quality === 'auto' ? governor.current.quality : quality]

    // The second frame proves that the first one was drawn.
    if (count > 0 && frames.current < 2 && ++frames.current === 2) onPainted()
    else if (frames.current < 2) invalidate()
  })

  return (
    <mesh material={organism.material} scale={[size.width, size.height, 1]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}
