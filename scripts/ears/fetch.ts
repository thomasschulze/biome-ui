/**
 * Fetches what the ears need into public/ears/ (not in the repository, 35 MB): the recogniser TinyASR with its model for
 * French and German, and the voice detector Silero VAD, all from one fixed version, each checked by its SHA-256.
 *
 * node scripts/ears/fetch.ts [folder with the files already downloaded]
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { WEIGHTS } from '../../src/ears/voice.ts'

const VERSION = '82df8aaa266baacd80f54f80459028dd24e55b31'
const FROM = `https://raw.githubusercontent.com/dkaraush/tinyasr/${VERSION}/`
const FILES = {
  'models/fr-de.tzf.gz': 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226',
  'models/silero_vad.onnx.gz': '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  'web/tinyasr.wasm': 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7',
  'web/tinyasr-relaxed.wasm': '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d',
}
const TO = new URL('../../public/ears/', import.meta.url)
const local = process.argv[2]
const hash = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

const get = async (path: keyof typeof FILES): Promise<Uint8Array> => {
  const name = path.slice(path.indexOf('/') + 1)
  let data: Uint8Array
  if (local && existsSync(`${local}/${name}`)) data = await readFile(`${local}/${name}`)
  else {
    const answer = await fetch(FROM + path)
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`)
    data = new Uint8Array(await answer.arrayBuffer())
  }
  if (hash(data) !== FILES[path]) throw new Error(`${path} is not the file it should be: ${hash(data)}`)
  return data
}

/** Just enough of protobuf to find every tensor of an ONNX file by its name, also in the branches of an If. */
const tensors = (file: Uint8Array): Map<string, Uint8Array> => {
  const found = new Map<string, Uint8Array>()
  const fields = function* (b: Uint8Array): Generator<[number, Uint8Array]> {
    let i = 0
    const number = () => {
      let v = 0
      for (let shift = 1; ; shift *= 128) {
        const c = b[i++] as number
        v += (c & 127) * shift
        if (c < 128) return v
      }
    }
    while (i < b.length) {
      const key = number()
      const kind = key & 7
      if (kind === 0) number()
      else if (kind === 2) {
        const size = number()
        yield [Math.floor(key / 8), b.subarray(i, (i += size))]
      } else i += kind === 1 ? 8 : 4
    }
  }
  const text = (b: Uint8Array) => new TextDecoder().decode(b)
  const raw = (b: Uint8Array): [string, Uint8Array] => {
    const all = [...fields(b)]
    const at = (n: number) => all.find(([k]) => k === n)?.[1] ?? new Uint8Array()
    const data = at(9)
    return [text(at(8)), data.length ? data : at(4)]
  }
  const graph = (b: Uint8Array): void => {
    for (const [n, v] of fields(b)) {
      if (n === 5) found.set(...raw(v))
      if (n !== 1) continue
      let out = ''
      for (const [k, part] of fields(v)) {
        if (k === 2) out ||= text(part)
        if (k !== 5) continue
        for (const [a, value] of fields(part)) {
          if (a === 5) found.set(out, raw(value)[1])
          if (a === 6) graph(value)
        }
      }
    }
  }
  for (const [n, v] of fields(file)) if (n === 7) graph(v)
  return found
}

await mkdir(TO, { recursive: true })
await writeFile(new URL('fr-de.tzf.gz', TO), await get('models/fr-de.tzf.gz'))
for (const name of ['tinyasr.wasm', 'tinyasr-relaxed.wasm'] as const) await writeFile(new URL(name, TO), await get(`web/${name}`))

const all = tensors(gunzipSync(await get('models/silero_vad.onnx.gz')))
const names: Record<string, string> = {
  spectrum: 'stft.forward_basis_buffer',
  input: 'decoder.rnn.weight_ih',
  state: 'decoder.rnn.weight_hh',
  inputBias: 'decoder.rnn.bias_ih',
  stateBias: 'decoder.rnn.bias_hh',
  out: 'decoder.decoder.2.weight',
  outBias: 'decoder.decoder.2.bias',
  ...Object.fromEntries([0, 1, 2, 3].flatMap((i) => [[`layer${i}`, `encoder.${i}.reparam_conv.weight`], [`bias${i}`, `encoder.${i}.reparam_conv.bias`]])),
}
const parts = Object.entries(WEIGHTS).map(([part, size]) => {
  const name = names[part] as string
  const data = all.get(`16k/${name}`) ?? all.get(`If_0_then_branch__Inline_0__${name}`)
  if (data?.length !== size * 4) throw new Error(`${name}: ${data?.length} bytes instead of ${size * 4}`)
  return data
})
await writeFile(new URL('voice.bin', TO), Buffer.concat(parts))
console.log('public/ears/ is complete.')
