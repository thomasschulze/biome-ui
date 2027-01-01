/** The gaze at the window: it has to rest there to open it, chooses the hour by its place, and lets go when it stays away. */
import { Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { Director } from './director.ts'
import { hours } from './hours.ts'

/** The panes and the wall they stand in, metres. */
const PANES = { left: -0.47, right: 0.77, low: 0.86, high: 2.14, z: -3.95 }
/** How often this is asked, milliseconds. */
export const LOOKS = 80

const ray = new Vector3()
let rests = 0
let away = 0
let open = false
const opened = { x: 0, y: 0, moved: false }

export const lookAtWindow = (director: Director, camera: PerspectiveCamera): void => {
  const { gaze } = director
  ray.set(gaze.x, gaze.y, 0.5).unproject(camera).sub(camera.position)
  const k = (PANES.z - camera.position.z) / Math.min(-0.01, ray.z)
  const x = camera.position.x + ray.x * k
  const y = camera.position.y + ray.y * k
  const inside = x > PANES.left && x < PANES.right && y > PANES.low && y < PANES.high
  if (!inside) hours.shut = false

  if (director.focus !== 'window') {
    open = false
    // From the day on the table the eyes wander more easily than they mean to.
    rests = inside && !hours.shut && (director.focus === 'rest' || director.focus === 'day') ? rests + 1 : 0
    if (rests < (director.focus === 'day' ? 14 : 9)) return
    rests = 0
    director.openWindow()
  }
  if (!open) {
    open = true
    away = 0
    Object.assign(opened, { x: gaze.x, y: gaze.y, moved: false })
  }
  // As long as the gaze rests, the day passes by itself.
  if (!opened.moved && Math.hypot(gaze.x - opened.x, gaze.y - opened.y) < 0.05) return
  const near = x > PANES.left - 0.25 && x < PANES.right + 0.25 && y > 0.42 && y < PANES.high + 0.25
  if (near) {
    opened.moved = true
    away = 0
    hours.look((x - PANES.left) / (PANES.right - PANES.left))
  } else if (opened.moved && ++away * LOOKS > 1800) director.leaveWindow()
}
