/** Arrangements the demo does not have. `?case=` picks one; `window.bench` tells the tests what happened. */
import { useMemo, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BiomeStage, Membrane, Seed } from '../../src/index.ts'
import type { Body } from '../../src/surface/body.ts'
import { StageContext, useStage, type Surface } from '../../src/surface/context.ts'

declare global {
  interface Window {
    bench: { log: string[]; bodies: Body[] }
  }
}

const bench: Window['bench'] = { log: [], bodies: [] }
window.bench = bench
const note = (line: string) => void bench.log.push(line)

/** Lets the tests look at the living state of every body. */
const Watch = ({ children }: { children: ReactNode }) => {
  const stage = useStage()
  const { add } = stage
  const watched = useMemo(
    () => ({
      ...stage,
      add: (surface: Surface) => {
        bench.bodies.push(surface.body)
        const remove = add(surface)
        return () => {
          bench.bodies.splice(bench.bodies.indexOf(surface.body), 1)
          remove()
        }
      },
    }),
    [stage, add],
  )
  return <StageContext value={watched}>{children}</StageContext>
}

const Task = ({ fold, name = 'Task' }: { fold: () => void; name?: string }) => (
  <form
    onSubmit={(e) => {
      e.preventDefault()
      note(`submit ${name}`)
      fold()
    }}
  >
    <input aria-label={name} />
    <button type="submit">Do it</button>
  </form>
)

const cases: Record<string, () => ReactNode> = {
  empty: () => <p>Nothing here</p>,

  nested: () => (
    <Membrane label="Outer" onSelect={() => note('select')} onDismiss={() => note('dismiss')} onIntent={(i) => note(`outer ${i.type}`)}>
      <Seed label="Inner" onOpenChange={(open) => note(open ? 'open' : 'fold')} onIntent={(i) => note(`inner ${i.type}`)}>
        {({ fold }) => (
          <Task fold={fold} />
        )}
      </Seed>
    </Membrane>
  ),

  fold: function Fold() {
    const [folds, setFolds] = useState<(() => void)[]>([])
    return (
      <>
        <button type="button" onClick={() => folds.forEach((fold) => fold())}>
          Fold from outside
        </button>
        <Seed label="Seed" onOpenChange={(open) => note(open ? 'open' : 'fold')}>
          {({ fold }) => (
            <>
              <Task fold={fold} />
              <button type="button" onClick={() => setFolds([fold])}>
                Lend
              </button>
            </>
          )}
        </Seed>
      </>
    )
  },

  late: function Late() {
    const [on, setOn] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOn(true)}>
          Allow
        </button>
        <Membrane label="Late" {...(on && { onSelect: () => note('select') })}>
          <p>Text</p>
        </Membrane>
      </>
    )
  },

  grow: function Grow() {
    const [tall, setTall] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setTall(true)}>
          Grow
        </button>
        <div style={{ height: tall ? 260 : 0 }} />
        <Membrane label="Pushed">
          <p style={{ width: 300, height: 60 }} />
        </Membrane>
      </>
    )
  },

  many: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 20 }}>
      {Array.from({ length: 18 }, (_, i) => (
        <Membrane key={i} label={`Cell ${i + 1}`} onSelect={() => note(`${i + 1}`)}>
          <p>{i + 1}</p>
        </Membrane>
      ))}
    </div>
  ),

  two: function Two() {
    const [there, setThere] = useState(true)
    return (
      <>
        <button type="button" onClick={() => setThere(false)}>
          Remove
        </button>
        {there && <Seed label="First">{({ fold }) => <Task fold={fold} name="One" />}</Seed>}
        <Seed label="Second">{({ fold }) => <Task fold={fold} name="Two" />}</Seed>
      </>
    )
  },
}

const query = new URLSearchParams(location.search)
const Case = cases[query.get('case') ?? ''] ?? (() => null)

const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <BiomeStage forceWebGL={query.get('renderer') === 'webgl'} quality="low">
      <Watch>
        <main style={{ padding: 40, minHeight: 640 }}>
          <Case />
        </main>
      </Watch>
    </BiomeStage>,
  )
