#!/usr/bin/env bash
set -euo pipefail
[[ $GITHUB_REPOSITORY == DonnyRZ/kite-battle && $GITHUB_REF == refs/heads/main && $GITHUB_EVENT_NAME == push ]]
api="repos/$GITHUB_REPOSITORY"
gh api "$api/commits/$GITHUB_SHA/pulls" | jq -e --arg sha "$GITHUB_SHA" --arg repo "$GITHUB_REPOSITORY" \
  'any(.[]; .merged_at != null and .merge_commit_sha == $sha and .base.ref == "main" and .head.repo.full_name == $repo)' >/dev/null
[[ $(gh api "$api/commits/$GITHUB_SHA" --jq '.parents | length') == 2 ]]
[[ $(gh api "$api/git/ref/heads/main" --jq '.object.sha') == "$GITHUB_SHA" ]]
