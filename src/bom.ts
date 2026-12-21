import { article, boxesFor, catalog, finish, frameOf, frontOf, runnersFor } from './catalog'
import type { Article, Item } from './types'

export const categories: Record<string, string> = {
  frames: 'Vázak és TV-állványok', fronts: 'Ajtók és fiókelőlapok', shelves: 'Polclapok',
  topPanels: 'Felső panelek', drawerBoxes: 'Fiókvázak', runners: 'Fióksínek',
  hinges: 'Ajtópántok', handles: 'Fogantyúk', legs: 'Lábak', rails: 'Falisínek',
}
export type Line = { part: Article; count: number; total: number }

export function bill(objects: Item[]): Line[] {
  const { rules } = catalog
  const amounts = new Map<Article, number>()
  // Combine loose parts from every unit before rounding to packs.
  const add = (part: Article, amount = 1) => {
    if (amount > 0) amounts.set(part, (amounts.get(part) ?? 0) + amount)
  }
  for (const item of objects) {
    if (item.kind === 'topPanel') {
      add(article(item.article))
      continue
    }
    const frame = frameOf(item)
    add(frame)
    if (item.mount === 'wall') add(catalog.rails[0], frame.w / 600 * rules.railPer600mm)
    if (item.legs) {
      add(article(item.legs), rules.legsByFrameWidth[frame.w])
      add(catalog.legs.find(l => l.shape === 'support')!, rules.supportLegsByFrameWidth[frame.w])
    }
    for (const column of item.columns) {
      if (column.shelf) add(article(column.shelf), column.extraShelves)
      for (const section of column.fronts) {
        const part = frontOf(section)
        if (!part) continue
        add(part)
        if (item.handle && !part.builtInHandle) add(article(item.handle))
        if (section.type === 'drawer') {
          const options = boxesFor(frame, section.heightMm)
          add(options.find(b => b.finish === frame.finish) ?? options[0])
          add(runnersFor(frame).find(r => r.modes.includes(item.runner))!, rules.runnerPacksPerDrawer)
        } else {
          add(catalog.hinges.find(h => h.modes.includes(item.hinge))!, part.hingePacks ?? rules.hingePacksPerDoor)
        }
      }
    }
  }
  const order = Object.keys(categories)
  return Array.from(amounts, ([part, pieces]) => {
    const count = Math.ceil(pieces / ('packSize' in part ? Number(part.packSize) : 1))
    return { part, count, total: count * part.priceHuf }
  }).sort((a,b) => order.indexOf(a.part.category) - order.indexOf(b.part.category) ||
    a.part.articleNumber.localeCompare(b.part.articleNumber))
}

export const total = (lines: Line[]) => lines.reduce((s,row) => s + row.total, 0)
export function csv(lines: Line[]) {
  const rows = [
    ['Kategória', 'Cikkszám', 'Megnevezés', 'Szín', 'Mennyiség', 'Egységár (Ft)', 'Részösszeg (Ft)', 'Ellenőrzés'],
    ...lines.map(({ part, count, total }) => [
      categories[part.category], part.articleNumber, part.nameHu, finish(part.finish).nameHu,
      count, part.priceHuf, total, part.verified ? 'ellenőrzött' : 'ellenőrizetlen',
    ]),
    ['', '', 'Összesen', '', '', '', total(lines), ''],
  ]
  return '\uFEFF' + rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(';')).join('\r\n')
}
