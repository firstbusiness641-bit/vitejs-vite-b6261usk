import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import initSqlJs from 'sql.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(__dirname, '..')

const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'fixit.sqlite')
const MIGRATIONS_DIR = path.join(__dirname, 'migrations')

let db = null
let txDepth = 0
let saveTimer = null
let closed = false

export const nowIso = () => new Date().toISOString()
export const today = () => new Date().toISOString().slice(0, 10)
export const newId = (prefix = '') => prefix + crypto.randomUUID()

function saveNow() {
  if (!db) return
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const data = Buffer.from(db.export())
    const tmp = `${DB_FILE}.tmp`
    fs.writeFileSync(tmp, data)
    fs.renameSync(tmp, DB_FILE)
  } catch (err) {
    console.error('[db] persist failed:', err.message)
  }
}

/** Debounced durable write: the SQLite image is flushed after each logical mutation. */
function queueSave() {
  if (closed) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveNow()
  }, 25)
}

export function all(sql, params = []) {
  const stmt = db.prepare(sql)
  try {
    stmt.bind(params)
    const rows = []
    while (stmt.step()) rows.push(stmt.getAsObject())
    return rows
  } finally {
    stmt.free()
  }
}

export function get(sql, params = []) {
  const rows = all(sql, params)
  return rows.length ? rows[0] : null
}

export function run(sql, params = []) {
  db.run(sql, params)
  const changes = db.getRowsModified()
  if (txDepth === 0) queueSave()
  return { changes }
}

/** Runs `fn` inside a real SQL transaction; rolls back on any thrown error. */
export function tx(fn) {
  if (txDepth > 0) return fn()
  db.run('BEGIN')
  txDepth = 1
  try {
    const result = fn()
    db.run('COMMIT')
    txDepth = 0
    queueSave()
    return result
  } catch (err) {
    db.run('ROLLBACK')
    txDepth = 0
    throw err
  }
}

function applyMigrations() {
  db.run('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  const applied = new Set(all('SELECT id FROM schema_migrations').map((r) => r.id))
  for (const file of files) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
    db.run('BEGIN')
    try {
      db.exec(sql)
      db.run('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)', [file, nowIso()])
      db.run('COMMIT')
      console.log(`[db] migration applied: ${file}`)
    } catch (err) {
      db.run('ROLLBACK')
      throw new Error(`Migration ${file} failed: ${err.message}`)
    }
  }
}

export async function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const SQL = await initSqlJs({
    locateFile: (file) => path.join(ROOT, 'node_modules', 'sql.js', 'dist', file),
  })
  const exists = fs.existsSync(DB_FILE)
  db = exists ? new SQL.Database(fs.readFileSync(DB_FILE)) : new SQL.Database()
  db.run('PRAGMA foreign_keys = ON')
  applyMigrations()
  saveNow()
  console.log(`[db] ready (${exists ? 'loaded existing' : 'new'} store at ${DB_FILE})`)
  return db
}

export function shutdownDb() {
  closed = true
  if (saveTimer) clearTimeout(saveTimer)
  saveNow()
}

process.on('SIGTERM', () => {
  shutdownDb()
  process.exit(0)
})
process.on('SIGINT', () => {
  shutdownDb()
  process.exit(0)
})

export function healthCheck() {
  try {
    const row = get('SELECT 1 AS ok')
    return {
      ok: row?.ok === 1,
      driver: 'sql.js',
      store: 'sqlite',
      migrations: (get('SELECT COUNT(*) AS n FROM schema_migrations')?.n ?? 0),
    }
  } catch (error) {
    return { ok: false, driver: 'sql.js', store: 'sqlite', error: error.message }
  }
}
