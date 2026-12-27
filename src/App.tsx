import { useEffect, useRef, useState } from 'react'
import { BrushDefs } from './components/Brush'
import { CardFace, ThreadCard } from './components/CardFace'
import { Centered, Notice, Room } from './components/Room'
import { Tell, tell } from './components/Tell'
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
      <Notice>
        <p>Couldn't load the cards: {err}</p>
        <p className="muted">If you've just edited cards.json, check it's still valid JSON (a missing comma is the usual culprit).</p>
      </Notice>
    )
  if (!lib) return <Notice>Shuffling…</Notice>

  const m = hash.match(/^#\/r\/([a-z0-9]+)/i)
  return (
    <>
      <BrushDefs />
      <Tell />
      {m ? <Room key={m[1]} roomId={m[1].toLowerCase()} lib={lib} /> : hash.startsWith('#/cards') ? <Gallery lib={lib} deck={hash.split('/')[2]} /> : <Home lib={lib} />}
    </>
  )
}

function Home({ lib }: { lib: CardLibrary }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [code, setCode] = useState('')
  const codeRef = useRef<HTMLInputElement>(null)
  const wait = (el: Element) => tell(el, 'Still setting up your table. It only takes a moment.')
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
  // Accept a pasted room link as well as a bare code.
  const room = (code.match(/#\/r\/([a-z0-9]+)/i)?.[1] ?? code).trim()
  const join = () => {
    if (room) location.hash = `#/r/${room}`
    else tell(codeRef.current, 'Enter a room code, or paste the link you were sent.')
  }
  return (
    <Centered>
      <h1 className="title">Threads</h1>
      {joining ? (
        <form
          className="start-box join"
          onSubmit={(e) => {
            e.preventDefault()
            join()
          }}
          onKeyDown={(e) => e.key === 'Escape' && setJoining(false)}
        >
          <input ref={codeRef} placeholder="Room code" aria-label="Room code or link" value={code} autoFocus onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="primary big">
            Join game
          </button>
          <button type="button" className="big" onClick={() => setJoining(false)}>
            Back
          </button>
        </form>
      ) : (
        <div className="start-box">
          <button className="primary big" onClick={(e) => (busy ? wait(e.currentTarget) : void create())}>
            {busy ? 'Setting up…' : 'New game'}
          </button>
          <button className="big" onClick={(e) => (busy ? wait(e.currentTarget) : setJoining(true))}>
            Join game
          </button>
          {err && <p className="warn">{err}</p>}
        </div>
      )}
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
