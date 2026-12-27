# SMO — Diseño técnico de integración

> Especificación técnica consolidada del Smart Model Orchestrator.
> **Solo diseño documental; no se implementa nada hasta autorización expresa.**
>
> Fecha: 2026-12-23 · Revisión: R8 (cierre SMO-1 + colaboración multiagente)

---

## 1. Arquitectura general

### 1.1 Taxonomía: seis capas de responsabilidad

El SMO se integra como capa intermedia entre la UI (Taller/Chat) y los proveedores. Se distinguen seis tipos de componente con ciclos de vida, credenciales y fallos distintos:

| Capa | Responsabilidad | No es intercambiable con… |
|------|----------------|---------------------------|
| **Proveedores de inferencia** | Sirven un modelo de lenguaje vía API | Motores de agentes |
| **Modelos** | Catálogo de capacidades, costos y disponibilidad | Proveedores (un proveedor sirve muchos modelos) |
| **Adaptadores de proveedores** | Comunicación HTTP/SSE con cada servicio | Adaptadores de agentes |
| **Adaptadores de ejecución de agentes** | Control del ciclo de vida de cada agente del Taller | Adaptadores de proveedores |
| **Recursos externos** | MCP, terminales, servidores, repositorios, herramientas | Inferencia |
| **Orquestador central** | Coordina selección, disponibilidad, cuotas, costos, continuidad, failover, recuperación | Todo lo anterior (los usa, no los reemplaza) |

```
┌──────────────────────────────────────────────────────────────┐
│                   UI (Taller / Chat / Explorar)              │
├──────────────────────────────────────────────────────────────┤
│                     Orchestrator (fachada)                    │
│  ┌────────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │
│  │ SmartRouter│ │CostGuard │ │QuotaMgr  │ │FreeTierRecov │  │
│  └────────────┘ └──────────┘ └──────────┘ └──────────────┘  │
│  ┌────────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐  │
│  │ Failover   │ │Continuity│ │Permission│ │ Notification │  │
│  └────────────┘ └──────────┘ └──────────┘ └──────────────┘  │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ MultiAgentCollaborationManager                          │ │
│  │  Sessions · Roles · Tasks · Handoffs · Artifacts        │ │
│  └─────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │Provider      │  │Agent         │  │Resource           │  │
│  │Adapters      │  │Execution     │  │Registry           │  │
│  │(cloud, local)│  │Adapters (7)  │  │(MCP, term, repos) │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
├──────────────────────────────────────────────────────────────┤
│  Infraestructura transversal                                  │
│  CredentialVault · ConfigStore · AvailabilityMonitor          │
│  UsageAnalytics · HealthCheck · DiagLog                       │
└──────────────────────────────────────────────────────────────┘
```

### 1.2 Proveedores de inferencia (PI)

Sirven un modelo de lenguaje vía API compatible con OpenAI.

| Subtipo | Ejemplos actuales | Credencial | Archivo fuente | Estado |
|---------|-------------------|------------|----------------|--------|
| Nube con clave | Anthropic, DeepSeek, Gemini, OpenRouter, NVIDIA, Together… (28 en `CLOUD_COMPANIES`) | `expo-secure-store` vía `getCloudKey(providerId)` (`src/lib/cloud.ts:14`) | `src/data/cloud-catalog.ts` | **Existente** |
| Nube keyless | Pollinations (rate-limit por IP) | Ninguna | `src/data/cloud-catalog.ts` | **Existente** |
| Local llama.cpp | llama-server b13604, `127.0.0.1:8088` | Ninguna | `src/lib/model-servers.ts` | **Existente** |
| Local Ollama | Ollama v0.40.25, `127.0.0.1:11434` | Ninguna | `src/lib/model-servers.ts` | **Existente** |
| Mi PC | Motor en el PC del usuario (LAN) | Ninguna (red local) | `src/data/my-pc.ts` | **Existente** |

**Interfaz común actual:** `ChatProvider` (`src/providers/types.ts`) con `id` y `stream()`. Implementación de nube en `src/providers/cloud.ts` con reintentos (`RETRIES = 2`), SSE, streaming, `ThinkSplitter` y conteo de tokens.

**Importante:** keyless no equivale a gratuito. Ver §5 (Clasificación de costos).

### 1.3 Motores de ejecución de agentes (MEA)

Procesos que ejecutan tareas de programación. **No son intercambiables:** cada uno tiene su propia CLI, protocolo de sesión, instalación y mecanismo de continuidad.

| Agente | Tipo | Protocolo | Sesión | Archivo |
|--------|------|-----------|--------|---------|
| Claude Code | CLI en Debian | stdin/stdout, JSON lines | `SessionIds` por proyecto, `--continue` | `store/agent.ts` |
| Codex | CLI en Debian | stdin/stdout, JSON-RPC | `SessionIds` | `store/agent.ts` |
| OpenCode | CLI en Debian | stdin/stdout | `SessionIds` | `store/agent.ts` |
| Antigravity | CLI en Debian | stdin/stdout | `SessionIds` | `store/agent.ts` |
| DeepSeek Harness | CLI en Debian | stdin/stdout | `SessionIds` retomables | `store/agent.ts` |
| Agente nube (`cloud`) | HTTP streaming | API OpenAI SSE | `WireMsg[]` en memoria | `src/lib/cloud-agent.ts` |
| Agente local (`local`) | HTTP streaming | Texto con `<tool_call>` | `LocalMsg[]` en memoria | `src/lib/local-agent.ts` |

**Hecho:** los 7 adaptadores viven en `store/agent.ts` (909 líneas). Los CLI comparten `agentStart`/`agentSend` (del módulo nativo `@pyrohorns/llama/src/terminal`); los HTTP comparten `runCloudAgent`/`runLocalAgent`.

**Limitación conocida:** los CLI no permiten migrar contexto entre proveedores. Si Claude Code se queda sin cuota, no se puede continuar la conversación en Codex. Los HTTP sí pueden reconstruir el historial de mensajes.

**Limitación de permisos en CLI:** las herramientas internas de los agentes CLI (Claude Code, Codex, etc.) no están interceptadas individualmente por `verificarPermiso()`. El sistema de permisos de la Fase 4 solo controla el nivel de acceso global (`plan`/`ask`/`edits`/`full`) con que se arranca el proceso y, para los agentes HTTP, cada herramienta individualmente. El SMO no afirma proporcionar control completo sobre herramientas internas de los CLI.

### 1.4 Recursos externos (RE)

Servicios que no son ni inferencia ni agentes.

| Recurso | Estado actual | Situación |
|---------|---------------|-----------|
| MCP | Solo configuración (`.mcp.json`) en `src/lib/mcp-servers.ts` y `src/lib/mcp-config.ts` | **No hay cliente MCP en runtime.** Los agentes CLI lo gestionan internamente |
| Búsqueda web | `src/lib/search/engines.ts`: múltiples motores | **Existente** |
| Herramientas del chat | `src/lib/engine.ts`: `gate()` | **Existente** |
| Herramientas del Taller | `src/lib/cloud-agent.ts`: `gate()` + `verificarPermiso()` (Fase 4) | **Existente** |
| Servidores locales | `src/lib/model-servers.ts`, `src/store/model-servers.ts` | **Existente** |
| Terminales Debian | `@pyrohorns/llama/src/terminal` | **Existente** |
| Repositorios | Acceso vía herramientas del Taller (`list_files`, `read_file`, etc.) | **Existente** |

### 1.5 Consumo económico de agentes CLI

Los agentes CLI (Claude Code, Codex, OpenCode, Antigravity, DSH) consumen recursos de proveedores de dos formas distintas:

| Aspecto | Agentes HTTP (`cloud`, `local`) | Agentes CLI |
|---------|--------------------------------|-------------|
| **Peticiones de inferencia** | PyroHorns las hace directamente → el SMO las intercepta | El CLI las hace internamente → el SMO **no** las ve |
| **Costo observable** | Sí (tokens de respuesta, headers) | Solo si el CLI informa (`rate_limit_event` en Claude Code) |
| **Control de modelo** | El SMO selecciona antes de cada turno | El SMO solo configura al arrancar (flag `--model`, variable de entorno) |
| **Failover mid-turn** | Posible (reconstruir mensajes) | **Imposible** (el CLI controla su propia sesión) |
| **Relevo post-turno** (P104, 2026-12-27) | — | **Implementado para Claude Code:** si su turno termina por el cupo del plan o sin crédito, otro agente sigue en un turno nuevo con un traspaso de texto |

**Consecuencias para el SMO:**
- Para agentes HTTP, `CostGuard.canSpend()` y `CostGuard.record()` funcionan turno a turno.
- Para agentes CLI, el SMO solo puede:
  1. Elegir el modelo/proveedor **antes de arrancar** o al inicio de cada turno (vía flags).
  2. Registrar consumo **si** el CLI lo informa (ej. `rate_limit_event` → `QuotaManager.takeClaude()`).
  3. Estimar consumo por otros medios (ej. contar tokens del output visible).
- El SMO **no pretende** tener control económico completo sobre los CLI. Lo documenta como limitación.

---

## 2. Contratos de los 20 componentes

### 2.1 ProviderRegistry — Registro unificado de proveedores

**Responsabilidad:** inventario unificado de todos los proveedores de inferencia (cloud, local, Mi PC). Envuelve las fuentes existentes sin reemplazarlas.

```typescript
interface ProviderEntry {
  id: string;
  name: string;
  kind: 'cloud' | 'local-server' | 'my-pc';
  keyless: boolean;
  chatUrl: string;
  models: CloudModelEntry[];
  /** null = disponible; string = motivo de no disponibilidad. */
  unavailable: string | null;
}

interface ProviderRegistry {
  all(): ProviderEntry[];
  get(id: string): ProviderEntry | undefined;
  /** Solo los que están disponibles ahora. */
  available(): ProviderEntry[];
  /** Refresca disponibilidad (ping a locales, check de clave a nube). */
  refresh(): Promise<void>;
  subscribe(cb: () => void): () => void;
}
```

**Entradas:** `CLOUD_COMPANIES` (estático, `src/data/cloud-catalog.ts`), `useModelServers` (dinámico, `src/store/model-servers.ts`), `MY_PC` (`src/data/my-pc.ts`).
**Salidas:** lista unificada de proveedores con estado de disponibilidad.
**Dependencias:** CredentialVault (para saber si hay clave), AvailabilityMonitor (para estado).
**Estado:** Propuesto.

### 2.2 ModelCatalog — Catálogo unificado de modelos

**Responsabilidad:** fusionar todos los catálogos de modelos (locales GGUF, cloud, servidores locales) bajo una interfaz unificada con metadatos de capacidades y costo.

```typescript
interface ModelCapabilities {
  chat: boolean;
  thinking: boolean;
  tools: boolean;
  vision: boolean;
  imagegen: boolean;
  streaming: boolean;
  /** Tokens de contexto máximo (conocido o estimado). */
  maxContext: number | null;
}

type CostTier = 'free_confirmed' | 'free_limited' | 'paid' | 'unknown';

interface ModelCostInfo {
  tier: CostTier;
  /** Costo estimado por millón de tokens (entrada/salida); null si desconocido o gratuito. */
  perMillionTokens: { input: number; output: number } | null;
  /** Texto descriptivo de condiciones (de CloudCompany.free). */
  conditions: string | null;
  /** Fuente y fecha de verificación; null si no verificado. */
  verified: { source: string; date: string } | null;
}

interface CatalogModel {
  id: string;
  name: string;
  provider: string;
  apiModel: string;
  capabilities: ModelCapabilities;
  cost: ModelCostInfo;
  /** Solo modelos locales GGUF. */
  local?: { bytes: number; quant: string; kvKBPerToken: number; defaultCtx: number; deepCtx: number };
}

interface ModelCatalog {
  all(): CatalogModel[];
  get(id: string): CatalogModel | undefined;
  forProvider(providerId: string): CatalogModel[];
  withCapability(cap: keyof ModelCapabilities): CatalogModel[];
  /** Modelos que pueden servir ahora (proveedor disponible + clave si la necesita). */
  available(): Promise<CatalogModel[]>;
}
```

**Entradas:** `LOCAL_MODELS` (`src/data/models.ts`), `CLOUD_COMPANIES[].models` (`src/data/cloud-catalog.ts`), `useClaude.models` (`src/store/claude.ts`).
**Salidas:** catálogo unificado con capacidades y costos.
**Dependencias:** ProviderRegistry.
**Estado:** Propuesto. Las `ModelCapabilities` se infieren de los campos existentes: `LocalModel.thinking`, `LocalModel.tools`, `LocalModel.kind` para locales; para cloud, se usan tablas curadas (ver §9, decisión D-SMO-6).

### 2.3 ProviderAdapters — Adaptadores de comunicación con proveedores

**Responsabilidad:** abstraer la comunicación HTTP/SSE con cada tipo de proveedor de inferencia. No confundir con los adaptadores de agentes (§2.4).

```typescript
interface InferenceRequest {
  messages: WireMsg[] | ProviderMessage[];
  model: string;
  maxTokens?: number;
  tools?: unknown[];
  signal?: AbortSignal;
}

interface InferenceResponse {
  content: string;
  reasoning?: string;
  toolCalls?: ToolCallWire[];
  usage?: { promptTokens: number; completionTokens: number; totalCostUsd?: number };
  /** Headers de rate-limit si el proveedor los devuelve. */
  rateLimitHeaders?: { remaining?: number; reset?: number; retryAfter?: number };
}
```

**Estado actual:** `src/providers/cloud.ts` implementa `ChatProvider` para el chat general y `src/lib/cloud-agent.ts` hace las peticiones HTTP directamente para el Taller. Ambos ya manejan streaming SSE.
**Propuesta:** el SMO no reemplaza estos adaptadores; los envuelve para interceptar respuestas y extraer información de cuota/costo. `providers/cloud.ts` sigue siendo el adaptador real.
**Estado:** Parcialmente existente. Se propone añadir extracción de headers de rate-limit.

### 2.4 AgentExecutionAdapter — Adaptadores de ejecución de agentes

**Responsabilidad:** representar las particularidades de cada motor de ejecución del Taller. No forzar una interfaz de inferencia común a todos.

```typescript
type EngineKind = 'claude' | 'codex' | 'opencode' | 'agy' | 'dsh' | 'cloud' | 'local';

interface AgentExecutionInfo {
  kind: EngineKind;
  /** Proceso iniciado / detenido / en ejecución / error. */
  processState: 'idle' | 'starting' | 'running' | 'stopping' | 'error';
  /** Si la sesión se puede reanudar tras un cierre. */
  resumable: boolean;
  /** Si el contexto puede migrarse a otro proveedor. */
  transferable: boolean;
  /** Identificador de sesión actual (si existe). */
  sessionId: string | null;
}

interface AgentExecutionAdapter {
  kind: EngineKind;
  /** Inicia el agente para un proyecto. */
  start(path: string, options: WorkshopOptions): Promise<void>;
  /** Envía un mensaje/instrucción al agente. */
  send(path: string, text: string): void;
  /** Detiene el agente. */
  stop(path: string): void;
  /** Estado actual del proceso. */
  info(path: string): AgentExecutionInfo;
  /** Captura el último resultado/error. */
  lastResult(path: string): { text?: string; error?: string } | null;
}
```

**Estado actual:** los 7 adaptadores viven en `store/agent.ts`. Los CLI usan `agentStart`/`agentSend`/`agentStop` (módulo nativo); los HTTP usan `runCloudAgent`/`runLocalAgent`.

**Limitaciones documentadas:**
- Los CLI no permiten inyectar contexto externamente. Una sesión de Claude Code no se puede transferir a Codex (desde P104, el relevo
  le pasa a otro agente el pedido y un resumen de lo hecho en un turno nuevo; ver §2.12).
- Los CLI no informan sobre herramientas individuales ejecutadas (el SMO no tiene visibilidad interna de lo que hacen).
- Solo los agentes HTTP (`cloud`, `local`) permiten reconstruir el historial de mensajes para failover.
- La reanudación depende de cada CLI: Claude Code soporta `--continue`; Codex mantiene hilos; los demás varían.

**Propuesta:** el SMO consulta `AgentExecutionAdapter.info()` para saber si un agente puede transferirse o reanudarse, sin forzar uniformidad. `store/agent.ts` no se reescribe; los adaptadores se definen como interfaces que describen el comportamiento existente.
**Estado:** Propuesto.

### 2.5 ResourceRegistry — Registro de recursos externos

**Responsabilidad:** inventario de recursos externos disponibles para los agentes, sin implementar clientes para ellos.

```typescript
type ResourceKind = 'mcp-server' | 'terminal' | 'repository' | 'local-server' | 'connection';

interface ResourceEntry {
  id: string;
  kind: ResourceKind;
  name: string;
  /** Si está configurado / disponible / no verificado. */
  status: 'configured' | 'available' | 'unavailable' | 'unknown';
  /** Detalles específicos del recurso. */
  details: Record<string, string>;
}

/** Se construye con `createResourceRegistry(hostRoot)` porque `readMcpFile` necesita la ruta raíz del proyecto.
 *  `all()` y `byKind()` son async porque la lectura de `.mcp.json` es asíncrona.
 *  SMO-1: implementado con este contrato. */
interface ResourceRegistry {
  all(): Promise<ResourceEntry[]>;
  byKind(kind: ResourceKind): Promise<ResourceEntry[]>;
  refresh(): Promise<void>;
}
```

**Estado actual:**
- MCP: `readMcpFile()` en `src/lib/mcp-servers.ts` lee `.mcp.json`. **No hay cliente MCP en runtime.** Los agentes CLI (Claude Code, Codex) tienen su propio soporte MCP interno; otros agentes no lo usan.
- Terminales: gestionadas por el módulo nativo `@pyrohorns/llama/src/terminal`.
- Servidores locales: `src/store/model-servers.ts` (no persistente).

**Propuesta:** el ResourceRegistry es un inventario de lectura. Lista qué recursos están configurados para informar al usuario y al HealthCheck. No implementa conexiones ni clientes.

**Separación inventario/autorización:** el ResourceRegistry solo responde «qué existe». La autorización de acceso (qué agente puede tocar qué recurso) la controlan los permisos de Fase 4 (`verificarPermiso()`) y el nivel de acceso (`Access`). El ResourceRegistry nunca decide si un agente puede usar un recurso; solo informa de su existencia y estado.
**Limitación explícita:** para que el SMO gestione MCP activamente, primero se necesitaría un cliente MCP propio, que es una funcionalidad separada fuera del alcance del SMO.
**Estado:** Propuesto.

### 2.6 CredentialVault — Gestión de credenciales

**Responsabilidad:** fachada de solo lectura sobre `expo-secure-store` para las operaciones que el SMO necesita. No duplica la gestión de credenciales existente.

```typescript
interface CredentialVault {
  /** ¿Hay clave guardada para este proveedor? */
  has(providerId: string): Promise<boolean>;
  /** Obtiene la clave (solo para enviarla al adaptador de proveedor). */
  get(providerId: string): Promise<string | null>;
  /** Proveedores para los que hay clave guardada. */
  storedProviders(): Promise<string[]>;
}
```

**Archivo actual:** `src/lib/cloud.ts` → `getCloudKey`, `saveCloudKey`, `deleteCloudKey`.

**Reglas de seguridad:**
- El SMO **nunca** almacena claves en su propio estado.
- Cada adaptador recibe **exclusivamente** la clave de su proveedor (S5-B).
- Las credenciales **nunca** aparecen en logs, notificaciones, historial de tareas, diagnósticos ni datos analíticos (S9).
- Tener una clave almacenada **no** implica autorización para consumir servicios pagados.
- El SMO solo necesita `has()` y `get()`; la escritura y borrado siguen siendo responsabilidad de la pantalla de Ajustes.

**Estado:** Propuesto (fachada sobre funcionalidad existente).

### 2.7 CapabilityResolver — Resolución de capacidades por tarea

**Responsabilidad:** dado un conjunto de requisitos de tarea, filtrar el catálogo para devolver modelos compatibles ordenados por idoneidad.

```typescript
interface TaskRequirements {
  /** Categoría inferida del texto. */
  category: 'heavy' | 'code' | 'research' | 'vision' | 'general';
  needsTools: boolean;
  needsThinking: boolean;
  needsVision: boolean;
  /** Tokens estimados del contexto necesario. */
  estimatedContext: number;
  /** Restricción de costo. */
  costPreference: 'free_only' | 'cheapest' | 'balanced' | 'best';
}

interface CapabilityResolver {
  /** Modelos que cumplen los requisitos, ordenados por match. */
  resolve(req: TaskRequirements): CatalogModel[];
}
```

**Dependencias:** ModelCatalog, ProviderRegistry.
**Estado:** Propuesto.

### 2.8 QuotaManager — Gestión unificada de cuotas

**Responsabilidad:** seguimiento de cuotas por proveedor. Unifica el tracking de Claude Code (existente) con la detección de cuotas para otros proveedores (propuesto).

```typescript
type QuotaKnowledge = 'known' | 'estimated' | 'unknown';

interface ProviderQuota {
  providerId: string;
  windows: QuotaWindow[];
  waiting: boolean;
  resumeAt: number | null;
  knowledge: QuotaKnowledge;
}

interface QuotaWindow {
  name: string;
  percent: number;
  resetsAt: number | null;
  knowledge: QuotaKnowledge;
}

type ErrorCategory = 'rate_limit' | 'quota_exhausted' | 'insufficient_funds' | 'auth_error' | 'server_error' | 'timeout' | 'network' | 'unknown';

interface QuotaManager {
  state(providerId: string): ProviderQuota | null;
  /** Registra la respuesta de un proveedor (incluidos errores). */
  recordResponse(providerId: string, status: number, headers?: Record<string, string>): void;
  /** Clasifica un error HTTP. */
  classifyError(status: number, body?: string): ErrorCategory;
  /** ¿Se puede hacer una petición a este proveedor? */
  canRequest(providerId: string): boolean;
  /** Para Claude Code: procesa rate_limit_event de la CLI. */
  takeClaude(path: string, info: unknown, now: number): void;
  subscribe(cb: () => void): () => void;
}
```

**Estado actual:**
- Claude Code: `useClaude` persiste `limits`, `spent`, `days`, `paused`, `plan` en `src/store/claude.ts`. `mergeLimits()` y `quotaStop()` en `src/lib/claude-usage.ts`. `quota-wait.ts`/`quota-resume.ts` implementan pausa→alarma→reanudación. **Existente y funcional.**
- Otros proveedores: **no hay tracking de cuota.** El único dato es el código HTTP 429 y, para algunos, cabeceras `X-RateLimit-*` y `Retry-After`.

**Propuesta:** el QuotaManager generaliza el patrón existente:
- Claude: delega en `useClaude`/`mergeLimits()` sin duplicar.
- Proveedores con headers `X-RateLimit-*`: extrae `remaining` y `reset`.
- Proveedores sin headers: solo registra errores 429 con backoff adaptativo.

**Diferenciación de errores (no interpretar todo 429 como cuota agotada):**

| Status | Categoría | Acción |
|--------|-----------|--------|
| 429 con `Retry-After` | `rate_limit` | Esperar el tiempo indicado |
| 429 sin `Retry-After` | `rate_limit` | Backoff exponencial (1s, 2s, 4s…) |
| 429 repetido (≥5 en 5min) | `quota_exhausted` | Marcar proveedor como exhausto temporalmente (§7.2) |
| 401/403 | `auth_error` | Marcar clave como inválida, no reintentar |
| 402 | `insufficient_funds` | Sin saldo en la cuenta del proveedor. No reintentar, no confundir con rate limit temporal. Notificar al usuario. Failover solo a alternativas autorizadas |
| 500/502/503 | `server_error` | Reintentar con backoff, luego failover |
| Timeout/red | `network` | Reintentar, luego failover |

**No se inventan cuotas.** Si un proveedor no informa cuota, `knowledge: 'unknown'` y no se muestra porcentaje.
**Estado:** Propuesto (extiende funcionalidad existente).

### 2.9 CostEstimator y CostGuard — Estimación y protección de costos

**CostEstimator:** estima el costo de una petición antes de hacerla.

```typescript
interface CostEstimate {
  amount: number;
  currency: 'USD';
  confidence: 'exact' | 'estimated' | 'unknown';
  source: string | null;
}

interface CostEstimator {
  estimate(modelId: string, inputTokens: number, maxOutputTokens: number): CostEstimate;
}
```

**CostGuard:** protección de gasto con integración de autorizaciones económicas (§3).

```typescript
interface CostGuard {
  /** Antes de cada turno: ¿se puede gastar? */
  canSpend(context: SpendContext): CostDecision;
  /** Después de cada turno: registra el gasto real. */
  record(providerId: string, usage: CostRecord): void;
  /** Acumulado del día. */
  todayTotal(): number;
  /** Acumulado del proyecto. */
  projectTotal(projectPath: string): number;
}

interface SpendContext {
  providerId: string;
  modelId: string;
  projectPath: string;
  agentKind: EngineKind;
  estimatedCost: CostEstimate;
  /** Autorización económica vigente (si existe). */
  authorization: EconomicAuthorization | null;
}

type CostDecision =
  | { ok: true }
  | { ok: true; unknownCostCapped: number }
  | { ok: false; reason: 'no_authorization' | 'budget_exceeded' | 'provider_not_authorized' | 'model_not_authorized' | 'revoked' | 'unknown_cost_no_limit'; suggestion: string };
```

**Estado actual:**
- `src/lib/api-cost.ts`: `DEFAULT_PLAN` (20 USD/mes) y cálculos de costo de Claude Code. **Existente.**
- `store/claude.ts`: `days` (gasto por día), `spent` (gasto por proyecto). **Existente, solo Claude.**
- Otros proveedores: **no hay estimación ni tracking de costos.**

**Regla fundamental:** solo Claude informa `total_cost_usd` en las respuestas. Para los demás se estima con tablas de precios. Si el precio no se conoce, `confidence: 'unknown'` y **no se contabiliza como cero** (ver §5).

**Estado:** Propuesto.

### 2.10 AvailabilityMonitor — Monitor de disponibilidad

**Responsabilidad:** seguimiento reactivo y adaptativo de la disponibilidad de proveedores. No sondea constantemente.

```typescript
interface ProviderStatus {
  id: string;
  available: boolean;
  lastCheck: number;
  lastError?: string;
  errorCategory?: ErrorCategory;
  latency?: number;
}

interface AvailabilityMonitor {
  status(providerId: string): ProviderStatus;
  all(): ProviderStatus[];
  check(providerId: string): Promise<ProviderStatus>;
  onchange(cb: (id: string, s: ProviderStatus) => void): () => void;
}
```

**Estado actual:** no existe un monitor centralizado. `store/model-servers.ts` guarda `RunningServer[]` (no persistente). Disponibilidad se comprueba solo al intentar conectar.

**Propuesta:**
- Servidores locales: HEAD a `/v1/models` al arrancar la app y cuando el usuario abre el Taller. No sondeo periódico automático.
- Nube: se marca como no disponible tras un error clasificado por QuotaManager. Se recomprueba bajo demanda (cuando el usuario intenta usar el proveedor o cuando un failover lo necesita).
- Adaptativo: si un proveedor llevaba mucho sin usarse, se comprueba antes de seleccionarlo. Si se usó hace poco con éxito, se asume disponible.

**No se implementan sondeos constantes e innecesarios.** La batería del móvil es un recurso limitado.
**Estado:** Propuesto.

### 2.11 SmartRouter — Selección inteligente de modelo

**Responsabilidad:** dado un mensaje del usuario y un contexto, seleccionar el mejor modelo+proveedor. Diferencia entre seleccionar un modelo para inferencia y seleccionar un agente para ejecutar una tarea.

```typescript
interface RouteRequest {
  text: string;
  context: 'chat' | 'workshop';
  /** Agente que ejecutará (ya elegido por el usuario o por el sistema). */
  agent: EngineKind;
  /** Preferencias explícitas del usuario. */
  preferences: {
    fixedProvider?: string;
    fixedModel?: string;
    strategy: SelectionStrategy;
  };
  /** Autorización económica vigente. */
  authorization: EconomicAuthorization | null;
}

type SelectionStrategy = 'local_first' | 'capability_first' | 'manual';

interface RouteDecision {
  model: CatalogModel;
  provider: ProviderEntry;
  reason: string;
  paid: boolean;
  estimatedCost: CostEstimate;
  fallback: { model: CatalogModel; provider: ProviderEntry } | null;
  /** true si el usuario eligió explícitamente. */
  manual: boolean;
  /** true si requiere confirmación económica antes de proceder. */
  requiresConfirmation: boolean;
}

interface SmartRouter {
  route(req: RouteRequest): Promise<RouteDecision>;
}
```

**El router no selecciona agentes.** El agente lo elige el usuario (`WorkshopOptions.agent` en `store/settings.ts`) o viene dado por el contexto (chat general → motor de chat). El SmartRouter selecciona **qué modelo y proveedor** usa ese agente.

**El router no asume que todos los agentes pueden intercambiarse.** Si el agente es un CLI, el router selecciona dentro de los modelos que ese CLI puede usar (por ejemplo, Claude Code solo usa modelos de Anthropic).

**Estado:** Propuesto.

### 2.12 FailoverManager — Conmutación ante fallos

**Responsabilidad:** cuando un proveedor falla tras agotar reintentos, seleccionar una alternativa respetando autorizaciones económicas, permisos y continuidad.

```typescript
interface FailoverEvent {
  from: { providerId: string; modelId: string };
  to: { providerId: string; modelId: string };
  reason: string;
  errorCategory: ErrorCategory;
  timestamp: number;
  userConfirmed: boolean;
  authorizationUsed: string | null;
}

interface FailoverManager {
  /** Intenta conmutar. Devuelve null si no hay alternativa autorizada. */
  failover(current: { providerId: string; modelId: string }, error: ErrorCategory, context: FailoverContext): Promise<RouteDecision | null>;
  history(): FailoverEvent[];
}

interface FailoverContext {
  projectPath: string;
  agent: EngineKind;
  authorization: EconomicAuthorization | null;
  /** true si el agente está en medio de una operación no segura para transferir. */
  unsafeToTransfer: boolean;
}
```

**Política:**
- Gratuito a gratuito: automático, solo notificar.
- Gratuito a pagado: **requiere autorización económica vigente** que cubra el proveedor y modelo destino. Si no hay → no conmutar, ofrecer alternativa gratuita o detenerse.
- Pagado a pagado: verificar que ambos estén en la autorización vigente y que haya presupuesto.
- Si `unsafeToTransfer` → esperar a un punto seguro antes de conmutar.

**Estado actual:** `providers/cloud.ts` reintenta 2 veces la misma conexión (`RETRIES = 2`, línea 52), pero **no conmuta entre proveedores**. Si el proveedor falla tras los reintentos, el error llega al usuario. **No hay failover inter-proveedor.**
**Estado:** Propuesto.

**Actualización 2026-12-27 (P104, relevo entre agentes después del turno):** `src/lib/smo/failover.ts` conmuta proveedores HTTP
(Nube, Agente local en Mi PC) dentro de `cloudSend`. Para los agentes de terminal se añadió un **relevo post-turno**, no a mitad de turno:
- Módulo puro `src/lib/smo/agent-relief.ts`: `claudeLimit` (texto del límite de 5 h/semanal, con o sin 429, o `rate_limit_event`
  rechazado; o sin crédito: `spend limit`, `usage credits`, `credit balance`), `chooseRelief` (lista ordenada y configurable, por
  defecto Codex → OpenCode → Nube; el primero listo y con cupo; gratis o de suscripción entra solo; de pago solo si su envío pasa por
  CostGuard —la Nube— con autorización vigente; si no, `notificationManager.authRequired` y se salta), `handoffMessage` (≤ 1500
  caracteres, sin claves) y `MAX_RELIEF_HOPS = 3`. Las sondas de «listo» están en `src/lib/agent-relief-probe.ts`.
- Cableado en `store/agent.ts` (`startRelief`, `hop`, `afterTurn`, `giveUp`): turno nuevo en el relevo, con sus propios permisos;
  `transferManager.assign/execute/complete|fail` y un checkpoint `interrupted` de Claude; `notificationManager.failover`; el selector pasa
  al relevo y no vuelve solo. Si el relevo también choca con un límite, se prueba el siguiente; sin nadie, se vuelve a Claude y a la
  tarjeta de espera de siempre. `quotaManager.markExhausted` anota el cupo agotado hasta la hora del aviso («resets 8:20pm (UTC)»).
- **Sigue sin ser posible:** mover la sesión de Claude Code a otro agente (el relevo solo recibe el pedido y un resumen de lo hecho),
  conmutar a mitad de un turno de un CLI y volver solo a Claude Code cuando regrese su cupo (se hace a mano con el selector).

### 2.13 TaskContinuityManager — Continuidad y recuperación de tareas

**Responsabilidad:** mantener un estado estructurado de cada tarea activa para permitir recuperación tras fallos.

```typescript
type OperationStatus = 'not_started' | 'running' | 'completed' | 'failed' | 'unknown';

/** Estado final de la tarea (diferenciado del estado de operaciones individuales). */
type TaskFinalState =
  | 'completed'           // Terminó con éxito
  | 'failed'              // Terminó con error
  | 'cancelled_by_user'   // El usuario la detuvo intencionalmente
  | 'interrupted'         // Se interrumpió inesperadamente (crash, cierre de app, red)
  | 'unknown';            // No se sabe qué pasó (proceso CLI sin confirmación)

interface TaskCheckpoint {
  taskId: string;
  kind: 'complete' | 'assisted';

  // Contexto de la tarea
  objective: string;
  /** Instrucciones originales del usuario (texto del mensaje). */
  userInstruction: string;
  /** Plan generado por el agente (si lo hubo). */
  agentPlan: string | null;
  /** Pasos pendientes del plan (si se conocen). */
  pendingSteps: string[];
  projectPath: string;
  branch: string | null;
  agent: EngineKind;
  providerId: string;
  modelId: string;
  sessionId: string | null;

  // Estado de ejecución
  step: number;
  operationStatus: OperationStatus;
  /** Mensajes del historial (solo agentes HTTP). */
  messages?: WireMsg[] | LocalMsg[];
  /** Resultado parcial acumulado. */
  partialResult: string;

  // Registro de operaciones (por operación individual)
  operations: {
    id: string;
    type: 'file_read' | 'file_write' | 'command' | 'api_call' | 'git' | 'other';
    description: string;
    status: OperationStatus;
    result?: string;
    startedAt: number;
    finishedAt?: number;
  }[];
  filesRead: string[];
  filesModified: string[];
  commandsExecuted: { cmd: string; status: OperationStatus }[];
  decisions: string[];
  errors: string[];

  // Autorización y permisos
  authorizationId: string | null;
  accessLevel: Access;

  // Transferencias
  transferHistory: { from: string; to: string; timestamp: number; reason: string }[];
  lastSafePoint: number;

  /** Estado final de la tarea (si terminó). */
  finalState: TaskFinalState | null;

  savedAt: number;
}

interface TaskContinuityManager {
  track(task: TaskCheckpoint): void;
  update(taskId: string, changes: Partial<TaskCheckpoint>): void;
  checkpoint(taskId: string): TaskCheckpoint | null;
  /** Tareas interrumpidas pendientes de reanudación. */
  pending(): TaskCheckpoint[];
  /** Intenta reanudar. Verifica estado real antes de continuar. */
  resume(taskId: string, newProvider?: string, newModel?: string): Promise<ResumeResult>;
}

type ResumeResult =
  | { ok: true; mode: 'continued_same' | 'transferred' | 'restarted' }
  | { ok: false; reason: 'unknown_state' | 'not_transferable' | 'no_authorization' | 'operation_unsafe' };
```

**Tipos de continuidad (no son equivalentes):**

| Tipo | Agentes | Qué se puede hacer | Limitación |
|------|---------|---------------------|------------|
| **Completa** | CLI con `--continue` (Claude Code, DSH) | Reanudar la sesión del mismo proceso | No se puede cambiar de proveedor ni de agente |
| **Asistida** | Agentes HTTP (cloud, local) | Reconstruir mensajes y enviar a otro proveedor | El nuevo proveedor puede interpretar el historial de forma diferente |
| **Ninguna** | CLI sin reanudación (Codex, OpenCode, Agy) | Solo reiniciar | Se pierde el contexto de la sesión |

**Protección de operaciones:**
- **Nunca** repetir automáticamente una operación cuyo resultado sea `unknown`.
- Antes de reanudar, verificar el estado real: `git status`, existencia de archivos, resultado de comandos previos.
- No interrumpir operaciones en curso para hacer failover. Esperar a un punto seguro.
- Operaciones especialmente sensibles: escritura de archivos, parches, commits, push, eliminaciones, instalaciones, migraciones, builds.

**Recuperación tras cierre inesperado:**
- Al arrancar la app, `TaskContinuityManager.pending()` lista tareas con `operationStatus !== 'completed'`.
- Si `operationStatus === 'running'` → marcar como `unknown` (el proceso pudo terminar o no).
- Si `operationStatus === 'unknown'` → no reanudar automáticamente. Notificar al usuario con el último estado conocido y dejar que decida.
- Si `operationStatus === 'failed'` → ofrecer reintentar o abandonar.

**Almacenamiento:** como metadato de la conversación en `taller-conversaciones.ts` (ya guarda `items` y `sessionIds`).
**Estado:** Propuesto.

### 2.14 PermissionBridge — Puente con permisos por agente

**Responsabilidad:** consultar el sistema de permisos de la Fase 4 desde el SMO, sin modificarlo.

```typescript
interface PermissionBridge {
  /** Verifica si un agente puede usar una herramienta. */
  checkTool(agent: WorkshopAgent, tool: string): 'permitido' | 'denegado' | 'preguntar';
  /** Acceso efectivo del agente (capado por permisos individuales y global). */
  effectiveAccess(agent: WorkshopAgent, wanted: Access): Access;
}
```

**Estado actual:** `verificarPermiso()` y `accesoEfectivo()` en `src/lib/permisos-agente.ts`. Ya integrado en `cloud-agent.ts` y `local-agent.ts` (Fase 4). `store/permisos-agente.ts` persiste configuración y registro.

**Tres ámbitos que no se sustituyen:**
1. **Autorización económica** (§3): controla si se puede gastar dinero.
2. **Permisos de ejecución** (Fase 4): controla qué herramientas puede usar cada agente.
3. **Autorización de acceso a recursos**: controla qué proyectos/repos/terminales puede tocar un agente.

La autorización económica **no** amplía los permisos de la Fase 4. Un agente con `accesoMaximo: 'plan'` no puede ejecutar herramientas aunque tenga autorización económica para un proveedor de pago.

**Limitación documentada:** para agentes CLI, el sistema de permisos solo controla el nivel de acceso global con que se arranca el proceso. Las herramientas internas de los CLI no están interceptadas individualmente por `verificarPermiso()`. El SMO no pretende proporcionar control completo sobre herramientas internas de los CLI.

**Estado:** Propuesto (fachada sobre funcionalidad existente).

### 2.15 FreeTierRecoveryManager — Recuperación a proveedores gratuitos

**Responsabilidad:** cuando un proveedor gratuito compatible se recupera, planificar el retorno desde un proveedor de pago.

```typescript
interface RecoveryCandidate {
  providerId: string;
  modelId: string;
  availableSince: number;
  /** Tiempo mínimo de estabilidad antes de considerar el retorno (cooldown). */
  stableFor: number;
}

interface FreeTierRecoveryManager {
  /** Registra que un proveedor gratuito volvió. */
  notifyRecovery(providerId: string): void;
  /** ¿Hay un candidato estable para retornar? */
  candidate(): RecoveryCandidate | null;
  /** Ejecuta el retorno en un punto seguro. */
  recover(taskId: string): Promise<boolean>;
}
```

**Reglas de estabilidad (evitar alternancias constantes):**
- Cooldown mínimo: 60 segundos de disponibilidad consecutiva antes de considerar retorno.
- Si un proveedor gratuito oscila (disponible/no disponible más de 3 veces en 10 minutos), no volver hasta que esté estable 5 minutos.
- No interrumpir operaciones en curso para retornar.
- Retornar solo en un punto seguro (entre turnos, no en medio de un streaming).

**La recuperación no altera ni amplía la autorización económica existente.** Si el usuario tenía autorización para un proveedor de pago, esa autorización sigue vigente aunque se retorne a gratuito.

**Estado:** Propuesto.

### 2.16 NotificationManager — Notificaciones al usuario

**Responsabilidad:** informar al usuario de eventos relevantes del SMO, utilizando la infraestructura existente.

```typescript
type SmoEvent =
  | { type: 'failover'; from: string; to: string; reason: string }
  | { type: 'recovery'; provider: string }
  | { type: 'quota_warning'; provider: string; percent: number; knowledge: QuotaKnowledge }
  | { type: 'quota_exhausted'; provider: string }
  | { type: 'cost_alert'; amount: number; threshold: number; project?: string }
  | { type: 'budget_exceeded'; project?: string; authorization: string }
  | { type: 'authorization_expiring'; authorization: string; remaining: number }
  | { type: 'task_interrupted'; taskId: string; reason: string }
  | { type: 'task_recovered'; taskId: string; mode: string }
  | { type: 'degraded_mode'; level: number; reason: string };

interface NotificationManager {
  emit(event: SmoEvent): void;
  subscribe(cb: (e: SmoEvent) => void): () => void;
}
```

**Estado actual:** `diag()` en `src/lib/diag-log.ts` registra eventos técnicos (30+ categorías, max 2000). Las notificaciones al usuario se hacen con `Alert` (componente propio, `src/components/dialog`) o notificaciones nativas vía `expo-notifications`. `done-notice.ts` genera avisos «terminó» para tareas completadas.

**Propuesta:** los eventos SMO se registran con `diag('smo', ...)` para diagnóstico. Los que requieren atención del usuario generan un `Alert` o notificación nativa según la urgencia.
**Estado:** Propuesto.

### 2.17 UsageAnalytics — Analítica de uso

**Responsabilidad:** seguimiento de consumo desglosado por proveedor, modelo, proyecto y agente.

```typescript
interface UsageSummary {
  period: { from: number; to: number };
  total: { cost: number; tokens: number; requests: number; confidence: 'exact' | 'mixed' | 'estimated' };
  byProvider: Record<string, { cost: number; tokens: number; requests: number }>;
  byModel: Record<string, { cost: number; tokens: number; requests: number }>;
  byProject: Record<string, { cost: number; tokens: number; requests: number }>;
  byAgent: Record<string, { cost: number; requests: number }>;
  /** Presupuesto restante según la autorización vigente. */
  budgetRemaining: number | null;
}

interface UsageAnalytics {
  today(): UsageSummary;
  week(): UsageSummary;
  month(): UsageSummary;
  forProject(path: string): UsageSummary;
}
```

**Estado actual:** `store/claude.ts` → `days` (por día: turns + cost), `spent` (por proyecto: tokens + cost). Solo Claude Code. Otros proveedores no tienen tracking de gasto. **Existente parcialmente.**

**Regla:** nunca registrar credenciales, contenido de mensajes ni información personal en la analítica (S9).
**Estado:** Propuesto (extiende funcionalidad existente).

### 2.18 ConfigStore — Configuración del SMO

**Responsabilidad:** persistir la configuración del SMO y las autorizaciones económicas.

```typescript
interface SmoConfig {
  strategy: SelectionStrategy;
  /** Proveedor preferido (si el usuario tiene uno). */
  preferredProvider: string | null;
  /** Lista negra de proveedores. */
  disabledProviders: string[];
  /** Configuración global de autorizaciones. Ver §3. */
  globalAuthorization: GlobalEconomicAuth | null;
  /** Autorizaciones por proyecto. Ver §3. */
  projectAuthorizations: Record<string, ProjectEconomicAuth>;
}

interface ConfigStore {
  config(): SmoConfig;
  update(partial: Partial<SmoConfig>): void;
  subscribe(cb: (c: SmoConfig) => void): () => void;
}
```

**Propuesta:** nuevo store Zustand persistente (`pyrohorns-smo-config`). Valores por defecto conservadores: `strategy: 'local_first'`, sin autorizaciones económicas activas.
**Estado:** Propuesto.

### 2.19 Orchestrator — Coordinador central

**Responsabilidad:** fachada que conecta todos los componentes. Punto de entrada para `store/agent.ts` y `src/lib/engine.ts`.

```typescript
interface Orchestrator {
  /** Selecciona el mejor modelo para una petición. */
  route(req: RouteRequest): Promise<RouteDecision>;
  /** Estado general del sistema. */
  health(): Promise<HealthReport>;
  /** Configuración. */
  config: ConfigStore;
  /** Uso y gasto. */
  usage: UsageAnalytics;
  /** Notificaciones. */
  notifications: NotificationManager;
}
```

**Integración:** `store/agent.ts` llama a `Orchestrator.route()` antes de `runCloudAgent`/`runLocalAgent`. Para agentes CLI, el Orchestrator informa qué modelo conviene pero la ejecución la gestiona el adaptador del CLI.

**El Orchestrator no reemplaza `store/agent.ts`.** Solo intercepta la selección de modelo/proveedor y el tracking de costos/cuotas. La lógica de ejecución de cada agente permanece donde está.

**Estado:** Propuesto.

### 2.20 MultiAgentCollaborationManager — Colaboración multiagente

**Responsabilidad:** coordinar dos o más agentes de ejecución diferentes dentro de una misma conversación (Chat o Taller), compartiendo estado estructurado de tarea, asignando roles y gestionando traspasos, sin convertir a los agentes en proveedores de inferencia equivalentes ni duplicar las responsabilidades de los componentes existentes.

**Ejemplo de uso:** ChatGPT (vía API de OpenAI) como supervisor/arquitecto, Claude Code como implementador, con PyroHorns coordinando el estado, delegando tareas y registrando las actuaciones de cada agente. No se trata de copiar mensajes manualmente entre dos conversaciones independientes, sino de una sesión colaborativa coordinada.

**Optativa:** la colaboración multiagente es una capacidad que el usuario activa explícitamente. El modo de agente único se mantiene sin cambios ni regresiones.

**Integración con componentes existentes:**

| Componente | Rol en la colaboración |
|-----------|----------------------|
| Orchestrator | Punto de entrada para rutar peticiones de cada agente participante |
| AgentExecutionAdapter | Info de estado, transferibilidad y sesión de cada agente |
| TaskContinuityManager | Checkpoints de la sesión colaborativa y de cada tarea delegada |
| SmartRouter | Selección de modelo/proveedor para cada agente según su tarea |
| PermissionBridge | Verificar que cada agente opera dentro de sus permisos de Fase 4 |
| CostGuard | Protección económica de cada operación, con atribución por agente |
| QuotaManager | Seguimiento de cuotas por proveedor (cada agente puede usar proveedores distintos) |
| NotificationManager | Eventos de colaboración: delegación, traspaso, conflicto, revisión |
| UsageAnalytics | Atribución de consumo desglosada por agente, modelo, proveedor y tarea |
| ResourceRegistry | Inventario de recursos disponibles para cada agente |

#### 2.20.1 CollaborationSession

```typescript
type CollaborationState =
  | 'planning'
  | 'active'
  | 'waiting_review'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

interface CollaborationSession {
  sessionId: string;
  /** Conversación de Chat o Taller a la que está vinculada. */
  conversationId: string;
  projectPath: string;
  objective: string;
  state: CollaborationState;
  /** Agentes participantes con sus roles. */
  participants: AgentRoleAssignment[];
  /** Cola de tareas con dependencias y prioridades. */
  tasks: CollaborationTask[];
  /** Dependencias entre tareas (taskId → taskIds que debe esperar). */
  dependencies: Record<string, string[]>;
  /** Estado compartido entre agentes (ver SharedTaskContext). */
  sharedContext: SharedTaskContext;
  /** Resultados entregados por cada tarea completada. */
  deliveredResults: { taskId: string; agentKind: EngineKind; result: string; files: string[] }[];
  /** Revisiones pendientes (tareas que esperan aprobación del supervisor). */
  pendingReviews: { taskId: string; reviewerAgent: EngineKind }[];
  /** Historial de delegaciones y traspasos. */
  handoffHistory: AgentHandoff[];
  /** Último punto seguro para recuperación. */
  lastSafePoint: number;
  createdAt: number;
  updatedAt: number;
}
```

#### 2.20.2 AgentRoleAssignment

```typescript
type AgentRole =
  | 'supervisor'   // Dirige, revisa y aprueba resultados
  | 'planner'      // Analiza requisitos y prepara el plan
  | 'implementer'  // Modifica archivos y ejecuta tareas autorizadas
  | 'reviewer'     // Revisa cambios y detecta errores
  | 'researcher'   // Investiga documentación y alternativas
  | 'tester';      // Prepara o ejecuta pruebas (cuando la fase lo permita)

interface AgentRoleAssignment {
  agentKind: EngineKind;
  /** Proveedor e ID de modelo que usa este agente en la sesión. */
  providerId: string;
  modelId: string;
  /** Roles asignados (un agente puede tener más de uno). */
  roles: AgentRole[];
  /** Permisos efectivos: nunca exceden los de Fase 4. Los roles son
   *  responsabilidades de coordinación, NO permisos automáticos.
   *  Un supervisor no adquiere permisos de escritura por supervisar. */
  effectiveAccess: Access;
  /** true si el agente está activo en la sesión. */
  active: boolean;
}
```

#### 2.20.3 CollaborationTask

```typescript
type CollaborationTaskState =
  | 'queued'
  | 'assigned'
  | 'in_progress'
  | 'waiting_review'
  | 'revision_requested'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'blocked';

interface CollaborationTask {
  taskId: string;
  objective: string;
  instructions: string;
  assignedAgent: EngineKind;
  role: AgentRole;
  state: CollaborationTaskState;
  /** Tareas que deben completarse antes de esta. */
  dependsOn: string[];
  /** Archivos relevantes para la tarea. */
  files: string[];
  /** Resultado esperado (descripción). */
  expectedResult: string;
  /** Resultado entregado. */
  deliveredResult: string | null;
  /** Errores encontrados. */
  errors: string[];
  /** Decisiones tomadas durante la ejecución. */
  decisions: string[];
  /** Punto de revisión: quién debe revisar y cuándo. */
  reviewCheckpoint: { reviewerAgent: EngineKind; criteria: string } | null;
  /** Autorizaciones económicas requeridas. */
  requiredAuthorizations: string[];
  /** Proveedor y modelo utilizados en la ejecución. */
  executionProvider: string | null;
  executionModel: string | null;
  /** Prioridad relativa dentro de la cola. */
  priority: number;
  createdAt: number;
  updatedAt: number;
}
```

#### 2.20.4 SharedTaskContext

```typescript
interface SharedTaskContext {
  /** Objetivo original del usuario. */
  userObjective: string;
  /** Requisitos identificados. */
  requirements: string[];
  /** Plan vigente (texto o referencia). */
  currentPlan: string | null;
  /** Instrucciones generales para todos los agentes. */
  generalInstructions: string[];
  /** Estado resumido de cada tarea. */
  taskSummaries: Record<string, { state: CollaborationTaskState; summary: string }>;
  /** Decisiones aprobadas por el usuario o el supervisor. */
  approvedDecisions: string[];
  /** Archivos relevantes del proyecto. */
  relevantFiles: string[];
  /** Rama y repositorio. */
  branch: string | null;
  repoPath: string;
  /** Cambios efectuados (registro de archivos modificados, por quién). */
  changes: { file: string; agentKind: EngineKind; taskId: string; timestamp: number }[];
  /** Resultados y errores acumulados. */
  results: string[];
  errors: string[];
  /** Operaciones realizadas (registro para evitar duplicación). */
  operationsPerformed: { id: string; type: string; agentKind: EngineKind; status: OperationStatus }[];
  /** Pendientes. */
  pendingItems: string[];
  /** Restricciones vigentes. */
  constraints: string[];
  /** Último punto seguro. */
  lastSafePoint: number;
}
```

**Regla de aislamiento:** cada agente recibe una **instantánea de contexto** adaptada a su tarea y rol, no el historial completo privado de otros agentes. No se comparten conversaciones internas, razonamiento privado ni historial completo del proveedor entre agentes.

#### 2.20.5 AgentHandoff

```typescript
interface AgentHandoff {
  id: string;
  fromAgent: EngineKind;
  toAgent: EngineKind;
  reason: string;
  /** Objetivo de la tarea traspasada. */
  objective: string;
  /** Estado actual al momento del traspaso. */
  currentState: string;
  /** Instrucciones para el agente receptor. */
  instructionsForReceiver: string;
  /** Archivos y resultados relevantes. */
  relevantFiles: string[];
  deliveredResults: string[];
  /** Operaciones completadas y pendientes. */
  completedOperations: string[];
  pendingOperations: string[];
  /** Restricciones y permisos del receptor. */
  receiverConstraints: string[];
  receiverAccess: Access;
  /** Autorizaciones económicas transferidas (referencia, no ampliación). */
  authorizationId: string | null;
  /** Errores conocidos. */
  knownErrors: string[];
  /** true cuando el receptor ha confirmado la recepción. */
  acknowledged: boolean;
  timestamp: number;
}
```

**Regla de seguridad en traspasos:** el agente receptor no comienza a ejecutar hasta recibir un estado suficientemente claro y comprobar que no existe una operación anterior en curso. No se traspasan autorizaciones ampliadas: el receptor opera dentro de sus propios permisos y autorizaciones.

#### 2.20.6 ArtifactOwnership y ConflictManager

```typescript
interface ArtifactLock {
  /** Archivo o recurso protegido. */
  path: string;
  /** Agente que tiene la propiedad temporal. */
  owner: EngineKind;
  /** Tarea asociada. */
  taskId: string;
  /** Tipo de bloqueo. */
  lockType: 'exclusive_write' | 'shared_read';
  acquiredAt: number;
  /** null = hasta liberación explícita. */
  expiresAt: number | null;
}

interface ConflictEvent {
  path: string;
  requestingAgent: EngineKind;
  holdingAgent: EngineKind;
  requestedOperation: 'read' | 'write';
  resolution: 'queued' | 'denied' | 'escalated_to_supervisor';
  timestamp: number;
}

interface ArtifactOwnershipManager {
  /** Solicita propiedad temporal de un archivo. */
  acquire(path: string, agent: EngineKind, taskId: string, lockType: ArtifactLock['lockType']): ArtifactLock | { conflict: ConflictEvent };
  /** Libera la propiedad. */
  release(path: string, agent: EngineKind): void;
  /** Libera todos los bloqueos de un agente (al terminar o fallar). */
  releaseAll(agent: EngineKind): void;
  /** Consulta quién tiene un archivo. */
  owner(path: string): ArtifactLock | null;
  /** Detecta cambios externos (git, otro proceso). */
  detectExternalChanges(paths: string[]): string[];
  /** Bloqueos activos. */
  activeLocks(): ArtifactLock[];
  /** Historial de conflictos. */
  conflictHistory(): ConflictEvent[];
}
```

**Regla principal:** dos agentes no pueden modificar simultáneamente el mismo archivo sin un mecanismo explícito de coordinación. Se permite trabajo paralelo cuando las tareas son independientes y sus archivos no se superponen. Si dos tareas necesitan modificar el mismo archivo, se ejecutan de forma coordinada o secuencial. El supervisor puede revisar archivos mientras otro agente implementa, pero la revisión no produce modificaciones concurrentes.

#### 2.20.7 MultiAgentCollaborationManager — Interfaz principal

```typescript
interface MultiAgentCollaborationManager {
  /** Crea una sesión colaborativa. */
  createSession(conversationId: string, projectPath: string, objective: string): CollaborationSession;
  /** Obtiene una sesión existente. */
  getSession(sessionId: string): CollaborationSession | null;
  /** Añade un agente participante. */
  addParticipant(sessionId: string, assignment: AgentRoleAssignment): void;
  /** Retira un agente (libera sus bloqueos y reasigna tareas). */
  removeParticipant(sessionId: string, agentKind: EngineKind): void;
  /** Crea una tarea y la añade a la cola. */
  createTask(sessionId: string, task: Omit<CollaborationTask, 'taskId' | 'state' | 'createdAt' | 'updatedAt'>): CollaborationTask;
  /** Asigna la siguiente tarea disponible a un agente. */
  assignNext(sessionId: string, agentKind: EngineKind): CollaborationTask | null;
  /** Registra la entrega de un resultado. */
  deliverResult(sessionId: string, taskId: string, result: string, files: string[]): void;
  /** Solicita revisión al supervisor. */
  requestReview(sessionId: string, taskId: string): void;
  /** Aprueba o solicita corrección tras revisión. */
  reviewResult(sessionId: string, taskId: string, approved: boolean, feedback?: string): void;
  /** Ejecuta un traspaso entre agentes. */
  handoff(sessionId: string, handoff: Omit<AgentHandoff, 'id' | 'timestamp' | 'acknowledged'>): AgentHandoff;
  /** Confirma recepción de un traspaso. */
  acknowledgeHandoff(handoffId: string): void;
  /** Prepara el contexto compartido para un agente y tarea específicos. */
  contextForAgent(sessionId: string, agentKind: EngineKind, taskId: string): SharedTaskContext;
  /** Gestión de propiedad de archivos. */
  artifacts: ArtifactOwnershipManager;
  /** Finaliza la sesión. */
  complete(sessionId: string): void;
  /** Cancela la sesión (detiene nuevas delegaciones, gestiona operaciones en curso). */
  cancel(sessionId: string): void;
  /** Pausa la sesión (punto seguro). */
  pause(sessionId: string): void;
  /** Reanuda una sesión pausada o interrumpida. */
  resume(sessionId: string): Promise<CollaborationSession>;
}
```

**Estado:** Propuesto. Implementación en SMO-8.

#### 2.20.8 Modalidades de colaboración

**1. Supervisor e implementador** (modo predeterminado):
- Un agente (ej. ChatGPT vía API) planifica, supervisa y revisa.
- Otro (ej. Claude Code) implementa las tareas delegadas.
- El supervisor revisa cada resultado y solicita correcciones cuando corresponde.
- PyroHorns coordina: crea la sesión, gestiona la cola de tareas, registra cambios.

**2. Colaboración paralela:**
- Varios agentes reciben subtareas independientes con archivos disjuntos.
- PyroHorns controla dependencias, prioridades y conflictos de archivos.
- Los resultados se integran de forma coordinada al completarse.
- El supervisor valida la integración final.

**3. Revisión cruzada:**
- Un agente implementa.
- Otro revisa de forma independiente (sin modificar).
- El implementador corrige los defectos identificados.
- El supervisor decide cuándo la tarea está terminada.

La selección de modalidad es explícita. No se activa colaboración multiagente automáticamente.

#### 2.20.9 Flujo operativo de referencia

```
1. El usuario plantea una tarea en Chat o Taller
2. PyroHorns crea una CollaborationSession con el objetivo
3. El supervisor (agente designado) analiza requisitos y prepara un plan
4. El plan se divide en CollaborationTask con dependencias
5. PyroHorns asigna la siguiente tarea al agente implementador
6. El agente recibe SharedTaskContext adaptado a su tarea y rol
7. El agente solicita propiedad de los archivos necesarios (ArtifactOwnership)
8. El agente implementa dentro de sus permisos efectivos (Fase 4)
9. PyroHorns registra archivos modificados, cambios y resultado
10. El supervisor recibe la tarea para revisión
11. Si encuentra defectos → genera CollaborationTask de corrección
12. El implementador recibe la corrección con contexto actualizado
13. El supervisor revisa nuevamente
14. PyroHorns actualiza SharedTaskContext y libera bloqueos de archivos
15. La colaboración finaliza cuando se cumplen los criterios de aceptación
```

**Registro visible para el usuario:** en todo momento se muestra qué agente realizó cada trabajo, qué recibió como contexto, qué entregó, qué queda pendiente y cuánto consumió (UsageAnalytics).

#### 2.20.10 Integración con ChatGPT y otros agentes externos

**Diferencias fundamentales que el sistema debe distinguir:**

| Concepto | Qué es | Qué NO es |
|----------|--------|-----------|
| Modelo de OpenAI vía API | Un PI accesible con API key | Una sesión de ChatGPT |
| Sesión de ChatGPT | Aplicación web/móvil de OpenAI | Una API programática |
| Agente CLI (Claude Code, Codex…) | Proceso local con su propia CLI | Un proveedor de inferencia estándar |
| Agente HTTP (cloud, local) | Peticiones HTTP controladas por PyroHorns | Un CLI externo |

**Reglas:**
- Una suscripción de ChatGPT **no** habilita automáticamente el uso de modelos de OpenAI desde PyroHorns. Se necesita una API key de OpenAI independiente.
- La suscripción de ChatGPT **no** es una credencial API y no debe presentarse como tal.
- Para que un agente externo (ChatGPT, Gemini) actúe como supervisor, debe existir una integración técnicamente disponible y autorizada: API de OpenAI con clave, adaptador compatible, o mecanismo equivalente.
- No todos los modelos admiten herramientas, streaming, contexto largo, delegación o control externo. El CapabilityResolver y el AgentExecutionAdapter determinan qué combinaciones son compatibles.
- Si un modelo no soporta herramientas, puede participar como supervisor/planner/reviewer pero no como implementer.

**Estado:** Propuesto.

---

## 3. Autorización económica flexible

### 3.1 Principio fundamental

**Tener una API Key no significa tener autorización para consumir servicios pagados.** Registrar un proveedor no significa autorizar su consumo. Disponer de presupuesto no significa autorizar automáticamente el gasto.

La autorización económica es independiente de:
- Los permisos de ejecución de herramientas (Fase 4).
- La existencia de credenciales.
- La disponibilidad del proveedor.

### 3.2 Tres modalidades

#### A. Autorización por operación

```typescript
interface OperationApproval {
  /** Identificador único de la aprobación. */
  approvalId: string;
  /** Tarea a la que pertenece la operación. */
  taskId: string;
  /** Operación concreta que consume esta aprobación (turno, paso o acción). */
  operationId: string;
  /** Proveedor aprobado. */
  providerId: string;
  /** Modelo aprobado. */
  modelId: string;
  /** Costo estimado que el usuario vio al aprobar. */
  estimatedCost: number;
  /** Confianza de la estimación presentada al usuario. */
  estimatedConfidence: CostEstimate['confidence'];
  /** Límite máximo autorizado por el usuario (USD).
   *  Si confidence !== 'unknown': igual a estimatedCost.
   *  Si confidence === 'unknown': límite explícito que el usuario aprobó en el Alert. */
  approvedLimit: number;
  /** Momento de la aprobación. */
  approvedAt: number;
  /** true una vez consumida; no puede reutilizarse. */
  consumed: boolean;
  /** Momento en que se consumió (si aplica). */
  consumedAt?: number;
}

interface OperationAuth {
  mode: 'per_operation';
  /** Aprobación vigente (una sola, de uso único). null si no hay. */
  currentApproval: OperationApproval | null;
}
```

- El SMO **no** puede realizar una operación de pago antes de recibir aprobación explícita.
- Se muestra un `Alert` con: proveedor, modelo, costo estimado, proyecto.
- Es la modalidad de máximo control.
- **No es la modalidad obligatoria para todos los escenarios.**

**Consumo atómico de la aprobación:**
- Al crear una `OperationApproval`, se genera un `approvalId` único, se asignan `taskId` y `operationId`, y se establece `consumed: false`.
- La aprobación autoriza exactamente la tupla (`taskId`, `operationId`, `providerId`, `modelId`, `approvedLimit`). Cualquier cambio en estos cinco campos invalida la aprobación y exige una nueva.
- Al iniciar la operación, se verifican los seis campos: `approvalId`, `taskId`, `operationId`, `providerId`, `modelId` y que el costo estimado actual no supere `approvedLimit`. Si todo coincide, se marca `consumed: true` y `consumedAt` atómicamente.
- La reserva presupuestaria se crea por el importe de `approvedLimit` (no por una estimación diferente).
- Una aprobación con `consumed: true` **no** puede reutilizarse por ningún turno, tarea, operación, modelo, proveedor ni reintento.
- Si cambian el proveedor, modelo, `operationId` o si el costo estimado supera `approvedLimit` → se requiere una nueva aprobación.
- Dos operaciones concurrentes no pueden consumir la misma aprobación: la segunda ve `consumed: true` y solicita aprobación nueva.
- La aprobación está vinculada a un `taskId` y `operationId` específicos; no es transferible a otra tarea ni a otra operación de la misma tarea.
- Si la estimación presentada al usuario tenía `confidence: 'unknown'`, el Alert debe indicarlo claramente y el usuario debe aprobar un límite máximo explícito (ver §7.4).

#### B. Autorización por proyecto (recomendada para Taller)

```typescript
interface ProjectEconomicAuth {
  mode: 'per_project';
  projectPath: string;
  /** Proveedores permitidos. Vacío = ninguno (solo gratuitos). */
  allowedProviders: string[];
  /** Modelos permitidos. Vacío = todos los de los proveedores permitidos. */
  allowedModels: string[];
  /** Agentes autorizados. Vacío = ninguno. */
  allowedAgents: EngineKind[];
  /** Presupuesto máximo en USD. */
  budget: number;
  /** Consumido hasta ahora. */
  spent: number;
  /** Inicio y fin de vigencia (epoch ms). null = sin límite temporal. */
  validFrom: number;
  validUntil: number | null;
  /** Comportamiento al alcanzar el presupuesto. */
  onBudgetExceeded: 'stop' | 'ask_extend' | 'warn_and_stop';
  /** Umbral de aviso (0–1): al alcanzar este % del presupuesto se notifica. */
  warningThreshold: number;
  /** true si ha sido revocada. */
  revoked: boolean;
  /** Fecha de creación y última modificación. */
  createdAt: number;
  modifiedAt: number;
}
```

**Semántica de listas vacías y presupuesto cero:**
- `allowedProviders: []` → ningún proveedor de pago autorizado (solo gratuitos).
- `allowedModels: []` → todos los modelos de los proveedores permitidos.
- `allowedAgents: []` → ningún agente autorizado (la autorización está configurada pero inactiva).
- `budget: 0` → no se autoriza ningún gasto; equivale a `stop` inmediato. No confundir con «sin límite».

**`onBudgetExceeded` — eliminación de `notify_only`:**
Se elimina `notify_only` porque permitir silenciosamente exceder un presupuesto máximo contradice la finalidad de protección. Las opciones son:
- `stop`: detener inmediatamente toda operación de pago.
- `ask_extend`: detener y preguntar al usuario si desea ampliar el presupuesto.
- `warn_and_stop`: emitir una alerta al alcanzar `warningThreshold` y detener al alcanzar `budget`.

- Los agentes pueden usar automáticamente los proveedores y modelos autorizados **dentro** de las condiciones.
- No se solicita aprobación en cada llamada mientras la operación esté dentro de los límites.
- El usuario puede modificar o revocar en cualquier momento.
- La revocación impide nuevas operaciones pagadas inmediatamente.

#### C. Autorización global configurable

```typescript
interface GlobalEconomicAuth {
  mode: 'global';
  /** Proveedores permitidos globalmente. */
  allowedProviders: string[];
  allowedModels: string[];
  allowedAgents: EngineKind[];
  /** Presupuesto diario máximo en USD.
   *  0 = sin límite diario global (las autorizaciones por proyecto aplican sus propios límites).
   *  >0 = límite diario; se respeta el más restrictivo entre global y proyecto. */
  dailyBudget: number;
  dailySpent: number;
  dailyDate: string;
  onBudgetExceeded: 'stop' | 'ask_extend' | 'warn_and_stop';
  warningThreshold: number;
  revoked: boolean;
  createdAt: number;
  modifiedAt: number;
}
```

- Opcional, deshabilitada por defecto.
- Se aplica como complemento de las autorizaciones por proyecto, no como sustituto.
- No se convierte en autorización ilimitada o permanente.

#### Tipo unificado y evaluación

```typescript
type EconomicAuthorization = OperationAuth | ProjectEconomicAuth | GlobalEconomicAuth;

interface AuthorizationEvaluation {
  /** Permiso efectivo: intersección de todas las autorizaciones aplicables. */
  allowed: boolean;
  /** Presupuesto efectivo: el menor entre proyecto y global (si ambos aplican).
   *  null = sin límite numérico (ej. globalAuth con dailyBudget: 0).
   *  0 = gasto bloqueado (ej. projectAuth con budget: 0). */
  effectiveBudget: number | null;
  /** Presupuesto restante efectivo. null si effectiveBudget es null. */
  effectiveRemaining: number | null;
  /** Autorizaciones que se aplicaron (puede haber más de una). */
  applied: EconomicAuthorization[];
  /** Motivo de denegación (si allowed === false). */
  reason?: 'no_authorization' | 'revoked' | 'budget_exceeded' | 'provider_not_allowed' | 'agent_not_allowed' | 'model_not_allowed';
}

/** Evalúa todas las autorizaciones aplicables a un contexto.
 *  No devuelve una sola autorización: evalúa la intersección de todas las vigentes.
 *  El gasto se descuenta de TODOS los presupuestos aplicables (proyecto Y global).
 *  El límite efectivo es el más restrictivo (el menor presupuesto restante). */
function evaluateAuthorization(
  projectPath: string,
  providerId: string,
  modelId: string,
  agentKind: EngineKind,
  config: SmoConfig,
): AuthorizationEvaluation;
// Si no hay ninguna autorización configurada → mode per_operation (pedir al usuario).
//
// Cálculo de effectiveBudget:
//   - Si solo aplica proyecto: effectiveBudget = project.budget (0 → bloqueado).
//   - Si solo aplica global: effectiveBudget = global.dailyBudget (0 → null, sin límite diario).
//   - Si aplican ambos: effectiveBudget = min(project.budget, global.dailyBudget ó null).
//     Si global.dailyBudget === 0 (sin límite): effectiveBudget = project.budget.
//     Si project.budget === 0 (bloqueado): effectiveBudget = 0, allowed = false.
```

**Interpretación de `dailyBudget: 0` vs `budget: 0`:**

| Campo | Valor 0 | Significado | Efecto |
|-------|---------|-------------|--------|
| `GlobalEconomicAuth.dailyBudget` | 0 | Sin límite diario global | No bloquea por sí mismo; las autorizaciones por proyecto aplican sus propios límites |
| `ProjectEconomicAuth.budget` | 0 | Gasto prohibido para este proyecto | Bloquea cualquier operación pagada en el proyecto |

Estas dos reglas **no son intercambiables**. Un `dailyBudget: 0` global no debe interpretarse como presupuesto cero ni bloquear operaciones. Un `budget: 0` de proyecto siempre bloquea, independientemente del estado del presupuesto global.

### 3.3 Proporcionalidad de los controles económicos

Las tres modalidades operan de forma diferenciada para evitar fricciones innecesarias:

- **`per_operation`:** cada operación pagada requiere aprobación individual. Es el máximo control, pero no es obligatoria en todos los escenarios.
- **`per_project`:** mientras la operación esté dentro de los límites (proveedor, modelo, agente, presupuesto), no se solicita confirmación adicional. El usuario ya autorizó el alcance.
- **`global`:** complementa las autorizaciones por proyecto con un tope diario global. No reemplaza ni anula las autorizaciones de proyecto.

**Lo que NO requiere autorización económica:**
- Cambios entre proveedores/modelos **gratuitos** (`free_confirmed`, `free_limited`): automáticos con notificación.
- Uso de modelos locales: siempre libre.
- Retorno a un proveedor gratuito desde uno de pago (Free Tier Recovery): automático en punto seguro.

**Lo que SÍ requiere autorización económica:**
- Uso de un proveedor/modelo de pago (primera vez o sin autorización vigente).
- Failover a un proveedor de pago.
- Cambio a un modelo de pago diferente no incluido en la autorización vigente.

No se debe solicitar confirmación repetitiva cuando la operación ya está cubierta por la autorización vigente. Tampoco se debe interpretar una autorización general como permiso ilimitado fuera de su alcance (proveedores, modelos, agentes, presupuesto, vigencia).

### 3.4 Reglas de seguridad económica (obligatorias)

Son reglas **obligatorias** que deben cumplirse en todos los flujos:

1. Tener una API Key ≠ autorización para consumir servicios pagados.
2. Registrar un proveedor ≠ autorizar su consumo.
3. Disponer de presupuesto ≠ autorizar automáticamente el gasto.
4. La autorización por proyecto permite autonomía **únicamente dentro de los límites** expresamente establecidos.
5. El cambio automático entre modelos pagados solo puede ocurrir si **ambos** están incluidos en la autorización vigente.
6. El cambio hacia un proveedor más costoso debe respetar el presupuesto y las condiciones autorizadas.
7. Si no existe autorización suficiente → detener el consumo pagado y solicitar intervención del usuario.
8. Si se alcanza el presupuesto → detener el consumo o solicitar ampliación según `onBudgetExceeded`.
9. La revocación impide nuevas operaciones pagadas inmediatamente.
10. Debe mantenerse un registro verificable de autorizaciones, modificaciones, revocaciones y consumos.

### 3.5 Autorización y failover

Cuando se produce un failover:
1. Comprobar la autorización económica vigente.
2. Verificar que el proveedor y modelo de destino estén permitidos en la autorización.
3. Comprobar el presupuesto restante.
4. Si el destino no está autorizado → buscar alternativa gratuita compatible o detenerse.
5. No interpretar una autorización anterior como permiso para exceder sus límites.

### 3.6 Autorización y continuidad

La autorización económica forma parte del estado persistente de la tarea (`TaskCheckpoint.authorizationId`). Al reanudar una tarea:
- Se verifica que la autorización referenciada siga vigente y no esté revocada.
- Se verifica que el presupuesto restante sea suficiente.
- Si la autorización expiró o se revocó → no reanudar con proveedor de pago.

### 3.7 Registro de autorizaciones

Toda operación económica se registra en `UsageAnalytics` con:
- Autorización utilizada (id).
- Proveedor y modelo.
- Proyecto y agente.
- Costo (real si se conoce, estimado si no).
- Timestamp.

---

## 4. Estrategia de selección y enrutamiento

### 4.1 Algoritmo `local_first` (por defecto)

```
1. ¿El usuario eligió un modelo explícitamente? → Verificar con CostGuard (§2.9). Si es de pago, requiere autorización. → Usarlo.
2. ¿Hay un servidor local corriendo?
   a. ¿El modelo cargado tiene las capacidades requeridas? → Usarlo.
   b. Si no, ¿hay otro modelo local descargado capaz? → Sugerir cargarlo.
3. ¿Hay un proveedor con `cost.tier = 'free_confirmed'` disponible y capaz?
   a. Consultar AvailabilityMonitor → Usar el de menor latencia.
4. ¿Hay un proveedor `free_limited` disponible y capaz?
   a. Verificar que las limitaciones permitan la tarea → Usarlo con aviso.
5. ¿Hay un proveedor de pago con autorización económica vigente?
   a. Verificar autorización, presupuesto y permisos → Usarlo.
   b. Sin autorización → solicitar al usuario.
6. Nada disponible o suficiente → Modo degradado (§11).
```

**La prioridad de gratuidad nunca compromete calidad, seguridad ni continuidad.** Si un modelo gratuito no tiene la capacidad necesaria (herramientas, razonamiento, contexto), el router lo descarta y pasa al siguiente nivel, incluso si es de pago.

### 4.2 Algoritmo `capability_first` (alternativa configurable)

```
1. ¿El usuario eligió un modelo explícitamente? → Verificar con CostGuard. Si es de pago, requiere autorización. → Usarlo.
2. Clasificar la tarea → TaskRequirements.
3. Filtrar modelos por capacidades necesarias.
4. Ordenar por match de capacidades (mejor primero).
5. Dentro de igual capacidad, preferir: local → gratuito → con autorización.
6. Si el mejor es de pago → verificar autorización.
```

### 4.3 Factores de selección

| Factor | Fuente | Peso |
|--------|--------|------|
| Compatibilidad con la tarea | CapabilityResolver | Alto |
| Razonamiento (`thinking`) | `ModelCapabilities.thinking` | Según tarea |
| Contexto disponible | `ModelCapabilities.maxContext` | Según longitud de historial |
| Herramientas | `ModelCapabilities.tools` | Obligatorio si la tarea lo requiere |
| Streaming | `ModelCapabilities.streaming` | Preferido siempre |
| Visión | `ModelCapabilities.vision` | Obligatorio si hay imágenes |
| Latencia | `AvailabilityMonitor.latency` | Desempate |
| Disponibilidad/cuota | QuotaManager | Eliminatorio |
| Costo | CostEstimator | Según estrategia |
| Privacidad | `ProviderEntry.kind` (local > cloud) | Desempate |
| Compatibilidad con agente | AgentExecutionAdapter | Eliminatorio |

### 4.4 Integración con `claude-router.ts`

**Estado actual:** `classifyClaudeTask()` clasifica por regex (HEAVY→opus, CODE→sonnet, RESEARCH→haiku). Solo Anthropic, solo para `apiModel === 'auto'` (`src/lib/claude-router.ts:30`).

**Propuesta:** se conserva `classifyClaudeTask()` como heurística interna del SmartRouter para Anthropic. Para otros proveedores sin tiers, la clasificación se usa para elegir el modelo más adecuado de su catálogo (si tienen varios).

### 4.5 Diferencia entre selección de modelo y selección de agente

| Decisión | Quién decide | Cuándo |
|----------|-------------|--------|
| Qué agente usar | El usuario (via `WorkshopOptions.agent`) | Antes de enviar el mensaje |
| Qué modelo/proveedor | SmartRouter (o el usuario si es `manual`) | Al enviar el mensaje |

El SmartRouter **no** intercambia agentes. Si el usuario eligió Claude Code, el router solo puede seleccionar modelos compatibles con Claude Code (modelos de Anthropic).

### 4.6 Selección manual y verificación económica

La selección manual (`strategy: 'manual'` o `fixedProvider`/`fixedModel` en `RouteRequest.preferences`) conserva la experiencia existente del usuario. El SmartRouter **no** la evita ni la sustituye silenciosamente.

**Reglas:**
- Toda selección manual pasa por CostGuard antes de ejecutarse.
- Si el modelo es de pago y no hay autorización económica vigente → el SMO bloquea la operación y solicita aprobación según la modalidad configurada (`per_operation` → Alert; `per_project` → verificar presupuesto).
- Elegir manualmente un modelo de pago **no** constituye autorización económica. La selección indica preferencia; la autorización indica permiso para gastar.
- Si CostGuard deniega, **no** se cambia silenciosamente a otro modelo. Se informa al usuario del motivo y se le ofrece: (a) aprobar el gasto, (b) elegir un modelo gratuito, (c) cancelar.
- La verificación de compatibilidad con el agente se sigue aplicando (un modelo incompatible con el CLI se rechaza aunque tenga autorización).

---

## 5. Clasificación de costos y gratuidad

No se clasifica automáticamente como gratuito todo lo que no requiere API Key.

```typescript
type CostTier = 'free_confirmed' | 'free_limited' | 'paid' | 'unknown';
```

| CostTier | Significado | Ejemplo |
|----------|-------------|---------|
| `free_confirmed` | Gratuito sin condiciones conocidas | Modelos GGUF locales |
| `free_limited` | Gratuito con límites o condiciones | Pollinations (1 resp/45s), OpenRouter `:free` (50/día) |
| `paid` | Requiere pago por uso | Anthropic, DeepSeek, OpenAI |
| `unknown` | Costo no verificado | Proveedores nuevos sin información |

**Reglas:**
- `unknown` **nunca** equivale a costo cero.
- `keyless` **no** equivale a gratuito (un proveedor keyless podría cobrar en el futuro).
- Una cuota desconocida **no** significa disponibilidad.
- No inventar precios, cuotas, límites ni condiciones.
- Registrar fuente y fecha de verificación cuando estén disponibles (`ModelCostInfo.verified`).
- Distinguir límites conocidos de estimados (`QuotaKnowledge`).
- Una coincidencia textual en un campo descriptivo (ej. la palabra "free" en `CloudCompany.free`) **no** constituye evidencia verificable para asignar `free_limited`. Sin verificación curada (D-SMO-6), la categoría debe ser `unknown`.

**Categorías separadas:**

| Concepto | Campo | Separado de… |
|----------|-------|-------------|
| Costo por uso | `CostTier` | Disponibilidad |
| Disponibilidad | `ProviderStatus.available` | Costo |
| Cuota restante | `ProviderQuota.windows` | Costo y disponibilidad |
| Autorización | `EconomicAuthorization` | Todo lo anterior |

---

## 6. Continuidad y recuperación de tareas

### 6.1 Tipos de continuidad (no equivalentes)

| Tipo | Agentes | Mecanismo | Transferible |
|------|---------|-----------|-------------|
| **Completa** | Claude Code (`--continue`), DSH (sesiones retomables) | El motor recupera la sesión | No |
| **Asistida** | Agentes HTTP (cloud, local) | Se reconstruyen mensajes y se envían a otro proveedor | Sí, con limitaciones |
| **Ninguna** | Codex, OpenCode, Antigravity | Solo reiniciar | No |

### 6.2 Protección de operaciones

Cada operación tiene un estado:

| Estado | Significado | Acción permitida |
|--------|-------------|-----------------|
| `not_started` | No se ha ejecutado | Puede ejecutarse |
| `running` | En ejecución | Esperar a que termine |
| `completed` | Terminó con éxito | Avanzar |
| `failed` | Terminó con error | Reintentar o abandonar |
| `unknown` | No se sabe si terminó | **No repetir.** Verificar estado real |

**Nunca repetir automáticamente una operación con estado `unknown`.** Esto aplica especialmente a:
- Escritura de archivos, parches.
- `git commit`, `git push`.
- Comandos de shell.
- Instalaciones, migraciones, builds.
- Eliminaciones.
- Operaciones externas (APIs, descargas).

Antes de reanudar: `git status`, verificar existencia de archivos, comprobar resultado de comandos previos.

### 6.3 Recuperación tras cierre inesperado

| Evento | Comportamiento |
|--------|---------------|
| Cierre de la app | Marcar tareas `running` como `unknown`. Al reabrir, listar en `pending()` |
| Reinicio del dispositivo | Igual que cierre |
| Pérdida de conexión | Si el streaming se corta, el adaptador de proveedor ya reintenta (RETRIES=2). Si falla → failover |
| Caída del proveedor | FailoverManager busca alternativa |
| Terminación del proceso CLI | Se detecta por el listener de `agentRunning`. Se marca como `failed` |
| Interrupción del agente | El usuario lo detuvo (`abort`). Se marca como `cancelled_by_user`. **No** se marca como `completed`: la tarea no terminó, fue cancelada intencionalmente |

**Regla:** no reanudar automáticamente tareas con `operationStatus === 'unknown'`. Notificar al usuario con el último estado conocido.

### 6.4 Continuidad en colaboración multiagente

La sesión colaborativa se integra con TaskContinuityManager (D-SMO-1: checkpoints como metadatos de `taller-conversaciones.ts`).

**Estado recuperable tras cierre:**
- Sesión colaborativa (participantes, roles, estado).
- Cola de tareas con dependencias y prioridades.
- Tareas completadas y pendientes.
- Archivos modificados y resultados parciales.
- Traspasos (AgentHandoff) y bloqueos de archivos.
- Autorizaciones económicas vigentes.
- Puntos seguros.

**Tipos de continuidad en contexto multiagente:**

| Tipo | Agentes | Qué se recupera |
|------|---------|----------------|
| **Completa** | CLI con `--continue` (dentro de su propia sesión) | Sesión CLI interna + estado colaborativo |
| **Asistida** | HTTP (reconstrucción de mensajes) | SharedTaskContext + mensajes del historial |
| **Ninguna** | CLI sin reanudación | Solo el estado colaborativo; el contexto interno del CLI se pierde |

**Limitaciones obligatorias:**
- Una sesión CLI no se puede transferir automáticamente a otro agente.
- No se afirma que Claude Code puede continuar una sesión interna de Codex o viceversa.
- Si un agente CLI está ejecutando una operación, se espera a un punto seguro.
- Si el estado de una operación es `unknown`, no se repite automáticamente.
- Si un agente falla, otro solo puede continuar después de verificar el estado real (git status, archivos).
- No se duplican escrituras, comandos, instalaciones, migraciones, commits, push ni operaciones externas.
- La cancelación de la colaboración detiene nuevas delegaciones y permite gestionar de forma segura las operaciones en curso.

### 6.5 Control de deduplicación en streaming y reintentos

Cuando un streaming se corta y se reintenta:
- El adaptador de proveedor conserva el último `messageId` o posición del stream.
- Al reintentar, si el proveedor soporta reanudación (cabecera `Last-Event-ID` en SSE), se envía para evitar duplicados.
- Si no soporta reanudación, se reenvía la petición completa. El `TaskContinuityManager` compara el resultado parcial previo con el nuevo para detectar duplicados (coincidencia de prefijo).
- Operaciones de escritura (file_write, git commit, shell) **nunca** se reintentan automáticamente tras un corte de streaming: se marcan como `unknown` y se pide verificación.

---

## 7. Cuotas, disponibilidad y protección de costos

### 7.1 Cuotas

| Proveedor | Fuente de datos | Conocimiento | Acción al agotar |
|-----------|----------------|-------------|-------------------|
| Anthropic (Claude Code) | `rate_limit_event` (ventanas 5h y semanal) | `known` | `quota-wait.ts` existente |
| Proveedores con `X-RateLimit-*` | Headers HTTP | `estimated` | Esperar `Retry-After` o backoff |
| Proveedores sin headers | Solo código HTTP | `unknown` | Backoff adaptativo |
| Servidores locales | No aplica | `known` (sin cuota) | — |

### 7.2 Circuit breaker

Para evitar bombardear un proveedor que falla:

| Umbral | Acción |
|--------|--------|
| 1 error 429 | Esperar `Retry-After` o 2s |
| 3 errores 429 en 60s | Marcar como `rate_limit`, esperar 30s |
| 5 errores 429 en 5min | Marcar como `quota_exhausted`, esperar 5min |
| Error 401/403 | Marcar clave como inválida, no reintentar |
| Error 402 | Marcar como `insufficient_funds`, no reintentar. Failover autorizado o detención |
| Error 500/503 (3 veces) | Marcar como `server_error`, esperar 60s |
| Timeout (3 veces) | Marcar como `network`, esperar 60s |

**Recuperación progresiva:** tras el cooldown, hacer una sola petición de prueba. Si tiene éxito, restaurar el estado normal. Si falla, duplicar el cooldown.

**Categoría `insufficient_funds`:** el status 402 (Payment Required) se distingue de `quota_exhausted` (429 repetido). Un 402 indica que la cuenta no tiene saldo, no que se alcanzó un rate limit temporal. No se reintenta; se notifica al usuario.

**Reglas por proveedor:** los umbrales anteriores son valores por defecto. `ConfigStore` puede almacenar reglas específicas por proveedor:

```typescript
interface ProviderErrorRules {
  providerId: string;
  /** Umbral personalizado para circuit breaker (errores 429 antes de marcar como exhausto). */
  circuitBreakerThreshold?: number;
  /** Cooldown personalizado en ms. */
  cooldownMs?: number;
  /** Categorías de error que no deben provocar failover (ej. un 503 transitorio conocido). */
  ignoredErrors?: ErrorCategory[];
}
```

### 7.3 Reservas de presupuesto

Cuando hay operaciones concurrentes (varios proyectos activos), el CostGuard debe reservar presupuesto:

```typescript
type ReservationState =
  | 'active'                // Operación en curso, reserva bloqueada
  | 'pending_reconciliation' // Operación terminó pero costo real desconocido
  | 'reconciled'            // Costo real registrado, reserva cerrada
  | 'released';             // Liberada sin consumo (cancelación confirmada)

interface BudgetReservation {
  id: string;
  taskId: string;
  projectPath: string;
  estimatedCost: number;
  reservedAt: number;
  state: ReservationState;
  /** Presupuestos afectados (siempre incluye proyecto; incluye global si aplica). */
  scopes: ('project' | 'global')[];
  /** Costo real una vez reconciliado. */
  actualCost?: number;
  /** Motivo de liberación o conciliación. */
  resolution?: string;
}

interface CostGuardReservations {
  /** Reserva presupuesto antes de iniciar un turno.
   *  La reserva es atómica: se descuenta de TODOS los presupuestos aplicables
   *  (proyecto Y global) o de ninguno. */
  reserve(taskId: string, projectPath: string, estimated: CostEstimate): BudgetReservation | { error: 'insufficient_budget'; scope: 'project' | 'global' };
  /** Reconcilia con el costo real al terminar el turno. Ajusta `spent` en todos los ámbitos. */
  reconcile(reservationId: string, actualCost: number): void;
  /** Libera sin consumir. Solo cuando hay evidencia de que la operación no consumió recursos. */
  release(reservationId: string, reason: string): void;
  /** Mueve a pendiente de conciliación (costo desconocido, operación terminó). */
  markPending(reservationId: string): void;
  /** Reservas activas y pendientes. */
  activeReservations(projectPath?: string): BudgetReservation[];
  /** Presupuesto disponible = budget - spent - Σ(reservas active + pending). */
  availableBudget(projectPath: string): number;
  /** Presupuesto global disponible = dailyBudget - dailySpent - Σ(reservas active + pending de todos los proyectos). */
  availableGlobalBudget(): number;
}
```

**Reglas de reserva:**
- Antes de iniciar un turno, estimar su costo y reservar esa cantidad del presupuesto.
- La reserva se descuenta atómicamente de todos los presupuestos aplicables (proyecto y global). Si cualquiera de ellos no tiene saldo suficiente, no se acepta la reserva.
- Si la reserva excede el presupuesto disponible → no iniciar hasta que un turno anterior termine.
- Al terminar el turno, reconciliar la reserva con el costo real (ajustar `spent` en todos los ámbitos).
- Si el turno se cancela con evidencia de no consumo → liberar la reserva (`release` con motivo).
- Si el costo real es desconocido (CLI sin informe, operación `unknown`) → `markPending()`. La reserva pasa a `pending_reconciliation` y **sigue descontando del presupuesto disponible**. No se libera automáticamente por tiempo.
- Una reserva `active` asociada a una operación todavía en curso **nunca** se libera por transcurso del tiempo.
- Una reserva `pending_reconciliation` permanece hasta que el usuario la resuelve manualmente o se obtiene evidencia del costo real.
- El presupuesto disponible es: `budget - spent - Σ(reservas active + pending_reconciliation)`.

**Protección ante costo desconocido:** no se asume que costo desconocido equivale a cero. Las reservas pendientes mantienen su retención presupuestaria hasta resolución explícita.

**Concurrencia global/proyecto:** ejemplo — si el presupuesto global es 10 USD, el proyecto A reserva 7 USD y el proyecto B intenta reservar 6 USD, la segunda reserva se rechaza porque el global disponible (10 - 7 = 3 USD) es insuficiente, aunque el presupuesto del proyecto B tenga saldo.

### 7.4 Costo estimado desconocido antes de iniciar

Cuando `CostEstimate.confidence === 'unknown'` antes de iniciar una operación, se distinguen tres escenarios distintos con resoluciones diferentes:

| Escenario | Momento | Significado | Resolución |
|-----------|---------|-------------|------------|
| **Costo estimado desconocido** | Antes de iniciar | No se sabe cuánto costará | §7.4 (esta sección) |
| **Costo real desconocido** | Después de ejecutar | Se ejecutó pero no se sabe cuánto costó | §7.3 `pending_reconciliation` |
| **Estado operativo desconocido** | Después de ejecutar | No se sabe si la operación terminó | §6.2 `OperationStatus: 'unknown'` |

**Ámbito de aplicación:** estas reglas aplican exclusivamente a **operaciones pagadas** (`CostTier: 'paid'` o `'unknown'`). Las operaciones locales y gratuitas confirmadas (`free_confirmed`) no requieren reserva ni autorización económica. Las `free_limited` no requieren reserva pero sí respetan los límites del proveedor (rate limit, cuota diaria).

**Reglas para costo estimado desconocido en operaciones pagadas:**

1. Un costo estimado desconocido **nunca** equivale a cero.
2. No se debe inventar una cifra para completar una reserva.
3. **Modalidad `per_operation`:** el Alert indica que el costo es desconocido y solicita un límite máximo explícito (`approvedLimit`). La reserva se crea por ese importe.
4. **Modalidad `per_project`:** si existe autorización vigente con presupuesto restante, la operación procede dentro de los límites del proyecto. Se reserva el mínimo entre el presupuesto restante del proyecto y el global (si aplica). `MIN_UNKNOWN_RESERVE` (D-SMO-10 aprobada: 0.01 USD) es el umbral interno de disponibilidad mínima para aceptar la reserva; por debajo de ese umbral o con presupuesto cero → solicitar decisión del usuario.
5. **Sin autorización:** solicitar al usuario: (a) aprobar un límite máximo, (b) elegir alternativa con costo verificable, (c) cancelar.

`CostDecision` (§2.9) incluye `{ ok: true; unknownCostCapped: number }` para este caso, y `reason: 'unknown_cost_no_limit'` cuando no se puede proceder.

La reserva para costo desconocido se aplica atómicamente a todos los ámbitos de presupuesto, igual que cualquier otra reserva.

**Naturaleza de la reserva interna y niveles de protección:**

La reserva presupuestaria es un mecanismo **interno** del SMO para administrar los presupuestos del usuario y evitar compromisos simultáneos que superen los recursos disponibles. **No es una garantía de que el proveedor externo no cobrará más.**

| Nivel | Qué controla | Quién lo aplica | Naturaleza |
|-------|-------------|-----------------|------------|
| **Reserva interna** | Presupuesto retenido dentro del SMO | `CostGuardReservations.reserve()` | Administrativa (gestión interna de presupuestos) |
| **Autorización del usuario** | Importe máximo aprobado (`approvedLimit` o presupuesto de proyecto) | `OperationApproval` / `ProjectEconomicAuth` | Decisión del usuario |
| **Control técnico** | `max_tokens`, abort progresivo | Adaptador de proveedor | Técnico (mitiga riesgo cuando es aplicable) |
| **Costo real** | Importe cobrado por el proveedor | Proveedor externo | Externo (fuera del control del SMO) |

**Controles técnicos disponibles (cuando el adaptador lo permite):**
- `InferenceRequest.maxTokens`: se ajusta para acotar el costo máximo teórico cuando el precio/token es conocido.
- Abort progresivo: en streaming con información de consumo, el adaptador puede abortar si el costo acumulado se acerca al límite autorizado.
- Para agentes CLI: no es posible imponer límites técnicos durante la ejecución (§1.5).

**Regla práctica proporcional:** cuando el costo es desconocido y existe una autorización vigente con presupuesto, el SMO aprovecha los controles disponibles (`maxTokens`, abort) para mitigar el riesgo. Si estos controles no están disponibles, la operación procede dentro de la autorización del usuario, registrando que la protección es limitada. No se bloquea la operación si el usuario ya autorizó el gasto para ese proyecto, proveedor y modelo — la responsabilidad del SMO es informar, no impedir el uso legítimo de una autorización válida.

---

## 8. Failover y Free Tier Recovery

### 8.1 Cadena de failover

```
Error en proveedor actual
       │
       ▼
  QuotaManager.classifyError() → ErrorCategory
       │
       ▼
  ¿Reintentar en el mismo proveedor? (RETRIES existente)
       │no (agotados)
       ▼
  ¿Operación en curso no segura para transferir?
       │sí → Esperar a punto seguro
       │no
       ▼
  FailoverManager.failover() → RouteDecision | null
       │
       ├── Alternativa gratuita autorizada → Conmutar automáticamente
       ├── Alternativa pagada autorizada → Conmutar (verificar presupuesto)
       ├── Alternativa pagada sin autorización → No conmutar, pedir al usuario
       └── null (sin alternativa) → Modo degradado
```

### 8.2 Estabilidad del failover

- Cooldown tras failover: 30s mínimo antes de intentar volver al proveedor original.
- Estabilidad mínima para retorno: 60s de disponibilidad consecutiva.
- Si un proveedor oscila (>3 cambios en 10min): aumentar cooldown a 5min.

### 8.3 Free Tier Recovery

Cuando un proveedor gratuito se recupera y el usuario está usando uno de pago:
1. `FreeTierRecoveryManager.notifyRecovery()` registra la recuperación.
2. Esperar cooldown de estabilidad (60s).
3. En el siguiente punto seguro (entre turnos), ofrecer retorno.
4. Si `strategy === 'local_first'` → retornar automáticamente con notificación.
5. Si `strategy === 'capability_first'` → retornar solo si el gratuito tiene capacidad suficiente.

**El retorno a gratuito no provoca interrupción de operaciones en curso.**
**El retorno no altera ni amplía la autorización económica existente.**

---

## 9. Permisos y seguridad

### 9.1 Integración con Fase 4

El SMO es **consumidor** del sistema de permisos, no modificador.

```
SmartRouter.route() → RouteDecision
       │
       ▼
store/agent.ts → grant(path, wanted) → accesoEfectivo(agente, permisos, wanted)
       │
       ▼
cloud-agent.ts / local-agent.ts → verificarPermiso(agente, herramienta, permisos)
```

El SMO actúa **antes** de `grant()`: selecciona dónde correr. Los permisos deciden **qué puede hacer**.

### 9.2 Tres ámbitos independientes

| Ámbito | Controla | Mecanismo | No sustituye a… |
|--------|---------|-----------|-----------------|
| Autorización económica (§3) | Si se puede gastar dinero | `EconomicAuthorization` | Permisos de ejecución |
| Permisos de ejecución (Fase 4) | Qué herramientas puede usar cada agente | `verificarPermiso()`, `accesoEfectivo()` | Autorización económica |
| Acceso a recursos | Qué proyectos/repos puede tocar | `Access` level + ruta del proyecto | Los otros dos |

### 9.3 Seguridad de credenciales

- Credenciales nunca en logs, notificaciones, historial ni analítica (S5-B, S9).
- Cada adaptador recibe exclusivamente la clave de su proveedor.
- Al hacer failover, se obtiene la clave del nuevo proveedor con `getCloudKey(nuevoProviderId)`.
- El SMO nunca almacena claves en su propio estado.

### 9.4 Limitaciones de permisos en CLI

**Limitación conocida:** las herramientas internas de los agentes CLI no están interceptadas por `verificarPermiso()`. El control se limita al nivel de acceso global (`plan`/`ask`/`edits`/`full`). El SMO documenta esto sin pretender resolverlo.

### 9.5 Seguridad en colaboración multiagente

La colaboración multiagente no puede convertirse en una vía para eludir los controles existentes. Los tres ámbitos son independientes y se mantienen por separado:

1. **Permisos de ejecución de Fase 4:** cada agente opera dentro de su `effectiveAccess`. Un supervisor no adquiere permisos de escritura por supervisar. Un implementador no puede exceder su acceso efectivo.
2. **Autorización de acceso a recursos:** cada agente accede solo a los proyectos, repositorios y terminales que tiene permitidos.
3. **Autorización económica del SMO:** cada operación pagada pasa por CostGuard. El consumo se atribuye por agente, proveedor, modelo y tarea.

**Reglas obligatorias:**
- Las tareas delegadas heredan las restricciones del agente asignado, no las del supervisor.
- Las herramientas de agentes HTTP siguen sujetas a `verificarPermiso()`.
- Las limitaciones de interceptación de herramientas internas de CLI se mantienen documentadas.
- Todo consumo pagado pasa por CostGuard, independientemente de qué agente lo genere.
- Ninguna delegación amplía una autorización económica.
- La autorización por operación sigue siendo de uso único, vinculada a tarea y operación concreta.
- El cambio automático entre proveedores gratuitos mantiene la política aprobada (D-SMO-4).
- Un cambio hacia un proveedor pagado exige autorización vigente.
- Un supervisor no puede ordenar indirectamente a otro agente realizar acciones que el segundo no tendría permitido ejecutar.

---

## 10. MCP — Estado y limitaciones

**Hecho:** no hay cliente MCP en runtime. `src/lib/mcp-servers.ts` y `src/lib/mcp-config.ts` solo gestionan la configuración de `.mcp.json`. Los agentes CLI (Claude Code, Codex) tienen su propio soporte MCP interno.

**Consecuencias para el SMO:**
- El SMO **no** puede enrutar herramientas MCP entre agentes.
- Si un servidor MCP solo está configurado para Claude Code, otros agentes no lo ven.
- Para que el SMO gestione MCP activamente, se necesitaría un cliente MCP propio (fuera de alcance).

**Lo que el SMO sí puede hacer:**
- Listar servidores configurados (leyendo `.mcp.json` vía `readMcpFile`).
- Informar en `HealthReport` si hay servidores MCP configurados (`mcpConfigured: boolean`).
- Asegurar que `.mcp.json` esté actualizado antes de lanzar un agente CLI.

---

## 11. Modos degradados

### HealthCheck — Contrato

```typescript
interface HealthReport {
  level: 0 | 1 | 2 | 3 | 4;
  providers: { id: string; status: ProviderStatus; quota: ProviderQuota | null }[];
  localServers: { kind: ServerKind; running: boolean }[];
  mcpConfigured: boolean;
  debianAvailable: boolean;
  networkReachable: boolean;
  authorization: AuthorizationEvaluation | null;
  timestamp: number;
}

interface HealthCheck {
  /** Informe completo del estado del sistema. */
  report(): Promise<HealthReport>;
  /** Nivel de degradación actual. */
  currentLevel(): 0 | 1 | 2 | 3 | 4;
  /** Suscripción a cambios de nivel. */
  onLevelChange(cb: (from: number, to: number, reason: string) => void): () => void;
}
```

**Condiciones de transición entre niveles:**
- 0→1: un proveedor que el usuario necesita falla, pero hay alternativas disponibles.
- 1→0: el proveedor original se recupera y pasa el cooldown de estabilidad (§8.2).
- 1→2: todos los proveedores de pago autorizados fallan.
- 2→1: al menos un proveedor de pago autorizado se recupera.
- 2→3: todos los proveedores remotos (pagados y gratuitos) fallan, pero hay capacidad local.
- 3→2: vuelve la conectividad y al menos un proveedor remoto responde.
- 3→4: no hay modelo local ni Debian ni red.
- 4→3: se descarga un modelo, se restaura Debian o vuelve la red.

**Relación con autorización económica:** la recuperación de un nivel degradado a uno superior no reactiva autorizaciones revocadas. Si durante la degradación el usuario revocó una autorización, al recuperar la conectividad ese proveedor sigue sin autorización.

**Conectividad parcial:** si solo algunos proveedores remotos responden, el nivel depende de si los que responden cubren las necesidades. Ej.: si solo responde un proveedor gratuito limitado, es nivel 2 (solo gratuitos), no nivel 1.

### Nivel 0: Normal

| | |
|-|-|
| **Condición** | Todos los proveedores necesarios están disponibles |
| **Componentes afectados** | Ninguno |
| **Capacidades** | Todas |
| **Router** | Selección normal según estrategia |
| **Continuidad** | Normal |
| **Notificaciones** | Ninguna |
| **Recuperación** | N/A |

### Nivel 1: Proveedor caído

| | |
|-|-|
| **Condición** | Un proveedor falla pero hay alternativas |
| **Componentes afectados** | FailoverManager, QuotaManager |
| **Capacidades disponibles** | Todas (vía alternativa) |
| **Capacidades limitadas** | Posible cambio de modelo/calidad |
| **Router** | Excluye proveedor caído, selecciona alternativa |
| **Continuidad** | Failover si es agente HTTP; espera si es CLI |
| **Notificaciones** | `failover` con motivo |
| **Recuperación** | Cuando el proveedor vuelve (FreeTierRecovery si aplica) |

### Nivel 2: Solo gratuitos

| | |
|-|-|
| **Condición** | Todos los proveedores de pago caen (quota/error/blocked) |
| **Componentes afectados** | CostGuard, FailoverManager |
| **Capacidades disponibles** | Todas las que soporten los modelos gratuitos |
| **Capacidades limitadas** | Modelos más pequeños, posible menor calidad, límites de rate |
| **Router** | Solo modelos `free_confirmed` y `free_limited` |
| **Continuidad** | Failover HTTP a gratuito; CLI espera |
| **Notificaciones** | `degraded_mode` nivel 2 |
| **Recuperación** | Cuando un proveedor de pago vuelve y hay autorización |

### Nivel 3: Solo local

| | |
|-|-|
| **Condición** | Sin red (o todos los remotos caen). Hay modelo local cargado o Debian disponible |
| **Componentes afectados** | Todos los que necesitan red |
| **Capacidades disponibles** | Chat con modelo GGUF, agentes CLI si Debian está disponible |
| **Capacidades limitadas** | Sin proveedores cloud, sin búsqueda web |
| **Router** | Solo modelos locales |
| **Continuidad** | Solo continuidad completa (CLI) si ya estaba corriendo |
| **Notificaciones** | `degraded_mode` nivel 3 |
| **Recuperación** | Cuando vuelve la red |

### Nivel 4: Solo lectura

| | |
|-|-|
| **Condición** | Sin modelo local, sin Debian, sin red |
| **Componentes afectados** | Todos |
| **Capacidades disponibles** | Notas, agenda, archivos, explorador |
| **Capacidades limitadas** | Chat desactivado, Taller desactivado |
| **Router** | Desactivado |
| **Continuidad** | Ninguna |
| **Notificaciones** | `degraded_mode` nivel 4 con sugerencias |
| **Recuperación** | Descargar modelo, restaurar red, o iniciar Debian |

---

## 12. Notificaciones y analítica

### 12.1 Qué debe poder ver el usuario

| Dato | Fuente |
|------|--------|
| Proveedor y modelo usados | SmartRouter |
| Agente de ejecución | AgentExecutionAdapter |
| Cambios de proveedor y motivo | FailoverManager |
| Recuperaciones | FreeTierRecoveryManager |
| Cuotas (conocidas) | QuotaManager |
| Costos (reales o estimados) | CostGuard + UsageAnalytics |
| Presupuesto restante | EconomicAuthorization |
| Consumo por proyecto/proveedor/modelo | UsageAnalytics |
| Tareas interrumpidas/recuperadas | TaskContinuityManager |
| Autorizaciones económicas | ConfigStore |
| Alertas y errores | NotificationManager |

### 12.2 Implementación

- Eventos técnicos: `diag('smo', event, data)` (infraestructura existente).
- Notificaciones al usuario: `Alert` (componente propio) para lo urgente; notificación nativa para lo informativo.
- Dashboard: pantalla propia (D-SMO-5, aprobada).

---

## 13. Estado de implementación

### 13.1 SMO-1: Abstracciones base — Implementado (pendiente validación)

**Fecha:** 2026-12-23. Implementado en la rama `reorganizacion-integral`.

| Archivo | Componente | Estado |
|---------|-----------|--------|
| `src/lib/smo/types.ts` | Tipos compartidos (CostTier, ModelCapabilities, CatalogModel, ProviderEntry, ResourceEntry, ErrorCategory) | Creado |
| `src/lib/smo/registry.ts` | ProviderRegistry — inventario unificado de proveedores | Creado |
| `src/lib/smo/catalog.ts` | ModelCatalog — catálogo unificado con capacidades y costo | Creado |
| `src/lib/smo/credentials.ts` | CredentialVault — fachada de solo lectura sobre expo-secure-store | Creado |
| `src/lib/smo/resources.ts` | ResourceRegistry — inventario de MCP y servidores locales | Creado |

**Verificaciones realizadas:**
- Los cinco archivos fueron creados.
- No se modificaron archivos preexistentes.
- No se instalaron dependencias.
- No se ejecutaron pruebas ni verificaciones de TypeScript.
- No se ejecutaron builds ni se generó APK.
- No hubo commit, push ni merge.

**No se declara que los archivos compilen o funcionen correctamente.** La validación técnica integral (tipos, pruebas, bundle) queda reservada para la fase SMO-9.

#### 13.1.1 Reconciliación de diferencias entre diseño e implementación

**A. Cantidad de proveedores.**

El catálogo real (`src/data/cloud-catalog.ts`) contiene **29 proveedores** en `CLOUD_COMPANIES`: 28 con clave API + 1 keyless (pollinations). El documento R7 decía "24 proveedores" — era una referencia desactualizada. Los 29 proveedores son: pollinations, opencode, nvidia, openrouter, google, groq, cerebras, mistral, cohere, huggingface, openai, anthropic, xai, meta, deepseek, perplexity, moonshot, alibaba, zhipu, minimax, stepfun, fireworks, together, deepinfra, novita, siliconflow, nebius, scaleway, ovhcloud. Corregido en esta revisión (R8).

`providerRegistry.all()` devuelve: las 29 entradas de CLOUD_COMPANIES + MY_PC (kind: `my-pc`) + los servidores locales activos en `useModelServers` (kind: `local-server`, dinámicos).

**B. Disponibilidad.**

`providerRegistry.refresh()` solo notifica a los suscriptores. No ejecuta comprobaciones de conectividad, ping ni verificación de claves.

- `unavailable: null` significa **sin información de no disponibilidad**, no disponibilidad comprobada.
- Estar registrado en el inventario no equivale a estar disponible.
- La verificación real de disponibilidad (HEAD a `/v1/models`, comprobación de clave, latencia) corresponde al futuro AvailabilityMonitor (SMO-3).
- SMO-1 no implementa ni simula esta verificación.

**C. Clasificación de costos.**

`catalog.ts` asigna `CostTier` con estas reglas en el código actual:

- Modelos locales (`LOCAL_MODELS`, `AGENT_MODELS`): `free_confirmed` — no hay costo de API.
- Proveedor keyless (pollinations): `free_limited` — gratuito con límites de rate documentados.
- Proveedor cloud cuyo campo `free` contiene "gratis" o "free": `free_limited` — **heurística no verificada** basada en texto descriptivo.
- Todo lo demás: `unknown`.

**Inconsistencia conocida en el código:** la tercera regla asigna `free_limited` basándose exclusivamente en una coincidencia de texto del campo descriptivo `free`. Según la política del documento (§5), un campo descriptivo ambiguo **no constituye evidencia suficiente** de gratuidad. Los proveedores clasificados por esta heurística deberían recibir `unknown` hasta ser verificados por la tabla curada (D-SMO-6). Esta inconsistencia se corregirá en el código cuando se implemente la tabla curada en la fase correspondiente (SMO-2). No se ha modificado `catalog.ts` en esta corrección documental.

**Reglas de clasificación correctas (referencia normativa):**
- `free_confirmed`: requiere evidencia positiva e inequívoca de gratuidad (ej. modelo GGUF local ejecutándose en el dispositivo).
- `free_limited`: requiere condiciones gratuitas documentadas y verificables, sujetas a límites conocidos (ej. pollinations: 1 resp/45s por IP, documentado en el propio servicio).
- `paid`: requiere evidencia de que el proveedor cobra por uso. Se asignará mediante la tabla curada (D-SMO-6).
- `unknown`: categoría por defecto cuando no existe evidencia verificable. **Nunca** equivale a costo cero.
- La ausencia de clave API no implica gratuidad.
- Una coincidencia textual en un campo descriptivo no constituye evidencia verificable.
- Ningún proveedor recibe `paid` automáticamente en SMO-1; esa clasificación vendrá de la tabla curada (D-SMO-6).
- La clasificación definitiva y curada se abordará conforme a D-SMO-6 en SMO-2.

**D. ResourceRegistry.**

El contrato implementado difiere del diseño original en tres puntos documentados:

1. Se construye mediante `createResourceRegistry(hostRoot)` (factory) porque `readMcpFile()` necesita la ruta raíz del proyecto como argumento.
2. `all()` y `byKind()` son **asíncronos** (`Promise<ResourceEntry[]>`) porque `readMcpFile()` es async.
3. `refresh()` no tiene caché interna; re-evalúa en cada llamada a `all()`.

Su función sigue siendo exclusivamente inventariar recursos. No autoriza su utilización, no ejecuta conexiones MCP ni implementa clientes.

**E. CredentialVault.**

Implementado como fachada de solo lectura:

- No almacena claves en su propio estado. Delega en `expo-secure-store` vía `getCloudKey()`.
- `get(providerId)` entrega una credencial únicamente al adaptador que la solicita para su propio proveedor.
- Las claves no aparecen en logs, historial, notificaciones ni analítica.
- Tener una clave almacenada no equivale a autorización económica para consumir servicios pagados.
- En web (`cloudAvailable === false`), todos los métodos devuelven vacío/false.

**F. Catálogo de modelos.**

`catalog.ts` integra tres fuentes reales:

| Fuente | Tipo | Cómo se integra |
|--------|------|-----------------|
| `LOCAL_MODELS` | `LocalModel[]` (estático, se llena al arrancar desde la lista interna) | Mapeados con `localToCatalog()`: capacidades inferidas de `.thinking`, `.tools`, `.kind`; costo `free_confirmed` |
| `AGENT_MODELS` | `LocalModel[]` (dinámico, se llena con `registerAgentModels()`) | Mismo mapeo que LOCAL_MODELS |
| `CLOUD_MODELS` | `LocalModel[]` (derivado de `CLOUD_COMPANIES + MY_PC`) | Mapeados con `cloudToCatalog()`: capacidades por defecto (chat: true, resto false); costo según heurística del campo `free` |

**Nota:** `CLOUD_MODELS` es de tipo `LocalModel[]` (no un tipo propio), derivado por flatMap de las empresas cloud. Cada entrada tiene `cloud: { provider, apiModel }`. El campo `CLAUDE_AUTO` (id: `anthropic:auto`, apiModel: `auto`) se inserta en la posición de Anthropic.

Las capacidades de modelos cloud son **valores por defecto** (`chat: true`, resto `false`). La clasificación real de capacidades cloud vendrá de la tabla curada (D-SMO-6, implementación en SMO-2).

Los modelos del store `useClaude.models` mencionados en §2.2 no están integrados directamente en SMO-1; se integrarán cuando se implemente la tabla curada.

---

## 14. Plan de implementación por fases

**Metodología de avance (corrección R3, actualizada R8):** durante las fases SMO-1 a SMO-8, **no** se ejecutan pruebas, TypeScript, lint, builds ni APK. No se usa `sync-build.sh` para avanzar de fase. Cada fase cierra con un informe de cambios y revisión documental del usuario. La fase **SMO-9** concentra la validación integral única (tipos, pruebas, bundle Android). Solo después de SMO-9 y autorización del usuario se genera el APK.

### Fase SMO-1: Tipos, registro y catálogo — ✓ Implementado (pendiente validación)

**Objetivo:** crear las abstracciones base sin cambiar el comportamiento funcional.
**Estado:** Implementado el 2026-12-23. Detalle en §13.1.

| Componente | Archivo | Estado |
|-----------|---------|--------|
| Tipos compartidos | `src/lib/smo/types.ts` | Creado |
| ProviderRegistry | `src/lib/smo/registry.ts` | Creado |
| ModelCatalog | `src/lib/smo/catalog.ts` | Creado |
| CredentialVault | `src/lib/smo/credentials.ts` | Creado |
| ResourceRegistry | `src/lib/smo/resources.ts` | Creado |

**Archivos existentes modificados:** ninguno.
**Criterios de aceptación (pendientes de validación en SMO-9):**
- Todos los tipos compilan en TypeScript estricto.
- `ProviderRegistry.all()` devuelve los 29 proveedores cloud + servidores locales activos + Mi PC.
- `ModelCatalog.available()` refleja el estado real.
- `CredentialVault.has()` coincide con `getCloudKey()`.
**Condición para avanzar a SMO-2:** revisión documental del usuario (en curso).

### Fase SMO-2: Capacidades, selección y configuración

**Objetivo:** implementar la selección inteligente de modelos.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| CapabilityResolver | `src/lib/smo/resolver.ts` | catalog |
| SmartRouter | `src/lib/smo/router.ts` | resolver, registry, `claude-router.ts` |
| ConfigStore | `src/store/smo-config.ts` | — |

**Archivos existentes que podrían modificarse:**
- `src/store/agent.ts`: `cloudSend` llama a `SmartRouter.route()` antes de elegir proveedor.
- `src/lib/engine.ts`: el chat general usa el router para selección automática.

**Riesgo:** medio. Cambia la ruta de selección de modelo.
**Criterios de aceptación:**
- `local_first` y `capability_first` funcionan según §4.
- La selección manual conserva la experiencia del usuario: elige proveedor/modelo como antes.
- La selección manual pasa por CostGuard: si el modelo es de pago y no hay autorización, se bloquea o se pide aprobación (no se sustituye silenciosamente el modelo elegido).
- Elegir manualmente un modelo de pago no constituye autorización económica.
- `classifyClaudeTask()` se integra sin duplicar.
- Permisos Fase 4 se consultan vía PermissionBridge.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-3: Costos, cuotas, disponibilidad y autorizaciones económicas

**Objetivo:** implementar protección de costos y autorizaciones económicas flexibles.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| CostEstimator | `src/lib/smo/cost.ts` | catalog |
| CostGuard | `src/lib/smo/cost-guard.ts` | cost, config, autorizaciones |
| QuotaManager | `src/lib/smo/quota.ts` | `claude-usage.ts` |
| AvailabilityMonitor | `src/lib/smo/availability.ts` | registry |
| Autorizaciones económicas | (dentro de `smo-config.ts`) | — |

**Archivos existentes que podrían modificarse:**
- `src/store/settings.ts`: enlace a `SmoConfig` para la UI de ajustes.
- `src/providers/cloud.ts`: extraer headers de rate-limit tras cada respuesta.

**Riesgo:** medio. Toca el flujo de tracking de Claude Code (aunque delega en `useClaude`).
**Criterios de aceptación:**
- Las tres modalidades de autorización (operación, proyecto, global) funcionan.
- El presupuesto se respeta y el gasto se detiene al alcanzarlo.
- La revocación impide nuevas operaciones pagadas inmediatamente.
- Claude Code sigue usando `quota-wait`/`quota-resume` sin duplicación.
- Los errores 429 se clasifican correctamente (no todo es cuota agotada).
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-4: Failover y Free Tier Recovery

**Objetivo:** conmutación entre proveedores y retorno a gratuitos.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| FailoverManager | `src/lib/smo/failover.ts` | router, quota, autorizaciones |
| FreeTierRecoveryManager | `src/lib/smo/recovery.ts` | availability, router |

**Archivos existentes que podrían modificarse:**
- `src/providers/cloud.ts`: tras agotar `RETRIES`, consultar FailoverManager.
- `src/lib/cloud-agent.ts`: integrar failover en `runCloudAgent`.

**Riesgo:** alto. Cambia el comportamiento ante fallos.
**Criterios de aceptación:**
- Failover gratuito→gratuito es automático.
- Failover a pagado requiere autorización.
- Cooldown y estabilidad evitan alternancias.
- No se interrumpen operaciones en curso.
- Free Tier Recovery retorna en punto seguro.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-5: Continuidad y recuperación

**Objetivo:** estado estructurado de tareas y recuperación tras fallos.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| TaskContinuityManager | `src/lib/smo/continuity.ts` | failover, autorizaciones |
| PermissionBridge | `src/lib/smo/permissions.ts` | `permisos-agente.ts` |
| AgentExecutionAdapter | `src/lib/smo/agent-adapter.ts` | `store/agent.ts` (interfaz, no reescritura) |

**Archivos existentes que podrían modificarse:**
- `src/store/agent.ts`: registrar `TaskCheckpoint` al iniciar/completar turnos.
- `src/store/taller-conversaciones.ts`: almacenar checkpoints como metadato.

**Riesgo:** alto. Añade estado persistente a las conversaciones.
**Criterios de aceptación:**
- Continuidad completa funciona para Claude Code y DSH.
- Continuidad asistida funciona para agentes HTTP.
- Operaciones `unknown` no se repiten automáticamente.
- Tras cierre inesperado, se notifica al usuario sin reanudar automáticamente.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-6: Notificaciones, analítica y UI

**Objetivo:** informar al usuario y visualizar el consumo.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| NotificationManager | `src/lib/smo/notifications.ts` | `diag-log.ts`, `dialog` |
| UsageAnalytics | `src/lib/smo/analytics.ts` | cost-guard, quota |
| HealthCheck | `src/lib/smo/health.ts` | todos |
| Dashboard | `src/app/smo-dashboard.tsx` | analytics, health |

**Archivos existentes que podrían modificarse:**
- `src/lib/herramientas.ts`: nueva entrada para el dashboard.
- `src/lib/tab-routing.ts`: ruta del dashboard.

**Riesgo:** bajo. Interfaz de lectura.
**Criterios de aceptación:**
- El usuario ve proveedor/modelo/costo en cada turno.
- El dashboard muestra consumo desglosado.
- Las notificaciones de failover/recovery/cuota funcionan.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-7: Orquestador y modo degradado

**Objetivo:** integrar todos los componentes bajo la fachada del Orchestrator.

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| Orchestrator | `src/lib/smo/orchestrator.ts` | todos |
| DegradedMode | `src/lib/smo/degraded.ts` | availability, registry |

**Archivos existentes que podrían modificarse:**
- `src/store/agent.ts`: usar `Orchestrator.route()` como punto de entrada.
- Pantalla de chat: banner de modo degradado.

**Riesgo:** alto. Punto de integración final.
**Criterios de aceptación:**
- Los 4 niveles de degradación funcionan.
- La transición entre niveles es automática y reversible.
- El Orchestrator coordina todos los componentes sin duplicar lógica.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-8: Colaboración multiagente

**Objetivo:** permitir que dos o más agentes distintos colaboren dentro de una misma conversación, compartiendo estado estructurado y desempeñando funciones diferentes. Capacidad optativa; el modo de agente único se mantiene sin cambios.

**Requisitos previos:** SMO-1 a SMO-7 completados. Los siguientes componentes deben estar disponibles:
- Orchestrator, SmartRouter (selección de modelo/proveedor para cada agente).
- AgentExecutionAdapter (información de cada agente: estado, transferibilidad, sesión).
- TaskContinuityManager (checkpoints, recuperación).
- PermissionBridge (consulta de permisos de Fase 4).
- CostGuard + QuotaManager (protección económica por agente).
- NotificationManager (eventos de colaboración).
- UsageAnalytics (atribución de consumo por agente).
- ResourceRegistry (inventario de recursos).

| Componente | Archivo nuevo | Dependencias |
|-----------|--------------|-------------|
| MultiAgentCollaborationManager | `src/lib/smo/collaboration.ts` | orchestrator, agent-adapter, continuity, permissions, cost-guard, notifications, analytics, resources |
| CollaborationSession | (tipos en `src/lib/smo/collaboration-types.ts`) | types |
| ArtifactOwnership / ConflictManager | (dentro de `collaboration.ts`) | — |
| UI de colaboración | `src/app/colaboracion.tsx` (o integrado en Taller) | collaboration |

**Archivos existentes que podrían modificarse:**
- `src/store/agent.ts`: integración para delegar tareas entre agentes.
- `src/store/taller-conversaciones.ts`: estado de sesión colaborativa.
- `src/lib/cloud-agent.ts` / `src/lib/local-agent.ts`: recepción de contexto compartido.

**Riesgo:** alto. Coordina múltiples agentes con permisos, costos y estados independientes.
**Criterios de aceptación:** los 20 criterios de §16.3.
**Condición para avanzar:** informe de cambios + revisión documental del usuario.

### Fase SMO-9: Validación integral

**Objetivo:** verificar que todo funciona integrado sin regresiones. Esta es la **única fase** donde se ejecuta `sync-build.sh`, se escriben pruebas y se valida el bundle de Android.

**Archivos nuevos:** tests en `tests/smo-*.test.ts`.
**Criterios de aceptación:** todos los de §16.
**Validación:** `sh scripts/sync-build.sh` verde (0 errores de tipos, todas las pruebas OK). Bundle Android: `sh scripts/sync-build.sh sh -c 'npx expo export --platform android --no-bytecode --output-dir dist-android'`.
**Condición para publicar:** revisión y autorización expresa del usuario.

### Dependencias entre fases

```
SMO-1 ✓ (tipos, registro, catálogo) — implementado, pendiente validación
  ├── SMO-2 (selección) ← necesita catálogo
  │     └── SMO-4 (failover) ← necesita router
  │           └── SMO-5 (continuidad) ← necesita failover
  ├── SMO-3 (costos, cuotas, autorizaciones) ← necesita catálogo
  │     └── SMO-4 (failover) ← necesita autorizaciones
  ├── SMO-6 (UI) ← necesita 2+3+4+5
  └── SMO-7 (orquestador) ← necesita todo
       └── SMO-8 (colaboración multiagente) ← necesita orquestador + adaptadores + continuidad + permisos + costos
            └── SMO-9 (validación integral)
```

Permisos y seguridad (PermissionBridge) se integran desde SMO-2 en adelante, no como fase separada final.
La colaboración multiagente (SMO-8) requiere que todos los componentes individuales estén funcionales antes de coordinarlos.

---

## 15. Análisis de riesgos

| # | Riesgo | Impacto | Probabilidad | Mitigación |
|---|--------|---------|-------------|------------|
| R1 | Monolito `store/agent.ts` (909 líneas) dificulta la integración | Alto | Media | SMO se integra como capa superior sin refactorizar. Solo se modifica la selección de modelo en `cloudSend` |
| R2 | Interfaz `AgentExecutionAdapter` demasiado genérica para las 7 variantes | Alto | Media | Permitir campos opcionales; no forzar uniformidad |
| R3 | Precios de proveedores desactualizados | Bajo | Alta | CostEstimator marca `confidence: 'estimated'`; no inventar precios |
| R4 | Selector auto elige modelo caro sin que el usuario lo sepa | Alto | Media | Siempre mostrar qué modelo se eligió; autorización económica requerida |
| R5 | Failover entre proveedores con formatos distintos de herramientas | Medio | Media | Failover solo para agentes HTTP; los mensajes se adaptan al formato del destino |
| R6 | `expo-secure-store` no disponible en web | Bajo | Baja | `cloudAvailable` ya lo controla (`src/lib/cloud.ts:13`) |
| R7 | Checkpoint de tarea ocupa demasiado | Medio | Media | Limitar a últimos N mensajes; comprimir herramientas viejas |
| R8 | Autorización por proyecto confusa para el usuario | Medio | Media | UI clara con resumen de condiciones y presupuesto restante |
| R9 | Foreground service se cierra antes de terminar | Alto | Baja | No se toca `background.ts`; misma fiabilidad que ahora |
| R10 | No hay cliente MCP en runtime | Medio | — | Documentado como limitación; fuera de alcance del SMO |
| R11 | Conflictos entre agentes que editan el mismo archivo | Alto | Media | ArtifactOwnershipManager: bloqueos exclusivos de escritura, cola de conflictos, escalado al supervisor |
| R12 | Pérdida de contexto durante un traspaso entre agentes | Alto | Media | AgentHandoff estructurado con estado completo; el receptor verifica antes de ejecutar |
| R13 | Duplicación de operaciones (escritura, commit, push) | Alto | Media | SharedTaskContext.operationsPerformed; verificación de estado real (git status) antes de reanudar |
| R14 | Consumo económico acumulado por múltiples agentes | Alto | Media | CostGuard + UsageAnalytics desglosados por agente; presupuesto compartido entre todos los participantes |
| R15 | Supervisor delega tareas no autorizadas al implementador | Alto | Baja | effectiveAccess nunca excede permisos de Fase 4; PermissionBridge verifica cada operación |
| R16 | Diferencias de capacidades entre modelos de distintos agentes | Medio | Alta | CapabilityResolver valida compatibilidad antes de asignar; roles restringidos según capacidades |
| R17 | CLI sin transferencia de contexto entre agentes | Alto | — | Documentado como limitación; solo continuidad asistida para HTTP; CLI requiere reinicio |
| R18 | Interrupción de un agente durante una escritura de archivo | Alto | Media | ArtifactLock se mantiene hasta punto seguro; releaseAll al detectar fallo; operación marcada como `unknown` |
| R19 | Agentes que entregan resultados incompatibles | Medio | Media | Revisión cruzada obligatoria; supervisor verifica coherencia antes de integrar |
| R20 | Paralelismo que genera cambios contradictorios | Alto | Media | Restricción: archivos disjuntos en paralelo; archivos compartidos → ejecución secuencial |
| R21 | Fallo del coordinador o cierre inesperado de la app | Alto | Baja | CollaborationSession persistida en taller-conversaciones.ts; recuperación por TaskContinuityManager |
| R22 | Reanudación sin conocer el estado real del repositorio | Alto | Media | Verificación obligatoria (git status, archivos) antes de reanudar; operaciones `unknown` no se repiten |

---

## 16. Criterios de aceptación

### Registro y catálogo
1. ProviderRegistry lista los 29 proveedores cloud (28 con clave + 1 keyless) + servidores locales + Mi PC.
2. ModelCatalog unifica LOCAL_MODELS + cloud + servidores con capacidades correctas.
3. CostTier diferencia `free_confirmed`, `free_limited`, `paid`, `unknown`.

### Selección
4. `local_first` prioriza local → gratuito confirmado → gratuito limitado → pagado autorizado.
5. `capability_first` prioriza capacidad → costo.
6. La selección manual conserva la experiencia del usuario y pasa por CostGuard (§4.6).
7. La selección es compatible con cada agente (no ofrece modelos que el agente no puede usar).
8. `classifyClaudeTask()` se integra sin duplicar para Anthropic.

### Cuotas y disponibilidad
9. QuotaManager unifica Claude (existente) con headers HTTP de otros proveedores.
10. Los errores 429 se clasifican correctamente (rate_limit vs quota_exhausted vs otros).
11. AvailabilityMonitor no sondea constantemente; comprobaciones adaptativas.
12. Circuit breaker evita bombardear proveedores caídos.

### Costos y autorizaciones
13. Autorización por operación funciona (confirmación individual).
14. Autorización por proyecto funciona (autonomía dentro de límites).
15. Autorización global configurable funciona.
16. Revocación impide nuevas operaciones pagadas inmediatamente.
17. Presupuesto se respeta; `onBudgetExceeded` se ejecuta correctamente.
18. Cambio entre modelos pagados solo si ambos están autorizados.
19. `unknown` cost ≠ free.

### Failover y recuperación
20. Failover gratuito→gratuito es automático con notificación.
21. Failover a pagado requiere autorización vigente.
22. Cooldown y estabilidad evitan alternancias constantes.
23. Free Tier Recovery retorna a gratuito en punto seguro.
24. No se interrumpen operaciones en curso para failover/recovery.

### Continuidad
25. Continuidad completa funciona para Claude Code y DSH.
26. Continuidad asistida funciona para agentes HTTP (reconstrucción de mensajes).
27. Operaciones con estado `unknown` no se repiten automáticamente.
28. Tras cierre inesperado, el usuario recibe el último estado conocido sin reanudación automática.
29. Protección contra operaciones duplicadas (escritura, commits, push, etc.).

### Permisos y seguridad
30. PermissionBridge consulta `verificarPermiso()` y `accesoEfectivo()` sin modificarlos.
31. Autorización económica no amplía permisos de Fase 4.
32. Credenciales nunca en logs, notificaciones ni analítica (S5-B, S9).
33. Limitaciones de permisos en CLI documentadas honestamente.

### Recursos y MCP
34. ResourceRegistry lista recursos configurados sin implementar clientes.
35. MCP documentado como limitación (no hay cliente runtime).

### Notificaciones y analítica
36. El usuario ve proveedor/modelo/costo en cada turno.
37. Dashboard muestra consumo desglosado por proyecto/proveedor/modelo.
38. Notificaciones de failover, recovery, cuota y presupuesto.
39. Registro verificable de autorizaciones y consumos.

### Modos degradados
40. Los 4 niveles de degradación se activan y desactivan correctamente.
41. Transiciones entre niveles son automáticas y reversibles.
42. PyroHorns sigue funcionando (notas, agenda, archivos) incluso en nivel 4.

### Reservas y aprobaciones
43. Reservas atómicas contra presupuestos de proyecto y global simultáneamente.
44. Reservas `active` no se liberan por tiempo mientras la operación siga en curso.
45. Reservas `pending_reconciliation` mantienen retención hasta resolución explícita.
46. Aprobación por operación es de uso único, vinculada a (`taskId`, `operationId`, `providerId`, `modelId`, `approvedLimit`), no reutilizable.
47. HTTP 402 se clasifica como `insufficient_funds`, sin reintentos automáticos.
48. La selección manual no evita CostGuard ni sustituye silenciosamente el modelo elegido.
49. Costo estimado `unknown` no se trata como cero; requiere límite máximo aprobado o alternativa verificable (§7.4).
50. `dailyBudget: 0` global no bloquea operaciones; `budget: 0` de proyecto sí bloquea.
51. La reserva se crea por `approvedLimit`, no por una estimación diferente.
52. Si el costo estimado actual supera `approvedLimit`, se exige nueva aprobación.
53. `maxTokens` se ajusta al límite autorizado cuando el precio/token es conocido.
54. Operaciones locales y gratuitas confirmadas no requieren reserva ni autorización económica.
55. Los cambios automáticos entre proveedores gratuitos no requieren autorización individual, solo notificación.
56. Las operaciones pagadas dentro de una autorización `per_project` vigente no solicitan confirmación individual.
57. El retorno a un proveedor gratuito se produce automáticamente en un punto seguro.
58. Las reservas internas no se presentan como garantías de facturación del proveedor externo.

### No regresión
59. Validación integral de tipos, pruebas y bundle en la fase SMO-9 (no en fases intermedias).
60. 0 errores de TypeScript estricto.
61. Navegación de 5 pestañas sin cambios.
62. `keepWorking`/`keepWaiting` se llaman, no se reimplementan.
63. `store/agent.ts` mantiene `Running` y `running` sin cambios.
64. Claude Code sigue mostrando gasto en la pantalla del Taller.

### 16.3 Colaboración multiagente (SMO-8)
65. Crear una sesión colaborativa desde Chat.
66. Crear una sesión colaborativa desde Taller.
67. Asignar roles diferentes a dos agentes.
68. Compartir un contexto estructurado (SharedTaskContext) entre agentes.
69. Mantener contextos individuales por agente (no compartir historial privado).
70. Delegar una tarea y recibir el resultado.
71. Supervisar y solicitar correcciones.
72. Ejecutar subtareas independientes en paralelo (archivos disjuntos).
73. Evitar modificaciones concurrentes del mismo archivo (ArtifactOwnership).
74. Registrar propiedad y procedencia de cada cambio (qué agente, qué tarea).
75. Respetar permisos de Fase 4 (effectiveAccess nunca excede lo permitido).
76. Respetar autorización económica (CostGuard por agente y tarea).
77. Atribuir consumo por agente, modelo y proveedor (UsageAnalytics).
78. Recuperar la sesión colaborativa después de un cierre (TaskContinuityManager).
79. Evitar duplicación de operaciones (SharedTaskContext.operationsPerformed).
80. Gestionar fallos y agentes no disponibles (traspaso o pausa).
81. Mantener el modo de agente único sin regresiones.
82. Mostrar al usuario el estado y las actuaciones de cada participante.
83. No declarar completada una tarea hasta que el supervisor verifique los criterios.
84. Mantener las limitaciones de transferencia de sesiones CLI.

---

## 17. Decisiones aprobadas

Todas las decisiones D-SMO-1 a D-SMO-10 fueron aprobadas por el usuario el 2026-12-23. No están pendientes.

| # | Decisión | Resolución aprobada |
|---|----------|---------------------|
| D-SMO-1 | Checkpoints de tareas | **(a)** Metadatos en `taller-conversaciones.ts` |
| D-SMO-2 | Tabla de precios | **(b)** JSON actualizable en assets |
| D-SMO-3 | Estrategia por defecto | **(a)** `local_first` |
| D-SMO-4 | Failover entre gratuitos | **(a)** Siempre automático y notificado |
| D-SMO-5 | Dashboard SMO | **(a)** Pantalla propia |
| D-SMO-6 | Clasificación cloud | **(b)** Tabla curada manualmente |
| D-SMO-7 | Ámbito del SMO | **(b)** Taller + Chat |
| D-SMO-8 | Presupuesto diario por defecto | **(a)** `dailyBudget: 0` = sin límite diario configurado |
| D-SMO-9 | Modalidad económica por defecto | **(a)** `per_operation` |
| D-SMO-10 | Umbral mínimo de reserva | **(a)** `MIN_UNKNOWN_RESERVE = 0.01 USD` |

---

## 18. Lo que NO hace el SMO

- **No reemplaza las CLI externas.** Claude Code, Codex, OpenCode, Antigravity y DeepSeek Harness siguen siendo procesos independientes.
- **No implementa un cliente MCP.** Solo detecta si hay servidores configurados.
- **No descarga modelos.** La pantalla de Modelos existente se encarga.
- **No modifica las credenciales del usuario.** Solo las lee.
- **No reescribe `store/agent.ts`.** Se integra como capa superior.
- **No añade medidas de seguridad nuevas.** Opera dentro de S1–S19.
- **No fuerza a todos los agentes a una interfaz de inferencia común.**
- **No sondea constantemente proveedores.** Comprobaciones adaptativas.
- **No inventa precios ni cuotas.** `unknown` se marca como tal.
- **No repite operaciones de estado desconocido.**

---

## 19. Glosario

| Término | Significado |
|---------|-------------|
| PI | Proveedor de inferencia |
| MEA | Motor de ejecución de agentes |
| RE | Recurso externo |
| CostTier | Clasificación de costo: `free_confirmed`, `free_limited`, `paid`, `unknown` |
| Keyless | Proveedor que no requiere clave de API (no implica gratuito) |
| Failover | Conmutación automática a otro proveedor ante fallo |
| Free Tier Recovery | Retorno automático a un proveedor gratuito cuando se recupera |
| `local_first` | Estrategia que prioriza modelos locales y gratuitos |
| `capability_first` | Estrategia que prioriza capacidad sobre costo |
| Punto seguro | Momento entre turnos en que es seguro cambiar de proveedor |
| Autorización económica | Permiso explícito del usuario para consumir servicios pagados |
| Circuit breaker | Mecanismo que detiene peticiones a un proveedor que falla repetidamente |
| Sesión colaborativa | Instancia de coordinación entre dos o más agentes con estado compartido |
| Traspaso (Handoff) | Transferencia formal de una tarea entre agentes, con estado y contexto |
| Propiedad de artefacto | Bloqueo temporal de un archivo para evitar escrituras concurrentes |
| Supervisor | Rol de coordinación: dirige, revisa y aprueba; no adquiere permisos automáticos |

---

## 20. Referencias a archivos del proyecto

| Archivo | Rol en el SMO | Estado |
|---------|---------------|--------|
| `src/data/cloud-catalog.ts` | Fuente de `CLOUD_COMPANIES` (29 proveedores: 28 con clave + 1 keyless, 326+ modelos) | Existente |
| `src/data/models.ts` | `LOCAL_MODELS`, `LocalModel`, `CloudProviderId`, `modelById()` | Existente |
| `src/data/my-pc.ts` | Motor en el PC del usuario | Existente |
| `src/providers/types.ts` | `ChatProvider`, `ProviderMessage`, `StreamEvent`, `StreamOptions` | Existente |
| `src/providers/cloud.ts` | `createCloudProvider()`, `CLOUD_PROVIDERS`, `RETRIES=2`, streaming SSE | Existente |
| `src/lib/cloud.ts` | `getCloudKey`/`saveCloudKey`/`deleteCloudKey`, `registerCloud()` | Existente |
| `src/lib/claude-router.ts` | `classifyClaudeTask()`, `resolveCloudApiModel()`, `ClaudeTier` | Existente |
| `src/lib/claude-usage.ts` | `Limits`, `Spent`, `LimitWindow`, `mergeLimits()`, `quotaStop()`, `rejectedBy()`, `addResult()` | Existente |
| `src/lib/api-cost.ts` | `DEFAULT_PLAN` (20 USD/mes) | Existente |
| `src/lib/model-servers.ts` | `ServerKind`, `LLAMA`, `OLLAMA`, `serverBase()` | Existente |
| `src/lib/permisos-agente.ts` | `verificarPermiso()`, `accesoEfectivo()`, `PermisosAgente`, `NivelHerramienta` | Existente (Fase 4) |
| `src/lib/cloud-agent.ts` | `runCloudAgent()`, `CloudAgentOptions`, `gate()`, `toolsFor()`, `AgentSink` | Existente |
| `src/lib/local-agent.ts` | `runLocalAgent()`, `LocalAgentOptions`, `Generate`, `LocalMsg` | Existente |
| `src/lib/background.ts` | `keepWorking()`, `keepWaiting()`, `DoneInfo`, `setActivityEmit()` | Existente |
| `src/lib/done-notice.ts` | `summarize()`, avisos «terminó» | Existente |
| `src/lib/quota-wait.ts` | `startWait()`, `endWait()`, `holdWait()` | Existente |
| `src/lib/quota-resume.ts` | `watchResumes()`, reanudación tras alarma | Existente |
| `src/lib/mcp-servers.ts` | `readMcpFile()`, `writeMcpFile()` | Existente (solo config) |
| `src/lib/mcp-config.ts` | Utilidades de edición de `.mcp.json` | Existente (solo config) |
| `src/lib/diag-log.ts` | `diag()`, `DiagData`, `formatEvent()` | Existente |
| `src/lib/workshop.ts` | `Access`, `Effort`, `WorkshopOptions`, `claudeCommand()` | Existente |
| `src/store/agent.ts` | `WorkshopAgent`, `AGENT_NAME`, `agentOf()`, `grant()`, 7 adaptadores | Existente (909 líneas) |
| `src/store/claude.ts` | `useClaude`: `limits`, `spent`, `days`, `paused`, `plan` | Existente |
| `src/store/settings.ts` | `WorkshopOptions`, `workshop`, `mode`, `deep`, `modelOverride` | Existente |
| `src/store/permisos-agente.ts` | `permisosDe()`, `setPermisos()`, `registro` | Existente (Fase 4) |
| `src/store/model-servers.ts` | `RunningServer`, `useModelServers` (no persistente) | Existente |
| `src/store/actividad.ts` | `Actividad`, `useActividad`, centro de actividad | Existente |
| `src/store/taller-conversaciones.ts` | Sesiones persistentes, `SessionIds` | Existente |
| `src/components/dialog.ts` | `Alert` (componente propio, no React Native) | Existente |
| `src/lib/smo/types.ts` | Tipos compartidos del SMO (CostTier, ModelCapabilities, CatalogModel, ProviderEntry, ResourceEntry, ErrorCategory) | **SMO-1: Creado** |
| `src/lib/smo/registry.ts` | ProviderRegistry (inventario unificado de proveedores) | **SMO-1: Creado** |
| `src/lib/smo/catalog.ts` | ModelCatalog (catálogo unificado con capacidades y costo) | **SMO-1: Creado** |
| `src/lib/smo/credentials.ts` | CredentialVault (fachada de solo lectura sobre expo-secure-store) | **SMO-1: Creado** |
| `src/lib/smo/resources.ts` | ResourceRegistry (inventario de MCP y servidores locales) | **SMO-1: Creado** |
| `src/lib/smo/collaboration.ts` | MultiAgentCollaborationManager (coordinación multiagente) | Previsto (SMO-8) |
| `src/lib/smo/collaboration-types.ts` | Tipos de colaboración (CollaborationSession, AgentHandoff, etc.) | Previsto (SMO-8) |

---

*Fin del documento de diseño. SMO-1 implementado (pendiente validación técnica). Esperando revisión y autorización expresa del usuario.*
