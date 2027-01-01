/** The row on the sideboard: sixteen volumes that stay, and our four that come out, open and go back. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, MeshBasicNodeMaterial, Vector3, type Group, type Vector4 } from 'three/webgpu'
import { directionTo, type Light } from '../../room/light.ts'
import { EYE } from '../../room/places.ts'
import { landed, useShelf, useVolumes, type Shelf } from '../../room/shelf.ts'
import { hash21, noise2, T, type N } from '../../tsl.ts'
import { stage } from '../director.ts'
import { sharpness } from '../quality.ts'
import { SPINE, stamp } from './binding.ts'
import { pageMap, print, SHEETS, type Printed } from './pages.ts'
import { Body, CLOTH, FROM, PAPER, WAY } from './pose.ts'
import { bookTides, reading, spotOf } from './reading.ts'
import row from './row.json'
import { BOOKS, type Book } from './texts.ts'
import { dusk, feet, gathered, glance, resting, standing, through } from './wall.ts'

const { positionWorld, normalWorld, attribute, varying, modelWorldMatrix, vec2, vec3, vec4, float, mix, smoothstep, texture, step, uniform, Fn, Discard, screenCoordinate, dot, sin, abs, max, min, floor, normalize } = T

const corner = new Vector3(row.left, row.board, row.front)
const eye = vec3(EYE.x, EYE.y, EYE.z)
const from = vec3(FROM.x, FROM.y, FROM.z)

const data = () => attribute('data', 'vec4')
const is = (part: N, k: number): N => step(abs(part.sub(k)), 0.5)
/** Lit as the side it was made for, also where it is seen from both. */
const facing = (): N => varying(modelWorldMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz).normalize()
/** How much of something as small as `size` metres can still be seen here; finer things would only flicker. */
const visible = (size: number): N => smoothstep(1.6, 4, float(sharpness).div(3.55).mul(size))
/** Less light between the neighbours in the row, and close to the board. */
const among = (p: N, n: N): N => smoothstep(0.004, -0.02, p.z.sub(row.front)).mul(step(0.5, abs(n.x))).mul(0.92).oneMinus()
const low = (p: N): N => mix(float(0.55), float(1), smoothstep(0, 0.03, p.y.sub(row.board)))

const dissolving = (there: N, colour: N): N =>
  Fn(() => {
    Discard(hash21(screenCoordinate.xy).greaterThan(there))
    return colour
  })()

const clothOf = (book: Book, shelf: Shelf, there: N, size: { t: number; h: number; d: number }) => {
  const material = new MeshBasicNodeMaterial({ side: 2 })
  const map = stamp(book, size.t, size.h, size.d)
  const at = data()
  const uv = attribute('uv', 'vec2')
  const p = positionWorld
  const part = at.x
  const spine = is(part, CLOTH.spine).toVar()
  // Metres on the cloth.
  const q = vec2(mix(uv.x.mul(size.d), uv.x.mul(size.t), spine), uv.y.mul(size.h)).toVar()
  // Linen: threads of uneven strength across each other.
  const slub = noise2(vec2(q.x.mul(1500), q.y.mul(110))).add(noise2(vec2(q.x.mul(110).add(9), q.y.mul(1500)))).sub(1).toVar()
  const weave = sin(q.x.mul(9000)).mul(sin(q.y.mul(9000))).mul(visible(0.0007))
  const patch = noise2(q.mul(38)).sub(0.5)
  const shiny = slub.mul(0.16).mul(visible(0.0009)).toVar()
  const n = facing().add(vec3(shiny.mul(0.5), slub.mul(0.07).mul(visible(0.0009)), 0)).normalize().toVar()
  const base = vec3(uniform(new Color(book.cloth))).mul(0.86).toVar()
  let cloth: N = base.mul(shiny.add(weave.mul(0.08)).add(patch.mul(0.16)).add(0.94))
  // The back has seen more light than the boards.
  const grey = vec3(dot(base, vec3(0.3, 0.6, 0.1)))
  cloth = mix(cloth, mix(cloth, grey, 0.20).mul(1.12), spine.mul(smoothstep(-0.02, 0.22, uv.x)).mul(smoothstep(1.02, 0.78, uv.x)))
  // Rubbed where hands and shelf touch: corners, edges, the two ends of the back and its joints.
  const ends = min(q.y, float(size.h).sub(q.y))
  const sides = mix(float(size.d).sub(q.x), min(abs(uv.x.add(0.01)), abs(uv.x.sub(1.01))).mul(size.t), spine)
  const rough = noise2(q.mul(900)).mul(0.6).add(noise2(q.mul(210)).mul(0.7))
  const worn = smoothstep(0.95, 1.45, rough.add(smoothstep(0.005, 0, ends).mul(0.42)).add(smoothstep(0.0035, 0, sides).mul(mix(float(0.40), float(0.16), spine)))).toVar()
  // On the narrow edges of the boards everything is an edge: there it is rubbed evenly.
  cloth = mix(cloth, mix(base, vec3(0.50, 0.45, 0.36), 0.40), mix(worn.mul(0.7), float(0.22), is(part, CLOTH.edge).mul(0.8)))
  const gilt = texture(map, vec2(mix(uv.x.mul(1 - SPINE).add(SPINE), uv.x.clamp(0.01, 0.99).mul(SPINE), spine), uv.y)).r
  const stamped = gilt.mul(max(spine, is(part, CLOTH.board).mul(at.y.oneMinus()))).mul(smoothstep(0.85, 1.35, rough.add(worn)).mul(0.6).oneMinus()).toVar()
  // Gold shines where it throws the light to the eyes.
  const view = normalize(eye.sub(p))
  const shine = max(dot(n, normalize(view.add(from))), 0).pow(22)
  const gold = vec3(0.70, 0.47, 0.17).mul(mix(float(0.75), float(1.25), noise2(q.mul(700))))
  let colour: N = mix(cloth, gold, stamped)
  // Inside the boards lies paper of another colour.
  const end = vec3(0.42, 0.36, 0.28).mul(noise2(q.mul(60)).mul(0.25).add(noise2(q.mul(420)).mul(0.16)).add(0.80))
  const inner = is(part, CLOTH.inside)
  colour = mix(colour, mix(cloth, end, smoothstep(0.006, 0.0066, min(ends, float(size.d).sub(q.x)))), inner).toVar()
  const open = among(p, n).mul(low(p)).mul(at.z).toVar()
  const warm = resting(p, n, at.z)
  const spark = vec3(1.0, 0.72, 0.32).mul(shine).mul(stamped).mul(dot(warm.add(gathered(p, n)), vec3(0.5)).add(0.12))
  material.colorNode = dissolving(there, shelf.lit(colour, n, open).mul(dusk(p)).add(colour.mul(gathered(p, n).mul(max(open, 0.25)).mul(0.5).add(warm))).add(spark))
  return material
}

const paperOf = (shelf: Shelf, there: N, ink: N, high: number) => {
  const material = new MeshBasicNodeMaterial()
  const at = data()
  const uv = attribute('uv', 'vec2')
  const p = positionWorld
  const page = is(at.x, PAPER.page).toVar()
  const edge = is(at.x, PAPER.edge).toVar()
  const single = step(9.5, at.y).mul(page).toVar()
  const id = floor(at.y.sub(single.mul(10)).add(0.5)).toVar()
  const cell = vec2(id.sub(floor(id.div(SHEETS.across)).mul(SHEETS.across)), float(SHEETS.down - 1).sub(floor(id.div(SHEETS.across))))
  const letters = texture(pageMap(), cell.add(uv.clamp(0.004, 0.996)).div(vec2(SHEETS.across, SHEETS.down))).r
  // Old paper: not quite even, browner at its edges, here and there a spot; and never quite flat.
  const q = vec2(uv.x.mul(0.64), uv.y).mul(high).toVar()
  const cloud = noise2(q.mul(26).add(id.mul(7.3))).toVar()
  const fibre = noise2(q.mul(vec2(900, 420))).sub(0.5).mul(visible(0.0011))
  const rim = min(min(uv.y, uv.y.oneMinus()).mul(high), min(uv.x, uv.x.oneMinus()).mul(high * 0.64))
  const spot = smoothstep(0.86, 0.97, noise2(q.mul(150).add(id.mul(3.1)))).mul(smoothstep(0.45, 0.8, cloud))
  let paper: N = vec3(0.80, 0.725, 0.575).mul(cloud.mul(0.09).add(fibre.mul(0.07)).add(0.93))
  paper = mix(paper, vec3(0.66, 0.52, 0.34), smoothstep(0.014, 0, rim.add(cloud.mul(0.006))).mul(0.30).add(spot.mul(0.16)))
  const black = smoothstep(0.02, 0.60, letters).mul(ink).mul(step(id, 8.5)).mul(noise2(q.mul(1100)).mul(0.14).add(0.86))
  const printed = mix(paper, vec3(0.040, 0.034, 0.030), black.mul(0.97))
  // The cut: leaves in groups, some a little forward; each line runs along it with a slight wave.
  const deep = uv.y.add(noise2(vec2(uv.x.mul(30), 3)).mul(0.0005))
  const lines = noise2(vec2(deep.mul(1400), uv.x.mul(9))).mul(0.55).add(noise2(vec2(deep.mul(3600).add(5), uv.x.mul(16))).mul(0.45).mul(visible(0.0006))).toVar()
  const cut = vec3(0.70, 0.60, 0.44).mul(smoothstep(0.12, 0.75, lines).mul(0.62).add(0.36))
  const band = mix(vec3(0.42, 0.07, 0.06), vec3(0.72, 0.64, 0.48), step(0, sin(uv.x.mul(4200))))
  const colour = mix(mix(band, cut, edge), printed, page).toVar()
  const waves = vec3(noise2(q.mul(vec2(34, 16)).add(id)).sub(0.5).mul(0.10), noise2(q.mul(vec2(15, 30)).add(20).add(id)).sub(0.5).mul(0.10), 0).mul(page)
  const n = facing().add(waves).normalize().toVar()
  // Paper lights paper: in the fold it is never quite dark.
  const sky = at.z.mul(0.76).add(0.24)
  const open = sky.mul(among(p, n)).mul(mix(low(p), float(1), page.mul(0.5))).toVar()
  const light = resting(p, n, at.w.mul(0.86).add(0.14)).add(through(p, n).mul(single)).add(gathered(p, n).mul(step(open, 0.9)).mul(edge).mul(0.5))
  material.colorNode = dissolving(there, shelf.lit(colour, n, open).mul(dusk(p)).add(colour.mul(light)))
  return material
}

const nothing: Printed = { words: [], pages: 2, fill: [2, 3] }

const One = ({ i, light }: { i: number; light: Light }) => {
  const book = BOOKS[i] as Book
  const shelf = useShelf(light)
  const { body, cloth, paper, there, ink } = useMemo(() => {
    const size = spotOf(book)
    const body = new Body(size)
    const there = uniform(1)
    const ink = uniform(1)
    return { body, there, ink, cloth: clothOf(book, shelf, there, size), paper: paperOf(shelf, there, ink, body.high) }
  }, [book, shelf])
  const group = useRef<Group>(null)
  const printed = useRef(nothing)
  useFrame(() => {
    if (!group.current) return
    const mine = reading.chosen === i
    const way = mine ? bookTides.open.raw : 0
    if (mine && printed.current === nothing) {
      // Only one book is open at a time, so they share one sheet of print.
      printed.current = print(book, body.wide, body.high)
      reading.printed = printed.current
    } else if (!mine) printed.current = nothing
    // Where less motion is asked for, nothing flies: the book dissolves in the row and is there again, open.
    const still = stage.calm < 1
    const gone = still ? Math.round(way) : way
    there.value = still ? Math.min(1, Math.abs(way * 2 - 1) * 1.6) + 0.001 : 2
    const spread = mine ? reading.spread : 0
    // There the print fades over instead of a leaf that turns.
    const turning = spread - Math.floor(spread)
    ink.value = still && turning ? Math.abs(turning * 2 - 1) : 1
    const foot = body.place(group.current, spotOf(book).x, reading.out[i] as number, { gone, spread: still ? Math.round(spread) : spread, fill: printed.current.fill })
    ;(feet[i] as Vector4).set(...foot)
    if (!mine) return
    const time = gone * WAY
    const k = Math.min(1, Math.max(0, (time - 2.1) / 1.4))
    standing.value = landed.value = k * k * (3 - 2 * k)
    const word = printed.current.words[reading.word]
    const to = word ? { x: 0.42 + (word.page % 2 ? word.u : word.u - 1) * body.wide, y: row.board + word.v * body.high * 0.95 } : { x: 0.40, y: 0.56 }
    const at = glance.value as Vector3
    at.x += (to.x - at.x) * 0.03
    at.y += (to.y - at.y) * 0.03
  })
  return (
    <group ref={group}>
      <mesh geometry={body.binding.geometry} material={cloth} renderOrder={-1} frustumCulled={false} />
      <mesh geometry={body.paper.geometry} material={paper} renderOrder={-1} frustumCulled={false} />
    </group>
  )
}

export const Books = ({ light }: { light: Light }) => {
  const shelf = useShelf(light)
  const volumes = useVolumes(corner)
  const material = useMemo(() => {
    const m = new MeshBasicNodeMaterial({ side: 2 })
    const dir = directionTo(positionWorld)
    m.colorNode = shelf.row.seen(dir).mul(dusk(positionWorld)).add(shelf.row.albedo(dir).max(0.02).mul(gathered(positionWorld, normalWorld)))
    return m
  }, [shelf])
  useFrame(() => {
    if (reading.chosen < 0) standing.value = landed.value = 0
  })
  return (
    <>
      <mesh geometry={volumes} material={material} renderOrder={-1} frustumCulled={false} />
      {BOOKS.map((b, i) => (
        <One key={b.name} i={i} light={light} />
      ))}
    </>
  )
}

/** Where the old row stood in the geometry of the room. */
export const oldRow = (x: number, y: number, z: number): boolean => x > 0.08 && x < 0.62 && y > 0.4445 && y < 0.68 && z > -3.7 && z < -3.49
