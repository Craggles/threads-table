import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildLibrary } from './cards'
import { tableLayout, threadSpots } from './layout'
import { apply, cardOf, cascadeOf, characterCards, characterName, currentScene, initialState, normalize, sceneAt, scores, topInZone, type Action } from './reducer'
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

const CHAR = ['arcana', 'wants', 'fears'] as const
const decksIn = (s: GameState, zone: string) => characterCards(s, zone).map((c) => c.deck)

/** Setup finished, with the Opening still face down. */
function laidOut(n = 3) {
  return play(withPlayers(n), [
    { type: 'beginSetup' },
    ...['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).flatMap((pid) => [...CHAR.map((deck) => ({ type: 'drawCharacterCard', pid, deck }) as Action), { type: 'finishCards', zone: `player:${pid}` } as Action, { type: 'nextIntro' } as Action]),
    { type: 'villainCard' },
    { type: 'villainWant' },
    { type: 'villainFear' },
    { type: 'drawThing' },
    { type: 'setupScenes' },
  ])
}

function fullSetup(n = 3) {
  const s = laidOut(n)
  return play(s, [{ type: 'flip', card: currentScene(s)!.id }])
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
  it('each player draws an archetype, Want and Fear once, and chooses which way up it is', () => {
    const draws = CHAR.flatMap((deck) => [{ type: 'drawCharacterCard', pid: 'a', deck } as Action, { type: 'drawCharacterCard', pid: 'a', deck } as Action])
    let s = play(withPlayers(2), [{ type: 'beginSetup' }, ...draws])
    expect(decksIn(s, 'player:a')).toEqual(['arcana', 'wants', 'fears'])
    const arc = cardOf(s, 'player:a', 'arcana')!
    expect(arc.chosen).toBe(false)
    s = play(s, [{ type: 'orient', card: arc.id, reversed: true }])
    expect(s.cards[arc.id]).toMatchObject({ chosen: false, reversed: true })
    s = play(s, [{ type: 'finishCards', zone: 'player:a' }])
    expect(s.cards[arc.id]).toMatchObject({ chosen: true, reversed: true })
    expect(s.step).toBe('naming')
  })

  it('steps through each introduction, then the Villain', () => {
    let s = play(withPlayers(2), [{ type: 'beginSetup' }, { type: 'nextIntro' }])
    expect(s.stageIdx).toBe(1)
    s = play(s, [{ type: 'nextIntro' }])
    expect(s.step).toBe('villain')
  })

  it('builds a correct starting table, with every Scene face down', () => {
    const s = laidOut(3)
    expect(decksIn(s, 'villain')).toEqual(['arcana', 'wants', 'fears'])
    const thing = topInZone(s, 'thing')!
    expect(Object.values(s.threads).filter((t) => t.card === thing.id)).toHaveLength(1)
    expect(topInZone(s, 'outcome')).toMatchObject({ deck: 'scenes_finale', faceUp: false })
    expect(currentScene(s)).toMatchObject({ deck: 'scenes_opening', faceUp: false })
    expect(s).toMatchObject({ phase: 'play', step: 'openStory', turn: 1 })
  })

  it('lays out a Middle per player, from 3 up to the 5 that fit', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => laidOut(n).piles.scenePile.length)).toEqual([3, 3, 3, 4, 5, 5])
  })

  it('starts the first Scene when the Opening is turned over', () => {
    const s = laidOut(2)
    const id = currentScene(s)!.id
    expect(play(s, [{ type: 'flip', card: topInZone(s, 'outcome')!.id }]).step).toBe('openStory')
    expect(play(s, [{ type: 'flip', card: id }])).toMatchObject({ step: 'setScene', turn: 1, cards: { [id]: { faceUp: true } } })
  })

  it('goes back and forth between players without losing anyone’s cards', () => {
    const cards = (pid: string) => CHAR.map((deck) => ({ type: 'drawCharacterCard', pid, deck }) as Action)
    let s = play(withPlayers(2), [{ type: 'beginSetup' }, { type: 'finishCards', zone: 'player:a' }])
    expect(s.step).toBe('characters')
    s = play(s, [...cards('a'), { type: 'finishCards', zone: 'player:a' }, { type: 'nextIntro' }])
    expect(s).toMatchObject({ step: 'characters', stageIdx: 1 })
    s = play(s, [{ type: 'prevIntro' }])
    expect(s).toMatchObject({ step: 'naming', stageIdx: 0 })
    expect(play(s, [{ type: 'prevIntro' }, { type: 'beginSetup' }])).toMatchObject({ step: 'naming', stageIdx: 0 })
    const old = decksIn(s, 'player:a').length && characterCards(s, 'player:a').map((c) => c.id)
    s = play(s, [{ type: 'redraw', zone: 'player:a' }])
    expect(s.step).toBe('characters')
    expect(characterCards(s, 'player:a')).toHaveLength(0)
    expect(play(s, cards('a')).cards[(old as string[])[0]].loc.t).toBe('pile')
  })

  it('redrawing the Villain also redraws the Stakes and their Thread', () => {
    let s = play(withPlayers(1), [{ type: 'villainCard' }, { type: 'villainWant' }, { type: 'villainFear' }, { type: 'drawThing' }, { type: 'finishCards', zone: 'villain' }])
    expect(s.step).toBe('villainNaming')
    s = play(s, [{ type: 'redraw', zone: 'villain' }])
    expect(s).toMatchObject({ step: 'villain', threads: {} })
    expect(topInZone(s, 'thing')).toBeFalsy()
  })

  it('villain orientation is random', () => {
    const results = new Set<boolean>()
    for (let i = 1; i < 30; i++) results.add(topInZone(play(withPlayers(2), [{ type: 'villainCard' }], 'a', seeded(i * 7919)), 'villain')!.reversed)
    expect(results.size).toBe(2)
  })

  it('names characters, falling back to the archetype', () => {
    let s = fullSetup(2)
    expect(characterName(s, lib, 'player:a')).toBe(lib.cards[cardOf(s, 'player:a', 'arcana')!.id].name)
    s = play(s, [
      { type: 'nameCharacter', zone: 'player:a', name: ' Fiq ' },
      { type: 'nameCharacter', zone: 'villain', name: 'Krunk' },
    ])
    expect(characterName(s, lib, 'player:a')).toBe('Fiq')
    expect(characterName(s, lib, 'villain')).toBe('Krunk')
  })
})

describe('threads', () => {
  it('sit on the side their question is printed on, one of each per card, and close together', () => {
    let s = fullSetup()
    const card = cardOf(s, 'player:a', 'wants')!.id
    s = play(
      s,
      ['Why would they?', 'Where did it come from?', 'What happens now?', 'What happens now?'].map((word) => ({ type: 'placeThread', card, word, text: '' }) as Action),
      'b',
    )
    const spots = threadSpots(s, lib, card)
    expect(spots.map((p) => [p.side, p.step])).toEqual([['top', 1], ['top', 2], ['bottom', 1]])
    expect(spots[0].t).toMatchObject({ openedBy: 'b', openedTurn: 1 })
    s = play(s, [{ type: 'closeThreads', ids: spots.map((p) => p.t.id), by: 'c' }])
    expect(s.collected.filter((t) => t.closedBy === 'c')).toHaveLength(3)
  })

  it('never stop the party moving on', () => {
    let s = fullSetup()
    s = play(s, [{ type: 'placeThread', card: cardOf(s, 'player:a', 'arcana')!.id, word: 'Why would they?', text: '' }, { type: 'nextScene' }])
    expect(s.turn).toBe(2)
    expect(Object.values(s.threads)).toHaveLength(2)
  })
})

describe('the story', () => {
  it('turns up one Scene at a time and passes to the next player', () => {
    let s = fullSetup(2)
    const first = currentScene(s)!.id
    s = play(s, [{ type: 'setStep', step: 'addThreads' }, { type: 'setStep', step: 'closeThreads' }, { type: 'nextScene' }])
    expect(sceneAt(s, 0)!.id).toBe(first)
    expect(currentScene(s)).toMatchObject({ deck: 'scenes_middle', faceUp: true })
    expect(s).toMatchObject({ step: 'setScene', turnIndex: 1, turn: 2 })
  })

  it('turns up the Ending after the last Middle, and finishing it ends the game', () => {
    let s = fullSetup(2)
    const fin = topInZone(s, 'outcome')!.id
    s = play(s, [{ type: 'nextScene' }, { type: 'nextScene' }, { type: 'nextScene' }, { type: 'nextScene' }])
    expect(currentScene(s)).toMatchObject({ id: fin, faceUp: true })
    expect(s.phase).toBe('play')
    s = play(s, [{ type: 'nextScene' }])
    expect(s.phase).toBe('ended')
  })
})

describe('cards', () => {
  it('cards drawn to the table go under the Current Scene, in order', () => {
    let s = fullSetup(2)
    s = play(s, [
      { type: 'draw', pile: 'items_wands', to: { t: 'table' } },
      { type: 'draw', pile: 'items_swords', to: { t: 'zone', zone: 'story', x: 0, y: Infinity } },
    ])
    expect(cascadeOf(s, 0).map((c) => c.deck)).toEqual(['items_wands', 'items_swords'])
  })

  it('a drawn card is shown to everyone until it is placed or discarded', () => {
    let s = fullSetup(2)
    s = play(s, [{ type: 'reveal', pile: 'items_cups' }, { type: 'reveal', pile: 'sparks' }])
    const id = s.spotlight!.card
    expect(s.cards[id].deck).toBe('items_cups')
    s = play(s, [{ type: 'move', card: id, to: { t: 'zone', zone: 'player:a', x: 0, y: 0 } }])
    expect(s.spotlight).toBeNull()
    expect(decksIn(s, 'player:a')).toEqual(['arcana', 'wants', 'fears', 'items_cups'])
    s = play(s, [{ type: 'reveal', pile: 'sparks' }])
    s = play(s, [{ type: 'move', card: s.spotlight!.card, to: { t: 'pile', pile: 'sparks' } }])
    expect(s.spotlight).toBeNull()
    expect(s.piles.sparks).toHaveLength(40)
  })

  it('an archetype can become a new NPC, but other cards cannot', () => {
    const to = { t: 'zone', zone: 'npc:new', x: 0, y: 0 } as const
    let s = play(fullSetup(2), [{ type: 'reveal', pile: 'arcana' }])
    const card = s.spotlight!.card
    s = play(s, [{ type: 'move', card, to }, { type: 'draw', pile: 'wants', to }])
    const id = Object.keys(s.npcs)[0]
    expect(Object.keys(s.npcs)).toHaveLength(1)
    expect(s.spotlight).toBeNull()
    s = play(s, [{ type: 'draw', pile: 'fears', to: { ...to, zone: `npc:${id}` } }])
    expect(decksIn(s, `npc:${id}`)).toEqual(['arcana', 'fears'])
    s = play(s, [{ type: 'removeNpc', id }])
    expect(s.piles.arcana[0]).toBe(card)
  })

  it('a discarded card goes to the bottom of its deck', () => {
    let s = play(fullSetup(2), [{ type: 'reveal', pile: 'sparks' }])
    const id = s.spotlight!.card
    s = play(s, [{ type: 'move', card: id, to: { t: 'pile', pile: 'sparks' } }])
    expect(s.piles.sparks[0]).toBe(id)
    expect(s.piles.sparks.at(-1)).not.toBe(id)
  })

  it("a removed player's character stays as an NPC", () => {
    const s = play(fullSetup(2), [{ type: 'removePlayer', id: 'b' }])
    expect(decksIn(s, 'npc:b')).toEqual(['arcana', 'wants', 'fears'])
  })
})

describe('layout', () => {
  it('matches the design for the second Scene', () => {
    const s = play(fullSetup(2), [{ type: 'nextScene' }])
    const l = tableLayout(s, lib)
    expect(l.panel).toMatchObject({ w: 600, h: 292, y: 92 })
    expect(l.boxes.map((b) => [b.zone, b.x, b.y, b.w])).toEqual([
      ['player:a', 40, 840, 580],
      ['player:b', 40, 1308, 580],
      ['villain', 1300, 840, 580],
    ])
    const open = tableLayout(s, lib, { expanded: 'villain' }).boxes.find((b) => b.zone === 'villain')!
    expect(open).toMatchObject({ x: 980, w: 900 })
  })

  it('stays on the table and gives every card in play a place, all the way to the Ending', () => {
    let s = play(fullSetup(6), [{ type: 'draw', pile: 'arcana', to: { t: 'zone', zone: 'npc:new', x: 0, y: 0 } }])
    for (let i = 0; i < 6; i++) {
      s = play(s, [{ type: 'draw', pile: 'items_cups', to: { t: 'table' } }, { type: 'draw', pile: 'items_wands', to: { t: 'table' } }])
      const l = tableLayout(s, lib)
      for (const c of Object.values(s.cards)) if (c.loc.t === 'zone') expect(l.cards[c.id]).toBeTruthy()
      for (const p of Object.values(l.cards)) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x + 180).toBeLessThanOrEqual(1920)
        expect(p.y + 252).toBeLessThanOrEqual(l.height)
      }
      s = play(s, [{ type: 'nextScene' }])
    }
  })
})

describe('rooms from the previous version', () => {
  it('untucks cards, maps old steps and keeps Threads', () => {
    const s = fullSetup(2) as any
    const arc = cardOf(s, 'player:a', 'arcana')!.id
    const want = cardOf(s, 'player:a', 'wants')!.id
    delete s.npcs
    delete s.villainName
    delete s.cards[arc].chosen
    s.cards[want].loc = { t: 'tuck', parent: arc }
    s.step = 'bridge'
    s.spotlight = { card: arc, by: null }
    const old = s.piles.sparks.pop()
    s.piles.discard = [old]
    s.cards[old].loc = { t: 'pile', pile: 'discard' }
    const n = normalize(s)
    expect(n.piles.sparks[0]).toBe(old)
    expect(n.piles.discard).toBeUndefined()
    expect(n.cards[want].loc).toMatchObject({ zone: 'player:a' })
    expect(n.cards[arc].chosen).toBe(true)
    expect(n).toMatchObject({ step: 'closeThreads', npcs: {}, spotlight: null })
  })
})

describe('scoring', () => {
  it('gives +3 to the favourite moment', () => {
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
