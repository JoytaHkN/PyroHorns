# Plan: verificación de la app por ADB con una tablet conectada al computador (2026-12-30)

Estado: **etapa 1 hecha (2026-12-30): `scripts/verificar-adb.sh` con `ficha`, `preparar`, `limite` y `cierres`, probado contra un adb falso (`tests/verificar-adb.test.ts`); sin probar en la tablet.** Decisiones del usuario: tablet Huawei MatePad 11.5S, USB primero (luego Wi-Fi), computador Linux, el script pregunta y explica antes de cambiar ajustes, empezar solo por F0 + F1 + §2, y el mismo script sirve para cualquier celular. Las fases F2 a F5 siguen en propuesta. Nada de esto se ha probado: aquí (Alpine, sin dispositivo) solo
hay `adb 1.0.41` instalado. Los comandos de Android que se citan son de memoria y se confirman contra la tablet en la fase 0.

## 1. Pedido
- Dejar una **tablet conectada al computador** y que un proceso automático compruebe que la app funciona, sin pedirle listas al usuario.
- Incluir **quitar la restricción de Android que mata los procesos hijos** (código 137 de Claude Code, Debian y los agentes).
- Que se pueda hacer desde un PC (Linux o Windows) y que quede todo preparado para repetirlo con cada APK nuevo.

## 2. Por qué primero quitar el límite
Android 12 y siguientes mata con SIGKILL los procesos «fantasma» (hijos de una app: node, bash, proot) cuando pasan de 32 en total o por
CPU en segundo plano. Eso invalida cualquier prueba larga del Taller: un 137 sería un falso fallo de la app. Por eso va **antes** de las pruebas.

Cambios (por ADB; se pierden al reiniciar la tablet, así que el script los comprueba y repite al inicio de cada sesión de pruebas):
1. `settings put global settings_enable_monitor_phantom_procs false` (Android 12L a 13).
2. `device_config set_sync_disabled_for_tests persistent` y `device_config put activity_manager max_phantom_processes 2147483647` (Android 12 a 13).
3. Android 14 o más: opción «Deshabilitar restricciones de procesos secundarios» en Opciones de desarrollador (o `settings put global` equivalente).
4. Lista blanca de batería para la app: `dumpsys deviceidle whitelist +io.github.joytahkn.pyrohorns`.
5. Pantalla siempre encendida con cable: `settings put global stay_on_while_plugged_in 7`.

Comprobación (obligatoria, no se da por hecho): leer los valores de vuelta (`device_config get`, `settings get`) y **demostrar el efecto**: lanzar
60 procesos `sleep` dentro del Debian de la app y ver que ninguno muere (`dumpsys activity exit-info <paquete>` sin motivo `SIGNAL 9`).
Si la tablet es Huawei/HarmonyOS puede ignorar parte de esto; en ese caso el informe lo dice y se prueba la alternativa (ajustes del fabricante).

## 3. Arquitectura
```
Computador ──USB o Wi-Fi (adb)── Tablet con el APK
   │  scripts/verificar-adb.sh  (orquestador)
   │  ├─ preparar   → instala, permisos, quita el límite
   │  ├─ escenarios → mueve la app y mide
   │  └─ informe    → docs/historial/verificacion-<fecha>.md (resumen) + APK IA/diagnosticos/adb-<fecha>/ (crudo)
```
- El orquestador es un script POSIX (`sh`) en `scripts/` con los escenarios como ficheros pequeños en `tests-adb/`. Sin dependencias
  nuevas: `adb`, `gh` y Python 3 (solo para leer el XML de `uiautomator`).
- Funciona en Linux. Para Windows, el instalador del repo trae o usa `adb` y lanza el mismo orquestador con `sh` incluido (a decidir, §7).
- La app no se modifica salvo lo que haga falta para ser comprobable (ver §5).

## 4. Fases
**F0 — Conexión y diagnóstico (sin tocar nada).** `adb devices`, modelo, Android, `getprop`, espacio, `adb shell dumpsys activity settings`.
Con Wi-Fi: `adb pair`/`adb connect` (Android 11 o más). Salida: ficha del dispositivo y qué restricciones están activas.

**F1 — Preparar.** Descarga el último APK en verde con `gh` (`kubuntu/probar-telefono.sh` ya hace una parte), lo comprueba con
`scripts/check-apk.py --sha`, `adb install -r`, concede permisos (`pm grant`: notificaciones, micrófono, cámara; el acceso a todos los
archivos con `appops set … MANAGE_EXTERNAL_STORAGE allow`), quita el límite de procesos (§2) y limpia `logcat`.

**F2 — Humo (2 minutos).** Abre la app y comprueba: no hay `FATAL EXCEPTION` ni ANR, el proceso vive, la pantalla inicial se dibuja
(`uiautomator dump` con texto esperado), y se ve la compilación (`dumpsys package` frente al SHA del APK).

**F3 — Escenarios guiados** (cada uno: acción, resultado esperado, evidencia):
| Escenario | Cómo se mueve | Qué se comprueba |
|---|---|---|
| Navegación | `input tap` por texto leído del XML; nunca coordenadas fijas | cada pantalla del menú abre y vuelve |
| Debian | abrir terminal, `echo` y `uname` | responde en menos de N s |
| Procesos hijos | 60 `sleep` en Debian durante 5 min | ninguno muere (la prueba del §2) |
| Claude Code / Codex | turno corto con cuenta ya iniciada | respuesta sin «código 137» |
| Inicio de sesión | abrir pantalla, leer el estado de las cuentas | sin errores; **el inicio en sí lo hace el usuario** (OAuth, no se automatiza) |
| Chat local | modelo pequeño GGUF | genera texto sin cierre por memoria |
| Informe | botón «Guardar» de Diagnóstico y `adb pull` de `diagnosticos/` | se lee y no trae cierres nuevos |
| Larga duración | 30 min con pantalla apagada y encendida | `dumpsys activity exit-info` y `meminfo` sin muertes |

**F4 — Informe.** Un resumen con: dispositivo, APK (SHA), qué pasó/falló por escenario, capturas (`screencap`) de los fallos, cierres
(`exit-info`), memoria máxima, y la línea de «**sin probar**» para lo que no se pudo ver (pantallas que piden humano: OAuth, captchas, voz).

**F5 — Repetición.** Un solo comando por APK nuevo: `sh scripts/verificar-adb.sh <tablet>`; opcional en bucle cuando Actions saca una compilación nueva.

## 5. Qué hay que preparar en la app (pequeño, aparte y con tu visto bueno)
- Un modo de pruebas por intent (`am start -a …VERIFICAR --es escenario X`) para los pasos que el XML no alcanza (abrir una pantalla concreta). Sin
  efectos fuera de la app y apagado en la versión de publicación.
- Que Diagnóstico escriba el informe por intent (hoy es un botón).
- No se añaden avisos ni restricciones nuevas (regla de AGENTS.md).

## 6. Riesgos y límites
- **Huawei/EMUI:** puede ignorar las claves de Android y matar por su gestor de energía; se mide, no se supone.
- **ADB inalámbrico** se apaga al reiniciar o cambiar de red; con USB es estable. Recomendado: USB para pruebas largas.
- **No se automatiza** iniciar sesión (OAuth), captchas ni pagos. El script se detiene y avisa en esos pasos.
- Las pruebas de la tablet no sustituyen a las del móvil: distinta CPU, RAM y fabricante.
- Los informes pueden traer textos del usuario: van a `APK IA/diagnosticos/`, **nunca** al repo.

## 7. Decisiones que necesito
1. ¿Qué tablet es (marca, modelo, Android)? Decide qué comandos del §2 aplican.
2. ¿Va conectada por **USB** o por **Wi-Fi**? ¿Con qué sistema es el computador: Linux, Windows o macOS?
3. ¿Quieres que el script **quite el límite siempre** al preparar, o que pregunte antes? (Es un cambio de ajustes de desarrollador de la tablet.)
4. ¿Empiezo por **F0 + F1 + §2** (conectar, instalar y quitar el límite, con su prueba) y dejamos los escenarios para después?
5. Para el móvil Huawei: ¿lo haremos con el mismo script cuando lo conectes por USB al computador?

## 8. Descartado por el usuario (2026-12-31)
Poner el script dentro de la app, con botones «Ejecutar en Debian» o «Que lo haga Claude» (opciones A, B y C de la propuesta), **se descartó**: ninguna opción
le sirvió. No se programa nada en la app. La verificación sigue solo desde el computador con `scripts/verificar-adb.sh`. No volver a proponerlo sin que lo pida.
