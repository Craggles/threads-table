import { useEffect, useState } from 'react'
import { Centered, Room } from './components/Room'
import { loadLibrary, type CardLibrary } from './game/cards'
import { createRoom } from './sync'

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export function App() {
  const [lib, setLib] = useState<CardLibrary | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const hash = useHash()

  useEffect(() => {
    loadLibrary().then(setLib, (e) => setErr(String(e.message ?? e)))
  }, [])

  if (err)
    return (
      <Centered>
        <p>Couldn't load the cards: {err}</p>
        <p className="muted">If you've just edited cards.json, check it's still valid JSON (a missing comma is the usual culprit).</p>
      </Centered>
    )
  if (!lib) return <Centered>Shuffling…</Centered>

  const m = hash.match(/^#\/r\/([a-z0-9]+)/i)
  if (m) return <Room key={m[1]} roomId={m[1].toLowerCase()} lib={lib} />
  return <Home lib={lib} />
}

function Home({ lib }: { lib: CardLibrary }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const create = async () => {
    setBusy(true)
    setErr(null)
    try {
      const id = await createRoom(lib)
      location.hash = `#/r/${id}`
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Centered>
      <h1 className="title">Threads</h1>
      <p className="subtitle">A play-test table for the storytelling card game</p>
      <div className="join-box">
        <button className="primary big" onClick={create} disabled={busy}>
          {busy ? 'Setting the table…' : 'Create a room'}
        </button>
        <p className="muted small">You'll get a link to share with the others.</p>
        <div className="or">or join with a room code</div>
        <div className="row">
          <input placeholder="Room code" value={code} onChange={(e) => setCode(e.target.value.trim())} onKeyDown={(e) => e.key === 'Enter' && code && (location.hash = `#/r/${code}`)} />
          <button onClick={() => code && (location.hash = `#/r/${code}`)} disabled={!code}>
            Join
          </button>
        </div>
        {err && <p className="warn">{err}</p>}
      </div>
      <p className="muted small">Cards v{lib.version}</p>
    </Centered>
  )
}
