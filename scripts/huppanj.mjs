import { readFile, writeFile, rename } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const request = promisify(execFile)
const base = 'https://huppanjbele.hu'
const file = 'src/stock/huppanj.json'
const date = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Budapest' }).format(new Date())
const shapes = [
  ['medium-bab','medium','Medium Bab',1000,1000,800],
  ['xl-bab','xl','XL Bab',1100,1100,1000],
  ['neo','neo','Neo',950,950,1200],
  ['hb-xl','hb','HB! XL',1050,1400,900],
  ['xl-parna','pillow','XL Párna',1400,1750,460],
]
const colors = {
  'piros':'#c4303a', 'szurke':'#8c8d90', 'feher':'#efefed', 'egszinkek':'#49aaeb',
  'sotetszurke':'#4c5157', 'drapp':'#c7ab8a', 'kiralykek':'#18489d', 'fekete':'#25282b',
  'citromsarga':'#f9d83c', 'narancs':'#ef7928', 'molzold':'#157655', 'mol-zold':'#157655',
  'sotetbarna':'#593b2e', 'farmer':'#34567a', 'ciklamen':'#da3171', 'lila':'#6d4688',
  'napsarga':'#e5ac29', 'almazonold':'#92b54d', 'almazold':'#92b54d', 'turkiz':'#168d9f',
  'kek':'#3368b4', 'barna':'#80563b', 'bezs':'#cfbd9d', 'bordo':'#782537',
}

async function html(path) {
  const {stdout} = await request('curl',['--max-time','25','--retry','2','--fail','--silent','--show-error',base+path],{maxBuffer:4000000})
  return stdout
}

export function readBeanbag(path, data) {
  const slug=path.slice(10)
  const [,model,nameHu,w,d,h]=shapes.find(([prefix])=>slug.startsWith(prefix+'-'))
  const inventory=data.match(/<product-inventory\b[^>]*>([\s\S]*?)<script/)?.[1].replace(/<[^>]*>/g,' ')
  if (!inventory) throw Error('Missing availability on '+path)
  if (/Rendelhető|Elfogyott|Nincs készleten|\b0\s+Készleten/i.test(inventory)) return
  if (!/Elérhetőség:\s*[1-9]\d*\s+Készleten(?:[.\s]|$)/i.test(inventory)) throw Error('Unexpected availability on '+path)

  const details=[...data.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m=>{try {return JSON.parse(m[1].replace(/Liquid error [^"]+(?="brand":)/,''))}catch{return null}}).find(v=>v?.['@type']==='Product')
  const offer=details?.offers?.[0]
  if (!offer || details.offers.length!==1 || details.url!==path || !details.sku || offer.sku!==details.sku
    || offer.url?.split('?')[0]!==path || offer.priceCurrency!=='HUF' || !(offer.price>0) || !Number.isInteger(offer.price)) {
    throw Error('Check price and SKU '+path)
  }
  if (offer.availability!=='https://schema.org/InStock') throw Error('Conflicting stock on '+path)

  const fabric=slug.match(/-(pamut-retro|kulteri-vizlepergeto-light)-(.+)-belso-huzattal$/)
  const denim=slug.endsWith('-farmer-belso-huzattal')
  if (!fabric && !denim) return null
  const keys=denim ? ['farmer'] : fabric[2].replace('mol-zold','molzold').split('-')
  if (keys.length>2 || keys.some(k=>!Object.hasOwn(colors,k))) return null
  const names=denim ? ['Farmerkék'] : details.name.split(' (')[0].split(' - ').slice(1)
  if (names.length!==keys.length) throw Error('Check product colours '+path)
  const material=denim?'Farmer':fabric[1]==='pamut-retro'?'Pamut Retro':'Vízlepergető Light'
  return {articleNumber:details.sku,nameHu,model,w,d,h,
    shape:model==='pillow'?'rect':w===d?'round':'oval',color:names.join(' / '),
    rgb:colors[keys[0]],accent:colors[keys[1]]??'#eeeae1',pattern:'woven',
    material,priceHuf:offer.price,priceDate:date,source:base+path,available:true}
}

async function refresh() {
  const old = JSON.parse(await readFile(file,'utf8'))
  const paths = new Set()
  const collection = '/collections/raktaron'
  let last = 1
  for (let i=1;i<=last;i++) {
    const data = await html(collection+(i===1?'':'?page='+i))
    if (!data.includes('/products/')) throw Error('Missing product list')
    for (const [,page] of data.matchAll(/\/collections\/raktaron\?page=(\d+)/g)) last=Math.max(last,Number(page))
    if (last>25) throw Error('Unexpected page count')
    for (const [,path] of data.matchAll(/href="(\/products\/[\w-]+-belso-huzattal)"/g)) paths.add(path)
  }
  const found = new Map(), skipped = []
  const queue = [...paths].filter(path=>shapes.some(([prefix])=>path.startsWith('/products/'+prefix+'-')))
  async function next() {
    while (queue.length) {
      const path=queue.shift()
      const row=readBeanbag(path,await html(path))
      if (row===null) skipped.push(path)
      if (!row) continue
      if (found.has(row.articleNumber)) throw Error('Duplicate SKU '+row.articleNumber)
      found.set(row.articleNumber,row)
    }
  }
  await Promise.all([next(),next(),next()])
  if (!found.size || found.size<old.filter(row=>row.available).length/2) throw Error('Stock drop requires review')
  const rows=[...found.values()].sort((a,b)=>a.articleNumber.localeCompare(b.articleNumber))
  for (const row of old) if (!found.has(row.articleNumber)) rows.push({...row,available:false})
  const changed=old.filter(row=>found.has(row.articleNumber)&&found.get(row.articleNumber).priceHuf!==row.priceHuf)
  console.log({store:'HuppanjBele',inStock:found.size,pricesChanged:changed.length,retired:rows.length-found.size,skipped})
  if (process.argv.includes('--write')) {
    await writeFile(file+'.tmp',JSON.stringify(rows,null,2)+'\n')
    await rename(file+'.tmp',file)
  }
}
if (import.meta.main) refresh().catch(error=>{console.error(error.message);process.exitCode=1})
