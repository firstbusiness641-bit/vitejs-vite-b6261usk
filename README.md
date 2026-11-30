# FixIt Money Manager

A modular, multi-currency personal finance manager: accounts, transactions, income
sources, budgets, savings goals, analytics, an AI assistant, an internal coin wallet,
rewarded-ad scaffolding and 24 built-in guided tutorials.

Brand: premium purple/black fintech interface, responsive from mobile to desktop.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Client | React 19 + Vite 8, modular CSS | Requested stack; fast builds, no CSS framework lock-in |
| Charts | Recharts | Requested stack |
| Server | Node + Express 5 | Server-side validation, sessions, AI proxy, coin ledger |
| Database | SQLite via `sql.js` with SQL migration files | Zero-setup relational store; same SQL shape as PostgreSQL |
| Auth | Email + password, server sessions, HttpOnly cookie | No secret in client JS; hashed session tokens |

> Supabase was the preferred backend in the brief. This build ships a self-contained
> Node + SQLite backend instead so the app runs without external provisioning. The
> schema and ownership checks are written so the data layer can be moved to Supabase
> Postgres later (see `server/migrations/*.sql`); that migration has not been done.

## Getting started

```bash
npm install
cp .env.example .env       # optional: every variable is optional
npm run dev                # client on :5173 (proxies /api)
npm run dev:api            # API on :8787
# or single process for production:
npm run build && npm start # serves dist/ + /api on PORT (default 8787)
```

Migrations apply automatically at boot and are recorded in `schema_migrations`.
The SQLite file lives in `data/` (git-ignored).

## Environment variables

See `.env.example` for the full list with comments. Nothing is required to run the
manual financial features. Unset variables disable only their own feature:

- `AI_API_KEY` — FixIt AI (OpenAI-compatible endpoint). Unset ⇒ the AI screen says
  the assistant is not configured instead of faking a reply.
- `ADS_PROVIDER`, `ADS_VERIFY_*` — rewarded ads. Unset ⇒ ads are clearly marked as
  not enabled; no fake ads or rewards exist.
- `EMAIL_PROVIDER` — verification/reset email. Unset ⇒ links are returned by the API
  (manual mode) so development works without a mail provider.
- `FX_API_URL` — exchange rates (default `open.er-api.com`, no key).

## Project layout

```
server/
  index.js            express app, static dist, security headers, rate limits
  db.js               sql.js engine, migration runner, healthCheck()
  auth.js             password hashing, sessions, attachUser, requireAuth
  money.js            money/amount helpers, ApiError + validators
  state.js            read models: accounts, transactions, summary, coins, tutorials
  fx.js               exchange-rate fetch + manual overrides
  providers.js        future-integration catalog (declared, not connected)
  migrations/         001_init, 002_seed_categories, 003_fx_manual, 004_transaction_links
  routes/             auth.js, finance.js, ai.js, engagement.js
shared/tutorials.js   the 24 tutorial definitions, shared by client and server
src/
  api.js              fetch wrapper (cookies carry the session)
  context/            AppContext (state, money formatting), TutorialContext
  components/         Layout, UI primitives, TutorialOverlay, Guide
  pages/              Dashboard, Transactions, Accounts, Income, Analytics, Budgets,
                      Savings, AiChat, Coins, Ads, Help, Notifications, Settings, AuthPage
  styles/theme.css    design tokens + all component styles
```

## Data model

`profiles`, `sessions`, `user_preferences`, `accounts`, `categories`, `transactions`,
`income_sources`, `budgets`, `savings_goals`, `savings_contributions`, `notifications`,
`coin_wallets`, `coin_transactions`, `reward_claims`, `tutorial_progress`,
`ai_usage_records`, `fx_rates`, `connected_providers`, `synchronization_logs`.

Every financial table carries `user_id` and every query filters on it, so one user can
never read another's rows. Account balances are always **derived** from
starting balance + transactions (never stored twice), which prevents double counting.
Transfers write two linked legs and are reversible as a pair.

## What is verified

- `npm run build` — production bundle builds clean.
- Dependency scan — 179 packages, 0 known high/critical findings.
- Browser flow — register/login, create account (₱1,000.00), record a ₱250.00 expense,
  dashboard total becomes ₱750.00, no console or network errors.
- `GET /api/health` — returns `{ ok: true, migrations: 4 }`.

## Feature status

**Working with real data:** accounts, transactions (income/expense/transfer), income
sources with estimated vs received status, dashboard, analytics + CSV export, budgets,
savings goals and contributions, notifications, settings/preferences, 24 tutorials with
progress tracking, FixIt Guide, coin wallet and ledger.

**Implemented, waiting on external configuration:** FixIt AI (needs `AI_API_KEY`),
rewarded ads and coin rewards (need an approved ad provider + verification endpoint),
verification/recovery email delivery (needs `EMAIL_PROVIDER`).

**Deliberately not built:** bank/e-wallet/YouTube connections. `connected_providers`
and `synchronization_logs` exist as an extension point only; the UI labels them as
future features. No provider credentials are collected anywhere.

## Adding an integration later

1. Add a provider entry in `server/providers.js` (id, label, auth type, scopes).
2. Store tokens in a server-only table, never in `connected_providers`.
3. Add a sync worker that writes into `transactions` with a stable external id and a
   unique constraint, so re-syncs cannot duplicate rows.
4. Log each run in `synchronization_logs` and surface failures as notifications.

## Known limitations

- SQLite file storage is single-node; it is fine for this app's scale but a move to
  Postgres (Supabase) is the path for multi-instance deployment.
- AI answers depend entirely on the configured provider; without a key the feature is
  unavailable and says so.
- Coin rewards cannot be credited without an approved ad provider's server-side
  verification; the UI never pretends otherwise.
- Tutorials target the real UI, so renaming a control means updating
  `shared/tutorials.js` too.
