// Lets a card slide from wherever it was last seen on screen (the reading view, a deck, a drag) to its new home,
// even though those are different elements.
const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)'
const seen = new Map<string, { rect: DOMRect; at: number }>()

export function remember(id: string, el: Element | null) {
  if (el) seen.set(id, { rect: el.getBoundingClientRect(), at: performance.now() })
}

/** Slide `el` in from where `id` was remembered. `scale` is the scale of the space `el` lives in. */
export function arrive(id: string, el: HTMLElement | null, scale = 1) {
  const from = seen.get(id)
  seen.delete(id)
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!from || performance.now() - from.at > 1500) {
    el.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE })
    return
  }
  const to = el.getBoundingClientRect()
  const dx = (from.rect.left + from.rect.width / 2 - to.left - to.width / 2) / scale
  const dy = (from.rect.top + from.rect.height / 2 - to.top - to.height / 2) / scale
  el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.rect.width / to.width})` }, { transform: 'none' }], { duration: 520, easing: EASE })
}
