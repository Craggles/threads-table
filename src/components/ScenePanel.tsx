import type { ReactNode } from 'react'
import type { Rect } from '../game/layout'
import { activePlayer, currentScene, playerName } from '../game/reducer'
import type { PlayStep } from '../game/state'
import { useGame } from './GameContext'

/** Round the Current Scene, in the colour of the player whose turn it is: whose go it is, what to do, and the button to the next step. */
export function ScenePanel({ rect }: { rect: Rect }) {
  const { s, dispatch } = useGame()
  const active = activePlayer(s)
  const name = playerName(s, active)
  const scene = currentScene(s)
  const last = scene?.deck === 'scenes_finale'
  const beforeEnding = !last && !s.piles.scenePile?.length
  const steps: Record<PlayStep, { over: string; title: string; text: ReactNode; next: string; go: () => void }> = {
    openStory: {
      over: 'When everyone’s ready',
      title: 'Begin the story',
      text: `Click the card to turn over the Opening. ${name} will set the scene.`,
      next: 'Turn over the Opening',
      go: () => scene && dispatch({ type: 'flip', card: scene.id }),
    },
    setScene: {
      over: `${name}’s turn to`,
      title: 'Set the scene',
      text: 'Feel free to ask other players for help and use the Sparks deck if you need some inspiration!',
      next: 'Next: add Threads',
      go: () => dispatch({ type: 'setStep', step: 'addThreads' }),
    },
    addThreads: {
      over: 'Everyone, it’s time to',
      title: 'Add Threads',
      text:
        s.turn === 1
          ? 'A Thread is a question the story has to answer. Click any card to attach one. The Stakes already have one: click it to choose what it asks.'
          : 'What questions does this Scene raise? Click any card on the table to attach one.',
      next: 'Next: close Threads',
      go: () => dispatch({ type: 'setStep', step: 'closeThreads' }),
    },
    closeThreads: {
      over: 'Everyone, work together to',
      title: 'Close Threads',
      text: 'Describe what happens during the Scene. When it answers a Thread, click that Thread to close it.',
      next: last ? 'Finish the story' : beforeEnding ? 'Next: the Ending' : 'Next Scene',
      go: () => dispatch({ type: 'nextScene' }),
    },
  }
  const v = steps[s.step as PlayStep]
  return (
    <section className="scene-panel" style={{ transform: `translate(${rect.x}px, ${rect.y}px)`, width: rect.w, height: rect.h, borderColor: active ? s.players[active]?.color : undefined }}>
      {s.phase === 'play' && v && (
        <div className="scene-panel-text" key={`${s.turn}-${s.step}`}>
          <p className="sp-over">{v.over}</p>
          <h2>{v.title}</h2>
          <p className="sp-body">{v.text}</p>
          <button className="primary" onClick={v.go}>
            {v.next}
          </button>
        </div>
      )}
      {s.phase === 'ended' && (
        <div className="scene-panel-text">
          <h2>The end</h2>
        </div>
      )}
    </section>
  )
}
