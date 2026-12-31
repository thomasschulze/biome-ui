import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Intent } from '../intents/intents.ts'
import { Body, sproutOf } from '../surface/body.ts'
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

/** How long the leaf takes to slip back behind the husk. Its content has faded before. */
const FOLDING_MS = 420

const firstControl = (panel: HTMLElement): HTMLElement | null =>
  panel.querySelector<HTMLElement>('input:checked:not(:disabled)') ??
  panel.querySelector<HTMLElement>(
    'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]',
  )

/** A button that germinates and unfolds into a small task, and folds back. */
export const Seed = ({ label, children, onOpenChange, onIntent, className = '' }: SeedProps) => {
  const id = useId()
  const { add, wake, still } = useStage()
  const root = useRef<HTMLDivElement>(null)
  const control = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'closed' | 'open' | 'folding'>('closed')
  const [husk] = useState(() => new Body('husk', grainOf(label)))
  const [leaf] = useState(() => new Body('leaf', grainOf(label) + 1))
  const open = phase === 'open'

  useEffect(() => {
    const huskRect = () => control.current?.getBoundingClientRect() ?? null
    const anchor = () => root.current
    const removeLeaf = add({
      id: `${id}leaf`,
      body: leaf,
      anchor,
      target: () => {
        const h = huskRect()
        if (leaf.mood.open && panel.current) return panel.current.getBoundingClientRect()
        return h && sproutOf(h, husk.mood.attentive)
      },
    })
    const removeHusk = add({ id: `${id}husk`, body: husk, anchor, target: huskRect })
    return () => {
      removeLeaf()
      removeHusk()
    }
  }, [add, id, husk, leaf])

  const turn = useCallback(
    (next: boolean) => {
      setPhase((now) => (next ? 'open' : now === 'open' ? 'folding' : now))
      if (!next) control.current?.focus()
      onOpenChange?.(next)
    },
    [onOpenChange],
  )
  const fold = useCallback(() => turn(false), [turn])

  useEffect(() => {
    husk.mood.open = leaf.mood.open = open
    if (open && panel.current) (firstControl(panel.current) ?? panel.current).focus()
    wake()
    if (phase !== 'folding') return
    const timer = setTimeout(() => setPhase('closed'), still ? 0 : FOLDING_MS)
    return () => clearTimeout(timer)
  }, [phase, open, husk, leaf, wake, still])

  useAttention({
    root,
    control,
    body: husk,
    onIntent: (intent) => {
      onIntent?.(intent)
      if (intent.type === 'focus') {
        // The open leaf feels the same attention as its husk.
        leaf.mood.attentive = open && intent.active
        if (intent.at) leaf.mood.at = intent.at
      }
      if (intent.type === 'select') turn(!open)
      if (intent.type === 'dismiss' && open) fold()
    },
  })

  return (
    <div ref={root} className={`biome-seed ${className}`} data-phase={phase}>
      <button ref={control} id={`${id}label`} type="button" className="biome-seed__husk" aria-expanded={open} aria-controls={`${id}panel`}>
        {label}
      </button>
      <div
        ref={panel}
        id={`${id}panel`}
        className="biome-seed__leaf"
        role="group"
        aria-labelledby={`${id}label`}
        tabIndex={-1}
        hidden={phase === 'closed'}
        inert={!open}
      >
        {/* eslint-disable-next-line react-hooks/refs -- `fold` reads the ref only when it is called */}
        {children({ fold })}
      </div>
    </div>
  )
}
