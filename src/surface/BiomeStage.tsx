import { Canvas } from '@react-three/fiber'
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LinearSRGBColorSpace, NoToneMapping } from 'three/webgpu'
import { useMedia } from '../useMedia.ts'
import { StageContext, type Backend, type Stage, type Surface } from './context.ts'
import type { Light } from '../look/palette.ts'
import type { Quality } from './quality.ts'
import { Scene } from './Scene.tsx'

/** If the canvas fails, the page goes on with the surfaces drawn in CSS. */
class Shelter extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  override componentDidCatch(error: unknown) {
    console.warn('biome-ui: no canvas, surfaces are drawn in CSS', error)
    this.props.onFail()
  }
  override render() {
    return this.state.failed ? null : this.props.children
  }
}

export interface BiomeStageProps {
  light?: Light
  /** Uses WebGL2 also where the browser has WebGPU. */
  forceWebGL?: boolean
  /** `auto` starts high and steps down when frames get slow. */
  quality?: Quality | 'auto'
  children: ReactNode
}

/**
 * The place components live in. HTML holds the text, the controls and the
 * layout; one canvas behind it draws the surfaces of all of them.
 */
export const BiomeStage = ({ light = 'daylight', forceWebGL = false, quality = 'auto', children }: BiomeStageProps) => {
  const [surfaces, setSurfaces] = useState<readonly Surface[]>([])
  const [painted, setPainted] = useState(false)
  const [backend, setBackend] = useState<Backend>('none')
  const [level, setLevel] = useState<Quality>('high')
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const plain = useMedia('(forced-colors: active)')
  const root = useRef<HTMLDivElement>(null)
  const wakeRef = useRef<() => void>(() => {})

  const wake = useCallback(() => wakeRef.current(), [])
  const onWake = useCallback((fn: () => void) => void (wakeRef.current = fn), [])
  const add = useCallback((surface: Surface) => {
    setSurfaces((all) => [...all, surface])
    return () => setSurfaces((all) => all.filter((s) => s !== surface))
  }, [])
  const onPainted = useCallback(() => setPainted(true), [])
  const onFail = useCallback(() => {
    setPainted(false)
    setBackend('none')
  }, [])

  // Layout can change without React knowing, for example when a font arrives.
  useEffect(() => {
    if (!still || !root.current) return
    const watch = new ResizeObserver(wake)
    watch.observe(root.current)
    for (const s of surfaces) {
      const el = s.anchor()
      if (el) watch.observe(el)
    }
    return () => watch.disconnect()
  }, [still, surfaces, wake])

  const stage = useMemo<Stage>(() => ({ add, wake, backend, quality: level, still }), [add, wake, backend, level, still])
  const drawn = painted && !plain

  return (
    <StageContext value={stage}>
      <div ref={root} className="biome-stage" data-light={light} data-surfaces={drawn ? 'canvas' : 'css'}>
        {!plain && (
          <div className="biome-stage__canvas" aria-hidden="true">
            <Shelter onFail={onFail}>
              <Canvas
                orthographic
                camera={{ position: [0, 0, 100], zoom: 1, near: 1, far: 200 }}
                frameloop={still ? 'demand' : 'always'}
                resize={{ scroll: false, debounce: 0 }}
                renderer={{
                  forceWebGL,
                  // Outlines are smoothed in the shader, and colours are written as sRGB there. That saves a full pass.
                  antialias: false,
                  toneMapping: NoToneMapping,
                  outputColorSpace: LinearSRGBColorSpace,
                }}
                onCreated={({ renderer }) => {
                  setBackend('isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2')
                  const lost = renderer.onDeviceLost.bind(renderer)
                  renderer.onDeviceLost = (info) => {
                    lost(info)
                    onFail()
                  }
                }}
              >
                <Scene surfaces={surfaces} light={light} still={still} quality={quality} onPainted={onPainted} onWake={onWake} onQuality={setLevel} />
              </Canvas>
            </Shelter>
          </div>
        )}
        <div className="biome-stage__content">{children}</div>
      </div>
    </StageContext>
  )
}
