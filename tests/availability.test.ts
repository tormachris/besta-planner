import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { bill, csv, groups, total, totals } from '../src/bom'
import {
  article, catalog, defaultShelf, frameOf, frontsFor, ft, hardwareModes, runnersFor, shelvesFor, supportLeg,
} from '../src/catalog'
import { copyItem, isAvailable } from '../src/decor'
import { parseProject } from '../src/files'
import { Inspector } from '../src/Inspector'
import { lamps } from '../src/lamps'
import MaterialsList from '../src/MaterialsList'
import { defaultRoom, makePanel, makeUnit, newProject } from '../src/model'
import type { Article, BestaItem, Decor } from '../src/types'

const restore = new Map<Article, boolean | undefined>()
function stock(part: Article, available: boolean) {
  if (!restore.has(part)) restore.set(part, part.available)
  part.available = available
}
afterEach(() => {
  for (const [part, status] of restore) part.available = status
  restore.clear()
})

const unit = (id: string) => makeUnit(catalog.frames.find(f => f.articleNumber === id)!, 'A', 0)
const door = { type: 'door', heightMm: 640, article: '502.916.76' } as const
const noop = () => {}
const inspector = (item: BestaItem) => renderToStaticMarkup(createElement(Inspector, {
  item, remove: noop, duplicate: noop, onChange: noop,
}))

describe('BESTÅ stock availability', () => {
  it('keeps every frame and its matching shelf usable regardless of stock', () => {
    for (const frame of catalog.frames) {
      stock(frame, false)
      for (const shelf of shelvesFor(frame)) stock(shelf, false)
      const cabinet = makeUnit(frame, 'A', 0)
      const shelf = defaultShelf(frame)
      expect(article(shelf!).finish).toBe(frame.finish)
      expect(cabinet.columns[0].shelf).toBe(shelf)
      const saved = { ...newProject(defaultRoom), objects: [cabinet] }
      expect(parseProject(JSON.stringify(saved))?.objects).toEqual(saved.objects)
    }
  })

  it('offers retired legs, fronts, handles and panels with a stock label', () => {
    const cabinet = unit('302.458.50')
    cabinet.columns[0].fronts = [door]
    for (const id of ['202.935.68', '706.108.37', door.article]) {
      stock(article(id), false)
      const option = inspector(cabinet).match(/<option[^>]*>[^<]*<\/option>/g)?.find(text => text.includes(id))
      expect(option).toContain('nincs készleten')
      expect(option).not.toContain('disabled')
    }
    const panel = catalog.topPanels[0]
    stock(panel, false)
    expect(inspector(makePanel(panel, 'A', 0))).toContain('nincs készleten')
  })

  it('does not drop automatic components or their compatible options when they run out', () => {
    const cabinet = unit('102.458.46')
    const frame = frameOf(cabinet)
    const rails = catalog.rails[0]
    const hinge = catalog.hinges[0]
    const runner = article('403.487.15')
    const box = article('803.515.17')
    for (const part of [rails, supportLeg(), hinge, runner, box]) stock(part, false)
    cabinet.columns[0].fronts = [door]
    expect(inspector(cabinet)).toContain('>Falon</button>')
    expect(inspector(cabinet)).toContain('102.935.64')
    expect(frontsFor(frame, 640, 'door')).toContain(article(door.article))
    expect(frontsFor(frame, 380, 'drawer')).toContain(article('002.916.74'))
    const drawer = unit('702.458.48')
    expect(drawer.runner).toBe('soft')
    expect(hardwareModes(runnersFor(frame))).toContain('soft')
    drawer.columns[0].fronts = [{ article: '002.916.74', heightMm: 380, type: 'drawer' }]
    const lines = bill([
      { ...cabinet, mount: 'wall' },
      { ...cabinet, id: 'copy', legs: '102.935.64' },
      drawer,
    ])
    const parts = lines.map(row => row.part)
    for (const part of [rails, supportLeg(), hinge, runner, box]) expect(parts).toContain(part)
    expect(lines.every(row => row.total === row.count * row.part.priceHuf)).toBe(true)
  })

  it('uses the last verified pack price in estimates and separates purchasable totals in the list and CSV', () => {
    const cabinet = unit('302.458.50')
    const legs = article('202.935.68')
    const frame = frameOf(cabinet)
    stock(frame, true)
    stock(legs, false)
    cabinet.legs = legs.articleNumber
    const lines = bill([cabinet, { ...cabinet, id: 'copy' }])
    const purchasable = 2 * frame.priceHuf
    const estimate = purchasable + 4 * legs.priceHuf
    expect(lines.find(line => line.part === legs)).toMatchObject({ count: 4, total: 4 * legs.priceHuf })
    expect(total(lines)).toBe(estimate)
    const exported = csv(lines)
    const html = renderToStaticMarkup(createElement(MaterialsList, { lines, back: noop }))
    expect(html).toContain('Nincs készleten')
    expect(exported).toContain('"' + legs.priceHuf + '";"' + 4 * legs.priceHuf + '";"ellenőrzött"')
    expect(exported).toContain('"nincs készleten"')
    for (const grand of [true, false]) {
      const summary = totals(lines, grand)
      expect(summary.map(([,amount]) => amount)).toEqual([purchasable,estimate])
      for (const [label, amount] of summary) {
        expect(exported).toContain('"' + label + '";"";"";"";"' + amount + '"')
        expect(html).toContain(label)
        expect(html).toContain(ft(amount))
      }
    }
  })
})

it('counts table and floor lamps by article, excluding ceiling fixtures and the cost of unavailable lamps', () => {
  const floor = lamps.find(l => l.mount === 'floor')!
  const table = lamps.find(l => l.mount === 'table')!
  stock(floor, true)
  stock(table, false)
  const decor: Decor[] = [floor, floor, table, ...lamps.filter(l => l.mount === 'ceiling')].map((l, i) => ({
    id: 'light-' + i, kind: 'lamp', x: 0, y: 0, rotationDeg: 0, lampId: l.articleNumber, on: i % 2 === 0,
  }))
  const lines = bill([], decor)
  expect(lines).toHaveLength(2)
  expect(lines.every(row => row.part.category === 'lamps')).toBe(true)
  expect(groups(lines).map(group => group.store)).toEqual(['IKEA'])
  expect(lines.find(row => row.part === floor)?.count).toBe(2)
  expect(lines.find(row => row.part === table)?.total).toBe(0)
  expect(total(lines)).toBe(2 * floor.priceHuf)
  expect(csv(lines)).toContain('"Lámpák"')
})

it('copies an out-of-stock BESTÅ unit without duplicating an unavailable lamp on top', () => {
  const base = unit('302.458.50')
  const lamp = lamps.find(l => l.mount === 'table')!
  stock(frameOf(base), false)
  stock(lamp, false)
  const light: Decor = { id:'lamp', kind:'lamp', lampId:lamp.articleNumber, supportId:base.id, x:0, y:0, rotationDeg:0 }
  const design = { ...newProject(defaultRoom), objects:[base], decor:[light] }
  expect(isAvailable(light)).toBe(false)
  const copy = copyItem(design,base)
  expect(copy.objects).toHaveLength(2)
  expect(copy.decor).toEqual([light])
  stock(lamp, true)
  const next = copyItem(design,base)
  expect(next.decor?.[1]).toMatchObject({ lampId:lamp.articleNumber, supportId:next.id })
})
