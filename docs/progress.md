# Project Progress

Tracks delivery against the 12-week sprint plan (`kitchenERP-sprint-v3.jsx`). Update this
file — and check off tasks — as part of the same commit that completes them.

Legend: `[x]` done · `[~]` partial (see note) · `[ ]` not started

---

## Pending schema work

**Corrected 2026-08-17.** The Week 1 entry previously claimed the 22-table schema covered
costing and AI. It does not. All 22 models in `prisma/schema.prisma` are core domain tables
(users, branches, items, BOM, procurement, inventory, production, approvals). The costing and AI
tables listed on the sprint plan's DB Schema tab are **additions still to be made**, not part of
the 22. Final count will be 26 tables.

**Update (2026-09-03):** Week 3 added a 23rd core table, `Notification` — not on the sprint
plan's list, but required as the sink for the BullMQ jobs (PR submitted, low stock, escalation)
and as the foundation for Week 11's notification bell + email. Final count is therefore 27.

| Needed | Status in `schema.prisma` | Due |
|---|---|---|
| `item_prices` | **Done (2026-09-01).** `ItemPrice` added — open-ended effective dating with an optional `supplierId` (null = organisation reference price). `Material.standardCost` is deprecated but retained; nothing reads it. | Week 2 |
| Production costing fields | **Done (2026-11-09).** `ProductionOrder.plannedCost`, `actualCost`, `costPerUnit`, `costVariance` as columns (one approval per order, so no separate `production_actuals` table); see `docs/2026-11-09-week6-production-costing.md`. | Week 6 |
| Conversion costing + approval | **Done (2026-11-12).** `ConversionOrder` replaces the unused `Conversion` stub: status, submitter, `sourceCost` / `conversionCost` / `costPerUnit` recorded at approval (the approver is on `Approval`); see `docs/2026-11-12-week7-conversion-orders.md`. | Week 7 |
| `writeoffs` | **Done (2026-11-12).** `WriteOff` — one finished-goods lot at one branch, quantity, reason (`WriteOffReason`), status, `unitCost` / `totalCost` recorded at approval (the approver is on `Approval`); see `docs/2026-11-12-week7-write-offs.md`. | Week 7 |
| `ai_insights` | **Done (2026-11-19)** as `AiInsight` — stored AI output about one record (type + reference, unique), status PENDING / READY / FAILED, the text with the facts and prompt it came from, the `AiCall` behind it; first used by Feature 1; see `docs/2026-11-19-week9-cost-variance-explainer.md`. 31 models. | Week 9 |
| `ai_query_log` | **Done (2026-11-20)** as `AiQuery` — one row per assistant question: who, the question, the answer or the error shown, each lookup (tool, input, SQL, rows, error); its rounds are the `AiCall` rows pointing at it (`aiQueryId`). The write-action columns (`actionType`, `actionStatus` confirmed / cancelled, the draft, the created document) were added by Task 5 (`docs/2026-11-20-week9-ai-write-actions.md`). See `docs/2026-11-20-week9-ai-query-log.md`. 32 models. | Week 9 |
| `AiCall` (not on the plan) | **Done (2026-11-18).** One row per Claude API call — feature, outcome, tokens, estimated USD cost — for the monthly AI budget and AI Settings; see `docs/2026-11-18-week9-claude-api-integration.md`. 30 models. | Week 9 |

Two consequences worth planning around:

1. **Costing is not free at Week 6.** ✅ Resolved for Week 2 — `ItemPrice` shipped on schedule, so
   Weeks 6–8 costing and Feature 1 (Cost Variance Explainer) are unblocked. The remaining rows
   above still apply at their own due dates.
2. **Migrations are now established.** ✅ Resolved 2026-09-01. `prisma/migrations/` exists,
   baselined at `0_init` from the pre-existing `db push` schema, with
   `20260901101054_week2_item_prices_and_bom_batch` as the first real migration. **Do not use
   `prisma db push` on this project any more** — every schema change goes through
   `npx prisma migrate dev --name <change>`.

---

## Phase 1 — Foundation & Procurement (Weeks 1–4)

### Week 1 — Project Setup & Database Schema
- [x] Initialize Next.js 15 + TypeScript monorepo
- [~] Prisma schema: 22 tables covering the core domain — **not** costing or AI (see Pending schema work below)
- [x] Docker Compose: PostgreSQL + Redis
- [x] GitHub repo + GitHub Actions CI pipeline — typecheck, lint, `prisma validate` and
      `npm run build`. The build step was added 2026-09-18; before that CI never exercised a
      production build, which is how two production-only bugs reached main (see Week 2 note).
- [~] Auth with 5 roles — implemented as `ADMIN, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, BRANCH_MANAGER, VIEWER` (renamed from the plan's Admin/Accounting Approver/Warehouse Staff/Kitchen Supervisor/Branch Manager — intentional naming, matches `docs/overview.md`)
- [x] Login page + protected route middleware per role
- [x] Logout (topbar button, `components/dashboard/Topbar.tsx`)
- [x] Seed script (`prisma/seed.ts`)

**Deliverable status:** met — login, logout, role-based middleware, and the 22-table core schema are in place.

**Note (2026-07-11):** `middleware.ts` `ROLE_GUARDS` still referenced the pre-flattening
dashboard URLs (`/dashboard/procurement` etc.) after the routes moved to `/procurement/*`,
`/production/*`, etc. — the guards were silently dead, so a VIEWER typing a restricted URL
directly wasn't blocked at the middleware level (only hidden from the sidebar). Fixed to guard
the current flat paths; added `app/unauthorized/page.tsx` since the redirect target didn't
exist yet either.

**Note:** the original plan called for a separate Fastify API server; this was intentionally
dropped in favor of Next.js API routes only (see `docs/overview.md`).

### Week 2 — Item Master & Bill of Materials
- [x] Item Master CRUD (name, category, unit, reorder point) — `/admin/master`, four tabs
      (Materials, Finished Goods, Categories, Units). Finished goods, categories and units were
      in scope by necessity: a BOM can't reference anything without them.
- [x] Unit price per item with `effective_date` — `ItemPrice`, open-ended (no `endDate`), with
      optional `supplierId` and supplier→reference fallback on lookup
- [x] BOM module: finished goods with ingredient lines per batch weight — required adding
      `BOM.batchSize` + `batchUnitId`; without a denominator the lines couldn't be scaled
- [x] BOM scaled viewer (batch weight → auto-calculated quantities) — scaling runs server-side in
      `Decimal` via `?qty=`, reusable by Week 5 for production material requirements
- [x] BOM version history — every edit creates a new version; `@@unique([finishedGoodId, version])`
- [x] Seed real BOMs (Dinuguan 10kg/11 lines, Lechon Paksiw 10kg/9 lines, Bopis 8kg/14 lines)

**Deliverable status:** met. See `docs/2026-09-01-week2-item-master-and-bom.md`.

**Note (2026-09-01):** two pre-existing bugs were found and fixed while verifying this work, both
unrelated to Week 2 and both invisible in `next dev`:
1. `middleware.ts` imported `verifyToken` from `lib/auth.ts`, which also imports **bcryptjs** —
   forbidden in the Edge runtime. Every protected route 500'd under `next build && next start`.
   Split into `lib/jwt.ts` (Edge-safe) and `lib/auth.ts` (Node-only).
2. `eslint.config.mjs` had never worked — it was generated for `eslint-config-next` 15.5+ but the
   project pins 15.3.4, so `npm run lint` errored out in CI. Replaced with the `FlatCompat` bridge.

### Week 3 — Purchase Request & Purchase Order
- [x] Schema foundation — `ACCOUNTING` role, polymorphic `Approval`, `Notification` table,
      `POStatus` approval states, nullable `PurchaseOrder.supplierId`, inbox/FK indexes, and
      `pr_number_seq`/`po_number_seq` for race-free document numbers. Middleware `/procurement`
      guard split so accounting approves and procurement cannot.
      Migration `20260902113746_week3_procurement_workflow`.
- [x] PR form + status flow (Draft → Pending → Approved/Rejected) — list, form with live cost
      estimate, detail page, and the full lifecycle. Lines are auto-priced from `ItemPrice`
      when no cost is typed; `prNumber` comes from `pr_number_seq`. Requesters see only their
      own requests; accounting, procurement and admin see all. Each transition has its own
      endpoint so `middleware.ts` can authorise by path: `POST /api/purchase-requests/[id]/submit`
      (requester or ADMIN) and `POST /api/approvals` (accounting only). Nobody approves their
      own request, ADMIN included.
- [x] Accounting approver inbox — `/procurement/approvals`, guarded to ADMIN + ACCOUNTING,
      ordered by soonest `neededBy` (undated requests sort last). The decision is made on the
      detail page so the approver sees the lines before deciding; approve/reject writes an
      `Approval` row and flips the PR status in one transaction, and the detail page then shows
      who decided, when, and their remarks.
- [x] BullMQ notification job on PR submission — `lib/queue.ts` (producer) enqueues on submit;
      `worker/index.ts` runs as a **separate process** (`npm run worker`) and writes
      `Notification` rows via `NotificationService`. Approvers are notified, minus whoever
      raised the request. A Redis outage never fails the submit.
- [x] Auto-generate PO draft on PR approval — approving writes the `Approval` row, creates a
      `DRAFT` PurchaseOrder with its lines, and moves the request to `CONVERTED_TO_PO`, all in
      one transaction. `supplierId` is left null: a request never names a supplier, and
      choosing one is procurement's job. Lines carry the cost the approver actually saw.
- [x] PO form + approval — `/procurement/orders` list and detail, with a sourcing form on
      drafts (supplier, expected delivery, notes; saving re-prices every line against the
      chosen supplier). Procurement submits a sourced draft (`POST
      /api/purchase-orders/[id]/submit`, refused while `supplierId` is null), accounting
      approves or rejects through the same `POST /api/approvals` the requests use, and
      procurement marks an approved order sent. The submitter is recorded
      (`PurchaseOrder.submittedById`, migration `20261023055715_po_submitted_by`) so nobody
      approves their own submission, ADMIN included. Decisions are race-guarded in the UPDATE,
      and show on the order with who decided and why. The approvals inbox lists pending
      orders under pending requests.
- [x] PO PDF export — via `@react-pdf/renderer`, not Puppeteer (no Chromium binary; see
      change note). `GET /api/purchase-orders/[id]/pdf` renders an A4 document (header,
      supplier, line table, total, notes, approver and date, page numbers) for `APPROVED`
      and `SENT` orders only; any other status gets a 409. A "Download PDF" button on the
      order page opens it in a new tab. Rendered inline in the request — no queue.

**Note (2026-09-03):** four schema blockers found while planning Week 3 are now resolved —
there was no `ACCOUNTING` role, `POStatus` had no approval states, `Approval` was PR-only, and
`prNumber`/`poNumber` had no race-free generator. See `docs/2026-09-03-week3-procurement.md`
for the decisions and their rationale.

### Week 4 — Receiving Report & Stock Update
- [x] RR form linked to approved PO — `/procurement/receiving/new?po=<id>`, opened from
      **Receive delivery** on a `SENT` or `PARTIALLY_RECEIVED` order. Every PO line shows
      ordered, already received and outstanding; procurement enters received and rejected
      (accepted = received − rejected, never more than outstanding — extra goes under
      rejected). Saved as a `DRAFT` (`RR-000001`, from `rr_number_seq`) with its branch and
      counter; one open RR per order. List, detail and draft edit pages; whoever saves an
      edit becomes the counter, so the no-self-approval rule holds. No stock moves until
      approval. Migration `20261029065124_week4_receiving_report` adds `branchId` to
      `ReceivingReport` and `StockMovement` and links RR lines to PO lines.
- [x] Variance detection — measured against what was **outstanding** when the delivery was
      counted (stored per line as `expectedQuantity`, migration
      `20261029220219_rr_expected_quantity`), not the ordered quantity, so a split delivery's
      second report doesn't read as short. Each line splits into short / over-delivered /
      rejected with peso values, shown on the RR page, live in the form, and as a "Match" /
      "Variance · N lines" badge on the receiving list and the order page. A rejected quantity
      needs a line note. A flag, not a block — accounting decides on approval.
- [x] RR approval — procurement submits a draft (`POST /api/receiving-reports/[id]/submit`,
      re-checking the saved counts first); accounting approves or rejects through the shared
      `POST /api/approvals` (`referenceType: 'ReceivingReport'`), from a new "Receiving reports"
      section of the inbox showing value and variance. Nobody decides a count they made
      (`receivedById`), ADMIN included; rejecting needs a reason and is terminal. Accounting can
      now read `/procurement/receiving` but not record or edit. Shipped approving the status
      only; the next task added stock to the same transaction.
- [x] Inventory ledger entry + stock update on RR approval — approval is one transaction:
      lock the PO row (`SELECT … FOR UPDATE`), move the RR's status, write the `Approval` row,
      re-check that no PO line is now accepted beyond what was ordered, then per line with
      something accepted an `IN` `StockMovement` (quantity, branch, `unitCost`, reference = the
      RR) and an atomic `InventoryLevel` upsert-increment, and finally the PO to
      `PARTIALLY_RECEIVED` / `FULLY_RECEIVED` from everything accepted so far. Any failure rolls
      all of it back (409). New `StockMovement.unitCost` (migration
      `20261030034822_stock_movement_unit_cost`). The RR page shows what reached stock. Race,
      partial, all-rejected, rejection and cancelled-order cases verified.
- [x] Every movement writes to the ledger with its source document — `StockMovement.referenceType`
      / `referenceId` are now `NOT NULL` (migration
      `20261030060104_stock_movement_reference_required`), and quantities are signed (in +,
      out −) so the balance is `SUM(quantity)`. New **Stock Ledger** page (`/inventory/ledger`,
      every role): movements newest first, paged, filtered by material and branch in the URL,
      each linked to its source document for roles that can open it; with one material at one
      branch, a running balance (SQL window function) and a ✓ / ✗ check against
      `InventoryLevel`. The RR page's Stock card links into it.
- [x] Current stock dashboard — visual map view — **Stock Levels** (`/inventory/stock`, every
      role): one panel per branch, a tile per active material coloured 🔴 out (≤ 0) / 🟡 low
      (≤ reorder point) / 🟢 healthy / ⚪ no reorder point, grouped by category, with counts, a
      reorder-alerts list (red then yellow, with the shortfall), branch/status filters in the URL,
      and a popup per tile linking to its ledger — the slot for Week 10's Reorder Recommender.
      Refreshes every 30 s (`router.refresh()`); "last movement" comes from
      `InventoryLevel.updatedAt` so a refresh never scans the ledger. "Stockout risk" means out
      of stock until usage data exists (Week 6+).
- [x] BullMQ daily low-stock check job — two daily jobs at 06:00 Asia/Manila, scheduled by the
      worker at startup (`DAILY_JOBS` in `lib/queue.ts`, BullMQ job schedulers kept in Redis):
      `low-stock-check` sends one summary per procurement manager / admin built from the stock
      map's reorder alerts, and `stock-reconciliation` tells admins when any stock level
      disagrees with its ledger total. Once per person per day (date as `referenceId`);
      `npm run job -- <name>` runs either now. Rows only — nothing shows them yet.

**Week 4 complete (2026-11-07).**

**Note (2026-11-07):** the notification bell moves forward from Week 11. Three jobs (Week 3's
PR-submitted, and both Week 4 daily jobs) write `Notification` rows that nothing displays, so a
basic in-app bell (unread count, latest notifications, mark read) is built next, before Week 5.
Week 11 keeps email (Resend) and the escalation job, building on it. Done the same day, as
real-time push rather than polling — see Week 11 below.

**Note (2026-10-30):** three API gaps from Weeks 1–2 closed — `/api/auth/register` was public and
let the caller pick any role (now ADMIN-only); item-master and BOM writes had no role guard (now
ADMIN, plus PRODUCTION_MANAGER for BOMs, via method-aware `ROLE_GUARDS`); `includeInactive=false`
was read as true. See `docs/2026-10-30-api-guards.md`.

**Note (2026-08-17):** Scope revision to the stock dashboard, carried through to Week 10's
Reorder Recommender below — see `kitchenERP-sprint-v3.jsx` (Week 4 tasks/deliverable, Week 10
Feature 4, and the `ai_features` table). Build the Week 4 dashboard as the color-coded location
map from the start rather than a plain table, so the Week 10 AI recommendation can surface inline
on it (click a 🟡/🔴 tile → see the suggestion → "Create Purchase Order"). No new DB tables —
this reuses `InventoryLevel`/`Material` data already in the schema plus the planned `ai_insights`
table; it's a UI/UX decision, not an architecture change.

---

## Phase 2 — Production & Finished Goods (Weeks 5–8)

### Week 5 — Production Order Creation
- [x] Production Order form + BOM-derived material requirements — **form done 2026-11-08**
      (`docs/2026-11-07-week5-production-orders.md`): `/production/orders` list (status filter,
      paged), new, detail and edit pages for ADMIN + PRODUCTION_MANAGER. Finished good (active BOM
      only), batch weight (defaults to the BOM's batch size) × number of batches (1–100) =
      `plannedQty` in Decimal, production date (today or later, Manila), branch, notes. Saved as
      `DRAFT`, numbered `PRD-000001` (`prd_number_seq`); drafts editable, re-pinning the active
      BOM version on every save; a BOM whose unit differs from the finished good's is refused.
      `ProductionStatus` replaced with the full flow (migration
      `20261107073325_week5_production_orders`, table was empty). **Material requirements done
      2026-11-08** (`docs/2026-11-08-week5-material-requirements.md`): every ingredient per batch
      and in total, scaled in Decimal from the BOM (`scaleBomQuantities`), derived on read and
      never stored — "Materials required" on the order page (pinned version) and a live preview
      on the new / edit forms (active version, `GET /api/production-orders/requirements`).
- [x] Stock sufficiency check + shortage alerts — **stock check done 2026-11-08**
      (`docs/2026-11-08-week5-stock-sufficiency.md`): each requirement line shows on hand at the
      order's branch, committed (what other APPROVED / IN_PROGRESS orders there still need —
      stock only leaves on completion), available = on hand − committed, and a green "Enough" /
      red "Short X", on the order page (DRAFT through IN_PROGRESS) and in the form preview
      (`branchId` on `GET /api/production-orders/requirements`). Derived, nothing reserved;
      expected deliveries not counted. **Shortage alert done 2026-11-08**
      (`docs/2026-11-08-week5-shortage-alert.md`): a red banner above the requirements (order page
      and form preview) naming every short ingredient and amount, or a green "all in stock"; short
      rows tinted. On the order page (ADMIN / PRODUCTION_MANAGER, DRAFT through APPROVED),
      "Request missing materials" opens a new purchase request pre-filled with the shortfall
      (`/procurement/requests/new?productionOrder=<id>`), reviewed and saved as usual.
- [x] Production Order approval + status flow — **approval done 2026-11-08**
      (`docs/2026-11-08-week5-production-approval.md`): production submits a draft
      (`POST /api/production-orders/[id]/submit`; saved values re-checked, a superseded BOM pin
      refused, shortages warn only) → accounting approves or rejects through `POST /api/approvals`
      (`referenceType: 'ProductionOrder'`; not the submitter, ADMIN included; a reason to reject).
      New `ProductionOrder.submittedById` (migration `20261108122903_production_order_submitted_by`).
      Accounting can now read `/production/orders`; the approvals inbox has a Production orders
      section with a shortage badge. Notifications via the queue: submitted → approvers; decided →
      submitter; approved with shortages → procurement, linking to the pre-filled request.
      Also fixed: a line's shortage is capped at the order's own requirement. **Status flow done
      2026-11-08** (`docs/2026-11-08-week5-status-flow.md`): Start (`APPROVED → IN_PROGRESS`, shortages
      warn only) and Cancel (with a reason, from DRAFT / PENDING_APPROVAL / APPROVED — not once
      started) for production; every status change is logged in the new `ProductionStatusChange`
      table in the same transaction (migration `20261108133119_production_status_change`), which
      drives a Draft → Pending → Approved → In progress → Completed timeline on the order page.
      Completing a run (with stock) is Week 6.
- [x] Production schedule calendar view — **done 2026-11-08**
      (`docs/2026-11-08-week5-production-calendar.md`): `/production/schedule`, a Sunday-first
      month grid of production orders by production date (ADMIN, PRODUCTION_MANAGER, ACCOUNTING;
      sidebar "Production Schedule"). Status-coloured chips link to each order; day totals summed
      in Decimal per unit; branch filter and "show rejected & cancelled" in the URL; "+" on today
      and later days opens the new-order form with that date. One query over the visible weeks
      (capped at 500) using the new `ProductionOrder(plannedDate)` index (migration
      `20261108141128_production_order_planned_date_index`). No date library added.

**Week 5 complete (2026-11-08).**

### Week 6 — Production Execution & Basic Costing
- [x] Execution flow (In Progress → Completed) with stock deduction/addition — *Start (→ In Progress)
      was built in Week 5 Task 6.* **Completion report done 2026-11-09**
      (`docs/2026-11-09-week6-report-completion.md`): production reports an in-progress run done with
      its actual yield (`POST /api/production-orders/[id]/complete`, > 0 and ≤ 2 × planned) → new
      status `PENDING_COMPLETION`, recording `actualQty`, `completedAt` and the new `completedById`
      (migration `20261109054500_production_completion_pending`), logged through `transition()`.
      Decided: **stock moves only when accounting approves the completion** (like receiving), so a
      completion-pending run still counts as committed and nothing is deducted yet. **Sign-off and
      stock done 2026-11-09** (`docs/2026-11-09-week6-completion-approval.md`): accounting decides a
      reported completion through `POST /api/approvals` (`referenceType: 'ProductionCompletion'`; never
      whoever reported it). Approve → `COMPLETED` and, in one transaction, one `OUT` per ingredient of
      the pinned BOM at the planned quantity (stock may go negative; the approver is warned) and the
      actual yield into new lot-tracked finished-goods stock (`FinishedGoodLot` / `FinishedGoodLevel` /
      `FinishedGoodMovement`, migration `20261109083000_finished_good_stock`). Reject → back to
      `IN_PROGRESS` with a reason. Approval preview and "Stock moved" card on the order page, a
      Production completions section in the inbox, the new **Finished Goods** page, PRD links in the
      Stock Ledger, finished goods in the daily reconciliation, and notifications both ways.
- [x] Batch/expiry tracking on finished goods — *lot number (= the order number) and production date
      done 2026-11-09 with the sign-off.* **Expiry done 2026-11-09**
      (`docs/2026-11-09-week6-finished-goods-expiry.md`): `FinishedGood.shelfLifeHours` (1–720 h, set in
      Master Data); each lot's `expiresAt` = the moment its run was reported done + the shelf life,
      stored at approval (migration `20261109150000_finished_good_expiry`); approval refused while
      the finished good has no shelf life. Finished Goods lists lots soonest to expire first with an
      Expires column and an Expired badge. The 24/48 h warnings are Week 7.
- [x] Actual vs planned yield — **done 2026-11-09** with the completion report: "9.6 kg of 10 kg planned ·
      −0.4 kg (96%)" on the order page, computed in Decimal; the timeline shows the yield reported.
- [x] Costing: batch cost, cost/kg, variance — **done 2026-11-09**
      (`docs/2026-11-09-week6-production-costing.md`): the pinned BOM at the deducted quantities × the
      reference `ItemPrice` in force on the date — planned on the production date, batch cost on the
      day it was produced; cost/kg = batch cost ÷ actual yield; variance = batch cost − planned
      cost/kg × actual yield. An estimate on open orders, the figures approving would record while a
      completion waits, and **recorded at approval** (new `ProductionOrder.plannedCost`, `actualCost`,
      `costPerUnit`, `costVariance`, migration `20261109120000_production_costing`; prices on the
      ingredient `OUT` rows and cost/kg on the lot's `IN`), never recomputed. A missing price blocks
      approval. Costing card on the order page, cost line in the approval preview, unit cost in the
      inbox, unit cost and value on Finished Goods. Also fixed: `formatPeso` rounded half-centavos
      down (float); it now rounds on the digits.
- [x] Accounting approval of completion — **done 2026-11-09** with the stock movements (see the first item).

**Week 6 complete (2026-11-09).**

### Week 7 — Conversion, Write-off & Expiry
- [x] Conversion order + costing — **done 2026-11-12** (`docs/2026-11-12-week7-conversion-orders.md`),
      covering the roadmap's "Conversion order…", "COSTING: record conversion cost…" and "Conversion
      approval by accounting". Lechon is a finished good, roasted through ordinary production orders
      (its master data and BOM were entered through the app). A BOM now has a **kind**: Lechon Paksiw
      keeps its production recipe and gains a **conversion** recipe (Conversion v1: 6 kg Lechon + the
      added ingredients per 10 kg); versions are numbered per kind and production planning only sees
      production recipes. There is no BOM editor — conversion recipes go in through `POST /api/boms`.
      Production → **Conversions**: production records a conversion already done (recipe, branch, kg
      used, kg made — no draft), with a live preview of the source lots soonest-to-expire first
      (expired lots skipped), the added ingredients scaled by kg used ÷ 6, the cost and the output lot;
      it goes straight to accounting as `CNV-000001`. Submit checks enough unexpired source is on hand
      at the branch, less what other pending conversions have claimed. Accounting approves or rejects
      through `POST /api/approvals` (`referenceType: 'ConversionOrder'`; never whoever recorded it;
      reason to reject; rejection is final — production records it again). Approval is one
      transaction: the source lots are locked and re-planned (short → 409), taken out at their recorded
      cost, the added ingredients go out at reference prices on the conversion date (may go negative),
      the output comes in as lot `CNV-…` expiring its shelf life after the conversion, and the source
      cost, conversion cost and cost per kg are recorded. Inbox section, Stock moved card,
      notifications both ways, CNV links on Finished Goods and the Stock Ledger. Migration
      `20261112090000_conversion_orders`.
- [x] Write-off workflow + costing — **done 2026-11-12** (`docs/2026-11-12-week7-write-offs.md`), covering the
      roadmap's "Write-off workflow…", "COSTING: write-off cost…" and "Write-off approval by accounting".
      Finished-goods lots only (raw-material write-offs come with stock adjustments). A **Write off** button
      on each lot of Finished Goods (ADMIN, PRODUCTION_MANAGER) opens a form pre-filled from the lot: quantity
      (part of a lot allowed), reason (Expired · Spoiled · Damaged · Failed quality · Other — a note required
      for Other; Expired pre-selected on an expired lot), notes. Recording submits it (`WO-000001`, no draft);
      the quantity must not exceed what the lot holds less other pending write-offs of it, and conversions now
      count pending write-offs of unexpired lots as claimed. Accounting approves or rejects through
      `POST /api/approvals` (`referenceType: 'WriteOff'`; never whoever recorded it; reason to reject; rejection
      final). Approval is one transaction: the lot is locked and rechecked (short → 409), one `WASTE` movement
      takes the quantity out at the lot's recorded cost, and `unitCost` / `totalCost` are recorded.
      **Inventory → Write-offs** lists them with the peso value written off (approved) and value per row, with
      status and reason filters; the detail page has the approval preview, Approve / Reject, the decision and
      a Stock moved card. Inbox section, notifications both ways, "N kg pending write-off" on Finished Goods
      lots. Migration `20261112150000_write_offs`.
- [x] Expiry tracking (24/48h flags) — **done 2026-11-12** (`docs/2026-11-12-week7-expiry-flags.md`). Each lot is
      **Expired**, **within 24 h** (use or convert today), **within 48 h**, or fine — worked out on every read
      against one clock (`expiryFlag` in `lib/dates.ts`), nothing stored. Finished Goods shows the badge
      ("Expires in 9 h") with tinted rows and chips ("1 expired · 1 within 24 h · 1 within 48 h") that filter
      the lots (`?expiry=`); the conversion form's source lots, the write-off form and the write-off page show
      the same badge. A new daily job, `expiry-check` (06:00 Manila), sends each production manager and admin
      one summary of the lots to sell, convert or write off, most urgent first, with the value at cost — once
      per person per day, nothing when nothing is flagged; `npm run job -- expiry-check` runs it now. Fixed
      thresholds of 24 / 48 h for every product, so Lechon (48 h shelf life) is "within 48 h" from roasting.
      No schema change.
- [x] End-of-day reconciliation — **done 2026-11-13** (`docs/2026-11-13-week7-end-of-day.md`). **Inventory → End of
      Day** (every role): one Manila business day of finished goods per good and branch, from the ledger alone —
      opening, produced, converted in, converted out, written off, distributed (transfers, from Week 8), closing —
      in kg and at each lot's recorded cost, with a value-at-cost totals row. A movement counts on the day
      accounting approved it. A Check column proves opening + the day's flows = closing (a ledger movement that
      fits no flow shows "Unrecognised") and, for today, that closing = what the stock levels hold ("Stock
      differs"). ‹ › and a date picker move between days; a branch filter. Below it, the documents behind the
      figures — PRD / CNV / WO with quantity, lots and value, linked for admin, production and accounting. A new
      daily job, `end-of-day-summary` (21:00 Manila), sends each production manager, accountant and admin the
      day's figures and closing value — once per person per day, nothing on a day with no movement; the bell
      opens that day. Books only: no physical count (with the stock-adjustment follow-up). No schema change.

### Week 8 — Branch Distribution & Costing Dashboard
- [x] Branch management — **done 2026-11-13** (`docs/2026-11-13-week8-branch-management.md`). Master Data → **Branches**
      (ADMIN): every branch with code, name, type, address, phone, manager and status. A branch gains a unique
      **code** (2–10 letters/digits, fixed once created; Main Commissary is `MAIN`), a **type** — Commissary (supplies
      the others) or Outlet; every branch cooks, so no form is restricted by type — a phone, and one **manager**
      (`Branch.managerId`, unique: one manager per branch, one branch per manager; choosing a manager of another
      branch moves them); names are unique ignoring case. New / Edit popup; `GET/POST /api/branches`,
      `PATCH /api/branches/[id]`. **Deactivate** (never delete) is refused while the branch holds stock or has open
      production orders, receiving reports, conversions or write-offs — inventory pages list active branches only,
      so its stock would vanish — and for the last active commissary (rows locked; race-tested); the message names
      what to clear. Reactivate any time. Migration `20261113100000_branch_profiles`.
- [x] Transfer Order + approval + variance logging — **done 2026-11-14**: Transfer Order
      (`docs/2026-11-14-week8-transfer-orders.md`), approval / dispatch / receipt (Task 3) and variance (Task 4). **Inventory → Transfers** (ADMIN, PRODUCTION_MANAGER, ACCOUNTING; a BRANCH_MANAGER sees only transfers to
      or from the branch they manage, read from `Branch.managerId`): the kitchen records what it sends from an
      active **commissary** to another active branch — one line per finished good, quantity — and saving submits it
      to accounting as `TRF-000001` (`trf_number_seq`, no draft). The form shows, live, what the sender can send
      (unexpired on hand − pending conversions, write-offs of unexpired lots and other transfers), the lots each line
      would take **soonest expiry first, never expired**, and their value at lot cost; over-asking is refused. Detail
      page with the same plan while pending; list filters by status and branch. **No stock moves yet** — Task 3
      takes it out of the sender on approval and into the receiver on receipt, as `TRANSFER` movements End of Day
      counts as Distributed. Conversions now count pending transfers as claimed; open transfers block branch
      deactivation. The unused Week 1 material `StockTransfer` / `StockTransferItem` were reshaped for finished goods
      (migration `20261114090000_transfer_orders`). **Approval and receipt done 2026-11-14**
      (`docs/2026-11-14-week8-transfer-approval-receipt.md`): accounting decides through `POST /api/approvals`
      (`referenceType: 'StockTransfer'`; never whoever recorded it; reason to reject; rejection final). **Approving
      dispatches**, in one transaction: each line's lots at the sender are locked and re-planned soonest expiry first
      (expired skipped) — any line short refuses it (409) — and leave as `TRANSFER −` movements at the lot's cost. The
      transfer is then **in transit**; the receiving branch's **manager** (`Branch.managerId`) **or an admin** confirms
      receipt (`POST /api/transfers/[id]/receive`) and the same lots — number, expiry, cost — arrive as `TRANSFER +`
      (counted per lot since Task 4, below). `StockTransfer.receivedById` / `receivedAt` (migration
      `20261114150000_transfer_receipt`). Inbox section, Approve / Reject and Confirm received on the detail page, a
      Stock moved card (out / in transit / in), notifications (submitted → approvers; approved → recorder and the
      receiving manager; rejected / received → recorder), TRF numbers and links on End of Day and in the bell.
      **Variance done 2026-11-14** (`docs/2026-11-14-week8-transfer-variance.md`): the receiving branch **counts each
      dispatched lot** — Received starts at what was sent — and only what arrived joins its stock (a lot counted 0
      gets no movement; more than was sent is refused as a dispatch miscount). Anything short needs a reason
      (Damaged / spilled, Spoiled, Missing, Other — a note for Other) and is **lost in transit**: no movement, on
      neither branch's books, valued at each lot's cost and stored on the transfer (`varianceValue`,
      `varianceReason`, `varianceNotes`; migration `20261114200000_transfer_variance`) in the receipt's transaction.
      Logged, not approved. A **Lost in transit** card on the transfer (per lot sent / received / short / value),
      a **Short ₱X** badge, an **Arrived short** filter and a lost-in-transit total on the list; the recorder's
      received notification names the shortfall and accounting + admins get `TRANSFER_VARIANCE`.
- [x] Each branch has own real-time inventory view — **done 2026-11-17** (`docs/2026-11-17-week8-branch-inventory.md`).
      **Inventory → Branch Inventory**: a card per active branch, and one page per branch at
      `/inventory/branches/[code]` — headline tiles (finished goods value, lots expired / expiring within 48 h, raw
      materials out / low, transfers arriving), finished goods by good with lots soonest expiry first, transfers in
      transit to it (value at lot cost; **Confirm what arrived** for its manager or an admin) and awaiting approval
      from or to it, its raw-material stock map, and links to Finished Goods, End of Day, Stock Levels, Stock Ledger
      and Transfers filtered to it. Every role sees every branch except a BRANCH_MANAGER — only the branch in
      `Branch.managerId`; anything else is "not found" and lands them on their own. **Live**: the services publish
      the branch ids on Redis `inventory:changed` after every stock-moving commit (receiving, production completion,
      conversion, write-off, transfer recorded / decided / received); `GET /api/inventory/stream` (SSE, same access
      rule) tells open pages, which re-render about 1 s later; plus a 2-minute refresh for expiry badges and on
      returning to the tab. No schema change.
- [x] Costing dashboard — **done 2026-11-17** (`docs/2026-11-17-week8-costing-dashboard.md`). **Costing → Costing
      Dashboard** (`/costing`; ADMIN, ACCOUNTING, PRODUCTION_MANAGER, VIEWER), over the last 4 / 12 / 26 / 52 weeks
      (Monday–Sunday, Manila): tiles for this week against last — production cost (batches + ingredients added in
      conversions), batches completed, lost (write-offs + transfer shortfall) and lost as % of production cost; a
      weekly **production cost** chart and a **lost** chart on the same weeks, with a weekly table (write-offs by
      reason, transfer shortfall, % of cost, range total); **cost per finished good** — one small chart per good of
      the weekly weighted cost per unit (conversion output at source + added cost); the 10 **most expensive
      batches** with cost per unit and variance vs plan. Figures are the costs recorded at sign-off, dated by when
      it happened (lot production date; write-off recorded; transfer received) and counted once approved; a note
      says what in the range still awaits approval. Charts are server-rendered SVG — no chart library. No schema
      change.

**Deliverable status:** met — goods go to branches (transfer, approval, receipt, variance), each branch has its own
live inventory page, and management opens the costing dashboard to see this week's production cost, the most
expensive batches and what was lost to write-offs and transfers.

---

## Phase 3 — KitchenAI + Reports + Deploy (Weeks 9–12)

### Week 9 — KitchenAI Core Intelligence
- [x] Claude API integration (Anthropic SDK) — **done 2026-11-18** (`docs/2026-11-18-week9-claude-api-integration.md`).
      `@anthropic-ai/sdk`; **Claude Sonnet 5.5** for every feature (the owner's choice), effort set per feature.
      `AiService.complete()` is the one door to Claude: the monthly budget (`AI_MONTHLY_BUDGET_USD`, default $20,
      under the Console workspace's hard spend limit), the call with the server-side refusal fallback, `stop_reason`
      before content, SDK errors as messages, and an **`AiCall`** row for every call — tokens, estimated USD cost,
      outcome, time (migration `20261118090000_ai_calls`, 30 models). A shared base system prompt (Lydia's Lechon
      context, ₱, Manila time, no invented figures, reply in the user's language). **Admin → AI Settings**: key set
      or not (never shown), models, spend vs budget, per feature, the latest 20 calls, and **Test connection**
      (`POST /api/ai/test`). `ANTHROPIC_API_KEY` is optional — without it AI features say "not set up". **Not yet
      run against a real key** (the owner postponed buying credits); every no-key path is verified.
      *Update 2026-11-18:* first real-key run confirmed ($5 credits, dev key in `.env`, budget set to $4).
- [x] Cost Variance Explainer (Feature 1) — **done 2026-11-19** (`docs/2026-11-19-week9-cost-variance-explainer.md`).
      A "Why this batch cost what it did" card on every completed production order: cost per kg against the
      previous batch of the same good (or its plan, for the first), split exactly into ingredient prices and
      usage / yield, each ingredient's part — all Decimal in `CostVarianceService` — and **Claude's explanation**
      of those figures (Sonnet 5.5, effort low, about $0.006). Approving a completion queues `cost-variance-explain`
      on a new **`ai` queue** (second BullMQ worker, 3 attempts for recoverable failures); the page re-checks every
      5 s while it is written. "Explain this batch" / "Try again" (`POST /api/ai/cost-variance`). Stored in the new
      **`AiInsight`** table (the plan's `ai_insights`, migration `20261118150000_ai_insights`, 31 models) with the
      facts and prompt behind it.
- [~] Natural Language Query + 6 read functions — **query done 2026-11-19** (`docs/2026-11-19-week9-nl-query.md`);
      1 of the 6 named read functions. An **"Ask KitchenAI" card on the Dashboard** (ADMIN, ACCOUNTING,
      PRODUCTION_MANAGER): questions in English / Filipino / Taglish answered from real data, follow-ups (the page
      sends the last 6 messages), "Looked up: …" and the cost under each answer. **Our own tool loop**
      (`AiService.converse()`, at most 5 rounds, each one budget-checked and recorded as an `ASSISTANT` `AiCall`,
      prompt caching). Two tools: **`get_production_costs`** (the Costing dashboard's figures in Decimal, any period)
      and **`run_query`** — Claude writes one read-only SELECT, run through the Postgres role **`kitchen_ai_reader`**
      (migration `20261119100000_ai_reader_role`: SELECT on 27 tables, on `User` only id / name / role / branchId /
      createdAt; no AI or notification tables; read-only, 5 s, 200 rows), shown under "How I got this". Optional
      `AI_DATABASE_URL`. The other five named functions are covered by `run_query` for now; the grants are not per
      branch, so branch and procurement roles wait for row-level security. `POST /api/ai/assistant`.
      *Decision 2026-11-20:* the other five named functions are **skipped** — `run_query` answers any question
      from the data, which is what the owner wants from the assistant; fixed per-topic functions (like
      `get_production_costs`) would only be worth adding to give branch / procurement managers a scoped assistant.
- [x] AI write actions — **done 2026-11-20** (`docs/2026-11-20-week9-ai-write-actions.md`). Built as
      **`draft_purchase_request`** and **`draft_production_order`** (ADMIN, PRODUCTION_MANAGER): Claude only drafts.
      The server matches the names said ("pork belly", "Bopis"; ambiguous → Claude asks), checks the unit, prices at
      the reference price / takes the recipe's batch size at Main Commissary under Create's own rules, and stores the
      draft on the question's `AiQuery` row. A panel under the answer shows it — a production order with its
      ingredient shortages — with **Confirm / Cancel** (`POST /api/ai/assistant/actions/[id]`): only the asker, once,
      within 24 h; Confirm creates a **DRAFT** document through the normal service as that user, who submits it for
      approval as usual. Migration `20261120150000_ai_actions` (action columns on `AiQuery`, still 32 models).
- [x] AI query log table (incl. action type, confirmed/cancelled, created document id) — **done 2026-11-20**
      (`docs/2026-11-20-week9-ai-query-log.md`; action columns with the write actions above). **`AiQuery`**
      (migration `20261120090000_ai_query_log`, 32 models): every assistant question, PENDING → ANSWERED / FAILED,
      the answer or the error the user saw, each lookup in order (tool, Claude's input, SQL, row count, error — never
      the rows), a conversation id the server issues and the card sends back. `AiCall.aiQueryId` groups a question's
      rounds; rounds and cost are summed from them. A log that cannot be written never blocks the answer. **Admin →
      AI Settings → Assistant questions** (`/admin/ai/questions`, ADMIN): 50 per page, filter by who asked, one
      conversation in order, each question expandable, and any draft with its outcome and document. Not readable by
      `kitchen_ai_reader`. Tested by Claude at the owner's request.
- [x] The assistant plans at the kitchen you name — **done 2026-11-20** (`docs/2026-11-20-week9-ai-kitchen-choice.md`,
      Task 7). There are several central kitchens and outlets never cook (owner, 2026-11-20).
      `draft_production_order` takes an optional `kitchen` matched among active commissaries:
      - one kitchen and none named → that kitchen
      - several → Claude asks
      - an outlet named → refused
      The panel shows "Kitchen: …". `findMainKitchen()` was removed. Next in the multi-kitchen plan: kitchens-only
      production / conversion / receiving, returns from outlets, and the branch stock request.
- [~] Streaming NL query UI — **skipped by owner decision (2026-11-20)**: a nice-to-have. Answers take about 3 s
      (1–2 rounds, mostly the lookup; 80–240 output tokens) and the card already shows "Thinking…" and blocks a
      second question, so streaming would only change how the wait feels. Revisit if the assistant feels slow in
      daily use; the useful part would be progress lines ("Looking up…") as each tool is called, more than
      word-by-word text.

### Multi-kitchen operations (owner, 2026-11-20)
Several central kitchens; outlets never cook, hold no raw materials, order from any kitchen and send unsold goods back.
- [x] The assistant plans at the kitchen you name — **done 2026-11-20** (Week 9 Task 7, above).
- [x] Kitchens only — **done 2026-11-20** (`docs/2026-11-20-week9-kitchens-only.md`, Week 9 Task 8).
      - Production orders, conversions and receiving reports must be at an active commissary. The services refuse
        an outlet, which covers the API, edits, receiving's re-checks and the assistant's Confirm.
      - The forms list kitchens only (`findActiveKitchens()`) and label the field Kitchen.
      - Reverses Week 8 B6 for those three. No data was at an outlet.
- [x] Returns — **done 2026-11-21** (`docs/2026-11-21-week9-returns.md`, Week 9 Task 9). A `StockTransfer` of kind
      **RETURN**, numbered `RTN-000001`:
      - The outlet's Branch Manager (or an admin) sends unsold goods to any kitchen.
      - No approval: the lots leave at once, soonest expiry first.
      - Production counts what arrived, with lost in transit as for a delivery.
      - Lots keep their number, expiry and cost, so the kitchen can convert them.
      Migration `20261121090000_transfer_returns`.
- [x] Branch stock request — **done 2026-11-21** (`docs/2026-11-21-week9-stock-requests.md`, Week 9 Task 10).
      `STR-000001`: an outlet's manager asks any kitchen for goods by a day. Due by `STOCK_REQUEST_CUTOFF` (15:00) the
      day before; later ones are flagged Late. There is no approval.
      - The kitchen's **Demand** board totals each good per day, with batches and Plan production pre-filled.
      - The kitchen plans (a note when it cuts) or declines (a reason).
      - **Send the delivery** pre-fills a linked transfer. Its receipt marks the request Fulfilled or Partly fulfilled,
        and a rejected delivery can be sent again.
      Migration `20261121120000_stock_requests` (34 models). The multi-kitchen plan is complete.

### Week 10 — KitchenAI Predictive Features
Plan (owner, 2026-11-21, "do all recommend"), one task and PR each:
1. history data, plus outlet daily sales
2. F3 Waste Pattern Detector, with a shared AI badge and Regenerate
3. F6 Supplier Performance
4. F4 Reorder Recommender (also: the stock map stops showing outlets' raw materials)
5. F5 Demand Forecaster, with the Holiday table
6. F7 Decision Simulator
7. consistency sweep

- [x] History data + outlet daily sales — **done 2026-11-23** (`docs/2026-11-22-week10-history-data.md`, Task 1).
      - **`npm run seed:history`** (`prisma/history/`): 90 days ending yesterday, about 45 s, through the app's own
        ledger writes. It covers purchasing (PR → PO → RR), outlet stock requests, production runs (costed, with lots),
        deliveries, daily sales, returns, conversions and write-offs.
      - Two more kitchens (Pasig, Las Piñas), three outlets (Cubao, Makati, Alabang), history staff
        (`@history.kitchen.com`) and two more suppliers.
      - Built-in patterns are the answer key for F3–F6. `--clean` removes exactly what it added and refuses if your
        data depends on it.
      - **Daily Sales** (`SLS-000001`): an outlet's manager records what sold at closing. No approval; the goods leave
        soonest expiry first; takings, cost of goods and margin; End of Day gains **Sold**. Migration
        `20261122120000_outlet_sales` (35 models; readable by `kitchen_ai_reader`). Until now sold goods stayed on the
        outlet's books.
- [x] Waste Pattern Detector (weekly BullMQ job) — **done 2026-11-23** (`docs/2026-11-23-week10-waste-pattern-detector.md`, Task 2).
      - **Dashboard → KitchenAI insights → Waste — last 30 days** (ADMIN, ACCOUNTING, PRODUCTION_MANAGER, VIEWER). The
        system works out lost against produced, per branch and good by reason, the waste rate, routes losing goods in
        transit, conversions recovered, and the change on the previous 30 days.
      - **Claude** (structured output, Sonnet 5.5 effort low, about $0.023 a report) returns up to 5 findings, each with
        what to do and the rows it rests on, shown beside it. Every number it quotes was checked to be in the facts. It
        found every built-in pattern of the history data.
      - One report per ISO week (insight `WASTE_PATTERN` / `'Week'` / `'2026-W48'`). **`waste-pattern-weekly`**
        (Mondays 06:00) on the `ai` queue (`AI_SCHEDULED_JOBS`), plus Generate / Regenerate.
      - Migration `20261123090000_ai_waste_pattern`.
- [x] Reorder Recommender — surfaces inline on the Week 4 stock map — **done 2026-11-23** (`docs/2026-11-23-week10-reorder-recommender.md`, Task 4).
      - **A 🔴/🟡 tile's popup** (Stock Levels, a kitchen's Branch Inventory page): "Order 16 kg by Nov 23 (today)", when
        it runs short, and a warning when even today is too late. Also the working: daily use (30 days), supplier and
        lead time (Task 3), expected use over lead time + 7 days' cover, + reorder point − on hand − on order.
      - **Worked out by the system:** expected use is summed day by day (the larger of the average and that day's
        scheduled runs), so a big run counts. On order means open requests and orders whose notes name the kitchen;
        purchase requests now name their kitchen (below).
      - **Create purchase request →** opens the form pre-filled (`?reorder=`); saving makes a DRAFT for the usual
        approval. **Why this order** (AI badge): Explain / Regenerate, about $0.0055. The panel says when the figures
        have moved since the text was written.
      - The alerts table gains **Recommended order**.
      - **Fix (owner, Task 1):** the stock map, Branch Inventory and the daily low-stock summary cover kitchens only.
        That removed 57 outlet "Out of stock" alerts; outlets show "Raw materials: None held".
      - **Deliver to (4.5, owner 2026-11-23):** a purchase request names the kitchen the materials are for
        (required). The purchase order and its PDF carry it, receiving starts on it, the assistant's draft asks for it,
        and the Reorder Recommender counts what is on order per kitchen from it. Old documents were backfilled from
        their deliveries and notes.
      - Migrations `20261123150000_reorder_recommendation` (enum values only) and `20261123160000_purchase_deliver_to`.
- [x] Demand Forecaster — **done 2026-11-23** (`docs/2026-11-23-week10-demand-forecaster.md`, Task 5).
      - **Production → Plan** (new): one kitchen, one day (tomorrow by default, up to 14 days ahead).
      - **Per good, worked out by the system:** the requests (or, while they are open, the usual amount for that
        weekday over 8 weeks, holidays left out), − stock still good, ÷ the kitchen's yield (Las Piñas Bopis 90.7 %),
        − runs already planned, giving batches. **Plan production →** opens the order form pre-filled.
      - Also on the page: the weekday profile, the day's holiday badge, and how past holidays went (All Saints' and
        All Souls' Day ×1.8 for Lechon).
      - **About this plan** (AI badge): Explain / Regenerate, about a cent; Claude may advise an extra batch on a
        holiday, as advice.
      - **Master Data → Holidays** (new, ADMIN): the 2026 Philippine regular and special non-working days pre-filled.
        Add Eid'l Fitr / Eid'l Adha when proclaimed, 2027, and your own days.
      - Migration `20261123180000_holidays_demand_forecast` (`Holiday`, 36 models).
- [x] Supplier Performance Analyzer (monthly BullMQ job) — **done 2026-11-23** (`docs/2026-11-23-week10-supplier-performance.md`, Task 3).
      - **Dashboard → KitchenAI insights → Suppliers — <month>** (ADMIN, ACCOUNTING, PROCUREMENT_MANAGER, VIEWER), with
        a month picker and a supplier filter.
      - **Per supplier, worked out by the system:** short deliveries and their value, rejected, late orders against
        the promised date, measured against promised lead time, and unfilled orders.
      - **Flags set by a rule:** short or late on at least 3 deliveries / orders that are at least 25 % of them. The
        plan's "or 25 % of lines" flagged everyone; the threshold is still the owner's call.
      - **Claude's review** (about $0.018): it flagged Nueva Ecija short on onions and Divisoria late; every number it
        quoted was in the facts.
      - **`supplier-performance-monthly`** on the 1st at 06:00.
      - **Master Data → Suppliers:** promised lead time (new `Supplier.leadTimeDays`), measured lead time, and the one
        reorders use. Measured if there are 3+ orders in 180 days, else promised, else 2 days (`SupplierService.leadTimes`,
        for F4).
      - Migration `20261123120000_supplier_performance`.
- [x] Decision Simulator — what-if batch plan vs live BOM/stock/prices — **done 2026-11-23** (`docs/2026-11-23-week10-decision-simulator.md`, Task 6).
      - **Production → Plan → Simulate a run** (linked from Costing): goods and batches, starting from the plan's.
      - **Worked out exactly as a real order:**
        - per ingredient: need, free (on hand − approved runs), short, stock after against the reorder point;
        - per good: cost at the day's prices, cost per kg planned and per kg out (with the kitchen's yield), and the
          most batches the stock allows.
      - **Create order →** opens the order form pre-filled. Nothing is written.
      - **Simulate and ask KitchenAI** (about $0.007, synchronous, not stored): explains and recommends one adjustment,
        e.g. "cut Dinuguan to 6 batches or order the 6 kg of Pork Belly first".
      - `POST /api/production/simulate`; migration `20261123200000_decision_simulator` (enum value only).
- [x] AI badge + Regenerate button on all AI insights — **done 2026-11-23** (built in Task 2, swept in Task 7,
      `docs/2026-11-23-week10-consistency-sweep.md`).
      - `AiBadge` and `AiInsightPanel` (every state, including "regenerating" with the earlier text kept and
        "regenerate failed").
      - **One endpoint**, `POST /api/ai/insights`, with a registry per insight type; it replaced `/api/ai/cost-variance`.
      - Every stored insight (Features 1, 3, 4, 5, 6) has Regenerate. The assistant's answers and drafts (Feature 2)
        and the simulator's explanation (Feature 7) carry the badge. They are not stored, so asking again is their
        "regenerate".
- [x] Head-office dashboard (Week 10 deliverable) — **done 2026-11-23** (Task 7).
      - **KitchenAI insights:** a tile per feature the role may use, 1–7, each a live headline from the system and a
        link (latest run's cost change, waste lost, what to reorder first, tomorrow's batches per kitchen, flagged
        suppliers, the simulator), then the waste and supplier reports in full.
      - **The stat cards are live** (they were placeholders since Week 1): purchase requests to approve, production
        runs today, finished-goods lots to use first, raw materials to reorder. None for a branch manager.
      - **AI Settings:** failed calls and the average cost a call, per feature.
**Week 10 complete (2026-11-23).** Next: Week 11, Approvals Hub & Reports.

**Note (2026-08-17):** KitchenAI goes from 6 features to 7 — see `kitchenERP-sprint-v3.jsx`.
Two additions, both to the AI layer:
1. **Write actions** (Week 9) — the NL query assistant gets 2 action functions on top of its 6
   read functions, so it can draft documents rather than only answer questions. Every write is
   confirm-before-execute: Claude returns a filled draft, the user confirms, and the document is
   created under that user's identity and enters the normal approval flow. Nothing auto-executes
   and no approval step is bypassed. This is also what makes the "Create Purchase Order" button
   on the Week 4 stock map work end to end.
2. **Decision Simulator** (Week 10, Feature 7) — what-if production planning against live BOM,
   stock and price data. Read-only; writes nothing to inventory. Depends on Weeks 5–8 (BOM,
   costing) being complete.

No new tables beyond the already-planned AI ones; `ai_query_log` gains `action_type`,
`confirmed`, and `created_document_id` for write-action audit. Workflow gamification and 3D
were considered and deliberately dropped.

### Week 11 — Approvals Hub & Reports
Plan (owner, 2026-11-23, "do all recommends"), one task and PR each:
1. unified approvals inbox + one-click approve / reject
2. email via Resend (an `email` queue, `EmailLog`, `User.notificationEmail`), plus the missing PO / RR submitted and
   PR / PO / RR decided notifications
3. escalation: hourly sweep, a reminder digest to the approvers every 24 h an item waits (07:00–21:00 Manila)
4. reports engine + Production Summary and Cost per Batch (Excel + PDF, on demand — Excel replaced CSV, owner 2026-11-23)
5. Inventory Movement, Procurement, Waste & Write-off
6. end-of-day branch snapshot, attached to the 21:00 job
7. "Email this report" and the Monday 07:00 weekly summary to ADMIN + ACCOUNTING

- [x] Unified approvals inbox + one-click approve / reject — **Task 1, 2026-11-23**
      (`docs/2026-11-23-week11-approvals-inbox.md`):
      - **One queue** at Overview → Approvals: every pending purchase request, purchase order, receiving report,
        production plan and completion, conversion, write-off and transfer, oldest first, with how long each has
        waited (red past 24 h), filter chips per type and "Over 24 h", and the same badges as before.
      - **Decided in place:** Approve in one click; Reject with the reason typed in the row. Your own documents show
        no buttons. A refusal (decided meanwhile, stock moved, price missing) shows on the row.
      - **`submittedAt`** on purchase requests, orders and receiving reports (migration `20261123220000`); production
        uses its status log.
      - **Fix:** two approvers approving the same purchase request at once created two purchase orders; the
        decision now moves the status first with `PENDING_APPROVAL` in the `WHERE` (the second gets 409).
- [x] Notification bell + email (Resend) — **bell done 2026-11-07**, pulled forward
      (`docs/2026-11-07-notification-bell.md`): unread badge and latest 15 in the top bar,
      pushed live (Redis pub/sub → Server-Sent Events → `EventSource`), mark one / all read.
      **Email: Task 2, 2026-11-23** (`docs/2026-11-23-week11-email-resend.md`):
      - Approval requests, decisions and the end-of-day summary are also emailed, through Resend (plain `fetch`), from
        a separate `email` queue (2 a second, 3 attempts, idempotent per notification). The bell never waits for it.
      - Only to `User.notificationEmail` (new), never the login email. Admin → Email sets it per user, shows whether
        Resend is set up, sends a test, and lists the latest 50 emails from `EmailLog` (new): sent, skipped, failed.
      - Without `RESEND_API_KEY` every email is logged SKIPPED and nothing else changes.
      - New notifications: a purchase order or receiving report waiting for approval (to the approvers), and a
        purchase request, order or receiving report decided (to whoever submitted it) — they told nobody before.
- [x] Escalation job (24h+ pending) — **Task 3, 2026-11-23** (`docs/2026-11-23-week11-escalation.md`):
      - `approval-escalation`, hourly 07:00–21:00 Manila (no reminders at night): anything in the approvals inbox
        waiting 24 h or more is reminded to each approver who did not submit it — at 24 h, again at 48 h, 72 h…
      - One `APPROVAL_OVERDUE` digest per approver per run (oldest first, up to 5 named), in the bell and by email;
        it opens the inbox on "Over 24 h".
      - `ApprovalReminder` (new) claims each (approver, document, step) under a unique key, so no reminder goes
        twice even if runs overlap. Waiting time and the list are the inbox's own.
- [x] 5 reports with Excel/PDF export (CSV in the plan; the owner chose Excel instead, 2026-11-23) — **Tasks 4–5, 2026-11-23** (`docs/2026-11-23-week11-reports-engine.md`): the reports
      engine (one DTO → page, Excel, PDF; periods; roles; kitchen filter) and the first two:
      - **Production Summary:** production cost, batches, over plan, conversions, awaiting sign-off; by product, by
        kitchen, by day; orders planned for the period by status.
      - **Cost per Batch:** every signed-off run (planned vs made, yield, planned and actual cost, cost per unit,
        over plan) and every conversion.
      - Downloads: **Excel** (formatted, `exceljs`) and PDF. CSV was built first and removed: the owner found it ugly
        in Excel (no alignment or formatting) and chose Excel.
      - Both read `CostingService.productionDetail`, which shares one calculation with the assistant's production
        costs (proved identical before and after) and the Costing dashboard's rules.
      - **Task 5** (`docs/2026-11-23-week11-reports-stock-procurement-waste.md`): **Inventory Movement** (End of Day
        over a period + the Stock Ledger summed), **Procurement** (Supplier Performance over any period + orders
        approved and requests decided), **Waste & Write-off** (the weekly waste figures over any period). Each source
        now takes any period; each refactor proved identical to the old code. A branch manager sees stock movement
        at their own branch only.
- [x] End-of-day branch snapshot report — **Task 6, 2026-11-23** (`docs/2026-11-23-week11-eod-snapshot.md`):
      - Reports → **End-of-Day Snapshot**: one day (Today, Yesterday or a date), one branch or all — End of Day's
        finished goods with a check per row, raw materials for the day, every document that moved stock, and what
        still waits for approval at the branch. Excel and PDF.
      - **21:00:** management's end-of-day email now carries the all-branches snapshot PDF; each branch manager gets
        a new bell notification and email with their own branch's PDF (on days it moved stock). The worker builds
        the PDF when it sends.
      - PDFs render through `lib/report-pdf.ts` (dynamic import), so the worker can render them under tsx.
- [x] Weekly report scheduler — **Task 7, 2026-11-23** (`docs/2026-11-23-week11-weekly-summary.md`):
      - **Weekly Management Summary** (Reports, management): last week's headline figures and key tables from the
        four reports, unchanged, plus KitchenAI's waste findings.
      - **Mondays 07:00:** to every admin and accountant — bell + email with the PDF (once per person per week).
      - **"Email PDF"** on every report page: to me, or (admin, accounting) to management; queued, rendered by the
        worker, logged in Admin → Email. Covers the deliverable "Generate and email a full week production report
        as PDF".

**Week 11 complete (2026-11-23).** Next: Week 12, Deploy, Polish & Portfolio.

### Week 12 — Deploy, Polish & Portfolio
Order (owner, 2026-11-23): polish first, deploy last — UI polish (Task 1 app-wide states, Task 2 per-screen sweep), PWA,
demo data, AWS deploy + CI/CD, then README / video / LinkedIn (they need the live URL).

- [x] UI polish (loading/empty/error states):
      - [x] **Task 1, 2026-11-23** — app-wide page states (`docs/2026-11-23-week12-ui-states.md`): a loading skeleton
        on every screen (a `loading.tsx` in each folder with sub-pages), error screens with Try again inside and
        outside the layout, not-found pages for unknown links and for records without their own; shared
        `EmptyState` / `PageSkeleton` / `ErrorState`; the browser tab says KitchenERP.
      - [x] **Task 2, 2026-11-24** — per-screen sweep (`docs/2026-11-24-week12-empty-and-error-states.md`):
        - API calls refused by the middleware get JSON 401 / 403 instead of a redirect that forms took for success
        - `requestJson` (`lib/http.ts`): forms never hang on "Saving…"; readable messages (offline, role, session,
          "Field: rule"); used by Master Data (Materials, Finished Goods, Branches, Reference Data), login, sign-out,
          the bell and the AI test; Deactivate shows progress and failures; price history loads with Try again
        - about 35 empty states moved to `EmptyState`: "No X match these filters" + Clear filters vs "No X yet" + the
          next step for roles that can take it
        - a spinner on tabs, chips and paging links (`PendingSpinner`), which never show the page skeleton
- [x] Sidebar search and collapse — **2026-11-24**, owner request (`docs/2026-11-24-sidebar-search-collapse.md`): search the
      menu (abbreviations too, Enter opens the best match, `/` focuses it), collapse to icons, remembered in a cookie.
- [x] Paging, search and sort on every list — **2026-11-24**, owner request (`docs/2026-11-24-list-paging-search-sort.md`):
      server-side, in the URL (`?page=&q=&sort=&dir=`); Purchase Requests / Orders, Receiving, Stock Requests, BOMs and
      Master Data (Materials, Finished Goods) had none and stopped at 100 rows; the seven Newer / Older lists moved to
      the same bar with page numbers.
- [x] QR transfer labels and phone receiving — **2026-11-24**, owner request (`docs/2026-11-24-qr-transfers.md`):
      - **Print label** on an in-transit transfer: an A6 PDF with a QR of the transfer, from / to, and goods by lot
      - **Inventory → Receive**: what is on its way to you, search by number, and **Scan a label** with the camera
        (`qr-scanner`); the QR is optional
      - phone layout: the sidebar becomes a drawer, the count form shows a card per lot, inputs are 16px
      - sign-in returns to the page you came from (`?next=`, same-app paths only); `/` goes to the dashboard
      - fixed on the way: every `EmptyState` button on a server page had a broken class; "for STR-…" on transfer rows;
        no word hyphenation in PDFs
      - supplier receiving unchanged (owner); next: lot labels and a scan-while-packing check
      - **2026-12-10:** a note on the Receive page, shown on tablet and computer screens only, says the page is
        made for a phone (counted at the door), so the narrow column is on purpose
- [x] PWA setup — **2026-11-24** (`docs/2026-11-24-pwa.md`):
      - installable from Chrome or Add to Home Screen: an orange K icon; opens full screen at the dashboard; a Receive
        shortcut
      - a minimal service worker that caches only a branded offline page, never pages or data
      - an offline banner, then "Back online"
      - fits the phone: `dvh` and safe areas; every field 16px on phones (login and the search boxes were 14px)
      - out of scope: offline counting, push notifications
- [~] Realistic seed data (3 branches, 30 days history) — **pulled forward to Week 10 Task 1** (`npm run seed:history`:
      3 kitchens + 3 outlets, 90 days). Real item names and prices are still the seed's; Week 12 can tune the volumes for
      the demo.
- [x] Automated tests — **2026-11-28** (`docs/2026-11-28-automated-testing-plan.md`): 253 tests (166 unit, 87 integration), in CI. Playwright after deploy:
      - [x] Unit tests (Vitest) — **Subtask 1, 2026-11-28**: 8 files, 87 tests, `npm run test:unit` (no database):
        FEFO lot planning, Manila dates and ISO weeks, expiry flags, decimals, stock status and reorder alerts, BOM
        scaling, `?next=` redirects, assistant roles and tools, AI findings, report periods, late stock requests
      - [x] Integration test harness — **Subtask 2, 2026-11-28**: `npm run test:integration` (Docker up). The
        `kitchen_erp_test` database is rebuilt from the migrations each run and emptied before every test; it is
        wiped only if its name ends in `_test`, and Redis database 0 is refused. Fixtures: a kitchen, an outlet,
        a user per role, a supplier, priced materials, Lechon with a recipe
      - [x] Procurement integration tests — **Subtask 3, 2026-11-28**: 25 tests, PR → PO → RR → stock:
        - stock and ledger only on approval
        - supplier re-pricing
        - partial deliveries and outstanding quantities
        - received − rejected
        - no self-approval (ADMIN included)
        - a reason to reject
        - a second decision → 409 with stock moved once
        - roles, and outlets never receive
      - [x] Middleware access tests — **Subtask 4, 2026-11-28**: 67 tests, no database:
        - who reaches each URL, checked for all six roles (52 method + path pairs written out by hand)
        - signed-out and wrong-role responses
        - forged, expired and garbage tokens
        - identity headers come from the token, never the caller

        Added because the decision services do not check the role, so the `/api/approvals` guard was the only check
        and no test passed through middleware
      - [x] Production, conversion and write-off tests — **Subtask 5, 2026-11-28**: 30 integration tests:
        - production: the recipe leaves stock and a costed lot arrives on sign-off
        - conversion: FEFO, never an expired lot, costed from the lots
        - write-off: WASTE at the lot's cost
        - no self-approval, re-checks at approval
      - [x] **Bug fixed, 2026-11-28** (`docs/2026-11-28-pending-write-off-lots.md`), found by those tests. A lot recorded
        for write-off (spoiled, damaged) but not yet expired could be used by a conversion or sent out by a transfer
        approved in the meantime. Conversions and transfers now leave the claimed kilos alone.
      - [x] Transfers, stock requests and concurrency — **Subtask 6, 2026-11-28**:
        - 16 transfer tests: delivery, short receipt with variance value, who may count, returns, stock requests
          fulfilled or partly fulfilled
        - 9 concurrency tests: two approvers on the same document at once (PR, RR, completion, conversion, write-off,
          transfer, receipt). One wins, the other gets 409, and stock moves once. A probe confirmed the database
          guards are what stop the second
        - conversion + transfer + write-off approved at once: the lot adds up to exactly 0, no deadlock
      - [x] Tests in CI — **Subtask 7, 2026-11-28**: a `test` job in `ci.yml` (Postgres 16 + Redis 7 service
        containers, `npm test`), in parallel with typecheck, lint and build. Simulated against a brand-new database:
        all 40 migrations applied, 253/253 pass. For it to block merges, require the `test` check on `main` in GitHub
        (Settings → Branches)
      - Later: Playwright smoke tests against the deployed app
- [x] Required fields marked — **2026-12-10**, owner request (`docs/2026-12-10-required-field-marks.md`): a red *
      after the label of every field the API refuses empty, on 18 forms; notes that turn required (write-off or short
      delivery with reason Other) get it only then. Read aloud as "required"
- [x] New purchase request screen redesigned — **2026-12-10**, owner request (`docs/2026-12-10-purchase-request-form.md`):
      full width: materials on the left, details and a summary with Save on the right (xl); one row per line with price and on hand columns, a card per line on a phone, picker grouped by category with
      materials already added greyed out, price and the kitchen's on-hand vs reorder point under each line, quantity
      checked as you type, total that flags unpriced lines; Save opens the new draft instead of the list
- [x] Draft purchase order screen redesigned — **2026-12-10**, owner request (`docs/2026-12-10-purchase-order-draft.md`):
      supplier cards with each supplier's total for the lines, items they quote and delivery time, lowest first;
      lines re-priced live before saving; Submit saves first (no more Save-then-Submit); lead-time date shortcut;
      same two-column frame as the new PR. Accounting gets the read-only view instead of a form it could not save
- [x] Production order form, same layout — **2026-12-10**, owner request (`docs/2026-12-10-production-order-form.md`):
      new and edit; ingredients and shortage on the wide left, details and a summary (planned output, stock status,
      Save) on the right; batch weight and batches side by side
- [x] Record a Conversion, same layout — **2026-12-10**, owner request (`docs/2026-12-10-conversion-form.md`): what it
      moves on the wide left; details and a summary (made vs expected, source enough or not, cost, Submit) on the right
- [x] Two small fixes — **2026-11-30** (`docs/2026-11-30-race-message-and-build-noise.md`), found during the testing work:
      - two approvers on one receiving report at once: the second is now told a colleague decided it, not "reject it
        and record a fresh count"
      - four pages (Admin → Email, Admin → AI Settings, New conversion, New production order) no longer query the
        database during `next build`: `prisma:error` lines in the build went 10 → 0
- [~] Deploy — **2026-12-08** on **Azure's free account, not AWS** (`docs/2026-12-08-azure-deployment.md`,
      `docs/deployment.md`): one B2ats v2 VM (Caddy + app + worker + Redis, Docker Compose), Azure Database for
      PostgreSQL B1ms (firewall: the VM only, TLS), Azure Container Registry pulled with the VM's managed identity.
      Live at https://kitchenerp-argee.taiwannorth.cloudapp.azure.com with a public demo login (five roles; Admin
      private, then a view-only demo admin from 2026-12-09) and 90 days of history. `deploy/deploy.sh` deploys a commit or rolls back; a nightly `pg_dump` keeps
      14 days. Fixed on the way: a fresh database could not take the history (Lechon was never in the seed).
      No S3: nothing is stored as files. **2026-12-09:** the live login offers Admin too, as `demo-admin@kitchen.com`
      (`docs/2026-12-09-demo-admin.md`): every admin page, but AI Settings and Email are view only and addresses are
      masked; middleware refuses its Test connection, email and register calls. Live: deploy, then re-run the seed.
      Roadmap: admins only, and not the demo admin (owner, 2026-12-09)
- [~] CI/CD to main — CI runs typecheck, lint, build and (since 2026-11-28) unit + integration tests on every PR. Deploy is one command, `deploy/deploy.sh` (2026-12-08), run by hand; deploy on merge from GitHub Actions is not done
- [~] README + architecture diagram — **2026-11-30**, done before deploy (owner): pitch and highlights, a Mermaid
      architecture diagram, modules and roles, setup with seeded logins, tests, Docker, project structure. Screenshots
      skipped (owner, 2026-11-30). Live demo link and Deployment section added 2026-12-08
- [ ] Demo video + LinkedIn post
