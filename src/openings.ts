import type { Opening, OpeningFinish, Pane, Room } from './types'

export const openingFinishes = {
  white: { nameHu: 'Fehér', rgb: '#f7f6f1' },
  'light-oak': { nameHu: 'Világos tölgy', rgb: '#e3c9a2' },
  oak: { nameHu: 'Natúr tölgy', rgb: '#bf9060' },
  walnut: { nameHu: 'Dió', rgb: '#805438' },
  anthracite: { nameHu: 'Antracit', rgb: '#43494e' },
  black: { nameHu: 'Fekete', rgb: '#222326' },
} satisfies Record<OpeningFinish, { nameHu: string; rgb: string }>

export const openingPresets = {
  'single-door': { nameHu: 'Egyszárnyú ajtó', widthMm: 900, heightMm: 2100, bottomMm: 0 },
  'double-door': { nameHu: 'Kétszárnyú ajtó', widthMm: 1500, heightMm: 2100, bottomMm: 0 },
  'single-window': { nameHu: 'Egyszárnyú ablak', widthMm: 900, heightMm: 1200, bottomMm: 900 },
  'double-window': { nameHu: 'Kétszárnyú ablak', widthMm: 1500, heightMm: 1200, bottomMm: 900 },
  'triple-window': { nameHu: 'Háromszárnyú ablak', widthMm: 2100, heightMm: 1200, bottomMm: 900 },
  'full-window': { nameHu: 'Padlóig érő ablak', widthMm: 900, heightMm: 2100, bottomMm: 0 },
}
export type OpeningPreset = keyof typeof openingPresets

export function openingTitle(o: Opening): string {
  if (o.kind === 'door') return openingPresets[o.leaves === 1 ? 'single-door' : 'double-door'].nameHu
  if (o.panes.length === 3) return openingPresets['triple-window'].nameHu
  if (o.panes.length === 2) return openingPresets['double-window'].nameHu
  return openingPresets[o.bottomMm === 0 ? 'full-window' : 'single-window'].nameHu
}

export function openingLayout(opening: Opening) {
  const door = opening.kind === 'door'
  const panes: Pane[] = door ? opening.leaves === 2 ? ['left', 'right'] : [opening.hinge] : opening.panes
  // Draw at the same scale in elevation and 3D, even for small custom openings.
  const scale = Math.min(1, opening.widthMm / (panes.length * 400), opening.heightMm / 450)
  const w = opening.widthMm / scale, h = opening.heightMm / scale
  const frame = door ? 60 : 46
  const pw = (w - frame * 2) / panes.length, ph = h - frame - (door ? 6 : frame)
  const wood = ['light-oak','oak','walnut'].includes(opening.finish)
  return { door, panes, scale, w, h, frame, pw, ph, wood }
}

const right = (o: Opening) => o.offsetMm + o.widthMm
const top = (o: Opening) => o.bottomMm + o.heightMm

// Positive gaps separate the frames. A zero gap means the two edges meet.
function gaps(a: Opening, b: Opening) {
  return {
    x: Math.max(a.offsetMm - right(b), b.offsetMm - right(a)),
    y: Math.max(a.bottomMm - top(b), b.bottomMm - top(a)),
  }
}

function touches(a: Opening, b: Opening) {
  if (a.wallId !== b.wallId) return false
  const { x, y } = gaps(a,b)
  return (x === 0 && y < 0) || (y === 0 && x < 0)
}

export function snapOpening(moving: Opening, openings: Opening[], thresholdMm: number): Opening {
  if (!moving.snap) return moving
  let dx = Infinity
  let dy = Infinity
  for (const other of openings) {
    if (other.wallId !== moving.wallId || !other.snap || other.id === moving.id) continue
    const { x, y } = gaps(moving,other)
    if (x > thresholdMm || y > thresholdMm) continue
    const across = [right(other) - moving.offsetMm, other.offsetMm - right(moving)]
    // Stack a transom over a door and align their left or right edges.
    if (Math.abs(y) <= thresholdMm) across.push(other.offsetMm - moving.offsetMm, right(other) - right(moving))
    for (const delta of across) {
      if (Math.abs(delta) <= thresholdMm && Math.abs(delta) < Math.abs(dx)) dx = delta
    }
    if (moving.kind === 'door') continue
    const vertical = [top(other) - moving.bottomMm, other.bottomMm - top(moving)]
    if (Math.abs(x) <= thresholdMm) vertical.push(other.bottomMm - moving.bottomMm, top(other) - top(moving))
    for (const delta of vertical) {
      if (moving.bottomMm + delta >= 0 && Math.abs(delta) <= thresholdMm && Math.abs(delta) < Math.abs(dy)) dy = delta
    }
  }
  const offsetMm = moving.offsetMm + (isFinite(dx) ? dx : 0)
  return moving.kind === 'window' && isFinite(dy)
    ? { ...moving, offsetMm, bottomMm: moving.bottomMm + dy }
    : { ...moving, offsetMm }
}

export function resizeRoom(before: Room, after: Room): Room {
  if (!before.openings?.length) return after
  const openings = before.openings.map(o => ({ ...o }))
  const remaining = new Set(openings)
  // Recompute connected frames on each room edit. Dragging a frame never moves its neighbours.
  for (const first of remaining) {
    const group = [first]
    remaining.delete(first)
    for (const frame of group) {
      for (const next of remaining) {
        if (touches(frame,next)) {
          group.push(next)
          remaining.delete(next)
        }
      }
    }
    const left = Math.min(...group.map(o => o.offsetMm))
    const oldLength = before.walls.find(w => w.id === first.wallId)!.lengthMm
    const newLength = after.walls.find(w => w.id === first.wallId)!.lengthMm
    const shift = Math.round(left * newLength / oldLength) - left
    for (const o of group) o.offsetMm += shift
  }
  return { ...after, openings }
}
