import { describe, expect, it } from 'vitest'
import { bill, categories, csv, total } from '../src/bom'
import { article, boxesFor, catalog, frontsFor, runnersFor, shelvesFor, stacks } from '../src/catalog'
import data from '../src/catalog.json'
import { makePanel, makeUnit } from '../src/model'
import type { Item, Section } from '../src/types'

const groups = [
  'frames', 'fronts', 'shelves', 'drawerBoxes', 'runners',
  'hinges', 'rails', 'legs', 'handles', 'topPanels',
] as const

describe('Hungarian catalogue', () => {
  it('identifies each article once, with its own source, finish and pack price', () => {
    const seen = new Set<string>()
    const finishes = new Set(catalog.finishes.map(f => f.id))
    expect(finishes.size).toBe(catalog.finishes.length)
    for (const group of groups) {
      expect(categories[group]).toBeTruthy()
      expect(data[group].length).toBeGreaterThan(0)
      for (const part of data[group]) {
        const id = part.articleNumber
        expect(id).toMatch(/^\d{3}\.\d{3}\.\d{2}$/)
        expect(seen.has(id), id).toBe(false)
        seen.add(id)
        expect(article(id)).toBe(part)
        expect(part.category).toBe(group)
        expect(part.nameHu.trim()).not.toBe('')
        expect(finishes.has(part.finish), id).toBe(true)
        expect([part.w, part.h, part.d, part.priceHuf].every(n => Number.isInteger(n) && n >= 0), id).toBe(true)
        expect(part.priceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        if ('packSize' in part) expect(part.packSize).toBeGreaterThan(0)
        if (part.verified) {
          expect(part.priceHuf).toBeGreaterThan(0)
          const url = new URL(part.source ?? '')
          expect(url.origin).toBe('https://www.ikea.com')
          expect(url.pathname).toMatch(/^\/hu\/hu\/p\//)
          expect(url.pathname.endsWith('-' + id.replaceAll('.', '') + '/')).toBe(true)
        }
      }
    }
  })

  it('supplies a profile for every front and a complete stack for every frame', () => {
    const lines = new Set(catalog.frontLines.map(line => line.line))
    expect(lines.size).toBe(catalog.frontLines.length)
    for (const front of catalog.fronts) {
      expect(lines.has(front.line)).toBe(true)
      expect(front.types.length).toBeGreaterThan(0)
      expect(catalog.rules.frontHeights).toContain(front.h)
      expect(front.w).toBe(600)
      expect(front.d).toBeGreaterThan(0)
    }
    for (const frame of catalog.frames) {
      const options = stacks(frame)
      expect(options.length, frame.articleNumber).toBeGreaterThan(0)
      for (const heights of options) {
        expect(heights.reduce((sum, h) => sum + h, 0)).toBe(frame.h)
        if (heights.length > 1 && frame.requiredShelves) {
          const joins = heights.map((_, i) => heights.slice(0, i + 1).reduce((sum, h) => sum + h, 0))
          for (let h = 640; h < frame.h; h += 640) expect(joins).toContain(h)
        }
      }
      if (frame.tvBench || frame.h > 640) expect(frame.wallMountable).toBe(false)
      if (frame.legCompatible) {
        expect(catalog.rules.legsByFrameWidth[frame.w]).toBeGreaterThan(0)
        expect(catalog.rules.supportLegsByFrameWidth[frame.w]).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('pairs drawers with matching boxes and runners and excludes glass from structural shelves', () => {
    for (const frame of catalog.frames) {
      const shelves = shelvesFor(frame)
      expect(shelves.some(s => s.finish === frame.finish)).toBe(true)
      if (frame.requiredShelves) expect(shelves.some(s => s.finish === 'glass')).toBe(false)
      for (const h of [260, 380]) {
        const drawers = frontsFor(frame, h, 'drawer')
        if (frame.d === 200) {
          expect(drawers).toHaveLength(0)
          continue
        }
        expect(drawers.length).toBeGreaterThan(0)
        expect(boxesFor(frame, h).find(b => b.finish === frame.finish)?.h).toBe(h === 260 ? 150 : 250)
        for (const mode of ['soft', 'push'] as const) {
          expect(runnersFor(frame).some(r => r.modes.includes(mode))).toBe(true)
        }
      }
    }
  })
})

const unit = (id: string) => makeUnit(catalog.frames.find(f => f.articleNumber === id)!, 'A', 0)
const section = (id: string, type: Section['type']): Section => ({ article: id, heightMm: article(id).h, type })
const quantities = (items: Item[]) => Object.fromEntries(bill(items).map(line => [line.part.articleNumber, line.count]))

describe('bill of materials', () => {
  it('matches the published parts and price for IKEA Hungary combination 094.892.32', () => {
    // Checked 2026-12-21 against https://www.ikea.com/hu/hu/p/besta-falra-szerelheto-szekrenykombinacio-feher-glassvik-feher-vzoeld-atlatszo-ueveg-s09489232/
    const cabinet = unit('102.458.46')
    cabinet.mount = 'wall'
    cabinet.columns.forEach(column => {
      column.fronts = [section('405.409.02', 'glass')]
      column.shelf = '602.955.32'
      column.extraShelves = 1
    })
    expect(quantities([cabinet])).toEqual({
      '102.458.46': 1, '405.409.02': 2, '602.955.32': 2, '704.883.18': 2, '802.612.58': 2,
    })
    expect(total(bill([cabinet]))).toBe(59_800)
  })

  it('distinguishes a shared door/drawer front and selects both drawer box sizes and runner modes', () => {
    const base = unit('302.458.50')
    base.runner = 'push'
    base.columns[0].fronts = [section('002.916.74', 'drawer'), section('102.916.78', 'drawer')]
    const door = unit('702.458.48')
    door.columns[0].fronts = [section('002.916.74', 'door')]
    expect(quantities([base, door])).toEqual({
      '302.458.50': 1, '702.458.48': 1, '002.916.74': 2, '102.916.78': 1,
      '703.515.13': 1, '803.515.17': 1, '304.883.15': 2, '802.612.58': 1,
    })
    base.runner = 'soft'
    expect(quantities([base])['403.487.15']).toBe(2)
  })

  it('rounds handles across units, excludes integrated handles and includes required shelves and hinges', () => {
    const tall = unit('002.458.42')
    tall.columns[0].fronts = [section('204.684.31', 'door')]
    const short = unit('102.458.46')
    short.columns[0].fronts = [section('502.916.76', 'door')]
    short.columns[1].fronts = [section('405.409.02', 'glass')]
    tall.handle = short.handle = '103.384.16'
    expect(quantities([tall, short])).toEqual({
      '002.458.42': 1, '102.458.46': 1, '204.684.31': 1, '502.916.76': 1,
      '405.409.02': 1, '002.955.54': 2, '802.612.58': 4, '103.384.16': 1,
    })
  })

  it('adds leg packs, support legs and independent top panels exactly once', () => {
    const frames = ['302.458.50', '102.458.46', '004.740.70'].map(unit)
    frames.forEach(frame => { frame.legs = '102.935.64' })
    const panel = makePanel(article('804.963.65'), 'A', 1800)
    expect(quantities([...frames, panel])).toEqual({
      '302.458.50': 1, '102.458.46': 1, '004.740.70': 1,
      '102.935.64': 6, '502.936.04': 3, '804.963.65': 1,
    })
  })

  it('exports Hungarian CSV with escaped fields, verification status and total', () => {
    const [row] = bill([unit('302.458.50')])
    const part = { ...row.part, nameHu: 'BESTÅ "váz"; 60 cm', verified: false }
    const rows = csv([{ ...row, part }]).split('\r\n')
    expect(rows[0]).toMatch(/^\uFEFF"Kategória";"Cikkszám"/)
    expect(rows[1]).toContain('"302.458.50";"BESTÅ ""váz""; 60 cm";"fehér"')
    expect(rows[1]).toContain('"ellenőrizetlen"')
    expect(rows[2]).toContain('"Részösszeg"')
    expect(rows[3]).toContain('"Összesen";"";"";"";"' + row.total + '"')
  })
})
