import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CardLibrary } from '../game/cards'
import { isCharacter, type Action } from '../game/reducer'
import type { GameState } from '../game/state'
import { Dialogs } from './Dialogs'
import { Ctx, initialUi, type GameCtx, type Ui } from './GameContext'
import { GuideBar, Stage } from './Guide'
import { Menus } from './Menus'
import { EndGame, Spotlight } from './Overlays'
import { Table } from './Table'
import { ThreadEditor } from './ThreadEditor'
import { BottomBar, History, TopBar } from './TopBar'

interface Props {
  s: GameState
  lib: CardLibrary
  me: string
  roomId: string
  dispatch: (a: Action) => void
  undo: () => void
  undoLabel: string | null
  online: string[]
  switchPlayer: () => void
}

function readExplain() {
  try {
    return localStorage.getItem('threads.explain') !== 'off'
  } catch {
    return true
  }
}

export function Game(props: Props) {
  const [ui, setUiState] = useState<Ui>(initialUi)
  const setUi = useCallback((patch: Partial<Ui>) => setUiState((u) => ({ ...u, ...patch })), [])
  const [explain, setExplainState] = useState(readExplain)
  const setExplain = useCallback((v: boolean) => {
    setExplainState(v)
    try {
      localStorage.setItem('threads.explain', v ? 'on' : 'off')
    } catch {
      /* preference just won't be remembered */
    }
  }, [])
  const g: GameCtx = useMemo(() => ({ ...props, ui, setUi, explain, setExplain }), [props, ui, setUi, explain, setExplain])
  useShortcuts(g)

  return (
    <Ctx.Provider value={g}>
      <div className="game">
        <TopBar />
        <GuideBar />
        <div className="main">
          <div className="table-wrap">
            <Table />
          </div>
          <History />
        </div>
        <BottomBar />
        <Stage />
        <Menus />
        <ThreadEditor />
        <Dialogs />
        <Spotlight />
        <EndGame />
      </div>
    </Ctx.Provider>
  )
}

function useShortcuts(g: GameCtx) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        g.undo()
        return
      }
      if (e.key === 'Escape') {
        g.setUi({ pick: null, menu: null, threadEdit: null, dialog: null, drawerOpen: false })
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const id = g.ui.hover && g.s.cards[g.ui.hover] ? g.ui.hover : null
      if (!id || g.s.cards[id].loc.t === 'pile') return
      const at = { x: window.innerWidth / 2 - 150, y: window.innerHeight / 3 }
      switch (e.key.toLowerCase()) {
        case 'f':
          g.dispatch({ type: 'flip', card: id })
          break
        case 'r':
          g.dispatch({ type: 'rotate', card: id })
          break
        case 't':
          e.preventDefault()
          g.setUi({ threadEdit: { mode: 'new', card: id, edge: 'top', ...at } })
          break
        case 'b':
          if (isCharacter(g.s, g.lib, id)) {
            e.preventDefault()
            g.setUi({ threadEdit: { mode: 'new', card: id, edge: 'bottom', ...at } })
          }
          break
        case ' ':
          e.preventDefault()
          g.setUi({ dialog: g.ui.dialog ? null : { kind: 'bigCard', id } })
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [g])
}
