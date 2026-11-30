import { useMemo, useState } from 'react'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, Confirm, EmptyState, Field, Icon, Modal, Stat, TableWrap } from '../components/UI'
import { CURRENCY_CODES, isoDay } from '../utils/format'

const KIND_LABEL = { estimated: 'Estimated', actual: 'Actual' }
const STATUS_LABEL = { pending: 'Pending', completed: 'Received' }

function blankRecord(prefs, sources) {
  return {
    sourceId: sources[0]?.id || '',
    description: '',
    amount: '',
    currency: prefs?.defaultCurrency || 'PHP',
    kind: 'estimated',
    status: 'pending',
    expectedOn: '',
    receivedOn: isoDay(new Date()),
    accountId: '',
    reference: '',
    notes: '',
  }
}

export default function Income() {
  const { state, prefs, money, fmtDate, toast, refresh, toDisplay } = useApp()
  const sources = state?.incomeSources ?? []
  const records = state?.incomeRecords ?? []
  const accounts = state?.accounts ?? []

  const [filters, setFilters] = useState({ status: 'all', sourceId: 'all' })
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)

  const [sourceForm, setSourceForm] = useState(null)
  const [sourceEditing, setSourceEditing] = useState(null)
  const [sourceError, setSourceError] = useState('')
  const [deletingSource, setDeletingSource] = useState(null)

  const totals = useMemo(() => {
    const sum = (list) => {
      let minor = 0
      let missing = 0
      for (const record of list) {
        const converted = toDisplay(record.amountMinor, record.currency)
        if (converted.missing) missing += 1
        else minor += converted.minor
      }
      return { minor, missing }
    }
    const received = records.filter((r) => r.status === 'completed')
    const pending = records.filter((r) => r.status === 'pending')
    return {
      received: sum(received),
      pending: sum(pending),
      estimated: sum(pending.filter((r) => r.kind === 'estimated')),
      receivedCount: received.length,
      pendingCount: pending.length,
    }
  }, [records, toDisplay])

  const bySource = useMemo(() => {
    const map = new Map()
    for (const record of records) {
      const key = record.sourceName || 'Unassigned source'
      const entry = map.get(key) || { name: key, receivedMinor: 0, pendingMinor: 0, count: 0, missing: 0 }
      const converted = toDisplay(record.amountMinor, record.currency)
      entry.count += 1
      if (converted.missing) entry.missing += 1
      else if (record.status === 'completed') entry.receivedMinor += converted.minor
      else entry.pendingMinor += converted.minor
      map.set(key, entry)
    }
    return [...map.values()].sort((a, b) => b.receivedMinor - a.receivedMinor)
  }, [records, toDisplay])

  const filtered = useMemo(
    () =>
      records.filter((record) => {
        if (filters.status !== 'all' && record.status !== filters.status) return false
        if (filters.sourceId !== 'all' && record.sourceId !== filters.sourceId) return false
        return true
      }),
    [records, filters],
  )

  const openNew = (preset) => {
    setEditing(null)
    setError('')
    setForm({ ...blankRecord(prefs, sources), ...preset })
  }

  const openEdit = (record) => {
    setEditing(record)
    setError('')
    setForm({
      sourceId: record.sourceId || '',
      description: record.description || '',
      amount: String(record.amountMinor / 100),
      currency: record.currency,
      kind: record.kind,
      status: record.status,
      expectedOn: record.expectedOn || '',
      receivedOn: record.receivedOn || isoDay(new Date()),
      accountId: record.accountId || '',
      reference: record.reference || '',
      notes: record.notes || '',
    })
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = {
        sourceId: form.sourceId || null,
        description: form.description,
        amount: form.amount,
        currency: form.currency,
        kind: form.kind,
        status: form.status,
        expectedOn: form.expectedOn || null,
        reference: form.reference,
        notes: form.notes,
      }
      if (form.status === 'completed') {
        payload.receivedOn = form.receivedOn
        payload.accountId = form.accountId
      }
      if (editing) await api(`/income-records/${editing.id}`, { method: 'PATCH', body: payload })
      else await api('/income-records', { method: 'POST', body: payload })
      await refresh()
      toast(editing ? 'Income record updated' : 'Income recorded', 'success')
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
      await api(`/income-records/${deleting.id}`, { method: 'DELETE' })
      await refresh()
      toast('Income record deleted', 'success')
      setDeleting(null)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const saveSource = async (event) => {
    event.preventDefault()
    setBusy(true)
    setSourceError('')
    try {
      const body = {
        name: sourceForm.name,
        platform: sourceForm.platform,
        defaultCurrency: sourceForm.defaultCurrency,
        notes: sourceForm.notes,
      }
      if (sourceEditing) await api(`/income-sources/${sourceEditing.id}`, { method: 'PATCH', body })
      else await api('/income-sources', { method: 'POST', body })
      await refresh()
      toast(sourceEditing ? 'Source updated' : 'Source added', 'success')
      setSourceForm(null)
      setSourceEditing(null)
    } catch (err) {
      setSourceError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const removeSource = async () => {
    setBusy(true)
    try {
      await api(`/income-sources/${deletingSource.id}`, { method: 'DELETE' })
      await refresh()
      toast('Source removed', 'success')
      setDeletingSource(null)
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
          <h1>Income sources</h1>
          <p className="page-sub">
            Manual records you enter yourself. Estimates are never counted as money received until you mark them paid.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn btn-ghost"
            onClick={() => {
              setSourceEditing(null)
              setSourceError('')
              setSourceForm({ name: '', platform: '', defaultCurrency: prefs?.defaultCurrency || 'PHP', notes: '' })
            }}
          >
            <Icon name="plus" size={16} /> Source
          </button>
          <button className="btn btn-primary" onClick={() => openNew()} data-tour="income-add">
            <Icon name="plus" size={16} /> Record income
          </button>
        </div>
      </header>

      <div className="stat-grid">
        <Stat label="Received" value={money(totals.received.minor)} hint={`${totals.receivedCount} completed records`} icon="income" />
        <Stat
          label="Pending"
          value={money(totals.pending.minor)}
          hint={`${totals.pendingCount} awaiting payment`}
          tone="warn"
          icon="clock"
        />
        <Stat label="Estimated only" value={money(totals.estimated.minor)} hint="Not counted as received" icon="spark" />
        <Stat label="Sources" value={String(sources.length)} hint={`${records.length} records total`} icon="accounts" />
      </div>

      {totals.received.missing + totals.pending.missing > 0 ? (
        <div className="alert alert-warn">
          Some records use currencies without an exchange rate in Settings, so they are excluded from these converted
          totals. Original amounts remain visible in the table below.
        </div>
      ) : null}

      <div className="grid-2">
        <Card data-tour="income-sources">
          <CardHead
            title="Your sources"
            subtitle="Labels only — FixIt does not connect to these platforms"
            action={
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSourceEditing(null)
                  setSourceError('')
                  setSourceForm({ name: '', platform: '', defaultCurrency: prefs?.defaultCurrency || 'PHP', notes: '' })
                }}
              >
                Add
              </button>
            }
          />
          {sources.length === 0 ? (
            <EmptyState icon="income" title="No sources yet" body="Add YouTube, GCash, Maya, salary or any source you use." />
          ) : (
            <ul className="list">
              {sources.map((source) => {
                const summary = bySource.find((entry) => entry.name === source.name)
                return (
                  <li key={source.id} className="list-row">
                    <div>
                      <strong>{source.name}</strong>
                      <div className="tiny muted">
                        {source.platform ? `${source.platform} · ` : ''}
                        {source.defaultCurrency || '—'} · {summary ? summary.count : 0} records
                      </div>
                    </div>
                    <div className="row" style={{ gap: 4 }}>
                      <span className="mono small">{summary ? money(summary.receivedMinor) : money(0)}</span>
                      <button
                        className="btn btn-ghost btn-sm"
                        aria-label={`Edit ${source.name}`}
                        onClick={() => {
                          setSourceEditing(source)
                          setSourceError('')
                          setSourceForm({
                            name: source.name,
                            platform: source.platform || '',
                            defaultCurrency: source.defaultCurrency || prefs?.defaultCurrency || 'PHP',
                            notes: source.notes || '',
                          })
                        }}
                      >
                        <Icon name="edit" size={14} />
                      </button>
                      <button className="btn btn-ghost btn-sm" aria-label={`Remove ${source.name}`} onClick={() => setDeletingSource(source)}>
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHead title="Income by source" subtitle="Received vs pending, converted to your display currency" />
          {bySource.length === 0 ? (
            <EmptyState icon="analytics" title="Nothing recorded yet" body="Add an income record to see per-source totals." />
          ) : (
            <ul className="list">
              {bySource.map((entry) => (
                <li key={entry.name} className="list-row">
                  <div>
                    <strong>{entry.name}</strong>
                    <div className="tiny muted">{entry.count} records</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono small pos">{money(entry.receivedMinor)}</div>
                    <div className="tiny muted">pending {money(entry.pendingMinor)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHead
          title="Income history"
          subtitle="Estimates and actual payments in one ledger"
          action={
            <div className="row" style={{ gap: 8 }}>
              <select className="input" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="completed">Received</option>
              </select>
              <select className="input" value={filters.sourceId} onChange={(event) => setFilters({ ...filters, sourceId: event.target.value })}>
                <option value="all">All sources</option>
                {sources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </select>
            </div>
          }
        />
        {filtered.length === 0 ? (
          <EmptyState
            icon="income"
            title="No income records"
            body="Record an estimate now and mark it received when the money actually arrives."
            action={
              <button className="btn btn-primary btn-sm" onClick={() => openNew()}>
                Record income
              </button>
            }
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Source</th>
                  <th>Description</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th className="align-right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id}>
                    <td className="small nowrap">{fmtDate(record.receivedOn || record.expectedOn || record.createdAt?.slice(0, 10))}</td>
                    <td className="small">{record.sourceName || '—'}</td>
                    <td>
                      <strong>{record.description}</strong>
                      {record.reference ? <div className="tiny muted">Ref {record.reference}</div> : null}
                    </td>
                    <td>
                      <Badge tone={record.kind === 'actual' ? 'primary' : 'default'}>{KIND_LABEL[record.kind]}</Badge>
                    </td>
                    <td>
                      <Badge tone={record.status === 'completed' ? 'ok' : 'warn'}>{STATUS_LABEL[record.status]}</Badge>
                    </td>
                    <td className="align-right mono">{money(record.amountMinor, record.currency)}</td>
                    <td className="align-right nowrap">
                      {record.status === 'pending' ? (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => openNew({ ...record, status: 'completed', kind: 'actual', amount: String(record.amountMinor / 100) })}
                        >
                          Mark received
                        </button>
                      ) : null}
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(record)} aria-label="Edit income record">
                        <Icon name="edit" size={15} />
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setDeleting(record)} aria-label="Delete income record">
                        <Icon name="trash" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        <p className="tiny muted" style={{ marginTop: 12 }}>
          Marking a record received creates one matching income transaction in the selected account, so the same money is
          never counted twice. Changing it back to pending removes that transaction.
        </p>
      </Card>

      <Modal
        open={Boolean(form)}
        title={editing ? 'Edit income record' : 'Record income'}
        subtitle="Estimated amounts are plans; received amounts are real money in an account."
        onClose={() => setForm(null)}
      >
        {form ? (
          <form onSubmit={save} className="stack">
            {error ? <div className="alert alert-error">{error}</div> : null}
            <div className="form-grid">
              <Field label="Source">
                <select className="input" value={form.sourceId} onChange={(event) => setForm({ ...form, sourceId: event.target.value })}>
                  <option value="">No source</option>
                  {sources.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description">
                <input
                  className="input"
                  required
                  placeholder="e.g. YouTube ad revenue"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Amount">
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
              <Field label="Income type">
                <select className="input" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
                  <option value="estimated">Estimated</option>
                  <option value="actual">Actual</option>
                </select>
              </Field>
              <Field label="Payment status">
                <select className="input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option value="pending">Pending</option>
                  <option value="completed">Completed (received)</option>
                </select>
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Expected date" hint="Optional">
                <input className="input" type="date" value={form.expectedOn} onChange={(event) => setForm({ ...form, expectedOn: event.target.value })} />
              </Field>
              {form.status === 'completed' ? (
                <Field label="Received date">
                  <input
                    className="input"
                    type="date"
                    required
                    value={form.receivedOn}
                    onChange={(event) => setForm({ ...form, receivedOn: event.target.value })}
                  />
                </Field>
              ) : (
                <Field label="Reference" hint="Optional">
                  <input className="input" value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} />
                </Field>
              )}
            </div>
            {form.status === 'completed' ? (
              <Field label="Deposit to account" hint="Creates one linked income transaction">
                <select className="input" required value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}>
                  <option value="">Select an account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Notes" hint="Optional">
              <textarea className="input" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || (form.status === 'completed' && !accounts.length)}>
                {busy ? 'Saving…' : 'Save record'}
              </button>
            </div>
            {form.status === 'completed' && !accounts.length ? (
              <p className="tiny muted">Create an account first so received income has somewhere to land.</p>
            ) : null}
          </form>
        ) : null}
      </Modal>

      <Modal open={Boolean(sourceForm)} title={sourceEditing ? 'Edit source' : 'New income source'} onClose={() => setSourceForm(null)}>
        {sourceForm ? (
          <form onSubmit={saveSource} className="stack">
            {sourceError ? <div className="alert alert-error">{sourceError}</div> : null}
            <Field label="Source name">
              <input
                className="input"
                required
                placeholder="e.g. YouTube, GCash, Freelancing"
                value={sourceForm.name}
                onChange={(event) => setSourceForm({ ...sourceForm, name: event.target.value })}
              />
            </Field>
            <div className="form-grid">
              <Field label="Platform / type" hint="Optional">
                <input
                  className="input"
                  placeholder="e.g. Creator platform"
                  value={sourceForm.platform}
                  onChange={(event) => setSourceForm({ ...sourceForm, platform: event.target.value })}
                />
              </Field>
              <Field label="Default currency">
                <select
                  className="input"
                  value={sourceForm.defaultCurrency}
                  onChange={(event) => setSourceForm({ ...sourceForm, defaultCurrency: event.target.value })}
                >
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Notes" hint="Optional">
              <textarea className="input" rows={2} value={sourceForm.notes} onChange={(event) => setSourceForm({ ...sourceForm, notes: event.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setSourceForm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Save source'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Confirm
        open={Boolean(deleting)}
        title="Delete income record?"
        body="If this record created a linked income transaction, that transaction is removed too."
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
      <Confirm
        open={Boolean(deletingSource)}
        title="Remove income source?"
        body="Records stay in your history but lose their source label."
        busy={busy}
        onCancel={() => setDeletingSource(null)}
        onConfirm={removeSource}
      />
    </div>
  )
}
