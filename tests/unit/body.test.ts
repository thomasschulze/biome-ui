import { describe, expect, it } from 'vitest'
import { Body, radiiOf, sproutOf, type Rect } from '../../src/surface/body.ts'

const small: Rect = { left: 140, top: 30, width: 12, height: 10 }
const large: Rect = { left: 20, top: 60, width: 400, height: 300 }

const live = (body: Body, target: Rect, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) body.step(target, null, 1 / 60, false)
}

describe('Body', () => {
  it('is in place from its first frame instead of flying in', () => {
    const body = new Body('leaf', 1)
    body.step(large, null, 1 / 60, false)
    expect([body.left.value, body.top.value, body.right.value, body.bottom.value]).toEqual([20, 60, 420, 360])
  })

  it('unfolds from its base: the tip arrives last', () => {
    const body = new Body('leaf', 1)
    live(body, small, 0.1)
    body.mood.open = true
    live(body, large, 0.15)
    const done = (now: number, from: number, to: number) => (now - from) / (to - from)
    expect(done(body.left.value, 140, 20)).toBeGreaterThan(done(body.right.value, 152, 420))
    live(body, large, 3)
    expect(body.right.value).toBeCloseTo(420, 1)
    expect(body.bottom.value).toBeCloseTo(360, 1)
  })

  it('never turns inside out while folding back', () => {
    const body = new Body('leaf', 1)
    body.step(large, null, 1 / 60, false)
    for (let i = 0; i < 180; i++) {
      body.step(small, null, 1 / 60, false)
      expect(body.right.value).toBeGreaterThan(body.left.value)
      expect(body.bottom.value).toBeGreaterThan(body.top.value)
    }
  })

  it('takes every state at once when motion is not wanted', () => {
    const body = new Body('leaf', 1)
    body.step(small, null, 1 / 60, true)
    Object.assign(body.mood, { open: true, attentive: true, ringed: true })
    body.step(large, { x: 5, y: 6 }, 1 / 60, true)
    expect(body.right.value).toBe(420)
    expect(body.attention.value).toBe(1)
    expect(body.ring.value).toBe(1)
    expect(body.open.value).toBe(1)
  })

  it('leans towards the place where attention arrives, and follows it from there', () => {
    const body = new Body('leaf', 1)
    body.mood.attentive = true
    body.step(large, { x: 300, y: 100 }, 1 / 60, false)
    expect(body.atX.value).toBe(300)
    live(body, large, 0.5)
    body.step(large, { x: 100, y: 100 }, 1 / 60, false)
    expect(body.atX.value).toBeLessThan(300)
    expect(body.atX.value).toBeGreaterThan(100)
  })

  it('gives way for a moment when nudged', () => {
    const body = new Body('leaf', 1)
    body.step(large, null, 1 / 60, false)
    body.nudge()
    live(body, large, 0.06)
    expect(body.press.value).toBeGreaterThan(0.2)
    live(body, large, 2)
    expect(body.press.value).toBeCloseTo(0, 3)
  })
})

describe('shape', () => {
  it.each(['leaf', 'husk'] as const)('keeps the corners of a %s inside it at any size', (kind) => {
    for (const [w, h] of [[1, 1], [60, 40], [900, 50], [300, 700]] as const)
      for (const r of radiiOf(kind, w, h)) {
        expect(r).toBeGreaterThanOrEqual(0)
        expect(r).toBeLessThanOrEqual(Math.min(w, h) / 2)
      }
  })

  it('hides the sprout behind a closed husk and shows it on attention', () => {
    const husk: Rect = { left: 10, top: 10, width: 224, height: 70 }
    const bottom = (r: Rect) => r.top + r.height
    const hidden = sproutOf(husk, false)
    expect(hidden.top).toBeGreaterThan(husk.top)
    expect(bottom(hidden)).toBeLessThan(bottom(husk))
    expect(bottom(sproutOf(husk, true))).toBeGreaterThan(bottom(husk) + 20)
  })
})
