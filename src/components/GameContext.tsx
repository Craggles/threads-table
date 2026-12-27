import { createContext, useContext } from 'react'
import type { CardLibrary } from '../game/cards'
import type { Action } from '../game/reducer'
import type { GameState } from '../game/state'

export type Menu =
  | { kind: 'card'; id: string; x: number; y: number }
  | { kind: 'pile'; pile: string; x: number; y: number }
  | { kind: 'player'; pid: string; x: number; y: number }
  | { kind: 'npc'; id: string; x: number; y: number }

export type ThreadEdit =
  | { mode: 'new'; card: string; x: number; y: number }
  | { mode: 'edit'; id: string; x: number; y: number }

export type Dialog =
  | { kind: 'close'; preselect: string[] }
  | { kind: 'newGame' }
  | { kind: 'profile' }
  | { kind: 'help' }
  | { kind: 'pickCard'; pile: string }
  | { kind: 'bigCard'; id: string }

export interface Ui {
  hover: string | null
  menu: Menu | null
  threadEdit: ThreadEdit | null
  /** Choosing which card to put a Thread on. */
  pickThread: boolean
  /** The card being given a place on the table. */
  placing: string | null
  /** The drawn card this browser has looked past. */
  revealDocked: string | null
  dialog: Dialog | null
  drawerOpen: boolean
  historyOpen: boolean
  /** The setup step whose full-screen panel was hidden to look at the table. */
  stageHidden: string | null
}

export const initialUi: Ui = { hover: null, menu: null, threadEdit: null, pickThread: false, placing: null, revealDocked: null, dialog: null, drawerOpen: false, historyOpen: false, stageHidden: null }

export interface GameCtx {
  s: GameState
  lib: CardLibrary
  me: string
  roomId: string
  dispatch: (a: Action) => void
  undo: () => void
  undoLabel: string | null
  online: string[]
  ui: Ui
  setUi: (patch: Partial<Ui>) => void
  switchPlayer: () => void
  /** Show the explanation lines during setup (a per-browser preference). */
  explain: boolean
  setExplain: (v: boolean) => void
}

export const Ctx = createContext<GameCtx | null>(null)

export function useGame() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useGame outside provider')
  return c
}
