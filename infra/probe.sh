#!/usr/bin/env bash
set -euo pipefail
url=${1:?}
sha=${2:?}
for attempt in {1..15}; do
  if [[ "$(curl -fsS --max-time 3 "$url/healthz")" == "$sha" ]] &&
    curl -fsS --max-time 3 "$url/" | grep -Fq 'Kite Battle'; then
    exit 0
  fi
  sleep 1
done
echo 'Health or HTML check failed' >&2
exit 1
