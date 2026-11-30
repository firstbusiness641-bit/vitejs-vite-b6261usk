export const CURRENCY_SYMBOLS = {
  PHP: '₱',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AUD: 'A$',
  CAD: 'C$',
  SGD: 'S$',
  HKD: 'HK$',
  INR: '₹',
  IDR: 'Rp',
  MYR: 'RM',
  THB: '฿',
  VND: '₫',
  KRW: '₩',
  AED: 'AED',
  SAR: 'SAR',
  BRL: 'R$',
  MXN: 'MX$',
  ZAR: 'R',
  NGN: '₦',
  KES: 'KSh',
  CHF: 'CHF',
  SEK: 'kr',
  NOK: 'kr',
  NZD: 'NZ$',
}

/** Transaction date (API uses occurredOn) with defensive fallbacks. */
export const txDate = (tx) => tx?.occurredOn || tx?.date || (tx?.createdAt ? String(tx.createdAt).slice(0, 10) : '')

/** Local ISO date string (YYYY-MM-DD) without timezone drift. */
export function isoDay(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function monthBounds(year, monthIndex) {
  return {
    start: isoDay(new Date(year, monthIndex, 1)),
    end: isoDay(new Date(year, monthIndex + 1, 0)),
  }
}

export const CURRENCY_CODES = Object.keys(CURRENCY_SYMBOLS)

export const ACCOUNT_TYPE_LABELS = {
  cash: 'Cash',
  savings: 'Savings',
  bank: 'Bank account',
  ewallet: 'E-wallet',
  credit: 'Credit',
  other: 'Other',
}

export function formatMoney(minor, currency = 'PHP', locale = 'en-US') {
  const amount = (Number(minor) || 0) / 100
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

export function formatNumber(value, locale = 'en-US', options = {}) {
  try {
    return new Intl.NumberFormat(locale, options).format(value)
  } catch {
    return String(value)
  }
}

export function formatDate(iso, locale = 'en-US', style = 'medium') {
  if (!iso) return '—'
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso)
  if (Number.isNaN(date.getTime())) return '—'
  const options =
    style === 'short'
      ? { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
  try {
    return new Intl.DateTimeFormat(locale, options).format(date)
  } catch {
    return iso
  }
}

export function monthLabel(ym) {
  const [year, month] = ym.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/**
 * Convert minor units between currencies using the server rate table.
 * Rates are keyed by currency against USD. Returns null when no rate exists —
 * the caller must then show the original amount instead of inventing one.
 */
export function convertMinor(minor, from, to, rates) {
  if (!Number.isFinite(minor)) return null
  if (from === to) return { amount: minor, rate: 1 }
  if (!rates) return null
  const fromRate = rates[from]
  const toRate = rates[to]
  if (!fromRate || !toRate) return null
  const rate = toRate / fromRate
  return { amount: Math.round(minor * rate), rate }
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

export function percent(value, total) {
  if (!total) return 0
  return Math.min(100, Math.max(0, Math.round((value / total) * 1000) / 10))
}
