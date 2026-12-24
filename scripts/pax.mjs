import { readFile, rename, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const product = /^https:\/\/www\.ikea\.com\/hu\/hu\/p\/[a-z0-9-]*-s?(\d{8})\/$/
const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date())
const article = id => id.slice(0,3)+'.'+id.slice(3,6)+'.'+id.slice(6)
const standalone = (name,type) => name.startsWith('PAX') && !type.startsWith('Tolóajtóváz')

// IKEA shows at most six alternative articles on each card. The colour and
// size pickers contain the remaining article numbers, including leading zeroes.
export function expand(groups) {
  const result = new Map()
  for (const g of groups) {
    const visible = new Map([g,...(g.variants ?? [])].map(p=>[p.itemNo,p]))
    const ids = new Set(visible.keys())
    for (const axis of g.variations ?? []) for (const value of axis.values) {
      for (const id of value.products) ids.add(id)
    }
    if (ids.size !== 1+(g.count ?? 0)) throw Error('Incomplete PAX variants for '+g.itemNo)
    for (const id of ids) {
      const row = visible.get(id)
      const pipUrl = row?.pipUrl ?? 'https://www.ikea.com/hu/hu/p/-'+(g.id.startsWith('s')?'s':'')+id+'/'
      if (!/^\d{8}$/.test(id) || product.exec(pipUrl)?.[1] !== id || result.has(id))
        throw Error('Invalid or duplicate PAX article '+id)
      result.set(id, {
        name:row?.name ?? g.name, description:row?.typeName ?? g.typeName,
        color:row?.validDesignText, size:row?.itemMeasureReferenceText, price:row?.salesPrice, pipUrl,
      })
    }
  }
  return result
}

export function fittings(name,type,size) {
  // A few PLATSA doors with HJÄLPA hinges also appear under PAX.
  if (['STRAUMEN','SKATVAL'].includes(name) && size.startsWith('60x')) return null
  let kind
  if (type.startsWith('Tolóajtóváz')) kind='rail'
  else if (type==='Tolóajtópár') kind='slidingDoor'
  else if (type.startsWith('4 panel')) kind='panel'
  else if (/ajtó/i.test(type) && /pánt/.test(type)) kind='door'
  else if (/^(Tükörajtó|Ajtó)$/.test(type)) kind='front'
  else if (/fogantyú|gomb/i.test(type)) kind='handle'
  else if (/világítás/i.test(type) || ['FÖRNIMMA','TRÅDFRI','KÖLVATTEN'].includes(name)) kind='lighting'
  else if (name==='KOMPLEMENT' && !/záródó alkatrész|ajtónyitó|Lyuktakaró/.test(type)) kind='interior'
  else kind='accessory'
  const result = {kind}
  const match = size.match(/^([\d.x-]+) (mm|cm|m)\b/)
  if (!match) return result
  const factor = {mm:1,cm:10,m:1000}[match[2]]
  const [w,d,h] = match[1].split('x').map(value=>Math.round(Number(value.split('-')[0])*factor))
  if (type==='Kihúzható sín kosárhoz') result.d=w
  else result.w=w
  if (d) result[['door','front','slidingDoor','panel','rail'].includes(kind)?'h':'d']=d
  if (h) result.h=h
  return result
}

function base(id,row,info) {
  if (info && info.sku!==article(id)) throw Error('Wrong PAX detail record for '+id)
  const source = info?.source ?? row.pipUrl
  const size = row.size || info?.size || ''
  const priceHuf = info?.price ?? row.price
  if (product.exec(source)?.[1]!==id || !Number.isSafeInteger(priceHuf) || priceHuf<=0 ||
      (row.price && row.price!==priceHuf)) throw Error('Check PAX price or URL for '+id)
  const color = row.color || info?.description.slice(row.description.length).replace(/^,\s*/,'') || ''
  return {
    articleNumber:article(id), nameHu:row.name, description:row.description,
    colorName:color.charAt(0).toUpperCase()+color.slice(1), size, priceHuf, priceDate:date, source,
  }
}

export function accessory(id,row,info) {
  const listing=base(id,row,row.price ? undefined : info)
  const attributes=fittings(listing.nameHu,listing.description,listing.size)
  return attributes && {...listing,...attributes}
}

export const serialize = rows => '[\n'+rows.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n'


function cm(value) {
  const match=value?.match(/^(\d+(?:[.,]\d+)?) cm$/)
  return match && Math.round(Number(match[1].replace(',','.'))*10)
}

function modules(parts) {
  return parts.filter(p=>/ x (Gardróbváz|Extra elem középre|Extra sorvégi elem)$/.test(p.title))
    .flatMap(p=>Array.from({length:parseInt(p.title,10)},()=>p.size.split('x').map(s=>parseInt(s,10)*10)))
}

// The two shorter variants have the same frame and add-on layout as the
// measured 196.074.71 and 996.000.36 sets. IKEA omits their assembled sizes.
const cornerRuns = {'996.074.67':[2454,1804],'196.000.35':[2104,1804]}

export function furniture({sku,name,description,parts,sizes,size}) {
  const measures=Object.fromEntries(sizes.map(({name,measure})=>[name,cm(measure)]))
  const frames=modules(parts)
  const frameWidths=frames.map(([width])=>width)
  const h=measures.Magasság || ({2010:2012,2360:2364}[frames[0]?.[2]])
  if (description.startsWith('Sarok gardrób')) {
    const [w,d]=cornerRuns[sku] ?? []
    const shallow=parts.some(p=>p.title.includes('sarokelem 4 polccal') && p.size?.startsWith('53x35x'))
    const open=name==='PAX'
    const rightDepth=open?580:599
    return {kind:'corner', w:measures['szélesség,bal'] || w, d:measures['szélesség,jobb'] || d,
      h,leftDepth:shallow ? (open?350:373) : rightDepth,rightDepth}
  }
  const end=description.startsWith('Extra sorvégi elem')
  const frame=/gardrób\s*váz|Kiegészítő sarokelem/i.test(description)
  const sliding=!frame && (parts.some(p=>/tolóajtó|4 panel/i.test(p.title)) || /tolóajtó/i.test(description))
  const open=name==='PAX' && !/ajtó/i.test(description) && !parts.some(p=>p.title.includes('Ajtó'))
  const kind=frame?'frame':sliding?'sliding':open?'open':'hinged'
  const width=frameWidths.reduce((n,w)=>n+w,0)
  const w=end ? measures.Mélység : measures.Szélesség || (frame?width-2*frames.length:width)
  const d=end ? measures.Szélesség : measures.Mélység ||
    Math.max(...frames.map(([,depth])=>depth))+(sliding?80:kind==='hinged'?20:0)
  const listing={kind,w,d,h}
  if (frame || open) {
    if (frameWidths.length) listing.frameWidths=frameWidths
    else if (size) listing.frameWidths=[parseInt(size,10)*10]
  }
  return listing
}

export function catalog(rows,details) {
  const main=[], extras=[]
  for (const [id,row] of [...rows].sort(([a],[b])=>a.localeCompare(b))) {
    const info=details.get(id)
    if (!standalone(row.name,row.description)) {
      const part=accessory(id,row,info)
      if (part) extras.push(part)
      continue
    }
    const listing=base(id,row,info)
    if (!listing.colorName) {
      const tones=new Set()
      for (const part of info.parts) {
        if (part.subtitle==='KOMPLEMENT') continue
        const partId=part.id.replaceAll('.','')
        const articleRow=rows.get(partId)
        const tone=articleRow && base(partId,articleRow,details.get(partId)).colorName
        if (tone) tones.add(tone)
      }
      listing.colorName=[...tones].join(' / ')
    }
    const item={...listing,...furniture(info)}
    if (!item.colorName || ![item.w,item.h,item.d,...item.frameWidths??[]].every(mm=>Number.isSafeInteger(mm) && mm>0))
      throw Error('Check PAX measurements for '+id)
    main.push(item)
  }
  return {main,extras}
}

export function detail(html,source,id) {
  const schema=JSON.parse(html.match(/id="pip-range-json-ld"[^>]*>(.*?)<\/script>/s)?.[1]??'null')
  if (product.exec(source)?.[1]!==id || schema?.sku?.replaceAll('.','')!==id)
    throw Error('Mismatched IKEA product page '+id)
  const heading=html.match(/<h1\b.*?<\/h1>/s)?.[0]
  const name=heading?.match(/__name-decorator[^>]*>([^<]+)<\/span>/)?.[1]
  const description=heading?.match(/__description[^>]*>(?:<span>)?([^<]+)</)?.[1]?.replace(/,\s*$/,'')
  const size=heading?.match(/class="pipcom-link">([^<]+)<\/a>/)?.[1]??''
  const sizes=[...html.matchAll(/<[^<>]*?class="[^"]*?__measurement-name"[^>]*>([^<>]+)<\/[^<>]*>[^<>]*<[^<>]+>([^<>]+)</g)]
    .map(([,name,measure])=>({name,measure}))
  const parts=[...html.matchAll(/__title notranslate">([^<]*)<\/span><span class="pipf-product-card__name">([^<]*)<\/span>(?:<span class="pipf-product-card__measurement-text">([^<]*)<\/span>)?.*?__value">([\d.]+)<\/span>/g)]
    .map(([,title,subtitle,size,id])=>({title,subtitle,size,id}))
  const price=Number(html.match(/data-product-price="(\d+)"/)?.[1])
  if (!price || !name || !description) throw Error('Incomplete IKEA page '+id)
  return {name,description,price,source,sku:schema.sku,size,sizes,parts}
}


// Start at page two so the browser can request both the previous 24 and
// every subsequent group with IKEA's own size and colour picker metadata.
async function groupsFromIkea() {
  const { chromium }=await import('@playwright/test')
  const browser=await chromium.launch()
  try {
    const page=await browser.newPage({locale:'hu-HU'})
    const client=await page.context().newCDPSession(page)
    await client.send('Network.enable')
    await client.send('Network.setBlockedURLs',{urls:['*.jpg*','*.png*','*.webp*','*.mp4*','*.woff*']})
    const groups=[]
    let total
    async function load(offset,act) {
      const [response]=await Promise.all([
        page.waitForResponse(r=>r.ok() && new URL(r.url()).pathname==='/hu/hu/search'), act(),
      ])
      const data=(await response.json()).results.find(r=>r.items?.length)
      total??=data.metadata.max
      if (data.metadata.max!==total || data.metadata.start!==offset) throw Error('PAX page order changed')
      for (const {product:p} of data.items) {
        const {numberOfVariants:count,variants,variations}=p.gprDescription ?? {}
        groups.push({...p,count,variants,variations})
      }
      await delay(800)
    }
    await load(24,()=>page.goto('https://www.ikea.com/hu/hu/cat/pax-rendszer-19086/?page=2',
      {waitUntil:'domcontentloaded'}))
    await load(0,()=>page.locator('.plp-load-previous-container a, .plp-load-previous-container button')
      .first().evaluate(e=>e.click()))
    while (groups.length<total) {
      await load(groups.length,()=>page.getByText('Továbbiak megjelenítése',{exact:true}).first().evaluate(e=>e.click()))
    }
    if (groups.length!==total || new Set(groups.map(g=>g.itemNo)).size!==total)
      throw Error('Incomplete PAX category')
    return groups
  } finally { await browser.close() }
}

async function refresh() {
  const groups=await groupsFromIkea(), rows=expand(groups)
  const details=new Map()
  const queue=[...rows].filter(([,p])=>standalone(p.name,p.description) || !p.price)
  // Two paced workers. Stop both on any failure and keep the last complete data.
  async function worker() {
    while (queue.length) {
      const [id,{pipUrl}]=queue.shift()
      try {
        const response=await fetch(pipUrl,{signal:AbortSignal.timeout(20000)})
        if (!response.ok) throw Error('IKEA returned '+response.status+' for '+id)
        details.set(id,detail(await response.text(),response.url,id))
      } catch (error) {
        queue.length=0
        throw error
      }
      await delay(460)
    }
  }
  await Promise.all([worker(),worker()])
  const {main,extras}=catalog(rows,details)
  const files=[['src/stock/pax.json',main],['src/stock/paxExtras.json',extras]]
  console.log({groups:groups.length,articles:rows.size,furniture:main.length,fittings:extras.length})
  for (const [file,items] of files) {
    const prior=JSON.parse(await readFile(file,'utf8'))
    const prices=new Map(prior.map(p=>[p.articleNumber,p.priceHuf]))
    const skus=new Set(items.map(p=>p.articleNumber))
    const removed=prior.filter(p=>!skus.has(p.articleNumber)).map(p=>p.articleNumber)
    const updated=items.filter(p=>prices.has(p.articleNumber) && prices.get(p.articleNumber)!==p.priceHuf)
    console.log({file,removed,added:items.length-prior.length+removed.length,priceChanges:updated.length})
    if (removed.length && process.argv.includes('--write'))
      throw Error('Review removed articles and compatibility with saved plans before updating')
  }
  if (!process.argv.includes('--write')) return
  for (const [file,items] of files) await writeFile(file+'.tmp',serialize(items))
  for (const [file] of files) await rename(file+'.tmp',file)
}

if (import.meta.main) refresh().catch(error=>{console.error(error.message);process.exitCode=1})
