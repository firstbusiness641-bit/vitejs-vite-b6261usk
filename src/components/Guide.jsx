import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useTutorial } from '../context/TutorialContext'

const CONTEXT = {
  '/': {
    text: 'This is your dashboard. Every number comes from records you entered — balance, income, expenses and savings.',
    tutorialId: 3,
  },
  '/transactions': {
    text: 'Record income, expenses and transfers here. Each entry updates exactly one account balance.',
    tutorialId: 6,
  },
  '/accounts': {
    text: 'Create cash, savings, bank or e-wallet accounts. Balances are calculated from transactions, never typed over.',
    tutorialId: 5,
  },
  '/income': {
    text: 'Track income per source and keep estimates separate from money actually received.',
    tutorialId: 11,
  },
  '/analytics': {
    text: 'Charts here are built from your stored transactions for the period you pick.',
    tutorialId: 14,
  },
  '/budgets': {
    text: 'Set a limit per expense category and FixIt warns you before you overspend.',
    tutorialId: 13,
  },
  '/savings': {
    text: 'Create a goal, then record contributions to watch the progress bar move.',
    tutorialId: 15,
  },
  '/ai': {
    text: 'FixIt AI answers questions about your recorded data. Voice is optional and can be turned off.',
    tutorialId: 17,
  },
  '/coins': {
    text: 'Coins pay for AI messages. You start with free coins and can claim a daily promotional reward.',
    tutorialId: 20,
  },
  '/ads': {
    text: 'Rewarded ads are prepared but not connected. Nothing is shown and no coins are credited yet.',
    tutorialId: 21,
  },
  '/help': {
    text: 'All 24 tutorials live here, with progress saved so you can resume any time.',
    tutorialId: 24,
  },
  '/settings': {
    text: 'Currency, formats, AI voice, data access, security and account deletion are all here.',
    tutorialId: 23,
  },
}

export default function Guide() {
  const { prefs, savePrefs, user } = useApp()
  const { start } = useTutorial()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [prompted, setPrompted] = useState(false)

  const context = CONTEXT[pathname] || CONTEXT['/']
  const dismissed = prefs?.guideDismissed === true

  useEffect(() => {
    if (!prefs || dismissed || prompted || !user) return
    const timer = setTimeout(() => {
      setOpen(true)
      setPrompted(true)
    }, 1200)
    return () => clearTimeout(timer)
  }, [prefs, dismissed, prompted, user])

  const dismiss = async () => {
    setOpen(false)
    if (!dismissed) {
      try {
        await savePrefs({ guideDismissed: true })
      } catch {
        /* preference is cosmetic; ignore */
      }
    }
  }

  return (
    <>
      {open ? (
        <div className="guide-panel" role="dialog" aria-label="FixIt Guide">
          <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
            <div className="guide-avatar" aria-hidden="true">
              ✦
            </div>
            <div className="grow">
              <div className="row-between">
                <strong>FixIt Guide</strong>
                <button className="btn btn-ghost btn-sm" onClick={dismiss} aria-label="Dismiss guide">
                  ✕
                </button>
              </div>
              <p className="small muted" style={{ marginTop: 4 }}>
                {context.text}
              </p>
            </div>
          </div>
          <div className="stack-sm" style={{ marginTop: 12 }}>
            <button className="btn btn-primary btn-sm" onClick={() => start(context.tutorialId, 0)}>
              Walk me through this page
            </button>
            <div className="row" style={{ gap: 8 }}>
              <a className="btn btn-ghost btn-sm grow" href="/help">
                All tutorials
              </a>
              <button className="btn btn-ghost btn-sm" onClick={dismiss}>
                Not now
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <button
        className="guide-fab"
        data-tour="guide-button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Open FixIt Guide"
        title="FixIt Guide"
      >
        ✦
      </button>
    </>
  )
}
