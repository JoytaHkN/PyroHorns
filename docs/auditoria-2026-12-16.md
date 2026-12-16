# Auditoría del 2026-12-16

Pedida por el usuario: funciones que se repiten o se reparten entre distintos apartados, sin pasar por una API clara; cada
aplicación debe tener su propio lugar si se lo merece. Sigue a `docs/auditoria-2026-12-14.md`. Ya resuelto en esta sesión:
Cuadernos separado de Biblioteca RAG (ambos guardaban sus documentos en `useChat.docs` por `library`; ahora `Doc.scope` los
distingue). Revisado solo con lectura de código; **nada de esto se probó en el teléfono**.

## Clasificación B (mezcla real, pendiente de decisión del usuario): ninguna encontrada

No se encontró ningún caso nuevo donde una pantalla escriba datos de otra función sin pasar por su API, ni donde el usuario
pudiera perder o duplicar información por el cruce. Los dos casos que motivaron esta auditoría, revisados a fondo, resultaron
ser atajos intencionales y ya consistentes (ver abajo, clasificación A).

## Clasificación A (atajo intencional, no tocar sin que se pida)

1. **Torrents → Transmitir.** `toCast()` en `src/app/torrents.tsx` solo se llama al tocar los botones «A la lista de
   reproducción» o «Transmitir» de un torrent ya bajado (líneas 186-187); no hay ninguna llamada automática al terminar la
   descarga. Es el mismo patrón que «Abrir con» de cualquier gestor de archivos, no una mezcla de responsabilidades. Único
   detalle menor: si se toca el botón dos veces se agregan dos entradas (ids con `Date.now()`, sin de-duplicar) — no es pérdida
   de datos, solo una entrada repetida en la lista; no lo arreglé por no ser lo que pidió el usuario.

2. **Escáner → Cuadernos/asignatura.** `toLibrary()` en `src/app/escaner.tsx` (línea 213) llama a `addMaterial(library, …)` de
   `src/lib/materia-import.ts`, que ya internamente pasa `scope: 'notebook'` a `addFiles()` (arreglado en el cambio de Cuadernos
   de esta misma sesión). El texto escaneado entra como fuente de un Cuaderno, nunca como biblioteca RAG de «Mis documentos».
   Ya es consistente; no hace falta tocarlo.

3. **Escáner ↔ Firmas y huellas.** `src/app/escaner.tsx` usa `store/sellos` para pegar una firma guardada sobre una página
   escaneada. Es el uso documentado desde el 2026-12-15 («Escáner → Resultado → ✍ Firmar»): Firmas y huellas sigue siendo su
   propio apartado (crea y guarda las firmas), Escáner solo las consume para pegarlas. Correcto como está.

4. **Torrents ↔ su propio navegador** (`src/components/torrents/navegador.tsx`) y **Materia Drive ↔ `materia-sync`/`materia-auto`**:
   son la capa interna de la misma función, no un cruce entre apartados distintos.

## Barrido sin hallazgos

Se revisaron cruces de imports entre los pares que el usuario podría esperar mezclados y no se encontró ninguno:
Finanzas↔Notas, Agenda↔Notas (más allá de que ambas rutas —`/agenda`— son la misma pantalla de Notas, no un cruce),
Supervivencia↔Materia, Habilidades↔Modos, Artefactos↔Taller, Conectores↔Nubes. Cada uno importa solo su propio store.

## Nota de entorno (no es un bug de código)

Al verificar, `sh scripts/sync-build.sh` falló dos veces seguidas por un problema de la caché compartida de
`/workspace/pyrohorns-build` (un `rm` que no pudo borrar `ggml/src` por «Directory not empty», y después errores de módulo
`@pyrohorns/llama` no encontrado) — es el síntoma de PRoot descrito en `AGENTS.md` («si `npm ci` falla con EPERM…, mueve
`node_modules` a la papelera y repite»), probablemente por otra operación corriendo en paralelo sobre la misma caché. No es
un problema de este archivo de auditoría (no se tocó código de producción) ni de los cambios de Cuadernos/descargas de esta
sesión, que ya habían quedado en verde antes de esta vuelta.
