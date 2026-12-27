import { PLAYER_COLORS, type Player } from '../game/state'
import { tell } from './Tell'

/** Pick a colour. Ones other players have show their initial. */
export function ColorRow({ value, others, onPick }: { value: string; others: Player[]; onPick: (c: string) => void }) {
  // With more players than colours, they have to share.
  const allTaken = PLAYER_COLORS.every((c) => others.some((p) => p.color === c))
  return (
    <div className="color-row">
      {PLAYER_COLORS.map((c) => {
        const owner = others.find((p) => p.color === c)
        return (
          <button
            key={c}
            className={`swatch${c === value ? ' on' : ''}`}
            style={{ background: c }}
            onClick={(e) => (owner && !allTaken ? tell(e.currentTarget, `${owner.name} has this colour. Pick another one.`) : onPick(c))}
            aria-label={owner ? `${c}, taken by ${owner.name}` : c}
          >
            {owner?.name[0]}
          </button>
        )
      })}
    </div>
  )
}
