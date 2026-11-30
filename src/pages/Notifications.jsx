import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, EmptyState, Icon } from '../components/UI'

const TYPE_META = {
  budget: { label: 'Budget', icon: 'budgets', tone: 'warn' },
  savings: { label: 'Savings', icon: 'savings', tone: 'success' },
  account: { label: 'Account', icon: 'accounts', tone: 'default' },
  transaction: { label: 'Transaction', icon: 'transactions', tone: 'default' },
  tutorial: { label: 'Tutorial', icon: 'help', tone: 'neutral' },
  sync: { label: 'Connection', icon: 'link', tone: 'danger' },
  system: { label: 'System', icon: 'bell', tone: 'neutral' },
}

export default function Notifications() {
  const { state, refresh, toast, fmtDate } = useApp()
  const notifications = state?.notifications ?? []
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(false)

  const unread = useMemo(() => notifications.filter((n) => !n.read).length, [notifications])
  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [filter, notifications],
  )

  const markRead = async (notification) => {
    if (notification.read) return
    try {
      await api(`/notifications/${notification.id}`, { method: 'PATCH', body: { read: true } })
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const markAll = async () => {
    setBusy(true)
    try {
      await api('/notifications/read-all', { method: 'POST' })
      await refresh()
      toast('All notifications marked as read', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Notifications</h1>
          <p className="page-sub">
            Budget alerts, savings progress and account activity generated from your own records.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="segmented" role="tablist" aria-label="Notification filter">
            <button
              type="button"
              className={filter === 'all' ? 'active' : ''}
              onClick={() => setFilter('all')}
              role="tab"
              aria-selected={filter === 'all'}
            >
              All
            </button>
            <button
              type="button"
              className={filter === 'unread' ? 'active' : ''}
              onClick={() => setFilter('unread')}
              role="tab"
              aria-selected={filter === 'unread'}
            >
              Unread{unread ? ` (${unread})` : ''}
            </button>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={markAll} disabled={busy || unread === 0}>
            <Icon name="check" size={14} /> Mark all read
          </button>
        </div>
      </header>

      <Card>
        <CardHead
          title={filter === 'unread' ? 'Unread notifications' : 'All notifications'}
          subtitle={`${notifications.length} total · ${unread} unread`}
        />
        {visible.length === 0 ? (
          <EmptyState
            icon="bell"
            title={filter === 'unread' ? 'Nothing unread' : 'No notifications yet'}
            body="FixIt creates notifications when a budget nears its limit, a savings goal advances, or an account changes."
          />
        ) : (
          <div className="list" data-tour="notifications-list">
            {visible.map((notification) => {
              const meta = TYPE_META[notification.type] || TYPE_META.system
              return (
                <div className={`list-row notification ${notification.read ? '' : 'unread'}`} key={notification.id}>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <span className={`notif-icon ${notification.read ? '' : 'active'}`}>
                      <Icon name={meta.icon} size={16} />
                    </span>
                    <div>
                      <p className="small strong">{notification.title}</p>
                      <p className="tiny muted">{notification.body}</p>
                      <p className="tiny muted">{fmtDate(String(notification.createdAt).slice(0, 10))}</p>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {notification.href ? (
                      <Link className="btn btn-ghost btn-sm" to={notification.href} onClick={() => markRead(notification)}>
                        Open
                      </Link>
                    ) : null}
                    {notification.read ? null : (
                      <button className="btn btn-ghost btn-sm" onClick={() => markRead(notification)}>
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Card>
        <CardHead title="Notification preferences" subtitle="Choose what FixIt tells you about" />
        <p className="small muted">
          Control budget, savings and activity alerts in <Link to="/settings">Settings → Notifications</Link>. Alerts are
          generated by the server from your stored data; nothing is sent to third parties.
        </p>
      </Card>
    </div>
  )
}
