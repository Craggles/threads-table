// The whole game is state + actions. Every change, including the helpers and the guide, goes through
// apply(), so it is logged and undoable. apply() never blocks a move: rules are only warned about in the UI.
import type { CardLibrary } from './cards'
import { PLAYER_ZONE, STORY_COLS, isSlot } from './layout'
import type { CardState, ClosedThread, Edge, GameState, Loc, Player, Step } from './state'
import { LOG_CAP } from './state'

export type Dest =
  | { t: 'zone'; zone: string; x: number; y: number }
  | { t: 'tuck'; parent: string }
  | { t: 'pile'; pile: string; where: 'top' | 'bottom' | 'shuffle' }
  | { t: 'player'; pid: string }
  /** Under the Current Scene, at the end of its column. */
  | { t: 'table' }

export type Action =
  | { type: 'join'; player: Omit<Player, 'seat'> }
  | { type: 'updatePlayer'; id: string; name?: string; color?: string }
  | { type: 'removePlayer'; id: string }
  | { type: 'setOrder'; order: string[] }
  | { type: 'randomiseOrder' }
  | { type: 'setActive'; id: string }
  | { type: 'endTurn' }
  | { type: 'newGame' }
  // guided setup
  | { type: 'beginSetup' }
  | { type: 'nextIntro' }
  | { type: 'villainCard' }
  | { type: 'villainWant' }
  | { type: 'drawThing' }
  | { type: 'setupScenes'; middles: number }
  | { type: 'setStep'; step: Step }
  | { type: 'startPlay' }
  // cards
  | { type: 'draw'; pile: string; to: Dest; faceDown?: boolean; fall?: boolean; cardId?: string }
  | { type: 'move'; card: string; to: Dest }
  | { type: 'flip'; card: string }
  | { type: 'rotate'; card: string }
  | { type: 'shuffle'; pile: string }
  // threads
  | { type: 'placeThread'; card: string; edge: Edge; word: string | null; text: string }
  | { type: 'editThread'; id: string; word?: string | null; text?: string; edge?: Edge }
  | { type: 'removeThread'; id: string }
  | { type: 'closeThreads'; ids: string[]; by: string }
  // turn helpers
  | { type: 'moveOn' }
  | { type: 'stuckUse' }
  | { type: 'stuckBury' }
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

export function rootOf(s: GameState, id: string): string {
  let cur = id
  for (let i = 0; i < 20; i++) {
    const loc = s.cards[cur]?.loc
    if (!loc || loc.t !== 'tuck') return cur
    cur = loc.parent
  }
  return cur
}

export function childrenOf(s: GameState, id: string): string[] {
  return Object.values(s.cards)
    .filter((c) => c.loc.t === 'tuck' && c.loc.parent === id)
    .sort((a, b) => a.z - b.z)
    .map((c) => c.id)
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
export function comingScene(s: GameState) {
  return sceneAt(s, s.currentCol + 1)
}

/** A character is a character (Arcana) card sitting, not tucked, in a player's zone. */
export function isCharacter(s: GameState, lib: CardLibrary, id: string) {
  const c = s.cards[id]
  return !!c && c.loc.t === 'zone' && c.loc.zone.startsWith('player:') && lib.decks[c.deck]?.kind === 'arcana'
}

export function characterOf(s: GameState, lib: CardLibrary, pid: string): string | null {
  return cardsInZone(s, `player:${pid}`).find((c) => isCharacter(s, lib, c.id))?.id ?? null
}

export function blockingThreads(s: GameState, lib: CardLibrary) {
  return Object.values(s.threads).filter((t) => t.edge === 'top' && isCharacter(s, lib, t.card))
}

function guessWord(asks: string | undefined, words: string[]): string | null {
  if (!asks) return null
  const a = asks.toLowerCase()
  const pick = (w: string) => words.find((x) => x.toLowerCase().startsWith(w)) ?? null
  if (/^(who|whose|whom)\b/.test(a)) return pick('who')
  if (/^why\b/.test(a)) return pick('why')
  if (/^how\b/.test(a)) return pick('how')
  if (/^where\b/.test(a)) return pick('where')
  if (/^what (next|happens|now)\b/.test(a)) return pick('what')
  return null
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
  s.piles = { scenePile: [], discard: [] }
  for (const key of lib.deckOrder) {
    const ids = shuffleInPlace([...lib.cardsByDeck[key]], rand)
    s.piles[key] = ids
    for (const id of ids) s.cards[id] = { id, deck: key, faceUp: false, reversed: false, loc: { t: 'pile', pile: key }, z: 0 }
  }
  s.threads = {}
  s.collected = []
  s.z = 0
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

/** Place a card (already removed from any pile) at a destination. Returns false if it can't go there. */
function placeAt(s: GameState, lib: CardLibrary, id: string, dest: Dest, rand: () => number): boolean {
  const c = s.cards[id]
  let loc: Loc
  switch (dest.t) {
    case 'zone': {
      if (isSlot(dest.zone)) loc = { t: 'zone', zone: dest.zone, x: 0, y: 0 }
      else if (dest.zone === 'story') {
        const col = Math.max(0, Math.min(STORY_COLS - 1, Math.round(dest.x)))
        loc = { t: 'zone', zone: 'story', x: col, y: dest.y === Infinity ? cascadeEnd(s, col) : dest.y }
      } else loc = { t: 'zone', zone: dest.zone, x: dest.x, y: dest.y }
      break
    }
    case 'player': {
      // Held cards tuck under the player's character; with no character yet, the card takes its spot.
      const ch = characterOf(s, lib, dest.pid)
      if (ch && ch !== id && lib.decks[c.deck]?.kind !== 'arcana') return placeAt(s, lib, id, { t: 'tuck', parent: ch }, rand)
      loc = { t: 'zone', zone: `player:${dest.pid}`, x: PLAYER_ZONE.cardX, y: PLAYER_ZONE.cardY }
      break
    }
    case 'table': {
      const col = Math.max(0, Math.min(STORY_COLS - 1, s.currentCol))
      loc = { t: 'zone', zone: 'story', x: col, y: cascadeEnd(s, col) }
      break
    }
    case 'tuck': {
      const parent = rootOf(s, dest.parent)
      if (parent === id || !s.cards[parent] || s.cards[parent].loc.t === 'pile') return false
      // Flatten: anything tucked under this card moves under the new parent too.
      for (const ch of childrenOf(s, id)) s.cards[ch].loc = { t: 'tuck', parent }
      loc = { t: 'tuck', parent }
      break
    }
    case 'pile': {
      // Cards tucked under this one stay where it was.
      const from = s.cards[id].loc
      for (const ch of childrenOf(s, id)) {
        if (from.t === 'zone' && from.zone === 'story') s.cards[ch].loc = { t: 'zone', zone: 'story', x: from.x, y: cascadeEnd(s, from.x) }
        else if (from.t === 'zone' && !isSlot(from.zone)) s.cards[ch].loc = { ...from }
        else placeAt(s, lib, ch, { t: 'table' }, rand)
        s.cards[ch].z = ++s.z
      }
      for (const t of Object.values(s.threads)) if (t.card === id) delete s.threads[t.id]
      const pile = (s.piles[dest.pile] ??= [])
      if (dest.where === 'top') pile.push(id)
      else if (dest.where === 'bottom') pile.unshift(id)
      else {
        pile.push(id)
        shuffleInPlace(pile, rand)
      }
      c.loc = { t: 'pile', pile: dest.pile }
      c.faceUp = false
      c.reversed = false
      return true
    }
  }
  c.loc = loc
  c.z = ++s.z
  return true
}

function addThread(s: GameState, card: string, edge: Edge, word: string | null, text: string, by: string | null) {
  const id = `t${++s.seq}`
  s.threads[id] = { id, card, edge, word, text, openedBy: by, openedTurn: s.turn }
  return id
}

/** Draw the top card (or a specific one) from a pile. Items and Things arrive with a Thread. */
function drawCard(s: GameState, ctx: RunCtx, pile: string, to: Dest, opts: { faceDown?: boolean; fall?: boolean; cardId?: string } = {}): string | null {
  const p = s.piles[pile]
  if (!p || !p.length) return null
  const id = opts.cardId && p.includes(opts.cardId) ? opts.cardId : p[p.length - 1]
  removeFromCurrent(s, id)
  const c = s.cards[id]
  c.faceUp = !opts.faceDown
  c.reversed = !!opts.fall && ctx.lib.decks[c.deck]?.reversible ? ctx.rand() < 0.5 : false
  if (!placeAt(s, ctx.lib, id, to, ctx.rand)) placeAt(s, ctx.lib, id, { t: 'table' }, ctx.rand)
  const kind = ctx.lib.decks[c.deck]?.kind
  if (kind === 'item') {
    const def = ctx.lib.cards[id]
    addThread(s, id, 'top', guessWord(def?.asks, ctx.lib.thread.questionWords), def?.asks ?? '', ctx.pid)
  } else if (kind === 'thing') {
    addThread(s, id, 'top', null, '', ctx.pid)
  }
  // Out of the Blue is shown big to everyone, with Use it / Bury it.
  if (c.deck === 'out_of_the_blue' && c.faceUp) s.spotlight = { card: id, by: ctx.pid }
  return id
}

export function pileLabel(lib: CardLibrary, pile: string) {
  if (pile === 'scenePile') return 'Scene pile'
  if (pile === 'discard') return 'discard pile'
  return lib.decks[pile]?.label ?? pile
}

function destLabel(s: GameState, lib: CardLibrary, to: Dest): string {
  switch (to.t) {
    case 'player':
      return `${playerName(s, to.pid)}'s character`
    case 'table':
      return 'the story'
    case 'tuck':
      return `under ${cardName(lib, rootOf(s, to.parent))}`
    case 'pile':
      return `the ${to.where === 'shuffle' ? '' : to.where + ' of the '}${pileLabel(lib, to.pile)}${to.where === 'shuffle' ? ' (shuffled in)' : ''}`
    case 'zone': {
      if (to.zone.startsWith('player:')) return `${playerName(s, to.zone.slice(7))}'s area`
      if (to.zone === 'story') {
        const sc = sceneAt(s, Math.round(to.x))
        if (to.y === 0) return `the story (Scene ${Math.round(to.x) + 1})`
        return sc ? `the story, under ${cardName(lib, sc.id)}` : 'the story'
      }
      const names: Record<string, string> = { outcome: 'the Outcome', villain: 'the Villain', thing: 'the Thing' }
      return names[to.zone] ?? to.zone
    }
  }
}

function threadDesc(lib: CardLibrary, t: { word: string | null; text: string; card: string }) {
  const q = [t.word, t.text].filter(Boolean).join(' ')
  return `${cardName(lib, t.card)}${q ? `: “${q}”` : ''}`
}

function advanceTurn(s: GameState) {
  if (!s.order.length) return
  s.turnIndex = (s.turnIndex + 1) % s.order.length
  s.turn += 1
  if (s.phase === 'play') s.step = 'moveOn'
}

// ---------- the reducer ----------

export function apply(prev: GameState, action: Action, ctx: Ctx): Result | null {
  const s: GameState = structuredClone(prev)
  // Rooms made before the guide existed.
  s.step ??= s.phase === 'setup' ? 'players' : 'moveOn'
  s.stageIdx ??= 0
  s.currentCol ??= 0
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
      for (const c of cardsInZone(s, `player:${a.id}`)) placeAt(s, lib, c.id, { t: 'table' }, rand)
      delete s.players[a.id]
      s.order = s.order.filter((x) => x !== a.id)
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
      if (s.phase === 'play') s.step = 'moveOn'
      return `made it ${playerName(s, a.id)}'s turn`
    }
    case 'endTurn': {
      if (!s.order.length) return null
      advanceTurn(s)
      return `ended the turn. Turn ${s.turn}: ${playerName(s, activePlayer(s))}`
    }
    case 'newGame': {
      resetTable(s, lib, rand)
      shuffleInPlace(s.order, rand)
      return `started a new game (game ${s.gameNo})`
    }

    // ----- guided setup -----
    case 'beginSetup': {
      // Each player: a character card (upright) with their Want and Fear tucked under it.
      const dealt: string[] = []
      for (const pid of s.order) {
        if (characterOf(s, lib, pid)) continue
        const arc = drawCard(s, ctx, 'arcana', { t: 'player', pid })
        if (!arc) break
        drawCard(s, ctx, 'wants', { t: 'tuck', parent: arc })
        drawCard(s, ctx, 'fears', { t: 'tuck', parent: arc })
        dealt.push(`${playerName(s, pid)}: ${cardName(lib, arc)}`)
      }
      s.step = 'characters'
      s.stageIdx = 0
      return dealt.length ? `dealt the characters (${dealt.join('; ')})` : 'began setup'
    }
    case 'nextIntro': {
      if (s.stageIdx + 1 < s.order.length) {
        s.stageIdx += 1
        return `moved on to ${playerName(s, s.order[s.stageIdx])}'s introduction`
      }
      s.step = 'villain'
      return 'moved on to the Villain'
    }
    case 'villainCard': {
      const id = drawCard(s, ctx, 'arcana', { t: 'zone', zone: 'villain', x: 0, y: 0 }, { fall: true })
      if (!id) return null
      return `drew the Villain's character: ${cardName(lib, id)}${s.cards[id].reversed ? ' (reversed)' : ''}`
    }
    case 'villainWant': {
      const v = topInZone(s, 'villain')
      const id = v ? drawCard(s, ctx, 'wants', { t: 'tuck', parent: v.id }) : drawCard(s, ctx, 'wants', { t: 'zone', zone: 'villain', x: 0, y: 0 })
      if (!id) return null
      return `drew the Villain's Want: ${cardName(lib, id)}`
    }
    case 'drawThing': {
      const id = drawCard(s, ctx, 'things', { t: 'zone', zone: 'thing', x: 0, y: 0 })
      if (!id) return null
      return `drew the Thing: ${cardName(lib, id)}`
    }
    case 'setupScenes': {
      const fin = drawCard(s, ctx, 'scenes_finale', { t: 'zone', zone: 'outcome', x: 0, y: 0 })
      const pile = (s.piles.scenePile ??= [])
      const n = Math.max(1, Math.min(STORY_COLS - 2, a.middles))
      for (let i = 0; i < n; i++) {
        const id = s.piles.scenes_middle?.pop()
        if (!id) break
        s.cards[id].loc = { t: 'pile', pile: 'scenePile' }
        pile.push(id)
      }
      const op = s.piles.scenes_opening?.pop()
      if (op) {
        s.cards[op].loc = { t: 'pile', pile: 'scenePile' }
        pile.push(op)
      }
      s.currentCol = 0
      const cur = drawCard(s, ctx, 'scenePile', { t: 'zone', zone: 'story', x: 0, y: 0 })
      const com = drawCard(s, ctx, 'scenePile', { t: 'zone', zone: 'story', x: 1, y: 0 })
      return `set up the Scenes with ${n} Middles. Outcome: ${fin ? cardName(lib, fin) : '—'}. Current: ${cur ? cardName(lib, cur) : '—'}. Coming up: ${com ? cardName(lib, com) : '—'}`
    }
    case 'setStep': {
      if (s.step === a.step) return null
      s.step = a.step
      const names: Record<Step, string> = {
        players: 'the start',
        characters: 'the characters',
        villain: 'the Villain',
        villainThreads: 'opening Threads',
        scenes: 'the Scenes',
        firstThreads: 'first Threads',
        moveOn: 'moving on',
        problems: 'the new Scene',
        bridge: `${playerName(s, activePlayer(s))}'s bridge`,
        opened: 'what the bridge opened',
      }
      return `moved on to ${names[a.step]}`
    }
    case 'startPlay': {
      s.phase = 'play'
      s.step = 'moveOn'
      s.turn = Math.max(1, s.turn)
      return `started play. Turn ${s.turn}: ${playerName(s, activePlayer(s))}`
    }

    // ----- cards -----
    case 'draw': {
      const id = drawCard(s, ctx, a.pile, a.to, { faceDown: a.faceDown, fall: a.fall, cardId: a.cardId })
      if (!id) return null
      const c = s.cards[id]
      const what = c.faceUp ? cardName(lib, id) : 'a card face down'
      const t = Object.values(s.threads).find((t) => t.card === id)
      return `drew ${what}${c.reversed ? ' (reversed)' : ''} from the ${pileLabel(lib, a.pile)} to ${destLabel(s, lib, a.to)}${t ? ' (with a Thread)' : ''}`
    }
    case 'move': {
      const c = s.cards[a.card]
      if (!c) return null
      if (a.to.t === 'tuck' && rootOf(s, a.to.parent) === a.card) return null
      const name = c.faceUp ? cardName(lib, a.card) : 'a face-down card'
      const lostThreads = a.to.t === 'pile' ? Object.values(s.threads).filter((t) => t.card === a.card).length : 0
      const label = destLabel(s, lib, a.to)
      removeFromCurrent(s, a.card)
      if (!placeAt(s, lib, a.card, a.to, rand)) return null
      if (a.to.t === 'tuck') return `tucked ${name} ${label}`
      if (a.to.t === 'pile') return `put ${name} on ${label}${lostThreads ? ` and removed ${lostThreads} Thread${lostThreads > 1 ? 's' : ''} on it` : ''}`
      return `moved ${name} to ${label}`
    }
    case 'flip': {
      const c = s.cards[a.card]
      if (!c) return null
      c.faceUp = !c.faceUp
      return `flipped ${cardName(lib, a.card)} face ${c.faceUp ? 'up' : 'down'}`
    }
    case 'rotate': {
      const c = s.cards[a.card]
      if (!c) return null
      c.reversed = !c.reversed
      return `turned ${cardName(lib, a.card)} ${c.reversed ? 'reversed' : 'upright'}`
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
      const id = addThread(s, a.card, a.edge, a.word, a.text.trim(), ctx.pid)
      const t = s.threads[id]
      const edge = isCharacter(s, lib, a.card) ? ` (${a.edge})` : ''
      return `placed a Thread on ${cardName(lib, a.card)}${edge}${t.word || t.text ? `: “${[t.word, t.text].filter(Boolean).join(' ')}”` : ''}`
    }
    case 'editThread': {
      const t = s.threads[a.id]
      if (!t) return null
      let changed = false
      if (a.word !== undefined && a.word !== t.word) ((t.word = a.word), (changed = true))
      if (a.text !== undefined && a.text.trim() !== t.text) ((t.text = a.text.trim()), (changed = true))
      if (a.edge && a.edge !== t.edge) ((t.edge = a.edge), (changed = true))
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
      if (s.phase === 'play' && (s.step === 'bridge' || s.step === 'moveOn' || s.step === 'problems')) s.step = 'opened'
      const who = a.by === ctx.pid ? '' : ` for ${playerName(s, a.by)}'s bridge`
      return `closed ${closed.length} Thread${closed.length > 1 ? 's' : ''}${who || ' with a bridge'} (${closed.map((t) => threadDesc(lib, t)).join('; ')})`
    }

    // ----- turn helpers -----
    case 'moveOn': {
      const cur = currentScene(s)
      const com = comingScene(s)
      if (!cur && !com) return null
      if (cur && cur.deck === 'scenes_finale') {
        s.phase = 'ended'
        return `completed ${cardName(lib, cur.id)}. The story is complete!`
      }
      const parts: string[] = []
      if (cur) parts.push(`the party reached ${cardName(lib, cur.id)}`)
      let slid = 0
      for (const t of Object.values(s.threads)) {
        if (t.edge === 'bottom' && isCharacter(s, lib, t.card)) {
          t.edge = 'top'
          slid++
        }
      }
      if (slid) parts.push(`${slid} Thread${slid > 1 ? 's' : ''} slid to the top edge`)
      s.currentCol = Math.min(STORY_COLS - 1, s.currentCol + 1)
      if (com) parts.push(`Current: ${cardName(lib, com.id)}`)
      let next = comingScene(s)?.id ?? null
      if (!next && s.currentCol + 1 < STORY_COLS) {
        next = drawCard(s, ctx, 'scenePile', { t: 'zone', zone: 'story', x: s.currentCol + 1, y: 0 })
        if (!next) {
          // Scene pile used up: the Finale moves in from the Outcome.
          const fin = topInZone(s, 'outcome')
          if (fin) {
            placeAt(s, lib, fin.id, { t: 'zone', zone: 'story', x: s.currentCol + 1, y: 0 }, rand)
            s.cards[fin.id].faceUp = true
            next = fin.id
          }
        }
      }
      if (next) parts.push(`Coming up: ${cardName(lib, next)}`)
      if (s.phase === 'play') s.step = 'problems'
      return `moved on: ${parts.join('. ')}`
    }
    case 'stuckUse': {
      if (!s.spotlight) return null
      const id = s.spotlight.card
      s.spotlight = null
      return `used ${cardName(lib, id)}`
    }
    case 'stuckBury': {
      if (!s.spotlight) return null
      const id = s.spotlight.card
      s.spotlight = null
      const c = s.cards[id]
      if (c) {
        removeFromCurrent(s, id)
        placeAt(s, lib, id, { t: 'pile', pile: c.deck, where: 'bottom' }, rand)
      }
      advanceTurn(s)
      return `buried ${cardName(lib, id)} and ended the turn. Turn ${s.turn}: ${playerName(s, activePlayer(s))}`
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
      return a.voter === ctx.pid ? 'voted for a favourite bridge' : `recorded ${playerName(s, a.voter)}'s vote`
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
