import type { Article } from './types'

export type PaxExtra = Article & {
  kind:'door'|'front'|'slidingDoor'|'panel'|'rail'|'interior'|'accessory'|'handle'|'lighting'
  size:string; description:string; colorName:string; source:string
}
export type Fitting = {part:PaxExtra; count:number; bay:number}
type Frame = {w:number; h:number; d:number; bays:{width:number}[]}

export const sliding = (p:PaxExtra) => p.kind==='slidingDoor' || p.kind==='rail' || p.kind==='panel'
export const hinged = (p:PaxExtra) => p.kind==='door' || p.kind==='front'

// IKEA uses nominal frame sizes for fittings. Door height excludes the plinth.
export function canFit(frame:Frame, fitted:Fitting[], p:PaxExtra, bay:number, count=1) {
  const section=frame.bays[bay]
  if (!Number.isSafeInteger(bay) || !section || !Number.isSafeInteger(count) || count<1) return false
  const w=section.width, d=frame.d>450?580:350, tall=frame.h>2200
  if (hinged(p)) {
    if (p.h!==(tall?2290:1950) || !p.w || fitted.some(f=>sliding(f.part))) return false
    const used=fitted.reduce((mm,f)=>mm+(f.bay===bay && hinged(f.part)?f.part.w*f.count:0),0)
    return used+p.w*count<=w
  }
  if (sliding(p)) {
    if (bay!==0 || p.h!==(tall?2360:2010)) return false
    if (p.kind==='panel') {
      const rail=fitted.find(f=>f.part.kind==='rail')
      const used=fitted.reduce((n,f)=>n+(f.part.kind==='panel'?f.count:0),0)
      return !!rail && rail.part.w===2*p.w && used+count<=2
    }
    return count===1 && Math.abs(frame.w-p.w)<10 && !fitted.some(f=>sliding(f.part)||hinged(f.part))
  }
  if (p.kind==='handle') return p.w<=frame.h-64
  if (p.kind==='lighting' && p.nameHu==='ÖVERSIDAN') return !p.w || Math.abs(w-p.w)<=50
  if (p.kind!=='interior') return true
  if (/^Elosztó kerethez/i.test(p.description)) return w>=750 && d===580
  if (/^(Doboz|Betét|Fiókvédő|Kihúzható tálca betét|\d+ r\. betét)/i.test(p.description)) return p.w<=w && p.d<=d
  if (/^Kihúzható sín kosárhoz/i.test(p.description)) return p.d===d
  if (/többfunkciós akasztó/i.test(p.description)) return !p.w || p.w<=d
  if (/^Ruhaakasztó/i.test(p.description)) return true
  if (/^Ruhatartó sín/i.test(p.description) && !p.d) return p.w===w && d===580
  return (!p.w || w===p.w) && (!p.d || d===p.d)
}

// A bounded packing estimate keeps invalid files from generating an arbitrary
// number of 3D meshes. Loose accessories are purchased by pack.
export function roomFor(fitted:Fitting[], part:PaxExtra, bay:number, count:number, height:number) {
  const pitch=(p:PaxExtra)=>p.kind!=='interior'?0:/^Fiók|kosár/i.test(p.description)?180:
    /^(Üveg)?polc/i.test(p.description)?64:/^Ruhatartó sín/i.test(p.description)?160:95
  let used=count*pitch(part)
  for(const f of fitted) if(f.bay===bay) used+=f.count*pitch(f.part)
  return used<=height-100
}
