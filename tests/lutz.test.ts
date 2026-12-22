import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'
import catalogs from '../scripts/lutz-candidates.json'
import { readOffer, readRugOffer, rugArticle } from '../scripts/lutz-stock'
import lutz from '../src/stock/lutz.json'
import moemax from '../src/stock/moemax.json'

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

  it.each(['lutz','moemax'] as const)('has a varied selection of Hungarian listings for %s', store => {
    const rows = { lutz, moemax }[store].filter(row => row.listed)
    expect(new Set(rows.map(row => row.shape))).toEqual(new Set(['rect','round']))
    expect(new Set(rows.map(row => row.pattern)).size).toBeGreaterThanOrEqual(3)
    expect(new Set(rows.map(row => row.articleNumber)).size).toBe(rows.length)
    for (const row of rows) {
      expect(row.articleNumber).toBe(rugArticle(store,row.source))
      expect(catalogs[store]).toContainEqual(expect.objectContaining({
        source:row.source, shape:row.shape, color:row.color, w:row.w, d:row.d
      }))
      expect(row.h).toBeGreaterThan(0)
      expect(row.priceHuf).toBeGreaterThan(0)
      expect(row.priceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      if ('stockUnknown' in row && row.stockUnknown) expect(row.available).toBe(false)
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
    expect(readRugOffer(item,article,offer)).toMatchObject({articleNumber:article,priceHuf:69990,h:12,available:true,listed:true})
  })

  it.each(['Irányítószám/város','Megrendelhető','Raktáron 2 hét múlva'])('keeps listings with unknown stock for %s', status => {
    const row = readRugOffer(item,article,offer.replace('Készleten',status))
    expect(row).toMatchObject({priceHuf:69990,listed:true,available:false,stockUnknown:true})
  })

  it.each(['Nincs készleten','0 db készleten','Elfogyott\nKészleten','Csak online elérhető termék\nRaktáron'])(
    'keeps listings without local stock for %s', status => {
      const row = readRugOffer(item,article,offer.replace('Készleten',status))
      expect(row).toMatchObject({listed:true,available:false})
      expect(row).not.toHaveProperty('stockUnknown')
    }
  )

  it.each(['45360261','06090BVC','12345ABC89'])('checks exact product identifiers outside rugs for %s', sku => {
    const page = 'Cikkszám: '+sku+'\n12 490,‒ Ft\nMegtakarítás: 20%.\nÁFA-val\nForgalmazza és szállítja: mömax\nRaktáron'
    expect(readOffer(sku,page,'moemax')).toEqual({priceHuf:12490, available:true})
    expect(readOffer(sku,page,'lutz')).toBeUndefined()
    expect(readOffer(sku,page.replace(sku,sku+'B'))).toBeUndefined()
    expect(readOffer(sku,page.replace('ÁFA-val',''))).toBeUndefined()
    expect(readOffer(sku,page.replace('Raktáron','Hasonló termékek\nKészleten'))).toEqual({
      priceHuf:12490, available:false, stockUnknown:true
    })
  })

  it.each([
    ['bézs','sötétbézs'], ['bézs','fehér, bézs'],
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

  it('only archives removed product pages and refuses incomplete refreshes', {timeout:15000}, async () => {
    const cwd = mkdtempSync(join(tmpdir(),'rug-check-'))
    try {
      mkdirSync(join(cwd,'src/stock'), {recursive:true})
      const file = join(cwd,'src/stock/lutz.json')
      const first = lutz.find(row => row.articleNumber === article)!
      const other = lutz.find(row => row.listed && row.articleNumber !== article)!
      const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Budapest'}).format(new Date())
      const refresh = () => promisify(execFile)(process.execPath, [
        resolve('scripts/lutz.mjs'),'--store','lutz','--pages',cwd,'--write'
      ], {cwd})
      const save = (row:typeof first, text:string) => writeFileSync(join(cwd,'lutz-'+row.articleNumber+'.txt'),
        [today,row.source,text].join('\n'))
      const read = () => JSON.parse(readFileSync(file,'utf8'))
      writeFileSync(file,JSON.stringify([first,other]))
      save(first,offer.replace('Készleten','Nincs készleten'))
      await expect(refresh()).rejects.toMatchObject({code:1})
      expect(read()).toEqual([first,other])
      save(other,'403')
      await expect(refresh()).rejects.toMatchObject({code:1})
      expect(read()).toEqual([first,other])
      save(other,'410')
      await refresh()
      expect(read()[0]).toMatchObject({articleNumber:article,listed:true,available:false,priceHuf:69990})
      expect(read()[1]).toMatchObject({articleNumber:other.articleNumber,listed:false,available:false,w:other.w,d:other.d})
      expect(read()[1]).not.toHaveProperty('stockUnknown')
    } finally {
      rmSync(cwd, {recursive:true,force:true})
    }
  })
})
