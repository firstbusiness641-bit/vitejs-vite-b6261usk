import { useEffect, useRef, useState } from 'react'
import { useTutorial } from '../context/TutorialContext'

const CARD_W = 400
const CARD_H = 210

/**
 * Guided walkthrough overlay: dims the page, spotlights a real control
 * (data-tour anchor), animates between steps and saves progress on every move.
 */
export default function TutorialOverlay() {
  const { active, tutorial, step, goTo, close, finish } = useTutorial()
  const [rect, setRect] = useState(null)
  const [cardTop, setCardTop] = useState(120)
  const [cardLeft, setCardLeft] = useState(24)
  const frame = useRef(0)

  const measure = () => {
    if (!step) return
    const el = document.querySelector(step.target)
    if (!el) {
      setRect(null)
      setCardTop(Math.max(24, window.innerHeight / 2 - CARD_H / 2))
      setCardLeft(Math.max(12, window.innerWidth / 2 - CARD_W / 2))
      return
    }
    el.scrollIntoView({ block: 'center', inline: 'center' })
    frame.current = window.requestAnimationFrame(() => {
      const box = el.getBoundingClientRect()
      const pad = 6
      const next = {
        top: Math.max(4, box.top - pad),
        left: Math.max(4, box.left - pad),
        width: Math.min(window.innerWidth - 8, box.width + pad * 2),
        height: box.height + pad * 2,
      }
      setRect(next)
      const spaceBelow = window.innerHeight - (next.top + next.height)
      const top = spaceBelow > CARD_H + 20 ? next.top + next.height + 14 : Math.max(16, next.top - CARD_H - 14)
      const left = Math.min(Math.max(12, next.left), Math.max(12, window.innerWidth - CARD_W - 12))
      setCardTop(top)
      setCardLeft(left)
    })
  }

  useEffect(() => {
    measure()
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.cancelAnimationFrame(frame.current)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  useEffect(() => {
    if (!active) return
    const onKey = (event) => {
      if (event.key === 'Escape') close()
      if (event.key === 'ArrowRight') goTo(active.index + 1)
      if (event.key === 'ArrowLeft') goTo(active.index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, close, goTo])

  if (!active || !tutorial || !step) return null
  const total = tutorial.steps.length
  const isLast = active.index === total - 1

  return (
    <div className="tour-root" role="dialog" aria-modal="false" aria-label={`Tutorial: ${tutorial.title}`}>
      {rect ? (
        <>
          <div
            className="tour-spotlight"
            style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          />
          <div
            className="tour-pulse"
            style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          />
        </>
      ) : null}
      <div className="tour-card" style={{ top: cardTop, left: cardLeft }}>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="tour-step-count">
              Step {active.index + 1} of {total} · Tutorial {tutorial.id}
            </div>
            <div className="tour-title">{step.title}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={close} aria-label="Close tutorial">
            ✕
          </button>
        </div>
        <p className="tour-body">{step.body}</p>
        <div className="tour-actions">
          <div className="tour-dots" aria-hidden="true">
            {tutorial.steps.map((_, index) => (
              <span
                key={index}
                className={`tour-dot ${index < active.index ? 'done' : ''} ${index === active.index ? 'current' : ''}`}
              />
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => goTo(active.index - 1)} disabled={active.index === 0}>
            Back
          </button>
          {isLast ? (
            <button className="btn btn-primary btn-sm" onClick={finish}>
              Finish
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => goTo(active.index + 1)}>
              Next
            </button>
          )}
        </div>
        <div className="row-between" style={{ marginTop: 10 }}>
          <span className="tiny muted">{tutorial.category}</span>
          <button className="link-btn tiny" onClick={close}>
            Skip tutorial
          </button>
        </div>
      </div>
    </div>
  )
}
