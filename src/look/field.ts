import { Vector4 } from 'three/webgpu'
import type { Node } from 'three/webgpu'
import { abs, clamp, cos, dot, exp, float, If, length, Loop, max, min, mix, select, sign, sin, uniform, uniformArray, vec2, vec4 } from 'three/tsl'
import type { Body, BodyKind } from '../surface/body.ts'

type Num = Node<'float'>
type V2 = Node<'vec2'>
type V4 = Node<'vec4'>

/** More bodies than this on one stage are not drawn. */
export const MAX_BODIES = 16

/** How far from each other two bodies start to pull at each other, in pixels. */
const reachOf: Record<BodyKind, number> = { cell: 34, core: 30, bud: 42 }

/** The numbers that describe all bodies to the graphics card. */
export const createFieldData = () => {
  const list = () => Array.from({ length: MAX_BODIES }, () => new Vector4())
  const values = {
    /** middle x, middle y, half width, half height */
    place: list(),
    /** corner radius, reach, wax, grain */
    nature: list(),
    /** attention x, attention y (from the middle), attention, press */
    touch: list(),
    /** selected, ring */
    sign: list(),
  }
  const count = uniform(0, 'int')
  return {
    values,
    count,
    place: uniformArray<'vec4'>(values.place),
    nature: uniformArray<'vec4'>(values.nature),
    touch: uniformArray<'vec4'>(values.touch),
    sign: uniformArray<'vec4'>(values.sign),
  }
}
export type FieldData = ReturnType<typeof createFieldData>

/** Writes one body. `x` and `y` are where its anchor is on the stage. */
export const writeBody = ({ values }: FieldData, i: number, body: Body, x: number, y: number): void => {
  const place = values.place[i]
  if (!place) return
  const width = Math.max(2, body.right.value - body.left.value)
  const height = Math.max(2, body.bottom.value - body.top.value)
  const cx = body.left.value + width / 2
  const cy = body.top.value + height / 2
  // Pushed by the current a body gets a little longer and flatter, and keeps its volume.
  const push = body.drift.value
  const stretch = Math.min(6, Math.abs(push)) * 0.5
  place.set(x + cx + push, y + cy, width / 2 + stretch, height / 2 - stretch * 0.5)
  const radius = Math.min(Math.min(width, height) * 0.5, 104) * (body.kind === 'cell' || body.mood.open ? 0.9 : 1)
  // The neck gets thinner while the bud goes away, and lets go.
  const away = body.kind === 'bud' ? Math.min(1, Math.max(0, (height - 84) / 120)) : 0
  values.nature[i]?.set(radius, reachOf[body.kind] - away * 32, body.wax.value, body.grain)
  values.touch[i]?.set(body.atX.value - cx - push, body.atY.value - cy, body.attention.value, body.press.value)
  values.sign[i]?.set(body.selected.value, body.ring.value, 0, 0)
}

const near = (p: V2, at: V2, reach: number): Num => {
  const a = p.sub(at)
  return exp(dot(a, a).negate().div(2 * reach * reach))
}

/** One body: distance to its outline (negative inside) and the direction away from it. */
const single = (q: V2, place: V4, nature: V4, touch: V4, time: Num) => {
  const half = place.zw
  const calm = clamp(min(half.x, half.y).div(64), 0.1, 1)
  const grain = nature.w
  // The outline is never at rest: long slow waves with a small one on top.
  const waver = vec2(
    sin(q.y.div(61).add(grain.mul(2.1)).add(time.mul(0.62))).add(sin(q.y.div(27).add(grain.mul(5)).sub(time.mul(0.9))).mul(0.3)),
    sin(q.x.div(88).add(grain.mul(1.3)).sub(time.mul(0.54))).add(sin(q.x.div(34).add(grain.mul(3.7)).add(time.mul(0.8))).mul(0.3)),
  ).mul(calm.mul(4.2))
  // One end is fuller than the other, differently for each: a cell is never a mirrored shape.
  const lie = vec2(sin(grain.mul(7.3)), cos(grain.mul(4.1))).mul(0.066)
  // Only as far as the body reaches: beyond, the factor would pass zero and draw a second one there.
  const u = clamp(q.div(half), -1.4, 1.4)
  const p = q.add(waver).mul(vec2(u.y.mul(lie.x).add(1), u.x.mul(lie.y).add(1)))
  const r = nature.x
  const e = abs(p).sub(half).add(r)
  const corner = max(e, vec2(0, 0))
  const l = length(corner)
  const box = min(max(e.x, e.y), 0).add(l).sub(r)
  const flat = select(e.x.greaterThan(e.y), vec2(1, 0), vec2(0, 1))
  const away = sign(p).mul(select(max(e.x, e.y).greaterThan(0), corner.div(max(l, 0.001)), flat))
  // Tension rounds the sides outwards, so none of them is straight.
  const s = clamp(p.div(half), -1, 1)
  const round = cos(s.x.mul(1.5708)).mul(half.y).add(cos(s.y.mul(1.5708)).mul(half.x)).mul(0.03)
  const lean = near(q, touch.xy, 84).mul(touch.z).mul(9)
  const give = near(q, touch.xy, 64).mul(touch.w).mul(5)
  return { d: box.sub(round).sub(lean).add(give), away }
}

/**
 * All bodies as one: where two come close they flow together, as drops do.
 * Call it inside `Fn`.
 */
export const createField = (data: FieldData, time: Num) => (p: V2) => {
  const d = float(1e4).toVar()
  const away = vec2(0, 1).toVar()
  /** wax, attention near this point, thickness limit, focus ring */
  const nature = vec4(0, 0, 60, 0).toVar()
  /** Warm light of chosen bodies, and the distance to their nucleus. */
  const glow = float(0).toVar()
  const nucleus = float(1e4).toVar()

  Loop({ start: 0, end: data.count, type: 'int' }, ({ i }) => {
    const place = data.place.element(i)
    const own = data.nature.element(i)
    const touch = data.touch.element(i)
    const mark = data.sign.element(i)
    const q = p.sub(place.xy).toVar()
    const one = single(q, place, own, touch, time)
    const di = one.d.toVar()
    const gi = one.away.toVar()
    const ni = vec4(own.z, near(q, touch.xy, 120).mul(touch.z), min(min(place.z, place.w), 58), mark.y).toVar()

    // Smooth union that carries the direction and the nature of both along.
    const k = max(own.y, 1)
    const h = max(k.sub(abs(d.sub(di))), 0).div(k)
    const share = select(d.lessThan(di), h.mul(0.5), h.mul(-0.5).add(1)).toVar()
    d.assign(min(d, di).sub(h.mul(h).mul(k).mul(0.25)))
    away.assign(mix(away, gi, share))
    nature.assign(mix(nature, ni, share))

    If(mark.x.greaterThan(0.01), () => {
      const seat = vec2(place.z.sub(42), sin(time.mul(0.5).add(own.w)).mul(5))
      const to = length(q.sub(seat))
      nucleus.assign(min(nucleus, to.sub(mark.x.mul(15))))
      glow.assign(max(glow, exp(to.div(-74)).mul(mark.x)))
    })
  })
  return { d, away, nature, glow, nucleus }
}
