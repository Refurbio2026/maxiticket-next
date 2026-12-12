#!/usr/bin/env bash
# Prehliadač bez okna (Chromium headless shell) na kontrolu webu tak, ako ho
# vidí návštevník — bez roota a mimo repa, rovnako ako klient PostgreSQL
# v /opt/maxiticket/restore/pg18.
#
# PREČO: 11. 12. 2026 bol web 2 h mŕtvy v prehliadači (build bez VITE_
# premenných), pričom curl, assety aj strážca hlásili 200.
#
#   scripts/prehliadac/nainstaluj.sh [cieľ]     default /opt/maxiticket/prehliadac
#
# Opakované spustenie je neškodné. ~250 MB na disku.
set -euo pipefail
CIEL="${1:-/opt/maxiticket/prehliadac}"
VERZIA="1.66.0"   # playwright-core; prehliadač je zviazaný s verziou

mkdir -p "$CIEL/deb" "$CIEL/root"
cd "$CIEL"
[ -f package.json ] || echo '{"name":"prehliadac","private":true}' > package.json
npm install --no-audit --no-fund --silent "playwright-core@$VERZIA"
PLAYWRIGHT_BROWSERS_PATH="$CIEL/browsers" npx --yes playwright-core install chromium-headless-shell

# Systémové knižnice, ktoré server nemá (bez roota: stiahnuť .deb a rozbaliť).
cd "$CIEL/deb"
apt-get download -q libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libxrender1 libxi6 \
  libgbm1 libasound2t64 libwayland-server0 libdrm2 >/dev/null
for d in *.deb; do dpkg-deb -x "$d" "$CIEL/root"; done

BIN=$(find "$CIEL/browsers" -name chrome-headless-shell -type f | head -1)
CHYBA=$(LD_LIBRARY_PATH="$CIEL/root/usr/lib/x86_64-linux-gnu" ldd "$BIN" | grep "not found" || true)
if [ -n "$CHYBA" ]; then
  echo "Chýbajú knižnice:"; echo "$CHYBA"; exit 1
fi
echo "Hotovo: $CIEL"
