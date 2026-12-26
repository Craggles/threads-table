import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildLibrary } from './cards'
import { apply, blockingThreads, cardsInZone, childrenOf, initialState, scores, topInZone, type Action } from './reducer'
import type { GameState } from './state'

const lib = buildLibrary(JSON.parse(readFileSync(new URL('../../public/cards.json', import.meta.url), 'utf8')))

function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function play(s: GameState, actions: Action[], pid: string | null = 'a', rand = seeded()) {
  for (const a of actions) {
    const r = apply(s, a, { pid, lib, rand })
    if (r) s = r.state
  }
  return s
}

function withPlayers(n = 3) {
  let s = initialState(lib, seeded())
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n)
  s = play(s, ids.map((id) => ({ type: 'join', player: { id, name: id.toUpperCase(), color: '#000' } }) as Action))
  return s
}

function fullSetup(n = 3, middles = 3) {
  return play(withPlayers(n), [
    { type: 'setupCharacters' },
    { type: 'setupVillain' },
    { type: 'setupThing' },
    { type: 'setupScenes', middles },
    { type: 'finishSetup' },
  ])
}

describe('library', () => {
  it('loads every deck from cards.json, with four separate item piles', () => {
    expect(lib.cardsByDeck.arcana).toHaveLength(22)
    expect(lib.cardsByDeck.scenes_middle).toHaveLength(22)
    expect(Object.keys(lib.decks).filter((k) => k.startsWith('items_'))).toHaveLength(4)
    expect(lib.cardsByDeck.items_cups).toHaveLength(10)
  })
})

describe('setup', () => {
  it('builds a correct starting table', () => {
    const s = fullSetup(3, 4)
    for (const pid of ['a', 'b', 'c']) {
      const zone = cardsInZone(s, `player:${pid}`)
      expect(zone.map((c) => c.deck).sort()).toEqual(['arcana', 'fears', 'wants'])
      expect(zone.every((c) => c.faceUp && !c.reversed)).toBe(true)
    }
    const villain = topInZone(s, 'villain')!
    expect(villain.deck).toBe('arcana')
    expect(childrenOf(s, villain.id).map((id) => s.cards[id].deck)).toEqual(['wants'])
    const thing = topInZone(s, 'thing')!
    expect(thing.deck).toBe('things')
    expect(Object.values(s.threads).filter((t) => t.card === thing.id)).toHaveLength(1)
    expect(topInZone(s, 'outcome')!.deck).toBe('scenes_finale')
    expect(topInZone(s, 'current')!.deck).toBe('scenes_opening')
    expect(topInZone(s, 'coming')!.deck).toBe('scenes_middle')
    expect(s.piles.scenePile).toHaveLength(3)
    expect(s.phase).toBe('play')
    expect(s.turn).toBe(1)
  })

  it('villain orientation is random', () => {
    const results = new Set<boolean>()
    for (let i = 1; i < 30; i++) {
      const s = play(withPlayers(2), [{ type: 'setupVillain' }], 'a', seeded(i * 7919))
      results.add(topInZone(s, 'villain')!.reversed)
    }
    expect(results.size).toBe(2)
  })
})

describe('threads', () => {
  it('places, closes several at once, and records turn and opener', () => {
    let s = fullSetup()
    const arc = cardsInZone(s, 'player:a').find((c) => c.deck === 'arcana')!.id
    s = play(s, [
      { type: 'placeThread', card: arc, edge: 'top', word: 'Why?', text: 'Why would he go?' },
      { type: 'placeThread', card: arc, edge: 'bottom', word: 'How?', text: '' },
    ], 'b')
    const ts = Object.values(s.threads).filter((t) => t.card === arc)
    expect(ts).toHaveLength(2)
    expect(ts[0].openedBy).toBe('b')
    expect(ts[0].openedTurn).toBe(1)
    expect(blockingThreads(s, lib)).toHaveLength(1)
    s = play(s, [{ type: 'closeThreads', ids: ts.map((t) => t.id), by: 'c' }])
    expect(s.collected.filter((t) => t.closedBy === 'c')).toHaveLength(2)
    expect(Object.values(s.threads).filter((t) => t.card === arc)).toHaveLength(0)
  })

  it('items arrive with a Thread using their asks text', () => {
    let s = fullSetup()
    s = play(s, [{ type: 'draw', pile: 'items_cups', to: { t: 'player', pid: 'a' } }])
    const item = cardsInZone(s, 'player:a').find((c) => c.deck === 'items_cups')!
    const t = Object.values(s.threads).find((t) => t.card === item.id)!
    expect(t.text).toBe(lib.cards[item.id].asks)
  })
})

describe('move on', () => {
  it('lays Current in the story line, slides bottom threads up and turns up a new Coming up', () => {
    let s = fullSetup(2, 3)
    const arc = cardsInZone(s, 'player:a').find((c) => c.deck === 'arcana')!.id
    const cur = topInZone(s, 'current')!.id
    const com = topInZone(s, 'coming')!.id
    s = play(s, [{ type: 'placeThread', card: arc, edge: 'bottom', word: 'Why?', text: '' }, { type: 'moveOn' }])
    expect(cardsInZone(s, 'storyline').map((c) => c.id)).toEqual([cur])
    expect(topInZone(s, 'current')!.id).toBe(com)
    expect(topInZone(s, 'coming')!.deck).toBe('scenes_middle')
    expect(Object.values(s.threads).find((t) => t.card === arc)!.edge).toBe('top')
  })

  it('brings in the Finale when the pile runs out, and completing it ends the game', () => {
    let s = fullSetup(2, 3)
    const fin = topInZone(s, 'outcome')!.id
    s = play(s, [{ type: 'moveOn' }, { type: 'moveOn' }, { type: 'moveOn' }])
    expect(topInZone(s, 'coming')!.id).toBe(fin)
    s = play(s, [{ type: 'moveOn' }])
    expect(topInZone(s, 'current')!.id).toBe(fin)
    expect(s.phase).toBe('play')
    s = play(s, [{ type: 'moveOn' }])
    expect(s.phase).toBe('ended')
    expect(cardsInZone(s, 'storyline')).toHaveLength(5)
  })
})

describe('cards', () => {
  it('tucked cards follow their parent and are released when it goes back to its deck', () => {
    let s = fullSetup(2)
    const villain = topInZone(s, 'villain')!.id
    const want = childrenOf(s, villain)[0]
    s = play(s, [{ type: 'move', card: villain, to: { t: 'zone', zone: 'table', x: 2300, y: 300 } }])
    expect(s.cards[want].loc).toEqual({ t: 'tuck', parent: villain })
    s = play(s, [{ type: 'move', card: villain, to: { t: 'pile', pile: 'arcana', where: 'bottom' } }])
    expect(s.piles.arcana[0]).toBe(villain)
    expect(s.cards[want].loc.t).toBe('zone')
  })

  it('stuck → bury puts the card on the bottom and ends the turn', () => {
    let s = fullSetup(2)
    s = play(s, [{ type: 'stuck' }])
    const id = s.spotlight!.card
    s = play(s, [{ type: 'stuckBury' }])
    expect(s.piles.out_of_the_blue[0]).toBe(id)
    expect(s.turn).toBe(2)
    expect(s.spotlight).toBeNull()
  })
})

describe('scoring', () => {
  it('gives +3 to the favourite bridge', () => {
    let s = fullSetup(3)
    s = play(s, [
      { type: 'vote', voter: 'a', for: 'b' },
      { type: 'vote', voter: 'c', for: 'b' },
      { type: 'vote', voter: 'b', for: 'a' },
    ])
    const rows = scores(s)
    expect(rows.find((r) => r.pid === 'b')!.total).toBe(3)
    expect(rows.find((r) => r.pid === 'a')!.total).toBe(0)
  })
})
