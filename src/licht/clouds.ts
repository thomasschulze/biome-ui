/**
 * The sky outside: light is followed through a layer of cloud, drawn into a small picture by direction that the window then
 * looks into. Idea of shaping clouds from two noises and a cover: Schneider and Vos (2015), see docs/sketches.md.
 */
import { ClampToEdgeWrapping, Data3DTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, NodeMaterial, QuadMesh, RenderTarget, RepeatWrapping, RGFormat, type WebGPURenderer } from 'three/webgpu'
import { hash21, T, type N } from '../tsl.ts'
import { sky } from './hours.ts'

const { Fn, If, Loop, Break, vec2, vec3, vec4, float, mix, smoothstep, sin, cos, dot, normalize, exp, max, uv, texture, texture3D, screenCoordinate } = T

/** Degrees the picture covers, as seen from the eyes: left, right, down, up. */
export const SKY = [-22, 26, -3, 21] as const
/** The world outside is shown a little smaller than it is, so that more of it fits into the window. */
export const ZOOM = 1.3
const rad = Math.PI / 180

const SIZE = 48
/** Noise that repeats: R billows for the shape of the clouds, G finer ones that fray their edges. */
const noise = (() => {
  let made: Data3DTexture | null = null
  const random = (x: number, y: number, z: number, s: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177) ^ Math.imul(s, 1103515245)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  /** Nearness to the closest of scattered points, n of them along an edge. */
  const cells = (n: number, seed: number) => {
    const points = new Float32Array(n * n * n * 3)
    for (let i = 0; i < points.length; i++) points[i] = random(i, seed, n, 7)
    const out = new Float32Array(SIZE ** 3)
    let at = 0
    for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const [px, py, pz] = [(x / SIZE) * n, (y / SIZE) * n, (z / SIZE) * n]
      const [ix, iy, iz] = [Math.floor(px), Math.floor(py), Math.floor(pz)]
      let best = 9
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const c = (((iz + k + n) % n) * n * n + ((iy + j + n) % n) * n + ((ix + i + n) % n)) * 3
        const [dx, dy, dz] = [ix + i + (points[c] as number) - px, iy + j + (points[c + 1] as number) - py, iz + k + (points[c + 2] as number) - pz]
        best = Math.min(best, dx * dx + dy * dy + dz * dz)
      }
      out[at++] = 1 - Math.min(1, Math.sqrt(best))
    }
    return out
  }
  return () => {
    if (made) return made
    const [a, b, c, d] = [cells(3, 1), cells(6, 2), cells(12, 3), cells(20, 4)]
    const data = new Uint8Array(SIZE ** 3 * 2)
    for (let i = 0; i < a.length; i++) {
      data[i * 2] = 255 * ((a[i] as number) * 0.58 + (b[i] as number) * 0.29 + (c[i] as number) * 0.13)
      data[i * 2 + 1] = 255 * ((c[i] as number) * 0.6 + (d[i] as number) * 0.4)
    }
    made = new Data3DTexture(data, SIZE, SIZE, SIZE)
    made.format = RGFormat
    made.minFilter = made.magFilter = LinearFilter
    made.wrapS = made.wrapT = made.wrapR = RepeatWrapping
    made.colorSpace = NoColorSpace
    made.unpackAlignment = 1
    made.needsUpdate = true
    return made
  }
})()

/** Kilometres above the meadow. */
const BASE = 1.0
const top = mix(float(1.75), float(2.5), sky.clouds)

/** How thick the cloud is at a point, kilometres; `fine` frays it. */
const density = (p: N, fine: boolean): N => {
  const h = p.y.sub(BASE).div(top.sub(BASE)).clamp(0, 1)
  const q = p.add(vec3(sky.drift.mul(2.2), 0, sky.drift.mul(0.5)))
  const billow = texture3D(noise(), q.mul(vec3(0.19, 0.26, 0.19))).level(0).r
  // Flat below, round above; a closed cover is the same with less sky left over.
  const shape = smoothstep(0, 0.10, h).mul(smoothstep(1, mix(float(0.15), float(0.6), sky.clouds), h))
  const less = mix(float(0.66), float(0.16), smoothstep(0.1, 1, sky.clouds))
  // In the evening it opens around the sun.
  const open = smoothstep(0.975, 0.999, dot(normalize(p), sky.sun)).mul(sky.late).mul(0.35)
  const d = billow.mul(mix(float(0.72), float(1), shape)).sub(less.add(open)).div(0.26).clamp(0, 1).mul(shape)
  if (!fine) return d
  const fray = texture3D(noise(), q.mul(0.93).add(vec3(0, sky.drift.mul(0.3), 0))).level(0).g
  return d.sub(fray.oneMinus().mul(0.42).mul(d.oneMinus())).clamp(0, 1)
}

/** Share of the sun that reaches a place on the ground between the shadows of the clouds. */
export const lit = (p: N): N => {
  const s = sky.sun as N
  const at = p.add(s.mul(float(BASE + 0.25).div(s.y.max(0.12))))
  return smoothstep(0.55, 0.05, density(vec3(at.x, BASE + 0.25, at.z), false))
}

/** The direction in the world outside for one from the eyes, in degrees to the right and up. */
export const outward = (at: N): N => {
  const a = at.mul(rad * ZOOM).toVar()
  return vec3(sin(a.x).mul(cos(a.y)), sin(a.y), cos(a.x).mul(cos(a.y)).negate())
}

/** Colour of the air at the horizon, and how bright the sky is there. */
export const haze: N = Fn(() => {
  const clear = mix(vec3(0.72, 0.84, 0.98), vec3(0.70, 0.38, 0.17), sky.late.mul(0.92))
  const grey = vec3(0.40, 0.45, 0.51).mul(sky.rain.mul(0.38).oneMinus())
  return mix(clear, grey, smoothstep(0.5, 0.95, sky.clouds))
})()

const air: N = Fn(([v]: N[]) => {
  const up = v.y.max(0)
  const zenith = mix(vec3(0.13, 0.33, 0.74), vec3(0.10, 0.17, 0.36), sky.late)
  const c = mix(haze, zenith, smoothstep(-0.05, 0.62, up.sqrt())).toVar()
  // Towards the sun the air glows.
  const near = max(dot(v, sky.sun), 0)
  c.addAssign(sky.colour.mul(near.pow(18).mul(0.22).add(near.pow(160).mul(0.5))).mul(sky.shine.mul(0.8).add(0.2)).mul(sky.clouds.oneMinus().mul(0.9).add(0.1)))
  return c
})

const march = (steps: number): N =>
  Fn(() => {
    const at = mix(vec2(SKY[0], SKY[2]), vec2(SKY[1], SKY[3]), uv())
    const v = outward(at).toVar()
    const behind = air(v).toVar()
    const light = vec3(0).toVar()
    const through = float(1).toVar()
    const y = v.y.max(0.012)
    const from = float(BASE).div(y).min(40).toVar()
    const to = top.div(y).min(from.add(mix(float(5), float(9), sky.clouds))).toVar()
    const dt = to.sub(from).div(steps).toVar()
    const t = from.add(dt.mul(hash21(screenCoordinate.xy))).toVar()
    const s = sky.sun as N
    const toSun = dot(v, s).toVar()
    // Most light goes on in its direction: edges before the sun are bright.
    const hg = (g: number) => float(1 - g * g).div(float(1 + g * g).sub(toSun.mul(2 * g)).pow(1.5))
    const phase = hg(0.72).mul(0.30).add(hg(-0.15).mul(0.7)).min(3).toVar()
    const sun = sky.colour.mul(mix(float(2.3), float(0.5), smoothstep(0.55, 1, sky.clouds))).toVar()
    const above = mix(vec3(0.50, 0.60, 0.78), vec3(0.44, 0.40, 0.46), sky.late).mul(mix(float(1), float(0.42), smoothstep(0.6, 1, sky.clouds))).toVar()
    const reached = float(0).toVar()
    Loop(steps, () => {
      const p = v.mul(t).toVar()
      const d = density(p, true).toVar()
      If(d.greaterThan(0.01), () => {
        const shade = density(p.add(s.mul(0.10)), false).mul(0.12).add(density(p.add(s.mul(0.30)), false).mul(0.25)).add(density(p.add(s.mul(0.75)), false).mul(0.5)).toVar()
        const h = p.y.sub(BASE).div(top.sub(BASE)).clamp(0, 1)
        const direct = exp(shade.mul(-7)).add(exp(shade.mul(-1.6)).mul(0.28))
        const c = sun.mul(direct).mul(phase).mul(0.62).add(above.mul(h.mul(0.75).add(0.34)))
        const held = exp(d.mul(dt).mul(-9)).toVar()
        light.addAssign(c.mul(held.oneMinus()).mul(through))
        reached.addAssign(t.mul(held.oneMinus()).mul(through))
        through.mulAssign(held)
      })
      If(through.lessThan(0.02), () => {
        Break()
      })
      t.addAssign(dt)
    })
    // Far clouds fade into the air before them.
    const solid = through.oneMinus().toVar()
    const fade = exp(reached.div(solid.max(0.001)).mul(-0.045)).toVar()
    const cloud = mix(haze.mul(solid), light, fade)
    return vec4(behind.mul(through).add(cloud), through)
  })()

/** The sky as a picture; its alpha says how much of the sun comes through. */
export class Sky {
  readonly target: RenderTarget
  private readonly quad: QuadMesh
  private since = 1e9
  constructor(width: number, steps: number) {
    this.target = new RenderTarget(width, Math.round((width * (SKY[3] - SKY[2])) / (SKY[1] - SKY[0])), { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping })
    const m = new NodeMaterial()
    m.fragmentNode = march(steps)
    m.depthTest = m.depthWrite = false
    this.quad = new QuadMesh(m)
  }
  get drawn(): boolean {
    return this.since < 1e9
  }
  /** Drawn anew after so many pictures: clouds at rest hardly move. */
  draw(renderer: WebGPURenderer, every: number): void {
    if (++this.since < every) return
    this.since = 0
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    this.quad.render(renderer)
    renderer.setRenderTarget(before)
  }
  dispose(): void {
    this.target.dispose()
    ;(this.quad.material as NodeMaterial).dispose()
  }
  /** `at` in degrees from the eyes. */
  seen(at: N, blur: N): N {
    const q = at.sub(vec2(SKY[0], SKY[2])).div(vec2(SKY[1] - SKY[0], SKY[3] - SKY[2])).clamp(0.002, 0.998)
    return texture(this.target.texture, q).level(blur)
  }
}
