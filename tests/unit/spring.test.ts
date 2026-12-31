import { describe, expect, it } from 'vitest'
import { advance, motion, spring } from '../../src/motion/spring.ts'

describe('advance', () => {
  it.each(Object.entries(motion))('%s lands on the same curve in one slow frame as in many fast ones', (_, config) => {
    const slow = spring(0)
    const fast = spring(0)
    advance(slow, 100, config, 0.2)
    for (let i = 0; i < 200; i++) advance(fast, 100, config, 0.001)
    expect(slow.value).toBeCloseTo(fast.value, 6)
    expect(slow.velocity).toBeCloseTo(fast.velocity, 6)
  })

  it.each(Object.entries(motion))('%s settles on its target', (_, config) => {
    const s = spring(5)
    advance(s, 100, config, 30)
    expect(s.value).toBeCloseTo(100, 6)
    expect(s.velocity).toBeCloseTo(0, 6)
  })

  it('withdraws without passing the target', () => {
    const s = spring(100)
    for (let i = 0; i < 300; i++) {
      advance(s, 0, motion.withdraw, 1 / 60)
      expect(s.value).toBeGreaterThanOrEqual(0)
    }
  })

  it('grows a little past its target, but not wildly', () => {
    const s = spring(0)
    let highest = 0
    for (let i = 0; i < 300; i++) {
      advance(s, 100, motion.growth, 1 / 60)
      highest = Math.max(highest, s.value)
    }
    expect(highest).toBeGreaterThan(100)
    expect(highest).toBeLessThan(106)
  })

  it('does nothing in no time', () => {
    const s = { value: 3, velocity: 2 }
    advance(s, 100, motion.growth, 0)
    expect(s).toEqual({ value: 3, velocity: 2 })
  })
})
