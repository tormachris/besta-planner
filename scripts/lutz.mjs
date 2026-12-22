import { readFile, rename, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { productText, savedText } from './lutz-page.mjs'
import { readRugOffer, rugArticle } from './lutz-stock.ts'
import candidates from './lutz-candidates.json' with { type: 'json' }

const { values } = parseArgs({ options: {
  write: { type: 'boolean' },
  store: { type: 'string' },
  pages: { type: 'string' },
} })
const stores = Object.keys(candidates).filter(store => !values.store || values.store === store)
if (!stores.length) throw Error('Expected --store moemax or --store lutz')
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date())

async function refresh(store, browser) {
  const file = 'src/stock/'+store+'.json'
  const old = JSON.parse(await readFile(file,'utf8'))
  const active = new Set(old.filter(row => row.listed).map(row => row.articleNumber))
  const found = new Map()
  const page = await browser?.newPage({ locale: 'hu-HU' })
  let checked = 0
  try {
    for (const item of candidates[store]) {
      const article = rugArticle(store, item.source)
      const text = page ? await productText(page, item) : await savedText(store, item, article, values.pages, today)
      if (text === undefined) continue
      checked++
      active.delete(article)
      if (text === null) continue
      const offer = readRugOffer(item, article, text)
      if (!offer) throw Error('Check selected article dimensions, colour and price for '+article)
      found.set(article, { ...offer, priceDate: today })
    }
  } finally {
    await page?.close()
  }
  const retired = old.filter(row => !found.has(row.articleNumber))
  const changed = old.filter(row => found.has(row.articleNumber) && row.priceHuf !== found.get(row.articleNumber).priceHuf)
  const offers = [...found.values()]
  console.log({store, checked, listed:offers.length, inStock:offers.filter(o => o.available).length,
    stockUnknown:offers.filter(o => o.stockUnknown).length, pricesChanged:changed.length,
    retired:retired.filter(row => row.listed).length, unchecked:active.size})
  if (active.size) throw Error('Missing checks for previously active variants')
  if (!found.size || found.size < old.filter(row => row.listed).length/2) {
    throw Error('No confirmed listings or large listing drop. Check product pages before updating')
  }
  if (values.write) {
    const rows = [...offers, ...retired.map(row => ({...row, listed:false, available:false, stockUnknown:undefined}))]
    await writeFile(file+'.tmp',JSON.stringify(rows,null,2)+'\n')
    await rename(file+'.tmp',file)
  }
}

const browser = values.pages ? undefined : await (await import('@playwright/test')).chromium.launch()
try {
  for (const store of stores) {
    await refresh(store, browser).catch(error => {
      console.error(store, error.message.split('\n')[0])
      process.exitCode = 1
    })
  }
} finally {
  await browser?.close()
}
