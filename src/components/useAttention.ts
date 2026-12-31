import { useEffect, useEffectEvent, type RefObject } from 'react'
import { listen, type IntentHandler } from '../intents/intents.ts'
import type { Body } from '../surface/body.ts'
import { useStage } from '../surface/context.ts'

interface Options {
  root: RefObject<HTMLElement | null>
  /** The button whose click means `select`. */
  control: RefObject<HTMLButtonElement | null>
  /** The surface that leans, gives way and carries the focus ring. */
  body: Body
  onIntent: IntentHandler
}

/** Lets a surface feel what the pointer, a finger or the keyboard does in its HTML. */
export const useAttention = ({ root, control, body, onIntent }: Options): void => {
  const { wake } = useStage()
  const answer = useEffectEvent(onIntent)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const { mood } = body
    const stop = new AbortController()
    const { signal } = stop

    const unlisten = listen(el, {
      selectable: () => control.current,
      onIntent: (intent) => {
        if (intent.type === 'focus') {
          mood.attentive = intent.active
          if (intent.at) mood.at = intent.at
        }
        if (intent.type === 'select' && intent.source === 'keyboard') body.nudge()
        const used = answer(intent)
        wake()
        return used
      },
    })
    const ring = () => {
      mood.ringed = control.current?.matches(':focus-visible') ?? false
      wake()
    }
    const press = (e: PointerEvent) => {
      // Controls inside the content are pressed themselves, not the surface.
      const inner = (e.target as Element).closest('button, input, label, a, select, textarea')
      mood.pressed = !inner || inner === control.current
    }
    const release = () => {
      if (!mood.pressed) return
      mood.pressed = false
      wake()
    }
    el.addEventListener('focusin', ring, { signal })
    el.addEventListener('focusout', () => queueMicrotask(ring), { signal })
    el.addEventListener('keydown', () => queueMicrotask(ring), { signal })
    el.addEventListener('pointerdown', press, { signal })
    window.addEventListener('pointerup', release, { signal })
    window.addEventListener('pointercancel', release, { signal })
    return () => {
      stop.abort()
      unlisten()
    }
  }, [root, control, body, wake])
}
