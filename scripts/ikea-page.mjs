import { setTimeout as delay } from 'node:timers/promises'

const product = /^https:\/\/www\.ikea\.com\/hu\/hu\/p\/[a-z0-9-]+-(\d{8})\/$/

export function publicPrice(offer, listed) {
  const values = offer?.priceSpecification ?? [offer]
  const current = [values].flat().find(p => p && !p.priceType && !p.validForMemberTier)
  const price = Number(current?.price)
  if (current?.priceCurrency !== 'HUF' || !Number.isSafeInteger(price) || price <= 0 ||
      price !== Number(listed)) throw Error('Inconsistent product price')
  return price
}

export function storeStock(rows, id) {
  const stores = rows.filter(r => r.itemKey?.itemNo === id && r.classUnitKey?.classUnitType === 'STO')
  const purchasable = stores.filter(r => r.availableForCashCarry === true)
  const positive = purchasable.some(r => {
    const quantity = r.buyingOption?.cashCarry?.availability?.quantity
    return Number.isSafeInteger(quantity) && quantity > 0
  })
  if (!positive && (!stores.length || stores.some(r => typeof r.availableForCashCarry !== 'boolean') ||
    purchasable.some(r => !Number.isSafeInteger(r.buyingOption?.cashCarry?.availability?.quantity))))
    throw Error('No reliable store stock')
  return positive
}

async function check(page, source) {
  const id = source.match(product)?.[1]
  if (!id) throw Error('Invalid product URL')
  // Only observe the normal stock checks made by the public Hungarian product page.
  const stock = page.waitForResponse(response => {
    const url = new URL(response.url())
    return response.ok() && url.hostname === 'api.salesitem.ingka.com' &&
      url.pathname === '/availabilities/ru/hu' && !url.searchParams.has('stores') &&
      url.searchParams.get('itemNos')?.split(',').includes(id)
  }, {timeout: 18000}).catch(() => null)
  const res = await page.goto(source, { waitUntil: 'domcontentloaded', timeout: 24000 })
  if ([404,410].includes(res?.status())) return { available:false }
  if (!res?.ok()) throw Error('Product page unavailable')
  const { item, listed, sizes } = await page.evaluate(id => ({
    item: JSON.parse(document.getElementById('pip-range-json-ld')?.textContent ?? 'null'),
    listed: document.querySelector('[data-product-id="'+id+'"]')?.dataset.productPrice,
    sizes: Object.fromEntries([...document.querySelectorAll('[class$="__measurement-name"]')]
      .map(e => [e.textContent,e.nextElementSibling?.textContent])),
  }),id)
  if (item?.sku?.replaceAll('.','') !== id || !item?.offers?.url?.endsWith('-'+id+'/'))
    throw Error('Product ID mismatch')
  const priceHuf = publicPrice(item.offers,listed)
  const reply = await stock
  if (!reply) throw Error('Store stock unavailable')
  const {availabilities} = await reply.json()
  const available = storeStock(availabilities,id)
  const {sku,category,name,color,material,pattern} = item
  return { available, priceHuf, sku, category, name, color, material, pattern, sizes }
}

export async function inspect(sources, result) {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({locale:'hu-HU'})
    const queue = [...new Set(sources)]
    let failures = 0
    async function worker() {
      const page = await context.newPage()
      // Skip visual assets without disabling Chromium's shared HTTP cache.
      const client = await context.newCDPSession(page)
      await client.send('Network.enable')
      await client.send('Network.setBlockedURLs',{urls:['*.jpg*','*.png*','*.webp*','*.avif*','*.woff*','*.mp4*']})
      while (queue.length && failures < 8) {
        const url = queue.shift()
        let found
        for (let attempt=0;attempt<2;attempt++) {
          try { found = await check(page,url); break }
          catch (err) {
            found = { error:err.message.split('\n')[0] }
            if (!attempt) await delay(1200)
          }
        }
        if (found.error) failures++
        await result(url,found)
        await delay(350)
      }
    }
    await Promise.all([worker(),worker(),worker()])
  } finally { await browser.close() }
}

// Discovery only lists links for review. No new rug is added by this command.
export async function discoverRugs(ids) {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  const known = new Set([...ids].map(id => id.replaceAll('.', '')))
  const candidates = new Map()
  try {
    const page = await browser.newPage({ locale: 'hu-HU' })
    await page.route('**/*', route =>
      ['media', 'font', 'image'].includes(route.request().resourceType()) ? route.abort() : route.continue())
    for (const [category, pages] of [
      ['szonyegek-10653', 6], ['nagy-es-koezepes-meretu-szonyegek-10692', 4],
      ['kerek-szonyegek-20543', 1], ['kezzel-keszitett-szonyegek-39267', 1],
      ['futok-es-kis-meretu-szonyegek-10689', 2],
    ]) {
      const url = 'https://www.ikea.com/hu/hu/cat/' + category + '/?page=' + pages
      const res = await page.goto(url, { waitUntil: 'domcontentloaded' })
      if (!res?.ok()) throw Error('Rug category unavailable ' + url)
      await page.locator("main a[href*='/hu/hu/p/']").first().waitFor({ state: 'attached' })
      await delay(3500)
      const links = await page.locator("main a[href*='/hu/hu/p/']").evaluateAll(nodes => nodes.map(e => e.href))
      for (const href of links) {
        const id = href.match(product)?.[1]
        if (id && !known.has(id) && href.includes('-szonyeg-') &&
            !/gyerek|konyhai|toftlund-|csuszasgatlo|sandloepare/.test(href)) candidates.set(id, href)
      }
    }
  } finally { await browser.close() }
  return [...candidates.values()].sort()
}
