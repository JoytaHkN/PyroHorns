# Investigación: Graphify, Understand Anything y FreeLLMAPI en PyroHorns

## Contexto
El usuario pidió (solo investigación, sin tocar nada) saber: (1) si Graphify en el Taller está en modo automático o puede dejarse siempre activo; (2) si Understand Anything se puede dejar operativo; (3) si las herramientas del video (Claude Code gratis con FreeLLMAPI) pueden ser la metodología de trabajo automatizada de la APK. Se pide presentar cursos de acción y planes.

## 1. Graphify hoy en el Taller: NO es automático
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

## 2. Understand Anything: viable, pero distinto a Graphify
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

## 3. El video: FreeLLMAPI («Claude Code gratis»)
- Es `tashfeenahmed/freellmapi` (MIT, TypeScript, ~66k estrellas): un servidor local que junta los cupos gratuitos de decenas de proveedores (Gemini, NVIDIA, OpenRouter, Groq…) detrás de un único endpoint compatible con OpenAI, con fallback automático, claves cifradas en SQLite y panel web (`localhost:3001`). `npx freellmapi setup-claude --url http://localhost:3001 --api-key <clave>` configura Claude Code para usarlo.
- Aclaraciones: **no da modelos Claude**; Claude Code solo pone la interfaz/bucle de agente y las peticiones se mapean a modelos gratuitos (más débiles, con límites de peticiones y cuotas que cambian cada semana). Lo otro que aparece («comenta CLAUDE», el contador de estrellas) es gancho del reel, no una herramienta.
- Alternativa citada en las búsquedas: `Alishahryar1/free-claude-code` (licencia sin declarar → según AGENTS.md **no se integra** sin decisión del titular).
- Encaje con PyroHorns: la app ya tiene «Nube (API)» (`src/lib/cloud-agent.ts`) con Gemini/OpenRouter/NVIDIA y claves en Ajustes, y el enrutamiento de modelos de Claude (`inicio-sesion.ts`, `claude-router.ts`). Hoy **no existe** soporte para `ANTHROPIC_BASE_URL`, así que Claude Code del Taller no puede apuntar a un proxy.
- Obstáculos reales: FreeLLMAPI necesita Node 20+ (ya existe Node 24 en Debian) y una base SQLite, quizá con módulo nativo; el servidor consume RAM del móvil; y el tráfico del código del usuario pasa por varios proveedores gratuitos (privacidad: el usuario decide).
Opciones:
- **A (recomendada, mínima):** en el Taller, nueva opción «Claude Code con proveedor gratuito (proxy)»: campo de URL base + clave que exporta `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` solo para esa sesión. Sirve con FreeLLMAPI en la PC («Mi PC» ya existe), en el móvil o cualquier otro proxy.
- **B:** instalar y arrancar FreeLLMAPI dentro del Debian de la app (script como `node-setup.ts`), con su panel en vista previa. Más autónomo, más pesado y por probar.
- **C:** no integrar; mantener «Nube (API)» como camino gratuito (ya funciona con Gemini/OpenRouter/Pollinations).

## 4. Metodología común para TODOS los agentes (pedido del usuario: no solo Claude)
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

## 5. Ideas añadidas el 2026-12-19 (capturas de reels enviadas por el usuario)
Origen: 12 capturas. Solo se ve lo que aparece en ellas; lo que no se ve se marca «por identificar». Licencias verificadas con `gh api` el 2026-12-19 contra la regla de AGENTS.md (GPL-3.0-only; AGPL, dudosa o sin licencia → no se integra sin decisión del titular).

### 5.1 Reel «Repos del futuro» (se ven los puestos 02, 04 y 05 de 05; faltan el 01 y el 03: por identificar, hay que reenviarlos)
| Repo | Qué hace | Licencia | Veredicto |
|---|---|---|---|
| Upscayl (`upscayl/upscayl`, ~54k★) | Agranda fotos sin pixelar (IA) | **AGPL-3.0** | No integrar. Alternativa libre: modelos Real-ESRGAN (`xinntao/Real-ESRGAN`, BSD-3-Clause, compatible); el binario ncnn-vulkan de Real-ESRGAN figura «sin licencia clara» → habría que revisar su LICENSE o usar otro runtime. Encaja con «generar imágenes» que la app ya tiene; en el móvil habría que medir rendimiento (sin GPU Vulkan fiable en PRoot). |
| OpenHaystack (`seemoo-lab/openhaystack`, ~15k★) | «Tu propio AirTag»: rastrear dispositivos Bluetooth con la red Encuentra de Apple | **AGPL-3.0** | No integrar; además es una herramienta de rastreo con riesgo de privacidad y no aporta a la metodología de desarrollo. |
| GHunt (`mxrch/GHunt`, ~20k★) | «Lo que Google deja ver»: investiga una cuenta de Google a partir de un correo (OSINT) | licencia no declarada (NOASSERTION) | No integrar: licencia dudosa y uso sobre terceros sin consentimiento. Si el usuario lo quiere solo para sí mismo, sería una decisión suya aparte. |
Conclusión: ninguno de los tres puede entrar tal cual hoy. Lo aprovechable es la *idea* de ampliar imágenes (con modelo de licencia permisiva), si el usuario la quiere como función nueva (nueva decisión, hito aparte).

### 5.2 OpenCode con modelos gratis (capturas de OpenCode Desktop: Big Pickle, DeepSeek V4.1 Flash Free, Beam, Flint 40B, Hy4 flash, Iceman, MiMo-V2.6-Flash, Nemotron 3.5, Tidepool Alpha… todos «Gratis»)
- Repo: `anomalyco/opencode` (MIT, ~234k★, activo hoy). La app ya lo usa (versión fijada 2.4.6 en `src/data/agent-clis.ts`).
- **Ya existe a medias en PyroHorns:** `src/data/cloud-catalog.ts:29` define el proveedor «OpenCode Zen» con modelos `-free` (Tidepool Alpha, Qwen4 Max, Hy4 flash…) y nota «sin cuenta responde 429». Faltan, respecto a lo que muestra el video, modelos nuevos (Big Pickle, DeepSeek V4.1 Flash Free, Beam, Flint 40B, Iceman, MiMo-V2.6-Flash, Nemotron 3.5 Lightning/Super VL, Gemini 4 vía Google). Cómo se actualiza: «Actualizar modelos» (`store/live-models.ts`) ya trae los que el proveedor ofrece hoy → comprobar que el listado de OpenCode Zen se refresque solo.
- Qué sumar al plan: (a) revisar y refrescar el catálogo de modelos gratis de OpenCode; (b) hacer que «OpenCode con modelo gratis» sea la vía recomendada de la metodología (§4) para todos los agentes que admitan endpoint OpenAI-compatible, porque no exige tarjeta; (c) integrarlo con el proxy gratuito de §3 como una opción más («Zen gratis» vs «FreeLLMAPI»). Riesgos a decir claro: cupos y modelos gratis cambian sin aviso; con cuenta hay límites; tu código pasa por ese proveedor.
- Decisión del usuario: ¿OpenCode Zen gratis como modelo por defecto de la metodología, o solo como opción manual?

### 5.3 Reel de asistente tipo «JARVIS / ULTRON» (se ve: placa «JARVIS», selector «Elegir agente» + «Guía de instalación» + «¿Qué quieres hacer?», ventana «Sin conexión» con un dibujo en Paint de una vaca secuestrada por un ovni, y un aviso «ULTRON» que describe la imagen)
- Proyecto concreto: **por identificar** (las capturas no muestran nombre de repo ni autor; la búsqueda web no tuvo permiso). Hace falta que el usuario reenvíe el enlace o el nombre del reel/autor, o que autorice buscar en la web.
- Lo que se interpreta del video: un asistente que corre sin conexión, con voz, que (1) te deja elegir el agente, (2) trae una guía de instalación guiada, (3) usa herramientas del sistema (abrir Paint, dibujar) y (4) describe imágenes con un modelo de visión local.
- Equivalencias que PyroHorns ya tiene: asistente y planilla, voz local sin nube, orbe, visión, generar imágenes, «Mi PC» para llevar el modelo pesado al ordenador, y los agentes locales sin terminal. Falta, de lo que muestra el video, un **selector de agente + guía de instalación única** (ver F5) y la conexión de esos agentes con las herramientas de la app como si fueran «herramientas del asistente».
- Aviso de licencias: no se copia ni se integra ningún código de ese proyecto hasta identificarlo y verificar su licencia.

### 5.4 Cómo entra al plan (resumen)
- Se **descarta/aplaza** Upscayl, OpenHaystack y GHunt (licencia o uso), salvo decisión expresa del titular.
- Se **añade** F5 abajo y las decisiones de §5.2 y §5.3.
- Fase nueva **F5 – Onboarding de agentes**: una pantalla «Elegir agente» con «Guía de instalación» paso a paso (instala el CLI con huella fijada, pide inicio de sesión, aplica la metodología §4 y recomienda el modelo gratuito de §5.2), reutilizando `agent-clis.ts`, `inicio-sesion.ts` y `/agentes-cli`.
- Se **pide al usuario** reenviar los puestos 01 y 03 del reel «Repos del futuro» y el origen del reel JARVIS/ULTRON.

## Archivos a tocar si se aprueba (referencia)
`src/lib/graphify.ts`, `src/app/taller-chat.tsx` (panel), `src/lib/inicio-sesion.ts` (patrón idempotente de scripts de sesión), `src/lib/node-setup.ts`, `src/lib/cloud-agent.ts`, `src/store/` (interruptores), `tests/` (una prueba por script nuevo), `docs/ESTADO.md` y `PLAN.md`.

## Verificación (cuando se implemente)
- `sh scripts/sync-build.sh` en verde; bundle Android si se toca código de plataforma.
- Prueba de humo en Debian: `graphify claude install` + `graphify hook install` en un repo, hacer un commit y comprobar que `graphify-out/` se actualiza; `/understand` en repo pequeño; `npx freellmapi` con una clave gratuita y `claude` apuntando a él.
- Marcar «sin probar en el móvil» lo que solo se vea en el teléfono.

## Decisiones que necesita del usuario
Graphify A/B/C · Understand Anything A/B/C · Proxy gratuito A/B/C · ¿empezar por la prueba de humo en Debian?
Nuevas (§5): ¿OpenCode Zen gratis como modelo por defecto de la metodología o solo opción manual? · ¿ampliar imágenes con un modelo de licencia permisiva (Real-ESRGAN, BSD-3) como función aparte? · reenviar los puestos 01 y 03 del reel y el origen del reel JARVIS/ULTRON.
Además: ¿crear `AGENTS.md` si el proyecto no lo tiene (con aviso) o solo usarlo donde exista? · Seguridad de instalación de pipx/`install.sh`: tal cual / fijar versión+huella / revisar script antes.

## Estado al 2026-12-18 (para quien retome)
- Solo investigación: **no se tocó código ni se instaló nada**. Ninguna decisión está tomada; no darlas por hechas (AGENTS.md: «planes antes que código»).
- Último APK: p547 (`a6d22a3`), sin probar en el móvil. Repo: https://github.com/JoytaHkN/PyroHorns, rama `main`.
- Fuentes: https://github.com/Graphify-Labs/graphify (Apache-2.0) · https://github.com/KnowifyLab/Understand-Anything (MIT) · https://github.com/tashfeenahmed/freellmapi (MIT). `Alishahryar1/free-claude-code` sin licencia declarada: no integrar.
- Código relacionado: `src/lib/graphify.ts`, `src/app/taller-chat.tsx:491-496,693`, `src/store/agent.ts:32`, `src/lib/inicio-sesion.ts` (patrón idempotente), `src/lib/cloud-agent.ts:80`, `src/data/agent-clis.ts`, `src/lib/node-setup.ts`.

## Prompt para retomar en otro agente (copiar y pegar)
> Estoy en el repo PyroHorns (https://github.com/JoytaHkN/PyroHorns). Haz `git pull`, lee `AGENTS.md`, `docs/ESTADO.md` y `docs/planes/metodologia-agentes.md`. Responde en español. Es un plan de investigación ya hecho: «metodología común para todos los agentes del Taller» (Graphify siempre activo, Understand Anything, proxy gratuito). No escribas código todavía. Usa tu skill de planificación (modo plan) para: 1) verificar los puntos «por verificar», 2) convertir las fases F0–F4 en tareas concretas con archivos y pruebas, 3) pedirme las decisiones pendientes de la sección «Decisiones» una por una, de la opción más libre a la más protegida. Espera mi visto bueno antes de implementar.

Cómo llamarlo en cada entorno: Claude Code → pegar el prompt (o `/plan`); Codex y OpenCode → pegar el prompt desde la carpeta del repo (leen AGENTS.md solos); Antigravity → ya va en modo plan; Nube (API) → puede leer el archivo si el repo está clonado.

## Implementación (2026-12-19) — qué se hizo y qué falta
Decisiones tomadas por el usuario el 2026-12-19: «implementa el plan con lo que tienes». Se eligieron las opciones recomendadas (A) y todo queda **apagado por defecto**.
- **F1 hecha:** `src/lib/metodologia.ts` (bloque con marcas, `applyScript`, `removeScript`), `metodologia-run.ts`, ajustes `methodology`/`methodProjects` en `store/settings.ts`, aplicación automática al abrir un proyecto del Taller (`taller-chat.tsx`). Graphify fijado en 0.9.131 (`graphify.ts`).
- **F2 hecha:** Understand Anything en el commit `a8e7295…` con huella del `install.sh` verificada antes de ejecutar; botón «🧠 Entender este proyecto». Para Claude Code usa `claude plugin marketplace add` (ese paso **no** está fijado por commit).
- **F3 parcial:** `graph_query` para la Nube (API) y proxy opcional para Claude Code (`ANTHROPIC_BASE_URL`; clave en el llavero). Faltan Codex, OpenCode y Antigravity.
- **F4 hecha (versión simple):** pantalla `Ajustes → Metodología` con interruptores, estado por proyecto, aplicar/quitar y cómo la recibe cada agente.
- **F5 hecha (2026-12-21):** pantalla `Ajustes → Elegir agente` con guía por agente. El catálogo de modelos gratis de OpenCode Zen ya estaba completo. F0 parcial: `docs/historial/f0-metodologia-2026-12-21.md`.
- **Sin probar en el móvil:** que `graphify hook install`, `graphify claude install`, `graphify hook uninstall` (el último no está documentado) y el instalador de Understand Anything funcionen en el Debian aarch64 del teléfono; el proxy con FreeLLMAPI; el efecto real sobre cada agente.
- **Prueba automática:** `tests/metodologia.test.ts`. `cloud-agent.test.ts` falla en el Alpine de desarrollo por `realpath -m` (BusyBox), no en la app (Debian con coreutils).
