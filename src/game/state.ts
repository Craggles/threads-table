export type Loc =
  | { t: 'pile'; pile: string }
  | { t: 'zone'; zone: string; x: number; y: number }

export interface CardState {
  id: string
  deck: string
  faceUp: boolean
  reversed: boolean
  /** Archetypes: upright or inverted has been settled, so the card shows only that side. */
  chosen?: boolean
  loc: Loc
  z: number
}

export interface Thread {
  id: string
  card: string
  /** The question. It decides which side of the card the Thread sticks out of. */
  word: string | null
  text: string
  openedBy: string | null
  openedTurn: number
}

export interface ClosedThread extends Thread {
  closedBy: string
  closedTurn: number
  cardName: string
}

export interface Player {
  id: string
  name: string
  color: string
  seat: number
  /** The name of the character they play. */
  charName?: string
}

export interface Npc {
  id: string
  name: string
  seat: number
}

export interface LogEntry {
  t: number
  pid: string | null
  text: string
  kind?: string
}

export interface GameState {
  schema: 1
  gameNo: number
  phase: 'setup' | 'play' | 'ended'
  /** Where the game is: a setup step, or a phase of the Current Scene. */
  step: Step
  /** During the character introductions: which player (index in order) is introducing. */
  stageIdx: number
  /** Story column of the Current Scene. */
  currentCol: number
  players: Record<string, Player>
  npcs: Record<string, Npc>
  villainName: string
  order: string[]
  /** Who sets the Current Scene. */
  turnIndex: number
  /** Scene number, from 1. */
  turn: number
  cards: Record<string, CardState>
  piles: Record<string, string[]>
  threads: Record<string, Thread>
  collected: ClosedThread[]
  z: number
  seq: number
  /** A card just drawn, shown large to everyone until it's placed or put back. */
  spotlight: { card: string; by: string | null } | null
  votes: Record<string, string>
  votesRevealed: boolean
  log: LogEntry[]
}

export type SetupStep = 'players' | 'characters' | 'villain' | 'villainThreads' | 'scenes'
export type PlayStep = 'setScene' | 'addThreads' | 'closeThreads'
export type Step = SetupStep | PlayStep

// From the card palette: Wants, Archetypes, Objects, Sparks, Out of the Blue, Opening, Ending, Threads.
export const PLAYER_COLORS = ['#5EBCAA', '#C293B7', '#F09DA3', '#F8E445', '#77C8D0', '#EBC07B', '#EC956B', '#D3DAF0']
/** A player colour lightened enough to read as text on the dark teal. */
export const nameColor = (c: string | undefined) => (c ? `color-mix(in srgb, ${c} 55%, #fff)` : undefined)
export const MAX_PLAYERS = 6
export const LOG_CAP = 300
