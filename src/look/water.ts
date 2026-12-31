import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, RepeatWrapping, Vector2, Vector3 } from 'three/webgpu'
import type { Node } from 'three/webgpu'
import { abs, clamp, cos, dot, exp, float, floor, Fn, fract, hash, If, length, max, mix, normalize, pow, select, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { createField, createFieldData } from './field.ts'
import { palettes, type Palette } from './palette.ts'
import { growTissue, TISSUE_SIZE } from './tissue.ts'

type Num = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>

const lit = (c: string): Vector3 => {
  // The renderer writes our numbers to the screen as they are, so keep them in sRGB.
  const { r, g, b } = new Color().setStyle(c, '')
  return new Vector3(r, g, b)
}

/** Towards the light, seen from the front. */
const LIGHT = vec2(-0.55, -0.835)

/**
 * The whole shot in one pass: deep water, light falling into it, floating
 * matter, and the bodies as lenses in front. Because the water is computed and
 * not photographed, a body bends it by just asking for it at another place.
 */
export const createWater = () => {
  const tissue = new DataTexture(growTissue(), TISSUE_SIZE, TISSUE_SIZE)
  tissue.wrapS = tissue.wrapT = RepeatWrapping
  tissue.magFilter = LinearFilter
  tissue.minFilter = LinearMipmapLinearFilter
  tissue.generateMipmaps = true
  tissue.needsUpdate = true

  const field = createFieldData()
  const uniforms = {
    size: uniform(new Vector2(1, 1)),
    time: uniform(0),
    /** How far the current has carried the water, in pixels. */
    flow: uniform(0),
    dusk: uniform(0),
    /** 0 is the whole scene, 1 is close to an open seed. */
    dive: uniform(0),
    focus: uniform(new Vector2()),
    camera: uniform(new Vector2()),
    /** 2 is high, 0 is low. */
    quality: uniform(2),
  }
  const { size, time, flow, dusk, dive, focus, camera, quality } = uniforms
  const colour = (name: keyof Palette): V3 =>
    mix(uniform(lit(palettes.daylight[name])), uniform(lit(palettes.dusk[name])), dusk)

  /** Where the camera sees `p` at a depth: 0 is the plane of the content, 1 the far water, below 0 is in front. */
  const seen = (p: V2, depth: number): V2 =>
    p.sub(focus).div(dive.mul(depth * 0.16).add(1)).add(focus).add(camera.mul(depth))

  /** The bright net that a moving surface throws, from two drifting layers of cells. */
  const caustics = (p: V2, blur: Num): Num => {
    const u = p.div(1150)
    // Bent twice, wide and narrow: straight edges would look like cracks.
    const wide = texture(tissue, u.mul(0.7).add(vec2(time.mul(0.006), 0.2))).level(float(2)).rb.sub(0.5).mul(0.22)
    const narrow = texture(tissue, u.mul(1.9).add(vec2(0.4, time.mul(-0.009)))).level(float(1)).rb.sub(0.5).mul(0.13)
    const bend = wide.add(narrow)
    const a = texture(tissue, u.add(bend).add(vec2(time.mul(0.0085), time.mul(0.004)))).level(blur).g
    const b = texture(tissue, u.mul(1.37).sub(bend).add(vec2(time.mul(-0.007), time.mul(0.0062)))).level(blur).g
    const net = pow(a.oneMinus(), 3.4).add(pow(b.oneMinus(), 3.4)).mul(0.36)
    return net.add(pow(a.oneMinus().mul(b.oneMinus()), 2).mul(0.9))
  }

  /** Floating matter out of focus: one soft disc in some fields of a drifting grid. */
  const floating = (p: V2, grid: number, radius: number, soft: number, share: number, speed: number, seed: number): Num => {
    const g = p.sub(vec2(flow.mul(speed), sin(time.mul(0.13).add(seed)).mul(14).sub(time.mul(speed * 5)))).div(grid)
    const id = floor(g)
    const h = hash(id.x.add(id.y.mul(131)).add(seed * 977).add(40000))
    const h2 = fract(h.mul(57.31))
    const h3 = fract(h.mul(91.7))
    const middle = vec2(h2, h3).mul(0.36).add(0.32).add(vec2(sin(time.mul(0.35).add(h.mul(40))), cos(time.mul(0.29).add(h.mul(70)))).mul(0.05))
    const r = h2.mul(0.7).add(0.5).mul(radius)
    const l = length(fract(g).sub(middle)).mul(grid)
    const disc = smoothstep(r.add(soft), r.sub(soft), l)
    // A lens draws a point out of focus as a disc with a slightly brighter rim.
    const rim = smoothstep(r.sub(soft * 2.4), r, l).mul(0.5).add(0.6)
    return disc.mul(rim).mul(select(h.lessThan(share), float(1), float(0))).mul(h3.mul(0.6).add(0.4))
  }

  const water = (p: V2, blur: Num, clear: Num): V3 => {
    const far = seen(p, 1)
    const s = far.div(size)
    // Light falls in from the upper left by day; at dusk it stands low, on the right.
    const source = mix(vec2(0.12, -0.12), vec2(0.86, 0.62), dusk)
    const reach = length(s.sub(source).mul(vec2(size.x.div(size.y).clamp(0.6, 1.6), 1)))
    const pool = exp(reach.mul(reach).mul(mix(float(-1.5), float(-2.3), dusk)))
    const cloud = texture(tissue, far.div(2300).add(time.mul(0.0016))).level(float(2)).r
    const deep = smoothstep(0.1, 1.25, s.y.mul(0.7).add(s.x.mul(0.35)).add(cloud.sub(0.5).mul(0.7)))
    const base = mix(mix(colour('water'), colour('waterDeep'), deep.mul(0.85)), colour('waterLight'), pool.mul(mix(float(0.95), float(0.8), dusk)))

    // Shafts of light, wide and slow, fanning out from the source.
    const ray = far.sub(vec2(size.x.mul(0.05), size.y.mul(-0.7)))
    const angle = ray.x.div(max(ray.y, 1))
    const shaft = texture(tissue, vec2(angle.mul(0.34).add(time.mul(0.0022)), time.mul(0.0035).add(0.1))).level(float(1.5)).b
    const haze = smoothstep(0.42, 0.78, shaft).mul(smoothstep(1.15, 0, s.y)).mul(mix(float(0.6), float(0.26), dusk))

    const net = caustics(far, blur).mul(mix(float(0.62), float(0.3), dusk)).mul(cloud.add(0.35)).mul(clear)
    return mix(base, colour('caustic'), clamp(net.add(haze), 0, 0.85))
  }

  const paint = Fn(() => {
    const p = vec2(uv().x, uv().y.oneMinus()).mul(size).toVar()
    const { d, away, nature, glow, nucleus } = createField(field, time)(p)
    const wax = smoothstep(0.1, 0.9, nature.x).toVar()
    const attention = nature.y
    const deep = d.negate().toVar()

    // The skin of a drop: steep at the rim, flat where it is thickest.
    const t = clamp(deep.div(max(nature.z, 6)), 0, 1).toVar()
    const steep = t.oneMinus().toVar()
    const tilt = steep.mul(steep).mul(select(deep.greaterThan(0), float(1), float(0))).toVar()
    const normal = vec3(away.mul(tilt), sqrt(max(tilt.mul(tilt).oneMinus(), 0.02))).toVar()
    const facing = dot(away, LIGHT).toVar()

    const inside = smoothstep(0.8, -0.8, d).toVar()
    /** 1 where text stands: there nothing may flicker. */
    const calm = smoothstep(4, 40, deep).toVar()

    // A lens turns what is behind it round at its rim and enlarges it in the middle.
    const bent = p.sub(away.mul(tilt).mul(92)).toVar()
    const blur = mix(dive.mul(0.9).add(1.6), float(3.4), calm)
    const behind = water(bent, blur, calm.mul(-0.78).add(1)).toVar()

    // Matter behind the content, seen only past the bodies or through their rims.
    const open = calm.oneMinus().toVar()
    const mote = floating(seen(bent, 0.8), 210, 7, 3, 0.62, 0.8, 1).mul(0.5).toVar()
    If(quality.greaterThan(0.5), () => {
      mote.addAssign(floating(seen(bent, 1.3), 330, 38, 9, 0.5, 0.5, 2).mul(0.2))
    })
    If(quality.greaterThan(1.5), () => {
      mote.addAssign(floating(seen(bent, 0.35), 120, 2.2, 1.1, 0.5, 1.15, 3).mul(0.75))
    })
    behind.assign(mix(behind, colour('caustic'), mote.mul(open).mul(mix(float(0.62), float(0.42), dusk))))

    // Shade of a body on the water behind it, with the light it bundles in the middle of that shade.
    const cast = d.sub(dot(away, vec2(11, 24))).toVar()
    const shade = smoothstep(46, -34, cast).mul(mix(float(0.34), float(0.62), dusk))
    const bundle = exp(pow(cast.add(4).div(13), 2).negate()).mul(max(facing.negate(), 0)).mul(wax.mul(-0.55).add(1))
    const ground = mix(mix(behind, colour('shadow'), shade), colour('caustic'), bundle.mul(mix(float(0.5), float(0.3), dusk)))

    // Water: clear at the rim, milky and even inside.
    const stir = texture(tissue, p.div(760).add(away.mul(tilt).mul(0.05)).add(vec2(time.mul(0.008), time.mul(-0.005)))).level(float(1)).r.sub(0.5)
    const milk = mix(float(0.16), float(0.86), smoothstep(0, 34, deep))
    const cell = mix(behind, colour('cell').mul(stir.mul(0.09).add(1)), milk).toVar()
    // The wall of the cell is a layer of its own, seen as a pale line a little inside.
    cell.assign(mix(cell, colour('caustic'), exp(pow(deep.sub(7).div(2.6), 2).negate()).mul(mix(float(0.3), float(0.14), dusk))))
    // Light enters at the near side and gathers at the far one.
    const crescent = smoothstep(2, 10, deep).mul(smoothstep(34, 9, deep)).mul(pow(max(facing.negate(), 0), 1.4))
    cell.assign(mix(cell, colour('cellEdge'), tilt.mul(max(facing.mul(0.75).add(0.35), 0.06)).mul(0.62)))
    cell.assign(mix(cell, colour('caustic'), crescent.mul(mix(float(0.85), float(0.5), dusk))))
    cell.assign(mix(cell, colour('glow'), attention.mul(calm.mul(-0.6).add(1)).mul(0.2)))

    // Warm light of a chosen cell, round a nucleus that swims at its edge.
    cell.assign(mix(cell, colour('glow'), glow.mul(mix(float(0.62), float(0.5), dusk))))
    const seat = smoothstep(1, -1, nucleus)
    const grown = clamp(nucleus.negate().div(15), 0, 1)
    const kernel = mix(colour('waxDeep'), colour('wax'), smoothstep(0, 0.45, grown)).toVar()
    kernel.assign(mix(kernel, colour('waxLight'), smoothstep(0.35, 1, grown).mul(0.8)))
    cell.assign(mix(cell, kernel, seat.mul(0.94)))

    // Wax: light goes in, scatters and comes out warmer where it is thin.
    const wrap = facing.mul(tilt).mul(0.5).add(0.5)
    const mottle = stir.mul(0.16).add(1)
    const solid = mix(colour('waxDeep'), colour('wax'), smoothstep(0.12, 0.62, wrap)).mul(mottle).toVar()
    solid.assign(mix(solid, colour('waxLight'), smoothstep(0.5, 0.95, wrap).mul(0.62)))
    const lucent = crescent.mul(0.55).add(attention.mul(0.42)).add(t.mul(0.1))
    solid.assign(mix(solid, colour('waxLight'), clamp(lucent, 0, 0.75)))

    const body = mix(cell, solid, wax).toVar()

    // One soft light on the wet skin, sharper on water than on wax.
    const half = normalize(vec3(LIGHT.mul(0.86), 0.62))
    const wet = max(dot(normal, half), 0)
    const shine = mix(pow(wet, 70).mul(0.85), pow(wet, 16).mul(0.34), wax)
    body.assign(mix(body, mix(vec3(1, 1, 1), colour('waxLight'), dusk.mul(0.75)), shine.mul(mix(float(1), float(0.72), dusk))))
    // The very edge is dark, where light no longer gets through to the eye.
    body.assign(mix(body, mix(colour('cellEdge'), colour('waxDeep'), wax), smoothstep(2.4, 0, deep).mul(0.5)))

    const shot = mix(ground, body, inside).toVar()

    // In front of everything and far out of focus. It keeps clear of the text.
    If(quality.greaterThan(0.5), () => {
      const front = floating(seen(p, -1.6), 560, 92, 40, 0.5, 1.9, 5).mul(open)
      shot.assign(mix(shot, colour('caustic'), front.mul(mix(float(0.36), float(0.16), dusk))))
    })

    shot.assign(mix(shot, colour('ring'), smoothstep(2.1, 1.1, abs(d.sub(8))).mul(nature.w)))

    // The corners of the frame fall off a little, more so close up.
    const c = p.div(size).sub(0.5)
    const fall = smoothstep(0.3, 0.95, dot(c, c).mul(2)).mul(dive.mul(0.25).add(0.4)).mul(open)
    shot.assign(mix(shot, colour('waterDeep'), fall))
    const grain = texture(tissue, p.div(TISSUE_SIZE)).level(float(0)).a.sub(0.5).mul(0.014)
    return vec4(shot.add(grain), 1)
  })() as Node<'vec4'>

  const material = new MeshBasicNodeMaterial()
  material.depthTest = false
  material.depthWrite = false
  material.fog = false
  material.colorNode = vec4(vec3(paint.rgb), 1)
  const dispose = () => {
    material.dispose()
    tissue.dispose()
  }
  return { material, uniforms, field, dispose }
}
export type Water = ReturnType<typeof createWater>
