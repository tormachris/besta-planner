import { expect, it } from 'vitest'

const helper = '../scripts/pax.mjs'
const { expand, detail, fittings, furniture } = await import(helper)

it('expands sizes and finishes beyond the six visible swatches without double counting', () => {
  const product = {itemNo:'50214560',id:'50214560',name:'PAX',typeName:'Gardróbváz',
    pipUrl:'https://www.ikea.com/hu/hu/p/pax-gardrobvaz-feher-50214560/',count:2,
    variations:[{values:[{products:['50214560','30183989','00458206']}]},
      {values:[{products:['00458206','50214560','30183989']}]}]}
  const products = expand([product])
  expect(products.size).toBe(3)
  expect(products.get('00458206').pipUrl).toContain('-00458206/')
  expect(() => expand([{...product,count:3}])).toThrow()
})

it('rejects a mismatched product or a missing price instead of accepting a redirect', () => {
  const source='https://www.ikea.com/hu/hu/p/pax-gardrobvaz-feher-50214560/'
  const html='<script id="pip-range-json-ld">{"sku":"502.145.60"}</script>'
  expect(()=>detail(html,source,'80214568')).toThrow()
  expect(()=>detail(html,source,'50214560')).toThrow()
})

it('keeps fitting sizes nominal, respects mm, and excludes PLATSA doors', () => {
  expect(fittings('BAGGANÄS','Fogantyú','154 mm')).toEqual({kind:'handle',w:154})
  expect(fittings('KOMPLEMENT','Fiók','75x35 cm')).toEqual({kind:'interior',w:750,d:350})
  expect(fittings('PAX','Tolóajtóváz-pár, sínnel','150x236 cm')).toEqual({kind:'rail',w:1500,h:2360})
  expect(fittings('FORSAND','Ajtó+sarokpánt','25x229 cm')).toEqual({kind:'door',w:250,h:2290})
  expect(fittings('SKATVAL','Ajtó puhán záródó sarokpánttal','60x180 cm')).toBeNull()
})

it('uses actual dimensions for frames and preserves the arm order of shallow corner wardrobes', () => {
  const measures=(rows:Record<string,string>)=>Object.entries(rows).map(([name,measure])=>({name,measure}))
  const frame={name:'PAX',description:'Gardróbváz',size:'75x35x236 cm',parts:[],
    sizes:measures({'Szélesség':'74.8 cm','Mélység':'35 cm','Magasság':'236.4 cm'})}
  expect(furniture(frame)).toMatchObject({kind:'frame',w:748,d:350,h:2364})
  const corner={name:'PAX / FORSAND',description:'Sarok gardrób',
    parts:[{title:'1 x Kiegészítő sarokelem 4 polccal',size:'53x35x201 cm'}],
    sizes:measures({'szélesség,jobb':'88 cm','szélesség,bal':'110.5 cm','Magasság':'201.2 cm'})}
  expect(furniture(corner)).toMatchObject({kind:'corner',w:1105,d:880,h:2012,leftDepth:373,rightDepth:599})
})


it('recognizes the supplied doors even on deep hinged combinations', () => {
  const size='200x66x236 cm'
  const sizes=[{name:'Szélesség',measure:'200 cm'},{name:'Magasság',measure:'236.4 cm'},{name:'Mélység',measure:'66 cm'}]
  const set={sku:'095.627.98',description:'Gardrób komb',size,sizes,name:'PAX / STORKLINTA'}
  expect(furniture({...set,parts:[{title:'4 x Ajtó'}]}).kind).toBe('hinged')
  expect(furniture({...set,parts:[{title:'1 x Tolóajtópár'}]}).kind).toBe('sliding')
})
