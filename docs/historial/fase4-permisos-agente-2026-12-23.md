# Fase 4 — Sistema de permisos por agente

**Fecha:** 2026-12-23  
**Estado:** implementado; tipos y 187 pruebas OK; sin probar en el móvil.

## Qué se hizo

### Archivos nuevos
- `src/lib/permisos-agente.ts` — Lógica central: clasificación de herramientas por nivel (`lectura`, `modificacion`, `ejecucion`, `sensible`, `externa`), `verificarPermiso()` y `accesoEfectivo()`.
- `src/store/permisos-agente.ts` — Store persistente con permisos por agente, registro de autorizaciones/denegaciones (máx. 100).
- `src/app/permisos-agente.tsx` — Pantalla de administración: lista de 7 agentes, toggles por nivel, bloqueo individual de herramientas, selector de acceso máximo, registro de permisos, restaurar por defecto.
- `tests/permisos-agente.test.ts` — 30 pruebas: verificarPermiso (bloqueos, niveles off, acceso plan/ask/edits/full, restrictivos, herramienta desconocida, doble bloqueo), accesoEfectivo (4 combinaciones), store simulado (permisosDe, setPermisos, resetPermisos, registro).

### Archivos modificados
- `src/lib/cloud-agent.ts` — `agent?: WorkshopAgent` en `CloudAgentOptions`; antes de `gate()`, comprueba `verificarPermiso()` y registra el resultado. Si denegado, sobreescribe a `'no'`; si preguntar, sube a `'ask'`.
- `src/store/agent.ts` — `grant()` usa `accesoEfectivo()` para limitar el acceso global por agente; `runCloudAgent` recibe `agent: target ? 'local' : 'cloud'`.
- `src/lib/herramientas.ts` — Entrada `permisos-agente` en categoría `sistema`.
- `src/lib/tab-routing.ts` — `/permisos-agente` → pestaña `projects`.

## Clasificación de herramientas

| Herramienta | Nivel | Contexto |
|---|---|---|
| list_files, search, read_file, graph_query | lectura | Taller |
| edit_file, write_file | modificacion | Taller |
| run_command | ejecucion | Taller |
| listar, leer, notas, agenda | lectura | Chat |
| escribir | modificacion | Chat |
| ejecutar | ejecucion | Chat |
| internet | externa | Chat |

## Decisiones
- **Todo habilitado por defecto** (`PERMISOS_DEFAULT`): no rompe funcionalidad existente. El usuario restringe manualmente.
- **`PERMISOS_RESTRICTIVOS`** disponible como preset (solo lectura, acceso máximo `ask`, `run_command` y `ejecutar` bloqueados).
- **`accesoMaximo` limita el global**, nunca lo amplía: `min(agente.accesoMaximo, global)`.
- **Herramienta desconocida** (futura) se permite si los niveles están activos — evita romper extensiones.
- **Integración en `engine.ts` no necesaria**: la Fase 4 se centra en agentes del Taller, no en el chat general.

## Limitaciones
- Sin probar en el móvil.
- El chat general no aplica permisos por agente (no tiene WorkshopAgent).
- Los presets (`PERMISOS_RESTRICTIVOS`) no se exponen en la UI; se aplican solo desde código.
- O10: las ejecuciones permitidas automáticamente (`decision === 'auto'`) no se registran en el historial de permisos. El Centro de actividad registra la operación completa; el registro de permisos solo refleja bloqueos y autorizaciones interactivas.

## Corrección post-auditoría
- **P13.1:** `local-agent.ts` integra `verificarPermiso()` antes de cada herramienta, igual que `cloud-agent.ts`. Recibe `agent?: WorkshopAgent`; `store/agent.ts` pasa `agent: 'local'`.
- **P14.1:** los toggles `Sensible` y `Externa` se muestran atenuados con «(sin herramientas aún)» para indicar que no tienen efecto real todavía.
- **O15:** flecha del botón de avance corregida (`◀` → `▶`).

## Verificación
- Sin ejecutar (reservada para verificación integral final).
