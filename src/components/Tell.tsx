// Buttons are never disabled. If one can't do its job yet, it says why, right where you clicked.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

interface Told {
  id: number
  text: string
  x: number
  top: number
  bottom: number
}

let told: Told | null = null
let count = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const set = (t: Told | null) => {
  told = t
  listeners.forEach((l) => l())
}

// The next press clears it, so it never hangs around once you've moved on.
window.addEventListener('pointerdown', () => told && set(null), true)

/** Show `text` beside an element or a point on screen. If it's a text field, put the cursor in it too. */
export function tell(at: Element | { x: number; y: number } | null, text: string) {
  const r = at instanceof Element ? at.getBoundingClientRect() : null
  const p = at && !(at instanceof Element) ? at : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  if (at instanceof HTMLInputElement) at.focus()
  set({ id: ++count, text, x: r ? r.left + r.width / 2 : p.x, top: r ? r.top : p.y, bottom: r ? r.bottom : p.y })
  clearTimeout(timer)
  timer = setTimeout(() => set(null), 2500 + text.length * 45)
}

export function Tell() {
  const t = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => told,
  )
  return <div role="alert">{t && <Bubble key={t.id} t={t} />}</div>
}

function Bubble({ t }: { t: Told }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: t.x, top: t.top })
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current!
    const above = t.top - h - 10
    const top = above > 8 ? above : t.bottom + 10
    setPos({ left: Math.max(8, Math.min(t.x - w / 2, window.innerWidth - w - 8)), top: Math.max(8, Math.min(top, window.innerHeight - h - 8)) })
  }, [t])
  return (
    <div className="tell" ref={ref} style={pos}>
      {t.text}
    </div>
  )
}
