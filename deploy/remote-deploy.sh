# Runs ON the VM, sent by deploy/deploy.sh through `az vm run-command` (as root).
# deploy.sh puts two lines above this one: TAG (the image to run) and FILES
# (compose.yml, Caddyfile and backup.sh as a base64 tar.gz).
set -e
sudo -u azureuser -H env TAG="$TAG" FILES="$FILES" bash -s <<'AS_USER' 2>&1 | sed -E 's#(postgres(ql)?://[^:]+:)[^@]+@#\1***@#g'
set -e
cd ~/kitchen-erp

# 1. This commit's server files, and the image tag to run.
echo "$FILES" | base64 -d | tar -xz
chmod +x backup.sh
sed -i "s/^TAG=.*/TAG=$TAG/" .env
echo "== deploying $TAG"

# 2. Pull with the VM's managed identity (AcrPull on the registry, no password).
#    </dev/null everywhere: this script arrives on stdin, and docker compose
#    reads stdin, so without it the first compose command eats the rest.
az login --identity --allow-no-subscriptions -o none
az acr login --name acrkitchenerptw >/dev/null 2>&1
docker compose pull -q app </dev/null

# 3. Database first: a failed migration stops here, the old version keeps running.
docker compose run --rm --no-deps -T migrate </dev/null 2>&1 | tail -1

# 4. Swap the containers, then drop images unused for a week (keeps the last
#    version around for a rollback: deploy/deploy.sh <old tag>).
docker compose up -d --remove-orphans </dev/null 2>&1 | grep -E "Recreate|Started|Error" || true
docker image prune -af --filter "until=168h" >/dev/null

# 5. Nightly backup at 02:00 Manila (18:00 UTC; the VM's clock is UTC).
#    (|| true: grep -v finds nothing on an empty crontab, and set -e would stop.)
{ crontab -l 2>/dev/null | grep -v 'kitchen-erp/backup.sh' || true; \
  echo '0 18 * * * $HOME/kitchen-erp/backup.sh >> $HOME/backups/backup.log 2>&1'; } | crontab -
echo "== backup cron: $(crontab -l | grep -c 'kitchen-erp/backup.sh') line"

sleep 8
docker compose ps --format '{{.Service}}\t{{.Image}}\t{{.Status}}'
AS_USER
