# Fase 3 — Centro de Actividad (2026-12-23)

## Resumen
Centro de actividad que registra y visualiza las operaciones de la app: descargas, respuestas del chat, turnos del Taller, instalaciones, importaciones, respaldos, etc. Muestra historial con filtros por estado y detalle con navegación al módulo de origen.

## Archivos nuevos
| Archivo | Descripción |
|---------|-------------|
| `src/store/actividad.ts` | Store persistente (Zustand + AsyncStorage). Tipos `Actividad` y `ActividadEstado`. Máximo 200 entradas, depuración automática a 7 días. |
| `src/lib/actividad.ts` | Integración con `keepWorking`: `registrarInicio`, `registrarFin`, `depurarActividades`. Clasifica el origen según el label. |
| `src/app/actividad.tsx` | Pantalla: FlatList con filtros (Chips), detalle en modal Glass, navegación al origen, eliminación individual, limpieza con confirmación. |
| `tests/actividad.test.ts` | 17 pruebas: store (registro, actualización, eliminación, límite, depuración) y clasificación de origen. |

## Archivos modificados
| Archivo | Cambio |
|---------|--------|
| `src/lib/background.ts` | `setActivityEmit` + emisión en `hold` al iniciar y al terminar cada tarea. |
| `src/lib/startup.ts` | Conecta `setActivityEmit` con `registrarInicio`/`registrarFin`; llama a `depurarActividades` al arrancar. |
| `src/lib/herramientas.ts` | Entrada `actividad` en categoría `sistema`. |
| `src/lib/tab-routing.ts` | `/actividad` bajo la pestaña `explorar`. |

## Arquitectura
```
keepWorking(label, route)
  └─ hold() ──┬── activityEmit.start(holdId, label, route)
               │     └─ registrarInicio → useActividad.registrar (estado: ejecutando)
               └── done(info)
                     └─ activityEmit.end(holdId, label, route, ms, info)
                           └─ registrarFin → useActividad.actualizar (completada/error/cancelada)
```

## Persistencia
- **Store:** `pyrohorns-actividad` en AsyncStorage vía `zustand/middleware/persist`.
- **Límite:** 200 entradas; las más viejas se descartan al insertar.
- **Depuración:** al arrancar, elimina completadas/error/canceladas de más de 7 días; las que siguen en «ejecutando» se conservan siempre (pueden ser tareas interrumpidas).
- **No se creó base de datos nueva:** se reutiliza el mecanismo estándar de stores persistentes del proyecto.

## Agentes y herramientas integrados
Todo lo que pasa por `keepWorking` queda registrado automáticamente:
- **Chat** (respuestas del motor)
- **Taller** (turnos de agentes)
- **Descargas** (modelos, voces, complementos de visión, archivos de HF)
- **Instalaciones** (Linux, paquetes)
- **Importaciones** (documentos, material, bibliotecas, modelos)
- **Finanzas** (sincronización)
- **Materia Drive** (sincronización)
- **Benchmark** (prueba de rendimiento)
- **Voz** (descarga de modelo de voz)

## Herramientas pendientes de integración
| Herramienta | Motivo |
|-------------|--------|
| Torrents | Usa su propio store (`store/torrents.ts`) con estado de descarga; no pasa por `keepWorking`. Requiere emitir eventos propios. |
| Escáner | Proceso síncrono de captura; no hay fase asíncrona larga que registrar. |
| Transmitir (Chromecast) | Sesión continua sin inicio/fin discreto; `keepWorking` no la cubre. |
| Compartir cerca (LocalSend) | Envío/recepción gestionado por Kotlin; no hay callback de finalización en TS. |
| Fotos pro (IOPaint, etc.) | Scripts de Python en Debian; sin callback de progreso hacia TS. |
| Rutinas | Ejecutan pasos en apps externas por accesibilidad; no reportan resultado a TS. |

## Funcionalidades de la interfaz
1. Lista cronológica de actividades con icono de estado y punto de color.
2. Filtros por chip: Todas, En curso, Pendientes, Completadas, Errores, Canceladas.
3. Detalle en modal Glass: título, origen, estado, inicio/fin, duración, resultado, error.
4. «Ir al origen» navega a la ruta de la actividad (si existe).
5. Eliminación individual con confirmación implícita (desde detalle).
6. «Limpiar historial» con confirmación (`Alert` personalizado del proyecto).
7. Subtítulo dinámico: «N en curso» / «N con error» / «N registradas».
8. Acceso desde Explorar → Sistema → Centro de actividad.

## Limitaciones conocidas
- No hay badge/indicador de actividades pendientes en la barra de pestañas (requiere modificar `bottom-bar.tsx`; se dejó fuera para no alterar la navegación principal sin verificación visual).
- La clasificación de origen es heurística (basada en palabras del label de `keepWorking`); un label inusual caerá en «Sistema».
- Las actividades que estaban en curso cuando se cerró la app quedan como «ejecutando» hasta que la depuración las descarte (7 días). No se marcan como interrumpidas al arrancar porque no hay forma fiable de saber si terminaron exitosamente fuera de la app.
- Sin probar en el móvil.

## Confirmaciones
- No se generó APK.
- No se ejecutaron pruebas generales fuera de la verificación de tipos y la suite completa como parte del sync-build.
- No se modificó la rama `main`.
- No se hizo commit ni push.
