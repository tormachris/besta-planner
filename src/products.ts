import ikea from './stock/ikea.json'
import lutz from './stock/lutz.json'
import moemax from './stock/moemax.json'
import huppanj from './stock/huppanj.json'
import type { Product, Store } from './types'

export const stores:Store[] = ['IKEA','XXXLutz','Mömax','HuppanjBele']
const sources = [ikea,lutz,moemax,huppanj]
export const products = sources.flatMap((rows,i) => (rows as Omit<Product,'store'>[]).map(row => ({ ...row, store:stores[i] })))
export const sku = (p: Product) => p.store+'/'+p.articleNumber
const stock = new Map(products.map(p => [sku(p),p]))
export const productFor = (id?: string) => id ? stock.get(id) : undefined
export const patterns = { plain:'Egyszínű', geometric:'Geometrikus', traditional:'Klasszikus', abstract:'Absztrakt', striped:'Csíkos', woven:'Szövött' }
export const shapes = { rect:'Téglalap', round:'Kerek', oval:'Ovális' }
