# Two small fixes: the receiving-report race message, and database queries during the build

**2026-11-30.** Both were noticed during the automated-testing work (`docs/2026-11-28-automated-testing-plan.md`)
and fixed on `week12/message-fixes`.

## 1. A receiving report decided twice at once gave the wrong advice

**What:** two accountants approve the same receiving report at the same moment. The second one waits on the
purchase order's row lock. By the time it gets in, the first has made the order `FULLY_RECEIVED`, and the second was
told:

> The order can no longer take a delivery — nothing was changed. Reject it and record a fresh count.

The data was right (409, stocked once), but the advice was wrong. A colleague had just approved that report, so there
was nothing to reject.

**Why:** `ReceivingReportRepository.decide` asked "can the order still receive?" before "is this report still
pending?".

**Fix:** the order of those two checks is swapped. The order lock is still taken first, so the lock order (order
before report) that prevents deadlocks is unchanged. A report that is no longer pending now gets "This report was
decided by someone else just now". An order that cannot receive still throws, and the throw rolls back the status
change, which happens in the same transaction.

**Test:** the receiving-report case in `tests/integration/concurrency.test.ts` now also checks the loser's message:
it must say a colleague decided it, and never "Reject it". With the old order, that test fails.

## 2. Four pages queried the database during `next build`

**What:** every build (CI, the Dockerfile) logged 10 `prisma:error … Can't reach database server` lines. Next tries
to prerender any page that reads no request data. These four pages started their queries before anything marked them
dynamic, so the queries hit the build's placeholder database:

| Page | Query |
|---|---|
| Admin → Email (`app/(protected)/admin/email/page.tsx`) | `EmailService.overview()` |
| Admin → AI Settings (`app/(protected)/admin/ai/page.tsx`) | `AiService.overview()` |
| Production → New conversion (`app/(protected)/production/conversions/new/page.tsx`) | `ConversionOrderService.getForm()` |
| Production → New order (`app/(protected)/production/orders/new/page.tsx`) | `ProductionOrderService.getForm()`, started in a `Promise.all` with `searchParams` |

**It was harmless.** The layout's session check made every one of them dynamic in the end, and the build's route
table always listed them as `ƒ`. But the log looked like a failure and hid real errors.

**Fix:** each page now says `export const dynamic = 'force-dynamic'`, the pattern the two stream routes already use.
There is no behaviour change, since they were rendered per request before too.

**Checked with a Docker build:** `prisma:error` lines went 10 → 0. The static routes are the same 6 as before (`/`,
`/login`, `/roadmap`, `/unauthorized`, the manifest, not-found).

**Rule added** to `docs/coding-conventions.md`: a page that reads no request data must say so with
`force-dynamic`.

## Files

- `repositories/receiving-report.repository.ts`: the check order in `decide`
- `tests/integration/concurrency.test.ts`: the loser's message is asserted
- the four pages above: `export const dynamic = 'force-dynamic'`
- `Dockerfile`, `.github/workflows/ci.yml`: comments updated (no queries during a build is now actually true)

No database, API or configuration changes. The only UI change is the wording of the race message.

## How to verify

- `npx vitest run tests/integration/concurrency.test.ts`: 9 pass
- `npm test`: 253 pass
- `docker build -t kitchen-erp:check .` and search the output for `prisma:error`: there are none. Then
  `docker rmi kitchen-erp:check`.
