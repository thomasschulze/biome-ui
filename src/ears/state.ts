/** What the ears are doing, for whoever shows it. */
export type EarsKind = 'off' | 'asking' | 'listening' | 'hearing' | 'thinking' | 'unclear'

/** Updated in place and read per frame, no React state. */
export interface EarsState {
  kind: EarsKind
  /** How loud it is now as an ear finds it, 0 to 1. */
  level: number
  /** The last second of `level` in 32 steps, newest first. */
  levels: Float32Array
  /** When `kind` last changed, in seconds (performance.now() / 1000). */
  since: number
}
