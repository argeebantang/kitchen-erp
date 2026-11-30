# Coding Conventions

## General

* Follow existing project style.
* Prefer readability over clever code.
* Keep functions focused on a single responsibility.
* Avoid deeply nested conditionals — use early returns (see `middleware.ts`, `lib/auth.ts`).
* Remove dead code.
* Do not introduce unnecessary abstractions.
* Respect the layered architecture: route handler → service → repository → Prisma. Route handlers and pages never import `lib/prisma` directly; only repositories do. See [architecture.md](architecture.md) for the full rationale.
* TypeScript `strict` mode is on (`tsconfig.json`) — don't weaken it with `any` or non-null assertions (`value!`) to silence errors; handle the missing case explicitly (return an error result) or fix the underlying type.
* Comments explain *why* — a rule, a trap, a decision — not what the next line does. Link the change note or doc that settled it when there is one.

## Naming

* Use descriptive names. Follow existing naming conventions.
* Avoid abbreviations unless already standard (e.g. `req`/`res`, `PR`/`PO`/`RR`); don't invent new ones.
* **Files**: layer-suffixed, lowercase kebab/dot-case — `*.service.ts` (`purchase-order.service.ts`), `*.repository.ts` (`receiving-report.repository.ts`). React components are `PascalCase.tsx` (`ReceivingReportForm.tsx`).
* **Exported service/repository objects**: PascalCase noun matching the file, e.g. `PurchaseOrderService`, `ReceivingReportRepository` — implemented as plain objects of async functions, not classes.
* **Functions/variables**: camelCase (`verifyToken`, `buildAuthCookie`, `passwordHash`).
* **Types**: PascalCase, named for what they represent at their layer —
  * `*Input` for data going into a service or repository (`LoginInput`, `CreateReceivingReportInput`)
  * `*Dto` for what a service hands to pages and Client Components (`PurchaseOrderDetailDto`) — strings instead of Decimals
  * `Safe*` for repository shapes with sensitive fields stripped (`SafeUser`)
  * `*Result` for discriminated-union outcomes (`AuthResult`, `ReceivingReportResult<T>`)
  * `*With*` / `*Summary` for repository `include` shapes (`ReceivingReportWithDetail`)
* **Constants**: SCREAMING_SNAKE_CASE for fixed configuration values (`BCRYPT_ROUNDS`, `JWT_EXPIRY`, `RECEIVABLE_STATUSES`).
* **Prisma models/enums**: PascalCase singular (`User`, `PurchaseOrder`, `Role`), matching existing `schema.prisma` style.

## Error Handling

* Handle expected failures explicitly and return meaningful error messages. Services return `{ success: true, data } | { success: false, error, status }` rather than throwing; the route handler maps `status` to the HTTP response.
* Status codes in use: 400 invalid input or a broken business rule on the input · 401 no identity headers · 403 role or ownership (incl. self-approval) · 404 not found · 409 wrong state (not a draft, already decided, changed by someone else).
* Validate all external input with `zod` at the route-handler boundary before it reaches a service. On failure, return `400` with `parsed.error.flatten().fieldErrors`, never a raw error object. Quantities arrive as decimal **strings** (validated by regex) and are parsed into `Prisma.Decimal` in the service.
* Wrap route handler bodies in `try/catch`; on an unexpected exception, `console.error` with a `[METHOD /path]` prefix and return a generic `500 Internal server error` — don't leak internal error details to the client.
* Reserve thrown exceptions for truly unexpected failures that the route handler's `catch` will handle.
* Client-side checks in forms are for the person typing; the service re-checks everything. Never rely on a disabled button or a hidden link as the rule.
* Fail fast on missing configuration — see `lib/config.ts`'s `requireEnv`.
* A background-job failure (Redis down, enqueue error) never fails the user's action: enqueue after the main write commits, inside its own `try/catch`.

## Concurrency

* State transitions put the expected status in the UPDATE's `WHERE` (`updateMany({ where: { id, status } })`) and treat a zero count as 409. Don't read the status, check it in JS, then write.
* Writes that span several tables run in one `prisma.$transaction(async tx => …)`, and every query inside uses `tx`, not `prisma`.
* Document numbers come from a Postgres sequence via `nextval()`, never `count() + 1`.

## Server / Client boundary

* Never pass a Prisma `Decimal` (or any class instance) to a Client Component. Convert with `toDecimalString` (`lib/decimal.ts`) in the service.
* Client Components may `import type` from services (DTO types) but never import a value from `services/`, `repositories/` or `lib/decimal.ts` — that pulls Prisma into the browser bundle.
* Formatting both sides need (`trimDecimal`, `formatPeso`, `formatQuantity`) lives in `lib/format.ts`, which has no `'use client'` and no Prisma import. A quantity that can repeat (scaled by something other than a power of ten, e.g. a conversion's kg used ÷ 6) is stored unrounded and shown with `formatQuantity` — to the gram, rounded half up on the digits.
* Float arithmetic in the browser (e.g. a live "accepted" figure) is compared in integer millionths to avoid `10.3 - 0.1` errors; the server's Decimal check is the one that holds.
* Anything `middleware.ts` imports must be Edge-safe (`lib/jwt.ts`, not `lib/auth.ts`). `lib/queue.ts` is Node-only. Nothing under `app/` imports `worker/`.

## Performance

* Avoid N+1 queries — use Prisma `include`/`select` to fetch related data in one query rather than looping and querying per row.
* Paginate every list that can grow unbounded: repository `findMany` takes `skip`/`take` (default 50) and returns `{ rows, total }`.
* Batch writes with nested `create`, `createMany` or one `$transaction` instead of per-row round trips where the rows are independent.
* Let the database filter and aggregate (`where`, `groupBy`, `_sum`) rather than looping in Node.
* Cache only when justified by a measured cost — Redis is used for the queue, nothing is cached; don't add caching speculatively.

## Security

* Validate all input at the boundary with `zod` — never trust `req.json()`/`req.headers` unvalidated.
* `x-user-id`/`x-user-role`/`x-user-email` are only trustworthy because `middleware.ts` sets them after verifying the JWT — do not read them in a code path middleware doesn't guard. Who did something (`requestedById`, `submittedById`, `receivedById`, `approverId`) always comes from these headers, never from the request body.
* Route access goes in `middleware.ts` `ROLE_GUARDS`. A role check in a service is only for an action the path cannot distinguish (e.g. accounting may reach `/api/purchase-orders` to approve but may not edit a draft) — not a substitute for a guard.
* Nobody approves their own work, ADMIN included — compare the approver with the submitter/counter in the service.
* Repositories select only safe fields for anything that leaves the data layer — follow `safeUserSelect`/`SafeUser` so secrets (`passwordHash`, tokens) never reach a service or response by accident.
* Hash passwords with `bcrypt` via `lib/auth.ts` helpers; compare with `verifyPassword`, which runs against a dummy hash when the user doesn't exist to avoid timing-based user enumeration.
* Auth cookies are `httpOnly`, `sameSite=lax`, and `secure` in production (see `buildAuthCookie`).
* React escapes output by default — avoid `dangerouslySetInnerHTML` unless unavoidable and the input is trusted/sanitized.

## UI

* Light theme only. Pages fill the content area — no `max-w-*` page wrappers.
* Reuse `components/ui/form.tsx` (`Field`, `inputClass`, button classes), `StatusBadge`, `DecisionHistory`, `ApprovalActions` before writing new ones.
* Money on screen uses `formatPeso` (`₱`); in PDFs it prints as `PHP 1,420.00`.
* A page that queries the database but reads no request data before it (no `searchParams`, `params` or session call of its own, or one only inside a `Promise.all` with the query) says `export const dynamic = 'force-dynamic'`. Otherwise `next build` tries to prerender it and its queries hit the build's placeholder database (`docs/2026-11-30-race-message-and-build-noise.md`).
* A new folder with sub-pages under `app/(protected)/` gets a `loading.tsx` re-exporting `PageSkeleton` — without it, navigating inside that folder shows nothing until the page arrives (docs/architecture.md, "Page states").
* "Nothing here" — an empty list, a record not available — uses `EmptyState` (`components/ui/states.tsx`). A not-found message never says whether the record exists.
* Browser requests use `requestJson` (`lib/http.ts`) — it never throws, so a form always leaves its busy state; show `result.error` as is, and pass `fields` labels for validation errors. Disable the button while the request runs.
* A new list page pages, searches and sorts on the server: `parseListQuery` in the page, `search` / `listSort` in the repository's `findMany` (with an `id` tie-break), `Pagination`, `SortHeader` and `SearchBox` on screen. Only columns the database can order by are sortable — not computed ones (line counts, estimated totals).
* A filtered list that comes back empty says so ("No X match these filters") with a Clear filters link — never the same message as an empty list.
* A link that changes only the URL's `?…` (tab, chip, paging) gets `<PendingSpinner />` inside it — it never shows the page skeleton.
* Error screens show `ErrorState` (`components/ui/ErrorState.tsx`): a plain message, Try again, the digest as a reference. Never render `error.message` to the user.

## Tests

Plan and layers: `docs/2026-11-28-automated-testing-plan.md`. Vitest, configured in `vitest.config.ts`.

* `npm test` runs everything (needs `docker compose up`); `npm run test:unit` needs nothing running; `npm run test:integration` only the database tests; `npm run test:watch` re-runs on save.
* Unit tests live in `tests/unit/<area>.test.ts` and cover pure functions only: no database, no Redis, no network. A function that touches Prisma belongs in the integration tests.
* Integration tests live in `tests/integration/<flow>.test.ts` and run against `kitchen_erp_test`, rebuilt from the migrations at the start of each run and emptied before every test. Each test starts with `const world = await createWorld()` (`tests/helpers/fixtures.ts`) and adds anything else it needs (stock on hand, a second kitchen) itself, so what it depends on is visible in the test.
* Integration tests drive workflows **through the services** and assert on their results (`{ success: false, status: 409 }`) and on the rows they wrote. Use Prisma directly only to set up givens or read back what a service wrote. Never mock Prisma: the locks, status guards and transactions are what is being tested.
* Test helpers (`tests/helpers/`) are the one exception to "only repositories import `lib/prisma`".
* **A new or changed entry in `ROLE_GUARDS` (middleware.ts) gets a row in the `ACCESS` table in `tests/unit/middleware.test.ts`**, with the roles written out by hand. Never build that table from `ROLE_GUARDS`: the test would then agree with any mistake made there.
* Test the rule, not the implementation: name each case after the business rule it pins ("skips a lot that expires exactly now"), and put boundaries on both sides (24 h exactly, 24 h + 1 ms).
* Business dates are Manila. A test that depends on "today" fakes the clock (`vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime`), and includes a case near the UTC/Manila day change.
* Decimals: build inputs with `new Prisma.Decimal('…')` from strings and compare `.toString()`. Never compare JS numbers.
* `lib/config.ts` reads the environment once, at import. To test another setting, use `vi.stubEnv` + `vi.resetModules()` and then a dynamic `import()` (see `tests/unit/assistant-roles.test.ts`).
* Vitest does not type-check; `npx tsc --noEmit` covers the test files too (tsconfig includes `**/*.ts`).
* The test environment (`vitest.config.ts`) points at `kitchen_erp_test` and Redis database 1 and has no Claude, Resend or AI-reader keys. Never point tests at the dev database.

## Refactoring

* Keep refactoring separate from feature work whenever possible — submit them as distinct changes.
* Avoid changing unrelated files.
* When a pattern needs to change (e.g. the auth-cookie shape, the safe-select approach), update it at its single source of truth (e.g. `buildAuthCookie`, `safeUserSelect`) rather than duplicating the change at each call site.
