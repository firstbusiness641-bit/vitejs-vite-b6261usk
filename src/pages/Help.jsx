import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TUTORIALS } from '../../shared/tutorials.js'
import { useApp } from '../context/AppContext'
import { useTutorial } from '../context/TutorialContext'
import { Badge, Card, CardHead, EmptyState, Icon, Progress } from '../components/UI'

const FAQ = [
  {
    q: 'Where does my financial data live?',
    a: 'Your records are stored in the FixIt database on the server and are only ever read for the account that created them. Every API request is authorised and scoped to your user id, so one account cannot read another account’s data.',
  },
  {
    q: 'Does FixIt connect to my bank or e-wallet automatically?',
    a: 'No. Bank, e-wallet and creator-platform connections require approved API partnerships that are not in place yet. You record those incomes manually in Income Sources, and the integration layer is ready for official APIs later.',
  },
  {
    q: 'Why are some amounts excluded from my totals?',
    a: 'FixIt never invents an exchange rate. If a record is in a currency with no stored rate, it is shown separately and reported as excluded instead of being silently added to a converted total.',
  },
  {
    q: 'What does FixIt AI cost?',
    a: 'Each question costs FixIt Coins. The cost is shown before you send a question, and the server debits your wallet only after a successful answer. If the AI provider is not configured, no answer is generated and no coins are spent.',
  },
  {
    q: 'Is FixIt AI financial advice?',
    a: 'No. FixIt AI is an educational assistant that explains your own records. It does not guarantee returns and is not a licensed financial adviser.',
  },
]

export default function Help() {
  const { prefs, savePrefs, toast, state } = useApp()
  const { progress, start } = useTutorial()
  const [query, setQuery] = useState('')
  const [openFaq, setOpenFaq] = useState(null)

  const byId = useMemo(() => {
    const map = new Map()
    for (const row of progress ?? []) map.set(Number(row.tutorialId ?? row.tutorial_id), row)
    return map
  }, [progress])

  const completedCount = useMemo(
    () => (progress ?? []).filter((row) => row.status === 'completed').length,
    [progress],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return TUTORIALS
    return TUTORIALS.filter(
      (tutorial) =>
        tutorial.title.toLowerCase().includes(term) ||
        tutorial.summary.toLowerCase().includes(term) ||
        tutorial.category.toLowerCase().includes(term),
    )
  }, [query])

  const groups = useMemo(() => {
    const map = new Map()
    for (const tutorial of filtered) {
      if (!map.has(tutorial.category)) map.set(tutorial.category, [])
      map.get(tutorial.category).push(tutorial)
    }
    return [...map.entries()]
  }, [filtered])

  const reopenGuide = async () => {
    try {
      await savePrefs({ guideDismissed: false })
      toast('FixIt Guide is back — look for the purple button in the corner', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Help Center</h1>
          <p className="page-sub">
            {completedCount} of {TUTORIALS.length} guided tutorials completed. Replay any of them at any time.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={reopenGuide}>
            <Icon name="help" size={14} /> Show guide
          </button>
          <Link className="btn btn-ghost btn-sm" to="/settings">
            <Icon name="settings" size={14} /> Settings
          </Link>
        </div>
      </header>

      <Card data-tour="help-search">
        <CardHead title="Tutorials" subtitle={`${TUTORIALS.length} interactive walkthroughs`} />
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          <span className="input-icon grow">
            <Icon name="search" size={15} />
            <input
              className="input"
              placeholder="Search tutorials — budgets, transfers, AI…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </span>
          <Progress value={(completedCount / TUTORIALS.length) * 100} label={`${completedCount}/${TUTORIALS.length}`} />
        </div>

        {groups.length === 0 ? (
          <EmptyState icon="search" title="No tutorials match" body="Try a different word, such as income, savings or currency." />
        ) : (
          groups.map(([category, items]) => (
            <div className="stack" key={category} style={{ marginTop: 16 }}>
              <p className="tiny muted strong" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {category}
              </p>
              <div className="tutorial-grid">
                {items.map((tutorial) => {
                  const row = byId.get(tutorial.id)
                  const status = row?.status || 'not_started'
                  const step = Number(row?.step ?? 0)
                  return (
                    <div className="tutorial-card" key={tutorial.id} data-tour={`tutorial-${tutorial.id}`}>
                      <div className="row-between" style={{ alignItems: 'flex-start' }}>
                        <span className="tutorial-number">{tutorial.id}</span>
                        <Badge tone={status === 'completed' ? 'success' : status === 'in_progress' ? 'warn' : 'neutral'}>
                          {status === 'completed' ? 'Completed' : status === 'in_progress' ? 'In progress' : 'Not started'}
                        </Badge>
                      </div>
                      <p className="small strong">{tutorial.title}</p>
                      <p className="tiny muted">{tutorial.summary}</p>
                      <div className="row-between" style={{ marginTop: 10 }}>
                        <span className="tiny muted">{tutorial.steps.length} steps</span>
                        <button className="btn btn-primary btn-sm" onClick={() => start(tutorial.id, step)}>
                          {status === 'completed' ? 'Replay' : status === 'in_progress' ? 'Resume' : 'Start'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </Card>

      <Card data-tour="help-faq">
        <CardHead title="Frequently asked questions" subtitle="How FixIt handles your money and your data" />
        <div className="stack-sm">
          {FAQ.map((item, index) => (
            <div className="faq-item" key={item.q}>
              <button
                className="faq-q"
                onClick={() => setOpenFaq(openFaq === index ? null : index)}
                aria-expanded={openFaq === index}
              >
                <span className="small strong">{item.q}</span>
                <Icon name={openFaq === index ? 'minus' : 'plus'} size={15} />
              </button>
              {openFaq === index ? <p className="small muted faq-a">{item.a}</p> : null}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHead title="What is connected right now" subtitle="An honest status of every integration" />
        <div className="list">
          <div className="list-row">
            <span className="small">Database and sign-in</span>
            <Badge tone="success">Active</Badge>
          </div>
          <div className="list-row">
            <span className="small">FixIt AI answers</span>
            <Badge tone={state?.ai?.configured ? 'success' : 'neutral'}>
              {state?.ai?.configured ? 'Active' : 'Needs AI_API_KEY'}
            </Badge>
          </div>
          <div className="list-row">
            <span className="small">Exchange rates</span>
            <Badge tone={Object.keys(state?.fx?.rates || {}).length ? 'success' : 'neutral'}>
              {Object.keys(state?.fx?.rates || {}).length ? 'Rates stored' : 'Manual entry only'}
            </Badge>
          </div>
          <div className="list-row">
            <span className="small">Rewarded ads</span>
            <Badge tone="neutral">Awaiting provider approval</Badge>
          </div>
          <div className="list-row">
            <span className="small">Bank / e-wallet sync</span>
            <Badge tone="neutral">Future integration</Badge>
          </div>
        </div>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          Preference note: {prefs?.aiDataAccess ? 'FixIt AI may read your records' : 'FixIt AI answers without your records'}.
          You can change this in Settings → FixIt AI access.
        </p>
      </Card>
    </div>
  )
}
