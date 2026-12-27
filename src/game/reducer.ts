// The whole game is state + actions. Every change, including the helpers and the guide, goes through
// apply(), so it is logged and undoable. apply() never blocks a move: rules are only warned about in the UI.
import type { CardLibrary } from './cards'
import type { CardState, ClosedThread, GameState, Loc, Player, Step } from './state'
import { LOG_CAP } from './state'

/** An Opening, up to 5 Middles and an Ending. */
export const STORY_COLS = 7

export type Dest =
  | { t: 'zone'; zone: string; x: number; y: number }
  | { t: 'pile'; pile: string }
  /** Under the Current Scene, at the end of its column. */
  | { t: 'table' }

export type Action =
  | { type: 'join'; player: Omit<Player, 'seat'> }
  | { type: 'updatePlayer'; id: string; name?: string; color?: string }
  | { type: 'removePlayer'; id: string }
  | { type: 'setOrder'; order: string[] }
  | { type: 'randomiseOrder' }
  | { type: 'setActive'; id: string }
  | { type: 'newGame' }
  // guided setup
  | { type: 'beginSetup' }
  | { type: 'drawCharacterCard'; pid: string; deck: 'arcana' | 'wants' | 'fears' }
  | { type: 'orient'; card: string; reversed: boolean }
  | { type: 'nameCharacter'; zone: string; name: string }
  | { type: 'finishCards'; zone: string }
  | { type: 'redraw'; zone: string }
  | { type: 'nextIntro' }
  | { type: 'prevIntro' }
  | { type: 'villainCard' }
  | { type: 'villainWant' }
  | { type: 'villainFear' }
  | { type: 'removeNpc'; id: string }
  | { type: 'drawThing' }
  | { type: 'setupScenes' }
  | { type: 'setStep'; step: Step }
  // cards
  | { type: 'draw'; pile: string; to: Dest; faceDown?: boolean; cardId?: string }
  | { type: 'reveal'; pile: string; cardId?: string }
  | { type: 'move'; card: string; to: Dest }
  | { type: 'flip'; card: string }
  | { type: 'rotate'; card: string }
  | { type: 'shuffle'; pile: string }
  // threads
  | { type: 'placeThread'; card: string; word: string | null; text: string }
  | { type: 'editThread'; id: string; word?: string | null; text?: string }
  | { type: 'removeThread'; id: string }
  | { type: 'closeThreads'; ids: string[]; by: string }
  // the story
  | { type: 'nextScene' }
  | { type: 'endGame' }
  | { type: 'resumeGame' }
  | { type: 'vote'; voter: string; for: string | null }
  | { type: 'revealVotes'; revealed: boolean }

export interface Ctx {
  pid: string | null
  lib: CardLibrary
  rand?: () => number
  now?: number
}

export interface Result {
  state: GameState
  label: string
}

/** Putting an archetype here makes a new NPC of it. */
export const NEW_NPC = 'npc:new'
const nextNpcSeat = (s: GameState) => Math.max(-1, ...Object.values(s.npcs).map((n) => n.seat)) + 1

type RunCtx = Ctx & { rand: () => number }

// ---------- helpers ----------

export function shuffleInPlace<T>(arr: T[], rand: () => number) {
  // Fisher–Yates
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function cardName(lib: CardLibrary, id: string) {
  return lib.cards[id]?.name ?? id
}

export function playerName(s: GameState, pid: string | null | undefined) {
  return (pid && s.players[pid]?.name) || 'Someone'
}

export function activePlayer(s: GameState): string | null {
  return s.order.length ? s.order[s.turnIndex % s.order.length] : null
}

export function cardsInZone(s: GameState, zone: string): CardState[] {
  return Object.values(s.cards)
    .filter((c) => c.loc.t === 'zone' && c.loc.zone === zone)
    .sort((a, b) => a.z - b.z)
}

export function topInZone(s: GameState, zone: string): CardState | undefined {
  const cs = cardsInZone(s, zone)
  return cs[cs.length - 1]
}

/** The Scene card at the top of a story column (row 0). */
export function sceneAt(s: GameState, col: number): CardState | undefined {
  const cs = cardsInZone(s, 'story').filter((c) => c.loc.t === 'zone' && c.loc.x === col && c.loc.y === 0)
  return cs[cs.length - 1]
}

/** Loose cards in a story column, top to bottom. */
export function cascadeOf(s: GameState, col: number): CardState[] {
  return cardsInZone(s, 'story')
    .filter((c) => c.loc.t === 'zone' && c.loc.x === col && c.loc.y > 0)
    .sort((a, b) => (a.loc as { y: number }).y - (b.loc as { y: number }).y)
}

export function currentScene(s: GameState) {
  return sceneAt(s, s.currentCol)
}

// ---------- characters: a zone holding an archetype, a Want, a Fear and anything they're carrying ----------

export const isCharacterZone = (zone: string) => zone === 'villain' || zone.startsWith('player:') || zone.startsWith('npc:')

const RANK: Record<string, number> = { arcana: 0, wants: 1, fears: 2 }

/** A character's cards in display order: archetype, Want, Fear, then the rest as they arrived. */
export function characterCards(s: GameState, zone: string): CardState[] {
  return cardsInZone(s, zone).sort((a, b) => (RANK[a.deck] ?? 3) - (RANK[b.deck] ?? 3) || a.z - b.z)
}

export function cardOf(s: GameState, zone: string, deck: string): CardState | undefined {
  return cardsInZone(s, zone).find((c) => c.deck === deck)
}

/** Player characters by seat. */
export function playerZones(s: GameState): string[] {
  return Object.values(s.players)
    .sort((a, b) => a.seat - b.seat)
    .map((p) => `player:${p.id}`)
}

/** The Villain, then the other non-player characters. */
export function npcZones(s: GameState): string[] {
  return [
    'villain',
    ...Object.values(s.npcs)
      .sort((a, b) => a.seat - b.seat)
      .map((n) => `npc:${n.id}`),
  ]
}

/** The character's own name, falling back to their archetype. */
/** Whether a character has their archetype, Want and Fear (and, for the Villain, something at stake). */
const hasCards = (s: GameState, zone: string) => ['arcana', 'wants', 'fears'].every((d) => cardOf(s, zone, d)) && (zone !== 'villain' || !!topInZone(s, 'thing'))
/** Where a player is up to: still drawing, or naming their character. */
const characterStep = (s: GameState): Step => {
  const zone = `player:${s.order[s.stageIdx]}`
  return hasCards(s, zone) && cardOf(s, zone, 'arcana')!.chosen ? 'naming' : 'characters'
}

export function characterName(s: GameState, lib: CardLibrary, zone: string): string {
  const given = zone === 'villain' ? s.villainName : zone.startsWith('player:') ? s.players[zone.slice(7)]?.charName : s.npcs[zone.slice(4)]?.name
  if (given) return given
  const arc = cardOf(s, zone, 'arcana')
  return arc ? cardName(lib, arc.id) : ''
}

export function threadsOn(s: GameState, card: string) {
  return Object.values(s.threads).filter((t) => t.card === card)
}

/** Brings rooms saved by earlier versions up to date. Changes `s`; safe to run twice. */
export function normalize(s: GameState): GameState {
  s.npcs ??= {}
  s.villainName ??= ''
  s.stageIdx ??= 0
  s.currentCol ??= 0
  type OldLoc = Loc | { t: 'tuck'; parent: string }
  const cards = s.cards as unknown as Record<string, Omit<CardState, 'loc'> & { loc: OldLoc }>
  for (const c of Object.values(cards)) {
    // Tucked cards used to hang off a parent; now everything a character has sits in their zone.
    let loc: OldLoc = c.loc
    for (let i = 0; loc.t === 'tuck' && i < 20; i++) loc = cards[loc.parent]?.loc ?? { t: 'zone', zone: 'story', x: s.currentCol, y: 1 }
    if (loc.t === 'tuck') loc = { t: 'zone', zone: 'story', x: s.currentCol, y: 1 }
    if (c.loc.t === 'tuck') c.loc = loc.t === 'zone' && loc.zone === 'story' && loc.y === 0 ? { ...loc, y: 1 } : { ...loc }
    if (c.deck === 'arcana' && c.loc.t === 'zone') c.chosen ??= true
  }
  // Discards used to have their own pile; now they go to the bottom of their deck.
  for (const id of s.piles.discard ?? []) {
    const c = s.cards[id]
    if (!c) continue
    c.loc = { t: 'pile', pile: c.deck }
    ;(s.piles[c.deck] ??= []).unshift(id)
  }
  delete s.piles.discard
  const step = s.step as string | undefined
  if (!step) s.step = s.phase === 'setup' ? 'players' : 'setScene'
  else if (step === 'firstThreads') {
    s.phase = 'play'
    s.step = 'setScene'
    s.turn = Math.max(1, s.turn)
  } else if (step === 'villainThreads' || step === 'scenes') s.step = 'villain'
  else if (step === 'problems') s.step = 'addThreads'
  else if (step === 'moveOn' || step === 'bridge' || step === 'opened') s.step = 'closeThreads'
  if (s.spotlight) {
    const loc = s.cards[s.spotlight.card]?.loc
    if (loc?.t !== 'zone' || loc.zone !== 'reveal') s.spotlight = null
  }
  return s
}

function freshState(): GameState {
  return {
    schema: 1,
    gameNo: 0,
    phase: 'setup',
    step: 'players',
    stageIdx: 0,
    currentCol: 0,
    players: {},
    npcs: {},
    villainName: '',
    order: [],
    turnIndex: 0,
    turn: 0,
    cards: {},
    piles: {},
    threads: {},
    collected: [],
    z: 0,
    seq: 0,
    spotlight: null,
    votes: {},
    votesRevealed: false,
    log: [],
  }
}

/** All cards back in their decks, shuffled. Players are kept. */
function resetTable(s: GameState, lib: CardLibrary, rand: () => number) {
  s.cards = {}
  s.piles = { scenePile: [] }
  for (const key of lib.deckOrder) {
    const ids = shuffleInPlace([...lib.cardsByDeck[key]], rand)
    s.piles[key] = ids
    for (const id of ids) s.cards[id] = { id, deck: key, faceUp: false, reversed: false, loc: { t: 'pile', pile: key }, z: 0 }
  }
  s.threads = {}
  s.collected = []
  s.z = 0
  s.npcs = {}
  s.villainName = ''
  for (const p of Object.values(s.players)) delete p.charName
  s.spotlight = null
  s.votes = {}
  s.votesRevealed = false
  s.phase = 'setup'
  s.step = 'players'
  s.stageIdx = 0
  s.currentCol = 0
  s.turn = 0
  s.turnIndex = 0
  s.gameNo += 1
}

export function initialState(lib: CardLibrary, rand: () => number = Math.random): GameState {
  const s = freshState()
  resetTable(s, lib, rand)
  return s
}

// ---------- movement primitives (mutate s) ----------

function removeFromCurrent(s: GameState, id: string) {
  const c = s.cards[id]
  if (c.loc.t === 'pile') {
    const p = s.piles[c.loc.pile]
    if (p) {
      const i = p.indexOf(id)
      if (i >= 0) p.splice(i, 1)
    }
  }
}

function cascadeEnd(s: GameState, col: number) {
  const ys = cascadeOf(s, col).map((c) => (c.loc as { y: number }).y)
  return (ys.length ? Math.max(...ys) : 0) + 1
}

/** Place a card (already removed from any pile) at a destination. */
function placeAt(s: GameState, id: string, dest: Dest) {
  const c = s.cards[id]
  let loc: Loc
  switch (dest.t) {
    case 'zone': {
      if (dest.zone === 'story') {
        const col = Math.max(0, Math.min(STORY_COLS - 1, Math.round(dest.x)))
        // y is a sort key; JSON has no Infinity, so "at the end" becomes a real number here.
        loc = { t: 'zone', zone: 'story', x: col, y: Number.isFinite(dest.y) ? dest.y : cascadeEnd(s, col) }
      } else if (dest.zone === NEW_NPC) {
        const npc = `n${++s.seq}`
        s.npcs[npc] = { id: npc, name: '', seat: nextNpcSeat(s) }
        loc = { t: 'zone', zone: `npc:${npc}`, x: 0, y: 0 }
      } else loc = { t: 'zone', zone: dest.zone, x: 0, y: 0 }
      break
    }
    case 'table': {
      const col = Math.max(0, Math.min(STORY_COLS - 1, s.currentCol))
      loc = { t: 'zone', zone: 'story', x: col, y: cascadeEnd(s, col) }
      break
    }
    case 'pile': {
      for (const t of Object.values(s.threads)) if (t.card === id) delete s.threads[t.id]
      // Cards are drawn from the end, so the start is the bottom of the deck.
      ;(s.piles[dest.pile] ??= []).unshift(id)
      c.loc = { t: 'pile', pile: dest.pile }
      c.faceUp = false
      c.reversed = false
      delete c.chosen
      return
    }
  }
  c.loc = loc
  c.z = ++s.z
}

function addThread(s: GameState, card: string, word: string | null, text: string, by: string | null) {
  const id = `t${++s.seq}`
  s.threads[id] = { id, card, word, text, openedBy: by, openedTurn: s.turn }
  return id
}

/** Draw the top card (or a specific one) from a pile. What's at stake arrives with a Thread. */
function drawCard(s: GameState, ctx: RunCtx, pile: string, to: Dest, opts: { faceDown?: boolean; choose?: boolean; cardId?: string } = {}): string | null {
  const p = s.piles[pile]
  if (!p || !p.length) return null
  const id = opts.cardId && p.includes(opts.cardId) ? opts.cardId : p[p.length - 1]
  removeFromCurrent(s, id)
  const c = s.cards[id]
  c.faceUp = !opts.faceDown
  // Archetypes land as they fall, except a player's own, where they choose.
  const reversible = !!ctx.lib.decks[c.deck]?.reversible
  c.reversed = reversible && !opts.choose ? ctx.rand() < 0.5 : false
  if (reversible) c.chosen = !opts.choose
  placeAt(s, id, to)
  if (ctx.lib.decks[c.deck]?.kind === 'thing') addThread(s, id, null, '', ctx.pid)
  return id
}

export function pileLabel(lib: CardLibrary, pile: string) {
  if (pile === 'scenePile') return 'Scenes to come'
  return lib.decks[pile]?.label ?? pile
}

/** "Fiq", or "Craggles's character" until they have a name. */
export function zoneLabel(s: GameState, zone: string): string {
  if (zone === 'villain') return s.villainName || 'the Villain'
  if (zone.startsWith('player:')) return s.players[zone.slice(7)]?.charName || `${playerName(s, zone.slice(7))}'s character`
  if (zone === NEW_NPC) return 'a new NPC'
  if (zone.startsWith('npc:')) return s.npcs[zone.slice(4)]?.name || 'an NPC'
  return ({ outcome: 'the Ending', thing: 'the Stakes', reveal: 'everyone' } as Record<string, string>)[zone] ?? zone
}

function destLabel(s: GameState, lib: CardLibrary, to: Dest): string {
  switch (to.t) {
    case 'table':
      return 'the story'
    case 'pile':
      return `the bottom of the ${pileLabel(lib, to.pile)}`
    case 'zone': {
      if (to.zone === 'story') {
        const sc = sceneAt(s, Math.round(to.x))
        if (to.y === 0) return `the story (Scene ${Math.round(to.x) + 1})`
        return sc ? `the story, under ${cardName(lib, sc.id)}` : 'the story'
      }
      return zoneLabel(s, to.zone)
    }
  }
}

function threadDesc(lib: CardLibrary, t: { word: string | null; text: string; card: string }) {
  const q = [t.word, t.text].filter(Boolean).join(' ')
  return `${cardName(lib, t.card)}${q ? `: “${q}”` : ''}`
}

// ---------- the reducer ----------

export function apply(prev: GameState, action: Action, ctx: Ctx): Result | null {
  const s: GameState = normalize(structuredClone(prev))
  const label = run(s, action, { ...ctx, rand: ctx.rand ?? Math.random })
  if (label === null) return null
  s.log.push({ t: ctx.now ?? Date.now(), pid: ctx.pid, text: label })
  if (s.log.length > LOG_CAP) s.log.splice(0, s.log.length - LOG_CAP)
  return { state: s, label }
}

function run(s: GameState, a: Action, ctx: RunCtx): string | null {
  const { lib, rand } = ctx
  switch (a.type) {
    case 'join': {
      if (s.players[a.player.id]) return null
      const used = new Set(Object.values(s.players).map((p) => p.seat))
      let seat = 0
      while (used.has(seat)) seat++
      s.players[a.player.id] = { ...a.player, seat }
      s.order.push(a.player.id)
      return 'joined the table'
    }
    case 'updatePlayer': {
      const p = s.players[a.id]
      if (!p) return null
      const old = p.name
      if (a.name) p.name = a.name
      if (a.color) p.color = a.color
      return a.name && a.name !== old ? `renamed ${old} to ${a.name}` : `changed ${p.name}'s colour`
    }
    case 'removePlayer': {
      const p = s.players[a.id]
      if (!p) return null
      const active = activePlayer(s)
      // Their character stays in the story as an NPC.
      const theirs = cardsInZone(s, `player:${a.id}`)
      if (theirs.length) {
        s.npcs[a.id] = { id: a.id, name: p.charName ?? '', seat: nextNpcSeat(s) }
        for (const c of theirs) c.loc = { t: 'zone', zone: `npc:${a.id}`, x: 0, y: 0 }
      }
      delete s.players[a.id]
      s.order = s.order.filter((x) => x !== a.id)
      if (s.phase === 'setup' && s.stageIdx >= s.order.length) s.stageIdx = Math.max(0, s.order.length - 1)
      const ai = active ? s.order.indexOf(active) : -1
      s.turnIndex = ai >= 0 ? ai : s.order.length ? s.turnIndex % s.order.length : 0
      return `removed ${p.name} from the table`
    }
    case 'setOrder': {
      const active = activePlayer(s)
      const valid = a.order.filter((id) => s.players[id])
      for (const id of s.order) if (!valid.includes(id)) valid.push(id)
      s.order = valid
      if (active) s.turnIndex = s.order.indexOf(active)
      return 'changed the turn order'
    }
    case 'randomiseOrder': {
      shuffleInPlace(s.order, rand)
      s.turnIndex = 0
      return `shuffled the turn order: ${s.order.map((id) => playerName(s, id)).join(', ')}`
    }
    case 'setActive': {
      const i = s.order.indexOf(a.id)
      if (i < 0) return null
      s.turnIndex = i
      return `made it ${playerName(s, a.id)}'s turn`
    }
    case 'newGame': {
      resetTable(s, lib, rand)
      shuffleInPlace(s.order, rand)
      return `started a new game (game ${s.gameNo})`
    }

    // ----- guided setup -----
    case 'beginSetup': {
      s.stageIdx = 0
      s.step = characterStep(s)
      return 'began setup'
    }
    case 'drawCharacterCard': {
      const zone = `player:${a.pid}`
      if (!s.players[a.pid] || cardOf(s, zone, a.deck)) return null
      const id = drawCard(s, ctx, a.deck, { t: 'zone', zone, x: 0, y: 0 }, { choose: true })
      if (!id) return null
      const what = a.deck === 'arcana' ? 'archetype' : a.deck === 'wants' ? 'Want' : 'Fear'
      return `drew ${playerName(s, a.pid)}'s ${what}: ${cardName(lib, id)}`
    }
    case 'orient': {
      const c = s.cards[a.card]
      if (!c || c.reversed === a.reversed) return null
      c.reversed = a.reversed
      return `turned ${cardName(lib, a.card)} ${a.reversed ? 'inverted' : 'upright'}`
    }
    case 'nameCharacter': {
      const name = a.name.trim().slice(0, 20)
      const old = zoneLabel(s, a.zone)
      if (a.zone === 'villain') {
        if (s.villainName === name) return null
        s.villainName = name
      } else {
        const p = s.players[a.zone.slice(7)]
        const n = s.npcs[a.zone.slice(4)]
        if (a.zone.startsWith('player:') && p && (p.charName ?? '') !== name) p.charName = name
        else if (a.zone.startsWith('npc:') && n && n.name !== name) n.name = name
        else return null
      }
      return name ? `named ${old} ${name}` : `cleared ${old}'s name`
    }
    case 'finishCards': {
      if (!hasCards(s, a.zone)) return null
      cardOf(s, a.zone, 'arcana')!.chosen = true
      s.step = a.zone === 'villain' ? 'villainNaming' : 'naming'
      return `finished drawing ${a.zone === 'villain' ? 'the Villain' : `${playerName(s, a.zone.slice(7))}'s character`}`
    }
    case 'redraw': {
      const cards = [...characterCards(s, a.zone), ...(a.zone === 'villain' ? cardsInZone(s, 'thing') : [])]
      if (!cards.length) return null
      for (const c of cards) placeAt(s, c.id, { t: 'pile', pile: c.deck })
      s.step = a.zone === 'villain' ? 'villain' : 'characters'
      return `discarded ${a.zone === 'villain' ? "the Villain's" : `${playerName(s, a.zone.slice(7))}'s`} cards to draw again`
    }
    case 'nextIntro': {
      if (s.stageIdx + 1 < s.order.length) {
        s.stageIdx += 1
        s.step = characterStep(s)
        return `passed to ${playerName(s, s.order[s.stageIdx])}`
      }
      s.step = hasCards(s, 'villain') ? 'villainNaming' : 'villain'
      return 'moved on to the Villain'
    }
    case 'prevIntro': {
      const fromVillain = s.step === 'villain' || s.step === 'villainNaming'
      if (fromVillain) s.stageIdx = s.order.length - 1
      else if (s.stageIdx > 0) s.stageIdx -= 1
      else {
        s.step = 'players'
        return 'went back to the party'
      }
      s.step = characterStep(s)
      return `went back to ${playerName(s, s.order[s.stageIdx])}`
    }
    case 'villainCard':
    case 'villainWant':
    case 'villainFear': {
      const deck = a.type === 'villainCard' ? 'arcana' : a.type === 'villainWant' ? 'wants' : 'fears'
      if (cardOf(s, 'villain', deck)) return null
      const id = drawCard(s, ctx, deck, { t: 'zone', zone: 'villain', x: 0, y: 0 })
      if (!id) return null
      const what = deck === 'arcana' ? 'archetype' : deck === 'wants' ? 'Want' : 'Fear'
      return `drew the Villain's ${what}: ${cardName(lib, id)}${s.cards[id].reversed ? ' (inverted)' : ''}`
    }
    case 'removeNpc': {
      if (!s.npcs[a.id]) return null
      const label = zoneLabel(s, `npc:${a.id}`)
      for (const c of cardsInZone(s, `npc:${a.id}`)) placeAt(s, c.id, { t: 'pile', pile: c.deck })
      delete s.npcs[a.id]
      return `removed ${label} and discarded their cards`
    }
    case 'drawThing': {
      if (topInZone(s, 'thing')) return null
      const id = drawCard(s, ctx, 'things', { t: 'zone', zone: 'thing', x: 0, y: 0 })
      if (!id) return null
      return `drew what's at stake: ${cardName(lib, id)}`
    }
    case 'setupScenes': {
      // Everything starts face down. Turning over the Opening is the first move of the story.
      drawCard(s, ctx, 'scenes_finale', { t: 'zone', zone: 'outcome', x: 0, y: 0 }, { faceDown: true })
      const pile = (s.piles.scenePile ??= [])
      // A Middle for every player, but at least 3, and no more than fit beside the Opening and the Ending.
      const n = Math.min(STORY_COLS - 2, Math.max(3, s.order.length))
      for (let i = 0; i < n; i++) {
        const id = s.piles.scenes_middle?.pop()
        if (!id) break
        s.cards[id].loc = { t: 'pile', pile: 'scenePile' }
        pile.push(id)
      }
      s.currentCol = 0
      drawCard(s, ctx, 'scenes_opening', { t: 'zone', zone: 'story', x: 0, y: 0 }, { faceDown: true })
      s.phase = 'play'
      s.step = 'openStory'
      s.turn = 1
      return `laid out the Scenes, with ${n} Middles`
    }
    case 'setStep': {
      if (s.step === a.step) return null
      s.step = a.step
      const names: Record<Step, string> = {
        players: 'the start',
        characters: 'the characters',
        naming: 'naming their character',
        villain: 'the Villain',
        villainNaming: 'naming the Villain',
        openStory: 'the Opening',
        setScene: 'setting the scene',
        addThreads: 'adding Threads',
        closeThreads: 'closing Threads',
      }
      return `moved on to ${names[a.step]}`
    }
    // ----- cards -----
    case 'draw': {
      if (a.to.t === 'zone' && a.to.zone === NEW_NPC && a.pile !== 'arcana') return null
      const id = drawCard(s, ctx, a.pile, a.to, { faceDown: a.faceDown, cardId: a.cardId })
      if (!id) return null
      const c = s.cards[id]
      const what = c.faceUp ? cardName(lib, id) : 'a card face down'
      const t = Object.values(s.threads).find((t) => t.card === id)
      return `drew ${what}${c.reversed ? ' (inverted)' : ''} from the ${pileLabel(lib, a.pile)} to ${destLabel(s, lib, a.to)}${t ? ' (with a Thread)' : ''}`
    }
    case 'reveal': {
      if (s.spotlight) return null
      const id = drawCard(s, ctx, a.pile, { t: 'zone', zone: 'reveal', x: 0, y: 0 }, { cardId: a.cardId })
      if (!id) return null
      s.spotlight = { card: id, by: ctx.pid }
      return `drew ${cardName(lib, id)}${s.cards[id].reversed ? ' (inverted)' : ''} from the ${pileLabel(lib, a.pile)}`
    }
    case 'move': {
      const c = s.cards[a.card]
      if (!c) return null
      const from = c.loc
      if (a.to.t === 'zone' && a.to.zone === NEW_NPC && c.deck !== 'arcana') return null
      if (from.t === 'zone' && a.to.t === 'zone' && from.zone === a.to.zone && from.zone !== 'story') return null
      const name = c.faceUp ? cardName(lib, a.card) : 'a face-down card'
      const lostThreads = a.to.t === 'pile' ? threadsOn(s, a.card).length : 0
      const label = destLabel(s, lib, a.to)
      removeFromCurrent(s, a.card)
      placeAt(s, a.card, a.to)
      if (s.spotlight?.card === a.card) s.spotlight = null
      if (a.to.t === 'pile') return `discarded ${name}${lostThreads ? ` and removed ${lostThreads} Thread${lostThreads > 1 ? 's' : ''} on it` : ''}`
      return `moved ${name} to ${label}`
    }
    case 'flip': {
      const c = s.cards[a.card]
      if (!c) return null
      c.faceUp = !c.faceUp
      if (s.step === 'openStory' && c.faceUp && currentScene(s)?.id === c.id) {
        s.step = 'setScene'
        return `turned over the Opening: ${cardName(lib, c.id)}. ${playerName(s, activePlayer(s))} sets the scene`
      }
      return `flipped ${cardName(lib, a.card)} face ${c.faceUp ? 'up' : 'down'}`
    }
    case 'rotate': {
      const c = s.cards[a.card]
      if (!c) return null
      c.reversed = !c.reversed
      return `turned ${cardName(lib, a.card)} ${c.reversed ? 'inverted' : 'upright'}`
    }
    case 'shuffle': {
      const p = s.piles[a.pile]
      if (!p) return null
      shuffleInPlace(p, rand)
      return `shuffled the ${pileLabel(lib, a.pile)}`
    }

    // ----- threads -----
    case 'placeThread': {
      if (!s.cards[a.card]) return null
      // One of each question per card: every question has its own place on the card's edge.
      if (a.word && threadsOn(s, a.card).some((t) => t.word === a.word)) return null
      const t = s.threads[addThread(s, a.card, a.word, a.text.trim(), ctx.pid)]
      return `placed a Thread on ${threadDesc(lib, t)}`
    }
    case 'editThread': {
      const t = s.threads[a.id]
      if (!t) return null
      if (a.word && a.word !== t.word && threadsOn(s, t.card).some((o) => o.word === a.word)) return null
      let changed = false
      if (a.word !== undefined && a.word !== t.word) ((t.word = a.word), (changed = true))
      if (a.text !== undefined && a.text.trim() !== t.text) ((t.text = a.text.trim()), (changed = true))
      if (!changed) return null
      return `edited a Thread on ${threadDesc(lib, t)}`
    }
    case 'removeThread': {
      const t = s.threads[a.id]
      if (!t) return null
      delete s.threads[a.id]
      return `removed a Thread from ${threadDesc(lib, t)}`
    }
    case 'closeThreads': {
      const closed: ClosedThread[] = []
      for (const id of a.ids) {
        const t = s.threads[id]
        if (!t) continue
        delete s.threads[id]
        closed.push({ ...t, closedBy: a.by, closedTurn: s.turn, cardName: cardName(lib, t.card) })
      }
      if (!closed.length) return null
      s.collected.push(...closed)
      const who = a.by === ctx.pid ? '' : ` for ${playerName(s, a.by)}`
      return `closed ${closed.length} Thread${closed.length > 1 ? 's' : ''}${who} (${closed.map((t) => threadDesc(lib, t)).join('; ')})`
    }

    // ----- the story -----
    case 'nextScene': {
      const cur = currentScene(s)
      if (!cur) return null
      if (cur.deck === 'scenes_finale') {
        s.phase = 'ended'
        return `finished ${cardName(lib, cur.id)}. The story is complete!`
      }
      if (s.currentCol + 1 >= STORY_COLS) return null
      const at: Dest = { t: 'zone', zone: 'story', x: s.currentCol + 1, y: 0 }
      let next = sceneAt(s, s.currentCol + 1)?.id ?? drawCard(s, ctx, 'scenePile', at)
      if (!next) {
        // No Middles left: turn up the Ending.
        const fin = topInZone(s, 'outcome')
        if (!fin) return null
        placeAt(s, fin.id, at)
        next = fin.id
      }
      s.cards[next].faceUp = true
      s.currentCol += 1
      if (s.order.length) s.turnIndex = (s.turnIndex + 1) % s.order.length
      s.turn += 1
      s.step = 'setScene'
      return `turned up the next Scene: ${cardName(lib, next)}. ${playerName(s, activePlayer(s))} sets it`
    }
    case 'endGame': {
      if (s.phase === 'ended') return null
      s.phase = 'ended'
      return 'ended the game'
    }
    case 'resumeGame': {
      if (s.phase !== 'ended') return null
      s.phase = 'play'
      return 'went back to the table'
    }
    case 'vote': {
      if (a.for === null) {
        if (!(a.voter in s.votes)) return null
        delete s.votes[a.voter]
        return a.voter === ctx.pid ? 'withdrew their vote' : `withdrew ${playerName(s, a.voter)}'s vote`
      }
      if (s.votes[a.voter] === a.for) return null
      s.votes[a.voter] = a.for
      return a.voter === ctx.pid ? 'voted for a favourite moment' : `recorded ${playerName(s, a.voter)}'s vote`
    }
    case 'revealVotes': {
      if (s.votesRevealed === a.revealed) return null
      s.votesRevealed = a.revealed
      return a.revealed ? 'revealed the votes' : 'hid the votes'
    }
  }
}

// ---------- scoring ----------

export interface ScoreRow {
  pid: string
  name: string
  color: string
  threads: number
  votes: number
  bonus: number
  total: number
}

export function scores(s: GameState): ScoreRow[] {
  const voteCount: Record<string, number> = {}
  for (const [voter, target] of Object.entries(s.votes)) {
    if (voter !== target && s.players[target]) voteCount[target] = (voteCount[target] ?? 0) + 1
  }
  const max = Math.max(0, ...Object.values(voteCount))
  return s.order.map((pid) => {
    const p = s.players[pid]
    const threads = s.collected.filter((t) => t.closedBy === pid).length
    const votes = voteCount[pid] ?? 0
    const bonus = max > 0 && votes === max ? 3 : 0
    return { pid, name: p.name, color: p.color, threads, votes, bonus, total: threads + bonus }
  })
}
