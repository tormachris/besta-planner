import { mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect, discoverRugs } from './ikea-page.mjs'

const catalogFile = 'src/catalog.json', rugsFile = 'src/stock/ikea.json', lampsFile = 'src/stock/lamps.json'
const stamp = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date())
const read = async file => JSON.parse(await readFile(file,'utf8'))
const write = (file, data) => writeFile(file,JSON.stringify(data,null,2)+'\n')

async function refresh() {
  const writeChanges = process.argv.includes('--write')
  const lampsOnly = process.argv.includes('--lamps')
  const [catalog,rugs,lamps] = await Promise.all([read(catalogFile),read(rugsFile),read(lampsFile)])
  const parts = Object.values(catalog).flat().filter(p => p.articleNumber)
  const all = [...parts,...rugs,...lamps]
  const ids = new Set(all.map(item => item.articleNumber))
  if (!parts.length || !rugs.length || !lamps.length || ids.size !== all.length) throw Error('Invalid IKEA catalogue')
  const items = lampsOnly ? lamps : all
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
      !lamps.some(l => l.available) || (!lampsOnly && (!rugs.some(r => r.available) || !parts.some(p => p.available))))
    throw Error('Review stock results. Previous IKEA catalogue unchanged.')
  if (!writeChanges) return
  catalog.catalogVersion = stamp
  const updates = [[lampsFile,lamps]]
  if (!lampsOnly) updates.push([catalogFile,catalog], [rugsFile,rugs])
  for (const [file, data] of updates) await write(file+'.tmp',data)
  for (const [file] of updates) await rename(file+'.tmp',file)
}

refresh().catch(error => { console.error(error.message); process.exitCode = 1 })
