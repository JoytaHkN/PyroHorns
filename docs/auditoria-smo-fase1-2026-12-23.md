# Auditoría SMO — Fase 1 (solo lectura)
> Fecha: 2026-12-23 · Rama: `reorganizacion-integral` · Sin cambios en el código.

## 1. Proveedores de nube existentes

**Archivo:** `src/data/cloud-catalog.ts` — array `CLOUD_COMPANIES` (24 proveedores).

| # | Proveedor | `keyless` | `free` (texto) | Notas |
|---|-----------|-----------|-----------------|-------|
| 1 | Pollinations | ✅ | «1 respuesta cada 45 s por IP» | Único totalmente sin clave |
| 2 | OpenCode Zen | ❌ | Modelos con sufijo `-free` funcionan sin clave | Catálogo dinámico |
| 3-24 | NVIDIA, OpenRouter, Google, Groq, Cerebras, Mistral, Cohere, HuggingFace, OpenAI, Anthropic, xAI, Meta, DeepSeek, Perplexity, Moonshot, Alibaba, Zhipu, MiniMax, StepFun, Fireworks, Together, DeepInfra, Novita, SiliconFlow, Nebius, Scaleway, OVHcloud | ❌ | Algunos marcan `free` como texto libre, muchos con «(verificar)» | Requieren API key |

**Interfaz `CloudCompany`:** `id`, `name`, `keyless`, `chatUrl`, `keyPage`, `free`, `models[]`.

**Mi PC** (`src/data/my-pc.ts`): proveedor local vía `http://127.0.0.1:8808/v1/chat/completions`, túnel SSH con claves ed25519. `keyless: true`.

## 2. Modelos locales (GGUF)

**Archivo:** `src/data/models.ts` — 28+ modelos en `LISTED`.

Interfaz `LocalModel`: `id`, `name`, `file`, `quant`, `bytes`, `role`, `thinking`, `tools`, `defaultCtx`, `deepCtx`, `kvKBPerToken`, `kind` (`chat | vision | aux | imagegen`), `mmproj`, `cloud`, `localAgent`.

- Modelos con `tools: true`: varios (≈6-8).
- Modelos con `thinking: true`: varios.
- Modelos de visión (`kind: 'vision'`): tienen `mmproj` con archivo y bytes del proyector.
- `estimateRamGiB()` y `fitsInMemory()` calculan si cabe en RAM.
- `canChat()` excluye `aux` e `imagegen`.
- `modelById()` busca en `LOCAL_MODELS`, `CLOUD_MODELS`, `AGENT_MODELS`.

## 3. Catálogo de modelos de nube

`CLOUD_MODELS[]` se genera con `flatMap` de `CLOUD_COMPANIES` + `MY_PC`.
`AGENT_MODELS[]` para OpenCode/Antigravity (dinámico, registrado externamente).
`CLAUDE_AUTO` modelo especial para enrutamiento automático (solo Anthropic).

## 4. Mecanismo de selección de modelos

### Chat general (`src/lib/engine.ts`)
- `currentAgent(s)` → `activeModelId(s)` → `modelOverride` si existe, si no `modelForMode(s.mode)`.
- `engineFor(modelId)` decide motor: `localAgent` → agente local, `cloud` → nube, si no → motor del teléfono.
- **Sin fallback:** si falla, el error se muestra en la burbuja. No hay cambio automático de modelo.
- Visión: `pickImageModel` prefiere el modelo activo si es de visión, luego `visionModelId`, luego el primero disponible.

### Chat general — enrutamiento Claude (`src/lib/claude-router.ts`)
- Solo para Anthropic con `apiModel === 'auto'`.
- `classifyClaudeTask(text)` devuelve `'haiku' | 'sonnet' | 'opus'` basándose en regex del texto del usuario.
- Reglas: texto > 4000 chars → Opus; patrones de código → Sonnet; patrones de investigación corta → Haiku; default → Sonnet.
- `resolveCloudApiModel()` resuelve en `claudeApiModelFor(tier)`.

### Taller (`src/store/agent.ts`)
- `cloudSend`: modelo de `useSettings.getState().workshop.model` y `cloudProvider`.
- Cada agente tiene su propia vía de selección (ver punto 8).
- `grant()` no elige modelo; calcula acceso efectivo con `accesoEfectivo()`.

## 5. Gestión de credenciales

**Archivo:** `src/lib/cloud.ts` — `expo-secure-store` (Android Keystore).

```
keyName(p) = `pyrohorns-cloud-${p}`
getCloudKey(p), saveCloudKey(p, key), deleteCloudKey(p)
registerCloud() → setCloudProvider(createCloudProvider(expoFetch, getCloudKey))
```

**Otros secretos en SecureStore:**
- Clave SQLCipher: `src/db/vault.native.ts`
- PIN de notas: `src/lib/notes-lock.ts`
- Claves de proxy/OpenCode: `src/lib/metodologia-key.ts`
- Buzón bancario: `src/lib/bank-sync.ts`
- Feeds de calendario: `src/lib/calendar-feeds.ts`

**Escritorio:** tokens van a archivo en `$HOME` (sin llavero, `src/lib/local-agents.ts:78`).

## 6. Cuotas y rate limits

### Claude (completo)
- `src/lib/claude-usage.ts`: `Limits` (ventanas 5 h y semanal, %), `Spent` (tokens, coste, turnos).
- `quotaStop` detecta HTTP 429 o texto «hit your … limit».
- `src/lib/quota-wait.ts`: `startWait` (con autorización del usuario).
- `src/lib/quota-resume.ts`: `scheduleResume` reanuda a `resetsAt + 45 s` vía alarma nativa.
- `src/store/claude.ts`: `paused`, `spent`, histórico diario de 60 días.

### HuggingFace (parcial)
- `src/lib/hf.ts:137-190`: espera con `Retry-After`, hasta 3 reintentos con 429/5xx, una consulta a la vez.

### Búsqueda web (sin reintento)
- `src/lib/web-search.ts`, `src/lib/search/sources.ts`: lanzan error con 429.

### Nube/DSH (sin manejo)
- `src/lib/cloud-agent.ts:324-328`: solo informa el código de estado. No reintenta ni espera.

### Proveedor de nube (`src/providers/cloud.ts`)
- `RETRIES = 2`, espera `1000 * attempt` ms. Reintenta con continuación si ya llegó texto. Mi PC no reintenta.

## 7. Free tier y fallback a gratuitos

- `Pollinations`: único `keyless: true`.
- OpenCode Zen: modelos `-free` funcionan sin clave.
- `src/lib/apunte-run.ts:pickMasterModel`: cadena de respaldo → Pollinations → modelo free de OpenCode (si su servidor está activo).
- `src/lib/dsh-route.ts:38`: sin clave solo si `keyless` o OpenCode.
- **No hay fallback automático entre proveedores en el Taller ni en el chat general.** Si falla, se muestra error.

## 8. Agentes del Taller y ejecución

| Agente | Ejecución | Modelo | Herramientas |
|--------|-----------|--------|--------------|
| `claude` | CLI `claude` en Debian, stream JSON. `--continue` para reanudar. | `workshop.model` con `--model` | Las de Claude Code. Acceso → `--permission-mode`. |
| `codex` | JSON-RPC (`codexCall`), `thread/resume`. | Catálogo de Codex; override con `useLocalAgents.codex`. | Eventos de Codex. |
| `opencode` | SSE del servidor local (`runOpenCodeTurn`), `AbortController`. | `opencode-local:proveedor/modelo`. | Las de OpenCode. Permisos como `ask`. |
| `agy` | CLI `agy` (`agyTurnScript`), siempre modo plan. | `useLocalAgents.agy`. | Las de Antigravity. |
| `dsh` | `dshTurnScript`, `dshRouteFor`. | `cloud:<empresa>:<modelo>` o `local:<servidor>:<modelo>`. Default: `cloud:deepseek:deepseek-flash`. | Las de DSH. «Preguntar»/«Aceptar ediciones» = solo lectura. |
| `cloud` | `runCloudAgent`, `fetch` al `chatUrl`. | `workshop.cloudProvider` + `workshop.model`. Solo Anthropic resuelve «auto». | `READ_TOOLS` + `WRITE_TOOLS`. `gate()` controla. `graph_query` si hay mapa. Máx. 40 pasos. |
| `local` | Igual que cloud. Dos vías: Mi PC y GGUF del teléfono (`phoneGenerate`). | `workshop.localWhere` + `workshop.model`. | Las de cloud. |

Despacho central: `src/store/agent.ts:770-775`.
Descripción de cada agente: `src/lib/elegir-agente.ts`.

## 9. Sesiones y continuidad

- **Persistencia:** `src/store/taller-conversaciones.ts` — zustand/persist con AsyncStorage (`pyrohorns-taller-conversaciones`).
- **Guardado:** debounce de 400 ms (`agent.ts:883-896`); mensaje del usuario al instante.
- **Ids de sesión:** `sessionIdsOf` por CLI. Al restaurar, marca respuesta como interrumpida.
- **Historial nube/local:** en memoria, se reconstruye desde `items` si cambia el modelo.
- **Reanudación automática:** solo para cuota de Claude (`quota-resume.ts`). Un turno fallido muestra error y se detiene.
- **`keepWorking`** (`src/lib/background.ts`): servicio en primer plano, emite `doneHandler` al terminar.

## 10. MCP

- **No hay cliente MCP en la app.**
- `src/lib/mcp-servers.ts` y `src/lib/mcp-config.ts`: leen/escriben `.mcp.json` del proyecto en Debian para que Claude Code lo use.
- `src/lib/search/sources.ts:68`: `https://mcp.exa.ai/mcp` como JSON-RPC simple para buscar. No es un cliente MCP genérico.
- Pantalla `/mcp-servidores` en `src/lib/herramientas.ts:85`.

## 11. Notificaciones

- `src/lib/done-notice.ts`: `buildNotice(label, ms, info)` → título y resumen (160 chars).
- `src/lib/startup.ts:84-86`: `setDoneHandler` conecta con canal nativo `PyroHornsNotices.done`.
- Condición: app no a la vista. Se silencia con `skip` (detenido) o `notify: false`.
- Permiso de avisos pedido al abrir (Android 13+).

## 12. Analytics y uso

- **Claude (completo):** `src/lib/claude-usage.ts` (tokens, coste, turnos), `src/store/claude.ts` (histórico 60 días por proyecto).
- **Pantallas:** `src/app/uso.tsx`, `src/components/usage-sheet.tsx`, `src/components/quota-card.tsx`, `src/components/ring.tsx`.
- **DeepSeek:** `src/lib/api-cost.ts` estima gasto (reparto flash/pro).
- **Resto (Codex, OpenCode, DSH, Nube genérica, local):** sin contador de tokens ni coste.

## 13. Permisos por agente

- `src/lib/permisos-agente.ts`:
  - `NivelHerramienta`: `lectura | modificacion | ejecucion | sensible | externa`.
  - `HERRAMIENTAS_TALLER`: `list_files`, `search`, `read_file`, `graph_query` = lectura; `edit_file`, `write_file` = modificación; `run_command` = ejecución.
  - `HERRAMIENTAS_CHAT`: `listar`, `leer`, `notas`, `agenda` = lectura; `escribir` = modificación; `ejecutar` = ejecución; `internet` = externa. `sensible` sin herramientas asignadas.
  - `verificarPermiso(agente, herramienta, permisos, accessGlobal)` → `permitido | denegado | preguntar`.
- `src/store/permisos-agente.ts`: persistido en AsyncStorage, registro de 100 entradas.
- Integración: `cloud-agent.ts` y `local-agent.ts` llaman a `verificarPermiso()` después de `gate()`. El chat general (`engine.ts`) **no llama** a `verificarPermiso`.

## 14. Errores y recuperación

- `src/providers/cloud.ts`: `RETRIES = 2`, espera incremental. Reintenta con continuación si ya llegó texto.
- `cloud-agent.ts`: error HTTP → `Error`. Detecta modelo sin herramientas (400/404/422 + texto `tool|function`). Respuesta vacía → error. Error en herramienta → estado `error` devuelto al modelo, sin reintento.
- `engine.ts`: errores → burbuja con mensaje. Catch silenciosos en visión. `shortAnswer` devuelve `null` si falla.
- **Sin timeout explícito** en fetch (solo `signal` de cancelación).
- **Sin cambio de proveedor** si falla.

---

## Matriz de componentes SMO

| Componente SMO | Existe | Archivos clave | Falta |
|----------------|--------|----------------|-------|
| **1. Registro de proveedores** | ✅ Parcial | `data/cloud-catalog.ts`, `data/my-pc.ts`, `lib/cloud.ts` | Registro dinámico, estado por proveedor (activo/caído/cupo agotado) |
| **2. Catálogo de modelos** | ✅ Parcial | `data/models.ts`, `data/cloud-catalog.ts` | Catálogo unificado con capacidades consultables (hoy `tools`/`thinking` apenas se leen) |
| **3. Adaptadores de proveedores** | ✅ Parcial | `providers/cloud.ts`, `lib/cloud-agent.ts`, `lib/engine.ts` | Interfaz común; hoy cada motor tiene su propio flujo |
| **4. Resolutor de capacidades** | ⚠️ Mínimo | `lib/claude-router.ts` (solo Anthropic), `lib/vision.ts` (solo visión) | Resolutor genérico tarea→capacidades→modelos candidatos |
| **5. Gestor de cuotas** | ⚠️ Solo Claude | `lib/claude-usage.ts`, `lib/quota-wait.ts`, `lib/quota-resume.ts`, `store/claude.ts` | Cuotas por proveedor (hoy solo Claude); contadores para los demás |
| **6. Monitor de disponibilidad** | ❌ No existe | — | Ping, latencia, estado up/down por proveedor |
| **7. Enrutador inteligente** | ⚠️ Mínimo | `lib/claude-router.ts` (regex), `lib/apunte-run.ts:pickMasterModel` (cadena gratuita) | Enrutador basado en tarea, coste, disponibilidad, capacidades |
| **8. Gestor de failover** | ❌ No existe | (`providers/cloud.ts` reintenta el mismo proveedor 2 veces) | Cambio automático de proveedor/modelo al fallar |
| **9. Continuidad de tareas** | ⚠️ Solo Claude | `lib/quota-resume.ts`, `store/taller-conversaciones.ts` | Reanudación automática para todos los agentes |
| **10. Guardia de costos** | ⚠️ Solo Claude | `lib/claude-usage.ts`, `lib/api-cost.ts` | Límites configurables, alertas, bloqueo por gasto |
| **11. Gestor de notificaciones** | ✅ Genérico | `lib/done-notice.ts`, `lib/background.ts` | Ya existe y es reutilizable |
| **12. Analytics de uso** | ⚠️ Solo Claude | `lib/claude-usage.ts`, `store/claude.ts`, `app/uso.tsx` | Contadores de tokens/coste para todos los proveedores |
| **13. Recuperación de free tier** | ⚠️ Puntual | `lib/apunte-run.ts:pickMasterModel` | Mecanismo centralizado de degradación a gratuito cuando se agota la cuota |

## Riesgos y dependencias de integración

1. **Protocolo heterogéneo de agentes.** Cada agente (Claude CLI, Codex JSON-RPC, OpenCode SSE, DSH bash, Nube fetch) tiene su propio protocolo, ids de sesión y forma de reportar errores. Un orquestador necesita una interfaz común o adaptadores por agente.

2. **Cambio de modelo rompe historial.** `cloudSend` reconstruye `cloudHistory` si cambia el modelo. No hay mecanismo para mantener contexto entre modelos distintos.

3. **Sin timeout en fetch de nube.** `cloud-agent.ts` usa `signal` de `AbortController` (cancelación manual) pero no timeout automático. Un proveedor lento bloquea el turno.

4. **`sensible` y `externa` sin herramientas.** El nivel `sensible` no tiene herramientas asignadas; `externa` solo tiene `internet` en chat. Los toggles existen en la UI pero no cubren herramientas reales del Taller.

5. **Chat general sin `verificarPermiso`.** El chat general (`engine.ts`) no pasa por el sistema de permisos por agente; usa su propia lista (`runsAlone` en `tools.ts`).

6. **Contadores de tokens solo para Claude.** Los demás proveedores no reportan uso; un guardia de costos necesita al menos estimaciones.

7. **Escritorio sin llavero.** Las credenciales de agentes locales van a archivo plano en `$HOME` en escritorio.

## Resumen ejecutivo

**Reutilizable directamente:**
- Catálogo de proveedores y modelos (estructura sólida, 24+ proveedores, 28+ GGUF)
- Gestión de credenciales (SecureStore, una clave por proveedor)
- Sistema de permisos por agente (5 niveles, integrado en cloud y local)
- Centro de actividad (ya implementado en esta rama)
- Notificaciones de tareas terminadas
- Infraestructura de cuota y reanudación de Claude

**Requiere extensión:**
- Contadores de tokens/coste (de solo-Claude a todos los proveedores)
- Enrutamiento (de regex-Claude a capacidades genéricas)
- Reintentos y cuotas (de solo-Claude/HF a todos)
- Cadena de fallback gratuito (de puntual a centralizada)

**Requiere construcción nueva:**
- Monitor de disponibilidad
- Gestor de failover entre proveedores
- Enrutador inteligente centralizado
- Interfaz común de adaptadores
- Continuidad de tareas multi-agente
- Guardia de costos configurable
