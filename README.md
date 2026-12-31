# biome-ui

An organic component UI system for React Three Fiber, exploring how interfaces could feel in 20 years. It looks like technology
that has grown: living cells of resin, held by bone and worn metal.

Status: step 1 of [the plan](docs/plan.md), a proof with two components.

- **Membrane:** a cell of resin in a grown setting. It shapes itself around its content, leans towards attention and gives way
  under touch.
- **Seed:** a button like a pod with a lit core. It divides like a cell, unfolds into a small task and flows back.

## Run it

Needs Node 24 or newer.

```sh
npm ci
npm run dev
```

Open the address it prints. These can be added to it, as in `?light=dusk&timing`:

| Parameter | Effect |
|---|---|
| `light=dusk` | starts with the dusk theme |
| `renderer=webgl` | uses WebGL2 also where the browser has WebGPU |
| `quality=high`, `medium` or `low` | keeps one level instead of stepping down when frames get slow |
| `timing` | shows renderer, quality and frame time |

**To judge the speed** on a computer, run `npm run build && npm run preview`, open the address with `?timing&quality=high`, and
open and close the Seed. On a 60 Hz screen it holds 60 frames a second if the readout says about 60 fps **and** its p95 stays near
16.7 ms; the median alone hides single long frames. Without `quality=high` the picture may have stepped down to a plainer level,
which the readout names.

## Check it

```sh
npx playwright install chromium   # once
npm run check                     # lint, types, unit tests, build, browser tests
```

The browser tests build the demo and a bench page (`tests/bench`) into `dist-test`, and run each case with WebGPU and with
WebGL2, both drawn in software, so they need no graphics card. They measure the contrast of every text against the pixels really
drawn behind it.

With `npm run preview` running in another terminal:

```sh
node scripts/screenshots.ts http://localhost:4173 test-results/screenshots
node scripts/film.ts http://localhost:4173 test-results/film dusk
```

`film.ts` steps a fixed clock and captures frame after frame as JPEG. It shows the intended speed on any computer, and says nothing
about the frame rate.

## Use it

```tsx
import { BiomeStage, Membrane, Seed } from './src/index.ts'

<BiomeStage light="dusk">
  <Membrane label="Fern by the window" selected={chosen} onSelect={choose} onDismiss={release}>
    <h2>Fern by the window</h2>
  </Membrane>
  <Seed label="Water the fern">{({ fold }) => <WateringForm onDone={fold} />}</Seed>
</BiomeStage>
```

| Folder | Holds |
|---|---|
| `src/components` | the components: HTML, focus, states |
| `src/intents` | pointer, touch and keyboard turned into `focus`, `select` and `dismiss` |
| `src/motion` | springs |
| `src/surface` | the canvas, and how bodies move |
| `src/look` | how it all looks: shape, material, colours |

Without WebGPU and WebGL2, or when the graphics context is lost, CSS draws a plainer version. The same goes for what comes after the
16th body on a stage; a Seed has two.

## Fonts

The demo sets its headings in [Grenze Gotisch](https://github.com/Omnibus-Type/Grenze-Gotisch) by Omnibus-Type, under the
[SIL Open Font License 1.1](public/licences/grenze-gotisch.txt). The library itself brings no font.
