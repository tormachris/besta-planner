export type RugCandidate = {
  source: string
  nameHu: string
  color: string
  shape: string
  w: number
  d: number
  h?: number
}

export function rugArticle(store: 'moemax' | 'lutz', source: string) {
  const match = /^https:\/\/www\.(moemax|xxxlutz)\.hu\/p\/[a-z0-9-]+-00(\d{10})$/.exec(source)
  if (!match || match[1] !== (store === 'lutz' ? 'xxxlutz' : store)) {
    throw Error('Invalid Hungarian rug product URL')
  }
  return match[2]
}

// Restrict every check to this SKU and the delivery block above the product recommendations.
export function readRugOffer(item: RugCandidate, articleNumber: string, text: string) {
  const page = text.normalize('NFC').toLowerCase().replace(/[\t \u00a0\u202f]+/g, ' ')
  const article = /cikkszám\s*:?\s*(\d+)/.exec(page)
  if (!article || article[1] !== articleNumber) return
  const product = page.slice(article.index).split(/szolgáltatások|erről a cikkről|ebből a sorozatból|hasonló termékek/)[0]
  const delivery = /szállítás vagy elvitel|forgalmazza és szállítja/.exec(product)
  if (!delivery) return
  const details = product.slice(0, delivery.index)
  const stock = product.slice(delivery.index)
  const seller = /forgalmazza és szállítja:\s*([^\n]+)/.exec(stock)
  const retailer = item.source.startsWith('https://www.moemax.hu/') ? 'mömax' : 'xxxlutz'
  if (seller && seller[1].trim() !== retailer) return
  if (/cikkszám|nincs (?:készleten|raktáron)|elfogyott|nem elérhető|csak online elérhető/.test(stock)) return
  if (/nincs raktáron|gyerekszőnyeg|dizájn:\s*állat/.test(details)) return
  if (!stock.split(/\r?\n/).some(line =>
    /^(?:[1-9]\d* db )?(?:készleten|raktáron|azonnal elvihető)$/.test(line.trim())
  )) return

  const description = details.replace(/\s+/g,' ')
  const size = /(szélesség\/hosszúság|átmérő):\s*(\d+)(?:\s*\/\s*(\d+))?\s*cm/.exec(description)
  if (!size || Number(size[2])*10 !== item.w || Number(size[3] ?? size[2])*10 !== item.d) return
  if ((size[1] === 'átmérő') !== (item.shape === 'round')) return
  if (/forma:\s*(?:hatszögletű|szabálytalan|ovális)/.test(description)) return
  const color = description.slice(0,size.index).replace(/(?: (?:műanyag, )?textil)?\s*$/, '').trim()
  const expected = item.color.toLowerCase()
  if (!color.endsWith(' '+expected) || color.endsWith(', '+expected)) return

  const price = /(?:^|\n)\s*(\d{1,3}(?: \d{3})+|\d+)(?:,[-‒–])?\s*ft\s*(?:megtakarítás: [\d,.]+%\.?\s*)?áfa-val/.exec(details)
  const priceHuf = Number(price?.[1].replaceAll(' ', ''))
  if (!Number.isSafeInteger(priceHuf) || priceHuf <= 0) return
  const pile = /szálmagasság(?: kb\.)?:\s*(\d+)\s*mm/.exec(description)
  const h = Number(pile?.[1]) || item.h
  if (!h || h < 1 || h > 100) return
  return { articleNumber, ...item, h, priceHuf, available: true }
}
