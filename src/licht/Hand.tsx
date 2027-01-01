/**
 * For trying it out: pointer as gaze, click or Enter as the small gesture, typing as speech, Escape as "never mind".
 * The line at the foot belongs to the test, not to the design; the words themselves lie in the room.
 */
import { useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three/webgpu'
import { eyes } from '../parts/eyes.ts'
import { BULB } from '../room/places.ts'
import { lookAtBooks } from './books/gaze.ts'
import { reading } from './books/reading.ts'
import { stage } from './director.ts'
import { lookAtWindow } from './look.ts'
import { pace, QUALITIES, type Choice, type Quality } from './quality.ts'
import { writeSpeech } from './speech.ts'

const NAMES: Record<Choice, string> = { auto: 'Automatisch', high: 'Hoch', medium: 'Mittel', low: 'Niedrig' }
const soft = { font: '13px/1.4 "Hanken Grotesk", sans-serif', color: '#fff', textShadow: '0 0 4px #000, 0 0 2px #000' } as const

export const Hand = ({ first, onQuality }: { first: Choice; onQuality: (q: Quality) => void }) => {
  const field = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [told, setTold] = useState('')
  const [choice, setChoice] = useState<Choice>(first)
  const [level, setLevel] = useState<Quality>(first === 'auto' ? 'high' : first)
  const [read, setRead] = useState('')
  const [shown, setShown] = useState(true)

  useEffect(() => onQuality(level), [level, onQuality])

  useEffect(() => {
    const { director } = stage
    director.onSentence = writeSpeech
    director.onTell = setTold
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const still = () => (stage.calm = calm.matches ? 0.25 : 1)
    still()
    calm.addEventListener('change', still)

    const { gaze } = director
    const lamp = new Vector3()
    const from = { x: 0, y: 0 }
    let since = 0
    const move = (e: PointerEvent) => {
      gaze.x = (e.clientX / innerWidth) * 2 - 1
      gaze.y = 1 - (e.clientY / innerHeight) * 2
      gaze.byHand = true
    }
    const leave = () => {
      gaze.byHand = false
      gaze.x = gaze.y = 0
    }
    // The gaze has to rest on the lamp for a moment, and has to really leave it, as the head turns meanwhile.
    const look = setInterval(() => {
      if (!eyes.camera || lookAtBooks(director, eyes.camera) || !gaze.byHand) return
      lookAtWindow(director, eyes.camera)
      lamp.copy(BULB).project(eyes.camera)
      const off = Math.hypot(lamp.x - gaze.x, (lamp.y - gaze.y) * 0.6)
      if (director.focus !== 'lamp') {
        since = off < 0.17 || (gaze.x < -0.9 && director.focus === 'day') ? since + 1 : 0
        if (since < 4) return
        since = 0
        Object.assign(from, { x: gaze.x, y: gaze.y })
        director.lookAtLamp(true)
      } else if (off > 0.45 && Math.hypot(gaze.x - from.x, gaze.y - from.y) > 0.35) director.lookAtLamp(false)
    }, 80)
    const click = (e: MouseEvent) => {
      if (!(e.target as Element).closest('[data-test-line]')) director.gesture()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setText('')
        director.home()
        field.current?.focus()
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !field.current?.value) reading.along(e.key === 'ArrowLeft' ? -1 : 1, director)
      else if (e.target === document.body && e.key.length === 1 && !e.ctrlKey && !e.metaKey) field.current?.focus()
      else if (e.key === 'Enter' && e.target === document.body) director.gesture()
    }
    addEventListener('pointermove', move)
    document.addEventListener('pointerleave', leave)
    addEventListener('click', click)
    addEventListener('keydown', key)
    return () => {
      clearInterval(look)
      calm.removeEventListener('change', still)
      removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      removeEventListener('click', click)
      removeEventListener('keydown', key)
    }
  }, [])

  useEffect(() => {
    let slow = 0
    const timer = setInterval(() => {
      const card = pace.card ? `, Grafikkarte ${pace.card.toFixed(1)} ms` : ''
      setRead(`${pace.frame.toFixed(1)} ms je Bild (${Math.round(1000 / Math.max(1, pace.frame))}/s), 95 % unter ${pace.slow.toFixed(0)} ms${card}`)
      // Three slow seconds in a row, not counting the first while shaders are made: one level down.
      slow = choice === 'auto' && performance.now() > 6000 && pace.frame > 24 ? slow + 1 : 0
      if (slow < 6) return
      slow = 0
      setLevel((l) => QUALITIES[Math.min(QUALITIES.indexOf(l) + 1, QUALITIES.length - 1)] as Quality)
    }, 500)
    return () => clearInterval(timer)
  }, [choice])

  const pick = (c: Choice) => {
    setChoice(c)
    setLevel(c === 'auto' ? 'high' : c)
  }
  return (
    <>
      <p aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, margin: -1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
        {told}
      </p>
      <form
        data-test-line
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) stage.director.say(text.trim())
          else stage.director.gesture()
          setText('')
        }}
        style={{ position: 'fixed', left: 16, right: 16, bottom: 10, display: 'flex', flexWrap: 'wrap', gap: '4px 18px', alignItems: 'baseline', ...soft }}
      >
        <input
          ref={field}
          autoFocus
          value={text}
          aria-label="Sprechen"
          placeholder="Wie wird mein Tag?"
          onChange={(e) => {
            setText(e.target.value)
            stage.director.hear(e.target.value)
          }}
          style={{ ...soft, fontSize: 15, flex: '1 1 220px', minWidth: 0, maxWidth: 380, padding: '6px 2px', border: 0, borderBottom: '1px solid #fffc', outline: 'none', background: 'none' }}
        />
        {shown && (
          <>
            <span>Tippen = sprechen, Enter oder Klick = ja, Zeiger = Blick, Esc = zurück</span>
            <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>{read}</span>
            <label>
              Qualität{' '}
              <select value={choice} onChange={(e) => pick(e.target.value as Choice)} style={{ font: 'inherit' }}>
                {(['auto', ...QUALITIES] as const).map((c) => (
                  <option key={c} value={c}>
                    {c === 'auto' && choice === 'auto' ? `${NAMES.auto} (${NAMES[level]})` : NAMES[c]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <button type="button" onClick={() => setShown(!shown)} style={{ ...soft, background: 'none', border: 0, cursor: 'pointer' }}>
          {shown ? 'Ausblenden' : 'Messwerte'}
        </button>
      </form>
    </>
  )
}
