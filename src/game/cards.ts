// Card content is loaded from public/cards.json at startup. Nothing here hard-codes card text.

export type DeckKey = string

export interface CardDef {
  id: string
  deck: DeckKey
  name: string
  text?: string
  upright?: string
  reversed?: string
  use?: string
  asks?: string
  note?: string
  group?: string
  suit?: string
  image?: string | null
}

export interface DeckDef {
  key: DeckKey
  label: string
  bg: string
  fg: string
  reversible: boolean
  backImage?: string | null
  /** Text printed on the card back, if different from the deck name. */
  backLabel?: string
  kind: 'arcana' | 'item' | 'thing' | 'scene' | 'plain'
}

export interface CastDef {
  id: string
  name: string
  text: string
  bg: string
  fg: string
}

export interface CardLibrary {
  version: string
  decks: Record<DeckKey, DeckDef>
  deckOrder: DeckKey[]
  cards: Record<string, CardDef>
  cardsByDeck: Record<DeckKey, string[]>
  cast: CastDef[]
  thread: { bg: string; fg: string; questionWords: string[] }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function buildLibrary(json: any): CardLibrary {
  const decks: Record<string, DeckDef> = {}
  const deckOrder: string[] = []
  const cards: Record<string, CardDef> = {}
  const cardsByDeck: Record<string, string[]> = {}

  const addDeck = (key: string, d: any, kind: DeckDef['kind'], label?: string) => {
    decks[key] = {
      key,
      label: label ?? d.label ?? key,
      bg: d.colors?.bg ?? '#eee',
      fg: d.colors?.fg ?? '#333',
      reversible: !!d.reversible,
      backImage: d.backImage ?? null,
      backLabel: d.backLabel,
      kind,
    }
    deckOrder.push(key)
    cardsByDeck[key] = []
  }
  const addCard = (deck: string, c: any, extra: Partial<CardDef> = {}) => {
    cards[c.id] = { ...c, ...extra, deck }
    cardsByDeck[deck].push(c.id)
  }

  for (const [key, d] of Object.entries<any>(json.decks ?? {})) {
    const kind: DeckDef['kind'] = d.reversible
      ? 'arcana'
      : key.startsWith('scenes')
        ? 'scene'
        : key === 'things'
          ? 'thing'
          : 'plain'
    addDeck(key, d, kind)
    for (const c of d.cards ?? []) addCard(key, c)
  }

  // Items: one deck per suit, so each suit is its own pile.
  if (json.items) {
    for (const [suitKey, s] of Object.entries<any>(json.items.suits ?? {})) {
      const key = `items_${suitKey}`
      addDeck(key, { ...json.items, backImage: s.backImage ?? json.items.backImage }, 'item', `${json.items.label ?? 'Items'} · ${s.label}`)
      for (const c of s.cards ?? []) addCard(key, c, { suit: s.label })
    }
  }

  const cast: CastDef[] = (json.cast ?? []).map((c: any) => ({
    id: c.id,
    name: c.name,
    text: c.text ?? '',
    bg: c.colors?.bg ?? '#eee',
    fg: c.colors?.fg ?? '#333',
  }))

  return {
    version: json.version ?? '',
    decks,
    deckOrder,
    cards,
    cardsByDeck,
    cast,
    thread: {
      bg: json.thread?.colors?.bg ?? '#FCE0EE',
      fg: json.thread?.colors?.fg ?? '#B0306A',
      questionWords: json.thread?.questionWords ?? ['Why?', 'How?', 'Who?', 'Where from?', 'What next?'],
    },
  }
}

export async function loadLibrary(): Promise<CardLibrary> {
  // Cache-bust so edits to cards.json show up on the next page load.
  const res = await fetch(`./cards.json?v=${Date.now()}`)
  if (!res.ok) throw new Error(`Could not load cards.json (${res.status})`)
  return buildLibrary(await res.json())
}

/** Resolve an image path from cards.json: absolute URLs as-is, anything else relative to the site. */
export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^(https?:|data:)/.test(path)) return path
  return `./${path.replace(/^\.?\//, '')}`
}
