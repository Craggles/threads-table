import { createContext, useContext } from 'react'
import type { CardLibrary } from '../game/cards'
import type { Action } from '../game/reducer'
import type { Edge, GameState } from '../game/state'

export type Menu =
  | { kind: 'card'; id: string; x: number; y: number }
  | { kind: 'pile'; pile: string; x: number; y: number }
  | { kind: 'player'; pid: string; x: number; y: number }

export type ThreadEdit =
  | { mode: 'new'; card: string; edge: Edge; x: number; y: number }
  | { mode: 'edit'; id: string; x: number; y: number }

export type Pick = { kind: 'tuck'; card: string } | { kind: 'drawUnder'; pile: string; fall?: boolean } | { kind: 'thread' }

export type Dialog =
  | { kind: 'close'; preselect: string[] }
  | { kind: 'moveOnWarn' }
  | { kind: 'newGame' }
  | { kind: 'profile' }
  | { kind: 'help' }
  | { kind: 'pickCard'; pile: string }
  | { kind: 'bigCard'; id: string }

export interface Ui {
  hover: string | null
  menu: Menu | null
  threadEdit: ThreadEdit | null
  pick: Pick | null
  dialog: Dialog | null
  drawerOpen: boolean
  historyOpen: boolean
  /** The setup step whose full-screen panel was hidden to look at the table. */
  stageHidden: string | null
}

export const initialUi: Ui = { hover: null, menu: null, threadEdit: null, pick: null, dialog: null, drawerOpen: false, historyOpen: false, stageHidden: null }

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
  /** Show the explanation lines in the guide (a per-browser preference). */
  explain: boolean
  setExplain: (v: boolean) => void
}

export const Ctx = createContext<GameCtx | null>(null)

export function useGame() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useGame outside provider')
  return c
}
