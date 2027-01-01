/**
 * The shower as the camera sees it. It is drawn into a picture of its own and laid over the room after the depth of
 * field, as threads thinner than a pixel have no single distance to be blurred by; they bring their own blur along.
 */
import { createPortal, useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, Data3DTexture, DataTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, MeshBasicNodeMaterial, PlaneGeometry, RedFormat, RepeatWrapping, RGFormat, Scene, UnsignedByteType } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { directionTo, type Light } from '../room/light.ts'
import { EYE, TABLE } from '../room/places.ts'
import { mirrored } from '../parts/surface.ts'
import { now } from '../story/story.ts'
import { T, type N } from '../tsl.ts'
import { DEPTH, inBeam, SUN } from './day.ts'
import { tides } from './director.ts'
import { bodyAt, middleAt } from './surface.ts'
import { sharpness } from './quality.ts'
import { BASE, CROWNS, SHUTTER, SPOTS, weather } from './weather.ts'

const { Fn, If, Loop, Break, Discard, vec2, vec3, vec4, float, mix, smoothstep, sin, abs, length, max, min, normalize, dot, exp, attribute, varying, uv, positionLocal, positionWorld, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, screenCoordinate, texture, texture3D, fract, step, reflect, cross } = T

/** What lies over the room. */
export const over = new Scene()
/** How far away the eye is sharp, metres; the same as for the depth of field. */
export const sharpAt = uniform(1.8)

const MOST = 1800
const TOWARDS = vec3(SUN.x, SUN.y, SUN.z)

const instanced = (base: BufferGeometry, count: number, names: string[]) => {
  const g = new InstancedBufferGeometry()
  g.index = base.index
  for (const n of ['position', 'uv']) if (base.attributes[n]) g.setAttribute(n, base.attributes[n] as BufferAttribute)
  const made = names.map((n) => {
    const a = new InstancedBufferAttribute(new Float32Array(count * 4), 4)
    a.setUsage(DynamicDrawUsage)
    g.setAttribute(n, a)
    return a
  })
  g.instanceCount = 0
  return { g, made }
}

/** Every drop in the air: what the open shutter sees of its way, from a thread to a bead. */
const Drops = ({ light }: { light: Light }) => {
  const { g, m, head, tail } = useMemo(() => {
    const { g, made } = instanced(new PlaneGeometry(2, 2), MOST, ['head', 'tail'])
    const [head, tail] = made as [InstancedBufferAttribute, InstancedBufferAttribute]
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true })
    const h = attribute('head', 'vec4')
    const t = attribute('tail', 'vec4')
    const size = h.w.abs()
    const phase = fract(t.w)
    const seen = t.w.floor().div(100)
    const a = cameraViewMatrix.mul(vec4(h.xyz, 1)).xyz.toVar()
    const b = cameraViewMatrix.mul(vec4(t.xyz, 1)).xyz.toVar()
    const far = a.z.negate()
    const way = b.xy.sub(a.xy).toVar()
    const long = length(way).toVar()
    const along = mix(vec2(0, 1), way.div(max(long, 0.00001)), step(0.0002, long)).toVar()
    // Never thinner than a pixel, wider when out of focus, and as much fainter.
    const blur = abs(far.sub(sharpAt)).sub(0.10).max(0).mul(0.0125)
    const wide = size.mul(size).add(far.mul(1.25).div(sharpness).pow(2)).add(blur.mul(blur)).sqrt().toVar()
    const end = positionLocal.y.mul(0.5).add(0.5)
    const at = mix(a, b, end).add(vec3(along.mul(positionLocal.y).add(vec2(along.y, along.x.negate()).mul(positionLocal.x)).mul(wide.mul(0.5)), 0))
    m.vertexNode = cameraProjectionMatrix.mul(vec4(at, 1))
    const q = varying(vec2(positionLocal.x, positionLocal.y.mul(long.add(wide)).mul(0.5))) as N
    // Long, width, true size, phase: the same all over one drop.
    const of = varying(vec4(long, wide, size, phase)) as N
    const shown = varying(seen) as N
    // Droplets thrown up are too small to tremble.
    const alone = varying(step(0, h.w)) as N
    // A drop gathers the whole room in front of it: above all the window, upside down.
    const v = directionTo(h.xyz)
    const sky = varying(light.seen(normalize(vec3(h.x.mul(-0.2).add(0.05), 0.13, -1)), float(5)).mul(1.15)) as N
    const floor = varying(light.seen(normalize(v.add(vec3(0, -0.25, 0))), float(5))) as N
    const sun = varying(inBeam(h.xyz, 0.06)) as N
    m.colorNode = vec4(0)
    m.fragmentNode = Fn(() => {
      const [L, W, D, f] = [of.x, of.y, of.z, of.w]
      const u = q.x
      const chord = u.mul(u).oneMinus().max(0).sqrt().toVar()
      const edge = W.mul(chord).add(0.00002)
      const body = smoothstep(edge.mul(-0.5), edge.mul(0.5), L.mul(0.5).sub(abs(q.y)).add(edge.mul(0.25)))
      // The share of the time in which the drop covers this point.
      const cover = chord.mul(mix(chord, float(1), smoothstep(0, 1, D.div(W)))).mul(body).mul(D.div(W)).mul(min(float(1), D.mul(mix(float(21), float(10), smoothstep(0.35, 0.95, D.div(W)))).div(L.add(D)))).mul(shown).toVar()
      // It trembles as it falls (Garg and Nayar 2006), some 340 times a second for a millimetre, less for more.
      const turns = float(342 * SHUTTER).mul(D.mul(1000).max(0.6).pow(-1.5)).min(9)
      const s = q.y.div(L.add(W)).add(0.5)
      // Where the trembling is faster than the eye can part, only its mean is left.
      const slow = smoothstep(6, 2, turns)
      const wave = slow.mul(sin(s.mul(turns).add(f).mul(6.283).add(u.mul(1.1))))
      const second = slow.mul(sin(s.mul(turns).mul(1.7).add(f.mul(5.3)).mul(6.283).sub(u.mul(0.8))))
      const moving = smoothstep(0.8, 3, L.div(D)).mul(alone)
      const up = q.y.div(W).mul(2).clamp(-1, 1)
      const turned = mix(smoothstep(0.35, -0.55, up), wave.mul(0.22).add(second.mul(0.12)).add(0.52), moving)
      const c = mix(floor.mul(0.7), sky, turned).toVar()
      const spark = mix(exp(length(vec2(u.sub(0.25), up.add(0.35))).div(0.33).pow(2).negate()).mul(3), mix(float(0.25), wave.mul(0.5).add(0.5).pow(5), slow).mul(f.mul(7.7).fract().mul(4)).mul(exp(u.sub(0.2).div(0.5).pow(2).negate())), moving)
      c.addAssign(vec3(1, 0.93, 0.80).mul(spark).mul(sun.mul(0.85).add(0.12)))
      return vec4(c.mul(cover), cover)
    })()
    return { g, m, head, tail }
  }, [light])
  useFrame(() => {
    const { life, drops } = weather
    const day = tides.day.value
    let n = 0
    for (const d of drops) {
      if (life <= d.from || n >= MOST) continue
      const age = Math.min(life, d.to) - d.from
      const before = Math.max(0, life - (d.second ? SHUTTER / 3 : SHUTTER) - d.from)
      const put = (into: InstancedBufferAttribute, t: number, w: number) => into.setXYZW(n, d.x + d.vx * t, d.y - d.vy * t - 4.905 * t * t, d.z + d.vz * t, w)
      // It comes out of the cloud little by little.
      let seen = d.second ? 1 : Math.min(1, (d.vy * age + 4.905 * age * age) / 0.05)
      // Behind the stream it is seen through it, faint.
      const y = d.y - d.vy * age - 4.905 * age * age
      const z = d.z + d.vz * age
      if (z < DEPTH && y < 0.72) {
        const k = DEPTH / z
        const x = (d.x + d.vx * age) * k
        if (Math.abs(EYE.y + (y - EYE.y) * k - middleAt(x, life, day)[0]) < bodyAt(x, life, day)) seen *= 0.25
      }
      put(head, age, d.second ? -d.size : d.size)
      put(tail, before, Math.floor(seen * 100) + d.phase * 0.98 + 0.01)
      n++
    }
    g.instanceCount = n
    head.needsUpdate = tail.needsUpdate = true
  })
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={1} />
}

/** The thin sheet of water a larger drop throws up: it opens, stands for a moment and falls back. */
const Crowns = ({ light }: { light: Light }) => {
  const { g, m, place } = useMemo(() => {
    const { g, made } = instanced(new PlaneGeometry(1, 1, 48, 4), CROWNS, ['place', 'more'])
    const [place, more] = made as [InstancedBufferAttribute, InstancedBufferAttribute]
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, side: 2, premultipliedAlpha: true })
    const p = attribute('place', 'vec4')
    const o = attribute('more', 'vec4')
    const [k, size, f] = [o.x, o.y, o.z]
    const shape = Fn(([a, high]: N[]) => {
      const open = size.mul(k.sqrt().mul(3.0).add(0.8))
      const fingers = sin(a.mul(f.mul(4).floor().add(5)).add(f.mul(40))).mul(0.5).add(0.5)
      const rim = fingers.mul(0.16).add(sin(a.mul(3).add(f.mul(17))).mul(0.10)).add(0.74)
      const tall = size.mul(4.2).mul(k.oneMinus().mul(k).mul(4).pow(0.7)).mul(rim)
      const r = open.mul(high.mul(high).mul(0.42).add(1))
      return vec3(a.cos().mul(r), high.mul(tall), a.sin().mul(r))
    })
    const a = uv().x.mul(6.2832)
    const high = uv().y
    const here = shape(a, high).toVar()
    const n = normalize(cross(shape(a.add(0.05), high).sub(here), shape(a, high.add(0.05)).sub(here).add(vec3(0, 0.00001, 0))))
    m.positionNode = p.xyz.add(here)
    const normal = varying(n) as N
    const age = varying(k) as N
    const sun = varying(inBeam(p.xyz, 0.06)) as N
    m.fragmentNode = Fn(() => {
      const v = normalize(positionWorld.sub(cameraPosition)).toVar()
      const nn = normalize(normal).toVar()
      const face = abs(dot(nn, v))
      const sheet = face.oneMinus().pow(1.4).mul(0.5).add(0.24).add(smoothstep(0.6, 1, high).mul(0.08)).mul(smoothstep(1, 0.6, age)).mul(smoothstep(0, 0.35, high)).toVar()
      const c = light.seen(mirrored(reflect(v, nn)), float(3)).mul(1.1).add(vec3(1, 0.93, 0.8).mul(max(dot(reflect(v, nn), TOWARDS), 0).pow(24).add(smoothstep(0.5, 1, high).mul(0.15)).mul(sun).mul(1.2)))
      return vec4(c.mul(sheet), sheet)
    })()
    return { g, m, place: [place, more] as const }
  }, [light])
  useFrame(() => {
    const { life, crowns } = weather
    let n = 0
    for (const c of crowns.list) {
      const k = (life - c.at) / (0.07 + c.size * 22)
      if (k <= 0 || k >= 1) continue
      place[0].setXYZW(n, c.x, c.y - 0.0008, c.z, 0)
      place[1].setXYZW(n, k, c.size, c.seed, 0)
      n++
    }
    g.instanceCount = n
    place[0].needsUpdate = place[1].needsUpdate = true
  })
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={2} />
}

/** Two noises that repeat without a seam: billows (Perlin eroded by Worley, after Schneider 2015) and fine cells. */
const billows = (): Data3DTexture => {
  const S = 40
  const data = new Uint8Array(S * S * S * 2)
  const hash = (x: number, y: number, z: number, n: number, k: number) => {
    const w = (v: number) => ((v % n) + n) % n
    const s = Math.sin(w(x) * 127.1 + w(y) * 311.7 + w(z) * 74.7 + k * 53.3 + n) * 43758.5453
    return s - Math.floor(s)
  }
  const e = (t: number) => t * t * (3 - 2 * t)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const value = (x: number, y: number, z: number, n: number) => {
    const [X, Y, Z] = [Math.floor(x * n), Math.floor(y * n), Math.floor(z * n)]
    const [u, v, w] = [e(x * n - X), e(y * n - Y), e(z * n - Z)]
    const c = (i: number, j: number, k: number) => hash(X + i, Y + j, Z + k, n, 0)
    return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w)
  }
  const cells = (n: number): Float32Array => {
    const p = new Float32Array(n * n * n * 3)
    for (let i = 0; i < n * n * n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = hash(i % n, Math.floor(i / n) % n, Math.floor(i / n / n), n, k + 1)
    return p
  }
  const worley = (x: number, y: number, z: number, n: number, p: Float32Array) => {
    const [X, Y, Z] = [Math.floor(x * n), Math.floor(y * n), Math.floor(z * n)]
    let best = 9
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const o = (((X + i + n) % n) + ((Y + j + n) % n) * n + ((Z + k + n) % n) * n * n) * 3
      const d = (X + i + (p[o] as number) - x * n) ** 2 + (Y + j + (p[o + 1] as number) - y * n) ** 2 + (Z + k + (p[o + 2] as number) - z * n) ** 2
      if (d < best) best = d
    }
    return 1 - Math.min(1, Math.sqrt(best))
  }
  const [c4, c8] = [cells(4), cells(8)]
  let i = 0
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [a, b, c] = [x / S, y / S, z / S]
    const soft = value(a, b, c, 4) * 0.55 + value(a, b, c, 8) * 0.3 + value(a, b, c, 16) * 0.15
    const w4 = worley(a, b, c, 4, c4)
    const w8 = worley(a, b, c, 8, c8)
    data[i++] = 255 * Math.min(1, Math.max(0, soft * 0.55 + w4 * 0.6 - 0.05))
    data[i++] = 255 * Math.min(1, Math.max(0, w8 * 0.65 + value(a, b, c, 16) * 0.35))
  }
  const t = new Data3DTexture(data, S, S, S)
  t.format = RGFormat
  t.type = UnsignedByteType
  t.minFilter = t.magFilter = LinearFilter
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Blue noise: each next point goes where the ones before are farthest (after Ulichney's void and cluster, 1993). */
const grain = (): DataTexture => {
  const S = 64
  const crowd = new Float32Array(S * S)
  const data = new Uint8Array(S * S)
  const near: number[] = []
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) near.push(Math.exp(-(x * x + y * y) / 4.2))
  for (let i = 0; i < crowd.length; i++) crowd[i] = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.001
  for (let rank = 0; rank < crowd.length; rank++) {
    let best = 0
    for (let i = 1; i < crowd.length; i++) if ((crowd[i] as number) < (crowd[best] as number)) best = i
    data[best] = (rank / crowd.length) * 256
    const [X, Y] = [best % S, Math.floor(best / S)]
    let k = 0
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
      const i = ((Y + y + S) % S) * S + ((X + x + S) % S)
      crowd[i] = (crowd[i] as number) + (near[k++] as number)
    }
    crowd[best] = 1e9
  }
  const t = new DataTexture(data, S, S, RedFormat, UnsignedByteType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

const HIGH = { from: 0.60, to: 1.06 }
const box = new BoxGeometry(0.60, HIGH.to - HIGH.from, 0.34).translate(0, (HIGH.to + HIGH.from) / 2, DEPTH)
const middle = uniform(0)
const lean = uniform(0)
const falling = uniform(0)

/** Cloud and veil of rain in one: the light is followed through both. */
const Cloud = ({ steps }: { steps: number }) => {
  const m = useMemo(() => {
    const noise = billows()
    const dots = grain()
    const at = (p: N): N => texture3D(noise, p, 0)
    const life = now.life
    const come = tides.rain.node as N
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true })
    const top = BASE + 0.045
    /** Thickness of the cloud at a point, seen from its middle; `fine` adds the small curls. */
    const cloud = (p: N, fine: boolean): N => {
      const q = vec3(p.x, p.y.sub(top), p.z.sub(DEPTH)).toVar()
      q.y.mulAssign(mix(float(1.7), float(1), smoothstep(-0.03, 0.01, q.y)))
      const puff = (x: number, y: number, z: number, r: number, h: number, k: number): N => {
        const c = vec3(x + 0, y, z).add(vec3(sin(life.mul(0.23).add(k)), sin(life.mul(0.31).add(k * 2)).mul(0.5), sin(life.mul(0.19).add(k * 3))).mul(0.010))
        return length(q.sub(c).div(vec3(r, h, r * 0.85))).oneMinus()
      }
      // Flat below, heaped above, higher on one side.
      const form = max(max(puff(-0.10, 0.004, 0.01, 0.165, 0.075, 1), puff(-0.01, 0.026, -0.01, 0.17, 0.100, 2.3)), max(puff(0.11, 0.008, 0.015, 0.165, 0.080, 4.1), puff(0.06, 0.034, 0.03, 0.12, 0.085, 5.7))).toVar()
      const drift = vec3(life.mul(0.012), life.mul(-0.016), life.mul(0.007))
      const n = at(p.add(drift).mul(4.2)).r.toVar()
      // Its underside is torn and hangs down in wisps.
      const d = form.sub(n.oneMinus().mul(1.15)).add(0.30).toVar()
      if (fine) d.subAssign(at(p.add(drift.mul(2.2)).mul(10.5)).g.oneMinus().mul(0.40).mul(d.mul(1.6).oneMinus().clamp(0.15, 1)))
      // It condenses out of the air and goes the same way.
      return d.sub(come.oneMinus().mul(0.75)).sub(tides.dry.node.mul(0.07)).mul(2.1).clamp(0, 1)
    }
    const veil = (p: N): N => {
      const under = float(BASE + 0.03).sub(p.y).toVar()
      const x = p.x.sub(lean.mul(under)).toVar()
      const z = p.z.sub(DEPTH)
      const mask = exp(x.div(0.115).pow(2).add(z.div(0.08).pow(2)).negate())
      const t = life.mul(1.5)
      const threads = at(vec3(x.mul(9), p.y.mul(0.9).add(t.mul(0.7)), z.mul(9))).g.mul(at(vec3(x.mul(2.9).add(life.mul(0.13)), p.y.mul(0.5).add(t.mul(0.4)), z.mul(2.9))).r).mul(2.2)
      const wisps = smoothstep(0.10, 0, under).mul(1.9).mul(at(vec3(x.mul(5), p.y.mul(2.2).add(life.mul(0.22)), z.mul(5))).r.sub(0.34).max(0).mul(2.4))
      return mask.mul(smoothstep(0, 0.03, under)).mul(smoothstep(HIGH.from + 0.02, HIGH.from + 0.09, p.y)).mul(smoothstep(0.25, 0.75, threads).mul(falling).mul(0.75).add(wisps.mul(come)))
    }
    m.colorNode = vec4(0)
    m.fragmentNode = Fn(() => {
      const eye = cameraPosition.sub(vec3(middle, 0, 0)).toVar()
      const v = normalize(positionWorld.sub(cameraPosition)).toVar()
      const inv = vec3(1).div(v)
      const t0 = vec3(0, (HIGH.to + HIGH.from) / 2, DEPTH).sub(eye).mul(inv).toVar()
      const half = vec3(0.30, (HIGH.to - HIGH.from) / 2, 0.17).mul(inv.abs()).toVar()
      const [a, b] = [t0.sub(half), t0.add(half)]
      const from = max(a.x, max(a.y, a.z)).toVar()
      const to = min(b.x, min(b.y, b.z)).toVar()
      // Above the rain only the cloud itself counts: short ways there, so the steps are fine where its edge is seen.
      If(eye.y.add(v.y.mul(to)).greaterThan(BASE + 0.03), () => {
        const size = vec3(0.30, 0.125, 0.165)
        const o = eye.sub(vec3(0, BASE + 0.055, DEPTH)).div(size).toVar()
        const w = v.div(size).toVar()
        const ww = dot(w, w).toVar()
        const mid = dot(o, w).negate().div(ww).toVar()
        const reach = mid.mul(mid).sub(dot(o, o).sub(1).div(ww)).max(0).sqrt().toVar()
        from.assign(max(from, mid.sub(reach)))
        to.assign(min(to, mid.add(reach)))
      })
      If(to.lessThanEqual(from.add(0.0005)), () => Discard())
      const dt = to.sub(from).div(steps).toVar()
      // Another grain in every picture, so the eye takes their mean.
      const beat = life.mul(60).floor()
      const noisy = fract(texture(dots, screenCoordinate.xy.add(beat.mul(vec2(19, 47))).div(64), 0).r.add(beat.mul(0.618)))
      const t = from.add(dt.mul(noisy)).toVar()
      const through = float(1).toVar()
      const sum = vec3(0).toVar()
      const fore = max(dot(v, TOWARDS), 0)
      const phase = fore.pow(4).mul(1.5).add(0.55)
      Loop(steps, () => {
        const p = eye.add(v.mul(t)).toVar()
        const d = float(0).toVar()
        const thin = float(0).toVar()
        If(p.y.greaterThan(BASE - 0.05), () => {
          d.assign(cloud(p, true))
        })
        If(p.y.lessThan(BASE + 0.03), () => {
          thin.assign(veil(p))
        })
        const all = d.mul(44).add(thin.mul(9)).toVar()
        If(all.greaterThan(0.01), () => {
          const deep = cloud(p.add(TOWARDS.mul(0.018)), false).add(cloud(p.add(TOWARDS.mul(0.05)), false).mul(1.8)).toVar()
          const sun = exp(deep.mul(-2.1)).mul(0.9).add(exp(deep.mul(-0.35)).mul(0.12))
          const high = smoothstep(BASE, BASE + 0.16, p.y).toVar()
          const round = mix(vec3(0.042, 0.048, 0.060), vec3(0.28, 0.30, 0.335), high)
          const c = vec3(1.25, 1.16, 1.02).mul(sun).mul(phase).mul(mix(float(0.10), float(1), high)).add(round).toVar()
          c.assign(mix(c, mix(vec3(0.40, 0.42, 0.45), vec3(0.17, 0.19, 0.22), smoothstep(BASE - 0.09, BASE, p.y)), thin.mul(9).div(all)))
          const gone = exp(all.mul(dt).negate()).toVar()
          sum.addAssign(c.mul(through).mul(gone.oneMinus()))
          through.mulAssign(gone)
        })
        If(through.lessThan(0.03), () => {
          Break()
        })
        t.addAssign(dt)
      })
      return vec4(sum, through.oneMinus())
    })()
    return m
  }, [steps])
  useFrame(() => {
    middle.value = weather.x
    lean.value = weather.wind * 0.55
    falling.value = weather.strength
  })
  return <CloudBox m={m} />
}

const CloudBox = ({ m }: { m: MeshBasicNodeMaterial }) => {
  const there = useMemo(() => ({ mesh: null as null | { visible: boolean; position: { x: number } } }), [])
  useFrame(() => {
    if (!there.mesh) return
    there.mesh.visible = tides.rain.value > 0.001
    there.mesh.position.x = weather.x
  })
  return <mesh ref={(o) => void (there.mesh = o)} geometry={box} material={m} frustumCulled={false} renderOrder={3} />
}

/** Wet spots on the table: dark as wet wood is, with the window in them while they are young. They dry from the rim. */
export const Spots = ({ light }: { light: Light }) => {
  const { g, m, place } = useMemo(() => {
    const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    const { g, made } = instanced(flat, SPOTS, ['place', 'more'])
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true })
    const o = attribute('more', 'vec4')
    m.positionNode = attribute('place', 'vec4').xyz.add(positionLocal.mul(o.y))
    const k = varying(o.x) as N
    const f = varying(o.z) as N
    const q = uv().sub(0.5).mul(2)
    m.fragmentNode = Fn(() => {
      const a = T.atan(q.y, q.x)
      const r = length(q).add(sin(a.mul(3).add(f.mul(20))).mul(0.07)).add(sin(a.mul(5).add(f.mul(50))).mul(0.05)).div(mix(float(0.86), float(0.5), k)).toVar()
      const wet = smoothstep(1, 0.82, r).mul(smoothstep(1, 0.5, k)).toVar()
      const v = normalize(positionWorld.sub(cameraPosition))
      const n = normalize(vec3(q.x.mul(0.35), 1, q.y.negate().mul(0.35)))
      const fresh = smoothstep(0.55, 0, k)
      const shine = light.seen(mirrored(reflect(v, n)), float(2)).mul(0.16).add(vec3(1, 0.95, 0.85).mul(smoothstep(0.35, 0, length(q.sub(vec2(0.1, 0.35))))).mul(0.5).mul(inBeam(positionWorld, 0.03)))
      return vec4(shine.mul(wet).mul(fresh), wet.mul(0.40))
    })()
    return { g, m, place: made as [InstancedBufferAttribute, InstancedBufferAttribute] }
  }, [light])
  useFrame(() => {
    const { life, spots } = weather
    let n = 0
    for (const s of spots.list) {
      const k = (life - s.at) / (2.6 + s.seed * 4)
      if (k < 0 || k >= 1) continue
      const open = Math.min(1, (life - s.at) / 0.05)
      place[0].setXYZW(n, s.x, TABLE.y + 0.0012, s.z, 0)
      place[1].setXYZW(n, k, s.size * (1.5 + s.seed) * (0.4 + 0.6 * open), s.seed, 0)
      n++
    }
    g.instanceCount = n
    place[0].needsUpdate = place[1].needsUpdate = true
  })
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={2} />
}

export const Shower = ({ light, steps, rate }: { light: Light; steps: number; rate: number }) => {
  useFrame(() => void (weather.rate = rate))
  return createPortal(
    <>
      <Drops light={light} />
      <Crowns light={light} />
      <Cloud steps={steps} />
    </>,
    over,
  )
}
