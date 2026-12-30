# Spec 003 · Revisar y reparar las últimas 30 mejoras

> Fase: Idea · Fecha: 2026-12-29 · Pedido del usuario: «A las últimas 30 mejoras que se han realizado, verifica y repara todos
> los fallos, errores y bugs que pudieran tener».

## Resumen
En pocos días entraron muchas mejoras, hechas por varios agentes (Claude Code, Codex y OpenCode), y casi ninguna se ha probado en el
móvil. El usuario quiere que las últimas 30 se revisen a fondo y que se reparen los fallos que aparezcan, antes de que los encuentre él
al usar la app. Con «fallo» se entiende: algo que no hace lo que la mejora prometía, algo que rompe otra parte que ya funcionaba,
trabajo de más (la app se vuelve lenta, se calienta o gasta batería sin motivo) o un error que impide compilar o instalar el APK.

Ya hubo una primera revisión de los últimos 30 cambios el mismo día (`38ca6f1`, `33a9188`). Esta spec pide una revisión **completa y
ordenada**: cada mejora, comprobada contra lo que prometía, con constancia de qué se revisó y qué se encontró.

## Para quién
- **El usuario**, que usa PyroHorns a diario desde el teléfono y no tiene tiempo de probar cada cambio a mano.
- **Los agentes** que retomen el trabajo después: necesitan saber qué mejoras ya están revisadas y cuáles no.

## Historias de usuario
- Como usuario, quiero que las mejoras recientes funcionen como se prometieron, para no descubrir los fallos usando la app.
- Como usuario, quiero que una mejora nueva no rompa lo que ya funcionaba, para confiar en cada APK nuevo.
- Como usuario, quiero que la app no haga trabajo de más (redibujar, esperar o repetir cosas sin motivo), para que vaya fluida y no
  gaste batería.
- Como usuario, quiero un resumen claro de qué se revisó, qué se arregló y qué solo puede verse en el móvil, para saber qué probar yo.
- Como agente que retoma el trabajo, quiero una lista de las mejoras revisadas con su resultado, para no repetir la revisión.

## Requisitos
- **R1.** Se identifican las 30 mejoras a revisar, con su commit, de qué tratan y si tocan código o solo documentación.
- **R2.** Cada mejora que toca código se revisa contra lo que prometía (su mensaje, su spec o lo anotado en `ESTADO.md`) y queda anotado
  su resultado: «sin fallos», «fallo reparado» o «fallo pendiente de decisión».
- **R3.** Se buscan también los choques entre mejoras: una posterior que cambia o anula el comportamiento de una anterior.
- **R4.** Se busca trabajo de más: pantallas que se redibujan sin motivo, temporizadores que no paran, esperas en fila innecesarias y
  llamadas repetidas a Debian o a la red.
- **R5.** Cada fallo reparado lleva una prueba que falla sin el arreglo y pasa con él, cuando se puede comprobar fuera del teléfono.
- **R6.** Las comprobaciones del proyecto siguen en verde: tipos, todas las pruebas, el paquete de Android y la compilación del APK en
  GitHub.
- **R7.** Lo que no se pueda comprobar fuera del teléfono se dice como «sin probar en el móvil», con qué mirar y dónde.
- **R8.** Un arreglo que cambie lo que el usuario ve o decide (textos, pasos, seguridad o algo que él pidió) se propone antes y espera su
  visto bueno.
- **R9.** Ningún dato real del usuario aparece en pruebas, documentos ni mensajes de commit.

## Criterios de aceptación
- Hay una lista de las 30 mejoras, cada una con su resultado (R1 y R2).
- Cada fallo reparado tiene su causa explicada y su prueba (R5); la prueba falla con el código anterior.
- Tipos, pruebas, paquete de Android y compilación de Android en GitHub en verde (R6).
- `docs/ESTADO.md` resume lo hecho y lo que queda por probar en el móvil (R7), sin pasar de 120 líneas.
- El usuario recibe un resumen corto: cuántas mejoras se revisaron, cuántos fallos se encontraron y repararon, y cuáles esperan su
  decisión.

## Fuera del alcance
- Mejoras nuevas o cambios de diseño que no corrijan un fallo (van a la lista de pendientes).
- Probar en el teléfono: lo hace el usuario al usar la app.
- Reescribir el historial de git.
- Revisar cambios anteriores a los últimos 30, salvo que un fallo de los 30 venga de ahí.

## Aclaraciones (2026-12-30)
Respuesta del usuario: «Todo, tanto 1 y 2».
- **Qué 30 mejoras:** las 30 contadas desde ahora (de `6d6baa5` a `90e76eb`), con la revisión del 29/12 (`38ca6f1` y `33a9188`)
  incluida: esos arreglos también pueden traer fallos.
- **Alcance:** se revisa **todo**, tanto los 18 cambios que tocan la app como los 12 de solo documentación o registro. En estos últimos
  se comprueba que lo escrito sea cierto (estado, commits, APK, pasos), que no lleve datos reales del usuario (R9) y que no contradiga el
  código.
- **Lo ya revisado el 29/12** se vuelve a revisar completo: «todo» incluye lo que la primera revisión dio por bueno.
- **Fallos menores de texto o de aspecto** (respuesta: «1 arreglarlo directamente»): se arreglan directamente, sin esperar visto bueno.
  R8 sigue valiendo para lo que cambie lo que el usuario ve o decide más allá de corregir un error (pasos, seguridad o algo que pidió).
- **APK al terminar** (respuesta: «2 sí»): se descarga a `APK IA/apk/` y se comprueba su huella SHA-256.

## Dudas abiertas
Ninguna.
