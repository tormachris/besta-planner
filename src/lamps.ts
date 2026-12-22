import ikea from './stock/lamps.json'
import type { Article } from './types'

export type Lamp = Article & {
  model: string
  source: string
  mount: 'floor' | 'table' | 'ceiling'
  shape: 'round' | 'rect'
  rgb: string
  baseMm: number
  baseZ: number
  emitterY: number
  lumens: number
  kelvin: number
}

// The bar lies along local X. The three spots occupy the short end beside
// the diffuser. Each direction is expressed as [dx, -1, dz] before rotation.
export const centrisSpots = [
  { x: 165, dx: -.46, dz: 0 },
  { x: 251, dx: 0, dz: .21 },
  { x: 337, dx: .46, dz: 0 },
]

const ceiling = {
  mount: 'ceiling', shape: 'rect', rgb: '#242427', baseMm: 0, baseZ: 0, category: 'lamps',
  colorName: 'fekete', finish: '', priceDate: '', priceHuf: 0, verified: true, available: true,
} as const

export const lamps: Lamp[] = [
  ...ikea.map((item): Lamp => ({
    ...item, mount: item.mount as 'floor' | 'table', shape: item.w === item.d ? 'round' : 'rect',
    store: 'IKEA', category: 'lamps', verified: true, finish: '',
  })),
  {
    ...ceiling, articleNumber: 'centris', model: 'centris', nameHu: 'Philips Hue Centris',
    w: 782, d: 85, h: 128, emitterY: 28, kelvin: 2700, lumens: 3010,
    source: 'https://www.philips-hue.com/en-gb/p/hue-white-and-colour-ambience-centris-3-spot-ceiling-light/8720169318434',
  },
  {
    ...ceiling, articleNumber: 'paranday', model: 'paranday', nameHu: 'EGLO PARANDAY-Z',
    w: 525, d: 310, h: 60, emitterY: 10, kelvin: 3000, lumens: 2150,
    source: 'https://store.eglo.com/en-int/products/ceiling-light-black-paranday-z-900316',
  },
]

const byId = new Map(lamps.map(lamp => [lamp.articleNumber, lamp]))
export const lampFor = (id?: string) => id ? byId.get(id) : undefined
