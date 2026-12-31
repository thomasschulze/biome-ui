import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Intent } from '../intents/intents.ts'
import { Body, budTarget, type Room } from '../surface/body.ts'
import { useStage } from '../surface/context.ts'
import { grainOf } from './grain.ts'
import { useAttention } from './useAttention.ts'

export interface SeedProps {
  label: string
  /** The task inside. Call `fold` when it is done. */
  children: (seed: { fold: () => void }) => ReactNode
  onOpenChange?: (open: boolean) => void
  onIntent?: (intent: Intent) => void
  className?: string
}

/** How long the drop takes to flow back into the core. Its content has faded before. */
const FOLDING_MS = 460

/** Over so many pixels content fades towards the edge of a cell that still grows. The padding is wider. */
const SOFT_EDGE = 32

const reveal = ({ left, top, right, bottom }: Room): string => {
  const across = (to: string, near: number, far: number) =>
    `linear-gradient(to ${to}, #0000 ${near.toFixed(1)}px, #000 ${(near + SOFT_EDGE).toFixed(1)}px calc(100% - ${(far + SOFT_EDGE).toFixed(1)}px), #0000 calc(100% - ${far.toFixed(1)}px))`
  return `${across('right', left, right)}, ${across('bottom', top, bottom)}`
}

const firstControl = (panel: HTMLElement): HTMLElement | null =>
  panel.querySelector<HTMLElement>('input:checked:not(:disabled)') ??
  panel.querySelector<HTMLElement>(
    'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]',
  )

/** A button that divides like a cell and unfolds into a small task, and folds back. */
export const Seed = ({ label, children, onOpenChange, onIntent, className = '' }: SeedProps) => {
  const id = useId()
  const { add, wake, still, aim, isDrawn } = useStage()
  const root = useRef<HTMLDivElement>(null)
  const control = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'closed' | 'open' | 'folding'>('closed')
  const [core] = useState(() => new Body('core', grainOf(label)))
  const [bud] = useState(() => new Body('bud', grainOf(label) + 1))
  const open = phase === 'open'
  /** The same, known at once and not only after React has drawn. */
  const isOpen = useRef(false)
  const drawn = isDrawn(`${id}core`) && isDrawn(`${id}bud`)

  useEffect(() => {
    const coreRect = () => control.current?.getBoundingClientRect() ?? null
    const anchor = () => root.current
    const removeCore = add({ id: `${id}core`, body: core, anchor, target: coreRect })
    const removeBud = add({
      id: `${id}bud`,
      body: bud,
      tether: core,
      anchor,
      onGrow: (lacks) => {
        // Straight into the DOM, as it changes on every frame. Once all is shown, it stays until the seed folds.
        const el = panel.current
        if (!el) return
        const state = el.dataset.carried
        if (!lacks) {
          if (!bud.mood.open && state) {
            delete el.dataset.carried
            el.style.maskImage = ''
          }
        } else if (state !== 'all') {
          const all = Math.max(lacks.left, lacks.top, lacks.right, lacks.bottom) < SOFT_EDGE / 2
          el.dataset.carried = all ? 'all' : 'part'
          el.style.maskImage = all ? '' : reveal(lacks)
        }
      },
      target: () => {
        const c = coreRect()
        // While both are one drop, the focus ring runs round both.
        bud.mood.ringed = core.mood.ringed && !bud.mood.open
        const content = bud.mood.open ? panel.current?.getBoundingClientRect() : null
        return c && budTarget(bud.course, core.mood.attentive, c, content ?? null)
      },
    })
    return () => {
      removeBud()
      removeCore()
    }
  }, [add, id, core, bud])

  const turn = useCallback(
    (next: boolean) => {
      if (isOpen.current === next) return
      isOpen.current = next
      if (next && root.current) aim(root.current)
      setPhase((now) => (next ? 'open' : now === 'open' ? 'folding' : now))
      if (!next) control.current?.focus()
      onOpenChange?.(next)
    },
    [onOpenChange, aim],
  )
  const fold = useCallback(() => turn(false), [turn])

  useEffect(() => {
    bud.mood.open = open
    if (open && panel.current) (firstControl(panel.current) ?? panel.current).focus()
    wake()
  }, [open, bud, wake])
  // Apart from the effect above: when only `still` changes, the focus stays where it is.
  useEffect(() => {
    if (phase !== 'folding') return
    const timer = setTimeout(() => setPhase('closed'), still ? 0 : FOLDING_MS)
    return () => clearTimeout(timer)
  }, [phase, still])

  useAttention({
    root,
    control,
    body: core,
    onIntent: (intent) => {
      onIntent?.(intent)
      if (intent.type === 'focus') {
        // The open body feels the same attention as the core it came from.
        bud.mood.attentive = open && intent.active
        if (intent.at) bud.mood.at = intent.at
      }
      if (intent.type === 'select') turn(!isOpen.current)
      if (intent.type !== 'dismiss' || !isOpen.current) return false
      fold()
      return true
    },
  })

  return (
    <div ref={root} className={`biome-seed ${className}`} data-phase={phase} data-surface={drawn ? 'canvas' : 'css'}>
      <button ref={control} id={`${id}label`} type="button" className="biome-seed__core" aria-expanded={open} aria-controls={`${id}panel`}>
        {label}
      </button>
      <div
        ref={panel}
        id={`${id}panel`}
        className="biome-seed__content"
        role="group"
        aria-labelledby={`${id}label`}
        tabIndex={-1}
        onKeyDown={(e) => !e.repeat && bud.hurry()}
        onPointerDown={() => bud.hurry()}
        hidden={phase === 'closed'}
        inert={!open}
      >
        {/* eslint-disable-next-line react-hooks/refs -- `fold` reads the ref only when it is called */}
        {children({ fold })}
      </div>
    </div>
  )
}
