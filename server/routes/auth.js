import express from 'express'
import { all, get, run, tx, newId, nowIso } from '../db.js'
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
  requireAuth,
  ensureUserScaffold,
  getPreferences,
  newVerificationToken,
  publicUser,
  listSessions,
} from '../auth.js'
import { ApiError, badRequest, isCurrency, requireString, optionalString } from '../money.js'
import { SIGNUP_COINS } from '../state.js'
import { creditCoins } from '../state.js'
import { notify } from '../state.js'

const router = express.Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
/** No email provider is connected yet, so tokens are surfaced to the client explicitly. */
export const emailDelivery = () => (process.env.EMAIL_PROVIDER ? 'provider' : 'manual')

function normaliseEmail(value) {
  const email = String(value ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) throw badRequest('Enter a valid email address.')
  return email
}

function normalisePassword(value) {
  const password = String(value ?? '')
  if (password.length < 8) throw badRequest('Password must be at least 8 characters.')
  if (password.length > 200) throw badRequest('Password is too long.')
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw badRequest('Password must contain at least one letter and one number.')
  }
  return password
}

router.post('/register', (req, res) => {
  const email = normaliseEmail(req.body?.email)
  const password = normalisePassword(req.body?.password)
  const displayName = requireString(req.body?.displayName, 'Display name', { min: 2, max: 60 })
  const currency = String(req.body?.currency || 'PHP').toUpperCase()
  if (!isCurrency(currency)) throw badRequest('Choose a supported currency.')

  const existing = get('SELECT id FROM profiles WHERE email = ?', [email])
  if (existing) throw new ApiError(409, 'An account with that email already exists.')

  const verificationToken = newVerificationToken()
  const userId = newId('usr_')
  const ts = nowIso()
  tx(() => {
    run(
      `INSERT INTO profiles (id, email, password_hash, display_name, email_verified, verification_token, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
      [userId, email, hashPassword(password), displayName, verificationToken, ts, ts],
    )
    ensureUserScaffold(userId, currency)
    run('UPDATE user_preferences SET default_currency = ?, updated_at = ? WHERE user_id = ?', [
      currency,
      ts,
      userId,
    ])
  })

  creditCoins(userId, SIGNUP_COINS, 'Welcome bonus', `signup:${userId}`)
  notify(userId, {
    type: 'activity',
    title: 'Welcome to FixIt Money Manager',
    body: 'Start with a financial account, then record your first income.',
    href: '/accounts',
    dedupeKey: 'welcome',
  })
  notify(userId, {
    type: 'activity',
    title: 'Verify your email address',
    body: 'Email delivery is not connected yet, so use the verification link shown in Settings.',
    href: '/settings',
    dedupeKey: 'verify-email',
  })

  createSession(userId, req, res)
  const profile = get('SELECT * FROM profiles WHERE id = ?', [userId])
  res.status(201).json({
    user: publicUser(profile),
    emailDelivery: emailDelivery(),
    verificationToken: emailDelivery() === 'manual' ? verificationToken : undefined,
  })
})

router.post('/login', (req, res) => {
  const email = normaliseEmail(req.body?.email)
  const password = String(req.body?.password ?? '')
  const profile = get('SELECT * FROM profiles WHERE email = ?', [email])
  if (!profile || !verifyPassword(password, profile.password_hash)) {
    throw new ApiError(401, 'Email or password is incorrect.')
  }
  ensureUserScaffold(profile.id)
  createSession(profile.id, req, res)
  res.json({ user: publicUser(profile), emailDelivery: emailDelivery() })
})

router.post('/logout', (req, res) => {
  destroySession(req, res)
  res.json({ ok: true })
})

router.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null, emailDelivery: emailDelivery() })
  res.json({ user: req.user, emailDelivery: emailDelivery() })
})

router.post('/verify-email', (req, res) => {
  const token = String(req.body?.token ?? '').trim()
  if (!token) throw badRequest('Verification token is required.')
  const profile = get('SELECT * FROM profiles WHERE verification_token = ?', [token])
  if (!profile) throw new ApiError(400, 'That verification link is invalid or already used.')
  run(
    'UPDATE profiles SET email_verified = 1, verification_token = NULL, updated_at = ? WHERE id = ?',
    [nowIso(), profile.id],
  )
  res.json({ ok: true, user: publicUser(get('SELECT * FROM profiles WHERE id = ?', [profile.id])) })
})

router.post('/resend-verification', requireAuth, (req, res) => {
  if (req.user.emailVerified) return res.json({ ok: true, alreadyVerified: true })
  const token = newVerificationToken()
  run('UPDATE profiles SET verification_token = ?, updated_at = ? WHERE id = ?', [
    token,
    nowIso(),
    req.user.id,
  ])
  res.json({
    ok: true,
    emailDelivery: emailDelivery(),
    verificationToken: emailDelivery() === 'manual' ? token : undefined,
  })
})

router.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const profile = EMAIL_RE.test(email) ? get('SELECT * FROM profiles WHERE email = ?', [email]) : null
  let token
  if (profile) {
    token = newVerificationToken()
    run('UPDATE profiles SET reset_token = ?, reset_expires_at = ?, updated_at = ? WHERE id = ?', [
      token,
      new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      nowIso(),
      profile.id,
    ])
  }
  res.json({
    ok: true,
    message: 'If that email is registered, a reset link has been created.',
    emailDelivery: emailDelivery(),
    resetToken: token && emailDelivery() === 'manual' ? token : undefined,
  })
})

router.post('/reset-password', (req, res) => {
  const token = String(req.body?.token ?? '').trim()
  const password = normalisePassword(req.body?.password)
  const profile = get('SELECT * FROM profiles WHERE reset_token = ?', [token])
  if (!profile) throw new ApiError(400, 'That reset link is invalid or has already been used.')
  if (!profile.reset_expires_at || new Date(profile.reset_expires_at).getTime() < Date.now()) {
    throw new ApiError(400, 'That reset link has expired. Request a new one.')
  }
  tx(() => {
    run(
      'UPDATE profiles SET password_hash = ?, reset_token = NULL, reset_expires_at = NULL, updated_at = ? WHERE id = ?',
      [hashPassword(password), nowIso(), profile.id],
    )
    run('DELETE FROM sessions WHERE user_id = ?', [profile.id])
  })
  res.json({ ok: true })
})

router.post('/change-password', requireAuth, (req, res) => {
  const profile = get('SELECT * FROM profiles WHERE id = ?', [req.user.id])
  if (!verifyPassword(String(req.body?.currentPassword ?? ''), profile.password_hash)) {
    throw new ApiError(401, 'Your current password is incorrect.')
  }
  const next = normalisePassword(req.body?.newPassword)
  run('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?', [
    hashPassword(next),
    nowIso(),
    req.user.id,
  ])
  run('DELETE FROM sessions WHERE user_id = ?', [req.user.id])
  res.json({ ok: true, message: 'Password updated. Please sign in again.' })
})

router.patch('/profile', requireAuth, (req, res) => {
  const displayName = requireString(req.body?.displayName, 'Display name', { min: 2, max: 60 })
  run('UPDATE profiles SET display_name = ?, updated_at = ? WHERE id = ?', [
    displayName,
    nowIso(),
    req.user.id,
  ])
  res.json({ user: publicUser(get('SELECT * FROM profiles WHERE id = ?', [req.user.id])) })
})

router.get('/sessions', requireAuth, (req, res) => {
  res.json({ sessions: listSessions(req.user.id) })
})

router.post('/delete-account', requireAuth, (req, res) => {
  const profile = get('SELECT * FROM profiles WHERE id = ?', [req.user.id])
  if (!verifyPassword(String(req.body?.password ?? ''), profile.password_hash)) {
    throw new ApiError(401, 'Password is incorrect.')
  }
  run('DELETE FROM profiles WHERE id = ?', [req.user.id])
  res.clearCookie('fixit_session', { path: '/' })
  res.json({ ok: true })
})

router.get('/preferences', requireAuth, (req, res) => {
  const prefs = getPreferences(req.user.id)
  res.json({ preferences: prefs })
})

const PREF_MAP = {
  defaultCurrency: 'default_currency',
  numberFormat: 'number_format',
  dateFormat: 'date_format',
  theme: 'theme',
  aiVoiceEnabled: 'ai_voice_enabled',
  aiVoiceName: 'ai_voice_name',
  aiDataAccess: 'ai_data_access',
  notifyBudget: 'notify_budget',
  notifySavings: 'notify_savings',
  notifyActivity: 'notify_activity',
  tutorialIntroSeen: 'tutorial_intro_seen',
  guideDismissed: 'guide_dismissed',
}

router.put('/preferences', requireAuth, (req, res) => {
  const updates = []
  const values = []
  for (const [key, column] of Object.entries(PREF_MAP)) {
    if (!(key in (req.body || {}))) continue
    let value = req.body[key]
    if (key === 'defaultCurrency') {
      value = String(value).toUpperCase()
      if (!isCurrency(value)) throw badRequest('Choose a supported currency.')
    }
    if (['aiVoiceEnabled', 'aiDataAccess', 'notifyBudget', 'notifySavings', 'notifyActivity', 'tutorialIntroSeen', 'guideDismissed'].includes(key)) {
      value = value ? 1 : 0
    }
    if (['numberFormat', 'dateFormat', 'theme'].includes(key)) {
      value = optionalString(value, key, 40) || (key === 'numberFormat' ? 'en-US' : key === 'dateFormat' ? 'medium' : 'midnight')
    }
    if (key === 'aiVoiceName') value = optionalString(value, 'Voice', 120)
    updates.push(`${column} = ?`)
    values.push(value)
  }
  if (!updates.length) throw badRequest('No preference changes were provided.')
  values.push(nowIso(), req.user.id)
  run(`UPDATE user_preferences SET ${updates.join(', ')}, updated_at = ? WHERE user_id = ?`, values)
  res.json({ preferences: getPreferences(req.user.id) })
})

export default router
