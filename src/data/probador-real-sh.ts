/**
 * P126: guiones del «Probador en un equipo real». Van como texto (String.raw, sin comillas invertidas ni «${…}» dentro) para escribirlos
 * en el Debian de la app o en el computador. El lanzador usa `screen.py` y `type.py` de la plantilla MIT de los probadores, que
 * manejan el equipo que diga `ANDROID_SERIAL`, y restaura lo que cambie en él al terminar.
 */

/** Instrucciones extra para un equipo de verdad (se suman a `briefs/pyrohorns.md`). */
export const BRIEF_REAL = String.raw`# Brief: PyroHorns en un equipo REAL (Wi-Fi o USB)

Read briefs/pyrohorns.md and AGENT_BRIEF.md first: everything there applies (depth rules, coverage.md, report format) except what changes here.

- This is a REAL phone or tablet, reached by Wi-Fi debugging. It is not an emulator: a crash with SIGILL is a real bug here, and
  the camera, GPS, microphone, notifications and permissions are real. Test them, they are the reason this run exists.
- adb is free: you may use any adb command to prepare a test (pm grant / pm revoke for permissions, am start, settings for font size
  or theme, input keyevent). Write down in coverage.md every setting you change and put it back before the final report.
- Never turn Wi-Fi off and never use airplane mode: that cuts your own connection. Skip the "network off" checks unless you are told
  the device is on USB.
- The device belongs to a person. Use invented data only, never sign in to their accounts, and do not delete their files, uninstall
  other apps or clear the data of other apps. Your work is inside PyroHorns.
- If the screen turns off: adb shell input keyevent KEYCODE_WAKEUP, then adb shell wm dismiss-keyguard.
- adb cannot type accents: use plain ASCII for the text you type.
- If the connection is lost (adb says "device offline" or "not found"), wait 10 seconds and try again up to five times; then write
  what you have in report.md and findings.json and stop.
`;

/** `bash lanzar.sh` con PH_SERIAL, PH_PERSONA, PH_TURNS, PH_MODEL, PH_APP_ID y, si se quiere, PH_APK, PH_CLAUDE, PH_RUNS, PH_FONT, PH_THEME. */
export const LANZADOR_SH = String.raw`#!/usr/bin/env bash
# P126: prueba la app en un equipo real por adb con un agente que lo maneja. Restaura lo que cambia en el equipo.
BASE="$HOME/.pyrohorns/probador-real"
REPO="$BASE/repo"
[ -d "$REPO/scripts/android" ] || { echo "SIN_PREPARAR"; exit 2; }
cd "$REPO" || exit 2
[ -n "$PH_SERIAL" ] || { echo "SIN_DISPOSITIVO"; exit 3; }
[ -n "$PH_PERSONA" ] || PH_PERSONA=ph-nemesis
[ -n "$PH_TURNS" ] || PH_TURNS=450
[ -n "$PH_MODEL" ] || PH_MODEL=sonnet
[ -n "$PH_APP_ID" ] || PH_APP_ID=io.github.joytahkn.pyrohorns
[ -n "$PH_CLAUDE" ] || PH_CLAUDE=claude
[ -n "$PH_RUNS" ] || PH_RUNS="$BASE/runs"
export ANDROID_SERIAL="$PH_SERIAL"
adb get-state >/dev/null 2>&1 || { echo "SIN_DISPOSITIVO"; exit 3; }
command -v "$PH_CLAUDE" >/dev/null 2>&1 || { echo "FALTA_CLAUDE"; exit 4; }

# Ajustes de la persona (letra y tema) desde personas.json
AJ=$(python3 -I - "$PH_PERSONA" <<'PYX'
import json, sys
d = json.load(open("personas.json", encoding="utf-8"))
p = next((x for x in d if x.get("id") == sys.argv[1]), {})
v = p.get("device", {}) if isinstance(p.get("device"), dict) else {}
print(v.get("font_scale", 1.0), v.get("theme", "light"))
PYX
)
[ -n "$PH_FONT" ] || PH_FONT=$(echo "$AJ" | cut -d' ' -f1)
[ -n "$PH_THEME" ] || PH_THEME=$(echo "$AJ" | cut -d' ' -f2)
[ -n "$PH_FONT" ] || PH_FONT=1.0
[ -n "$PH_THEME" ] || PH_THEME=light

RUN="$PH_RUNS/$(date +%Y%m%d-%H%M%S)-$PH_PERSONA"
mkdir -p "$RUN/$PH_PERSONA" || exit 5
rm -f results && ln -s "$RUN" results
echo "$RUN" > "$PH_RUNS/ultimo"
printf 'INICIO %s\n' "$(date -u +%FT%TZ)" > "$RUN/estado.txt"

# Lo que había antes, para dejarlo igual
MODELO=$(adb shell getprop ro.product.model | tr -d '\r')
ANDROID=$(adb shell getprop ro.build.version.release | tr -d '\r')
FS0=$(adb shell settings get system font_scale | tr -d '\r')
NIGHT0=$(adb shell cmd uimode night 2>/dev/null | tr -d '\r')
STAY0=$(adb shell settings get global stay_on_while_plugged_in | tr -d '\r')
restaurar() {
  case "$FS0" in ""|null) ;; *) adb shell settings put system font_scale "$FS0" >/dev/null 2>&1 ;; esac
  case "$NIGHT0" in *yes*) adb shell cmd uimode night yes >/dev/null 2>&1 ;; *no*) adb shell cmd uimode night no >/dev/null 2>&1 ;; *) adb shell cmd uimode night auto >/dev/null 2>&1 ;; esac
  case "$STAY0" in ""|null) ;; *) adb shell settings put global stay_on_while_plugged_in "$STAY0" >/dev/null 2>&1 ;; esac
  printf 'FIN %s\n' "$(date -u +%FT%TZ)" >> "$RUN/estado.txt"
}
trap restaurar EXIT

adb shell settings put system font_scale "$PH_FONT" >/dev/null 2>&1
case "$PH_THEME" in dark) adb shell cmd uimode night yes >/dev/null 2>&1 ;; *) adb shell cmd uimode night no >/dev/null 2>&1 ;; esac
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1
adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
adb shell wm dismiss-keyguard >/dev/null 2>&1
if [ -n "$PH_APK" ]; then
  [ -f "$PH_APK" ] || { echo "APK_NO_ENCONTRADO"; exit 6; }
  adb install -r -g "$PH_APK" || adb install -r "$PH_APK" || { echo "APK_NO_INSTALADO"; exit 6; }
fi
adb shell pm list packages "$PH_APP_ID" | grep -q "$PH_APP_ID" || { echo "APP_NO_INSTALADA"; exit 7; }
adb shell monkey -p "$PH_APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
adb logcat -c >/dev/null 2>&1
sleep 5

export PROGRESS_LOG="$RUN/progreso.jsonl"
: > "$PROGRESS_LOG"
[ -n "$LOOP_LIMIT" ] || export LOOP_LIMIT=30
echo "ARRANCA $PH_PERSONA $MODELO Android $ANDROID"
ALLOWED="Bash(adb:*),Bash(python3 scripts/android/screen.py:*),Bash(python3 scripts/android/type.py:*),Bash(sleep:*),Bash(ls:*),Bash(mkdir:*),Read(AGENT_BRIEF.md),Read(briefs/**),Read(personas.json),Read(results/**),Write(./results/**),Edit(./results/**)"
PROMPT="Read briefs/pyrohorns-real.md and personas.json, then do the mission until the final report. PERSONA=$PH_PERSONA PLATFORM=android APP_ID=$PH_APP_ID. Device: $MODELO, Android $ANDROID, REAL device reached over Wi-Fi debugging, font scale x$PH_FONT, theme $PH_THEME. Report anything that does not fit this screen (cut text, off-screen buttons, broken layout)."
"$PH_CLAUDE" -p "$PROMPT" --model "$PH_MODEL" --max-turns "$PH_TURNS" --output-format json --tools "Bash,Read,Write,Edit" --allowedTools "$ALLOWED" --system-prompt "$(cat SYSTEM_PROMPT.md)" > "$RUN/agent-output.json" 2> "$RUN/agent-errors.txt"
CODE=$?
echo "TERMINO $CODE"
exit $CODE
`;
