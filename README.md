# Finance Dashboard — Phase 4

A full-stack personal finance dashboard.

## Stack

- **Next.js** (App Router) + TypeScript + Tailwind
- **Postgres** via **Prisma 6** (pinned — v7 changed how datasource
  URLs are configured and isn't compatible with this schema yet)
- **Clerk** for auth
- **Plaid** (sandbox) for bank linking + transactions
- **Recharts** for the dashboard charts

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Get your accounts set up

- **Postgres**: [Neon](https://neon.tech) — create a project, copy the
  connection string from the dashboard (not the CLI — `neonctl init`
  pulls in a bunch of unrelated agent-onboarding tooling you don't
  need for this).
- **Clerk**: sign up at [clerk.com](https://clerk.com), create an app,
  grab the publishable + secret keys. Note: Clerk may require 2FA on
  *your account* (not the app) before it lets you view API keys — an
  authenticator app/browser extension handles that if you don't want
  to use your phone.
- **Plaid**: sign up at [dashboard.plaid.com](https://dashboard.plaid.com),
  grab your `client_id` and `sandbox` secret from Developers → Keys.

### 3. Environment variables

```bash
cp .env.example .env
```

Fill in `DATABASE_URL` (Neon) and the Plaid keys. Clerk keys go in a
separate `.env.local` file if you're using Clerk's "keyless mode" +
claim-your-keys flow — otherwise `.env` is fine for those too.

### 4. Generate the Prisma client and push the schema

```bash
npx prisma generate
npx prisma db push
```

**If you're updating from an earlier phase**: `db push` needs to run
again any time `prisma/schema.prisma` changed (Phase 4 added the
`Budget` table) — it's safe to re-run any time, it only applies the
diff, it won't touch your existing data.

### 5. Run it

```bash
npm run dev
```

Visit `http://localhost:3000`, sign up (fresh — don't reuse an
account created during Clerk's temporary keyless mode), go to
`/dashboard`, click **Connect a bank account**. In the popup, search
**"Platypus Bank"**, login `user_good` / `pass_good`.

## What's implemented

**Phase 1**
- Auth (Clerk) gating every page and all `/api/plaid/*` routes
- Plaid Link flow: link token → user connects → exchange for access
  token → store the account
- Transaction sync via Plaid's `/transactions/sync` (cursor-based)

**Phase 2**
- Real institution names via `/institutions/get_by_id` (falls back to
  the raw `institution_id` if the lookup fails)
- `/transactions` page: search, category filter, sort, server-side
  pagination
- Dashboard charts: spending by category (pie), income vs. expenses
  by month (bar)
- Color system with explicit light/dark support, monospace tabular
  numbers for a ledger feel

**Phase 3**
- Rule-based insights (`src/lib/insights.ts`): spending change
  month-over-month, biggest category mover, top category
  concentration, weekend vs. weekday spending — each has a threshold
  so it only shows up when it's actually worth mentioning
- Net worth split into assets vs. liabilities (a flat sum of all
  balances is misleading — it would count a mortgage as spendable cash)
- `TRANSFER_IN` / `TRANSFER_OUT` categories excluded from every
  spending/income calculation (`src/lib/categories.ts`) — those are
  money moving between your own accounts, not real income or spending

**Phase 4**
- `/budgets` page: set a monthly limit per category, see a progress
  bar against actual spend this month, color escalates green → amber
  → red as you approach/exceed the limit
- `/recurring` page: detects subscriptions/repeating charges by
  clustering transactions on merchant + amount consistency (±10%) +
  interval consistency (weekly/biweekly/monthly/yearly, within a
  tolerance) — see `src/lib/recurring.ts` for the actual heuristic.
  Shows an estimated total monthly cost across everything detected.

## Known rough edges (intentional, for now)

- `plaidAccessToken` is stored in plain text — encrypt this at rest
  before this ever goes near real accounts
- No manual re-sync button yet — only fires right after linking
- Recurring detection is a heuristic, not perfect — a merchant you
  genuinely visit on a coincidentally regular schedule (e.g. weekly
  grocery run at a consistent amount) could get flagged as
  "recurring" even though it's not a subscription. Worth a "not
  recurring" dismiss action in a future pass.
- No savings goals yet

## Next up

- Savings goals
- Export to CSV
- Encrypt `plaidAccessToken` at rest
