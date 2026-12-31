import { describe, expect, it } from 'vitest'
import { Vector4 } from 'three/webgpu'
import { createFieldData, MAX_BODIES, writeBody } from '../../src/look/field.ts'
import { Body } from '../../src/surface/body.ts'
import { currentAt } from '../../src/surface/current.ts'
import { Governor, pixelRatio } from '../../src/surface/quality.ts'

describe('Governor', () => {
  const run = (governor: Governor, ms: number, frames: number) => {
    let changes = 0
    for (let i = 0; i < frames; i++) if (governor.note(ms)) changes++
    return changes
  }

  it('stays high on a steady 60 frames a second, also with a stumble now and then', () => {
    const g = new Governor()
    for (let i = 0; i < 600; i++) g.note(i % 10 === 0 ? 50 : 16.7)
    expect(g.quality).toBe('high')
  })

  it('steps down one level at a time and ends at the lowest', () => {
    const g = new Governor()
    expect(run(g, 40, 80)).toBe(1)
    expect(g.quality).toBe('medium')
    expect(run(g, 40, 500)).toBe(1)
    expect(g.quality).toBe('low')
  })

  it('does not blame the graphics card for start-up and for hidden tabs', () => {
    const g = new Governor()
    run(g, 200, 30)
    run(g, 5000, 100)
    run(g, 16.7, 100)
    expect(g.quality).toBe('high')
  })

  it('needs fewer frames for its verdict when they are very slow', () => {
    const g = new Governor()
    run(g, 300, 30)
    expect(run(g, 300, 10)).toBe(1)
  })

  it('accepts the steady frames of a 50 Hz screen', () => {
    const g = new Governor()
    for (let i = 0; i < 600; i++) g.note(i % 2 ? 20.4 : 19.8)
    expect(g.quality).toBe('high')
  })

  it('draws fewer pixels at each step, and never more than the screen has', () => {
    for (const device of [1, 2, 3]) {
      expect(pixelRatio('high', device)).toBeLessThanOrEqual(device)
      expect(pixelRatio('medium', device)).toBeLessThanOrEqual(pixelRatio('high', device))
      expect(pixelRatio('low', device)).toBeLessThan(pixelRatio('medium', device))
    }
  })
})

describe('current', () => {
  it('stays gentle and reaches places further along later', () => {
    for (let t = 0; t < 200; t += 0.1) {
      expect(Math.abs(currentAt(t, 0))).toBeLessThanOrEqual(1)
      expect(currentAt(t + 1, 420)).toBeCloseTo(currentAt(t, 0), 9)
    }
  })
})

describe('writeBody', () => {
  it('puts the middle and half the size of a body on the stage', () => {
    const data = createFieldData()
    const body = new Body('cell', 1)
    body.step({ left: 0, top: 0, width: 300, height: 100 }, null, 1 / 60, false)
    writeBody(data, 0, body, 40, 60)
    expect(data.values.place[0]).toEqual(new Vector4(190, 110, 150, 50))
    // No corner may be wider than the body.
    expect(data.values.nature[0]!.x).toBeLessThanOrEqual(50)
  })

  it('ignores bodies beyond the limit', () => {
    const data = createFieldData()
    expect(() => writeBody(data, MAX_BODIES, new Body('cell', 1), 0, 0)).not.toThrow()
  })
})
