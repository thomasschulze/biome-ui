import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, RepeatWrapping, Vector2, Vector3 } from 'three/webgpu'
import type { Node } from 'three/webgpu'
import { abs, atan, clamp, cos, dot, exp, float, floor, Fn, fract, hash, If, length, max, mix, normalize, pow, round, select, sign, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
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

/** Towards the main light, seen from the front. */
const LIGHT = vec2(-0.55, -0.835)
/** Towards the coloured lamp on the other side. */
const COUNTER = vec2(0.86, 0.51)

/** Where the passage ends, as a share of the frame. */
const END = [0.7, 0.6] as const
/** How wide the passage is at depth 1, as a share of the height of the frame. */
const BORE = 0.44

/**
 * Lamps along the passage. Each row hangs in one direction from its end, and
 * the lamps of a row get smaller, closer and dimmer with the depth: that is
 * what makes the room readable although nothing in it is in focus.
 */
const LAMPS = (
  [
    { across: 0.98, up: 0.16, colour: 'lampRed', size: 62, tall: 2.1, strength: 0.95, depths: [0.92, 1.5, 2.5, 4.4] },
    { across: 0.42, up: 0.86, colour: 'lampWarm', size: 44, tall: 1.25, strength: 0.72, depths: [1.05, 1.9, 3.4] },
    { across: -0.5, up: -0.9, colour: 'lampCold', size: 40, tall: 1.3, strength: 0.4, depths: [1.7, 3] },
  ] as const
).flatMap(({ depths, ...row }) => depths.map((depth) => ({ ...row, depth })))

/**
 * The whole shot in one pass: the inside of a machine that has grown, lamps
 * far out of focus, cables, and the bodies in front, of resin held by metal.
 */
export const createOrganism = () => {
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
    /** How far the current has carried what floats, in pixels. */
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
  const byLight = (day: number, night: number): Num => mix(float(day), float(night), dusk)
  const noise = (at: V2, blur: number) => texture(tissue, at).level(float(blur))

  /**
   * Where the camera sees `p` at a depth: 0 is the plane of the content, 1 the far wall, below 0 is in front.
   * As the camera moves in, the lens gets wider: what is near grows, and the passage falls away behind.
   */
  const seen = (p: V2, depth: number): V2 =>
    p.sub(focus).div(dive.mul(depth * -0.17).add(1)).add(focus).add(camera.mul(depth))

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
    return smoothstep(r.add(soft), r.sub(soft), l).mul(select(h.lessThan(share), float(1), float(0))).mul(h3.mul(0.6).add(0.4))
  }

  /** The room: a ribbed passage, grown rather than built, that runs away into haze. */
  const room = (p: V2): V3 => {
    const far = seen(p, 1)
    const aspect = size.x.div(size.y).clamp(0.6, 1.8)
    const q = far.div(size).sub(vec2(...END)).mul(vec2(aspect, 1)).toVar()
    const wild = noise(far.div(1500).add(vec2(0, time.mul(0.0012))), 1.5).rb.sub(0.5).toVar()
    // A vault above, upright walls and a floor below: a shape one reads as a passage at once.
    const vault = length(q.mul(vec2(1.22, 0.92)))
    const hall = pow(pow(abs(q.x).mul(1.22), 5).add(pow(abs(q.y).mul(1.5), 5)), 0.2)
    const r = max(mix(vault, hall, smoothstep(-0.05, 0.05, q.y)).mul(wild.x.mul(0.34).add(1)), 0.012).toVar()
    const floorward = smoothstep(0.75, 0.95, q.y.mul(1.5).div(r)).toVar()
    /** 1 at the bore, growing towards the end of the passage. */
    const depth = float(BORE).div(r).toVar()
    const angle = atan(q.y, q.x).toVar()
    const mist = smoothstep(0.9, 4.6, depth).toVar()

    // Arches of the passage: lit on the edge that faces its end, dark in the hollow behind.
    const step = fract(depth.sub(0.6).max(0.05).pow(0.72).mul(2.1).add(wild.y.mul(0.9)).add(sin(angle.mul(3).add(depth)).mul(0.05)))
    // The further away, the more they melt into the haze.
    const clear = smoothstep(4.2, 1.1, depth).toVar()
    const arch = mix(float(0.55), smoothstep(0.02, 0.4, step).mul(smoothstep(0.95, 0.5, step)), clear)
    const edge = smoothstep(0.2, 0.5, step).mul(smoothstep(0.8, 0.5, step)).mul(smoothstep(0.3, 0.62, noise(vec2(angle.mul(0.3), depth.mul(0.07)), 1).r)).mul(clear).mul(dive.mul(-0.55).add(1))
    // Tendons and pipes run along it.
    const tendon = cos(angle.mul(11).add(wild.x.mul(7)).add(sin(depth.mul(1.4)).mul(0.5))).mul(0.5).add(0.5)
    const relief = arch.mul(0.72).add(0.12).mul(tendon.mul(0.6).add(0.4))
    const shot = mix(colour('recess'), colour('wall'), clamp(relief.mul(floorward.mul(-0.6).add(1)).mul(byLight(1.25, 1.1)).add(byLight(0.08, 0)), 0, 1)).toVar()
    shot.assign(mix(shot, colour('haze'), edge.mul(tendon.mul(0.7).add(0.3)).mul(byLight(0.6, 0.6)).mul(smoothstep(0.5, 1.5, depth))))
    // The light of the red row grazes the near arches on its side.
    const graze = exp(length(q.sub(vec2(0.42, -0.02)).mul(vec2(1, 0.8))).mul(-3.4))
    shot.assign(mix(shot, colour('lampRed'), clamp(graze.mul(edge.mul(0.9).add(relief.mul(0.6)).add(0.12)).mul(byLight(0.7, 1)), 0, 0.85)))
    // Haze gathers towards the end, where most of the light is.
    shot.assign(mix(shot, colour('haze'), mist.mul(byLight(0.94, 0.8))))
    shot.assign(mix(shot, colour('sheen'), exp(r.mul(byLight(-11, -13))).mul(byLight(0.8, 0.42))))
    // Banks of haze drift through, slowly enough not to be watched.
    const bank = noise(far.div(vec2(1150, 620)).add(vec2(time.mul(0.017), time.mul(-0.006))), 1.5).b
    shot.assign(mix(shot, colour('haze'), smoothstep(0.44, 0.74, bank).mul(byLight(0.5, 0.42))))
    // The floor is wet: it draws the light out towards the eye.
    const pool = smoothstep(0.02, 0.3, q.y).mul(exp(abs(q.x.add(wild.x.mul(0.12))).mul(-6))).mul(smoothstep(0.62, 0.35, noise(vec2(far.x.div(1300), far.y.div(150)), 1).r))
    shot.assign(mix(shot, colour('haze'), pool.mul(byLight(0.6, 0.62))))

    for (const { across, up, colour: name, size: radius, tall, strength, depth: z } of LAMPS) {
      // The lens is anamorphic: points out of focus become upright ovals, and streaks run sideways.
      const at = vec2(...END).add(vec2(float((across * BORE) / z).div(aspect), (-up * BORE) / z)).mul(size)
      const to = seen(p, 0.85).sub(at).toVar()
      const reach = radius / z ** 0.85
      // The focus is on the open cell then, so the lamps melt further.
      const l = length(to.mul(vec2(tall, 1))).div(dive.mul(0.75).add(1).mul(reach * (tall > 2 ? 1.5 : 1))).toVar()
      const ragged = noise(to.div(reach * 9).add(z), 2).r.sub(0.5).mul(0.5).add(1)
      // Four layers: a hot core, the disc of the lens with a dissolving edge, a wide bloom and the streak.
      const hot = exp(l.mul(l).mul(-5))
      const disc = smoothstep(1.25, 0.35, l).mul(ragged)
      const bloom = exp(l.mul(-0.85)).mul(0.42)
      const streak = exp(abs(to.y).div(-3.2)).mul(exp(abs(to.x).div(-reach * 5.5))).mul(0.26)
      // Each swells and ebbs in its own slow time.
      const fade = sin(time.mul(0.85 + (z % 1) * 0.5).add(z * 4)).mul(0.2).add(0.9).mul(strength / z ** 0.22)
      shot.assign(mix(shot, colour(name), clamp(disc.mul(0.42).add(bloom).add(streak).mul(fade).mul(byLight(0.8, 1)), 0, 0.93)))
      shot.assign(mix(shot, mix(colour(name), colour('sheen'), 0.62), hot.mul(fade).mul(dive.mul(-0.6).add(0.72))))
    }
    return shot
  }

  /** Worn metal: it has no colour of its own, it shows the lamps. `n` is where it faces, up to 1 long. */
  const metal = (n: V2, wear: Num): V3 => {
    const facing = dot(n, LIGHT)
    const band = smoothstep(-0.25, 0.5, facing).mul(0.42).add(smoothstep(0.52, 0.68, facing).mul(smoothstep(1.02, 0.8, facing)).mul(0.75))
    // A second, narrow light from below keeps the dark side from being flat.
    const under = smoothstep(-0.55, -0.72, facing).mul(smoothstep(-1, -0.84, facing)).mul(0.26)
    const steel = mix(colour('metalDark'), colour('metalLight'), band.add(under).mul(wear.mul(0.5).add(0.62)))
    const gilt = mix(steel, colour('gold').mul(band.mul(1.1).add(0.35)), smoothstep(0.5, 0.62, wear).mul(0.8))
    return mix(gilt, colour('lampRed'), pow(max(dot(n, COUNTER), 0), 2.5).mul(byLight(0.3, 0.62)))
  }

  const paint = Fn(() => {
    const p = vec2(uv().x, uv().y.oneMinus()).mul(size).toVar()
    const { d, away, local, joint, nature, glow, nucleus, rim, cable } = createField(field, time, size.x)(p)
    const wax = smoothstep(0.1, 0.9, nature.x).toVar()
    const attention = nature.y
    const deep = d.negate().toVar()
    const inside = smoothstep(0.8, -0.8, d).toVar()
    const rough = noise(p.div(300), 0).toVar()
    /** 0 where two bodies grow together: no rim and no highlight there. */
    const apart = smoothstep(0.62, 0.12, joint).toVar()

    // A heartbeat that runs outwards through every body. Slow: about 45 a minute.
    const beat = pow(sin(time.mul(2.35).sub(deep.mul(0.022)).add(p.x.mul(0.004))).mul(0.5).add(0.5), 5).toVar()

    // The skin of a body: steep at the rim, flat where it is thickest.
    const t = clamp(deep.div(max(nature.z, 6)), 0, 1).toVar()
    const steep = t.oneMinus()
    const tilt = steep.mul(steep).mul(select(deep.greaterThan(0), float(1), float(0))).toVar()
    const facing = dot(away, LIGHT).toVar()
    /** 1 where text stands: there nothing may stir. */
    const calm = smoothstep(8, 46, deep).toVar()
    const open = calm.oneMinus().toVar()

    const bent = p.sub(away.mul(tilt).mul(92)).toVar()
    const behind = room(bent).toVar()
    const mote = floating(seen(bent, 0.6), 190, 3.2, 1.6, 0.55, 0.9, 1).mul(0.6).toVar()
    If(quality.greaterThan(0.5), () => {
      mote.addAssign(floating(seen(bent, 1.3), 330, 26, 9, 0.45, 0.5, 2).mul(0.16))
    })
    If(quality.greaterThan(1.5), () => {
      mote.addAssign(floating(seen(bent, 0.3), 110, 1.5, 0.8, 0.5, 1.15, 3).mul(0.8))
    })
    behind.assign(mix(behind, colour('sheen'), mote.mul(open).mul(byLight(0.5, 0.34))))

    // Cables, with their shade on the wall.
    const strand = cable.z
    const hose = fract(cable.y.div(cable.w.mul(1.25))).sub(0.5)
    const ridge = sin(hose.mul(6.283)).mul(select(cable.w.greaterThan(4), float(0.4), float(0.1)))
    const collar = smoothstep(30, 22, cable.y)
    behind.assign(mix(behind, colour('shadow'), smoothstep(3.4, 0.8, cable.x).mul(byLight(0.34, 0.6))))
    const rubber = metal(vec2(ridge, strand.mul(0.95)), rough.r.mul(collar.mul(0.35).add(0.62)))
    const sheath = mix(rubber.mul(byLight(0.72, 0.62)), rubber, collar).toVar()
    // Light runs along each cable into its body, shining through between the ridges.
    const parcel = fract(cable.y.div(610).add(time.mul(0.24)).add(cable.w.mul(0.37))).sub(0.5).mul(2)
    const glowing = exp(parcel.mul(parcel).mul(-42)).toVar()
    sheath.assign(mix(sheath, mix(colour('core'), colour('sheen'), glowing.mul(0.45)), glowing.mul(strand.mul(strand).mul(-0.5).add(1)).mul(ridge.mul(-0.5).add(0.95)).clamp(0, 1)))
    behind.assign(mix(behind, colour('core'), glowing.mul(smoothstep(5.5, 0.5, cable.x)).mul(byLight(0.5, 0.62))))
    behind.assign(mix(behind, sheath, smoothstep(collar.mul(0.35).add(1.02), collar.mul(0.35).add(0.86), cable.x)))

    const cast = d.sub(dot(away, vec2(9, 22)))
    const ground = mix(behind, colour('shadow'), smoothstep(54, -30, cast).mul(byLight(0.42, 0.8))).toVar()

    // Threads of wet resin between a pod and the cell it lets go. They tear in the middle and draw back.
    const line = field.tether
    If(line.w.lessThan(0.99), () => {
      const half = max(line.z.sub(line.y).mul(0.5), 1)
      const up = p.y.sub(line.y).div(half).sub(1).toVar()
      const x = p.x.sub(line.x)
      const lane = x.div(15).add(sin(p.y.mul(0.05).add(floor(x.div(15)).mul(2))).mul(0.12))
      const own = hash(floor(lane).add(500))
      // They hold while the cell swells, then tear one after another.
      const pull = max(line.w.sub(0.5), 0).mul(3).sub(own.mul(0.75)).toVar()
      const torn = select(pull.greaterThan(0), smoothstep(pull, pull.add(0.12), abs(up)), float(1))
      const thin = up.mul(up).mul(0.26).add(0.09).mul(line.w.mul(-0.5).add(1))
      const wet = smoothstep(thin.add(0.06), thin, abs(fract(lane).sub(0.5))).mul(smoothstep(1.7, 1.3, abs(up))).mul(smoothstep(74, 60, abs(x))).mul(torn)
      ground.assign(mix(ground, mix(mix(colour('vessel'), colour('lampWarm'), 0.35), colour('sheen'), smoothstep(0.09, 0, abs(fract(lane).sub(0.47))).mul(0.8)), wet.mul(0.9)))
    })

    // Resin of a cell: at its edge the room shows through, bent; towards the middle it is dense and even.
    const stir = noise(p.div(620).add(vec2(time.mul(0.006), time.mul(-0.004))), 1).r.sub(0.5)
    const flesh = mix(mix(behind, colour('cellThin'), 0.5), colour('cell').mul(stir.mul(0.14).add(1)), smoothstep(3, 46, deep)).toVar()
    // Which side of the body this is: -1 towards the light, 1 away from it.
    const lee = dot(local, LIGHT).negate().toVar()
    // Light enters at the upper left, crosses the body and gathers on the far side, as in a filled glass.
    const cross = smoothstep(-0.5, 1.25, lee)
    flesh.assign(mix(flesh, colour('shadow'), smoothstep(0.35, -1.1, lee).mul(byLight(0.1, 0.4))))
    flesh.assign(mix(flesh, colour('lampRed'), cross.mul(calm.mul(byLight(-0.62, -0.72)).add(1)).mul(byLight(0.42, 0.5))))
    // Small organs hang in it at different depths; they are out of focus and stay off the text.
    const organ = floating(p.add(away.mul(tilt).mul(26)), 74, 10, 5, 0.6, 0.12, 7).mul(open)
    flesh.assign(mix(flesh, mix(colour('vessel'), colour('lampWarm'), rough.b), organ.mul(byLight(0.32, 0.4))))
    // Vessels branch from the rim inwards, get finer on their way and carry the heartbeat.
    const curl = noise(p.div(410), 1).rb.sub(0.5).mul(0.16)
    const wide = noise(p.div(760).add(curl), 0).g
    const fine = noise(p.div(330).add(curl.mul(1.7)).add(0.4), 0).g
    const flush = beat.mul(0.6).add(0.4)
    const vessels = smoothstep(open.mul(0.13).add(0.015), 0.005, wide).mul(0.8).add(smoothstep(open.mul(0.09).add(0.01), 0, fine).mul(0.4)).mul(open.mul(0.97).add(0.03)).toVar()
    // Their shade lies below them, so they float inside.
    flesh.assign(mix(flesh, colour('vessel'), clamp(vessels.mul(flush), 0, 0.8)))
    // The wall on the far side, seen through the body, and the light it catches.
    const through = smoothstep(2, 12, deep).mul(smoothstep(40, 10, deep)).mul(pow(max(dot(away, COUNTER), 0), 1.6)).toVar()
    const lens = smoothstep(9, 0, abs(deep.sub(rough.b.mul(16)).sub(15))).mul(smoothstep(0.1, 0.9, facing.negate()))
    flesh.assign(mix(flesh, colour('shadow'), smoothstep(26, 2, deep).mul(byLight(0.3, 0.62))))
    flesh.assign(mix(flesh, colour('lampRed'), through.mul(byLight(0.4, 0.6))))
    flesh.assign(mix(flesh, mix(colour('lampWarm'), colour('sheen'), byLight(0.5, 0.15)), lens.mul(byLight(0.62, 0.5)).mul(apart)))
    flesh.assign(mix(flesh, colour('lampWarm'), attention.mul(calm.mul(-0.72).add(1)).mul(0.24)))

    // A chosen cell opens a port: a lit eye of fluid in a ring of gold.
    flesh.assign(mix(flesh, colour('core'), glow.mul(beat.mul(0.12).add(byLight(0.42, 0.5)))))
    const port = nucleus.toVar()
    flesh.assign(mix(flesh, colour('shadow'), smoothstep(13, 5, port).mul(glow).mul(0.6)))
    const pupil = clamp(port.negate().div(12), 0, 1)
    flesh.assign(mix(flesh, mix(colour('core'), colour('sheen'), smoothstep(0.35, 1, pupil).mul(0.75)), smoothstep(1, -1, port)))
    const band = smoothstep(4.2, 3.2, abs(port.sub(3.6)))
    const hub = metal(vec2(sin(port.mul(0.9)), cos(p.x.add(p.y).mul(0.1))).mul(0.8), float(0.75))
    flesh.assign(mix(flesh, hub, band))

    // The pod: thick resin over folded tissue, with a core that is lit from within.
    const wrap = facing.mul(tilt).mul(0.55).add(0.5).sub(lee.mul(0.16))
    const pod = mix(colour('shellDeep'), colour('shell'), smoothstep(0.05, 0.8, wrap.add(rough.r.sub(0.5).mul(0.25)))).toVar()
    // Folds run from end to end and close towards the tips, as on a seed.
    const fold = abs(fract(local.y.mul(1.7).div(max(cos(clamp(local.x, -1, 1).mul(1.35)), 0.2)).add(rough.b.mul(0.42)).add(sin(p.x.mul(0.021)).mul(0.12))).sub(0.5)).mul(2)
    const seam = smoothstep(0.24, 0.02, fold).mul(open.mul(0.86).add(0.1))
    const light = attention.mul(beat.mul(0.3).add(0.62)).add(beat.mul(0.12)).add(0.2).toVar()
    const heart = exp(dot(local, local).mul(-1.5)).mul(0.5)
    const ember = heart.add(smoothstep(0.62, 0.38, rough.b).mul(0.22)).add(through.mul(0.8)).add(lens.mul(0.55))
    pod.assign(mix(pod, colour('shellDeep'), seam.mul(0.7)))
    pod.assign(mix(pod, colour('core'), clamp(ember.mul(light).add(seam.mul(light).mul(0.7)), 0, 0.8).mul(calm.mul(byLight(-0.2, -0.45)).add(1))))
    pod.assign(mix(pod, colour('shellDeep'), smoothstep(20, 1, deep).mul(0.6)))

    const body = mix(flesh, pod, wax).toVar()

    // Wet skin: a window lies on the shoulder as a long broken band, with a hard glint and the red lamp opposite.
    const pores = vec2(rough.r.sub(0.5), rough.b.sub(0.5)).mul(open.mul(0.55))
    const normal = vec3(away.mul(tilt).add(pores.mul(tilt.add(0.12))), sqrt(max(tilt.mul(tilt).oneMinus(), 0.02)))
    const wet = pow(max(dot(normal, normalize(vec3(LIGHT.mul(0.86), 0.62))), 0), 70)
    const glint = pow(max(dot(normal, normalize(vec3(COUNTER.mul(0.95), 0.5))), 0), 34)
    const ripple = rough.r.sub(0.5).mul(22)
    const pane = smoothstep(11, 14, deep.add(ripple)).mul(smoothstep(27, 21, deep.add(ripple))).mul(smoothstep(0.35, 0.95, facing)).mul(smoothstep(0.36, 0.56, noise(p.div(vec2(520, 260)), 1).b))
    body.assign(mix(body, colour('lampRed'), glint.mul(byLight(0.3, 0.6)).mul(apart)))
    body.assign(mix(body, colour('sheen'), max(wet.mul(byLight(0.95, 0.75)), pane.mul(byLight(0.75, 0.3))).mul(apart)))

    const shot = mix(ground, body, inside).toVar()

    // The setting: pieces of bone and worn metal of very different length on one sinew, some overgrown, some missing.
    const quarter = abs(rim.z)
    const wayDown = sign(rim.z)
    const pieces = max(round(rim.y.div(82)), 2)
    const uneven = hash(quarter.mul(7).add(3)).sub(0.5).mul(0.24)
    const share = clamp(rim.x.div(max(rim.y, 1)), 0, 0.9999)
    const run = share.add(sin(share.mul(6.283)).mul(uneven)).mul(pieces).toVar()
    const id = floor(run).add(quarter.mul(16)).toVar()
    const long = rim.y.div(pieces)
    const inPiece = fract(run).sub(0.5).toVar()
    /** Pixels to the nearest end of this piece. */
    const end = float(0.5).sub(abs(inPiece)).mul(long).toVar()
    const kind = hash(id).toVar()
    const bony = smoothstep(0.62, 0.6, kind)
    const missing = smoothstep(0.78, 0.8, kind)
    const pits = noise(p.div(118), 0).toVar()
    const grown = mix(mix(float(6.2), hash(id.add(911)).mul(5).add(7.5), bony), float(2), missing)
    const swell = smoothstep(0, 30, end.add(pits.r.sub(0.5).mul(16)))
    const thick = rim.w.mul(mix(float(2.2), grown, swell).add(rough.b.sub(0.5).mul(5)).max(1.8)).mul(apart.mul(0.9).add(0.1)).toVar()
    const across = d.sub(1.5).sub(rough.r.sub(0.5).mul(5)).div(max(thick, 0.5)).clamp(-3, 3).toVar()
    const tangent = vec2(away.y, away.x.negate()).mul(wayDown).toVar()
    const slope = swell.oneMinus().mul(sign(inPiece)).mul(0.75)
    const bump = vec2(pits.r.sub(0.5), pits.b.sub(0.5))
    // Never longer than 1, or the powers below would overflow.
    const lie = away.mul(clamp(across, -1.1, 1.1).mul(0.98)).add(tangent.mul(slope)).add(bump.mul(0.95)).toVar()
    const relief = lie.div(max(length(lie), 1)).toVar()
    const upright = sqrt(max(dot(relief, relief).oneMinus(), 0.04))
    const solid = vec3(relief, upright)

    // Bone keeps the light: soft across, dark in its pores and cracks, stained towards the flesh.
    const day = clamp(dot(solid, normalize(vec3(LIGHT, 0.75))), 0, 1).toVar()
    const crack = smoothstep(0.1, 0.02, noise(p.div(250).add(0.2), 0).g)
    const stain = clamp(crack.mul(0.55).add(smoothstep(0.52, 0.3, pits.b).mul(0.5)).add(smoothstep(-0.1, -1, across).mul(0.45)), 0, 1)
    const bone = mix(colour('boneDeep'), colour('bone'), clamp(day.mul(1.12).add(0.06).sub(stain.mul(0.5)), 0, 1)).toVar()
    bone.assign(mix(bone, colour('lampRed'), pow(max(dot(relief, COUNTER), 0), 1.6).mul(byLight(0.2, 0.6))))
    const steel = metal(relief, rough.r.add(hash(id.add(77)).mul(0.22)))
    const sinew = mix(colour('shadow'), colour('vessel'), day.mul(0.8).add(0.1))
    const setting = mix(mix(steel, bone, bony), sinew, missing.mul(swell)).toVar()

    // Only here and there a made part: a collar with two ridges and a screw between them.
    const knot = round(run)
    const inner = select(knot.greaterThan(0.5).and(knot.lessThan(pieces.sub(0.5))), float(1), float(0))
    const made = smoothstep(0.36, 0.34, hash(knot.add(quarter.mul(16)).add(5003))).mul(inner).mul(smoothstep(0.7, 0.95, rim.w)).mul(smoothstep(0.7, 1, apart)).toVar()
    const collarAt = run.sub(knot).mul(long).toVar()
    const collarAcross = d.sub(1.5).div(9.5).clamp(-3, 3).toVar()
    const onCollar = smoothstep(11, 9.6, abs(collarAt)).mul(smoothstep(1.02, 0.9, abs(collarAcross))).mul(made)
    const ridges = cos(collarAt.mul(0.62)).negate()
    const collarFace = away.mul(collarAcross.mul(0.95)).add(tangent.mul(sin(collarAt.mul(0.62)).mul(0.55)))
    const brass = metal(collarFace, rough.r.mul(0.5).add(0.42)).mul(ridges.mul(0.2).add(0.86)).toVar()
    const head = length(vec2(collarAt, d.sub(1.5)))
    brass.assign(mix(brass, colour('shadow'), smoothstep(4.4, 3.2, head).mul(0.8)))
    brass.assign(mix(brass, colour('gold').mul(facing.mul(0.2).add(1)), smoothstep(2.7, 1.9, head)))

    // Flesh creeps over the setting from inside and has swallowed parts of it.
    const creep = noise(p.div(390).add(0.13), 0).b
    const cover = smoothstep(0, 0.2, creep.mul(3.1).sub(1.62).sub(across.mul(0.5))).mul(onCollar.oneMinus()).toVar()
    const lip = mix(colour('cellThin'), colour('vessel'), vessels.mul(0.5).add(byLight(0, 0.22))).mul(day.mul(0.75).add(0.5)).toVar()
    const gloss = pow(max(dot(solid, normalize(vec3(LIGHT, 0.55))), 0), 26)
    lip.assign(mix(lip, colour('sheen'), gloss.mul(byLight(0.75, 0.62))))
    setting.assign(mix(setting, colour('sheen'), gloss.mul(bony).mul(byLight(0.5, 0.3))))
    setting.assign(mix(setting, lip, cover))

    const there = smoothstep(0.1, 0.3, rim.w)
    // It presses into the body and throws a small shade on both sides.
    shot.assign(mix(shot, colour('shadow'), smoothstep(2.3, 0.9, abs(across)).mul(byLight(0.42, 0.7)).mul(there).mul(apart.mul(0.7).add(0.3))))
    shot.assign(mix(shot, setting, smoothstep(1.05, 0.86, abs(across)).mul(there)))
    shot.assign(mix(shot, colour('shadow'), smoothstep(14, 10, abs(collarAt)).mul(smoothstep(1.4, 1, abs(collarAcross))).mul(made).mul(0.55)))
    shot.assign(mix(shot, brass, onCollar))

    // In front of everything and far out of focus: something dark that hangs into the frame.
    If(quality.greaterThan(0.5), () => {
      const front = floating(seen(p, -1.6), 560, 80, 46, 0.4, 1.9, 5).mul(open)
      shot.assign(mix(shot, colour('haze'), front.mul(byLight(0.3, 0.22))))
    })

    shot.assign(mix(shot, colour('ring'), smoothstep(2.2, 1.2, abs(d.sub(16))).mul(nature.w)))

    // Vignette and film grain, which rests where nothing may move.
    const c = p.div(size).sub(0.5)
    const fall = smoothstep(0.18, 0.85, dot(c, c).mul(2)).mul(dive.mul(0.2).add(byLight(0.5, 0.7))).mul(open)
    shot.assign(mix(shot, colour('recess'), fall))
    const roll = floor(time.mul(12)).mul(vec2(0.371, 0.713))
    const grain = noise(p.div(TISSUE_SIZE).add(roll.mul(open.greaterThan(0.5).select(float(1), float(0)))), 0).a.sub(0.5)
    return vec4(shot.add(grain.mul(open.mul(0.03).add(0.014))), 1)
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
