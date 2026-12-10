#!/bin/sh
# Deja el motor del PC visible en 127.0.0.1:8808 de cada Android conectado por ADB (teléfono, tablet o Waydroid).
# Cable: activa «Depuración USB». Sin cable: en el teléfono, «Depuración inalámbrica» → «Vincular», y aquí
#   adb pair IP:PUERTO   y después   adb connect IP:PUERTO
set -eu
command -v adb >/dev/null || sudo apt-get install -y adb
devices=$(adb devices | awk 'NR>1 && $2=="device" {print $1}')
[ -n "$devices" ] || { echo "No hay ningún dispositivo conectado (adb devices)."; exit 1; }
for d in $devices; do
  adb -s "$d" reverse tcp:8808 tcp:8808
  echo "✓ $d ya ve el motor del PC. En la app: menú → Mi PC → Comprobar."
done
