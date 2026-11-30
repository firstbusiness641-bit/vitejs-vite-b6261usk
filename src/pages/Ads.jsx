import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, EmptyState, Field, Icon, Progress, Stat } from '../components/UI'

export default function Ads() {
  const { state, refresh, toast } = useApp()
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [token, setToken] = useState('')
  const [claiming, setClaiming] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await api('/ads/status')
      setStatus(res)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const claim = async (event) => {
    event.preventDefault()
    setClaiming(true)
    try {
      const res = await api('/ads/claim', { method: 'POST', body: { verificationToken: token.trim() } })
      setToken('')
      toast(`Reward verified — ${res.credited} coins credited`, 'success')
      await refresh()
      await load()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setClaiming(false)
    }
  }

  const balance = state?.wallet?.balance ?? 0
  const configured = Boolean(status?.configured)
  const claimsToday = status?.claimsToday ?? 0
  const dailyLimit = status?.dailyLimit ?? 0
  const reward = status?.rewardCoins ?? 0
  const claims = status?.claims ?? []

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Watch Ads</h1>
          <p className="page-sub">
            Rewarded advertisements will fund FixIt Coins. Coins are credited only after the advertising provider
            confirms the reward on the server.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Badge tone={configured ? 'success' : 'neutral'}>{configured ? 'Provider connected' : 'Not connected'}</Badge>
          <Link className="btn btn-ghost btn-sm" to="/coins">
            <Icon name="coins" size={14} /> {balance} coins
          </Link>
        </div>
      </header>

      {error ? <div className="alert error">{error}</div> : null}

      {!configured && !loading ? (
        <Card data-tour="ads-panel">
          <CardHead title="Rewarded ads are not available yet" subtitle="No provider account is connected" />
          <div className="alert warn">
            {status?.message ||
              'No rewarded-ad provider is connected. No ads are shown and no coins are credited until a provider is approved and configured.'}
          </div>
          <p className="small muted">What is required before this section can pay out coins:</p>
          <ul className="bullets small muted">
            <li>An approved advertising account (for example a rewarded-ad unit from Google AdMob or AdSense).</li>
            <li>A client SDK or ad unit embedded in the application, shown only with the user’s consent.</li>
            <li>A server-side verification endpoint so a reward can be proven before coins are credited.</li>
            <li>
              Server variables <code className="mono">ADS_PROVIDER</code>, <code className="mono">ADS_VERIFY_URL</code>{' '}
              and <code className="mono">ADS_VERIFY_KEY</code>, plus optional daily and reward limits.
            </li>
          </ul>
          <p className="tiny muted">
            FixIt does not invent advertisements or rewards. Your daily reward in <Link to="/coins">FixIt Coins</Link> is
            real and works today without any advertising provider.
          </p>
        </Card>
      ) : null}

      {configured ? (
        <>
          <div className="stat-grid">
            <Card className="stat">
              <p className="stat-label">Coins per verified ad</p>
              <p className="stat-value mono">{reward}</p>
              <p className="stat-foot">Credited after server verification</p>
            </Card>
            <Card className="stat">
              <p className="stat-label">Today</p>
              <p className="stat-value mono">
                {claimsToday} / {dailyLimit}
              </p>
              <p className="stat-foot">Daily reward limit</p>
            </Card>
            <Card className="stat">
              <p className="stat-label">Provider</p>
              <p className="stat-value" style={{ fontSize: '1.1rem' }}>
                {status?.provider || 'Configured'}
              </p>
              <p className="stat-foot">Official provider SDK</p>
            </Card>
          </div>

          <Card data-tour="ads-panel">
            <CardHead title="Claim a verified reward" subtitle="Only provider-confirmed rewards are credited" />
            <Progress value={dailyLimit ? (claimsToday / dailyLimit) * 100 : 0} label={`${claimsToday}/${dailyLimit} today`} />
            <form onSubmit={claim} className="filters" style={{ marginTop: 14 }}>
              <Field label="Provider verification token" hint="Issued by the ad provider after a completed view">
                <input
                  className="input"
                  required
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="ssv token or transaction id"
                />
              </Field>
              <button className="btn btn-primary btn-sm" type="submit" disabled={claiming || claimsToday >= dailyLimit}>
                {claiming ? 'Verifying…' : 'Verify and credit'}
              </button>
            </form>
          </Card>

          <Card>
            <CardHead title="Reward history" subtitle="Server-verified claims only" />
            {claims.length === 0 ? (
              <EmptyState icon="coins" title="No rewards claimed yet" body="Verified ad rewards will appear here." />
            ) : (
              <div className="list">
                {claims.map((item) => (
                  <div className="list-row" key={item.id}>
                    <div>
                      <p className="small strong">+{item.reward} coins</p>
                      <p className="tiny muted">
                        {item.provider || 'Provider'} · {item.claimed_on || item.claimedOn}
                      </p>
                    </div>
                    <Badge tone="success">{item.status || 'verified'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  )
}
