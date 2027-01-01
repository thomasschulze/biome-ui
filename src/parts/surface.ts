/** Shading for what the assistant is made of: lit by the lamp and the window, mirroring the room itself. */
import { BULB, WINDOW } from '../room/places.ts'
import type { Light } from '../room/light.ts'
import { T, type N } from '../tsl.ts'

const { vec3, float, normalize, reflect, dot, cameraPosition, positionWorld, normalWorld, max, mix } = T

/** The pictures of the room end beside the eyes, so what is behind is taken from in front. */
export const mirrored = (d: N): N => normalize(vec3(d.x.mul(0.8), d.y.clamp(-0.6, 0.5), d.z.abs().negate().sub(0.25)))

interface Stuff {
  base: N
  /** 0 mirrors, 1 is dull. */
  rough?: N
  ao?: N
  /** Light that comes through from behind. */
  through?: N
  /** Mirrors at a right angle; at the edge it is always much more. */
  mirror?: N
  normal?: N
  /** Light of the window as the being feels it, and a weak light from the person's side. */
  window: N
  fill: N
}

export const lit = (light: Light, { base, rough = float(0.4), ao = float(1), through = vec3(0), mirror = float(0.05), normal = normalWorld, window, fill }: Stuff): N => {
  const p = positionWorld
  const n = normalize(normal).toVar()
  const v = normalize(cameraPosition.sub(p)).toVar()
  const toLamp = vec3(BULB.x, BULB.y, BULB.z).sub(p).toVar()
  const l = normalize(toLamp).toVar()
  const w = normalize(vec3(WINDOW.x, WINDOW.y, WINDOW.z).sub(p)).toVar()
  const f = normalize(vec3(0.7, 0.75, 0.9)).toVar()
  const lampLight = light.lampColour.mul(float(1.1).div(dot(toLamp, toLamp).add(0.15))).toVar()
  const wrap = (d: N) => max(dot(n, d).add(0.25).div(1.25), 0)
  const diffuse = lampLight.mul(wrap(l)).add(window.mul(wrap(w))).add(fill.mul(wrap(f)))
  const back = lampLight.mul(max(dot(n, l).negate().add(0.6), 0)).add(window.mul(max(dot(n, w).negate().add(0.6), 0)))
  const power = mix(float(180), float(8), rough)
  const shine = (d: N) => max(dot(n, normalize(d.add(v))), 0).pow(power).mul(power.mul(0.02).add(0.15))
  const edge = mirror.add(float(1).sub(mirror).mul(float(1).sub(max(dot(n, v), 0)).pow(4.5)))
  const around = light.seen(mirrored(reflect(v.negate(), n)), rough.mul(6).add(1.5))
  return base
    .mul(diffuse)
    .mul(ao)
    .add(through.mul(back).mul(ao.mul(0.5).add(0.5)))
    .add(around.mul(edge).add(lampLight.mul(shine(l)).add(window.mul(shine(w))).add(fill.mul(shine(f)).mul(0.6)).mul(edge.mul(2).add(0.25))).mul(ao))
}
