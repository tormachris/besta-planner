import type { Bay, TvStand } from './tvStands'

type Finish = 'plain' | 'wood' | 'metal' | 'gloss'
type Detail = 'board' | 'back' | 'front' | 'glass' | 'mesh' | 'sideMesh' | 'grille' |
  'vertical' | 'horizontal' | 'band' | 'knob' | 'bar' | 'tab' | 'caster' | 'round' | 'splayed'

export type StandPart = {
  x:number; y:number; z:number; w:number; h:number; d:number
  color:string; finish:Finish; detail:Detail
}

// Millimetres from the upper left corner of the back. Parts are in painter's
// order so the picker, elevation and 3D view share the same construction.
export function tvStandLayout(model: TvStand) {
  const { w, h, d, rgb, footColor, topColor, legsMm: legs, base, bays, handle, band } = model
  const mesh = bays.some(b => b.type === 'mesh')
  const overhang = handle === 'knob' ? 14 : 0
  const end = h - legs
  const trim = model.trimMm ?? (overhang ? 40 : 18)
  const slab = band ? 25 : overhang ? 24 : trim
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
    if (base === 'plinth') {
      add('board', footColor, shell, 30, end, 10, w - 60, legs, d - 50)
    } else {
      if (base === 'sides') add('board', footColor, shell, inset + size, end + 30, d / 2, w - 2 * (inset + size), 45, 28)
      if (w >= 1600 && base !== 'sides') {
        add('board', '#292826', 'metal', w / 2 - 15, end, d / 2 - 15, 30, legs, 30)
      }
      const offsets = [inset, w - inset - size]
      if (mesh) for (let i = 1; i < bays.length; i++) offsets.push(left + span * i / bays.length - size / 2)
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

  add('board', topColor, band ? 'wood' : grain, band ? left : 0, 0, 0, band ? span : w, slab, d)
  add('board', rgb, shell, overhang, end - slab, 0, w - 2 * overhang, slab, face)
  for (const x of [overhang, w - left]) {
    const start = band ? 0 : slab
    add(mesh ? 'sideMesh' : 'board', rgb, shell, x, start, 0, trim, end - slab - start, band ? d : face)
  }
  if (band) add('band', band, 'wood', left, slab, depth - 12, span, top - slab, 18)

  function panel(bay:Bay, x:number, y:number, width:number, height:number) {
    const color = bay.color ?? model.frontColor
    const finish = bay.color ? 'wood' : base === 'splayed' ? 'plain' : grain
    const kind = bay.type
    const front = kind === 'sliding' && x < w / 2 ? depth - 19 : depth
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
      add(bay.fluting ?? 'front', color, finish, x, y, front, width, height, 18)
    }
    if (handle === 'none' || kind === 'panel') return
    const metal = model.handleColor ?? '#a6a6a6'
    const center = x + width / 2
    if (handle === 'knob') {
      add('knob', metal, 'metal', center - 15, y + height / 2 - 15, face, 30, 30, allowance)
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
    const width = span * bay.width / weights
    const start = x + (x === left || mesh ? 0 : 9)
    const space = width - (start - x) - (bay === bays.at(-1) || mesh ? 0 : 9)
    const shelf = type === 'media' || type === 'shelf' || type === 'mesh' || type === 'glass'
    const line = top + inner * (overhang ? .34 : .5)
    if (x > left && !mesh) add('board', rgb, shell, x - 9, top, 0, 18, inner, type === 'sliding' ? depth - 19 : depth)
    if (type !== 'open' && type !== 'mesh') {
      add('back', color ?? rgb, color ? 'wood' : shell, start, top, 0, space, inner, 6)
    }
    if (shelf) add('board', mesh ? '#805334' : color ?? rgb, mesh || color ? 'wood' : shell,
      start, line - 9, mesh ? 0 : 6, space, 18, mesh ? depth : depth - 6)
    if (bay.divided) add('board', rgb, shell, x + width / 2 - 9, top, 6, 18, line - top - 9, depth - 6)
    if (type === 'media') panel(bay, x + 2, line + 2, width - 4, top + inner - line - 4)
    else if (type === 'drawers') {
      for (const y of [top, line]) panel(bay, x + 2, y + 2, width - 4, inner / 2 - 4)
    } else if (type !== 'open' && type !== 'shelf') panel(bay, x + 2, top + 2, width - 4, inner - 4)
    x += width
  }
  return parts
}
