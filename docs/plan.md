# Plan

biome-ui is a component UI system for React Three Fiber that explores how interfaces could feel in 20 years.
It is organic and natural: components behave like living things, not like machines or neon holograms.

Nobody can prove what interfaces will be like in 2046. The plan starts from what is measurable today and extends it.

## Decisions

- Browser first, XR later.
- React Three Fiber v10 beta, which renders with WebGPU and falls back to WebGL2.
- No `@react-three/uikit`: version 1 stays on WebGLRenderer, WebGPU support is planned for 2.0
  ([issue 275](https://github.com/pmndrs/uikit/issues/275)). Surfaces and layout are our own.
- The look and the motion are organic and natural.

## Organic design rules

- **Form:** soft, slightly irregular shapes that grow, split and merge. No hard corners, no perfect grids of boxes.
- **Material:** leaf, water, skin of a fruit, moss, wax, pollen. Light passes through and scatters; it does not glow neon.
- **Colour:** taken from nature, with a calm daylight and a dusk theme.
- **Motion:** growth, breath, tide and wind. Springs with damping, never linear. At rest a component is almost still.
- **Response:** a surface leans towards attention, as a plant towards light, and gives way under touch.
- **Limits:** text stays flat, sharp and high in contrast. Organic never means hard to read or hard to hit.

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
| Membrane | Surface that shapes itself around its content | Cell wall, leaf |
| Seed | Button that unfolds into its task | Germination |
| Tide | Slider and range | Water level |
| Grove | Navigation; what matters comes closer | Clearing in a wood |
| Rings | History and versions as depth | Tree rings |
| Ripple | Preview of consequences before confirming | Waves on water |
| Firefly | Shows what an AI agent is doing, with a stop | Fireflies |
| Pollen | Quiet notice at the edge of view | Drifting pollen |

## Architecture

- **Intents:** pointer, touch and keyboard map to `focus`, `select`, `adjust` and `dismiss`. Gaze, hand and voice join later
  through the same interface.
- **Accessibility:** every component has a real HTML counterpart for keyboard and screen reader, and honours
  `prefers-reduced-motion`.
- **Tokens:** light, material, depth and motion, not only colour and spacing.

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
