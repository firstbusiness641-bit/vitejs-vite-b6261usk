import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { api } from '../api'
import { CURRENCY_CODES } from '../utils/format'
import { Field, Icon } from '../components/UI'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function AuthPage() {
  const { login, register, toast } = useApp()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '', defaultCurrency: 'PHP' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [resetToken, setResetToken] = useState('')
  const [verifyToken, setVerifyToken] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const reset = params.get('reset')
    const verify = params.get('verify')
    if (reset) {
      setResetToken(reset)
      setMode('reset')
    }
    if (verify) {
      setVerifyToken(verify)
      setMode('verify')
      ;(async () => {
        try {
          const res = await api('/auth/verify-email', { method: 'POST', body: { token: verify } })
          setNotice({ kind: 'ok', text: res.message || 'Email verified. You can now sign in.' })
        } catch (err) {
          setNotice({ kind: 'error', text: err.message })
        }
      })()
    }
  }, [])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  const validation = useMemo(() => {
    if (mode === 'register') {
      if (form.displayName.trim().length < 2) return 'Enter your name (at least 2 characters).'
      if (!EMAIL_RE.test(form.email)) return 'Enter a valid email address.'
      if (form.password.length < 8) return 'Password must be at least 8 characters.'
      if (form.password !== form.confirm) return 'Passwords do not match.'
    }
    if (mode === 'login') {
      if (!EMAIL_RE.test(form.email)) return 'Enter a valid email address.'
      if (!form.password) return 'Enter your password.'
    }
    if (mode === 'forgot' && !EMAIL_RE.test(form.email)) return 'Enter the email on your account.'
    if (mode === 'reset' && form.password.length < 8) return 'Password must be at least 8 characters.'
    return ''
  }, [mode, form])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice(null)
    if (validation) {
      setError(validation)
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password)
      } else if (mode === 'register') {
        const res = await register({
          email: form.email.trim(),
          password: form.password,
          displayName: form.displayName.trim(),
          defaultCurrency: form.defaultCurrency,
        })
        if (res.verificationToken) {
          setNotice({
            kind: 'info',
            text: 'Account created. Email delivery is not configured on this deployment, so use the verification token below.',
            token: res.verificationToken,
          })
        } else {
          toast('Account created. Check your inbox to verify your email.', 'ok')
        }
      } else if (mode === 'forgot') {
        const res = await api('/auth/forgot-password', { method: 'POST', body: { email: form.email.trim() } })
        setNotice({
          kind: 'info',
          text: res.resetToken
            ? 'Email delivery is not configured, so your reset token is shown below. Use it to set a new password.'
            : 'If that email exists, a reset link has been sent.',
          token: res.resetToken,
        })
      } else if (mode === 'reset') {
        await api('/auth/reset-password', { method: 'POST', body: { token: resetToken, password: form.password } })
        setNotice({ kind: 'ok', text: 'Password updated. Sign in with your new password.' })
        setMode('login')
        setForm((current) => ({ ...current, password: '', confirm: '' }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const verifyEmail = async (token) => {
    try {
      const res = await api('/auth/verify-email', { method: 'POST', body: { token } })
      setNotice({ kind: 'ok', text: res.message || 'Email verified.' })
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-aside">
        <div className="brand brand-lg">
          <span className="brand-mark" aria-hidden="true">
            ✦
          </span>
          <span>
            <strong>FixIt</strong>
            <small>Money Manager</small>
          </span>
        </div>
        <h1>
          Every peso, dollar and euro
          <br />
          in one clear view.
        </h1>
        <p className="auth-lede">
          Track accounts, income sources, expenses, budgets and savings goals — with FixIt AI helping you understand the
          numbers you record.
        </p>
        <ul className="auth-points">
          <li>
            <Icon name="check" size={16} /> Multi-currency accounts with honest conversion
          </li>
          <li>
            <Icon name="check" size={16} /> Estimated vs received income, never double counted
          </li>
          <li>
            <Icon name="check" size={16} /> 24 guided tutorials built into the app
          </li>
          <li>
            <Icon name="check" size={16} /> Your data stays yours — private by default
          </li>
        </ul>
        <p className="tiny muted auth-foot">
          FixIt provides educational financial information, not licensed financial advice.
        </p>
      </div>

      <div className="auth-main">
        <div className="auth-card">
          <h2>
            {mode === 'login' && 'Welcome back'}
            {mode === 'register' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
            {mode === 'verify' && 'Email verification'}
          </h2>
          <p className="card-sub">
            {mode === 'login' && 'Sign in to continue to your money dashboard.'}
            {mode === 'register' && 'Start with a free coin balance and 24 guided tutorials.'}
            {mode === 'forgot' && 'Enter your email to receive a reset token.'}
            {mode === 'reset' && 'Your reset token is already filled in.'}
            {mode === 'verify' && 'Confirming your email address.'}
          </p>

          {error ? <div className="alert alert-error">{error}</div> : null}
          {notice ? (
            <div className={`alert alert-${notice.kind === 'error' ? 'error' : notice.kind === 'ok' ? 'success' : 'info'}`}>
              <span>{notice.text}</span>
              {notice.token ? (
                <div className="token-box">
                  <code>{notice.token}</code>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => verifyEmail(notice.token)}>
                    Verify now
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {mode !== 'verify' ? (
            <form onSubmit={submit} noValidate>
              {mode === 'register' ? (
                <Field label="Full name" htmlFor="displayName">
                  <input id="displayName" value={form.displayName} onChange={set('displayName')} autoComplete="name" placeholder="Juan Dela Cruz" />
                </Field>
              ) : null}

              {mode !== 'reset' ? (
                <Field label="Email address" htmlFor="email">
                  <input id="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" />
                </Field>
              ) : null}

              {mode === 'reset' ? (
                <Field label="Reset token" htmlFor="resetToken" hint="Paste the token from your reset email.">
                  <input id="resetToken" value={resetToken} onChange={(event) => setResetToken(event.target.value)} />
                </Field>
              ) : null}

              {mode !== 'forgot' ? (
                <Field label={mode === 'reset' ? 'New password' : 'Password'} htmlFor="password">
                  <div className="input-with-action">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={set('password')}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      placeholder="At least 8 characters"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </Field>
              ) : null}

              {mode === 'register' ? (
                <>
                  <Field label="Confirm password" htmlFor="confirm">
                    <input id="confirm" type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
                  </Field>
                  <Field label="Default currency" htmlFor="defaultCurrency" hint="You can change this any time in Settings.">
                    <select id="defaultCurrency" value={form.defaultCurrency} onChange={set('defaultCurrency')}>
                      {CURRENCY_CODES.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              ) : null}

              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : mode === 'login'
                    ? 'Sign in'
                    : mode === 'register'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset token'
                        : 'Update password'}
              </button>
            </form>
          ) : null}

          <div className="auth-links">
            {mode === 'login' ? (
              <>
                <button className="link-btn" onClick={() => setMode('register')}>
                  Create an account
                </button>
                <button className="link-btn" onClick={() => setMode('forgot')}>
                  Forgot password?
                </button>
              </>
            ) : (
              <button className="link-btn" onClick={() => setMode('login')}>
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
