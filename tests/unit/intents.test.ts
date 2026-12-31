import { describe, expect, it } from 'vitest'
import { fromClick, fromKey, fromPointer } from '../../src/intents/intents.ts'

const at = { clientX: 4, clientY: 5 }
const key = { key: 'Escape', isComposing: false, defaultPrevented: false }

describe('intents', () => {
  it('reads focus from a pointer and from a finger', () => {
    expect(fromPointer({ pointerType: 'mouse', ...at }, true)).toEqual({ type: 'focus', active: true, source: 'pointer', at: { x: 4, y: 5 } })
    expect(fromPointer({ pointerType: 'touch', ...at }, false)).toEqual({ type: 'focus', active: false, source: 'touch', at: null })
  })

  it('tells who selects', () => {
    expect(fromClick({ detail: 1, pointerType: 'mouse', ...at })).toEqual({ type: 'select', source: 'pointer', at: { x: 4, y: 5 } })
    expect(fromClick({ detail: 1, pointerType: 'touch', ...at }).source).toBe('touch')
    // Enter and Space on a button
    expect(fromClick({ detail: 0, pointerType: '', clientX: 0, clientY: 0 })).toEqual({ type: 'select', source: 'keyboard', at: null })
  })

  it('dismisses on Escape only, and not while a character is composed or when somebody else used the key', () => {
    expect(fromKey(key)).toEqual({ type: 'dismiss', source: 'keyboard' })
    expect(fromKey({ ...key, key: 'Enter' })).toBeNull()
    expect(fromKey({ ...key, isComposing: true })).toBeNull()
    expect(fromKey({ ...key, defaultPrevented: true })).toBeNull()
  })
})
