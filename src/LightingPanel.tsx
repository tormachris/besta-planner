import { useState } from 'react'
import { ChevronRight, LampCeiling, LampDesk, LampFloor, Lightbulb, Plus, Power } from 'lucide-react'
import { cm, ft } from './catalog'
import { decorName } from './decor'
import { Choices } from './Inspector'
import type { Kitchens } from './kitchenLayouts'
import { lamps, type Lamp } from './lamps'
import { lampGroup } from './lighting'
import type { Item, Project } from './types'

type Props = {
  project: Project; kitchens: Kitchens; support?: Item; preview: boolean; plan: boolean
  power: (ids:string[], on:boolean) => void; edit: (id:string) => void; add: (lamp:Lamp) => void
}
const headings = { ceiling:'Mennyezet', floor:'Padló', surface:'Bútorok', kitchen:'Konyhapult' } as const
const icons = { ceiling:LampCeiling, floor:LampFloor, table:LampDesk }

function Picker({support,add}:{support?:Item;add:Props['add']}) {
  const [mount,setMount] = useState<Lamp['mount']>(support ? 'table' : 'ceiling')
  return <section className="lamp-picker">
    <h3>Lámpa hozzáadása</h3>
    <Choices<Lamp['mount']> label="Lámpatípus" value={mount} onChange={setMount}
      options={[[ 'ceiling','Mennyezeti' ],['floor','Álló'],['table','Asztali']]}/>
    {support && mount==='table' && <span>A kiválasztott BESTÅ bútorra kerül.</span>}
    {lamps.filter(l => l.mount === mount && l.available===true).map(lamp => {
      const Icon=icons[lamp.mount]
      return <button key={lamp.articleNumber} data-lamp={lamp.articleNumber} onClick={()=>add(lamp)}>
        <Icon/><span>{lamp.nameHu}
          <small>{mount==='ceiling' ? cm(lamp.w)+' × '+cm(lamp.d)+' cm' :
            cm(lamp.h)+' cm · '+(lamp.colorName ? lamp.colorName+' · ' : '')+ft(lamp.priceHuf)}</small>
        </span><Plus/>
      </button>
    })}
  </section>
}

export default function LightingPanel({project,kitchens,support,preview,plan,power,edit,add}:Props) {
  const lights = [
    ...(project.decor??[]).filter(o=>o.kind==='lamp').map(o=>({
      id:o.id, name:decorName(o), on:o.on!==false, group:lampGroup(o),
    })),
    ...(project.room.areas??[]).filter(a=>kitchens.get(a.id)?.lights.length).map(a=>({
      id:a.id, name:a.name+' · LED', on:a.kitchenLight!==false, group:'kitchen' as const,
    })),
  ]
  const all=lights.map(l=>l.id)
  return <>
    {plan && !preview && <Picker support={support} add={add}/>}
    {lights.length>0 ? <section className="light-circuits">
      <div className="row"><h3>Fényforrások</h3><span>{lights.filter(l=>l.on).length} / {lights.length} bekapcsolva</span></div>
      <div className="area-pair">
        <button className="secondary" aria-label="Összes bekapcsolása" onClick={()=>power(all,true)}><Lightbulb/>Mind be</button>
        <button className="secondary" aria-label="Összes kikapcsolása" onClick={()=>power(all,false)}><Power/>Mind ki</button>
      </div>
      {Object.entries(headings).map(([key,title])=>{
        const group=lights.filter(l=>l.group===key)
        if (!group.length) return null
        const on=group.every(l=>l.on)
        return <div key={key} className="light-group">
          <button className="switch" role="switch" aria-checked={on}
            onClick={()=>power(group.map(l=>l.id),!on)}>{title}<i/></button>
          {group.map(lamp=><div className="row" key={lamp.id}>
            {plan && key!=='kitchen' && !preview ?
              <button onClick={()=>edit(lamp.id)}>{lamp.name}<ChevronRight/></button> :
              <span>{lamp.name}</span>}
            <button aria-label={lamp.name} role="switch" aria-checked={lamp.on} className="icon"
              onClick={()=>power([lamp.id],!lamp.on)}><Power/></button>
          </div>)}
        </div>
      })}
    </section> : <section><span>Még nincs lámpa a szobában.</span></section>}
    {!plan && !preview && <section><span>Az alaprajz Világítás gombjával lámpákat adhatsz hozzá és mozgathatod őket.</span></section>}
  </>
}
