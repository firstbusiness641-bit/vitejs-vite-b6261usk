import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { useTutorial } from '../context/TutorialContext'
import { Card, CardHead, Confirm, Field, Icon } from '../components/UI'
import { CURRENCY_CODES, CURRENCY_SYMBOLS } from '../utils/format'

const NUMBER_FORMATS = [
  { value: 'en-US', label: 'English (US) — 1,234.56' },
  { value: 'en-GB', label: 'English (UK) — 1,234.56' },
  { value: 'en-PH', label: 'English (PH) — 1,234.56' },
  { value: 'de-DE', label: 'German — 1.234,56' },
  { value: 'fr-FR', label: 'French — 1 234,56' },
  { value: 'ja-JP', label: 'Japanese — 1,234' },
]

const DATE_FORMATS = [
  { value: 'medium', label: 'Medium — 12 Jan 2026' },
  { value: 'short', label: 'Short — 12/01/2026' },
  { value: 'iso', label: 'ISO — 2026-01-12' },
]

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="toggle-row">
      <span>
        <span className="small strong">{label}</span>
        {hint ? <span className="tiny muted block">{hint}</span> : null}
      </span>
      <input type="checkbox" className="switch" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

export default function Settings() {
  const { user, prefs, state, savePrefs, refresh, toast, logout, setUser } = useApp()
  const { start } = useTutorial()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [profileBusy, setProfileBusy] = useState(false)

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)

  const [newCategory, setNewCategory] = useState({ name: '', kind: 'expense', color: '#A970FF' })
  const [categoryBusy, setCategoryBusy] = useState(false)
  const [deletingCategory, setDeletingCategory] = useState(null)

  const [fxForm, setFxForm] = useState({ base: 'USD', quote: prefs?.defaultCurrency || 'PHP', rate: '' })
  const [fxBusy, setFxBusy] = useState(false)

  const [danger, setDanger] = useState({ password: '', open: false })
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)

  const categories = state?.categories ?? []
  const fx = state?.fx ?? null
  const rates = fx?.rates || {}

  useEffect(() => {
    setDisplayName(user?.displayName || '')
  }, [user?.displayName])

  useEffect(() => {
    setFxForm((current) => ({ ...current, quote: prefs?.defaultCurrency || current.quote }))
  }, [prefs?.defaultCurrency])

  const rateEntries = useMemo(
    () => Object.entries(rates).filter(([code]) => code !== prefs?.defaultCurrency),
    [rates, prefs?.defaultCurrency],
  )

  const saveProfile = async (event) => {
    event.preventDefault()
    setProfileBusy(true)
    try {
      const res = await api('/auth/profile', { method: 'PATCH', body: { displayName } })
      if (res.user) setUser(res.user)
      toast('Profile updated', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setProfileBusy(false)
    }
  }

  const updatePrefs = async (patch, message = 'Preferences saved') => {
    try {
      await savePrefs(patch)
      toast(message, 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    if (passwords.newPassword !== passwords.confirm) {
      toast('The new passwords do not match.', 'error')
      return
    }
    setPasswordBusy(true)
    try {
      const res = await api('/auth/change-password', {
        method: 'POST',
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      })
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' })
      toast(res.message || 'Password updated. Please sign in again.', 'success')
      setTimeout(() => {
        logout().finally(() => navigate('/login'))
      }, 1200)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setPasswordBusy(false)
    }
  }

  const addCategory = async (event) => {
    event.preventDefault()
    setCategoryBusy(true)
    try {
      await api('/categories', { method: 'POST', body: newCategory })
      await refresh()
      setNewCategory({ name: '', kind: 'expense', color: '#A970FF' })
      toast('Category added', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setCategoryBusy(false)
    }
  }

  const removeCategory = async () => {
    setCategoryBusy(true)
    try {
      await api(`/categories/${deletingCategory.id}`, { method: 'DELETE' })
      await refresh()
      toast('Category deleted', 'success')
      setDeletingCategory(null)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setCategoryBusy(false)
    }
  }

  const refreshRates = async () => {
    setFxBusy(true)
    try {
      const res = await api('/fx/refresh', { method: 'POST' })
      await refresh()
      toast(res.message || 'Exchange rates refreshed', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setFxBusy(false)
    }
  }

  const saveManualRate = async (event) => {
    event.preventDefault()
    setFxBusy(true)
    try {
      await api('/fx/manual', {
        method: 'PUT',
        body: { base: fxForm.base, quote: fxForm.quote, rate: fxForm.rate },
      })
      await refresh()
      setFxForm({ ...fxForm, rate: '' })
      toast('Manual rate saved', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setFxBusy(false)
    }
  }

  const removeManualRate = async (base, quote) => {
    try {
      await api('/fx/manual', { method: 'DELETE', body: { base, quote } })
      await refresh()
      toast('Manual rate removed', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const exportData = async () => {
    setExportBusy(true)
    try {
      const data = await api('/export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `fixit-export-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      toast('Your data export has been downloaded', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setExportBusy(false)
    }
  }

  const deleteAccount = async () => {
    setDeleteBusy(true)
    try {
      await api('/auth/delete-account', { method: 'POST', body: { password: danger.password } })
      toast('Your account has been deleted', 'success')
      setDanger({ password: '', open: false })
      await logout()
      navigate('/login')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  const replayAll = async () => {
    try {
      await api('/tutorials/reset', { method: 'POST', body: {} })
      await refresh()
      toast('All tutorials reset — you can replay them from the Help Center', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const providers = state?.providers ?? []

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="page-sub">Profile, preferences, privacy and account security.</p>
        </div>
      </header>

      <Card data-tour="settings-profile">
        <CardHead title="Profile" subtitle={user?.email} />
        <form onSubmit={saveProfile} className="stack">
          <div className="form-grid">
            <Field label="Display name">
              <input
                className="input"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </Field>
            <Field label="Email address" hint="Used for sign-in and recovery">
              <input className="input" value={user?.email || ''} readOnly disabled />
            </Field>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={profileBusy}>
              {profileBusy ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </form>
      </Card>

      <Card data-tour="settings-preferences">
        <CardHead title="Currency, numbers and dates" subtitle="Applied across the whole application" />
        <div className="form-grid">
          <Field label="Default currency" hint="New records and totals default to this currency">
            <select
              className="input"
              value={prefs?.defaultCurrency || 'PHP'}
              onChange={(event) => updatePrefs({ defaultCurrency: event.target.value }, 'Default currency updated')}
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code} — {CURRENCY_SYMBOLS[code] || code}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Number format">
            <select
              className="input"
              value={prefs?.numberFormat || 'en-US'}
              onChange={(event) => updatePrefs({ numberFormat: event.target.value })}
            >
              {NUMBER_FORMATS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date format">
            <select
              className="input"
              value={prefs?.dateFormat || 'medium'}
              onChange={(event) => updatePrefs({ dateFormat: event.target.value })}
            >
              {DATE_FORMATS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="tiny muted">
          Amounts in another currency are converted using your saved exchange rates. FixIt never invents a rate: if no
          rate exists, the record is reported as excluded instead of being silently added to a total.
        </p>
      </Card>

      <Card data-tour="settings-currency">
        <CardHead
          title="Exchange rates"
          subtitle={fx?.status ? `Source: ${fx.status}` : 'Manual and provider rates'}
          action={
            <button className="btn btn-ghost btn-sm" onClick={refreshRates} disabled={fxBusy}>
              <Icon name="refresh" size={14} /> Refresh
            </button>
          }
        />
        {rateEntries.length === 0 ? (
          <p className="small muted">
            No rates stored yet. Add a manual rate below, or configure an exchange-rate provider key on the server and
            press Refresh.
          </p>
        ) : (
          <div className="list">
            {rateEntries.map(([code, rate]) => (
              <div className="list-row" key={code}>
                <div>
                  <p className="small strong">
                    1 {code} = {Number(rate).toFixed(6)} {prefs?.defaultCurrency}
                  </p>
                  <p className="tiny muted">{fx?.sources?.[code] ? `Source: ${fx.sources[code]}` : 'Stored rate'}</p>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => removeManualRate(code, prefs?.defaultCurrency)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={saveManualRate} className="filters" style={{ marginTop: 14 }}>
          <Field label="From">
            <select className="input" value={fxForm.base} onChange={(event) => setFxForm({ ...fxForm, base: event.target.value })}>
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
          <Field label="To">
            <select className="input" value={fxForm.quote} onChange={(event) => setFxForm({ ...fxForm, quote: event.target.value })}>
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Rate">
            <input
              className="input"
              inputMode="decimal"
              required
              placeholder="e.g. 56.20"
              value={fxForm.rate}
              onChange={(event) => setFxForm({ ...fxForm, rate: event.target.value })}
            />
          </Field>
          <button type="submit" className="btn btn-primary btn-sm" disabled={fxBusy}>
            Save rate
          </button>
        </form>
      </Card>

      <Card data-tour="settings-notifications">
        <CardHead title="Notifications" subtitle="In-app alerts generated from your data" />
        <Toggle
          label="Budget alerts"
          hint="Warn me when spending approaches a budget limit"
          checked={prefs?.notifyBudget}
          onChange={(value) => updatePrefs({ notifyBudget: value })}
        />
        <Toggle
          label="Savings progress"
          hint="Tell me when a savings goal advances or completes"
          checked={prefs?.notifySavings}
          onChange={(value) => updatePrefs({ notifySavings: value })}
        />
        <Toggle
          label="Account activity"
          hint="Notify me about important account changes"
          checked={prefs?.notifyActivity}
          onChange={(value) => updatePrefs({ notifyActivity: value })}
        />
      </Card>

      <Card data-tour="settings-ai">
        <CardHead title="FixIt AI access" subtitle="You decide what the assistant may read" />
        <Toggle
          label="Allow FixIt AI to use my financial records"
          hint="When off, the assistant answers general questions without any of your balances, transactions or goals."
          checked={prefs?.aiDataAccess}
          onChange={(value) => updatePrefs({ aiDataAccess: value }, value ? 'AI data access enabled' : 'AI data access disabled')}
        />
        <Toggle
          label="Speak AI answers aloud"
          hint="Uses your browser's speech synthesis. You can also toggle this in the AI screen."
          checked={prefs?.aiVoiceEnabled}
          onChange={(value) => updatePrefs({ aiVoiceEnabled: value }, value ? 'AI voice on' : 'AI voice off')}
        />
        <p className="tiny muted">
          AI requests are sent from the FixIt server with the provider key kept server-side. Answers cost FixIt Coins and
          are educational only — not licensed financial advice.
        </p>
      </Card>

      <Card data-tour="settings-categories">
        <CardHead title="Categories" subtitle="Used by transactions, budgets and analytics" />
        <div className="list">
          {categories.map((category) => (
            <div className="list-row" key={category.id}>
              <div className="row" style={{ gap: 8 }}>
                <span className="legend-dot" style={{ background: category.color || '#A970FF' }} />
                <span className="small">{category.name}</span>
                <span className="tiny muted">{category.kind === 'income' ? 'Income' : 'Expense'}</span>
              </div>
              {category.isSystem ? (
                <span className="tiny muted">Built in</span>
              ) : (
                <button className="btn btn-ghost btn-sm" onClick={() => setDeletingCategory(category)}>
                  <Icon name="trash" size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
        <form onSubmit={addCategory} className="filters" style={{ marginTop: 14 }}>
          <Field label="New category">
            <input
              className="input"
              required
              maxLength={60}
              placeholder="e.g. Subscriptions"
              value={newCategory.name}
              onChange={(event) => setNewCategory({ ...newCategory, name: event.target.value })}
            />
          </Field>
          <Field label="Type">
            <select
              className="input"
              value={newCategory.kind}
              onChange={(event) => setNewCategory({ ...newCategory, kind: event.target.value })}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </Field>
          <Field label="Colour">
            <input
              className="input"
              type="color"
              value={newCategory.color}
              onChange={(event) => setNewCategory({ ...newCategory, color: event.target.value })}
            />
          </Field>
          <button type="submit" className="btn btn-primary btn-sm" disabled={categoryBusy}>
            Add
          </button>
        </form>
      </Card>

      <Card data-tour="settings-security">
        <CardHead title="Account security" subtitle="Password and session handling" />
        <form onSubmit={changePassword} className="stack">
          <Field label="Current password">
            <input
              className="input"
              type="password"
              required
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
            />
          </Field>
          <div className="form-grid">
            <Field label="New password" hint="At least 8 characters">
              <input
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwords.newPassword}
                onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
              />
            </Field>
            <Field label="Confirm new password">
              <input
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwords.confirm}
                onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
              />
            </Field>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={passwordBusy}>
              {passwordBusy ? 'Updating…' : 'Change password'}
            </button>
          </div>
          <p className="tiny muted">
            Changing your password signs out every session, including this one, so you will be asked to sign in again.
          </p>
        </form>
      </Card>

      <Card data-tour="settings-data">
        <CardHead title="Your data" subtitle="Export or remove your information" />
        <div className="row-between" style={{ gap: 12 }}>
          <div>
            <p className="small strong">Export everything</p>
            <p className="tiny muted">Accounts, transactions, income, budgets, goals, coins and tutorial progress as JSON.</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={exportData} disabled={exportBusy}>
            <Icon name="download" size={14} /> {exportBusy ? 'Preparing…' : 'Download JSON'}
          </button>
        </div>
        <hr className="divider" />
        <div className="row-between" style={{ gap: 12 }}>
          <div>
            <p className="small strong">Replay tutorials</p>
            <p className="tiny muted">Reset all 24 tutorials and the welcome prompt.</p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={replayAll}>
              <Icon name="refresh" size={14} /> Reset all
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => start(1, 0)}>
              <Icon name="help" size={14} /> Start tour
            </button>
          </div>
        </div>
        <hr className="divider" />
        <div className="row-between" style={{ gap: 12 }}>
          <div>
            <p className="small strong">Delete account</p>
            <p className="tiny muted">Permanently removes your profile and every financial record you created.</p>
          </div>
          <button className="btn btn-danger btn-sm" onClick={() => setDanger({ ...danger, open: true })}>
            Delete account
          </button>
        </div>
      </Card>

      <Card>
        <CardHead title="Connected services" subtitle="No external account connections are active" />
        <div className="list">
          {providers.map((provider) => (
            <div className="list-row" key={provider.id}>
              <div>
                <p className="small">{provider.name}</p>
                <p className="tiny muted">{provider.purpose || 'Future integration'}</p>
              </div>
              <span className="badge neutral">Future integration</span>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ marginTop: 10 }}>
          Bank, e-wallet and creator-platform connections require approved API partnerships. Record those incomes
          manually in <Link to="/income">Income Sources</Link> until then. See the README for the integration roadmap.
        </p>
      </Card>

      <Confirm
        open={danger.open}
        title="Delete your account?"
        body="This permanently deletes your profile, accounts, transactions, income records, budgets, goals and coin history. This cannot be undone."
        busy={deleteBusy}
        confirmLabel="Delete everything"
        onCancel={() => setDanger({ password: '', open: false })}
        onConfirm={deleteAccount}
      >
        <Field label="Confirm with your password">
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={danger.password}
            onChange={(event) => setDanger({ ...danger, password: event.target.value })}
          />
        </Field>
      </Confirm>

      <Confirm
        open={Boolean(deletingCategory)}
        title="Delete category?"
        body="Transactions already using this category keep their history but become uncategorised."
        busy={categoryBusy}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={removeCategory}
      />
    </div>
  )
}
