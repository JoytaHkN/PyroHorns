# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-12-01 · Claude Sonnet 5.5 en and-code (P63)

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
- **P54:** agenda con otras frases, contactos, motivo de Gemini, orbe grande (visible en tus capturas).
- **P55:** Canary y Whisper 190 MB; fuera Wikipedia, Gemini y la ventana oculta de Google; el modelo conoce la fecha, el
  teléfono y la app. **P56:** alarmas directas con su hora; ciudad más cercana (GeoNames, sin internet); perfil en formulario
  con foto; elección de contacto por número; voz por defecto sharvard mujer. Sin probar (79, 80, y las nuevas: 81–83).
- **Prueba en la 187:** la alarma **no** se crea sola: el Reloj de Huawei ignora `SKIP_UI` y pide ✓. Elegida la opción A: el
  control por accesibilidad pulsa ✓ (ver P56; hay que encenderlo). Sin probar (81). «¿Dónde estoy?» fallaba (función asíncrona leída como síncrona) y el
  modelo repetía instrucciones internas; corregido: ahora contesta la app. Sin probar (82).
- **Visores** (fuera del repo, `APK IA/mockups/`): orbe (y `comparar.html`, P50), voces y dictado. Cómo abrirlos: `AGENTS.md`.
- **APK vigente:** `APK IA/apk/PyroHorns-0.1.0-v0.2-p63-prueba.apk` (compilación 209 · `4f7be50`), misma firma, sin probar (89–93).
  Respaldo sin P62 ni P63: `…-p61-prueba.apk` (compilación 205).
  Historia de compilaciones: `docs/historial/compilaciones.md`.
- Autoprueba 191 (23:59, Canary): 21 bien, 5 fallan, las mismas: 3, 23, 24, 44 y 77 (todas de dictado con voz sintética).
- **Probado en la 191:** alarma por voz confirmada sola, dentro de la app y desde el orbe de fuera; elegir contacto por número;
  la ciudad sale. **Fallos (sin corregir, propuestos):** «¿A dónde estoy?» va al modelo e inventa; el país sale como código
  («CL»); el modo de voz envía frases inventadas a partir de 0,3–0,6 s de voz.
- **P57:** formulario de perfil con listas desplegables y formatos automáticos. Sin probar (83).
- **P58:** corregida la lentitud (la hora en la instrucción impedía reutilizar la memoria del modelo), órdenes con rodeos,
  abrir calendario y alarmas, «am/pm», «a dónde estoy», país, frases inventadas y lectura de listas. Sin probar (84, 85).
- **P60:** puntos de control del motor para modelos híbridos (LFM3), voz y dictado precalentados, recorte del silencio en el
  dictado (sin perder palabras cortas) y arreglo del final de las frases leídas. Sin probar (86–88).
- **Autoprueba 201 (P60, Canary):** 72 bien, 7 fallan, 7 sin comprobar (chat en la nube). A mano marcadas ✓, incluidas las
  nuevas (83–88). Sin cierres. 60: **regresión de P58** reproducida («¿Puedes llamar por teléfono?» se toma como orden); sin
  corregir. 43/73/74: Canary pierde la ñ solo con el audio sintético de la voz de Huawei. 3/23/77: ya conocidas. El punto de control de la instrucción se guarda y restaura (154 tokens).
- **Diagnóstico 07:50 (201):** la ñ **no es fallo** (dictado real con Canary: «El niño llega mañana»). LFM3 reutiliza la memoria
  en conversación (439/456 y 476/889; primer token 1,0 s y 7,6 s). **P60 no quitó** `AudioTrack_Buffer_Timeout`. Ante una
  frase mal oída el modelo **recitó datos del perfil** (nombre, correo, teléfono) y se leyeron en voz alta: decidir.
  Android mató la app a las 07:42 en segundo plano (PSS 4,2 GB): regla de memoria de M6. El repaso de nombres suma 1,5–2,3 s
  a frases cortas sin nombres.
- **P61:** correo, teléfono y dirección fuera de todos los modelos (los contesta la app; opción c), corregida la casilla 60 y
  repaso de contactos solo hasta 3 palabras. Sin probar (89, 90).
- **Autoprueba 205 (LFM3):** 21 bien, 6 fallan (3, 23, 43, 73, 74, 77: voz sintética), 59 sin marcar a mano. La 60 pasa.
- **Ruido del motor del auto:** el umbral de voz topa en 0,03 (`THRESHOLD_MAX`) y el ruido lo supera: todo cuenta como voz y la
  escucha no termina sola (11 grabaciones; hay que tocar para cortar). Sin corregir: faltan grabaciones reales para medirlo.
- **P61 en el móvil:** ninguna respuesta del modelo con correo o teléfono; «¿cuál es mi correo y mi número?» (doble) no la
  reconoce la app. Ante «Qué es» el modelo aún recita nombre y apodo.
- **P62:** Autoprueba → «Grabar frases» (la Autoprueba usa esas grabaciones), «guardada como X» al llamar y dos datos a la
  vez. Sin probar (91, 92). **Orbe de fuera visto cortado** (captura del usuario, 08:34: solo un cuarto; el registro decía
  «bien»): causa sin saber, no tocado.
- **Criterios de cierre de v0.2 aprobados** (2026-12-01). **P63:** orbe de fuera más pequeño y arriba (fallaba con
  ventanas flotantes; causa sin confirmar). Sin probar (93).
- **P64 (propuesta, sin código):** orbe de fuera como franja a lo ancho arriba, con efecto de habla (pedido el 2026-12-01).
  Vista previa en `APK IA/mockups/orbe/barra.html` (A cintas fuego, B fuego líquido, C llamas). Elegido A a 85; programado en la rama
  `p64-orbe-franja`, **sin fusionar** (límite M3-c). Sin probar (94).
- La lentitud de las compilaciones 137–144 era **calor** (37–46 °C), no el diseño.

## Siguiente paso (orden)
1. **Usuario:** instalar la compilación de P63, probar 89–93, grabar las frases y pasar la Autoprueba. Con eso, corregir el ruido.
2. Cerrar v0.2; después, **P59-AG-0** (Antigravity: prueba en el móvil).
3. P44: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, núcleo del motor:** regla de memoria al cargar (con «Cargar de todos modos»), salida restringida, plantillas Jinja,
   tokenizador real. Incluir P39-3 (instrucciones del asistente en la preparación del modelo).
5. M2 (10–20 pruebas en español por modo) y v0.3 (P28-F1 + P30-1, P29-F1, P28-F5).

**Límite de pruebas (M3-c):** máximo 3 bloques que cambien el APK sin probar. **Van 3** (P61, P62 y P63): no
añadir más cambios al APK hasta probar.

## Pendiente de decisión del usuario
- Alarmas y eventos que propone el modelo: hoy esperan un toque; ¿se hacen solos también? (se pidió «acceso total»).
- P35 «busca en internet» en el chat · PR #6 (uniwind) · gradle/actions v6 · F27-2 · P17 ·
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
