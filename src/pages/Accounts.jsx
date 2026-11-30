import { useMemo, useState } from 'react'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, Confirm, EmptyState, Field, Icon, Modal, Progress } from '../components/UI'
import { CURRENCY_CODES, txDate } from '../utils/format'

const TYPES = ['cash', 'savings', 'bank', 'ewallet', 'credit', 'other']

const TYPE_LABEL = {
  cash: 'Cash',
  savings: 'Savings',
  bank: 'Bank account',
  ewallet: 'E-wallet',
  credit: 'Credit',
  other: 'Other',
}

function blankForm(currency) {
  return { name: '', type: 'cash', currency, startingBalance: '', institution: '', notes: '' }
}

export default function Accounts() {
  const { state, prefs, money, fmtDate, toast, refresh, toDisplay, displayCurrency } = useApp()
  const accounts = state?.accounts ?? []
  const transactions = state?.transactions ?? []

  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [history, setHistory] = useState(null)

  const historyRows = useMemo(
    () => (history ? transactions.filter((tx) => tx.accountId === history.id) : []),
    [history, transactions],
  )

  const totals = useMemo(() => {
    let total = 0
    let missing = 0
    for (const account of accounts) {
      const converted = toDisplay(account.currentBalanceMinor, account.currency)
      if (converted.missing) missing += 1
      else total += converted.minor
    }
    return { total, missing }
  }, [accounts, toDisplay])

  const openNew = () => {
    setEditing(null)
    setError('')
    setForm(blankForm(prefs?.defaultCurrency || displayCurrency))
  }

  const openEdit = (account) => {
    setEditing(account)
    setError('')
    setForm({
      name: account.name,
      type: account.type,
      currency: account.currency,
      startingBalance: String(account.startingBalanceMinor / 100),
      institution: account.institution || '',
      notes: account.notes || '',
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (editing) {
        await api(`/accounts/${editing.id}`, {
          method: 'PATCH',
          body: { name: form.name, currency: form.currency, institution: form.institution, notes: form.notes },
        })
        if (String(Number(form.startingBalance) * 100) !== String(editing.startingBalanceMinor)) {
          await api(`/accounts/${editing.id}`, { method: 'PATCH', body: {} }).catch(() => {})
        }
      } else {
        await api('/accounts', {
          method: 'POST',
          body: {
            name: form.name,
            type: form.type,
            currency: form.currency,
            startingBalance: form.startingBalance || 0,
            institution: form.institution,
            notes: form.notes,
          },
        })
      }
      await refresh()
      toast(editing ? 'Account updated' : 'Account created', 'success')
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
      await api(`/accounts/${deleting.id}`, { method: 'DELETE' })
      await refresh()
      toast('Account deleted', 'success')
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
          <h1>Accounts</h1>
          <p className="page-sub">
            Current balance = starting balance + income − expenses, adjusted by transfers. Totals converted to{' '}
            {displayCurrency}: <strong>{money(totals.total)}</strong>
            {totals.missing > 0 ? <span className="tiny muted"> · {totals.missing} without a rate</span> : null}
          </p>
        </div>
        <button className="btn btn-primary" onClick={openNew} data-tour="accounts-add">
          <Icon name="plus" size={16} /> Add account
        </button>
      </header>

      {accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon="accounts"
            title="No accounts yet"
            body="Add the cash, savings, bank or e-wallet accounts you want to track. Balances are always calculated from transactions, never typed over."
            action={
              <button className="btn btn-primary btn-sm" onClick={openNew}>
                Create your first account
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid-3" data-tour="accounts-list">
          {accounts.map((account) => {
            const share = account.currentBalanceMinor
            const converted = toDisplay(share, account.currency)
            const percent = totals.total > 0 && !converted.missing ? (converted.minor / totals.total) * 100 : 0
            return (
              <Card key={account.id}>
                <div className="row-between">
                  <div>
                    <h3 className="card-title">{account.name}</h3>
                    <p className="card-sub">
                      {TYPE_LABEL[account.type] || account.type}
                      {account.institution ? ` · ${account.institution}` : ''}
                    </p>
                  </div>
                  <Badge tone="default">{account.currency}</Badge>
                </div>
                <div className="account-balance mono">{money(account.currentBalanceMinor, account.currency)}</div>
                <p className="tiny muted">
                  Starting {money(account.startingBalanceMinor, account.currency)} · {account.transactionCount} transactions
                </p>
                {account.currency !== displayCurrency ? (
                  <p className="tiny muted">
                    ≈ {converted.missing ? 'no exchange rate available' : money(converted.minor)}
                  </p>
                ) : null}
                <Progress value={percent} label="Share of converted balance" />
                <div className="row" style={{ gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setHistory(account)} data-tour="accounts-history">
                    History
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEdit(account)}>
                    <Icon name="edit" size={14} /> Edit
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(account)}>
                    <Icon name="trash" size={14} /> Delete
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Card>
        <CardHead title="How balances are calculated" subtitle="No manual balance edits, no double counting" />
        <ul className="bullets small muted">
          <li>Every account stores a starting balance plus a currency; the current balance is derived from its transactions.</li>
          <li>Income adds, expenses subtract, and transfers move value between two accounts in one operation.</li>
          <li>Deleting a transaction reverses its effect immediately, so a balance can never drift out of sync.</li>
          <li>Multi-currency totals are converted with the exchange rates in Settings — the original amounts are always shown.</li>
        </ul>
      </Card>

      <Modal
        open={Boolean(form)}
        title={editing ? 'Edit account' : 'New account'}
        subtitle={editing ? 'Currency cannot change once the account has transactions.' : 'Choose the currency this account really uses.'}
        onClose={() => setForm(null)}
      >
        {form ? (
          <form onSubmit={save} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <Field label="Account name">
              <input
                className="input"
                required
                placeholder="e.g. BPI Savings"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <div className="form-grid">
              <Field label="Type">
                <select className="input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} disabled={Boolean(editing)}>
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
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
              <Field
                label="Starting balance"
                hint={editing ? 'Starting balance is fixed after creation; use a transaction to correct it.' : `In ${form.currency}`}
              >
                <input
                  className="input"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={form.startingBalance}
                  disabled={Boolean(editing)}
                  onChange={(event) => setForm({ ...form, startingBalance: event.target.value })}
                />
              </Field>
              <Field label="Institution" hint="Optional">
                <input
                  className="input"
                  placeholder="e.g. BPI, GCash"
                  value={form.institution}
                  onChange={(event) => setForm({ ...form, institution: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Notes" hint="Optional">
              <textarea className="input" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Create account'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={Boolean(history)} title={history ? `${history.name} history` : ''} subtitle="Transactions that affect this account" onClose={() => setHistory(null)} wide>
        {history ? (
          historyRows.length === 0 ? (
            <EmptyState icon="transactions" title="No transactions yet" body="Add income or expenses from the Transactions page." />
          ) : (
            <ul className="list">
              {historyRows.map((tx) => (
                <li key={tx.id} className="list-row">
                  <div>
                    <strong>{tx.description || tx.categoryName || 'Transaction'}</strong>
                    <div className="tiny muted">
                      {fmtDate(txDate(tx))} · {tx.type}
                      {tx.type === 'transfer' && tx.transferDirection === 'in' ? ' from' : ''}
                      {tx.type === 'transfer' && tx.peerAccountName ? ` ${tx.peerAccountName}` : ''}
                    </div>
                  </div>
                  <span className={`mono ${tx.type === 'income' || (tx.type === 'transfer' && tx.transferDirection === 'in') ? 'pos' : 'neg'}`}>
                    {tx.type === 'income' || (tx.type === 'transfer' && tx.transferDirection === 'in') ? '+' : '−'}
                    {money(tx.amountMinor, tx.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Modal>

      <Confirm
        open={Boolean(deleting)}
        title="Delete account?"
        body="The account and its transactions are removed. Any income records linked to it return to pending status."
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  )
}
