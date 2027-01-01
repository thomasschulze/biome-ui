/** The hour the window shows, as light on the wall under its sill, where the sun never falls. */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu'
import type { Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { noise2, T, type N } from '../tsl.ts'
import { tides } from './director.ts'
import { hours } from './hours.ts'

const { Fn, If, vec2, vec3, float, texture, step, smoothstep, dFdx, dFdy, exp, mix } = T

const WIDE = 1024
const HIGH = 420
/** Metres: left edge and middle of the writing, and its width. */
const AT = { x: -0.45, y: 0.615, wide: 0.66 }
const TALL = (AT.wide * HIGH) / WIDE
let made: { g: CanvasRenderingContext2D; map: CanvasTexture } | null = null
let last = ''

const board = () => {
  if (made) return made
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = HIGH
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  made = { g: canvas.getContext('2d') as CanvasRenderingContext2D, map }
  return made
}

/** Called before each picture; draws only when the words have changed. */
export const write = (): void => {
  const [hour, word] = hours.words
  if (hour + word === last) return
  last = hour + word
  const { g, map } = board()
  g.fillStyle = '#000'
  g.fillRect(0, 0, WIDE, HIGH)
  g.fillStyle = '#fff'
  g.textBaseline = 'alphabetic'
  g.font = '600 168px "Hanken Grotesk"'
  g.fillText(hour, 20, 190)
  g.font = '600 96px "Hanken Grotesk"'
  g.fillText(word, 24, 330, WIDE - 40)
  map.needsUpdate = true
}

const shown = tides.window.node as N
const onWall = (p: N): N => step(p.z, -3.88).mul(step(0.44, p.y)).mul(step(p.y, 0.79))

const letters: N = Fn(([p]: N[]) => {
  const ink = float(0).toVar()
  const size = vec2(AT.wide, TALL)
  // Slopes have to be taken outside of any branch.
  const [dx, dy] = [dFdx(p.xy).div(size).toVar(), dFdy(p.xy).div(size).toVar()]
  If(onWall(p).greaterThan(0.5).and(shown.greaterThan(0.3)), () => {
    // They gather out of moving light, as all words here do.
    const there = smoothstep(0.35, 1, shown).toVar()
    const loose = vec2(noise2(p.xy.mul(30).add(now.life)), noise2(p.xy.mul(30).add(40).sub(now.life))).sub(0.5).mul(there.oneMinus().mul(0.10))
    const q = p.xy.add(loose).sub(vec2(AT.x, AT.y - TALL / 2)).div(size).toVar()
    const inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1))
    ink.assign(texture(board().map, q.clamp(0, 1)).grad(dx, dy).r.mul(inside).mul(there))
  })
  return ink
})

const known = new WeakMap<Place, N>()
const ink = (place: Place): N => {
  const have = known.get(place) ?? letters(place.p).toVar()
  known.set(place, have)
  return have
}

/** A soft shadow around the words keeps them readable in every weather. */
const around: N = Fn(([p]: N[]) => {
  const left = float(1).toVar()
  If(shown.greaterThan(0), () => {
    const off = p.xy.sub(vec2(AT.x + 0.24, AT.y)).div(vec2(0.42, 0.20))
    left.assign(mix(float(1), float(0.55), exp(off.dot(off).pow(1.5).negate()).mul(onWall(p)).mul(shown)))
  })
  return left
})
export const writtenShade = (place: Place): N => around(place.p)
export const writtenGlow = (place: Place): N => vec3(1, 0.955, 0.87).mul(ink(place)).mul(2.1)
