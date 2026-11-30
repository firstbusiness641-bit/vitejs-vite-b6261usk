import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import cookieParser from 'cookie-parser'
import { initDb, shutdownDb, healthCheck, ROOT } from './db.js'
import { attachUser } from './auth.js'
import { ApiError } from './money.js'
import { refreshProviderRates, fxStatus } from './fx.js'
import authRoutes from './routes/auth.js'
import financeRoutes from './routes/finance.js'
import engagementRoutes from './routes/engagement.js'
import aiRoutes from './routes/ai.js'

const PORT = Number(process.env.PORT || 8787)
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(express.json({ limit: '256kb' }))
app.use(cookieParser())

/* --------------------------------------------------------------- security */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; '),
  )
  next()
})

/* ----------------------------------------------------- lightweight limiter */
const buckets = new Map()
function rateLimit({ windowMs, max, key }) {
  return (req, res, next) => {
    const id = `${key}:${req.ip}`
    const now = Date.now()
    const bucket = buckets.get(id) || { count: 0, reset: now + windowMs }
    if (now > bucket.reset) {
      bucket.count = 0
      bucket.reset = now + windowMs
    }
    bucket.count += 1
    buckets.set(id, bucket)
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.reset - now) / 1000))
      return next(new ApiError(429, 'Too many attempts. Please wait a moment and try again.'))
    }
    next()
  }
}
setInterval(() => {
  const now = Date.now()
  for (const [id, bucket] of buckets) if (now > bucket.reset) buckets.delete(id)
}, 60000).unref()

/* ------------------------------------------------------------------ routes */
app.get('/api/health', (req, res) => {
  const health = healthCheck()
  res.status(health.ok ? 200 : 503).json(health)
})

// attachUser must run before the auth router: /api/auth/preferences and the
// other authenticated auth endpoints rely on req.user being populated.
app.use('/api', attachUser)
app.use('/api/auth', rateLimit({ windowMs: 60000, max: 30, key: 'auth' }), authRoutes)
app.use('/api', financeRoutes)
app.use('/api', engagementRoutes)
app.use('/api/ai', rateLimit({ windowMs: 60000, max: 12, key: 'ai' }), aiRoutes)

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }))

/* --------------------------------------------------------------- static UI */
const DIST = path.join(ROOT, 'dist')
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }))
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(DIST, 'index.html'))
  })
}

/* ---------------------------------------------------------- error handling */
app.use((err, req, res, _next) => {
  const status = err instanceof ApiError ? err.status : 500
  if (status >= 500) console.error('[fixit]', err)
  res.status(status).json({
    error: status >= 500 && !(err instanceof ApiError) ? 'Something went wrong on the server.' : err.message,
    ...(err.details ? { details: err.details } : {}),
  })
})

/* -------------------------------------------------------------- bootstrap */
await initDb()
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[fixit] listening on 0.0.0.0:${PORT}`)
  console.log(`[fixit] AI provider: ${process.env.AI_API_KEY ? 'configured' : 'not configured'}`)
  console.log(`[fixit] FX: ${JSON.stringify(fxStatus(null))}`)
  if (process.env.FX_AUTO_REFRESH !== 'false') {
    refreshProviderRates()
      .then((r) => console.log(`[fixit] fx refreshed: ${r.count} rates`))
      .catch((err) => console.warn(`[fixit] fx refresh skipped: ${err.message}`))
  }
})

function close() {
  server.close(() => {
    shutdownDb()
    process.exit(0)
  })
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', close)
process.on('SIGINT', close)
