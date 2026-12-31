/**
 * Sketch B, "Licht": an ordinary bright room. The assistant is a patch of living light, as sun thrown back by water.
 * It gathers into the day, a clear stream above the table; the words are shadows in the sun.
 */
import { Rain } from '../parts/Rain.tsx'
import { Beam, Cloud, CLOUD, Dust } from '../licht/Air.tsx'
import { Bow } from '../licht/Bow.tsx'
import { DEPTH, HEIGHT, RAIN } from '../licht/day.ts'
import { glow, shade } from '../licht/marks.ts'
import { Picture } from '../licht/Picture.tsx'
import { LEVELS, type Quality } from '../licht/quality.ts'
import { Stream } from '../licht/Stream.tsx'
import { useLight } from '../room/light.ts'
import { Room } from '../room/Room.tsx'

const cloudy: [number, number] = [0.125, 0.07]

const Licht = ({ quality = 'high' }: { quality?: Quality }) => {
  const light = useLight('b')
  const { beam, dust, march } = LEVELS[quality]
  return (
    <>
      <Room look="b" shade={shade} glow={glow} />
      <Stream light={light} steps={march} />
      <Rain x={RAIN} z={DEPTH} top={CLOUD} fall={CLOUD - HEIGHT - 0.045} wide={cloudy} count={110} strength={0.7} solid />
      <Cloud />
      <Bow />
      {beam > 0 && <Beam steps={beam} />}
      {dust > 0 && <Dust count={dust} />}
      <Picture quality={quality} />
    </>
  )
}
export default Licht
