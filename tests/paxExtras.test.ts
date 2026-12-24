import { expect, it } from 'vitest'
import { canFit, type PaxExtra } from '../src/paxExtra'

const frame = {w:1500,h:2364,d:580,bays:[{width:750},{width:750}]}
const part = (kind:PaxExtra['kind'],w:number,h=0,d=0,description='') => ({
  kind,w,h,d,description,articleNumber:kind+w,
} as PaxExtra)
const door=part('door',500,2290)
const pair=part('slidingDoor',1500,2360)
const rail=part('rail',1500,2360)
const choice=(part:PaxExtra,bay=0,count=1)=>({part,bay,count})

it('matches nominal frame heights and counts the remaining width of each hinged front',()=>{
  const existing=[choice(door)]
  expect(canFit(frame,[],door,0)).toBe(true)
  expect(canFit(frame,existing,door,0)).toBe(false)
  expect(canFit(frame,existing,door,1)).toBe(true)
  expect(canFit(frame,existing,part('front',250,2290),0)).toBe(true)
  expect(canFit(frame,[],part('door',500,1950),0)).toBe(false)
  expect(canFit(frame,[],door,2)).toBe(false)
})

it('separates sliding pairs from hinged doors, and matches half-width panels to the rails',()=>{
  expect(canFit(frame,[],pair,0)).toBe(true)
  expect(canFit(frame,[choice(pair)],door,1)).toBe(false)
  expect(canFit(frame,[choice(door,1)],rail,0)).toBe(false)
  expect(canFit(frame,[],part('slidingDoor',2000,2360),0)).toBe(false)
  const panel=part('panel',750,2360)
  expect(canFit(frame,[],panel,0)).toBe(false)
  expect(canFit(frame,[choice(rail)],panel,0)).toBe(true)
  expect(canFit(frame,[choice(rail)],part('panel',1000,2360),0)).toBe(false)
  expect(canFit(frame,[choice(rail),choice(panel,0,2)],panel,0)).toBe(false)
})

it('matches shelves and rods to their frame, even when doors cover the opening',()=>{
  const shelf=part('interior',750,0,580,'Polc')
  expect(canFit(frame,[choice(pair)],shelf,1)).toBe(true)
  expect(canFit({...frame,d:350},[],shelf,0)).toBe(false)
  expect(canFit(frame,[],part('interior',500,0,580,'Fiók'),0)).toBe(false)
  expect(canFit(frame,[],part('interior',750,0,0,'Ruhatartó sín'),0)).toBe(true)
  expect(canFit(frame,[],part('handle',140),1)).toBe(true)
})
