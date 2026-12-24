#!/usr/bin/env bash
set -euo pipefail
[[ $CHECKSUM =~ ^[a-f0-9]{64}$ && $ID =~ ^sha256:[a-f0-9]{64}$ ]]
echo "$CHECKSUM  release.tar.gz" | sha256sum --check -
docker load -i release.tar.gz
[[ $(docker image inspect "$ID" --format '{{.Id}}') == "$ID" ]]
[[ $(docker image inspect "$ID" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}') == "$GITHUB_SHA" ]]
