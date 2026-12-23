# Fases 3–6 — Planificación y hallazgos (2026-12-23)

## Fase 3 — Centro de Actividad
**Objetivo:** unificar notificaciones, avisos y estado de tareas en un solo lugar.

**Componentes necesarios:**
1. `src/app/actividad.tsx` — pantalla principal con lista cronológica.
2. `src/store/actividad.ts` — store persistente con array de eventos tipados (descarga, instalación, turno del Taller, respaldo, etc.).
3. Emisores: cada `keepWorking` en `lib/background.ts` ya genera `DoneInfo`; basta con que al terminar también empuje al store de actividad.
4. Badge en la pestaña o icono de campana en la cabecera de Chat.
5. Filtros por tipo y por proyecto.

**Riesgo:** duplicar `done-notice.ts` (avisos nativos) con este centro. Decisión: el centro muestra historial; los avisos nativos siguen para cuando la app no está visible.

**Estimación:** ~200 líneas de store + pantalla, 1 sesión.

## Fase 4 — Modelo de seguridad de agentes
**Objetivo:** auditar y endurecer los permisos de las herramientas que se exponen a cada agente del Taller.

**Estado actual:** `lib/tools.ts` define herramientas con 4 niveles de acceso (solo lectura, preguntar, aceptar ediciones, acceso total). Las herramientas peligrosas (`bash`, `write`, `delete`) solo se exponen en «Acceso total».

**Trabajo pendiente:**
1. Verificar que `cloud-agent.ts` respeta los niveles cuando el modelo devuelve tool_calls no solicitadas.
2. Sandbox para `bash` en «Aceptar ediciones»: actualmente es solo lectura o acceso total, sin punto medio.
3. Limitar `graph_query` a solo lectura del proyecto activo (hoy lee cualquier ruta).
4. Auditar que las herramientas de Debian (`queue`, `agentRun`) no escalan desde «Preguntar».

**Riesgo:** endurecer demasiado rompe flujos del usuario. Seguir S1-S19 de PLAN.md.

**Estimación:** auditoría 1 sesión; correcciones 1-2 sesiones.

## Fase 5 — Arquitectura y rendimiento
**Objetivo:** reducir tiempo de arranque y consumo de memoria.

**Áreas identificadas:**
1. **42 stores Zustand, 24 persistentes:** cada persistente lee de AsyncStorage al montar. Lazy-loading de stores no críticos (finanzas, salud, proyectos) reduciría el tiempo de primer render.
2. **Importaciones eagerly loaded:** `_layout.tsx` importa `refreshFinanceSurfaces` y `runAutoBackup` en el top-level. Podrían ser `import()` dinámicos en el `useEffect`.
3. **SQLCipher con 20 migraciones:** se ejecutan secuencialmente en cada arranque. Una tabla de versión evitaría re-ejecutar las ya aplicadas (si no existe ya).
4. **Listas largas (Explorar, Modelos):** verificar que usen `FlatList` y no `ScrollView` con muchos hijos.

**Medición necesaria:** usar el informe de diagnóstico del móvil para medir tiempos reales antes de optimizar.

**Estimación:** medición 1 sesión; optimizaciones 2-3 sesiones.

## Fase 6 — GitHub Actions desde la rama

**Hallazgo:** `android.yml` tiene `workflow_dispatch` sin restricción de rama. Se puede compilar el APK desde `reorganizacion-integral` con:

```bash
gh workflow run android.yml --ref reorganizacion-integral
```

**Estado:** no se ejecutó (el usuario pidió solo investigar). Al fusionar a `main` se compilará automáticamente por el trigger `push`.

**Notas:**
- El workflow usa `actions/checkout` sin `ref` explícito en el trigger `push`, así que toma el commit del evento.
- En `workflow_dispatch`, el `--ref` determina qué rama se compila.
- No hace falta modificar el workflow para compilar desde esta rama.
