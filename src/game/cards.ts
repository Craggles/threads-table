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
  /** Card background. */
  light: string
  /** Accent: bands, borders, card backs. */
  mid: string
  /** Text. */
  dark: string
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
  light: string
  mid: string
  dark: string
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
/** Light / mid / dark from cards.json, accepting the older bg / fg pair too. */
function palette(c: any): { light: string; mid: string; dark: string } {
  return {
    light: c?.light ?? c?.bg ?? '#eeeeee',
    mid: c?.mid ?? c?.fg ?? '#888888',
    dark: c?.dark ?? c?.fg ?? '#333333',
  }
}

export function buildLibrary(json: any): CardLibrary {
  const decks: Record<string, DeckDef> = {}
  const deckOrder: string[] = []
  const cards: Record<string, CardDef> = {}
  const cardsByDeck: Record<string, string[]> = {}

  const addDeck = (key: string, d: any, kind: DeckDef['kind'], label?: string) => {
    decks[key] = {
      key,
      label: label ?? d.label ?? key,
      ...palette(d.colors),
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
    ...palette(c.colors),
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

/** Light or dark text, whichever reads better on the deck's mid colour (card backs, face-down strips). */
export function onMid(d: { light: string; mid: string; dark: string }): string {
  const hex = d.mid.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum < 0.2 ? d.light : d.dark
}

/** Resolve an image path from cards.json: absolute URLs as-is, anything else relative to the site. */
export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^(https?:|data:)/.test(path)) return path
  return `./${path.replace(/^\.?\//, '')}`
}
