# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-11-30 · Claude Sonnet 5.5 en and-code (P54)

## Dónde estamos
- F1, F1.1 y F1.5 cerradas. **Hito en curso: v0.2 «Asistente local fiable»** (`PLAN.md` §5). Después, v0.3.
- Hecho y en el APK: chat local (GGUF), descargas de modelos con versión sin restricciones (P44), asistente y planilla,
  voz sin nube, orbe de cristal color fuego dentro y fuera de la app (asistente del Huawei), segundo plano (P41), vidrio
  satinado sobrio en toda la app (claro y oscuro), Autoprueba con control por accesibilidad y capturas (P45).
- **P47:** solo voces de PyroHorns (davefx, sharvard mujer, daniela); daniela con 4 hilos y lectura por trozos.
- **P48:** whisper con dotprod, fluidez por pantalla, Diagnóstico completo y dictado opcional con Canary, Parakeet y
  Moonshine. Probado en la 170: Parakeet acierta más; Canary es rápido pero escribía horas con letras (ya se entienden);
  ninguno de los tres acierta nombres de contactos (los whisper sí). Medidas: `docs/mediciones.md`.
- **P50:** orbe C, sin recorte en el cuadro de texto y con reparación automática si se queda en blanco. Sin probar (75).
- **P51:** globo en el orbe (dentro y fuera), contactos con cualquier dictado (repaso con whisper base) y respuestas con
  internet más claras. Sin probar (76, 77).
- **P52:** preguntar por la agenda («¿qué tengo mañana?»); el Diagnóstico anota sensores térmicos y topes de la CPU (la
  app no frena por temperatura, solo la anota). Sin probar (78).
- **P53:** Ajustes → «Búsqueda en internet»: «Automática» (por defecto: Gemini si hay clave → Exa → DuckDuckGo →
  Wikipedia), Exa, DuckDuckGo, Gemini, Google oculto (experimental) y abrir Google, con comparador. Sin probar (79).
- **P54:** arreglos tras la 178 (agenda con otras frases, contactos, motivo de Gemini, orbe grande invisible: causa sin
  confirmar). Sin probar.
- **Visores** (fuera del repo, `APK IA/mockups/`): orbe (y `comparar.html`, P50), voces y dictado. Cómo abrirlos: `AGENTS.md`.
- **APK vigente:** `APK IA/apk/PyroHorns-0.1.0-v0.2-p53-prueba.apk` (compilación 178 · `75278fa`), comprobado y firmado, sin probar (75–79).
  Historia de compilaciones: `docs/historial/compilaciones.md`.
- Autoprueba 178 (19:07): 22 bien, 4 fallan: 3, 23, 77 (contactos) y 44. Exa respondió en ≈ 0,5–1 s; Gemini rechazó la
  clave. Sensores: con «grave» (batería 44 °C, chip 60 °C) el tope de la CPU no bajó respecto de estar frío.
- La lentitud de las compilaciones 137–144 era **calor** (37–46 °C), no el diseño.

## Siguiente paso (orden)
1. **Usuario:** instalar el APK nuevo; usar el modo de voz varios turnos (¿se ve el orbe?), preguntar por la agenda y llamar a
   un contacto; revisar la clave de Gemini; Autoprueba, «Guardar» en Diagnóstico y «lee la autoprueba».
2. Decidir qué vías de búsqueda quedan y el dictado por defecto (whisper acierta los contactos). Falta: «cuántos modelos».
3. P44: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, núcleo del motor:** regla de memoria al cargar (con «Cargar de todos modos»), salida restringida, plantillas Jinja,
   tokenizador real. Incluir P39-3 (instrucciones del asistente en la preparación del modelo).
5. M2 (10–20 pruebas en español por modo) y v0.3 (P28-F1 + P30-1, P29-F1, P28-F5).

**Límite de pruebas (M3-c):** máximo 3 bloques que cambien el APK sin probar. **Va 1** (P54; el usuario probó la 178 en parte).

## Pendiente de decisión del usuario
- P53: qué vías se quedan tras probarlas (la de Google oculto va contra sus condiciones).
- Dictado por defecto: ¿Parakeet, o whisper para los contactos? (P48, medidas en `docs/mediciones.md`).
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
