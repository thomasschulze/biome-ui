import { Canvas } from '@react-three/fiber'
import { lazy, Suspense, type ComponentType } from 'react'
import { LinearSRGBColorSpace, NoToneMapping } from 'three/webgpu'
import { Film } from './parts/Film.tsx'
import { LEVELS, type Quality } from './licht/quality.ts'
import type { Look } from './story/story.ts'

const sketches: Record<Look, ComponentType<{ quality?: Quality }>> = {
  a: lazy(() => import('./sketches/Wesen.tsx')),
  b: lazy(() => import('./sketches/Licht.tsx')),
  c: lazy(() => import('./sketches/Materie.tsx')),
}

interface Props {
  look: Look
  /** Frames are asked for from outside. */
  filmed?: boolean
  forceWebGL?: boolean
  /** For B only. */
  quality?: Quality
}

export const Sketch = ({ look, filmed = false, forceWebGL = false, quality = 'high' }: Props) => {
  const Scene = sketches[look]
  return (
    <Canvas
      key={look}
      dpr={filmed ? 1 : look === 'b' ? Math.min(window.devicePixelRatio, 2) * LEVELS[quality].dpr / 1.5 : [1, 1.5]}
      frameloop={filmed ? 'never' : 'always'}
      camera={{ position: [0, 1.2, 0], fov: 43, near: 0.05, far: 100 }}
      renderer={{ forceWebGL, antialias: false, toneMapping: NoToneMapping, outputColorSpace: LinearSRGBColorSpace }}
    >
      <Suspense fallback={null}>
        <Scene quality={quality} />
        {/* B brings its own eye and picture. */}
        {look !== 'b' && <Film look={look} />}
      </Suspense>
    </Canvas>
  )
}
