/** A text laid out for the wall and cut into pieces a voice can say: where each word stands, and when it is spoken. */
import type { Book } from './texts.ts'

export interface Word {
  text: string
  line: number
  /** From the start of its line, in metres on the wall. */
  from: number
  to: number
  /** The utterance it belongs to, and where it begins in it. */
  part: number
  at: number
  /** Seconds it takes when nobody tells, with the breath after it. */
  time: number
}
export interface Script {
  lines: string[]
  words: Word[]
  /** First and last word of each utterance. */
  parts: { first: number; last: number }[]
}

/** Chrome ends utterances of some voices after about 15 seconds; this many characters take less than ten. */
const LONGEST = 120

const breath = (word: string, lineEnds: boolean): number =>
  /[.!?:]["“”]?$|–\.?$|—$/.test(word) ? 0.55 : /[,;]["“”]?$/.test(word) ? 0.28 : lineEnds ? 0.16 : 0.03

/** `wide` measures words in metres, `room` is how long a line may be. */
export const layOut = (book: Book, wide: (text: string) => number, room: number): Script => {
  const lines: string[] = []
  const words: Word[] = []
  const parts: Script['parts'] = []
  const gap = wide('a b') - wide('ab')
  for (const piece of book.pieces) {
    if (lines.length) lines.push('')
    for (const [i, verse] of [piece.title, '', ...piece.text.split('\n')].entries()) {
      let x = 0
      let line = lines.push('') - 1
      const said = verse.split(' ').filter(Boolean)
      said.forEach((text, k) => {
        const w = wide(text)
        if (x > 0 && x + w > room) {
          line = lines.push('') - 1
          x = 0
        }
        lines[line] = lines[line] ? `${lines[line]} ${text}` : text
        // A bare dash is no word, but a breath.
        const voiced = /[\p{L}\d]/u.test(text)
        const last = k === said.length - 1
        words.push({ text, line, from: x, to: x + w, part: -1, at: 0, time: (voiced ? 0.1 + text.length * 0.066 : 0) + (i === 0 ? 0.7 : breath(text, last)) })
        x += w + gap
      })
    }
  }
  // Sentence by sentence; a long one is parted at a comma, or else between two words.
  let first = 0
  const close = (last: number) => {
    let at = 0
    for (let i = first; i <= last; i++) {
      const w = words[i] as Word
      w.part = parts.length
      w.at = at
      at += w.text.length + 1
    }
    parts.push({ first, last })
    first = last + 1
  }
  const long = (from: number, to: number) => words.slice(from, to + 1).reduce((n, w) => n + w.text.length + 1, 0)
  words.forEach((w, i) => {
    const next = words[i + 1]
    const pause = w.time >= 0.5 && /[.!?“]$/.test(w.text)
    // The gap before the next line that is not a sentence's own: a title or a stanza.
    const apart = !next || (next.line - w.line > 1)
    if (pause || apart) {
      while (long(first, i) > LONGEST) {
        let cut = -1
        for (let j = first; j < i && long(first, j) <= LONGEST; j++) if (/[,;:]["“”]?$/.test((words[j] as Word).text)) cut = j
        if (cut < 0) for (let j = first; j < i && long(first, j) <= LONGEST; j++) cut = j
        close(cut)
      }
      close(i)
    }
  })
  return { lines, words, parts }
}

/** What the voice gets: the words from `from` to the end of their part. */
export const spoken = (s: Script, from: number): string => {
  const part = s.parts[(s.words[from] as Word).part] as Script['parts'][number]
  return s.words.slice(from, part.last + 1).map((w) => w.text).join(' ')
}

/** The word a voice is at. It may tell the end of one word or the start of the next: both mean the next. */
export const wordAt = (s: Script, from: number, char: number): number => {
  const start = (s.words[from] as Word).at
  const part = s.parts[(s.words[from] as Word).part] as Script['parts'][number]
  let i = from
  while (i < part.last && (s.words[i] as Word).at + (s.words[i] as Word).text.length - start <= char) i++
  return i
}
