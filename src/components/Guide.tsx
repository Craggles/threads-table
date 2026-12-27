// Setup: full-screen steps that walk everyone through it together. Anyone can press the buttons.
import { useState, type ReactNode } from 'react'
import { cardOf, playerName, topInZone } from '../game/reducer'
import { nameColor, type CardState, type Step } from '../game/state'
import { BrushLine } from './Brush'
import { CardFace, cardProps } from './CardFace'
import { PromptPicker } from './ThreadEditor'
import { useGame } from './GameContext'

const STAGE_STEPS: Step[] = ['players', 'characters', 'villain', 'villainThreads', 'scenes']
function stageKey(step: string, idx: number) {
  return `${step}:${idx}`
}

// ---------- full-screen setup ----------

export function Stage() {
  const g = useGame()
  const { s, ui, setUi } = g
  if (s.phase !== 'setup' || !STAGE_STEPS.includes(s.step)) return null
  if (ui.stageHidden === stageKey(s.step, s.stageIdx))
    return (
      <div className="banner">
        You're looking at the table during setup.
        <button className="primary" onClick={() => setUi({ stageHidden: null })}>
          Back to setup
        </button>
      </div>
    )
  const n = STAGE_STEPS.indexOf(s.step) + 1
  return (
    <div className="stage-scrim">
      <BrushLine />
      <div className="stage">
        <div className="stage-top">
          <span className="stage-progress">
            Setup · step {n} of {STAGE_STEPS.length}
          </span>
          <button className="link-btn" onClick={() => setUi({ stageHidden: stageKey(s.step, s.stageIdx) })}>
            Look at the table
          </button>
        </div>
        {s.step === 'players' && <Welcome />}
        {s.step === 'characters' && <Intro />}
        {s.step === 'villain' && <Villain />}
        {s.step === 'villainThreads' && <ThreadsIntro />}
        {s.step === 'scenes' && <Scenes />}
      </div>
    </div>
  )
}

function Tip({ children }: { children: ReactNode }) {
  const { explain } = useGame()
  return explain ? <p className="stage-tip">{children}</p> : null
}

function Big({ card, label }: { card?: CardState; label: string }) {
  const { lib } = useGame()
  return (
    <div className="stage-card">
      <div className="stage-card-label">{label}</div>
      {card ? <CardFace key={card.id} lib={lib} {...cardProps(card)} width={210} /> : <div className="stage-card-empty" />}
    </div>
  )
}

/** One card to draw: its place, and the button when it's next. */
function DrawSlot({ card, label, button, ready, onDraw, children }: { card?: CardState; label: string; button: string; ready: boolean; onDraw: () => void; children?: ReactNode }) {
  return (
    <div className="stage-slot">
      <Big card={card} label={label} />
      {!card && ready && (
        <button className="primary" onClick={onDraw}>
          {button}
        </button>
      )}
      {card && children}
    </div>
  )
}

function NameField({ zone, value, placeholder }: { zone: string; value: string; placeholder: string }) {
  const { dispatch } = useGame()
  return (
    <input
      key={`${zone}:${value}`}
      className="stage-name"
      placeholder={placeholder}
      aria-label={placeholder}
      maxLength={20}
      defaultValue={value}
      onBlur={(e) => e.target.value.trim() !== value && dispatch({ type: 'nameCharacter', zone, name: e.target.value })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

function Welcome() {
  const { s, dispatch } = useGame()
  const [copied, setCopied] = useState(false)
  const n = s.order.length
  return (
    <>
      <h1>Welcome to the table</h1>
      <Tip>
        Threads is a cooperative storytelling game. Together you'll steer a party of characters through a story made of Scene cards. Each Scene raises questions,
        called <b>Threads</b>. Answer them all before the end by describing what happens.
      </Tip>
      <div className="stage-players">
        {n === 0 && <span className="muted">Nobody's here yet.</span>}
        {s.order.map((pid, i) => (
          <span key={pid} className="chip" style={{ ['--pc' as string]: s.players[pid]?.color }}>
            {i + 1}. {s.players[pid]?.name}
          </span>
        ))}
        <button className="icon-btn" onClick={() => dispatch({ type: 'randomiseOrder' })} disabled={n < 2} title="Shuffle the turn order">
          Shuffle order
        </button>
      </div>
      <p>
        Waiting for everyone? Share the room link:{' '}
        <button
          className="link-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(location.href)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : 'Copy room link'}
        </button>
      </p>
      <div className="stage-actions">
        <button className="primary big-btn" disabled={!n} onClick={() => dispatch({ type: 'beginSetup' })}>
          Everyone's here: make the characters
        </button>
      </div>
    </>
  )
}

function Intro() {
  const { s, dispatch } = useGame()
  const pid = s.order[s.stageIdx]
  const p = pid ? s.players[pid] : null
  const zone = `player:${pid}`
  const arc = cardOf(s, zone, 'arcana')
  const want = cardOf(s, zone, 'wants')
  const fear = cardOf(s, zone, 'fears')
  const next = s.order[s.stageIdx + 1]
  const draw = (deck: 'arcana' | 'wants' | 'fears') => dispatch({ type: 'drawCharacterCard', pid, deck })
  return (
    <>
      <h1>
        <span style={{ color: nameColor(p?.color) }}>{p?.name ?? 'Someone'}</span>'s character
      </h1>
      <p className="stage-lead">
        {p?.name}, draw your three cards, then introduce your character to the table. Make the cards fit together: who are they, what do they want, and what are they afraid of?
      </p>
      <div className="stage-cards">
        <DrawSlot card={arc} label="Archetype" button="Draw your archetype" ready={!!p} onDraw={() => draw('arcana')}>
          <div className="choice">
            {[false, true].map((rev) => (
              <button key={String(rev)} className={arc?.chosen && arc.reversed === rev ? 'primary' : ''} onClick={() => dispatch({ type: 'orient', card: arc!.id, reversed: rev })}>
                {rev ? 'Inverted' : 'Upright'}
              </button>
            ))}
          </div>
        </DrawSlot>
        <DrawSlot card={want} label="Want" button="Draw your Want" ready={!!arc?.chosen} onDraw={() => draw('wants')} />
        <DrawSlot card={fear} label="Fear" button="Draw your Fear" ready={!!want} onDraw={() => draw('fears')} />
      </div>
      {arc && !arc.chosen && <Tip>Which side suits your character better: upright, or inverted?</Tip>}
      <div className="stage-actions">
        <NameField zone={zone} value={p?.charName ?? ''} placeholder="Your character’s name" />
        <span className="muted small">
          {s.stageIdx + 1} of {s.order.length}
        </span>
        <button className="primary big-btn" disabled={!(arc?.chosen && want && fear)} onClick={() => dispatch({ type: 'nextIntro' })}>
          {next ? `Next: ${playerName(s, next)}'s character →` : 'Next: the Villain →'}
        </button>
      </div>
    </>
  )
}

function Villain() {
  const { s, dispatch } = useGame()
  const arc = cardOf(s, 'villain', 'arcana')
  const want = cardOf(s, 'villain', 'wants')
  const fear = cardOf(s, 'villain', 'fears')
  const thing = topInZone(s, 'thing')
  const done = arc && want && fear && thing
  return (
    <>
      <h1>The Villain</h1>
      <p className="stage-lead">The Villain is built like a character, but their archetype is taken as it falls, upright or inverted. They want what’s at stake.</p>
      <div className="stage-cards">
        <DrawSlot card={arc} label="Villain" button="Draw the Villain" ready onDraw={() => dispatch({ type: 'villainCard' })} />
        <DrawSlot card={want} label="Want" button="Draw their Want" ready={!!arc} onDraw={() => dispatch({ type: 'villainWant' })} />
        <DrawSlot card={fear} label="Fear" button="Draw their Fear" ready={!!want} onDraw={() => dispatch({ type: 'villainFear' })} />
        <DrawSlot card={thing} label="The Stakes" button="Draw what’s at stake" ready={!!fear} onDraw={() => dispatch({ type: 'drawThing' })} />
      </div>
      {done && (
        <div className="stage-prompt">
          <b>Together:</b> give the Villain a backstory. Who are they, and why do they want it?
        </div>
      )}
      <div className="stage-actions">
        <NameField zone="villain" value={s.villainName} placeholder="The Villain’s name" />
        <button className="primary big-btn" disabled={!done} onClick={() => dispatch({ type: 'setStep', step: 'villainThreads' })}>
          Next: Threads →
        </button>
      </div>
    </>
  )
}

function ThreadsIntro() {
  const { s, dispatch } = useGame()
  const thing = topInZone(s, 'thing')
  const thread = thing ? Object.values(s.threads).find((t) => t.card === thing.id) : undefined
  const [text, setText] = useState(thread?.text ?? '')
  const save = () => thread && text.trim() !== thread.text && dispatch({ type: 'editThread', id: thread.id, text })
  return (
    <>
      <h1>Threads</h1>
      <div className="stage-explain">
        <p>
          Every unanswered question in the story is a <b>Thread</b>: a Thread card tucked under the card it belongs to, with the question peeking out.
        </p>
        <p>
          You'll add Threads in every Scene, then close them by describing what happens. Closing one scores it for the player who answered it.{' '}
          <b>Everyone wins together</b> by finishing the story with every Thread closed.
        </p>
      </div>
      <div className="thread-first">
        <Big card={thing} label="The Stakes" />
        <div className="thing-thread">
          <p className="stage-lead">What’s at stake arrives with the first Thread. Which question does it ask?</p>
          {thread && (
            <>
              <PromptPicker value={thread.word} onPick={(w) => dispatch({ type: 'editThread', id: thread.id, word: thread.word === w ? null : w })} />
              <input
                placeholder="Details, if you want them (optional)"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onBlur={save}
                onKeyDown={(e) => e.key === 'Enter' && save()}
              />
            </>
          )}
        </div>
      </div>
      <div className="stage-actions">
        <span />
        <button className="primary big-btn" onClick={() => dispatch({ type: 'setStep', step: 'scenes' })}>
          Next: the Scenes →
        </button>
      </div>
    </>
  )
}

function Scenes() {
  const { s, dispatch } = useGame()
  const [middles, setMiddles] = useState(3)
  return (
    <>
      <h1>The Scenes</h1>
      <p className="stage-lead">
        The story is a line of Scenes: an Opening, then 3 or 4 Middles, then an Ending. Only the Opening starts face up. You'll find out where the story is heading as you get there.
      </p>
      <div className="stage-actions left">
        <span>How many Middles?</span>
        {[3, 4].map((n) => (
          <button key={n} className={middles === n ? 'primary' : ''} onClick={() => setMiddles(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="stage-actions">
        <span />
        <button className="primary big-btn" onClick={() => dispatch({ type: 'setupScenes', middles })}>
          Start the story: {playerName(s, s.order[0])} sets the scene →
        </button>
      </div>
    </>
  )
}
