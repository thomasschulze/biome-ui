/** Light and shadow on the things of the room: the living light, what the water throws, the words and the way. */
import { onWay } from '../parts/way.ts'
import { printed } from '../parts/print.ts'
import { directionTo } from '../room/light.ts'
import { EYE, TABLE } from '../room/places.ts'
import type { Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { noise2, T, type N } from '../tsl.ts'
import { EVENTS, xOf } from './day.ts'
import { alive, speechPlace, tides } from './director.ts'
import { speech } from './speech.ts'
import { cast, net } from './water.ts'

const { Fn, If, vec2, vec3, vec4, float, mix, smoothstep, sin, dot, max, min, abs, exp, acos, normalize, step } = T

const FONT = '600 SIZE "Hanken Grotesk"'
const life = now.life
const onTable = (p: N): N => smoothstep(0.03, 0.01, abs(p.y.sub(TABLE.y)))

const watered: N = Fn(([p]: N[]) => {
  const l = vec4(0).toVar()
  If(onTable(p).greaterThan(0.01).and(tides.day.node.greaterThan(0.0005)), () => {
    l.assign(cast(p).mul(onTable(p)))
  })
  return l
})

/** Flat things on the far wall count as the wall, as the light on them does. */
const onWall = (p: N): N => mix(p.xy, vec2(0, EYE.y).add(p.xy.sub(vec2(0, EYE.y)).mul(float(-3.9).div(min(p.z, -1)))), step(p.z, -3.78))

/** Letters come out of moving water: torn at first, then calm. */
const torn = (at: N, shown: N): N => {
  const loose = shown.oneMinus()
  const q = at.mul(34)
  return vec2(noise2(q.add(life.mul(1.2))), noise2(q.add(40).sub(life))).sub(0.5).mul(loose.mul(0.075))
}

const inks = new WeakMap<Place, N>()
/** How much of the light the letters take away. */
const inked = (place: Place): N => {
  const known = inks.get(place)
  if (known) return known
  const { p } = place
  const flat = vec2(p.x, p.z.negate()).toVar()
  const words = tides.words.node as N
  const come = torn(flat, words).toVar()
  let ink: N = float(0)
  for (const e of EVENTS) ink = ink.max(printed(flat, { text: e.text, font: FONT, x: xOf(e.hour), y: 1.405, size: 0.038, stretch: 1.65, shown: words }, come))
  const { late, early } = tides
  ink = ink.max(printed(flat, { text: '14:30 los\nnass', font: FONT, x: 0.20, y: 1.73, size: 0.036, stretch: 1.9, shown: late.node }, torn(flat, late.node)))
  ink = ink.max(printed(flat, { text: '14:20 los\ntrocken', font: FONT, x: -0.12, y: 1.73, size: 0.036, stretch: 1.9, shown: early.node }, torn(flat, early.node)))
  const said = tides.speech.node as N
  ink = ink.max(speech(flat.add(torn(flat, said)), -0.2, 1.66, 0.044, 2.0).mul(said).mul(speechPlace.oneMinus())).mul(onTable(p))
  const upright = onWall(p).toVar()
  const wall = step(p.z, -3.78)
  ink = ink.max(speech(upright.add(torn(upright.mul(0.5), said).mul(2)), -1.12, 1.62, 0.115, 1).mul(said).mul(speechPlace).mul(wall))
  const made = ink.mul(1.25).min(0.97).toVar()
  inks.set(place, made)
  return made
}

export const shade = (place: Place): N => max(inked(place), watered(place.p).x).oneMinus()

export const glow = (place: Place): N => {
  const { p, n } = place
  const dir = directionTo(p).toVar()
  const side = abs(n)
  const on = mix(mix(onWall(p), p.zy, step(0.6, side.x)), p.xz, step(0.6, side.y)).toVar()
  // The living light: sun thrown back by water that is not there.
  const off = acos(dot(dir, normalize(alive.at)).clamp(-1, 1)).toVar()
  const wave = sin(on.x.mul(13).add(life.mul(0.8))).add(sin(on.y.mul(17).sub(life.mul(1.1)))).mul(0.10)
  const mask = smoothstep(1.25, 0.35, off.div(alive.size).add(wave)).mul(smoothstep(0.004, 0.03, alive.size)).toVar()
  const ripple = net(on.mul(vec2(15, 19)), life.mul(mix(float(0.9), float(5), alive.stir))).toVar()
  const living = vec3(1, 0.92, 0.76).mul(mask).mul(ripple.mul(1.0).add(0.10))
  // The way: the same light, laid out over the floor.
  const way = onWay(p)
  const wide = exp(way.off.div(float(0.19).add(sin(way.s.mul(13).add(life.mul(0.5))).mul(0.025))).pow(2).negate())
  const river = net(vec2(way.off.mul(24), way.s.mul(60).sub(life.mul(1.6))), life.mul(1.2))
  const path = vec3(1, 0.90, 0.70).mul(wide.mul(river.mul(3.0).add(1.1)).mul(way.there).add(way.head.mul(wide).mul(2.4)))
  return living.add(path).add(watered(p).yzw).mul(inked(place).oneMinus())
}
