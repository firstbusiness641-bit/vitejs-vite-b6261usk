import { all, get, run, nowIso } from './db.js'
import { CURRENCY_CODES, isCurrency } from './money.js'

/**
 * Exchange rates are real provider data (open.er-api.com, USD base) plus optional
 * per-user manual overrides. Cross rates are derived arithmetically from the
 * provider table. No rate is ever invented: if nothing is known, conversion
 * returns null and the UI reports the amount as unconverted.
 */
const PROVIDER_URL = process.env.FX_API_URL || 'https://open.er-api.com/v6/latest/USD'
const PROVIDER_NAME = 'open.er-api.com'

export function getRateTable(userId) {
  const providerRows = all('SELECT quote, rate, fetched_at FROM fx_rates WHERE base = ?', ['USD'])
  const usd = {}
  let updatedAt = null
  for (const row of providerRows) {
    usd[row.quote] = row.rate
    if (!updatedAt || row.fetched_at > updatedAt) updatedAt = row.fetched_at
  }
  usd.USD = 1

  const rates = {}
  for (const from of CURRENCY_CODES) {
    for (const to of CURRENCY_CODES) {
      if (from === to) continue
      if (usd[from] && usd[to]) rates[`${from}->${to}`] = usd[to] / usd[from]
    }
  }

  const manual = {}
  if (userId) {
    for (const row of all('SELECT base, quote, rate FROM fx_manual_rates WHERE user_id = ?', [userId])) {
      manual[`${row.base}->${row.quote}`] = row.rate
      rates[`${row.base}->${row.quote}`] = row.rate
      rates[`${row.quote}->${row.base}`] = 1 / row.rate
    }
  }

  return {
    rates,
    manual,
    base: 'USD',
    provider: PROVIDER_NAME,
    updatedAt,
    hasProviderRates: providerRows.length > 0,
  }
}

export async function refreshProviderRates() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(PROVIDER_URL, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`Provider responded with HTTP ${res.status}`)
    const body = await res.json()
    if (body.result && body.result !== 'success') throw new Error(body['error-type'] || 'Provider error')
    const payload = body.rates || body.conversion_rates
    if (!payload || typeof payload !== 'object') throw new Error('Provider returned no rates')
    const ts = nowIso()
    let stored = 0
    for (const code of CURRENCY_CODES) {
      const rate = Number(payload[code])
      if (!Number.isFinite(rate) || rate <= 0) continue
      run(
        `INSERT INTO fx_rates (base, quote, rate, source, manual, fetched_at)
         VALUES ('USD', ?, ?, ?, 0, ?)
         ON CONFLICT(base, quote) DO UPDATE SET rate = excluded.rate, source = excluded.source, fetched_at = excluded.fetched_at`,
        [code, rate, PROVIDER_NAME, ts],
      )
      stored += 1
    }
    if (!stored) throw new Error('No supported currencies in provider response')
    return { stored, source: PROVIDER_NAME, updatedAt: ts }
  } finally {
    clearTimeout(timer)
  }
}

export function setManualRate(userId, base, quote, rate) {
  if (!isCurrency(base) || !isCurrency(quote) || base === quote) {
    throw new Error('Choose two different supported currencies.')
  }
  const numeric = Number(rate)
  if (!Number.isFinite(numeric) || numeric <= 0) throw new Error('Rate must be a positive number.')
  run(
    `INSERT INTO fx_manual_rates (user_id, base, quote, rate, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, base, quote) DO UPDATE SET rate = excluded.rate, updated_at = excluded.updated_at`,
    [userId, base, quote, numeric, nowIso()],
  )
  return get('SELECT * FROM fx_manual_rates WHERE user_id = ? AND base = ? AND quote = ?', [
    userId,
    base,
    quote,
  ])
}

export function deleteManualRate(userId, base, quote) {
  run('DELETE FROM fx_manual_rates WHERE user_id = ? AND base = ? AND quote = ?', [userId, base, quote])
}

export const fxStatus = (userId) => {
  const table = getRateTable(userId)
  return {
    provider: table.provider,
    providerConfigured: true,
    updatedAt: table.updatedAt,
    hasRates: table.hasProviderRates || Object.keys(table.manual).length > 0,
    manualPairs: Object.keys(table.manual).length,
  }
}
