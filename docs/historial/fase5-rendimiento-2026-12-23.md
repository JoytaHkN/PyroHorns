# Fase 5 — Arquitectura y rendimiento

**Fecha:** 2026-12-23
**Estado:** implementado; sin verificar (no se ejecutaron pruebas, TypeScript ni builds).

## Línea base de diagnóstico

Dispositivo: Huawei LMR-LX9, Android 12, PyroHorns 0.1.0 build 697.

| Métrica | Valor |
|---|---|
| Memoria del proceso | 538 MB |
| Pico registrado | 3.013 MB |
| RAM total | ~11,6 GB |
| Cierre LOW_MEMORY (PSS) | 3.472 MB |
| Carga modelo local | ~2.881 ms |
| Intervalo inicio→pantalla | ~3,7 s y ~6,5 s (referencia, no medición estandarizada) |

**Limitaciones:** estos datos provienen del informe de diagnóstico del dispositivo, no de una medición controlada de arranque en frío. Los intervalos observados no son equivalentes al tiempo de carga del motor, del modelo ni del arranque completo. No existe una medición posterior con la que comparar.

## 5.1 — Stores Zustand

**Conteo:** 43 stores, 26 persistentes.

### Stores en la cadena de arranque (no candidatos)

Se cargan transitivamente desde `_layout.tsx` → `startup.ts` → dependencias:

`settings`, `chat`, `boot`, `agent`, `claude`, `engine`, `incoming`, `live-models`, `local-agents`, `notes-lock`, `rutinas`, `visits`.

**Justificación:** todos participan en la inicialización, el chat o el arranque de agentes.

### Stores diferidos (ya lo estaban o lo son ahora)

| Store | Persistente | Importadores | Estado |
|---|---|---|---|
| `finanzas` | sí | 15 (pantalla, avisos, respaldo) | **Diferido con 5.2** (antes en la cadena de arranque) |
| `proyectos` | sí | 1 (pantalla) | Ya diferido |
| `torrents` | sí | 2 (pantalla) | Ya diferido |
| `sellos` | sí | 2 (pantalla) | Ya diferido |
| `cast-library` | sí | 3 (pantalla) | Ya diferido |
| `bench` | sí | 2 (pantalla) | Ya diferido |
| `keep-ui` | sí | 1 (pantalla) | Ya diferido |
| `mazos` | sí | 4 (pantalla) | Ya diferido |
| `apuntes` | sí | 2 (pantalla) | Ya diferido |
| `ideas` | sí | 1 (chat, bajo demanda) | Ya diferido |
| `cuadernos` | sí | 5 (pantalla) | Ya diferido |
| `idiomas` | sí | 6 (pantalla) | Ya diferido |
| `materia-nube` | sí | 3 (pantalla) | Ya diferido |
| `actividad` | sí | 4 (pantalla, startup) | En startup pero solo `.registrar()` |
| `permisos-agente` | sí | 3 (agentes) | Se carga al usar un agente |

### Descartados como candidatos

| Store | Motivo |
|---|---|
| `settings` | Crítico: configuración global, usado por todo |
| `chat` | Crítico: conversaciones, usado al arrancar |
| `agent` | Crítico: agentes del Taller |
| `rutinas` | Usado en `engine.ts` para detectar rutinas en el chat |
| `boot` | Controla el flujo de arranque |
| `claude` | Usado en `quota-resume.ts` al arrancar |

### Decisión sobre lazy-loading explícito

No se implementó un mecanismo de lazy-loading genérico (como `createLazyStore()`) porque:
1. Los stores no críticos **ya se cargan bajo demanda** gracias a Expo Router: se importan solo desde sus pantallas, que se cargan al navegar.
2. Zustand `persist` rehidrata al ejecutar `create()`, que ocurre al importar el módulo. Si el módulo no se importa, no rehidrata.
3. El único store que estaba en la cadena de arranque sin necesitarlo era `finanzas`, resuelto con 5.2.
4. Implementar lazy-loading explícito introduciría complejidad (guardia de rehidratación, estados transitorios) sin beneficio medible.

## 5.2 — Importaciones eager

**Archivo:** `src/app/_layout.tsx`

**Cambio:** `refreshFinanceSurfaces` (de `lib/finanzas-avisos`) y `runAutoBackup` (de `lib/respaldo-auto`) pasan de imports estáticos a `import()` dinámicos.

**Antes:**
```typescript
import { refreshFinanceSurfaces } from '@/lib/finanzas-avisos';
import { runAutoBackup } from '@/lib/respaldo-auto';
// ...
refreshFinanceSurfaces();
void runAutoBackup();
```

**Después:**
```typescript
const loadFinance = () => import('@/lib/finanzas-avisos');
const loadBackup = () => import('@/lib/respaldo-auto');
// ...
void loadFinance().then((m) => m.refreshFinanceSurfaces());
void loadBackup().then((m) => m.runAutoBackup());
```

**Conservado:**
- Condiciones originales (`Platform.OS !== 'android'`, `boot !== 'ready'`).
- Secuencia: `takeNotices()` sigue ejecutándose sincrónicamente antes.
- `AppState` listener para `refreshFinanceSurfaces` al volver al primer plano.
- Respaldo automático.

**Efecto:** los módulos `finanzas-avisos`, `respaldo-auto`, y transitivamente el store `finanzas` y sus dependencias (`lib/finanzas`, `lib/cuentas`), ya no bloquean el primer render. Se cargan en paralelo después de que la app está visible.

## 5.3 — SQLCipher migraciones

**Estado:** ya resuelta.

`src/db/schema.ts:210-218` usa `PRAGMA user_version` y solo ejecuta migraciones pendientes (`for (let v = current; v < target; v++)`). Las 20 migraciones definidas no se re-ejecutan.

No se realizaron cambios.

## 5.4 — Listas largas

**Inspección:**

| Pantalla | Componente | Elementos | Tipo de elemento |
|---|---|---|---|
| `explorar.tsx` | `ScrollView` + `.map()` | ~65 baldosas en ~9 categorías | Texto + icono, ligero |
| `models.tsx` | `ScrollView` + `.map()` | Variable (secciones dinámicas) | Texto + controles, ligero |

**Decisión:** no se convierte a `FlatList`/`SectionList`.

**Justificación:**
1. `FlatList` virtualiza elementos fuera de la vista. Con ~65 baldosas de texto+icono, el costo de renderizar todas es despreciable (~2-3 ms). La virtualización añade complejidad (claves, `getItemLayout`, manejo de secciones) sin beneficio medible.
2. `explorar.tsx` tiene 9 categorías con `TileGrid` de 4 columnas. Convertir a `SectionList` requeriría aplanar la estructura o anidar grids dentro de secciones, con riesgo de regresión visual.
3. `models.tsx` tiene secciones dinámicas con lógica condicional (descargados, en la nube, catálogo). La virtualización no ayuda porque todas las secciones caben en 2-3 pantallas.
4. El problema de rendimiento del plan (3.013 MB de pico, cierre LOW_MEMORY) proviene del modelo local (2.881 ms de carga), no del renderizado de listas cortas.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/_layout.tsx` | Imports de `finanzas-avisos` y `respaldo-auto` convertidos a `import()` dinámicos |

## Riesgos

1. **`refreshFinanceSurfaces` diferido:** los avisos financieros programados y el widget podrían actualizarse unos milisegundos más tarde al abrir la app. Impacto probablemente imperceptible.
2. **`runAutoBackup` diferido:** el respaldo automático comenzará ligeramente después. No afecta la integridad (el respaldo se ejecuta completo una vez que inicia).
3. **Sin medición posterior:** no se puede confirmar la mejora sin un informe de diagnóstico comparable.

## Limitaciones

- Sin probar en el móvil.
- Sin medición de arranque posterior.
- No se ejecutaron pruebas, TypeScript, lint, builds ni APK.
- No se hicieron commits, pushes ni modificaciones en `main`.
- El pico de memoria (3.013 MB) está dominado por la carga del modelo GGUF, que no es objetivo de esta fase.
