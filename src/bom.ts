import { curtainParts } from './curtains'
import { straightFor } from './straightWardrobes'
import { pax } from './pax'
import { itemArticle } from './model'
import { article, catalog, drawerBox, finish, frameOf, frontOf, runnersFor, supportLeg } from './catalog'
import { lampFor } from './lamps'
import { productFor, stockLabel, stores } from './products'
import { wardrobeFor } from './wardrobes'
import type { Article, CornerWardrobe, Decor, Item, Room } from './types'

export const categories: Record<string, string> = {
  curtainRails:'Mennyezeti karnisok', sheers:'Fényáteresztő függönyök', drapes:'Sötétítő és dekorfüggönyök',
  frames: 'Vázak és TV-állványok', fronts: 'Ajtók és fiókelőlapok', shelves: 'Polclapok',
  topPanels: 'Felső panelek', drawerBoxes: 'Fiókvázak', runners: 'Fióksínek',
  hinges: 'Ajtópántok', handles: 'Fogantyúk', legs: 'Lábak', rails: 'Falisínek',
  paxDoors:'PAX ajtók és tolóajtóelemek', paxInterior:'PAX belső rendszerezők', paxAccessories:'PAX kiegészítők',
  cabinets: 'Komódok és könyvespolcok', straightWardrobes: 'Egyenes gardróbok', wardrobes: 'Sarokszekrények', tvStands:'TV-állványok',
  rugs: 'Szőnyegek', beanbags: 'Babzsákfotelek', lamps: 'Lámpák', plants: 'Műnövények',
}
export type Line = { part: Article; count: number; total: number }

export const storeOf = (p:Article)=>p.store??'IKEA'
export const colorOf = (p:Article)=>p.colorName??finish(p.finish).nameHu
function partsOf(item: Item, add: (part: Article, amount?: number) => void) {
  const { rules } = catalog
  if ('model' in item) {
    add(item.kind==='straight'?straightFor(item.model)!:itemArticle(item))
    if (item.kind==='straight') for (const {sku,count} of item.fittings??[]) {
      const part=pax!.extras.get(sku)!
      add({...part,nameHu:[part.nameHu,part.description,part.size].filter(Boolean).join(' · ')},count)
    }
    return
  }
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

// Listed prices count toward the estimate even when store pickup is unconfirmed.
export const hasPrice = (part: Article) => part.available === true ||
  (part.verified && (part.listed === true || article(part.articleNumber)?.category === part.category))

export function bill(objects: Item[], decor:Decor[]=[], wardrobes:CornerWardrobe[]=[], room?:Room): Line[] {
  const amounts = new Map<string,{part:Article; pieces:number}>()
  // Combine loose parts from every unit before rounding to packs.
  const add = (part: Article, amount = 1) => {
    if (amount<=0) return
    const key=storeOf(part)+'/'+part.articleNumber
    const existing=amounts.get(key)
    if (existing) existing.pieces+=amount
    else amounts.set(key,{part,pieces:amount})
  }
  for (const item of objects) partsOf(item, add)
  for (const {model} of wardrobes) {
    for (const part of wardrobeFor(model)!.parts) add(part)
  }
  if (room) for (const o of room.openings??[]) {
    if (o.kind==='window' && o.curtains) for (const {part,count} of curtainParts(o,room)) add(part,count)
  }
  const extra=new Map<string,Article>()
  for (const {kind, lampId, sku} of decor) {
    if (kind === 'lamp') {
      const lamp = lampFor(lampId)
      if (lamp && lamp.mount !== 'ceiling') add(lamp)
      continue
    }
    if (!sku) continue
    const p=productFor(sku)!
    if (!extra.has(sku)) extra.set(sku,{...p,category:p.plant?'plants':p.model?'beanbags':'rugs',colorName:p.color,finish:'',verified:true,
      nameHu:p.nameHu+' · '+(p.plant?p.h/10+' cm':p.w/10+' × '+p.d/10+' cm')+' · '+p.material})
    add(extra.get(sku)!)
  }
  const order = Object.keys(categories)
  return Array.from(amounts.values(), ({part,pieces}) => {
    const count = Math.ceil(pieces / ('packSize' in part ? Number(part.packSize) : 1))
    return { part, count, total: hasPrice(part) ? count * part.priceHuf : 0 }
  }).sort((a,b) => stores.indexOf(storeOf(a.part))-stores.indexOf(storeOf(b.part))||
    order.indexOf(a.part.category) - order.indexOf(b.part.category) ||
    a.part.articleNumber.localeCompare(b.part.articleNumber))
}
export function groups(lines:Line[]) {
  return stores.map(store=>({store,rows:lines.filter(l=>storeOf(l.part)===store)})).filter(s=>s.rows.length)
}
export const total = (lines: Line[]) => lines.reduce((s,row) => s + row.total, 0)
export function totals(lines: Line[], grand = false): [string,number][] {
  const stocked = lines.filter(row => row.part.available)
  if (stocked.length === lines.length) return [[grand ? 'Összesen' : 'Részösszeg', total(lines)]]
  return [
    ['Készleten lévő tételek', total(stocked)],
    [grand ? 'Becsült végösszeg' : 'Becsült részösszeg', total(lines)],
  ]
}

export function csv(lines: Line[]) {
  const summary = (lines: Line[], store = '') => totals(lines, !store).map(([label, amount]) =>
    ['', '', label, '', '', '', amount, '', store, '', '', ''])
  const rows = [
    ['Kategória', 'Cikkszám', 'Megnevezés', 'Szín', 'Mennyiség', 'Egységár (Ft)', 'Részösszeg (Ft)', 'Ellenőrzés','Áruház','Termékoldal','Ár dátuma','Készlet'],
    ...groups(lines).flatMap(({store,rows})=>[
      ...rows.map(({ part, count, total }) => [
        categories[part.category], part.articleNumber, part.nameHu, colorOf(part),
        count, hasPrice(part) ? part.priceHuf : '', hasPrice(part) ? total : '', part.verified ? 'ellenőrzött' : 'ellenőrizetlen',
        store,part.source??'',part.priceDate,stockLabel(part).toLocaleLowerCase('hu'),
      ]),
      ...summary(rows,store),
    ]),
    ...summary(lines),
  ]
  return '\uFEFF' + rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(';')).join('\r\n')
}
