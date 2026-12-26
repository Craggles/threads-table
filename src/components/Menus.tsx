import { useLayoutEffect, useRef, useState } from 'react'
import { activePlayer } from '../game/reducer'
import { cardActions, type MenuItem } from './cardActions'
import { useGame } from './GameContext'

/** Keeps a fixed-position popup inside the window. */
export function usePlace(x: number, y: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) })
  }, [x, y])
  return { ref, pos }
}

export function Menus() {
  const g = useGame()
  const { ui, setUi } = g
  if (!ui.menu) return null
  const m = ui.menu
  let items: MenuItem[] = []
  let title = ''
  if (m.kind === 'card') {
    items = cardActions(g, m.id, { x: m.x, y: m.y })
    title = g.s.cards[m.id]?.faceUp ? (g.lib.cards[m.id]?.name ?? '') : 'Face-down card'
  } else if (m.kind === 'pile') {
    ;({ items, title } = pileItems(g, m.pile))
  } else {
    ;({ items, title } = playerItems(g, m.pid))
  }
  return (
    <>
      <div className="menu-scrim" onPointerDown={() => setUi({ menu: null })} onContextMenu={(e) => (e.preventDefault(), setUi({ menu: null }))} />
      <MenuBox x={m.x} y={m.y} title={title} items={items} onDone={() => setUi({ menu: null })} />
    </>
  )
}

function MenuBox({ x, y, title, items, onDone }: { x: number; y: number; title: string; items: MenuItem[]; onDone: () => void }) {
  const { ref, pos } = usePlace(x, y)
  const [sub, setSub] = useState<string | null>(null)
  // Open submenus upwards/leftwards when there's no room below/right.
  const subStyle = {
    ...(pos.top > window.innerHeight * 0.45 ? { top: 'auto', bottom: -5 } : null),
    ...(pos.left > window.innerWidth - 480 ? { left: 'auto', right: '100%' } : null),
  }
  return (
    <div className="menu" ref={ref} style={pos}>
      {title && <div className="menu-title">{title}</div>}
      {items.map((it) =>
        it.children ? (
          <div key={it.label} className="menu-group" onMouseEnter={() => setSub(it.label)}>
            <button className="menu-item" onClick={() => setSub(sub === it.label ? null : it.label)}>
              {it.label} <span className="caret">▸</span>
            </button>
            {sub === it.label && (
              <div className="submenu" style={subStyle}>
                {it.children.map((ch) => (
                  <button
                    key={ch.label}
                    className="menu-item"
                    onClick={() => {
                      ch.run?.()
                      onDone()
                    }}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            key={it.label}
            className={`menu-item${it.danger ? ' danger' : ''}`}
            onMouseEnter={() => setSub(null)}
            onClick={() => {
              it.run?.()
              if (!it.children) onDone()
            }}
          >
            {it.label}
            {it.hint && <kbd>{it.hint}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}

function pileItems(g: ReturnType<typeof useGame>, pile: string) {
  const { s, lib, dispatch, setUi, me } = g
  const deck = lib.decks[pile]
  const n = s.piles[pile]?.length ?? 0
  const title = `${pile === 'scenePile' ? 'Scene pile' : pile === 'discard' ? 'Discard pile' : deck?.label} (${n})`
  const active = activePlayer(s)
  const items: MenuItem[] = []
  if (n) {
    items.push({ label: 'Draw to my area', run: () => dispatch({ type: 'draw', pile, to: { t: 'player', pid: me } }) })
    if (active && active !== me) items.push({ label: `Draw to ${s.players[active]?.name}'s area`, run: () => dispatch({ type: 'draw', pile, to: { t: 'player', pid: active } }) })
    items.push(
      { label: 'Draw to the table', run: () => dispatch({ type: 'draw', pile, to: { t: 'table' } }) },
      { label: 'Draw face down to the table', run: () => dispatch({ type: 'draw', pile, to: { t: 'table' }, faceDown: true }) },
      { label: 'Draw and tuck under a card…', run: () => setUi({ pick: { kind: 'drawUnder', pile } }) },
    )
    if (deck?.reversible) {
      items.push({ label: 'Draw as it falls (random way up) to the table', run: () => dispatch({ type: 'draw', pile, to: { t: 'table' }, fall: true }) })
    }
    if (pile === 'scenePile' || deck?.kind === 'scene') {
      items.push(
        { label: 'Draw to Current', run: () => dispatch({ type: 'draw', pile, to: { t: 'zone', zone: 'current', x: 0, y: 0 } }) },
        { label: 'Draw to Coming up', run: () => dispatch({ type: 'draw', pile, to: { t: 'zone', zone: 'coming', x: 0, y: 0 } }) },
      )
    }
    items.push({ label: 'Take a specific card…', run: () => setUi({ dialog: { kind: 'pickCard', pile } }) })
    items.push({ label: 'Shuffle', run: () => dispatch({ type: 'shuffle', pile }) })
  } else {
    items.push({ label: 'This pile is empty' })
  }
  return { items, title }
}

function playerItems(g: ReturnType<typeof useGame>, pid: string) {
  const { s, dispatch, setUi, me } = g
  const p = s.players[pid]
  const i = s.order.indexOf(pid)
  const move = (d: number) => {
    const order = [...s.order]
    const j = i + d
    if (j < 0 || j >= order.length) return
    ;[order[i], order[j]] = [order[j], order[i]]
    dispatch({ type: 'setOrder', order })
  }
  const items: MenuItem[] = [
    { label: `Make it ${p?.name}'s turn`, run: () => dispatch({ type: 'setActive', id: pid }) },
    { label: 'Move earlier in the order', run: () => move(-1) },
    { label: 'Move later in the order', run: () => move(1) },
  ]
  if (pid === me) items.push({ label: 'Change my name or colour', run: () => setUi({ dialog: { kind: 'profile' } }) })
  items.push({ label: `Remove ${p?.name} from the table`, danger: true, run: () => confirm(`Remove ${p?.name}? Their cards move to the table.`) && dispatch({ type: 'removePlayer', id: pid }) })
  return { items, title: p?.name ?? '' }
}
