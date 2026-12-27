import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CardLibrary } from '../game/cards'
import { normalize, type Action } from '../game/reducer'
import { MAX_PLAYERS, PLAYER_COLORS, type GameState } from '../game/state'
import { RoomSync, getMyPid, makeId, setMyPid } from '../sync'
import { BrushLine } from './Brush'
import { ColorRow } from './ColorRow'
import { Game } from './Game'
import { tell } from './Tell'

export function Room({ roomId, lib }: { roomId: string; lib: CardLibrary }) {
  const sync = useMemo(() => new RoomSync(roomId, lib), [roomId, lib])
  useEffect(() => {
    void sync.start()
    return () => sync.stop()
  }, [sync])
  const snap = useSyncExternalStore(sync.subscribe, sync.getSnapshot)
  // Rooms saved by an earlier version are brought up to date before anything reads them.
  const state = useMemo(() => snap.state && normalize(structuredClone(snap.state)), [snap.state])
  const [me, setMe] = useState<string | null>(() => getMyPid(roomId))

  const joined = !!(me && state?.players[me])
  useEffect(() => {
    sync.setPresence(joined ? me : null)
  }, [sync, me, joined])

  const dispatch = useCallback((a: Action) => sync.dispatch(a, me), [sync, me])
  const undo = useCallback(() => sync.undo(me), [sync, me])
  const switchPlayer = useCallback(() => {
    setMyPid(roomId, null)
    setMe(null)
  }, [roomId])

  if (snap.status === 'loading') return <Notice>Opening the table…</Notice>
  if (snap.status === 'missing')
    return (
      <Notice>
        <p>There's no room called “{roomId}”. It may have been mistyped.</p>
        <a href="#/">Back to the start</a>
      </Notice>
    )
  if (snap.status === 'error' || !state)
    return (
      <Notice>
        <p>Couldn't reach the server: {snap.error}</p>
        <p className="muted">If nobody has played for a week, the free Supabase project may be paused. See the README for how to wake it up.</p>
      </Notice>
    )

  if (!joined) {
    return (
      <Join
        s={state}
        onJoin={(pid, player) => {
          if (player) sync.dispatch({ type: 'join', player }, pid)
          setMyPid(roomId, pid)
          setMe(pid)
        }}
      />
    )
  }

  return (
    <>
      <Game s={state} lib={lib} me={me!} roomId={roomId} dispatch={dispatch} undo={undo} undoLabel={snap.undoLabel} online={snap.online} switchPlayer={switchPlayer} />
      {snap.error && (
        <div className="toast" onClick={() => sync.clearError()}>
          {snap.error} <span className="muted">(click to dismiss)</span>
        </div>
      )}
      {snap.syncing && <div className="sync-dot" title="Saving…" />}
    </>
  )
}

function Join({ s, onJoin }: { s: GameState; onJoin: (pid: string, player?: { id: string; name: string; color: string }) => void }) {
  const used = new Set(Object.values(s.players).map((p) => p.color))
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState(PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0])
  const players = s.order.map((id) => s.players[id]).filter(Boolean)
  const full = players.length >= MAX_PLAYERS
  const submit = () => {
    const n = name.trim()
    if (!n) return tell(nameRef.current, 'What should we call you? Type your name first.')
    const pid = makeId(8)
    onJoin(pid, { id: pid, name: n, color })
  }
  return (
    <Centered>
      <h1 className="title">Threads</h1>
      <div className="start-box join">
        {full ? (
          <p className="warn">The table already has {MAX_PLAYERS} players. You can still join, but it's built for up to {MAX_PLAYERS}.</p>
        ) : null}
        <div className="name-and-color">
        <input ref={nameRef} placeholder="Player name" aria-label="Player name" value={name} maxLength={20} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <ColorRow value={color} others={players} onPick={setColor} />
        </div>
        <button className="primary big" onClick={submit}>
          Take a seat
        </button>
        {players.length > 0 && (
          <div className="rejoin">
            <p className="muted">Already at the table? Pick your name:</p>
            {players.map((p) => (
              <button key={p.id} className="pill" style={{ ['--pc' as string]: p.color }} onClick={() => onJoin(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </Centered>
  )
}

export function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="centered">
      <BrushLine />
      {children}
    </div>
  )
}

/** A full-screen message, on a solid panel so it stays readable over the painted line. */
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <Centered>
      <h1 className="title">Threads</h1>
      <div className="notice">{children}</div>
    </Centered>
  )
}
