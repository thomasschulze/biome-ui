/** Light and shadow on the things of the room: the living light, what the water throws, the words and the way. */
import { onWay } from '../parts/way.ts'
import { printed, type Slope } from '../parts/print.ts'
import { directionTo } from '../room/light.ts'
import { EYE, TABLE } from '../room/places.ts'
import type { Place } from '../room/Room.tsx'
import { now } from '../story/story.ts'
import { noise2, T, type N } from '../tsl.ts'
import { EVENTS, xOf } from './day.ts'
import { alive, speechPlace, tides } from './director.ts'
import { speech } from './speech.ts'
import { cast, net } from './water.ts'
import { writtenGlow, writtenShade } from './written.ts'

const { Fn, If, vec2, vec3, vec4, float, mix, smoothstep, sin, dot, max, min, abs, exp, acos, normalize, step, dFdx, dFdy } = T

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

/** How much of the light the letters take away. */
const inked: N = Fn(([p]: N[]) => {
  const ink = float(0).toVar()
  const flat = vec2(p.x, p.z.negate()).toVar()
  const upright = onWall(p).toVar()
  const [across, along] = [{ x: dFdx(flat), y: dFdy(flat) }, { x: dFdx(upright), y: dFdy(upright) }].map(({ x, y }) => ({ x: x.toVar(), y: y.toVar() })) as [Slope, Slope]
  const { words, late, early, speech: said } = tides
  const label = (text: string, x: number, y: number, size: number, shown: N, shift: N) => {
    ink.assign(max(ink, printed(flat, { text, font: FONT, x, y, size, stretch: 1.5, shown }, shift, across)))
  }
  If(onTable(p).greaterThan(0.01), () => {
    If(words.node.greaterThan(0), () => {
      const come = torn(flat, words.node).toVar()
      for (const e of EVENTS) label(e.text, xOf(e.hour), 1.405, 0.050, words.node, come)
    })
    If(late.node.greaterThan(0), () => {
      label('Um 14:30\nwirst du nass.', 0.32, 1.725, 0.050, late.node, torn(flat, late.node))
    })
    If(early.node.greaterThan(0), () => {
      label('Geh um 14:20, dann\nbleibst du trocken.', -0.215, 1.725, 0.050, early.node, torn(flat, early.node))
    })
    If(said.node.greaterThan(0).and(speechPlace.lessThan(0.5)), () => {
      ink.assign(max(ink, speech(flat.add(torn(flat, said.node)), -0.2, 1.66, 0.058, 1.8, across).mul(said.node)))
    })
    ink.mulAssign(onTable(p))
  })
  If(p.z.lessThan(-3.78).and(said.node.greaterThan(0)).and(speechPlace.greaterThan(0.5)), () => {
    ink.assign(speech(upright.add(torn(upright.mul(0.5), said.node).mul(2)), -1.22, 1.62, 0.125, 1, along).mul(said.node))
  })
  return ink.mul(1.25).min(0.97)
})

/** Shade and glow ask for the same things at the same place: worked out once. */
const known = new WeakMap<Place, { ink: N; water: N }>()
const at = (place: Place) => {
  const have = known.get(place) ?? { ink: inked(place.p).toVar(), water: watered(place.p).toVar() }
  known.set(place, have)
  return have
}

export const shade = (place: Place): N => max(at(place).ink, at(place).water.x).oneMinus().mul(writtenShade(place))

const living: N = Fn(([p, n]: N[]) => {
  const light = vec3(0).toVar()
  // Sun thrown back by water that is not there.
  const off = acos(dot(directionTo(p), normalize(alive.at)).clamp(-1, 1)).div(alive.size).toVar()
  If(off.lessThan(1.6), () => {
    const side = abs(n)
    const on = mix(mix(onWall(p), p.zy, step(0.6, side.x)), p.xz, step(0.6, side.y)).toVar()
    const wave = sin(on.x.mul(13).add(life.mul(0.8))).add(sin(on.y.mul(17).sub(life.mul(1.1)))).mul(0.10)
    const mask = smoothstep(1.25, 0.35, off.add(wave)).mul(smoothstep(0.004, 0.03, alive.size))
    const ripple = net(on.mul(vec2(15, 19)), life.mul(mix(float(0.9), float(5), alive.stir)))
    light.assign(vec3(1, 0.92, 0.76).mul(mask).mul(ripple.add(0.10)))
  })
  return light
})

/** The way: the same light, laid out over the floor. */
const path: N = Fn(([p]: N[]) => {
  const light = vec3(0).toVar()
  If(p.y.lessThan(0.05).and(now.way.greaterThan(0.0005)), () => {
    const way = onWay(p)
    const wide = exp(way.off.div(float(0.23).add(sin(way.s.mul(13).add(life.mul(0.5))).mul(0.025))).pow(2).negate())
    const river = net(vec2(way.off.mul(24), way.s.mul(60).sub(life.mul(1.6))), life.mul(1.2))
    light.assign(vec3(1, 0.90, 0.70).mul(wide.mul(river.mul(5.0).add(1.7)).mul(way.there).add(way.head.mul(wide).mul(4.5))))
  })
  return light
})

/** The wall is dim: light gathers behind what is said there. */
const behindWords = (p: N): N =>
  exp(onWall(p).sub(vec2(-1.22, 1.62)).div(vec2(0.42, 0.34)).pow(4).dot(vec2(1, 1)).negate()).mul(step(p.z, -3.78)).mul(speechPlace).mul(tides.speech.node).mul(0.5)

export const glow = (place: Place): N => living(place.p, place.n).add(path(place.p)).add(behindWords(place.p)).add(at(place).water.yzw).mul(at(place).ink.oneMinus()).add(writtenGlow(place))
