#!/usr/bin/env bash
set -euo pipefail
[[ $GITHUB_REPOSITORY == DonnyRZ/kite-battle && $GITHUB_REF == refs/heads/main && $GITHUB_EVENT_NAME == push ]]
api="repos/$GITHUB_REPOSITORY"
gh api "$api/commits/$GITHUB_SHA/pulls" --jq '.[] | select(.merged_at and .base.ref=="main") | [.merge_commit_sha,.head.repo.full_name] | join(" ")' | grep -Fx "$GITHUB_SHA $GITHUB_REPOSITORY"
[[ $(gh api "$api/commits/$GITHUB_SHA" --jq '.parents | length') == 2 ]]
[[ $(gh api "$api/git/ref/heads/main" --jq '.object.sha') == "$GITHUB_SHA" ]]
