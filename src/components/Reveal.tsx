import { useLayoutEffect, useRef } from 'react'
import { NEW_NPC, playerName } from '../game/reducer'
import { CardFace, cardProps } from './CardFace'
import { useGame } from './GameContext'
import { arrive, remember } from './motion'

const W = 320

/** A card just drawn: it slides up from its deck, turns over and is shown large to everyone until it's placed or discarded. */
export function Reveal() {
  const { s } = useGame()
  return s.spotlight && s.cards[s.spotlight.card] ? <Shown key={s.spotlight.card} id={s.spotlight.card} by={s.spotlight.by} /> : null
}

function Shown({ id, by }: { id: string; by: string | null }) {
  const { s, lib, ui, setUi, dispatch, me } = useGame()
  const ref = useRef<HTMLDivElement>(null)
  const c = s.cards[id]
  // Tucked away above the drawer, while choosing a space or after looking past it.
  const docked = ui.placing === id || ui.revealDocked === id
  useLayoutEffect(() => {
    const el = ref.current
    arrive(id, el)
    // When it goes, remember where it was, so it can slide from there to its place on the table.
    return () => remember(id, el)
  }, [id])
  const inverted = c.reversed ? ', inverted' : ''
  return (
    <>
      {!docked && <div className="reveal-scrim" onClick={() => setUi({ revealDocked: id })} />}
      <div className={`reveal${docked ? ' is-docked' : ''}${ui.placing ? ' is-placing' : ''}`} onClick={() => docked && !ui.placing && setUi({ revealDocked: null })} title={docked ? 'Look at this card again' : undefined}>
        <div className="reveal-card" ref={ref}>
          <div className="flip">
            <div className="flip-side is-back">
              <CardFace lib={lib} {...cardProps(c)} faceUp={false} width={W} />
            </div>
            <div className="flip-side">
              <CardFace lib={lib} {...cardProps(c)} width={W} />
            </div>
          </div>
        </div>
      </div>
      {!docked && (
        <div className="reveal-bar">
          <p>
            {by === me ? 'You' : playerName(s, by)} drew {lib.cards[id]?.name}
            {inverted}
          </p>
          <div>
            {c.deck === 'arcana' && (
              <button className="primary" onClick={() => dispatch({ type: 'move', card: id, to: { t: 'zone', zone: NEW_NPC, x: 0, y: 0 } })}>
                Make a new NPC
              </button>
            )}
            <button className={c.deck === 'arcana' ? '' : 'primary'} onClick={() => setUi({ placing: id, revealDocked: null, drawerOpen: false })}>
              Place it
            </button>
            <button onClick={() => dispatch({ type: 'move', card: id, to: { t: 'pile', pile: c.deck } })} title="Goes to the bottom of its deck">
              Discard
            </button>
          </div>
        </div>
      )}
    </>
  )
}
