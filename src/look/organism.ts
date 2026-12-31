import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, RepeatWrapping, Vector2, Vector3 } from 'three/webgpu'
import type { Node } from 'three/webgpu'
import { abs, atan, clamp, cos, dot, exp, float, floor, Fn, fract, hash, If, length, log, max, min, mix, normalize, pow, round, select, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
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

/** Lamps in the room: place as a share of the frame, radius in pixels, strength, and which of the three colours. */
const LAMPS: readonly [x: number, y: number, radius: number, strength: number, colour: 'lampWarm' | 'lampRed' | 'lampCold'][] = [
  [0.93, 0.66, 78, 0.9, 'lampRed'],
  [0.8, 0.86, 52, 0.75, 'lampWarm'],
  [0.985, 0.42, 40, 0.55, 'lampWarm'],
  [0.04, 0.9, 64, 0.55, 'lampCold'],
  [0.6, 0.95, 34, 0.6, 'lampRed'],
  [0.52, 0.47, 22, 0.45, 'lampCold'],
]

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

  /** Where the camera sees `p` at a depth: 0 is the plane of the content, 1 the far wall, below 0 is in front. */
  const seen = (p: V2, depth: number): V2 =>
    p.sub(focus).div(dive.mul(depth * 0.16).add(1)).add(focus).add(camera.mul(depth))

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

  /** The room: a ribbed passage that runs away from the eye, far out of focus. */
  const room = (p: V2): V3 => {
    const far = seen(p, 1)
    const q = far.div(size).sub(vec2(0.6, 0.44)).mul(vec2(size.x.div(size.y).clamp(0.7, 1.7), 1))
    const wild = noise(far.div(1700).add(vec2(0, time.mul(0.0012))), 2).rb.sub(0.5)
    const depth = log(max(length(q.mul(vec2(1, 1.25))), 0.03)).add(wild.x.mul(0.5))
    const angle = atan(q.y, q.x)
    // Ribs across and sinews along the passage, both a little different everywhere.
    const rib = cos(depth.mul(8.2).add(wild.y.mul(3)).sub(time.mul(0.05))).mul(0.5).add(0.5)
    const sinew = cos(angle.mul(13).add(depth.mul(2.2)).add(wild.x.mul(5))).mul(0.5).add(0.5)
    const relief = smoothstep(0.15, 0.95, rib).mul(sinew.mul(0.55).add(0.45))
    const mouth = smoothstep(-2.4, 0.1, depth)
    const wall = mix(colour('recess'), colour('wall'), relief.mul(mouth.mul(0.7).add(0.3)).mul(byLight(0.8, 0.95)).add(byLight(0.25, 0)))
    // Light of the lamps grazes the ribs.
    const s = far.div(size)
    const glance = pow(rib, 3).mul(sinew)
    const red = exp(length(s.sub(vec2(0.97, 0.68)).mul(vec2(1.6, 1.3))).mul(-3.1))
    const shot = mix(wall, colour('lampRed'), clamp(red.mul(glance.mul(0.85).add(byLight(0.12, 0.2))), 0, 0.8)).toVar()
    const cold = exp(length(s.sub(vec2(0.02, 0.05)).mul(vec2(1.5, 1.1))).mul(byLight(-1.6, -2.6)))
    shot.assign(mix(shot, colour('haze'), clamp(cold.mul(byLight(0.95, 0.75)), 0, 0.9)))

    for (const [x, y, radius, strength, name] of LAMPS) {
      // The lens is anamorphic: points out of focus become upright ovals, and streaks run sideways.
      const to = seen(p, 0.8).sub(size.mul(vec2(x, y))).toVar()
      const l = length(to.mul(vec2(1.32, 1)))
      const r = float(radius).mul(dive.mul(0.25).add(1))
      const disc = smoothstep(r.add(3), r.sub(5), l).mul(smoothstep(r.mul(0.35), r, l).mul(0.45).add(0.55))
      const halo = exp(l.div(radius * -2.1)).mul(0.5)
      const streak = exp(abs(to.y).div(-2.6)).mul(exp(abs(to.x).div(-radius * 5))).mul(0.34)
      shot.assign(mix(shot, colour(name), clamp(disc.mul(0.5).add(halo).add(streak).mul(strength).mul(byLight(0.62, 0.9)), 0, 0.92)))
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
    const { d, away, nature, glow, nucleus, rim, cable } = createField(field, time, size.x)(p)
    const wax = smoothstep(0.1, 0.9, nature.x).toVar()
    const attention = nature.y
    const deep = d.negate().toVar()
    const inside = smoothstep(0.8, -0.8, d).toVar()
    const rough = noise(p.div(300), 0).toVar()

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
    const sheath = mix(rubber.mul(byLight(0.72, 0.62)), rubber, collar)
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
      const torn = smoothstep(line.w.mul(1.5).sub(own.mul(0.5)), line.w.mul(1.5).sub(own.mul(0.5)).add(0.12), abs(up))
      const thin = up.mul(up).mul(0.17).add(0.05).mul(line.w.mul(-0.5).add(1))
      const wet = smoothstep(thin.add(0.06), thin, abs(fract(lane).sub(0.5))).mul(smoothstep(1.7, 1.3, abs(up))).mul(smoothstep(74, 60, abs(x))).mul(torn)
      ground.assign(mix(ground, mix(colour('shell'), colour('sheen'), smoothstep(0.1, 0, abs(fract(lane).sub(0.46))).mul(0.6)), wet.mul(0.9)))
    })

    // Flesh of a cell: thin and lit through at its rim, dense and even inside.
    const stir = noise(p.div(620).add(vec2(time.mul(0.006), time.mul(-0.004))), 1).r.sub(0.5)
    const flesh = mix(mix(behind, colour('cellThin'), 0.72), colour('cell').mul(stir.mul(0.12).add(1)), smoothstep(2, 40, deep)).toVar()
    // Vessels branch from the rim inwards and carry the heartbeat.
    const curl = noise(p.div(410), 1).rb.sub(0.5).mul(0.16)
    const wide = noise(p.div(760).add(curl), 0).g
    const fine = noise(p.div(330).add(curl.mul(1.7)).add(0.4), 0).g
    const flush = beat.mul(0.5).add(0.62)
    const vessels = smoothstep(0.16, 0.02, wide).mul(0.8).add(smoothstep(0.12, 0.02, fine).mul(0.42)).mul(open.mul(0.96).add(0.04))
    flesh.assign(mix(flesh, colour('vessel'), clamp(vessels.mul(flush), 0, 0.85)))
    // The lamps on the far side shine into it.
    const through = smoothstep(2, 12, deep).mul(smoothstep(40, 10, deep)).mul(pow(max(dot(away, COUNTER), 0), 1.6))
    flesh.assign(mix(flesh, colour('lampRed'), through.mul(byLight(0.35, 0.62))))
    flesh.assign(mix(flesh, colour('shadow'), smoothstep(16, 2, deep).mul(max(facing.mul(0.5).add(0.5), 0)).mul(byLight(0.35, 0.55))))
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

    // The pod: plates of resin over a lit core.
    const wrap = facing.mul(tilt).mul(0.5).add(0.5)
    const pod = mix(colour('shellDeep'), colour('shell'), smoothstep(0.02, 0.62, wrap.add(rough.r.sub(0.5).mul(0.3)))).toVar()
    const plate = abs(fract(p.x.add(away.x.mul(tilt).mul(20)).add(sin(p.y.mul(0.06)).mul(7)).div(37)).sub(0.5)).mul(37)
    const seam = smoothstep(2.4, 0.6, plate).mul(open.mul(0.92).add(0.08))
    const light = attention.mul(beat.mul(0.35).add(0.5)).add(beat.mul(0.12)).add(0.14).toVar()
    const ember = smoothstep(0, 1, t).mul(0.35).add(smoothstep(0.62, 0.38, rough.b).mul(0.4)).add(through.mul(0.7))
    pod.assign(mix(pod, colour('shellDeep'), seam.mul(0.75)))
    pod.assign(mix(pod, colour('core'), clamp(ember.mul(light).add(seam.mul(light).mul(0.9)), 0, 0.8).mul(calm.mul(byLight(-0.2, -0.45)).add(1))))

    const body = mix(flesh, pod, wax).toVar()

    // Wet skin: a broken, sharp highlight, and a faint second one from the lamp.
    const pores = vec2(rough.r.sub(0.5), rough.b.sub(0.5)).mul(open.mul(0.55))
    const normal = vec3(away.mul(tilt).add(pores.mul(tilt.add(0.12))), sqrt(max(tilt.mul(tilt).oneMinus(), 0.02)))
    const wet = pow(max(dot(normal, normalize(vec3(LIGHT.mul(0.86), 0.62))), 0), 58)
    const glint = pow(max(dot(normal, normalize(vec3(COUNTER.mul(0.95), 0.5))), 0), 34)
    body.assign(mix(body, colour('lampRed'), glint.mul(byLight(0.25, 0.6))))
    body.assign(mix(body, colour('sheen'), wet.mul(byLight(0.95, 0.8))))

    const shot = mix(ground, body, inside).toVar()

    // The rim: metal that has grown round the body like a spine, link by link.
    const links = max(round(rim.y.div(21)), 2)
    const phase = rim.x.div(rim.y).mul(links).toVar()
    const link = fract(phase).sub(0.5).toVar()
    const knuckle = cos(link.mul(6.283))
    const old = noise(vec2(rim.x.div(520), rim.y.div(900)), 1).r.sub(0.5)
    const thick = rim.w.mul(old.mul(5).add(knuckle.mul(1.5)).add(8)).toVar()
    const across = d.sub(2.5).div(max(thick, 0.5)).toVar()
    const along = vec2(away.y, away.x.negate()).mul(rim.z).mul(sin(link.mul(6.283)).mul(-0.5))
    const spine = metal(away.mul(across.mul(1.02)).add(along), rough.r.add(old.mul(0.5))).toVar()
    spine.mulAssign(smoothstep(0.5, 0.4, abs(link)).mul(0.6).add(0.4))
    // A rivet on every link of a full rim.
    const head = length(vec2(link.mul(rim.y).div(links), d.sub(2.5))).toVar()
    const rivet = smoothstep(3.1, 2.3, head).mul(smoothstep(0.75, 0.95, rim.w))
    spine.assign(mix(spine, colour('shadow'), smoothstep(4.6, 3, head).mul(smoothstep(0.75, 0.95, rim.w)).mul(0.6)))
    spine.assign(mix(spine, colour('gold').mul(facing.mul(0.25).add(0.95)), rivet))
    shot.assign(mix(shot, colour('shadow'), smoothstep(1.9, 0.9, abs(across)).mul(0.5).mul(min(rim.w.mul(2), 1))))
    shot.assign(mix(shot, spine, smoothstep(1.04, 0.9, abs(across)).mul(smoothstep(0.1, 0.3, rim.w))))

    // In front of everything and far out of focus: something dark that hangs into the frame.
    If(quality.greaterThan(0.5), () => {
      const front = floating(seen(p, -1.6), 560, 80, 46, 0.4, 1.9, 5).mul(open)
      shot.assign(mix(shot, colour('haze'), front.mul(byLight(0.3, 0.22))))
    })

    const reach = rim.w.mul(9).add(9)
    shot.assign(mix(shot, colour('ring'), smoothstep(2.2, 1.2, abs(d.sub(reach))).mul(nature.w)))

    // Vignette and film grain, which rests where nothing may move.
    const c = p.div(size).sub(0.5)
    const fall = smoothstep(0.22, 0.9, dot(c, c).mul(2)).mul(dive.mul(0.2).add(byLight(0.35, 0.75))).mul(open)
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
