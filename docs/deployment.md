# Deployment

**Live:** https://kitchenerp-argee.taiwannorth.cloudapp.azure.com, deployed 2026-12-08 on an Azure free account.
How it was built, step by step, and why: [2026-12-08-azure-deployment.md](2026-12-08-azure-deployment.md).

The hosting must cost nothing. Every resource below is on the free account's list, except the VM's public IP
(see [Cost](#cost)).

## What runs where

```mermaid
flowchart LR
    U["Browser / phone"] -->|"HTTPS 443"| C
    subgraph VM["vm-kitchenerp-tw · B2ats v2, 1 GB RAM, 2 GB swap · Ubuntu 24.04 · Taiwan North"]
        C["caddy<br/>Let's Encrypt"] --> A["app<br/>next start :3000"]
        A --> R[("redis")]
        W["worker<br/>BullMQ, schedules"] --> R
    end
    A -->|"TLS"| PG[("Azure Database for PostgreSQL<br/>Flexible Server B1ms, 32 GB")]
    W -->|"TLS"| PG
    ACR["Azure Container Registry<br/>acrkitchenerptw"] -->|"pull (managed identity, AcrPull)"| VM
    DEV["WSL: deploy/deploy.sh"] -->|"push"| ACR
    DEV -->|"az vm run-command"| VM
```

| Resource | Name | Notes |
|---|---|---|
| Resource group | `argee-kitchen-erp` (Southeast Asia) | Holds everything; deleting it deletes all of it. Its region is only where its metadata lives |
| VM | `vm-kitchenerp-tw`, Standard_B2ats_v2, Taiwan North | The only free x86 size on this account (B1s is not on the list; B2pts v2 is Arm). Prepared at first boot by cloud-init (updates, swap, Docker, Azure CLI) |
| OS disk | 64 GB Premium SSD (P6) | The free size; the 30 GB default would be billed |
| Public IP | Standard, static, DNS name `kitchenerp-argee.taiwannorth.cloudapp.azure.com` | Not free, see Cost |
| NSG | 22 from the owner's home IP only; 80 and 443 from anywhere | Redis and port 3000 are not published at all |
| Database | `psql-kitchenerp-tw`, PostgreSQL 16, B1ms, 32 GB, no HA, no storage autogrow | Public access with one firewall rule: the VM's IP. "Allow all Azure services" is off. TLS is enforced |
| Registry | `acrkitchenerptw`, Standard | Admin user disabled |

On the VM, `~/kitchen-erp` holds `compose.yml`, `Caddyfile` and `backup.sh` (copies of [deploy/](../deploy), refreshed
by every deploy) and `.env`, which exists only there (mode 600).

### Why Taiwan North

The free subscription may create the B2ats v2 VM in only a few regions; in Asia: East Asia (Hong Kong), Taiwan North,
India South Central, New Zealand North (`az vm list-skus --size Standard_B2ats_v2 --all`). Singapore, Japan and
Korea are restricted. The first server ran in **Hong Kong**, where **Anthropic's API refuses every request** (403
"Request not allowed", even for a fake key), so KitchenAI could not work. Everything moved to Taiwan North on
2026-12-08 and the Hong Kong resources were deleted.

## Configuration on the server

`.env` has the variables of [.env.example](../.env.example), plus:

| Variable | Value |
|---|---|
| `TAG` | The image to run. `deploy/deploy.sh` sets it |
| `DATABASE_URL` | `postgresql://kitchenadmin:…@psql-kitchenerp-tw.postgres.database.azure.com:5432/kitchen_erp?schema=public&sslmode=require` |
| `REDIS_URL` | `redis://redis:6379`, the compose service, not localhost |
| `NEXT_PUBLIC_APP_URL` | The https address above (QR labels and links) |
| `DEMO_PASSWORD` | The public demo password. `/login` lists the demo roles with it ([app/login/page.tsx](../app/login/page.tsx)), Admin as `demo-admin@kitchen.com`, which may not change AI Settings or Email ([lib/demo.ts](../lib/demo.ts)) |
| `SEED_ADMIN_PASSWORD` | `admin@kitchen.com`'s password, private. Read it on the server: `grep SEED_ADMIN ~/kitchen-erp/.env` |
| `ANTHROPIC_API_KEY` | Set by the owner: a key from a dedicated Anthropic Console workspace with its own spend limit (the hard cap) |
| `AI_MONTHLY_BUDGET_USD` | `5`, the app's soft cap below the Console limit. Every visitor's question is a paid call |
| `AI_DATABASE_URL` | The assistant's read-only login, `kitchen_ai_reader` (password set on the server, 2026-12-08) |
| `RESEND_API_KEY` | Set by the owner. Email goes only to users with a notification email; no seeded demo user has one |

The image is built with placeholder settings (see the [Dockerfile](../Dockerfile)), so every value above is read at
run time. A page that needs one must render per request (`/login` sets `dynamic = 'force-dynamic'` for `DEMO_PASSWORD`).

## Deploying

```bash
deploy/deploy.sh            # build this commit, push, migrate, restart (refuses uncommitted changes)
deploy/deploy.sh <tag>      # run an image already in the registry: a rollback
```

It needs Docker Desktop running and an Azure CLI login. Device-code login is blocked by the directory's security
defaults, so use the browser login:

```bash
az login --tenant <directory id>     # Portal → Microsoft Entra ID → Overview → Tenant ID
```

What it does ([deploy/deploy.sh](../deploy/deploy.sh), [deploy/remote-deploy.sh](../deploy/remote-deploy.sh)):

1. Builds `acrkitchenerptw.azurecr.io/kitchen-erp:<short commit>` for linux/amd64 and pushes it. The tag is the
   commit, so a dirty working tree is refused.
2. Sends a script to the VM with `az vm run-command` (no SSH key needed). The script carries this checkout's
   `compose.yml`, `Caddyfile` and `backup.sh`.
3. On the VM, it sets `TAG`, then logs in to the registry with the VM's managed identity and pulls the image.
4. Runs `prisma migrate deploy`. If that fails, it stops there and the old version keeps running.
5. Runs `docker compose up -d`, which replaces only what changed, and prunes images unused for 7 days. The previous
   version stays available for a rollback for a week.
6. Installs the nightly backup's cron line.
7. Back in WSL, waits for `/login` to answer 200.

**Tested 2026-12-08:** 67 s for a redeploy. Redeploying the same tag changes nothing.

## First-time database setup

Already done on 2026-12-08; this is how to repeat it on a new database:

```bash
docker compose run --rm migrate                                           # tables
docker compose run --rm --no-deps -T app node_modules/.bin/tsx prisma/seed.ts            </dev/null
docker compose run --rm --no-deps -T app node_modules/.bin/tsx prisma/history/index.ts   </dev/null  # 90 days, ~90 s
```

`</dev/null` matters when these lines run inside a script that bash reads from stdin (as `az vm run-command` does):
`docker compose run` reads stdin too and would swallow the rest of the script.

## Backups

- **Nightly `pg_dump`** at 02:00 Manila (cron, 18:00 UTC) by [deploy/backup.sh](../deploy/backup.sh). It writes to
  `~/backups` on the VM, keeps 14 days and logs to `~/backups/backup.log`. A seeded database dumps to about 1 MB.
  Tested 2026-12-08: the dump restored into a scratch database with all 576 production orders.
- **Copy one home:** `scp kitchen:~/backups/<file>.dump .` Then
  `pg_restore --no-owner --no-privileges -d <database> <file>.dump`.
- **Azure's own backups:** 7 days, point-in-time. A restore creates a *second* server, which falls outside the free
  750 hours, so use it only in an emergency.

## Operating it

On the VM (`ssh kitchen`, then `cd ~/kitchen-erp`):

| Task | Command |
|---|---|
| Status | `docker compose ps` |
| Logs | `docker compose logs app --tail 50` (or `worker`, `caddy`). Logs rotate at 3 × 10 MB per container |
| Memory | `docker stats --no-stream`; `free -h` (all four containers use about 250 MB) |
| Restart | `docker compose restart app worker` |
| Database shell | `docker run --rm -it postgres:16-alpine psql "host=psql-kitchenerp-tw.postgres.database.azure.com dbname=kitchen_erp user=kitchenadmin sslmode=require"` |

Without SSH, the same commands run through Azure:
`az vm run-command invoke -g argee-kitchen-erp -n vm-kitchenerp-tw --command-id RunShellScript --scripts '<command>'`.

**`docker run --env-file .env` keeps the quote marks**, unlike Compose's `env_file`. Don't feed this `.env` to
`docker run --env-file`: a quoted `DATABASE_URL` is rejected, and the error message prints it, password included.

**SSH from a new IP:** the NSG admits only the owner's home IP. When it changes, update the SSH rule's source
(VM → Networking → Network settings).

## Cost

| Item | Free allowance (12 months) | Used |
|---|---|---|
| VM B2ats v2 | 750 h/month | ≤ 744 h |
| P6 disk | 2 × 64 GB | 1 |
| PostgreSQL B1ms | 750 h, 32 GB storage, 32 GB backup | 1 server, ~1 MB of data |
| Container Registry Standard | 1 registry | 1 |
| Outbound bandwidth | 15 GB/month | A demo uses very little |
| **Public IPv4** | **Not on the list** | About $3.65/month after the trial credit |

- **Until about 2027-01-04:** the $200 trial credit covers everything outside the list.
- **Before that date:** upgrade to pay-as-you-go, or the subscription is disabled. Then decide whether to keep the
  public IP (about $40 a year) or replace it with a Cloudflare Tunnel, which needs a domain.
- **By about 2027-11-20:** back up, then delete the resource group. After 12 months everything bills at normal
  rates.
- **Watch:** a $1/month budget alert; the subscription Overview's *Top free services → Limit exceeded*, which must
  stay 0; and Cost Management → Cost analysis.

## Not done yet

- **Deploy on merge from GitHub Actions.** The script is ready for it; it would need an Azure service principal in
  GitHub secrets. Not done: the owner deploys by hand.
- **Playwright smoke tests** against the live site.
- **A least-privilege database login for the app.** The app uses the server admin `kitchenadmin`, because migrations
  create the `kitchen_ai_reader` role, which needs CREATEROLE.
- **Uptime alerts.** Azure Monitor alert rules are billed; a free external checker would do.
