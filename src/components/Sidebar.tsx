import { useEffect, useRef, useState } from 'react'
import { isCharacter, pileLabel } from '../game/reducer'
import { CardFace } from './CardFace'
import { cardActions, type MenuItem } from './cardActions'
import { useGame } from './GameContext'

export function Sidebar() {
  return (
    <aside className="sidebar">
      <Inspector />
      <Log />
    </aside>
  )
}

function Inspector() {
  const g = useGame()
  const { s, lib, ui } = g
  const id = (ui.hover && s.cards[ui.hover] ? ui.hover : null) ?? (ui.selected && s.cards[ui.selected] ? ui.selected : null)
  if (!id) {
    return (
      <div className="inspector empty">
        <p>Hover over a card to read it here.</p>
        <p className="muted">Click a card to keep it here and see what you can do with it. Right-click a card for the same options.</p>
      </div>
    )
  }
  const c = s.cards[id]
  const where = c.loc.t === 'pile' ? pileLabel(lib, c.loc.pile) : null
  const threads = Object.values(s.threads).filter((t) => t.card === id)
  const showActions = ui.selected === id && !where
  return (
    <div className="inspector">
      <div className="inspector-card">
        <CardFace lib={lib} cardId={id} deck={c.deck} faceUp={c.faceUp} reversed={c.reversed} width={showActions ? 190 : 250} />
      </div>
      <div className="inspector-meta">
        {lib.decks[c.deck]?.label}
        {c.reversed ? ' · reversed' : ''}
        {isCharacter(s, lib, id) ? ' · character' : ''}
        {threads.length > 0 && ` · ${threads.length} open Thread${threads.length > 1 ? 's' : ''}`}
      </div>
      {showActions ? <ActionList items={cardActions(g, id, { x: window.innerWidth - 600, y: 200 })} /> : ui.selected !== id && <div className="muted small">Click the card to see actions.</div>}
    </div>
  )
}

function ActionList({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="action-list">
      {items.map((it) =>
        it.children ? (
          <div key={it.label} className="action-group">
            <button className="action" onClick={() => setOpen(open === it.label ? null : it.label)}>
              {it.label} <span className="caret">{open === it.label ? '▾' : '▸'}</span>
            </button>
            {open === it.label && (
              <div className="action-sub">
                {it.children.map((ch) => (
                  <button key={ch.label} className="action" onClick={ch.run}>
                    {ch.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button key={it.label} className="action" onClick={it.run}>
            {it.label}
            {it.hint && <kbd>{it.hint}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}

function Log() {
  const { s } = useGame()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [s.log.length])
  const entries = s.log.slice().reverse()
  return (
    <div className="log">
      <div className="log-title">Log</div>
      <div className="log-list" ref={ref}>
        {entries.map((e, i) => {
          const p = e.pid ? s.players[e.pid] : null
          return (
            <div key={s.log.length - i} className={`log-entry${e.kind === 'undo' ? ' undo' : ''}`}>
              <span className="log-time">{new Date(e.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              {p && (
                <b style={{ color: p.color }}>
                  {p.name}{' '}
                </b>
              )}
              {e.text}
            </div>
          )
        })}
      </div>
    </div>
  )
}
