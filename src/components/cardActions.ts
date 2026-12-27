import type { GameCtx } from './GameContext'

export interface MenuItem {
  label: string
  hint?: string
  run?: () => void
  children?: MenuItem[]
  danger?: boolean
}

/** Everything you can do to a card in play. */
export function cardActions(g: GameCtx, id: string, at: { x: number; y: number }): MenuItem[] {
  const { s, lib, dispatch, setUi } = g
  const c = s.cards[id]
  if (!c) return []
  const deck = lib.decks[c.deck]
  const turn = deck?.reversible ? (c.reversed ? 'Switch to upright' : 'Switch to inverted') : c.reversed ? 'Turn upright' : 'Turn upside down'
  return [
    { label: 'Add a Thread', hint: 'T', run: () => setUi({ threadEdit: { mode: 'new', card: id, ...at }, menu: null }) },
    { label: 'Move to…', run: () => setUi({ placing: id, menu: null }) },
    { label: 'View large', hint: 'Space', run: () => setUi({ dialog: { kind: 'bigCard', id }, menu: null }) },
    { label: c.faceUp ? 'Turn face down' : 'Turn face up', hint: 'F', run: () => dispatch({ type: 'flip', card: id }) },
    { label: turn, hint: 'R', run: () => dispatch({ type: 'rotate', card: id }) },
    { label: 'Discard', hint: 'bottom of its deck', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: c.deck } }) },
  ]
}

/** Why a card can't be drawn from this deck right now, if it can't. */
export function drawProblem({ s, lib }: Pick<GameCtx, 's' | 'lib'>, pile: string): string | null {
  if (s.spotlight) return `“${lib.cards[s.spotlight.card]?.name}” is still waiting. Place or discard it first.`
  if (!s.piles[pile]?.length) return 'This deck is empty. Discarded cards come back here.'
  return null
}
