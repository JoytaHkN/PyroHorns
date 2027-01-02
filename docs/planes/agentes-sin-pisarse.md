# Plan: que los agentes no se pisen y Android no los mate (P129, 2027-01-02)

## Resumen para recordar (lee esto primero)
- **El problema:** el «código 137» es Android matando (SIGKILL) a la app por pasar de **32 procesos**; no es tu sesión. Se midieron 31.
- **Quién gasta procesos:** cada Claude del Taller (≈ 3–4, uno por proyecto, queda residente), `opencode serve` + daemon, Codex (un servidor para todos), Chromium abandonado (13), `claude -p` huérfanos, el `python` del mapa del proyecto (940 MB).
- **No hace falta otra terminal Debian:** cada agente ya corre en su propio `proot`; otro Debian sube el conteo en vez de bajarlo.
- **Lo que sí se comparte (y puede pisarse):** el servidor único de Codex y el cerrojo global de Antigravity.
- **Ya hecho:** aviso correcto del 137 (pide «continúa»); limpieza de huérfanos desde 24 procesos; cierre de Claude ociosos de otros proyectos; «Parar» del probador ya no mata otros Claude; inicio de sesión sin dos a la vez.
- **Decisión pendiente (§4):** 1) medidor «Procesos N / 32» + «Limpiar ahora» + guía de ADB (la solución de fondo; recomendada), 2) un reintento automático tras un 137 (recomendada), 3) Codex por cuenta, 4) cerrojo de Antigravity por cuenta.
- **Qué probar en el móvil:** que tras un 137 el aviso diga «Android cerró…», que «continúa» retome, y que el inicio de sesión de Antigravity muestre la página de Google.

## 1. Qué era el «código 137»
137 = 128 + 9 = **SIGKILL**. No es la sesión: Android 12+ mata con SIGKILL a una app que pasa de **32 procesos** «fantasma» (hijos
de la app: proot, bash, node, chromium…) o cuando falta memoria. La app respondía siempre «Comprueba que la cuenta tenga sesión»
(mensaje equivocado). Medido en este Debian mientras pasaba: **31 procesos** (de 32), entre ellos un Chromium sin cabeza con 13
procesos abandonado hacía minutos, un `claude -p` huérfano de 46 min (PPID 1), `opencode serve` + su daemon, un `python` de 940 MB
(reconstrucción del mapa del proyecto tras cada commit) y el adb. Cada Claude del Taller suma ≈ 3–4 procesos (proot, claude, shell de
herramientas) y queda residente por proyecto.

## 2. Cómo se reparten hoy los procesos (revisado en el código)
| Recurso | Clave | ¿Se pisan? |
|---|---|---|
| Claude Code, Taller | un proceso persistente por proyecto (`id = ruta`) | No entre proyectos; sí se **acumulan** (uno por proyecto abierto) |
| Claude Code, chat general | un proceso por turno (`claude:chat:<hora>`) | No |
| Codex | **un solo `app-server` para todos los proyectos** (`codex:taller`) | Sí: si Android lo mata, caen todos los hilos; cambiar de cuenta espera a que nadie trabaje |
| OpenCode | un servidor por cuenta | No entre proyectos |
| Antigravity | **cerrojo global** (`acquireAgy`): uno a la vez en toda la app | Sí, a propósito: dos `agy` dentro de proot se cuelgan |
| Terminal Debian | cada pestaña es otro proot | No |
No hace falta una segunda terminal Debian: cada agente ya corre en su propio `proot`. Un segundo Debian no baja el número de procesos, lo sube.

## 3. Hecho (P129)
- `lib/salida-agente.ts`: 137/143/-9 se explican como lo que son (Android cerró el proceso) y piden «continúa»; la sesión solo se nombra si el error la menciona. Se usa en el Taller, el chat general, Antigravity e Inicio de sesión.
- `lib/procesos-debian.ts`: antes de abrir un Claude del Taller o un inicio de sesión se cuentan los procesos; desde 24 se cierran los huérfanos (Chromium sin cabeza de más de 15 min —no si se está grabando un video— y `claude -p` sin padre de más de 2 min). Los servidores lanzados a propósito no se tocan.
- Al abrir un Claude, se cierran los Claude **ociosos** de otros proyectos (se retoman solos con su sesión al escribirles).
- `pararRealScript` (probador en equipo real) mataba **todos** los `claude -p`, incluidos los del Taller: ahora solo el suyo.
- Inicio de sesión: no se abren dos inicios a la vez, un efecto duplicado quitado y los cierres por señal se explican.

## 4. Propuesto (espera decisión)
1. **Medidor «Procesos en Debian: N / 32»** en Perfil → Segundo plano y diagnóstico, con botón «Limpiar ahora» y el paso a paso de ADB para quitar el límite (`docs/planes/verificacion-adb.md` §2). Es la única solución de fondo.
2. **Codex por cuenta y no global** solo si se repite que un 137 lo tumba: costaría un proceso más por cuenta.
3. **Cerrojo de Antigravity por cuenta** (hoy global): habría que probar en el móvil si dos cuentas a la vez se cuelgan igual.
4. **Reintento automático** de un turno tras un 137 (una sola vez, con la sesión): hoy se pide «continúa».
