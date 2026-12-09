# KitchenERP

**Production and inventory management for a food business that cooks in central kitchens and sells through outlets**: purchasing, BOM-driven production, lot tracking with expiry, transfers, costing and approvals, plus **KitchenAI**, seven features built on the Claude API.

Built for a Filipino lechon business. Central kitchens (commissaries) buy raw materials and cook. Outlets hold no raw materials: they order finished goods from any kitchen, sell them, and send unsold goods back to be converted (leftover Lechon becomes Lechon Paksiw) or written off.

> **Live demo:** https://kitchenerp-argee.taiwannorth.cloudapp.azure.com. The login page lists every demo role with its password, so you can sign in as Accounting, Production, a Branch Manager and so on, and see 90 days of history. KitchenAI is on, capped at $5 a month.
> **Roadmap:** the 12-week plan is rendered in the app at `/roadmap` ([source](kitchenERP-sprint-v3.jsx)).

---

## Highlights

- **The whole kitchen flow:** purchase request → purchase order → receiving → stock → production → finished-goods lots → transfers to outlets → daily sales, returns, conversions and write-offs. Every stock change is a ledger row tied to its source document.
- **Separation of duties:** accounting approves purchases, deliveries, production runs, conversions, write-offs and transfers, and **nobody approves their own work, ADMIN included.** One approvals inbox shows everything waiting, oldest first.
- **Safe under concurrency:** status changes put the expected status in the `UPDATE`'s `WHERE`, and stock-moving approvals take row locks (`SELECT … FOR UPDATE`) in a fixed order. When two people approve the same document at once, exactly one wins and stock moves once. Integration tests run real races to prove it.
- **Lots, FEFO and expiry:** finished goods are tracked per lot with a shelf life. Conversions, transfers and sales take soonest-expiry first and never an expired lot. Lots expiring within 24 h or 48 h are flagged. A lot waiting to be written off is never cooked or shipped.
- **Costing:** each production run is costed from dated reference prices, giving cost per kg and the variance against plan. Lots carry their cost through conversions and transfers. A weekly costing dashboard shows cost and loss.
- **KitchenAI (Claude API):** a cost variance explainer, an "Ask KitchenAI" assistant (English, Filipino or Taglish) that writes read-only SQL through a locked-down database role and can draft documents for you to confirm, a waste pattern detector, a reorder recommender, a demand forecaster, a supplier performance analyzer and a decision simulator. The system computes the figures and Claude explains them. Spend is logged per call against a monthly budget.
- **Real time and mobile:** live stock and notification updates over Server-Sent Events. Installable as a PWA. Transfers carry a QR label, and outlets receive them on a phone by scanning it.
- **Reports and jobs:** five reports as Excel or PDF, scheduled jobs (low stock, expiry, end-of-day summary, approval escalation, a weekly summary every Monday) and email through Resend.
- **Tested:** 253 automated tests (166 unit, 87 integration against a real Postgres and Redis) run on every pull request. Merging is blocked until they pass.

## Tech stack

| Area | Choice |
|---|---|
| App | Next.js 15 (App Router, Server Components, route handlers), React 19, TypeScript |
| UI | Tailwind CSS 4, `lucide-react`; PWA (manifest, offline page) |
| Data | PostgreSQL 16, Prisma 5 (migrations, `Decimal` for money and quantities) |
| Jobs and real time | Redis 7, BullMQ (separate worker process), Redis pub/sub → Server-Sent Events |
| Auth | JWT in an httpOnly cookie (`jose`, Edge-safe), bcrypt; role guards in middleware |
| AI | Claude API (`@anthropic-ai/sdk`), structured output, tool use |
| Documents | `@react-pdf/renderer` (PDF), `exceljs` (Excel), `qrcode` / `qr-scanner` |
| Email | Resend |
| Tests and CI | Vitest, GitHub Actions with Postgres and Redis service containers |
| Container | One Docker image for the app, the worker, migrations and the seed |

## Architecture

```mermaid
flowchart LR
    B["Browser / installed PWA"] -->|"HTTPS, JWT cookie"| MW["middleware.ts<br/>verify JWT, role guards"]
    MW --> P["Server Components<br/>app/(protected)"]
    MW --> R["Route handlers<br/>app/api — zod validation"]
    P --> S["Services<br/>business rules, DTOs"]
    R --> S
    S --> RP["Repositories<br/>Prisma only, transactions, row locks"]
    RP --> PG[("PostgreSQL 16")]
    S -->|"enqueue jobs"| RD[("Redis 7<br/>BullMQ queues + pub/sub")]
    S -->|"publish changes"| RD
    RD -->|"Server-Sent Events"| B
    RD --> W["Worker process<br/>notifications, emails, scheduled jobs, AI"]
    W --> S
    S --> AI["Claude API"]
    W --> EM["Resend (email)"]
```

- **Three layers.**
  - **Route handlers** validate with zod and map results to HTTP.
  - **Services** hold the business rules and return `{ success, data } | { success, error, status }` instead of throwing.
  - **Repositories** are the only code that touches Prisma, and they own the transactions.

  Server Components read through services directly. API routes exist for what the browser calls.
- **Middleware** is the single place that authenticates. It checks the JWT, applies role guards per path (and per method for the item master), and forwards the verified identity to the routes. Rules that depend on the document, like "not your own work" or "only the outlet's manager", live in the services.
- **The worker** is a separate Node process. It consumes BullMQ jobs (notifications, emails, AI explanations) and runs the clock-driven jobs on the Asia/Manila calendar.
- More in [docs/architecture.md](docs/architecture.md), including the race-safety patterns and the data model.

## Modules

| Module | What it does | Who |
|---|---|---|
| **Procurement** | Purchase requests per kitchen → approval creates a draft purchase order → supplier, pricing, PDF, send → receiving reports with variance against what is outstanding → approval stocks it | Procurement, Accounting |
| **Production** | Plan runs from a versioned BOM (batch weight × batches), check stock, approve, start, report the actual yield, sign off: ingredients out, a costed lot in. A schedule calendar. A demand forecaster and a decision simulator on the plan page | Production, Accounting |
| **Conversions and write-offs** | Turn unsold goods into another good (FEFO from the source lots, costed); write off what cannot be used, with a reason and its value | Production, Accounting |
| **Inventory** | A raw-material stock map per kitchen with reorder alerts, the stock ledger, finished-goods lots with expiry flags, branch inventory pages, end of day per branch | Everyone, scoped by role |
| **Transfers and outlets** | Kitchen → outlet deliveries (approved, then counted at the outlet with variance), QR labels and phone receiving, outlet stock requests, returns, daily sales | Production, Branch managers, Accounting |
| **Approvals** | One inbox of everything waiting for a decision, with stock, price and variance badges; approve or reject in place; reminders after 24 h | Accounting, Admin |
| **Costing and reports** | A weekly costing dashboard (cost per kg over time, losses by reason) and five reports (production, procurement, inventory movement, waste, cost per batch) as Excel or PDF | Management |
| **KitchenAI** | The seven AI features above, plus Admin → AI Settings: whether a key is set, models, monthly spend, recent calls | By role |
| **Admin** | Master data (materials, finished goods, BOMs, branches, suppliers, holidays), email settings | Admin |

**Roles:** Admin · Procurement Manager · Production Manager · Branch Manager (one outlet) · Accounting · Viewer (read-only management views).

## Getting started

**You need** Node.js 22, npm, and Docker (for Postgres and Redis).

```bash
git clone https://github.com/argeebantang/kitchen-erp.git
cd kitchen-erp
npm ci

cp .env.example .env          # then set JWT_SECRET to a long random string
docker compose up -d          # Postgres 16 + Redis 7

npx prisma migrate deploy     # create the schema
npx prisma db seed            # branches, users, materials, recipes, suppliers

npm run dev                   # the app on http://localhost:3000
npm run worker                # in a second terminal: jobs, emails, schedules
```

Sign in as any seeded user with the password `password123`:

| Email | Role |
|---|---|
| `admin@kitchen.com` | Admin |
| `demo-admin@kitchen.com` | Admin, the public demo's: AI Settings and Email are view only ([lib/demo.ts](lib/demo.ts)) |
| `procurement@kitchen.com` | Procurement Manager |
| `production@kitchen.com` | Production Manager |
| `branch@kitchen.com` | Branch Manager |
| `accounting@kitchen.com` | Accounting |
| `viewer@kitchen.com` | Viewer |

> `password123` is the development default only. In production (`NODE_ENV=production`) the seed refuses to run without `DEMO_PASSWORD` and `SEED_ADMIN_PASSWORD`, and refuses `password123` for either ([prisma/seed-passwords.ts](prisma/seed-passwords.ts)).

**Optional:**
- **90 days of realistic history** across 3 kitchens and 3 outlets, which the AI features analyse: `npm run seed:history`. Remove it with `npm run seed:history -- --clean`.
- **KitchenAI:** set `ANTHROPIC_API_KEY`. Use a dedicated Console workspace with its own spend limit; the app adds a soft cap, `AI_MONTHLY_BUDGET_USD`. Without a key, the AI features say "not set up" and everything else works.
- **The assistant's database queries:** set a password on the `kitchen_ai_reader` role and put its URL in `AI_DATABASE_URL` ([how](docs/2026-11-19-week9-nl-query.md)).
- **Email:** set `RESEND_API_KEY` and `EMAIL_FROM`. Without them, emails are logged as skipped and the in-app bell still works.
- **Run a scheduled job now:** `npm run job -- low-stock-check` (or any job name it lists). It queues the job, so `npm run worker` must be running.

## Tests

```bash
npm run test:unit          # 166 tests, no database needed
npm run test:integration   # 87 tests, needs `docker compose up -d`
npm test                   # both
npm run test:watch         # re-run on save
```

- **Integration tests** run the real services against a separate `kitchen_erp_test` database. It is rebuilt from the migrations each run and emptied before every test. The setup refuses any database whose name does not end in `_test`, and Redis database 0.
- **The concurrency tests** fire two approvals of the same document at the same moment.
- **CI** (`.github/workflows/ci.yml`) runs typecheck, lint, the production build and all tests on every pull request.

How the tests are organised: [docs/2026-11-28-automated-testing-plan.md](docs/2026-11-28-automated-testing-plan.md).

## Docker

One image runs everything; configuration comes only at run time.

```bash
docker build -t kitchen-erp .

# The app (port 3000). Pass the same variables as .env.
docker run --env-file <your env file> -p 3000:3000 kitchen-erp

# The worker, migrations, the seed: same image, another command
docker run --env-file <your env file> kitchen-erp node_modules/.bin/tsx worker/index.ts
docker run --env-file <your env file> kitchen-erp node_modules/.bin/prisma migrate deploy
```

The env file needs plain `KEY=value` lines without quotes. Inside a container, `localhost` is the container itself, so point `DATABASE_URL` and `REDIS_URL` at the host or at compose service names.

## Deployment

The demo runs on Azure's free account, at $0 a month:

- **One VM** (B2ats v2, 1 GB RAM, Ubuntu 24.04, Taiwan North) runs Caddy (HTTPS with Let's Encrypt), the app, the worker and Redis with Docker Compose ([deploy/compose.yml](deploy/compose.yml)).
- **Azure Database for PostgreSQL** (Flexible Server B1ms). Its firewall admits only the VM, and TLS is required.
- **Azure Container Registry** holds the images. The VM pulls them with its **managed identity**, so no registry password is stored on it.
- **A nightly `pg_dump`** keeps 14 days of backups on the VM ([deploy/backup.sh](deploy/backup.sh)).

Deploying a commit is one command in WSL:

```bash
deploy/deploy.sh            # build this commit, push it, run the migrations, restart
deploy/deploy.sh <tag>      # roll back to an image already in the registry
```

The full setup, the reasons for each choice, and the free-tier limits are in [docs/deployment.md](docs/deployment.md).

## Project structure

```
app/
  (protected)/      pages behind sign-in: dashboard, procurement, production, inventory, costing, reports, admin
  api/              route handlers (zod-validated) for everything the browser changes
  login/  roadmap/  public pages
middleware.ts       authentication and role guards
services/           business rules, DTOs, AI features
repositories/       Prisma queries, transactions, row locks
lib/                config, auth (JWT), queue, realtime, dates (Asia/Manila), decimals, PDF/Excel/QR helpers
components/         UI by module
worker/             BullMQ worker: notifications, emails, scheduled and AI jobs
prisma/             schema, migrations, seed, history generator
tests/              unit/, integration/, helpers/
docs/               architecture, conventions, database, API, and a dated note for every change
```

## Documentation

- [Overview](docs/overview.md): every feature, week by week
- [Architecture](docs/architecture.md): layers, auth, race-safety patterns, data model, infrastructure
- [Coding conventions](docs/coding-conventions.md), [database](docs/database.md), [API](docs/api.md)
- [Progress](docs/progress.md): what is built, by week
- `docs/YYYY-MM-DD-*.md`: what changed, why, and how it was tested, for each change
