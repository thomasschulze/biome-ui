/** Whether the eyes are at the books, and where along the row. */
import { Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { Director } from '../director.ts'
import { reading } from './reading.ts'
import row from './row.json'

const ray = new Vector3()
/** Where the ray of the gaze meets the plane of the spines. */
const meets = (camera: PerspectiveCamera, x: number, y: number): [x: number, y: number] => {
  ray.set(x, y, 0.5).unproject(camera).sub(camera.position)
  const far = (row.front - camera.position.z) / ray.z
  return [camera.position.x + ray.x * far, camera.position.y + ray.y * far]
}

let rested = 0
let left = 0
let last = ''
/** Somebody with only a keyboard never looks away. */
let pointed = false
/** Called every 80 ms with the gaze of the hand. True if the eyes are at the books, so that the lamp need not ask. */
export const lookAtBooks = (d: Director, camera: PerspectiveCamera): boolean => {
  const { x, y } = d.gaze
  const [at, high] = meets(camera, x, y)
  pointed ||= d.gaze.byHand
  if (d.focus === 'read') {
    reading.lookAt(Math.abs(x) > 0.94 || Math.abs(y) > 0.94 || (pointed && !d.gaze.byHand) ? null : at, d)
    return true
  }
  if (!d.gaze.byHand || d.focus === 'day' || d.focus === 'way' || d.focus === 'lamp') {
    rested = 0
    return false
  }
  if (d.focus === 'books') {
    const off = at < row.left - 0.25 || at > row.right + 0.2 || high < 0.3 || high > 0.86
    left = off ? left + 1 : 0
    if (left > 4) reading.lookAt(null, d)
    else if (!off) {
      if (last !== `${x} ${y}`) reading.keyed = false
      if (!reading.keyed) reading.lookAt(at, d)
    }
    last = `${x} ${y}`
    return true
  }
  const on = at > row.left - 0.04 && at < row.right + 0.04 && high > 0.42 && high < 0.7
  if (reading.dropped !== `${x} ${y}`) reading.dropped = ''
  rested = on && !reading.dropped ? rested + 1 : 0
  if (rested < 5) return false
  rested = left = 0
  reading.lookAt(at, d)
  return true
}
