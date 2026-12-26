import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { CardLibrary } from '../game/cards'
import {
  CH,
  CW,
  REGIONS,
  SLOTS,
  STORYLINE,
  TABLE_H,
  TABLE_W,
  deckStripPiles,
  pilePosition,
  playerZoneRect,
  threadSupplyPosition,
} from '../game/layout'
import { activePlayer, blockingThreads, cardsInZone, childrenOf, isCharacter, pileLabel, type Dest } from '../game/reducer'
import type { CardState, GameState, Thread } from '../game/state'
import { CardFace } from './CardFace'
import { useGame } from './GameContext'

const STRIP = 30

type Drag =
  | { kind: 'card'; id: string; ox: number; oy: number; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }
  | { kind: 'pile'; pile: string; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }
  | { kind: 'thread'; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }
  | { kind: 'pan'; sx: number; sy: number; tx0: number; ty0: number; moved: boolean }

const inside = (x: number, y: number, rx: number, ry: number, rw: number, rh: number) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh

/** Absolute virtual position of a card that sits in a zone (not tucked, not in a pile). */
export function rootPosition(s: GameState, c: CardState, storyOrder: string[]): { x: number; y: number } | null {
  if (c.loc.t !== 'zone') return null
  const { zone, x, y } = c.loc
  if (zone === 'table') return { x, y }
  if (zone in SLOTS) return { x: SLOTS[zone].x, y: SLOTS[zone].y }
  if (zone === 'storyline') {
    const i = storyOrder.indexOf(c.id)
    return { x: STORYLINE.x + Math.max(0, i) * STORYLINE.step, y: STORYLINE.y }
  }
  if (zone.startsWith('player:')) {
    const p = s.players[zone.slice(7)]
    if (!p) return null
    const r = playerZoneRect(p.seat)
    return { x: r.x + x, y: r.y + y }
  }
  return { x, y }
}

function storyOrderOf(s: GameState) {
  return cardsInZone(s, 'storyline')
    .sort((a, b) => (a.loc.t === 'zone' && b.loc.t === 'zone' ? a.loc.x - b.loc.x : 0))
    .map((c) => c.id)
}

export function Table() {
  const g = useGame()
  const { s, lib, ui, setUi, dispatch } = g
  const vpRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ scale: 0.4, tx: 0, ty: 0 })
  const viewRef = useRef(view)
  viewRef.current = view
  const dragRef = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)

  const storyOrder = storyOrderOf(s)
  const roots = Object.values(s.cards)
    .filter((c) => c.loc.t === 'zone')
    .sort((a, b) => a.z - b.z)

  const fit = useCallback(() => {
    const el = vpRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const sc = Math.min(r.width / (TABLE_W + 40), r.height / (TABLE_H + 40))
    setView({ scale: sc, tx: (r.width - TABLE_W * sc) / 2, ty: (r.height - TABLE_H * sc) / 2 })
  }, [])

  useLayoutEffect(() => {
    fit()
  }, [fit])

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = vpRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = cx ?? r.left + r.width / 2
    const py = cy ?? r.top + r.height / 2
    setView((v) => {
      const scale = Math.min(2.5, Math.max(0.15, v.scale * factor))
      const k = scale / v.scale
      return { scale, tx: px - r.left - (px - r.left - v.tx) * k, ty: py - r.top - (py - r.top - v.ty) * k }
    })
  }, [])

  useEffect(() => {
    const el = vpRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY)
      else setView((v) => ({ ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const toVirtual = (cx: number, cy: number) => {
    const r = vpRef.current!.getBoundingClientRect()
    const v = viewRef.current
    return { x: (cx - r.left - v.tx) / v.scale, y: (cy - r.top - v.ty) / v.scale }
  }

  // ---------- hit testing ----------

  const cardAt = (px: number, py: number, exclude?: string): CardState | null => {
    for (let i = roots.length - 1; i >= 0; i--) {
      const c = roots[i]
      if (c.id === exclude) continue
      const pos = rootPosition(s, c, storyOrder)
      if (!pos) continue
      const h = CH + childrenOf(s, c.id).length * STRIP
      if (inside(px, py, pos.x, pos.y, CW, h)) return c
    }
    return null
  }

  const hitTest = (px: number, py: number, left: number, top: number, exclude?: string, allowPile = true): Dest => {
    if (allowPile) {
      for (const pile of [...deckStripPiles(lib), 'scenePile']) {
        const p = pilePosition(lib, pile)
        if (inside(px, py, p.x, p.y, CW, CH)) return { t: 'pile', pile, where: 'top' }
      }
    }
    const under = cardAt(px, py, exclude)
    // Scenes dropped on a Scene in the story area go into that spot rather than being tucked.
    const sceneOnScene =
      under && exclude && lib.decks[s.cards[exclude]?.deck]?.kind === 'scene' && under.loc.t === 'zone' && ['current', 'coming', 'outcome', 'storyline'].includes(under.loc.zone)
    if (under && !sceneOnScene) return { t: 'tuck', parent: under.id }
    for (const [k, sl] of Object.entries(SLOTS)) {
      if (inside(px, py, sl.x - 15, sl.y - 25, CW + 30, CH + 50)) return { t: 'zone', zone: k, x: 0, y: 0 }
    }
    if (inside(px, py, STORYLINE.x - 20, STORYLINE.y - 30, STORYLINE.step * 6 + 20, CH + 60)) {
      const others = storyOrder.filter((id) => id !== exclude)
      const keyOf = (id: string) => {
        const l = s.cards[id].loc
        return l.t === 'zone' ? l.x : 0
      }
      const idx = Math.max(0, Math.min(others.length, Math.round((left - STORYLINE.x) / STORYLINE.step)))
      const key =
        others.length === 0
          ? 1000
          : idx === 0
            ? keyOf(others[0]) - 500
            : idx >= others.length
              ? keyOf(others[others.length - 1]) + 1000
              : (keyOf(others[idx - 1]) + keyOf(others[idx])) / 2
      return { t: 'zone', zone: 'storyline', x: key, y: 0 }
    }
    for (const pid of s.order) {
      const p = s.players[pid]
      if (!p) continue
      const r = playerZoneRect(p.seat)
      if (inside(px, py, r.x, r.y, r.w, r.h)) {
        return { t: 'zone', zone: `player:${pid}`, x: clamp(left - r.x, -40, r.w - CW + 40), y: clamp(top - r.y, 0, r.h - 60) }
      }
    }
    return { t: 'zone', zone: 'table', x: clamp(left, 0, TABLE_W - CW), y: clamp(top, 0, TABLE_H - 60) }
  }

  // ---------- pointer handling ----------

  const begin = (e: RPointerEvent, d: Drag) => {
    if (e.button !== 0) return
    e.stopPropagation()
    dragRef.current = d
    setDrag(d)
    vpRef.current?.setPointerCapture(e.pointerId)
    if (ui.menu) setUi({ menu: null })
  }

  const onCardDown = (e: RPointerEvent, c: CardState, pos: { x: number; y: number }) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'card', id: c.id, ox: v.x - pos.x, oy: v.y - pos.y, x: pos.x, y: pos.y, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }

  const onPileDown = (e: RPointerEvent, pile: string) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'pile', pile, x: v.x - CW / 2, y: v.y - CH / 3, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }

  const onSupplyDown = (e: RPointerEvent) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'thread', x: v.x, y: v.y, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }

  const onBgDown = (e: RPointerEvent) => {
    if (e.button !== 0) return
    const v = viewRef.current
    const d: Drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, tx0: v.tx, ty0: v.ty, moved: false }
    dragRef.current = d
    vpRef.current?.setPointerCapture(e.pointerId)
    if (ui.menu || ui.threadEdit) setUi({ menu: null, threadEdit: null })
  }

  const onMove = (e: RPointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dist = Math.hypot(e.clientX - d.sx, e.clientY - d.sy)
    if (d.kind === 'pan') {
      if (dist > 3) d.moved = true
      setView((v) => ({ ...v, tx: d.tx0 + e.clientX - d.sx, ty: d.ty0 + e.clientY - d.sy }))
      return
    }
    if (!d.moved && dist < 5) return
    d.moved = true
    const v = toVirtual(e.clientX, e.clientY)
    let next: Drag
    if (d.kind === 'card') {
      const x = v.x - d.ox
      const y = v.y - d.oy
      next = { ...d, x, y, px: v.x, py: v.y, target: hitTest(v.x, v.y, x, y, d.id) }
    } else if (d.kind === 'pile') {
      const x = v.x - CW / 2
      const y = v.y - CH / 3
      next = { ...d, x, y, px: v.x, py: v.y, target: hitTest(v.x, v.y, x, y, undefined, false) }
    } else {
      const c = cardAt(v.x, v.y)
      next = { ...d, x: v.x, y: v.y, px: v.x, py: v.y, target: c ? { t: 'tuck', parent: c.id } : null }
    }
    dragRef.current = next
    setDrag(next)
  }

  const onUp = (e: RPointerEvent) => {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d) return
    if (d.kind === 'pan') {
      if (!d.moved) setUi({ selected: null, menu: null })
      return
    }
    if (!d.moved) {
      onClickThing(d, e.clientX, e.clientY)
      return
    }
    if (d.kind === 'card' && d.target) {
      // Dropping a card back onto its own spot is a no-op.
      dispatch({ type: 'move', card: d.id, to: d.target })
    } else if (d.kind === 'pile' && d.target) {
      dispatch({ type: 'draw', pile: d.pile, to: d.target })
    } else if (d.kind === 'thread' && d.target?.t === 'tuck') {
      const card = d.target.parent
      const pos = rootOf(card)
      const edge = pos && d.py > pos.y + CH / 2 && isCharacter(s, lib, card) ? 'bottom' : 'top'
      setUi({ threadEdit: { mode: 'new', card, edge, x: e.clientX, y: e.clientY } })
    }
  }

  const rootOf = (id: string) => {
    const c = s.cards[id]
    return c ? rootPosition(s, c, storyOrder) : null
  }

  const onClickThing = (d: Drag, cx: number, cy: number) => {
    if (d.kind === 'card') {
      const pick = ui.pick
      if (pick?.kind === 'tuck') {
        if (pick.card !== d.id) dispatch({ type: 'move', card: pick.card, to: { t: 'tuck', parent: d.id } })
        setUi({ pick: null })
      } else if (pick?.kind === 'drawUnder') {
        dispatch({ type: 'draw', pile: pick.pile, to: { t: 'tuck', parent: d.id }, fall: pick.fall })
        setUi({ pick: null })
      } else if (pick?.kind === 'thread') {
        setUi({ pick: null, threadEdit: { mode: 'new', card: d.id, edge: 'top', x: cx, y: cy } })
      } else {
        setUi({ selected: d.id, menu: null })
      }
    } else if (d.kind === 'pile') {
      setUi({ menu: { kind: 'pile', pile: d.pile, x: cx, y: cy }, pick: null })
    } else if (d.kind === 'thread') {
      setUi({ pick: { kind: 'thread' } })
    }
  }

  const openCardMenu = (e: React.MouseEvent, id: string) => {
    e.preventDefault()
    e.stopPropagation()
    setUi({ menu: { kind: 'card', id, x: e.clientX, y: e.clientY }, selected: id })
  }

  const dragTargetParent = drag && 'target' in drag && drag.target?.t === 'tuck' ? drag.target.parent : null
  const dragTargetPile = drag && 'target' in drag && drag.target?.t === 'pile' ? drag.target.pile : null
  const dragTargetZone = drag && 'target' in drag && drag.target?.t === 'zone' ? drag.target.zone : null
  const active = activePlayer(s)
  const blocking = new Set(blockingThreads(s, lib).map((t) => t.id))

  return (
    <div
      className={`viewport${ui.pick ? ' picking' : ''}${drag?.kind === 'pan' ? ' panning' : ''}`}
      ref={vpRef}
      onPointerDown={onBgDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        dragRef.current = null
        setDrag(null)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="world" style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`, width: TABLE_W, height: TABLE_H }}>
        <Regions s={s} active={active} dropZone={dragTargetZone} />

        {[...deckStripPiles(lib), 'scenePile'].map((pile) => (
          <Pile key={pile} lib={lib} s={s} pile={pile} highlight={dragTargetPile === pile} onPointerDown={(e) => onPileDown(e, pile)} />
        ))}
        <ThreadSupply lib={lib} onPointerDown={onSupplyDown} />

        {roots.map((c) => {
          const isDragged = drag?.kind === 'card' && drag.id === c.id && drag.moved
          const pos = isDragged ? { x: drag.x, y: drag.y } : rootPosition(s, c, storyOrder)
          if (!pos) return null
          return (
            <Stack
              key={c.id}
              card={c}
              x={pos.x}
              y={pos.y}
              dragging={isDragged}
              dropTarget={dragTargetParent === c.id}
              selected={ui.selected === c.id}
              blocking={blocking}
              onDown={(e, id, p) => onCardDown(e, s.cards[id], p ?? pos)}
              onMenu={openCardMenu}
            />
          )
        })}

        {/* Untucking: dragging a tucked strip out shows the card under the pointer */}
        {drag?.kind === 'card' && drag.moved && s.cards[drag.id]?.loc.t === 'tuck' && (
          <div className="ghost" style={{ left: drag.x, top: drag.y }}>
            <CardFace lib={lib} cardId={drag.id} deck={s.cards[drag.id].deck} faceUp={s.cards[drag.id].faceUp} reversed={s.cards[drag.id].reversed} width={CW} />
          </div>
        )}
        {drag?.kind === 'pile' && drag.moved && (s.piles[drag.pile]?.length ?? 0) > 0 && (
          <div className="ghost" style={{ left: drag.x, top: drag.y }}>
            <CardFace lib={lib} cardId={s.piles[drag.pile].at(-1)!} deck={s.cards[s.piles[drag.pile].at(-1)!].deck} faceUp={false} width={CW} />
          </div>
        )}
        {drag?.kind === 'thread' && drag.moved && (
          <div className="ghost thread-ghost" style={{ left: drag.x - 30, top: drag.y - 12, background: lib.thread.bg, color: lib.thread.fg }}>
            Thread
          </div>
        )}
      </div>

      {ui.pick && (
        <div className="pick-banner">
          {ui.pick.kind === 'tuck' && 'Click the card to tuck it under.'}
          {ui.pick.kind === 'drawUnder' && `Click a card to draw ${pileLabel(lib, ui.pick.pile)} under it.`}
          {ui.pick.kind === 'thread' && 'Click a card to place a Thread on it.'}
          <button onClick={() => setUi({ pick: null })}>Cancel (Esc)</button>
        </div>
      )}
      {drag && 'target' in drag && drag.moved && drag.target && (
        <div className="drop-hint">{describeDrop(g, drag)}</div>
      )}

      <div className="zoom-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button onClick={() => zoomAt(1 / 1.2)} title="Zoom out">−</button>
        <button onClick={fit} title="Fit the whole table">Fit</button>
        <button onClick={() => zoomAt(1.2)} title="Zoom in">+</button>
        <span className="zoom-tip">Scroll to pan · ⌘/Ctrl + scroll or pinch to zoom · drag the background to move around</span>
      </div>
    </div>
  )
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

function describeDrop(g: ReturnType<typeof useGame>, d: Drag): string {
  if (!('target' in d) || !d.target) return ''
  const { s, lib } = g
  const t = d.target
  if (d.kind === 'thread') return t.t === 'tuck' ? `Place a Thread on ${lib.cards[t.parent]?.name}` : ''
  const verb = d.kind === 'pile' ? 'Draw to' : 'Move to'
  switch (t.t) {
    case 'pile':
      return `Put on top of the ${pileLabel(lib, t.pile)}`
    case 'tuck':
      return `${d.kind === 'pile' ? 'Draw and tuck' : 'Tuck'} under ${s.cards[t.parent]?.faceUp ? lib.cards[t.parent]?.name : 'a face-down card'}`
    case 'zone': {
      if (t.zone.startsWith('player:')) return `${verb} ${s.players[t.zone.slice(7)]?.name}'s area`
      if (t.zone in SLOTS) return `${verb} ${SLOTS[t.zone].label}`
      if (t.zone === 'storyline') return `${verb} the story line`
      return `${verb} the table`
    }
    default:
      return ''
  }
}

// ---------- pieces ----------

function Regions({ s, active, dropZone }: { s: GameState; active: string | null; dropZone: string | null }) {
  const { lib } = useGame()
  return (
    <>
      <Region r={REGIONS.decks} label="Decks" />
      <Region r={REGIONS.story} label="The story" />
      <Region r={REGIONS.cast} label="Cast" />
      <Region r={REGIONS.table} label="The table" className={dropZone === 'table' ? 'drop-zone' : ''} />
      {Object.entries(SLOTS).map(([k, sl]) => {
        const cast = k === 'villain' ? lib.cast.find((c) => c.id === 'cast-villain') : k === 'thing' ? lib.cast.find((c) => c.id === 'cast-thing') : null
        return (
          <div key={k} className={`slot${dropZone === k ? ' drop-zone' : ''}`} style={{ left: sl.x, top: sl.y, width: CW, height: CH, ...(cast ? { borderColor: cast.fg } : null) }} title={cast?.text}>
            <div className="slot-label">{sl.label}</div>
            {cast && <div className="slot-text">{cast.text}</div>}
          </div>
        )
      })}
      <div className={`storyline${dropZone === 'storyline' ? ' drop-zone' : ''}`} style={{ left: STORYLINE.x - 10, top: STORYLINE.y - 10, width: STORYLINE.step * 6 + 0, height: CH + 20 }}>
        <div className="slot-label">{STORYLINE.label}</div>
      </div>
      {s.order.map((pid) => {
        const p = s.players[pid]
        if (!p) return null
        const r = playerZoneRect(p.seat)
        const mine = s.collected.filter((t) => t.closedBy === pid)
        return (
          <div
            key={pid}
            className={`player-zone${active === pid ? ' is-active' : ''}${dropZone === `player:${pid}` ? ' drop-zone' : ''}`}
            style={{ left: r.x, top: r.y, width: r.w, height: r.h, ['--pc' as string]: p.color }}
          >
            <div className="pz-header" onPointerDown={(e) => e.stopPropagation()}>
              <span className="pz-dot" />
              <span className="pz-name">{p.name}</span>
              {active === pid && <span className="pz-turn">Their turn</span>}
              <span className="pz-threads" style={{ background: lib.thread.bg, color: lib.thread.fg }}>
                {mine.length} Thread{mine.length === 1 ? '' : 's'} collected
                {mine.length > 0 && (
                  <span className="pz-threads-list">
                    {mine.map((t, i) => (
                      <span key={i}>
                        <b>{t.word ?? '?'}</b> {t.text || <i>(no text)</i>} <em>— {t.cardName}</em>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </div>
          </div>
        )
      })}
    </>
  )
}

function Region({ r, label, className = '' }: { r: { x: number; y: number; w: number; h: number }; label: string; className?: string }) {
  return (
    <div className={`region ${className}`} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
      <div className="region-label">{label}</div>
    </div>
  )
}

function Pile({ lib, s, pile, highlight, onPointerDown }: { lib: CardLibrary; s: GameState; pile: string; highlight: boolean; onPointerDown: (e: RPointerEvent) => void }) {
  const ids = s.piles[pile] ?? []
  const pos = pilePosition(lib, pile)
  const top = ids[ids.length - 1]
  const layers = Math.min(4, Math.ceil(ids.length / 6))
  return (
    <div className={`pile${highlight ? ' drop-target' : ''}`} style={{ left: pos.x, top: pos.y }} onPointerDown={onPointerDown} title="Drag to draw · click for options">
      {top ? (
        <>
          {Array.from({ length: layers }, (_, i) => (
            <div key={i} className="pile-layer" style={{ top: (layers - i) * 2, left: (layers - i) * 2, background: lib.decks[s.cards[top].deck]?.fg }} />
          ))}
          <CardFace lib={lib} cardId={top} deck={s.cards[top].deck} faceUp={false} width={CW} />
        </>
      ) : (
        <div className="pile-empty" style={{ width: CW, height: CH }}>
          empty
        </div>
      )}
      <div className="pile-label">
        {pileLabel(lib, pile)} <b>{ids.length}</b>
      </div>
    </div>
  )
}

function ThreadSupply({ lib, onPointerDown }: { lib: CardLibrary; onPointerDown: (e: RPointerEvent) => void }) {
  const pos = threadSupplyPosition(lib)
  return (
    <div className="thread-supply" style={{ left: pos.x, top: pos.y, width: CW }} onPointerDown={onPointerDown} title="Drag a Thread onto a card, or click then click a card">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="supply-token" style={{ background: lib.thread.bg, color: lib.thread.fg, borderColor: lib.thread.fg, top: 20 + i * 34, transform: `rotate(${(i - 1.5) * 4}deg)` }}>
          {lib.thread.questionWords[i % lib.thread.questionWords.length]}
        </div>
      ))}
      <div className="pile-label" style={{ top: CH + 6 }}>
        Threads <b>∞</b>
      </div>
    </div>
  )
}

interface StackProps {
  card: CardState
  x: number
  y: number
  dragging: boolean
  dropTarget: boolean
  selected: boolean
  blocking: Set<string>
  onDown: (e: RPointerEvent, id: string, pos?: { x: number; y: number }) => void
  onMenu: (e: React.MouseEvent, id: string) => void
}

const Stack = memo(function Stack({ card, x, y, dragging, dropTarget, selected, blocking, onDown, onMenu }: StackProps) {
  const g = useGame()
  const { s, lib, setUi } = g
  const kids = childrenOf(s, card.id)
  const threads = Object.values(s.threads).filter((t) => t.card === card.id)
  const top = threads.filter((t) => t.edge === 'top')
  const bottom = threads.filter((t) => t.edge === 'bottom')
  const bottomY = CH + kids.length * STRIP + 2
  const hover = (id: string | null) => setUi({ hover: id })
  return (
    <div
      className={`stack${dragging ? ' dragging' : ''}${dropTarget ? ' drop-target' : ''}${selected ? ' selected' : ''}`}
      style={{ left: x, top: y, zIndex: dragging ? 100000 : card.z + 10 }}
      onPointerEnter={() => hover(card.id)}
      onPointerLeave={() => hover(null)}
    >
      {kids.map((kid, i) => {
        const kc = s.cards[kid]
        const d = lib.decks[kc.deck]
        const kt = Object.values(s.threads).filter((t) => t.card === kid)
        return (
          <div
            key={kid}
            className="strip"
            style={{ top: CH - 8 + i * STRIP, height: STRIP + 8, background: kc.faceUp ? d?.bg : d?.fg, color: kc.faceUp ? d?.fg : d?.bg, borderColor: d?.fg }}
            onPointerDown={(e) => onDown(e, kid, { x, y: y + CH - 8 + i * STRIP })}
            onPointerEnter={(e) => {
              e.stopPropagation()
              hover(kid)
            }}
            onPointerLeave={() => hover(card.id)}
            onContextMenu={(e) => onMenu(e, kid)}
            onDoubleClick={() => setUi({ dialog: { kind: 'bigCard', id: kid } })}
          >
            <span className="strip-deck">{kc.faceUp ? d?.label : ''}</span>
            <span className="strip-name">{kc.faceUp ? lib.cards[kid]?.name : d?.label}</span>
            {kt.map((t) => (
              <ThreadTab key={t.id} t={t} className="strip-tab" style={{}} blocking={false} />
            ))}
          </div>
        )
      })}
      <div
        className="stack-card"
        onPointerDown={(e) => onDown(e, card.id)}
        onContextMenu={(e) => onMenu(e, card.id)}
        onDoubleClick={() => setUi({ dialog: { kind: 'bigCard', id: card.id } })}
      >
        <CardFace lib={lib} cardId={card.id} deck={card.deck} faceUp={card.faceUp} reversed={card.reversed} width={CW} />
      </div>
      <TabRow threads={top} y={-24} blocking={blocking} />
      <TabRow threads={bottom} y={bottomY} blocking={blocking} />
    </div>
  )
})

function TabRow({ threads, y, blocking }: { threads: Thread[]; y: number; blocking: Set<string> }) {
  if (!threads.length) return null
  const w = Math.min(58, (CW + 30) / threads.length)
  return (
    <div className="tab-row" style={{ top: y, left: CW / 2 - (w * threads.length) / 2, width: w * threads.length }}>
      {threads.map((t) => (
        <ThreadTab key={t.id} t={t} style={{ width: w - 2 }} blocking={blocking.has(t.id)} />
      ))}
    </div>
  )
}

function ThreadTab({ t, style, blocking, className = '' }: { t: Thread; style: React.CSSProperties; blocking: boolean; className?: string }) {
  const { s, lib, setUi } = useGame()
  const opener = t.openedBy ? s.players[t.openedBy] : null
  return (
    <div
      className={`thread-tab ${className}${blocking ? ' blocking' : ''}${t.openedTurn === s.turn ? ' fresh' : ''}`}
      style={{ ...style, background: lib.thread.bg, color: lib.thread.fg, borderColor: opener?.color ?? lib.thread.fg }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        setUi({ threadEdit: { mode: 'edit', id: t.id, x: e.clientX, y: e.clientY } })
      }}
    >
      {t.word ?? '?'}
      <span className="tip">
        <b>{[t.word, t.text].filter(Boolean).join(' ') || 'Open Thread'}</b>
        <br />
        Opened by {opener?.name ?? 'someone'} on turn {t.openedTurn}
        {blocking && (
          <>
            <br />
            Blocking the Current Scene
          </>
        )}
        <br />
        <i>Click to edit or close</i>
      </span>
    </div>
  )
}
