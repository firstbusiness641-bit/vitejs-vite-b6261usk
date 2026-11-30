import express from 'express'
import { all, get, run, tx, newId, nowIso, today } from '../db.js'
import { requireAuth, getPreferences, publicUser } from '../auth.js'
import { ApiError, badRequest, notFound } from '../money.js'
import {
  ADS_ENABLED,
  DAILY_REWARD_COINS,
  coinWallet,
  creditCoins,
  listCoinTransactions,
  listNotifications,
  listProviders,
  tutorialProgress,
} from '../state.js'
import { TUTORIAL_COUNT } from '../../shared/tutorials.js'
import { PROVIDER_CATALOG } from '../providers.js'

const router = express.Router()
router.use(requireAuth)
const userOf = (req) => req.user.id

/* ----------------------------------------------------------- notifications */

router.get('/notifications', (req, res) => {
  const notifications = listNotifications(userOf(req))
  res.json({ notifications, unread: notifications.filter((n) => !n.readAt).length })
})

router.patch('/notifications/:id', (req, res) => {
  const userId = userOf(req)
  const row = get('SELECT * FROM notifications WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!row) throw notFound('Notification not found.')
  run('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?', [req.body?.read === false ? null : nowIso(), row.id, userId])
  res.json({ ok: true })
})

router.post('/notifications/read-all', (req, res) => {
  run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [nowIso(), userOf(req)])
  res.json({ ok: true })
})

/* ------------------------------------------------------------------ coins */

router.get('/coins', (req, res) => {
  const userId = userOf(req)
  res.json({ wallet: coinWallet(userId), transactions: listCoinTransactions(userId) })
})

/**
 * Daily promotional reward. One per calendar day, enforced by a unique index on
 * coin_transactions.reference ("daily:<date>"), so a replay or double submit
 * cannot credit twice.
 */
router.post('/coins/daily-reward', (req, res) => {
  const userId = userOf(req)
  const day = today()
  const reference = `daily:${day}`
  const already = get('SELECT id FROM coin_transactions WHERE user_id = ? AND reference = ?', [userId, reference])
  if (already) {
    throw new ApiError(409, 'Today’s promotional reward has already been claimed. Come back tomorrow.', { code: 'already_claimed' })
  }
  const wallet = creditCoins(userId, DAILY_REWARD_COINS, 'Daily promotional reward', reference)
  res.json({ wallet, credited: DAILY_REWARD_COINS, transactions: listCoinTransactions(userId) })
})

/* -------------------------------------------------------------------- ads */

router.get('/ads/status', (req, res) => {
  const userId = userOf(req)
  const claimsToday = get(
    'SELECT COUNT(*) AS n FROM reward_claims WHERE user_id = ? AND claimed_on = ?',
    [userId, today()],
  ).n
  res.json({
    configured: ADS_ENABLED,
    provider: process.env.ADS_PROVIDER || null,
    dailyLimit: Number(process.env.ADS_DAILY_LIMIT || 5),
    claimsToday,
    rewardCoins: Number(process.env.ADS_REWARD_COINS || 10),
    claims: all(
      'SELECT id, provider, reward, claimed_on, status FROM reward_claims WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
      [userId],
    ),
    message: ADS_ENABLED
      ? 'A rewarded-ad provider is configured. Rewards are credited only after server-side verification.'
      : 'No rewarded-ad provider is connected yet. This section is ready for a provider SDK (for example Google AdMob/AdSense rewarded ads) once an approved account, ad unit and server-side verification endpoint exist. No ads are shown and no coins are credited until then.',
  })
})

/**
 * Rewarded-ad claim. The client must forward the provider's verification token;
 * the server validates it against the provider verification endpoint. Without a
 * configured provider this endpoint refuses to credit anything.
 */
router.post('/ads/claim', async (req, res) => {
  const userId = userOf(req)
  if (!ADS_ENABLED) {
    throw new ApiError(503, 'Rewarded ads are not connected yet, so no reward can be verified or credited.', { code: 'ads_not_configured' })
  }
  const verifyUrl = process.env.ADS_VERIFY_URL
  const token = typeof req.body?.verificationToken === 'string' ? req.body.verificationToken : ''
  if (!verifyUrl) {
    throw new ApiError(501, 'Ad provider verification endpoint is not configured (ADS_VERIFY_URL).', { code: 'ads_verify_missing' })
  }
  if (!token) throw badRequest('A provider verification token is required.')

  const dailyLimit = Number(process.env.ADS_DAILY_LIMIT || 5)
  const claimsToday = get('SELECT COUNT(*) AS n FROM reward_claims WHERE user_id = ? AND claimed_on = ?', [userId, today()]).n
  if (claimsToday >= dailyLimit) throw new ApiError(429, 'Daily ad reward limit reached.', { code: 'daily_limit' })

  let verification
  try {
    const response = await fetch(verifyUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.ADS_VERIFY_KEY ? { authorization: `Bearer ${process.env.ADS_VERIFY_KEY}` } : {}),
      },
      body: JSON.stringify({ token, userId }),
    })
    verification = await response.json()
  } catch (err) {
    throw new ApiError(502, `Ad verification failed: ${err.message}`, { code: 'ads_verify_error' })
  }
  if (!verification?.valid) throw new ApiError(400, 'The ad provider did not confirm this reward.', { code: 'ads_invalid' })

  const reward = Number(process.env.ADS_REWARD_COINS || 10)
  const wallet = tx(() => {
    run(
      `INSERT INTO reward_claims (id, user_id, provider, ad_reference, reward, claimed_on, status, nonce, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'verified', ?, ?)`,
      [newId('rwd_'), userId, process.env.ADS_PROVIDER, String(verification.transactionId || token).slice(0, 120), reward, today(), newId('nonce_'), nowIso()],
    )
    return creditCoins(userId, reward, 'Rewarded ad', `ad:${verification.transactionId || token}`)
  })
  res.json({ wallet, credited: reward })
})

/* -------------------------------------------------------------- tutorials */

router.get('/tutorials', (req, res) => {
  res.json({ total: TUTORIAL_COUNT, progress: tutorialProgress(userOf(req)) })
})

router.put('/tutorials/:id', (req, res) => {
  const userId = userOf(req)
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id < 1 || id > TUTORIAL_COUNT) throw notFound('Tutorial not found.')
  const status = req.body?.status === 'completed' ? 'completed' : 'in_progress'
  const step = Number.isInteger(req.body?.step) ? Math.max(0, Math.min(60, req.body.step)) : 0
  run(
    `INSERT INTO tutorial_progress (user_id, tutorial_id, status, current_step, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, tutorial_id)
     DO UPDATE SET status = excluded.status, current_step = excluded.current_step, updated_at = excluded.updated_at`,
    [userId, id, status, step, nowIso()],
  )
  res.json({ progress: tutorialProgress(userId) })
})

router.post('/tutorials/reset', (req, res) => {
  const userId = userOf(req)
  if (req.body?.tutorialId) {
    run('DELETE FROM tutorial_progress WHERE user_id = ? AND tutorial_id = ?', [userId, Number(req.body.tutorialId)])
  } else {
    run('DELETE FROM tutorial_progress WHERE user_id = ?', [userId])
    run('UPDATE user_preferences SET tutorial_intro_seen = 0, updated_at = ? WHERE user_id = ?', [nowIso(), userId])
  }
  res.json({ progress: tutorialProgress(userId), preferences: getPreferences(userId) })
})

/* ----------------------------------------------------------- integrations */

router.get('/integrations', (req, res) => {
  const userId = userOf(req)
  const connected = listProviders(userId)
  res.json({
    providers: PROVIDER_CATALOG.map((provider) => {
      const link = connected.find((c) => c.provider === provider.id)
      return {
        ...provider,
        status: link?.status || 'not_connected',
        connectedAt: link?.connectedAt || null,
        lastSyncAt: link?.lastSyncAt || null,
        available: Boolean(provider.envKey && process.env[provider.envKey]),
      }
    }),
  })
})

/**
 * No provider is integrated yet. Rather than pretending, this endpoint returns an
 * explicit 501 explaining exactly what is required, and the UI shows the
 * provider as "Future integration" with manual entry as the supported path.
 */
router.post('/integrations/:provider/connect', (req, res) => {
  const provider = PROVIDER_CATALOG.find((p) => p.id === req.params.provider)
  if (!provider) throw notFound('Unknown provider.')
  throw new ApiError(
    501,
    `${provider.name} connections are not available yet. They require an approved API partnership and OAuth credentials. Record ${provider.name} income manually in the meantime.`,
    { code: 'integration_not_available', provider: provider.id, requiredEnv: [provider.envKey] },
  )
})

router.delete('/integrations/:provider', (req, res) => {
  const userId = userOf(req)
  run('DELETE FROM connected_providers WHERE user_id = ? AND provider = ?', [userId, req.params.provider])
  run('INSERT INTO synchronization_logs (id, user_id, provider, status, message, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    newId('sync_'),
    userId,
    req.params.provider,
    'revoked',
    'Access revoked by user.',
    nowIso(),
  ])
  res.json({ ok: true })
})

/* ----------------------------------------------------------------- export */

router.get('/export', (req, res) => {
  const userId = userOf(req)
  const user = get('SELECT * FROM profiles WHERE id = ?', [userId])
  const payload = {
    app: 'FixIt Money Manager',
    exportedAt: nowIso(),
    profile: publicUser(user),
    preferences: getPreferences(userId),
    accounts: all('SELECT * FROM accounts WHERE user_id = ?', [userId]),
    categories: all('SELECT * FROM categories WHERE user_id IS NULL OR user_id = ?', [userId]),
    transactions: all('SELECT * FROM transactions WHERE user_id = ? ORDER BY occurred_on', [userId]),
    incomeSources: all('SELECT * FROM income_sources WHERE user_id = ?', [userId]),
    incomeRecords: all('SELECT * FROM income_records WHERE user_id = ?', [userId]),
    budgets: all('SELECT * FROM budgets WHERE user_id = ?', [userId]),
    savingsGoals: all('SELECT * FROM savings_goals WHERE user_id = ?', [userId]),
    savingsContributions: all('SELECT * FROM savings_contributions WHERE user_id = ?', [userId]),
    notifications: all('SELECT * FROM notifications WHERE user_id = ?', [userId]),
    coinTransactions: all('SELECT * FROM coin_transactions WHERE user_id = ?', [userId]),
    tutorialProgress: all('SELECT * FROM tutorial_progress WHERE user_id = ?', [userId]),
    note: 'Amounts are stored as integer minor units (cents) in the *_minor / amount_minor fields.',
  }
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Content-Disposition', `attachment; filename="fixit-export-${today()}.json"`)
  res.send(JSON.stringify(payload, null, 2))
})

export default router
