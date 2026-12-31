export interface Spring {
  value: number
  velocity: number
}

export interface SpringConfig {
  /** Undamped angular frequency in rad/s: higher answers faster. */
  frequency: number
  /** 1 settles without overshoot; below 1 it swings past the target once or more. */
  damping: number
}

export const spring = (value: number): Spring => ({ value, velocity: 0 })

export const snap = (s: Spring, target: number): void => {
  s.value = target
  s.velocity = 0
}

/**
 * Advances a damped spring by `dt` seconds with the exact solution, so a slow
 * frame lands on the same curve as many fast ones and can never blow up.
 */
export const advance = (s: Spring, target: number, { frequency: w, damping: z }: SpringConfig, dt: number): void => {
  const x = s.value - target
  const v = s.velocity
  if (dt <= 0) return
  if (z >= 1) {
    const e = Math.exp(-w * dt)
    const b = v + w * x
    s.value = target + (x + b * dt) * e
    s.velocity = (v - w * b * dt) * e
  } else {
    const e = Math.exp(-z * w * dt)
    const wd = w * Math.sqrt(1 - z * z)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const b = (v + z * w * x) / wd
    s.value = target + e * (x * cos + b * sin)
    s.velocity = e * (v * cos - ((w * w * x + z * w * v) / wd) * sin)
  }
}

/** Named speeds. None is linear. Growth and the current swing past their target a little, as thick fluid does. */
export const motion = {
  growth: { frequency: 8.5, damping: 0.74 },
  unfold: { frequency: 6.4, damping: 0.72 },
  attention: { frequency: 7, damping: 1 },
  touch: { frequency: 16, damping: 0.6 },
  withdraw: { frequency: 13, damping: 1 },
  light: { frequency: 5, damping: 1 },
  current: { frequency: 2.2, damping: 0.5 },
  camera: { frequency: 3.2, damping: 1 },
} as const satisfies Record<string, SpringConfig>
