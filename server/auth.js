import crypto from 'node:crypto'
import { all, get, run, newId, nowIso } from './db.js'

export const SESSION_COOKIE = 'fixit_session'
const SESSION_DAYS = 30
const SCRYPT_KEYLEN = 64

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const candidate = crypto.scryptSync(password, salt, SCRYPT_KEYLEN)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return crypto.timingSafeEqual(candidate, expected)
}

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex')
export const randomToken = () => crypto.randomBytes(32).toString('hex')

export function createSession(userId, req, res) {
  const token = randomToken()
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5)
  run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    sha256(token),
    userId,
    nowIso(),
    expires.toISOString(),
  ])
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure === true,
    path: '/',
    maxAge: SESSION_DAYS * 864e5,
  })
  return token
}

export function destroySession(req, res) {
  const token = readToken(req)
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)])
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

function readToken(req) {
  const cookieToken = req.cookies?.[SESSION_COOKIE]
  if (cookieToken) return cookieToken
  const header = req.get('authorization')
  if (header?.startsWith('Bearer ')) return header.slice(7).trim()
  return null
}

export function publicUser(row) {
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified === 1,
    createdAt: row.created_at,
  }
}

export function attachUser(req, _res, next) {
  const token = readToken(req)
  req.user = null
  if (!token) return next()
  const row = get(
    `SELECT p.*, s.expires_at FROM sessions s
       JOIN profiles p ON p.id = s.user_id
      WHERE s.token_hash = ?`,
    [sha256(token)],
  )
  if (!row) return next()
  if (new Date(row.expires_at).getTime() < Date.now()) {
    run('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)])
    return next()
  }
  req.user = publicUser(row)
  next()
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' })
  next()
}

/** Ensures the per-user rows that other modules assume exist. */
export function ensureUserScaffold(userId, defaultCurrency = 'PHP') {
  const ts = nowIso()
  const prefs = get('SELECT user_id FROM user_preferences WHERE user_id = ?', [userId])
  if (!prefs) {
    run('INSERT INTO user_preferences (user_id, default_currency, updated_at) VALUES (?, ?, ?)', [
      userId,
      defaultCurrency,
      ts,
    ])
  }
  const wallet = get('SELECT user_id FROM coin_wallets WHERE user_id = ?', [userId])
  if (!wallet) {
    run('INSERT INTO coin_wallets (user_id, balance, updated_at) VALUES (?, ?, ?)', [userId, 0, ts])
  }
}

export function getPreferences(userId) {
  ensureUserScaffold(userId)
  return get('SELECT * FROM user_preferences WHERE user_id = ?', [userId])
}

export function listSessions(userId) {
  return all(
    'SELECT created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
  )
}

export function newVerificationToken() {
  return newId('vt_') + randomToken().slice(0, 16)
}
