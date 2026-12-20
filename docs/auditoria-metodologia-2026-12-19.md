# Auditoría del commit `71e7051` (metodología) contra la Parte 3 del plan unificado

Fecha: 2026-12-19 · Alcance: `lib/metodologia.ts`, `metodologia-run.ts`, `metodologia-key.ts`, `app/metodologia.tsx`, cambios en `taller-chat.tsx`,
`store/agent.ts`, `lib/cloud-agent.ts`, `lib/graphify.ts`. **No se modificó código**: solo se documenta. Entorno de las pruebas: Debian 13 aarch64 (PRoot) de
desarrollo, **no** el Debian de la app en el móvil; repos desechables en `/workspace/audit-f0/` (fuera de este repo).

Leyenda: ✅ cumple y verificado · ⚠️ cumple a medias · ❌ incumple · ❓ no se pudo verificar.

## 1. Reglas de la Parte 3

| # | Regla del plan | Estado | Evidencia |
|---|---|---|---|
| 1 | Todo apagado por defecto (`map`, `understand`, proxy vacío) | ✅ | `settings.ts`: `{ map: false, understand: false, proxyUrl: '' }`; sin opción activa no se aplica nada (`taller-chat.tsx`, efecto de aplicación). Sin prueba automática. |
| 1b | Se aplica **por proyecto** con «Aplicar a este proyecto» | ⚠️ | Existe el botón, pero con la opción activa **se aplica sola al abrir cualquier proyecto** del Taller (también repos clonados de terceros). El propio plan se contradice (Parte 3.1 dice botón; Anexo A1 «opción A» dice al abrir). **Decide el usuario.** |
| 2 | Aviso («Crear»/«Cancelar») antes de crear `AGENTS.md`; `CLAUDE.md` con `@AGENTS.md` si falta | ❌ | `applyScript` hace `cat >> AGENTS.md` y `printf … >> CLAUDE.md` sin diálogo; la aplicación automática no pregunta nada. |
| 2b | Bloque con marcas que se puede actualizar o quitar **sin tocar el resto** (Parte 6: «nunca se pisa contenido del usuario») | ❌ | Ver I1 e I2: se pierde contenido del usuario. |
| 3a | Graphify en versión fijada (`graphifyy==0.9.131`) | ⚠️ | La versión del paquete sí está fijada y se instaló bien (ver §3). Las dependencias transitivas no están fijadas ni hay huella (el plan solo exige versión para Graphify). |
| 3b | Understand Anything fijado por commit + SHA-256 del `install.sh`, verificado antes de ejecutar | ✅ (Debian de la app: ❓) | Hoy se descargó `install.sh` del commit `a8e7295…`: SHA-256 `6865190c…adda`, **idéntico** al fijado. `sha256sum -c` va antes de `bash "$t" codex` (prueba existente). Leído el instalador: usa `git pull --ff-only`, que con la rama `pinned` (remoto `.`) no avanza. **No se ejecutó** el instalador. |
| 3c | Claude Code: plugin de Understand Anything | ❌ | `claude plugin marketplace add KnowifyLab/Understand-Anything` no está fijado a commit ni huella (el plan ya lo anotaba como pendiente). Trae lo último de la rama por defecto. |
| 3d | Actualizar la versión fijada es decisión humana | ✅ | Constantes en código (`GRAPHIFY_VERSION`, `UNDERSTAND`). |
| 4 | Licencias compatibles con GPL-3.0-only | ✅ | `gh api`: Graphify-Labs/graphify = Apache-2.0; KnowifyLab/Understand-Anything = MIT; ggml-org/llama.cpp = MIT. No se empaquetan (se instalan en el Debian de la app). `THIRD_PARTY_NOTICES.md` no los menciona: decisión del titular si hace falta. |
| 5 | La clave solo en SecureStore, nunca en ajustes ni repo | ⚠️ | La clave va a SecureStore (`metodologia-key.ts`) ✅. Pero `proxyUrl` sí se guarda en ajustes persistidos y la validación acepta `http://usuario:clave@host` (credenciales en ajustes). ❓ La clave viaja dentro del guion de shell (`export ANTHROPIC_AUTH_TOKEN=…`): no se verificó si el puente nativo lo registra. |
| 6 | `graph_query` de solo lectura, dentro del proyecto, solo con mapa aplicado | ✅ | La carpeta sale del estado de la app (no del modelo), la pregunta va citada, salida `head -c 9000`, `gate()` la deja en `auto` incluso en «solo plan». Funcionó de verdad en las mediciones L0. Ojo: depende de que `methodProjects` diga «aplicada» (ver I4). |
| 7 | Seguridad S1–S19: no se añaden medidas ni se quitan | ✅ | No se vieron cambios en niveles de acceso ni permisos. |

## 2. Incumplimientos y riesgos (por gravedad)

**I1 — Pérdida de datos del usuario en `AGENTS.md` (crítico, reproducido).** Si `AGENTS.md` no termina en salto de línea, `cat >>` pega la marca de inicio
en la misma línea que la última línea del usuario; el `sed '/INICIO/,/FIN/d'` de la siguiente aplicación (o de «Quitar») borra esa línea del usuario. Prueba:
archivo `Reglas del usuario` (sin `\n` final) → aplicar → aplicar de nuevo → la línea desapareció; «Quitar» dejó el archivo vacío y `removeScript` lo **eliminó**
(`D AGENTS.md` en `git status`).

**I2 — Marca FIN ausente (crítico, reproducido).** Si alguien edita o estropea el bloque y falta `FIN`, `sed` borra desde `INICIO` hasta el final del archivo.

**I3 — Sin aviso previo ni confirmación (alto).** Regla 2 de la Parte 3 y regla del repo «seguridad solo lo elegido» (el usuario eligió el aviso). Se escribe `AGENTS.md`,
`CLAUDE.md`, `.claude/`, `.gitattributes` y hooks de git en el proyecto sin pantalla de confirmación, incluso automáticamente al abrirlo.

**I4 — «Metodología aplicada» aunque falle (alto, reproducido).** `applyScript` no usa `set -e` y sus pasos de Graphify terminan en `|| echo "(aviso)…"`; con `pipx`/`apt-get`
ausentes imprimió «Metodología aplicada.» y salió con código 0. La app marca el proyecto como aplicado, la Nube recibe `graph_query` y el bloque manda a los agentes
a un `graphify` que no existe.

**I5 — Texto engañoso en la pantalla (medio, reproducido).** «Lo que se genera no entra en tus commits» solo es cierto para `graphify-out/` y `.ua/`. Tras aplicar,
`git status` mostró `M AGENTS.md`, `?? CLAUDE.md`, `?? .claude/`, `?? .gitattributes`; además `graphify hook install` registra un *merge driver* en la configuración de git.
Los hooks propios del usuario se respetan: Graphify **añade** su sección al `post-commit` existente (comprobado).

**I6 — «Quitar» incompleto (medio, reproducido).** Deja `CLAUDE.md` (con `@AGENTS.md`), `.claude/settings.json` y `settings.json.graphify-bak`; no revierte lo que la app creó.

**I7 — F4 incompleta frente al plan (medio).** Faltan: «Actualizar mapa» (`graphify update .`), fecha del grafo, versiones fijadas, qué agentes tienen el bloque y si el hook está instalado.
La entrada está en Ajustes → «Acceso rápido», no en Ajustes → Taller. `ESTADO.md` ya lo decía «versión simple».

**I8 — F3 incompleta (medio, ya documentado).** Sin proxy para Codex/OpenCode/Antigravity; faltan los ids de modelos gratis de OpenCode Zen (el plan exige comprobarlos contra el listado vivo).

**I9 — Proxy de Claude Code (riesgo, ❓).** Con URL y sin clave solo se exporta `ANTHROPIC_BASE_URL`: no se verificó si Claude Code enviaría entonces las credenciales de la
cuenta al proxy. `http://` envía código y clave en claro por la red.

**I10 — Las pruebas no cubren lo que falló (medio).** `tests/metodologia.test.ts` comprueba que el texto de los guiones contiene ciertas cadenas; nunca los ejecuta, por eso no vio I1, I2 ni I4.

## 3. F0 parcial: lo que sí se ejecutó (Debian 13 aarch64, no el de la app)
| Pieza | Resultado |
|---|---|
| `pipx install graphifyy==0.9.131` en un HOME limpio | OK, 28 s en total junto al resto del guion; `graphify --version` = 0.9.131 |
| `graphify update .` en un repo de 4 archivos | OK, < 1 s, 7 nodos |
| `graphify query "qué usa beta"` | OK, 0,7 s, devuelve nodos y aristas |
| `graphify claude install` | OK; escribe `CLAUDE.md` (sección Graphify), `.claude/settings.json` con hooks `PreToolUse` y `SessionStart` |
| `graphify hook install` / `uninstall` | OK; respeta un `post-commit` previo; `uninstall` funciona (el plan lo daba por no documentado) |
| Segunda aplicación (idempotencia) | ❌ ver I1 |

## 4. No verificado (pendiente)
- Todo en el **Debian de la app en el teléfono** (RAM, rendimiento, `pipx`/`apt` allí).
- `install.sh` de Understand Anything (solo se leyó y se comprobó su huella), el panel web en aarch64/PRoot, `/understand` y su costo en tokens.
- `claude plugin marketplace add/install` y el comportamiento de cada agente con el bloque de `AGENTS.md` (¿lo respeta Antigravity?).
- Proxy con FreeLLMAPI, y si la clave queda registrada por el puente nativo.
- Tamaño del grafo y RAM en proyectos grandes.

## 5. Correcciones propuestas (sin aplicar; esperan decisión)
1. **I1/I2 (datos):** asegurar salto de línea antes de añadir el bloque, y quitar solo si existen `INICIO` **y** `FIN` (si falta una, no tocar nada y avisar). Probar ejecutando los guiones en `/tmp`.
2. **I4:** comprobar `command -v graphify` tras instalar y salir con error (sin marcar «aplicada») si falta.
3. **I3:** diálogo «Crear / Cancelar» y confirmación antes de la primera aplicación; **decisión del usuario:** ¿aplicar sola al abrir (hoy) o solo con el botón (Parte 3.1)?
4. **I5/I6:** corregir el texto, y que «Quitar» deshaga `CLAUDE.md`/`.claude` creados por la app.
5. **I7, I8, I10:** completar F4 y F3; pruebas que ejecuten los guiones sobre carpetas temporales.
6. **I9:** opciones (de la más libre a la más protegida) cuando se decida: dejar como está · avisar si la URL es `http://` · exigir `https://` o red local confirmada · exigir clave antes de usar el proxy.


## 6. Seguimiento (2026-12-20)
Corregidos: I1, I2, I4, I5, I6. I3: aviso «Crear/Cancelar» (decidido por el usuario). I7: estado y «Actualizar mapa» en la pantalla. I8: catálogo de OpenCode Zen actualizado; proxy para otros agentes pendiente (Codex ignora `OPENAI_BASE_URL`; con `-c 'model_providers.x={base_url,env_key,wire_api="responses"}'` sí usa la URL, pero solo habla `/v1/responses`, que un proxy tipo FreeLLMAPI puede no ofrecer). I9: se deja como está (decidido). I10: los guiones ahora se ejecutan en carpetas temporales; además se corrigió que las pruebas añadidas tras `done()` no se ejecutaban.
