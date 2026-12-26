import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildLibrary } from './cards'
import {
  apply,
  blockingThreads,
  cascadeOf,
  characterOf,
  childrenOf,
  comingScene,
  currentScene,
  initialState,
  sceneAt,
  scores,
  topInZone,
  type Action,
} from './reducer'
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
  const s = initialState(lib, seeded())
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n)
  return play(s, ids.map((id) => ({ type: 'join', player: { id, name: id.toUpperCase(), color: '#000' } }) as Action))
}

function fullSetup(n = 3, middles = 3) {
  return play(withPlayers(n), [
    { type: 'beginSetup' },
    ...['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).flatMap((pid) => [
      ...(['arcana', 'wants', 'fears'] as const).map((deck) => ({ type: 'drawCharacterCard', pid, deck }) as Action),
      { type: 'nextIntro' } as Action,
    ]),
    { type: 'villainCard' },
    { type: 'villainWant' },
    { type: 'drawThing' },
    { type: 'setStep', step: 'villainThreads' },
    { type: 'setStep', step: 'scenes' },
    { type: 'setupScenes', middles },
    { type: 'setStep', step: 'firstThreads' },
    { type: 'startPlay' },
  ])
}

describe('library', () => {
  it('loads every deck from cards.json, with four separate item piles', () => {
    expect(lib.cardsByDeck.arcana).toHaveLength(22)
    expect(lib.cardsByDeck.scenes_middle).toHaveLength(22)
    expect(Object.keys(lib.decks).filter((k) => k.startsWith('items_'))).toHaveLength(4)
    expect(lib.cardsByDeck.items_cups).toHaveLength(10)
    expect(lib.cardsByDeck.sparks).toHaveLength(40)
    expect(lib.thread.prompts).toHaveLength(8)
  })
})

describe('guided setup', () => {
  it('each player draws an archetype, with their Want and Fear tucked under it', () => {
    const draws = ['a', 'b', 'c'].flatMap((pid) => (['arcana', 'wants', 'fears'] as const).map((deck) => ({ type: 'drawCharacterCard', pid, deck }) as Action))
    const s = play(withPlayers(3), [{ type: 'beginSetup' }, ...draws])
    expect(s.step).toBe('characters')
    for (const pid of ['a', 'b', 'c']) {
      const ch = characterOf(s, lib, pid)!
      expect(s.cards[ch].deck).toBe('arcana')
      expect(s.cards[ch].reversed).toBe(false)
      expect(childrenOf(s, ch).map((id) => s.cards[id].deck)).toEqual(['wants', 'fears'])
    }
  })

  it('steps through each introduction, then the Villain', () => {
    let s = play(withPlayers(2), [{ type: 'beginSetup' }, { type: 'nextIntro' }])
    expect(s.stageIdx).toBe(1)
    s = play(s, [{ type: 'nextIntro' }])
    expect(s.step).toBe('villain')
  })

  it('builds a correct starting table', () => {
    const s = fullSetup(3, 4)
    const villain = topInZone(s, 'villain')!
    expect(villain.deck).toBe('arcana')
    expect(childrenOf(s, villain.id).map((id) => s.cards[id].deck)).toEqual(['wants'])
    const thing = topInZone(s, 'thing')!
    expect(thing.deck).toBe('things')
    expect(Object.values(s.threads).filter((t) => t.card === thing.id)).toHaveLength(1)
    expect(topInZone(s, 'outcome')!.deck).toBe('scenes_finale')
    expect(currentScene(s)!.deck).toBe('scenes_opening')
    expect(comingScene(s)!.deck).toBe('scenes_middle')
    expect(s.piles.scenePile).toHaveLength(3)
    expect(s.phase).toBe('play')
    expect(s.step).toBe('moveOn')
    expect(s.turn).toBe(1)
  })

  it('villain orientation is random', () => {
    const results = new Set<boolean>()
    for (let i = 1; i < 30; i++) {
      const s = play(withPlayers(2), [{ type: 'villainCard' }], 'a', seeded(i * 7919))
      results.add(topInZone(s, 'villain')!.reversed)
    }
    expect(results.size).toBe(2)
  })
})

describe('threads', () => {
  it('places, closes several at once, and records turn and opener', () => {
    let s = fullSetup()
    const arc = characterOf(s, lib, 'a')!
    s = play(
      s,
      [
        { type: 'placeThread', card: arc, edge: 'top', word: 'Why?', text: 'Why would he go?' },
        { type: 'placeThread', card: arc, edge: 'bottom', word: 'How?', text: '' },
      ],
      'b',
    )
    const ts = Object.values(s.threads).filter((t) => t.card === arc)
    expect(ts).toHaveLength(2)
    expect(ts[0].openedBy).toBe('b')
    expect(ts[0].openedTurn).toBe(1)
    expect(blockingThreads(s, lib)).toHaveLength(1)
    s = play(s, [{ type: 'setStep', step: 'bridge' }, { type: 'closeThreads', ids: ts.map((t) => t.id), by: 'c' }])
    expect(s.collected.filter((t) => t.closedBy === 'c')).toHaveLength(2)
    expect(s.step).toBe('opened')
  })

  it('objects drawn to a player tuck under their character, without a Thread', () => {
    let s = fullSetup()
    s = play(s, [{ type: 'draw', pile: 'items_cups', to: { t: 'player', pid: 'a' } }])
    const arc = characterOf(s, lib, 'a')!
    const item = childrenOf(s, arc).find((id) => s.cards[id].deck === 'items_cups')!
    expect(item).toBeTruthy()
    expect(Object.values(s.threads).some((t) => t.card === item)).toBe(false)
  })
})

describe('move on', () => {
  it('moves Current along the story, slides bottom threads up and turns up a new Coming up', () => {
    let s = fullSetup(2, 3)
    const arc = characterOf(s, lib, 'a')!
    const first = currentScene(s)!.id
    const com = comingScene(s)!.id
    s = play(s, [{ type: 'placeThread', card: arc, edge: 'bottom', word: 'Why?', text: '' }, { type: 'moveOn' }])
    expect(sceneAt(s, 0)!.id).toBe(first)
    expect(currentScene(s)!.id).toBe(com)
    expect(comingScene(s)!.deck).toBe('scenes_middle')
    expect(Object.values(s.threads).find((t) => t.card === arc)!.edge).toBe('top')
    expect(s.step).toBe('problems')
  })

  it('brings in the Finale when the pile runs out, and completing it ends the game', () => {
    let s = fullSetup(2, 3)
    const fin = topInZone(s, 'outcome')!.id
    s = play(s, [{ type: 'moveOn' }, { type: 'moveOn' }, { type: 'moveOn' }])
    expect(comingScene(s)!.id).toBe(fin)
    s = play(s, [{ type: 'moveOn' }])
    expect(currentScene(s)!.id).toBe(fin)
    expect(s.phase).toBe('play')
    s = play(s, [{ type: 'moveOn' }])
    expect(s.phase).toBe('ended')
  })
})

describe('cards', () => {
  it('cards drawn to the table go under the Current Scene, in order', () => {
    let s = fullSetup(2)
    s = play(s, [
      { type: 'draw', pile: 'items_wands', to: { t: 'table' } },
      { type: 'draw', pile: 'items_swords', to: { t: 'table' } },
    ])
    expect(cascadeOf(s, s.currentCol).map((c) => c.deck)).toEqual(['items_wands', 'items_swords'])
  })

  it('tucked cards follow their parent and are released when it goes back to its deck', () => {
    let s = fullSetup(2)
    const villain = topInZone(s, 'villain')!.id
    const want = childrenOf(s, villain)[0]
    s = play(s, [{ type: 'move', card: villain, to: { t: 'zone', zone: 'story', x: 3, y: 1 } }])
    expect(s.cards[want].loc).toEqual({ t: 'tuck', parent: villain })
    s = play(s, [{ type: 'move', card: villain, to: { t: 'pile', pile: 'arcana', where: 'bottom' } }])
    expect(s.piles.arcana[0]).toBe(villain)
    expect(s.cards[want].loc.t).toBe('zone')
  })

  it('drawing Out of the Blue spotlights it; burying puts it on the bottom and ends the turn', () => {
    let s = fullSetup(2)
    s = play(s, [{ type: 'draw', pile: 'out_of_the_blue', to: { t: 'table' } }])
    const id = s.spotlight!.card
    s = play(s, [{ type: 'stuckBury' }])
    expect(s.piles.out_of_the_blue[0]).toBe(id)
    expect(s.turn).toBe(2)
    expect(s.step).toBe('moveOn')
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
