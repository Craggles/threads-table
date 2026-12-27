import type { CSSProperties } from 'react'
import { Brush } from './Brush'
import type { CardState } from '../game/state'
import { imageUrl, onMid, type CardDef, type CardLibrary, type DeckDef, type ThreadDef } from '../game/cards'

// Cards are designed at BASE size and scaled, so the table, the hover view and the big view all match.
// Inside, each design is laid out at its Figma size (180 × 252) and scaled up by 4/3.
export const BASE_W = 240
export const BASE_H = 336 // 5:7

/** Height of the whole brush image relative to its solid band (the rough edges stick out). */
const BRUSH_EDGE = 1.1304

interface Props {
  lib: CardLibrary
  cardId: string
  deck: string
  faceUp: boolean
  reversed?: boolean
  /** Archetypes: show only the chosen side, laid out like the Wants and Fears. */
  single?: boolean
  width: number
  style?: CSSProperties
}

/** What CardFace needs to know about a card in the game. */
export const cardProps = (c: CardState) => ({ cardId: c.id, deck: c.deck, faceUp: c.faceUp, reversed: c.reversed, single: c.chosen })

export function CardFace({ lib, cardId, deck, faceUp, reversed, single, width, style }: Props) {
  const scale = width / BASE_W
  const def = lib.cards[cardId]
  return (
    <div className="card-box" style={{ width, height: BASE_H * scale, ...style }}>
      <div className="card-scale" style={{ transform: `scale(${scale})` }}>
        <div className={`card-turn${reversed && !single ? ' is-reversed' : ''}`}>
          {faceUp && def ? single ? <SingleArchetype def={def} d={lib.decks[def.deck]} reversed={!!reversed} /> : <Front def={def} lib={lib} /> : <Back lib={lib} deck={deck} />}
        </div>
      </div>
    </div>
  )
}

/** A brush band, rotated like the designs. `h` is the solid band height in design px. */
function Band({ h, w = 237.53, color, x = -1.96, y = -0.47, angle = -10 }: { h: number; w?: number; color: string; x?: number; y?: number; angle?: number }) {
  return (
    <Brush
      kind="band"
      color={color}
      className="band"
      style={{
        width: w,
        height: h * BRUSH_EDGE,
        left: `calc(50% + ${x}px)`,
        top: `calc(50% + ${y}px)`,
        transform: `translate(-50%, -50%) rotate(${angle}deg)`,
      }}
    />
  )
}

function vars(d: Pick<DeckDef, 'light' | 'mid' | 'dark'>): CSSProperties {
  return { ['--accent' as string]: d.mid, ['--ink' as string]: onMid(d), ['--dark' as string]: d.dark }
}

// ---------- backs ----------

export function Back({ lib, deck }: { lib: CardLibrary; deck: string }) {
  const d = lib.decks[deck]
  const img = imageUrl(d?.backImage)
  if (img) {
    return (
      <div className="card face">
        <img className="card-back-img" src={img} alt="" />
      </div>
    )
  }
  if (!d) return <div className="card face" />
  const arch = d.kind === 'arcana'
  return (
    <div className="card face back" style={vars(d)}>
      <div className="design">
        <Band h={80} w={230} color="#fff" x={6.96} y={0.87} />
        {d.backFooter && <p className="back-footer">{d.backFooter}</p>}
        <div className="back-labels">
          <p className="back-label">{d.backLabel}</p>
          {(d.backSubLabel || arch) && <div className="back-rule" />}
          {d.backSubLabel && <p className="back-label">{d.backSubLabel}</p>}
          {arch && <p className="back-label flipped">{d.backLabel}</p>}
        </div>
      </div>
    </div>
  )
}

// ---------- fronts ----------

function Front({ def, lib }: { def: CardDef; lib: CardLibrary }) {
  const d = lib.decks[def.deck]
  if (d.kind === 'arcana') return <ArchetypeFront def={def} d={d} />
  if (d.layout === 'fields') return <FieldsFront def={def} d={d} />
  const img = imageUrl(def.image)
  const bandH = d.nameSize === 'small' ? 153.24 : 126.22
  return (
    <div className="card face" style={vars(d)}>
      <div className="design">
        <div className="front-content">
          <Band h={bandH} color={d.mid} />
          {img && <img className="card-art" src={img} alt="" />}
          <div className="front-title">
            <p className="front-label">{d.cardLabel}</p>
            <p className={`front-name ${d.nameSize}`}>{def.nameLines}</p>
          </div>
          {(def.text ?? def.use) && <p className="front-text">{def.text ?? def.use}</p>}
          {def.note && <p className="front-text">{def.note}</p>}
        </div>
      </div>
    </div>
  )
}

function FieldsFront({ def, d }: { def: CardDef; d: DeckDef }) {
  return (
    <div className="card face" style={vars(d)}>
      <div className="design">
        <div className="front-content fields">
          <Band h={198.67} color={d.mid} />
          {(def.fields ?? []).map((f) => (
            <div key={f.label} className="field">
              <p className="field-label">{f.label}</p>
              <p className="field-value">{f.value}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------- archetype (character) cards: two halves, the lower one upside down ----------

/** "The Fool" → ["The", "Fool"], "Wheel of Fortune" → ["Wheel of", "Fortune"], "Strength" → ["", "Strength"]. */
export function splitName(name: string): [string, string] {
  const m = name.match(/^(The|.+ of)\s+(.+)$/)
  return m ? [m[1], m[2]] : ['', name]
}

function invertedPrefix(prefix: string) {
  if (!prefix) return 'Inverted'
  return prefix === 'The' ? 'The inverted' : `The inverted ${prefix}`
}

function ArchetypeHalf({ prefix, name, text, color, flipped }: { prefix: string; name: string; text?: string; color: string; flipped?: boolean }) {
  return (
    <div className="arch-half">
      {flipped ? <Band h={90} color={color} x={1.96} y={0.02} angle={170} /> : <Band h={90} color={color} x={-1.96} y={-0.52} />}
      <div className="arch-title">
        {prefix && <p className="front-label">{prefix}</p>}
        <p className="front-name large">{name}</p>
      </div>
      <p className="front-text">{text}</p>
    </div>
  )
}

function ArchetypeFront({ def, d }: { def: CardDef; d: DeckDef }) {
  const [prefix, name] = splitName(def.name)
  return (
    <div className="card face" style={vars(d)}>
      <div className="design arch">
        <ArchetypeHalf prefix={prefix} name={name} text={def.upright} color={d.mid} />
        <div className="arch-flip">
          <ArchetypeHalf prefix={invertedPrefix(prefix)} name={name} text={def.reversed} color={d.mid} flipped />
        </div>
      </div>
    </div>
  )
}

/** An archetype once it's settled as upright or inverted. */
function SingleArchetype({ def, d, reversed }: { def: CardDef; d: DeckDef; reversed: boolean }) {
  const [prefix, name] = splitName(def.name)
  const label = reversed ? invertedPrefix(prefix) : prefix
  return (
    <div className="card face" style={vars(d)}>
      <div className="design">
        <div className="front-content">
          <Band h={126.22} color={d.mid} />
          <div className="front-title">
            {label && <p className="front-label">{label}</p>}
            <p className="front-name large">{name}</p>
          </div>
          <p className="front-text">{reversed ? def.reversed : def.upright}</p>
        </div>
      </div>
    </div>
  )
}

// ---------- the Thread card ----------

function Stroke({ x, y, angle, flip }: { x: number; y: number; angle: number; flip?: boolean }) {
  return (
    <Brush
      kind="thread"
      className="thread-stroke"
      style={{
        left: `calc(50% + ${x}px)`,
        top: `calc(50% + ${y}px)`,
        transform: `translate(-50%, -50%) rotate(${angle}deg)${flip ? ' scaleY(-1)' : ''}`,
      }}
    />
  )
}

/** One side of a Thread card: four prompts round the edges, the deck name in the middle. */
export function ThreadCard({ thread, side = 0, width, topText }: { thread: ThreadDef; side?: number; width: number; topText?: string }) {
  const [top, left, right, bottom] = thread.sides[side % thread.sides.length] ?? []
  const scale = width / BASE_W
  return (
    <div className="card-box" style={{ width, height: BASE_H * scale }}>
      <div className="card-scale" style={{ transform: `scale(${scale})` }}>
        <div className="card face thread-card" style={{ ['--ink' as string]: thread.dark, ['--dark' as string]: thread.dark }}>
          <div className="design">
            {side % 2 === 0 ? (
              <>
                <Stroke x={-1.96} y={0.25} angle={-10} />
                <Stroke x={-2.18} y={-112.85} angle={10} />
                <Stroke x={-2.18} y={113.14} angle={-170} />
              </>
            ) : (
              <>
                <Stroke x={-2.18} y={0.25} angle={-170} flip />
                <Stroke x={-1.96} y={-112.85} angle={170} flip />
                <Stroke x={-1.96} y={113.14} angle={-10} flip />
              </>
            )}
            <div className="thread-layout">
              <p className="thread-prompt">{topText ?? top}</p>
              <div className="thread-middle">
                <p className="thread-prompt side left">{left}</p>
                <p className="back-label">{thread.label}</p>
                <p className="thread-prompt side right">{right}</p>
              </div>
              <p className="thread-prompt">{bottom}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
