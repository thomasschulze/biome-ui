import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Intent } from '../intents/intents.ts'
import { Body } from '../surface/body.ts'
import { useStage } from '../surface/context.ts'
import { useAttention } from './useAttention.ts'
import { grainOf } from './grain.ts'

export interface MembraneProps {
  /** Its accessible name. */
  label: string
  /** Makes the whole surface a toggle, reachable with Tab. */
  onSelect?: () => void
  /** Escape, while the focus is inside. */
  onDismiss?: () => void
  onIntent?: (intent: Intent) => void
  selected?: boolean
  className?: string
  children: ReactNode
}

/** A surface that shapes itself around its content and leans towards attention. */
export const Membrane = ({ label, onSelect, onDismiss, onIntent, selected = false, className = '', children }: MembraneProps) => {
  const id = useId()
  const { add, wake, isDrawn } = useStage()
  const root = useRef<HTMLDivElement>(null)
  const control = useRef<HTMLButtonElement>(null)
  const [body] = useState(() => new Body('cell', grainOf(label)))

  useEffect(
    () => add({ id, body, anchor: () => root.current, target: () => root.current?.getBoundingClientRect() ?? null }),
    [add, id, body],
  )
  useEffect(() => {
    body.mood.selected = selected
    wake()
  }, [body, selected, wake])

  useAttention({
    root,
    control,
    body,
    onIntent: (intent) => {
      onIntent?.(intent)
      if (intent.type === 'select') onSelect?.()
      if (intent.type !== 'dismiss' || !onDismiss) return false
      onDismiss()
      return true
    },
  })

  return (
    <div ref={root} role="group" aria-label={label} className={`biome-membrane ${className}`} data-surface={isDrawn(id) ? 'canvas' : 'css'}>
      {onSelect && <button ref={control} type="button" className="biome-membrane__control" aria-label={label} aria-pressed={selected} />}
      <div className="biome-membrane__content">{children}</div>
    </div>
  )
}
