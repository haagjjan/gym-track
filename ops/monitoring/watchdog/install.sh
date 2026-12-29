#!/usr/bin/env bash

# Installs the watchdog and the start page on gym-prod. Restarts nothing. Safe to run again.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly SCRIPT_DIR
readonly ROOT="/srv/gym-tracker"

[[ "${EUID}" -eq 0 && -d "${ROOT}/deploy/monitoring/grafana/dashboards" ]] \
  || { printf 'STOP: run this with sudo on gym-prod\n' >&2; exit 1; }

install -o root -g root -m 0644 "${SCRIPT_DIR}/../grafana/dashboards/start.json" \
  "${ROOT}/deploy/monitoring/grafana/dashboards/start.json"
install -o root -g gym-tracker -m 0750 "${SCRIPT_DIR}/monitoring-watchdog.sh" \
  "${ROOT}/scripts/monitoring-watchdog.sh"
for unit in gym-monitoring-watchdog.service gym-monitoring-watchdog.timer; do
  install -o root -g gym-tracker -m 0640 "${SCRIPT_DIR}/${unit}" "${ROOT}/deploy/systemd/${unit}"
  install -o root -g root -m 0644 "${SCRIPT_DIR}/${unit}" "/etc/systemd/system/${unit}"
done
systemctl daemon-reload
systemctl enable --now gym-monitoring-watchdog.timer
systemctl start gym-monitoring-watchdog.service

docker ps -a --filter name=gym-tracker- --format '{{.Names}}: {{.Status}}'
printf 'MONITORING READY\n'
