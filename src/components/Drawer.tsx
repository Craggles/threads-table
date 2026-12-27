import type { PointerEvent as RPointerEvent } from 'react'
import caretUp from '../assets/icon-caret-up.svg'
import { pileLabel } from '../game/reducer'
import { CardFace, ThreadCard, cardProps } from './CardFace'
import { useGame } from './GameContext'

interface Props {
  hot: boolean
  /** A table card is being dragged, so the bar offers to discard it. */
  dragging: boolean
  scale: number
  onPile: (e: RPointerEvent, pile: string) => void
  onThread: (e: RPointerEvent) => void
}

/** Every deck, in a drawer stuck to the bottom of the screen. Click a deck to draw, or drag a card straight off it. */
export function Drawer({ hot, dragging, scale, onPile, onThread }: Props) {
  const { s, lib, ui, setUi } = useGame()
  const open = ui.drawerOpen
  const story = [...lib.deckOrder.filter((k) => lib.decks[k].kind === 'item'), 'out_of_the_blue', 'sparks'].filter((k) => lib.decks[k])
  const rest = [...lib.deckOrder.filter((k) => !story.includes(k))]
  const pile = (key: string) => {
    const ids = s.piles[key] ?? []
    const top = ids.at(-1)
    return (
      <div key={key} className="deck">
        <div
          className={`deck-stack${top ? '' : ' is-empty'}`}
          data-pile={key}
          style={{ ['--edge' as string]: top ? lib.decks[s.cards[top].deck]?.dark : undefined }}
          onPointerDown={(e) => top && onPile(e, key)}
          onContextMenu={(e) => {
            e.preventDefault()
            setUi({ menu: { kind: 'pile', pile: key, x: e.clientX, y: e.clientY } })
          }}
          title={top ? 'Click to draw. Drag to place it straight on the table. Right-click for more.' : 'Empty'}
        >
          {top && <CardFace lib={lib} {...cardProps(s.cards[top])} faceUp={false} width={88} />}
        </div>
        <span className="deck-name">{pileLabel(lib, key).replace(/^.* · /, '')}</span>
        <span className="deck-count">{ids.length}</span>
      </div>
    )
  }
  return (
    <div className={`drawer${open ? ' is-open' : ''}${hot ? ' is-hot' : ''}`} style={{ ['--k' as string]: Math.max(0.62, Math.min(1, scale)) }}>
      <button className="drawer-toggle" onClick={() => setUi({ drawerOpen: !open })} aria-expanded={open} aria-label={open ? 'Close the deck drawer' : 'Open the deck drawer'}>
        <img src={caretUp} alt="" />
      </button>
      <button className="drawer-bar" onClick={() => setUi({ drawerOpen: !open })} tabIndex={-1}>
        {dragging ? 'Discard' : 'Deck drawer'}
      </button>
      <div className="drawer-decks">
        <div className="deck-group">
          {story.map(pile)}
          <div className="deck">
            <div className="deck-stack" style={{ ['--edge' as string]: lib.thread.mid }} onPointerDown={onThread} title="Drag a Thread onto a card, or click and then pick a card">
              <ThreadCard thread={lib.thread} width={88} />
            </div>
            <span className="deck-name">{lib.thread.label}</span>
            <span className="deck-count">∞</span>
          </div>
        </div>
        <div className="deck-group">{rest.map(pile)}</div>
      </div>
    </div>
  )
}
