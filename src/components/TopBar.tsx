import { useEffect, useState } from 'react'
import historyIcon from '../assets/icon-history.svg'
import { activePlayer } from '../game/reducer'
import { nameColor } from '../game/state'
import { stageKey } from './Guide'
import { tell } from './Tell'
import { useGame } from './GameContext'

export function TopBar() {
  const g = useGame()
  const { s, dispatch, setUi, ui, online } = g
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  const active = s.phase === 'play' ? activePlayer(s) : null
  const last = s.log[s.log.length - 1]

  useEffect(() => {
    if (!more) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [more])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      prompt('Copy this link:', location.href)
    }
  }
  const item = (label: string, run: () => void, cls = '') => (
    <button
      className={cls}
      onClick={() => {
        run()
        setMore(false)
      }}
    >
      {label}
    </button>
  )

  return (
    <header className="topbar">
      <span className="brand-name">Threads</span>
      <div className="pills">
        {s.order.map((pid) => {
          const p = s.players[pid]
          if (!p) return null
          const closed = s.collected.filter((t) => t.closedBy === pid).length
          const here = online.includes(pid)
          return (
            <button
              key={pid}
              className={`pill${pid === active ? ' is-active' : ''}${here ? '' : ' is-away'}`}
              style={{ ['--pc' as string]: p.color }}
              onClick={(e) => setUi({ menu: { kind: 'player', pid, x: e.clientX, y: e.clientY + 10 } })}
              title={`${here ? 'Online' : 'Offline'} · ${closed} Thread${closed === 1 ? '' : 's'} closed`}
            >
              {p.name}
            </button>
          )
        })}
      </div>
      <button className="last-action" onClick={() => setUi({ historyOpen: !ui.historyOpen })} aria-expanded={ui.historyOpen} title="History and undo">
        <span>{copied ? 'Room link copied' : last && `${(last.pid && s.players[last.pid]?.name) || ''} ${last.text}`}</span>
        <img src={historyIcon} alt="History" />
      </button>
      <div className="more">
        <button className="icon-btn" onClick={() => setMore(!more)} aria-label="Menu" aria-expanded={more}>
          ☰
        </button>
        {more && (
          <>
            <div className="menu-scrim" onPointerDown={() => setMore(false)} />
            <div className="more-menu">
              {item('Copy room link', () => void copyLink())}
              {item('Close several Threads…', () => setUi({ dialog: { kind: 'close', preselect: [] } }))}
              {item(s.phase === 'ended' ? 'Back to the table' : 'End game & score', () => dispatch(s.phase === 'ended' ? { type: 'resumeGame' } : { type: 'endGame' }))}
              {s.phase === 'setup' && item('Shuffle turn order', () => dispatch({ type: 'randomiseOrder' }))}
              {s.phase === 'setup' && item('Look at the table', () => setUi({ stageHidden: stageKey(s.step, s.stageIdx) }))}
              {item('Change my name or colour', () => setUi({ dialog: { kind: 'profile' } }))}
              {item('Switch player', () => g.switchPlayer())}
              {item('How to use the table', () => setUi({ dialog: { kind: 'help' } }))}
              {item('New game…', () => setUi({ dialog: { kind: 'newGame' } }), 'danger')}
            </div>
          </>
        )}
      </div>
    </header>
  )
}

export function History() {
  const { s, ui, setUi, undo, undoLabel } = useGame()
  if (!ui.historyOpen) return null
  const entries = s.log.slice().reverse()
  return (
    <aside className="history">
      <div className="history-head">
        <span>History</span>
        <button onClick={(e) => (undoLabel ? undo() : tell(e.currentTarget, 'There’s nothing to undo yet.'))} title={undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo'}>
          Undo
        </button>
        <button className="icon-btn" onClick={() => setUi({ historyOpen: false })} aria-label="Close history">
          ✕
        </button>
      </div>
      <div className="log-list">
        {entries.map((e, i) => {
          const p = e.pid ? s.players[e.pid] : null
          return (
            <div key={s.log.length - i} className={`log-entry${e.kind === 'undo' ? ' undo' : ''}`}>
              <span className="log-time">{new Date(e.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              {p && <b style={{ color: nameColor(p.color) }}>{p.name} </b>}
              {e.text}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
