/** Colours by light, taken from leaves, husks and sky. As sRGB hex. */
export interface Palette {
  skyHigh: string
  skyLow: string
  /** Shade that foliage out of view throws on the ground. */
  dapple: string
  leaf: string
  /** Where the leaf is thin and light passes through. */
  leafEdge: string
  leafVein: string
  husk: string
  huskShade: string
  huskLight: string
  /** The young green inside the husk. */
  germ: string
  shadow: string
  light: string
  ring: string
}

export type Light = 'daylight' | 'dusk'

export const palettes: Record<Light, Palette> = {
  daylight: {
    skyHigh: '#f3f0e1',
    skyLow: '#e3e7cd',
    dapple: '#c3cfa6',
    leaf: '#cbd8a8',
    leafEdge: '#a2b873',
    leafVein: '#f1f6d2',
    husk: '#7d4f2e',
    huskShade: '#54321d',
    huskLight: '#a87547',
    germ: '#d3df9c',
    shadow: '#4c5a2c',
    light: '#fff6cf',
    ring: '#2f4a1c',
  },
  dusk: {
    skyHigh: '#1d2a2c',
    skyLow: '#33302a',
    dapple: '#121c1c',
    leaf: '#2d4731',
    leafEdge: '#5c7340',
    leafVein: '#7d9560',
    husk: '#71472c',
    huskShade: '#3c2416',
    huskLight: '#9b6a42',
    germ: '#a9bd6c',
    shadow: '#080f0e',
    light: '#e9b878',
    ring: '#f0d9a4',
  },
}
