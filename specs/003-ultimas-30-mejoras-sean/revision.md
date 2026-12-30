# Bitácora de la revisión · Spec 003

> Las 30 mejoras de `6d6baa5` a `90e76eb` (del más nuevo al más antiguo). Áreas del plan: A hilos nativos y Linux · B agentes, relevo
> y consumo · C dos cuentas · D Finanzas · E favoritos · F documentación y registro.
> Estados: `pendiente` → `sin fallos` | `fallo reparado (<commit>)` | `pendiente de decisión`.

## Commits
| # | Commit | Fecha | Área | Tipo | Mensaje | Estado |
|---|---|---|---|---|---|---|
| A | `973d229` (ya pasaba con torrents, calendario, audio y banco) | Lo recibido espera a que termine la intro, pero si la app arranca en otra pantalla (enlace `pyrohorns://chat?…` con la app cerrada) la intro nunca sale y la puerta no se abre | Todo lo que se comparte en esa sesión (enlaces, notas, avisos del banco) no abre nada | `tests/compartir-sin-espera.test.ts` §4 (falla sin el arreglo) | `introPassed` en `incoming-parse.ts`; `_layout.tsx` abre la puerta (y lo anotado) al arrancar fuera de la intro |
| 1 | `90e76eb` | 29/12 | F | documentación | Documentación: la revisión de los 30 cambios compila en Android | sin fallos |
| 2 | `33a9188` | 29/12 | C | app | Revisión de los últimos 30 cambios (2): cuentas dobles sin trabajo repetido | sin fallos |
| 3 | `38ca6f1` | 29/12 | A, D | app | Revisión de los últimos 30 cambios: menos trabajo de más y sin esperas entre órdenes de Linux | sin fallos (A y D) |
| 4 | `9e64573` | 29/12 | F | documentación | Documentación: spec 002 con el run de Android en verde | sin fallos |
| 5 | `b49238d` | 29/12 | A | app | Spec 002: el APK no compilaba por un @Synchronized sobre una propiedad en OpenCode | sin fallos |
| 6 | `427a1f2` | 29/12 | C | app | Spec 002: pruebas de la cuenta elegida y cierre (T009-T010) | sin fallos |
| 7 | `7d64251` | 29/12 | C | app | Spec 002: cada agente trabaja con la cuenta elegida, con el avance y los saltos de agente (T007) | fallo reparado (ver tabla) |
| 8 | `5283677` | 29/12 | C | app | Spec 002: elegir la cuenta del agente en el Taller y el chat general (T006) | sin fallos |
| 9 | `0080aba` | 29/12 | C | app | Spec 002: OpenRouter en Cuentas de programación, las dos cuentas por separado y llave de pago de OpenCode por cuenta (T003-T005) | sin fallos |
| 10 | `bea2820` | 29/12 | C | app | Spec 002: dudas resueltas (T001) y dos cuentas por agente, app y terminal, independientes (T002) | sin fallos |
| 11 | `e263ded` | 29/12 | F | documentación | Documentación: P118 (descargar videos) decidido y para después de P109 | sin fallos |
| 12 | `548d1b3` | 29/12 | F | documentación | Documentación: APK fa83dfd descargado y comprobado | sin fallos |
| 13 | `fa83dfd` | 29/12 | B | app | Botón de salto de agente, rueda de modelos, OpenRouter y ventanas de preguntas (R1-R11) | fallo reparado (ver tabla) |
| 14 | `bac5a5c` | 28/12 | A | app | Corrige la asignación de hilos: el runOnQueue va en una línea aparte del val | sin fallos |
| 15 | `cccf616` | 28/12 | A | app | Hilo propio para todas las funciones nativas asíncronas, sin perder el orden de las unidas | sin fallos |
| 16 | `973d229` | 28/12 | A | app | Compartir con PyroHorns sin espera: hilo propio para Linux y nada perdido tras la intro | fallo reparado (ver tabla) |
| 17 | `c12f6c8` | 28/12 | F | documentación | Documentación: APK 1be6cd4 descargado (un solo inicio de Codex y su círculo de uso) | dato desactualizado corregido |
| 18 | `1be6cd4` | 28/12 | B | app | Codex: un solo inicio (terminal, Perfil y Taller) y círculo de uso en el Taller (P117) | texto corregido (ver tabla) |
| 19 | `8c74b7d` | 28/12 | F | documentación | Documentación: historial reescrito por segunda vez y propuestas de Codex aprobadas | sin fallos |
| 20 | `85e6f1f` | 28/12 | F | documentación | Documentación: APK 0ea5f21 descargado, regla de datos reales para todos los agentes y decisiones pendientes | sin fallos |
| 21 | `4b47776` | 28/12 | F | documentación | Pruebas y ESTADO con datos inventados: quita una compra real y el nombre real de la tarjeta | sin fallos |
| 22 | `d7f758b` | 28/12 | D | app | Corrige la reasignación de compras de crédito repetidas | sin fallos |
| 23 | `89d1f78` | 28/12 | F | documentación | Completa el registro del cupo de tarjetas | sin fallos |
| 24 | `ab22239` | 28/12 | D | app | Corrige el cupo de compras con tarjeta | fallo reparado (ver tabla) |
| 25 | `decda91` | 28/12 | F | documentación | Completa el registro del consumo histórico | sin fallos |
| 26 | `f1cfb67` | 28/12 | B | app | Conserva el consumo histórico del agente | sin fallos |
| 27 | `591e130` | 28/12 | F | documentación | Completa el registro del relevo de Claude | sin fallos |
| 28 | `390a78c` | 28/12 | B | app | Corrige el aviso de cupo diario de Claude | sin fallos |
| 29 | `ef1342b` | 28/12 | F | documentación | Completa el registro del ajuste de favoritos | sin fallos |
| 30 | `6d6baa5` | 28/12 | E | app | Junta más los recuadros de favoritos | sin fallos |

## Punto de partida
2026-12-30, en `86880c5`: árbol limpio (solo `.claude/settings.json`, que no se sube); `sh scripts/sync-build.sh` con 0 errores de tipos
y 227 archivos de pruebas OK; CI verde en `86880c5`; Android y Escritorio verdes en `33a9188` (último commit con código; los posteriores
son solo documentación y no recompilan).

## Fallos encontrados
| Área | Commit que lo trajo | Causa | Cómo se nota | Prueba | Arreglo |
|---|---|---|---|---|---|
| B | `fa83dfd` | El salto del chat general decidía «nube» por el nombre del proveedor; los modelos locales de OpenCode llevan «opencode», que también es una empresa de nube | Al saltar a un OpenCode local, el pedido se enviaba a otro modelo de la nube elegido solo | `tests/boton-salto-integracion.test.ts` (falla sin el arreglo) | `jumpIsCloud` en `chat-relief.ts`: nube solo si el modelo elegido es de la nube |
| B | `1be6cd4` + spec 002 | El aviso de Codex sin cuenta decía que la terminal y el Taller comparten cuenta (ya no) y no decía cuál faltaba | Texto equivocado en el Taller y en la terminal | `tests/codex-unificado.test.ts` | `CODEX_SIN_CUENTA` sin esa frase; `codexSinCuenta(slot)` en el Taller |
| C | `7d64251` (spec 002; la recuperación ya era incompleta) | La sesión de OpenCode guardada para un proyecto puede no existir en la cuenta elegida (cada cuenta guarda las suyas); poner el modelo respondía 404 antes de llegar a la recuperación | Al cambiar la cuenta de OpenCode, el siguiente mensaje del proyecto fallaba con «OpenCode respondió 404» | `tests/opencode-sesion-perdida.test.ts` (servidor falso; falla sin el arreglo) | `opencode-local.ts`: la recuperación (sesión nueva y seguir) cubre también agente y modelo |
| D | `ab22239` | Con «tarjeta de crédito» y 4 dígitos que no son de ninguna tarjeta registrada, la compra se asignaba igual a la única tarjeta de crédito (o a la que se llama como el banco) | La compra de otra tarjeta bajaba el cupo de la registrada | `tests/pago-tarjeta.test.ts` (falla sin el arreglo) | `accountForNotice`: con dígitos desconocidos solo vale una tarjeta de crédito sin dígitos anotados |
| F | `c12f6c8` y anteriores | `ESTADO.md` decía a la vez «APK vigente: p396» y «Último APK descargado: fa83dfd»; el paso 3 mandaba a instalar `1be6cd4`; tres bloques seguían con «comprobar que el run de Android sale verde» ya comprobado; la prueba de las dos cuentas ya no tenía 40 comprobaciones | Instrucciones contradictorias para el usuario y para otro agente | (documentación) | `ESTADO.md` corregido; `PyroHorns-fa83dfd.apk.sha256` creado junto al APK |

## Notas de la revisión
- **A · colas nativas:** 96 funciones asíncronas, todas con cola. Las de un hilo (voz, modelo, calendario, contactos, archivos, OCR,
  audio, SMS, alarma, entrada) conservan el orden de antes. Las 26 del pool `work` que tardan (Chromecast, escáner, imágenes, descargas,
  correo, diagnóstico) son corrutinas que ya saltaban a `Dispatchers.IO`, o sea que ya corrían en paralelo antes de `cccf616`; las tres
  que no lo son (`isAvailable`, `coarsePlace`, `nearestPlaces`) no comparten estado. `linuxRun` en paralelo: `run` no guarda estado
  propio y los enlaces de proot y las DNS van de a una (`38ca6f1`). Kotlin compiló en verde desde `b49238d`.
- **B · agentes:** la ventana de aprobación no niega sola al cerrarse (heroui solo llama `onOpenChange` por acción del usuario); el
  selector automático usa los mismos identificadores que el catálogo; el total acumulado se inicia sin contar dos veces; el aviso de
  cupo de Claude mira solo las 5 horas; el reloj del salto ya quedó fuera de la pantalla del Taller (`38ca6f1`).
- **C · dos cuentas:** el servidor nativo de OpenCode se reutiliza si ya corre con la misma cuenta y se reabre si cambia; Claude, Codex
  y Antigravity arrancan con la cuenta elegida; los sondeos del relevo de Codex y de la nube miran la cuenta elegida. Observación,
  anterior a estos 30 cambios: el sondeo de Antigravity mira que esté instalado, no que tenga sesión (con o sin spec 002).
- **D · Finanzas:** la reasignación de compras repetidas (`d7f758b`) solo actúa sin dígitos; el candado entre el botón y la
  actualización automática (`38ca6f1`) devuelve el turno en `finally`. Todo con datos inventados.
- **E · favoritos:** el recuadro de 60 dp nunca supera la celda (`anchoDeAtajo` tiene un mínimo de 60) con ninguna escala de letra.
- **F · documentación:** el APK `fa83dfd` coincide en tamaño (140 676 063 bytes) y huella (`746f730d…b5c4`) con lo anotado; todos los
  commits citados existen; el registro ya cita `ab22239` (SHA nuevo tras reescribir el historial); P118 está en `PLAN.md`; `4b47776` quedó
  vacío tras la reescritura del historial (sus cambios se fundieron en los commits anteriores), coherente con «árbol final idéntico».
- **F · datos reales (R9):** búsqueda sobre todo lo agregado por los 30 commits, lo no subido y sus mensajes, sin imprimir valores:
  0 datos reales. Las tres líneas de pruebas que coinciden son una frase genérica de 5 palabras («detalle» de 8 movimientos distintos) y
  dos montos redondos (múltiplos de mil) de commits anteriores a estos 30.

## Resumen
- **Revisados:** los 30 (18 de la app y 12 de documentación o registro).
- **Fallos encontrados y reparados:** 6. Cuatro de comportamiento, cada uno con una prueba que falla sin el arreglo: lo compartido sin
  abrir tras arrancar por un enlace (A), el salto del chat a un OpenCode local que se iba a otro modelo de la nube (B), OpenCode con 404
  al cambiar de cuenta en un proyecto (C) y la compra de otra tarjeta que bajaba el cupo de la registrada (D). Dos de texto o de
  documentación: el aviso de Codex sin cuenta (B, con prueba) y los datos contradictorios de `ESTADO.md` (F).
- **Pendientes de decisión:** ninguno.
- **Observación fuera del alcance** (anterior a estos 30): el sondeo del relevo de Antigravity miraba que estuviera instalado, no que
  tuviera sesión. **Arreglado después, a pedido del usuario (2026-12-30):** ahora mira la sesión de la cuenta elegida (app o terminal);
  prueba `tests/relevo-agy-sesion.test.ts`, que falla sin el arreglo.
- **Comprobaciones:** tipos y 229 archivos de pruebas OK, paquete de Android exportado; CI, Android y Escritorio en verde en los lotes con
  código (`79926dc`, `71d5f34`, `9bf626c`, `ab0bcbe`) y en el arreglo posterior del relevo (`937f071`).
- **APK:** `APK IA/apk/PyroHorns-937f071.apk`, 140 700 639 bytes, SHA-256 `8a7b3b03c88eb71b…764fc24a093cc7f3`, comprobado con
  `check-apk.py --sha 937f0718b03ce1ed2c4e6b8e334689b0667a1f75` (59 bibliotecas, 7 variantes de CPU, clases JNI y permisos presentes).

## Qué probar en el móvil
1. Con la app cerrada, abrir un enlace `pyrohorns://chat?texto=hola`; después compartir un enlace de Instagram: debe abrir la nota al
   momento.
2. Chat general: elegir un modelo, pedir algo, tocar «Salto de agente» hasta llegar a un modelo local de OpenCode: debe contestar ese
   modelo, no uno de la nube.
3. Taller con OpenCode: conversar en un proyecto, cambiar la cuenta de OpenCode (app ↔ terminal) y escribir otra vez: debe seguir en
   una conversación nueva, sin «OpenCode respondió 404».
4. Finanzas: con una tarjeta de crédito registrada con sus 4 dígitos, un aviso de compra con «tarjeta de crédito» y otros 4 dígitos no
   debe bajar su cupo.
5. Taller con Codex y la cuenta de la terminal elegida sin sesión: el aviso debe decir que falta «la cuenta de la terminal».
