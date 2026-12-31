import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Mesh } from 'three/webgpu'
import { advance, motion, snap, spring } from '../motion/spring.ts'
import { radiiOf } from './body.ts'
import type { Surface } from './context.ts'
import { createClimate, createGround, createSurface, MARGIN, type Climate } from './materials.ts'
import type { Light } from './palette.ts'

/** One long pause, such as a hidden tab, must not show as a jump of the breath. */
const longest = 0.1

const SurfaceMesh = ({ surface, climate, still, order }: { surface: Surface; climate: Climate; still: boolean; order: number }) => {
  const mesh = useRef<Mesh>(null)
  const { body } = surface
  const { material, uniforms: u } = useMemo(
    () => createSurface(body.kind, body.grain, climate),
    [body.kind, body.grain, climate],
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame(({ renderer, size }, delta) => {
    const m = mesh.current
    const anchor = surface.anchor()?.getBoundingClientRect()
    const target = surface.target()
    if (!m || !anchor || !target) return
    const stage = renderer.domElement.getBoundingClientRect()
    const { mood } = body
    body.step(
      { left: target.left - anchor.left, top: target.top - anchor.top, width: target.width, height: target.height },
      mood.at && { x: mood.at.x - anchor.left, y: mood.at.y - anchor.top },
      delta,
      still,
    )
    const { left, top, right, bottom } = body
    const width = Math.max(1, right.value - left.value)
    const height = Math.max(1, bottom.value - top.value)
    const x = left.value + width / 2
    const y = top.value + height / 2
    m.position.set(anchor.left - stage.left + x - size.width / 2, size.height / 2 - (anchor.top - stage.top + y), 0)
    m.scale.set(width + MARGIN * 2, height + MARGIN * 2, 1)

    u.quad.value.set(width + MARGIN * 2, height + MARGIN * 2)
    u.half.value.set(width / 2, height / 2)
    u.radii.value.set(...radiiOf(body.kind, width, height))
    u.at.value.set(body.atX.value - x, body.atY.value - y)
    u.attention.value = body.attention.value
    u.press.value = body.press.value
    u.ring.value = body.ring.value
    u.selected.value = body.selected.value
    u.open.value = body.open.value
  })

  return (
    <mesh ref={mesh} material={material} renderOrder={order} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}

export interface SceneProps {
  surfaces: readonly Surface[]
  light: Light
  still: boolean
  onPainted: () => void
  onWake: (wake: () => void) => void
}

export const Scene = ({ surfaces, light, still, onPainted, onWake }: SceneProps) => {
  const climate = useMemo(() => createClimate(), [])
  const ground = useMemo(() => createGround(climate), [climate])
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const dusk = useRef(spring(light === 'dusk' ? 1 : 0))
  const frames = useRef(0)

  useEffect(() => onWake(() => invalidate()), [onWake, invalidate])
  useEffect(() => invalidate(), [invalidate, light, still, surfaces, size])
  useEffect(
    () => () => {
      ground.material.dispose()
      climate.tissue.dispose()
    },
    [ground, climate],
  )

  useFrame((_, delta) => {
    const target = light === 'dusk' ? 1 : 0
    if (still) snap(dusk.current, target)
    else {
      advance(dusk.current, target, motion.withdraw, delta)
      climate.time.value += Math.min(delta, longest)
    }
    climate.dusk.value = Math.min(1, Math.max(0, dusk.current.value))
    ground.size.value.set(size.width, size.height)
    // The second frame proves that the first one was drawn.
    if (frames.current < 2 && ++frames.current === 2) onPainted()
    else if (frames.current < 2) invalidate()
  })

  return (
    <>
      <mesh material={ground.material} scale={[size.width, size.height, 1]} renderOrder={0} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {surfaces.map((s, i) => (
        <SurfaceMesh key={s.id} surface={s} climate={climate} still={still} order={i + 1} />
      ))}
    </>
  )
}
