import { mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect, discoverRugs } from './ikea-page.mjs'

const catalogFile = 'src/catalog.json', rugsFile = 'src/stock/ikea.json'
const stamp = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date())
const read = async file => JSON.parse(await readFile(file,'utf8'))
const write = (file, data) => writeFile(file,JSON.stringify(data,null,2)+'\n')

async function refresh() {
  const writeChanges = process.argv.includes('--write')
  const [catalog,rugs] = await Promise.all([read(catalogFile),read(rugsFile)])
  const parts = Object.values(catalog).flat().filter(p => p.articleNumber)
  const items = [...parts,...rugs]
  const ids = new Set(items.map(item => item.articleNumber))
  if (!parts.length || !rugs.length || ids.size !== items.length) throw Error('Invalid IKEA catalogue')
  const changes = [], failed = []
  const bySource = new Map(items.map(item => [item.source,item]))
  if (bySource.size !== items.length) throw Error('Duplicate product links')
  const candidates = process.argv.includes('--discover') ? await discoverRugs(ids) : []
  const visited = new Set()
  await inspect([...bySource.keys()],(url, data) => {
    const item = bySource.get(url), id = item.articleNumber
    visited.add(id)
    if (data.error || !url.endsWith('-'+id.replaceAll('.','')+'/') ||
        (data.sku && data.sku !== id)) {
      failed.push({id,url,error:data.error ?? 'Unexpected SKU'})
      return
    }
    const before = { available:item.available, priceHuf:item.priceHuf }
    item.available = data.available
    if (data.priceHuf) {
      item.priceHuf = data.priceHuf
      item.priceDate = stamp
    }
    if (before.available !== item.available || before.priceHuf !== item.priceHuf)
      changes.push({id,before,after:{available:item.available,priceHuf:item.priceHuf},url})
  })

  const report = join(await mkdtemp(join(tmpdir(),'ikea-')),'report.json')
  const shortages = changes.filter(c => c.before.available && !c.after.available).length
  await write(report,{date:stamp,changes,failed,candidates})
  console.log({store:'IKEA',checked:visited.size,pricesChanged:changes.filter(c => c.before.priceHuf !== c.after.priceHuf).length,
    restocked:changes.filter(c => c.after.available && !c.before.available).length,unavailable:shortages,
    errors:failed.length,candidates:candidates.length,report})
  if (failed.length || visited.size !== items.length || shortages > items.length/3 ||
      !rugs.some(r => r.available) || !parts.some(p => p.available))
    throw Error('Review stock results. Previous IKEA catalogue unchanged.')
  if (!writeChanges) return
  catalog.catalogVersion = stamp
  await write(catalogFile+'.tmp',catalog)
  await write(rugsFile+'.tmp',rugs)
  await rename(catalogFile+'.tmp',catalogFile)
  await rename(rugsFile+'.tmp',rugsFile)
}

refresh().catch(error => { console.error(error.message); process.exitCode = 1 })
