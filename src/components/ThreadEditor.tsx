import { useState } from 'react'
import { activePlayer, isCharacter } from '../game/reducer'
import type { Edge } from '../game/state'
import { useGame } from './GameContext'
import { usePlace } from './Menus'

export function ThreadEditor() {
  const { ui, setUi } = useGame()
  const te = ui.threadEdit
  if (!te) return null
  const key = te.mode === 'new' ? `new-${te.card}-${te.edge}` : te.id
  return (
    <>
      <div className="menu-scrim" onPointerDown={() => setUi({ threadEdit: null })} />
      <Editor key={key} />
    </>
  )
}

function Editor() {
  const { s, lib, ui, setUi, dispatch, me } = useGame()
  const te = ui.threadEdit!
  const existing = te.mode === 'edit' ? s.threads[te.id] : null
  const cardId = te.mode === 'new' ? te.card : existing?.card
  const [text, setText] = useState(existing?.text ?? '')
  const [word, setWord] = useState<string | null>(existing?.word ?? null)
  const [edge, setEdge] = useState<Edge>(te.mode === 'new' ? te.edge : (existing?.edge ?? 'top'))
  const [closer, setCloser] = useState(activePlayer(s) ?? me)
  const { ref, pos } = usePlace(te.x, te.y)
  if (!cardId || (te.mode === 'edit' && !existing)) return null
  const character = isCharacter(s, lib, cardId)
  const done = () => setUi({ threadEdit: null })

  const place = (w: string | null) => {
    dispatch({ type: 'placeThread', card: cardId, edge, word: w, text })
    done()
  }
  const save = () => {
    if (existing) dispatch({ type: 'editThread', id: existing.id, word, text, edge })
    done()
  }

  return (
    <div className="popover thread-editor" ref={ref} style={pos} onKeyDown={(e) => e.key === 'Escape' && done()}>
      <div className="menu-title">
        {te.mode === 'new' ? 'New Thread on' : 'Thread on'} {lib.cards[cardId]?.name}
      </div>
      <input
        autoFocus
        placeholder="The question (optional)"
        value={text}
        maxLength={140}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') te.mode === 'new' ? place(word) : save()
        }}
      />
      <div className="word-row">
        {lib.thread.questionWords.map((w) => (
          <button
            key={w}
            className={`word${word === w ? ' on' : ''}`}
            style={{ background: lib.thread.bg, color: lib.thread.fg, borderColor: word === w ? lib.thread.fg : 'transparent' }}
            onClick={() => (te.mode === 'new' ? place(w) : setWord(word === w ? null : w))}
          >
            {w}
          </button>
        ))}
      </div>
      {(character || edge === 'bottom') && (
        <div className="edge-row">
          Edge:
          <button className={edge === 'top' ? 'on' : ''} onClick={() => setEdge('top')}>
            Top (blocks Current)
          </button>
          <button className={edge === 'bottom' ? 'on' : ''} onClick={() => setEdge('bottom')}>
            Bottom (Coming up)
          </button>
        </div>
      )}
      {te.mode === 'new' ? (
        <div className="popover-actions">
          <span className="muted small">Click a word to place it</span>
          <button onClick={() => place(null)}>Place with no word</button>
        </div>
      ) : (
        <>
          <div className="popover-actions">
            <button className="danger" onClick={() => (dispatch({ type: 'removeThread', id: existing!.id }), done())}>
              Remove
            </button>
            <button onClick={save}>Save</button>
          </div>
          <div className="close-row">
            <span>Closed by</span>
            <select value={closer} onChange={(e) => setCloser(e.target.value)}>
              {s.order.map((pid) => (
                <option key={pid} value={pid}>
                  {s.players[pid]?.name}
                </option>
              ))}
            </select>
            <button className="primary" onClick={() => (dispatch({ type: 'closeThreads', ids: [existing!.id], by: closer }), done())}>
              Close Thread
            </button>
          </div>
          {existing!.openedTurn === s.turn && s.phase === 'play' && (
            <div className="warn small">This Thread was opened this turn. The rules say a Thread can't be closed in the same turn it was opened.</div>
          )}
          <div className="muted small">
            Opened by {existing!.openedBy ? s.players[existing!.openedBy]?.name : 'someone'} on turn {existing!.openedTurn}
          </div>
        </>
      )}
    </div>
  )
}
