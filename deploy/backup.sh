#!/usr/bin/env bash
# Nightly database backup, run on the VM by cron (deploy/remote-deploy.sh adds
# the cron line). Azure also keeps 7 days of its own backups, but restoring one
# creates a second database server, which is not free; this dump restores
# anywhere, including your laptop:
#
#   scp kitchen:~/backups/<file>.dump .            (copy one home)
#   pg_restore --no-owner --no-privileges -d <database> <file>.dump
#
# Keeps 14 days in ~/backups. Reads DATABASE_URL from the .env next to it.
set -euo pipefail
cd "$(dirname "$0")"

dir="$HOME/backups"
mkdir -p "$dir"
url=$(sed -n 's/^DATABASE_URL="\(.*\)"$/\1/p' .env)
url="${url%%\?*}?sslmode=require"     # Prisma's ?schema=… means nothing to pg_dump
file="$dir/kitchen_erp-$(date -u +%Y-%m-%dT%H%MZ).dump"

# The URL goes in as an environment variable, so it never shows in `ps`.
docker run --rm -e URL="$url" postgres:16-alpine \
  sh -c 'pg_dump --format=custom --no-owner --dbname="$URL"' > "$file.part"

# A dump of a seeded database is hundreds of kB; a tiny file means it failed.
if [ "$(stat -c %s "$file.part")" -lt 10000 ]; then
  echo "$(date -u +%FT%TZ) backup FAILED: $file.part is too small" >&2
  exit 1
fi
mv "$file.part" "$file"
find "$dir" -name 'kitchen_erp-*.dump' -mtime +14 -delete
echo "$(date -u +%FT%TZ) backup ok: $file ($(du -h "$file" | cut -f1))"
