export type Loc =
  | { t: 'pile'; pile: string }
  | { t: 'zone'; zone: string; x: number; y: number }
  | { t: 'tuck'; parent: string }

export interface CardState {
  id: string
  deck: string
  faceUp: boolean
  reversed: boolean
  loc: Loc
  z: number
}

export type Edge = 'top' | 'bottom'

export interface Thread {
  id: string
  card: string
  edge: Edge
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
  /** Where the guide is: a setup step or a turn step (see STEPS in guide.ts). */
  step: Step
  /** During the character introductions: which player (index in order) is introducing. */
  stageIdx: number
  /** Story column of the Current Scene. Coming up is the column after it. */
  currentCol: number
  players: Record<string, Player>
  order: string[]
  turnIndex: number
  turn: number
  cards: Record<string, CardState>
  piles: Record<string, string[]>
  threads: Record<string, Thread>
  collected: ClosedThread[]
  z: number
  seq: number
  spotlight: { card: string; by: string | null } | null
  votes: Record<string, string>
  votesRevealed: boolean
  log: LogEntry[]
}

export type Step =
  | 'players'
  | 'characters'
  | 'villain'
  | 'villainThreads'
  | 'scenes'
  | 'firstThreads'
  | 'moveOn'
  | 'problems'
  | 'bridge'
  | 'opened'

export const PLAYER_COLORS = ['#E4572E', '#2E86AB', '#7FB800', '#B07BAC', '#F2A541', '#17BEBB', '#D7263D', '#8D6A9F']
/** A player colour lightened enough to read as text on the dark teal. */
export const nameColor = (c: string | undefined) => (c ? `color-mix(in srgb, ${c} 55%, #fff)` : undefined)
export const MAX_PLAYERS = 6
export const LOG_CAP = 300
