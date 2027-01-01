/** The water itself: found by a ray, bent on the way in and out, and seen against the real place behind it. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BoxGeometry, MeshBasicNodeMaterial, type Mesh, type Vector4 } from 'three/webgpu'
import { mirrored } from '../parts/surface.ts'
import { directionTo, type Light } from '../room/light.ts'
import { TABLE } from '../room/places.ts'
import { now } from '../story/story.ts'
import { T, type N } from '../tsl.ts'
import { DEPTH, HALF, HEIGHT, inBeam, xOf } from './day.ts'
import { tides } from './director.ts'
import { sharpness } from './quality.ts'
import { weather } from './weather.ts'
import { cast, distance, DROPS, drops, rings, rippled, storm, sunward } from './water.ts'

const { Fn, If, Loop, Break, Discard, vec2, vec3, vec4, float, mix, step, smoothstep, sin, dot, length, max, min, normalize, refract, reflect, exp, positionWorld, cameraPosition, cameraViewMatrix, cameraNear, cameraFar, viewZToPerspectiveDepth } = T

/** Water has 1.33. A little less keeps more of the room recognisable in a stream this thin. */
const DENSITY = 1.24

const BOX = { x: 0, y: 0.67, z: -1.76, w: 1.60, h: 0.42, d: 0.62 }

/** Which way the skin faces, and in w about how far it is from the point. */
const skin = (p: N): N => {
  const e = 0.0014
  const corners = [vec3(1, -1, -1), vec3(-1, -1, 1), vec3(-1, 1, -1), vec3(1, 1, 1)]
  const sum = corners.map((k) => vec4(k, 0.25).mul(distance(p.add(k.mul(e))))).reduce((a, b) => a.add(b)).toVar()
  return vec4(normalize(sum.xyz), sum.w)
}

/** Fine waves that run along with the stream, too small for its shape: only the slope of the skin knows them. */
const fine = (p: N): N => {
  const t = now.life
  const around = p.y.sub(HEIGHT).mul(90).add(p.z.sub(DEPTH).mul(70)).toVar()
  const bend = sin(p.x.mul(23).sub(t.mul(0.8)).add(around)).toVar()
  const a = sin(p.x.mul(118).sub(t.mul(2.6)).add(bend.mul(2.2)).add(around.mul(0.9)))
  const b = sin(p.x.mul(211).sub(t.mul(4.1)).sub(around.mul(1.7)).add(bend.mul(1.6)))
  // They come in groups, with calm water between them.
  const some = sin(p.x.mul(17).sub(t.mul(0.55)).add(bend)).mul(0.5).add(0.5).pow(1.5)
  return vec3(a.mul(0.15).add(b.mul(0.09)), b.mul(0.09), a.sub(b).mul(0.07)).mul(some)
}

/** The room as it lies behind a point in the water, with the light the water throws on the table. */
const behind = (light: Light, p: N, d: N): N => {
  const down = min(d.y, -0.0001)
  const far = min(float(-3.9).sub(p.z).div(min(d.z, -0.02)), p.y.negate().div(down)).clamp(0, 6)
  const k = float(TABLE.y).sub(p.y).div(down)
  const on = p.add(d.mul(k)).toVar()
  const table = step(d.y, -0.001).mul(step(TABLE.left, on.x)).mul(step(on.x, TABLE.right)).mul(step(TABLE.far, on.z)).mul(step(on.z, TABLE.near)).toVar()
  const at = directionTo(mix(p.add(d.mul(far)), on, table)).toVar()
  const c = light.seen(at, float(2)).toVar()
  If(table.greaterThan(0.5), () => {
    const l = cast(on).toVar()
    c.assign(c.mul(l.x.oneMinus()).add(light.albedo(at).mul(l.yzw)))
  })
  return c
}

const waterOf = (light: Light, steps: number): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: true })
  m.colorNode = Fn(() => {
    const eye = cameraPosition
    const v = normalize(positionWorld.sub(eye)).toVar()
    const t = length(positionWorld.sub(eye)).toVar()
    const inv = vec3(1).div(v)
    const b = vec3(BOX.x, BOX.y, BOX.z).sub(eye).mul(inv).add(vec3(BOX.w, BOX.h, BOX.d).mul(0.5).mul(inv.abs()))
    const end = min(b.x, min(b.y, b.z)).toVar()
    const best = float(1).toVar()
    const at = t.toVar()
    Loop(steps, () => {
      const d = distance(eye.add(v.mul(t))).toVar()
      const r = d.div(t)
      If(r.lessThan(best), () => {
        best.assign(r)
        at.assign(t)
      })
      // Well within a pixel: else, up close, the soft edge below would draw the stops of the ray as lines.
      If(d.lessThan(t.mul(0.25).div(sharpness).min(0.0004)).or(t.greaterThan(end)), () => {
        Break()
      })
      t.addAssign(d.mul(0.8))
    })
    // How much of the pixel is water: soft edges without more samples.
    const cover = smoothstep(float(1.3).div(sharpness), 0, best).toVar()
    // A narrow seam around it still counts as water for the focus, else its edge would fray.
    If(best.greaterThan(float(3.5).div(sharpness)), () => Discard())
    const p = eye.add(v.mul(at)).toVar()
    const met = skin(p).toVar()
    const n = met.xyz.toVar()
    // The last small way onto the skin itself, else the stops of the ray show as lines along the rim.
    p.subAssign(n.mul(met.w.clamp(-0.0006, 0.0006)))
    const s = storm(p.x).toVar()
    // Not on threads and droplets, which the skin holds round.
    const broad = smoothstep(0.004, 0.018, distance(p.sub(n.mul(0.02))).negate()).toVar()
    n.assign(normalize(n.add(fine(p).mul(broad))))
    If(s.greaterThan(0.02).and(n.y.greaterThan(0.1)), () => {
      const tilt = rippled(p).toVar()
      n.assign(normalize(n.sub(vec3(tilt.x, 0, tilt.y))))
    })
    const inside = normalize(refract(v, n, 1 / DENSITY)).toVar()
    const way = float(0.003).toVar()
    const before = vec2(0).toVar()
    Loop(12, () => {
      const d = distance(p.add(inside.mul(way))).negate().toVar()
      If(d.lessThan(0.0004), () => {
        // Out again between the last two stops: where the line between them meets the skin.
        If(before.y.greaterThan(0), () => {
          way.assign(mix(before.x, way, before.y.div(before.y.sub(d).max(0.0001)).min(1.3)))
        })
        Break()
      })
      before.assign(vec2(way, d))
      way.addAssign(max(d, 0.0016))
    })
    const p2 = p.add(inside.mul(way)).toVar()
    const left = skin(p2).toVar()
    const n2 = left.xyz.toVar()
    n2.assign(normalize(n2.add(fine(p2).mul(broad).mul(0.6))))
    // The ray stops a little before or behind the skin: the rest of the way, along its slope.
    p2.subAssign(inside.mul(left.w.div(max(dot(inside, n2), 0.3)).clamp(-0.006, 0.006)))
    const bent = refract(inside, n2.negate(), DENSITY).toVar()
    // At a flat angle the light stays in and is thrown back.
    const thrown = mix(reflect(inside, n2.negate()), bent, step(0.1, length(bent)))
    // Less bent than in truth, so the room stays to be seen through it and it does not turn to glass. Out of focus,
    // while the eyes are at the lamp, bright rims would melt into metal: there it steps back further.
    const aside = tides.arc.node as N
    const out = normalize(mix(thrown, v, mix(float(0.42), float(0.68), aside))).toVar()
    const c = behind(light, p2, out).toVar()
    // Clear, a little green-blue where it is deep; heavy and dark under the rain.
    const thickness = way.min(0.12)
    c.mulAssign(exp(mix(vec3(4.6, 1.7, 1.3), vec3(11, 7.6, 6.2), s).mul(thickness).negate()))
    c.mulAssign(mix(vec3(1), vec3(0.62, 0.69, 0.78), s.mul(0.85)))
    const sunny = inBeam(p2, 0.05).toVar()
    const calm = s.mul(0.9).oneMinus()
    // The sun through the water. At noon it stands behind it.
    c.addAssign(vec3(1, 0.93, 0.80).mul(sunward(out).pow(90).mul(4)).mul(sunny).mul(calm))
    const noon = p2.sub(vec3(xOf(12), HEIGHT, DEPTH)).length().div(0.034).pow(2).negate().exp()
    c.addAssign(vec3(1, 0.86, 0.60).mul(noon).mul(1.5).mul(smoothstep(0.7, 1, tides.day.node)))
    const face = max(dot(n, v.negate()), 0)
    const mirror = float(0.02).add(face.oneMinus().pow(4).mul(mix(float(0.8), float(0.4), aside))).toVar()
    const back = reflect(v, n).toVar()
    c.assign(mix(c, light.seen(mirrored(back), float(3)), mirror))
    c.addAssign(vec3(1, 0.95, 0.86).mul(sunward(back).pow(160)).mul(9).mul(inBeam(p, 0.05)).mul(calm))
    // Towards its edge a thin skin of water, not a rim of glass.
    return vec4(c, cover.mul(smoothstep(0, 0.6, face).oneMinus().mul(mix(float(0.18), float(0.50), aside)).oneMinus()))
  })()
  // For the depth of field it is enough to know that the water hangs where the stream does.
  const u = positionWorld.sub(cameraPosition)
  const where = cameraPosition.add(u.mul(float(DEPTH).sub(cameraPosition.z).div(u.z)))
  m.depthNode = viewZToPerspectiveDepth(cameraViewMatrix.mul(vec4(where, 1)).z, cameraNear, cameraFar)
  return m
}

const box = new BoxGeometry(BOX.w, BOX.h, BOX.d).translate(BOX.x, BOX.y, BOX.z)

const fract = (x: number) => x - Math.floor(x)

/** Drops that part from the stream and join it again further on. */
const move = (life: number): void => {
  const open = tides.day.value
  const surface = (x: number) => HEIGHT + 0.014 * Math.sin(x * 4 + life * 0.7)
  drops.forEach((d: Vector4, i) => {
    if (i < 4) {
      const long = 4.6 + i * 1.3
      const turn = life / long + i * 0.29
      const k = fract(turn)
      const from = [-0.5, -0.24, 0.02, 0.42][i] as number
      const x = from + 0.15 * k + 0.02 * Math.sin(Math.floor(turn) * 2.4)
      const side = i % 2 ? 1 : -1
      const high = Math.sin(k * Math.PI)
      const size = 0.0085 + 0.0022 * (i % 3)
      d.set(x, surface(x) + 0.010 + (0.055 + 0.012 * i) * high, DEPTH + side * 0.022 * high, open > 0.9 ? size * Math.min(1, high * 3) - 0.012 * (1 - Math.min(1, high * 3)) : -1)
    }
  })
  leaving(drops[4] as Vector4, surface)
  // Beads that run off the threads at both ends and are drawn back.
  for (let i = 5; i < DROPS; i++) {
    const side = i % 2 ? -1 : 1
    const k = 0.5 + 0.5 * Math.sin(life * (0.55 + 0.13 * (i - 5)) + (i + 5) * 1.9)
    const x = side * (HALF - 0.05 + (i < 7 ? 0.02 : 0.055) + 0.05 * k)
    ;(drops[i] as Vector4).set(x, surface(x) + 0.006 * Math.sin(life * 0.9 + i + 5), DEPTH + 0.03 * Math.sin(x * 3.1 + 1 + life * 0.3), open > 0.93 ? (i < 7 ? 0.0095 : 0.006) * (open - 0.93) / 0.07 : -1)
  }
}

/** The person: first into the rain, then ahead of it. */
const leaving = (d: Vector4, surface: (x: number) => number): void => {
  const { late, dry } = tides
  const x = dry.value > 0.001 ? xOf(14.2) - 0.43 * dry.value : xOf(13.2) + 0.12 * late.value
  const there = Math.max(late.value, dry.value)
  d.set(x, surface(x) + 0.03 + 0.055 * there, DEPTH + 0.02 * there, there > 0.001 ? 0.015 * there - 0.008 * (1 - there) : -1)
}

export const Stream = ({ light, steps }: { light: Light; steps: number }) => {
  const material = useMemo(() => waterOf(light, steps), [light, steps])
  const mesh = useRef<Mesh>(null)
  useFrame(() => {
    if (mesh.current) mesh.current.visible = tides.day.value > 0.0005
    move(now.life.value as number)
    weather.rings.list.forEach((r, i) => {
      const age = weather.life - r.at
      const k = Math.min(1, age / 0.42)
      rings[i]?.set(r.x, r.z, age, 0.5 * Math.min(1, r.size / 0.0028) * (1 - k) ** 1.5)
    })
  })
  return <mesh ref={mesh} geometry={box} material={material} frustumCulled={false} renderOrder={4} />
}
