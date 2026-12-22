import { readFile, rename, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { inspect } from './ikea-page.mjs'
import { productText, savedText } from './lutz-page.mjs'
import { readOffer } from './lutz-stock.ts'

const { values: { store, pages, write } } = parseArgs({ options: {
  store: { type:'string' }, pages: { type:'string' }, write: { type:'boolean' },
} })
const names = { ikea:'IKEA', lutz:'XXXLutz', moemax:'Mömax' }
if (!Object.hasOwn(names,store) || (pages && store==='ikea'))
  throw Error('Expected --store ikea, lutz or moemax. Only lutz and moemax support --pages')

const file = 'src/stock/plants.json'
const all = JSON.parse(await readFile(file,'utf8'))
const items = all.filter(item => item.store === names[store])
const today = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Budapest' }).format(new Date())
const offers = new Map()
const urlPattern = {
  ikea: /^https:\/\/www\.ikea\.com\/hu\/hu\/p\/[a-z0-9-]+-(\d{8})\/$/,
  moemax: /^https:\/\/www\.moemax\.hu\/p\/[a-z0-9-]+-00([0-9A-Z]{8,10})$/i,
  lutz: /^https:\/\/www\.xxxlutz\.hu\/p\/[a-z0-9-]+-00([0-9A-Z]{8,10})$/i,
}[store]
for (const item of items) {
  if (item.source.match(urlPattern)?.[1] !== item.articleNumber.replaceAll('.',''))
    throw Error('Check Hungarian product URL for '+item.articleNumber)
}

if (store === 'ikea') {
  await inspect(items.map(item=>item.source), (url, found) => {
    if (found.error) throw Error(url+' '+found.error)
    offers.set(url, found.sku ? { priceHuf:found.priceHuf, available:found.available } : null)
  })
} else {
  const browser = pages ? undefined : await (await import('@playwright/test')).chromium.launch()
  try {
    const page = await browser?.newPage({locale:'hu-HU'})
    for (const item of items) {
      const text = page ? await productText(page,item) : await savedText(store,item,item.articleNumber,pages,today)
      if (text === undefined) continue
      const offer = text === null ? null : readOffer(item.articleNumber,text,store)
      if (offer === undefined) throw Error('Check article number and price for '+item.articleNumber)
      offers.set(item.source,offer)
    }
  } finally {
    await browser?.close()
  }
}

if (!offers.size || (!pages && offers.size !== items.length)) throw Error('Incomplete product check')
let retired = 0
for (const item of items) {
  const offer = offers.get(item.source)
  if (offer === undefined) continue
  if (offer === null && item.listed) retired++
  delete item.stockUnknown
  Object.assign(item, offer ? { ...offer, listed:true, priceDate:today } : { listed:false, available:false })
}
const listed = items.filter(item => item.listed)
console.log({store, checked:offers.size, unchecked:items.length-offers.size, retired, listed:listed.length,
  inStock:listed.filter(item=>item.available).length, stockUnknown:listed.filter(item=>item.stockUnknown).length})
if (!listed.length || retired > listed.length) throw Error('Large listing drop. Review product pages before updating')
if (write) {
  await writeFile(file+'.tmp',JSON.stringify(all,null,2)+'\n')
  await rename(file+'.tmp',file)
}
