#!/usr/bin/env bash
# Installed read-only by the operator. Run before any workflow step.
set -eu
[[ ${GITHUB_REPOSITORY:-} == DonnyRZ/kite-battle ]]
[[ ${GITHUB_EVENT_NAME:-} == push && ${GITHUB_REF:-} == refs/heads/main ]]
[[ ${GITHUB_WORKFLOW:-} == 'Kite Battle CI/CD' && ${GITHUB_JOB:-} == deploy ]]
