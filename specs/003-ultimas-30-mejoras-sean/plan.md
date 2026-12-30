# Plan · Spec 003 · Revisar y reparar las últimas 30 mejoras

> Fase: Plan · Fecha: 2026-12-30 · Parte de `spec.md` (R1–R9 y Aclaraciones).

## Enfoque y por qué
Se revisan los 30 commits de `6d6baa5` a `90e76eb` **por áreas**, no en orden de fecha: los cambios de una misma área se pisan entre sí
(por ejemplo, los hilos nativos se tocaron en cuatro commits y las cuentas en siete), y mirarlos juntos es la forma de ver los choques
entre mejoras (R3). Cada mejora se compara con lo que prometía: su mensaje de commit, su spec (`specs/001-…`, `specs/002-…`) y lo anotado
en `docs/ESTADO.md` (R2).

En cada área se repiten cuatro pasos (principio 3 de la constitución: verificar antes de cambiar):
1. **Leer el cambio:** `git show` del commit y, para entender lo que toca, el mapa del proyecto (`graphify callers/callees/def`) antes de
   abrir archivos sueltos.
2. **Buscar fallos de cuatro tipos:** que no haga lo prometido; que rompa algo que ya funcionaba o choque con otra mejora; trabajo de más
   (redibujos, temporizadores sin parar, esperas en fila, llamadas repetidas a Debian o a la red; R4); que no compile o no se instale.
3. **Reparar con prueba:** primero una prueba que falle con el código actual y después el arreglo mínimo que la hace pasar (R5). Los
   errores menores de texto o de aspecto se corrigen directamente (Aclaraciones). Lo que cambie lo que el usuario ve o decide, más allá
   de corregir un error, se propone y espera su visto bueno (R8).
4. **Anotar el resultado** de cada commit en la bitácora de la revisión: «sin fallos», «fallo reparado» (con causa y commit del arreglo)
   o «pendiente de decisión».

### Áreas y commits
| Área | Commits | Qué se mira en especial |
|---|---|---|
| A. Hilos nativos y Linux | `973d229`, `cccf616`, `bac5a5c`, `b49238d`, `38ca6f1` (parte nativa) | Cada función asíncrona en una cola con sentido; que el orden que hace falta se conserve; Kotlin que compile (anotaciones, firmas); órdenes de Linux en paralelo sin pisarse |
| B. Agentes, relevo y consumo | `fa83dfd`, `390a78c`, `f1cfb67`, `1be6cd4` | Salto de agente (máx. 3, sin perder el pedido), ventanas de aprobación, rueda de modelos, aviso de cupo, total acumulado, inicio único de Codex |
| C. Dos cuentas por agente | `bea2820`, `0080aba`, `5283677`, `7d64251`, `427a1f2`, `33a9188` | Que la cuenta elegida llegue a todos los sitios (Taller, chat, relevo, sondeos); que la terminal use la suya; que cerrar una no toque la otra |
| D. Finanzas | `ab22239`, `d7f758b`, `38ca6f1` (candado) | Compras con crédito sin dígitos, repetidas y su cupo; que la búsqueda manual y la automática no se pisen |
| E. Favoritos | `6d6baa5` | Tamaños con letra grande o enorme; nombres sin partir |
| F. Documentación y registro (12) | `90e76eb`, `9e64573`, `e263ded`, `548d1b3`, `c12f6c8`, `8c74b7d`, `85e6f1f`, `4b47776`, `89d1f78`, `decda91`, `591e130`, `ef1342b` | Que lo escrito sea cierto frente al código y a git (SHA, APK, pasos, estado); sin datos reales del usuario (R9) |

## Tecnologías
Las que ya usa el proyecto; no se añade ninguna:
- **Revisión:** git (`git show`, `git log -L`, `git grep`) y `graphify` para ubicar el código.
- **Pruebas:** el corredor propio (`node scripts/run-tests.mjs`, con `tests/helpers`), incluidas pruebas que ejecutan órdenes reales en
  bash, como las de `tests/cuentas-dobles.test.ts`.
- **Comprobación local:** `sh scripts/sync-build.sh` (tipos y todas las pruebas) y el paquete de Android
  (`npx expo export --platform android`).
- **Kotlin:** no se compila en el teléfono; lo compila GitHub Actions (`gh run list` / `gh run view --log-failed`). Para que un error de
  Kotlin no se descubra recién allí, las pruebas estáticas sobre los `.kt` (como la de `@Synchronized`) se amplían cuando un fallo lo
  permita.
- **APK:** se descarga del run de Android por trozos con `curl -r`, como indica `AGENTS.md`, y se comprueba su tamaño, el zip y su huella
  SHA-256.

## Archivos que se crean o cambian
- **Se crea `specs/003-ultimas-30-mejoras-sean/revision.md`:** la bitácora de la revisión. Tiene una fila por commit (los 30) con su
  área, su tipo (app o documentación), su resultado y, si hubo arreglo, su causa y su commit (R1 y R2). Es lo que permite a otro agente
  no repetir la revisión.
- **Se crea `specs/003-ultimas-30-mejoras-sean/tasks.md`** en la fase Tareas.
- **Código:** solo los archivos donde aparezca un fallo; no se sabe cuáles antes de revisar. Por lo visto el 29/12, los candidatos son
  `src/store/agent.ts`, `src/app/taller-chat.tsx`, `src/app/chat.tsx`, `src/components/relief-button.tsx`,
  `src/lib/cuentas-dobles.ts`, `src/app/inicio-sesion.tsx`, `src/lib/finanzas-sync.ts` y los `.kt` de
  `modules/pyrohorns-llama/android/…`.
- **Pruebas:** una por fallo reparado, en `tests/` (en un archivo nuevo o junto a las pruebas del área).
- **`docs/ESTADO.md`** (resumen y qué probar en el móvil, con un máximo de 120 líneas) y **`docs/historial/registro.md`**.
- **Documentos con datos falsos o desactualizados** que aparezcan en el área F.

## Datos y estados
- **Estado de cada commit en `revision.md`:** `pendiente` → `revisado: sin fallos` | `revisado: fallo reparado (<commit>)` |
  `revisado: pendiente de decisión`.
- **Cada fallo** guarda su área, el commit que lo trajo, la causa en una línea, cómo se nota (o «solo en el móvil»), la prueba y el commit
  del arreglo.
- **No se tocan datos del usuario.** Los datos reales de Finanzas (`/workspace/finanzas/`) solo se usan para buscar fugas en el repo
  (cuentas, nunca contenido), y lo que se escriba va con valores inventados (principio 2).

## Cómo se va a probar
1. Cada arreglo tiene una prueba que falla sin él y pasa con él. Se comprueba quitando el arreglo un momento (`git stash` del archivo
   arreglado) y viendo que la prueba falla.
2. Al cerrar cada área: `sh scripts/sync-build.sh` en verde. Si se tocó algo nativo o de plataforma, también el paquete de Android.
3. Commit y push por área, para que GitHub compile Android con cada lote y un error de Kotlin se vea pronto y acotado.
4. Al final: CI, Android y Escritorio en verde; se descarga el APK y se comprueba su huella; `ESTADO.md` dice qué probar en el móvil (R7).
5. **Datos reales:** antes de cada commit, `git grep` de lo que se haya visto de datos reales, con la búsqueda de coincidencias reales
   en 0 (R9).

## Riesgos
- **Kotlin solo se compila en GitHub.** Un error nativo aparece ≈ 15 min después del push (pasó el 29/12). Mitigación: lotes pequeños,
  pruebas estáticas sobre los `.kt` y esperar el run verde antes del siguiente lote nativo.
- **Comportamiento que solo se ve en el teléfono** (hilos, tiempos de Debian, ventanas): la revisión lo razona desde el código y las
  pruebas, pero queda «sin probar en el móvil» (R7).
- **Un arreglo puede romper otra cosa:** se mitiga con las pruebas que ya existen (227 archivos) y con arreglos mínimos.
- **Fallos que requieren decidir** (cambiar un comportamiento pedido, seguridad): se detiene ese punto y se pregunta (R8 y principio 1),
  sin frenar el resto de las áreas.
- **Volumen:** 18 commits de código (≈ 2 400 líneas cambiadas, sin contar las plantillas de Spec Kit de `fa83dfd`). Si la revisión de un
  área resulta pesada, se puede delegar al subagente «arquitecto», según el enrutamiento del usuario. El subagente «investigador» solo lee
  y nunca edita.
- **Datos reales en documentos antiguos:** si aparecen en commits ya publicados, se corrigen hacia adelante y se avisa. Reescribir el
  historial solo lo decide el usuario (fuera del alcance).

## Constitución
El plan la cumple:
- **Decide el usuario:** se propone lo que cambie lo que él ve o decide (R8).
- **Sin adivinar datos:** solo valores inventados.
- **Verificar antes de cambiar:** evidencia, causa y prueba.
- **Fase respetada:** aquí no se escribe código.
- **Licencias:** no entra código de terceros.
- **Sin secretos.**
- **Español y Markdown.**

Ninguna parte la contradice.
