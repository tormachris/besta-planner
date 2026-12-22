import ikea from './stock/ikea.json'
import lutz from './stock/lutz.json'
import moemax from './stock/moemax.json'
import huppanj from './stock/huppanj.json'
import butor1 from './stock/butor1.json'
import plants from './stock/plants.json'
import type { Product, Plant, Store, TextileProduct } from './types'

const sources = { IKEA:ikea, XXXLutz:lutz, 'Mömax':moemax, HuppanjBele:huppanj, Butor1:butor1 } satisfies Record<Store,unknown[]>
export const stores = Object.keys(sources) as Store[]
const textiles = stores.flatMap(store => (sources[store] as Omit<TextileProduct,'store'>[]).map(row => ({ ...row, store })))
export const products:Product[] = [...textiles,...plants as Plant[]]
export const collection = (p:Product) => p.plant ? 'plant' : p.model ? 'beanbag' : 'rug'
export type Collection = ReturnType<typeof collection>

// Listings in these collections remain usable without a local stock signal.
// Delisted products stay addressable by SKU so saved designs still open.
export function selectable(p:Product) {
  if (p.plant || (!p.model && (p.store==='Mömax' || p.store==='XXXLutz'))) return p.listed===true
  return p.available
}
export const stockLabel = (p:{available?:boolean; stockUnknown?:boolean; listed?:boolean}) =>
  p.listed===false ? 'Kikerült a kínálatból' : p.stockUnknown ? 'Készlet nem ismert' : p.available ? 'Készleten' : 'Nincs készleten'
export const sku = (p: Product) => p.store+'/'+p.articleNumber
const stock = new Map(products.map(p => [sku(p),p]))
export const productFor = (id?: string) => id ? stock.get(id) : undefined
export const patterns = { plain:'Egyszínű', geometric:'Geometrikus', traditional:'Klasszikus', abstract:'Absztrakt', striped:'Csíkos', woven:'Szövött' }
export const shapes = { rect:'Téglalap', round:'Kerek', oval:'Ovális' }
