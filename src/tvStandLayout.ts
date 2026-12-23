import type { Bay, CabinetModel } from './tvStands'

type Finish = 'plain' | 'wood' | 'metal' | 'gloss'
type Detail = 'board' | 'back' | 'front' | 'glass' | 'mesh' | 'sideMesh' | 'grille' |
  'vertical' | 'horizontal' | 'band' | 'knob' | 'bar' | 'tab' | 'caster' | 'round' | 'splayed' |
  'zigzagUp' | 'zigzagDown' | 'marble' | 'drawer'

export type StandPart = {
  x:number; y:number; z:number; w:number; h:number; d:number
  color:string; finish:Finish; detail:Detail
}

// Coordinates in the door plane, from the top left. The diagonal meets the
// neighbour at the same height even though the doors are separate boards.
export function zigzag(part: StandPart) {
  const y = (t:number) => part.h * (.08 + .84 * (part.detail === 'zigzagUp' ? 1 - t : t))
  return { y, divisions:8 }
}

// Millimetres from the upper left corner of the back. Parts are in painter's
// order so the picker, elevation and 3D view share the same construction.
export function tvStandLayout(model: CabinetModel) {
  const { w, h, d, rgb, footColor, topColor, legsMm: legs, base, bays, handle, band } = model
  const mesh = bays.some(b => b.type === 'mesh')
  const overhang = handle === 'knob' && base !== 'rail' ? 14 : 0
  const end = h - legs
  const trim = model.trimMm ?? (overhang ? 40 : 18)
  const moulded = model.front === 'moulded'
  const slab = moulded ? 48 : band ? 25 : overhang ? 24 : trim
  const top = slab + (band ? 72 : 0)
  const inner = end - top - slab
  const left = trim + overhang
  const span = w - 2 * left
  const weights = bays.reduce((sum, b) => sum + b.width, 0)
  const allowance = { knob:27, bar:24, tab:16, none:0, recess:0 }[handle]
  const face = d - allowance - overhang
  const depth = face - 18
  const gloss = base === 'casters' || !!band
  const grain: Finish = model.wood ? 'wood' : gloss ? 'gloss' : 'plain'
  const shell: Finish = mesh ? 'metal' : handle === 'recess' ? 'plain' : grain
  const parts: StandPart[] = []
  function add(detail:Detail, color:string, finish:Finish, x:number, y:number, z:number,
    width:number, height:number, thickness:number) {
    parts.push({ detail, color, finish, x, y, z, w:width, h:height, d:thickness })
  }

  if (legs > 0) {
    const inset = base === 'sides' ? w * .12 : base === 'frame' ? 95 : mesh ? 0 : overhang || 40
    const size = base === 'sides' ? 28 : base === 'frame' ? 42 : mesh ? 18 : overhang || legs > 50 ? 44 : 55
    const footFinish = mesh || base === 'frame' || band ? 'metal' : shell
    if (base === 'rail' || base === 'pins') {
      const rail = base === 'rail'
      const margin = rail ? 121 : 34
      const leg = rail ? 22 : 18
      for (const z of [40, face - 50]) {
        for (const x of [margin, w - margin - leg]) add(rail ? 'round' : 'board', footColor, 'metal', x, end, z, leg, legs, leg)
        if (rail) add('board', footColor, 'metal', margin+leg, end, z, w-2*(margin+leg), 49, leg)
      }
      if (!rail) add('board', footColor, 'metal', w/2-leg/2, end, d/2, leg, legs, leg)
    } else if (base === 'edge' || base === 'sled') {
      const sled = base === 'sled'
      const s = sled ? 21 : 18
      const margin = sled ? 8 : 0
      for (const x of [margin, w-margin-s]) {
        for (const z of [8, d-s-8]) add('board', footColor, 'metal', x, end, z, s, legs, s)
        if (sled) add('board', footColor, 'metal', x, h-s, s+8, s, s, d-2*(s+8))
        else add('board', footColor, 'metal', x ? x-74 : s, end, 8, 74, 10, d-16)
      }
      if (sled) for (const z of [8, d-s-8]) add('board', footColor, 'metal', s+8, end, z, w-2*(s+8), s, s)
    } else if (base === 'plinth') {
      for (const x of [16, w/2-106, w-228]) {
        add('board', footColor, shell, x+12, end, 28, 188, legs/2, d-56)
        add('board', footColor, shell, x, end+legs/2, 20, 212, legs/2, d-40)
      }
    } else {
      if (base === 'sides') add('board', footColor, shell, inset + size, end + 30, d / 2, w - 2 * (inset + size), 45, 28)
      if (w >= 1600 && base !== 'sides' && model.front !== 'cross') {
        add('board', '#292826', 'metal', w / 2 - 15, end, d / 2 - 15, 30, legs, 30)
      }
      const offsets = [inset, w - inset - size]
      if (mesh) for (let i = 1; i < bays.length; i++) offsets.push(left + span * i / bays.length - size / 2)
      if (model.front === 'cross') for (let i=1; i<bays.length; i++) offsets.push(w*i/bays.length - size/2)
      for (const x of offsets) {
        if (base === 'sides') add('board', footColor, shell, x, end, 20, size, legs, d - 40)
        else if (base === 'frame') {
          add('board', footColor, 'metal', x, h - 18, 30, size, 18, d - 60)
          for (const z of [30, d - 48]) add('board', footColor, 'metal', x, end, z, size, legs - 18, 18)
        } else {
          const kind = base === 'casters' ? 'caster' : base === 'splayed' ? 'splayed' : legs < 40 ? 'round' : 'board'
          const margin = mesh ? 0 : overhang || 34
          for (const z of [margin, face - margin - size]) add(kind, footColor, footFinish, x, end, z, size, legs, size)
        }
      }
    }
  }

  // Full overlay doors cover the face of the frame. Leave a dark reveal
  // beneath the push-open panels and a narrow rim around stone-look tops.
  if (model.marble || model.front === 'cross' || model.front === 'zigzag') {
    const cross = model.front === 'cross'
    const lip = cross ? 0 : trim
    const offset = cross ? 0 : slab
    add(model.marble ? 'marble' : 'board', topColor, model.marble ? 'gloss' : 'plain', lip, 0, 0,
      w-2*lip, slab, cross ? depth-5 : d)
    for (const x of [0,w-trim]) add('board', rgb, grain, x, slab-lip, 0, trim, end-slab+lip, depth-5)
    add('board', rgb, grain, trim, slab, 0, w-2*trim, end-slab, depth-5)
    add('board', footColor, 'plain', 0, offset, depth-5, w, end-offset, 5)
    const section = w/bays.length
    for (let i=0; i<bays.length; i++) {
      if (cross) {
        const x = i*section + (i ? 7 : 0)
        const width = (i+1)*section - x - (i+1===bays.length ? 0 : 7)
        for (const y of [0,end/2+10]) add('front', model.frontColor, grain, x, y, depth, width, end/2-10, 18)
      } else {
        const kind = model.marble ? 'front' : i%2 ? 'zigzagUp' : 'zigzagDown'
        add(kind, model.frontColor, grain, i*section+2, offset, depth, section-4, end-offset, 18)
      }
    }
    return parts
  }

  const gap = model.cableGapMm ?? 0
  add('board', topColor, band ? 'wood' : grain, band ? left : 0, 0, gap, band ? span : w, slab, d-gap)
  if (moulded) add('board', rgb, shell, 0, end - slab, 0, w, slab, d)
  else add('board', rgb, shell, overhang, end - slab, gap, w - 2 * overhang, slab, face-gap)
  for (const x of [overhang, w - left]) {
    const start = band ? 0 : slab
    add(mesh ? 'sideMesh' : 'board', rgb, shell, x, start, 0, trim, end - slab - start, band ? d : face)
  }
  if (band) add('band', band, 'wood', left, slab, depth - 12, span, top - slab, 18)

  function panel(bay:Bay, x:number, y:number, width:number, height:number) {
    const color = bay.color ?? model.frontColor
    const finish = bay.color ? 'wood' : base === 'splayed' ? 'plain' : grain
    const kind = bay.type
    const front = kind === 'sliding' && base !== 'rail' && x < w / 2 ? depth - 19 : depth
    if (kind === 'grille' || kind === 'mesh' || kind === 'glass') {
      const border = kind === 'grille' ? 46 : kind === 'mesh' ? 16 : 38
      for (const at of [x, x + width - border]) add('board', color, shell, at, y, front, border, height, 18)
      for (const at of [y, y + height - border]) add('board', color, shell, x + border, at, front, width - 2 * border, border, 18)
      add(kind, kind === 'grille' ? '#272624' : color, 'metal', x + border, y + border, front + 6,
        width - 2 * border, height - 2 * border, 5)
    } else if (handle === 'recess') {
      const gap = kind === 'door' ? height / 2 - 11 : 3
      add('front', color, finish, x, y, front, width, gap, 18)
      add('board', model.handleColor ?? rgb, 'plain', x, y + gap, front, width, 22, 10)
      add('front', color, finish, x, y + gap + 22, front, width, height - gap - 22, 18)
      return
    } else {
      const inset = base === 'sled' ? 8 : 0
      add(bay.fluting ?? 'front', color, finish, x+inset, y, front, width-2*inset, height, 18)
      if (moulded) {
        for (const u of [x+48,x+width-66]) add('board', color, finish, u, y+48, face, 18, height-96, 7)
        for (const v of [y+48,y+height-66]) add('board', color, finish, x+66, v, face, width-132, 18, 7)
      }
    }
    if (handle === 'none' || kind === 'panel') return
    const metal = model.handleColor ?? '#a6a6a6'
    const center = x + width / 2
    if (handle === 'knob') {
      const at = kind === 'sliding' ? (center < w/2 ? x+37 : x+width-37) :
        moulded && kind==='door' ? (center < w/2 ? x+23 : x+width-23) : center
      if (moulded) {
        const side = kind==='door'
        add('board', metal, 'metal', at-(side?6:51), y+height/2-(side?51:6), face, side?12:102, side?102:12, 6)
      }
      add('knob', metal, 'metal', at - 15, y + height / 2 - 15, face, 30, 30, allowance)
    } else {
      const tab = handle === 'tab'
      const length = tab ? 95 : 156
      const position = base === 'casters' ? (center < w / 2 ? x + width - length - 10 : x + 10) : center - length / 2
      add(tab ? 'tab' : 'bar', metal, band || tab ? 'metal' : 'wood', position, y + (tab ? 1 : 38), face, length, tab ? 16 : 14, allowance)
    }
  }

  let x = left
  for (const bay of bays) {
    const { type, color } = bay
    if (type === 'drawerDoor' || type === 'bookcase') {
      // Maravio fronts sit inside the carcass. The upper half-door covers
      // the right side of all three shelves without closing the left side.
      const opening = (span - (bays.length - 1) * trim) / bays.length
      if (x > left) add('board', rgb, shell, x - trim, top, 0, trim, inner, face)
      add('back', '#252922', 'plain', x, top, 0, opening, inner, 6)
      const front = (at:number, y:number, width:number, height:number) =>
        add('front', model.frontColor, grain, at+3, y+2, face-trim, width-6, height-4, trim)
      if (type === 'drawerDoor') {
        const drawer = Math.round(inner / 4)
        front(x, top, opening, drawer)
        front(x, top + drawer, opening, inner - drawer)
      } else {
        let y = top
        for (const gap of [315,307,308]) {
          y += gap
          add('board', rgb, shell, x, y, 6, opening, trim, 315)
          y += trim
        }
        front(x + opening/2, top, opening/2, y - top)
        front(x, y, opening, top + inner - y)
      }
      x += opening + trim
      continue
    }
    const width = span * bay.width / weights
    const start = x + (x === left || mesh ? 0 : 9)
    const space = width - (start - x) - (bay === bays.at(-1) || mesh ? 0 : 9)
    const shelf = type === 'media' || type === 'shelf' || type === 'mesh' || type === 'glass'
    const line = top + inner * (overhang && !moulded ? .34 : .5)
    if (x > left && !mesh) add('board', rgb, shell, x - 9, top, 0, 18, inner, type === 'sliding' ? depth - 19 : depth)
    if (type !== 'open' && type !== 'mesh') {
      add('back', color ?? rgb, color ? 'wood' : shell, start, top, gap, space, inner, 6)
    }
    if (shelf) add('board', mesh ? '#805334' : color ?? rgb, mesh || color ? 'wood' : shell,
      start, line - 9, mesh ? 0 : 6, space, 18, mesh ? depth : depth - 6)
    if (bay.divided) add('board', rgb, shell, x + width / 2 - 9, top, 6, 18, line - top - 9, depth - 6)
    if (type === 'triple') {
      add('back', rgb, shell, x, top, depth-43, width, inner, 6)
      for (let i=0; i<3; i++) add('drawer', model.frontColor, grain,
        x+2, top+i*inner/3+30, depth-37, width-4, inner/3-33, 18)
    } else if (type === 'media') panel(bay, x + 2, line + 2, width - 4, top + inner - line - 4)
    else if (type === 'drawers') {
      for (const y of [top, line]) panel(bay, x + 2, y + 2, width - 4, inner / 2 - 4)
    } else if (type !== 'open' && type !== 'shelf') panel(bay, x + 2, top + 2, width - 4, inner - 4)
    x += width
  }
  return parts
}
