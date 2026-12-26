// The brush strokes from the Figma designs, inlined once as SVG symbols and reused by every card.
// (Inline SVG rather than CSS masks: masks with complex SVGs don't render in some Safari versions.)
import type { CSSProperties } from 'react'
import bandSvg from '../assets/brush-band.svg?raw'
import lineUrl from '../assets/brush-line.svg'
import threadSvg from '../assets/brush-thread.svg?raw'

function parse(svg: string) {
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 100 100'
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  return { viewBox, inner }
}
const band = parse(bandSvg)
const thread = parse(threadSvg)

/** Render once, near the root. */
export function BrushDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <symbol id="brush-band" viewBox={band.viewBox} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: band.inner }} />
        <symbol id="brush-thread" viewBox={thread.viewBox} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: thread.inner }} />
      </defs>
    </svg>
  )
}

/** A brush shape stretched to fill its box. `color` sets the band's colour (the thread stroke has its own). */
export function Brush({ kind, color, className, style }: { kind: 'band' | 'thread'; color?: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={{ fill: color, ...style }} preserveAspectRatio="none" aria-hidden>
      <use href={`#brush-${kind}`} width="100%" height="100%" />
    </svg>
  )
}

/** The long painted line that crosses the log-in and setup screens. Sits behind its container's content. */
export function BrushLine() {
  return <img className="brush-line" src={lineUrl} alt="" />
}
