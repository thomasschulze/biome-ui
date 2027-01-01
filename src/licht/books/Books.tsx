/** The row on the sideboard: sixteen volumes that stay, and our four that come out, open and go back. */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { CanvasTexture, Color, LinearMipmapLinearFilter, MathUtils, MeshBasicNodeMaterial, NoColorSpace, Vector3, type Mesh, type Vector4 } from 'three/webgpu'
import { directionTo, type Light } from '../../room/light.ts'
import { landed, useShelf, useVolumes } from '../../room/shelf.ts'
import { hash21, noise2, T, type N } from '../../tsl.ts'
import { stage } from '../director.ts'
import { Body, PART } from './pose.ts'
import { bookTides, reading, spotOf } from './reading.ts'
import row from './row.json'
import { BOOKS, type Book } from './texts.ts'
import { dusk, feet, gathered } from './wall.ts'

const { positionWorld, positionLocal, normalWorld, attribute, varying, modelWorldMatrix, vec2, vec3, vec4, float, mix, smoothstep, texture, step, uniform, Fn, Discard, screenCoordinate, dot, sin, abs, max } = T

const corner = new Vector3(row.left, row.board, row.front)
const PAGE = 512
const HIGH = 768
const SPINE = 128

/** Both open pages and, beside them, the spine: where there is ink or gold. */
const print = (book: Book): CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = PAGE * 2 + SPINE
  canvas.height = HIGH
  const g = canvas.getContext('2d') as CanvasRenderingContext2D
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, HIGH)
  g.fillStyle = '#fff'
  const body = '400 20px Newsreader'
  let page = 0
  let y = 96
  const margin = 46
  const flow = (text: string, font: string, high: number) => {
    g.font = font
    let line = ''
    const put = () => {
      if (y > HIGH - 70 && page === 0) {
        page = 1
        y = 76
      }
      if (y <= HIGH - 70) g.fillText(line, page * PAGE + margin, y)
      y += high
      line = ''
    }
    for (const word of text.split(' ')) {
      const longer = line ? `${line} ${word}` : word
      if (line && g.measureText(longer).width > PAGE - margin * 2) {
        put()
        line = word
      } else line = longer
    }
    put()
  }
  for (const [i, piece] of book.pieces.entries()) {
    if (i) {
      page = 1
      y = 96
    }
    flow(piece.title, '400 34px Newsreader', 52)
    for (const verse of piece.text.split('\n')) {
      if (verse) flow(verse, body, 26)
      else y += 14
    }
  }
  const { h } = spotOf(book)
  const scale = HIGH / h
  const across = SPINE / spotOf(book).t
  for (const at of [0.012, 0.016, h - 0.014, h - 0.018]) g.fillRect(PAGE * 2, HIGH - at * scale, SPINE, 0.0009 * scale)
  // Read from below, as German spines are. Letters are as wide as high on the book, not on this picture.
  g.save()
  g.translate(PAGE * 2 + SPINE / 2, HIGH / 2)
  g.rotate(-Math.PI / 2)
  g.scale(1, across / scale)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const size = Math.min(0.0125, spotOf(book).t * 0.5) * scale
  g.font = `500 ${size}px "Hanken Grotesk"`
  g.fillText(book.title === book.short ? book.title : `${book.short}   ·   ${book.title}`, 0, 0, (h - 0.045) * scale)
  g.restore()
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 8
  return map
}

const One = ({ i, light }: { i: number; light: Light }) => {
  const book = BOOKS[i] as Book
  const shelf = useShelf(light)
  const { body, material, opened, there } = useMemo(() => {
    const body = new Body(spotOf(book))
    const opened = uniform(0)
    const there = uniform(1)
    const map = print(book)
    const material = new MeshBasicNodeMaterial({ side: 2 })
    const part = attribute('part', 'float')
    const uv = attribute('uv', 'vec2')
    const is = (k: number): N => step(abs(part.sub(k)), 0.5)
    // Seen from both sides, but lit as the side it was made for.
    const n = varying(modelWorldMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz).normalize().toVar()
    const p = positionWorld
    const q = positionLocal
    const weave = sin(q.x.add(q.z).mul(5200)).mul(sin(q.y.mul(5200))).mul(0.05).add(noise2(vec2(q.x.add(q.z), q.y).mul(900)).mul(0.14)).add(noise2(vec2(q.x.sub(q.z), q.y).mul(60)).mul(0.14)).add(0.80)
    const cloth = vec3(uniform(new Color(book.cloth))).mul(weave)
    const pages = float(PAGE * 2).div(PAGE * 2 + SPINE)
    const printed = texture(map, vec2(mix(uv.x.mul(pages), pages.add(uv.x.mul(pages.oneMinus())), is(PART.spine)), uv.y)).r.toVar()
    const paper = vec3(0.84, 0.79, 0.68)
    const page = mix(paper, vec3(0.09, 0.08, 0.075), printed.mul(0.92))
    // The cut of many leaves: fine uneven lines along them.
    const edge = paper.mul(noise2(vec2(uv.y.mul(24), 3)).mul(0.25).add(0.68))
    let colour: N = cloth
    colour = mix(colour, page, is(PART.page))
    colour = mix(colour, edge, is(PART.edge))
    colour = mix(colour, mix(cloth, vec3(0.78, 0.60, 0.30), printed), is(PART.spine))
    colour = mix(colour, cloth, is(PART.inside))
    colour = colour.toVar()
    // Light that reaches it: less between its neighbours, in the fold, and close to the board.
    const among = smoothstep(0.004, -0.02, p.z.sub(row.front)).mul(step(0.5, abs(n.x)))
    const fold = mix(float(1), mix(float(0.34), float(1), smoothstep(0, 0.34, abs(uv.x.sub(0.5)).mul(2))), is(PART.page).mul(opened))
    const low = mix(float(0.62), float(1), smoothstep(0, 0.03, p.y.sub(row.board)))
    const open = among.mul(0.92).oneMinus().mul(fold).mul(low)
    const seen = shelf.lit(colour, n, open).mul(dusk(p))
    const whole = seen.add(mix(colour, vec3(dot(colour, vec3(0.3, 0.6, 0.1))), 0.35).mul(gathered(p, n)).mul(max(open, 0.25)))
    material.colorNode = Fn(() => {
      Discard(hash21(screenCoordinate.xy).greaterThan(there))
      return whole
    })()
    return { body, material, opened, there }
  }, [book, shelf])
  const mesh = useRef<Mesh>(null)
  useFrame(() => {
    if (!mesh.current) return
    const way = reading.chosen === i ? bookTides.open.raw : 0
    // Where less motion is asked for, nothing flies: the book dissolves in the row and is there again, open.
    const still = stage.calm < 1
    const gone = still ? Math.round(way) : way
    there.value = still ? Math.min(1, Math.abs(way * 2 - 1) * 1.6) + 0.001 : 2
    const out = reading.out[i] as number
    body.place(mesh.current, spotOf(book).x, out, gone)
    opened.value = Math.max(0, gone * 2 - 1)
    const { position } = mesh.current
    ;(feet[i] as Vector4).set(position.x, MathUtils.lerp(spotOf(book).t / 2, 0.132, opened.value as number), Math.min(0.07, position.z - row.front), position.y - row.board)
    if (reading.chosen < 0) landed.value = 0
  })
  return <mesh ref={mesh} geometry={body.geometry} material={material} renderOrder={-1} frustumCulled={false} />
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
