/**
 * Finds out where somebody speaks. `Detector` tells for each block of sound how likely it holds a voice; it computes the
 * network of Silero VAD (v5/v6, 16 kHz) in plain numbers, as that is little work and needs no other library. `Sentences`
 * cuts the stream into sentences by its answers.
 */
export const RATE = 16_000
/** Samples of one block: 32 ms. */
export const BLOCK = 512

const BEFORE = 64
const BINS = 129
const KEPT = 128
/** In and out channels and the step of the four layers that follow the spectrum. */
const LAYERS = [
  [BINS, 128, 1],
  [128, 64, 2],
  [64, 64, 2],
  [64, 128, 1],
] as const

/** The sizes of the weights in their file, one after the other, as `scripts/ears/fetch.ts` writes them. */
export const WEIGHTS = {
  spectrum: 2 * BINS * 256,
  ...Object.fromEntries(LAYERS.flatMap(([from, to], i) => [[`layer${i}`, from * to * 3], [`bias${i}`, to]])),
  input: 4 * KEPT * KEPT,
  state: 4 * KEPT * KEPT,
  inputBias: 4 * KEPT,
  stateBias: 4 * KEPT,
  out: KEPT,
  outBias: 1,
} as Record<string, number>

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

export class Detector {
  private readonly w: Record<string, Float32Array> = {}
  private readonly h = new Float32Array(KEPT)
  private readonly c = new Float32Array(KEPT)
  private readonly sound = new Float32Array(BEFORE + BLOCK + 64)

  constructor(file: ArrayBuffer) {
    let at = 0
    for (const [name, size] of Object.entries(WEIGHTS)) {
      this.w[name] = new Float32Array(file, at, size)
      at += size * 4
    }
    if (at !== file.byteLength) throw new Error('The weights of the voice detector do not fit.')
  }

  reset(): void {
    this.h.fill(0)
    this.c.fill(0)
    this.sound.fill(0)
  }

  /** How likely the next block holds a voice, 0 to 1. */
  hear(block: Float32Array): number {
    const { sound, w, h, c } = this
    sound.set(block, BEFORE)
    const end = BEFORE + BLOCK
    for (let i = 0; i < 64; i++) sound[end + i] = sound[end - 2 - i] as number
    // Four overlapping pieces of 16 ms, each as the strength of its frequencies.
    let frames = 4
    let x = new Float32Array(frames * BINS)
    const s = w['spectrum'] as Float32Array
    for (let t = 0; t < frames; t++) {
      for (let k = 0; k < BINS; k++) {
        let re = 0
        let im = 0
        for (let i = 0; i < 256; i++) {
          const v = sound[t * 128 + i] as number
          re += v * (s[k * 256 + i] as number)
          im += v * (s[(BINS + k) * 256 + i] as number)
        }
        x[t * BINS + k] = Math.hypot(re, im)
      }
    }
    sound.copyWithin(0, BLOCK, end)
    for (const [l, [from, to, step]] of LAYERS.entries()) {
      const weight = w[`layer${l}`] as Float32Array
      const bias = w[`bias${l}`] as Float32Array
      const next = Math.floor((frames - 1) / step) + 1
      const y = new Float32Array(next * to)
      for (let t = 0; t < next; t++) {
        for (let o = 0; o < to; o++) {
          let sum = bias[o] as number
          for (let j = 0; j < 3; j++) {
            const at = t * step + j - 1
            if (at < 0 || at >= frames) continue
            for (let i = 0; i < from; i++) sum += (x[at * from + i] as number) * (weight[(o * from + i) * 3 + j] as number)
          }
          y[t * to + o] = Math.max(0, sum)
        }
      }
      x = y
      frames = next
    }
    // What was heard before is kept in a cell with gates.
    const gate = new Float32Array(4 * KEPT)
    const [wi, wh, bi, bh] = [w['input'], w['state'], w['inputBias'], w['stateBias']] as [Float32Array, Float32Array, Float32Array, Float32Array]
    for (let g = 0; g < gate.length; g++) {
      let sum = (bi[g] as number) + (bh[g] as number)
      for (let i = 0; i < KEPT; i++) sum += (wi[g * KEPT + i] as number) * (x[i] as number) + (wh[g * KEPT + i] as number) * (h[i] as number)
      gate[g] = sum
    }
    const out = w['out'] as Float32Array
    let sum = (w['outBias'] as Float32Array)[0] as number
    for (let i = 0; i < KEPT; i++) {
      c[i] = sigmoid(gate[KEPT + i] as number) * (c[i] as number) + sigmoid(gate[i] as number) * Math.tanh(gate[2 * KEPT + i] as number)
      h[i] = sigmoid(gate[3 * KEPT + i] as number) * Math.tanh(c[i] as number)
      sum += Math.max(0, h[i] as number) * (out[i] as number)
    }
    return sigmoid(sum)
  }
}

/** Blocks: speech has begun after this many, and a sentence has ended after this many without. */
const BEGINS = 3
/** Blocks of sound kept from before it was noticed: 0.32 s. */
const LEAD = 10
/** The longest sentence: 12 s. Nobody asks a room for something in more. */
const LONGEST = 375

export type Step = 'quiet' | 'begins' | 'speaks' | 'ends'

/** Cuts sentences out of the stream. `sound` is the one that is being said. */
export class Sentences {
  speaking = false
  /** Blocks since the last one with a voice. */
  silent = 0
  /** How long the silence after a sentence has to be, in blocks. */
  readonly patience: number
  private lead: Float32Array[] = []
  private blocks: Float32Array[] = []
  private run = 0

  constructor(patience = 17) {
    this.patience = patience
  }

  push(block: Float32Array, voice: number): Step {
    if (!this.speaking) {
      this.lead.push(block)
      if (this.lead.length > LEAD + BEGINS) this.lead.shift()
      this.run = voice > 0.5 ? this.run + 1 : 0
      if (this.run < BEGINS) return 'quiet'
      this.speaking = true
      this.silent = 0
      this.blocks = this.lead
      this.lead = []
      return 'begins'
    }
    this.blocks.push(block)
    // It takes less to go on speaking than to begin.
    this.silent = voice > 0.35 ? 0 : this.silent + 1
    if (this.silent < this.patience && this.blocks.length < LONGEST) return 'speaks'
    this.speaking = false
    this.run = 0
    return 'ends'
  }

  /** The sentence so far. */
  get sound(): Float32Array {
    const all = new Float32Array(this.blocks.length * BLOCK)
    this.blocks.forEach((b, i) => all.set(b, i * BLOCK))
    return all
  }

  reset(): void {
    this.speaking = false
    this.run = this.silent = 0
    this.lead = []
    this.blocks = []
  }
}
