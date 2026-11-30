import { all, get, run, tx, nowIso, today, newId } from './db.js'
import { getPreferences } from './auth.js'
import { getRateTable, fxStatus } from './fx.js'
import { convertMinor } from './money.js'

export const AI_COIN_COST = Number(process.env.AI_COIN_COST || 2)
export const DAILY_REWARD_COINS = Number(process.env.DAILY_REWARD_COINS || 25)
export const SIGNUP_COINS = Number(process.env.SIGNUP_COINS || 40)
export const ADS_ENABLED = Boolean(process.env.ADS_PROVIDER && process.env.ADS_REWARD_ID)

export const ACCOUNT_TYPES = ['cash', 'savings', 'bank', 'ewallet', 'credit', 'other']

/** Account balance = starting balance + signed movements. Single source of truth. */
const BALANCE_SQL = `
  SELECT a.*,
    a.starting_balance_minor + COALESCE((
      SELECT SUM(CASE t.type
                   WHEN 'income' THEN t.amount_minor
                   WHEN 'expense' THEN -t.amount_minor
                   WHEN 'transfer' THEN CASE t.transfer_direction WHEN 'in' THEN t.amount_minor ELSE -t.amount_minor END
                   ELSE 0 END)
        FROM transactions t WHERE t.account_id = a.id
    ), 0) AS current_balance_minor
  FROM accounts a
  WHERE a.user_id = ?
  ORDER BY a.created_at ASC`

export function listAccounts(userId) {
  return all(BALANCE_SQL, [userId]).map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    startingBalanceMinor: row.starting_balance_minor,
    currentBalanceMinor: row.current_balance_minor,
    institution: row.institution,
    notes: row.notes,
    archived: row.archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export function accountById(userId, accountId) {
  return get('SELECT * FROM accounts WHERE id = ? AND user_id = ?', [accountId, userId])
}

export function listCategories(userId) {
  return all(
    `SELECT * FROM categories WHERE user_id IS NULL OR user_id = ?
     ORDER BY kind ASC, name ASC`,
    [userId],
  ).map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    color: row.color,
    icon: row.icon,
    isSystem: row.is_system === 1,
    userId: row.user_id,
  }))
}

export function listTransactions(userId, limit = 1500) {
  return all(
    `SELECT t.*, c.name AS category_name, c.color AS category_color, c.kind AS category_kind,
            a.name AS account_name, a.currency AS account_currency,
            p.name AS peer_account_name, s.name AS income_source_name
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN accounts p ON p.id = t.transfer_peer_account_id
       LEFT JOIN income_sources s ON s.id = t.income_source_id
      WHERE t.user_id = ?
      ORDER BY t.occurred_on DESC, t.created_at DESC
      LIMIT ?`,
    [userId, limit],
  ).map(mapTransaction)
}

function mapTransaction(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name,
    accountCurrency: row.account_currency,
    type: row.type,
    amountMinor: row.amount_minor,
    currency: row.currency,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    description: row.description,
    notes: row.notes,
    occurredOn: row.occurred_on,
    transferId: row.transfer_id,
    transferDirection: row.transfer_direction,
    transferPeerAccountId: row.transfer_peer_account_id,
    peerAccountName: row.peer_account_name,
    incomeRecordId: row.income_record_id,
    incomeSourceName: row.income_source_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function transactionById(userId, id) {
  const row = get(
    `SELECT t.*, c.name AS category_name, c.color AS category_color,
            a.name AS account_name, a.currency AS account_currency,
            p.name AS peer_account_name, s.name AS income_source_name
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN accounts p ON p.id = t.transfer_peer_account_id
       LEFT JOIN income_sources s ON s.id = t.income_source_id
      WHERE t.id = ? AND t.user_id = ?`,
    [id, userId],
  )
  return row ? mapTransaction(row) : null
}

export function listIncomeSources(userId) {
  return all(
    `SELECT s.*, (SELECT COUNT(*) FROM income_records r WHERE r.source_id = s.id) AS record_count
       FROM income_sources s WHERE s.user_id = ? ORDER BY s.name ASC`,
    [userId],
  ).map((row) => ({
    id: row.id,
    name: row.name,
    platform: row.platform,
    defaultCurrency: row.default_currency,
    notes: row.notes,
    recordCount: row.record_count,
    createdAt: row.created_at,
  }))
}

export function listIncomeRecords(userId) {
  return all(
    `SELECT r.*, s.name AS source_name, a.name AS account_name
       FROM income_records r
       LEFT JOIN income_sources s ON s.id = r.source_id
       LEFT JOIN accounts a ON a.id = r.account_id
      WHERE r.user_id = ?
      ORDER BY COALESCE(r.received_on, r.expected_on, r.created_at) DESC`,
    [userId],
  ).map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name,
    amountMinor: row.amount_minor,
    currency: row.currency,
    kind: row.kind,
    status: row.status,
    expectedOn: row.expected_on,
    receivedOn: row.received_on,
    description: row.description,
    reference: row.reference,
    notes: row.notes,
    accountId: row.account_id,
    accountName: row.account_name,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export function listSavingsGoals(userId) {
  const goals = all('SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC', [userId])
  return goals.map((goal) => {
    const contributions = all(
      'SELECT * FROM savings_contributions WHERE goal_id = ? AND user_id = ? ORDER BY contributed_on DESC, created_at DESC',
      [goal.id, userId],
    ).map((c) => ({
      id: c.id,
      amountMinor: c.amount_minor,
      currency: c.currency,
      contributedOn: c.contributed_on,
      note: c.note,
      createdAt: c.created_at,
    }))
    const savedMinor = contributions
      .filter((c) => c.currency === goal.currency)
      .reduce((sum, c) => sum + c.amountMinor, 0)
    return {
      id: goal.id,
      name: goal.name,
      targetMinor: goal.target_minor,
      currency: goal.currency,
      targetDate: goal.target_date,
      accountId: goal.account_id,
      notes: goal.notes,
      createdAt: goal.created_at,
      savedMinor,
      contributions,
    }
  })
}

function periodRange(period, reference = today()) {
  const ref = new Date(`${reference}T00:00:00Z`)
  if (period === 'yearly') {
    const year = ref.getUTCFullYear()
    return { start: `${year}-01-01`, end: `${year}-12-31`, key: `year:${year}` }
  }
  const year = ref.getUTCFullYear()
  const month = ref.getUTCMonth()
  const start = new Date(Date.UTC(year, month, 1))
  const end = new Date(Date.UTC(year, month + 1, 0))
  const key = `month:${start.toISOString().slice(0, 7)}`
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), key }
}

export function listBudgets(userId, rates) {
  const rows = all('SELECT * FROM budgets WHERE user_id = ? ORDER BY created_at DESC', [userId])
  return rows.map((row) => {
    const range = periodRange(row.period)
    const expenses = all(
      `SELECT amount_minor, currency FROM transactions
        WHERE user_id = ? AND type = 'expense' AND category_id = ?
          AND occurred_on BETWEEN ? AND ?`,
      [userId, row.category_id, range.start, range.end],
    )
    let spentMinor = 0
    let unconverted = 0
    for (const expense of expenses) {
      const converted = convertMinor(expense.amount_minor, expense.currency, row.currency, rates)
      if (converted === null) unconverted += 1
      else spentMinor += converted
    }
    const percent = row.amount_minor > 0 ? Math.round((spentMinor / row.amount_minor) * 1000) / 10 : 0
    return {
      id: row.id,
      categoryId: row.category_id,
      name: row.name,
      amountMinor: row.amount_minor,
      currency: row.currency,
      period: row.period,
      startOn: row.start_on,
      alertThreshold: row.alert_threshold,
      spentMinor,
      remainingMinor: row.amount_minor - spentMinor,
      percent,
      unconvertedCount: unconverted,
      periodStart: range.start,
      periodEnd: range.end,
      periodKey: range.key,
    }
  })
}

export function listNotifications(userId) {
  return all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [
    userId,
  ]).map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    href: row.href,
    read: row.read_at !== null,
    createdAt: row.created_at,
  }))
}

export function notify(userId, { type, title, body, href = null, dedupeKey = null }) {
  const prefs = getPreferences(userId)
  if (type === 'budget' && prefs.notify_budget !== 1) return
  if (type === 'savings' && prefs.notify_savings !== 1) return
  if (type === 'activity' && prefs.notify_activity !== 1) return
  if (dedupeKey) {
    const existing = get('SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?', [
      userId,
      dedupeKey,
    ])
    if (existing) return
  }
  run(
    `INSERT INTO notifications (id, user_id, type, title, body, href, dedupe_key, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    [newId('nt_'), userId, type, title, body, href, dedupeKey, nowIso()],
  )
}

/** Generates real alerts from stored budgets/goals (deduplicated per period). */
export function syncAlerts(userId, budgets, goals) {
  for (const budget of budgets) {
    if (budget.percent >= 100) {
      notify(userId, {
        type: 'budget',
        title: `${budget.name} is over budget`,
        body: `You have spent ${budget.percent}% of this ${budget.period} budget.`,
        href: '/budgets',
        dedupeKey: `budget:over:${budget.id}:${budget.periodKey}`,
      })
    } else if (budget.percent >= budget.alertThreshold) {
      notify(userId, {
        type: 'budget',
        title: `${budget.name} is nearing its limit`,
        body: `You have used ${budget.percent}% of this ${budget.period} budget.`,
        href: '/budgets',
        dedupeKey: `budget:near:${budget.id}:${budget.periodKey}`,
      })
    }
  }
  for (const goal of goals) {
    if (goal.targetMinor > 0 && goal.savedMinor >= goal.targetMinor) {
      notify(userId, {
        type: 'savings',
        title: `Savings goal reached: ${goal.name}`,
        body: 'You have contributed the full target amount.',
        href: '/savings',
        dedupeKey: `goal:done:${goal.id}`,
      })
    }
  }
}

export function coinWallet(userId) {
  const wallet = get('SELECT * FROM coin_wallets WHERE user_id = ?', [userId])
  return {
    balance: wallet?.balance ?? 0,
    updatedAt: wallet?.updated_at ?? null,
    aiMessageCost: AI_COIN_COST,
    dailyReward: DAILY_REWARD_COINS,
    adsEnabled: ADS_ENABLED,
  }
}

export function listCoinTransactions(userId) {
  return all(
    'SELECT * FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
    [userId],
  ).map((row) => ({
    id: row.id,
    delta: row.delta,
    balanceAfter: row.balance_after,
    reason: row.reason,
    reference: row.reference,
    createdAt: row.created_at,
  }))
}

export function creditCoins(userId, amount, reason, reference = null) {
  return tx(() => {
    const wallet = get('SELECT balance FROM coin_wallets WHERE user_id = ?', [userId])
    if (!wallet) throw new Error('Coin wallet missing.')
    const balanceAfter = wallet.balance + amount
    if (balanceAfter < 0) throw new Error('Insufficient coins.')
    run('UPDATE coin_wallets SET balance = ?, updated_at = ? WHERE user_id = ?', [
      balanceAfter,
      nowIso(),
      userId,
    ])
    run(
      `INSERT INTO coin_transactions (id, user_id, delta, balance_after, reason, reference, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId('ct_'), userId, amount, balanceAfter, reason, reference, nowIso()],
    )
    return balanceAfter
  })
}

export function tutorialProgress(userId) {
  return all('SELECT * FROM tutorial_progress WHERE user_id = ?', [userId]).map((row) => ({
    tutorialId: row.tutorial_id,
    status: row.status,
    currentStep: row.current_step,
    updatedAt: row.updated_at,
  }))
}

export function listProviders(userId) {
  return all('SELECT * FROM connected_providers WHERE user_id = ?', [userId]).map((row) => ({
    provider: row.provider,
    status: row.status,
    scopes: row.scopes,
    connectedAt: row.connected_at,
    lastSyncAt: row.last_sync_at,
  }))
}

export function buildState(userId) {
  const rates = getRateTable(userId)
  const accounts = listAccounts(userId)
  const categories = listCategories(userId)
  const transactions = listTransactions(userId)
  const incomeSources = listIncomeSources(userId)
  const incomeRecords = listIncomeRecords(userId)
  const budgets = listBudgets(userId, rates.rates)
  const goals = listSavingsGoals(userId)
  syncAlerts(userId, budgets, goals)

  const prefs = getPreferences(userId)
  return {
    preferences: {
      defaultCurrency: prefs.default_currency,
      numberFormat: prefs.number_format,
      dateFormat: prefs.date_format,
      theme: prefs.theme,
      aiVoiceEnabled: prefs.ai_voice_enabled === 1,
      aiVoiceName: prefs.ai_voice_name,
      aiDataAccess: prefs.ai_data_access === 1,
      notifyBudget: prefs.notify_budget === 1,
      notifySavings: prefs.notify_savings === 1,
      notifyActivity: prefs.notify_activity === 1,
      tutorialIntroSeen: prefs.tutorial_intro_seen === 1,
      guideDismissed: prefs.guide_dismissed === 1,
    },
    accounts,
    categories,
    transactions,
    incomeSources,
    incomeRecords,
    budgets,
    goals,
    notifications: listNotifications(userId),
    wallet: coinWallet(userId),
    coinTransactions: listCoinTransactions(userId),
    tutorials: tutorialProgress(userId),
    providers: listProviders(userId),
    fx: { ...rates, status: fxStatus(userId) },
    ai: {
      configured: Boolean(process.env.AI_API_KEY),
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      coinCost: AI_COIN_COST,
    },
  }
}
