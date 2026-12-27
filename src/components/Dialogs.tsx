import { useRef, useState, type ReactNode } from 'react'
import { cardName, characterName, isCharacterZone, pileLabel } from '../game/reducer'
import { PLAYER_COLORS } from '../game/state'
import { CardFace, cardProps } from './CardFace'
import { ColorRow } from './ColorRow'
import { drawProblem } from './cardActions'
import { tell } from './Tell'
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
  const [by, setBy] = useState(me)
  const threads = Object.values(s.threads)
  const groups = new Map<string, typeof threads>()
  for (const t of threads) {
    // Group a character's Threads together; other cards stand alone.
    const loc = s.cards[t.card]?.loc
    const key = loc?.t === 'zone' && isCharacterZone(loc.zone) ? loc.zone : t.card
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }
  const toggle = (id: string) => {
    const n = new Set(sel)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setSel(n)
  }
  return (
    <Modal title="Close Threads" onClose={onClose}>
      <p className="muted">Tick every Thread the story has just answered. Whoever answered them collects them all.</p>
      <div className="thread-list">
        {[...groups.entries()].map(([key, ts]) => (
          <div key={key} className="thread-group">
            <div className="thread-group-name">{isCharacterZone(key) ? characterName(s, lib, key) : cardName(lib, key)}</div>
            {ts.map((t) => (
              <label key={t.id} className="thread-check">
                <input type="checkbox" checked={sel.has(t.id)} onChange={() => toggle(t.id)} />
                <span className="word-pill" style={{ background: lib.thread.mid, color: lib.thread.dark }}>
                  {t.word ?? 'Open question'}
                </span>
                {t.text && <span>{t.text}</span>}
                {t.card !== key && <span className="muted small"> on {cardName(lib, t.card)}</span>}
                <span className="muted small"> · {t.openedTurn ? `Scene ${t.openedTurn}` : 'setup'}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <div className="row">
        <span>Answered by</span>
        <select value={by} onChange={(e) => setBy(e.target.value)}>
          {s.order.map((pid) => (
            <option key={pid} value={pid}>
              {s.players[pid]?.name}
            </option>
          ))}
        </select>
      </div>
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          onClick={(e) => {
            if (!sel.size) return tell(e.currentTarget, threads.length ? 'Tick at least one Thread to close.' : 'There are no open Threads to close.')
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
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(p?.name ?? '')
  const [color, setColor] = useState(p?.color ?? PLAYER_COLORS[0])
  if (!p) return null
  return (
    <Modal title="Your name and colour" onClose={onClose}>
      <input ref={nameRef} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} autoFocus />
      <ColorRow value={color} others={Object.values(s.players).filter((o) => o.id !== me)} onPick={setColor} />
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          onClick={() => {
            if (!name.trim()) return tell(nameRef.current, 'Type a name first.')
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
  const { s, lib, dispatch } = useGame()
  const [q, setQ] = useState('')
  const ids = (s.piles[pile] ?? []).slice().reverse()
  const shown = ids.filter((id) => cardName(lib, id).toLowerCase().includes(q.toLowerCase()))
  return (
    <Modal title={`Take a card from the ${pileLabel(lib, pile)}`} onClose={onClose} wide>
      <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <p className="muted small">Listed top to bottom. The card you choose is shown to everyone, ready to place.</p>
      <div className="pick-grid">
        {shown.map((id) => (
          <button
            key={id}
            className="pick-card"
            onClick={(e) => {
              const problem = drawProblem({ s, lib }, pile)
              if (problem) return tell(e.currentTarget, problem)
              dispatch({ type: 'reveal', pile, cardId: id })
              onClose()
            }}
          >
            <CardFace lib={lib} {...cardProps(s.cards[id])} faceUp width={130} />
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
        <CardFace lib={lib} {...cardProps(c)} width={Math.min(420, (window.innerHeight - 80) * (240 / 336))} />
      </div>
    </div>
  )
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to use the table" onClose={onClose} wide>
      <div className="help">
        <h3>Each Scene</h3>
        <ul>
          <li><b>Set the scene:</b> one player describes it. Anyone can help, and the Sparks deck is there for inspiration.</li>
          <li><b>Add Threads:</b> everyone attaches open questions to any card on the table.</li>
          <li><b>Close Threads:</b> describe what happens in the Scene. When it answers a Thread, click the Thread to close it.</li>
          <li><b>Next Scene:</b> the next player sets it. Whether the party is ready to move on is up to you.</li>
        </ul>
        <h3>The table</h3>
        <ul>
          <li><b>The story</b> runs along the top. The Middles and the Ending stay face down until you reach them.</li>
          <li><b>Players' characters</b> are on the left; <b>the Villain and other NPCs</b> are on the right, under the Stakes. Hover over a character to spread out their cards. Click a name to change it.</li>
          <li><b>New NPCs</b> come from the Archetypes: draw one and choose “Make a new NPC”. Give them a Want or a Fear by drawing one and placing it on them.</li>
        </ul>
        <h3>Cards</h3>
        <ul>
          <li><b>Draw:</b> open the deck drawer and click a deck. Everyone sees the card. Then place it, or discard it to the bottom of its deck. You can also drag a card straight off a deck.</li>
          <li><b>Move:</b> drag a card to a Scene, a character or the Stakes. Drop it on the drawer to discard it.</li>
          <li><b>Click</b> a card for everything else you can do with it. In the Threads phase, a click adds a Thread; right-click for the menu.</li>
          <li><b>Shortcuts</b> while hovering over a card: T add a Thread · F face down · R upright or inverted · Space view large. ⌘/Ctrl+Z undoes.</li>
        </ul>
        <h3>Threads</h3>
        <ul>
          <li>Each question has its own place on a card's edge, so a card can hold one of each.</li>
          <li>Click a Thread to change, remove or close it.</li>
        </ul>
      </div>
    </Modal>
  )
}
