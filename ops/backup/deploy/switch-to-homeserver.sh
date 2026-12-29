#!/usr/bin/env bash

# Makes the second Mac mini the main backup destination of gym-prod and keeps the MacBook as an
# optional copy. Restores the previous setup if anything fails before the test restore passes.
# Safe to run again.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
readonly NEW_SCRIPTS="${SCRIPT_DIR}/../scripts"
readonly NEW_RULES="${SCRIPT_DIR}/../../monitoring/prometheus/rules/alerts.yaml"
readonly ROOT="/srv/gym-tracker"
readonly LIVE_RULES="${ROOT}/deploy/monitoring/prometheus/rules/alerts.yaml"
readonly SECRETS="${ROOT}/secrets"
readonly LAB_ADDRESS="${LAB_ADDRESS:-192.168.1.111}"
readonly SCRIPTS=(backup-common.sh backup-maintenance.sh backup-restic.sh backup-macbook-copy.sh)
readonly SETTINGS=(restic-environment restic-ssh-config restic-known-hosts)

# The installed versions this change was written against (2026-12-29).
declare -rA KNOWN=(
  [backup-common.sh]=5a7b61ededf64c08f67c0ccb84b33c4d303d365d23dd77f1f2c6334b65365bcd
  [backup-maintenance.sh]=2f1c8ebc32b72e48181b61bf4c719d370b59f78c0aeb8add87bf515031bc6762
  [backup-restic.sh]=1dffe13f2ee3c42c3b6664765e49298b8e9097ab5c1598337ddfda658caf2c67
  [alerts.yaml]=3ef3e0de4c8ab049c3a8ccbf0d6d0338e4a7a4032b9bd7115b3925fa633b0808
)

fail() {
  printf 'STOP: %s\n' "$1" >&2
  exit 1
}
checksum() { sha256sum "$1" | awk '{print $1}'; }

[[ "${EUID}" -eq 0 ]] || fail 'run this script with sudo'
[[ -d "${ROOT}/scripts" ]] || fail 'this is not the production server'
[[ "$#" -eq 1 && -f "$1" ]] || fail "usage: sudo bash $0 LAB_HOST_KEY_FILE"
read -r key_type key_value _ < "$1" || true
[[ "${key_type:-}" == ssh-ed25519 && -n "${key_value:-}" ]] || fail 'invalid host key file'
command -v sftp >/dev/null || fail 'sftp is missing'

printf '== [1/7] checking the installed version\n'
for name in "${SCRIPTS[@]}"; do
  live="${ROOT}/scripts/${name}"
  [[ -f "${NEW_SCRIPTS}/${name}" ]] || fail "missing file: ${name}"
  [[ -e "${live}" ]] || { [[ -z "${KNOWN[${name}]:-}" ]] && continue; fail "not installed: ${name}"; }
  sum="$(checksum "${live}")"
  [[ "${sum}" == "${KNOWN[${name}]:-}" || "${sum}" == "$(checksum "${NEW_SCRIPTS}/${name}")" ]] \
    || fail "${name} was changed on this server"
done

saved="${ROOT}/releases/backup-switch-$(date -u +%Y%m%dT%H%M%SZ)"
install -d -o root -g root -m 0700 "${saved}"
for name in "${SETTINGS[@]}"; do cp -a "${SECRETS}/${name}" "${saved}/"; done
for name in "${SCRIPTS[@]}"; do
  [[ ! -e "${ROOT}/scripts/${name}" ]] || cp -a "${ROOT}/scripts/${name}" "${saved}/"
done

finished=0
undo() {
  [[ "${finished}" -eq 0 ]] || return 0
  for name in "${SETTINGS[@]}"; do cp -a "${saved}/${name}" "${SECRETS}/${name}"; done
  for name in "${SCRIPTS[@]}"; do
    if [[ -e "${saved}/${name}" ]]; then
      cp -a "${saved}/${name}" "${ROOT}/scripts/${name}"
    else
      rm -f -- "${ROOT}/scripts/${name}"
    fi
  done
  printf 'STOP: the switch failed, the previous backup setup is active again (copy in %s)\n' "${saved}" >&2
}
trap undo EXIT

printf '== [2/7] connection to the backup Mac mini\n'
exec 9>/run/lock/gym-tracker-backup.lock
flock -w 900 9 || fail 'a backup is still running, try again later'
if ! grep -q '^Host gym-backup-lab$' "${SECRETS}/restic-ssh-config"; then
  cat >> "${SECRETS}/restic-ssh-config" <<EOF

Host gym-backup-lab
    HostName ${LAB_ADDRESS}
    Port 22
    User gym-backup
    IdentityFile ${SECRETS}/restic-sftp-key
    IdentitiesOnly yes
    BatchMode yes
    ConnectTimeout 20
    StrictHostKeyChecking yes
    UserKnownHostsFile ${SECRETS}/restic-known-hosts
    ServerAliveInterval 60
    ServerAliveCountMax 5
EOF
fi
host_key_line="${LAB_ADDRESS} ${key_type} ${key_value}"
grep -qxF "${host_key_line}" "${SECRETS}/restic-known-hosts" \
  || printf '%s\n' "${host_key_line}" >> "${SECRETS}/restic-known-hosts"
sftp -q -F "${SECRETS}/restic-ssh-config" -b - gym-backup-lab <<< 'ls /repository' >/dev/null \
  || fail 'no connection, has the setup script run on the other Mac mini?'

printf '== [3/7] new scripts and settings\n'
for name in "${SCRIPTS[@]}"; do
  install -o root -g gym-tracker -m 0750 "${NEW_SCRIPTS}/${name}" "${ROOT}/scripts/${name}"
done
if ! grep -q '^MACBOOK_REPOSITORY=' "${SECRETS}/restic-environment"; then
  sed -i 's/^RESTIC_REPOSITORY=/MACBOOK_REPOSITORY=/' "${SECRETS}/restic-environment"
  printf "RESTIC_REPOSITORY='sftp:gym-backup-lab:gym-tracker'\n" >> "${SECRETS}/restic-environment"
fi
(
  # shellcheck source=../scripts/backup-common.sh
  source "${ROOT}/scripts/backup-common.sh"
  load_restic_environment
  [[ "${RESTIC_REPOSITORY}" == sftp:gym-backup-lab:gym-tracker && -n "${MACBOOK_REPOSITORY:-}" ]] \
    || fail 'the backup settings do not look as expected'
  if ! run_restic cat config >/dev/null 2>&1; then
    run_restic init
  fi
)
exec 9>&-

printf '== [4/7] first backup (up to 10 minutes longer if the MacBook is awake)\n'
systemctl start gym-tracker-backup.service || fail 'the backup failed, see: journalctl -u gym-tracker-backup.service'

printf '== [5/7] test restore from the backup Mac mini\n'
if ! "${ROOT}/scripts/restore-test-postgres.sh"; then
  # The test compares row counts with the live database, so new data in between fails it once.
  printf 'Trying once more with a fresh backup\n'
  systemctl start gym-tracker-backup.service
  "${ROOT}/scripts/restore-test-postgres.sh"
fi
finished=1

printf '== [6/7] weekly check\n'
systemctl start gym-tracker-backup-maintenance.service \
  || printf 'WARNING: the weekly check failed, see: journalctl -u gym-tracker-backup-maintenance.service\n'

printf '== [7/7] alerts\n'
rules_sum="$(checksum "${LIVE_RULES}")"
prometheus="$(docker ps -q --filter name='^gym-tracker-prometheus-1$')"
if [[ "${rules_sum}" == "$(checksum "${NEW_RULES}")" ]]; then
  printf 'already up to date\n'
elif [[ "${rules_sum}" != "${KNOWN[alerts.yaml]}" || -z "${prometheus}" ]]; then
  printf 'WARNING: alerts not updated, the live rules differ from the repository or Prometheus is down\n'
else
  cp -a "${LIVE_RULES}" "${saved}/"
  install -o root -g nogroup -m 0640 "${NEW_RULES}" "${LIVE_RULES}"
  if docker exec "${prometheus}" promtool check rules /etc/prometheus/rules/alerts.yaml; then
    docker kill --signal=HUP "${prometheus}" >/dev/null
  else
    cp -a "${saved}/alerts.yaml" "${LIVE_RULES}"
    printf 'WARNING: alerts not updated, Prometheus did not accept them\n'
  fi
fi
printf 'BACKUP SWITCH DONE. Previous files: %s\n' "${saved}"
