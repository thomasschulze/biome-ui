import type { PerspectiveCamera } from 'three/webgpu'

/** The camera, for things that hang in the picture and not in the room. */
export const eyes: { camera: PerspectiveCamera | null } = { camera: null }
