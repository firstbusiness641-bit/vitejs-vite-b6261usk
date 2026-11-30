import { useMemo, useState } from 'react'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, Confirm, EmptyState, Field, Icon, Modal, Progress, Stat } from '../components/UI'
import { CURRENCY_CODES, isoDay } from '../utils/format'

function blankForm(prefs, categories) {
  return {
    categoryId: categories[0]?.id || '',
    name: '',
    amount: '',
    currency: prefs?.defaultCurrency || 'PHP',
    period: 'monthly',
    startOn: isoDay(new Date()),
    alertThreshold: 80,
  }
}

export default function Budgets() {
  const { state, prefs, money, fmtDate, toast, refresh, toDisplay } = useApp()
  const budgets = state?.budgets ?? []
  const categories = state?.categories ?? []
  const expenseCategories = useMemo(() => categories.filter((c) => c.kind === 'expense'), [categories])

  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)

  const totals = useMemo(() => {
    let limit = 0
    let spent = 0
    for (const budget of budgets) {
      const l = toDisplay(budget.amountMinor, budget.currency)
      const s = toDisplay(budget.spentMinor, budget.currency)
      if (!l.missing) limit += l.minor
      if (!s.missing) spent += s.minor
    }
    return { limit, spent, remaining: limit - spent }
  }, [budgets, toDisplay])

  const openNew = () => {
    setEditing(null)
    setError('')
    setForm(blankForm(prefs, expenseCategories))
  }

  const openEdit = (budget) => {
    setEditing(budget)
    setError('')
    setForm({
      categoryId: budget.categoryId,
      name: budget.name,
      amount: String(budget.amountMinor / 100),
      currency: budget.currency,
      period: budget.period,
      startOn: budget.startOn,
      alertThreshold: budget.alertThreshold,
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = {
        categoryId: form.categoryId,
        name: form.name || undefined,
        amount: form.amount,
        currency: form.currency,
        period: form.period,
        startOn: form.startOn,
        alertThreshold: Number(form.alertThreshold),
      }
      if (editing) await api(`/budgets/${editing.id}`, { method: 'PATCH', body: payload })
      else await api('/budgets', { method: 'POST', body: payload })
      await refresh()
      toast(editing ? 'Budget updated' : 'Budget created', 'success')
      setForm(null)
      setEditing(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await api(`/budgets/${deleting.id}`, { method: 'DELETE' })
      await refresh()
      toast('Budget deleted', 'success')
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
          <h1>Budgets</h1>
          <p className="page-sub">Spending limits per category, measured against real expense transactions.</p>
        </div>
        <button className="btn btn-primary" onClick={openNew} data-tour="budgets-add">
          <Icon name="plus" size={16} /> New budget
        </button>
      </header>

      <div className="stat-grid" data-tour="budgets-summary">
        <Stat label="Total budgeted" value={money(totals.limit)} hint="Current periods" icon="budgets" />
        <Stat label="Spent" value={money(totals.spent)} tone="warn" icon="transactions" />
        <Stat
          label="Remaining"
          value={money(totals.remaining)}
          hint={totals.remaining < 0 ? 'Over budget' : 'Still available'}
          tone={totals.remaining < 0 ? 'danger' : 'default'}
          icon="analytics"
        />
        <Stat label="Active budgets" value={String(budgets.length)} icon="dashboard" />
      </div>

      {expenseCategories.length === 0 ? (
        <div className="alert alert-warn">Add an expense category in Settings before creating a budget.</div>
      ) : null}

      {budgets.length === 0 ? (
        <Card>
          <EmptyState
            icon="budgets"
            title="No budgets yet"
            body="Pick a category and a limit. FixIt tracks spending from your transactions and warns you near the limit."
            action={
              expenseCategories.length ? (
                <button className="btn btn-primary btn-sm" onClick={openNew}>
                  Create a budget
                </button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="grid-2" data-tour="budgets-list">
          {budgets.map((budget) => {
            const over = budget.percent >= 100
            const near = !over && budget.percent >= budget.alertThreshold
            const tone = over ? 'danger' : near ? 'warn' : 'primary'
            return (
              <Card key={budget.id}>
                <div className="row-between">
                  <div>
                    <h3 className="card-title">{budget.name}</h3>
                    <p className="card-sub">
                      {budget.period === 'monthly' ? 'Monthly' : 'Yearly'} · {fmtDate(budget.periodStart)} –{' '}
                      {fmtDate(budget.periodEnd)}
                    </p>
                  </div>
                  <Badge tone={over ? 'danger' : near ? 'warn' : 'default'}>
                    {over ? 'Over budget' : near ? 'Near limit' : `${Math.round(budget.percent)}%`}
                  </Badge>
                </div>
                <div className="row-between" style={{ marginTop: 14 }}>
                  <span className="mono strong">{money(budget.spentMinor, budget.currency)}</span>
                  <span className="small muted">of {money(budget.amountMinor, budget.currency)}</span>
                </div>
                <Progress value={budget.percent} tone={tone} label={`${Math.round(budget.percent)}% used`} />
                <p className="tiny muted" style={{ marginTop: 8 }}>
                  {budget.remainingMinor >= 0
                    ? `${money(budget.remainingMinor, budget.currency)} left this period`
                    : `${money(Math.abs(budget.remainingMinor), budget.currency)} over the limit`}
                  {budget.unconvertedCount > 0
                    ? ` · ${budget.unconvertedCount} expense(s) excluded (no exchange rate)`
                    : ''}
                </p>
                <div className="row" style={{ gap: 6, marginTop: 10 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEdit(budget)}>
                    <Icon name="edit" size={14} /> Edit
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(budget)}>
                    <Icon name="trash" size={14} /> Delete
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Card>
        <CardHead title="How budget tracking works" subtitle="Calculated, never guessed" />
        <ul className="bullets small muted">
          <li>Each budget watches one expense category for the current monthly or yearly period.</li>
          <li>Spending comes from recorded expenses; multi-currency expenses are converted using your saved rates.</li>
          <li>Alerts appear in Notifications when spending crosses the threshold you choose.</li>
        </ul>
      </Card>

      <Modal open={Boolean(form)} title={editing ? 'Edit budget' : 'New budget'} onClose={() => setForm(null)}>
        {form ? (
          <form onSubmit={save} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <Field label="Expense category">
              <select className="input" required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
                <option value="">Select a category</option>
                {expenseCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Budget name" hint="Defaults to the category name">
              <input className="input" placeholder="e.g. Groceries" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
            <div className="form-grid">
              <Field label="Limit amount">
                <input
                  className="input"
                  inputMode="decimal"
                  required
                  placeholder="0.00"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                />
              </Field>
              <Field label="Currency">
                <select className="input" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Period">
                <select className="input" value={form.period} onChange={(event) => setForm({ ...form, period: event.target.value })}>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </Field>
              <Field label="Alert threshold" hint="Percentage of the limit (10–100)">
                <input
                  className="input"
                  type="number"
                  min="10"
                  max="100"
                  required
                  value={form.alertThreshold}
                  onChange={(event) => setForm({ ...form, alertThreshold: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Start date" hint="The budget repeats every period from this date">
              <input className="input" type="date" required value={form.startOn} onChange={(event) => setForm({ ...form, startOn: event.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create budget'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Confirm
        open={Boolean(deleting)}
        title="Delete budget?"
        body="Spending history stays in your transactions; only the limit is removed."
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  )
}
