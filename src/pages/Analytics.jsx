import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useApp } from '../context/AppContext'
import { Card, CardHead, EmptyState, Icon, Stat } from '../components/UI'
import { txDate } from '../utils/format'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PALETTE = ['#A970FF', '#E5A4FF', '#8750D5', '#6C4BD6', '#C77DFF', '#8F7BFF', '#B388FF', '#7C4DFF']

function download(filename, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export default function Analytics() {
  const { state, money, toDisplay, fmtDate, displayCurrency, toast } = useApp()
  const transactions = state?.transactions ?? []
  const incomeRecords = state?.incomeRecords ?? []
  const accounts = state?.accounts ?? []

  const years = useMemo(() => {
    const set = new Set([new Date().getFullYear()])
    for (const tx of transactions) {
      const day = txDate(tx)
      if (day) set.add(Number(day.slice(0, 4)))
    }
    return [...set].filter((y) => Number.isFinite(y)).sort((a, b) => b - a)
  }, [transactions])

  const [year, setYear] = useState(String(new Date().getFullYear()))

  const data = useMemo(() => {
    const selected = Number(year)
    const monthly = MONTHS.map((label) => ({ label, income: 0, expense: 0, saved: 0 }))
    const categories = new Map()
    const accountTotals = new Map()
    let missing = 0
    let income = 0
    let expense = 0

    for (const tx of transactions) {
      const day = txDate(tx)
      if (!day || Number(day.slice(0, 4)) !== selected) continue
      if (tx.type === 'transfer') continue
      const converted = toDisplay(tx.amountMinor, tx.currency)
      if (converted.missing) {
        missing += 1
        continue
      }
      const monthIndex = Number(day.slice(5, 7)) - 1
      if (tx.type === 'income') {
        income += converted.minor
        monthly[monthIndex].income += converted.minor
      } else if (tx.type === 'expense') {
        expense += converted.minor
        monthly[monthIndex].expense += converted.minor
        const key = tx.categoryName || 'Uncategorised'
        const entry = categories.get(key) || { name: key, value: 0, color: tx.categoryColor || null }
        entry.value += converted.minor
        categories.set(key, entry)
      }
      if (tx.accountName) {
        const entry = accountTotals.get(tx.accountName) || { name: tx.accountName, net: 0 }
        entry.net += tx.type === 'income' ? converted.minor : -converted.minor
        accountTotals.set(tx.accountName, entry)
      }
    }

    // Cumulative savings trend from contributions inside the selected year.
    const savedByMonth = new Array(12).fill(0)
    for (const goal of state?.goals ?? []) {
      for (const entry of goal.contributions) {
        const day = entry.contributedOn
        if (!day || Number(day.slice(0, 4)) !== selected) continue
        if (entry.currency !== goal.currency) continue
        const converted = toDisplay(entry.amountMinor, entry.currency)
        if (converted.missing) continue
        savedByMonth[Number(day.slice(5, 7)) - 1] += converted.minor
      }
    }
    let running = 0
    const savingsTrend = savedByMonth.map((amount, index) => {
      running += amount
      return { label: MONTHS[index], total: running }
    })

    const bySource = new Map()
    for (const record of incomeRecords) {
      if (record.status !== 'completed') continue
      const day = record.receivedOn
      if (!day || Number(day.slice(0, 4)) !== selected) continue
      const converted = toDisplay(record.amountMinor, record.currency)
      if (converted.missing) continue
      const key = record.sourceName || 'Unassigned source'
      bySource.set(key, (bySource.get(key) || 0) + converted.minor)
    }

    const categoryList = [...categories.values()].sort((a, b) => b.value - a.value)

    return {
      monthly,
      categories: categoryList,
      accountList: [...accountTotals.values()].sort((a, b) => b.net - a.net),
      savingsTrend,
      bySource: [...bySource.entries()]
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
      income,
      expense,
      missing,
      net: income - expense,
    }
  }, [transactions, incomeRecords, state, toDisplay, year])

  const exportJson = () => {
    const payload = {
      app: 'FixIt Money Manager',
      year: Number(year),
      displayCurrency,
      generatedAt: new Date().toISOString(),
      totals: { income: data.income, expense: data.expense, net: data.net },
      monthly: data.monthly,
      categories: data.categories,
      incomeBySource: data.bySource,
      accounts: data.accountList,
      excludedWithoutRate: data.missing,
    }
    download(`fixit-report-${year}.json`, JSON.stringify(payload, null, 2), 'application/json')
    toast('JSON report downloaded', 'success')
  }

  const exportCsv = () => {
    const rows = [
      ['Section', 'Label', 'Income', 'Expense', 'Net'],
      ...data.monthly.map((m) => ['Monthly', m.label, (m.income / 100).toFixed(2), (m.expense / 100).toFixed(2), ((m.income - m.expense) / 100).toFixed(2)]),
      ...data.categories.map((c) => ['Expense category', c.name, '', (c.value / 100).toFixed(2), '']),
      ...data.bySource.map((s) => ['Income source', s.name, (s.value / 100).toFixed(2), '', '']),
      ...data.accountList.map((a) => ['Account activity', a.name, '', '', (a.net / 100).toFixed(2)]),
    ]
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n')
    download(`fixit-report-${year}.csv`, csv, 'text/csv')
    toast('CSV report downloaded', 'success')
  }

  const hasData = transactions.length > 0 || incomeRecords.length > 0

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Analytics</h1>
          <p className="page-sub">
            Every figure is calculated from your stored records and converted to {displayCurrency} with your saved rates.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }} data-tour="analytics-export">
          <select className="input input-compact" value={year} onChange={(event) => setYear(event.target.value)} aria-label="Report year">
            {years.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!hasData}>
            <Icon name="download" size={14} /> CSV
          </button>
          <button className="btn btn-ghost btn-sm" onClick={exportJson} disabled={!hasData}>
            <Icon name="download" size={14} /> JSON
          </button>
        </div>
      </header>

      {data.missing > 0 ? (
        <div className="alert alert-warn">
          {data.missing} record(s) are in a currency without an exchange rate, so they are excluded from these totals. Add
          rates in Settings → Currencies.
        </div>
      ) : null}

      <div className="stat-grid">
        <Stat label={`Income ${year}`} value={money(data.income)} tone="success" icon="income" />
        <Stat label={`Expenses ${year}`} value={money(data.expense)} tone="warn" icon="transactions" />
        <Stat
          label="Net result"
          value={money(data.net)}
          tone={data.net < 0 ? 'danger' : 'default'}
          hint="Income minus expenses"
          icon="analytics"
        />
        <Stat label="Accounts tracked" value={String(accounts.length)} icon="accounts" />
      </div>

      {!hasData ? (
        <Card>
          <EmptyState
            icon="analytics"
            title="Nothing to analyse yet"
            body="Record income and expenses and this page fills in automatically with monthly trends and category breakdowns."
          />
        </Card>
      ) : (
        <>
          <Card data-tour="analytics-chart">
            <CardHead title="Income vs expenses by month" subtitle={`Converted to ${displayCurrency}`} />
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.monthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#302440" vertical={false} />
                  <XAxis dataKey="label" stroke="#A99BBE" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis
                    stroke="#A99BBE"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    tickFormatter={(value) => `${Math.round(value / 100)}`}
                  />
                  <Tooltip
                    contentStyle={{ background: '#1A1428', border: '1px solid #302440', borderRadius: 12 }}
                    labelStyle={{ color: '#fff' }}
                    formatter={(value) => money(value)}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, color: '#A99BBE' }} />
                  <Bar dataKey="income" name="Income" fill="#A970FF" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="Expenses" fill="#E5A4FF" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid-2">
            <Card>
              <CardHead title="Spending by category" subtitle={`${year} · converted totals`} />
              {data.categories.length === 0 ? (
                <EmptyState icon="budgets" title="No expenses recorded" body="Expense categories appear here once you record spending." />
              ) : (
                <>
                  <div className="chart-box">
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Pie
                          data={data.categories}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={92}
                          paddingAngle={2}
                        >
                          {data.categories.map((entry, index) => (
                            <Cell key={entry.name} fill={entry.color || PALETTE[index % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ background: '#1A1428', border: '1px solid #302440', borderRadius: 12 }}
                          formatter={(value) => money(value)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="list">
                    {data.categories.slice(0, 6).map((entry, index) => (
                      <div className="list-row" key={entry.name}>
                        <div className="row" style={{ gap: 8 }}>
                          <span
                            className="legend-dot"
                            style={{ background: entry.color || PALETTE[index % PALETTE.length] }}
                          />
                          <span className="small">{entry.name}</span>
                        </div>
                        <span className="mono small">{money(entry.value)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>

            <Card>
              <CardHead title="Income by source" subtitle="Completed income only" />
              {data.bySource.length === 0 ? (
                <EmptyState
                  icon="income"
                  title="No completed income in this year"
                  body="Mark income records as received to include them in this breakdown."
                />
              ) : (
                <div className="list">
                  {data.bySource.map((entry, index) => {
                    const share = data.income > 0 ? Math.round((entry.value / data.income) * 100) : 0
                    return (
                      <div className="list-row" key={entry.name}>
                        <div className="row" style={{ gap: 8 }}>
                          <span className="legend-dot" style={{ background: PALETTE[index % PALETTE.length] }} />
                          <div>
                            <p className="small">{entry.name}</p>
                            <p className="tiny muted">{share}% of recorded income</p>
                          </div>
                        </div>
                        <span className="mono small pos">{money(entry.value)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>

          <div className="grid-2">
            <Card>
              <CardHead title="Savings trend" subtitle="Cumulative contributions in this year" />
              {data.savingsTrend.every((point) => point.total === 0) ? (
                <EmptyState
                  icon="savings"
                  title="No contributions yet"
                  body="Add money to a savings goal to build a trend line here."
                />
              ) : (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height={230}>
                    <LineChart data={data.savingsTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="#302440" vertical={false} />
                      <XAxis dataKey="label" stroke="#A99BBE" tickLine={false} axisLine={false} fontSize={12} />
                      <YAxis
                        stroke="#A99BBE"
                        tickLine={false}
                        axisLine={false}
                        fontSize={12}
                        tickFormatter={(value) => `${Math.round(value / 100)}`}
                      />
                      <Tooltip
                        contentStyle={{ background: '#1A1428', border: '1px solid #302440', borderRadius: 12 }}
                        formatter={(value) => money(value)}
                      />
                      <Line type="monotone" dataKey="total" name="Saved" stroke="#A970FF" strokeWidth={2.4} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card>
              <CardHead title="Account activity" subtitle={`Net movement in ${year}`} />
              {data.accountList.length === 0 ? (
                <EmptyState icon="accounts" title="No account activity" body="Transactions with an account appear here." />
              ) : (
                <div className="list">
                  {data.accountList.map((entry) => (
                    <div className="list-row" key={entry.name}>
                      <span className="small">{entry.name}</span>
                      <span className={`mono small ${entry.net >= 0 ? 'pos' : 'neg'}`}>{money(entry.net)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <CardHead title="Exportable reports" subtitle="Downloads contain your real stored figures" />
            <p className="small muted">
              CSV opens in any spreadsheet. JSON keeps the full structure including monthly totals and the number of
              records excluded for missing exchange rates. Exports are generated in your browser from your own data.
            </p>
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn btn-ghost btn-sm" onClick={exportCsv}>
                <Icon name="download" size={14} /> Download CSV
              </button>
              <button className="btn btn-ghost btn-sm" onClick={exportJson}>
                <Icon name="download" size={14} /> Download JSON
              </button>
            </div>
          </Card>
        </>
      )}

      <p className="tiny muted">Report generated {fmtDate(new Date().toISOString().slice(0, 10))} from your recorded data.</p>
    </div>
  )
}
