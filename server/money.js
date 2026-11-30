/**
 * Currency + money helpers shared by the API.
 * Money is always stored and transported as integer minor units (cents).
 */

export const CURRENCIES = {
  PHP: { name: 'Philippine Peso', symbol: '₱', decimals: 2 },
  USD: { name: 'US Dollar', symbol: '$', decimals: 2 },
  EUR: { name: 'Euro', symbol: '€', decimals: 2 },
  GBP: { name: 'British Pound', symbol: '£', decimals: 2 },
  JPY: { name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  AUD: { name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  CAD: { name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  HKD: { name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2 },
  INR: { name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  IDR: { name: 'Indonesian Rupiah', symbol: 'Rp', decimals: 0 },
  MYR: { name: 'Malaysian Ringgit', symbol: 'RM', decimals: 2 },
  THB: { name: 'Thai Baht', symbol: '฿', decimals: 2 },
  VND: { name: 'Vietnamese Dong', symbol: '₫', decimals: 0 },
  KRW: { name: 'South Korean Won', symbol: '₩', decimals: 0 },
  AED: { name: 'UAE Dirham', symbol: 'AED', decimals: 2 },
  SAR: { name: 'Saudi Riyal', symbol: 'SAR', decimals: 2 },
  BRL: { name: 'Brazilian Real', symbol: 'R$', decimals: 2 },
  MXN: { name: 'Mexican Peso', symbol: 'MX$', decimals: 2 },
  ZAR: { name: 'South African Rand', symbol: 'R', decimals: 2 },
  NGN: { name: 'Nigerian Naira', symbol: '₦', decimals: 2 },
  CHF: { name: 'Swiss Franc', symbol: 'CHF', decimals: 2 },
  NZD: { name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
  SEK: { name: 'Swedish Krona', symbol: 'kr', decimals: 2 },
}

export const CURRENCY_CODES = Object.keys(CURRENCIES)
export const decimalsFor = (code) => CURRENCIES[code]?.decimals ?? 2
export const isCurrency = (code) => Object.hasOwn(CURRENCIES, code)

/** Parses a user supplied amount ("1,234.56") into integer minor units. */
export function toMinor(value, currency) {
  const decimals = decimalsFor(currency)
  const raw = typeof value === 'number' ? String(value) : String(value ?? '').trim()
  const normalised = raw.replace(/,/g, '').replace(/\s/g, '')
  if (!/^-?\d*(\.\d+)?$/.test(normalised) || normalised === '' || normalised === '.') return null
  const num = Number(normalised)
  if (!Number.isFinite(num)) return null
  return Math.round(num * 10 ** decimals)
}

export function fromMinor(minor, currency) {
  const decimals = decimalsFor(currency)
  return Number(minor) / 10 ** decimals
}

export function formatMinor(minor, currency, locale = 'en-US') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimalsFor(currency),
    maximumFractionDigits: decimalsFor(currency),
  }).format(fromMinor(minor, currency))
}

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

export const badRequest = (message, details) => new ApiError(400, message, details)
export const notFound = (message = 'Not found.') => new ApiError(404, message)
export const forbidden = (message = 'You do not have access to this record.') => new ApiError(403, message)

export function requireString(value, field, { min = 1, max = 200 } = {}) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text.length < min) throw badRequest(`${field} is required.`)
  if (text.length > max) throw badRequest(`${field} must be ${max} characters or fewer.`)
  return text
}

export function optionalString(value, field, max = 1000) {
  if (value === undefined || value === null || value === '') return null
  const text = String(value).trim()
  if (text.length > max) throw badRequest(`${field} must be ${max} characters or fewer.`)
  return text || null
}

export function requireAmount(value, currency) {
  if (!isCurrency(currency)) throw badRequest('Unsupported currency.')
  const minor = toMinor(value, currency)
  if (minor === null) throw badRequest('Enter a valid amount.')
  if (minor <= 0) throw badRequest('Amount must be greater than zero.')
  if (minor > 1_000_000_000_000) throw badRequest('Amount is too large.')
  return minor
}

export function requireDate(value, field = 'Date') {
  const text = String(value ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw badRequest(`${field} must be a valid date.`)
  const parsed = new Date(`${text}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) throw badRequest(`${field} must be a valid date.`)
  return text
}

export function requireEnum(value, allowed, field) {
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(', ')}.`)
  return value
}

/** Converts between currencies using stored rates only — never an invented rate. */
export function convertMinor(amountMinor, from, to, rates) {
  if (from === to) return amountMinor
  if (!rates) return null
  const direct = rates[`${from}->${to}`]
  if (direct) return Math.round(amountMinor * direct)
  const inverse = rates[`${to}->${from}`]
  if (inverse) return Math.round(amountMinor / inverse)
  return null
}
