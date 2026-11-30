import { useMemo, useState } from 'react'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, Confirm, EmptyState, Field, Icon, Modal, Progress, Stat } from '../components/UI'
import { CURRENCY_CODES, isoDay } from '../utils/format'

const emptyGoal = (prefs) => ({
  name: '',
  target: '',
  currency: prefs?.defaultCurrency || 'PHP',
  targetDate: '',
  accountId: '',
  notes: '',
})

const emptyContribution = () => ({ amount: '', date: isoDay(new Date()), note: '' })

function monthsUntil(iso) {
  if (!iso) return null
  const target = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(target.getTime())) return null
  const now = new Date()
  const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth())
  return Math.max(months, 1)
}

export default function Savings() {
  const { state, prefs, money, fmtDate, toast, refresh } = useApp()
  const goals = state?.goals ?? []
  const accounts = state?.accounts ?? []

  const [goalForm, setGoalForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [contributeTo, setContributeTo] = useState(null)
  const [contribution, setContribution] = useState(emptyContribution)
  const [deleting, setDeleting] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const summary = useMemo(() => {
    const totalTarget = goals.reduce((sum, goal) => sum + goal.targetMinor, 0)
    const totalSaved = goals.reduce((sum, goal) => sum + goal.savedMinor, 0)
    return { totalTarget, totalSaved, count: goals.length }
  }, [goals])

  const openNew = () => {
    setEditing(null)
    setError('')
    setGoalForm(emptyGoal(prefs))
  }

  const openEdit = (goal) => {
    setEditing(goal)
    setError('')
    setGoalForm({
      name: goal.name,
      target: String(goal.targetMinor / 100),
      currency: goal.currency,
      targetDate: goal.targetDate || '',
      accountId: goal.accountId || '',
      notes: goal.notes || '',
    })
  }

  const saveGoal = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = {
        name: goalForm.name,
        target: goalForm.target,
        currency: goalForm.currency,
        targetDate: goalForm.targetDate || null,
        accountId: goalForm.accountId || null,
        notes: goalForm.notes || null,
      }
      if (editing) await api(`/goals/${editing.id}`, { method: 'PATCH', body: payload })
      else await api('/goals', { method: 'POST', body: payload })
      await refresh()
      toast(editing ? 'Goal updated' : 'Savings goal created', 'success')
      setGoalForm(null)
      setEditing(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const addContribution = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/goals/${contributeTo.id}/contributions`, {
        method: 'POST',
        body: {
          amount: contribution.amount,
          currency: contributeTo.currency,
          date: contribution.date,
          note: contribution.note || null,
        },
      })
      await refresh()
      toast('Contribution recorded', 'success')
      setContributeTo(null)
      setContribution(emptyContribution())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const removeContribution = async (goal, entry) => {
    try {
      await api(`/goals/${goal.id}/contributions/${entry.id}`, { method: 'DELETE' })
      await refresh()
      toast('Contribution removed', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const removeGoal = async () => {
    setBusy(true)
    try {
      await api(`/goals/${deleting.id}`, { method: 'DELETE' })
      await refresh()
      toast('Goal deleted', 'success')
      setDeleting(null)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Savings goals</h1>
          <p className="page-sub">Set targets, log contributions and watch progress build up.</p>
        </div>
        <button className="btn btn-primary" onClick={openNew} data-tour="savings-add">
          <Icon name="plus" size={16} /> New goal
        </button>
      </header>

      <div className="stat-grid" data-tour="savings-summary">
        <Stat label="Goals" value={String(summary.count)} icon="savings" />
        <Stat label="Total target" value={money(summary.totalTarget)} icon="budgets" />
        <Stat label="Saved so far" value={money(summary.totalSaved)} tone="success" icon="income" />
        <Stat
          label="Still to save"
          value={money(Math.max(summary.totalTarget - summary.totalSaved, 0))}
          icon="analytics"
        />
      </div>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon="savings"
            title="No savings goals yet"
            body="Create a goal such as an emergency fund or a new laptop, then record contributions as you put money aside."
            action={
              <button className="btn btn-primary btn-sm" onClick={openNew}>
                Create your first goal
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid-2" data-tour="savings-list">
          {goals.map((goal) => {
            const percent = goal.targetMinor > 0 ? (goal.savedMinor / goal.targetMinor) * 100 : 0
            const remaining = Math.max(goal.targetMinor - goal.savedMinor, 0)
            const months = monthsUntil(goal.targetDate)
            const perMonth = months ? Math.ceil(remaining / months) : null
            return (
              <Card key={goal.id}>
                <div className="row-between">
                  <div>
                    <h3 className="card-title">{goal.name}</h3>
                    <p className="card-sub">
                      {goal.targetDate ? `Target ${fmtDate(goal.targetDate)}` : 'No target date'}
                    </p>
                  </div>
                  <Badge tone={percent >= 100 ? 'success' : 'default'}>
                    {percent >= 100 ? 'Completed' : `${Math.round(percent)}%`}
                  </Badge>
                </div>

                <div className="row-between" style={{ marginTop: 14 }}>
                  <span className="mono strong">{money(goal.savedMinor, goal.currency)}</span>
                  <span className="small muted">of {money(goal.targetMinor, goal.currency)}</span>
                </div>
                <Progress value={percent} tone={percent >= 100 ? 'success' : 'primary'} label={`${Math.round(percent)}% saved`} />

                <p className="tiny muted" style={{ marginTop: 8 }}>
                  {percent >= 100
                    ? 'Goal reached — well done.'
                    : `${money(remaining, goal.currency)} to go`}
                  {perMonth ? ` · about ${money(perMonth, goal.currency)} per month to reach it on time` : ''}
                </p>

                <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setError('')
                      setContributeTo(goal)
                      setContribution(emptyContribution())
                    }}
                  >
                    <Icon name="plus" size={14} /> Add money
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEdit(goal)}>
                    <Icon name="edit" size={14} /> Edit
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(goal)}>
                    <Icon name="trash" size={14} /> Delete
                  </button>
                </div>

                {goal.contributions.length ? (
                  <details className="contributions">
                    <summary className="small muted">
                      {goal.contributions.length} contribution{goal.contributions.length === 1 ? '' : 's'}
                    </summary>
                    <div className="list">
                      {goal.contributions.map((entry) => (
                        <div className="list-row" key={entry.id}>
                          <div>
                            <p className="small">{entry.note || 'Contribution'}</p>
                            <p className="tiny muted">{fmtDate(entry.contributedOn)}</p>
                          </div>
                          <div className="row" style={{ gap: 8 }}>
                            <span className="mono small pos">+{money(entry.amountMinor, entry.currency)}</span>
                            <button
                              className="btn btn-icon btn-sm"
                              title="Remove contribution"
                              onClick={() => removeContribution(goal, entry)}
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}

      <Card>
        <CardHead title="Tracking savings honestly" subtitle="Contributions are records, not transfers" />
        <ul className="bullets small muted">
          <li>Contributions record money you set aside; they do not change account balances.</li>
          <li>If you moved money between accounts, record that as a transfer in Transactions as well.</li>
          <li>Only contributions in the goal's own currency are added to its progress.</li>
        </ul>
      </Card>

      <Modal open={Boolean(goalForm)} title={editing ? 'Edit goal' : 'New savings goal'} onClose={() => setGoalForm(null)}>
        {goalForm ? (
          <form onSubmit={saveGoal} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <Field label="Goal name">
              <input
                className="input"
                required
                placeholder="e.g. Emergency fund"
                value={goalForm.name}
                onChange={(event) => setGoalForm({ ...goalForm, name: event.target.value })}
              />
            </Field>
            <div className="form-grid">
              <Field label="Target amount">
                <input
                  className="input"
                  inputMode="decimal"
                  required
                  placeholder="0.00"
                  value={goalForm.target}
                  onChange={(event) => setGoalForm({ ...goalForm, target: event.target.value })}
                />
              </Field>
              <Field label="Currency">
                <select
                  className="input"
                  value={goalForm.currency}
                  onChange={(event) => setGoalForm({ ...goalForm, currency: event.target.value })}
                >
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Target date" hint="Optional">
                <input
                  className="input"
                  type="date"
                  value={goalForm.targetDate}
                  onChange={(event) => setGoalForm({ ...goalForm, targetDate: event.target.value })}
                />
              </Field>
              <Field label="Linked account" hint="Optional label only">
                <select
                  className="input"
                  value={goalForm.accountId}
                  onChange={(event) => setGoalForm({ ...goalForm, accountId: event.target.value })}
                >
                  <option value="">None</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Notes" hint="Optional">
              <textarea
                className="input"
                rows={2}
                value={goalForm.notes}
                onChange={(event) => setGoalForm({ ...goalForm, notes: event.target.value })}
              />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setGoalForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create goal'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(contributeTo)}
        title={contributeTo ? `Add money to ${contributeTo.name}` : 'Add money'}
        onClose={() => setContributeTo(null)}
      >
        {contributeTo ? (
          <form onSubmit={addContribution} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <Field label={`Amount (${contributeTo.currency})`}>
              <input
                className="input"
                inputMode="decimal"
                required
                placeholder="0.00"
                value={contribution.amount}
                onChange={(event) => setContribution({ ...contribution, amount: event.target.value })}
              />
            </Field>
            <Field label="Date">
              <input
                className="input"
                type="date"
                required
                value={contribution.date}
                onChange={(event) => setContribution({ ...contribution, date: event.target.value })}
              />
            </Field>
            <Field label="Note" hint="Optional">
              <input
                className="input"
                placeholder="e.g. Salary savings"
                value={contribution.note}
                onChange={(event) => setContribution({ ...contribution, note: event.target.value })}
              />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setContributeTo(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Record contribution'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Confirm
        open={Boolean(deleting)}
        title="Delete savings goal?"
        body="The goal and its contribution history will be removed. Your transactions stay untouched."
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={removeGoal}
      />
    </div>
  )
}
