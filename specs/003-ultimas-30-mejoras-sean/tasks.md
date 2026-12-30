# Tareas · Spec 003 · Revisar y reparar las últimas 30 mejoras

> Fase: Tareas · Fecha: 2026-12-30 · Sale de `spec.md` (R1–R9) y `plan.md` (áreas A–F).
> [P] = se puede hacer en paralelo con las otras [P] de su grupo.
> En cada área: revisar → si hay fallo, prueba que falla → arreglo mínimo → anotar en `revision.md`. Los errores menores de texto o de
> aspecto se corrigen directo; lo que cambie lo que el usuario ve o decide se propone y espera su visto bueno (R8).

## Preparación
- [x] T001 Crear la bitácora con los 30 commits (de `6d6baa5` a `90e76eb`): área, tipo (app o documentación), mensaje y estado
  «pendiente» (`specs/003-ultimas-30-mejoras-sean/revision.md`)
- [x] T002 Comprobar el punto de partida: `git status` limpio, `sh scripts/sync-build.sh` en verde y los últimos runs de CI, Android y
  Escritorio en verde; anotarlo (`specs/003-ultimas-30-mejoras-sean/revision.md`)

## Núcleo
- [x] T003 Área A, hilos nativos y Linux: revisar `973d229`, `cccf616`, `bac5a5c`, `b49238d` y la parte nativa de `38ca6f1` (colas,
  orden, órdenes en paralelo, Kotlin que compile) (`modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/*.kt`,
  `src/lib/incoming*.ts`)
- [x] T004 Área A: reparar lo encontrado, anotar el resultado de cada commit y subir el lote; esperar el run de Android en verde
  (`revision.md`, archivos afectados)
- [x] T005 Área B, agentes, relevo y consumo: revisar `fa83dfd`, `390a78c`, `f1cfb67` y `1be6cd4` (salto de agente, ventanas de
  aprobación, rueda de modelos, aviso de cupo, total acumulado, inicio único de Codex) (`src/store/agent.ts`, `src/app/chat.tsx`,
  `src/app/taller-chat.tsx`, `src/components/*.tsx`, `src/lib/*relief*.ts`, `src/store/claude.ts`, `src/data/agent-clis.ts`)
- [x] T006 Área B: reparar lo encontrado, anotar y subir el lote (`revision.md`, archivos afectados)
- [x] T007 Área C, dos cuentas por agente: revisar `bea2820`, `0080aba`, `5283677`, `7d64251`, `427a1f2` y `33a9188` (que la cuenta
  elegida llegue al Taller, al chat, al relevo y a los sondeos; que la terminal use la suya; que cerrar una no toque la otra)
  (`src/lib/cuentas-dobles.ts`, `src/app/inicio-sesion.tsx`, `src/lib/cloud.ts`, `src/lib/agy-local.ts`, `src/lib/opencode-local.ts`,
  `PyroHornsOpenCode.kt`)
- [x] T008 Área C: reparar lo encontrado, anotar y subir el lote (`revision.md`, archivos afectados)
- [x] T009 [P] Área D, Finanzas: revisar `ab22239`, `d7f758b` y el candado de `38ca6f1` (crédito sin dígitos, repetidas, cupo,
  búsqueda manual y automática) (`src/lib/cuentas.ts`, `src/lib/finanzas*.ts`, `src/lib/bank-sync.ts`, `src/components/finanzas/mas.tsx`)
- [x] T010 [P] Área E, favoritos: revisar `6d6baa5` con letra normal, grande y enorme (`src/components/favoritos.tsx`,
  `src/lib/favoritos.ts`)
- [x] T011 Áreas D y E: reparar lo encontrado, anotar y subir el lote (`revision.md`, archivos afectados)
- [x] T012 [P] Área F, documentación: comprobar frente a git y el código lo que afirman `90e76eb`, `9e64573`, `e263ded`, `548d1b3`,
  `c12f6c8`, `8c74b7d` y `85e6f1f` (SHA, APK, pasos y estado) (`docs/ESTADO.md`, `PLAN.md`, `docs/historial/registro.md`)
- [x] T013 [P] Área F, registro y datos: revisar `4b47776`, `89d1f78`, `decda91`, `591e130` y `ef1342b`, y buscar datos reales del
  usuario en los 30 commits, con 0 coincidencias reales (R9) (`docs/historial/registro.md`, `tests/`)
- [x] T014 Área F: corregir lo desactualizado o falso, anotar y subir el lote (`revision.md`, documentos afectados)

## Pruebas
- [x] T015 Comprobar que cada fallo reparado tiene una prueba que falla sin el arreglo (`git stash` del archivo arreglado) y pasa con él
  (`tests/`, `revision.md`)
- [x] T016 `sh scripts/sync-build.sh` en verde y paquete de Android exportado con todo junto
  (`scripts/sync-build.sh`, `dist-android/`)
- [x] T017 CI, Android y Escritorio en verde en GitHub para el último commit (`gh run list`)

## Cierre
- [x] T018 Completar la bitácora: los 30 con su estado final, el resumen (revisados, fallos hallados, reparados y pendientes de decisión)
  y qué probar en el móvil (`specs/003-ultimas-30-mejoras-sean/revision.md`)
- [x] T019 Actualizar el estado y el registro, con un máximo de 120 líneas en `ESTADO.md` (`docs/ESTADO.md`, `docs/historial/registro.md`)
- [x] T020 Descargar el APK del último run de Android a `APK IA/apk/` y comprobar su tamaño, el zip y la huella SHA-256 (`APK IA/apk/`)
- [x] T021 Commit y push final, y dar al usuario el resumen corto (`git`)
