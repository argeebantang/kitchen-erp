#!/usr/bin/env bash
# One-command deploy to the Azure VM (docs/deployment.md). Run in WSL:
#
#   deploy/deploy.sh          build this commit, push it, migrate, restart
#   deploy/deploy.sh <tag>    run an image already in the registry (a rollback)
#
# Needs Docker running and an Azure CLI login: `az login --tenant <directory id>`
# (device-code login is blocked by the directory's security defaults). It talks
# to the VM through `az vm run-command`, so no SSH key or passphrase is needed.
set -euo pipefail

REGISTRY=acrkitchenerptw
IMAGE=$REGISTRY.azurecr.io/kitchen-erp
GROUP=argee-kitchen-erp
VM=vm-kitchenerp-tw
SITE=https://kitchenerp-argee.taiwannorth.cloudapp.azure.com

cd "$(git rev-parse --show-toplevel)"

if [ $# -ge 1 ]; then
  tag=$1
  if ! az acr repository show-tags --name $REGISTRY --repository kitchen-erp -o tsv | grep -qx "$tag"; then
    echo "No image $tag in $REGISTRY" >&2; exit 1
  fi
else
  # The tag is the commit, so it must name exactly what is in the image.
  if [ -n "$(git status --porcelain)" ]; then
    echo "Uncommitted changes: commit first, so the image tag names exactly what runs." >&2; exit 1
  fi
  tag=$(git rev-parse --short HEAD)
  az acr login --name $REGISTRY >/dev/null
  docker build --platform linux/amd64 -t "$IMAGE:$tag" .
  docker push "$IMAGE:$tag"
fi

# The remote script, with this tag and this checkout's server files on top.
script=$(mktemp)
trap 'rm -f -- "$script"' EXIT
{
  printf 'TAG=%q\n' "$tag"
  printf 'FILES=%q\n' "$(tar -C deploy -cz compose.yml Caddyfile backup.sh | base64 -w0)"
  cat deploy/remote-deploy.sh
} > "$script"

echo "== running on $VM (takes a minute)"
az vm run-command invoke -g $GROUP -n $VM --command-id RunShellScript \
  --scripts @"$script" --query 'value[0].message' -o tsv

# The site must answer before we call it done.
for _ in 1 2 3 4 5 6; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/login" || true)
  [ "$code" = 200 ] && { echo "== $tag is live: $SITE"; exit 0; }
  sleep 5
done
echo "== $SITE/login answered $code, check: docker compose logs app" >&2
exit 1
