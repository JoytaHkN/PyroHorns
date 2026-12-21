# PyroHorns — Plan unificado (metodología de agentes, habilidades, conversaciones y agente local)

Fecha: 2026-12-19 · Base: APK p550 · Repo: https://github.com/JoytaHkN/PyroHorns (`main`)
Este archivo **reemplaza** a `plan-integracion.md` y `metodologia-agentes.md` (que quedan como respaldo). Reúne en un solo documento: el plan de ejecución (partes 1 a 8) y la investigación de apoyo (Anexo A).

## Cómo leerlo (orden)
1. «Estado de implementación» (justo abajo): qué ya está hecho y qué no.
2. Partes 1–3: qué se consigue, qué hace cada agente y decisiones tomadas por defecto.
3. Parte 4: fases F0–F5 (metodología) y los bloques nuevos **H** (Habilidades), **C** (Nueva conversación) y **L** (agente local).
4. Partes 5–8: orden de trabajo, riesgos, verificación y cómo retomarlo en otro agente.
5. Anexo A: investigación (Graphify, Understand Anything, FreeLLMAPI, diseño común, OpenCode con modelos gratis).

## Estado de implementación (2026-12-19)
El commit `71e7051` (ya en `main`, hecho en otra sesión) implementó parte de la metodología siguiendo la decisión «implementa con las opciones recomendadas, todo apagado por defecto»:
- **F1 hecha:** `src/lib/metodologia.ts` (bloque con marcas, `applyScript`, `removeScript`), `metodologia-run.ts`, ajustes `methodology`/`methodProjects` en `store/settings.ts`, aplicación automática al abrir un proyecto del Taller (`taller-chat.tsx`). Graphify fijado en 0.9.131 (`graphify.ts`).
- **F2 hecha:** Understand Anything en el commit `a8e7295…` con huella del `install.sh` verificada antes de ejecutar; botón «🧠 Entender este proyecto». Para Claude Code usa `claude plugin marketplace add` (ese paso **no** está fijado por commit).
- **F3 parcial:** `graph_query` para la Nube (API) y proxy opcional para Claude Code (`ANTHROPIC_BASE_URL`; clave en el llavero). Faltan Codex, OpenCode y Antigravity. El catálogo de OpenCode Zen gratis ya estaba completo.
- **F4 hecha (versión simple):** `Ajustes → Metodología` con interruptores, estado por proyecto, aplicar/quitar y cómo la recibe cada agente.
- **F5 hecha (2026-12-21):** `Ajustes → Elegir agente` (`src/app/elegir-agente.tsx`, `src/lib/elegir-agente.ts`). **F0 parcial** en el Alpine de desarrollo: `docs/historial/f0-metodologia-2026-12-21.md`.
- **C hecha (2026-12-19, `e2b7fa9`)**: «Nueva conversación» guarda en vez de borrar; pantalla «Conversaciones» (Activas/Archivadas). Sin probar en el móvil; `thread/resume` de Codex sin verificar.
- **H hecha (2026-12-21)**: contador, guía y estado por habilidad (`756a2a7`); el informe del 2026-12-20 confirmó `taller_fin codigo=0`, así que se completó la lógica: instalación también en `~/.agents/skills`, «Quitar del Taller», tiempo máximo de 90 s y `diag` de fallos. Sin probar en el móvil.
- **L implementada y habilitada (2026-12-20, por decisión del usuario):** «Agente local» en el selector del Taller, en dos sitios (Teléfono y Mi PC). Ver bloque L. Sin probar en el móvil.
- **Auditoría de `71e7051`:** `docs/auditoria-metodologia-2026-12-19.md` (dos fallos que pierden datos del usuario en `AGENTS.md`; sin corregir, esperan decisión).
- **Sin probar en el móvil:** `graphify hook install`, `graphify claude install`, `graphify hook uninstall` (no documentado) y el instalador de Understand Anything en el Debian aarch64; el proxy con FreeLLMAPI; el efecto real sobre cada agente.
- Prueba automática: `tests/metodologia.test.ts`. `cloud-agent.test.ts` falla en el Alpine de desarrollo por `realpath -m` (BusyBox), no en la app (Debian con coreutils).
Por eso, en las partes 1–4 los textos de F1–F4 describen el **diseño original** y sirven ahora para **auditar** lo ya hecho contra el plan.

**Descartado por el usuario (no forma parte del plan):** Upscayl, OpenHaystack, GHunt, ampliación de imágenes con Real-ESRGAN y el reel JARVIS/ULTRON.

---

## Parte 1. Qué se consigue (en una frase por pieza)
| Pieza | Para qué sirve | Costo | Estado hoy |
|---|---|---|---|
| **Mapa del proyecto (Graphify)** | El agente consulta un grafo del código en vez de releer archivos; se reconstruye solo en cada commit | 0 tokens (tree-sitter local) | Solo botón manual «Mapear este proyecto» |
| **Entender (Understand Anything)** | Explicación profunda, panel visual, `/understand-chat`, impacto de cambios | Muchos tokens la primera vez | No existe |
| **Modelo gratuito** | Trabajar sin pagar: OpenCode Zen gratis, proxy FreeLLMAPI (PC), Nube (API) | 0 pero con límites | Nube (API) y OpenCode Zen en catálogo; Claude no admite proxy |
| **Elegir agente + guía** | Un solo punto de entrada para instalar/entrar/activar todo | — | Pantallas separadas (`/agentes-cli`, Inicio de sesión) |

## Parte 2. Qué podrá hacer cada agente al terminar (cómo y cuándo)
| Agente | Mapa | Entender | Modelo gratuito | Cómo lo recibe |
|---|---|---|---|---|
| Claude Code | Sí, con aviso automático antes de leer/buscar (hook PreToolUse) | Sí (`/understand`, plugin) | Sí, vía `ANTHROPIC_BASE_URL` a un proxy | `graphify claude install` + bloque en `CLAUDE.md`→`AGENTS.md` |
| Codex | Sí, por instrucciones | Sí (skills en `~/.agents/skills`) | Sí (endpoint OpenAI-compatible), por verificar | Bloque en `AGENTS.md` |
| OpenCode | Sí | Sí | **Sí, nativo** (modelos «Gratis» de OpenCode Zen) | Bloque en `AGENTS.md` |
| Antigravity | Sí, si respeta `AGENTS.md` (por verificar) | Por verificar | Por verificar (modo plan siempre) | Bloque en `AGENTS.md` |
| Nube (API) | Sí, con herramienta nueva `graph_query` | Lee el grafo ya generado | Es el camino gratuito actual | Prompt de sistema + herramienta |
| Locales (GGUF) | Resumen corto del grafo en el prompt | No | Ya son locales | Prompt |
Cuándo se nota: **mapa en F1** (primera fase útil), entender en F2, modelo gratuito en F3, pantalla única en F4, onboarding en F5.

## Parte 3. Decisiones tomadas por defecto (cambiables)
1. Todo **apagado por defecto**; se activa con interruptores en Ajustes → Taller → «Metodología» y se aplica **por proyecto** con «Aplicar a este proyecto». Nada se escribe en repos ajenos sin activarlo (regla de AGENTS.md: seguridad solo lo elegido).
2. Si el proyecto no tiene `AGENTS.md`, al aplicar se crea uno **mínimo con solo el bloque** y la app lo avisa antes (diálogo con «Crear» / «Cancelar»). Si no tiene `CLAUDE.md`, se crea con una línea `@AGENTS.md`.
3. **Instalación fijada (opción media de seguridad):** versión y huella fijadas, como Codex/OpenCode (S12-C):
   - Graphify: `pipx install graphifyy==0.9.131` (versión de PyPI verificada hoy; Apache-2.0).
   - Understand Anything: commit `a8e7295a024648a918c4b6da1e3baed26c7d1a77`; el `install.sh` de ese commit tiene SHA-256 `6865190c8d338a2e1859d57257c3c5146efa66298307950d2549a7857f55adda` (verificado hoy; MIT). Se descarga **del commit fijado**, se comprueba la huella y recién entonces se ejecuta.
   - Actualizar la versión fijada es una decisión humana (como hoy en `/agentes-cli`).
4. **Descartado por el usuario (2026-12-19):** Upscayl, OpenHaystack, GHunt, la ampliación de imágenes con Real-ESRGAN y el reel JARVIS/ULTRON. No forman parte de este plan ni de pendientes.
5. **OpenCode Zen gratis** = modelo recomendado de la metodología, pero **opción manual** (no se impone).
6. F5 («Elegir agente» + guía) se conserva como **última fase y opcional**: es diseño propio sobre piezas que ya existen, se puede quitar sin afectar a F0–F4.

## Parte 4. Fases (orden, alcance, archivos, pruebas)
Esfuerzo: S = una sesión corta, M = una sesión, L = dos o más. Cada fase termina con `sh scripts/sync-build.sh` en verde, `docs/ESTADO.md` (máx. 120 líneas: hoy ronda las 119, **hay que recortar historia a `docs/historial/` antes de añadir**), commit en español y push; el APK lo compila GitHub Actions al hacer push a `main`.

### F0 — Prueba de humo en el Debian de la app (S, sin tocar repos del usuario)
Cómo: en un repo desechable dentro de `/workspace`, ejecutar los comandos reales y anotar resultados en `docs/historial/`.
- `pipx install graphifyy==0.9.131`; `graphify update .` en un repo pequeño; `graphify query "…"`; `graphify hook install` + un commit para ver que `graphify-out/` se actualiza; `graphify claude install`.
- Understand Anything con el truco de fijación: clonar a `~/.understand-anything/repo`, `git checkout -B pinned <sha>`, `git config branch.pinned.remote .` y `branch.pinned.merge refs/heads/pinned` (así el `git pull --ff-only` del instalador no mueve la versión), luego `bash install.sh codex` (cubre `~/.agents/skills`: Codex, OpenCode y probablemente Antigravity). Para Claude, probar `claude plugin marketplace add KnowifyLab/Understand-Anything` y `claude plugin install understand-anything`.
- Medir: tiempo, RAM pico, tamaño del grafo, si el panel arranca en aarch64/PRoot, tokens del primer `/understand`.
Cierre: informe corto con «funciona / no funciona» por pieza. **Si algo falla, F1–F3 se ajustan antes de escribir código.**

### F1 — Mapa siempre activo para todos los agentes (M) — primera mejora visible
- **Nuevo** `src/lib/metodologia.ts` (puro, probable con `check/done`): constantes de marcas `<!-- PYROHORNS-METODO:INICIO -->…<!-- :FIN -->`; `methodBlock(opts)` (texto único para todos los agentes: «consulta `graphify query "<pregunta>"` antes de buscar o leer archivos; para arquitectura lee `graphify-out/GRAPH_REPORT.md`; si existe `.ua/knowledge-graph.json` usa `/understand-chat`»); `applyScript(dir, opts)` idempotente: instala Graphify fijado, escribe/actualiza el bloque en `AGENTS.md` con `sed` por marcas (nunca toca el resto), crea `CLAUDE.md` con `@AGENTS.md` si falta, `graphify hook install` (solo si es repo git), `graphify claude install`, primer `graphify update .`; `removeScript(dir)` para quitar todo.
- `src/lib/graphify.ts`: fijar `graphifyy==0.9.131` (la prueba existente sigue valiendo porque contiene `pipx install graphifyy`).
- `src/store/settings.ts` (~línea 150 y 250; persist `pyrohorns-settings` v1): añadir `methodology: { map: boolean; understand: boolean; proxy: boolean; proxyUrl: string }`, `methodProjects: string[]` (rutas con la metodología aplicada) y sus setters; los valores nuevos se fusionan con los por defecto, no hace falta migrar.
- `src/app/taller-chat.tsx`: la fila «🗺️ Mapear este proyecto» (línea ~693) pasa a mostrar estado («Activo» / «Aplicar») y reutiliza `runJob` (`mapProject`, línea ~489).
- Pruebas nuevas `tests/metodologia.test.ts`: bloque idempotente (aplicar dos veces = un bloque), no pisa contenido existente, `removeScript` lo quita, comillas seguras en rutas con espacios, orden de comandos.
Cuándo se nota: al abrir un proyecto en el Taller con cualquier agente → «Aplicar a este proyecto».

### F2 — «Entender este proyecto» (M)
- `src/lib/metodologia.ts`: `understandInstallScript()` con descarga del commit fijado + `sha256sum -c` + fijación de rama; plataforma `codex` para Codex/OpenCode/Antigravity y `claude plugin …` para Claude; `understandCommand` (`/understand`).
- `taller-chat.tsx`: fila nueva «🧠 Entender este proyecto» junto a la de mapa; aviso previo «el primer análisis gasta muchos tokens» con opción de cancelar; el resultado se abre con `browser_preview`/WebView (el panel es un servidor local; confirmar en F0 que arranca).
- Pruebas: huella y commit presentes en el script, no se ejecuta si la huella no coincide.
Cuándo se nota: botón nuevo; el análisis puede tardar minutos.

### F3 — Modelo gratuito y herramienta para el agente Nube (M–L)
- **Claude con proxy:** `src/lib/agent-chat.ts:26` (`agentScript`) antepone `ANTHROPIC_BASE_URL` y `ANTHROPIC_AUTH_TOKEN` solo si el interruptor está activo; la clave va en SecureStore igual que `lib/cloud.ts` (`getCloudKey/saveCloudKey`), **nunca** en los ajustes persistidos ni en el repo. Se llama desde `src/store/agent.ts:186`.
- **Codex / OpenCode:** pasar `base_url` OpenAI-compatible por su configuración (por verificar en F0 cómo; si no se puede limpiamente, quedan fuera y se dice).
- **Nube (API):** nueva herramienta `graph_query` de solo lectura en `src/lib/cloud-agent.ts` (`READ_TOOLS`, ~línea 56; `gate()` ya la deja en `auto`), que ejecuta `graphify query` en el proyecto; y una línea en `systemPrompt` (línea ~78) para que la use primero.
- **Catálogo OpenCode Zen:** `src/data/cloud-catalog.ts` línea ~29 ya trae varios `-free`; añadir los que se ven en el video y faltan (Big Pickle, DeepSeek V4.1 Flash Free, Beam, MiMo-V2.6-Flash, Nemotron 3.5 Lightning/Super VL) **comprobando los ids reales** contra el listado vivo del proveedor (`store/live-models.ts`, «Actualizar modelos») antes de fijarlos; no inventar ids.
- Texto honesto en la pantalla: los modelos gratis son más débiles y con cupo cambiante; tu código pasa por ese proveedor.
- Pruebas: `agentScript` con y sin proxy (sin proxy queda idéntico al actual), `graph_query` solo lectura y dentro del proyecto, el catálogo no repite ids.

### F4 — Pantalla única «Metodología» (M)
- Nueva `src/app/metodologia.tsx` (plantilla: `src/app/agentes-cli.tsx`, con `Glass`, `Group/Item`, `Pill`): los 3 interruptores, estado del proyecto actual (qué agentes tienen el bloque, hook instalado, fecha del grafo), «Actualizar mapa» (`graphify update .`), «Quitar de este proyecto», versiones fijadas.
- Entrada desde Ajustes → Taller y desde el panel del Taller.

### F5 — Elegir agente + guía de instalación (L)
- Pantalla de arranque guiado: elegir agente → instalar el CLI con huella (`installCli` en `src/data/agent-clis.ts`) → iniciar sesión (`src/lib/inicio-sesion.ts`) → aplicar metodología → recomendar modelo gratuito. Reutiliza todo lo anterior; es sobre todo UI y orden de pasos.

### H — Habilidades: que se instalen, se vean y se entiendan (pedido del usuario 2026-12-19; M, **va antes de F1**)
Hallazgos verificados (2026-12-19):
- Las 36 habilidades del catálogo existen: todas las URLs `raw.githubusercontent.com/<repo>/<commit>/<carpeta>/SKILL.md` responden 200, y el guion de «Al Taller» (`installScript` en `src/data/skill-catalog.ts:112`) copia bien una habilidad (probado aquí con `git fetch` del commit fijado y `cp -rL`). **El catálogo y el guion no son la causa.**
- Informes del 16/12 (`APK IA/diagnosticos/informe-2026-12-16_*.txt`): cada «Al Taller» registra `habilidades taller` y a los ~0,1 s la app salta a `/terminal/debian`; nunca aparece `taller_fin`. Era el comportamiento antiguo (dejaba la orden escrita en una terminal y a veces no corría). Se cambió el 17/12 (`636156c`, instala dentro de la app con `runJob`), pero **el ESTADO.md lo marca «sin probar en el móvil» y no hay ningún informe posterior** con `habilidades`: no se ha podido confirmar si hoy funciona. «Al chat» sí funcionaba el 16/12 (`habilidades chat caracteres=7216`).
- Causa probable de «sigo presionando y no se instala», por orden de evidencia (la 1.ª y 2.ª se ven en el código):
  1. **Sin estado visible:** «Al Taller» nunca cambia de aspecto ni lista lo instalado; el único aviso es un diálogo que se cierra. Aunque la instalación funcione, el botón sigue igual y parece que no pasó nada.
  2. **Sin guía de uso:** el único texto de «cómo se usa» sale en un diálogo tras tocar «Al chat» («botón de modo → debajo del modo»); el Taller no explica nada. En el chat, la lista de habilidades está dentro del selector de modo (`src/components/mode-skills.tsx`), no a la vista.
  3. **Fallo silencioso posible:** si `fetch` o `runJob` no responden (el 18/12 hubo `EAI_AGAIN`, DNS caído), `busy`/`installing` quedan activos y los toques siguientes se ignoran sin aviso (`if (busy) return;` en `habilidades.tsx:53`), y no hay tiempo máximo.
  4. Por confirmar con un informe nuevo: que `linuxState('debian').installed` sea verdadero y que `git` y los certificados estén en el Debian de la app.
Qué se hace (en este orden):
1. **Informe primero:** el usuario pulsa «Al Taller» una vez en el APK actual y guarda el informe (Diagnóstico → Guardar); se buscan `habilidades taller` / `taller_fin` / error. Mientras tanto no se cambia lógica.
2. **Mostrar el estado real:** al abrir la pantalla, un `ls ~/.claude/skills` (vía `runJob`, corto) marca cada tarjeta con «✓ En el Taller»; el botón pasa a «Quitar del Taller». Contador arriba: «Taller: N · Chat: M».
3. **Avisos que no se pierden:** tiempo máximo (p. ej. 90 s) para `fetch` y para el trabajo; si vence, diálogo «No terminó: revisa la conexión» y se liberan `busy`/`installing`; `diag('habilidades', 'fallo', {…})` en cada rama de error para que el próximo informe lo diga.
4. **Guía «Cómo se usan» fija en la pantalla** (no solo en un diálogo): **Chat** → botón de modo → sección de habilidades → tocar una la enciende solo en esa conversación (aparece el chip «✨ nombre ✕»); **Taller (Claude Code)** → las usa sola cuando la tarea coincide con su descripción, o se le pide por nombre («usa la habilidad systematic-debugging»); qué hace cada una en una línea (ya está en `what`).
5. **Para todos los agentes (une con la metodología):** instalar también en `~/.agents/skills` (la carpeta que leen Codex y OpenCode y que usa el instalador de Understand Anything) además de `~/.claude/skills`; la tarjeta dice a qué agentes llegó.
6. Pruebas en `tests/skill-catalog.test.ts`: el guion copia a las dos carpetas, quita con `rm -rf` solo la habilidad pedida, y no usa rutas fuera de `~/.claude/skills` y `~/.agents/skills`.
Cuándo se nota: en el siguiente APK, la pantalla muestra «✓ En el Taller» y la guía de uso sin tocar nada.

### C — «Nueva conversación» del Taller no debe perder lo anterior (pedido del usuario 2026-12-19; M–L, va con H antes de seguir)
Causa raíz (verificada en el código):
- `src/store/agent.ts`: el estado del Taller (`useAgent.chats`, un solo chat por carpeta de proyecto) es un `create()` de zustand **sin persistencia**: vive solo en memoria. Esto ya explica que, al cerrar la app, lo que se ve del chat se pierde aunque se pueda retomar el hilo de Claude.
- `taller-chat.tsx:721` llama a `reset(path)` (`agent.ts:585`), que: vacía `chats[path]` (`emptyAgent`), borra el id de sesión de Claude (`setAgentSession(path, null)`), el de Antigravity y OpenCode (`saveSession(…, null)`), el hilo de Codex (`codex.threads.delete`), el historial de Nube (`cloudHistory.delete`) y `useClaude.forget(path)`. **Es un «borrar», no un «archivar».**
- No existe ninguna lista de conversaciones del Taller (solo `taller.tsx` lista proyectos). El historial real lo guarda cada CLI (p. ej. Claude en `~/.claude/projects/…`), pero la app olvida su id y no hay cómo llegar a él.
- El chat general sí tiene lo que falta: conversaciones en SQLite (`src/db/repo.ts`, `store/chat.ts`), archivar (`lib/chat-archive.ts`), buscar (`lib/chat-search.ts`).
Qué se hace:
1. **Nuevo almacén persistente** `src/store/taller-conversaciones.ts` (zustand `persist` con `persistStorage`, o tabla en el mismo SQLite si el volumen lo pide): por proyecto, una lista de conversaciones `{id, title, agent, createdAt, updatedAt, sessionIds: {claude?, codex?, opencode?, agy?}, items (recortados), archived}`.
2. **Guardado continuo:** cada vez que cambia `chats[path]` se actualiza la conversación activa (con espera corta, como `STREAM_WRITE_MS` del chat general). Salidas de herramientas muy largas se recortan al guardar para no inflar el almacenamiento.
3. **«Nueva conversación» = archivar y empezar otra:** `reset` pasa a guardar primero la actual (título = primer mensaje del usuario, editable) y recién después limpia el estado vivo. **Nada se borra salvo que el usuario elija «Eliminar».**
4. **Pantalla «Conversaciones»** (nueva fila en el panel del Taller y botón en la cabecera): lista por proyecto con título, agente, fecha y última línea; abrir, renombrar, archivar y eliminar; buscar. Reutiliza `Glass`, `Group/Item` y el patrón de `chat-search.ts`.
5. **Retomar de verdad según el agente:** al abrir una antigua se restauran las burbujas (`items`) y los ids: Claude con `--resume <sessionId>` (ya soportado en `agentScript`), Antigravity/OpenCode con su id guardado (`saveSession`), Codex retomando su hilo, y Nube (API) reconstruyendo su historial a partir de `items` (el código ya lo hace en `agent.ts:369-377`). Si el CLI ya no conserva la sesión, se muestra el historial en solo lectura y se avisa «esta conversación no se puede continuar; empieza una nueva con este contexto».
6. **Cambiar de agente a media conversación** no la rompe: cada conversación recuerda con qué agente se creó.
7. Pruebas nuevas `tests/taller-conversaciones.test.ts`: archivar antes de limpiar, no perder la actual si falla el guardado, restaurar ids por agente, recorte de salidas, eliminar solo lo elegido.
Cuándo se nota: en el siguiente APK, tocar «Nueva conversación» deja la anterior en la lista y se puede reabrir.
Riesgos: tamaño del almacenamiento con chats muy largos (por eso el recorte y, si hace falta, SQLite); sesiones de CLI que caducan (por eso el modo solo lectura).

### L — Agente local en el Taller (modelo de IA local que trabaje como Claude/Codex; pedido 2026-12-19; L)
Objetivo y límite honesto: **paridad de funciones** con Claude/Codex (ver y buscar en el proyecto, leer, editar, escribir, correr órdenes, pedir permiso según el nivel de acceso, guardar y retomar conversaciones, usar el mapa y las habilidades). **Paridad de calidad no es realista en el teléfono**: un modelo de 1,7–4 B resuelve tareas cortas y guiadas, no refactores grandes. Por eso se plantean dos «cerebros» locales: el del propio teléfono y el del ordenador del usuario («Mi PC»).

Hechos verificados en el código (2026-12-19):
- Un agente completo **ya existe** para la nube: `src/lib/cloud-agent.ts` (bucle de hasta 20 pasos, herramientas `list_files/search/read_file/edit_file/write_file/run_command/graph_query`, `gate()` con los 4 niveles de acceso, permisos por tarjeta, salida hasta 16 000 caracteres). Habla con cualquier endpoint compatible con OpenAI (`chatUrl`).
- El motor del teléfono (`modules/pyrohorns-llama`, llama.cpp con `LLAMA_BUILD_SERVER=OFF`) expone solo `generate(messages, …)` (`src/providers/llama.ts`): **sin parámetro de herramientas ni gramática**, así que hoy el modelo local no devuelve `tool_calls` estructurados.
- Los chats locales usan un protocolo de texto propio (`src/lib/tools.ts`: bloque «```herramienta»), pensado para conversar: máx. 3 pasos (`MAX_TOOL_STEPS`) y 3 200 caracteres por resultado. No sirve tal cual como agente.
- Modelos del catálogo con plantilla de herramientas (`tools: true` en `src/data/models.ts`): solo LFM3 1.7B y Qwen3 1.7B. Contextos 8 192/16 384; Qwen3 1.7B gasta 112 KB de memoria por token de contexto (16 k ≈ 1,8 GB), lo que limita cuánto repo cabe.
- «Mi PC» ya expone un endpoint compatible con OpenAI en el móvil (`src/data/my-pc.ts`, `chatUrl http://127.0.0.1:<puerto>/v1/chat/completions`) y el escritorio ya arranca `llama-server` con el modelo del usuario.
- Existe una herramienta de medición (`src/store/bench.ts`) y la regla del usuario es «medir antes de afirmar».

Opciones (de la más barata a la más ambiciosa; se hacen en orden):
- **L1 — «Mi PC» como cerebro local del agente (recomendada para empezar; M).** Conectar el bucle de `cloud-agent.ts` con el endpoint de Mi PC como si fuera un proveedor más («Agente · Mi PC»). Gana de golpe tamaño de modelo (8–30 B) y herramientas estructuradas (`llama-server --jinja`). Falta verificar: que el endpoint admite `tools`, y que el móvil alcanza el PC (misma red/túnel). Es 100 % local en el sentido de no usar nube de terceros.
- **L2 — Modelo dentro del teléfono con bucle propio (M–L).** Nuevo `src/lib/local-agent.ts` con el mismo contrato que `runCloudAgent` (`AgentSink`, `gate`, `toolsFor`, `Shell`), pero hablando con el motor nativo y un **protocolo de herramientas en texto robusto** para modelos pequeños: una llamada por turno, formato JSON corto, analizador tolerante (reutiliza la idea de `parseTool`), reintento automático (máx. 2) si la llamada viene mal formada, y guardas contra bucles. Presupuesto de contexto: instrucción ≤ 600 tokens, resultados recortados a ~2–3 mil caracteres, leer por rangos, **consultar `graph_query` antes de leer archivos** (es lo que hace viable un modelo pequeño), resumen móvil del historial.
- **L3 — Llamadas a herramientas nativas (L).** Dos caminos, a decidir con las medidas de L0: (a) ampliar el puente nativo para aplicar la plantilla de chat con `tools` y analizar la respuesta con el propio llama.cpp (más fiable por modelo, y admite gramática que obliga a un JSON válido); o (b) compilar el servidor de llama.cpp dentro del módulo y exponerlo en `127.0.0.1` para que **OpenCode, Codex y Claude Code (por proxy)** usen el modelo del teléfono como cualquier otro proveedor. (b) da más funciones por menos código de agente, pero cambia la compilación (`LLAMA_BUILD_SERVER`), el tamaño del APK y la CI.

Paridad de funciones prevista (qué reutiliza qué):
| Función | Cómo llega al agente local |
|---|---|
| Ver/buscar/leer/editar/escribir/ejecutar | las mismas herramientas de `cloud-agent.ts` (se exportan, no se copian) |
| Niveles de acceso y permisos | `gate()` y `AgentSink.permission` tal cual |
| Conversaciones y retomar | bloque C (almacén persistente); el historial se reconstruye de `items` como ya hace Nube |
| Mapa del proyecto | `graph_query` + bloque de `AGENTS.md` de la metodología |
| Habilidades | se inyecta la elegida en el prompt (recortada al presupuesto) |
| Modelo gratis/propio | selector con solo modelos aptos y con RAM suficiente (`estimateRamGiB`) |
| MCP, subagentes, plan mode | MCP y subagentes quedan fuera de L1–L2; «solo plan» sí (`access: plan`) |

Modelos candidatos (todo por **medir y por verificar licencia y disponibilidad** antes de ofrecerlos, regla de AGENTS.md; los archivos van fuera del repo con SHA-256 y atribución):
- En el teléfono: Qwen3 1.7B y LFM3 1.7B (ya en el catálogo); a evaluar uno de ~3–4 B con buen uso de herramientas (familia Qwen3 4B, Phi-4-mini, Granite 4 micro) y el Nemotron Nano 8B del catálogo solo en teléfonos con mucha RAM.
- En el PC (L1): un modelo de código de 14–30 B (p. ej. familia Qwen3-Coder) cuando el PC lo permita.

L0 — **Cancelada por decisión del usuario (2026-12-20).** No hay evaluación previa ni criterio de aprobación para habilitar el agente local. Se conservan solo como **antecedentes** las mediciones parciales que alcanzaron a correr (ver `docs/mediciones.md`, «L0 parcial»); no se continúa esa medición.

**Decisión (2026-12-20):** L1 y L2 se implementan y quedan **habilitados** sin condicionarlos a resultados de rendimiento ni a que funcionen en un teléfono o PC concretos. Las limitaciones reales se documentan (abajo y en la pantalla de opciones), no se usan como requisito.

### Implementado (2026-12-20; tipos OK, bundle Android OK, 155 archivos de pruebas OK; sin probar en el móvil)
- **Selector:** «🧠 Agente local» junto a los demás agentes (Ajustes del Taller y chat del Taller). Elegir «Dónde corre»: **Este teléfono** o **Mi PC** (`WorkshopOptions.agent = 'local'`, `localWhere`).
- **Agente · Mi PC (L1):** reutiliza el bucle de la Nube (`runCloudAgent`) con el endpoint de Mi PC (`MY_PC`, OpenAI-compatible) como proveedor sin clave. Herramientas estructuradas, mismos niveles de acceso y permisos, `graph_query`. Si no responde, un mensaje dice qué hacer (motor y túnel).
- **Agente · Teléfono (L2):** `lib/local-agent.ts` (bucle propio con el mismo contrato: herramientas, `gate`, permisos, mapa) + `lib/local-agent-engine.ts` (motor de llama.cpp de la app). Protocolo de texto `<tool_call>{json}</tool_call>`, analizador tolerante (etiqueta sin cierre, bloque json, objeto suelto), 2 reintentos si la llamada viene mal formada, guarda contra repetir la misma acción, presupuesto de contexto (resultados de 2 500 caracteres; recorta los viejos), tope de 12 pasos, instrucción corta (< 1 000 tokens). Lista solo modelos de chat **ya descargados**.
- **Conversaciones:** el Agente local usa el almacén del bloque C (se retoma reconstruyendo el historial, como la Nube).
- **Pruebas:** `tests/local-agent.test.ts` (analizador, instrucción, presupuesto, streaming, bucle completo con modelo guionado, reintentos, guarda de bucles, niveles de acceso, permisos, cancelación, mapa).

### Limitaciones reales (documentadas, no son condición)
- **Teléfono:** un modelo de 1,7 B resuelve tareas cortas y guiadas y falla en cambios de varios pasos o ediciones exactas (antecedente L0 parcial: 5 de 10 tareas, 0 llamadas mal formadas). El generar es lento (≈ 10–13 tokens/s en CPU en el equipo de pruebas) y calienta; con contexto de 8 k cabe poco repo (por eso el mapa `graph_query` y los resultados recortados). La respuesta aparece sin pausas solo cuando el modelo no está llamando herramientas.
- **Teléfono:** el motor nativo no devuelve llamadas estructuradas ni admite gramática; por eso el protocolo en texto. Pasar a llamadas nativas (L3) cambia la compilación del módulo y queda como mejora futura.
- **Mi PC:** el motor del PC debe arrancar con soporte de herramientas (`llama-server --jinja`) y un modelo cuya plantilla las admita; hay que tener el túnel abierto. Si no, se muestra el error y qué hacer.
- **Ambos:** MCP, subagentes y «plan mode» propios no existen (el nivel «Solo plan» sí). Los archivos que lee el agente no salen de tus equipos; no hay costo.
- **Sin probar en el móvil:** todo el flujo (carga del modelo desde el Taller, memoria con proyectos grandes, térmica).

Cambios de código previstos: `src/store/agent.ts` (nuevo `WorkshopAgent = 'local'` y `localSend`, junto a `cloudSend` ~línea 369), `src/lib/workshop-agents.ts` y selector de agente del Taller, `src/lib/local-agent.ts` (nuevo), `src/lib/cloud-agent.ts` (exportar herramientas y `gate`), `src/data/models.ts` (campo `agent: boolean` y contexto mínimo para agente), `tests/local-agent.test.ts` (analizador tolerante, reintentos, guardas de bucle, recortes, niveles de acceso).
Riesgos: calor y batería con bucles largos (usar `keepWorking`/política térmica que ya existen); modelos que alucinan rutas o editan mal (por eso `edit_file` exige texto exacto único y el nivel «ask» por defecto); memoria (Android ya cerró la app con 5,4 GB); expectativas: se dice claro en la pantalla qué puede y qué no puede el modelo elegido.
Cuándo se nota: L1 y L2 ya se pueden elegir en el Taller: «🧠 Agente local» → Mi PC o Este teléfono (sin etiqueta de aprobación previa; limitaciones arriba).

## Parte 4-bis. Estado del repo respecto a este plan (2026-12-19)
Al revisar el código apareció el commit `71e7051` (autor JoytaHkN, ya en `main`): «Metodología común del Taller: mapa (Graphify), Entender y proxy para todos los agentes». Trae `src/lib/metodologia.ts`, `src/app/metodologia.tsx`, `tests/metodologia.test.ts` y cambios en `agent.ts`, `cloud-agent.ts` y `settings.ts`. O sea, **buena parte de F1–F4 ya existe, hecha desde otra sesión**. Por eso F1–F4 pasan de «escribir» a **«auditar contra este plan»** (¿respeta apagado por defecto, versión/huella fijadas, bloque con marcas, aviso antes de crear `AGENTS.md`?). Lo pendiente de verdad es F0 (probarlo en el Debian del teléfono), H y C.

## Parte 5. Cuándo (secuencia sugerida)
0. **Sesión 0 (antes de todo):** bloque H (pasos 1–4) y bloque C (pasos 1–4, lo que evita perder conversaciones); el usuario prueba y manda el informe. C va primero que H si hay que elegir: es lo que hoy hace perder trabajo.
0c. **Agente local (bloque L):** L0 cancelada (2026-12-20); L1 y L2 implementadas; L3 (llamadas nativas) solo si en el uso real el texto no basta.
0b. **Auditoría del commit `71e7051`** (§4-bis) contra las reglas de este plan, y F0 en el teléfono.
1. **Sesión 1:** F0 + decidir con datos reales qué cambia en F1–F3.
2. **Sesión 2:** F1 → push → APK nuevo (p548) → el usuario lo usa y avisa errores.
3. **Sesión 3:** F2.
4. **Sesión 4–5:** F3 (la parte de proxy es la más incierta).
5. **Sesión 6:** F4; **7+:** F5.
Regla del repo: se trabaja el hito en curso (P31); este plan entra como hito nuevo en `PLAN.md` §5 antes de empezar, y las ideas de imágenes (Real-ESRGAN) y JARVIS van a pendientes.

## Parte 6. Riesgos y cómo se cubren
- **Escribir en repos ajenos:** interruptor + aviso + bloque con marcas + «Quitar».
- **Instalar código de terceros:** versión y huella fijadas; actualizar es decisión humana; licencias Apache-2.0 y MIT (compatibles con GPL-3.0-only).
- **Tokens del primer `/understand`:** aviso previo y botón de cancelar.
- **Privacidad con modelos/proxy gratuitos:** aviso explícito; la clave solo en SecureStore.
- **RAM del móvil:** medir en F0; si el panel de Understand Anything no cabe, F2 se limita a comandos de texto.
- **Agentes que ignoran `AGENTS.md`:** documentarlo por agente en la pantalla F4 en vez de prometerlo.
- **ESTADO.md al límite de 120 líneas:** recortar antes de cada cierre.

## Parte 7. Verificación en cada fase
- `sh scripts/sync-build.sh` (tipos + pruebas) en verde; añadir pruebas nuevas en `tests/`.
- Cualquier cosa que solo se vea en el teléfono se marca «sin probar en el móvil» en ESTADO.md.
- Commit en español, sin claves; push a `main` para que Actions compile.

## Parte 8. Retomar desde GitHub u otro agente
Pegar en el agente: «Estoy en el repo PyroHorns (https://github.com/JoytaHkN/PyroHorns, rama `main`). Haz `git pull`, `git log --oneline -10` y `git status` (puede haber trabajo de otra sesión: el commit `71e7051` ya trae la metodología). Lee `AGENTS.md`, `docs/ESTADO.md` y este plan (`plan-unificado.md`, que ya incluye la investigación en el Anexo A). Responde en español. Usa tu skill de planificación (modo plan). Orden de trabajo: 1) bloque C (Nueva conversación no debe borrar: archivar y lista de conversaciones del Taller), 2) bloque H (Habilidades: estado visible, avisos, guía de uso), 3) auditar `71e7051` contra el plan y F0 en el Debian del teléfono, 4) bloque L (agente local: L0 medir, L1 Mi PC, L2 teléfono). Descartado por el usuario: Upscayl, OpenHaystack, GHunt, Real-ESRGAN y JARVIS/ULTRON. No escribas código hasta presentarme las tareas concretas de cada bloque y recibir mi visto bueno; marca como «sin probar en el móvil» lo que solo se vea en el teléfono.» Para dejarlo en el repo: copiar ambos a `docs/planes/`, añadir una línea en `ESTADO.md` y commit+push (solo documentación: no recompila el APK).

---

# Anexo A — Investigación de apoyo

### A1. Graphify hoy en el Taller: NO es automático
Hechos (verificados en el código y el README):
- `src/lib/graphify.ts` solo tiene `GRAPHIFY_COMMAND = '/graphify .'` y `graphifyInstallScript()` (pipx + `graphify install`).
- `src/app/taller-chat.tsx:491-496,693`: se ejecuta únicamente al tocar «🗺️ Mapear este proyecto»: instala y manda `/graphify .` al chat del agente.
- `graphify install` pone el *skill* global (Claude Code por defecto), pero **no** activa el modo «siempre usar el grafo». Tampoco reconstruye el grafo al cambiar el código: queda desactualizado.
- Licencia: Apache-2.0 (compatible con GPL-3.0-only). Repo hoy: `Graphify-Labs/graphify`. El «siempre activo» del README grande es el producto de pago en la nube; la versión abierta lo logra con comandos locales.

Qué lo hace siempre activo (todo local y gratis):
| Pieza | Comando | Efecto |
|---|---|---|
| Hook + instrucciones por proyecto | `graphify claude install` (Codex/OpenCode: `graphify <plataforma> install`, escribe `AGENTS.md`) | Claude Code recibe aviso antes de buscar/leer archivos y prefiere `graphify query` |
| Reconstrucción al hacer commit/cambiar rama | `graphify hook install` | El grafo no se desactualiza (el AST de tree-sitter no usa modelo, cuesta 0) |
| Modo estricto (opcional) | `graphify install --project --strict` | Bloquea Read/Grep repetidos hasta consultar el grafo |

Opciones:
- **A (recomendada, más libre):** al abrir un proyecto en el Taller, un interruptor «Mapa del proyecto siempre activo» (Ajustes → Taller, apagado por defecto) que corre `graphify claude install` + `graphify hook install` y construye el grafo la primera vez. Reutiliza `runJob` y `graphifyInstallScript`.
- **B:** igual pero automático para todo proyecto nuevo (sin interruptor). Riesgo: escribe `CLAUDE.md`/`AGENTS.md`/`.claude/` dentro de repos ajenos sin pedirlo.
- **C:** dejarlo manual como hoy y solo añadir «Actualizar mapa» (`graphify update .`).
Nota de reglas: AGENTS.md pide no añadir medidas por cuenta propia → conviene que el usuario elija A/B/C.

### A2. Understand Anything: viable, pero distinto a Graphify
- Repo actual: `KnowifyLab/Understand-Anything` (antes Lum1104/Egonex-AI), MIT, TypeScript, ~97k estrellas, activo.
- Es un plugin (`/plugin marketplace add KnowifyLab/Understand-Anything` + `/plugin install understand-anything`) con comandos `/understand`, `/understand-dashboard`, `/understand-chat`, `/understand-diff`, `/understand-explain`, `/understand-onboard`. Guarda el grafo en `.ua/knowledge-graph.json`. Funciona también con Codex, OpenCode, Antigravity, Gemini CLI vía `install.sh` (clona a `~/.understand-anything/repo` y crea enlaces simbólicos).
- Diferencias clave con Graphify: usa un pipeline multiagente con LLM (**gasta muchos tokens** en el primer `/understand`; el propio README lo advierte); incluye panel web interactivo (React Flow); `/understand --auto-update` instala un hook post-commit.
- Cómo encajaría en la APK: el Debian de la app ya tiene Node 24 y git; el plugin se instala dentro de Debian (los enlaces simbólicos funcionan en `/workspace`, no en `/sdcard`, y los repos del Taller viven en `/workspace/repos`). El panel se abriría con `browser_preview`/`WebView` apuntando a un servidor local.
- Por verificar antes de prometer: que el panel arranque en PRoot/Debian aarch64 (dependencias nativas), consumo de RAM del móvil y costo real en tokens con el agente del usuario.
Opciones:
- **A (recomendada):** botón «🧠 Entender este proyecto» en el panel del Taller junto a Graphify, instalación bajo demanda con `install.sh <plataforma>`, panel en vista previa. Graphify = mapa barato/siempre activo; Understand Anything = explicación profunda cuando se pide.
- **B:** reemplazar Graphify por Understand Anything (no recomendado: más caro y pesado).
- **C:** solo documentarlo y que el usuario lo ejecute en la terminal del Taller.
Primer paso común: prueba de humo en el Debian de la app (read-only hasta aprobarlo): `install.sh claude`, `/understand` en un repo pequeño, medir tiempo/RAM/tokens.

### A3. El video: FreeLLMAPI («Claude Code gratis»)
- Es `tashfeenahmed/freellmapi` (MIT, TypeScript, ~66k estrellas): un servidor local que junta los cupos gratuitos de decenas de proveedores (Gemini, NVIDIA, OpenRouter, Groq…) detrás de un único endpoint compatible con OpenAI, con fallback automático, claves cifradas en SQLite y panel web (`localhost:3001`). `npx freellmapi setup-claude --url http://localhost:3001 --api-key <clave>` configura Claude Code para usarlo.
- Aclaraciones: **no da modelos Claude**; Claude Code solo pone la interfaz/bucle de agente y las peticiones se mapean a modelos gratuitos (más débiles, con límites de peticiones y cuotas que cambian cada semana). Lo otro que aparece («comenta CLAUDE», el contador de estrellas) es gancho del reel, no una herramienta.
- Alternativa citada en las búsquedas: `Alishahryar1/free-claude-code` (licencia sin declarar → según AGENTS.md **no se integra** sin decisión del titular).
- Encaje con PyroHorns: la app ya tiene «Nube (API)» (`src/lib/cloud-agent.ts`) con Gemini/OpenRouter/NVIDIA y claves en Ajustes, y el enrutamiento de modelos de Claude (`inicio-sesion.ts`, `claude-router.ts`). Hoy **no existe** soporte para `ANTHROPIC_BASE_URL`, así que Claude Code del Taller no puede apuntar a un proxy.
- Obstáculos reales: FreeLLMAPI necesita Node 20+ (ya existe Node 24 en Debian) y una base SQLite, quizá con módulo nativo; el servidor consume RAM del móvil; y el tráfico del código del usuario pasa por varios proveedores gratuitos (privacidad: el usuario decide).
Opciones:
- **A (recomendada, mínima):** en el Taller, nueva opción «Claude Code con proveedor gratuito (proxy)»: campo de URL base + clave que exporta `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` solo para esa sesión. Sirve con FreeLLMAPI en la PC («Mi PC» ya existe), en el móvil o cualquier otro proxy.
- **B:** instalar y arrancar FreeLLMAPI dentro del Debian de la app (script como `node-setup.ts`), con su panel en vista previa. Más autónomo, más pesado y por probar.
- **C:** no integrar; mantener «Nube (API)» como camino gratuito (ya funciona con Gemini/OpenRouter/Pollinations).

### A4. Metodología común para TODOS los agentes (pedido del usuario: no solo Claude)
Agentes que existen hoy (`WorkshopAgent` en `src/store/agent.ts:32`): `claude`, `codex`, `opencode`, `agy` (Antigravity), `cloud` (Nube API, `lib/cloud-agent.ts`) + agentes locales (`lib/local-agents.ts`). Todos trabajan sobre la misma carpeta del proyecto en el Debian de la app y todos pueden leer instrucciones de proyecto y ejecutar comandos. Eso permite una sola «capa de metodología» **independiente del agente**, en vez de una integración por agente.

Diseño (un solo módulo nuevo, p. ej. `src/lib/metodologia.ts`, mismo patrón idempotente que `claudeRoutingScript` en `inicio-sesion.ts`):
| Qué | Dónde vive | Quién lo recibe |
|---|---|---|
| Bloque gestionado entre marcas `<!-- PYROHORNS-METODO -->` con las reglas: «consulta `graphify query` antes de buscar/leer», «lee `GRAPH_REPORT.md` para arquitectura», «usa `/understand-*` si está» | `AGENTS.md` del proyecto (lo leen Codex, OpenCode, Antigravity, Cursor…) y `CLAUDE.md` con `@AGENTS.md` (Claude; este repo ya lo hace) | claude, codex, opencode, agy |
| Mismo texto inyectado en el prompt de sistema | `cloud-agent.ts:80` (ya manda «lee AGENTS.md/CLAUDE.md primero») + herramienta `graph_query` que ejecuta `graphify query` | cloud |
| Grafo en el proyecto (`graphify-out/`, `.ua/`) reconstruido con git hook | `graphify hook install` (una vez por repo) | todos, sin importar el agente |
| Instalación de las herramientas una vez en el Debian | pipx `graphifyy`; `install.sh <plataforma>` de Understand Anything, una por cada agente instalado (claude/codex/opencode/antigravity) | todos |
| Refuerzo duro solo donde existe | `graphify claude install` (hook PreToolUse) en Claude; los demás se apoyan en el bloque de AGENTS.md | claude (extra) |
| Agentes locales (modelos pequeños, poco contexto) | respuestas cortas de `graphify query` en vez de leer archivos enteros: es donde más ahorra | local |

Reglas de diseño:
- Una sola fuente de verdad: el texto del bloque se escribe una vez y se reutiliza para todos los agentes; añadir un agente nuevo = añadirlo a una lista.
- Bloque con marcas: se puede actualizar o quitar sin tocar el resto de AGENTS.md (nunca se pisa contenido del usuario). Si el proyecto no tiene AGENTS.md, se crea uno mínimo solo con el bloque, **previo aviso/interruptor** (AGENTS.md del repo pide no imponer medidas sin que el usuario elija).
- Interruptores en Ajustes → Taller («Metodología»): Mapa siempre activo · Entender bajo demanda · Proxy gratuito. Apagados por defecto; encendidos aplican a todos los agentes a la vez y por proyecto («Aplicar a este proyecto»).
- Proxy/modelo gratuito (§3): se aplica donde el agente lo permite (Claude: `ANTHROPIC_BASE_URL`; Codex/OpenCode: su `base_url` OpenAI-compatible; cloud: ya soporta proveedores); Antigravity queda fuera si no admite endpoint propio (por verificar).
- Seguridad (S1–S19): las instalaciones siguen el patrón de huella fijada (S12-C) donde haya binarios descargados; pipx y `install.sh` por ahora no tienen huella → decisión del usuario (opciones: aceptar tal cual / fijar versión+hash / revisar el script antes).

Por verificar en la prueba de humo (antes de implementar):
1. Que `graphify query` y el hook funcionen en el Debian aarch64 del teléfono.
2. Qué hace cada agente con el bloque de AGENTS.md (¿lo respeta Antigravity?).
3. Cómo se manejan los agentes locales (¿tienen herramienta de comandos? si no, solo reciben el resumen del grafo en el prompt).
4. Tamaño del grafo y RAM en proyectos grandes.

Fases propuestas (cada una cierra con pruebas + ESTADO.md + commit + push):
- F0 Prueba de humo en Debian (sin tocar el repo del usuario).
- F1 Módulo `metodologia.ts` + bloque AGENTS.md/CLAUDE.md + hook git + interruptor «Mapa siempre activo» (todos los agentes).
- F2 «Entender este proyecto» (Understand Anything) para los agentes instalados, panel en vista previa.
- F3 Proxy/modelo gratuito por agente (campo URL+clave) y herramienta `graph_query` para el agente cloud.
- F4 Pantalla única «Metodología» (estado por proyecto y por agente: qué está activo, actualizar/quitar).
- F5 (nueva, §5) Onboarding «Elegir agente» + guía de instalación única; catálogo de modelos gratis de OpenCode Zen actualizado y recomendado.

### A5. OpenCode con modelos gratis (capturas de OpenCode Desktop: Big Pickle, DeepSeek V4.1 Flash Free, Beam, Flint 40B, Hy4 flash, Iceman, MiMo-V2.6-Flash, Nemotron 3.5, Tidepool Alpha… todos «Gratis»)
- Repo: `anomalyco/opencode` (MIT, ~234k★, activo hoy). La app ya lo usa (versión fijada 2.4.6 en `src/data/agent-clis.ts`).
- **Ya existe a medias en PyroHorns:** `src/data/cloud-catalog.ts:29` define el proveedor «OpenCode Zen» con modelos `-free` (Tidepool Alpha, Qwen4 Max, Hy4 flash…) y nota «sin cuenta responde 429». Faltan, respecto a lo que muestra el video, modelos nuevos (Big Pickle, DeepSeek V4.1 Flash Free, Beam, Flint 40B, Iceman, MiMo-V2.6-Flash, Nemotron 3.5 Lightning/Super VL, Gemini 4 vía Google). Cómo se actualiza: «Actualizar modelos» (`store/live-models.ts`) ya trae los que el proveedor ofrece hoy → comprobar que el listado de OpenCode Zen se refresque solo.
- Qué sumar al plan: (a) revisar y refrescar el catálogo de modelos gratis de OpenCode; (b) hacer que «OpenCode con modelo gratis» sea la vía recomendada de la metodología (§4) para todos los agentes que admitan endpoint OpenAI-compatible, porque no exige tarjeta; (c) integrarlo con el proxy gratuito de §3 como una opción más («Zen gratis» vs «FreeLLMAPI»). Riesgos a decir claro: cupos y modelos gratis cambian sin aviso; con cuenta hay límites; tu código pasa por ese proveedor.
- Decisión del usuario: ¿OpenCode Zen gratis como modelo por defecto de la metodología, o solo como opción manual?


## Bloque M — Conversaciones en paralelo en el Taller (2026-12-20) — **ELIMINADO el 2026-12-21** (decisión del usuario: una sola conversación en vivo; el código se borró)
Decisiones del usuario: (1) solo una conversación del proyecto edita a la vez, las demás en «Solo plan»; (2) máximo 3 por proyecto; (3) Codex limitado a una conversación por proyecto hasta verificar sus hilos en paralelo.
Hecho (sin probar en el móvil): claves por conversación (`slotKey`, la 1 = la ruta), `grantAccess`, `openSlot`/`closeSlot`, pestañas en `taller-chat.tsx`, `taller-conversaciones.tsx` abre en la conversación que la llamó. Limitaciones: agente, modelo y nivel de acceso pedido son ajustes globales; el servidor de Codex es único; la 2 y la 3 no sobreviven a reiniciar la app abiertas (quedan guardadas en Conversaciones).


## Decisiones del 2026-12-21
- **Proxy para otros agentes (1A):** hecho para OpenCode (`lib/opencode-proxy.ts`; Ajustes → Metodología). Codex (exige API «Responses») y Antigravity (sin endpoint propio): no.
- **Conversaciones en paralelo (2C):** código eliminado.
- **L3 (3C), servidor de llama.cpp dentro del APK: NO hecho.** Motivo: `modules/pyrohorns-llama/cpp/llama.cpp` es una copia recortada (sin `tools/server`; el árbol fijado está verificado por SHA-256) y el servidor de ese commit son ≈1,2 MB de fuentes que dependen de `common` (hoy `LLAMA_BUILD_COMMON=OFF`), MCP, tiempo real y la interfaz web, para 7 variantes de CPU, sin poder compilar aquí. Alternativas (ver ESTADO): un puente HTTP propio en Kotlin con herramientas emuladas en texto, o dejarlo como está.
- **Understand Anything (4A):** el paso del plugin de Claude Code sigue sin fijar; la pantalla Metodología y el aviso de instalación lo dicen.
