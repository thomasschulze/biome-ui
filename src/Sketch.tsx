import { Canvas } from '@react-three/fiber'
import { lazy, Suspense } from 'react'
import { LinearSRGBColorSpace, NoToneMapping } from 'three/webgpu'
import { Film } from './parts/Film.tsx'
import type { Look } from './story/story.ts'

const sketches = {
  a: lazy(() => import('./sketches/Wesen.tsx')),
  b: lazy(() => import('./sketches/Licht.tsx')),
  c: lazy(() => import('./sketches/Materie.tsx')),
}

interface Props {
  look: Look
  /** Frames are asked for from outside. */
  filmed?: boolean
  forceWebGL?: boolean
}

export const Sketch = ({ look, filmed = false, forceWebGL = false }: Props) => {
  const Scene = sketches[look]
  return (
    <Canvas
      key={look}
      dpr={filmed ? 1 : [1, 1.5]}
      frameloop={filmed ? 'never' : 'always'}
      camera={{ position: [0, 1.2, 0], fov: 43, near: 0.05, far: 100 }}
      renderer={{ forceWebGL, antialias: false, toneMapping: NoToneMapping, outputColorSpace: LinearSRGBColorSpace }}
    >
      <Suspense fallback={null}>
        <Scene />
        <Film look={look} />
      </Suspense>
    </Canvas>
  )
}
