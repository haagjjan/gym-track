#!/usr/bin/env bash

# Optional extra copy on the owner's MacBook, at most once a day and only while it is awake.
# backup-restic.sh runs this while holding the backup lock.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
# shellcheck source=backup-common.sh
source "${SCRIPT_DIR}/backup-common.sh"

require_root
require_command jq
require_command restic

load_restic_environment
load_backup_state

now="$(date +%s)"
if [[ -z "${MACBOOK_REPOSITORY:-}" ]] || (( now - LAST_MACBOOK_COPY_TIMESTAMP < 20 * 60 * 60 )); then
  exit 0
fi
if ! timeout 5 bash -c 'exec 3<>/dev/tcp/127.0.0.1/2222' 2>/dev/null; then
  printf '{"event":"gym_tracker_macbook_copy_skipped","reason":"not_reachable"}\n'
  exit 0
fi

export RESTIC_FROM_REPOSITORY="${RESTIC_REPOSITORY}"
export RESTIC_FROM_PASSWORD_FILE="${RESTIC_PASSWORD_FILE}"
export RESTIC_REPOSITORY="${MACBOOK_REPOSITORY}"

# Removes only locks Restic itself considers stale, left when the MacBook fell asleep mid-copy.
run_restic unlock
run_restic copy --host gym-prod --tag gym-tracker
forget_expired_snapshots
run_restic check

record_macbook_copy "$(date +%s)"
printf '{"event":"gym_tracker_macbook_copy_completed"}\n'
