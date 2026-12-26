// Fixed virtual table geometry, shared by the reducer (auto-placement) and the UI (rendering, drop targets).
// The whole table is scaled to fit the window, so everyone sees the same arrangement.
import type { CardLibrary } from './cards'

export const CW = 120
export const CH = 168 // 5:7 card proportions
export const TABLE_W = 1600
export const TABLE_H = 890
export const MINI = 0.55 // scale of the small decks on the table

export interface Rect { x: number; y: number; w: number; h: number }

// ---------- the story: one column per Scene, with cards played during it laid out below ----------

export const STORY_COLS = 7
export const STORY = {
  x0: 30,
  step: 140,
  sceneY: 60,
  cascadeY: 258, // first loose card under a Scene
  cascadeStep: 44,
}
export const colX = (col: number) => STORY.x0 + col * STORY.step

export const REGIONS = {
  story: { x: 10, y: 0, w: 1300, h: 530 },
  cast: { x: 1320, y: 0, w: 270, h: 270 },
  decks: { x: 1320, y: 280, w: 270, h: 600 },
}

export const SLOTS: Record<string, { x: number; y: number; label: string }> = {
  outcome: { x: 1170, y: STORY.sceneY, label: 'The Outcome' },
  villain: { x: 1330, y: STORY.sceneY, label: 'Villain' },
  thing: { x: 1460, y: STORY.sceneY, label: 'The Stakes' },
}

export const SCENE_PILE_POS = { x: 1030, y: STORY.sceneY }

// ---------- players ----------

export const PLAYER_ZONE = { w: 200, h: 332, step: 210, y: 548, cardX: 40, cardY: 72 }

export function playerZoneRect(seat: number): Rect {
  return { x: 10 + seat * PLAYER_ZONE.step, y: PLAYER_ZONE.y, w: PLAYER_ZONE.w, h: PLAYER_ZONE.h }
}

// ---------- decks ----------

/** Decks used during play sit on the table (small). The rest live in the "More decks" drawer. */
export function tableDecks(lib: CardLibrary): string[] {
  const items = lib.deckOrder.filter((k) => lib.decks[k].kind === 'item')
  return [...items, ...['out_of_the_blue', 'sparks'].filter((k) => lib.decks[k])]
}

export function drawerDecks(lib: CardLibrary): string[] {
  const table = new Set(tableDecks(lib))
  return [...lib.deckOrder.filter((k) => !table.has(k)), 'discard']
}

const MINI_POS = [
  { x: 1335, y: 320 },
  { x: 1420, y: 320 },
  { x: 1505, y: 320 },
  { x: 1335, y: 455 },
  { x: 1420, y: 455 },
  { x: 1505, y: 455 },
  { x: 1335, y: 590 },
  { x: 1420, y: 590 },
]

export const DRAWER = { x: 10, y: 0, w: 1300, h: 530, pileY: 90, step: 155, x0: 40 }

export interface PilePlace {
  x: number
  y: number
  scale: number
}

export function pilePlace(lib: CardLibrary, pile: string, drawerOpen: boolean): PilePlace | null {
  if (pile === 'scenePile') return { ...SCENE_PILE_POS, scale: 1 }
  const ti = tableDecks(lib).indexOf(pile)
  if (ti >= 0) return { ...MINI_POS[Math.min(ti, MINI_POS.length - 1)], scale: MINI }
  if (!drawerOpen) return null
  const di = drawerDecks(lib).indexOf(pile)
  if (di < 0) return null
  return { x: DRAWER.x0 + di * DRAWER.step, y: DRAWER.pileY, scale: 1 }
}

export function threadSupplyPlace(lib: CardLibrary): PilePlace {
  const n = tableDecks(lib).length
  return { ...MINI_POS[Math.min(n, MINI_POS.length - 1)], scale: MINI }
}

export const MORE_DECKS_BTN = { x: 1335, y: 800, w: 236, h: 54 }

export function isSlot(zone: string) {
  return zone in SLOTS
}
