import { useCallback, useSyncExternalStore } from 'react'

export const useMedia = (query: string): boolean =>
  useSyncExternalStore(
    useCallback(
      (changed) => {
        const list = matchMedia(query)
        list.addEventListener('change', changed)
        return () => list.removeEventListener('change', changed)
      },
      [query],
    ),
    () => matchMedia(query).matches,
    () => false,
  )

const followRatio = (changed: () => void) => {
  const stop = new AbortController()
  const { signal } = stop
  window.addEventListener('resize', changed, { signal })
  // Without a resize only a query for the present ratio tells of a change, so it is asked anew each time.
  const ask = () =>
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        ask()
        changed()
      },
      { signal, once: true },
    )
  ask()
  return () => stop.abort()
}

/** Follows the window to another screen, and the zoom of the browser. */
export const usePixelRatio = (): number =>
  useSyncExternalStore(
    followRatio,
    () => devicePixelRatio,
    () => 1,
  )
