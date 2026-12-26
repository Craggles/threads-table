import { useEffect, useState } from 'react'
import { BrushDefs } from './components/Brush'
import { CardFace, ThreadCard } from './components/CardFace'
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
  return (
    <>
      <BrushDefs />
      {m ? <Room key={m[1]} roomId={m[1].toLowerCase()} lib={lib} /> : hash.startsWith('#/cards') ? <Gallery lib={lib} deck={hash.split('/')[2]} /> : <Home lib={lib} />}
    </>
  )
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

/** Every card in a deck at the print design size, front and back: #/cards or #/cards/<deck key>. */
function Gallery({ lib, deck }: { lib: CardLibrary; deck?: string }) {
  const key = deck && lib.decks[deck] ? deck : lib.deckOrder[0]
  return (
    <div className="gallery">
      <div className="gallery-nav">
        {lib.deckOrder.map((k) => (
          <a key={k} href={`#/cards/${k}`} className={k === key ? 'on' : ''}>
            {lib.decks[k].label}
          </a>
        ))}
      </div>
      <div className="gallery-grid">
        {key === lib.deckOrder[0] && (
          <div className="gallery-pair">
            {lib.thread.sides.map((_, i) => (
              <ThreadCard key={i} thread={lib.thread} side={i} width={180} />
            ))}
          </div>
        )}
        {lib.cardsByDeck[key].map((id) => (
          <div key={id} className="gallery-pair">
            <CardFace lib={lib} cardId={id} deck={key} faceUp width={180} />
            <CardFace lib={lib} cardId={id} deck={key} faceUp={false} width={180} />
          </div>
        ))}
      </div>
    </div>
  )
}
