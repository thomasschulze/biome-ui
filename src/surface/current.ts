/**
 * The slow current that passes through the whole scene in swells, from -1 to 1.
 * It reaches places further right later, so bodies answer one after another.
 */
export const currentAt = (time: number, x: number): number => {
  const t = time - x / 420
  const swell = 0.5 + 0.5 * Math.sin(t * 0.55) * Math.sin(t * 0.23 + 1)
  return swell * Math.sin(t * 1.05) * 0.7 + 0.3 * Math.sin(t * 0.41 + 2)
}
