import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useApp } from '../context/AppContext'
import { useTutorial } from '../context/TutorialContext'
import { Badge, Card, CardHead, EmptyState, Icon, Progress, Stat } from '../components/UI'
import { isoDay, monthBounds, txDate } from '../utils/format'

const PALETTE = ['#A970FF', '#E5A4FF', '#8750D5', '#7C5CE0', '#C77DFF', '#9B6BF2', '#6D4AA8']

export default function Dashboard() {
  const { state, money, toDisplay, displayCurrency, prefs, savePrefs, fmtDate } = useApp()
  const { start } = useTutorial()
  const [period, setPeriod] = useState('month')
  const [cursor, setCursor] = useState(() => new Date())

  const accounts = state?.accounts ?? []
  const transactions = state?.transactions ?? []
  const categories = state?.categories ?? []
  const budgets = state?.budgets ?? []
  const goals = state?.goals ?? []
  const sources = state?.incomeSources ?? []
  const locale = prefs?.numberFormat || 'en-US'

  const range = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    if (period === 'year') {
      return {
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        label: String(year),
      }
    }
    const bounds = monthBounds(year, month)
    return {
      ...bounds,
      label: new Date(year, month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
    }
  }, [period, cursor, locale])

  const shift = (direction) => {
    setCursor((current) =>
      period === 'year'
        ? new Date(current.getFullYear() + direction, 0, 1)
        : new Date(current.getFullYear(), current.getMonth() + direction, 1),
    )
  }

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    let unconverted = 0
    const byCategory = new Map()
    for (const tx of transactions) {
      const day = txDate(tx)
      if (!day || day < range.start || day > range.end) continue
      if (tx.type === 'transfer') continue
      const converted = toDisplay(tx.amountMinor, tx.currency)
      if (converted.missing) {
        unconverted += 1
        continue
      }
      if (tx.type === 'income') income += converted.minor
      if (tx.type === 'expense') {
        expense += converted.minor
        const key = tx.categoryId || 'uncategorised'
        const existing = byCategory.get(key) || {
          name: tx.categoryName || 'Uncategorised',
          color: tx.categoryColor || PALETTE[byCategory.size % PALETTE.length],
          total: 0,
        }
        existing.total += converted.minor
        byCategory.set(key, existing)
      }
    }
    return { income, expense, unconverted, categories: [...byCategory.values()].sort((a, b) => b.total - a.total) }
  }, [transactions, range, toDisplay])

  const series = useMemo(() => {
    const months = period === 'year' ? 12 : 6
    const out = []
    for (let i = months - 1; i >= 0; i -= 1) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth() - i, 1)
      const bounds = monthBounds(date.getFullYear(), date.getMonth())
      let income = 0
      let expense = 0
      for (const tx of transactions) {
        const day = txDate(tx)
        if (!day || day < bounds.start || day > bounds.end || tx.type === 'transfer') continue
        const converted = toDisplay(tx.amountMinor, tx.currency)
        if (converted.missing) continue
        if (tx.type === 'income') income += converted.minor
        if (tx.type === 'expense') expense += converted.minor
      }
      out.push({
        label: date.toLocaleDateString(locale, { month: 'short' }),
        income: income / 100,
        expense: expense / 100,
      })
    }
    return out
  }, [transactions, cursor, period, locale, toDisplay])

  const balance = useMemo(() => {
    let total = 0
    let missing = 0
    for (const account of accounts) {
      const converted = toDisplay(account.currentBalanceMinor, account.currency)
      if (converted.missing) missing += 1
      else total += converted.minor
    }
    return { total, missing }
  }, [accounts, toDisplay])

  const savings = useMemo(() => {
    let saved = 0
    let target = 0
    for (const goal of goals) {
      const s = toDisplay(goal.savedMinor, goal.currency)
      const t = toDisplay(goal.targetMinor, goal.currency)
      if (!s.missing) saved += s.minor
      if (!t.missing) target += t.minor
    }
    return { saved, target, percent: target > 0 ? (saved / target) * 100 : 0 }
  }, [goals, toDisplay])

  const recent = transactions.slice(0, 6)
  const showIntro = prefs && prefs.tutorialIntroSeen === false

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="page-sub">
            {range.label} · showing amounts in {displayCurrency}
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="segmented" data-tour="dashboard-period" role="group" aria-label="Period">
            <button className={period === 'month' ? 'active' : ''} onClick={() => setPeriod('month')}>
              Monthly
            </button>
            <button className={period === 'year' ? 'active' : ''} onClick={() => setPeriod('year')}>
              Yearly
            </button>
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button className="btn btn-ghost btn-icon" onClick={() => shift(-1)} aria-label="Previous period">
              ‹
            </button>
            <button className="btn btn-ghost btn-icon" onClick={() => shift(1)} aria-label="Next period">
              ›
            </button>
          </div>
          <Link className="btn btn-primary" to="/transactions" data-tour="dashboard-add">
            <Icon name="plus" size={16} /> Add transaction
          </Link>
        </div>
      </header>

      {showIntro ? (
        <Card className="welcome-card" data-tour="dashboard-welcome">
          <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
            <div className="guide-avatar" aria-hidden="true">
              ✦
            </div>
            <div className="grow">
              <h3 className="card-title">Welcome to FixIt, {state ? '' : ''}your money, clearly organised</h3>
              <p className="small muted" style={{ marginTop: 4 }}>
                FixIt never invents numbers: everything you see comes from records you add. Start with a two-minute
                walkthrough of this dashboard, or skip and explore on your own.
              </p>
              <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button className="btn btn-primary btn-sm" onClick={() => start(1, 0)}>
                  Start tutorial 1
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => start(3, 0)}>
                  Tour the dashboard
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => savePrefs({ tutorialIntroSeen: true }).catch(() => {})}
                >
                  Skip for now
                </button>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {totals.unconverted > 0 || balance.missing > 0 ? (
        <div className="alert alert-warn">
          {totals.unconverted + balance.missing} record(s) use a currency with no available exchange rate, so they are
          excluded from converted totals instead of being guessed. Add a manual rate in Settings → Exchange rates.
        </div>
      ) : null}

      <div className="stat-grid" data-tour="dashboard-totals">
        <Stat
          label={`Total balance (${displayCurrency})`}
          value={money(balance.total, displayCurrency)}
          hint={`${accounts.length} account${accounts.length === 1 ? '' : 's'} · converted`}
          tone="accent"
          icon="accounts"
        />
        <Stat
          label="Income this period"
          value={money(totals.income, displayCurrency)}
          hint={range.label}
          tone="ok"
          icon="income"
        />
        <Stat
          label="Expenses this period"
          value={money(totals.expense, displayCurrency)}
          hint={range.label}
          tone="danger"
          icon="transactions"
        />
        <Stat
          label="Savings progress"
          value={`${Math.round(savings.percent)}%`}
          hint={`${money(savings.saved, displayCurrency)} of ${money(savings.target, displayCurrency)}`}
          icon="savings"
        />
      </div>

      <div className="grid-2">
        <Card data-tour="dashboard-chart">
          <CardHead
            title="Income vs expenses"
            subtitle={`Last ${period === 'year' ? 12 : 6} months, in ${displayCurrency}`}
          />
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#302440" vertical={false} />
                <XAxis dataKey="label" stroke="#A99BBE" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis stroke="#A99BBE" tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip
                  contentStyle={{ background: '#1A1428', border: '1px solid #302440', borderRadius: 12, color: '#fff' }}
                  formatter={(value, name) => [`${displayCurrency} ${Number(value).toLocaleString(locale, { maximumFractionDigits: 2 })}`, name === 'income' ? 'Income' : 'Expenses']}
                />
                <Bar dataKey="income" fill="#A970FF" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" fill="#8750D5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHead title="Spending breakdown" subtitle="Expenses by category this period" />
          {totals.categories.length === 0 ? (
            <EmptyState
              icon="budgets"
              title="No expenses recorded"
              body="Add an expense transaction to see where your money goes."
              action={
                <Link className="btn btn-ghost btn-sm" to="/transactions">
                  Record an expense
                </Link>
              }
            />
          ) : (
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div style={{ width: 170, height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={totals.categories} dataKey="total" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                      {totals.categories.map((entry, index) => (
                        <Cell key={entry.name} fill={entry.color || PALETTE[index % PALETTE.length]} stroke="#1A1428" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: '#1A1428', border: '1px solid #302440', borderRadius: 12, color: '#fff' }}
                      formatter={(value) => money(Number(value), displayCurrency)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="legend grow">
                {totals.categories.slice(0, 6).map((entry) => (
                  <li key={entry.name}>
                    <span className="legend-dot" style={{ background: entry.color }} />
                    <span className="grow">{entry.name}</span>
                    <span className="mono small">{money(entry.total, displayCurrency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card data-tour="dashboard-accounts">
          <CardHead
            title="Accounts"
            subtitle="Balances calculated from transactions"
            action={
              <Link className="btn btn-ghost btn-sm" to="/accounts">
                Manage
              </Link>
            }
          />
          {accounts.length === 0 ? (
            <EmptyState
              icon="accounts"
              title="No accounts yet"
              body="Create a cash, savings, bank or e-wallet account to start tracking."
              action={
                <Link className="btn btn-primary btn-sm" to="/accounts">
                  Add an account
                </Link>
              }
            />
          ) : (
            <ul className="list">
              {accounts.map((account) => (
                <li key={account.id} className="list-row">
                  <div>
                    <strong>{account.name}</strong>
                    <div className="tiny muted">
                      {account.type} · {account.currency}
                    </div>
                  </div>
                  <span className="mono">{money(account.currentBalanceMinor, account.currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card data-tour="dashboard-budgets">
          <CardHead
            title="Budget progress"
            subtitle="Current period spending vs limits"
            action={
              <Link className="btn btn-ghost btn-sm" to="/budgets">
                Manage
              </Link>
            }
          />
          {budgets.length === 0 ? (
            <EmptyState
              icon="budgets"
              title="No budgets yet"
              body="Set a monthly limit for a category and FixIt will warn you near the limit."
              action={
                <Link className="btn btn-primary btn-sm" to="/budgets">
                  Create a budget
                </Link>
              }
            />
          ) : (
            <ul className="stack-sm">
              {budgets.slice(0, 4).map((budget) => (
                <li key={budget.id}>
                  <div className="row-between">
                    <strong className="small">{budget.name}</strong>
                    <span className="tiny muted">
                      {money(budget.spentMinor, budget.currency)} / {money(budget.amountMinor, budget.currency)}
                    </span>
                  </div>
                  <Progress
                    value={budget.percent}
                    tone={budget.percent >= 100 ? 'danger' : budget.percent >= budget.alertThreshold ? 'warn' : 'primary'}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid-2">
        <Card data-tour="dashboard-recent">
          <CardHead
            title="Recent transactions"
            subtitle="Latest activity across all accounts"
            action={
              <Link className="btn btn-ghost btn-sm" to="/transactions">
                View all
              </Link>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              icon="transactions"
              title="Nothing recorded yet"
              body="Your first transaction will appear here."
              action={
                <Link className="btn btn-primary btn-sm" to="/transactions">
                  Add transaction
                </Link>
              }
            />
          ) : (
            <ul className="list">
              {recent.map((tx) => (
                <li key={tx.id} className="list-row">
                  <div>
                    <strong>{tx.description || tx.categoryName || 'Transaction'}</strong>
                    <div className="tiny muted">
                      {fmtDate(txDate(tx))} · {tx.accountName || 'Account'}
                      {tx.type === 'transfer' ? ` → ${tx.peerAccountName || 'account'}` : ''}
                    </div>
                  </div>
                  <div className="align-right">
                    <span className={`mono ${tx.type === 'income' ? 'pos' : tx.type === 'expense' ? 'neg' : ''}`}>
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}
                      {money(tx.amountMinor, tx.currency)}
                    </span>
                    <div>
                      <Badge tone={tx.type === 'income' ? 'ok' : tx.type === 'expense' ? 'danger' : 'default'}>{tx.type}</Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card data-tour="dashboard-goals">
          <CardHead
            title="Savings goals"
            subtitle="Contributions you recorded"
            action={
              <Link className="btn btn-ghost btn-sm" to="/savings">
                Manage
              </Link>
            }
          />
          {goals.length === 0 ? (
            <EmptyState
              icon="savings"
              title="No savings goals yet"
              body="Set a target amount and date, then record contributions as you save."
              action={
                <Link className="btn btn-primary btn-sm" to="/savings">
                  Create a goal
                </Link>
              }
            />
          ) : (
            <ul className="stack-sm">
              {goals.slice(0, 4).map((goal) => {
                const percent = goal.targetMinor > 0 ? (goal.savedMinor / goal.targetMinor) * 100 : 0
                return (
                  <li key={goal.id}>
                    <div className="row-between">
                      <strong className="small">{goal.name}</strong>
                      <span className="tiny muted">
                        {money(goal.savedMinor, goal.currency)} / {money(goal.targetMinor, goal.currency)}
                      </span>
                    </div>
                    <Progress value={percent} label={`${Math.round(percent)}% funded`} />
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHead
          title="Income sources"
          subtitle="Recorded income grouped by source"
          action={
            <Link className="btn btn-ghost btn-sm" to="/income">
              Open income
            </Link>
          }
        />
        {sources.length === 0 ? (
          <EmptyState
            icon="income"
            title="No income sources yet"
            body="Add sources like Salary, Maya, GCash, YouTube or Freelancing."
            action={
              <Link className="btn btn-primary btn-sm" to="/income">
                Add a source
              </Link>
            }
          />
        ) : (
          <div className="chip-row">
            {sources.map((source) => (
              <Link key={source.id} to="/income" className="chip">
                {source.name}
                <span className="tiny muted">{source.recordCount} records</span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
