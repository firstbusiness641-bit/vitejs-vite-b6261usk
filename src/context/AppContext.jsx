import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getMe, getState } from '../api'
import { convertMinor, formatDate, formatMoney } from '../utils/format'

const AppContext = createContext(null)

const BOOLEAN_PREFS = [
  'aiVoiceEnabled',
  'aiDataAccess',
  'notifyBudget',
  'notifySavings',
  'notifyActivity',
  'tutorialIntroSeen',
  'guideDismissed',
]

/** The API stores preference columns in snake_case; the UI uses camelCase. */
function normalizePrefs(raw) {
  if (!raw) return null
  const out = {}
  for (const [key, value] of Object.entries(raw)) {
    const camel = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
    out[camel] = BOOLEAN_PREFS.includes(camel) ? value === 1 || value === true || value === '1' : value
  }
  return out
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(null)
  const [state, setState] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [booting, setBooting] = useState(true)
  const [toasts, setToasts] = useState([])
  const [displayCurrency, setDisplayCurrency] = useState('PHP')

  const toast = useCallback((message, kind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((current) => [...current, { id, message, kind }])
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4800)
  }, [])

  const hydrate = useCallback(async (nextUser) => {
    const [prefsRes, appState] = await Promise.all([api('/auth/preferences'), getState()])
    setUser(nextUser)
    setPrefs(normalizePrefs(prefsRes.preferences))
    setState(appState)
    setDisplayCurrency(prefsRes.preferences?.default_currency || 'PHP')
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const me = await getMe()
        if (alive && me.user) await hydrate(me.user)
      } catch (err) {
        console.error('Session restore failed', err)
      } finally {
        if (alive) setBooting(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [hydrate])

  const refresh = useCallback(async () => {
    const next = await getState()
    setState(next)
    return next
  }, [])

  const login = useCallback(
    async (email, password) => {
      const res = await api('/auth/login', { method: 'POST', body: { email, password } })
      await hydrate(res.user)
      return res
    },
    [hydrate],
  )

  const register = useCallback(
    async (payload) => {
      const res = await api('/auth/register', { method: 'POST', body: payload })
      await hydrate(res.user)
      return res
    },
    [hydrate],
  )

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
      setState(null)
      setPrefs(null)
    }
  }, [])

  const savePrefs = useCallback(async (patch) => {
    const res = await api('/auth/preferences', { method: 'PUT', body: patch })
    const next = normalizePrefs(res.preferences)
    setPrefs(next)
    return next
  }, [])

  const setUserAndRefresh = useCallback((nextUser) => setUser(nextUser), [])

  const value = useMemo(() => {
    const rates = state?.fx?.rates || null
    const numberFormat = prefs?.numberFormat || 'en-US'
    const money = (minor, currency = displayCurrency) => formatMoney(minor, currency, numberFormat)
    const fmtDate = (iso) => formatDate(iso, numberFormat, prefs?.dateFormat || 'medium')
    const convert = (minor, from, to = displayCurrency) => convertMinor(minor, from, to, rates)
    /** Convert for display, reporting when no exchange rate exists. */
    const toDisplay = (minor, from) => {
      if (from === displayCurrency) return { minor, converted: false, missing: false }
      const converted = convertMinor(minor, from, displayCurrency, rates)
      if (!converted) return { minor: null, converted: false, missing: true }
      return { minor: converted.amount, converted: true, missing: false, rate: converted.rate }
    }
    return {
      user,
      setUser: setUserAndRefresh,
      state,
      prefs,
      booting,
      toasts,
      toast,
      refresh,
      login,
      register,
      logout,
      savePrefs,
      displayCurrency,
      setDisplayCurrency,
      rates,
      money,
      fmtDate,
      convert,
      toDisplay,
      fx: state?.fx || null,
      ai: state?.ai || null,
      wallet: state?.wallet || null,
    }
  }, [
    user,
    state,
    prefs,
    booting,
    toasts,
    toast,
    refresh,
    login,
    register,
    logout,
    savePrefs,
    displayCurrency,
    setUserAndRefresh,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
