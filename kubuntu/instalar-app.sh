#!/bin/sh
# Instala o actualiza PyroHorns en Kubuntu (en Waydroid): la misma app que en el teléfono, de la última compilación correcta.
# Necesita la sesión de GitHub CLI (gh auth login). Uso: sh kubuntu/instalar-app.sh
set -eu
REPO=JoytaHkN/PyroHorns
command -v gh >/dev/null || sudo apt-get install -y gh
if ! command -v waydroid >/dev/null; then
  echo "Instalando Waydroid (pide tu contraseña de sudo)…"
  sudo apt-get install -y curl ca-certificates
  curl -fsSL https://repo.waydro.id | sudo bash
  sudo apt-get install -y waydroid
  sudo waydroid init
  echo "Waydroid instalado. Abre «Waydroid» desde el menú una vez (necesita sesión Wayland) y vuelve a ejecutar este script."
  exit 0
fi
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
run=$(gh run list --repo "$REPO" --workflow "Android PC" --status success --limit 1 --json databaseId -q '.[0].databaseId')
[ -n "$run" ] || { echo "Todavía no hay una compilación para PC."; exit 1; }
gh run download "$run" --repo "$REPO" --dir "$TMP"
apk=$(find "$TMP" -name '*.apk' | head -1)
waydroid app install "$apk"
echo "✓ PyroHorns instalada o actualizada. Ábrela con: waydroid app launch io.github.joytahkn.pyrohorns"
