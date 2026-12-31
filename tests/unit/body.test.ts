import { describe, expect, it } from 'vitest'
import { Body, budTarget, type Rect } from '../../src/surface/body.ts'

const small: Rect = { left: 80, top: 40, width: 60, height: 24 }
const large: Rect = { left: 0, top: 100, width: 400, height: 300 }
const core: Rect = { left: 0, top: 0, width: 230, height: 74 }

const live = (body: Body, target: Rect, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) body.step(target, null, 1 / 60, false)
}

describe('Body', () => {
  it('is in place from its first frame instead of flying in', () => {
    const body = new Body('cell', 1)
    body.step(large, null, 1 / 60, false)
    expect([body.left.value, body.top.value, body.right.value, body.bottom.value]).toEqual([0, 100, 400, 400])
  })

  it('pours out: the far edge arrives last, and all come to rest', () => {
    const body = new Body('bud', 1)
    live(body, small, 0.1)
    body.mood.open = true
    live(body, large, 0.12)
    const done = (now: number, from: number, to: number) => (now - from) / (to - from)
    expect(done(body.left.value, 80, 0)).toBeGreaterThan(done(body.right.value, 140, 400))
    live(body, large, 4)
    expect(body.right.value).toBeCloseTo(400, 1)
    expect(body.bottom.value).toBeCloseTo(400, 1)
    expect(body.wax.value).toBeCloseTo(0, 2)
  })

  it('unfolds at leisure, tells what it lacks, and hurries when asked', () => {
    const unfold = (hurried: boolean) => {
      const body = new Body('bud', 1)
      live(body, small, 0.1)
      body.mood.open = true
      body.age(1 / 60, false)
      if (hurried) body.hurry()
      expect(body.lacks(large)).toEqual({ left: 80, top: 0, right: 260, bottom: 336 })
      let seconds = 0
      for (; Math.max(...Object.values(body.lacks(large))) > 16; seconds += 1 / 60) live(body, large, 1 / 60)
      return seconds
    }
    expect(unfold(false)).toBeGreaterThan(0.8)
    expect(unfold(false)).toBeLessThan(1.6)
    expect(unfold(true)).toBeLessThan(0.5)
  })

  it('never turns inside out while flowing back', () => {
    const body = new Body('bud', 1)
    body.step(large, null, 1 / 60, false)
    for (let i = 0; i < 180; i++) {
      body.step(small, null, 1 / 60, false)
      expect(body.right.value).toBeGreaterThan(body.left.value)
      expect(body.bottom.value).toBeGreaterThan(body.top.value)
    }
  })

  it('turns round in the middle of opening without a jump', () => {
    const body = new Body('bud', 1)
    body.step(small, null, 1 / 60, false)
    body.mood.open = true
    live(body, large, 0.15)
    let before = body.right.value
    body.mood.open = false
    for (let i = 0; i < 120; i++) {
      body.step(small, null, 1 / 60, false)
      expect(Math.abs(body.right.value - before)).toBeLessThan(30)
      before = body.right.value
    }
    expect(before).toBeCloseTo(140, 0)
  })

  it('takes every state at once when motion is not wanted', () => {
    const body = new Body('bud', 1)
    body.step(small, null, 1 / 60, true)
    Object.assign(body.mood, { open: true, attentive: true, ringed: true, selected: true })
    body.step(large, { x: 5, y: 6 }, 1 / 60, true)
    expect([body.right.value, body.attention.value, body.ring.value, body.selected.value, body.wax.value]).toEqual([400, 1, 1, 1, 0])
  })

  it('leans towards the place where attention arrives, and follows it from there', () => {
    const body = new Body('cell', 1)
    body.mood.attentive = true
    body.step(large, { x: 300, y: 100 }, 1 / 60, false)
    expect(body.atX.value).toBe(300)
    live(body, large, 0.5)
    body.step(large, { x: 100, y: 100 }, 1 / 60, false)
    expect(body.atX.value).toBeLessThan(300)
    expect(body.atX.value).toBeGreaterThan(100)
  })

  it('gives way for a moment when nudged', () => {
    const body = new Body('cell', 1)
    body.step(large, null, 1 / 60, false)
    body.nudge()
    live(body, large, 0.06)
    expect(body.press.value).toBeGreaterThan(0.2)
    live(body, large, 2)
    expect(body.press.value).toBeCloseTo(0, 3)
  })

  it('counts its time from the moment it was opened, and skips the stages when nothing may move', () => {
    const body = new Body('bud', 1)
    body.age(1, false)
    expect(body.since).toBe(Infinity)
    body.mood.open = true
    body.age(0.1, false)
    expect(body.course).toEqual({ open: true, since: 0 })
    body.age(0.1, false)
    expect(body.since).toBeCloseTo(0.1)
    body.age(0.1, true)
    expect(body.since).toBe(Infinity)
  })
})

describe('budTarget', () => {
  const bottom = (r: Rect) => r.top + r.height
  const closed = { open: false, since: Infinity }

  it('is out of sight in a closed core and bulges below it on attention', () => {
    expect(bottom(budTarget(closed, false, core, null))).toBeLessThan(bottom(core) - 10)
    expect(bottom(budTarget(closed, true, core, null))).toBeGreaterThan(bottom(core) + 10)
  })

  it('hangs at the core first, both ways, before it goes on', () => {
    const opening = budTarget({ open: true, since: 0 }, true, core, large)
    const closing = budTarget({ open: false, since: 0 }, true, core, null)
    expect(opening).toEqual(closing)
    expect(opening.top).toBeLessThan(bottom(core))
    expect(bottom(opening)).toBeGreaterThan(bottom(core))
    expect(budTarget({ open: true, since: 0.5 }, true, core, large)).toBe(large)
    expect(budTarget({ open: false, since: 0.5 }, false, core, null)).toEqual(budTarget(closed, false, core, null))
  })
})
