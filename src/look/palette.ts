/** Colours by light: clear water and pale wax by day, amber and deep water at dusk. As sRGB hex. */
export interface Palette {
  /** Where light falls into the water. */
  waterLight: string
  water: string
  waterDeep: string
  /** Light bundled by the moving surface above. */
  caustic: string
  /** The calm inside of a cell, behind text. */
  cell: string
  cellEdge: string
  wax: string
  waxDeep: string
  waxLight: string
  /** Warm light held by a chosen cell. */
  glow: string
  shadow: string
  ring: string
}

export type Light = 'daylight' | 'dusk'

export const palettes: Record<Light, Palette> = {
  daylight: {
    waterLight: '#f3f6e9',
    water: '#c9dfd8',
    waterDeep: '#74a9ab',
    caustic: '#fffbe9',
    cell: '#e8f2ea',
    cellEdge: '#4c8a8c',
    wax: '#e8b36c',
    waxDeep: '#c07a37',
    waxLight: '#fbe3b2',
    glow: '#f2b866',
    shadow: '#2f6164',
    ring: '#0d3d3f',
  },
  dusk: {
    waterLight: '#84522a',
    water: '#1f3a3c',
    waterDeep: '#0a1d23',
    caustic: '#d9a05c',
    cell: '#193a3f',
    cellEdge: '#071a1f',
    wax: '#d28f43',
    waxDeep: '#8f4d1b',
    waxLight: '#f3c47c',
    glow: '#c27a30',
    shadow: '#030b0f',
    ring: '#f6dfae',
  },
}
