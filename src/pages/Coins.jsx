import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, EmptyState, Icon, Stat, TableWrap } from '../components/UI'

export default function Coins() {
  const { state, refresh, toast, fmtDate } = useApp()
  const [claiming, setClaiming] = useState(false)

  const wallet = state?.wallet ?? { balance: 0 }
  const ledger = state?.coinTransactions ?? []
  const balance = wallet.balance ?? 0
  const aiCost = wallet.aiMessageCost ?? state?.ai?.coinCost ?? 0
  const dailyReward = wallet.dailyReward ?? 0
  const adsEnabled = Boolean(wallet.adsEnabled)

  const totals = useMemo(() => {
    let earned = 0
    let spent = 0
    for (const row of ledger) {
      if (row.delta > 0) earned += row.delta
      else spent += Math.abs(row.delta)
    }
    return { earned, spent }
  }, [ledger])

  const claimDaily = async () => {
    setClaiming(true)
    try {
      const res = await api('/coins/daily-reward', { method: 'POST' })
      await refresh()
      toast(`Daily reward claimed — ${res.credited} coins added`, 'success')
    } catch (err) {
      toast(err.message, err.details?.code === 'already_claimed' ? 'info' : 'error')
    } finally {
      setClaiming(false)
    }
  }

  const questionsLeft = aiCost > 0 ? Math.floor(balance / aiCost) : 0

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>FixIt Coins</h1>
          <p className="page-sub">
            Coins pay for FixIt AI questions. Your wallet is server-side: every credit and debit is written to a ledger
            you can audit below.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Badge tone="success">{balance} coins</Badge>
          <Link className="btn btn-ghost btn-sm" to="/ai">
            <Icon name="ai" size={14} /> Ask FixIt AI
          </Link>
        </div>
      </header>

      <div className="stat-grid" data-tour="coins-balance">
        <Card className="stat">
          <p className="stat-label">Current balance</p>
          <p className="stat-value mono">{balance}</p>
          <p className="stat-foot">Coins</p>
        </Card>
        <Card className="stat">
          <p className="stat-label">Cost per AI question</p>
          <p className="stat-value mono">{aiCost}</p>
          <p className="stat-foot">{questionsLeft} question{questionsLeft === 1 ? '' : 's'} affordable</p>
        </Card>
        <Card className="stat">
          <p className="stat-label">Earned / spent</p>
          <p className="stat-value mono">
            +{totals.earned} / -{totals.spent}
          </p>
          <p className="stat-foot">From your ledger</p>
        </Card>
      </div>

      <div className="two-col">
        <Card data-tour="coins-earn">
          <CardHead title="Earn coins" subtitle="Legitimate rewards only — no simulated advertisements" />
          <div className="setting-row">
            <div>
              <p className="small strong">Daily promotional reward</p>
              <p className="tiny muted">
                {dailyReward > 0
                  ? `Claim ${dailyReward} coins once per day. Verified on the server so it cannot be claimed twice.`
                  : 'No promotional reward is configured on this server.'}
              </p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={claimDaily} disabled={claiming || dailyReward <= 0}>
              {claiming ? 'Claiming…' : `Claim ${dailyReward}`}
            </button>
          </div>
          <div className="setting-row">
            <div>
              <p className="small strong">Rewarded advertisements</p>
              <p className="tiny muted">
                {adsEnabled
                  ? 'A rewarded-ad provider is configured. Rewards are credited only after provider verification.'
                  : 'No advertising provider is connected yet. FixIt shows no ads and credits no ad rewards until an approved provider is configured.'}
              </p>
            </div>
            <Link className="btn btn-ghost btn-sm" to="/ads">
              View
            </Link>
          </div>
          <p className="tiny muted">
            Coins have no expiry in this version, and the balance can never go below zero: the server refuses a debit
            that would overdraw the wallet.
          </p>
        </Card>

        <Card data-tour="coins-ledger">
          <CardHead title="Coin history" subtitle={`${ledger.length} ledger entr${ledger.length === 1 ? 'y' : 'ies'}`} />
          {ledger.length === 0 ? (
            <EmptyState
              icon="coins"
              title="No coin activity yet"
              body="Claim the daily reward to add your first coins, then use them to ask FixIt AI a question."
            />
          ) : (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>Reason</th>
                    <th className="num">Change</th>
                    <th className="num">Balance</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="small">{row.reason}</span>
                      </td>
                      <td className={`num mono ${row.delta > 0 ? 'pos' : 'neg'}`}>
                        {row.delta > 0 ? '+' : ''}
                        {row.delta}
                      </td>
                      <td className="num mono">{row.balanceAfter}</td>
                      <td className="small muted">{fmtDate(String(row.createdAt).slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      </div>
    </div>
  )
}
