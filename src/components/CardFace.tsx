import type { CSSProperties } from 'react'
import { imageUrl, onMid, type CardDef, type CardLibrary } from '../game/cards'

// Cards are designed at BASE size and scaled, so the table, the hover view and the big view all match.
export const BASE_W = 240
export const BASE_H = 336 // 5:7

interface Props {
  lib: CardLibrary
  cardId: string
  deck: string
  faceUp: boolean
  reversed?: boolean
  width: number
  style?: CSSProperties
}

export function CardFace({ lib, cardId, deck, faceUp, reversed, width, style }: Props) {
  const scale = width / BASE_W
  const def = lib.cards[cardId]
  return (
    <div className="card-box" style={{ width, height: BASE_H * scale, ...style }}>
      <div className="card-scale" style={{ transform: `scale(${scale})` }}>
        <div className={`card-turn${reversed ? ' is-reversed' : ''}`}>
          {faceUp && def ? <Front def={def} lib={lib} /> : <Back lib={lib} deck={deck} />}
        </div>
      </div>
    </div>
  )
}

export function Back({ lib, deck }: { lib: CardLibrary; deck: string }) {
  const d = lib.decks[deck]
  const img = imageUrl(d?.backImage)
  if (!img && d?.kind === 'arcana') return <ArchetypeBack label={d.backLabel ?? d.label} accent={d.mid} ink={d.dark} />
  return (
    <div className="card card-back" style={{ background: d?.mid ?? '#444', color: d ? onMid(d) : '#eee' }}>
      {img ? (
        <img className="card-back-img" src={img} alt="" />
      ) : (
        <div className="card-back-inner" style={{ borderColor: d?.light }}>
          <div className="back-star">✦</div>
          <div className="back-label">{d?.backLabel ?? d?.label ?? deck}</div>
          <div className="back-star">✦</div>
        </div>
      )}
    </div>
  )
}

function Front({ def, lib }: { def: CardDef; lib: CardLibrary }) {
  const d = lib.decks[def.deck]
  const img = imageUrl(def.image)
  if (d.kind === 'arcana') return <ArchetypeFront def={def} accent={d.mid} ink={d.dark} />
  const colors = { background: d.light, color: d.dark, borderColor: d.mid }
  const sub = def.suit ?? def.group
  return (
    <div className={`card card-${d.kind}`} style={colors}>
      <div className="deck-label">
        {d.kind === 'item' ? 'Item' : d.label}
        {sub ? ` · ${sub}` : ''}
      </div>
      <div className="card-name">{def.name}</div>
      {img && <img className="card-art" src={img} alt="" />}
      {d.kind === 'item' ? (
        <div className="card-text">
          {def.use && (
            <p>
              <b>Use:</b> {def.use}
            </p>
          )}
          {def.asks && (
            <p>
              <b>Asks:</b> {def.asks}
            </p>
          )}
        </div>
      ) : (
        <div className="card-text">{def.text}</div>
      )}
      {def.note && <div className="card-note">{def.note}</div>}
    </div>
  )
}

// ---------- archetype (character) cards ----------
// Laid out at the design's own size (180 × 252) inside the card, then scaled up to the card.

/** "The Fool" → ["The", "Fool"], "Wheel of Fortune" → ["Wheel of", "Fortune"], "Strength" → ["", "Strength"]. */
export function splitName(name: string): [string, string] {
  const m = name.match(/^(The|.+ of)\s+(.+)$/)
  return m ? [m[1], m[2]] : ['', name]
}

function invertedPrefix(prefix: string) {
  if (!prefix) return 'Inverted'
  return prefix === 'The' ? 'The inverted' : `The inverted ${prefix}`
}

function ArchetypeHalf({ prefix, name, text, flipped }: { prefix: string; name: string; text?: string; flipped?: boolean }) {
  return (
    <div className="arch-half">
      <div className={`arch-band${flipped ? ' flipped' : ''}`} />
      <div className="arch-title">
        {prefix && <p className="arch-prefix">{prefix}</p>}
        <p className="arch-name">{name}</p>
      </div>
      <p className="arch-text">{text}</p>
    </div>
  )
}

function ArchetypeFront({ def, accent, ink }: { def: CardDef; accent: string; ink: string }) {
  const [prefix, name] = splitName(def.name)
  return (
    <div className="card arch" style={{ ['--accent' as string]: accent, ['--ink' as string]: ink }}>
      <div className="arch-trim">
        <ArchetypeHalf prefix={prefix} name={name} text={def.upright} />
        <div className="arch-flip">
          <ArchetypeHalf prefix={invertedPrefix(prefix)} name={name} text={def.reversed} flipped />
        </div>
      </div>
    </div>
  )
}

function ArchetypeBack({ label, accent, ink }: { label: string; accent: string; ink: string }) {
  return (
    <div className="card arch arch-back" style={{ ['--accent' as string]: accent, ['--ink' as string]: ink }}>
      <div className="arch-trim">
        <div className="arch-back-band" />
        <div className="arch-back-labels">
          <p className="arch-back-label">{label}</p>
          <div className="arch-back-rule" />
          <p className="arch-back-label flipped">{label}</p>
        </div>
      </div>
    </div>
  )
}

/** The rough brush-stroke edge on the colour bands. Rendered once, used by every card. */
export function BrushFilter() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <filter id="brush" x="-5%" y="-25%" width="110%" height="150%">
        <feTurbulence type="fractalNoise" baseFrequency="0.35 0.03" numOctaves="3" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="9" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
