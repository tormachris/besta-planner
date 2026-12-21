import { describe, expect, it } from 'vitest'
import catalogs from '../scripts/lutz-candidates.json'
import { readRugOffer, rugArticle } from '../scripts/lutz-stock'

describe('Hungarian rug listing checks', () => {
  it.each(['lutz','moemax'] as const)('uses distinct product pages and plausible dimensions for %s', store => {
    const articles = new Set<string>()
    for (const item of catalogs[store]) {
      const article = rugArticle(store,item.source)
      expect(articles.has(article)).toBe(false)
      articles.add(article)
      expect(item.w).toBeGreaterThan(0)
      expect(item.d).toBeGreaterThan(0)
      expect(item.rgb).toMatch(/^#[0-9a-f]{6}$/i)
      expect(item.accent).toMatch(/^#[0-9a-f]{6}$/i)
      expect(item.shape).toMatch(/^(rect|round)$/)
      expect(item.pattern).toMatch(/^(plain|geometric|traditional|abstract|striped|woven)$/)
      expect(item).not.toHaveProperty('available')
      expect(item).not.toHaveProperty('priceHuf')
    }
  })

  it('only accepts the selected retailer and exact SKU', () => {
    expect(() => rugArticle('moemax',catalogs.lutz[0].source)).toThrow()
    expect(() => rugArticle('lutz',catalogs.lutz[0].source+'?redirect')).toThrow()
  })

  const item = catalogs.lutz[0]
  const article = rugArticle('lutz',item.source)
  const offer = [
    'Cikkszám '+article,'VINTAGE SZŐNYEG','bézs textil szélesség/hosszúság: 160/230 cm',
    'szálmagasság kb.: 12 mm','79 990,‒ Ft helyett','69\u00a0990,‒ Ft','ÁFA-val','Kosárba',
    'Szállítás vagy elvitel','Készleten','Szolgáltatások','Másik termék','Készleten'
  ].join('\n')
  it('reads the gross sale price for the exact size and colour', () => {
    expect(readRugOffer(item,article,offer)).toMatchObject({articleNumber:article,priceHuf:69990,h:12,available:true})
  })

  it.each([
    ['Készleten','Irányítószám/város'], ['Készleten','Megrendelhető'], ['Készleten','Nincs készleten'],
    ['Készleten','Raktáron 2 hét múlva'], ['Készleten','0 db készleten'], ['Készleten','Elfogyott\nKészleten'],
    ['Készleten','Csak online elérhető termék\nRaktáron'], ['bézs','sötétbézs'], ['bézs','fehér, bézs'],
    ['Szállítás vagy elvitel','Forgalmazza és szállítja: Partner'],
    ['160/230','120/180'], ['69\u00a0990,‒ Ft','€120'], [article,'0000000000']
  ])('skips missing or conflicting evidence for %s replaced with %s', (before,after) => {
    expect(readRugOffer(item,article,offer.replace(before,after))).toBeUndefined()
  })

  it('requires a diameter for round rugs and never infers an unlisted height', () => {
    const round = {...item,shape:'round',d:1600,h:undefined}
    const listing = offer.replace('szélesség/hosszúság: 160/230','átmérő: 160').replace('Készleten','2 db raktáron')
    expect(readRugOffer(round,article,listing)?.priceHuf).toBe(69990)
    expect(readRugOffer(round,article,listing.replace('12 mm',''))).toBeUndefined()
    expect(readRugOffer(round,article,offer)).toBeUndefined()
  })
})
