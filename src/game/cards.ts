// Card content is loaded from public/cards.json at startup. Nothing here hard-codes card text.

export type DeckKey = string

export interface CardDef {
  id: string
  deck: DeckKey
  /** Name on one line, for menus and the log. */
  name: string
  /** Name as laid out on the card, keeping designed line breaks. */
  nameLines: string
  text?: string
  upright?: string
  reversed?: string
  use?: string
  note?: string
  suit?: string
  /** Sparks cards: labelled prompts. */
  fields?: { label: string; value: string }[]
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
  /** Small label above the name on the front. */
  cardLabel: string
  /** Text printed on the card back, and an optional second line under a rule. */
  backLabel: string
  backSubLabel?: string
  /** Small text at the foot of the card back (e.g. an Object suit's theme). */
  backFooter?: string
  nameSize: 'large' | 'small'
  layout: 'band' | 'fields'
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

export interface ThreadDef {
  label: string
  light: string
  mid: string
  dark: string
  /** The two sides of a Thread card, four prompts each (top, left, right, bottom). */
  sides: string[][]
  /** All prompts, in order. */
  prompts: string[]
}

export interface CardLibrary {
  version: string
  decks: Record<DeckKey, DeckDef>
  deckOrder: DeckKey[]
  cards: Record<string, CardDef>
  cardsByDeck: Record<DeckKey, string[]>
  cast: CastDef[]
  thread: ThreadDef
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

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ')

const FIELD_KEYS = ['name', 'noun', 'quirk', 'adjective', 'place']

export function buildLibrary(json: any): CardLibrary {
  const decks: Record<string, DeckDef> = {}
  const deckOrder: string[] = []
  const cards: Record<string, CardDef> = {}
  const cardsByDeck: Record<string, string[]> = {}

  const addDeck = (key: string, d: any, kind: DeckDef['kind'], over: Partial<DeckDef> = {}) => {
    const label = over.label ?? d.label ?? key
    decks[key] = {
      key,
      label,
      ...palette(d.colors),
      reversible: !!d.reversible,
      backImage: d.backImage ?? null,
      cardLabel: d.cardLabel ?? label,
      backLabel: d.backLabel ?? label,
      backSubLabel: d.backSubLabel,
      backFooter: d.backFooter,
      nameSize: d.nameSize === 'small' ? 'small' : 'large',
      layout: d.layout === 'fields' ? 'fields' : 'band',
      kind,
      ...over,
    }
    deckOrder.push(key)
    cardsByDeck[key] = []
  }
  const addCard = (deck: string, c: any, extra: Partial<CardDef> = {}) => {
    const raw = String(c.name ?? c.id)
    const fields = decks[deck].layout === 'fields' ? FIELD_KEYS.filter((k) => c[k]).map((k) => ({ label: k, value: String(c[k]) })) : undefined
    cards[c.id] = { ...c, ...extra, deck, name: oneLine(raw), nameLines: raw, fields }
    cardsByDeck[deck].push(c.id)
  }

  for (const [key, d] of Object.entries<any>(json.decks ?? {})) {
    const kind: DeckDef['kind'] = d.reversible ? 'arcana' : key.startsWith('scenes') ? 'scene' : key === 'things' ? 'thing' : 'plain'
    addDeck(key, d, kind)
    for (const c of d.cards ?? []) addCard(key, c)
  }

  // Objects: one deck per suit, so each suit is its own pile.
  if (json.items) {
    const it = json.items
    for (const [suitKey, s] of Object.entries<any>(it.suits ?? {})) {
      const key = `items_${suitKey}`
      addDeck(key, { ...it, backImage: s.backImage ?? it.backImage }, 'item', {
        label: `${it.label ?? 'Objects'} · ${s.label}`,
        cardLabel: `${it.cardLabel ?? it.label ?? 'Objects'} – ${s.label}`,
        backLabel: it.backLabel ?? it.label ?? 'Objects',
        backSubLabel: s.label,
        backFooter: s.theme,
      })
      for (const c of s.cards ?? []) addCard(key, c, { suit: s.label })
    }
  }

  const cast: CastDef[] = (json.cast ?? []).map((c: any) => ({ id: c.id, name: c.name, text: c.text ?? '', ...palette(c.colors) }))

  const t = json.thread ?? {}
  const sides: string[][] = t.sides ?? [t.questionWords ?? ['Why?', 'How?', 'Who?', 'Where from?', 'What next?']]
  return {
    version: json.version ?? '',
    decks,
    deckOrder,
    cards,
    cardsByDeck,
    cast,
    thread: { label: t.label ?? 'Threads', ...palette(t.colors), sides, prompts: sides.flat() },
  }
}

export async function loadLibrary(): Promise<CardLibrary> {
  // Cache-bust so edits to cards.json show up on the next page load.
  const res = await fetch(`./cards.json?v=${Date.now()}`)
  if (!res.ok) throw new Error(`Could not load cards.json (${res.status})`)
  return buildLibrary(await res.json())
}

/** Light or dark text, whichever reads better on the deck's mid colour (bands, card backs, face-down strips). */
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
