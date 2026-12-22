import { kitchenFor, type Kitchen } from './kitchen'
import type { Room, Wall } from './types'

export type Kitchens = Map<string, Kitchen>
export function kitchensFor(room: Room, walls: Wall[]): Kitchens {
  const layouts: Kitchens = new Map()
  for (const area of room.areas ?? []) {
    if (!area.kitchen) continue
    const kitchen = kitchenFor(area, room, walls)
    if (kitchen) layouts.set(area.id, kitchen)
  }
  return layouts
}
