import { useState } from 'react'
import { activePlayer, blockingThreads } from '../game/reducer'
import { useGame } from './GameContext'

export function TopBar() {
  const g = useGame()
  const { s, lib, dispatch, setUi, undo, undoLabel, online, me } = g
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

  const moveOn = () => (blocking > 0 ? setUi({ dialog: { kind: 'moveOnWarn' } }) : dispatch({ type: 'moveOn' }))

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-name">Threads</span>
        <button className="link-btn" onClick={copyLink} title="Copy the room link to share">
          {copied ? 'Link copied' : 'Copy room link'}
        </button>
      </div>

      <div className="turns">
        <span className="turn-no">{s.phase === 'setup' ? 'Setup' : `Turn ${s.turn}`}</span>
        {s.order.map((pid) => {
          const p = s.players[pid]
          if (!p) return null
          return (
            <button
              key={pid}
              className={`chip${pid === active ? ' active' : ''}${pid === me ? ' me' : ''}`}
              style={{ ['--pc' as string]: p.color }}
              onClick={(e) => setUi({ menu: { kind: 'player', pid, x: e.clientX, y: e.clientY + 10 } })}
              title={online.includes(pid) ? 'Online' : 'Offline'}
            >
              <span className={`online-dot${online.includes(pid) ? ' on' : ''}`} />
              {p.name}
              {pid === me && <span className="you">you</span>}
            </button>
          )
        })}
        <button className="icon-btn" onClick={() => dispatch({ type: 'randomiseOrder' })} title="Shuffle the turn order">
          ⤨
        </button>
      </div>

      <div className="counts">
        <span title="Open Threads anywhere on the table">
          Open <b>{open}</b>
        </span>
        <span className={blocking ? 'blocking' : ''} title="Threads on the top edge of a character: these block the Current Scene">
          Blocking <b>{blocking}</b>
        </span>
      </div>

      <div className="actions">
        <button onClick={moveOn} title="Lay Current in the story line, slide bottom-edge Threads up, turn up a new Coming up">
          Move on
        </button>
        <button onClick={() => setUi({ dialog: { kind: 'close', preselect: [] } })} disabled={!open} title="Close one or more Threads with a bridge">
          Close Threads
        </button>
        <button onClick={() => dispatch({ type: 'stuck' })} disabled={!!s.spotlight} title="Draw an Out of the Blue card">
          Stuck?
        </button>
        <button onClick={() => setUi({ dialog: { kind: 'item' } })}>Draw an Item</button>
        <button className="primary" onClick={() => dispatch({ type: 'endTurn' })} disabled={!s.order.length}>
          End turn
        </button>
        <button onClick={undo} disabled={!undoLabel} title={undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo'}>
          ↶ Undo
        </button>
        <div className="more">
          <button className="icon-btn" onClick={() => setMore(!more)} title="More">
            ☰
          </button>
          {more && (
            <div className="more-menu" onMouseLeave={() => setMore(false)}>
              <button onClick={() => (setUi({ wizardHidden: null }), setMore(false))}>Setup wizard</button>
              <button onClick={() => (setUi({ pick: { kind: 'thread' } }), setMore(false))}>Place a Thread…</button>
              <button onClick={() => (dispatch(s.phase === 'ended' ? { type: 'resumeGame' } : { type: 'endGame' }), setMore(false))}>
                {s.phase === 'ended' ? 'Back to the table' : 'End game & score'}
              </button>
              <button onClick={() => (setUi({ dialog: { kind: 'profile' } }), setMore(false))}>Change my name or colour</button>
              <button onClick={() => (g.switchPlayer(), setMore(false))}>Switch player</button>
              <button onClick={() => (setUi({ dialog: { kind: 'help' } }), setMore(false))}>How to use the table</button>
              <button className="danger" onClick={() => (setUi({ dialog: { kind: 'newGame' } }), setMore(false))}>
                New game…
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
