# Cierre funcional SMO-1 a SMO-7 — 2026-12-23

## Resumen ejecutivo

Se corrigieron los 7 hallazgos pendientes de la auditoría de cierre: serialización de reservas,
failover de ejecución, recuperación gratuita, continuidad persistente, analytics completa,
transiciones degradadas y dashboard actualizado. Ninguna regla económica de R8 fue modificada.

## Inventario de archivos modificados

| Archivo | Cambio |
|---|---|
| `src/lib/smo/cost-guard.ts` | A: cola de serialización `serialized()` para operaciones pagadas |
| `src/lib/smo/orchestrator.ts` | B,C,F: failover de ejecución, recovery en preSend, refreshDegradedLevel, canUseCloud |
| `src/lib/engine.ts` | B: `onExecutionError` en catch de reply |
| `src/store/agent.ts` | B,D,E: failover en catch, checkpoint sin taskId manual, analytics en finally |
| `src/lib/smo/recovery.ts` | (sin cambios, C integrado en orchestrator) |
| `src/lib/smo/continuity.ts` | D: persistencia AsyncStorage, restore, prune, IDs robustos |
| `src/lib/smo/analytics.ts` | E: campos durationMs/result, persistencia, restore |
| `src/lib/smo/notifications.ts` | E: persistencia, restore, deduplicación, providerError |
| `src/providers/cloud.ts` | E: notificación de error de proveedor, analytics con duración |
| `src/lib/smo/degraded.ts` | (sin cambios, F integrado en orchestrator) |
| `src/lib/smo/health.ts` | (sin cambios) |
| `src/lib/startup.ts` | C,D,E,F: restore de continuity/analytics/notifications, refreshDegradedLevel |
| `src/app/smo-dashboard.tsx` | G: reservas, éxito/error, nivel degradado, pendientes, estado vacío |

## Trazabilidad de hallazgos

### A. CostGuard: serialización de reservas
- **Estado anterior:** Dos `check()` concurrentes podían comprometer el mismo presupuesto entre `createReservationSync` y `await persistNow()`.
- **Corrección:** Cola `serialized()` (`cost-guard.ts:68-74`) que encadena promesas: una segunda operación pagada espera a que la primera termine. Las gratuitas no entran en la cola.
- **Recorrido:** `costGuard.check()` → si pagada → `serialized(checkPaid)` → `createReservationSync` + `persistNow` → se libera la cola.
- **Criterio R8:** D-SMO-10, D-SMO-3.
- **Limitación:** No protege contra dos procesos JS separados (no aplica en React Native).

### B. Failover ante errores de ejecución
- **Estado anterior:** `orchestrator.onExecutionError()` existía pero no se invocaba.
- **Corrección:** Integrado en `engine.ts` reply() catch y `agent.ts` cloudSend() catch. Solo registra el fallo — no reintenta la operación (puede haber producido efectos).
- **Recorrido:** Error en stream → catch → `orchestrator.onExecutionError()` → `failoverManager.attempt()` + `notificationManager.failover()` + `refreshDegradedLevel()`.
- **Criterio R8:** D-SMO-4.
- **Limitación:** No reintenta con proveedor alternativo (por diseño: protección contra duplicación).

### C. Recuperación automática de proveedores gratuitos
- **Estado anterior:** `checkRecovery()` existía pero no se ejecutaba.
- **Corrección:** Integrado en `orchestrator.preSend()` paso 2b: si el proveedor fijado no es gratuito y hay uno gratuito estable, se aplica el retorno.
- **Recorrido:** `preSend()` → `freeTierRecovery.checkRecoverable()` → si candidato → `applyRecovery()` + notificación → usa el gratuito.
- **Criterio R8:** D-SMO-4, ventana de estabilidad de 60s respetada.
- **Limitación:** Solo se comprueba en preSend, no hay polling entre turnos.

### D. Continuidad persistente
- **Estado anterior:** Checkpoints en Map in-memory, perdidos al cerrar.
- **Corrección:** Persistencia en AsyncStorage (`pyrohorns-smo-checkpoints`). Los checkpoints `running` al cerrar se marcan `interrupted` al restaurar. IDs únicos con agent + seq + timestamp + random.
- **Recorrido:** `createCheckpoint()` → schedulePersist → AsyncStorage. Startup: `taskContinuity.restore()` + `prune()`.
- **Criterio R8:** D-SMO-1.
- **Limitación:** No integrado directamente como metadatos de TallerConv (esquema independiente para no romper compatibilidad). No hay reanudación automática de interrumpidos.

### E. Analytics y notificaciones
- **Estado anterior:** Analytics solo en Chat (cloud.ts), sin persistencia. Notificaciones sin persistencia ni deduplicación.
- **Corrección:** Analytics con `durationMs`, `result`, persistencia en AsyncStorage. Taller registra en finally de cloudSend. Notificaciones con persistencia, deduplicación de errores consecutivos, `providerError()`. Error de proveedor notificado desde cloud.ts.
- **Recorrido:** cloud.ts éxito → `usageAnalytics.record(result:'ok')`. cloud.ts error → `notificationManager.providerError()`. agent.ts finally → `orchestrator.recordUsage()`. Startup: `usageAnalytics.restore()` + `notificationManager.restore()`.
- **Criterio R8:** D-SMO-5.
- **Limitación:** Tokens del Taller no disponibles (cloud-agent.ts no reporta uso). Costes siempre `null` (sin tabla de precios).

### F. Modo degradado
- **Estado anterior:** `degradedMode.transition()` existía pero no se invocaba. Nivel siempre 0.
- **Corrección:** `orchestrator.refreshDegradedLevel()` recalcula desde `healthCheck.computeLevel()` y llama a `degradedMode.transition()`. Se invoca en startup, en cada `onExecutionError`, y `preSend` bloquea cloud cuando el nivel ≥2 lo prohíbe.
- **Recorrido:** Error → `onExecutionError()` → `refreshDegradedLevel()` → `healthCheck.computeLevel()` → `degradedMode.transition()` → notificación si cambió.
- **Criterio R8:** §11 (5 niveles).
- **Limitación:** No se recalcula en cloud.ts éxito (evitar dependencia circular). Se recalcula en el siguiente preSend.

### G. Dashboard
- **Estado anterior:** No mostraba reservas, éxito/error, ni modo degradado real.
- **Corrección:** Añadidos: reservas activas y pendientes separadas, contadores éxito/error, razón del nivel degradado, estado vacío, costes etiquetados como «confirmados».
- **Criterio R8:** D-SMO-5.

## Criterios de cierre

| # | Criterio | Estado |
|---|---|---|
| 1 | Serialización segura de reservas | Corregido e integrado |
| 2 | Failover de ejecución con protección contra duplicaciones | Corregido e integrado |
| 3 | Recuperación gratuita efectiva | Corregido e integrado |
| 4 | Checkpoints persistentes y recuperación en startup | Corregido e integrado |
| 5 | Analytics de Chat y Taller | Corregido e integrado |
| 6 | Notificaciones de errores y cambios reales | Corregido e integrado |
| 7 | Transiciones efectivas del modo degradado | Corregido e integrado |
| 8 | Dashboard actualizado | Corregido e integrado |
| 9 | Permisos y autorizaciones económicas preservados | Sin cambios, verificado |

## Pendientes y limitaciones

- Tokens del Taller: `cloud-agent.ts` no reporta tokens (no tiene interfaz de uso).
- Costes confirmados: siempre null (no hay tabla de precios por modelo).
- Continuidad: no integrada directamente en TallerConv (esquema separado).
- Reanudación automática: no implementada (por seguridad ante operaciones inciertas).
- Modo degradado: no se recalcula desde cloud.ts (evitar dependencia circular).
- Recovery polling: no hay timer entre turnos (solo se comprueba en preSend).

## Riesgos residuales

- La cola de serialización podría acumular latencia si muchas operaciones pagadas se encolan simultáneamente (improbable en uso normal).
- Si AsyncStorage falla sistemáticamente, todas las operaciones pagadas quedan bloqueadas (por diseño).
- El modo degradado nivel 4 bloquea chat y taller: solo se alcanza si no hay red, modelos locales ni Debian (escenario extremo).

## Confirmaciones

- No se ejecutaron pruebas, TypeScript, lint, builds ni APK.
- No hubo commits, push ni modificaciones de main.
- Rama: `reorganizacion-integral`.
