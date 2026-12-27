import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { CARD_H, CARD_W, PEEK, TABLE_W, tableLayout, threadSpots, type Box, type Spot, type TableLayout } from '../game/layout'
import { NEW_NPC, cascadeOf, characterCards, characterName, isCharacterZone, sceneAt, threadsOn, zoneLabel, type Dest } from '../game/reducer'
import type { CardState } from '../game/state'
import { CardFace, ThreadCard, cardProps } from './CardFace'
import { Drawer } from './Drawer'
import { drawProblem } from './cardActions'
import { tell } from './Tell'
import { useGame } from './GameContext'
import { arrive, remember } from './motion'
import { ScenePanel } from './ScenePanel'

const HOVER_W = 270
const FLAT = 'perspective(900px) rotateY(0deg)'
const EDGE_ON = 'perspective(900px) rotateY(90deg)'
const EDGE_BACK = 'perspective(900px) rotateY(-90deg)'

type What = { kind: 'card'; id: string } | { kind: 'pile'; pile: string } | { kind: 'thread' }
type Drag = What & { sx: number; sy: number; cx: number; cy: number; ox: number; oy: number; moved: boolean; target: Target | null }

/** Somewhere a card can go: `key` is what lights up. */
export interface Target {
  key: string
  dest: Dest | null
  card?: string
}

export function Table() {
  const g = useGame()
  const { s, lib, ui, setUi, dispatch } = g
  const viewRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.75)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [enlarge, setEnlarge] = useState<{ id: string; rect: DOMRect } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // The table fills the window's width and scrolls.
  useLayoutEffect(() => {
    const el = viewRef.current!
    const fit = () => setScale(el.clientWidth / TABLE_W)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const dragging = !!drag?.moved && drag.kind !== 'thread'
  // A character stays open while one of its cards has a menu or Thread editor up.
  const busyCard = ui.menu?.kind === 'card' ? ui.menu.id : ui.threadEdit ? (ui.threadEdit.mode === 'new' ? ui.threadEdit.card : s.threads[ui.threadEdit.id]?.card) : null
  const busyLoc = busyCard ? s.cards[busyCard]?.loc : null
  const expanded = (busyLoc?.t === 'zone' && isCharacterZone(busyLoc.zone) ? busyLoc.zone : null) ?? open
  const layout = useMemo(() => tableLayout(s, lib, { expanded, placing: dragging || !!ui.placing }), [s, lib, expanded, dragging, ui.placing])

  // ---------- hover: open a character, and enlarge a card after a longer pause ----------

  const hoverBox = (zone: string | null) => {
    clearTimeout(openTimer.current)
    if (dragRef.current?.moved) return
    openTimer.current = setTimeout(() => setOpen(zone), zone ? 120 : 220)
  }
  const hoverCard = (id: string, el: HTMLElement) => {
    setUi({ hover: id })
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => !dragRef.current && el.isConnected && setEnlarge({ id, rect: el.getBoundingClientRect() }), 700)
  }
  const unhoverCard = () => {
    clearTimeout(hoverTimer.current)
    setUi({ hover: null })
    setEnlarge(null)
  }
  useEffect(
    () => () => {
      clearTimeout(openTimer.current)
      clearTimeout(hoverTimer.current)
    },
    [],
  )

  // ---------- where things can go ----------

  const toWorld = (cx: number, cy: number) => {
    const r = worldRef.current!.getBoundingClientRect()
    return { x: (cx - r.left) / scale, y: (cy - r.top) / scale }
  }
  const inside = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

  const cardAt = (x: number, y: number) => {
    const hits = Object.entries(layout.cards).filter(([, p]) => inside(x, y, { ...p, w: CARD_W, h: CARD_H }))
    return hits.sort((a, b) => b[1].z - a[1].z)[0]?.[0] ?? null
  }

  const targetAt = (d: Drag): Target | null => {
    if (document.elementFromPoint(d.cx, d.cy)?.closest('.drawer')) {
      if (d.kind !== 'card') return null
      return { key: 'drawer', dest: { t: 'pile', pile: s.cards[d.id].deck } }
    }
    const { x, y } = toWorld(d.cx, d.cy)
    if (d.kind === 'thread') {
      const card = cardAt(x, y)
      return card ? { key: `card:${card}`, dest: null, card } : null
    }
    // An open space in a Scene can reach down over a character, and wins there.
    const overSlot = layout.columns.some((c) => c.showSlot && inside(x, y, { ...c.slot, w: CARD_W, h: CARD_H }))
    for (const b of layout.boxes) if (!overSlot && inside(x, y, b)) return { key: b.zone, dest: { t: 'zone', zone: b.zone, x: 0, y: 0 } }
    const from = d.kind === 'card' ? s.cards[d.id].deck : d.pile
    if (from === 'arcana' && inside(x, y, layout.addNpc)) return { key: NEW_NPC, dest: { t: 'zone', zone: NEW_NPC, x: 0, y: 0 } }
    if (inside(x, y, { x: layout.stakes.x - 40, y: layout.stakes.y - 40, w: CARD_W + 80, h: CARD_H + 80 })) return { key: 'thing', dest: { t: 'zone', zone: 'thing', x: 0, y: 0 } }
    for (const c of layout.columns) {
      if (!inside(x, y, { ...c, h: Math.max(c.h, c.slot.y + CARD_H + 40 - c.y) })) continue
      const id = d.kind === 'card' ? d.id : null
      const deck = d.kind === 'card' ? s.cards[d.id].deck : d.pile
      const key = `col:${c.col}`
      if (!sceneAt(s, c.col) && lib.decks[deck]?.kind === 'scene') return { key, dest: { t: 'zone', zone: 'story', x: c.col, y: 0 } }
      if (id && sceneAt(s, c.col)?.id === id) return null
      // Drop between two cards to go between them.
      const rest = cascadeOf(s, c.col).filter((k) => k.id !== id)
      const at = rest.findIndex((k) => y < layout.cards[k.id].y + CARD_H / 2)
      const keyOf = (k?: CardState) => (k?.loc.t === 'zone' ? k.loc.y : 0)
      const order = at < 0 ? Infinity : (keyOf(rest[at - 1]) + keyOf(rest[at])) / 2
      return { key, dest: { t: 'zone', zone: 'story', x: c.col, y: order } }
    }
    return null
  }

  // ---------- dragging (listens on the window, so it works from the drawer too) ----------

  const begin = (e: RPointerEvent, what: What, spot?: Spot) => {
    if (e.button !== 0 || ui.placing) return
    e.stopPropagation()
    const w = toWorld(e.clientX, e.clientY)
    const d: Drag = { ...what, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, ox: spot ? w.x - spot.x : CARD_W / 2, oy: spot ? w.y - spot.y : CARD_H / 3, moved: false, target: null }
    dragRef.current = d
    setDrag(d)
  }

  const move = (cx: number, cy: number) => {
    const d = dragRef.current
    if (!d || (!d.moved && Math.hypot(cx - d.sx, cy - d.sy) < 5)) return
    if (!d.moved) {
      unhoverCard()
      if (ui.drawerOpen) setUi({ drawerOpen: false })
    }
    const next = { ...d, cx, cy, moved: true }
    next.target = targetAt(next)
    dragRef.current = next
    setDrag(next)
  }

  const end = (e: PointerEvent) => {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d) return
    if (!d.moved) return click(d, e)
    if (d.kind === 'pile' && !s.piles[d.pile]?.length) return tell({ x: e.clientX, y: e.clientY }, 'That deck is empty.')
    // Where it was let go, which isn't always where the last movement was.
    const t = targetAt({ ...d, cx: e.clientX, cy: e.clientY })
    if (!t) return
    if (d.kind === 'thread') {
      if (t.card) setUi({ threadEdit: { mode: 'new', card: t.card, x: e.clientX, y: e.clientY } })
    } else if (t.dest && d.kind === 'card') {
      dispatch({ type: 'move', card: d.id, to: t.dest })
    } else if (t.dest && d.kind === 'pile') {
      const top = s.piles[d.pile]?.at(-1)
      if (top) remember(top, worldRef.current!.querySelector('.ghost'))
      dispatch({ type: 'draw', pile: d.pile, to: t.dest })
    }
  }

  const click = (d: Drag, e: PointerEvent) => {
    const at = { x: e.clientX, y: e.clientY }
    if (d.kind === 'card') {
      // The first click of the story turns over the Opening.
      if (s.phase === 'play' && s.step === 'openStory' && sceneAt(s, s.currentCol)?.id === d.id) dispatch({ type: 'flip', card: d.id })
      // In the Threads phase a click goes straight to adding one; right-click still opens the menu.
      else if (ui.pickThread || (s.phase === 'play' && s.step === 'addThreads')) setUi({ pickThread: false, threadEdit: { mode: 'new', card: d.id, ...at } })
      else setUi({ menu: { kind: 'card', id: d.id, ...at } })
    } else if (d.kind === 'thread') setUi({ pickThread: true, drawerOpen: false })
    else reveal(d.pile)
  }

  const reveal = (pile: string, from?: Element) => {
    const problem = drawProblem(g, pile)
    if (problem) return tell(from ?? document.querySelector(`[data-pile="${pile}"]`), problem)
    const top = s.piles[pile].at(-1)!
    remember(top, document.querySelector(`[data-pile="${pile}"]`))
    dispatch({ type: 'reveal', pile })
    setUi({ drawerOpen: false, revealDocked: null })
  }

  const live = useRef({ move, end })
  live.current = { move, end }
  const active = !!drag
  useEffect(() => {
    if (!active) return
    const onMove = (e: PointerEvent) => live.current.move(e.clientX, e.clientY)
    const onUp = (e: PointerEvent) => live.current.end(e)
    const cancel = () => {
      dragRef.current = null
      setDrag(null)
    }
    // Scroll when dragging near the top or bottom of the table.
    let raf = 0
    const tick = () => {
      const d = dragRef.current
      const el = viewRef.current
      if (d?.moved && el) {
        const r = el.getBoundingClientRect()
        const floor = document.querySelector('.drawer-bar')?.getBoundingClientRect().top ?? r.bottom
        const by = d.cy < r.top + 70 ? -14 : d.cy > floor - 60 && d.cy < floor ? 14 : 0
        const before = el.scrollTop
        if (by) el.scrollTop += by
        if (el.scrollTop !== before) live.current.move(d.cx, d.cy)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', cancel)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [active])

  const hot = drag?.moved ? drag.target?.key : null
  const ghostAt = drag?.moved ? toWorld(drag.cx, drag.cy) : null
  const inPlay = Object.values(s.cards).filter((c) => layout.cards[c.id])
  const placeCard = (dest: Dest) => {
    dispatch({ type: 'move', card: ui.placing!, to: dest })
    setUi({ placing: null })
  }

  return (
    <>
      <div className={`viewport${dragging ? ' is-dragging' : ''}${ui.pickThread ? ' picking' : ''}`} ref={viewRef} onScroll={() => enlarge && setEnlarge(null)} onContextMenu={(e) => e.preventDefault()}>
        <div className="world-size" style={{ height: layout.height * scale }}>
          <div className="world" ref={worldRef} style={{ transform: `scale(${scale})`, width: TABLE_W, height: layout.height }}>
            {layout.columns.map((c) => (
              <div key={c.col} className={`slot${c.showSlot ? '' : ' is-hidden'}${hot === `col:${c.col}` ? ' is-hot' : ''}`} style={{ transform: `translate(${c.slot.x}px, ${c.slot.y}px)` }} />
            ))}
            {layout.stakes.empty && <div className={`slot${hot === 'thing' ? ' is-hot' : ''}`} style={{ transform: `translate(${layout.stakes.x}px, ${layout.stakes.y}px)` }}>The Stakes</div>}
            {layout.panel && <ScenePanel rect={layout.panel} />}
            {layout.boxes.map((b) => (
              <CharacterBox key={b.zone} box={b} hot={hot === b.zone} onHover={hoverBox} />
            ))}
            <button className={`add-npc${hot === NEW_NPC ? ' is-hot' : ''}`} title="Draws from the Archetypes" style={{ transform: `translate(${layout.addNpc.x}px, ${layout.addNpc.y}px)`, width: layout.addNpc.w, height: layout.addNpc.h }} onClick={(e) => reveal('arcana', e.currentTarget)}>
              Draw an NPC
            </button>
            {layout.pile.map((p) => (
              <div key={p.id} className="tcard is-pile" style={{ transform: `translate(${p.x}px, ${p.y}px)`, zIndex: p.z }} title="Still to come">
                <CardFace lib={lib} {...cardProps(s.cards[p.id])} width={CARD_W} />
              </div>
            ))}
            {inPlay.map((c) => {
              const mine = drag?.moved && drag.kind === 'card' && drag.id === c.id
              const base = layout.cards[c.id]
              const zone = c.loc.t === 'zone' && isCharacterZone(c.loc.zone) ? c.loc.zone : null
              return (
                <TableCard
                  key={c.id}
                  card={c}
                  spot={mine && ghostAt ? { x: ghostAt.x - drag.ox, y: ghostAt.y - drag.oy, z: 1000 } : base}
                  scale={scale}
                  dragging={!!mine}
                  hot={hot === `card:${c.id}`}
                  onDown={(e) => begin(e, { kind: 'card', id: c.id }, base)}
                  onEnter={(el) => {
                    hoverCard(c.id, el)
                    if (zone) hoverBox(zone)
                  }}
                  onLeave={() => {
                    unhoverCard()
                    if (zone) hoverBox(null)
                  }}
                />
              )
            })}
            {drag?.moved && ghostAt && drag.kind === 'pile' && s.piles[drag.pile]?.length > 0 && (
              <div className="ghost" style={{ left: ghostAt.x - drag.ox, top: ghostAt.y - drag.oy }}>
                <CardFace lib={lib} {...cardProps(s.cards[s.piles[drag.pile].at(-1)!])} width={CARD_W} />
              </div>
            )}
            {drag?.moved && ghostAt && drag.kind === 'thread' && (
              <div className="ghost" style={{ left: ghostAt.x - 60, top: ghostAt.y - 40 }}>
                <ThreadCard thread={lib.thread} width={120} />
              </div>
            )}
            {ui.placing && s.cards[ui.placing] && <Targets layout={layout} card={s.cards[ui.placing]} onPick={placeCard} />}
          </div>
        </div>
      </div>

      <Drawer hot={hot === 'drawer'} dragging={drag?.kind === 'card' && drag.moved} scale={scale} onPile={(e, pile) => begin(e, { kind: 'pile', pile })} onThread={(e) => begin(e, { kind: 'thread' })} />
      {enlarge && s.cards[enlarge.id] && !drag && !ui.menu && !ui.threadEdit && !ui.placing && <Enlarged id={enlarge.id} rect={enlarge.rect} />}
      {ui.pickThread && (
        <div className="banner">
          Click the card to put a Thread on. <button onClick={() => setUi({ pickThread: false })}>Cancel</button>
        </div>
      )}
      {ui.placing && (
        <div className="banner">
          Choose a highlighted space. <button onClick={() => setUi({ placing: null })}>Cancel</button>
        </div>
      )}
    </>
  )
}

// ---------- places to put a card you've drawn ----------

function Targets({ layout, card, onPick }: { layout: TableLayout; card: CardState; onPick: (d: Dest) => void }) {
  const { s, lib } = useGame()
  const spot = (key: string, x: number, y: number, w: number, h: number, label: string, dest: Dest) => (
    <button key={key} className="target" style={{ left: x, top: y, width: w, height: h }} onClick={() => onPick(dest)}>
      <span>{label}</span>
    </button>
  )
  return (
    <>
      {(layout.stakes.empty || card.deck === 'things') && spot('thing', layout.stakes.x, layout.stakes.y, CARD_W, CARD_H, 'The Stakes', { t: 'zone', zone: 'thing', x: 0, y: 0 })}
      {card.deck === 'arcana' && spot(NEW_NPC, layout.addNpc.x, layout.addNpc.y, layout.addNpc.w, layout.addNpc.h, 'New NPC', { t: 'zone', zone: NEW_NPC, x: 0, y: 0 })}
      {layout.boxes
        .filter((b) => !(card.loc.t === 'zone' && card.loc.zone === b.zone))
        .map((b) => spot(b.zone, b.x, b.y, b.w, b.h, `Give to ${zoneLabel(s, b.zone)}`, { t: 'zone', zone: b.zone, x: 0, y: 0 }))}
      {layout.columns.map((c) => {
        const scene = sceneAt(s, c.col)
        return spot(`c${c.col}`, c.slot.x, c.slot.y, CARD_W, CARD_H, scene ? `In ${lib.cards[scene.id]?.name}` : `Scene ${c.col + 1}`, { t: 'zone', zone: 'story', x: c.col, y: Infinity })
      })}
    </>
  )
}

// ---------- characters ----------

function CharacterBox({ box, hot, onHover }: { box: Box; hot: boolean; onHover: (zone: string | null) => void }) {
  const { s, lib, dispatch, setUi } = useGame()
  const { zone } = box
  const [editing, setEditing] = useState(false)
  const player = zone.startsWith('player:') ? s.players[zone.slice(7)] : null
  const villain = zone === 'villain'
  const cards = characterCards(s, zone)
  const threads = cards.reduce((n, c) => n + threadsOn(s, c.id).length, 0)
  const name = characterName(s, lib, zone)
  const save = (v: string) => {
    setEditing(false)
    dispatch({ type: 'nameCharacter', zone, name: v })
  }
  return (
    <section
      className={`cbox ${player ? 'is-player' : villain ? 'is-villain' : 'is-npc'}${hot ? ' is-hot' : ''}${box.expanded ? ' is-open' : ''}`}
      style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, ['--pc' as string]: player?.color }}
      onPointerEnter={() => onHover(zone)}
      onPointerLeave={() => onHover(null)}
    >
      <header className="cbox-head">
        {editing ? (
          <input
            className="cbox-name-input"
            autoFocus
            defaultValue={player?.charName ?? (villain ? s.villainName : s.npcs[zone.slice(4)]?.name)}
            maxLength={20}
            placeholder="Name"
            onBlur={(e) => save(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setEditing(false)
            }}
          />
        ) : (
          <button className="cbox-name" title="Rename" onClick={() => setEditing(true)}>
            {name || 'Unnamed'}
          </button>
        )}
        <span className="cbox-tags">
          {threads > 0 && (
            <span className="pill is-threads">
              {threads} Thread{threads > 1 ? 's' : ''}
            </span>
          )}
          {player ? (
            <span className="pill">{player.name}</span>
          ) : villain ? (
            <span className="pill">The villain</span>
          ) : (
            <button className="pill" title="NPC options" onClick={(e) => setUi({ menu: { kind: 'npc', id: zone.slice(4), x: e.clientX, y: e.clientY } })}>
              NPC
            </button>
          )}
        </span>
      </header>
    </section>
  )
}

// ---------- cards ----------

interface CardViewProps {
  card: CardState
  spot: Spot
  scale: number
  dragging: boolean
  hot: boolean
  onDown: (e: RPointerEvent) => void
  onEnter: (el: HTMLElement) => void
  onLeave: () => void
}

function TableCard({ card, spot, scale, dragging, hot, onDown, onEnter, onLeave }: CardViewProps) {
  const { s, lib, setUi } = useGame()
  const inner = useRef<HTMLDivElement>(null)
  const first = useRef(scale)
  useLayoutEffect(() => arrive(card.id, inner.current, first.current), [card.id])
  // Turning a card over: tip it edge-on, swap the side, and bring it back.
  const face = useRef<HTMLDivElement>(null)
  const [up, setUp] = useState(card.faceUp)
  useEffect(() => {
    if (up === card.faceUp) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setUp(card.faceUp)
    const turn = face.current!.animate([{ transform: FLAT }, { transform: EDGE_ON }], { duration: 240, easing: 'ease-in', fill: 'forwards' })
    turn.onfinish = () => {
      setUp(card.faceUp)
      turn.cancel()
      face.current?.animate([{ transform: EDGE_BACK }, { transform: FLAT }], { duration: 320, easing: 'ease-out' })
    }
    return () => turn.cancel()
  }, [card.faceUp, up])
  const waiting = s.phase === 'play' && s.step === 'openStory' && sceneAt(s, s.currentCol)?.id === card.id
  const threads = threadSpots(s, lib, card.id)
  const menu = useCallback((e: React.MouseEvent) => setUi({ menu: { kind: 'card', id: card.id, x: e.clientX, y: e.clientY } }), [setUi, card.id])
  return (
    <div className={`tcard${dragging ? ' is-dragged' : ''}${hot ? ' is-hot' : ''}`} style={{ transform: `translate(${spot.x}px, ${spot.y}px)`, zIndex: spot.z }}>
      <div className="tcard-in" ref={inner}>
        {/* Furthest out first, so nearer Threads lie over it. */}
        {[...threads].reverse().map(({ t, side, face, known, step }) => (
          <div
            key={t.id}
            className={`tucked is-${side}`}
            style={{ ['--out' as string]: `${step * PEEK}px` }}
            title={`${t.word ?? 'Open question'}${t.text ? `\n${t.text}` : ''}\nAdded by ${(t.openedBy && s.players[t.openedBy]?.name) || 'someone'} ${t.openedTurn ? `in Scene ${t.openedTurn}` : 'during setup'}. Click to change or close it.`}
            onClick={(e) => setUi({ threadEdit: { mode: 'edit', id: t.id, x: e.clientX, y: e.clientY } })}
          >
            <ThreadCard thread={lib.thread} side={face} width={CARD_W} topText={known ? undefined : t.word || 'Open question'} />
          </div>
        ))}
        <div className={`tcard-face${waiting ? ' is-waiting' : ''}`} ref={face} onPointerDown={onDown} onPointerEnter={(e) => onEnter(e.currentTarget)} onPointerLeave={onLeave} onContextMenu={menu}>
          <CardFace lib={lib} {...cardProps(card)} faceUp={up} width={CARD_W} />
        </div>
      </div>
    </div>
  )
}

function Enlarged({ id, rect }: { id: string; rect: DOMRect }) {
  const { s, lib } = useGame()
  const h = HOVER_W * (CARD_H / CARD_W)
  const fitsRight = rect.right + 60 + HOVER_W < window.innerWidth
  const left = fitsRight ? rect.right + 48 : Math.max(8, rect.left - 48 - HOVER_W)
  const top = Math.max(8, Math.min(rect.top + rect.height / 2 - h / 2, window.innerHeight - h - 8))
  return (
    <div className="enlarged" style={{ left, top }}>
      <CardFace lib={lib} {...cardProps(s.cards[id])} width={HOVER_W} />
    </div>
  )
}
