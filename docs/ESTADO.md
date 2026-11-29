# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-11-29 · Claude Sonnet 5.5 en and-code

## Dónde estamos
- **F1, F1.1 y F1.5 cerradas.** Acta de F1.5 en `PLAN.md` §5: motor propio (`modules/pyrohorns-llama`, llama.cpp
  `dc33e61`), sin llama.rn.
- **Hito en curso: v0.2 «Asistente local fiable»** (`PLAN.md` §5). Después, v0.3 «Notas y archivos».
- En la app: chat local con 12+ modelos GGUF, memoria de conversación, internet (DuckDuckGo, botón), agente en la
  nube, asistente (notas, tareas, calendario, alarmas), planilla de intenciones y voz sin nube (whisper.cpp).
- **P31 aprobada el 2026-11-26** («todo lo recomendado» y **M8-b**).
- **Probado en el móvil (2026-11-28):** compilación 97 (`c397791`), `APK IA/apk/PyroHorns-0.1.0-v0.2-p31-prueba.apk`. Resultado en
  `docs/pruebas-movil.md`; los fallos son **P32** (`PLAN.md` §7).
- Fusionados los parches #15, #16 y #17 (`0add510`). Solo queda abierto #6.
- **Compilación 105** (P32 y P33): instalada y usada el 2026-11-28 (menú, selector de la nube e informe). Casillas 21–34 sin
  resultado detallado.
- **Compilación 108** (modo de voz) probada el 2026-11-29: de ahí sale **P35** (dictado, espacio del chat y voz).
- **Compilación 115** (`80f8d63`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p36-prueba.apk`) probada: informe completo en
  `APK IA/diagnosticos/`. De ahí sale **P37** (la respuesta no llega en directo, entre otros). Casillas 43–50 y 52 sin resultado.
- **APK para probar:** `APK IA/apk/PyroHorns-0.1.0-v0.2-p37-prueba.apk` (+ `.sha256`): compilación 118, `d14c2a2`, con P37.
  CI en verde y contenido comprobado; **sin probar en el móvil**.
- Repo https://github.com/JoytaHkN/PyroHorns · PWA https://joytahkn.github.io/PyroHorns/ · pre-release `v0.1.0-alpha.1`.

## Siguiente paso (orden)
1. ✅ **P31, bloque 1** (`c397791`): M9, M10, M4, M5-b y M8-b. CI en verde; APK comprobado y firmado.
2. **P37 implementada.** **Usuario:** recorrer `docs/guion-prueba.md` (cubre las casillas pendientes).
3. **M7 + Autoprueba (M3-c):** probar la migración de la base desde cada versión y copiarla antes de migrar; pantalla
   «Autoprueba» en Ajustes.
4. **M6, núcleo del motor:** regla de memoria al cargar en el chat (con «Cargar de todos modos» cada vez), salida restringida (GBNF/JSON), plantillas Jinja de
   llama.cpp, contexto con el tokenizador real y compactado.
5. **M2:** 10–20 pruebas en español por modo; con los resultados se revisa D1.
6. **v0.3:** P28-F1 + P30-1 (diseño en `PLAN.md`, P28), P29-F1 (SAF) y P28-F5.

**Límite de pruebas (M3-c):** como máximo 3 bloques que cambien el APK sin probar en el móvil. **Va 1 de 3** (P37). Las
casillas sin probar se hacen antes de empezar v0.3.

## Pendiente de decisión del usuario
- **P38:** ¿la Autoprueba ejecuta también las frases del guion en simulación? (opción c, recomendada).
- **P35:** «busca en internet» en el chat (rec.); whisper `small` espera a la medida de P36.
- **PR #6 (uniwind 1.14):** CI en verde; afecta a los estilos. Recomendación: después de los arreglos de P32.
- **gradle/actions v6:** su caché es propietaria y exige aceptar los términos de Gradle. Se usa la v5.
- **Criterios de aceptación de v0.2** (propuestos en `PLAN.md` §5).
- **F27-2:** mejorar la planilla con lo aprendido de MASSIVE (hoy acierta el 8,7 %). Recomendación: sí.
- **P17 (Método Brasa):** orden de piezas, seguridad de la memoria guardada y si se descarga LFM2.5-8B-A1B.
- Diseño e interacción P1–P12 (`PLAN.md` §7).

## Abierto (sin decisión)
- Android cerró la app con 5,4 GB de RAM (2026-11-28 17:59). Es el caso de la regla de memoria de M6.
- Nemotron 3 Nano 4B: una respuesta pareció colgada (causa sin confirmar); su plantilla de razonamiento no coincide con la de
  la app. Pasa a M6.
- Qwen3 respondió en portugués con Profundo apagado; LFM3 mezcla a veces su razonamiento en la respuesta.
- Fórmulas `$…$` en crudo; ≈ 11 s de la carga de Nemotron que no son lectura.
- NVIDIA bloqueó el acceso a la API de la cuenta; alternativa: OpenRouter.
- Dory (parche propio) sin probar en el móvil.

## Entorno y claves
- Verificar: `sh scripts/sync-build.sh`. APK: solo en GitHub Actions.
- APK de prueba en `APK IA/apk/`; modelos GGUF en `APK IA/`; datos en `APK IA/datasets/` (fuera del repo).
- Clave de prelanzamiento en `APK IA/firma-prelanzamiento/` (fuera del repo).

## Prompt para retomar en otro agente
> Trabaja en /sdcard/IA/Proyectos/APK IA/PyroHorns. Lee AGENTS.md, docs/ESTADO.md, PLAN.md y
> docs/CONTINUIDAD.md; revisa `git log --oneline -10`, `git status` y `gh run list --limit 4`, y continúa
> con el siguiente paso de docs/ESTADO.md. No des por cerrado lo que esté pendiente de decisión o de
> validar en CI/móvil; al cerrar cada bloque actualiza ESTADO.md (y PLAN.md si cambia el alcance), pasa
> `sh scripts/sync-build.sh`, haz commit en español y push. Responde en español.
