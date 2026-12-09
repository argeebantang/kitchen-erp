# Demo admin on the live login (2026-12-09)

## What changed

The live `/login` page now offers **Admin** too, as a separate account, `demo-admin@kitchen.com`, with the public
`DEMO_PASSWORD`. It is a full `ADMIN` except for three things it may look at but not change:

| Blocked (any write method) | Why |
|---|---|
| `/api/ai/test`, the Test connection button on AI Settings | A real, paid call on the owner's Claude key |
| `/api/email/*`, the test email and notification addresses on Admin → Email | Real email through the owner's Resend account, to the owner's address |
| `/api/auth/register` | An admin may create users of any role, so the demo admin could otherwise make itself a second, unrestricted admin |

On AI Settings and Admin → Email the demo admin sees an amber "view only" note and the buttons are disabled. On
Admin → Email every address is masked (`b•••@gmail.com`), in the recipients table, the log's To column and Resend's
error text, because the owner's own address is one of them.

`admin@kitchen.com` is unchanged: private password (`SEED_ADMIN_PASSWORD`), no restrictions.

## Why

The owner wants visitors to see the admin side, AI Settings and Email included, without being able to spend the
owner's money, email the owner, or change where email goes.

**How it is enforced.** `middleware.ts` refuses the blocked requests with 403 and the message *"The demo admin can
look at this page but not change it."* The disabled buttons are only a courtesy: the check is on the server, so
calling the API directly is refused too. The demo admin is recognised by the email in its signed session token
(`isDemoAdmin`), so no database column or migration was needed.

## Files

- `lib/demo.ts` (new): `DEMO_ADMIN_EMAIL`, the blocked paths, `isDemoAdmin`, `maskEmails`. Edge-safe, since middleware imports it.
- `middleware.ts`: the demo-admin check after the role guards; `refuse()` takes an optional message.
- `prisma/seed.ts`: seeds the demo admin with the demo password; only `admin@kitchen.com` gets the private one.
- `prisma/seed-passwords.ts`: comment.
- `app/login/page.tsx`: live quick login lists the demo admin as "Admin"; development lists both admins.
- `app/(protected)/admin/email/page.tsx`, `components/email/NotificationEmailField.tsx`, `components/email/SendTestEmail.tsx`: view only and masking.
- `app/(protected)/admin/ai/page.tsx`, `components/ai/TestConnection.tsx`: view only.
- `components/ui/ViewOnlyNotice.tsx` (new): the note.
- `tests/unit/middleware.test.ts` (+13), `tests/unit/demo.test.ts` (new, 4).
- `README.md`, `docs/deployment.md`: the new login.

**Database:** no schema change. One new user row, added by the seed. **API:** the three paths above answer 403 to
the demo admin. **Configuration:** none new.

## How to test

Locally (the seed has been re-run, so the account exists; password `password123`):

1. `/login` shows **Admin (demo)** next to Admin. Sign in with it.
2. Admin → AI Settings: the note shows, Test connection is disabled.
3. Admin → Email: the note shows, Save and Send a test are disabled, addresses are masked.
4. Admin → Master Data still works as for any admin.
5. Sign in as `admin@kitchen.com`: no note, everything enabled.
6. `npx vitest run tests/unit`

**On the live server**, after deploying this commit, run the seed once to add the account (it only adds what is
missing; existing data is untouched):

```bash
docker compose run --rm --no-deps -T app node_modules/.bin/tsx prisma/seed.ts </dev/null
```

## Risks and follow-up

- The demo admin can still change Master Data and everything any admin can do day to day (the owner's choice). A
  visitor could make the demo messy for the next one; the nightly backup is the way back.
- The other roles can still trigger notification emails and AI features, as before: email goes only to users with a
  notification address, and AI spend stops at `AI_MONTHLY_BUDGET_USD`.

## Also: Users link removed from the sidebar

Admin → Users (`/admin/users`) was in the sidebar since the first sidebar commit but never had a page, so it gave a
404. The link is removed from `lib/navigation.ts` until a Users page is built (owner, 2026-12-09). Users are still
added only by the seed or `POST /api/auth/register`. Test: sign in as Admin; the Admin group shows Master Data, AI
Settings and Email.

## Also: Roadmap for admins only

The Roadmap (`/roadmap`, the 12-week build plan) was open to every signed-in role. It is now ADMIN only (owner,
2026-12-09): the sidebar shows it to admins, and a `/roadmap` guard in `middleware.ts` sends any other role to
`/unauthorized`.

**Then (same day, owner): not the demo admin either.** The Roadmap is the owner's alone. `DEMO_ADMIN_HIDDEN_PATHS`
in `lib/demo.ts` lists pages the demo admin may not open at all; middleware sends it to `/unauthorized`. In the
sidebar, the Roadmap link has `hiddenFromDemoAdmin: true`, and `Sidebar` (told `demoAdmin` by `AppShell`) leaves it
out. Files: `lib/demo.ts`, `middleware.ts`, `lib/navigation.ts`, `components/dashboard/AppShell.tsx`,
`components/dashboard/Sidebar.tsx`, `app/roadmap/page.tsx`, `tests/unit/middleware.test.ts` (+2).

Test: as Admin the sidebar shows Roadmap and it opens. As Admin (demo) or Viewer there is no Roadmap link, and
opening `/roadmap` goes to the unauthorized page.
