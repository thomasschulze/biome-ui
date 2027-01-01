import { Vector3 } from 'three/webgpu'

/** Metres; the person looks along -z. The same places stand in scripts/room/room.py, with other axes. */
export const EYE = new Vector3(0, 1.2, 0)
/** Degrees the pictures of the room cover: left, right, down, up. */
export const VIEW = [-64, 52, -50, 34] as const
export const TABLE = { left: -0.78, right: 0.78, near: -1.12, far: -1.96, y: 0.46 }
export const LAMP = new Vector3(-1.35, 0.52, -2.15)
/** The middle of its shade, the light itself. */
export const BULB = new Vector3(-1.35, 0.98, -2.15)
export const WINDOW = new Vector3(0.15, 1.5, -3.95)
/** The way to the door on the floor, from beside the table: x for a share of the way, z runs evenly. */
export const WAY = { from: -0.75, to: -4.5, x0: 0.98, x1: 1.76 }
export const wayAt = (s: number): [x: number, z: number] => {
  const k = Math.min(1, Math.max(0, (s - 0.25) / 0.55))
  return [WAY.x0 + (WAY.x1 - WAY.x0) * k * k * (3 - 2 * k), WAY.from + (WAY.to - WAY.from) * s]
}
