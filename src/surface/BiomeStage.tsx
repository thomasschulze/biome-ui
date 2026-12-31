import { Canvas } from '@react-three/fiber'
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LinearSRGBColorSpace, NoToneMapping } from 'three/webgpu'
import { MAX_BODIES } from '../look/field.ts'
import { useMedia, usePixelRatio } from '../useMedia.ts'
import { StageContext, type Backend, type Stage, type Surface } from './context.ts'
import type { Rect } from './body.ts'
import type { Light } from '../look/palette.ts'
import { pixelRatio, type Quality } from './quality.ts'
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
  const device = usePixelRatio()
  const root = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const wakeRef = useRef<() => void>(() => {})

  const wake = useCallback(() => wakeRef.current(), [])
  const onWake = useCallback((fn: () => void) => void (wakeRef.current = fn), [])
  const add = useCallback((surface: Surface) => {
    setSurfaces((all) => [...all, surface])
    return () => setSurfaces((all) => all.filter((s) => s !== surface))
  }, [])
  const onFail = useCallback(() => {
    setPainted(false)
    setBackend('none')
  }, [])

  // While the picture stands still, somebody has to notice that the HTML has moved: a page can
  // scroll, grow or get its font without React knowing, and no observer tells about places.
  useEffect(() => {
    if (!still) return
    let last = ''
    let request = requestAnimationFrame(function look() {
      const stage = root.current?.getBoundingClientRect()
      // Seen from the stage, so that scrolling the whole page costs nothing.
      const place = (r: Rect | null | undefined) => r && stage && [r.left - stage.left, r.top - stage.top, r.width, r.height].map(Math.round).join()
      const now = [`${stage?.width} ${stage?.height}`, ...surfaces.flatMap((s) => [place(s.anchor()?.getBoundingClientRect()), place(s.target())])].join(';')
      if (now !== last) wake()
      last = now
      request = requestAnimationFrame(look)
    })
    return () => cancelAnimationFrame(request)
  }, [still, surfaces, wake])

  const overflow = surfaces.length > MAX_BODIES
  useEffect(() => {
    if (overflow) console.warn(`biome-ui: a stage draws ${MAX_BODIES} bodies (a Seed has two), the others get their plainer CSS look`)
  }, [overflow])

  const aim = useCallback((el: HTMLElement) => {
    if (!content.current) return
    const from = content.current.getBoundingClientRect()
    const to = el.getBoundingClientRect()
    content.current.style.transformOrigin = `${to.left + to.width / 2 - from.left}px ${to.top - from.top}px`
  }, [])

  const drawn = painted && !plain
  const isDrawn = useCallback((id: string) => drawn && surfaces.findIndex((s) => s.id === id) < MAX_BODIES, [drawn, surfaces])
  const stage = useMemo<Stage>(() => ({ add, wake, isDrawn, aim, backend, quality: level, still }), [add, wake, isDrawn, aim, backend, level, still])

  return (
    <StageContext value={stage}>
      <div ref={root} className="biome-stage" data-light={light} data-surfaces={drawn ? 'canvas' : 'css'}>
        {!plain && (
          <div className="biome-stage__canvas" aria-hidden="true">
            <Shelter onFail={onFail}>
              <Canvas
                // Another renderer needs another canvas.
                key={forceWebGL ? 'webgl' : 'any'}
                dpr={pixelRatio(quality === 'auto' ? level : quality, device)}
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
                <Scene surfaces={surfaces} light={light} still={still} quality={quality} onPainted={setPainted} onWake={onWake} onQuality={setLevel} />
              </Canvas>
            </Shelter>
          </div>
        )}
        <div ref={content} className="biome-stage__content">{children}</div>
      </div>
    </StageContext>
  )
}
