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
    case 'item':
      return <DrawItem onClose={close} />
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
                <span className="word-pill" style={{ background: lib.thread.bg, color: lib.thread.fg }}>
                  {t.word ?? '?'}
                </span>
                <span>{t.text || <i className="muted">(no text)</i>}</span>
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

function DrawItem({ onClose }: { onClose: () => void }) {
  const { s, lib, dispatch, me } = useGame()
  const [to, setTo] = useState<string>(activePlayer(s) ?? me)
  const suits = lib.deckOrder.filter((k) => lib.decks[k].kind === 'item')
  return (
    <Modal title="Draw an Item" onClose={onClose}>
      <div className="row">
        <span>Draw to</span>
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {s.order.map((pid) => (
            <option key={pid} value={pid}>
              {s.players[pid]?.name}'s area
            </option>
          ))}
          <option value="__table">The table</option>
        </select>
      </div>
      <p className="muted">Choose a suit. The Item arrives with a Thread asking its question.</p>
      <div className="suit-grid">
        {suits.map((k) => {
          const d = lib.decks[k]
          const n = s.piles[k]?.length ?? 0
          return (
            <button
              key={k}
              className="suit"
              disabled={!n}
              style={{ background: d.bg, color: d.fg, borderColor: d.fg }}
              onClick={() => {
                dispatch({ type: 'draw', pile: k, to: to === '__table' ? { t: 'table' } : { t: 'player', pid: to } })
                onClose()
              }}
            >
              <b>{d.label.split('·').pop()?.trim()}</b>
              <span>{n} left</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function MoveOnWarn({ onClose }: { onClose: () => void }) {
  const { s, lib, dispatch } = useGame()
  const bl = blockingThreads(s, lib)
  return (
    <Modal title="Someone is still blocked" onClose={onClose}>
      <p>
        {bl.length} Thread{bl.length > 1 ? 's are' : ' is'} on the top edge of a character, so the party can't reach the Current Scene yet:
      </p>
      <ul>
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
          Move on anyway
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
            setUi({ dialog: null, wizardHidden: null, selected: null })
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
        <CardFace lib={lib} cardId={id} deck={c.deck} faceUp={c.faceUp} reversed={c.reversed} width={Math.min(420, (window.innerHeight - 80) * (240 / 412))} />
      </div>
    </div>
  )
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to use the table" onClose={onClose} wide>
      <div className="help">
        <h3>Moving around</h3>
        <p>Scroll (or two-finger swipe) to pan. Hold ⌘/Ctrl and scroll, or pinch, to zoom. Drag the empty background to move around. “Fit” shows the whole table.</p>
        <h3>Cards</h3>
        <ul>
          <li><b>Draw:</b> drag a card off any deck to where you want it, or click a deck for options (your area, the table, under a card, a specific card, shuffle).</li>
          <li><b>Move:</b> drag. Drop onto another card to <b>tuck</b> it underneath (it then moves with that card). Drag a tucked card's strip out to untuck it.</li>
          <li><b>Put back:</b> drop a card onto a deck to put it on top, or right-click → Put back (top, bottom or shuffled in).</li>
          <li><b>Read:</b> hover over any card to read it in the side panel. Double-click or press Space for a big view.</li>
          <li><b>Right-click</b> a card (or click it and use the side panel) for everything else: flip, reverse, Threads, send to a player…</li>
          <li><b>Shortcuts</b> while hovering a card: F flip · R reverse · T Thread (top) · B Thread (bottom) · Space big view. ⌘/Ctrl+Z undoes.</li>
        </ul>
        <h3>Threads</h3>
        <ul>
          <li>Drag a Thread from the supply onto a card (drop on the lower half of a character for the bottom edge), or right-click a card → Add Thread.</li>
          <li>Pick a question word; typing the question is optional.</li>
          <li>Click a Thread tab to edit, move edge, remove or close it. Use <b>Close Threads</b> in the top bar to close several at once with one bridge.</li>
          <li>Threads with a glowing outline were opened this turn. Red-outlined ones on a character's top edge are blocking.</li>
        </ul>
        <h3>Turns and helpers</h3>
        <p>
          <b>Move on</b> does turn step 1 in one go. <b>Stuck?</b> draws Out of the Blue for everyone to see. <b>End turn</b> passes play on. Click a player's name for turn-order options. Anything can be undone; the log shows who did what.
        </p>
      </div>
    </Modal>
  )
}
