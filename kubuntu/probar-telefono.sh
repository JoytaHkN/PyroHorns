#!/bin/sh
# Instala en el teléfono conectado por ADB la última compilación correcta y muestra los fallos mientras la usas.
set -eu
REPO=JoytaHkN/PyroHorns
APP=io.github.joytahkn.pyrohorns
command -v adb >/dev/null || sudo apt-get install -y adb
command -v gh >/dev/null || sudo apt-get install -y gh
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
run=$(gh run list --repo "$REPO" --workflow Android --status success --limit 1 --json databaseId -q '.[0].databaseId')
gh run download "$run" --repo "$REPO" --dir "$TMP"
adb install -r "$(find "$TMP" -name '*.apk' | head -1)"
adb logcat -c
adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 3
echo "Usa la app. Ctrl+C para terminar."
adb logcat --pid="$(adb shell pidof -s "$APP")" '*:W'
