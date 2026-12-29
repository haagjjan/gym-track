#!/usr/bin/env bash

# Prepares the second Mac mini (Ubuntu) as the main backup destination. Safe to run again.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
readonly BACKUP_USER="gym-backup"
readonly CHROOT_ROOT="/srv/gym-backup"
readonly AUTHORIZED_KEYS_FILE="/etc/ssh/gym-backup-authorized-keys"
readonly SSH_DROP_IN="/etc/ssh/sshd_config.d/200-gym-tracker-backup.conf"

fail() {
  printf 'STOP: %s\n' "$1" >&2
  exit 1
}

[[ "${EUID}" -eq 0 ]] || fail 'run this script with sudo'
[[ "$#" -eq 1 && -f "$1" ]] || fail "usage: sudo bash $0 PUBLIC_KEY_FILE"
[[ ! -e /srv/gym-tracker ]] || fail 'this is the production server, run it on the other Mac mini'
command -v rsync >/dev/null || fail 'rsync is missing'
public_key="$(tr -d '\r\n' < "$1")"
[[ "${public_key}" =~ ^ssh-ed25519[[:space:]][A-Za-z0-9+/=]+([[:space:]][^[:space:]]+)?$ ]] \
  || fail 'the key file is not one Ed25519 public key'
ls /mnt/nas/server/ >/dev/null 2>&1 || fail 'the NAS folder /mnt/nas/server is not readable'
[[ -n "$(findmnt -n -t cifs -M /mnt/nas/server -o SOURCE)" ]] || fail 'the NAS share is not mounted'

printf '== [1/4] backup account and folders\n'
if ! id "${BACKUP_USER}" >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --home-dir /repository \
    --shell /usr/sbin/nologin "${BACKUP_USER}"
fi
install -d -o root -g root -m 0755 "${CHROOT_ROOT}" "${CHROOT_ROOT}/status"
install -d -o "${BACKUP_USER}" -g "${BACKUP_USER}" -m 0700 "${CHROOT_ROOT}/repository"

printf '== [2/4] SSH access limited to file transfer\n'
printf '%s\n' "${public_key}" > "${AUTHORIZED_KEYS_FILE}"
chmod 0644 "${AUTHORIZED_KEYS_FILE}"
cat > "${SSH_DROP_IN}" <<EOF
Match User ${BACKUP_USER}
    ChrootDirectory ${CHROOT_ROOT}
    ForceCommand internal-sftp -d /repository
    AuthenticationMethods publickey
    AuthorizedKeysFile ${AUTHORIZED_KEYS_FILE}
    PasswordAuthentication no
    KbdInteractiveAuthentication no
    PermitTTY no
    DisableForwarding yes
Match all
EOF
chmod 0644 "${SSH_DROP_IN}"
if ! sshd -t; then
  rm -f -- "${SSH_DROP_IN}"
  fail 'the SSH configuration was not accepted and has been removed again'
fi
systemctl reload ssh.service

printf '== [3/4] nightly NAS copy\n'
install -o root -g root -m 0755 "${SCRIPT_DIR}/copy-to-nas.sh" /usr/local/sbin/gym-backup-copy-to-nas
install -o root -g root -m 0644 "${SCRIPT_DIR}/gym-backup-nas-copy.service" \
  "${SCRIPT_DIR}/gym-backup-nas-copy.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now gym-backup-nas-copy.timer

printf '== [4/4] status\n'
systemctl list-timers gym-backup-nas-copy.timer --no-pager
printf 'Host key: %s\n' "$(ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub | awk '{print $2}')"
printf 'BACKUP DESTINATION READY\n'
