#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(id -un) == kite-deploy || ( $EUID == 0 && ${KITE_BROKER:-} == 1 ) ]]
sha=${1:?}
image=${2:?}
[[ $sha =~ ^[a-f0-9]{40}$ && $image =~ ^sha256:[a-f0-9]{64}$ ]]
[[ $(docker inspect --type image --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image") == "$sha" ]]
[[ $(docker inspect --type image --format '{{index .Config.Labels "org.opencontainers.image.source"}}' "$image") == https://github.com/DonnyRZ/kite-battle ]]
root=/var/www/kite-battle/prod
cd "$root"
exec 9>deploy.lock
flock -w 60 9
[[ -d "$root/data" && ! -L "$root/data" ]] || {
  echo 'Provision the persistent data directory for UID 10101 before deploying.' >&2
  exit 1
}
mkdir -p gateway
route=gateway/Caddyfile
edge=kite-prod-gateway
stable=http://127.0.0.1:18431
old=
slot=blue
port=18432
if [[ -f $route ]]; then
  read -r marker old previous < "$route"
  [[ $marker == '#' && $previous =~ ^[a-f0-9]{40}$ ]]
  case "$old" in
    blue) slot=green; port=18433 ;;
    green) ;;
    *) exit 1 ;;
  esac
  bash "$GITHUB_WORKSPACE/infra/probe.sh" "$stable" "$previous"
  cp "$route" gateway/rollback
elif docker container inspect "$edge" >/dev/null 2>&1; then
  echo 'Gateway exists without a route' >&2
  exit 1
fi
candidate=kite-prod-$slot
if docker container inspect "$candidate" >/dev/null 2>&1; then
  [[ $(docker inspect -f '{{index .Config.Labels "app"}}' "$candidate") == kite-battle-prod ]]
  docker rm -f "$candidate" >/dev/null
fi
docker run -d --name "$candidate" --label app=kite-battle-prod --restart unless-stopped \
  --read-only --tmpfs /tmp:rw,nodev,nosuid,noexec,size=32m --cap-drop ALL \
  --security-opt no-new-privileges --log-opt max-size=5m --log-opt max-file=3 \
  --env DATA_DIR=/data --env "GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID:-}" \
  -v "$root/data:/data:rw,z" \
  -p "127.0.0.1:$port:8080" "$image"
bash "$GITHUB_WORKSPACE/infra/probe.sh" "http://127.0.0.1:$port" "$sha"
printf '# %s %s\n{\n admin 127.0.0.1:18439\n auto_https off\n}\nhttp://:18431 {\n bind 127.0.0.1\n reverse_proxy 127.0.0.1:%s\n}\n' "$slot" "$sha" "$port" > gateway/next
reload() { docker exec "$edge" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile --address 127.0.0.1:18439; }
started=
recover() {
  trap - ERR
  if [[ -n $old ]]; then
    cp -p gateway/rollback gateway/restore
    mv gateway/restore "$route"
    reload
    bash "$GITHUB_WORKSPACE/infra/probe.sh" "$stable" "$previous"
  else
    if [[ -n $started ]]; then docker rm -f "$started"; fi
    mv "$route" gateway/failed
  fi
  exit 1
}
if [[ ${KITE_BROKER:-} == 1 ]]; then
  # Keep the shared Caddy container able to read configuration across reloads.
  chown kite-deploy:kite-deploy gateway/next gateway/rollback
  [[ -n "$old" ]]
  pid=$(docker inspect -f '{{.State.Pid}}' "kite-prod-$old")
  [[ $pid =~ ^[1-9][0-9]*$ ]]
  for attempt in {1..90}; do
    active=$(nsenter -t "$pid" -n ss -Htn state established '( sport = :8080 )')
    [[ -z "$active" ]] && break
    sleep 2
  done
  [[ -z "$active" ]] || { echo "Previous slot still busy"; exit 1; }
  RELEASE_SHA="$sha" python3 -I "$GITHUB_WORKSPACE/infra/release.py" head
fi
mv gateway/next "$route"
trap recover ERR
if [[ -n $old ]]; then
  reload
else
  started=$(docker run -d --name "$edge" --restart unless-stopped --network host \
    --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --cap-add NET_BIND_SERVICE --security-opt no-new-privileges \
    -e XDG_CONFIG_HOME=/tmp -e XDG_DATA_HOME=/tmp --tmpfs /tmp \
    -v "$root/gateway:/etc/caddy:ro,Z" caddy:2-alpine)
fi
bash "$GITHUB_WORKSPACE/infra/probe.sh" "$stable" "$sha"
if [[ -n ${APP_URL:-} ]]; then
  [[ $APP_URL =~ ^https://[a-zA-Z0-9.-]+$ ]]
  bash "$GITHUB_WORKSPACE/infra/probe.sh" "$APP_URL" "$sha"
fi
trap - ERR
