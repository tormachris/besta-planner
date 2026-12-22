import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Only the public product page in a fresh session. The store may require a location before reporting stock.
export async function productText(page, item) {
  const response = await page.goto(item.source, { waitUntil: 'domcontentloaded', timeout: 30000 })
  if (page.url() !== item.source) throw Error('Unexpected product redirect')
  if ([404,410].includes(response?.status())) return null
  if (!response?.ok()) throw Error('HTTP '+response?.status())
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

export async function savedText(store, item, article, pages, today) {
  const file = join(pages, store+'-'+article+'.txt')
  const raw = await readFile(file, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (raw === undefined) return
  const [day, source, ...body] = raw.split(/\r?\n/)
  if (day !== today || source !== item.source) throw Error('Check date and product URL in '+file)
  const text = body.join('\n').trim()
  return ['404','410'].includes(text) ? null : text
}
