import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { onMid, type CardLibrary } from '../game/cards'
import {
  CH,
  CW,
  DRAWER,
  MORE_DECKS_BTN,
  PLAYER_ZONE,
  REGIONS,
  SCENE_PILE_POS,
  SLOTS,
  STORY,
  STORY_COLS,
  TABLE_H,
  TABLE_W,
  colX,
  drawerDecks,
  pilePlace,
  playerZoneRect,
  tableDecks,
  threadSupplyPlace,
} from '../game/layout'
import { activePlayer, blockingThreads, cascadeOf, characterOf, childrenOf, isCharacter, pileLabel, sceneAt, type Dest } from '../game/reducer'
import type { CardState, GameState, Thread } from '../game/state'
import { Brush } from './Brush'
import { CardFace, ThreadCard } from './CardFace'
import { useGame } from './GameContext'

const STRIP = 28
const HOVER_W = 270

type Drag =
  | { kind: 'card'; id: string; ox: number; oy: number; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }
  | { kind: 'pile'; pile: string; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }
  | { kind: 'thread'; x: number; y: number; px: number; py: number; moved: boolean; sx: number; sy: number; target: Dest | null }

const inside = (x: number, y: number, rx: number, ry: number, rw: number, rh: number) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh

/** Where a card that sits in a zone (not tucked, not in a pile) is drawn, and its stacking order. */
export function rootPosition(s: GameState, c: CardState): { x: number; y: number; z: number } | null {
  if (c.loc.t !== 'zone') return null
  const { zone, x, y } = c.loc
  if (zone === 'story') {
    if (y === 0) return { x: colX(x), y: STORY.sceneY, z: 5 }
    const i = cascadeOf(s, x).findIndex((k) => k.id === c.id)
    return { x: colX(x), y: STORY.cascadeY + Math.max(0, i) * STORY.cascadeStep, z: 10 + i }
  }
  if (zone in SLOTS) return { x: SLOTS[zone].x, y: SLOTS[zone].y, z: 5 }
  if (zone.startsWith('player:')) {
    const p = s.players[zone.slice(7)]
    if (!p) return null
    const r = playerZoneRect(p.seat)
    return { x: r.x + x, y: r.y + y, z: 5 }
  }
  return null
}

export function Table() {
  const g = useGame()
  const { s, lib, ui, setUi, dispatch } = g
  const vpRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ scale: 0.6, tx: 0, ty: 0 })
  const viewRef = useRef(view)
  viewRef.current = view
  const dragRef = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [enlarge, setEnlarge] = useState<{ id: string; rect: DOMRect } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const roots = Object.values(s.cards).filter((c) => c.loc.t === 'zone')

  // The table always fits the window: no panning or zooming.
  const fit = useCallback(() => {
    const el = vpRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const sc = Math.min((r.width - 16) / TABLE_W, (r.height - 12) / TABLE_H)
    setView({ scale: sc, tx: (r.width - TABLE_W * sc) / 2, ty: 6 })
  }, [])
  useLayoutEffect(() => {
    fit()
    const ro = new ResizeObserver(fit)
    if (vpRef.current) ro.observe(vpRef.current)
    return () => ro.disconnect()
  }, [fit])

  const toVirtual = (cx: number, cy: number) => {
    const r = vpRef.current!.getBoundingClientRect()
    const v = viewRef.current
    return { x: (cx - r.left - v.tx) / v.scale, y: (cy - r.top - v.ty) / v.scale }
  }

  // ---------- hover: enlarge the card in place after a short pause ----------

  const hoverOn = (id: string, el: HTMLElement) => {
    setUi({ hover: id })
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => {
      if (!dragRef.current) setEnlarge({ id, rect: el.getBoundingClientRect() })
    }, 280)
  }
  const hoverOff = () => {
    setUi({ hover: null })
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    setEnlarge(null)
  }
  useEffect(
    () => () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current)
    },
    [],
  )

  // ---------- hit testing ----------

  const stackHeight = (id: string) => CH + childrenOf(s, id).length * STRIP

  const cardAt = (px: number, py: number, exclude?: string): CardState | null => {
    let best: CardState | null = null
    let bestZ = -Infinity
    for (const c of roots) {
      if (c.id === exclude) continue
      const pos = rootPosition(s, c)
      if (!pos) continue
      if (inside(px, py, pos.x, pos.y, CW, stackHeight(c.id)) && pos.z >= bestZ) {
        best = c
        bestZ = pos.z
      }
    }
    return best
  }

  const visiblePiles = () => [...tableDecks(lib), 'scenePile', ...(ui.drawerOpen ? drawerDecks(lib) : [])]

  const storyDrop = (px: number, py: number, exclude?: string): Dest => {
    const col = Math.max(0, Math.min(STORY_COLS - 1, Math.round((px - CW / 2 - STORY.x0) / STORY.step)))
    if (py < STORY.sceneY + CH * 0.8) return { t: 'zone', zone: 'story', x: col, y: 0 }
    const others = cascadeOf(s, col).filter((c) => c.id !== exclude)
    const keyOf = (c: CardState) => (c.loc.t === 'zone' ? c.loc.y : 0)
    const idx = Math.max(0, Math.min(others.length, Math.floor((py - STORY.cascadeY) / STORY.cascadeStep + 0.5)))
    const key =
      others.length === 0
        ? 1
        : idx === 0
          ? keyOf(others[0]) / 2
          : idx >= others.length
            ? keyOf(others[others.length - 1]) + 1
            : (keyOf(others[idx - 1]) + keyOf(others[idx])) / 2
    return { t: 'zone', zone: 'story', x: col, y: key }
  }

  const hitTest = (px: number, py: number, exclude?: string, allowPile = true): Dest | null => {
    if (allowPile) {
      for (const pile of visiblePiles()) {
        const p = pilePlace(lib, pile, ui.drawerOpen)
        if (p && inside(px, py, p.x, p.y, CW * p.scale, CH * p.scale)) return { t: 'pile', pile, where: 'top' }
      }
    }
    const inStory = inside(px, py, REGIONS.story.x, REGIONS.story.y, SCENE_PILE_POS.x - 20 - REGIONS.story.x, REGIONS.story.h)
    // In the story, dropping places the card in that column rather than tucking it.
    if (inStory) return storyDrop(px, py, exclude)
    const under = cardAt(px, py, exclude)
    if (under) return { t: 'tuck', parent: under.id }
    for (const [k, sl] of Object.entries(SLOTS)) {
      if (inside(px, py, sl.x - 10, sl.y - 30, CW + 20, CH + 60)) return { t: 'zone', zone: k, x: 0, y: 0 }
    }
    for (const pid of s.order) {
      const p = s.players[pid]
      if (!p) continue
      const r = playerZoneRect(p.seat)
      if (inside(px, py, r.x, r.y, r.w, r.h)) return { t: 'player', pid }
    }
    return null
  }

  // ---------- pointer handling ----------

  const begin = (e: RPointerEvent, d: Drag) => {
    if (e.button !== 0) return
    e.stopPropagation()
    dragRef.current = d
    setDrag(d)
    vpRef.current?.setPointerCapture(e.pointerId)
    setEnlarge(null)
    if (ui.menu) setUi({ menu: null })
  }

  const onCardDown = (e: RPointerEvent, id: string, pos: { x: number; y: number }) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'card', id, ox: v.x - pos.x, oy: v.y - pos.y, x: pos.x, y: pos.y, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }
  const onPileDown = (e: RPointerEvent, pile: string) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'pile', pile, x: v.x - CW / 2, y: v.y - CH / 3, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }
  const onSupplyDown = (e: RPointerEvent) => {
    const v = toVirtual(e.clientX, e.clientY)
    begin(e, { kind: 'thread', x: v.x, y: v.y, px: v.x, py: v.y, moved: false, sx: e.clientX, sy: e.clientY, target: null })
  }

  const onMove = (e: RPointerEvent) => {
    const d = dragRef.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return
    if (!d.moved && d.kind === 'pile' && ui.drawerOpen) setUi({ drawerOpen: false })
    d.moved = true
    const v = toVirtual(e.clientX, e.clientY)
    let next: Drag
    if (d.kind === 'card') next = { ...d, x: v.x - d.ox, y: v.y - d.oy, px: v.x, py: v.y, target: hitTest(v.x, v.y, d.id) }
    else if (d.kind === 'pile') next = { ...d, x: v.x - CW / 2, y: v.y - CH / 3, px: v.x, py: v.y, target: hitTest(v.x, v.y, undefined, false) }
    else {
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
    if (!d.moved) return onClickThing(d, e.clientX, e.clientY)
    if (d.kind === 'card' && d.target) dispatch({ type: 'move', card: d.id, to: d.target })
    else if (d.kind === 'pile' && d.target) dispatch({ type: 'draw', pile: d.pile, to: d.target })
    else if (d.kind === 'thread' && d.target?.t === 'tuck') {
      const card = d.target.parent
      const c = s.cards[card]
      const pos = c ? rootPosition(s, c) : null
      const edge = pos && d.py > pos.y + CH / 2 && isCharacter(s, lib, card) ? 'bottom' : 'top'
      setUi({ threadEdit: { mode: 'new', card, edge, x: e.clientX, y: e.clientY } })
    }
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
        setUi({ menu: { kind: 'card', id: d.id, x: cx, y: cy } })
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
    setUi({ menu: { kind: 'card', id, x: e.clientX, y: e.clientY } })
  }

  const target = drag && drag.moved ? drag.target : null
  const targetParent = target?.t === 'tuck' ? target.parent : target?.t === 'player' ? characterOf(s, lib, target.pid) : null
  const targetPile = target?.t === 'pile' ? target.pile : null
  const targetZone = target?.t === 'zone' ? target.zone : target?.t === 'player' ? `player:${target.pid}` : null
  const targetCol = target?.t === 'zone' && target.zone === 'story' ? target.x : null
  const blocking = new Set(blockingThreads(s, lib).map((t) => t.id))
  const draggedId = drag?.kind === 'card' && drag.moved ? drag.id : null

  return (
    <div
      className={`viewport${ui.pick ? ' picking' : ''}`}
      ref={vpRef}
      onPointerDown={() => (ui.menu || ui.threadEdit) && setUi({ menu: null, threadEdit: null })}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        dragRef.current = null
        setDrag(null)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="world" style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`, width: TABLE_W, height: TABLE_H }}>
        <Story s={s} targetCol={targetCol} targetZone={targetZone} />
        <Cast lib={lib} targetZone={targetZone} />
        <Players s={s} lib={lib} targetZone={targetZone} />

        <div className="region" style={{ left: REGIONS.decks.x, top: REGIONS.decks.y, width: REGIONS.decks.w, height: REGIONS.decks.h }}>
          <div className="region-label">Decks</div>
        </div>
        {[...tableDecks(lib), 'scenePile'].map((pile) => (
          <Pile key={pile} lib={lib} s={s} pile={pile} highlight={targetPile === pile} onPointerDown={(e) => onPileDown(e, pile)} />
        ))}
        <ThreadSupply lib={lib} onPointerDown={onSupplyDown} />
        <button
          className="more-decks"
          style={{ left: MORE_DECKS_BTN.x, top: MORE_DECKS_BTN.y, width: MORE_DECKS_BTN.w, height: MORE_DECKS_BTN.h }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setUi({ drawerOpen: !ui.drawerOpen })}
        >
          {ui.drawerOpen ? 'Close decks' : 'More decks…'}
        </button>

        {roots.map((c) => {
          const base = rootPosition(s, c)
          if (!base) return null
          const isDragged = draggedId === c.id
          const pos = isDragged && drag ? { x: drag.x, y: drag.y, z: base.z } : base
          return (
            <Stack
              key={c.id}
              card={c}
              x={pos.x}
              y={pos.y}
              z={pos.z}
              dragging={isDragged}
              dropTarget={targetParent === c.id}
              blocking={blocking}
              onDown={(e, id, p) => onCardDown(e, id, p ?? base)}
              onMenu={openCardMenu}
              onHover={hoverOn}
              onLeave={hoverOff}
            />
          )
        })}

        {ui.drawerOpen && (
          <div className="drawer" style={{ left: DRAWER.x, top: DRAWER.y, width: DRAWER.w, height: DRAWER.h }} onPointerDown={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <span className="drawer-title">More decks</span>
              <span className="muted">Drag a card out of a deck, or click a deck for options.</span>
              <button onClick={() => setUi({ drawerOpen: false })}>Close</button>
            </div>
            {drawerDecks(lib).map((pile) => (
              <Pile key={pile} lib={lib} s={s} pile={pile} drawerOpen highlight={targetPile === pile} onPointerDown={(e) => onPileDown(e, pile)} />
            ))}
          </div>
        )}

        {/* Dragging a tucked card out of its stack */}
        {draggedId && s.cards[draggedId]?.loc.t === 'tuck' && drag && (
          <div className="ghost" style={{ left: drag.x, top: drag.y }}>
            <CardFace lib={lib} cardId={draggedId} deck={s.cards[draggedId].deck} faceUp={s.cards[draggedId].faceUp} reversed={s.cards[draggedId].reversed} width={CW} />
          </div>
        )}
        {drag?.kind === 'pile' && drag.moved && (s.piles[drag.pile]?.length ?? 0) > 0 && (
          <div className="ghost" style={{ left: drag.x, top: drag.y }}>
            <CardFace lib={lib} cardId={s.piles[drag.pile].at(-1)!} deck={s.cards[s.piles[drag.pile].at(-1)!].deck} faceUp={false} width={CW} />
          </div>
        )}
        {drag?.kind === 'thread' && drag.moved && (
          <div className="ghost thread-ghost" style={{ left: drag.x - 60, top: drag.y - 9, color: lib.thread.dark }}>
            <Brush kind="thread" className="stroke-bg" />
            <span className="tab-text">Thread</span>
          </div>
        )}
      </div>

      {enlarge && s.cards[enlarge.id] && !drag && !ui.menu && !ui.threadEdit && <Enlarged id={enlarge.id} rect={enlarge.rect} />}

      {ui.pick && (
        <div className="pick-banner">
          {ui.pick.kind === 'tuck' && 'Click the card to tuck it under.'}
          {ui.pick.kind === 'drawUnder' && `Click a card to draw ${pileLabel(lib, ui.pick.pile)} under it.`}
          {ui.pick.kind === 'thread' && 'Click a card to place a Thread on it.'}
          <button onClick={() => setUi({ pick: null })}>Cancel (Esc)</button>
        </div>
      )}
      {drag && drag.moved && <div className="drop-hint">{describeDrop(g, drag)}</div>}
    </div>
  )
}

function describeDrop(g: ReturnType<typeof useGame>, d: Drag): string {
  const { s, lib } = g
  const t = d.target
  if (!t) return d.kind === 'thread' ? 'Drop on a card' : 'Drop somewhere on the table'
  if (d.kind === 'thread') return t.t === 'tuck' ? `Place a Thread on ${lib.cards[t.parent]?.name}` : ''
  const verb = d.kind === 'pile' ? 'Draw to' : 'Move to'
  switch (t.t) {
    case 'pile':
      return `Put on top of the ${pileLabel(lib, t.pile)}`
    case 'tuck':
      return `${d.kind === 'pile' ? 'Draw and tuck' : 'Tuck'} under ${s.cards[t.parent]?.faceUp ? lib.cards[t.parent]?.name : 'a face-down card'}`
    case 'player':
      return `Give to ${s.players[t.pid]?.name}`
    case 'zone': {
      if (t.zone in SLOTS) return `${verb} ${SLOTS[t.zone].label}`
      if (t.zone === 'story') {
        if (t.y === 0) return `${verb} Scene ${t.x + 1}`
        const sc = sceneAt(s, t.x)
        return `${verb} the story${sc ? `, under ${lib.cards[sc.id]?.name}` : ''}`
      }
      return verb
    }
    default:
      return ''
  }
}

// ---------- regions ----------

function Story({ s, targetCol, targetZone }: { s: GameState; targetCol: number | null; targetZone: string | null }) {
  const r = REGIONS.story
  return (
    <>
      <div className="region" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />
      {Array.from({ length: STORY_COLS }, (_, col) => {
        const label = col === s.currentCol ? 'Current' : col === s.currentCol + 1 ? 'Coming up' : `Scene ${col + 1}`
        const cls = col === s.currentCol ? ' is-current' : col === s.currentCol + 1 ? ' is-coming' : col < s.currentCol ? ' is-past' : ''
        return (
          <div key={col}>
            <div className={`col-label${cls}`} style={{ left: colX(col) - 8, top: 6, width: CW + 16 }}>
              {label}
            </div>
            <div className={`col-guide${cls}${targetCol === col ? ' drop-zone' : ''}`} style={{ left: colX(col) - 8, top: STORY.sceneY - 8, width: CW + 16, height: r.h - STORY.sceneY - 4 }} />
            {!sceneAt(s, col) && <div className="slot" style={{ left: colX(col), top: STORY.sceneY, width: CW, height: CH }} />}
          </div>
        )
      })}
      <div className="col-label" style={{ left: SCENE_PILE_POS.x - 8, top: 6, width: CW + 16 }}>
        To come
      </div>
      <div className="col-label is-outcome" style={{ left: SLOTS.outcome.x - 8, top: 6, width: CW + 16 }}>
        Outcome
      </div>
      <div className={`slot${targetZone === 'outcome' ? ' drop-zone' : ''}`} style={{ left: SLOTS.outcome.x, top: SLOTS.outcome.y, width: CW, height: CH }} />
    </>
  )
}

function Cast({ lib, targetZone }: { lib: CardLibrary; targetZone: string | null }) {
  const r = REGIONS.cast
  return (
    <>
      <div className="region" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />
      {(['villain', 'thing'] as const).map((k) => {
        const sl = SLOTS[k]
        const cast = lib.cast.find((c) => c.id === `cast-${k}`)
        return (
          <div key={k}>
            <div className="col-label" style={{ left: sl.x - 8, top: 6, width: CW + 16 }}>
              {sl.label}
            </div>
            <div className={`slot${targetZone === k ? ' drop-zone' : ''}`} style={{ left: sl.x, top: sl.y, width: CW, height: CH, borderColor: cast?.mid }}>
              {cast && <div className="slot-text">{cast.text}</div>}
            </div>
          </div>
        )
      })}
    </>
  )
}

function Players({ s, lib, targetZone }: { s: GameState; lib: CardLibrary; targetZone: string | null }) {
  const active = activePlayer(s)
  return (
    <>
      {s.order.map((pid) => {
        const p = s.players[pid]
        if (!p) return null
        const r = playerZoneRect(p.seat)
        const mine = s.collected.filter((t) => t.closedBy === pid)
        return (
          <div
            key={pid}
            className={`player-zone${active === pid && s.phase === 'play' ? ' is-active' : ''}${targetZone === `player:${pid}` ? ' drop-zone' : ''}`}
            style={{ left: r.x, top: r.y, width: r.w, height: r.h, ['--pc' as string]: p.color }}
          >
            <div className="pz-header">
              <span className="pz-name">{p.name}</span>
              <span className="pz-threads" style={{ background: lib.thread.mid, color: lib.thread.dark }} onPointerDown={(e) => e.stopPropagation()} title="Threads collected">
                {mine.length}
                {mine.length > 0 && (
                  <span className="pz-threads-list">
                    <b>Threads collected</b>
                    {mine.map((t, i) => (
                      <span key={i}>
                        <b>{t.word ?? '?'}</b> {t.text || <i>(no text)</i>} <em>— {t.cardName}</em>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </div>
            {active === pid && s.phase === 'play' && <div className="pz-turn">Their turn</div>}
            <div className="slot" style={{ left: PLAYER_ZONE.cardX, top: PLAYER_ZONE.cardY, width: CW, height: CH }} />
          </div>
        )
      })}
    </>
  )
}

function Pile({
  lib,
  s,
  pile,
  highlight,
  drawerOpen = false,
  onPointerDown,
}: {
  lib: CardLibrary
  s: GameState
  pile: string
  highlight: boolean
  drawerOpen?: boolean
  onPointerDown: (e: RPointerEvent) => void
}) {
  const place = pilePlace(lib, pile, drawerOpen)
  if (!place) return null
  const ids = s.piles[pile] ?? []
  const top = ids[ids.length - 1]
  const w = CW * place.scale
  const h = CH * place.scale
  const layers = Math.min(3, Math.ceil(ids.length / 8))
  // Drawer piles are positioned inside the drawer.
  const left = drawerOpen ? place.x - DRAWER.x : place.x
  const topPx = drawerOpen ? place.y - DRAWER.y : place.y
  return (
    <div className={`pile${highlight ? ' drop-target' : ''}`} style={{ left, top: topPx, width: w, height: h }} onPointerDown={onPointerDown} title="Drag to draw · click for options">
      {top ? (
        <>
          {Array.from({ length: layers }, (_, i) => (
            <div key={i} className="pile-layer" style={{ width: w, height: h, top: (layers - i) * 2, left: (layers - i) * 2, background: lib.decks[s.cards[top].deck]?.mid }} />
          ))}
          <CardFace lib={lib} cardId={top} deck={s.cards[top].deck} faceUp={false} width={w} />
        </>
      ) : (
        <div className="pile-empty" style={{ width: w, height: h }}>
          empty
        </div>
      )}
      <div className="pile-label" style={{ top: h + 5 }}>
        {pile === 'scenePile' ? '' : pileLabel(lib, pile).replace(/^Objects · /, '')} <b>{ids.length}</b>
      </div>
    </div>
  )
}

function ThreadSupply({ lib, onPointerDown }: { lib: CardLibrary; onPointerDown: (e: RPointerEvent) => void }) {
  const p = threadSupplyPlace(lib)
  const w = CW * p.scale
  return (
    <div className="thread-supply" style={{ left: p.x, top: p.y, width: w, height: CH * p.scale }} onPointerDown={onPointerDown} title="Drag a Thread onto a card">
      <div className="pile-layer" style={{ width: w, height: CH * p.scale, top: 3, left: 3, background: lib.thread.mid }} />
      <ThreadCard thread={lib.thread} width={w} />
      <div className="pile-label" style={{ top: CH * p.scale + 5 }}>
        {lib.thread.label} <b>∞</b>
      </div>
    </div>
  )
}

// ---------- cards ----------

interface StackProps {
  card: CardState
  x: number
  y: number
  z: number
  dragging: boolean
  dropTarget: boolean
  blocking: Set<string>
  onDown: (e: RPointerEvent, id: string, pos?: { x: number; y: number }) => void
  onMenu: (e: React.MouseEvent, id: string) => void
  onHover: (id: string, el: HTMLElement) => void
  onLeave: () => void
}

function Stack({ card, x, y, z, dragging, dropTarget, blocking, onDown, onMenu, onHover, onLeave }: StackProps) {
  const { s, lib, setUi } = useGame()
  const kids = childrenOf(s, card.id)
  const threads = Object.values(s.threads).filter((t) => t.card === card.id)
  const top = threads.filter((t) => t.edge === 'top')
  const bottom = threads.filter((t) => t.edge === 'bottom')
  return (
    <div className={`stack${dragging ? ' dragging' : ''}${dropTarget ? ' drop-target' : ''}`} style={{ left: x, top: y, zIndex: dragging ? 100000 : Math.round(z * 10) }}>
      {kids.map((kid, i) => {
        const kc = s.cards[kid]
        const d = lib.decks[kc.deck]
        const kt = Object.values(s.threads).filter((t) => t.card === kid)
        return (
          <div
            key={kid}
            className="strip"
            style={{ top: CH - 8 + i * STRIP, height: STRIP + 8, background: kc.faceUp ? d?.light : d?.mid, color: d && !kc.faceUp ? onMid(d) : d?.dark, borderColor: d?.mid }}
            onPointerDown={(e) => onDown(e, kid, { x, y: y + CH - 8 + i * STRIP })}
            onPointerEnter={(e) => onHover(kid, e.currentTarget)}
            onPointerLeave={onLeave}
            onContextMenu={(e) => onMenu(e, kid)}
            onDoubleClick={() => setUi({ dialog: { kind: 'bigCard', id: kid } })}
          >
            <span className="strip-deck">{kc.faceUp ? (d?.kind === 'item' ? 'Item' : d?.label) : ''}</span>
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
        onPointerEnter={(e) => onHover(card.id, e.currentTarget)}
        onPointerLeave={onLeave}
        onContextMenu={(e) => onMenu(e, card.id)}
        onDoubleClick={() => setUi({ dialog: { kind: 'bigCard', id: card.id } })}
      >
        <CardFace lib={lib} cardId={card.id} deck={card.deck} faceUp={card.faceUp} reversed={card.reversed} width={CW} />
      </div>
      <TabRow threads={top} y={2} blocking={blocking} up />
      <TabRow threads={bottom} y={CH + kids.length * STRIP - 2} blocking={blocking} />
    </div>
  )
}

function Enlarged({ id, rect }: { id: string; rect: DOMRect }) {
  const { s, lib } = useGame()
  const c = s.cards[id]
  const h = HOVER_W * (336 / 240)
  const fitsRight = rect.right + 14 + HOVER_W < window.innerWidth
  const left = fitsRight ? rect.right + 14 : Math.max(8, rect.left - 14 - HOVER_W)
  const top = Math.max(8, Math.min(rect.top + rect.height / 2 - h / 2, window.innerHeight - h - 8))
  return (
    <div className="enlarged" style={{ left, top }}>
      <CardFace lib={lib} cardId={id} deck={c.deck} faceUp={c.faceUp} reversed={c.reversed} width={HOVER_W} />
    </div>
  )
}

const TAB_H = 17

/** Threads tucked under a card, peeking out above (top edge) or below (bottom edge), one under another. */
function TabRow({ threads, y, blocking, up }: { threads: Thread[]; y: number; blocking: Set<string>; up?: boolean }) {
  if (!threads.length) return null
  return (
    <>
      {threads.map((t, i) => (
        <ThreadTab key={t.id} t={t} blocking={blocking.has(t.id)} style={{ top: up ? y - (i + 1) * TAB_H : y + i * TAB_H, zIndex: -1 - i }} />
      ))}
    </>
  )
}

function ThreadTab({ t, style, blocking, className = '' }: { t: Thread; style: React.CSSProperties; blocking: boolean; className?: string }) {
  const { s, lib, setUi } = useGame()
  const opener = t.openedBy ? s.players[t.openedBy] : null
  const compact = className.includes('strip-tab')
  return (
    <div
      className={`thread-tab ${className}${blocking ? ' blocking' : ''}${t.openedTurn === s.turn && s.phase === 'play' ? ' fresh' : ''}`}
      style={{ ...style, color: lib.thread.dark, ['--pc' as string]: opener?.color ?? lib.thread.mid }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        setUi({ threadEdit: { mode: 'edit', id: t.id, x: e.clientX, y: e.clientY } })
      }}
    >
      {!compact && <Brush kind="thread" className="stroke-bg" />}
      <span className="tab-text">{compact ? '?' : t.word ?? (t.text || 'Open question')}</span>
      <span className="tip">
        <b>{t.word ?? 'Open question'}</b>
        {t.text && (
          <>
            <br />
            {t.text}
          </>
        )}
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
