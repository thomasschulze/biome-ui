/**
 * What the recorded voice has to say: the texts of the books cut into pieces of a few breaths, each word as it is spoken next
 * to the word as it is printed. The words are those of `layOut`, so their numbers are the ones the reading counts with.
 *
 * node scripts/voice/texts.ts > <folder>/texts.json
 */
import { layOut } from '../../src/licht/books/script.ts'
import { BOOKS } from '../../src/licht/books/texts.ts'

/** Old spelling a voice of today stumbles over. */
const TODAY: [RegExp, string][] = [
  [/aß$/, 'ass'],
  [/^Aehren/, 'Ähren'],
  [/^gieng/, 'ging'],
  [/^gieb/, 'gib'],
  [/^that/, 'tat'],
  [/haler/, 'aler'],
  [/küßt/, 'küsst'],
  [/müßt’/, 'müsst'],
  [/gräßlich/, 'grässlich'],
  [/^dirs/, 'dir’s'],
  [/[„“”]/g, ''],
]
/** Words it reads wrongly: an English th, Berge-schang, a dark or a swallowed o. */
const SOUNDS: [RegExp, string][] = [
  [/^Panther/, 'Panter'],
  [/^Mondnacht/, 'Mond-Nacht'],
  [/^Bergeshang/, 'Berges-Hang'],
  [/^Mondenschein/, 'Monden-Schein'],
]
/** At the very beginning it takes "Die" for the English word. */
const opening = (say: string[]) => say.map((w, i) => (i ? w : w.replace(/^Die$/, 'Di')))
/** Two words with a breath between them that the old print does not show. */
const BREATHS = ['hatte darin', 'mehr darin', 'Kind das', 'niemand du', 'Tage dränge', 'hat baut', 'ist wird', 'wandern wenn']
/** In characters: a piece of prose, and how much verse is put together. */
const PROSE = 335
const VERSE = 150
/** The shortest rest after a title, a stanza, a sentence and a verse, in seconds. */
const REST = { title: 1, stanza: 0.95, sentence: 0.55, verse: 0.3, piece: 2.2 }

interface Chunk {
  book: string
  /** The numbers of the first and the last word. */
  first: number
  last: number
  say: string[]
  rest: number[]
}

const bare = (word: string) => word.replaceAll(/[^\p{L}]/gu, '')
const chunks: Chunk[] = BOOKS.flatMap((book) => {
  const { words } = layOut(book, (t) => t.length, 1e9)
  const voiced = (i: number) => /[\p{L}\d]/u.test(words[i]?.text ?? '')
  const lineOf = (line: number) => words.filter((w) => w.line === line).map((w) => w.text).join(' ')
  const title = (line: number) => lineOf(line - 1) === '' && lineOf(line + 1) === '' && book.pieces.some((p) => p.title === lineOf(line))
  const say: string[] = []
  const rest: number[] = []
  words.forEach((w, i) => {
    const next = words[i + 1]
    const gap = next ? next.line - w.line : 9
    const ends = /[.!?][“”]?$/.test(w.text)
    rest.push(!next || (gap > 1 && title(next.line)) ? REST.piece : gap > 1 ? (title(w.line) ? REST.title : REST.stanza) : ends ? REST.sentence : gap ? REST.verse : 0)
    let text = voiced(i) ? [...TODAY, ...SOUNDS].reduce((t, [old, now]) => t.replace(old, now), w.text) : ''
    if (text && !/[.,:;!?]$/.test(text)) {
      // A dash is a breath: the word before it gets a comma, or the full stop that follows the dash.
      if (gap > 1) text += title(w.line) ? '.' : ','
      else if (next && !voiced(i + 1)) text += next.text.endsWith('.') || (words[i + 2]?.line ?? 1e9) - next.line > 1 ? '.' : ','
      else if (next?.text.startsWith('„')) text += ':'
      else if (next && BREATHS.includes(`${bare(w.text)} ${bare(next.text)}`)) text += ','
    }
    say.push(text)
  })
  const size = (from: number, to: number) => say.slice(from, to + 1).filter(Boolean).join(' ').length
  /** Where a piece may end: after a stanza or a sentence of prose, never after a title. */
  const ends = words.flatMap((w, i) => ((rest[i] as number) >= (book.name === 'grimm' ? REST.sentence : REST.stanza) && !title(w.line) ? [i] : []))
  const found: Chunk[] = []
  let first = 0
  ends.forEach((end, k) => {
    const next = ends[k + 1]
    const more = next !== undefined && rest[end] !== REST.piece && size(first, next) <= (book.name === 'grimm' ? PROSE : VERSE)
    if (more) return
    found.push({ book: book.name, first, last: end, say: opening(say.slice(first, end + 1)), rest: rest.slice(first, end + 1) })
    first = end + 1
  })
  return found
})
console.log(JSON.stringify(chunks))
