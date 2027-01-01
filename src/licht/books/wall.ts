/** What the books do to the room around them: it steps back for the words, light gathers, words are written in light. */
import { Vector4 } from 'three/webgpu'
import type { Place } from '../../room/Room.tsx'
import { now } from '../../story/story.ts'
import { noise2, T, type N } from '../../tsl.ts'
import { net } from '../water.ts'
import { bookTides, lights } from './reading.ts'
import { board, LEFT, metres, NOTE, ROWS, SHEET, TEXT } from './writing.ts'
import row from './row.json'

const { Fn, If, vec2, vec3, float, mix, smoothstep, texture, floor, fract, max, abs, exp, dot, length, normalize, step, dFdx, dFdy, uniformArray } = T
const life = now.life
const { near, open, script, fresh, note, away } = bookTides

/** Where our books stand on the board: middle, half their thickness, how far they stick out of the row, how high they are lifted. */
export const feet = Array.from({ length: 4 }, () => new Vector4(0, 0.01, 0, 0))
const feetNode = uniformArray(feet)

/** The wall under the window steps back most, as the words lie there. */
export const dusk: N = Fn(([p]: N[]) => {
  const wall = smoothstep(-3.6, -3.8, p.z)
  const pool = smoothstep(0.95, 0.55, abs(p.x.sub(0.08))).mul(smoothstep(1.0, 0.80, p.y)).mul(wall)
  return float(1).sub(near.node.mul(float(0.34).add(pool.mul(0.30)))).sub(script.node.mul(pool).mul(0.08))
})

/** The light the assistant gathers at the books: on the spines, and then on the open pages. */
export const gathered: N = Fn(([p, n]: N[]) => {
  const l = vec3(0).toVar()
  If(near.node.greaterThan(0.0005).and(p.z.lessThan(-3.0)).and(p.z.greaterThan(-3.75)).and(p.y.greaterThan(0.43)), () => {
    const ripple = net(vec2(p.x.mul(34).add(p.z.mul(20)), p.y.mul(30)), life.mul(0.9)).toVar()
    const along = p.x.sub(lights.beam).div(0.052)
    const high = smoothstep(0.43, 0.46, p.y).mul(smoothstep(0.72, 0.60, p.y))
    l.assign(vec3(1, 0.90, 0.72).mul(exp(along.mul(along).negate())).mul(high).mul(ripple.mul(0.36).add(0.30)).mul(near.node).mul(open.node.mul(0.9).oneMinus()))
    // As if thrown up from the sunny table: from the front, a little from the left.
    const facing = max(dot(n, normalize(vec3(-0.42, 0.14, 0.90))), 0)
    const from = p.sub(vec3(0.42, 0.555, -3.42)).div(vec3(0.17, 0.14, 0.17))
    l.addAssign(vec3(1, 0.93, 0.80).mul(exp(dot(from, from).negate())).mul(smoothstep(0.43, 0.445, p.y)).mul(facing).mul(ripple.mul(0.20).add(1.0)).mul(open.node).mul(away.node.mul(0.6).oneMinus()).mul(1.3))
  })
  return l
})

/** The dark line where a book stands on the board, when it has come out of the row. */
const stood: N = Fn(([p]: N[]) => {
  const s = float(1).toVar()
  If(abs(p.y.sub(row.board)).lessThan(0.004).and(p.z.greaterThan(row.front - 0.02)).and(p.z.lessThan(-3.40)), () => {
    for (let i = 0; i < 4; i++) {
      const f = feetNode.element(i)
      const dx = abs(p.x.sub(f.x)).sub(f.y)
      const dz = p.z.sub(f.z.add(row.front))
      const off = length(vec2(max(dx, 0), max(dz, 0)))
      const soft = f.w.add(0.007)
      s.mulAssign(exp(off.div(soft).negate()).mul(float(0.007).div(soft)).mul(0.62).oneMinus())
    }
  })
  return s
})

const ink = (map: N, q: N, size: N, sx: N, sy: N): N => {
  const inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1))
  return texture(map, q.clamp(0, 1)).grad(sx.div(size), sy.div(size)).r.mul(inside)
}

const written: N = Fn(([p]: N[]) => {
  const light = vec3(0).toVar()
  const at = p.xy.toVar()
  const sx = dFdx(at).toVar()
  const sy = dFdy(at).toVar()
  If(p.z.lessThan(-3.85).and(p.y.lessThan(0.83)).and(p.y.greaterThan(0.44)).and(near.node.greaterThan(0)), () => {
    const q = at.mul(30)
    const stir = vec2(noise2(q.add(life.mul(1.1))), noise2(q.add(40).sub(life))).sub(0.5).toVar()
    If(script.node.greaterThan(0), () => {
      // Five lines are there; the spoken one is the lowest of them once there are so many.
      const rolled = max(float(lights.line).sub(4), 0)
      const fall = float(TEXT.top).sub(at.y).div(TEXT.pitch).add(rolled).toVar()
      const here = floor(fall).toVar()
      const slot = here.sub(rolled)
      const newest = step(abs(here.sub(lights.last)), 0.5)
      // Old lines flow away upwards, the new one comes out of the light of the book.
      const shown = smoothstep(-0.75, -0.05, slot).mul(mix(float(1), fresh.node, newest)).mul(script.node).toVar()
      const loose = shown.oneMinus()
      const x = at.x.sub(TEXT.x).add(stir.x.mul(loose).mul(0.035)).sub(loose.mul(newest).mul(0.05)).toVar()
      const y = fract(fall).add(stir.y.mul(loose).mul(0.4))
      const size = vec2(metres(SHEET.wide), metres(SHEET.high))
      const cell = here.sub(floor(here.div(ROWS)).mul(ROWS)).add(y.clamp(0.02, 0.98)).div(ROWS)
      const letters = ink(board().sheet.map, vec2(x.add(LEFT).div(size.x), cell.oneMinus()), size, sx, sy).mul(step(-0.5, here)).mul(step(here, float(lights.last).add(0.5)))
      const spoken = step(abs(here.sub(lights.at)), 0.5).mul(smoothstep(lights.word.x.sub(0.006), lights.word.x, x)).mul(smoothstep(lights.word.y.add(0.006), lights.word.y, x))
      const tone = mix(vec3(0.80, 0.77, 0.70), vec3(2.6, 2.25, 1.65), spoken)
      light.addAssign(tone.mul(letters).mul(shown).mul(away.node.mul(0.45).oneMinus()))
    })
    If(note.node.greaterThan(0), () => {
      const loose = note.node.oneMinus()
      const size = vec2(metres(NOTE.wide), metres(NOTE.high))
      const q = at.sub(vec2(lights.note, NOTE.y)).add(stir.mul(loose).mul(0.04)).div(size).add(0.5)
      light.addAssign(vec3(1.15, 1.08, 0.94).mul(ink(board().note.map, q, size, sx, sy)).mul(note.node))
    })
  })
  return light
})

export const shade = (place: Place): N => dusk(place.p).mul(stood(place.p))
export const glow = (place: Place): N => gathered(place.p, place.n).add(written(place.p))
