/** A few words in the room. Drawn once with the browser's own type, so umlauts and kerning are right. */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, LinearMipmapLinearFilter, MeshBasicNodeMaterial, NoColorSpace, PlaneGeometry, type Mesh, type Texture } from 'three/webgpu'
import { T, type N } from '../tsl.ts'

const { texture, uv, vec3, float } = T

export interface Lettering {
  map: Texture
  /** Width divided by height of the picture. */
  ratio: number
}

const cache = new Map<string, Lettering>()

/** White letters on black; the lines are centred unless told otherwise. */
export const letter = (text: string, font: string, { spacing = 0, blur = 0, align = 'center' as 'center' | 'left' } = {}): Lettering => {
  const key = [text, font, spacing, blur, align].join('|')
  const known = cache.get(key)
  if (known) return known
  const size = 120
  const lines = text.split('\n')
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d') as CanvasRenderingContext2D
  const set = () => {
    g.font = font.replace('SIZE', `${size}px`)
    g.letterSpacing = `${spacing * size}px`
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillStyle = '#fff'
  }
  set()
  const pad = size * 0.45
  canvas.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width)) + pad * 2)
  canvas.height = Math.ceil(size * 1.2 * lines.length + pad)
  set()
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#fff'
  if (blur) g.filter = `blur(${blur}px)`
  lines.forEach((l, i) => g.fillText(l, align === 'center' ? canvas.width / 2 : pad, pad / 2 + size * (0.6 + 1.2 * i)))
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 8
  const made = { map, ratio: canvas.width / canvas.height }
  cache.set(key, made)
  return made
}

interface Props {
  text: string
  font: string
  spacing?: number
  align?: 'center' | 'left'
  /** Height of one line in metres. */
  size: number
  position: [number, number, number]
  colour: N
  /** 0 to 1, a node. */
  shown: N
  /** Turns to the eyes; else it stands as `rotation` says. */
  facing?: boolean
  rotation?: [number, number, number]
  onFrame?: (mesh: Mesh) => void
  depthTest?: boolean
  /** A soft dark ground around the letters, as strong as this, for places of any brightness. */
  halo?: number
}

export const Word = ({ text, font, spacing = 0, align = 'center', size, position, colour, shown, facing = true, rotation = [0, 0, 0], onFrame, depthTest = false, halo = 0 }: Props) => {
  const mesh = useRef<Mesh>(null)
  const { geometry, material } = useMemo(() => {
    const { map, ratio } = letter(text, font, { spacing, align })
    const height = (size * (1.2 * text.split('\n').length + 0.45)) / 1.2
    const geometry = new PlaneGeometry(height * ratio, height)
    if (align === 'left') geometry.translate((height * ratio) / 2 - (size * 0.45) / 1.2, 0, 0)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest, side: 2 })
    const ink = texture(map, uv()).r
    const ground = halo ? texture(letter(text, font, { spacing, align, blur: 16 }).map, uv()).r.mul(1.7).min(1).mul(halo) : float(0)
    material.colorNode = vec3(colour).mul(ink)
    material.opacityNode = ink.max(ground).mul(float(shown).clamp(0, 1))
    if (!halo) material.colorNode = vec3(colour)
    return { geometry, material }
  }, [text, font, spacing, align, size, colour, shown, depthTest, halo])
  useFrame(({ camera }) => {
    if (!mesh.current) return
    if (facing) mesh.current.quaternion.copy(camera.quaternion)
    onFrame?.(mesh.current)
  })
  return <mesh ref={mesh} geometry={geometry} material={material} position={position} rotation={rotation} renderOrder={20} />
}
