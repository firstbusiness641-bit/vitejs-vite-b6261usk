import express from 'express'
import { all, get, run, tx, newId, nowIso, today } from '../db.js'
import { requireAuth, getPreferences } from '../auth.js'
import {
  ApiError,
  badRequest,
  notFound,
  requireAmount,
  requireDate,
  requireEnum,
  requireString,
  optionalString,
  isCurrency,
  convertMinor,
} from '../money.js'
import {
  ACCOUNT_TYPES,
  accountById,
  buildState,
  listAccounts,
  listBudgets,
  listIncomeRecords,
  listIncomeSources,
  listSavingsGoals,
  listTransactions,
  notify,
  transactionById,
} from '../state.js'
import { refreshProviderRates, setManualRate, deleteManualRate, getRateTable } from '../fx.js'

const router = express.Router()
router.use(requireAuth)

const userOf = (req) => req.user.id

function assertAccount(userId, accountId) {
  const account = accountId ? accountById(userId, accountId) : null
  if (!account) throw notFound('Account not found.')
  return account
}

function assertCategory(userId, categoryId, kind) {
  if (!categoryId) return null
  const category = get(
    'SELECT * FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)',
    [categoryId, userId],
  )
  if (!category) throw notFound('Category not found.')
  if (kind && category.kind !== kind) throw badRequest(`Choose a ${kind} category.`)
  return category
}

/* ------------------------------------------------------------------ accounts */

router.get('/accounts', (req, res) => {
  res.json({ accounts: listAccounts(userOf(req)) })
})

router.post('/accounts', (req, res) => {
  const userId = userOf(req)
  const name = requireString(req.body?.name, 'Account name', { min: 1, max: 80 })
  const type = requireEnum(req.body?.type, ACCOUNT_TYPES, 'Account type')
  const currency = String(req.body?.currency || '').toUpperCase()
  if (!isCurrency(currency)) throw badRequest('Choose a supported currency.')
  const starting = req.body?.startingBalance
  const startingMinor = starting === undefined || starting === '' ? 0 : requireAmount(starting, currency) * (String(starting).trim().startsWith('-') ? -1 : 1)
  const id = newId('acc_')
  const ts = nowIso()
  run(
    `INSERT INTO accounts (id, user_id, name, type, currency, starting_balance_minor, institution, notes, archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      userId,
      name,
      type,
      currency,
      startingMinor,
      optionalString(req.body?.institution, 'Institution', 80),
      optionalString(req.body?.notes, 'Notes', 500),
      ts,
      ts,
    ],
  )
  notify(userId, {
    type: 'activity',
    title: `Account created: ${name}`,
    body: `New ${type} account in ${currency}.`,
    href: '/accounts',
    dedupeKey: `account:${id}`,
  })
  res.status(201).json({ account: listAccounts(userId).find((a) => a.id === id) })
})

router.patch('/accounts/:id', (req, res) => {
  const userId = userOf(req)
  const account = assertAccount(userId, req.params.id)
  const name = req.body?.name === undefined ? account.name : requireString(req.body.name, 'Account name', { max: 80 })
  const currency = req.body?.currency ? String(req.body.currency).toUpperCase() : account.currency
  if (!isCurrency(currency)) throw badRequest('Choose a supported currency.')
  if (currency !== account.currency) {
    const hasTx = get('SELECT COUNT(*) AS n FROM transactions WHERE account_id = ?', [account.id]).n
    if (hasTx > 0) throw badRequest('You cannot change currency on an account that already has transactions.')
  }
  run(
    `UPDATE accounts SET name = ?, currency = ?, institution = ?, notes = ?, archived = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [
      name,
      currency,
      optionalString(req.body?.institution ?? account.institution, 'Institution', 80),
      optionalString(req.body?.notes ?? account.notes, 'Notes', 500),
      req.body?.archived === undefined ? account.archived : req.body.archived ? 1 : 0,
      nowIso(),
      account.id,
      userId,
    ],
  )
  res.json({ account: listAccounts(userId).find((a) => a.id === account.id) })
})

router.delete('/accounts/:id', (req, res) => {
  const userId = userOf(req)
  const account = assertAccount(userId, req.params.id)
  tx(() => {
    const linked = all('SELECT id FROM income_records WHERE user_id = ? AND account_id = ?', [userId, account.id])
    for (const record of linked) {
      run('UPDATE income_records SET account_id = NULL, transaction_id = NULL, status = ?, updated_at = ? WHERE id = ?', [
        'pending',
        nowIso(),
        record.id,
      ])
    }
    run('DELETE FROM accounts WHERE id = ? AND user_id = ?', [account.id, userId])
  })
  res.json({ ok: true })
})

/* -------------------------------------------------------------- categories */

router.get('/categories', (req, res) => {
  res.json({ categories: buildState(userOf(req)).categories })
})

router.post('/categories', (req, res) => {
  const userId = userOf(req)
  const name = requireString(req.body?.name, 'Category name', { max: 60 })
  const kind = requireEnum(req.body?.kind, ['income', 'expense'], 'Category type')
  const id = newId('cat_')
  run(
    `INSERT INTO categories (id, user_id, name, kind, color, icon, is_system, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [id, userId, name, kind, optionalString(req.body?.color, 'Colour', 20) || '#A970FF', 'dot', nowIso()],
  )
  res.status(201).json({ category: { id, name, kind, isSystem: false } })
})

router.delete('/categories/:id', (req, res) => {
  const userId = userOf(req)
  const category = get('SELECT * FROM categories WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!category) throw notFound('Only categories you created can be deleted.')
  run('DELETE FROM categories WHERE id = ? AND user_id = ?', [category.id, userId])
  res.json({ ok: true })
})

/* ------------------------------------------------------------ transactions */

function validateTransactionBody(userId, body, existing = null) {
  const type = requireEnum(body.type ?? existing?.type, ['income', 'expense', 'transfer'], 'Type')
  const accountId = body.accountId ?? existing?.accountId
  const account = assertAccount(userId, accountId)
  const currency = String(body.currency || account.currency).toUpperCase()
  if (currency !== account.currency) throw badRequest('Transaction currency must match the account currency.')
  const amountMinor = requireAmount(body.amount, currency)
  const occurredOn = requireDate(body.date ?? body.occurredOn ?? today(), 'Date')
  const description = requireString(body.description, 'Description', { min: 1, max: 140 })
  const notes = optionalString(body.notes, 'Notes', 1000)
  let categoryId = body.categoryId === undefined ? existing?.categoryId ?? null : body.categoryId || null
  if (type !== 'transfer') {
    if (!categoryId) throw badRequest('Choose a category.')
    assertCategory(userId, categoryId, type)
  } else {
    categoryId = null
  }
  return { type, account, currency, amountMinor, occurredOn, description, notes, categoryId }
}

router.post('/transactions', (req, res) => {
  const userId = userOf(req)
  const input = validateTransactionBody(userId, req.body || {})
  const ts = nowIso()

  if (input.type === 'transfer') {
    const toAccount = assertAccount(userId, req.body?.toAccountId)
    if (toAccount.id === input.account.id) throw badRequest('Choose two different accounts for a transfer.')
    let receivedMinor
    if (toAccount.currency === input.currency) {
      receivedMinor = input.amountMinor
    } else {
      receivedMinor = requireAmount(req.body?.toAmount, toAccount.currency)
    }
    const transferId = newId('trf_')
    tx(() => {
      run(
        `INSERT INTO transactions (id, user_id, account_id, type, amount_minor, currency, category_id, description, notes,
           occurred_on, transfer_id, transfer_direction, transfer_peer_account_id, created_at, updated_at)
         VALUES (?, ?, ?, 'transfer', ?, ?, NULL, ?, ?, ?, ?, 'out', ?, ?, ?)`,
        [newId('tx_'), userId, input.account.id, input.amountMinor, input.currency, input.description, input.notes, input.occurredOn, transferId, toAccount.id, ts, ts],
      )
      run(
        `INSERT INTO transactions (id, user_id, account_id, type, amount_minor, currency, category_id, description, notes,
           occurred_on, transfer_id, transfer_direction, transfer_peer_account_id, created_at, updated_at)
         VALUES (?, ?, ?, 'transfer', ?, ?, NULL, ?, ?, ?, ?, 'in', ?, ?, ?)`,
        [newId('tx_'), userId, toAccount.id, receivedMinor, toAccount.currency, input.description, input.notes, input.occurredOn, transferId, input.account.id, ts, ts],
      )
    })
    notify(userId, {
      type: 'activity',
      title: 'Transfer recorded',
      body: `${input.account.name} → ${toAccount.name}`,
      href: '/transactions',
      dedupeKey: `transfer:${transferId}`,
    })
    return res.status(201).json({ transferId, transactions: listTransactions(userId) })
  }

  const id = newId('tx_')
  run(
    `INSERT INTO transactions (id, user_id, account_id, type, amount_minor, currency, category_id, description, notes,
       occurred_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, input.account.id, input.type, input.amountMinor, input.currency, input.categoryId, input.description, input.notes, input.occurredOn, ts, ts],
  )
  res.status(201).json({ transaction: transactionById(userId, id) })
})

router.patch('/transactions/:id', (req, res) => {
  const userId = userOf(req)
  const existing = transactionById(userId, req.params.id)
  if (!existing) throw notFound('Transaction not found.')

  if (existing.type === 'transfer') {
    const description = req.body?.description === undefined ? existing.description : requireString(req.body.description, 'Description', { max: 140 })
    const notes = req.body?.notes === undefined ? existing.notes : optionalString(req.body.notes, 'Notes', 1000)
    const occurredOn = req.body?.date ? requireDate(req.body.date, 'Date') : existing.occurredOn
    tx(() => {
      run(
        'UPDATE transactions SET description = ?, notes = ?, occurred_on = ?, updated_at = ? WHERE transfer_id = ? AND user_id = ?',
        [description, notes, occurredOn, nowIso(), existing.transferId, userId],
      )
    })
    return res.json({ transactions: listTransactions(userId) })
  }

  const input = validateTransactionBody(
    userId,
    {
      ...req.body,
      accountId: req.body?.accountId ?? existing.accountId,
      amount: req.body?.amount ?? existing.amountMinor / 100,
      description: req.body?.description ?? existing.description,
      date: req.body?.date ?? existing.occurredOn,
      categoryId: req.body?.categoryId === undefined ? existing.categoryId : req.body.categoryId,
      type: existing.type,
    },
    existing,
  )
  run(
    `UPDATE transactions SET account_id = ?, amount_minor = ?, currency = ?, category_id = ?, description = ?, notes = ?,
       occurred_on = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [input.account.id, input.amountMinor, input.currency, input.categoryId, input.description, input.notes, input.occurredOn, nowIso(), existing.id, userId],
  )
  res.json({ transaction: transactionById(userId, existing.id) })
})

router.delete('/transactions/:id', (req, res) => {
  const userId = userOf(req)
  const existing = transactionById(userId, req.params.id)
  if (!existing) throw notFound('Transaction not found.')
  tx(() => {
    if (existing.type === 'transfer' && existing.transferId) {
      run('DELETE FROM transactions WHERE transfer_id = ? AND user_id = ?', [existing.transferId, userId])
    } else {
      if (existing.incomeRecordId) {
        run(
          'UPDATE income_records SET transaction_id = NULL, status = ?, updated_at = ? WHERE id = ? AND user_id = ?',
          ['pending', nowIso(), existing.incomeRecordId, userId],
        )
      }
      run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [existing.id, userId])
    }
  })
  res.json({ ok: true })
})

/* ---------------------------------------------------------- income sources */

router.get('/income-sources', (req, res) => {
  res.json({ incomeSources: listIncomeSources(userOf(req)) })
})

router.post('/income-sources', (req, res) => {
  const userId = userOf(req)
  const name = requireString(req.body?.name, 'Source name', { max: 80 })
  const currency = req.body?.defaultCurrency ? String(req.body.defaultCurrency).toUpperCase() : null
  if (currency && !isCurrency(currency)) throw badRequest('Choose a supported currency.')
  const id = newId('src_')
  const ts = nowIso()
  run(
    `INSERT INTO income_sources (id, user_id, name, platform, default_currency, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, name, optionalString(req.body?.platform, 'Platform', 60), currency, optionalString(req.body?.notes, 'Notes', 500), ts, ts],
  )
  res.status(201).json({ incomeSource: listIncomeSources(userId).find((s) => s.id === id) })
})

router.patch('/income-sources/:id', (req, res) => {
  const userId = userOf(req)
  const source = get('SELECT * FROM income_sources WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!source) throw notFound('Income source not found.')
  const currency = req.body?.defaultCurrency ? String(req.body.defaultCurrency).toUpperCase() : source.default_currency
  if (currency && !isCurrency(currency)) throw badRequest('Choose a supported currency.')
  run(
    `UPDATE income_sources SET name = ?, platform = ?, default_currency = ?, notes = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [
      req.body?.name === undefined ? source.name : requireString(req.body.name, 'Source name', { max: 80 }),
      optionalString(req.body?.platform ?? source.platform, 'Platform', 60),
      currency,
      optionalString(req.body?.notes ?? source.notes, 'Notes', 500),
      nowIso(),
      source.id,
      userId,
    ],
  )
  res.json({ incomeSource: listIncomeSources(userId).find((s) => s.id === source.id) })
})

router.delete('/income-sources/:id', (req, res) => {
  const userId = userOf(req)
  const source = get('SELECT * FROM income_sources WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!source) throw notFound('Income source not found.')
  run('DELETE FROM income_sources WHERE id = ? AND user_id = ?', [source.id, userId])
  res.json({ ok: true })
})

/* ---------------------------------------------------------- income records */

function createLinkedIncomeTransaction(userId, record, account) {
  const category = get(
    "SELECT id FROM categories WHERE (user_id IS NULL OR user_id = ?) AND kind = 'income' AND name = 'Other Income'",
    [userId],
  )
  const id = newId('tx_')
  const ts = nowIso()
  run(
    `INSERT INTO transactions (id, user_id, account_id, type, amount_minor, currency, category_id, description, notes,
       occurred_on, income_record_id, income_source_id, created_at, updated_at)
     VALUES (?, ?, ?, 'income', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      account.id,
      record.amount_minor,
      record.currency,
      category?.id ?? null,
      record.description,
      record.notes,
      record.received_on || today(),
      record.id,
      record.source_id,
      ts,
      ts,
    ],
  )
  return id
}

router.post('/income-records', (req, res) => {
  const userId = userOf(req)
  const source = req.body?.sourceId
    ? get('SELECT * FROM income_sources WHERE id = ? AND user_id = ?', [req.body.sourceId, userId])
    : null
  if (req.body?.sourceId && !source) throw notFound('Income source not found.')
  const currency = String(req.body?.currency || 'PHP').toUpperCase()
  const amountMinor = requireAmount(req.body?.amount, currency)
  const kind = requireEnum(req.body?.kind ?? 'estimated', ['estimated', 'actual'], 'Income type')
  const status = requireEnum(req.body?.status ?? 'pending', ['pending', 'completed'], 'Payment status')
  const description = requireString(req.body?.description, 'Description', { max: 140 })
  const receivedOn = status === 'completed' ? requireDate(req.body?.receivedOn || today(), 'Received date') : null
  const expectedOn = req.body?.expectedOn ? requireDate(req.body.expectedOn, 'Expected date') : null
  let account = null
  if (status === 'completed') account = assertAccount(userId, req.body?.accountId)
  const id = newId('inc_')
  const ts = nowIso()

  tx(() => {
    run(
      `INSERT INTO income_records (id, user_id, source_id, amount_minor, currency, kind, status, expected_on, received_on,
         description, reference, notes, account_id, transaction_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [
        id,
        userId,
        source?.id ?? null,
        amountMinor,
        currency,
        kind,
        status,
        expectedOn,
        receivedOn,
        description,
        optionalString(req.body?.reference, 'Reference', 80),
        optionalString(req.body?.notes, 'Notes', 500),
        account?.id ?? null,
        ts,
        ts,
      ],
    )
    if (status === 'completed' && account) {
      const record = get('SELECT * FROM income_records WHERE id = ?', [id])
      const txId = createLinkedIncomeTransaction(userId, record, account)
      run('UPDATE income_records SET transaction_id = ? WHERE id = ?', [txId, id])
    }
  })
  res.status(201).json({ incomeRecord: listIncomeRecords(userId).find((r) => r.id === id) })
})

router.patch('/income-records/:id', (req, res) => {
  const userId = userOf(req)
  const existing = get('SELECT * FROM income_records WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!existing) throw notFound('Income record not found.')

  const currency = String(req.body?.currency || existing.currency).toUpperCase()
  const amountMinor = req.body?.amount === undefined ? existing.amount_minor : requireAmount(req.body.amount, currency)
  const status = requireEnum(req.body?.status ?? existing.status, ['pending', 'completed'], 'Payment status')
  const kind = requireEnum(req.body?.kind ?? existing.kind, ['estimated', 'actual'], 'Income type')
  const description = req.body?.description === undefined ? existing.description : requireString(req.body.description, 'Description', { max: 140 })
  let account = null
  if (status === 'completed') {
    account = assertAccount(userId, req.body?.accountId ?? existing.account_id)
  }
  const receivedOn =
    status === 'completed'
      ? requireDate(req.body?.receivedOn ?? existing.received_on ?? today(), 'Received date')
      : null
  const expectedOn = req.body?.expectedOn === undefined ? existing.expected_on : req.body.expectedOn ? requireDate(req.body.expectedOn, 'Expected date') : null

  tx(() => {
    if (status === 'pending' && existing.transaction_id) {
      run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [existing.transaction_id, userId])
      run('UPDATE income_records SET transaction_id = NULL WHERE id = ?', [existing.id])
    }
    run(
      `UPDATE income_records SET amount_minor = ?, currency = ?, kind = ?, status = ?, expected_on = ?, received_on = ?,
         description = ?, reference = ?, notes = ?, account_id = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
      [
        amountMinor,
        currency,
        kind,
        status,
        expectedOn,
        receivedOn,
        description,
        optionalString(req.body?.reference ?? existing.reference, 'Reference', 80),
        optionalString(req.body?.notes ?? existing.notes, 'Notes', 500),
        account?.id ?? null,
        nowIso(),
        existing.id,
        userId,
      ],
    )
    if (status === 'completed' && account) {
      if (existing.transaction_id) {
        run(
          `UPDATE transactions SET account_id = ?, amount_minor = ?, currency = ?, description = ?, occurred_on = ?, updated_at = ?
            WHERE id = ? AND user_id = ?`,
          [account.id, amountMinor, currency, description, receivedOn, nowIso(), existing.transaction_id, userId],
        )
      } else {
        const record = get('SELECT * FROM income_records WHERE id = ?', [existing.id])
        const txId = createLinkedIncomeTransaction(userId, record, account)
        run('UPDATE income_records SET transaction_id = ? WHERE id = ?', [txId, existing.id])
      }
    }
  })
  res.json({ incomeRecord: listIncomeRecords(userId).find((r) => r.id === existing.id) })
})

router.delete('/income-records/:id', (req, res) => {
  const userId = userOf(req)
  const existing = get('SELECT * FROM income_records WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!existing) throw notFound('Income record not found.')
  tx(() => {
    if (existing.transaction_id) {
      run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [existing.transaction_id, userId])
    }
    run('DELETE FROM income_records WHERE id = ? AND user_id = ?', [existing.id, userId])
  })
  res.json({ ok: true })
})

/* ---------------------------------------------------------------- budgets */

router.post('/budgets', (req, res) => {
  const userId = userOf(req)
  const currency = String(req.body?.currency || getPreferences(userId).default_currency).toUpperCase()
  const amountMinor = requireAmount(req.body?.amount, currency)
  const category = assertCategory(userId, req.body?.categoryId, 'expense')
  const period = requireEnum(req.body?.period ?? 'monthly', ['monthly', 'yearly'], 'Budget period')
  const name = req.body?.name ? requireString(req.body.name, 'Budget name', { max: 80 }) : category.name
  const threshold = Number(req.body?.alertThreshold ?? 80)
  if (!Number.isFinite(threshold) || threshold < 10 || threshold > 100) throw badRequest('Alert threshold must be between 10 and 100.')
  const id = newId('bud_')
  const ts = nowIso()
  run(
    `INSERT INTO budgets (id, user_id, category_id, name, amount_minor, currency, period, start_on, alert_threshold, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, category.id, name, amountMinor, currency, period, requireDate(req.body?.startOn || today(), 'Start date'), Math.round(threshold), ts, ts],
  )
  res.status(201).json({ budget: listBudgets(userId, getRateTable(userId).rates).find((b) => b.id === id) })
})

router.patch('/budgets/:id', (req, res) => {
  const userId = userOf(req)
  const existing = get('SELECT * FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!existing) throw notFound('Budget not found.')
  const currency = String(req.body?.currency || existing.currency).toUpperCase()
  const amountMinor = req.body?.amount === undefined ? existing.amount_minor : requireAmount(req.body.amount, currency)
  const category = req.body?.categoryId ? assertCategory(userId, req.body.categoryId, 'expense') : null
  const threshold = req.body?.alertThreshold === undefined ? existing.alert_threshold : Number(req.body.alertThreshold)
  if (!Number.isFinite(threshold) || threshold < 10 || threshold > 100) throw badRequest('Alert threshold must be between 10 and 100.')
  run(
    `UPDATE budgets SET category_id = ?, name = ?, amount_minor = ?, currency = ?, period = ?, start_on = ?, alert_threshold = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
    [
      category?.id ?? existing.category_id,
      req.body?.name === undefined ? existing.name : requireString(req.body.name, 'Budget name', { max: 80 }),
      amountMinor,
      currency,
      req.body?.period ? requireEnum(req.body.period, ['monthly', 'yearly'], 'Budget period') : existing.period,
      req.body?.startOn ? requireDate(req.body.startOn, 'Start date') : existing.start_on,
      Math.round(threshold),
      nowIso(),
      existing.id,
      userId,
    ],
  )
  res.json({ budget: listBudgets(userId, getRateTable(userId).rates).find((b) => b.id === existing.id) })
})

router.delete('/budgets/:id', (req, res) => {
  const userId = userOf(req)
  const result = run('DELETE FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!result.changes) throw notFound('Budget not found.')
  res.json({ ok: true })
})

/* ----------------------------------------------------------- savings goals */

router.post('/goals', (req, res) => {
  const userId = userOf(req)
  const name = requireString(req.body?.name, 'Goal name', { max: 80 })
  const currency = String(req.body?.currency || getPreferences(userId).default_currency).toUpperCase()
  const targetMinor = requireAmount(req.body?.target, currency)
  const accountId = req.body?.accountId ? assertAccount(userId, req.body.accountId).id : null
  const id = newId('goal_')
  const ts = nowIso()
  run(
    `INSERT INTO savings_goals (id, user_id, name, target_minor, currency, target_date, account_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, name, targetMinor, currency, req.body?.targetDate ? requireDate(req.body.targetDate, 'Target date') : null, accountId, optionalString(req.body?.notes, 'Notes', 500), ts, ts],
  )
  res.status(201).json({ goal: listSavingsGoals(userId).find((g) => g.id === id) })
})

router.patch('/goals/:id', (req, res) => {
  const userId = userOf(req)
  const existing = get('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!existing) throw notFound('Savings goal not found.')
  const currency = String(req.body?.currency || existing.currency).toUpperCase()
  run(
    `UPDATE savings_goals SET name = ?, target_minor = ?, currency = ?, target_date = ?, account_id = ?, notes = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
    [
      req.body?.name === undefined ? existing.name : requireString(req.body.name, 'Goal name', { max: 80 }),
      req.body?.target === undefined ? existing.target_minor : requireAmount(req.body.target, currency),
      currency,
      req.body?.targetDate === undefined ? existing.target_date : req.body.targetDate ? requireDate(req.body.targetDate, 'Target date') : null,
      req.body?.accountId === undefined ? existing.account_id : req.body.accountId ? assertAccount(userId, req.body.accountId).id : null,
      optionalString(req.body?.notes ?? existing.notes, 'Notes', 500),
      nowIso(),
      existing.id,
      userId,
    ],
  )
  res.json({ goal: listSavingsGoals(userId).find((g) => g.id === existing.id) })
})

router.delete('/goals/:id', (req, res) => {
  const userId = userOf(req)
  const result = run('DELETE FROM savings_goals WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!result.changes) throw notFound('Savings goal not found.')
  res.json({ ok: true })
})

router.post('/goals/:id/contributions', (req, res) => {
  const userId = userOf(req)
  const goal = get('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?', [req.params.id, userId])
  if (!goal) throw notFound('Savings goal not found.')
  const amountMinor = requireAmount(req.body?.amount, goal.currency)
  run(
    `INSERT INTO savings_contributions (id, goal_id, user_id, amount_minor, currency, contributed_on, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId('sav_'), goal.id, userId, amountMinor, goal.currency, requireDate(req.body?.date || today(), 'Date'), optionalString(req.body?.note, 'Note', 300), nowIso()],
  )
  const goalAfter = listSavingsGoals(userId).find((g) => g.id === goal.id)
  if (goalAfter.savedMinor >= goalAfter.targetMinor) {
    notify(userId, {
      type: 'savings',
      title: `Savings goal reached: ${goalAfter.name}`,
      body: 'You have contributed the full target amount.',
      href: '/savings',
      dedupeKey: `goal:done:${goal.id}`,
    })
  }
  res.status(201).json({ goal: goalAfter })
})

router.delete('/goals/:id/contributions/:contributionId', (req, res) => {
  const userId = userOf(req)
  const result = run('DELETE FROM savings_contributions WHERE id = ? AND user_id = ?', [req.params.contributionId, userId])
  if (!result.changes) throw notFound('Contribution not found.')
  res.json({ goal: listSavingsGoals(userId).find((g) => g.id === req.params.id) })
})

/* --------------------------------------------------------------- fx rates */

router.post('/fx/refresh', async (req, res) => {
  try {
    const result = await refreshProviderRates()
    res.json({ ok: true, ...result })
  } catch (err) {
    throw new ApiError(502, `Could not refresh exchange rates: ${err.message}`)
  }
})

router.put('/fx/manual', (req, res) => {
  const userId = userOf(req)
  const base = String(req.body?.base || '').toUpperCase()
  const quote = String(req.body?.quote || '').toUpperCase()
  try {
    const row = setManualRate(userId, base, quote, req.body?.rate)
    res.json({ manualRate: row, rates: getRateTable(userId) })
  } catch (err) {
    throw badRequest(err.message)
  }
})

router.delete('/fx/manual', (req, res) => {
  const userId = userOf(req)
  deleteManualRate(userId, String(req.body?.base || '').toUpperCase(), String(req.body?.quote || '').toUpperCase())
  res.json({ rates: getRateTable(userId) })
})

/* ------------------------------------------------------------------ state */

router.get('/state', (req, res) => {
  res.json({ state: buildState(userOf(req)) })
})

export default router
