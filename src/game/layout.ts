// Fixed virtual table geometry, shared by the reducer (auto-placement) and the UI (rendering, drop targets).
// Everyone sees the same arrangement; each browser just zooms/pans its own view of it.
import type { CardLibrary } from './cards'

export const CW = 120
export const CH = 206 // 7:12 tarot proportions
export const TABLE_W = 2900
export const TABLE_H = 1590
export const PILE_STEP = 150

export interface Rect { x: number; y: number; w: number; h: number }

export const REGIONS = {
  decks: { x: 20, y: 20, w: 2140, h: 300 },
  story: { x: 20, y: 340, w: 1560, h: 360 },
  cast: { x: 1600, y: 340, w: 560, h: 360 },
  table: { x: 2180, y: 20, w: 700, h: 1550 },
}

export const SLOTS: Record<string, { x: number; y: number; label: string }> = {
  outcome: { x: 50, y: 400, label: 'The Outcome' },
  current: { x: 1110, y: 400, label: 'Current' },
  coming: { x: 1270, y: 400, label: 'Coming up' },
  villain: { x: 1650, y: 400, label: 'The Villain' },
  thing: { x: 1900, y: 400, label: 'The Thing' },
}

export const STORYLINE = { x: 220, y: 400, step: 140, label: 'The story line' }
export const SCENE_PILE_POS = { x: 1430, y: 400 }

export const PLAYER_ZONE = { w: 700, h: 400, cardY: 84, slotXs: [20, 160, 300, 440, 580] }

export function playerZoneRect(seat: number): Rect {
  const col = seat % 3
  const row = Math.floor(seat / 3)
  return { x: 20 + col * 720, y: 720 + row * 420, w: PLAYER_ZONE.w, h: PLAYER_ZONE.h }
}

/** Piles in the decks zone, in display order: items straight after the Thing deck, then discard. */
export function deckStripPiles(lib: CardLibrary): string[] {
  const keys = lib.deckOrder
  const items = keys.filter((k) => lib.decks[k].kind === 'item')
  const rest = keys.filter((k) => lib.decks[k].kind !== 'item')
  const at = rest.indexOf('things')
  const ordered = at >= 0 ? [...rest.slice(0, at + 1), ...items, ...rest.slice(at + 1)] : [...rest, ...items]
  return [...ordered, 'discard']
}

export function pilePosition(lib: CardLibrary, pile: string): { x: number; y: number } {
  if (pile === 'scenePile') return SCENE_PILE_POS
  const i = deckStripPiles(lib).indexOf(pile)
  return { x: 50 + Math.max(0, i) * PILE_STEP, y: 60 }
}

export function threadSupplyPosition(lib: CardLibrary): { x: number; y: number } {
  return { x: 50 + deckStripPiles(lib).length * PILE_STEP, y: 60 }
}

export function tableAutoPosition(k: number): { x: number; y: number } {
  const col = k % 4
  const row = Math.floor(k / 4) % 6
  return { x: REGIONS.table.x + 30 + col * 165, y: 80 + row * 250 + (Math.floor(k / 24) % 4) * 12 }
}

export function isSlot(zone: string) {
  return zone in SLOTS
}
