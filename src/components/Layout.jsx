import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { CURRENCY_CODES } from '../utils/format'
import { Icon } from './UI'
import Guide from './Guide'
import TutorialOverlay from './TutorialOverlay'

const GROUPS = [
  {
    label: 'Money',
    items: [
      { to: '/', label: 'Dashboard', icon: 'dashboard', tour: 'nav-dashboard', end: true },
      { to: '/transactions', label: 'Transactions', icon: 'transactions', tour: 'nav-transactions' },
      { to: '/accounts', label: 'Accounts', icon: 'accounts', tour: 'nav-accounts' },
      { to: '/income', label: 'Income Sources', icon: 'income', tour: 'nav-income' },
      { to: '/analytics', label: 'Analytics', icon: 'analytics', tour: 'nav-analytics' },
    ],
  },
  {
    label: 'Planning',
    items: [
      { to: '/budgets', label: 'Budgets', icon: 'budgets', tour: 'nav-budgets' },
      { to: '/savings', label: 'Savings Goals', icon: 'savings', tour: 'nav-savings' },
    ],
  },
  {
    label: 'FixIt',
    items: [
      { to: '/ai', label: 'FixIt AI', icon: 'ai', tour: 'nav-ai' },
      { to: '/coins', label: 'FixIt Coins', icon: 'coins', tour: 'nav-coins' },
      { to: '/ads', label: 'Watch Ads', icon: 'ads', tour: 'nav-ads' },
    ],
  },
  {
    label: 'Support',
    items: [
      { to: '/help', label: 'Tutorials & Help', icon: 'help', tour: 'nav-help' },
      { to: '/notifications', label: 'Notifications', icon: 'bell', tour: 'nav-notifications' },
      { to: '/settings', label: 'Settings', icon: 'settings', tour: 'nav-settings' },
    ],
  },
]

const MOBILE_ITEMS = [
  { to: '/', label: 'Home', icon: 'dashboard', end: true },
  { to: '/transactions', label: 'Activity', icon: 'transactions' },
  { to: '/ai', label: 'FixIt AI', icon: 'ai' },
  { to: '/coins', label: 'Coins', icon: 'coins' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

export default function Layout() {
  const { user, state, prefs, logout, displayCurrency, setDisplayCurrency, wallet } = useApp()
  const [drawer, setDrawer] = useState(false)
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setDrawer(false)
    setMenu(false)
  }, [pathname])

  const unread = (state?.notifications ?? []).filter((n) => !n.read).length
  const coins = wallet?.balance ?? 0

  return (
    <div className="app-shell">
      <aside className={`sidebar ${drawer ? 'sidebar-open' : ''}`}>
        <Link to="/" className="brand" data-tour="brand">
          <span className="brand-mark" aria-hidden="true">
            ✦
          </span>
          <span>
            <strong>FixIt</strong>
            <small>Money Manager</small>
          </span>
        </Link>

        <nav className="side-nav" aria-label="Main navigation">
          {GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  data-tour={item.tour}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                  {item.to === '/notifications' && unread > 0 ? <span className="nav-count">{unread}</span> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="side-foot">
          <Link to="/coins" className="coin-chip" data-tour="coins-badge">
            <span className="coin-dot" aria-hidden="true" />
            <span>{coins} coins</span>
          </Link>
          <button className="nav-item nav-logout" onClick={logout}>
            <Icon name="logout" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {drawer ? <button className="drawer-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} /> : null}

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon mobile-only" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Icon name="dashboard" size={20} />
          </button>
          <Link to="/" className="topbar-brand mobile-only">
            FixIt
          </Link>
          <div className="grow" />
          <label className="currency-picker" data-tour="topbar-currency">
            <span className="sr-only">Display currency</span>
            <select
              value={displayCurrency}
              onChange={(event) => setDisplayCurrency(event.target.value)}
              aria-label="Display currency"
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <Link to="/notifications" className="btn btn-ghost btn-icon" data-tour="topbar-notifications" aria-label="Notifications">
            <Icon name="bell" size={18} />
            {unread > 0 ? <span className="dot-badge" /> : null}
          </Link>
          <div className="user-menu" data-tour="topbar-user">
            <button className="user-chip" onClick={() => setMenu((value) => !value)} aria-haspopup="menu" aria-expanded={menu}>
              <span className="avatar" aria-hidden="true">
                {(user?.displayName || 'F').slice(0, 1).toUpperCase()}
              </span>
              <span className="user-chip-name">{user?.displayName}</span>
            </button>
            {menu ? (
              <div className="dropdown" role="menu">
                <div className="dropdown-head">
                  <strong>{user?.displayName}</strong>
                  <span className="tiny muted">{user?.email}</span>
                  <span className={`badge ${user?.emailVerified ? 'badge-ok' : 'badge-warn'}`}>
                    {user?.emailVerified ? 'Email verified' : 'Email unverified'}
                  </span>
                </div>
                <Link to="/settings" className="dropdown-item" role="menuitem">
                  Settings
                </Link>
                <Link to="/help" className="dropdown-item" role="menuitem">
                  Tutorials & Help
                </Link>
                <button className="dropdown-item" role="menuitem" onClick={logout}>
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="page" id="main">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {MOBILE_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <Guide />
      <TutorialOverlay />
      {prefs ? null : null}
    </div>
  )
}
