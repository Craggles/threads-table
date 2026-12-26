import type { CSSProperties } from 'react'
import { imageUrl, type CardDef, type CardLibrary } from '../game/cards'

// Cards are designed at BASE size and scaled, so the table, the inspector and the big view all match.
export const BASE_W = 240
export const BASE_H = 412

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
  return (
    <div className="card card-back" style={{ background: d?.fg ?? '#444', color: d?.bg ?? '#eee' }}>
      {img ? (
        <img className="card-back-img" src={img} alt="" />
      ) : (
        <div className="card-back-inner" style={{ borderColor: d?.bg }}>
          <div className="back-star">✦</div>
          <div className="back-label">{d?.label ?? deck}</div>
          <div className="back-star">✦</div>
        </div>
      )}
    </div>
  )
}

function Front({ def, lib }: { def: CardDef; lib: CardLibrary }) {
  const d = lib.decks[def.deck]
  const img = imageUrl(def.image)
  const colors = { background: d.bg, color: d.fg, borderColor: d.fg }
  if (d.kind === 'arcana') {
    return (
      <div className="card card-arcana" style={colors}>
        <div className="arc-half">
          <div className="deck-label">{d.label} · upright</div>
          <div className="arc-text">{def.upright}</div>
        </div>
        <div className="arc-middle">
          {img && <img className="card-art arc-art" src={img} alt="" />}
          <div className="card-name arc-name">{def.name}</div>
        </div>
        <div className="arc-half arc-reversed">
          <div className="deck-label">{d.label} · reversed</div>
          <div className="arc-text">{def.reversed}</div>
        </div>
      </div>
    )
  }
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
