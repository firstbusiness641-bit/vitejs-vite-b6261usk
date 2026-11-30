import { useMemo, useState } from 'react'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, Confirm, EmptyState, Field, Icon, Modal, TableWrap } from '../components/UI'
import { isoDay, txDate } from '../utils/format'

const TYPE_OPTIONS = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
]

function firstCategoryId(categories, type) {
  // Categories are exposed with a `kind` field ('expense' | 'income'), not `type`.
  return categories.find((category) => category.kind === type)?.id || ''
}

function blankForm(accounts, categories) {
  return {
    type: 'expense',
    accountId: accounts[0]?.id || '',
    toAccountId: '',
    amount: '',
    toAmount: '',
    categoryId: firstCategoryId(categories, 'expense'),
    date: isoDay(new Date()),
    description: '',
    notes: '',
  }
}

export default function Transactions() {
  const { state, money, fmtDate, toast, refresh } = useApp()
  const accounts = state?.accounts ?? []
  const categories = state?.categories ?? []
  const transactions = state?.transactions ?? []

  const [filters, setFilters] = useState({ q: '', type: 'all', accountId: 'all', categoryId: 'all', from: '', to: '' })
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const formAccount = form ? accountById.get(form.accountId) : null
  const destAccount = form ? accountById.get(form.toAccountId) : null
  const formType = editing ? editing.type : form?.type

  const categoryOptions = useMemo(
    () => categories.filter((c) => (formType === 'income' ? c.kind === 'income' : c.kind === 'expense')),
    [categories, formType],
  )

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase()
    return transactions.filter((tx) => {
      if (filters.type !== 'all' && tx.type !== filters.type) return false
      if (filters.accountId !== 'all' && tx.accountId !== filters.accountId) return false
      if (filters.categoryId !== 'all' && tx.categoryId !== filters.categoryId) return false
      const day = txDate(tx)
      if (filters.from && day < filters.from) return false
      if (filters.to && day > filters.to) return false
      if (q) {
        const hay = `${tx.description || ''} ${tx.notes || ''} ${tx.categoryName || ''} ${tx.accountName || ''} ${tx.incomeSourceName || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [transactions, filters])

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amountMinor
      if (tx.type === 'expense') expense += tx.amountMinor
    }
    return { income, expense }
  }, [filtered])

  const openNew = () => {
    setEditing(null)
    setError('')
    setForm(blankForm(accounts, categories))
  }

  const openEdit = (tx) => {
    setEditing(tx)
    setError('')
    setForm({
      type: tx.type,
      accountId: tx.accountId,
      toAccountId: tx.transferPeerAccountId || '',
      amount: String(tx.amountMinor / 100),
      toAmount: '',
      categoryId: tx.categoryId || '',
      date: txDate(tx),
      description: tx.description || '',
      notes: tx.notes || '',
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (editing) {
        const payload = { description: form.description, notes: form.notes, date: form.date }
        if (editing.type !== 'transfer') {
          const account = accountById.get(form.accountId)
          Object.assign(payload, {
            accountId: form.accountId,
            amount: form.amount,
            currency: account?.currency,
            categoryId: form.categoryId,
          })
        }
        await api(`/transactions/${editing.id}`, { method: 'PATCH', body: payload })
      } else {
        const payload = {
          type: form.type,
          accountId: form.accountId,
          amount: form.amount,
          currency: formAccount?.currency,
          date: form.date,
          description: form.description,
          notes: form.notes,
        }
        if (form.type === 'transfer') {
          payload.toAccountId = form.toAccountId
          if (destAccount && formAccount && destAccount.currency !== formAccount.currency) payload.toAmount = form.toAmount
        } else {
          payload.categoryId = form.categoryId
        }
        await api('/transactions', { method: 'POST', body: payload })
      }
      await refresh()
      setForm(null)
      setEditing(null)
      toast('Transaction saved', 'success')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await api(`/transactions/${deleting.id}`, { method: 'DELETE' })
      await refresh()
      toast('Transaction deleted', 'success')
      setDeleting(null)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    const header = ['Date', 'Type', 'Description', 'Category', 'Account', 'Amount', 'Currency', 'Notes']
    const rows = filtered.map((tx) => [
      txDate(tx),
      tx.type,
      tx.description || '',
      tx.categoryName || tx.incomeSourceName || '',
      tx.accountName || '',
      (tx.amountMinor / 100).toFixed(2),
      tx.currency,
      tx.notes || '',
    ])
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `fixit-transactions-${isoDay(new Date())}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Transactions</h1>
          <p className="page-sub">Income, expenses and transfers across your accounts.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-ghost" onClick={exportCsv} disabled={!filtered.length}>
            <Icon name="download" size={16} /> Export CSV
          </button>
          <button className="btn btn-primary" onClick={openNew} data-tour="tx-add">
            <Icon name="plus" size={16} /> New transaction
          </button>
        </div>
      </header>

      {accounts.length === 0 ? (
        <div className="alert alert-warn">
          Create an account first — every transaction belongs to an account so balances stay accurate.
        </div>
      ) : null}

      <Card data-tour="tx-filters">
        <div className="filter-grid">
          <Field label="Search">
            <div className="input-icon">
              <Icon name="search" size={16} />
              <input
                className="input"
                placeholder="Description, category, account"
                value={filters.q}
                onChange={(event) => setFilters({ ...filters, q: event.target.value })}
              />
            </div>
          </Field>
          <Field label="Type">
            <select className="input" value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
              <option value="all">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="transfer">Transfer</option>
            </select>
          </Field>
          <Field label="Account">
            <select className="input" value={filters.accountId} onChange={(event) => setFilters({ ...filters, accountId: event.target.value })}>
              <option value="all">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Category">
            <select className="input" value={filters.categoryId} onChange={(event) => setFilters({ ...filters, categoryId: event.target.value })}>
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({category.kind})
                </option>
              ))}
            </select>
          </Field>
          <Field label="From">
            <input className="input" type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
          </Field>
          <Field label="To">
            <input className="input" type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
          </Field>
        </div>
        <div className="row-between" style={{ marginTop: 12 }}>
          <span className="small muted">
            {filtered.length} transaction{filtered.length === 1 ? '' : 's'} · income {money(totals.income)} · expenses{' '}
            {money(totals.expense)}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setFilters({ q: '', type: 'all', accountId: 'all', categoryId: 'all', from: '', to: '' })}
          >
            Reset filters
          </button>
        </div>
      </Card>

      <Card data-tour="tx-list">
        {filtered.length === 0 ? (
          <EmptyState
            icon="transactions"
            title="No transactions match"
            body={transactions.length ? 'Try clearing the filters.' : 'Record your first income or expense to see it here.'}
            action={
              accounts.length ? (
                <button className="btn btn-primary btn-sm" onClick={openNew}>
                  New transaction
                </button>
              ) : null
            }
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Account</th>
                  <th className="align-right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((tx) => (
                  <tr key={tx.id}>
                    <td className="small nowrap">{fmtDate(txDate(tx))}</td>
                    <td>
                      <strong>{tx.description || '—'}</strong>
                      <div className="tiny muted">
                        <Badge tone={tx.type === 'income' ? 'ok' : tx.type === 'expense' ? 'danger' : 'default'}>{tx.type}</Badge>
                        {tx.incomeSourceName ? <span> · {tx.incomeSourceName}</span> : null}
                        {tx.notes ? <span> · {tx.notes}</span> : null}
                      </div>
                    </td>
                    <td className="small">{tx.type === 'transfer' ? 'Transfer' : tx.categoryName || '—'}</td>
                    <td className="small">
                      {tx.accountName || '—'}
                      {tx.type === 'transfer' && tx.peerAccountName ? (
                        <span className="tiny muted"> → {tx.peerAccountName}</span>
                      ) : null}
                    </td>
                    <td className={`align-right mono ${tx.type === 'income' ? 'pos' : tx.type === 'expense' ? 'neg' : ''}`}>
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}
                      {money(tx.amountMinor, tx.currency)}
                    </td>
                    <td className="align-right nowrap">
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(tx)} aria-label={`Edit ${tx.description}`}>
                        <Icon name="edit" size={15} />
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(tx)} aria-label={`Delete ${tx.description}`}>
                        <Icon name="trash" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        title={editing ? 'Edit transaction' : 'New transaction'}
        subtitle={
          editing?.type === 'transfer'
            ? 'Transfers move money between accounts; you can edit the description, date and notes.'
            : 'Amounts are stored in the account currency.'
        }
        onClose={() => setForm(null)}
      >
        {form ? (
          <form onSubmit={save} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            {!editing ? (
              <div className="segmented" role="group" aria-label="Transaction type">
                {TYPE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={form.type === option.value ? 'active' : ''}
                    onClick={() => setForm({ ...form, type: option.value, categoryId: firstCategoryId(categories, option.value) })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : null}

            {editing?.type === 'transfer' ? (
              <>
                <Field label="Description">
                  <input
                    className="input"
                    required
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </Field>
                <Field label="Date">
                  <input className="input" type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
                </Field>
                <Field label="Notes" hint="Optional">
                  <textarea className="input" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
                </Field>
              </>
            ) : (
              <>
                <div className="form-grid">
                  <Field label={formType === 'transfer' ? 'From account' : 'Account'}>
                    <select
                      className="input"
                      required
                      value={form.accountId}
                      onChange={(event) => setForm({ ...form, accountId: event.target.value })}
                    >
                      <option value="">Select an account</option>
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} ({account.currency})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Amount" hint={formAccount ? `In ${formAccount.currency}` : 'Choose an account first'}>
                    <input
                      className="input"
                      inputMode="decimal"
                      required
                      placeholder="0.00"
                      value={form.amount}
                      onChange={(event) => setForm({ ...form, amount: event.target.value })}
                    />
                  </Field>
                </div>

                {formType === 'transfer' ? (
                  <div className="form-grid">
                    <Field label="To account">
                      <select
                        className="input"
                        required
                        value={form.toAccountId}
                        onChange={(event) => setForm({ ...form, toAccountId: event.target.value })}
                      >
                        <option value="">Select destination</option>
                        {accounts
                          .filter((account) => account.id !== form.accountId)
                          .map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name} ({account.currency})
                            </option>
                          ))}
                      </select>
                    </Field>
                    {destAccount && formAccount && destAccount.currency !== formAccount.currency ? (
                      <Field label="Amount received" hint={`In ${destAccount.currency}`}>
                        <input
                          className="input"
                          inputMode="decimal"
                          required
                          value={form.toAmount}
                          onChange={(event) => setForm({ ...form, toAmount: event.target.value })}
                        />
                      </Field>
                    ) : null}
                  </div>
                ) : (
                  <Field label="Category">
                    <select
                      className="input"
                      required
                      value={form.categoryId}
                      onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                    >
                      <option value="">Select a category</option>
                      {categoryOptions.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                <div className="form-grid">
                  <Field label="Date">
                    <input className="input" type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
                  </Field>
                  <Field label="Description">
                    <input
                      className="input"
                      required
                      placeholder="e.g. Groceries"
                      value={form.description}
                      onChange={(event) => setForm({ ...form, description: event.target.value })}
                    />
                  </Field>
                </div>

                <Field label="Notes" hint="Optional">
                  <textarea className="input" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
                </Field>
              </>
            )}

            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !accounts.length}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Add transaction'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Confirm
        open={Boolean(deleting)}
        title="Delete transaction?"
        body={
          deleting?.type === 'transfer'
            ? 'This removes both legs of the transfer and restores the previous balances.'
            : 'The transaction is removed and the account balance is recalculated. This cannot be undone.'
        }
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  )
}
