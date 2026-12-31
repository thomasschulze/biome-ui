import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, RepeatWrapping, Vector2, Vector3, Vector4 } from 'three/webgpu'
import type { Node } from 'three/webgpu'
import { abs, clamp, dot, exp, float, Fn, fract, length, max, min, mix, normalize, select, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import type { SurfaceKind } from './body.ts'
import { palettes, type Palette } from './palette.ts'
import { growTissue, TISSUE_SIZE } from './tissue.ts'

type Num = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>

/** Room around a surface for its shadow, its focus ring and its bulge. */
export const MARGIN = 72

const lit = (c: string): Vector3 => {
  // The renderer writes our numbers to the screen as they are, so keep them in sRGB.
  const { r, g, b } = new Color().setStyle(c, '')
  return new Vector3(r, g, b)
}

/** What all surfaces of a stage share: time, light and tissue. */
export const createClimate = () => {
  const tissue = new DataTexture(growTissue(), TISSUE_SIZE, TISSUE_SIZE)
  tissue.wrapS = tissue.wrapT = RepeatWrapping
  tissue.magFilter = LinearFilter
  tissue.minFilter = LinearMipmapLinearFilter
  tissue.generateMipmaps = true
  tissue.needsUpdate = true

  const time = uniform(0)
  const dusk = uniform(0)
  const colour = (name: keyof Palette): V3 =>
    mix(uniform(lit(palettes.daylight[name])), uniform(lit(palettes.dusk[name])), dusk)
  return { tissue, time, dusk, colour }
}
export type Climate = ReturnType<typeof createClimate>

const plain = (): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial()
  m.transparent = true
  m.depthTest = false
  m.depthWrite = false
  m.fog = false
  return m
}

/** The ground everything rests on: open sky with the moving shade of foliage. */
export const createGround = ({ tissue, time, dusk, colour }: Climate) => {
  const size = uniform(new Vector2(1, 1))
  const material = plain()
  material.colorNode = Fn(() => {
    const p = uv().mul(size)
    const high = uv().y
    const sway = vec2(sin(time.mul(0.21)), sin(time.mul(0.16).add(1))).mul(0.012)
    const far = texture(tissue, p.div(1500).add(sway)).b
    const near = texture(tissue, p.div(vec2(760, 620)).sub(sway.mul(2.1)).add(0.37)).b
    const shade = smoothstep(0.4, 0.72, far.mul(0.55).add(near.mul(0.45)))
    const base = mix(colour('skyLow'), colour('skyHigh'), smoothstep(0, 1, high))
    const grain = texture(tissue, p.div(TISSUE_SIZE)).a.sub(0.5).mul(0.012)
    return vec4(mix(base, colour('dapple'), shade.mul(mix(float(0.55), float(0.7), dusk))).add(grain), 1)
  })()
  return { material, size }
}

const createUniforms = (grain: number) => ({
  quad: uniform(new Vector2(1, 1)),
  half: uniform(new Vector2(1, 1)),
  /** top left, top right, bottom right, bottom left */
  radii: uniform(new Vector4()),
  /** From the middle of the surface. */
  at: uniform(new Vector2()),
  attention: uniform(0),
  press: uniform(0),
  ring: uniform(0),
  selected: uniform(0),
  open: uniform(0),
  grain: uniform(grain),
})
export type SurfaceUniforms = ReturnType<typeof createUniforms>

const near = (p: V2, at: V2, reach: number): Num => {
  const a = p.sub(at)
  return exp(dot(a, a).negate().div(2 * reach * reach))
}

/** Signed distance in pixels to the outline: negative inside. */
const outline = (kind: SurfaceKind, u: SurfaceUniforms, time: Num) => (p: V2): Num => {
  const calm = clamp(min(u.half.x, u.half.y).div(70), 0.12, 1)
  const waver = vec2(
    sin(p.y.div(57).add(u.grain.mul(2.1)).add(time.mul(0.5))).add(sin(p.y.div(23).add(u.grain.mul(5))).mul(0.28)),
    sin(p.x.div(79).add(u.grain.mul(1.3)).sub(time.mul(0.43))).add(sin(p.x.div(31).add(u.grain.mul(3.7))).mul(0.28)),
  ).mul(calm.mul(kind === 'leaf' ? 3.2 : 1.4))
  const breath = sin(time.mul(0.9).add(u.grain)).mul(0.9).mul(calm)
  const w = p.add(waver)
  const s = w.div(u.half)
  // Narrower towards the ends, so no side is straight.
  const q = kind === 'leaf'
    ? vec2(w.x.mul(s.y.mul(s.y).mul(0.022).add(1)), w.y.mul(s.x.mul(s.x).mul(0.055).add(1)))
    : vec2(w.x, w.y.mul(s.x.mul(s.x).mul(0.2).add(s.x.mul(0.07)).add(1)))
  // The tip is drawn out a little, as a leaf's is.
  const tip = kind === 'leaf' ? smoothstep(0.35, 1, s.x.add(s.y).mul(0.5)).mul(calm).mul(9) : float(0)
  const r = select(
    q.x.greaterThan(0),
    select(q.y.greaterThan(0), u.radii.z, u.radii.y),
    select(q.y.greaterThan(0), u.radii.w, u.radii.x),
  )
  const e = abs(q).sub(u.half).add(r)
  const d = min(max(e.x, e.y), 0).add(length(max(e, vec2(0, 0)))).sub(r)
  const lean = near(p, u.at, 74).mul(u.attention).mul(kind === 'leaf' ? 7 : 3.5)
  const give = near(p, u.at, 60).mul(u.press).mul(4)
  return d.sub(lean).sub(tip).add(give).sub(breath)
}

export const createSurface = (kind: SurfaceKind, grain: number, climate: Climate) => {
  const { tissue, time, dusk, colour } = climate
  const u = createUniforms(grain)
  const material = plain()
  const distance = outline(kind, u, time)

  // `slope` is the way the skin falls off: zero in the middle, outwards at the edge.
  const leaf = (p: V2, d: Num, slope: V2): V3 => {
    const deep = d.negate()
    const axis = normalize(u.half)
    const across0 = p.y.mul(axis.x).sub(p.x.mul(axis.y))
    const along = dot(p, axis)
    const reach = length(u.half)
    // The midrib runs from base to tip in a slight curve, the side veins leave it at an angle and bend forward.
    const across = across0.add(sin(along.div(reach).mul(2.4).add(u.grain)).mul(min(reach.mul(0.05), 13)))
    const far = abs(across)
    const midrib = smoothstep(mix(float(5), float(1.4), smoothstep(-1, 1, along.div(reach))), 0, far)
    const gap = 46
    const side = select(across.greaterThan(0), float(0.5), float(0))
    const beat = fract(along.sub(far.mul(0.72)).sub(far.mul(far).mul(0.0011)).div(gap).add(side)).sub(0.5)
    const branch = smoothstep(1.9, 0.2, abs(beat).mul(gap)).mul(smoothstep(210, 10, far)).mul(0.62)
    const flesh = texture(tissue, p.div(330).add(u.grain.mul(0.17)))
    const net = smoothstep(0.2, 0, texture(tissue, p.div(210).add(u.grain.mul(0.31))).g).mul(0.26)
    // Veins step back behind the text and show where the leaf is empty.
    const quiet = mix(float(1), mix(float(0.5), float(0.3), dusk), smoothstep(10, 40, deep))
    const veins = max(max(midrib, branch), net).mul(quiet)

    // Uneven, as flesh is: the light that shines through the rim comes and goes along it.
    const thin = exp(deep.negate().div(flesh.b.mul(26).add(5)))
    const young = smoothstep(46, 22, min(u.half.x, u.half.y))
    const grown = mix(colour('leaf'), colour('leafEdge'), thin.mul(0.7).add(u.selected.mul(0.1)))
    const base = mix(grown, colour('germ'), young.mul(0.8))
    const cloudy = base.mul(flesh.r.sub(0.5).mul(0.2).add(1))
    const veined = mix(cloudy, colour('leafVein'), veins.mul(0.6))

    // Light comes from the upper left, and gathers where attention is.
    const facing = dot(slope, vec2(-0.55, -0.83))
    const shaded = veined.mul(facing.mul(0.14).add(1))
    const gathered = near(p, u.at, 120).mul(u.attention).mul(mix(float(0.3), float(0.13), dusk))
    const through = mix(shaded, colour('light'), thin.mul(max(facing, 0)).mul(0.32).add(gathered))
    const skin = smoothstep(2.6, 0, deep).mul(0.2)
    const skinned = mix(through, colour('shadow'), skin)

    // A chosen leaf holds a drop of dew near its tip. A drop is a lens: dark on the side of the light, bright opposite.
    const w = p.sub(u.half.sub(vec2(44, 34)))
    const size = u.selected.mul(10).add(0.001)
    const drop = length(w.mul(vec2(1, 1.1))).sub(size)
    const wet = smoothstep(0.7, -0.7, drop).mul(smoothstep(0.05, 0.3, u.selected))
    const cast = smoothstep(7, -3, length(w.sub(vec2(2.5, 4.5))).sub(size)).mul(u.selected).mul(0.34)
    const lens = mix(colour('shadow'), colour('light'), smoothstep(-0.9, 1.1, dot(w, vec2(0.55, 0.83)).div(size)))
    const glint = smoothstep(2.6, 1.2, length(w.add(vec2(3.2, 4))))
    const water = mix(mix(skinned, lens, 0.5), vec3(1, 1, 1), glint.mul(0.9))
    return mix(mix(skinned, colour('shadow'), cast), water, wet)
  }

  const husk = (p: V2, d: Num, slope: V2): V3 => {
    const deep = d.negate()
    const s = p.div(u.half)
    // Fibres follow the swelling of the shell from end to end.
    const flow = vec2(p.x.div(900), s.y.mul(s.x.mul(s.x).mul(0.45).add(1)).mul(0.62))
    const fibre = texture(tissue, flow.add(u.grain.mul(0.21))).r
    const fleck = smoothstep(0.5, 0.72, texture(tissue, p.div(vec2(340, 210)).add(0.3)).b)
    const base = mix(colour('husk'), colour('huskShade'), fleck.mul(0.34).add(smoothstep(0.56, 0.3, fibre).mul(0.5)))
    const facing = dot(slope, vec2(-0.45, -0.89))
    const round = mix(base, colour('huskShade'), smoothstep(0.1, 1.05, s.y.add(s.x.mul(0.12))).mul(0.55))
    const sheen = smoothstep(0.1, 0.95, facing).mul(fibre.mul(0.5).add(0.35))
    const shell = mix(round, colour('huskLight'), sheen.mul(0.75))
    // The seam follows the outline round the lower right end. It parts and shows what is alive inside.
    const line = deep.sub(9)
    const span = smoothstep(0.05, 0.62, s.x).mul(smoothstep(-0.55, 0.25, s.y))
    const width = span.mul(u.open.mul(3.4).add(0.6))
    const parted = smoothstep(width.add(0.8), width.sub(0.4), abs(line)).mul(smoothstep(0, 0.2, span))
    const inside = mix(colour('huskShade'), colour('germ'), smoothstep(0.05, 0.5, u.open))
    const seamed = mix(shell, inside, parted.mul(0.9))
    const warmed = mix(seamed, colour('huskLight'), near(p, u.at, 70).mul(u.attention).mul(0.16))
    return mix(warmed, colour('huskShade'), smoothstep(3, 0, deep).mul(0.5))
  }

  const paint = Fn(() => {
    const p = vec2(uv().x.sub(0.5), float(0.5).sub(uv().y)).mul(u.quad).toVar()
    const d = distance(p).toVar()
    const step = 1.5
    const rise = kind === 'leaf' ? 15 : 13
    const height = (x: Num) => exp(min(x, 0).div(rise)).oneMinus()
    const h = height(d)
    const slope = vec2(height(distance(p.add(vec2(step, 0)))).sub(h), height(distance(p.add(vec2(0, step)))).sub(h))
      .mul(-rise / step)
      .toVar()
    const body = (kind === 'leaf' ? leaf : husk)(p, d, slope)

    const fall = distance(p.sub(vec2(5, 13)))
    const lift = u.press.mul(-0.3).add(1)
    const soft = smoothstep(34, -26, fall).mul(mix(float(0.3), float(0.6), dusk)).mul(lift)
    const band = smoothstep(2.2, 1.2, abs(d.sub(7))).mul(u.ring)

    const inside = smoothstep(0.7, -0.7, d)
    const outside = mix(colour('shadow').mul(soft), colour('ring'), band)
    const alphaOut = mix(soft, float(1), band)
    const alpha = mix(alphaOut, float(1), inside)
    const rgb = mix(outside, body, inside)
    return vec4(rgb.div(max(alpha, 0.001)), alpha)
  })() as Node<'vec4'>

  material.colorNode = vec4(vec3(paint.rgb), paint.a)
  return { material, uniforms: u }
}
export type SurfacePaint = ReturnType<typeof createSurface>
