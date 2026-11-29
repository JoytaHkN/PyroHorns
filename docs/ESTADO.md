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
- **Compilación 121** (`a13ab27`, `APK IA/apk/PyroHorns-0.1.0-v0.2-m7-prueba.apk`): Autoprueba del 2026-11-29 con 24 bien y 1
  fallo (`APK IA/diagnosticos/`). Respuesta en directo confirmada. Fallos y esperas → **P39**.
- **Compilación 124** (`1aa9d90`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p39-prueba.apk`): P39. Autoprueba del 2026-11-29 (10:15):
  33 bien, 1 falla (44 con voz sintética; a mano pasa), 26 por probar a mano. `small` entiende «dentista» (≈3× más lento).
  La casilla 26 salió ✓ pero enumera los resultados en línea: el detector (`listsResults`) no lo ve; corregir.
- **Compilación 129** (`224273d`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p40-prueba.apk`): P40 (orbe dentro y fuera de la app) y P41
  (segundo plano), comprobado y firmado; **sin probar** (casillas 64–67 y la Autoprueba).
- **Compilación 131** (`5271cce`): Autoprueba del 2026-11-29 (12:10): 53 bien, 7 fallan (2, 26, 39, 44, 50, 56, 65). P40 probada y
  **PyroHorns funciona como asistente del teléfono** en el Huawei. Arreglados 2, 26, 56 y el aviso de 65.
  **Sin causa: 39, 44, 50 y el resto de 65** (pedir qué se vio y un informe de Diagnóstico).
- **Compilación 137** (`df24230`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p42-prueba.apk`): arreglos de la 131, orbe Fuego y vidrio
  satinado en chat, voz y menú. Comprobado y firmado; **sin probar** (casillas 2, 26, 56, 64, 65, 68).
- **Compilación 139** (`75a2f61`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p43-prueba.apk`): P43 (capturas del 2026-11-29). Sin probar; la 137
  tampoco: probar esta.
- **Compilación 139** probada (Autoprueba 13:26): fluidez 0,4–1,3 % lentas; el orbe grande de fuera no se veía.
- **Compilación 141** (`3fff7ff`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p43b-prueba.apk`): orbe grande, «cabo 1°», esperas y orbe de
  fuera retomable. Comprobado y firmado; sin probar.
- **Compilación 141** probada (Autoprueba 14:16): 54 lenta (16 s hasta la primera palabra; el modelo va a la mitad desde la 137).
- **Compilación 144** (`e395687`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p44-prueba.apk`): orbe en pausa cuando no se ve y descargas (P44).
  Comprobado y firmado; sin probar (54, 69).
- **Compilación 144** probada (Autoprueba 16:16 y rendimiento 19:16 **con térmico crítico y cargando**: no sirven para comparar).
  Orbe grande y descargas funcionan; fallan 26 y 44 (voz sintética).
- **Compilación 146** (`dd44db7`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p42b-prueba.apk`): fondo sobrio, vidrio en toda la app, icono y
  arranque, desplegables y teclado sin voz. Comprobado y firmado; sin probar (68, 70).
- **Compilación 146** probada (Autoprueba 17:44): 22 bien, 1 falla (44, voz sintética). Velocidad normal con el móvil a 36 °C:
  la lentitud de la 137–144 era calor. El orbe del cuadro de texto no se veía.
- **Compilación 150** (`3d4e74e`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p45-prueba.apk`): orbe del cuadro de texto y P45 (control
  automático con capturas). Comprobado y firmado; sin probar (64, 71).
- **Compilación 150** probada (Autoprueba 18:50): 22 bien, 1 falla (44); orbe visible; las capturas de Calendario y marcador
  salieron corridas y la barra superior no se veía en tema claro.
- **Compilación 152** (`71a3057`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p45b-prueba.apk`): esos dos arreglos. Sin probar (71).
- Repo https://github.com/JoytaHkN/PyroHorns · PWA https://joytahkn.github.io/PyroHorns/ · pre-release `v0.1.0-alpha.1`.

## Siguiente paso (orden)
1. ✅ **P31, bloque 1** (`c397791`): M9, M10, M4, M5-b y M8-b. CI en verde; APK comprobado y firmado.
2. ✅ **P37**, y **M7 + Autoprueba (M3-c, P38-c)** implementadas.
3. ✅ **P39 (A)**: whisper `small` opcional, internet sin enumerar y Autoprueba con toda la lista (61 casillas). **Usuario:**
   instalar, descargar la voz grande y pasar la Autoprueba. **Agente:** leer el resultado y seguir con M6 (incluye P39-3).
4. ✅ **P44 descargas** (sin probar). Siguiente de P44: **tipo de voz**, luego imágenes/OCR y generar imágenes.
4b. ✅ **P40 y P41** (decididos 1-a, 2-c + verificar b, 3-b; falta probar): ✅ (i) orbe en la app y Autoprueba más automática (sin probar);
   ✅ (ii) segundo plano (sin probar); ✅ (iii) orbe fuera de la app (sin probar). Después:
5. **M6, núcleo del motor:** regla de memoria al cargar en el chat (con «Cargar de todos modos» cada vez), salida restringida (GBNF/JSON), plantillas Jinja de
   llama.cpp, contexto con el tokenizador real y compactado.
6. **M2:** 10–20 pruebas en español por modo; con los resultados se revisa D1.
7. **v0.3:** P28-F1 + P30-1 (diseño en `PLAN.md`, P28), P29-F1 (SAF) y P28-F5.

**Límite de pruebas (M3-c):** como máximo 3 bloques que cambien el APK sin probar en el móvil. **Va 1** (compilación 150 sin probar). Las
casillas sin probar se hacen antes de empezar v0.3.

## Pendiente de decisión del usuario
- **P35:** «busca en internet» en el chat (rec.).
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
