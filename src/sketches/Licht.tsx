/**
 * Sketch B, "Licht": an ordinary bright room. The assistant is a patch of living light, as sun thrown back by water.
 * It gathers into the day, a clear stream above the table; the words are shadows in the sun.
 */
import { Beam, Dust, Noon } from '../licht/Air.tsx'
import { Bow } from '../licht/Bow.tsx'
import { Books, oldRow } from '../licht/books/Books.tsx'
import * as books from '../licht/books/wall.ts'
import * as marks from '../licht/marks.ts'
import { Picture } from '../licht/Picture.tsx'
import { LEVELS, type Quality } from '../licht/quality.ts'
import { Shower, Spots } from '../licht/Shower.tsx'
import { Stream } from '../licht/Stream.tsx'
import { Window } from '../licht/Window.tsx'
import { useLight } from '../room/light.ts'
import { Room, type Place } from '../room/Room.tsx'
import { useShelf } from '../room/shelf.ts'

const shade = (at: Place) => marks.shade(at).mul(books.shade(at))
const glow = (at: Place) => marks.glow(at).add(books.glow(at))

const Licht = ({ quality = 'high' }: { quality?: Quality }) => {
  const light = useLight('b')
  const shelf = useShelf(light)
  const { beam, dust, march, cloud, drops } = LEVELS[quality]
  return (
    <>
      <Room look="b" light={shelf.room} cleared={oldRow} shade={shade} glow={glow} />
      <Window quality={quality} />
      <Books light={light} />
      <Stream light={light} steps={march} />
      <Spots light={light} />
      <Shower light={light} steps={cloud} rate={drops} />
      <Noon />
      <Bow />
      {beam > 0 && <Beam steps={beam} />}
      {dust > 0 && <Dust count={dust} />}
      <Picture quality={quality} />
    </>
  )
}
export default Licht
