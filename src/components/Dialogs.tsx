import { useState, type ReactNode } from 'react'
import { activePlayer, blockingThreads, cardName, pileLabel, rootOf } from '../game/reducer'
import { PLAYER_COLORS } from '../game/state'
import { CardFace } from './CardFace'
import { useGame } from './GameContext'

function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="modal-scrim" onPointerDown={onClose}>
      <div className={`modal${wide ? ' wide' : ''}`} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Dialogs() {
  const { ui, setUi } = useGame()
  const d = ui.dialog
  if (!d) return null
  const close = () => setUi({ dialog: null })
  switch (d.kind) {
    case 'close':
      return <CloseThreads preselect={d.preselect} onClose={close} />
    case 'moveOnWarn':
      return <MoveOnWarn onClose={close} />
    case 'newGame':
      return <NewGame onClose={close} />
    case 'profile':
      return <Profile onClose={close} />
    case 'help':
      return <Help onClose={close} />
    case 'pickCard':
      return <PickCard pile={d.pile} onClose={close} />
    case 'bigCard':
      return <BigCard id={d.id} onClose={close} />
  }
}

function CloseThreads({ preselect, onClose }: { preselect: string[]; onClose: () => void }) {
  const { s, lib, dispatch, me } = useGame()
  const [sel, setSel] = useState<Set<string>>(new Set(preselect))
  const [by, setBy] = useState(activePlayer(s) ?? me)
  const threads = Object.values(s.threads)
  const groups = new Map<string, typeof threads>()
  for (const t of threads) {
    const root = rootOf(s, t.card)
    const key = root
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }
  const fresh = [...sel].filter((id) => s.threads[id]?.openedTurn === s.turn && s.phase === 'play')
  const toggle = (id: string) => {
    const n = new Set(sel)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setSel(n)
  }
  return (
    <Modal title="Close Threads with a bridge" onClose={onClose}>
      <p className="muted">Tick every Thread this bridge answers. The player who made the bridge collects them all.</p>
      <div className="thread-list">
        {[...groups.entries()].map(([root, ts]) => (
          <div key={root} className="thread-group">
            <div className="thread-group-name">{cardName(lib, root)}</div>
            {ts.map((t) => (
              <label key={t.id} className="thread-check">
                <input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(t.id)} />
                <span className="word-pill" style={{ background: lib.thread.mid, color: lib.thread.dark }}>
                  {t.word ?? 'Open question'}
                </span>
                {t.text && <span>{t.text}</span>}
                {t.card !== root && <span className="muted small"> on {cardName(lib, t.card)}</span>}
                {t.edge === 'top' && blockingThreads(s, lib).some((b) => b.id === t.id) && <span className="tag">blocking</span>}
                <span className="muted small"> · turn {t.openedTurn}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <div className="row">
        <span>Bridge by</span>
        <select value={by} onChange={(e) => setBy(e.target.value)}>
          {s.order.map((pid) => (
            <option key={pid} value={pid}>
              {s.players[pid]?.name}
            </option>
          ))}
        </select>
      </div>
      {fresh.length > 0 && (
        <div className="warn">
          {fresh.length === 1 ? 'One of these Threads was' : `${fresh.length} of these Threads were`} opened this turn. The rules say a Thread can't be closed in the same turn
          it was opened. You can still close {fresh.length === 1 ? 'it' : 'them'} if the table agrees.
        </div>
      )}
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          disabled={!sel.size}
          onClick={() => {
            dispatch({ type: 'closeThreads', ids: [...sel], by })
            onClose()
          }}
        >
          Close {sel.size || ''} Thread{sel.size === 1 ? '' : 's'}
        </button>
      </div>
    </Modal>
  )
}

function MoveOnWarn({ onClose }: { onClose: () => void }) {
  const { s, lib, dispatch } = useGame()
  const bl = blockingThreads(s, lib)
  return (
    <Modal title={bl.length ? 'Someone is still blocked' : 'Move on?'} onClose={onClose}>
      {!bl.length && <p>Lay the Current Scene in the story, slide bottom-edge Threads to the top edge and turn up a new Coming up.</p>}
      <p hidden={!bl.length}>
        {bl.length} Thread{bl.length > 1 ? 's are' : ' is'} on the top edge of a character, so the party can't reach the Current Scene yet:
      </p>
      <ul hidden={!bl.length}>
        {bl.map((t) => (
          <li key={t.id}>
            {cardName(lib, t.card)}: {t.word ?? '?'} {t.text}
          </li>
        ))}
      </ul>
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          onClick={() => {
            dispatch({ type: 'moveOn' })
            onClose()
          }}
        >
          {bl.length ? 'Move on anyway' : 'Move on'}
        </button>
      </div>
    </Modal>
  )
}

function NewGame({ onClose }: { onClose: () => void }) {
  const { dispatch, setUi } = useGame()
  return (
    <Modal title="Start a new game?" onClose={onClose}>
      <p>Every card goes back in its deck and all Threads and scores are cleared. Players stay. You can undo this.</p>
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          onClick={() => {
            dispatch({ type: 'newGame' })
            setUi({ dialog: null, stageHidden: null })
          }}
        >
          New game
        </button>
      </div>
    </Modal>
  )
}

function Profile({ onClose }: { onClose: () => void }) {
  const { s, dispatch, me } = useGame()
  const p = s.players[me]
  const [name, setName] = useState(p?.name ?? '')
  const [color, setColor] = useState(p?.color ?? PLAYER_COLORS[0])
  if (!p) return null
  return (
    <Modal title="Your name and colour" onClose={onClose}>
      <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} autoFocus />
      <div className="color-row">
        {PLAYER_COLORS.map((c) => (
          <button key={c} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
        ))}
      </div>
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          disabled={!name.trim()}
          onClick={() => {
            dispatch({ type: 'updatePlayer', id: me, name: name.trim(), color })
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  )
}

function PickCard({ pile, onClose }: { pile: string; onClose: () => void }) {
  const { s, lib, dispatch, me } = useGame()
  const [q, setQ] = useState('')
  const ids = (s.piles[pile] ?? []).slice().reverse()
  const shown = ids.filter((id) => cardName(lib, id).toLowerCase().includes(q.toLowerCase()))
  return (
    <Modal title={`Take a card from the ${pileLabel(lib, pile)}`} onClose={onClose} wide>
      <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <p className="muted small">Listed top to bottom. The card goes to your area; drag it wherever it belongs.</p>
      <div className="pick-grid">
        {shown.map((id) => (
          <button
            key={id}
            className="pick-card"
            onClick={() => {
              dispatch({ type: 'draw', pile, to: { t: 'player', pid: me }, cardId: id })
              onClose()
            }}
          >
            <CardFace lib={lib} cardId={id} deck={s.cards[id].deck} faceUp width={130} />
          </button>
        ))}
      </div>
    </Modal>
  )
}

function BigCard({ id, onClose }: { id: string; onClose: () => void }) {
  const { s, lib } = useGame()
  const c = s.cards[id]
  if (!c) return null
  return (
    <div className="modal-scrim" onPointerDown={onClose}>
      <div className="big-card" onPointerDown={onClose}>
        <CardFace lib={lib} cardId={id} deck={c.deck} faceUp={c.faceUp} reversed={c.reversed} width={Math.min(420, (window.innerHeight - 80) * (240 / 336))} />
      </div>
    </div>
  )
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to use the table" onClose={onClose} wide>
      <div className="help">
        <h3>The table</h3>
        <ul>
          <li><b>The story</b> runs left to right: one column per Scene. Cards brought in during a Scene (an Out of the Blue card, an Object nobody holds) go in the column under it. <b>Current</b> and <b>Coming up</b> are labelled; the Outcome sits at the far end.</li>
          <li><b>Your character</b> sits in your area, with its Want, Fear and any Objects you hold tucked underneath.</li>
          <li><b>Decks</b> you use during play (Objects, Out of the Blue, Sparks, Threads) are on the right. Sparks are optional: draw one any time for a bit of inspiration. <b>More decks…</b> opens the rest.</li>
        </ul>
        <h3>Cards</h3>
        <ul>
          <li><b>Hover</b> over any card to see it enlarged. <b>Click</b> a card for everything you can do with it.</li>
          <li><b>Draw:</b> drag a card off a deck to where you want it, or click a deck for options.</li>
          <li><b>Move:</b> drag. Drop on a player's area to give it to their character, onto a card in the cast to tuck it, or anywhere in the story to place it in that column. Drag a tucked card's strip to take it out.</li>
          <li><b>Put back:</b> drop a card onto a deck to put it on top, or click it → Put back.</li>
          <li><b>Shortcuts</b> while hovering a card: F flip · R reverse · T Thread · B bottom-edge Thread · Space big view. ⌘/Ctrl+Z undoes.</li>
        </ul>
        <h3>Threads</h3>
        <ul>
          <li>A Thread is an unanswered question, tucked under the card it belongs to. Try to answer them all before the end.</li>
          <li>Drag a Thread card from the supply onto a card (drop on the lower half of a character for the bottom edge), or click a card → Add Thread, then pick its question. Details are optional.</li>
          <li>Click a Thread to change it, move it to the other edge, remove it or close it. Glowing Threads were opened this turn; red-outlined ones on a character's top edge are blocking.</li>
        </ul>
        <h3>The guide</h3>
        <p>The bar under the top bar always says what phase you're in, whose go it is and what to do next. Anyone can press its buttons, and you can always do things by hand instead. “Hide tips” keeps just the essentials.</p>
      </div>
    </Modal>
  )
}
