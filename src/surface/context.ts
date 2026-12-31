import { createContext, useContext } from 'react'
import type { Body, Rect, Room } from './body.ts'
import type { Quality } from './quality.ts'

/** A surface to draw: its living state and the HTML it belongs to. */
export interface Surface {
  id: string
  body: Body
  /** The element the surface moves along with, without delay. */
  anchor: () => HTMLElement | null
  /** Where the surface should be, in viewport pixels. */
  target: () => Rect | null
  /** The body it comes from and is tied to while it leaves. */
  tether?: Body
  /** Told on each frame while the body unfolds how much of its content it cannot carry yet; null while it carries none. */
  onGrow?: (lacks: Room | null) => void
}

export type Backend = 'WebGPU' | 'WebGL2' | 'none'

export interface Stage {
  add: (surface: Surface) => () => void
  /** Asks for a new picture. Needed only while the picture stands still, for `prefers-reduced-motion`. */
  wake: () => void
  /** Whether the canvas draws this surface. If not, CSS does. */
  isDrawn: (id: string) => boolean
  /** What the camera moves in on, so that it stays in its place while the rest gives way. */
  aim: (el: HTMLElement) => void
  backend: Backend
  quality: Quality
  still: boolean
}

export const StageContext = createContext<Stage | null>(null)

export const useStage = (): Stage => {
  const stage = useContext(StageContext)
  if (!stage) throw new Error('biome-ui: components need a <BiomeStage> around them')
  return stage
}
