import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { bill, newUnavailable, unavailable } from '../src/bom'
import {
  article, availableFronts, canAddLegs, catalog, defaultShelf, frameInStock, frameOf, inStock, shelvesFor, supportLeg,
} from '../src/catalog'
import { parseProject } from '../src/files'
import { Inspector } from '../src/Inspector'
import { defaultRoom, makePanel, makeUnit, newProject, sampleProject } from '../src/model'
import type { Article, Unit } from '../src/types'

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
const inspector = (item: Unit) => renderToStaticMarkup(createElement(Inspector, {
  item, remove: noop, duplicate: noop, onChange: noop,
}))

describe('BESTÅ stock availability', () => {
  it('only uses stocked parts in new default units and the sample room', () => {
    expect(unavailable(sampleProject().objects)).toEqual([])
    for (const frame of catalog.frames.filter(frameInStock)) {
      const cabinet = makeUnit(frame, 'A', 0)
      expect(newUnavailable([], [cabinet])).toBeUndefined()
      const shelf = defaultShelf(frame)
      if (shelf) expect(inStock(article(shelf))).toBe(true)
    }
  })

  it('keeps older choices visible for replacement without allowing new purchases', () => {
    const cabinet = unit('302.458.50')
    const discontinued = article('202.935.68')
    stock(discontinued, false)
    expect(inspector(cabinet)).not.toContain(discontinued.articleNumber)
    cabinet.legs = discontinued.articleNumber
    const saved = { ...newProject(defaultRoom), objects: [cabinet] }
    expect(parseProject(JSON.stringify(saved))?.objects).toEqual(saved.objects)
    const html = inspector(cabinet)
    expect(html).toContain(discontinued.articleNumber)
    expect(html).toContain('nincs készleten')
    expect(unavailable([cabinet])).toMatchObject([{ part: discontinued, total: 0 }])
    expect(newUnavailable([cabinet], [{ ...cabinet, offsetMm: 150 }])).toBeUndefined()
    expect(newUnavailable([cabinet], [{ ...cabinet, legs: null }])).toBeUndefined()
    expect(newUnavailable([cabinet], [cabinet, { ...cabinet, id: 'copy' }])).toBe(discontinued)
  })

  it('compares individual pieces even when the number of purchased packs stays the same', () => {
    const cabinet = unit('102.458.46')
    cabinet.columns[0].fronts = [door]
    cabinet.handle = '103.384.16'
    const handle = article(cabinet.handle)
    stock(handle, false)
    const next = structuredClone(cabinet)
    next.columns[1].fronts = [door]
    const packs = (item: Unit) => bill([item]).find(row => row.part === handle)?.count
    expect(packs(cabinet)).toEqual(packs(next))
    expect(newUnavailable([cabinet], [next])).toBe(handle)
  })

  it('protects automatically added rails, hinges, leg supports and drawer hardware', () => {
    const cabinet = unit('102.458.46')
    const frame = frameOf(cabinet)
    stock(catalog.rails[0], false)
    expect(newUnavailable([cabinet], [{ ...cabinet, mount: 'wall' }])).toBe(catalog.rails[0])
    stock(supportLeg(), false)
    expect(canAddLegs(frame)).toBe(false)
    expect(newUnavailable([cabinet], [{ ...cabinet, legs: '102.935.64' }])).toBe(supportLeg())
    const closed = structuredClone(cabinet)
    closed.columns[0].fronts = [door]
    stock(catalog.hinges[0], false)
    expect(availableFronts(frame, 640, 'door')).toEqual([])
    expect(newUnavailable([cabinet], [closed])).toBe(catalog.hinges[0])
    const drawers = unit('702.458.48')
    drawers.columns[0].fronts = [{ article: '002.916.74', heightMm: 380, type: 'drawer' }]
    stock(article('403.487.15'), false)
    expect(newUnavailable([], [drawers])).toBe(article('403.487.15'))
    expect(unit('702.458.48').runner).toBe('push')
    stock(article('803.515.17'), false)
    expect(newUnavailable([], [drawers])).toBe(article('803.515.17'))
    expect(availableFronts(frame, 380, 'drawer')).toEqual([])
  })

  it('excludes frames without structural shelves and retired top panels', () => {
    const frame = frameOf(unit('002.458.42'))
    for (const shelf of shelvesFor(frame)) stock(shelf, false)
    expect(frameInStock(frame)).toBe(false)
    const top = catalog.topPanels[0]
    stock(top, false)
    expect(newUnavailable([], [makePanel(top, 'A', 0)])).toBe(top)
  })
})
