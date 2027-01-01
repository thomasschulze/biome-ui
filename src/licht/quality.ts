import { uniform } from 'three/tsl'

/** Picked by hand, or `auto`: from the top down until the pictures come fast enough. */
export type Choice = Quality | 'auto'
export type Quality = 'high' | 'medium' | 'low'
export const QUALITIES: readonly Quality[] = ['high', 'medium', 'low']

/** What each level pays for. The light, the water and the words are the same in all of them. */
export const LEVELS = {
  high: { dpr: 1.5, samples: 4, depthOfField: true, beam: 14, dust: 420, march: 26, cloud: 20, drops: 7000, sky: 768, follow: 36, skyEvery: 1 },
  medium: { dpr: 1, samples: 4, depthOfField: false, beam: 8, dust: 220, march: 20, cloud: 15, drops: 4500, sky: 512, follow: 26, skyEvery: 2 },
  low: { dpr: 0.75, samples: 0, depthOfField: false, beam: 0, dust: 0, march: 14, cloud: 10, drops: 2500, sky: 320, follow: 18, skyEvery: 3 },
} as const satisfies Record<Quality, object>

/** Milliseconds from picture to picture and, where the browser tells, those the graphics card worked. */
export const pace = { frame: 0, slow: 0, card: 0 }

/** Pixels of the picture for one radian, for edges in shaders. */
export const sharpness = uniform(1000)
