# ADR 0031 - Second Mac Mini as Main Backup Destination

## Status

Accepted and in effect on production since 2026-12-29.

Replaces the destination in ADR 0010 and makes the tunnel of ADR 0018 optional. Encryption,
restricted SFTP access and the 30-day limit of ADR 0013 stay as they are.

## Context

The only backup destination was the owner's MacBook, reached through a tunnel that exists only
while the MacBook is awake. Between 1 and 29 December 2026, 87 of 112 backup runs failed. The
longest gap was about four days, against a 24-hour recovery point objective. The weekly
retention and repository check failed on 13, 20 and 27 December.

The home network also has a second Mac mini (Ubuntu) and a NAS. Production can reach the Mac
mini directly, and the Mac mini already has the NAS mounted. ADR 0010 and ADR 0018 both named an
always-on second Mac mini as the preferred improvement.

## Decision

1. **Main copy:** production sends its encrypted Restic snapshots to the second Mac mini, four
   times a day, over SFTP on the home network. The account `gym-backup` is limited to file
   transfer inside its own folder. Production keeps using its existing backup key, and the Mac
   mini's host key is pinned.
2. **Second copy:** the Mac mini copies the encrypted repository to the NAS every night and
   verifies every file by checksum. It has no Restic password, so neither it nor the NAS can
   read the backups. The copy is refused if the NAS is not mounted or if there is no backup from
   the last 48 hours, so a broken or emptied repository does not replace a good copy.
3. **Extra copy:** the MacBook gets a copy at most once a day, when it is awake. A missing or
   failed MacBook copy does not raise an alert.
4. **Alerts:** failed and outdated main backups as before, plus a failed weekly check and an
   outdated NAS copy.
5. The switch keeps the old setup unless a test restore from the new destination passes.

## Consequences

Backups no longer depend on a laptop being open or on a Cloudflare login.

- All always-on copies are in the same home. Fire, theft or a lightning strike can destroy them
  together. The MacBook is the only copy that sometimes leaves the building, and it can be
  outdated. An always-on copy outside the home is still open and should be decided before the
  store release.
- A compromised production host can still change or delete the main repository, and the NAS copy
  follows it the next night. There is no immutable copy.
- NAS snapshots and the NAS recycle bin can keep deleted backup files for longer than 30 days.
  The folder `gym-tracker-backup` must be excluded from both, or their retention kept short
  enough, to respect ADR 0013.
- Restoring needs the Restic password. It must be stored outside production, in the owner's
  password manager.
- The second Mac mini needs a fixed address in the router.
