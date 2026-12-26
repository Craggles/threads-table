import { useState } from 'react'
import { activePlayer, blockingThreads } from '../game/reducer'
import { nameColor } from '../game/state'
import { useGame } from './GameContext'

export function TopBar() {
  const g = useGame()
  const { s, lib, dispatch, setUi, online, me, explain, setExplain } = g
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  const active = activePlayer(s)
  const open = Object.keys(s.threads).length
  const blocking = blockingThreads(s, lib).length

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
      <div className="brand">
        <span className="brand-name">Threads</span>
        <button className="link-btn" onClick={copyLink} title="Copy the room link to share">
          {copied ? 'Link copied' : 'Copy room link'}
        </button>
      </div>

      <div className="turns">
        {s.order.map((pid) => {
          const p = s.players[pid]
          if (!p) return null
          return (
            <button
              key={pid}
              className={`chip${pid === active && s.phase === 'play' ? ' active' : ''}`}
              style={{ ['--pc' as string]: p.color }}
              onClick={(e) => setUi({ menu: { kind: 'player', pid, x: e.clientX, y: e.clientY + 10 } })}
              title={`${online.includes(pid) ? 'Online' : 'Offline'} · click for turn-order options`}
            >
              <span className={`online-dot${online.includes(pid) ? ' on' : ''}`} />
              {p.name}
              {pid === me && <span className="you">you</span>}
            </button>
          )
        })}
      </div>

      <div className="counts">
        <span title="Open Threads anywhere on the table">
          Open Threads <b>{open}</b>
        </span>
        <span className={blocking ? 'blocking' : ''} title="Threads on the top edge of a character: these block the Current Scene">
          Blocking <b>{blocking}</b>
        </span>
      </div>

      <div className="actions">
        <button onClick={() => setUi({ dialog: { kind: 'close', preselect: [] } })} disabled={!open}>
          Close Threads
        </button>
        <button onClick={() => dispatch({ type: 'endTurn' })} disabled={!s.order.length || s.phase !== 'play'}>
          End turn
        </button>
        <div className="more">
          <button className="icon-btn" onClick={() => setMore(!more)} title="More">
            ☰
          </button>
          {more && (
            <>
              <div className="menu-scrim" onPointerDown={() => setMore(false)} />
              <div className="more-menu">
                {item('More decks…', () => setUi({ drawerOpen: true }))}
                {item('Place a Thread…', () => setUi({ pick: { kind: 'thread' } }))}
                {s.phase === 'play' && item('Move on (lay Current in the story)', () => setUi({ dialog: { kind: 'moveOnWarn' } }))}
                {item(s.phase === 'ended' ? 'Back to the table' : 'End game & score', () => dispatch(s.phase === 'ended' ? { type: 'resumeGame' } : { type: 'endGame' }))}
                {item(explain ? 'Hide tips' : 'Show tips', () => setExplain(!explain))}
                {item('Change my name or colour', () => setUi({ dialog: { kind: 'profile' } }))}
                {item('Switch player', () => g.switchPlayer())}
                {item('How to use the table', () => setUi({ dialog: { kind: 'help' } }))}
                {item('New game…', () => setUi({ dialog: { kind: 'newGame' } }), 'danger')}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export function BottomBar() {
  const { s, undo, undoLabel, ui, setUi } = useGame()
  const last = s.log[s.log.length - 1]
  const p = last?.pid ? s.players[last.pid] : null
  return (
    <footer className="bottombar">
      <div className="last-action">
        {last && (
          <>
            {p && <b style={{ color: nameColor(p.color) }}>{p.name} </b>}
            {last.text}
          </>
        )}
      </div>
      <button onClick={undo} disabled={!undoLabel} title={undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo'}>
        ↶ Undo
      </button>
      <button onClick={() => setUi({ historyOpen: !ui.historyOpen })}>{ui.historyOpen ? 'Hide history' : 'History'}</button>
    </footer>
  )
}

export function History() {
  const { s, ui, setUi } = useGame()
  if (!ui.historyOpen) return null
  const entries = s.log.slice().reverse()
  return (
    <aside className="history">
      <div className="history-head">
        <span>History</span>
        <button className="icon-btn" onClick={() => setUi({ historyOpen: false })}>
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
