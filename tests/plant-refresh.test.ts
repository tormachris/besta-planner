import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import plants from '../src/stock/plants.json'

it('refreshes only matching Hungarian plant listings and preserves archived products',{timeout:15000},async()=>{
  const cwd = mkdtempSync(join(tmpdir(),'plant-check-'))
  try {
    mkdirSync(join(cwd,'src/stock'),{recursive:true})
    const file = join(cwd,'src/stock/plants.json')
    const rows = plants.filter(p=>p.store==='Mömax' && p.listed)
    const item = rows.find(row=>/[A-Z]/.test(row.articleNumber)) ?? rows[0]
    const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest'}).format(new Date())
    const run = (...args:string[])=>promisify(execFile)(process.execPath,[resolve('scripts/plants.mjs'),
      '--store','moemax','--pages',cwd,...args],{cwd})
    const supply = (body:string)=>writeFileSync(join(cwd,'moemax-'+item.articleNumber+'.txt'),
      [date,item.source,body].join('\n'))
    const read = ()=>JSON.parse(readFileSync(file,'utf8'))
    const status = ()=>read()[plants.indexOf(item)]
    const listing = 'Cikkszám: '+item.articleNumber+'\n5 490,‒ Ft\nÁFA-val\nSzállítás vagy elvitel\n'
    writeFileSync(file,JSON.stringify(plants))
    supply(listing+'Készleten')
    await run()
    expect(read()).toEqual(plants)
    await run('--write')
    expect(status()).toMatchObject({listed:true,available:true,priceHuf:5490})
    expect(status()).not.toHaveProperty('stockUnknown')
    supply(listing+'Irányítószám/város')
    await run('--write')
    expect(status()).toMatchObject({listed:true,available:false,stockUnknown:true})
    supply('404')
    await run('--write')
    expect(status()).toMatchObject({listed:false,available:false,priceHuf:5490,potMm:item.potMm})
    expect(status()).not.toHaveProperty('stockUnknown')
    const stored = read()
    expect(stored.filter((_:unknown,i:number)=>i!==plants.indexOf(item))).toEqual(plants.filter(p=>p!==item))
    supply(listing.replace(item.articleNumber,'00000000'))
    await expect(run('--write')).rejects.toThrow('Check article number and price')
    expect(read()).toEqual(stored)
  } finally { rmSync(cwd,{recursive:true,force:true}) }
})
