// Where everything on the table sits, worked out from the game state. Pure, so it can be tested.
// Coordinates are the Figma design's (1920 wide, starting under the top bar); the table is scaled to the window
// and scrolls, so it can grow downwards. Every card gets an absolute position, so moving one is just a slide.
import type { CardLibrary } from './cards'
import { cardsInZone, cascadeOf, characterCards, npcZones, playerZones, sceneAt, threadsOn } from './reducer'
import type { GameState, Thread } from './state'

export const TABLE_W = 1920
export const CARD_W = 180
export const CARD_H = 252
/** How far each tucked Thread sticks out from its card, and the room kept for two of them. */
export const PEEK = 26
const EDGE = PEEK * 2

const ROW_Y = 112
const SLOT_Y = 476
const COL = 300
const PANEL_W = 600
const PANEL_H = 292
const FAN = 24
const SIDE = 40
const BOX_W = 580
export const BOX_H = 388
const BOX_GAP = 80
const FOLDED = 132
const SPREAD = 292

export interface Spot { x: number; y: number; z: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Column extends Rect { col: number; slot: { x: number; y: number }; showSlot: boolean }
export interface Box extends Rect { zone: string; expanded: boolean }

export interface TableLayout {
  height: number
  cards: Record<string, Spot>
  columns: Column[]
  /** Around the Current Scene: whose go it is and what to do. */
  panel: Rect | null
  /** Middles still to come, face down. */
  pile: { id: string; x: number; y: number; z: number }[]
  stakes: { x: number; y: number; empty: boolean }
  boxes: Box[]
  addNpc: Rect
}

export type Side = 'top' | 'left' | 'right' | 'bottom'
const SIDES: Side[] = ['top', 'left', 'right', 'bottom']

/** The question decides the side: the same place it's printed on the Thread card. */
export function threadPlace(lib: CardLibrary, word: string | null): { face: number; side: Side; known: boolean } {
  for (let face = 0; face < lib.thread.sides.length; face++) {
    const i = lib.thread.sides[face].indexOf(word ?? '')
    if (i >= 0 && i < 4) return { face, side: SIDES[i], known: true }
  }
  return { face: 0, side: 'top', known: false }
}

/** Threads on a card with how far out each one sits (1 = nearest the card). */
export function threadSpots(s: GameState, lib: CardLibrary, card: string): { t: Thread; side: Side; face: number; known: boolean; step: number }[] {
  const n: Record<Side, number> = { top: 0, left: 0, right: 0, bottom: 0 }
  return threadsOn(s, card).map((t) => {
    const p = threadPlace(lib, t.word)
    return { t, ...p, step: ++n[p.side] }
  })
}

const reach = (s: GameState, lib: CardLibrary, card: string, side: Side) => threadSpots(s, lib, card).filter((p) => p.side === side).length * PEEK

export function tableLayout(s: GameState, lib: CardLibrary, opts: { expanded?: string | null; placing?: boolean } = {}): TableLayout {
  const cards: Record<string, Spot> = {}
  const columns: Column[] = []
  const pile: TableLayout['pile'] = []
  let panel: Rect | null = null

  // ----- the story: past Scenes, the Current one in its panel, then what's still to come -----
  const started = !!sceneAt(s, 0) || !!sceneAt(s, s.currentCol)
  if (started) {
    const later: string[] = []
    for (let c = s.currentCol + 1; c < 7; c++) for (const k of [sceneAt(s, c), ...cascadeOf(s, c)]) if (k) later.push(k.id)
    const pileIds = s.piles.scenePile ?? []
    const outcome = cardsInZone(s, 'outcome')
    const narrow = s.currentCol + later.length + (pileIds.length ? 1 : 0) + (outcome.length ? 1 : 0)
    const fan = Math.max(0, pileIds.length - 1) * FAN
    const col = Math.min(COL, (TABLE_W - SIDE * 2 - PANEL_W - 16 - fan) / Math.max(1, narrow))
    let x = (TABLE_W - (narrow * col + PANEL_W + 16 + fan)) / 2

    for (let c = 0; c <= s.currentCol; c++) {
      const current = c === s.currentCol
      const w = current ? PANEL_W + 16 : col
      const scene = sceneAt(s, c)
      if (current) panel = { x: x + 8, y: ROW_Y - 20, w: PANEL_W, h: PANEL_H }
      if (scene) cards[scene.id] = { x: panel ? panel.x + 20 : x + (w - CARD_W) / 2, y: ROW_Y, z: 20 }

      const cx = x + (w - CARD_W) / 2
      const loose = cascadeOf(s, c)
      let y = SLOT_Y
      loose.forEach((k, i) => {
        if (i > 0) y += CARD_H + Math.max(60, 28 + reach(s, lib, loose[i - 1].id, 'bottom') + reach(s, lib, k.id, 'top'))
        cards[k.id] = { x: cx, y, z: 20 + i }
      })
      const slotY = loose.length ? y + CARD_H + 60 : SLOT_Y
      const showSlot = !loose.length || !!opts.placing
      columns.push({ col: c, x, y: ROW_Y - EDGE, w, h: (loose.length ? y : SLOT_Y) + CARD_H + EDGE - (ROW_Y - EDGE), slot: { x: cx, y: slotY }, showSlot })
      x += w
    }
    for (const id of later) {
      cards[id] = { x: x + (col - CARD_W) / 2, y: ROW_Y, z: 15 }
      x += col
    }
    // The next card up is the last in the pile, so it's drawn at the front.
    pileIds.forEach((id, i) => pile.push({ id, x: x + (col - CARD_W) / 2 + (pileIds.length - 1 - i) * FAN, y: ROW_Y, z: 10 + i }))
    if (pileIds.length) x += col + fan
    outcome.forEach((k, i) => (cards[k.id] = { x: x + (col - CARD_W) / 2 + i * FAN, y: ROW_Y, z: 12 + i }))
  }

  /** The lowest any story column reaches between two x positions. */
  const storyBottom = (x0: number, x1: number, least: number) =>
    columns.filter((c) => c.slot.x - EDGE < x1 && c.slot.x + CARD_W + EDGE > x0).reduce((m, c) => Math.max(m, c.y + c.h), least)

  // ----- characters: players on the left, the Villain and other NPCs on the right -----
  const boxes: Box[] = []
  const place = (zone: string, right: boolean, y: number) => {
    const cs = characterCards(s, zone)
    const n = Math.max(3, cs.length)
    const expanded = opts.expanded === zone && cs.length > 1
    const inner = (n - 1) * (expanded ? SPREAD : FOLDED)
    const most = expanded ? TABLE_W - SIDE * 2 : 900
    const step = Math.min(inner, most - 316) / (n - 1)
    const w = Math.max(BOX_W, 316 + step * (n - 1))
    const x = right ? TABLE_W - SIDE - w : SIDE
    boxes.push({ zone, expanded, x, y, w, h: BOX_H })
    const base = expanded ? 200 : 40
    cs.forEach((c, i) => (cards[c.id] = { x: x + 68 + i * step, y: y + 68, z: base + cs.length - i }))
    return y + BOX_H + BOX_GAP
  }

  const top = started ? SLOT_Y + CARD_H + EDGE + 60 : ROW_Y
  let left = started ? storyBottom(SIDE, SIDE + BOX_W, top - 60) + 60 : top
  for (const zone of playerZones(s)) left = place(zone, false, left)

  const stakesCards = cardsInZone(s, 'thing')
  const stakes = { x: TABLE_W - SIDE - BOX_W / 2 - CARD_W / 2, y: started ? Math.max(SLOT_Y, storyBottom(TABLE_W - SIDE - BOX_W, TABLE_W - SIDE, 0) + 60) : ROW_Y, empty: !stakesCards.length }
  stakesCards.forEach((c, i) => (cards[c.id] = { x: stakes.x - i * FOLDED, y: stakes.y, z: 30 - i }))
  let right = stakes.y + CARD_H + 112
  for (const zone of npcZones(s)) right = place(zone, true, right)
  const addNpc = { x: TABLE_W - SIDE - BOX_W, y: right - 40, w: BOX_W, h: 72 }

  const height = Math.max(left - BOX_GAP, addNpc.y + addNpc.h, ...columns.map((c) => c.y + c.h)) + 80
  return { height, cards, columns, panel, pile, stakes, boxes, addNpc }
}
