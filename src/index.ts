import './biome.css'

export { BiomeStage, type BiomeStageProps } from './surface/BiomeStage.tsx'
export { useStage, type Backend } from './surface/context.ts'
export type { Light } from './look/palette.ts'
export type { Quality } from './surface/quality.ts'
export { Membrane, type MembraneProps } from './components/Membrane.tsx'
export { Seed, type SeedProps } from './components/Seed.tsx'
export type { Intent, IntentSource, Point } from './intents/intents.ts'
