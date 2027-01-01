import '@fontsource/newsreader/latin-300-italic.css'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/hanken-grotesk/latin-300.css'
import '@fontsource/hanken-grotesk/latin-500.css'
import '@fontsource/hanken-grotesk/latin-600.css'
import '@fontsource/marcellus/latin-400.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { advance } from '@react-three/fiber'
import { film } from '../src/parts/Film.tsx'
import { stage, tides } from '../src/licht/director.ts'
import { reading } from '../src/licht/books/reading.ts'
import { hours } from '../src/licht/hours.ts'
import { Hand } from '../src/licht/Hand.tsx'
import { QUALITIES, type Quality } from '../src/licht/quality.ts'
import { Sketch } from '../src/Sketch.tsx'
import { now, type Look } from '../src/story/story.ts'

declare global {
  interface Window {
    /** Draws the moment `t` and returns it as a picture. For scripts/film.ts. */
    shoot?: (t: number, type?: string) => string
    /** Where the story is, in seconds. For scripts/live.ts. */
    story?: () => number
    /** What is there in sketch B. For scripts/live.ts. */
    licht?: () => Record<string, string | number>
  }
}

const query = new URLSearchParams(location.search)
const filmed = query.has('film')
const isLook = (s: string | null): s is Look => s === 'a' || s === 'b' || s === 'c'
const wanted = query.get('sketch')
const level = QUALITIES.find((q) => q === query.get('quality'))

const App = () => {
  const [look, setLook] = useState<Look>(isLook(wanted) ? wanted : 'b')
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      const next = { 1: 'a', 2: 'b', 3: 'c' }[e.key]
      if (isLook(next ?? null)) setLook(next as Look)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const [quality, setQuality] = useState<Quality>(level ?? 'high')
  return (
    <>
      <Sketch look={look} filmed={filmed} quality={quality} forceWebGL={query.get('renderer') === 'webgl' || (filmed && query.get('renderer') !== 'webgpu')} />
      {look === 'b' && !filmed && <Hand first={level ?? 'auto'} onQuality={setQuality} />}
    </>
  )
}

window.licht = () => ({ focus: stage.director.focus, pick: reading.pick, chosen: reading.chosen, word: reading.word, spread: reading.spread, hour: hours.hour, written: hours.words.join(' '), ...Object.fromEntries(Object.entries(tides).map(([k, t]) => [k, t.raw])) })
window.story = () => now.time.value as number
if (filmed) {
  film.time = 0
  const act = query.get('act')
  if (act === 'shower' || act === 'rain' || act === 'books' || act === 'window') film.act = act
  const [yaw, pitch, fov, far] = (query.get('view') ?? '').split(',').map((value) => ({ value: Number(value) }))
  if (yaw && pitch && fov && far) film.view = { yaw, pitch, fov, far }
  window.shoot = (t, type = 'image/jpeg') => {
    film.time = t
    advance(t * 1000)
    return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL(type, 0.95)
  }
}

// Letters are drawn into pictures, so the type has to be there first.
await Promise.all(['italic 300 40px Newsreader', '400 40px Newsreader', '300 40px "Hanken Grotesk"', '500 40px "Hanken Grotesk"', '600 40px "Hanken Grotesk"', '40px Marcellus'].map((f) => document.fonts.load(f, 'äöüß')))
const root = createRoot(document.getElementById('root') as HTMLElement)
root.render(filmed ? <App /> : <StrictMode><App /></StrictMode>)
