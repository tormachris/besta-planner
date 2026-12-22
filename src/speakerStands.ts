import type { Decor, DecorKind } from './types'

// Each small Jamo and its optional stand form one movable object. All sizes in mm.
export const speakerStands = {
  s801: {
    body: { w: 156, d: 163, h: 285 },
    base: { w: 250, d: 280 }, plate: { w: 154, d: 155 },
    posts: [0], defaultHeight: 600,
  },
  s81: {
    body: { w: 435, d: 220, h: 184 },
    base: { w: 450, d: 290 }, plate: { w: 430, d: 200 },
    posts: [-115, 115], defaultHeight: 400,
  },
}
export const standHeights = [300, 400, 500, 600, 700, 800]
export const standPost = { w: 66, d: 90 }
export const baseHeight = 16
export const plateHeight = 8
export const isSmallSpeaker = (kind: DecorKind) => kind === 's801' || kind === 's81'

export function speakerStand(item: Decor) {
  if (item.standHeightMm === undefined || !isSmallSpeaker(item.kind)) return
  return { ...speakerStands[item.kind], height: item.standHeightMm }
}
