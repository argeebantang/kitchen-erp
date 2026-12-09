# Week 12: Deploy to Azure (2026-12-04 → 2026-12-08)

KitchenERP is live at https://kitchenerp-argee.taiwannorth.cloudapp.azure.com on an Azure free account, with a public
demo login and 90 days of history. The setup is documented in [deployment.md](deployment.md); this note records what
changed in the repo, the decisions, and what went wrong on the way.

The first half (account, VM, database, registry) was done by the owner in "teach mode": he clicked every portal step
and ran every server command, with an explanation before each step. From Lesson 8 on, Claude did the work.
Tracker: `docs/week12-azure-deploy-subtasks.xlsx` (not in git).

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Azure free account** (12 months), not AWS | The owner's AWS free plan had expired. A second AWS account was opened, then dropped after sign-in trouble. Azure's 12 months outlast AWS's 6 |
| D2 | **One VM + managed Postgres**, no containers-as-a-service | The free VM sizes have 1 GB RAM: Postgres moves to the free B1ms server, and app, worker, Redis and Caddy fit in ~250 MB |
| D3 | **B2ats v2 in Taiwan North** (first East Asia) | The only free x86 size on this account (the image is amd64). The subscription allows it in few Asian regions (not Singapore, Japan or Korea). It first ran in Hong Kong, where Anthropic's API refuses requests, so everything moved to Taiwan (see Incidents) |
| D4 | **Database on public access + firewall (the VM's IP only) + TLS**, not private networking | Private access needs a Private DNS zone, which is billed |
| D5 | **Azure Container Registry + the VM's managed identity (AcrPull)** | ACR Standard is on the free list. The identity means no registry password on the VM, and pull-only rights |
| D6 | **Docker from Ubuntu's packages** (`docker.io`, `docker-compose-v2`) | Ubuntu's unattended upgrades patch them; Docker's own repo would need manual updates |
| D7 | **Caddy for HTTPS from the first start** | The auth cookie is `secure` in production ([services/auth.service.ts](../services/auth.service.ts)), so login cannot work over plain http |
| D8 | **Public demo** (owner): `/login` lists five demo roles with one shared password; **Admin's password stays private** | A recruiter needs to get in without asking. Admin can change master data and settings for everyone. KitchenAI is on, with a $5 Console limit and `AI_MONTHLY_BUDGET_USD=5` |
| D9 | **Seed passwords from the environment**, required in production, `password123` refused there | The seed must never put a well-known password on a public server |
| D10 | **Deploys through `az vm run-command`**, not SSH | Works from WSL with the Azure login alone; the SSH key's passphrase stays with the owner |
| D11 | **Keep the public IP until the trial credit ends** (~2027-01-04), then decide: keep it (~$3.65/month) or switch to a Cloudflare Tunnel (needs a domain) | The IP is the one item not on the free list |

## What changed

**The demo login**
- `app/login/page.tsx` is now a server component (`dynamic = 'force-dynamic'`). It decides the quick-login buttons:
  - development: all six seeded accounts with `password123`, as before;
  - production with `DEMO_PASSWORD` set: five roles (not Admin) and a line with the password;
  - otherwise: none.
- The form moved to `app/login/LoginForm.tsx`, unchanged apart from taking the quick logins as a prop.
- `lib/config.ts`: `demoPassword` (optional).

**The seed**
- New `prisma/seed-passwords.ts`: `DEMO_PASSWORD` (every seeded user but Admin) and `SEED_ADMIN_PASSWORD`. Both
  default to `password123` outside production. In production they are required, and `password123` is refused.
- `prisma/seed.ts` and `prisma/history/master.ts` use it.
- **Fixed: a fresh database could not take the history.** Lechon was entered by hand through the API in Week 7 and
  never added to `prisma/seed.ts`, so `npm run seed:history` failed on any new database with "Lechon Paksiw has no
  active conversion recipe from Lechon". The seed now creates, with the values from the development database:
  - Whole Pig (Dressed) ₱260/kg and Lemongrass ₱80/kg;
  - Lechon: ₱750/kg, a 48 h shelf life, a 20 kg batch from 32 kg of pig;
  - the Lechon → Paksiw conversion recipe (10 kg from 6 kg, plus ingredients);
  - shelf lives on every finished good (Dinuguan and Bopis 72 h, Paksiw 96 h), which Week 6 had also set by hand.
- The seed's own BOM check now looks at production recipes only (`kind: PRODUCTION`), so the conversion recipe is
  created beside the production one.

**Deploy files** (new `deploy/`, kept out of the image by `.dockerignore`)
- `compose.yml`: caddy, app, worker, redis, and `migrate` (profile `tools`). Only Caddy publishes ports. Logs
  rotate at 3 × 10 MB.
- `Caddyfile`: HTTPS for the cloudapp.azure.com name, proxying to `app:3000`.
- `deploy.sh`, `remote-deploy.sh`: the one-command deploy and rollback ([deployment.md](deployment.md#deploying)).
- `backup.sh`: the nightly `pg_dump`, keeping 14 days.

**Docs**
- `docs/deployment.md` rewritten from the AWS/ECS proposal to the real setup.
- README: the live demo link, a Deployment section, and the seed password rule.
- Roadmap and progress updated.

## Database / API / UI / configuration

- **Database:** no schema change. Seed data only (above).
- **API:** none.
- **UI:** the login page's demo block in production.
- **Configuration:** new optional `DEMO_PASSWORD` and `SEED_ADMIN_PASSWORD` (needed to seed in production). New
  server-only `TAG`.

## How to test

- **Locally, nothing changes:** `/login` still shows the six dev quick logins, and `npx prisma db seed` still uses
  `password123`.
- **A fresh database seeds completely** (done 2026-12-08 on a scratch database):
  - `prisma migrate deploy`, then `tsx prisma/seed.ts`, then `tsx --env-file=.env prisma/history/index.ts`. The
    history finished in 44 s.
  - A second seed run skips everything.
- **Live:**
  - Open the site and click *Accounting*: you land on the dashboard. Approvals, Costing, Production orders and End
    of Day all show history.
  - `admin@kitchen.com` with the demo password or with `password123` is refused (401).
- **Deploy:** `deploy/deploy.sh 0a4073f-demo2` finished in 67 s and checked `/login`. Run again, it changed nothing.
- **Backup:** `~/kitchen-erp/backup.sh` on the VM wrote a 984 KB dump, which restored into a scratch database with
  576 production orders and 270 outlet sales.

## Incidents

- **KitchenAI could not work in Hong Kong.** With the owner's key in place, the app reported "The AI service
  rejected the API key". The key was fine:
  - from the VM, even a fake key got **403 "Request not allowed"**, while from the Philippines it got 401;
  - Anthropic refuses requests from Hong Kong before it looks at the key.

  The subscription allows the free VM size only in East Asia, Taiwan North, India South Central and New Zealand North
  (in Asia), so everything moved to **Taiwan North** the same day. All of it was done with the Azure CLI:
  - a new VNet, an NSG (SSH from the owner's IP only) and a public IP with the same DNS label;
  - the VM, prepared by cloud-init;
  - a new B1ms database and a new registry, with AcrPull for the new VM's identity.

  The server's `.env` was carried over without being displayed, with the new database password generated locally.
  Then the deploy: migrate, the `kitchen_ai_reader` password, seed and history (64 s), `deploy/deploy.sh`.

  Results: a fake key now gets 401, and the owner's key 200. Asked as Accounting, the live assistant answered "36
  production orders were completed in the last 7 days". Then every Hong Kong resource (VM, disk, NIC, IP, NSG, VNet,
  database, registry) was deleted, so two of each never share the free hours.

- **A database password was shown in the conversation twice.**
  - First, the owner pasted the admin password while creating the server. It was regenerated before use.
  - Then a check script ran `docker run --env-file .env`, which keeps the quote marks around `DATABASE_URL`. `psql`
    rejected the URL and printed it. The password was rotated on the VM straight away (`ALTER ROLE … PASSWORD`, the
    new one written only to `.env`, never printed).
  - Since then, every remote script pipes its output through a mask for `postgres://user:…@`, and deployment.md
    warns about `--env-file`.
- **`docker compose run` swallowed the rest of a script** read from stdin. This is why the first seed stopped after
  the base seed. Fixed with `</dev/null` on every compose command in remote scripts.
- **The database wizard defaulted to B2s** (about $50/month). It was caught on the Review page and changed to B1ms.

## Risks and follow-up

- **Images built before the commit** are tagged `0a4073f-demo1` and `0a4073f-demo2` (the last commit plus these
  uncommitted changes). After the commit, `deploy/deploy.sh` publishes the real commit tag.
- **The app connects as the server admin** (`kitchenadmin`). A least-privilege login is a follow-up
  (deployment.md, Not done yet).
- **Dates:**
  - ~2027-01-02: upgrade to pay-as-you-go, and decide on the public IP or a tunnel.
  - ~2027-11-20: back up, then delete the resource group.
- **Not done:** deploy on merge from GitHub Actions, Playwright against the live site, uptime alerts.
