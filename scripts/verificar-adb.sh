#!/bin/sh
# Verificación de PyroHorns por ADB con un equipo Android conectado a este computador (Linux). Etapa 1 del plan
# `docs/planes/verificacion-adb.md`: conocer el equipo, instalar el APK y quitar el límite de procesos de Android.
# Sirve para cualquier celular o tablet con Android (Huawei incluido). Los comandos de Android están por confirmar en cada marca:
# el script lee los valores de vuelta y dice qué quedó y qué no.
#
# Uso:  sh scripts/verificar-adb.sh ficha                       → datos del equipo y estado del límite (no cambia nada)
#       sh scripts/verificar-adb.sh preparar [--apk archivo]    → instala el APK, da permisos y quita el límite (pregunta antes)
#       sh scripts/verificar-adb.sh limite [--restaurar]        → solo el límite de procesos
#       sh scripts/verificar-adb.sh cierres                     → cierres de la app que registró Android (¿hubo SIGKILL?)
#   Opciones: --serie ID (si hay varios equipos), --si (acepta los cambios sin preguntar), --no (nunca cambia ajustes).
set -u
APP=io.github.joytahkn.pyrohorns
REPO=JoytaHkN/PyroHorns
SRC="$(cd "$(dirname "$0")/.." && pwd)"
ADB="${ADB:-adb}"
SERIE="${ANDROID_SERIAL:-}"
RESP=""   # "si", "no" o vacío (preguntar)
APK=""
RESTAURAR=0

cmd="${1:-}"
[ $# -gt 0 ] && shift
while [ $# -gt 0 ]; do
  case "$1" in
    --serie) SERIE="${2:-}"; shift ;;
    --si) RESP=si ;;
    --no) RESP=no ;;
    --apk) APK="${2:-}"; shift ;;
    --restaurar) RESTAURAR=1 ;;
    *) echo "Opción desconocida: $1"; exit 2 ;;
  esac
  shift
done

a() { if [ -n "$SERIE" ]; then "$ADB" -s "$SERIE" "$@"; else "$ADB" "$@"; fi; }
sh_() { a shell "$@" 2>&1 | tr -d '\r'; }
prop() { sh_ getprop "$1"; }

# ---------------------------------------------------------------- conexión
elegir_equipo() {
  command -v "$ADB" >/dev/null 2>&1 || { echo "Falta adb. Instálalo: sudo apt install adb (Debian/Ubuntu), sudo pacman -S android-tools (Arch/CachyOS) o sudo dnf install android-tools (Fedora)."; exit 1; }
  lista="$("$ADB" devices 2>/dev/null | tr -d '\r' | awk 'NR>1 && NF>=2 {print $1 " " $2}')"
  listos="$(printf '%s\n' "$lista" | awk '$2=="device"{print $1}')"
  n="$(printf '%s' "$listos" | grep -c .)"
  if [ -n "$SERIE" ]; then
    printf '%s\n' "$listos" | grep -qx "$SERIE" && return 0
    echo "El equipo $SERIE no está listo. Lo que ve adb:"; printf '%s\n' "${lista:-(nada)}"; exit 1
  fi
  if [ "$n" -eq 1 ]; then SERIE="$listos"; return 0; fi
  if [ "$n" -gt 1 ]; then echo "Hay varios equipos conectados; elige uno con --serie ID:"; printf '%s\n' "$listos"; exit 2; fi
  if printf '%s' "$lista" | grep -q unauthorized; then
    echo "El equipo pide permiso: mira su pantalla y toca «Permitir» en «¿Permitir la depuración USB?» (marca «Permitir siempre desde este equipo»)."
  else
    echo "No hay ningún equipo conectado. Pasos con USB:"
    echo "  1. Ajustes → Acerca del teléfono/tablet → toca 7 veces «Número de compilación» (activa Opciones de desarrollador)."
    echo "  2. Opciones de desarrollador → activa «Depuración USB». En Huawei, también «Permitir la depuración ADB en modo solo carga»."
    echo "  3. Conecta el cable y, en el aviso del USB, elige «Transferir archivos». Acepta la huella del computador."
  fi
  exit 1
}

# ---------------------------------------------------------------- ficha
SDK=0
leer_sdk() { SDK="$(prop ro.build.version.sdk)"; case "$SDK" in ''|*[!0-9]*) SDK=0 ;; esac; }

ficha() {
  leer_sdk
  if [ "$SDK" -eq 0 ]; then
    echo "Este equipo no responde como Android (¿HarmonyOS NEXT? usa «hdc» y no corre APK de Android). No se puede continuar."
    exit 1
  fi
  echo "== Equipo =="
  echo "Marca y modelo: $(prop ro.product.brand) $(prop ro.product.model)"
  echo "Android: $(prop ro.build.version.release) (SDK $SDK) · arquitectura $(prop ro.product.cpu.abi)"
  hw="$(prop hw_sc.build.platform.version)"; [ -n "$hw" ] && echo "HarmonyOS/EMUI: $hw"
  echo "Batería: $(sh_ dumpsys battery | awk -F': ' '/level/{print $2 "%"}')"
  echo "Espacio libre en datos: $(sh_ df -h /data | awk 'NR==2{print $4}')"
  inst="$(sh_ dumpsys package "$APP" | awk -F= '/versionName=/{print $2; exit}')"
  echo "PyroHorns instalado: ${inst:-no}"
  echo "== Límite de procesos de Android =="
  if [ "$SDK" -lt 31 ]; then
    echo "Android 11 o anterior: no tiene este límite, no hace falta cambiar nada."
  else
    echo "settings_enable_monitor_phantom_procs = $(sh_ settings get global settings_enable_monitor_phantom_procs) (false = límite quitado)"
    echo "max_phantom_processes = $(sh_ device_config get activity_manager max_phantom_processes) (por defecto 32)"
  fi
}

# ---------------------------------------------------------------- límite de procesos
explicar_limite() {
  cat <<'TXT'

¿Quitar el límite de procesos de Android?
  Por qué: desde Android 12, el sistema cierra sin avisar los programas que una app abre por dentro cuando pasan de 32
           (Debian, Claude Code, agentes). Se ve como «código 137» y corta el trabajo a la mitad.
  Qué hace: desactiva ese tope en este equipo (ajustes de desarrollador). No borra nada ni toca tus datos.
  Cuánto dura: hasta reiniciar el equipo; este script lo repite cuando lo vuelvas a preparar.
  Deshacer: sh scripts/verificar-adb.sh limite --restaurar
TXT
}

confirmar() {
  [ "$RESP" = si ] && return 0
  [ "$RESP" = no ] && return 1
  if [ -t 0 ]; then
    printf '¿Lo aplico? [s/N] '; read -r r
    case "$r" in s|S|si|SI|sí|Sí|y|Y) return 0 ;; esac
    return 1
  fi
  echo "(Sin terminal para preguntar: no se cambia nada. Usa --si para aceptar.)"
  return 1
}

limite() {
  leer_sdk
  [ "$SDK" -eq 0 ] && { echo "Este equipo no parece Android."; exit 1; }
  if [ "$SDK" -lt 31 ]; then echo "Android 11 o anterior: no tiene este límite."; return 0; fi
  if [ "$RESTAURAR" -eq 1 ]; then
    sh_ settings put global settings_enable_monitor_phantom_procs true >/dev/null
    sh_ device_config put activity_manager max_phantom_processes 32 >/dev/null
    sh_ device_config set_sync_disabled_for_tests none >/dev/null
    echo "Límite restaurado a como venía de fábrica."
    return 0
  fi
  explicar_limite
  confirmar || { echo "No se cambió nada."; return 0; }
  sh_ settings put global settings_enable_monitor_phantom_procs false >/dev/null
  sh_ device_config set_sync_disabled_for_tests persistent >/dev/null
  sh_ device_config put activity_manager max_phantom_processes 2147483647 >/dev/null
  # Se lee de vuelta: no se da por hecho.
  m="$(sh_ settings get global settings_enable_monitor_phantom_procs)"
  p="$(sh_ device_config get activity_manager max_phantom_processes)"
  ok=0
  [ "$m" = false ] && { echo "✓ settings_enable_monitor_phantom_procs = false"; ok=$((ok+1)); } || echo "✗ settings_enable_monitor_phantom_procs = $m (esperado false)"
  [ "$p" = 2147483647 ] && { echo "✓ max_phantom_processes = 2147483647"; ok=$((ok+1)); } || echo "✗ max_phantom_processes = $p (esperado 2147483647)"
  if [ "$ok" -eq 0 ]; then
    echo "El equipo no aceptó ningún cambio. Algunas marcas (Huawei, Xiaomi, Oppo) lo bloquean; mira Opciones de desarrollador → «Deshabilitar restricciones de procesos secundarios»."
    return 1
  fi
  [ "$ok" -eq 1 ] && echo "Se aplicó solo una parte: el fabricante puede ignorar el resto. Se medirá con los cierres (sh scripts/verificar-adb.sh cierres)."
  return 0
}

# Comodidades para pruebas largas: la batería no la duerme y la pantalla no se apaga con el cable.
comodidades() {
  sh_ dumpsys deviceidle whitelist "+$APP" >/dev/null
  sh_ settings put global stay_on_while_plugged_in 7 >/dev/null
  echo "✓ Sin ahorro de batería para la app y pantalla encendida con el cable."
}

# ---------------------------------------------------------------- APK
conseguir_apk() {
  [ -n "$APK" ] && { [ -f "$APK" ] || { echo "No existe $APK"; exit 1; }; return 0; }
  command -v gh >/dev/null 2>&1 || { echo "Falta gh (o pasa un APK con --apk archivo)."; exit 1; }
  info="$(gh run list --repo "$REPO" --workflow Android --branch main --status success --limit 1 --json databaseId,headSha --jq '.[0] | "\(.databaseId) \(.headSha)"')"
  [ -n "$info" ] || { echo "No hay compilación en verde."; exit 1; }
  id="${info% *}"; sha="${info#* }"
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  echo "Descargando la compilación $sha…"
  gh run download "$id" --repo "$REPO" --dir "$TMP" || { echo "No se pudo descargar."; exit 1; }
  APK="$(find "$TMP" -name '*.apk' | head -1)"
  if [ -f "$SRC/scripts/check-apk.py" ] && command -v python3 >/dev/null 2>&1; then
    python3 -I "$SRC/scripts/check-apk.py" "$APK" --sha "$sha" || { echo "El APK no pasó la comprobación."; exit 1; }
  else
    echo "(Sin check-apk.py: no se comprobó el contenido del APK.)"
  fi
}

instalar() {
  conseguir_apk
  echo "Instalando… (si el equipo pregunta, acepta la instalación por USB en su pantalla)"
  salida="$(a install -r "$APK" 2>&1 | tr -d '\r')"
  printf '%s\n' "$salida" | tail -3
  printf '%s' "$salida" | grep -q '^Success' && return 0
  case "$salida" in
    *UPDATE_INCOMPATIBLE*|*SIGNATURES*) echo "La app instalada está firmada con otra clave. Desinstálala a mano (se borran sus datos) o instala la misma firma." ;;
    *VERSION_DOWNGRADE*) echo "Hay instalada una versión más nueva que este APK." ;;
  esac
  exit 1
}

permisos() {
  for p in android.permission.RECORD_AUDIO android.permission.CAMERA android.permission.POST_NOTIFICATIONS; do
    sh_ pm grant "$APP" "$p" >/dev/null 2>&1 || true
  done
  sh_ appops set "$APP" MANAGE_EXTERNAL_STORAGE allow >/dev/null 2>&1 || true
  echo "✓ Permisos pedidos (los que el equipo no admite se ignoran)."
}

cierres() {
  echo "== Cierres de $APP que registró Android =="
  sh_ dumpsys activity exit-info "$APP" | grep -E 'reason=|description=|timestamp=' | head -40
  n="$(sh_ dumpsys activity exit-info "$APP" | grep -c 'SIGNAL 9\|reason=9')"
  echo "Cierres con SIGKILL (señal 9): $n"
}

# ---------------------------------------------------------------- principal
case "$cmd" in
  ficha) elegir_equipo; ficha ;;
  limite) elegir_equipo; limite ;;
  cierres) elegir_equipo; cierres ;;
  preparar)
    elegir_equipo
    SALIDA="${PYROHORNS_ADB_OUT:-}"
    if [ -z "$SALIDA" ]; then
      if [ -d "$SRC/../diagnosticos" ]; then SALIDA="$SRC/../diagnosticos/adb-$(date +%Y%m%d-%H%M%S)"; else SALIDA="./adb-$(date +%Y%m%d-%H%M%S)"; fi
    fi
    mkdir -p "$SALIDA"
    ficha | tee "$SALIDA/ficha.txt"
    instalar
    permisos
    # Una sola pregunta para todo lo de las pruebas largas.
    leer_sdk
    limite_ok=0
    if [ "$SDK" -ge 31 ]; then
      limite || limite_ok=1
    fi
    cat <<'TXT'

Comodidades para pruebas largas:
  Qué hace: la app no se duerme por ahorro de batería y la pantalla no se apaga mientras esté el cable.
  Deshacer: ajustes normales de batería y de pantalla.
TXT
    if confirmar; then comodidades; else echo "Sin comodidades."; fi
    echo "== Después del cambio =="
    ficha | tee "$SALIDA/ficha-despues.txt" | sed -n '/Límite/,$p'
    echo "Informe en: $SALIDA"
    [ "$limite_ok" -eq 0 ] || exit 1
    ;;
  *)
    sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
