export type IntentSource = 'pointer' | 'touch' | 'keyboard'

/** In CSS pixels of the viewport. */
export interface Point {
  x: number
  y: number
}

/**
 * What a person wants, whatever device they say it with. Gaze, hand and voice
 * can join later by sending the same three.
 */
export type Intent =
  | { type: 'focus'; active: boolean; source: IntentSource; at: Point | null }
  | { type: 'select'; source: IntentSource; at: Point | null }
  | { type: 'dismiss'; source: IntentSource }

/** Returns true when it has used the intent up. A `dismiss` that is used up goes no further out. */
export type IntentHandler = (intent: Intent) => boolean | undefined

const sourceOf = (pointerType: string): IntentSource => (pointerType === 'touch' ? 'touch' : 'pointer')

const centreOf = (target: EventTarget | null): Point | null => {
  if (!(target instanceof Element)) return null
  const r = target.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

type PointerLike = Pick<PointerEvent, 'pointerType' | 'clientX' | 'clientY'>

export const fromPointer = (e: PointerLike, active: boolean): Intent => ({
  type: 'focus',
  active,
  source: sourceOf(e.pointerType),
  at: active ? { x: e.clientX, y: e.clientY } : null,
})

/** Enter and Space reach a native button as a click with `detail` 0. */
export const fromClick = (e: Pick<MouseEvent, 'detail' | 'clientX' | 'clientY'> & { pointerType?: string }): Intent =>
  e.detail === 0
    ? { type: 'select', source: 'keyboard', at: null }
    : { type: 'select', source: sourceOf(e.pointerType ?? ''), at: { x: e.clientX, y: e.clientY } }

/** Escape dismisses, unless it only ends the composition of a character. */
export const fromKey = (e: Pick<KeyboardEvent, 'key' | 'isComposing' | 'defaultPrevented'>): Intent | null =>
  e.key === 'Escape' && !e.isComposing && !e.defaultPrevented ? { type: 'dismiss', source: 'keyboard' } : null

export interface ListenOptions {
  /**
   * The element whose click means `select`. Clicks elsewhere inside `root` belong to the content.
   * Asked for on every event, as it can come and go.
   */
  selectable?: () => HTMLElement | null
  onIntent: IntentHandler
}

/** Turns the DOM events of `root` into intents. Returns the function that stops it. */
export const listen = (root: HTMLElement, { selectable, onIntent }: ListenOptions): (() => void) => {
  const stop = new AbortController()
  const on = <K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
  ) => el.addEventListener(type, fn, { signal: stop.signal })

  const keyboardFocus = (): Element | null => root.querySelector(':focus-visible')

  /** When the pointer leaves, attention returns to what the keyboard holds, if anything. */
  const release = (e: PointerEvent) => {
    const held = keyboardFocus()
    onIntent(
      held ? { type: 'focus', active: true, source: 'keyboard', at: centreOf(held) } : fromPointer(e, false),
    )
  }

  on(root, 'pointerdown', (e) => onIntent(fromPointer(e, true)))
  on(root, 'pointermove', (e) => onIntent(fromPointer(e, true)))
  on(root, 'pointerleave', release)
  on(root, 'pointercancel', release)
  on(root, 'focusin', (e) => {
    if (e.target instanceof Element && e.target.matches(':focus-visible'))
      onIntent({ type: 'focus', active: true, source: 'keyboard', at: centreOf(e.target) })
  })
  on(root, 'focusout', (e) => {
    if (e.relatedTarget instanceof Node && root.contains(e.relatedTarget)) return
    if (!root.matches(':hover')) onIntent({ type: 'focus', active: false, source: 'keyboard', at: null })
  })
  on(root, 'keydown', (e) => {
    const intent = fromKey(e)
    if (intent && onIntent(intent)) e.preventDefault()
  })
  const isSelectable = (target: EventTarget | null) => target instanceof Node && !!selectable?.()?.contains(target)
  on(root, 'click', (e) => {
    if (isSelectable(e.target)) onIntent(fromClick(e as PointerEvent))
  })

  // One press of Enter is one act. Held down it repeats, and would also press whatever gets the focus next.
  let held = false
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter') return
      if (!e.repeat) held = isSelectable(e.target)
      else if (held || isSelectable(e.target)) e.preventDefault()
    },
    { signal: stop.signal, capture: true },
  )

  return () => stop.abort()
}
