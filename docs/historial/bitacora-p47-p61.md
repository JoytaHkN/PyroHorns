# Bitácora P47–P61 (movida de ESTADO.md el 2026-12-01)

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
