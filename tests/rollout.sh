#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GITHUB_WORKSPACE="$tmp"
export GOOGLE_CLIENT_ID=test.apps.googleusercontent.com
mkdir -p "$tmp/infra" "$tmp/state"
sed "s@^root=/var/www/kite-battle/prod@root=$tmp/state@" infra/deploy.sh > "$tmp/test.sh"
export sha=1111111111111111111111111111111111111111
image=sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
id() { if [[ $1 == -un ]]; then echo kite-deploy; else echo 101; fi; }
docker() {
  case "$*" in
    *image.revision*) echo "$sha" ;;
    *image.source*) echo https://github.com/DonnyRZ/kite-battle ;;
    "container inspect "*) return 1 ;;
    "run -d --name kite-prod-gateway "*)
      [[ "$*" == *"--cap-drop ALL --cap-add NET_BIND_SERVICE "* ]] || return 1
      echo gateway ;;
    "run "*)
      [[ "$*" == *"--env DATA_DIR=/data --env GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID "* ]] || return 1
      [[ "$*" == *"-v $GITHUB_WORKSPACE/state/data:/data:rw,z "* ]] || return 1
      echo container ;;
    "exec "*) echo reload >> "$GITHUB_WORKSPACE/events" ;;
  esac
}
export -f id docker
if ! command -v flock >/dev/null; then
  flock() { [[ $1 == -w && $2 == 60 && $3 == 9 ]]; }
  export -f flock
fi
cat > "$tmp/infra/probe.sh" <<'EOF'
[[ "$1" != "${FAIL_URL:-none}" ]]
EOF
route="$tmp/state/gateway/Caddyfile"
if bash "$tmp/test.sh" "$sha" "$image" 2>/dev/null; then exit 1; fi
[[ ! -e "$route" ]]
mkdir "$tmp/state/data"
echo preserved > "$tmp/state/data/marker"
bash "$tmp/test.sh" "$sha" "$image"
grep -q '^# blue ' "$route"
cp "$route" "$tmp/original"
if FAIL_URL=http://127.0.0.1:18433 bash "$tmp/test.sh" "$sha" "$image"; then exit 1; fi
cmp "$route" "$tmp/original"
if APP_URL=https://test.invalid FAIL_URL=https://test.invalid bash "$tmp/test.sh" "$sha" "$image"; then exit 1; fi
cmp "$route" "$tmp/original"
[[ $(wc -l < "$tmp/events") == 2 ]]
bash "$tmp/test.sh" "$sha" "$image"
grep -q '^# green ' "$route"
grep -qx preserved "$tmp/state/data/marker"
