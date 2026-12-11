#!/bin/bash
#
# Obal pre cron (vzor: scripts/sync-om/cron.sh). Jediné miesto, kde sa
# rozhoduje, kam sa loguje.
#
#   ./scripts/sync-external/cron.sh [ďalšie argumenty pre index.ts]
#
# Adresár logu: `EXTERNAL_SYNC_LOG_DIR`, inak `/var/log/external-sync` (ak sa doň
# dá písať), inak `/opt/maxiticket/logs/external-sync`.
#
# `flock` zabráni dvom behom naraz — Ticketmaster má denný limit požiadaviek
# a dva súbežné behy by ho míňali dvakrát.

set -u
cd /opt/maxiticket/app || exit 1

if [ -n "${EXTERNAL_SYNC_LOG_DIR:-}" ]; then
  LOG_DIR="$EXTERNAL_SYNC_LOG_DIR"
elif [ -w /var/log/external-sync ] 2>/dev/null; then
  LOG_DIR=/var/log/external-sync
else
  LOG_DIR=/opt/maxiticket/logs/external-sync
fi
mkdir -p "$LOG_DIR" 2>/dev/null || LOG_DIR=/tmp

exec >>"$LOG_DIR/sync.log" 2>&1
exec flock -n "$LOG_DIR/.sync.lock" node scripts/sync-external/index.ts "$@"
