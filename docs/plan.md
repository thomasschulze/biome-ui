# Plan

biome-ui is a component UI system for React Three Fiber that explores how interfaces could feel in 20 years.
It is organic: components behave like living things. They look like technology that has grown instead of being built.

Nobody can prove what interfaces will be like in 2046. The plan starts from what is measurable today and extends it.

## Decisions

- Browser first, XR later.
- React Three Fiber v10 beta, which renders with WebGPU and falls back to WebGL2.
- No `@react-three/uikit`: version 1 stays on WebGLRenderer, WebGPU support is planned for 2.0
  ([issue 275](https://github.com/pmndrs/uikit/issues/275)). Surfaces and layout are our own.
- The style is **grown technology**: living cells, fluid and wax, joined with bone, worn metal, cables and vessels. Everything looks
  handmade, used and wet, never clean. Strange and beautiful, not gory. It replaces the earlier looks
  (leaves; cells, water and wax).
- It is animated and cinematic, like a shot from a film that happens to be an interface. This outranks the earlier rule that a
  component is almost still at rest.
- The look is our own: no characters, logos, lettering or designs from any film.
- Headings are set in an expressive display face with a licence that allows shipping it (Grenze Gotisch, OFL 1.1); all other text
  is plain. Tiny technical labels are decoration and hidden from screen readers.
- HTML holds text, controls and layout; one canvas behind it draws the bodies of all components in a single pass. That keeps
  text sharp and the page accessible. XR has no HTML and will need its own text later.
- Look and behaviour are separate: `src/look` can be replaced without touching components, intents or motion.

## Organic design rules

- **Form:** cells held by surface tension: curved, thick, never quite symmetrical. Neighbours lean towards each other, touch and
  part. No hard corners, no perfect grids of boxes.
- **Setting:** each cell sits in a rim of bone and worn metal whose pieces differ in length and kind, with gaps, overgrown parts
  and only a few made joints. Nothing on it repeats evenly. Cables run from it into the scene.
- **Material:** translucent resin with depth: a wet highlight where the light enters, vessels and small organs inside, light that
  gathers on the far side. Not glass cards with blur.
- **Scene:** a vaulted passage out of focus, with rows of lamps that get smaller towards its end, haze, a wet floor, film grain, a
  slight camera drift, and a move in when a task opens.
- **Colour:** green-black with red and amber lamps at dusk; bone, porcelain and pale resin in cold light by day.
- **Motion:** a slow current passes through the whole scene, so bodies answer one after another; a pulse runs through each, and
  nothing flashes more than three times a second. Springs with damping, never
  linear. Changes come in overlapping stages.
- **Response:** a body leans towards attention and gives way under touch. Input works at once, and every movement can be
  interrupted or turned round.
- **Limits:** text stays flat, sharp and high in contrast, on a calm, even ground: nothing stirs behind letters. Content
  appears only once its cell carries it.
  A state never shows by colour alone. `prefers-reduced-motion` gets a still picture of the same beauty. Organic never means hard
  to read or hard to hit.
- **Cost:** 60 fps on an ordinary laptop is the goal. Effects have quality levels and step down when frames get slow.

## What research shows

| Shown today | What we take from it (a guess about 2046) |
|---|---|
| Generated interfaces beat chat for structured, dense tasks, but add needless load to simple ones and can take minutes ([paper](https://arxiv.org/html/2508.19227v2)) | Surfaces grow when needed and wither afterwards |
| A data model between prompt and UI lets users inspect and adapt it ([Jelly, CHI '25](https://arxiv.org/html/2503.04084v1)) | AI returns a schema of tested components, not free code |
| A wristband reads muscle signals: 20.9 words/min handwriting, 0.88 gestures/s ([Nature 2025](https://repository.cshl.edu/id/eprint/42049/)) | Small gestures next to pointing |
| visionOS: depth shows hierarchy, text gets no depth, centres of targets are 60 pt apart ([HIG](https://developer.apple.com/design/human-interface-guidelines/spatial-layout.md)) | Fixed rules here |
| Shape-changing matter is still decades away ([Radical Atoms](https://tangible.media.mit.edu/project/radical-atoms/)) | We simulate it |

## Components

| Name | Role | Natural model |
|---|---|---|
| Membrane | Surface that shapes itself around its content | Cell of resin in a grown setting |
| Seed | Button that unfolds into its task | Pod with a lit core that divides like a cell |
| Tide | Slider and range | Fluid level in a cell |
| Grove | Navigation; what matters comes closer | Cells drifting closer and further away |
| Rings | History and versions as depth | Growth layers of bone |
| Ripple | Preview of consequences before confirming | Waves through living tissue |
| Firefly | Shows what an AI agent is doing, with a stop | Light travelling through a vessel |
| Pollen | Quiet notice at the edge of view | Matter drifting in the haze |

## Architecture

- **Intents:** pointer, touch and keyboard map to `focus`, `select`, `adjust` and `dismiss`. Gaze, hand and voice join later
  through the same interface.
- **Accessibility:** every component has a real HTML counterpart for keyboard and screen reader, and honours
  `prefers-reduced-motion`.
- **Tokens:** light, material, depth and motion, not only colour and spacing.
- **Field:** all bodies of a stage form one distance field in the shader, so they can merge and divide. Its cost grows with the
  number of bodies on every pixel; the limit is 16. More than that needs tiles.

## Steps

1. **Proof:** Membrane and Seed with keyboard use. Go on only at 60 fps on an ordinary laptop and with readable text.
2. **Foundation:** tokens, intents, layout.
3. **All eight components** with a demo site.
4. **Generation:** AI composes surfaces from the schema.
5. **XR:** hand and gaze.
6. **Package** with documentation.

## Risks

- v10 is a beta and may still change: pin exact versions.
- Sharp text in 3D is hard.
- Effects can push usability aside; the limits above win.
