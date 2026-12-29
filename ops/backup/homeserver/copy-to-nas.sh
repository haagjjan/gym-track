#!/usr/bin/env bash

# Nightly copy of the encrypted backup repository to the NAS. Needs no Restic password:
# Restic names its files after their SHA-256, so the copy can be verified without decrypting it.

set -euo pipefail

readonly REPOSITORY="/srv/gym-backup/repository/gym-tracker"
readonly STATUS_FILE="/srv/gym-backup/status/nas-copy-timestamp"
readonly NAS_MOUNT="/mnt/nas/server"
readonly TARGET="${NAS_MOUNT}/gym-tracker-backup"

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

[[ "${EUID}" -eq 0 ]] || fail 'run this script as root'
exec 9>/run/lock/gym-backup-nas-copy.lock
flock -n 9 || fail 'another NAS copy is running'

# Listing the folder triggers the automount. Without the share this would fill the local disk.
ls "${NAS_MOUNT}/" >/dev/null || fail 'the NAS folder is not readable'
[[ -n "$(findmnt -n -t cifs -M "${NAS_MOUNT}" -o SOURCE)" ]] || fail 'the NAS share is not mounted'

[[ -f "${REPOSITORY}/config" ]] || fail 'the backup repository does not exist yet'
[[ -n "$(find "${REPOSITORY}/snapshots" -type f -mmin -2880 -print -quit)" ]] \
  || fail 'no backup from the last 48 hours, so the NAS copy is left as it is'

for _ in $(seq 1 30); do
  [[ -n "$(find "${REPOSITORY}/locks" -type f -mmin -30 -print -quit)" ]] || break
  sleep 60
done
[[ -z "$(find "${REPOSITORY}/locks" -type f -mmin -30 -print -quit)" ]] \
  || fail 'a backup is still running'

# Comparing checksums also replaces files that were damaged on the NAS.
copy() {
  rsync -rt --checksum --chmod=D0775,F0664 --exclude=/locks --exclude='*-tmp-*' "$@"
}

mkdir -p "${TARGET}"
# Snapshots go last and deletions after that, so an interrupted copy stays restorable.
copy --exclude=/snapshots "${REPOSITORY}/" "${TARGET}/"
copy "${REPOSITORY}/snapshots/" "${TARGET}/snapshots/"
copy --delete-after "${REPOSITORY}/" "${TARGET}/"
mkdir -p "${TARGET}/locks"

cmp -s "${REPOSITORY}/config" "${TARGET}/config" || fail 'the copied repository config differs'
(
  cd "${TARGET}"
  find data index keys snapshots -type f -printf '%f  %p\n' | sha256sum --check --strict --quiet
) || fail 'a copied file does not match its checksum'

date +%s | tr -d '\n' > "${STATUS_FILE}.tmp"
chmod 0644 "${STATUS_FILE}.tmp"
mv -f "${STATUS_FILE}.tmp" "${STATUS_FILE}"
printf 'NAS COPY OK: %s snapshots, %s\n' \
  "$(find "${TARGET}/snapshots" -type f | wc -l)" "$(du -sh "${TARGET}" | cut -f1)"
