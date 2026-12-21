import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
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

// Only the public product page in a fresh session. The store may require a location before reporting stock.
async function productText(page, item) {
  const response = await page.goto(item.source, { waitUntil: 'domcontentloaded', timeout: 30000 })
  if ([404,410].includes(response?.status())) return ''
  if (!response?.ok()) throw Error('HTTP '+response?.status())
  if (page.url() !== item.source) throw Error('Unexpected product redirect')
  await page.getByText(/Cikkszám/i).first().waitFor({ timeout: 10000 })
  const location = page.getByPlaceholder(/Irányítószám\/város/i).first()
  if (await location.isVisible()) {
    await location.fill('Budapest', { timeout: 5000 })
    const city = page.getByRole('option', { name: /Budapest/i }).first()
    if (await city.waitFor({ timeout: 3000 }).then(()=>true,()=>false)) {
      await city.click({ timeout: 5000 })
      await page.getByText(/készleten|raktáron|azonnal elvihető/i).first().waitFor({ timeout: 5000 }).catch(()=>{})
    }
  }
  return page.locator('body').innerText()
}

async function savedText(store, item, article) {
  const file = join(values.pages, store+'-'+article+'.txt')
  const raw = await readFile(file, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!raw) return
  const [day, source, ...body] = raw.split(/\r?\n/)
  if (day !== today || source !== item.source) throw Error('Check date and product URL in '+file)
  return body.join('\n')
}

async function refresh(store, browser) {
  const file = 'src/stock/'+store+'.json'
  const old = JSON.parse(await readFile(file,'utf8'))
  const active = new Set(old.filter(row => row.available).map(row => row.articleNumber))
  const found = new Map()
  const page = await browser?.newPage({ locale: 'hu-HU' })
  let checked = 0
  try {
    for (const item of candidates[store]) {
      const article = rugArticle(store, item.source)
      const text = page ? await productText(page, item) : await savedText(store, item, article)
      if (text == null) continue
      checked++
      active.delete(article)
      const offer = readRugOffer(item, article, text)
      if (offer) found.set(article, { ...offer, priceDate: today })
    }
  } finally {
    await page?.close()
  }
  const retired = old.filter(row => !found.has(row.articleNumber))
  const changed = old.filter(row => found.has(row.articleNumber) && row.priceHuf !== found.get(row.articleNumber).priceHuf)
  console.log({store, checked, inStock: found.size, pricesChanged: changed.length,
    retired: retired.filter(row => row.available).length, unchecked: active.size})
  if (active.size) throw Error('Missing checks for previously active variants')
  if (!found.size || found.size < old.filter(row => row.available).length/2) {
    throw Error('No confirmed stock or large stock drop. Check availability before updating')
  }
  if (values.write) {
    const rows = [...found.values(), ...retired.map(row => ({...row, available:false}))]
    await writeFile(file+'.tmp',JSON.stringify(rows,null,2)+'\n')
    await rename(file+'.tmp',file)
  }
}

const browser = values.pages ? undefined : await chromium.launch()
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
