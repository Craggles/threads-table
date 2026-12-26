import { useState } from 'react'
import { cardName, scores } from '../game/reducer'
import { nameColor } from '../game/state'
import { CardFace } from './CardFace'
import { useGame } from './GameContext'

export function Spotlight() {
  const { s, lib, dispatch } = useGame()
  if (!s.spotlight) return null
  const c = s.cards[s.spotlight.card]
  if (!c) return null
  const by = s.spotlight.by ? s.players[s.spotlight.by]?.name : 'Someone'
  return (
    <div className="modal-scrim spotlight">
      <div className="spotlight-box">
        <div className="spotlight-title">{by} is stuck: Out of the Blue!</div>
        <CardFace lib={lib} cardId={c.id} deck={c.deck} faceUp reversed={c.reversed} width={280} />
        <div className="modal-actions center">
          <button className="primary" onClick={() => dispatch({ type: 'stuckUse' })}>
            Use it (put it on the table)
          </button>
          <button onClick={() => dispatch({ type: 'stuckBury' })}>Bury it (bottom of the deck, end turn)</button>
        </div>
      </div>
    </div>
  )
}

export function EndGame() {
  const { s, lib, dispatch, me } = useGame()
  const [hidden, setHidden] = useState(false)
  if (s.phase !== 'ended') return null
  if (hidden)
    return (
      <button className="endgame-reopen" onClick={() => setHidden(false)}>
        Show scores
      </button>
    )
  const rows = scores(s).sort((a, b) => b.total - a.total || b.threads - a.threads)
  const open = Object.values(s.threads)
  const allVoted = s.order.every((pid) => s.votes[pid])
  return (
    <div className="modal-scrim">
      <div className="modal wide endgame" onPointerDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>The story is complete</h2>
          <button className="icon-btn" onClick={() => setHidden(true)} title="Hide to look at the table">
            –
          </button>
        </div>
        <p className={open.length ? 'warn' : 'good'}>
          {open.length
            ? `${open.length} Thread${open.length > 1 ? 's are' : ' is'} still open (${open.map((t) => cardName(lib, t.card)).join(', ')}). Everyone wins only if every Thread is closed.`
            : 'Every Thread is closed. Everyone wins!'}
        </p>

        <h3>Favourite bridge</h3>
        <p className="muted small">Each player votes for their favourite bridge made by someone else. The winner gets +3 (ties all get +3).</p>
        <div className="votes">
          {s.order.map((voter) => (
            <div key={voter} className={`vote-row${voter === me ? ' me' : ''}`}>
              <span style={{ color: nameColor(s.players[voter]?.color) }}>{s.players[voter]?.name}</span>
              {voter === me || s.votesRevealed ? (
                <select value={s.votes[voter] ?? ''} onChange={(e) => dispatch({ type: 'vote', voter, for: e.target.value || null })}>
                  <option value="">— choose —</option>
                  {s.order
                    .filter((p) => p !== voter)
                    .map((p) => (
                      <option key={p} value={p}>
                        {s.players[p]?.name}
                      </option>
                    ))}
                </select>
              ) : (
                <span className="muted">{s.votes[voter] ? 'has voted ✓' : 'not voted yet'}</span>
              )}
            </div>
          ))}
        </div>
        <div className="modal-actions">
          <button className={allVoted && !s.votesRevealed ? 'primary' : ''} onClick={() => dispatch({ type: 'revealVotes', revealed: !s.votesRevealed })}>
            {s.votesRevealed ? 'Hide votes' : 'Reveal votes'}
          </button>
        </div>

        <h3>Scores</h3>
        <table className="scores">
          <thead>
            <tr>
              <th>Player</th>
              <th>Threads</th>
              {s.votesRevealed && <th>Votes</th>}
              {s.votesRevealed && <th>Bonus</th>}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pid}>
                <td style={{ color: nameColor(r.color) }}>{r.name}</td>
                <td>{r.threads}</td>
                {s.votesRevealed && <td>{r.votes}</td>}
                {s.votesRevealed && <td>{r.bonus ? '+3' : ''}</td>}
                <td>
                  <b>{s.votesRevealed ? r.total : r.threads}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="modal-actions">
          <button onClick={() => dispatch({ type: 'resumeGame' })}>Back to the table</button>
          <button className="primary" onClick={() => dispatch({ type: 'newGame' })}>
            New game
          </button>
        </div>
      </div>
    </div>
  )
}
