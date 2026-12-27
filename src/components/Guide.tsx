// Setup: full-screen steps that walk everyone through it together. Anyone can press the buttons.
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import diceIcon from '../assets/icon-dice.svg'
import turnIcon from '../assets/icon-turn.svg'
import { cardOf, characterCards, characterName, playerName, topInZone } from '../game/reducer'
import { NAMES } from '../game/names'
import type { CardState, Step } from '../game/state'
import { BrushLine } from './Brush'
import { CardFace, cardProps } from './CardFace'
import { tell } from './Tell'
import { useGame } from './GameContext'

const CARD = 180
const STEP_NO: Partial<Record<Step, number>> = { players: 1, characters: 2, naming: 2, villain: 3, villainNaming: 3 }
export const stageKey = (step: string, idx: number) => `${step}:${idx}`

export function Stage() {
  const { s, ui, setUi } = useGame()
  const n = STEP_NO[s.step]
  if (s.phase !== 'setup' || !n) return null
  if (ui.stageHidden === stageKey(s.step, s.stageIdx))
    return (
      <div className="banner">
        You're looking at the table during setup.
        <button className="primary" onClick={() => setUi({ stageHidden: null })}>
          Back to setup
        </button>
      </div>
    )
  const title = n === 1 ? 'Everyone here?' : n === 2 ? 'Character creation' : 'The villain'
  return (
    <StageScreen over={`Game setup – ${n}/3`} title={title} id={stageKey(s.step, s.stageIdx)}>
      {s.step === 'players' && <Party />}
      {s.step === 'characters' && <DrawCharacter />}
      {s.step === 'naming' && <NameCharacter />}
      {s.step === 'villain' && <DrawVillain />}
      {s.step === 'villainNaming' && <NameVillain />}
    </StageScreen>
  )
}

/** A full screen under the top bar: the painted line, a small line over a title, then the content. */
export function StageScreen({ over, title, id, children }: { over: string; title: string; id: string; children: ReactNode }) {
  return (
    <div className="stage-scrim">
      <BrushLine />
      <div className="stage" key={id}>
        <Heading over={over} title={title} level={1} />
        {children}
      </div>
    </div>
  )
}

function Heading({ over, title, level = 2 }: { over: string; title: ReactNode; level?: 1 | 2 }) {
  const H = level === 1 ? 'h1' : 'h2'
  return (
    <div className="stage-heading">
      <p>{over}</p>
      <H>{title}</H>
    </div>
  )
}

/** The outlined panel: whose turn it is and what to do on the left, the thing to do it with on the right. */
function Panel({ over, title, text, tone, children }: { over: string; title: ReactNode; text: ReactNode; tone: string; children: ReactNode }) {
  return (
    <section className={`stage-panel ${tone}`}>
      <div className="stage-panel-text">
        <Heading over={over} title={title} />
        <p>{text}</p>
      </div>
      {children}
    </section>
  )
}

// ---------- 1: the party ----------

function Party() {
  const { s, dispatch, setUi } = useGame()
  const copy = async (el: Element) => {
    try {
      await navigator.clipboard.writeText(location.href)
      tell(el, 'Copied. Send it to everyone who’s playing.')
    } catch {
      prompt('Copy this link:', location.href)
    }
  }
  return (
    <>
      <div className="party">
        <button className="medium" onClick={(e) => void copy(e.currentTarget)}>
          Copy room link
        </button>
        <div className="party-list">
          {s.order.map((pid) => (
            <button key={pid} className="pill" style={{ ['--pc' as string]: s.players[pid]?.color }} onClick={(e) => setUi({ menu: { kind: 'player', pid, x: e.clientX, y: e.clientY } })}>
              {s.players[pid]?.name}
            </button>
          ))}
        </div>
      </div>
      <button className="primary large" onClick={() => dispatch({ type: 'beginSetup' })}>
        Party complete
      </button>
    </>
  )
}

// ---------- 2: each player's character ----------

function useCurrent() {
  const { s } = useGame()
  const pid = s.order[s.stageIdx]
  const name = playerName(s, pid)
  return { pid, name, zone: `player:${pid}`, tone: { ['--pc' as string]: s.players[pid]?.color } as CSSProperties }
}

function DrawCharacter() {
  const { s, dispatch } = useGame()
  const { pid, name, zone, tone } = useCurrent()
  const arc = cardOf(s, zone, 'arcana')
  const want = cardOf(s, zone, 'wants')
  const fear = cardOf(s, zone, 'fears')
  const missing = !arc ? 'Draw an archetype first.' : !want ? 'Draw a want first.' : !fear ? 'Draw a fear first.' : null
  const draw = (deck: 'arcana' | 'wants' | 'fears') => dispatch({ type: 'drawCharacterCard', pid, deck })
  const before = s.order[s.stageIdx - 1]
  return (
    <div className="stage-body" style={tone}>
      <Panel
        tone=""
        over={`${name}’s turn to`}
        title={
          <>
            Draw their
            <br />
            character cards
          </>
        }
        text="Draw your archetype, want and fear, then come up with a character and describe them to the group."
      >
        <div className="stage-cards">
          <Slot key={`a${pid}`} card={arc} label="Draw archetype" ready onDraw={() => draw('arcana')} turnable />
          <Slot key={`w${pid}`} card={want} label="Draw want" ready={!!arc} onDraw={() => draw('wants')} />
          <Slot key={`f${pid}`} card={fear} label="Draw fear" ready={!!want} onDraw={() => draw('fears')} />
        </div>
      </Panel>
      <div className="stage-actions is-apart">
        <button className="large" onClick={() => dispatch({ type: 'prevIntro' })}>
          Back to {before ? playerName(s, before) : 'party'}
        </button>
        <button className="primary large" onClick={(e) => (missing ? tell(e.currentTarget, missing) : dispatch({ type: 'finishCards', zone }))}>
          Name your character
        </button>
      </div>
    </div>
  )
}

function NameCharacter() {
  const { s, dispatch } = useGame()
  const { name, zone, tone } = useCurrent()
  const next = s.order[s.stageIdx + 1]
  return (
    <div className="stage-body" style={tone}>
      <Hand zone={zone} turnable />
      <Panel
        tone="is-naming"
        over={`${name}’s turn to`}
        title="Name their character"
        text="Finish off your character by giving them a name. If you can’t think of one, use the dice button to generate some randomised options."
      >
        <NameField zone={zone} />
      </Panel>
      <div className="stage-actions">
        <button className="large" onClick={() => dispatch({ type: 'redraw', zone })}>
          Redraw cards
        </button>
        <button className="primary large" onClick={() => dispatch({ type: 'nextIntro' })}>
          {next ? `Pass to ${playerName(s, next)}` : 'Meet the villain'}
        </button>
      </div>
    </div>
  )
}

// ---------- 3: the Villain ----------

function DrawVillain() {
  const { s, dispatch } = useGame()
  const arc = cardOf(s, 'villain', 'arcana')
  const want = cardOf(s, 'villain', 'wants')
  const fear = cardOf(s, 'villain', 'fears')
  const thing = topInZone(s, 'thing')
  const missing = !arc ? 'Draw an archetype first.' : !want ? 'Draw a want first.' : !fear ? 'Draw a fear first.' : !thing ? 'Draw what’s at stake first.' : null
  return (
    <div className="stage-body">
      <Panel
        tone="is-villain"
        over="Everyone, it’s time to"
        title={
          <>
            Draw the
            <br />
            villain’s cards
          </>
        }
        text="Draw their archetype, want and fear, then what’s at stake: the thing they’re after."
      >
        <div className="stage-cards">
          <Slot card={arc} label="Draw archetype" ready onDraw={() => dispatch({ type: 'villainCard' })} />
          <Slot card={want} label="Draw want" ready={!!arc} onDraw={() => dispatch({ type: 'villainWant' })} />
          <Slot card={fear} label="Draw fear" ready={!!want} onDraw={() => dispatch({ type: 'villainFear' })} />
          <Slot card={thing} label="Draw the stakes" ready={!!fear} onDraw={() => dispatch({ type: 'drawThing' })} />
        </div>
      </Panel>
      <div className="stage-actions is-apart">
        <button className="large" onClick={() => dispatch({ type: 'prevIntro' })}>
          Back to {playerName(s, s.order[s.order.length - 1])}
        </button>
        <button className="primary large" onClick={(e) => (missing ? tell(e.currentTarget, missing) : dispatch({ type: 'finishCards', zone: 'villain' }))}>
          Name the villain
        </button>
      </div>
    </div>
  )
}

function NameVillain() {
  const { dispatch } = useGame()
  return (
    <div className="stage-body">
      <Hand zone="villain" />
      <Panel
        tone="is-villain is-naming"
        over="Everyone, work together to"
        title="Name the villain"
        text="Give them a name and a backstory. Who are they, and why do they want what’s at stake?"
      >
        <NameField zone="villain" />
      </Panel>
      <div className="stage-actions">
        <button className="large" onClick={() => dispatch({ type: 'redraw', zone: 'villain' })}>
          Redraw cards
        </button>
        <button className="primary large" onClick={() => dispatch({ type: 'setupScenes' })}>
          Start the story
        </button>
      </div>
    </div>
  )
}

// ---------- pieces ----------

/** A space for one card. When it's next, it holds the button to draw it. */
function Slot({ card, label, ready, onDraw, turnable }: { card?: CardState; label: string; ready: boolean; onDraw: () => void; turnable?: boolean }) {
  // Only flip in cards drawn while we're watching, not ones already there.
  const had = useRef(card?.id)
  if (!card) had.current = undefined
  if (card) return <StageCard card={card} turnable={turnable} fresh={had.current !== card.id} />
  return <div className="stage-slot">{ready && <button onClick={onDraw}>{label}</button>}</div>
}

function StageCard({ card, turnable, fresh }: { card: CardState; turnable?: boolean; fresh?: boolean }) {
  const { lib, dispatch } = useGame()
  const front = <CardFace lib={lib} {...cardProps(card)} width={CARD} />
  const faces = fresh ? (
    <div className="flip">
      <div className="flip-side is-back">
        <CardFace lib={lib} {...cardProps(card)} faceUp={false} width={CARD} />
      </div>
      <div className="flip-side">{front}</div>
    </div>
  ) : (
    front
  )
  if (!turnable) return <div className="stage-card">{faces}</div>
  return (
    <button className="stage-card" onClick={() => dispatch({ type: 'orient', card: card.id, reversed: !card.reversed })} aria-label={`Turn ${lib.cards[card.id]?.name} ${card.reversed ? 'upright' : 'inverted'}`}>
      {faces}
      <span className="turn-over">
        <span>
          <img src={turnIcon} alt="" />
        </span>
      </span>
    </button>
  )
}

/** Everything a character has drawn, in a row. */
function Hand({ zone, turnable }: { zone: string; turnable?: boolean }) {
  const { s } = useGame()
  const thing = zone === 'villain' ? topInZone(s, 'thing') : null
  return (
    <div className="stage-cards">
      {characterCards(s, zone).map((c) => (
        <StageCard key={c.id} card={c} turnable={turnable && c.deck === 'arcana'} />
      ))}
      {thing && <StageCard card={thing} />}
    </div>
  )
}

function NameField({ zone }: { zone: string }) {
  const { s, lib, dispatch } = useGame()
  const value = (zone === 'villain' ? s.villainName : s.players[zone.slice(7)]?.charName) ?? ''
  const [rolls, setRolls] = useState(0)
  const save = (name: string) => name.trim() !== value && dispatch({ type: 'nameCharacter', zone, name })
  const roll = () => {
    const taken = new Set([s.villainName, ...Object.values(s.players).map((p) => p.charName), ...Object.values(s.npcs).map((n) => n.name)])
    const free = NAMES.filter((n) => !taken.has(n))
    save(free[Math.floor(Math.random() * free.length)])
    setRolls(rolls + 1)
  }
  return (
    <div className="name-field">
      <input
        key={`${zone}:${value}`}
        // Until they're named, a character goes by their archetype.
        placeholder={characterName(s, lib, zone)}
        aria-label="Name"
        maxLength={20}
        defaultValue={value}
        onBlur={(e) => save(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <button onClick={roll} aria-label="Pick a random name" title="Pick a random name">
        <img src={diceIcon} alt="" style={{ rotate: `${rolls * 180}deg` }} />
      </button>
    </div>
  )
}
