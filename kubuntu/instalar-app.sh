#!/bin/sh
# Instala o actualiza PyroHorns en Kubuntu con el paquete .deb de la última compilación correcta.
# Necesita la sesión de GitHub CLI (gh auth login). Uso: sh kubuntu/instalar-app.sh
set -eu
REPO=JoytaHkN/PyroHorns
command -v gh >/dev/null || sudo apt-get install -y gh
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
chmod 755 "$TMP"
run=$(gh run list --repo "$REPO" --workflow "Escritorio" --status success --limit 1 --json databaseId -q '.[0].databaseId')
[ -n "$run" ] || { echo "Todavía no hay un paquete compilado."; exit 1; }
gh run download "$run" --repo "$REPO" --dir "$TMP/paquete"
chmod -R a+rX "$TMP/paquete"
sudo apt-get install -y "$(find "$TMP/paquete" -name '*.deb' | head -1)"
echo "✓ PyroHorns instalada o actualizada. Ábrela desde el menú de aplicaciones."
