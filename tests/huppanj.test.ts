import { describe, expect, it } from 'vitest'
import stock from '../src/stock/huppanj.json'

const { readBeanbag } = await import(new URL('../scripts/huppanj.mjs', import.meta.url).href)
const path = '/products/neo-babzsakfotel-pamut-retro-piros-sotetszurke-belso-huzattal'
const sku = '06-218-NEO-PR-Piros-Sotetszurke-fv'
function page(status = '1 Készleten.', change = {}) {
  const product = {
    '@type': 'Product', sku, url:path, name:'Neo Babzsákfotel, Pamut Retro - Piros - Sötétszürke (belső huzattal)',
    offers: [{sku, url:path+'?variant=123', priceCurrency:'HUF', price:49900,
      availability:'https://schema.org/InStock', ...change}]
  }
  return '<script type="application/ld+json">'+JSON.stringify(product)+'</script>'+
    '<product-inventory><span>Elérhetőség: </span><span>'+status+'</span>'+
    '<script type="application/json">"10 Készleten."</script></product-inventory>'
}

describe('HuppanjBele catalogue', () => {
  it('distinguishes every live model, material and colour combination', () => {
    const active = stock.filter(item => item.available)
    expect(active.length).toBeGreaterThan(0)
    expect(new Set(stock.map(item => item.articleNumber)).size).toBe(stock.length)
    expect(new Set(active.map(item => item.source)).size).toBe(active.length)
    expect(new Set(active.map(item => [item.model,item.material,item.color].join('|'))).size).toBe(active.length)
    for (const item of active) {
      expect(item.source).toMatch(/^https:\/\/huppanjbele\.hu\/products\/[\w-]+-belso-huzattal$/)
      expect(item.priceHuf).toBeGreaterThan(0)
      expect(item.priceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(Math.min(item.w,item.d,item.h)).toBeGreaterThan(0)
    }
  })

  it('preserves both colours for two-tone Neo products', () => {
    expect(readBeanbag(path,page())).toMatchObject({
      articleNumber:sku, color:'Piros / Sötétszürke', rgb:'#c4303a', accent:'#4c5157',
      model:'neo', priceHuf:49900, available:true
    })
  })

  it.each(['0 Készleten.', 'Nincs készleten', 'Elfogyott', 'Rendelhető'])('skips %s even with hidden stock text', status => {
    expect(readBeanbag(path,page(status))).toBeUndefined()
  })

  it.each([
    {sku:'other'}, {url:'/products/different'}, {price:0}, {priceCurrency:'EUR'},
    {availability:'https://schema.org/OutOfStock'}
  ])('stops on an inconsistent offer %j', change => {
    expect(() => readBeanbag(path,page('1 Készleten.',change))).toThrow()
  })

  it('fails closed without explicit quantities', () => {
    expect(() => readBeanbag(path,page('Készleten'))).toThrow()
    expect(() => readBeanbag(path,'')).toThrow()
  })
})
