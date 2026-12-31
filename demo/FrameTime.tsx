import { useEffect, useState } from 'react'
import { useStage } from '../src/index.ts'
import { summarise, type FrameStats } from './frameStats.ts'

/**
 * Time between the calls of `requestAnimationFrame`, over the last second. The browser calls as often as it can start a
 * frame; whether the graphics card finished it in time, only the performance panel of the browser can tell.
 */
export const FrameTime = () => {
  const { backend, quality } = useStage()
  const [stats, setStats] = useState<FrameStats | null>(null)

  useEffect(() => {
    let last = performance.now()
    let shown = last
    let intervals: number[] = []
    let request = requestAnimationFrame(function tick(now) {
      intervals.push(now - last)
      last = now
      if (now - shown >= 1000) {
        setStats(summarise(intervals))
        intervals = []
        shown = now
      }
      request = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(request)
  }, [])

  return (
    <p className="timing">
      {backend}, {quality} quality
      {stats && `, ${stats.fps.toFixed(0)} fps, ${stats.median.toFixed(1)} ms median, ${stats.p95.toFixed(1)} ms p95`}
    </p>
  )
}
