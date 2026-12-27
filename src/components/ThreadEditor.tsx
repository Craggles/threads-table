import { useState } from 'react'
import { threadsOn } from '../game/reducer'
import { tell } from './Tell'
import { useGame } from './GameContext'
import { usePlace } from './Menus'
import { Brush } from './Brush'

export function ThreadEditor() {
  const { ui, setUi } = useGame()
  const te = ui.threadEdit
  if (!te) return null
  const key = te.mode === 'new' ? `new-${te.card}` : te.id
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
  const [closer, setCloser] = useState(me)
  const { ref, pos } = usePlace(te.x, te.y)
  if (!cardId || (te.mode === 'edit' && !existing)) return null
  const used = threadsOn(s, cardId).flatMap((t) => (t.word && t.id !== existing?.id ? [t.word] : []))
  const done = () => setUi({ threadEdit: null })

  const place = (w: string | null) => {
    dispatch({ type: 'placeThread', card: cardId, word: w, text })
    done()
  }
  const save = () => {
    if (existing) dispatch({ type: 'editThread', id: existing.id, word, text })
    done()
  }

  return (
    <div className="popover thread-editor" ref={ref} style={pos} onKeyDown={(e) => e.key === 'Escape' && done()}>
      <div className="menu-title">
        {te.mode === 'new' ? 'New Thread on' : 'Thread on'} {lib.cards[cardId]?.name}
      </div>
      <div className="muted small">Which question? {te.mode === 'new' ? 'Click one to place it.' : ''}</div>
      <PromptPicker value={word} used={used} onPick={(w) => (te.mode === 'new' ? place(w) : setWord(word === w ? null : w))} />
      <input
        autoFocus
        placeholder="Details, if you want them (optional)"
        value={text}
        maxLength={140}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') te.mode === 'new' ? place(word) : save()
        }}
      />
      {te.mode === 'new' ? (
        <div className="popover-actions">
          <span />
          <button onClick={() => place(null)}>Place without a question</button>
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
          <div className="muted small">
            Added by {existing!.openedBy ? s.players[existing!.openedBy]?.name : 'someone'} {existing!.openedTurn ? `in Scene ${existing!.openedTurn}` : 'during setup'}
          </div>
        </>
      )}
    </div>
  )
}

/** The Thread card's eight prompts (both sides), to choose which question a Thread asks. */
export function PromptPicker({ value, used = [], onPick }: { value: string | null; used?: string[]; onPick: (prompt: string) => void }) {
  const { lib } = useGame()
  return (
    <div className="prompt-grid">
      {lib.thread.prompts.map((p) => (
        <button key={p} className={`prompt${value === p ? ' on' : ''}`} style={{ color: lib.thread.dark }} onClick={(e) => (used.includes(p) ? tell(e.currentTarget, 'This card already has that question. Pick another one.') : onPick(p))}>
          <Brush kind="thread" className="stroke-bg" />
          <span>
            {used.includes(p) && '✓ '}
            {p}
          </span>
        </button>
      ))}
    </div>
  )
}
