# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-11-30 · Claude Opus 5.5 en and-code (P47 corregido y P48)

## Dónde estamos
- F1, F1.1 y F1.5 cerradas. **Hito en curso: v0.2 «Asistente local fiable»** (`PLAN.md` §5). Después, v0.3.
- Hecho y en el APK: chat local (GGUF), descargas de modelos con versión sin restricciones (P44), asistente y planilla,
  voz sin nube, orbe de cristal color fuego dentro y fuera de la app (asistente del Huawei), segundo plano (P41), vidrio
  satinado sobrio en toda la app (claro y oscuro), Autoprueba con control por accesibilidad y capturas (P45).
- **P47, voces dentro de la app:** quedan davefx (incluida), sharvard mujer y daniela, en variante normal (la fp16 no cargaba).
- **P48:** whisper rápido (dotprod/fp16, elegido por la CPU), sin tirón de la lista de voces al abrir Ajustes, fluidez por
  pantalla y Diagnóstico completo (límites amplios hasta la v1). Sin probar (casillas 68, 72, 73).
- **P48, ampliación:** Canary, Parakeet y Moonshine como descarga opcional («Modelo de dictado»); en el código, sin compilar.
- **Visores** (fuera del repo, `APK IA/mockups/`): orbe (y `comparar.html`, P50), voces y dictado. Cómo abrirlos: `AGENTS.md`.
- **APK vigente:** `APK IA/apk/PyroHorns-0.1.0-v0.2-p48-prueba.apk` (compilación 167 · `637e7c1`, 106 MB), comprobado y firmado, sin probar (68, 72, 73).
  Historia de compilaciones: `docs/historial/compilaciones.md`.
- Autoprueba 164 (02:36): 19 bien, 6 fallan. **La voz propia no carga** (paquetes fp16 mal convertidos, `PLAN.md` P47).
  Dictado `small` 4,6–9,3 s y 16,7 s en el modo de voz (térmico 2): es la demora del orbe (P48). Fallan también 6, 26, 44,
  63 (5/7 palabras) y 64 (una medida del orbe).
- La lentitud de las compilaciones 137–144 era **calor** (37–46 °C), no el diseño.

## Siguiente paso (orden)
1. **Usuario:** instalar el APK con los modelos de dictado (o el `v0.2-p48`), probar 68, 72, 73 y 74, recorrer Ajustes y
   otras pantallas, pasar la Autoprueba y «lee la autoprueba». Elegir orbe en `mockups/orbe/comparar.html` (P50).
2. Ajustar según el informe. Falta: orbe grande y «cuántos modelos tengo». P49 (ajustes de voz como and-code): planificación futura.
3. P44: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, núcleo del motor:** regla de memoria al cargar (con «Cargar de todos modos»), salida restringida, plantillas Jinja,
   tokenizador real. Incluir P39-3 (instrucciones del asistente en la preparación del modelo).
5. M2 (10–20 pruebas en español por modo) y v0.3 (P28-F1 + P30-1, P29-F1, P28-F5).

**Límite de pruebas (M3-c):** máximo 3 bloques que cambien el APK sin probar. **Límite superado: van 4** (tipo de voz; voces; P48; modelos de dictado), los dos últimos por decisión del usuario del 2026-11-30. No empezar otro bloque sin probar.

## Pendiente de decisión del usuario
- P50: qué orbe llevar a la app (A, B o C en `mockups/orbe/comparar.html`).
- P35 «busca en internet» en el chat · PR #6 (uniwind) · gradle/actions v6 · criterios de aceptación de v0.2 · F27-2 · P17 ·
  P1–P12 (detalle en `PLAN.md`). «Ingreso por voz» de Android (dictar en otras apps): función nueva sin decidir.

## Avisos para el agente
- El 2026-11-29 hubo **dos sesiones a la vez** sobre este repo: revisar `git status`, `git log` y procesos antes de editar.
- Las capturas de `APK IA/diagnosticos/capturas-*` pueden llevar el historial de llamadas y nombres: leer solo lo necesario,
  no repetir datos personales y nada de ello al repositorio.
- El usuario escribe a menudo dictando; confirmar decisiones ambiguas.

## Abierto (sin decisión)
- F-Droid no admite la biblioteca de voz precompilada: antes de publicar allí hay que compilarla desde el código.
- Sin comprobar: los modelos de dictado y los GGUF de la carpeta de la app podrían exceder la copia de seguridad de Android (S8).
- 26 falla a veces: el modelo enumera los resultados. 40 mezcla a veces chino o inglés.
- Android cerró la app con 5,4 GB de RAM (2026-11-28 17:59). Es el caso de la regla de memoria de M6.
- Nemotron 3 Nano 4B: una respuesta pareció colgada (causa sin confirmar); su plantilla de razonamiento no coincide con la de
  la app. Pasa a M6.
- Qwen3 respondió en portugués con Profundo apagado; LFM3 mezcla a veces su razonamiento en la respuesta.
- Fórmulas `$…$` en crudo; ≈ 11 s de la carga de Nemotron que no son lectura.
- NVIDIA bloqueó el acceso a la API de la cuenta; alternativa: OpenRouter.
- Dory (parche propio) sin probar en el móvil.
- Compilación 152: Android cerró la app estando visible (19:35, PSS 3,2 GB). Entra en la regla de memoria de M6.
- 44 con voz sintética sigue fallando (falta saber qué oye; a mano sí funcionó con otras frases).
- MiniCPM-V «sin restricciones» responde con errores de español; no sirve para conversar.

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
