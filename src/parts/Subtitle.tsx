/** What is said, as a film shows it: at the lower edge of the picture, without any ground. */
import { MathUtils, Vector3 } from 'three/webgpu'
import type { N } from '../tsl.ts'
import { eyes } from './eyes.ts'
import { Word } from './Word.tsx'

const at = new Vector3()

export const Subtitle = ({ text, font, colour, shown, height = -0.87, halo = 0 }: { text: string; font: string; colour: N; shown: N; height?: number; halo?: number }) => (
  <Word
    text={text}
    font={font}
    size={0.095}
    position={[0, 0, 0]}
    colour={colour}
    shown={shown}
    halo={halo}
    onFrame={(mesh) => {
      const camera = eyes.camera
      if (!camera) return
      const k = Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.3
      mesh.position.copy(camera.localToWorld(at.set(0, height * k, -0.3)))
      mesh.scale.setScalar(k)
    }}
  />
)



