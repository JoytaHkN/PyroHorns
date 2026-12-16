# Compilaciones probadas (historia movida de ESTADO.md el 2026-11-29)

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
- **Compilación 157** (`40751ac`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p44voz-prueba.apk`): tipo de voz (P44). Comprobado y firmado; sin probar (72).
- **Compilación 157** probada (Autoprueba 22:55): 22 bien, 1 falla (44); las 3 voces suenan igual (72).
- **Compilación 159** (`5c0a38c`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p44red-prueba.apk`): voces de red, motor de voz visible y comparación de audio. Comprobado y firmado; sin probar (72).
- **Compilación 159** probada (Autoprueba 23:28 y 23:53): el informe del motor falló una vez; con RHVoice, 22 bien y 3 fallan.
- **Compilación 161** (`4b4bf73`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p44motor-prueba.apk`): informe del motor de voz que no se cae. Comprobado y firmado; sin probar.
- **Compilación 163** (`c4d25f8`): voces dentro de la app (P47). Compiló y se comprobó, pero no se entregó: leía el texto entero de una vez.
- **Compilación 164** (`c223fb1`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p47voces-prueba.apk`, 75 MB): P47 leyendo por frases. Comprobado y firmado; sin probar (72).
- **Compilación 167** (`637e7c1`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p48-prueba.apk`, 106 MB): voces davefx, sharvard mujer y daniela; whisper rápido; fluidez por pantalla; Diagnóstico completo. Comprobado y firmado; sin probar.
- **Compilación 170** (`10e9634`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p48b-prueba.apk`, 107 MB): lo de la 167 más Canary, Parakeet y Moonshine como dictado opcional. Comprobado y firmado; sin probar.
- **Compilación 170** probada (Autoprueba 09:32): 22 bien, 5 fallan (todas por dictar con Canary). Medidas en `docs/mediciones.md`.
- **Compilación 173** (`041dcbf`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p50-prueba.apk`, 107 MB): solo voces propias, daniela con 4 hilos y por trozos, orbe C sin recorte y que se repara solo, horas con letras. Comprobado y firmado; sin probar.
- **Compilación 173** probada (Autoprueba 13:41): 22 bien, 3 fallan (3, 23, 44).
- **Compilación 175** (`521cfbd`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p51-prueba.apk`): internet en los orbes, contactos con cualquier dictado y respuestas con internet más claras. Comprobado y firmado; sin probar.
- **Compilación 176** (`4c2d203`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p52-prueba.apk`): preguntar por la agenda y sensores térmicos. Comprobado y firmado; sin probar.
- **Compilación 178** (`75278fa`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p53-prueba.apk`): búsqueda en un solo lado (Automática, Exa, DuckDuckGo, Gemini, Google en la app y en el navegador) con comparador. Comprobado y firmado; sin probar.
- **Compilación 178** probada (Autoprueba 19:07): 22 bien, 4 fallan; orbe grande invisible en el modo de voz.
- **Compilación 180** (`263216c`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p54-prueba.apk`): arreglos de P54. Comprobado y firmado; sin probar.
- **Compilación 185** (`ac24814`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p55-prueba.apk`): Canary por defecto, ubicación aproximada al preguntar, perfil cifrado y sin Wikipedia ni Gemini. Comprobado y firmado; sin probar. (La 183 falló en Kotlin.)
- **Compilación 187** (`72a28ee`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p56-prueba.apk`): alarmas directas, ciudad más cercana, perfil con formulario y foto, elección por número, voz sharvard y Canary por defecto. Comprobado y firmado; sin probar.
- **Compilación 191** (`868cdc5`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p56a-prueba.apk`): «¿dónde estoy?» lo contesta la app, contactos numerados y la alarma se confirma pulsando ✓ por accesibilidad. Comprobado y firmado; sin probar.
- **Compilación 195** (`11b787b`, `APK IA/apk/PyroHorns-0.1.0-v0.2-p57-prueba.apk`): formulario de perfil con listas y formatos automáticos. Comprobado y firmado; sin probar. La anterior falló porque GeoNames cambió su archivo: desde `90f1ecb` se usa una copia fija publicada en `datos-geonames-2026-12-01`.
- Repo https://github.com/JoytaHkN/PyroHorns · PWA https://joytahkn.github.io/PyroHorns/ · pre-release `v0.1.0-alpha.1`.

- **Compilación 198** (`b64f724`, `…v0.2-p58-prueba.apk`): P58. Descargada el 2026-12-01; misma firma; sin probar.
- **Compilación 201** (`45ffa78`, `…v0.2-p60-prueba.apk`): P60. Misma firma; sin probar.
- **Compilación 205** (`53676ca`, `…v0.2-p61-prueba.apk`): P61. Misma firma; sin probar.
- **Compilación 209** (`4f7be50`, `…v0.2-p63-prueba.apk`): P62 y P63. Misma firma; sin probar.
- **Compilación 212** (`7413856`, rama `p64-orbe-franja`, `…v0.2-p64-prueba.apk`): P64. Misma firma; comprobado que lleva la franja; sin probar ni fusionar.
- **Compilación 216** (`4c1a516`, `…v0.2-p65-prueba.apk`): P62–P65. Misma firma; sin probar.
- **Compilación 218** (`5c71a16`, `…v0.2-p66-prueba.apk`): P66 (regla de memoria, depuración). Misma firma; sin probar.
- **Compilación 220** (`2c5c998`, `…v0.2-p67-prueba.apk`): P67 (parecido en las pruebas de contacto). Misma firma; sin probar.
- **Compilación 222** (`e622d26`, `…v0.2-p68-prueba.apk`): P68 (nombre dictado contra lo escrito; marcas a mano conservadas). Misma firma; sin probar.
- **Compilación 225** (`b87c8bb`, `…v0.2-p69-prueba.apk`): P69 (pendientes prioritarios). Misma firma; sin probar.
- **Compilación 227** (`80ed89c`, `…v0.2-p70-prueba.apk`): P70 (latido en el diagnóstico). Misma firma; sin probar.
- **Compilación 229** (`72ee748`, `…v0.2-p71-prueba.apk`): P71 (todo lo sin marcar, en pendientes prioritarios). Misma firma; sin probar.
- **Compilación 231** (`7ecd85d`, `…v0.2-p72-prueba.apk`): P72 (Autoprueba rápida). Misma firma; sin probar.
- **Compilación 234** (`da4e19f`, `…v0.3-p73-prueba.apk`): P73 (notas propias, v0.3). Misma firma; sin probar.
- **Compilación 236** (`0551f17`, `…v0.3-p74-prueba.apk`): P74 (v0.3 completa: archivos, compartir y apps predeterminadas). Misma firma; sin probar.
- **Compilación 241** (`d5b3337`, `…v0.3-p77-prueba.apk`, 109 252 850 B, SHA-256 `63cc7e5b…d9b0`): P75 + P76 + P77 (visión: V1 `libmtmd`, V2 imagen en el chat, Archivos y Compartir, V3 «Texto»; Autoprueba `vision`). Misma firma (`5590ca16…`); sin probar. Necesita el `mmproj` en `APK IA/` (ya copiados).
- **Compilación ≥245** (`4e74c4a`, `…v0.3-p78-prueba.apk`, SHA-256 `fc02e718…c8a2`): P78 (write asíncrono → 99; «Detener» en visión; imagen compartida al chat visible; foto reducida a 896 px; prueba `vision` en la rápida). Misma firma (`5590ca16…`); sin probar.
- **Compilación ≥247** (`def5c76`, `…v0.3-p79-prueba.apk`, SHA-256 `5a788193…a80d`): P79 (fallos a mano en prioritarios; vidrio más premium y accesos rápidos en Ajustes). Misma firma (`5590ca16…`); sin probar.
- **Compilación ≥250** (`fa64e0e`, `…v0.3-p80-prueba.apk`, SHA-256 `514c510d…`): P80 (vidrio B claro / D oscuro; complemento de visión liberado tras cada imagen). Misma firma; sin probar.
- **Compilación ≥253** (`5aa66ff`, `…v0.3-p81-prueba.apk`, SHA-256 `e5083b80…`): P81 (iconos de color, sin duplicados en Ajustes, cristal claro más translúcido). Misma firma; sin probar.
- **Compilación ≥254** (`daf249e`, `…v0.3-p82-prueba.apk`, SHA-256 `2892f13d…`): P82 (modelos de imágenes aparte; guion de dictado). Misma firma; sin probar.
- **Compilación 260** (`2c72a44`, `…v0.3-p87-prueba.apk`, SHA-256 `615d30f4…`): P87 (fuente Sora; casilla 104). Misma firma; sin probar.
- **Compilación ≥261** (`9e78ab7`, `…v0.3-p88-prueba.apk`, SHA-256 `4a9e6a1c…`): P88 (contactos con parte del nombre; 26 responde sobre el tema). Misma firma; sin probar.
- **Compilación ≥265** (`06e755e`, `…v0.3-p89-prueba.apk`, SHA-256 `f38d85b1…`): P89 (intro, iconos de color, acciones del modelo solas con Deshacer, abrir el evento, </think>, Describir/Transcribir). Misma firma; sin probar.
- **Compilación ≥267** (`81885ed`, `…v0.3-p90-prueba.apk`, SHA-256 `2cdb5f70…`): P89 + P90 (menos núcleos con calor; descarga el modelo tras 5 min sin usar). Misma firma; sin probar.
- **Compilación ≥271** (`3f622d1`, `…v0.3-p92-prueba.apk`, SHA-256 `dc703f1a…`): P91 + P84 + P92 (iconos 3D, Agente desplegable, logos o iniciales, ideas del día, un solo arranque, copia de Android con base y sobre). Misma firma; sin probar.
- **Compilación ≥272** (`7d5cc8c`, `…v0.3-m6-prueba.apk`, SHA-256 `781225cd…`): P92 + M6-1 (plantilla Jinja de cada modelo) + M6-2 (gramática de acciones). Misma firma; sin probar.
- **Compilación ≥276** (`289555c`, `…v0.3-p93-prueba.apk`, SHA-256 `f5a810cc…`): M6-1/M6-2 + P93 (acciones en JSON, gramática con cualquier bloque, razonamiento de Gemma 4). Misma firma; sin probar.
- **Compilación ≥279** (`7c7a178`, `…v0.3-p96-prueba.apk`, SHA-256 `7ceeb5f6…`): P93 + P95 + P70 + P96 (normalizador de órdenes, segundo plano, aprendizaje). Misma firma; sin probar.
- **Compilación ≥285** (`11d437a`, `…v0.3-p85-prueba.apk`, SHA-256 `7cfc4737…`): P96, P97, P98, P94 (VPN), P85 (generar imágenes), P9/P10. Misma firma; sin probar.
- **Compilación ≥300** (`8c25d9b`, `…v0.3-p99-prueba.apk`, SHA-256 `1ab08e09…`): P85 a+b+c (DreamShaper 8 LCM, LCM-LoRA, traducción, prueba de imágenes), 68 arreglada y P99 (Autoprueba guiada). Misma firma; sin probar.
- **Compilación ≥302** (`a66ccac`, `…v0.3-p100-prueba.apk`, SHA-256 `a0a7757d…`): P99 (Autoprueba guiada) + depuración (imágenes fuera de la copia, ideas con tiempo límite, permiso de notificaciones de la VPN). Misma firma; sin probar.
- **Compilación ≥304** (`020ad2c`, `…v0.3-p101-prueba.apk`, SHA-256 `bc915fc6…`): arregla la «Prueba de imágenes» (no podía crear la carpeta en APK IA; ahora guarda el PNG y el informe por código nativo, con informe parcial tras cada modelo). Misma firma; sin probar.
- **Compilación ≥305** (`b3eff52`, `…v0.3-p102-prueba.apk`, SHA-256 `06ada437…`): imágenes en la galería y ampliables, «@dibuja», elegir generador y complementos de visión descargables en la app (casilla 116). Misma firma; sin probar.
- **Compilación ≥306** (`a3ba57a`, `…v0.3-p103-prueba.apk`, SHA-256 `33428920…`, anterior): lo de la 305 más velocidad de imágenes (CFG 1 en LCM y decodificador TAESD). Misma firma; sin probar.
- **Compilación ≥312** (`d93a99f`, `…v0.3-p104-prueba.apk`, SHA-256 `c312a304…`, anterior; su archivo se reemplazó por el p105): sin Autoprueba (alarmas por accesibilidad en Ajustes), «léeme la página» y «¿puedes llamar?». Misma firma; sin probar.
- **Compilación ≥313** (`4def37c`, `…v0.3-p105-prueba.apk`, SHA-256 `190a5d55…`, anterior): imágenes fieles a lo pedido y atención flash, respuestas largas más fluidas, nombre sin repetir. Misma firma; sin probar.
- **Compilación ≥318** (`d779458`, `…v0.3-p106-prueba.apk`, SHA-256 `27bc4d6c…`, anterior): las imágenes nunca se dibujan en español (traductor de reserva si el modelo no cabe), sin atención flash, Nemotron Bolt sin razonamiento con Profundo apagado. Misma firma; sin probar.
- **Compilación ≥320** (`a2b9948`, `…v0.3-p107-prueba.apk`, SHA-256 `56930ce4…`, anterior): sin Stable Diffusion 1.5; queda DreamShaper 8 LCM. Misma firma; sin probar.
- **Compilación ≥323** (`4d01bea`, `…v0.3-p108-prueba.apk`, SHA-256 `c9d96094…`, anterior): Realistic Vision, AnimeMix y SDXS (descargables, elegibles desde «@») y alias de contactos. Misma firma; sin probar.
- **Compilación ≥326** (`85cd077`, `…v0.3-p109-prueba.apk`, SHA-256 `d4a66e39…`, anterior): conversaciones largas sin releer el historial en cada turno y fórmulas legibles. Misma firma; sin probar.
- **Compilación ≥328** (`64a348f`, `…v0.3-p110-prueba.apk`, SHA-256 `fda089ed…`, anterior): accesibilidad solo para confirmar alarmas y medida de fluidez repuesta. Misma firma; sin probar.
- **Compilación ≥331** (`e15a7dc`, `…v0.3-p111-prueba.apk`, SHA-256 `2d474670…`, anterior): v1 etapa 1 (instrucciones por modo, editar y reenviar, resumen de chats largos, aviso de Red Cyber). Esquema v11. Misma firma; sin probar.
- **Compilación ≥333** (`7b767de`, `…v0.3-p112-prueba.apk`, SHA-256 `dee25a2b…`, anterior): v1 etapa 2 (herramientas del agente con permisos, deshacer y S15). Esquema v12. Misma firma; sin probar.
- **Compilación ≥336** (`4479e99`, `…v0.3-p113-prueba.apk`, SHA-256 `d0841e1b…`, anterior): v1 etapa 3 (Mis documentos con búsqueda por significado). Esquema v13. Misma firma; sin probar.
- **Compilación ≥339** (`7cccb8d`, `…v0.3-p114-prueba.apk`, SHA-256 `36e04293…`, anterior): v1 etapa 4a (Alpine y terminal). Comprobado: proot y librerías idénticos dentro del APK. Misma firma; sin probar.
- **Compilación ≥341** (`35d58c0`, `…v0.3-p115-prueba.apk`, SHA-256 `7bc7b84a…`, anterior): v1 etapa 4b (el agente ejecuta en Alpine; «Enviar a la terminal»). Misma firma; sin probar.
- **Compilación ≥343** (`0e0e65d`, `…v0.3-p116-prueba.apk`, SHA-256 `a3654650…`, anterior): «crea X.py» y «ejecútalo» los hace la app; ofrece encender las herramientas. Misma firma; sin probar.
- **Compilación ≥345** (`b5d10d8`, `…v0.3-p117-prueba.apk`, SHA-256 `74a0add3…`, anterior): la regla de memoria cuenta el complemento de visión. Misma firma; sin probar.
- **Compilación ≥347** (`862ad3f`, `…v0.3-p118-prueba.apk`, SHA-256 `db250dcf…`, anterior): v1 etapa 4c (Termux, Debian, Ubuntu). Misma firma; sin probar.
- **Compilación ≥349** (`940b3a2`, `…v0.3-p119-prueba.apk`, SHA-256 `04ab1e23…`, anterior): Termux corregido y terminal en ventana flotante. Misma firma; sin probar.
- **Compilación ≥351** (`f0dc360`, `…v0.3-p120-prueba.apk`, SHA-256 `c7f6499e…`, anterior): nube como agente, botón «Claude Code», arreglo de «@dibuja naruto» y freno de contenido. Misma firma; sin probar.
- **Compilación ≥357** (`f04b412`, `…v0.3-p121-prueba.apk`, SHA-256 `49470a8a…`, anterior): «Taller» (Claude Code por proyecto), terminal con barra fija, tareas con aviso y repos de and-code. Misma firma; sin probar.
- **Compilación ≥359** (`6e5da26`, `…v0.3-p122-prueba.apk`, SHA-256 `49129831…`, anterior): chat del Taller con aprobaciones, kit de herramientas y sin Ubuntu. Misma firma; sin probar.
- **Compilación ≥361** (`99877b9`, `…v0.3-p123-prueba.apk`, SHA-256 `b14eca57…`, anterior): sin Termux (quedan Alpine y Debian). Misma firma; sin probar.
- **Compilación ≥364** (`be15147`, `…v0.3-p124-prueba.apk`, SHA-256 `7ce64a11…`, anterior): Programación usa Qwen3 1.7B sin restricciones. Misma firma; sin probar.
- **Compilación ≥367** (`159cd14`, `…v0.3-p125-prueba.apk`, SHA-256 `f64dd0f2…`, anterior): bibliotecas de documentos y proyectos de GitHub en el Taller. Misma firma; sin probar.
- **Compilación ≥369** (`6696fea`, `…v0.3-p126-prueba.apk`, SHA-256 `6e0d8d5d…`, anterior): avance visible al clonar y subir. Misma firma; sin probar.
- **Compilación ≥373** (`5be07f3`, `…v0.3-p127-prueba.apk`, SHA-256 `78b324e0…`, anterior): diseño A, enlaces S11, habilidades, Codex y OpenCode. Misma firma; sin probar.
- **Compilación ≥375** (`2a569e5`, `…v0.3-p128-prueba.apk`, SHA-256 `93cf4899…`, anterior): gesto «atrás». Misma firma; sin probar.
- **Compilación ≥377** (`8133415`, `…v0.3-p129-prueba.apk`, SHA-256 `caa2d52f…`, anterior): Antigravity en el Taller. Misma firma; sin probar.
- **Compilación de `8133415`** (`…v0.3-p129-prueba.apk`, SHA-256 `caa2d52f…`, anterior): Antigravity en el Taller. Misma firma; sin probar.
- **Compilación de `b83f217`** (`…v0.3-p130-prueba.apk`, SHA-256 `bf0f890e…`, anterior): Bouncy Castle 1.87. Misma firma; sin probar.
- **Compilación ≥382** (`3acb2e3`, `…v0.3-p131-prueba.apk`, SHA-256 `20c25192…`, anterior): PDF escaneados con reconocimiento de texto. Misma firma; sin probar.
- **Compilación ≥384** (`55c9bc4`, `…v0.3-p132-prueba.apk`, SHA-256 `ab231f2b…`, anterior): asistente «Crear biblioteca». Misma firma; sin probar.
- **Compilación ≥387** (`5e917a3`, `…v0.3-p133-prueba.apk`, SHA-256 `0152b597…`, anterior): progreso global de descargas, selector con Drive, adjuntos, cámara y vista previa del Taller. Misma firma; sin probar.
- **Compilación ≥389** (`6f3d239`, `…v0.3-p134-prueba.apk`, SHA-256 `409f4879…`, anterior): opciones sobre la marcha y dictado en el chat del Taller. Misma firma; sin probar.
- **Compilación ≥390** (`2db637b`, `…v0.3-p135-prueba.apk`, SHA-256 `503ecac9…`, anterior): lupa en los chats. Misma firma; sin probar.
- **Compilación ≥391** (`92c6f95`, `…v0.3-p136-prueba.apk`, SHA-256 `58611ad7…`, anterior): lista de espera, bibliotecas a elegir, auditoría en el Taller y menú A+. Misma firma; sin probar.
- **Compilación ≥394** (`dbdb712`, `…v0.3-p137-prueba.apk`, SHA-256 `524a54b4…`, anterior): apartado Idiomas. Misma firma; sin probar.
- **Compilación ≥406** (`c383c01`, `…v0.3-p138-prueba.apk`, SHA-256 `5fa0c38d…`, anterior): auditoría de apps y APK, Modelo 3D, Nubes, tablero y subpáginas, tablets, transcribir audio y laboratorios. Misma firma; sin probar.
- **Compilación ≥410** (`ec43fd6`, `…v0.3-p139-prueba.apk`, SHA-256 `71b0f629…`, anterior): material de estudio abierto y lecciones de Conmutación de Redes y TI. Misma firma; sin probar.
- **Compilación ≥415** (`58c7141`, `…v0.3-p140-prueba.apk`, SHA-256 `d3eec562…`, anterior): inglés escrito y rutina de 30 min, calendario propio, material por asignatura y transcribir lo compartido. Misma firma; sin probar.
- **Compilación ≥417** (`4228a89`, `…v0.3-p141-prueba.apk`, SHA-256 `bc66470a…`, anterior): abrir Packet Tracer (.pkt/.pka) en el material. Misma firma; sin probar.
- **Compilación ≥428** (`563be48`, `…v0.3-p142-prueba.apk`, SHA-256 `4ea9b7df…`, anterior): respuestas completas (Estudio, Modelo 3D, resúmenes), Claude en la nube, orbe pequeño, temas, carpeta de modelos, habilidades enteras, idiomas en clases. Misma firma; sin probar.
- **Compilación ≥435** (`1f8c816`, `…v0.3-p435-prueba.apk`, SHA-256 `758e2b7c…`, anterior): Transmitir, Cuadernos, Supervivencia, Finanzas, Habilidades, Artefactos, Conectores y Mi PC. Misma firma; sin probar. La variante x86_64 para Kubuntu (flujo «Android PC») compiló del mismo commit.
- **Compilación ≥441** (`4742da1`, `…v0.3-p441-prueba.apk`, SHA-256 `72c559ce…`, anterior): Finanzas con avisos automáticos (notificaciones e IMAP); leer mientras responde; traducción bajo el original; 3D corregido; artefactos ajustados; mapa mental. Misma firma; sin probar.
- **Compilación ≥445** (`b025f35`, `…v0.3-p445-prueba.apk`, SHA-256 `bb85599f…`, anterior): habilidades por conversación debajo del modo y vista previa automática del Taller. Misma firma; sin probar.
- **Compilación ≥447** (`2accef5`, `…v0.3-p447-prueba.apk`, SHA-256 `5ce640a1…`, anterior): memoria de la conversación ligera (4.096, por defecto) o amplia. Misma firma; sin probar.
- **Compilación ≥450** (`d4778f6`, `…v0.3-p450-prueba.apk`, SHA-256 `bea8942f…`, anterior): selector de cuentas del calendario y repaso de diseño. Misma firma; sin probar.
- **Compilación ≥455** (`d7469a4`, `…v0.3-p455-prueba.apk`, SHA-256 `51ba1111…`, anterior): mejoras de and-code (A–F, 1–6) y reanudación del Taller al volver el cupo. Misma firma; sin probar.
- **Compilación ≥458** (`0dbc1b2`, `…v0.3-p458-prueba.apk`, SHA-256 `d1e79a30…`, anterior): Transmitir mejorado y apartado Salud (Gadgetbridge). Misma firma; sin probar.
- **Compilación ≥461** (`4989002`, `…v0.3-p461-prueba.apk`, SHA-256 `3d26d5fa…`, anterior): arreglos de la auditoría (archivos sin congelar, enlaces, copias, Deshacer). Misma firma; sin probar.
- **Compilación ≥463** (`d3a3883`, `…v0.3-p463-prueba.apk`, SHA-256 `89b4f08b…`, anterior): la traducción para imágenes ya no copia ejemplos. Misma firma; sin probar.
- **Compilación ≥468** (`23bc8f8`, `…v0.3-p468-prueba.apk`, SHA-256 `29c0131a…`, anterior): Escenas con misiones de inglés (6), Ideas del día de Xataka y 4 capítulos del manual en español. Misma firma; sin probar.
- **Compilación ≥470** (`8ee08d5`, `…v0.3-p470-prueba.apk`, SHA-256 `bac941de…`, anterior): 28 escenas de inglés. Misma firma; sin probar.
- **Compilación ≥471** (`1fc7b1c`, `…v0.3-p471-prueba.apk`, SHA-256 `84cddf80…`, anterior): 42 escenas de inglés y 11 temas. Misma firma; sin probar.
- **Compilación ≥472** (`6810fd8`, `…v0.3-p472-prueba.apk`, SHA-256 `7f7da4a2…`, anterior): Taller sin el error de adjuntos y compositor rehecho; incluye las 42 escenas. Misma firma; sin probar.
- **Compilación ≥479** (`5471b16`, `…v0.3-p479-prueba.apk`, SHA-256 `552c2d38…`, anterior): Finanzas como Tally (cuentas, historial, resumen, préstamos, patrimonio, respaldos, avisos y widget), Taller sin error de adjuntos. Misma firma; sin probar.
- **Compilación ≥486** (`05fceeb`, `…v0.3-p486-prueba.apk`, SHA-256 `bbd4f7cc…`, anterior): Finanzas como Tally, Cuadernos como NotebookLM y sus modelos, Transmitir como PlayBridge, terminal con Intro flotante. Misma firma; sin probar.
- **Compilación ≥488** (`a053bc8`, `…v0.3-p488-prueba.apk`, SHA-256 `5d04a2a1…`, anterior): Explorar Hugging Face, Finanzas desde Claude o la terminal, botón Enlace en la terminal, autocompletado y diagnóstico del correo. Misma firma; sin probar.
- **Compilación ≥492** (`e673966`, `…v0.3-p492-prueba.apk`, SHA-256 `443cfb11…`, anterior): día de pago en Finanzas, comuna y detalle de compras, obtener con Claude/Codex, 429 de Hugging Face, kit de PC en la terminal. Misma firma; sin probar.
- **Compilación ≥494** (`7fd3cf1`, `…v0.3-p494-prueba.apk`, SHA-256 `2d16ca48…`, anterior): «Actualizar modelos» en la nube (Gemini, OpenRouter, NVIDIA…). Misma firma; sin probar.
- **Compilación ≥497** (`232b45c`, `…v0.3-p497-prueba.apk`, SHA-256 `5d81a1b3…`, anterior): Torrents (magnet, .torrent, búsqueda en páginas, descarga a Descargas y videos a Transmitir). Misma firma; sin probar.
- **Compilación ≥502** (`e9fd1a3`, `…v0.3-p502-prueba.apk`, SHA-256 `71cf190b…`, anterior): buscar torrents con tu sesión, todo en Debian (ejecutar del chat, menú) y pestañas en la terminal de Debian. Misma firma; sin probar.
- **Compilación ≥518** (`14fda16`, `…v0.3-p518-prueba.apk`, SHA-256 `60f7dba0…`, anterior): notas estilo Keep (tarjetas, bloqueo, sincronizar con la nube, arrastrar), huella para entrar, Finanzas automática y sin Claude, Escanear en Transmitir, solo Debian, modelos solo de la app, SSH más cerrado, contador de API, auditoría del 12-14. Misma firma; sin probar.
- **Compilación ≥520** (`5ac8633`, `…v0.3-p520-prueba.apk`, SHA-256 `4d59123d…`, anterior): WebDAV en Nubes y widget de notas, además de lo del p518. Misma firma; sin probar.
- **Compilación ≥524** (`c6809f2`, `…v0.3-p524-prueba.apk`, SHA-256 `ea332fdd…`, anterior): Inicio de sesión central en Ajustes, WebDAV y widget de notas, terminal con las filas de Termux, botón de enviar y copiar texto en el Taller, vista previa a pedido. Misma firma; sin probar.
- **Compilación ≥527** (`3da9c99`, `…v0.3-p527-prueba.apk`, SHA-256 `e3779592…`, anterior): escáner de documentos (OpenCV: detectar, enderezar, quitar sombras, filtros, identificación, PDF buscable). Misma firma; sin probar.
- **Compilación ≥529** (`7b526bd`, `…v0.3-p529-prueba.apk`, anterior): firmas y huellas propias (tinta sin fondo y «Firmar» en el escáner), además del escáner de p527. Misma firma; sin probar.
- **Compilación ≥532** (`03c9ffb`, `…v0.3-p532-prueba.apk`, SHA-256 `889891fb…`, **vigente**): agentes locales sin terminal (OpenCode y Antigravity en el chat, selector unificado, inicio de sesión con Google) y Taller con los cuatro agentes en el chat. Misma firma (huella `55:90:CA…`); sin probar.
- **Compilación ≥534** (`493f2f1`, `…v0.3-p534-prueba.apk`, SHA-256 `92c8a8df…`): adjuntos del Taller corregidos y limpieza del import sobrante. Misma firma; `check-apk.py` correcto, sin probar en el móvil.
- **Compilación ≥535** (`fb20ddd`, `…v0.3-p535-prueba.apk`, SHA-256 `2ceb576c…`): flujo visual del Taller más limpio, herramientas plegadas, selector compacto de agente/modelo, menú `+` para adjuntos/cámara, miniaturas y micrófono coherente. Misma firma; `check-apk.py` correcto, sin probar en el móvil.
