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
    wall: '#cfd2c8',
    recess: '#8f9a96',
    haze: '#eef1ea',
    lampWarm: '#f3c998',
    lampRed: '#e08a70',
    lampCold: '#ffffff',
    cell: '#e6e5d9',
    cellThin: '#c5a596',
    vessel: '#a8473f',
    metalDark: '#2f3432',
    metalLight: '#eceade',
    gold: '#b98d4b',
    shell: '#e3bfa6',
    shellDeep: '#a8654d',
    core: '#ff9a6b',
    shadow: '#2c3634',
    sheen: '#ffffff',
    ring: '#7a1410',
  },
  dusk: {
    wall: '#17332b',
    recess: '#040b0a',
    haze: '#24463a',
    lampWarm: '#c9843a',
    lampRed: '#d3281c',
    lampCold: '#3f9c82',
    cell: '#0f201c',
    cellThin: '#5a2420',
    vessel: '#c2352b',
    metalDark: '#0a0f0d',
    metalLight: '#a9b7a6',
    gold: '#b98a3e',
    shell: '#671d15',
    shellDeep: '#260907',
    core: '#e2602a',
    shadow: '#010403',
    sheen: '#dff3e4',
    ring: '#ffd98a',
  },
}
