import { isCharacter } from '../game/reducer'
import type { GameCtx } from './GameContext'

export interface MenuItem {
  label: string
  hint?: string
  run?: () => void
  children?: MenuItem[]
  danger?: boolean
}

/** Everything you can do to a card in play. Used by the right-click menu and the inspector. */
export function cardActions(g: GameCtx, id: string, at: { x: number; y: number }): MenuItem[] {
  const { s, lib, dispatch, setUi } = g
  const c = s.cards[id]
  if (!c) return []
  const deck = lib.decks[c.deck]
  const items: MenuItem[] = [
    { label: c.faceUp ? 'Flip face down' : 'Flip face up', hint: 'F', run: () => dispatch({ type: 'flip', card: id }) },
    { label: c.reversed ? 'Turn upright' : 'Rotate 180° (reverse)', hint: 'R', run: () => dispatch({ type: 'rotate', card: id }) },
  ]
  if (isCharacter(s, lib, id)) {
    items.push(
      { label: 'Add Thread, top edge', hint: 'T', run: () => setUi({ threadEdit: { mode: 'new', card: id, edge: 'top', ...at }, menu: null }) },
      { label: 'Add Thread, bottom edge', hint: 'B', run: () => setUi({ threadEdit: { mode: 'new', card: id, edge: 'bottom', ...at }, menu: null }) },
    )
  } else {
    items.push({ label: 'Add Thread', hint: 'T', run: () => setUi({ threadEdit: { mode: 'new', card: id, edge: 'top', ...at }, menu: null }) })
  }
  items.push({ label: 'View large', hint: 'Space', run: () => setUi({ dialog: { kind: 'bigCard', id }, menu: null }) })
  if (c.loc.t === 'tuck') {
    const loc = s.cards[c.loc.parent]?.loc
    items.push({
      label: 'Untuck',
      run: () =>
        dispatch({
          type: 'move',
          card: id,
          to: loc && loc.t === 'zone' && loc.zone !== 'storyline' && !(loc.zone in SLOT_NAMES) ? { t: 'zone', zone: loc.zone, x: loc.x + 30, y: loc.y + 40 } : { t: 'table' },
        }),
    })
  } else {
    items.push({ label: 'Tuck under another card…', run: () => setUi({ pick: { kind: 'tuck', card: id }, menu: null }) })
  }
  items.push({
    label: 'Send to',
    children: [
      ...s.order.map((pid) => ({ label: `${s.players[pid]?.name}'s area`, run: () => dispatch({ type: 'move', card: id, to: { t: 'player', pid } }) })),
      { label: 'The table', run: () => dispatch({ type: 'move', card: id, to: { t: 'table' } }) },
      { label: 'Current', run: () => dispatch({ type: 'move', card: id, to: { t: 'zone', zone: 'current', x: 0, y: 0 } }) },
      { label: 'Coming up', run: () => dispatch({ type: 'move', card: id, to: { t: 'zone', zone: 'coming', x: 0, y: 0 } }) },
      { label: 'End of the story line', run: () => dispatch({ type: 'move', card: id, to: { t: 'zone', zone: 'storyline', x: Infinity, y: 0 } }) },
      { label: 'The Outcome', run: () => dispatch({ type: 'move', card: id, to: { t: 'zone', zone: 'outcome', x: 0, y: 0 } }) },
    ],
  })
  items.push({
    label: `Put back in ${deck?.label ?? 'deck'}`,
    children: [
      { label: 'On top', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: c.deck, where: 'top' } }) },
      { label: 'On the bottom', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: c.deck, where: 'bottom' } }) },
      { label: 'Shuffled in', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: c.deck, where: 'shuffle' } }) },
      ...(deck?.kind === 'scene' ? [{ label: 'On top of the Scene pile', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: 'scenePile', where: 'top' } }) }] : []),
    ],
  })
  items.push({ label: 'Discard', run: () => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: 'discard', where: 'top' } }) })
  return items
}

const SLOT_NAMES = { outcome: 1, current: 1, coming: 1, villain: 1, thing: 1 }
