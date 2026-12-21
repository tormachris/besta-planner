import { article, catalog, drawerBox, finish, frameOf, frontOf, inStock, runnersFor, supportLeg } from './catalog'
import { productFor, stores } from './products'
import type { Article, Decor, Item } from './types'

export const categories: Record<string, string> = {
  frames: 'Vázak és TV-állványok', fronts: 'Ajtók és fiókelőlapok', shelves: 'Polclapok',
  topPanels: 'Felső panelek', drawerBoxes: 'Fiókvázak', runners: 'Fióksínek',
  hinges: 'Ajtópántok', handles: 'Fogantyúk', legs: 'Lábak', rails: 'Falisínek',
  rugs: 'Szőnyegek', beanbags: 'Babzsákfotelek',
}
export type Line = { part: Article; count: number; total: number }

export const storeOf = (p:Article)=>p.store??'IKEA'
export const colorOf = (p:Article)=>p.colorName??finish(p.finish).nameHu
function partsOf(item: Item, add: (part: Article, amount?: number) => void) {
  const { rules } = catalog
  if (item.kind === 'topPanel') {
    add(article(item.article))
    return
  }
  const frame = frameOf(item)
  add(frame)
  if (item.mount === 'wall') add(catalog.rails[0], frame.w / 600 * rules.railPer600mm)
  if (item.legs) {
    add(article(item.legs), rules.legsByFrameWidth[frame.w])
    add(supportLeg(), rules.supportLegsByFrameWidth[frame.w])
  }
  for (const column of item.columns) {
    if (column.shelf) add(article(column.shelf), column.extraShelves)
    for (const section of column.fronts) {
      const part = frontOf(section)
      if (!part) continue
      add(part)
      if (item.handle && !part.builtInHandle) add(article(item.handle))
      if (section.type === 'drawer') {
        add(drawerBox(frame, section.heightMm))
        add(runnersFor(frame).find(r => r.modes.includes(item.runner))!, rules.runnerPacksPerDrawer)
      } else {
        add(catalog.hinges.find(h => h.modes.includes(item.hinge))!, part.hingePacks ?? rules.hingePacksPerDoor)
      }
    }
  }
}

// Compare pieces before rounding to packs. A spare handle in an old pack still
// counts as a new selection, and copying an old unit always creates a new ID.
export function newUnavailable(previous: Item[], next: Item[]): Article | undefined {
  if (previous === next) return
  const old = new Map(previous.map(item => [item.id, item]))
  for (const item of next) {
    const before = old.get(item.id)
    if (item === before) continue
    const needed = new Map<Article, number>()
    partsOf(item, (part, amount = 1) => {
      if (amount > 0 && !inStock(part)) needed.set(part, (needed.get(part) ?? 0) + amount)
    })
    if (!needed.size) continue
    if (before) partsOf(before, (part, amount = 1) => {
      if (needed.has(part)) needed.set(part, needed.get(part)! - amount)
    })
    for (const [part, count] of needed) if (count > 0) return part
  }
}

export function bill(objects: Item[], decor:Decor[]=[]): Line[] {
  const amounts = new Map<Article, number>()
  // Combine loose parts from every unit before rounding to packs.
  const add = (part: Article, amount = 1) => {
    if (amount > 0) amounts.set(part, (amounts.get(part) ?? 0) + amount)
  }
  for (const item of objects) partsOf(item, add)
  const extra=new Map<string,Article>()
  for (const {sku} of decor) {
    if (!sku) continue
    const p=productFor(sku)!
    if (!extra.has(sku)) extra.set(sku,{...p,category:p.model?'beanbags':'rugs',colorName:p.color,finish:'',verified:true,
      nameHu:p.nameHu+' · '+p.w/10+' × '+p.d/10+' cm · '+p.material})
    add(extra.get(sku)!)
  }
  const order = Object.keys(categories)
  return Array.from(amounts, ([part, pieces]) => {
    const count = Math.ceil(pieces / ('packSize' in part ? Number(part.packSize) : 1))
    return { part, count, total: part.available===false ? 0 : count * part.priceHuf }
  }).sort((a,b) => stores.indexOf(storeOf(a.part))-stores.indexOf(storeOf(b.part))||
    order.indexOf(a.part.category) - order.indexOf(b.part.category) ||
    a.part.articleNumber.localeCompare(b.part.articleNumber))
}
export function groups(lines:Line[]) {
  return stores.map(store=>({store,rows:lines.filter(l=>storeOf(l.part)===store)})).filter(s=>s.rows.length)
}
export function unavailable(objects:Item[]) {
  return bill(objects).filter(l=>l.part.available===false)
}

export const total = (lines: Line[]) => lines.reduce((s,row) => s + row.total, 0)
export function csv(lines: Line[]) {
  const rows = [
    ['Kategória', 'Cikkszám', 'Megnevezés', 'Szín', 'Mennyiség', 'Egységár (Ft)', 'Részösszeg (Ft)', 'Ellenőrzés','Áruház','Termékoldal','Ár dátuma'],
    ...groups(lines).flatMap(({store,rows})=>[
      ...rows.map(({ part, count, total }) => [
        categories[part.category], part.articleNumber, part.nameHu, colorOf(part),
        count, part.available===false?'':part.priceHuf, total, part.available===false?'nincs készleten':part.verified ? 'ellenőrzött' : 'ellenőrizetlen',
        store,part.source??'',part.priceDate,
      ]),
      ['', '', 'Részösszeg', '', '', '', total(rows), '',store,'',''],
    ]),
    ['', '', 'Összesen', '', '', '', total(lines), '','','',''],
  ]
  return '\uFEFF' + rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(';')).join('\r\n')
}
