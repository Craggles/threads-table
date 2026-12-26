// The guide: full-screen moments for setup, then a slim bar that always says what phase we're in,
// whose go it is and what to do. Anyone can press its buttons, and nothing in it blocks doing things by hand.
import { useState, type ReactNode } from 'react'
import {
  activePlayer,
  blockingThreads,
  cardName,
  characterOf,
  childrenOf,
  comingScene,
  currentScene,
  playerName,
  topInZone,
} from '../game/reducer'
import { nameColor, type Step } from '../game/state'
import { BrushLine } from './Brush'
import { CardFace } from './CardFace'
import { PromptPicker } from './ThreadEditor'
import { useGame } from './GameContext'

const STAGE_STEPS: Step[] = ['players', 'characters', 'villain', 'villainThreads', 'scenes']
const SETUP_TITLES: Record<string, string> = {
  players: 'Welcome',
  characters: 'Characters',
  villain: 'The Villain',
  villainThreads: 'Threads',
  scenes: 'The Scenes',
  firstThreads: 'First Threads',
}

function stageKey(step: string, idx: number) {
  return `${step}:${idx}`
}

// ---------- full-screen setup ----------

export function Stage() {
  const g = useGame()
  const { s, ui, setUi } = g
  if (s.phase !== 'setup' || !STAGE_STEPS.includes(s.step)) return null
  if (ui.stageHidden === stageKey(s.step, s.stageIdx)) return null
  const n = STAGE_STEPS.indexOf(s.step) + 1
  return (
    <div className="stage-scrim">
      <BrushLine />
      <div className="stage">
        <div className="stage-top">
          <span className="stage-progress">
            Setup · step {n} of {STAGE_STEPS.length + 1}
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

function Big({ id, label }: { id: string | null | undefined; label?: string }) {
  const { s, lib } = useGame()
  const c = id ? s.cards[id] : null
  return (
    <div className="stage-card">
      {label && <div className="stage-card-label">{label}</div>}
      {c ? <CardFace lib={lib} cardId={c.id} deck={c.deck} faceUp={c.faceUp} reversed={c.reversed} width={210} /> : <div className="stage-card-empty" />}
    </div>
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
        Threads is a cooperative storytelling game. Together you'll steer a party of characters through a story made of Scene cards. When a character wouldn't do what a
        Scene needs, someone tells a short bit of story, a <b>bridge</b>, that gives them a believable reason.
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
  const { s, lib, dispatch } = useGame()
  const pid = s.order[s.stageIdx]
  const ch = pid ? characterOf(s, lib, pid) : null
  const kids = ch ? childrenOf(s, ch) : []
  const want = kids.find((k) => s.cards[k].deck === 'wants')
  const fear = kids.find((k) => s.cards[k].deck === 'fears')
  const next = s.order[s.stageIdx + 1]
  const p = pid ? s.players[pid] : null
  return (
    <>
      <h1>
        <span style={{ color: nameColor(p?.color) }}>{p?.name ?? 'Someone'}</span>'s character
      </h1>
      <p className="stage-lead">
        {p?.name}, draw your three cards, then introduce your character to the table. Make the cards fit together: who are they, what do they want, and what are they afraid of?
      </p>
      <div className="stage-cards">
        <div className="stage-slot">
          <Big id={ch} label="Archetype" />
          {pid && !ch && (
            <button className="primary" onClick={() => dispatch({ type: 'drawCharacterCard', pid, deck: 'arcana' })}>
              Draw your archetype
            </button>
          )}
        </div>
        <div className="stage-slot">
          <Big id={want} label="Want" />
          {pid && ch && !want && (
            <button className="primary" onClick={() => dispatch({ type: 'drawCharacterCard', pid, deck: 'wants' })}>
              Draw your Want
            </button>
          )}
        </div>
        <div className="stage-slot">
          <Big id={fear} label="Fear" />
          {pid && ch && want && !fear && (
            <button className="primary" onClick={() => dispatch({ type: 'drawCharacterCard', pid, deck: 'fears' })}>
              Draw your Fear
            </button>
          )}
        </div>
      </div>
      <Tip>
        Your archetype starts upright. If its reversed meaning suits your character better, turn it round. If an Object would help your story, you can draw one from the
        Objects decks on the table.
      </Tip>
      <div className="stage-actions">
        {ch && (
          <button onClick={() => dispatch({ type: 'rotate', card: ch })}>{s.cards[ch].reversed ? 'Turn upright' : 'Play it reversed'}</button>
        )}
        <span className="muted small">
          {s.stageIdx + 1} of {s.order.length}
        </span>
        <button className="primary big-btn" disabled={!(ch && want && fear)} onClick={() => dispatch({ type: 'nextIntro' })}>
          {next ? `Next: ${s.players[next]?.name}'s character →` : 'Next: the Villain →'}
        </button>
      </div>
    </>
  )
}

function Villain() {
  const { s, lib, dispatch } = useGame()
  const v = topInZone(s, 'villain')
  const want = v ? childrenOf(s, v.id).find((k) => s.cards[k].deck === 'wants') : undefined
  const thing = topInZone(s, 'thing')
  const done = v && want && thing
  return (
    <>
      <h1>The Villain</h1>
      <p className="stage-lead">The Villain is built like a character: an archetype taken as it falls (upright or reversed) and a Want. They want what’s at stake.</p>
      <div className="stage-cards">
        <div className="stage-slot">
          <Big id={v?.id} label="Villain" />
          {!v && (
            <button className="primary" onClick={() => dispatch({ type: 'villainCard' })}>
              Draw the Villain
            </button>
          )}
        </div>
        <div className="stage-slot">
          <Big id={want} label="Their Want" />
          {v && !want && (
            <button className="primary" onClick={() => dispatch({ type: 'villainWant' })}>
              Draw their Want
            </button>
          )}
        </div>
        <div className="stage-slot">
          <Big id={thing?.id} label="The Stakes" />
          {want && !thing && (
            <button className="primary" onClick={() => dispatch({ type: 'drawThing' })}>
              Draw what’s at stake
            </button>
          )}
        </div>
      </div>
      {done && (
        <div className="stage-prompt">
          <b>Together:</b> give the Villain a backstory. Who are they, and why do they want it?
        </div>
      )}
      <div className="stage-actions">
        <span />
        <button className="primary big-btn" disabled={!done} onClick={() => dispatch({ type: 'setStep', step: 'villainThreads' })}>
          Next: open Threads →
        </button>
      </div>
    </>
  )
}

function ThreadsIntro() {
  const { s, lib, dispatch, setUi } = useGame()
  const v = topInZone(s, 'villain')
  const thing = topInZone(s, 'thing')
  const thingThread = thing ? Object.values(s.threads).find((t) => t.card === thing.id) : undefined
  const [text, setText] = useState(thingThread?.text ?? '')
  const castThreads = Object.values(s.threads).filter((t) => t.card === v?.id || t.card === thing?.id || (v && childrenOf(s, v.id).includes(t.card)))
  const save = () => thingThread && text.trim() !== thingThread.text && dispatch({ type: 'editThread', id: thingThread.id, text })
  const addOn = (card: string | undefined, e: React.MouseEvent) =>
    card && setUi({ threadEdit: { mode: 'new', card, edge: 'top', x: e.clientX, y: e.clientY - 200 } })
  return (
    <>
      <h1>Opening Threads</h1>
      <div className="stage-explain">
        <p>
          Every unanswered question in the story is a <b>Thread</b>: a Thread card tucked under the card it belongs to, with the question peeking out. Threads come from
          characters who'd refuse a Scene and from anything new a bridge brings in.
        </p>
        <p>
          Closing a Thread (answering it with a bridge the table buys) scores it for the player who closed it. <b>Everyone wins together</b> by finishing the story with every
          Thread closed.
        </p>
      </div>
      <p className="stage-lead">What’s at stake arrives with a Thread. Which question does it ask?</p>
      <div className="thing-thread">
        {thingThread ? (
          <>
            <PromptPicker value={thingThread.word} onPick={(w) => dispatch({ type: 'editThread', id: thingThread.id, word: thingThread.word === w ? null : w })} />
            <input
              placeholder="Details, if you want them (optional)"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={save}
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          </>
        ) : (
          <button onClick={(e) => addOn(thing?.id, e)}>Add a Thread to the Stakes</button>
        )}
      </div>
      <p>Did the Villain's introduction raise any other questions?</p>
      <div className="stage-actions left">
        <button onClick={(e) => addOn(v?.id, e)}>+ Thread on the Villain</button>
        <button onClick={(e) => addOn(thing?.id, e)}>+ Thread on the Stakes</button>
        <span className="muted small">
          {castThreads.length} Thread{castThreads.length === 1 ? '' : 's'} open
        </span>
      </div>
      <div className="stage-actions">
        <span />
        <button
          className="primary big-btn"
          onClick={() => {
            save()
            dispatch({ type: 'setStep', step: 'scenes' })
          }}
        >
          Next: the Scenes →
        </button>
      </div>
    </>
  )
}

function Scenes() {
  const { s, lib, dispatch } = useGame()
  const [middles, setMiddles] = useState(3)
  const outcome = topInZone(s, 'outcome')
  const cur = currentScene(s)
  const com = comingScene(s)
  const ready = !!(outcome || cur)
  return (
    <>
      <h1>The Scenes</h1>
      {!ready ? (
        <>
          <p className="stage-lead">
            The story is a line of Scenes: one Opening, then 3 or 4 Middles, then an Ending. The Ending is face up from the start, so everyone knows where the story is heading.
          </p>
          <div className="stage-actions left">
            <span>How many Middles?</span>
            {[3, 4].map((n) => (
              <button key={n} className={middles === n ? 'on-choice' : ''} onClick={() => setMiddles(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="stage-actions">
            <span />
            <button className="primary big-btn" onClick={() => dispatch({ type: 'setupScenes', middles })}>
              Lay out the Scenes
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="stage-lead">
            The story is heading for <b>{outcome ? cardName(lib, outcome.id) : 'the Ending'}</b>. The party starts with <b>{cur ? cardName(lib, cur.id) : '—'}</b>
            {com ? (
              <>
                , and <b>{cardName(lib, com.id)}</b> is coming up after it
              </>
            ) : null}
            .
          </p>
          <div className="stage-cards">
            <Big id={cur?.id} label="Current" />
            <Big id={com?.id} label="Coming up" />
            <Big id={outcome?.id} label="The Outcome" />
          </div>
          <div className="stage-actions">
            <span />
            <button className="primary big-btn" onClick={() => dispatch({ type: 'setStep', step: 'firstThreads' })}>
              Next: who'd refuse? →
            </button>
          </div>
        </>
      )}
    </>
  )
}

// ---------- the guide bar ----------

export function GuideBar() {
  const g = useGame()
  const { s, lib, dispatch, setUi, explain, setExplain } = g
  const active = activePlayer(s)
  const ap = active ? s.players[active] : null
  const who = ap ? (
    <b className="who" style={{ ['--pc' as string]: ap.color }}>
      {ap.name}
    </b>
  ) : (
    <b>Someone</b>
  )
  const cur = currentScene(s)
  const com = comingScene(s)
  const curName = cur ? cardName(lib, cur.id) : 'the Current Scene'
  const comName = com ? cardName(lib, com.id) : 'the next Scene'
  const blocked = blockingThreads(s, lib)
  const blockedNames = [...new Set(blocked.map((t) => cardName(lib, t.card)))]

  let phase = ''
  let main: ReactNode = null
  let tip: ReactNode = null
  let actions: ReactNode = null

  if (s.phase === 'ended') {
    phase = 'The end'
    main = <>The story is complete.</>
  } else if (s.phase === 'setup') {
    phase = `Setup · ${SETUP_TITLES[s.step] ?? ''}`
    if (STAGE_STEPS.includes(s.step)) {
      main = <>You're looking at the table during setup.</>
      actions = (
        <button className="primary" onClick={() => setUi({ stageHidden: null })}>
          Back to setup
        </button>
      )
    } else {
      main = (
        <>
          Who wouldn't go along with these Scenes? If a character would refuse <b>{curName}</b>, put a Thread on the <b>top edge</b> of their card. If they'd have a problem with{' '}
          <b>{comName}</b>, the <b>bottom edge</b>.
        </>
      )
      tip = <>Drag a Thread from the supply onto a character's archetype (drop on the lower half for the bottom edge), or click a card → Add Thread.</>
      actions = (
        <button className="primary" onClick={() => dispatch({ type: 'startPlay' })}>
          Start turn 1: {ap?.name}
        </button>
      )
    }
  } else {
    const t = `Turn ${s.turn}`
    switch (s.step) {
      case 'moveOn':
        phase = `${t} · Move on?`
        if (blocked.length) {
          main = (
            <>
              {who}'s turn. {blockedNames.join(', ')} {blockedNames.length > 1 ? 'are' : 'is'} blocked, so the party can't reach <b>{curName}</b> yet.
            </>
          )
          tip = <>A Thread on a character's top edge blocks the Current Scene until someone closes it.</>
          actions = (
            <>
              <button onClick={() => setUi({ dialog: { kind: 'moveOnWarn' } })}>Move on anyway</button>
              <button className="primary" onClick={() => dispatch({ type: 'setStep', step: 'bridge' })}>
                Next: {ap?.name}'s bridge →
              </button>
            </>
          )
        } else {
          main = (
            <>
              {who}'s turn. Nobody is blocked, so the party reaches <b>{curName}</b>.
            </>
          )
          tip = <>Moving on lays the Scene in the story, slides bottom-edge Threads up to the top edge, and turns up a new Coming up.</>
          actions = (
            <>
              <button onClick={() => dispatch({ type: 'setStep', step: 'bridge' })}>Skip</button>
              <button className="primary" onClick={() => dispatch({ type: 'moveOn' })}>
                Move on
              </button>
            </>
          )
        }
        break
      case 'problems':
        phase = `${t} · New Scene`
        main = (
          <>
            {who}: who will have a problem with <b>{curName}</b>? Name them first, then the table adds anyone missed.
          </>
        )
        tip = (
          <>
            Top edge: they'd refuse <b>{curName}</b>. Bottom edge: they'd have a problem with <b>{comName}</b> (coming up).
          </>
        )
        actions = (
          <button className="primary" onClick={() => dispatch({ type: 'setStep', step: blocked.length ? 'bridge' : 'moveOn' })}>
            {blocked.length ? `Next: ${ap?.name}'s bridge →` : 'Nobody blocked: move on again →'}
          </button>
        )
        break
      case 'bridge':
        phase = `${t} · Bridge`
        main = <>{who} tells a bridge: close one or more open Threads by explaining the answer in a sentence or two. Does the table buy it?</>
        tip = (
          <>
            Stuck? Draw from the <b>Out of the Blue</b> deck. If it doesn't help, bury it and the turn ends.
          </>
        )
        actions = (
          <button className="primary" onClick={() => setUi({ dialog: { kind: 'close', preselect: [] } })} disabled={!Object.keys(s.threads).length}>
            The table buys it: close Threads…
          </button>
        )
        break
      case 'opened':
        phase = `${t} · What did that open?`
        main = <>{who} names any new questions their bridge raised, then the table adds. Put a Thread on whatever raised each question.</>
        tip = <>A Thread can't be closed in the same turn it was opened.</>
        actions = (
          <button className="primary" onClick={() => dispatch({ type: 'endTurn' })}>
            End turn: {playerName(s, s.order[(s.turnIndex + 1) % Math.max(1, s.order.length)])} next →
          </button>
        )
        break
      default:
        phase = t
    }
  }

  return (
    <div className="guide">
      <span className="guide-phase">{phase}</span>
      <div className="guide-text">
        <div className="guide-main">{main}</div>
        {explain && tip && <div className="guide-tip">{tip}</div>}
      </div>
      <div className="guide-actions">{actions}</div>
      <button className="icon-btn guide-help" onClick={() => setExplain(!explain)} title={explain ? 'Hide the explanations' : 'Show explanations'}>
        {explain ? 'Hide tips' : 'Show tips'}
      </button>
    </div>
  )
}
