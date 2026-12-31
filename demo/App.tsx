import { useId, useState, type FormEvent } from 'react'
import { BiomeStage, Membrane, Seed, type Light } from '../src/index.ts'
import { FrameTime } from './FrameTime.tsx'

const query = new URLSearchParams(location.search)

const wanted = query.get('quality')
const quality = wanted === 'high' || wanted === 'medium' || wanted === 'low' ? wanted : 'auto'

const plants = [
  { name: 'Fern by the window', short: 'fern', tag: 'Cell 014 / 21.4 °C / 0.31 bar', note: 'Two new fronds since Tuesday, still rolled up. The soil is dry two fingers deep.' },
  { name: 'Basil on the sill', short: 'basil', tag: 'Cell 022 / 19.8 °C / 0.27 bar', note: 'Leaning towards the glass.' },
] as const

const amounts = ['A sip', 'A glass', 'A good soak'] as const

const Watering = ({ plant, onDone, onCancel }: { plant: string; onDone: (amount: string) => void; onCancel: () => void }) => {
  const name = useId()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onDone(String(new FormData(e.currentTarget).get(name)))
  }
  return (
    <form className="watering" onSubmit={submit}>
      <fieldset>
        <legend>How much for the {plant}?</legend>
        {amounts.map((amount) => (
          <label key={amount} className="choice">
            <input className="biome-valve" type="radio" name={name} value={amount} defaultChecked={amount === amounts[1]} />
            {amount}
          </label>
        ))}
      </fieldset>
      <div className="actions">
        <button type="submit" className="biome-action biome-action--lit">
          Water it
        </button>
        <button type="button" className="biome-action" onClick={onCancel}>
          Not now
        </button>
      </div>
    </form>
  )
}

export const App = () => {
  const [light, setLight] = useState<Light>(query.get('light') === 'dusk' ? 'dusk' : 'daylight')
  const [timing, setTiming] = useState(query.has('timing'))
  const [chosen, setChosen] = useState<string | null>(plants[0].short)
  const [news, setNews] = useState('')
  const plant = chosen ?? plants[0].short

  return (
    <BiomeStage light={light} forceWebGL={query.get('renderer') === 'webgl'} quality={quality}>
      <main className="garden">
        <header>
          <div>
            <h1>What needs you today</h1>
            <p className="biome-tag" aria-hidden="true">
              Ward 3 &nbsp;/&nbsp; 2 of 40 awake &nbsp;/&nbsp; cycle 7,304
            </p>
          </div>
          <div className="settings">
            <label>
              <input className="biome-valve" type="checkbox" checked={light === 'dusk'} onChange={(e) => setLight(e.target.checked ? 'dusk' : 'daylight')} />
              Dusk
            </label>
            <label>
              <input className="biome-valve" type="checkbox" checked={timing} onChange={(e) => setTiming(e.target.checked)} />
              Frame time
            </label>
          </div>
        </header>

        <div className="plants">
          {plants.map(({ name, short, tag, note }) => (
            <Membrane
              key={short}
              label={name}
              selected={chosen === short}
              onSelect={() => setChosen((c) => (c === short ? null : short))}
              onDismiss={() => setChosen((c) => (c === short ? null : c))}
            >
              <p className="biome-tag" aria-hidden="true">
                {tag}
              </p>
              <h2>{name}</h2>
              <p>{note}</p>
              <p className="mark">{chosen === short ? 'In your care now' : 'Choose to care for it'}</p>
            </Membrane>
          ))}
        </div>

        <div className="bed">
          <Seed label={`Water the ${plant}`} onOpenChange={(open) => open && setNews('')}>
            {({ fold }) => (
              <Watering
                plant={plant}
                onDone={(amount) => {
                  setNews(`${amount} for the ${plant}. Thank you.`)
                  fold()
                }}
                onCancel={fold}
              />
            )}
          </Seed>
          <p role="status" className="news">
            {news}
          </p>
        </div>
        {timing && <FrameTime />}
      </main>
    </BiomeStage>
  )
}
