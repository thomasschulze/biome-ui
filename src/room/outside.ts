/** The land outside the window of B, and how far away everything in it is. Made by scripts/room/land.py. */
import { useLoader } from '@react-three/fiber'
import { ClampToEdgeWrapping, LinearMipmapLinearFilter, NoColorSpace, TextureLoader, type Texture } from 'three/webgpu'

export const useLand = (): Texture[] => {
  const base = import.meta.env.BASE_URL
  const maps = useLoader(TextureLoader, ['land', 'far'].map((n) => `${base}room/b_${n}.webp`)) as Texture[]
  for (const m of maps) {
    m.colorSpace = NoColorSpace
    m.wrapS = m.wrapT = ClampToEdgeWrapping
    m.minFilter = LinearMipmapLinearFilter
  }
  return maps
}
