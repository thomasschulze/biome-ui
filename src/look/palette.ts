/**
 * Colours by light. Daylight is bone, porcelain and pale resin in a cold
 * morning; dusk is green-black, lit by a few red and amber lamps. As sRGB hex.
 */
export interface Palette {
  /** The room: its wall, its recesses and the haze that hangs in it. */
  wall: string
  recess: string
  haze: string
  /** Lamps out of focus. */
  lampWarm: string
  lampRed: string
  lampCold: string
  /** The even ground behind text. */
  cell: string
  /** Flesh of the cell where it is thin and light shines through. */
  cellThin: string
  vessel: string
  metalDark: string
  metalLight: string
  gold: string
  /** The setting that has grown: bone in light and in its hollows. */
  bone: string
  boneDeep: string
  /** The pod: its shell and the light of the core below it. */
  shell: string
  shellDeep: string
  core: string
  shadow: string
  sheen: string
  ring: string
}

export type Light = 'daylight' | 'dusk'

export const palettes: Record<Light, Palette> = {
  daylight: {
    wall: '#c3cccd',
    recess: '#5b6a6e',
    haze: '#f1f6f5',
    lampWarm: '#f6d9a6',
    lampRed: '#9cc4cf',
    lampCold: '#ffffff',
    cell: '#e8eae4',
    cellThin: '#b9c0b2',
    vessel: '#6f8a92',
    metalDark: '#2b3336',
    metalLight: '#e4e9e6',
    gold: '#b0925a',
    shell: '#e9dfc6',
    shellDeep: '#9c8a66',
    core: '#ffb566',
    shadow: '#25323a',
    sheen: '#ffffff',
    ring: '#7a1410',
    bone: '#f3eee0',
    boneDeep: '#84806f',
  },
  dusk: {
    wall: '#1d4238',
    recess: '#030908',
    haze: '#3f7a62',
    lampWarm: '#c9843a',
    lampRed: '#e0261a',
    lampCold: '#3f9c82',
    cell: '#0f201c',
    cellThin: '#4a1c1a',
    vessel: '#b8322a',
    metalDark: '#0a0f0d',
    metalLight: '#a9b7a6',
    gold: '#b98a3e',
    shell: '#671d15',
    shellDeep: '#260907',
    core: '#e2602a',
    shadow: '#010403',
    sheen: '#dff3e4',
    ring: '#ffd98a',
    bone: '#b9ac8a',
    boneDeep: '#1f1a12',
  },
}
