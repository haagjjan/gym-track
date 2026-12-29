#!/usr/bin/env bash

# Prometheus cannot report its own failure. This runs every five minutes outside Docker, starts
# stopped monitoring containers again and tells the owner on Telegram without Alertmanager.

set -euo pipefail

readonly SECRETS="/srv/gym-tracker/secrets"
readonly STATE_FILE="/var/lib/gym-monitoring-watchdog/problems"
readonly SERVICES=(prometheus alertmanager node-exporter cadvisor postgres-exporter grafana)

running() {
  [[ "$(docker inspect -f '{{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' \
    "gym-tracker-$1-1" 2>/dev/null)" =~ ^true\ (healthy|starting)?$ ]]
}

# The token goes in through stdin, so it never shows up in the process list.
notify() {
  curl --silent --show-error --fail --max-time 20 --output /dev/null \
    --data-urlencode "chat_id=$(tr -d '[:space:]' < "${SECRETS}/alerting-telegram-chat-id")" \
    --data-urlencode "text=$1" --config - \
    <<< "url = \"https://api.telegram.org/bot$(tr -d '[:space:]' < "${SECRETS}/alerting-telegram-bot-token")/sendMessage\""
}

stopped=()
for service in "${SERVICES[@]}"; do
  running "${service}" || stopped+=("${service}")
done

restarted=()
broken=()
if [[ "${#stopped[@]}" -gt 0 ]]; then
  for service in "${stopped[@]}"; do
    docker restart "gym-tracker-${service}-1" >/dev/null 2>&1 || true
  done
  sleep "${WATCHDOG_WAIT_SECONDS:-45}"
  for service in "${stopped[@]}"; do
    if running "${service}"; then restarted+=("${service}"); else broken+=("${service}"); fi
  done
fi

if [[ "${#restarted[@]}" -gt 0 ]]; then
  printf 'restarted: %s\n' "${restarted[*]}"
  notify "GymTrack monitoring: ${restarted[*]} had stopped and is running again. Nothing to do." || true
fi

mkdir -p "$(dirname "${STATE_FILE}")"
previous="$(cat "${STATE_FILE}" 2>/dev/null || true)"
current="${broken[*]:-}"
if [[ -n "${current}" ]]; then
  printf 'not running: %s\n' "${current}" >&2
  # Once per change and once a day, not every five minutes.
  if [[ "${current}" != "${previous}" || -n "$(find "${STATE_FILE}" -mmin +1440 2>/dev/null)" ]]; then
    notify "GymTrack monitoring: ${current} is not running and could not be restarted. Alerts may be missing. Check on gym-prod: sudo docker ps -a" \
      && printf '%s' "${current}" > "${STATE_FILE}"
  fi
  exit 1
fi
rm -f -- "${STATE_FILE}"
