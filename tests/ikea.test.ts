import { describe, expect, it } from 'vitest'
import rugs from '../src/stock/ikea.json'
import { catalog } from '../src/catalog'

const helper = '../scripts/ikea-page.mjs'
const { publicPrice, storeStock } = await import(helper)

describe('IKEA Hungary catalogue checks', () => {
  const itemNo = '12345678'
  const row = {
    itemKey: { itemNo }, classUnitKey: { classUnitType: 'STO' },
    availableForCashCarry: true, buyingOption: { cashCarry: { availability: { quantity: 3 } } },
  }
  it('requires positive cash-and-carry inventory for this exact article', () => {
    const unavailable = { ...row, availableForCashCarry: false }
    expect(storeStock([unavailable, row], itemNo)).toBe(true)
    expect(storeStock([unavailable], itemNo)).toBe(false)
    expect(storeStock([{ ...row, buyingOption: { cashCarry: { availability: { quantity: 0 } } } }], itemNo)).toBe(false)
    expect(() => storeStock([row], '87654321')).toThrow()
    expect(() => storeStock([{ ...row, classUnitKey: { classUnitType: 'DS' } }], itemNo)).toThrow()
    expect(() => storeStock([{ ...row, buyingOption: {} }], itemNo)).toThrow()
  })

  it('uses the public price and ignores member-only and previous prices', () => {
    const offer = { priceCurrency: 'HUF', price: '24990' }
    expect(publicPrice(offer, '24990')).toBe(24990)
    const prices = [
      { ...offer, validForMemberTier: 'IKEA Family', price: '17490' },
      { ...offer, priceType: 'StrikethroughPrice', price: '39990' }, offer,
    ]
    expect(publicPrice({ priceSpecification: prices }, 24990)).toBe(24990)
    expect(() => publicPrice({ priceSpecification: prices }, 17490)).toThrow()
    expect(() => publicPrice({ ...offer, priceCurrency: 'EUR' }, 24990)).toThrow()
    expect(() => publicPrice({ ...offer, price: '0' }, 0)).toThrow()
  })

  it('keeps verified products uniquely identifiable on the Hungarian site', () => {
    const parts = Object.values(catalog).flat().filter(p => typeof p === 'object' && 'articleNumber' in p)
    const seen = new Set<string>()
    for (const p of [...parts, ...rugs]) {
      expect(typeof p.available).toBe('boolean')
      expect(seen.has(p.articleNumber)).toBe(false)
      seen.add(p.articleNumber)
      expect(p.source).toMatch(/^https:\/\/www\.ikea\.com\/hu\/hu\/p\//)
      expect(p.source?.endsWith('-' + p.articleNumber.replaceAll('.', '') + '/')).toBe(true)
    }
    expect(rugs.some(r => r.available)).toBe(true)
    for (const rug of rugs) {
      expect([rug.w, rug.h, rug.d, rug.priceHuf].every(n => Number.isSafeInteger(n) && n > 0)).toBe(true)
      expect(rug.source).not.toMatch(/gyerek|sandloepare|csuszasgatlo/)
      expect(rug.rgb).toMatch(/^#[a-f0-9]{6}$/)
      expect(rug.accent).toMatch(/^#[a-f0-9]{6}$/)
      expect(rug.shape).toMatch(/^(rect|oval|round)$/)
      if (rug.shape === 'round') expect(rug.w).toBe(rug.d)
    }
  })
})
