# Registro de bloques

> Una línea por bloque cerrado, con el SHA del commit. Añadir al final.

- **2026-12-28** · P105 (`6d6baa5`): recuadros de favoritos de 60 dp y separación vertical 0; typecheck y 219 archivos de pruebas OK; sin probar en el móvil.
- **2026-12-28** · Corrección del relevo de Claude (`390a78c`): el umbral anticipado usa solo la ventana activa de 5 horas, no la semanal; typecheck y 219 archivos de pruebas OK; sin probar en el móvil.
- **2026-12-28** · Total histórico de Claude persistente (`f1cfb67`): suma todos los chats y conserva el US$ acumulado aunque se borre una conversación; typecheck y 219 archivos de pruebas OK; sin probar en el móvil.
- **2026-12-28** · Compras con tarjeta sin dígitos (`ab22239`): asignación segura a la única tarjeta de crédito; typecheck y 219 archivos de pruebas OK; sin probar en el móvil.

- **2026-11-23** · F1 (commit `c8234c0`) y F1.1 (commit `66dd555`). Repo creado y hecho público;
  Pages activado; secretos de firma cargados; Dependabot ajustado (#7 y #9 cerrados); documentos de
  traspaso entre agentes (`AGENTS.md`, este archivo).
- **2026-11-23** · Primer APK (F1.1) compilado y verificado; copiado a `APK IA/apk/`.
- **2026-11-23** · El usuario probó el APK: todo OK. Los permisos declarados se mantienen (D9).
  Comprobado que llama.cpp `dc33e61` soporta LFM3.
- **2026-11-23** · S10 confirmado (javascript:/data: como texto). Publicada `v0.1.0-alpha.1` firmada. Empieza F1.5.
- **2026-11-23** · F1.5 paso 1: `LlamaProvider` en TypeScript con fallback a `MockProvider`; integración en
  `engine.ts`; typecheck y 83 pruebas en verde. Siguiente: módulo nativo (Expo Modules + JNI) basado en
  LMPlayground `dc33e61`.
- **2026-11-23** · F1.5 paso 2: módulo `modules/pyrohorns-llama` (Expo Modules + JNI + CMake),
  llama.cpp `dc33e61` vendimizado con SHA-256, registro automático desde `_layout.tsx`, NDK y CMake en
  `android.yml`, avisos de terceros actualizados. Typecheck, 83 pruebas y bundle Android en verde;
  autolinking resuelve el módulo. Falta validar la compilación nativa en GitHub Actions y probar el APK
  en el móvil. Siguiente: paso 3 (ruta del GGUF).
- **2026-11-23** · CI de F1.5 paso 2 en verde (`bc145ff`): el primer intento falló por licencias del SDK
  en `android-actions/setup-android@v3`; se sustituyó por el `sdkmanager` preinstalado del runner.
- **2026-11-23** · Continuidad: `docs/CONTINUIDAD.md` con checklist de cierre, prompt reforzado para
  and-code, prompt para PC y pasos de instalación; referenciado desde `AGENTS.md` y este archivo.
- **2026-11-23** · Hallazgo: el módulo nativo no estaba en git por un `.gitignore` demasiado amplio (`android/`);
  el APK de `bc145ff` no contenía `libpyrohorns_llama.so`. Se ancla a `/android/` y `/ios/`, y se añaden
  el módulo Android y los metadatos de F-Droid (`fastlane/`). Pendiente: CI y comprobación del `.so`.
- **2026-11-23** · F1.5 paso 2 corregido (`5ce99a6`, `f5503ca`): `.gitignore` anclado, módulo Android y
  `fastlane/` añadidos a git, Kotlin con `Coroutine`. CI Android en verde y APK con `libpyrohorns_llama.so`
  (copiado a `APK IA/apk/`). No probado todavía en el móvil. Siguiente: probarlo y seguir con pasos 3 y 4.
- **2026-11-23** · F1.5: propuesta P13 (pantalla de benchmark) redactada en `PLAN.md` §7; sin código, pendiente de visto bueno.
- **2026-11-23** · Prueba del APK F1.5 paso 2 en el móvil: el motor nativo se carga, pero no encuentra el GGUF por falta de
  acceso a `/sdcard`. Se registra P14 (acceso a modelos) en `PLAN.md` §7, pendiente de decisión; P13 (benchmark) queda tras ella.
- **2026-11-23** · P14 decidida por el usuario: opción C. Implementada: ajuste `modelAccess`, permiso
  `MANAGE_EXTERNAL_STORAGE`, importación con selector, disponibilidad por modelo, mensajes de error accionables;
  21 pruebas nuevas (`tests/model-files.test.ts`). Typecheck, pruebas y bundle Android en verde; prebuild conserva los
  permisos previos. CI Android en verde (`955dbed`); falta probar en el móvil.
- **2026-11-23** · Prueba del APK P14-C: los GGUF se importan, pero el chat cierra la app. Se corrigen la fuga del
  modelo, las excepciones C++ y el corte de UTF-8, y se añade la pantalla «Diagnóstico del motor» (rastros en disco,
  señal fatal y `ApplicationExitInfo`) para localizar la causa. 13 pruebas nuevas (`tests/diagnostics.test.ts`).
  CI Android en verde (`1497dda`); APK copiado a `APK IA/apk/`. Pendiente: nueva prueba en el móvil.
- **2026-11-24** · Informe de Diagnóstico del móvil (HUAWEI LMR-LX9, Android 12): el cierre era un `NoSuchMethodError` por R8
  (renombra `LlamaEventSink.emit`). Se añaden reglas `consumer-rules.pro` y el JNI resuelve `emit` en la interfaz.
  CI en verde (`88369c6`), APK en `APK IA/apk/`. Pendiente: nueva prueba en el móvil.
- **2026-11-24** · El usuario probó el APK con la corrección de R8: el chat responde con LFM3 y Qwen3 (≈ 11 y ≈ 10,5 tok/s en
  conjunto). Paso 2 de F1.5 validado en el móvil. Se registra P15 (pulido del chat real) en `PLAN.md` §7, pendiente de decisión.
- **2026-11-24** · P15 opción 2 (elegida por el usuario): separación de `<think>`, «Pensó» solo del razonamiento, tok/s de generación
  y formateado, etiqueta según el motor, Profundo apagado sin razonamiento (`noThink` hasta el JNI). 19 pruebas nuevas
  (`tests/think-parser.test.ts`, `tests/llama-provider.test.ts`). Typecheck, pruebas y bundle Android en verde. CI en verde (`d216048`), APK en `APK IA/apk/`. Pendiente: móvil.
- **2026-11-24** · El usuario probó el APK de P15-2: Profundo apagado/encendido funciona como se diseñó en LFM3 y Qwen3. Se registran las
  observaciones (3,0 → 12,6 tok/s en LFM3 entre el primer y el segundo mensaje; Qwen3 en portugués con Profundo apagado) y se
  añade la decisión (f) (dotprod/i8mm) a P13.
- **2026-11-24** · El usuario decide P13: (a) B, (b) B, (c) C, (d) B, (f) A ahora y B después de medir; y pide la opción 3 de P15.
  Hecha: modelo cargado entre mensajes, generaciones en cola, KV y sampler vaciados en cada generación; 22 pruebas del proveedor.
  Typecheck, pruebas y bundle Android en verde. Pendiente: CI y móvil; P13 espera confirmación para empezar.
- **2026-11-24** · El usuario confirma que empiece P13. Implementada la pantalla de prueba de rendimiento (nativo: `bench`, `useMmap`,
  memoria, pantalla encendida; TS: matriz, medianas, veredicto, informe, ejecutor y almacén persistente; `expo-clipboard`). 35 pruebas
  nuevas. Typecheck, pruebas y bundle Android en verde. Pendiente: CI y ejecutarla en el móvil.
- **2026-11-24** · CI de P13 en verde (`6456a98`) tras corregir `use_mmap` → `load_mode`; APK en `APK IA/apk/`. Pendiente: ejecutar la prueba
  «Rápida» en el móvil y pegar los resultados.
- **2026-11-24** · Primeros resultados de P13 (teléfono, compilación base): prefill 17–21 tok/s (TTFT 48–59 s con 1K), generación 13,3/11,2 tok/s a 1K
  y 8,8/8,4 a 7,6K, RAM pico ≈ 1,6 GB; CPU con dotprod/fp16/i8mm. Se pasa a la decisión (f)-B (dotprod+fp16).
- **2026-11-24** · (f)-B: ggml-cpu con `armv8.2-a+dotprod+fp16`; el informe de la prueba incluye CPU y compilación (`describeCpu`, `ENGINE_BUILD`; 6 pruebas
  nuevas, 41 en `tests/bench.test.ts`). Typecheck, pruebas y bundle Android en verde. Pendiente: CI y medir en el teléfono.
- **2026-11-24** · CI de (f)-B en verde (`6f481b0`); APK en `APK IA/apk/`. Pendiente: medir con la prueba «Rápida» en el teléfono (con batería) y comparar con la base.
- **2026-11-24** · Resultados de P13 en la tablet (HUAWEI TGR-W09, base): casi idénticos a los del teléfono (prefill 18–21 tok/s, generación 12,6/11,4 a 1K y 7,8/7,7 a 7,6K,
  RAM ≈ 1,55 GB). Resultado reproducible; falta medir con dotprod y conocer la CPU de la tablet.
- **2026-11-24** · Informe de P13 con temperatura, batería, estado térmico y ahorro de energía antes y después de cada prueba (nativo `deviceStatus`,
  `parseDeviceStatus`, `conditionsOf`, avisos en el informe). 17 pruebas nuevas (58 en `tests/bench.test.ts`). Typecheck, pruebas y bundle Android en verde.
  Pendiente: CI y medir con batería.
- **2026-11-24** · CI del informe con condiciones del equipo en verde (`38367c6`); APK en `APK IA/apk/`. Pendiente: medir con batería.
- **2026-11-24** · Resultados con dotprod en teléfono (completo, 93 % → 10 % de batería) y tablet (que sí soporta dotprod): prefill ≈ 2,5× más rápido, TTFT con 1K sigue lejos de 1,5 s,
  RAM pico +1 GB. Detectado que el informe mezcla resultados de ejecuciones anteriores. Pendiente: reformular el objetivo de TTFT y separar ejecuciones.
- **2026-11-24** · Decisiones tras los resultados con dotprod (objetivo de TTFT sin cambios, informe sin mezclar ejecuciones, sin control térmico). Modelo Nemotron 3.5 Bolt E4B
  (gemma4) habilitado; preajuste «Resumen» (20 ejecuciones). 10 pruebas nuevas. Typecheck, pruebas y bundle Android en verde. Pendiente: CI y probar.
- **2026-11-24** · Resumen con máximo rendimiento desactivado: mismos resultados que antes; RAM pico no fiable (memoria retenida del proceso); solo LFM3 y Qwen3 (1K) cumplen ≥ 10 tok/s.
- **2026-11-24** · Informe del Diagnóstico: el cierre era Nemotron sin mmap (no cabe en RAM). La prueba omite cargas sin mmap que no caben y usa la RAM actual si no puede reiniciar el pico. 4 pruebas nuevas. Pendiente: CI.
- **2026-11-24** · Nemotron no respondía en el chat (plantilla Jinja de gemma4 no reconocida → texto crudo): formato de turnos de Gemma 4 en el JNI. Selector de agente con desplazamiento (ScrollView de gesture-handler). Pendiente: CI y móvil.
- **2026-11-24** · Aceleración general: ggml-cpu como variantes elegidas en ejecución (BACKEND_DL + ALL_VARIANTS, con i8mm), bibliotecas extraídas (plugin), 6 hilos y rastro con la CPU elegida. Pendiente: CI y medir.
- **2026-11-24** · ssd-llm descartado. P16: instrucción de sistema, carga anticipada, acciones bajo las respuestas y memoria de conversación. Typecheck, pruebas y bundle Android en verde. Pendiente: CI y móvil.
- **2026-11-24** · CI de P16 en verde (`edf3993`); APK copiado a `APK IA/apk/`. Pendiente: móvil.
- **2026-11-25** · ssd-llm y Colibrì analizados; medido el almacenamiento del teléfono (mmap por fallos de página ≈ 0,2 GB/s frente a 1,1–1,4 GB/s en bloques grandes). Propuesta P17 (Método Brasa), pendiente de decisión.
- **2026-11-25** · Botón de copiar en mensajes del usuario (CI verde, APK copiado). Análisis de streaming desde almacenamiento: la tabla de Nemotron bajo demanda se une a P17 como pieza 0.
- **2026-11-25** · Resultados de P16 en el móvil. Tabla de Nemotron bajo demanda (P17-0), reutilización de memoria por texto y títulos en las respuestas. Typecheck, pruebas y bundle Android en verde. Pendiente: CI y móvil.
- **2026-11-25** · CI de P17-0 en verde (`df37523`); APK copiado a `APK IA/apk/`. Pendiente: móvil y decidir 2, A (carga en bloques grandes) y B (muestreo recomendado).
- **2026-11-25** · P17-0 probada: carga de Nemotron 39 → 29 s, tok/s iguales, memoria correcta. Registrada P18 (internet). Pendiente: decidir 2, A, B, cursivas y P18.
- **2026-11-25** · A, 2, B y cursiva implementados (typecheck, pruebas y bundle en verde). Revisados los repositorios clonados y medidos tres buscadores sin clave (P18).
- **2026-11-25** · P18: botón de internet con DuckDuckGo. Typecheck, pruebas y bundle Android en verde. Pendiente: CI y móvil.
- **2026-11-25** · CI de P18 en verde (`430c5a4`); APK copiado a `APK IA/apk/`. Pendiente: móvil y decidir la protección frente a instrucciones en páginas.
- **2026-11-25** · S18-B implementada. Pendiente: CI y móvil.
- **2026-11-25** · Internet, carga en bloques e instrucción por adelantado probados en el móvil: todo funciona; anotados fallos y propuestas.
- **2026-11-25** · CI de S18-B en verde (`ca7ac5f`); APK copiado a `APK IA/apk/`.
- **2026-11-25** · Arreglos 1, 4 y 2 implementados (typecheck, pruebas y bundle en verde); investigados los modelos de NVIDIA para el móvil. Pendiente: CI y móvil.
- **2026-11-25** · CI de los arreglos 1, 4 y 2 en verde; APK copiado. Revisados los metadatos de 13 GGUF nuevos.
- **2026-11-25** · P19: modelos nuevos, nube y opciones táctiles (typecheck, pruebas y bundles en verde). Pendiente: CI y móvil.
- **2026-11-25** · Primer parche de Dory no compilaba (`graph_nodes_per_tensor`), corregido (`716a283`). Asistente (P20-1): typecheck, pruebas y bundle en verde.
- **2026-11-25** · Compilación de Android en verde con el parche de Dory corregido (`716a283`); APK en `APK IA/apk/PyroHorns-0.1.0-F1.5-modelos-prueba.apk` (+ `.sha256`). Pendiente: probar Dory en el móvil.
- **2026-11-25** · CI del asistente en verde; APK copiado con permisos de calendario y alarma comprobados. Pendiente: móvil y que el usuario elija los accesos siguientes.
- **2026-11-25** · Registradas P21 (accesos y voz) y P22 (conexiones); comprobado que and-code/OpenCode admiten NVIDIA sin variante. Sin código; pendiente de confirmación.
- **2026-11-25** · Prueba del asistente: tres fallos corregidos (formato sin «tipo:», aclaraciones, estado inventado). NVIDIA bloqueado para esta cuenta. Decisiones de P21 registradas.
- **2026-11-25** · CI en verde (`d433b2a`); APK `PyroHorns-0.1.0-F1.5-asistente2-prueba.apk` copiado. Pendiente: móvil.
- **2026-11-25** · Botón Nube implementado; NVIDIA y OpenRouter exigen clave; OpenCode Zen no se replica (uso restringido a OpenCode).
- **2026-11-25** · CI del botón Nube en verde (`b5ff3a0`); APK `PyroHorns-0.1.0-F1.5-nube-prueba.apk` copiado.
- **2026-11-25** · Nemotron 3 Nano 4B descargado y añadido al catálogo local (tests en verde). Pendiente: CI y móvil.
- **2026-11-25** · CI de Nemotron Nano 4B en verde (`0bfab7d`); APK `PyroHorns-0.1.0-F1.5-nano4b-prueba.apk` copiado.
- **2026-11-25** · P23: catálogo de 29 empresas y 191 modelos de la nube, selector agrupado, pantalla de claves para todas. Solo Pollinations funciona sin clave; el resto espera claves del usuario.
- **2026-11-25** · Prueba del asistente y de la nube: el bloque con etiqueta distinta de «accion» (```nota) y el bloque sin ``` (Nemotron Nano) ya se ejecutan; las acciones repetidas cuentan una vez. LFM3 mezcla su razonamiento en la respuesta (pendiente). OpenRouter sin clave avisa bien.
- **2026-11-25** · Asistente: bloques con cualquier etiqueta (nota) y sin cercar (Nemotron Nano) ya se ejecutan; repetidas cuentan una vez. LFM3 mezcla su razonamiento en la respuesta (pendiente). OpenRouter sin clave avisa bien.
- **2026-11-25** · Voz (P25) implementada: whisper.cpp aislado, modelo verificado, doble toque, «sí/no» por voz, lectura en voz alta; planilla con sintaxis y nombres de Home Assistant (CC-BY-4.0). Pendiente: CI y móvil.
- **2026-11-26** · CI de la voz en verde (`61e94a8`): `libpyrohorns_whisper.so` (1,2 MB) exporta solo las funciones JNI; ningún símbolo de ggml sale de la biblioteca. Fuentes de plantillas revisadas: Home Assistant (es, CC-BY-4.0) incorporado; Rhasspy y Rasa sin plantillas en español accesibles.
- **2026-11-26** · Informe de voz del móvil: causas comprobadas en el código (dictado sin corregir, corte a 1,2 s, «[Música]» enviado como mensaje, respuestas vacías, calendario y alarmas sin comprobar, acciones del modelo sin validar). Plan P26 en `PLAN.md` §7; sin código hasta el visto bueno.
- **2026-11-26** · P26 aprobada por el usuario (1b, 2a, 3b, 4a) e implementada: nativo (umbral de voz adaptativo, normalización, vocabulario y filtros de whisper, calendario verificado y en JSON, reloj con confirmación, abrir un día del calendario, contactos para el dictado); TS (`cleanTranscript`, corrección por vocabulario y con el modelo local, validación de acciones, política de Automático, «Oí», respuesta vacía, `completeLocal`); esquema v5 (`messages.heard`). Typecheck, 18 suites de pruebas y bundle Android en verde. CI en verde (`9f0844d`) y APK copiado a `APK IA/apk/PyroHorns-0.1.0-F1.5-voz2-prueba.apk` (+ `.sha256`). Pendiente: móvil.
- **2026-11-26** · Planificación de integraciones (P27–P30), sin código. Datos NLU: MASSIVE 1.0 con es-ES de 16.521 frases, 60 intenciones y licencia CC BY 4.0; SNIPS en inglés; Mycroft con 11 habilidades en español (formatos `.voc`/`.dialog`, no `.intent`); Leon sin español; Dialogflow sin los agentes prometidos. Notas: AppFlowy es AGPL-3.0 y el rol NOTES de Android exige la API 34 (el teléfono tiene Android 12). Archivos: AnExplorer es Apache-2.0 y su README no menciona nubes; SAF primero. IA: la planilla primero, con evaluación sobre MASSIVE. Documento: `docs/integraciones.md`. Quedan por leer en gnu.org las reglas GPL/AGPL (no accesible desde el entorno) y por comprobar en el teléfono los proveedores de SAF.
- **2026-11-26** · Guía de decisiones de P27–P30 (recomendación e impacto de cada opción, dependencias y orden) en `docs/integraciones.md` §9. Datos nuevos verificados: `expo-file-system` 58 ya trae en Android el selector de carpetas con permiso persistente; AppAuth-Android (Apache-2.0), MSAL (MIT) y el SDK de Dropbox (MIT) son libres; PdfBox-Android es Apache-2.0; F-Droid no admite Google Play Services.
- **2026-11-26** · El usuario aprueba P27–P30 con las opciones recomendadas. **P27-F1 hecho:** MASSIVE 1.0 descargado (39.500.415 bytes, SHA-256 `7df623fd…153f8`) en `APK IA/datasets/massive-1.0/`; solo se extrajo es-ES (16.521 frases, 60 intenciones, CC BY 4.0). Evaluador nuevo `scripts/eval-massive.ts` + `.mjs`. Resultado en test: la planilla acierta el 8,7 % de lo que la app hace y solo intercepta el 0,3 % del resto. Hay dos falsos positivos que corregir. El informe con ejemplos queda en local. Siguiente bloque: P28-F1 + P30-1 (diseño en `PLAN.md`); pendiente decidir F27-2.
- **2026-11-26** · Evaluación del plan registrada como P31 y aprobada («todo lo recomendado», M8 aparte). F1.5 cerrada con acta; ESTADO dividido en estado, historial, mediciones y pruebas.
- **2026-11-27** · P31 bloque 1 (`908ba60`, `d7f0607`, `1ff2631`, `fd7b996`): documentación dividida, versión visible, `check-apk.py`, firma de prelanzamiento en la CI (M8-b), acciones al día y ccache (96 % de aciertos; 327–491 s frente a 560 s sin él). Parches #11 y #12 fusionados (`c2bc8c6`, `c397791`). APK `v0.2-p31` comprobado. Pendiente: móvil.
- **2026-11-28** · Primera prueba en el móvil de la compilación 97; nueve fallos registrados como P32 (pendiente de decisión). Fusionados #15–#17 (`0add510`).
- **2026-11-28** · P32 (`005dcd5`) y P33 (`d166043`) implementadas tras la primera prueba en el móvil. P34 (modo de voz) registrada, pendiente de decisión.
- **2026-11-28** · P34 aprobada («todo recomendado») e implementada. Informe de la compilación 105: Android cerró la app con 5,4 GB de RAM.
- **2026-11-28** · APK `v0.2-p34` (compilación 108, `dcd4dc9`) comprobado y firmado. M6 llevará «Cargar de todos modos» (opción a).
- **2026-11-29** · P35: dictado que ya no cambia palabras por contactos, chat más compacto, sin doble toque y modo de voz con ✕.
- **2026-11-29** · P36 aprobada («todo lo recomendado») e implementada, con el Diagnóstico ampliado de las versiones de prueba.
- **2026-11-29** · Interruptor «Incluir textos» del Diagnóstico (opción b), con los textos fuera de las copias de seguridad.
- **2026-11-29** · APK `v0.2-p36` (compilación 115, `80f8d63`) comprobado y firmado.
- **2026-11-29** · Análisis del primer informe completo (115): la respuesta nunca llegó en directo desde F1.5. P37 pendiente de decisión.
- **2026-11-29** · P37 aprobada («A») e implementada: respuesta en directo (fallaba desde F1.5), llamadas naturales, búsqueda en toda la agenda y arreglos del diagnóstico.
- **2026-11-29** · APK `v0.2-p37` (compilación 118, `d14c2a2`) comprobado y firmado.
- **2026-11-29** · Guion de prueba (`docs/guion-prueba.md`) y P38 registrada.
- **2026-11-29** · M7 (copia antes de migrar, probada desde v1–v4) y Autoprueba con el guion en simulación (P38-c).
- **2026-11-29** · APK `v0.2-m7` (compilación 121, `a13ab27`) comprobado y firmado.
- **2026-11-29** · Primera Autoprueba (121): 24 bien, 1 fallo; respuesta en directo confirmada. P39 pendiente de decisión.
- **2026-11-29** · P39 aprobada («A») e implementada: modelo de voz `small` opcional, internet sin enumerar y Autoprueba con toda la lista.
- **2026-11-29** · APK `v0.2-p39` (compilación 124, `1aa9d90`) comprobado y firmado.
- **2026-11-29** · P40 (i): orbe nativo (OpenGL) en el botón y el modo de voz, Autoprueba más automática y detector de la casilla 26.
- **2026-11-29** · P41 (b): servicio en primer plano mientras hay trabajo (respuesta, Autoprueba, descargas, importación, lectura).
- **2026-11-29** · P40 (iii): orbe fuera de la app (pantalla transparente, ajustes rápidos, acceso del icono, intención ASSIST).
- **2026-11-29** · APK `v0.2-p40` (compilación 129, `224273d`) comprobado y firmado.
- **2026-11-29** · Autoprueba B: evento real que se borra y apertura de Reloj, Calendario y marcador (000).
- **2026-11-29** · APK `v0.2-p40b` (compilación 131, `5271cce`) comprobado y firmado. P42 propuesta (sin arcoíris), pendiente de decisión.
- **2026-11-29** · Autoprueba 131: 53 bien, 7 fallan; arreglos de 2, 26, 56 y aviso de 65. P42 (Fuego, b): orbe nuevo, vidrio en chat, voz y menú, medida de fluidez.
- **2026-11-29** · APK `v0.2-p42` (compilación 137, `df24230`) comprobado y firmado.
- **2026-11-29** · P43: fallos de las capturas (llamadas, agenda, eco, negritas, dibujo del orbe).
- **2026-11-29** · Orbe grande, «cabo 1°», mensajes de espera y retomar el orbe de fuera (capturas y Autoprueba 139).
- **2026-11-29** · APK `v0.2-p43b` (141, `3fff7ff`) comprobado y firmado. P44 propuesta (descarga de modelos).
- **2026-11-29** · Velocidad (orbe en pausa) y P44: descarga de modelos y versiones sin restricciones.
- **2026-11-29** · P42 ampliada (fondo sobrio, vidrio en toda la app, icono y arranque), desplegables de versiones, ruido del teclado. P45 propuesta.
- **2026-11-29** · Orbe visible en el cuadro de texto y P45: control automático por accesibilidad con capturas.
- **2026-11-29** · APK `v0.2-p45` (compilación 150, `3d4e74e`) comprobado y firmado.
- **2026-11-29** · Autoprueba 150 con capturas: la vuelta desde otras apps y la barra en tema claro.
- **2026-11-29** · Informe 20:11 y Autoprueba 19:21: orbe grande bien colocado y sin cuadro, capturas de otras apps, respuestas propias sobre modelos e imágenes.
- **2026-11-29** · APK `v0.2-p46` (compilación 154, `8f28a96`) comprobado y firmado.
- **2026-11-30** · P44, tipo de voz: voz en español del teléfono, velocidad y tono en Ajustes (`e0514bd`).
- **2026-11-30** · APK `v0.2-p44voz` (compilación 157, `40751ac`) comprobado y firmado.
- **2026-11-30** · Voces de red, motor de voz y comparación de audio; APK `v0.2-p44red` (compilación 159, `5c0a38c`) comprobado y firmado.
- **2026-11-30** · APK `v0.2-p44motor` (compilación 161, `4b4bf73`) y propuesta P47: voces dentro de la app, pendiente de decisión.
- **2026-11-30** · P47: voces en español dentro de la app, `davefx` incluida y 6 descargables (`c4d25f8`).
- **2026-11-30** · P47 leyendo por frases (`c223fb1`); APK `v0.2-p47voces` (compilación 164) comprobado y firmado.
- **2026-11-30** · P47 corregido y P48 (`637e7c1`); APK `v0.2-p48` (compilación 167) comprobado y firmado.
- **2026-11-30** · P48: Canary, Parakeet y Moonshine opcionales (`10e9634`); APK `v0.2-p48b` (compilación 170) comprobado y firmado. Comparación de orbes (P50) en `mockups/orbe/comparar.html`.
- **2026-11-30** · P47 (solo voces propias, daniela 4 hilos), P50 (orbe C) y horas con letras (`041dcbf`); APK `v0.2-p50` (compilación 173) comprobado y firmado.
- **2026-11-30** · P51 (`521cfbd`); APK `v0.2-p51` (compilación 175) comprobado y firmado.
- **2026-11-30** · P52 (`4c2d203`), APK `v0.2-p52`; P53: vías de búsqueda A, B y C con comparador.
- **2026-11-30** · Exa y «Automática» (`75278fa`); APK `v0.2-p53` (compilación 178) comprobado y firmado.
- **2026-11-30** · P54 (`263216c`); APK `v0.2-p54` (compilación 180) comprobado y firmado.
- **2026-12-01** · P59 decidido (sin código) y P60 (`d0893e6`, `45ffa78`); APK `v0.2-p58` y `v0.2-p60` descargados.
- **2026-12-01** · P61 (`53676ca`): datos de contacto fuera del modelo, casilla 60 y repaso en frases cortas; APK `v0.2-p61`.
- **2026-12-01** · P62 (`dfd44ad`) y P63 (`4f7be50`); APK `v0.2-p63`. P64: vista previa del orbe en franja (sin código).
- 2026-12-08 · `be15147` · modo Programación con Qwen3 1.7B sin restricciones.
- 2026-12-08 · bibliotecas de documentos y proyectos de GitHub en el Taller.
- 2026-12-09 · diseño A, enlaces S11, habilidades SKILL.md, Codex y OpenCode.
- 2026-12-09 · gesto «atrás» de Android; revisión con floorplan.
- 2026-12-09 · auditoría (claves, dependencias, manifiesto); Bouncy Castle 1.87.
- 2026-12-09 · reconocimiento de texto para PDF escaneados.
- 2026-12-09 · asistente «Crear biblioteca» en 4 pasos; verificación del reconocimiento.
- 2026-12-09 · progreso global de descargas, selector con Drive, adjuntos y vista previa en el Taller.
- 2026-12-09 · opciones sobre la marcha y dictado en el chat del Taller.
- 2026-12-09 · lupa para buscar texto en todos los chats; propuesta de orden A+.
- 2026-12-09 · lista de espera en los chats, bibliotecas a elegir, auditoría en el Taller y menú A+.
- 2026-12-09 · apartado Idiomas (5 idiomas, repaso espaciado, sonidos desde el español de Chile, calificación de pronunciación).
- 2026-12-15 · OpenCode y Antigravity en el chat sin terminal: selector unificado, servidor local con contraseña e inicio de sesión con Google.
- 2026-12-15 · Taller con los cuatro agentes en el chat (Codex, OpenCode y Antigravity sin terminal) y sus permisos en tarjetas.
- 2026-12-15 · APK p532 descargado de GitHub Actions (firma de siempre) a `APK IA/apk/`.
- 2026-12-16 · `02b7d88` · Cámara, abrir apps, ajustes del teléfono, SMS y notificaciones generales integrados; typecheck, bundle Android y 148/148 pruebas OK.
- 2026-12-16 · `4880629` · Lectura manual en voz alta para respuestas del chat general y del Taller; verificación automática bloqueada por fallo `ENOENT` de npm.
- 2026-12-16 · `22a67ca` · Consumo visible al pie del chat del Taller y copia explícita de la respuesta completa; verificación local bloqueada por npm.
- 2026-12-16 · `149631a1` · Ajusta el desplazamiento automático del teclado en Chat, Taller, Cuadernos y Terminal; sin probar en el móvil.
- 2026-12-16 · `35c1b4a` · Adapta la pantalla y todos los formularios de Finanzas al teclado; verificación local bloqueada por npm.
- 2026-12-16 · `f35488b` · Corrige la copia de imágenes y archivos adjuntos del Taller usando la API de almacenamiento compatible con Android.
- 2026-12-16 · `493f2f1` · APK p534 descargado del run Android 311 y comprobado con `check-apk.py`; sin probar en el móvil.
- 2026-12-16 · En curso · Taller: tarjetas de herramientas plegadas, barra de agente/modelo, menú unificado de adjuntos/cámara, miniaturas y micrófono coherente con el chat general; typecheck y 148 pruebas OK, pendiente CI/móvil.
- 2026-12-16 · `fb20ddd` · APK p535 compilado por CI, descargado y comprobado; sin probar en el móvil.
- 2026-12-28 · `d7f758b` · Finanzas: al repetir un aviso de tarjeta de crédito sin 4 dígitos (notificación y luego correo completo), se reasigna a la única tarjeta de crédito; prueba y `sh scripts/sync-build.sh` OK; sin probar en el móvil.
- 2026-12-28 · `4b47776` · Datos inventados en las pruebas de la tarjeta sin dígitos y en `ESTADO.md` (traían una compra real y el nombre real de la tarjeta); la regla «Datos reales del usuario: nunca en el repo» pasa a `AGENTS.md`; tipos y 219 archivos de pruebas OK.
- 2026-12-28 · `d7f758b` · APK descargado por trozos a `APK IA/apk/PyroHorns-0ea5f21.apk` (SHA-256 `86111c3a…37ff`; el nombre lleva el SHA anterior a la reescritura), comprobado con `check-apk.py --sha`; sin probar en el móvil.
- 2026-12-28 · `85e6f1f` · Historial público reescrito por segunda vez (opción C): 5 commits con SHA nuevos desde `ab22239` (`ab22239`, `89d1f78`, `d7f758b`, `4b47776`, `85e6f1f`), mismo autor, fechas, mensajes y árbol final; `git push --force-with-lease`. Ningún PR, fork, rama ni etiqueta contiene los commits viejos; la solicitud de purga a GitHub Soporte (sin datos) queda en `APK IA/soporte-github/` para que la envíe el usuario.
- 2026-12-28 · `1be6cd4` · P117: un solo inicio de Codex (misma preparación e instalación para terminal, Perfil y Taller; Perfil solo asocia la cuenta; terminal y Taller miran la cuenta antes y mandan a Perfil) y círculo de uso de Codex en el Taller; tipos y 220 archivos de pruebas OK; sin probar en el móvil.
- 2026-12-28 · `1be6cd4` · APK descargado por trozos a `APK IA/apk/PyroHorns-1be6cd4.apk` (140 651 487 bytes, SHA-256 `7c6fa7a4…fc75`), comprobado con `check-apk.py --sha`; CI, Android y Escritorio en verde; sin probar en el móvil.
- 2026-12-28 · (este commit) · Compartir con PyroHorns sin espera: `linuxRun`, `linuxInstall`, `agentStart` y `openCodeStart` pasan a un hilo propio (antes ocupaban el único hilo de las funciones nativas asíncronas y recoger lo compartido esperaba a que terminara, p. ej., la actualización de Finanzas con Claude Code); lo compartido con la app cerrada ya no se pierde tras la intro; prueba `tests/compartir-sin-espera.test.ts`; tipos, 221 archivos de pruebas y paquete de Android OK; sin probar en el móvil.
- 2026-12-28 · (este commit) · Hilo propio para todas las funciones nativas asíncronas: las 90 que seguían en el hilo único de Expo pasan a `PyroHornsThreads` (colas de un hilo por familia con estado y pool acotado para lo independiente; permisos y selector en `Queues.MAIN`; `cancel` aparte de `generate`), conservando el orden de las unidas; `definition()` se parte en cuatro para el tope de 64 KB de Java; prueba `tests/hilos-propios.test.ts`; tipos, 222 archivos de pruebas y paquete de Android OK; sin probar en el móvil.
- 2026-12-28 · (este commit) · Corrección del ajuste de hilos: `.runOnQueue(...)` no compila tras una función con cuerpo en varias líneas, así que cada `val <nombre>Fn = AsyncFunction(...)` recibe el hilo propio en una línea aparte (`<nombre>Fn.runOnQueue(...)`); la prueba `tests/hilos-propios.test.ts` se ajusta a esa forma. Kotlin, 222 archivos de pruebas y paquete de Android OK; sin probar en el móvil.
- 2026-12-29 · (este commit) · `specs/001-incluyera-boton-cual-yo` (R1–R11, T1–T7): botón flotante de salto manual en el Taller y en el chat general (solo actúa al terminar el turno o llegar al límite, máximo 3 saltos, sin repetir agentes, pasa pedido y trabajo, respeta permisos/cupo), aprobaciones en `AgentQuestionModal`, rueda compacta `ModelWheel` con ▲/▼ y `AutoSelectorConfigModal` en `AgentPicker`, OpenRouter como agente y orden por capacidad y luego disponibilidad; pruebas `tests/manual-relief.test.ts`, `tests/auto-model-selector.test.ts` y `tests/boton-salto-integracion.test.ts`; tipos y 225 archivos de pruebas OK; sin probar en el móvil.
- 2026-12-29 · `fa83dfd` · APK descargado por trozos de `actions/artifacts/18145661202/zip` a `APK IA/apk/PyroHorns-fa83dfd.apk` (140 676 063 bytes, SHA-256 `746f730d…b5c4`), zip y `check-apk.py --sha fa83dfdd4a03750b6b8636a7c6ba7420b994c4dc` OK; CI, Android y Escritorio en verde; sin probar en el móvil.
- 2026-12-29 · (este commit) · P118 (descargar videos con yt-dlp) decidido: A2 versión y huella fijadas, B1 cookies guardadas cifradas, después de P109 etapas 2 y 3; spec 002 espera las dudas de T001.
- 2026-12-29 · `bea2820`…`7d64251` y el cierre (T009–T010) · Spec 002: dos cuentas por agente (app y terminal) para Claude, Codex, OpenCode, OpenRouter y Antigravity, independientes; OpenRouter en Cuentas de programación; elegir la cuenta en el Taller y el chat general; el avance y los saltos de agente con la cuenta elegida (Kotlin: `openCodeStart` con carpeta de datos); pruebas `cuentas-dobles` y `cuenta-elegida`; tipos y 227 archivos de pruebas OK; sin probar en el móvil.
- 2026-12-29 · `b49238d` · Spec 002: el APK no compilaba (`@Synchronized` sobre una propiedad en `PyroHornsOpenCode.kt`); corregido y con prueba; Android verde.
- 2026-12-29 · `38ca6f1` y el siguiente · Revisión de los últimos 30 cambios: reloj del salto fuera de la pantalla del Taller, pool «work» con sus 8 hilos de verdad, `linuxRun` en pool propio (proot y DNS de a una), candado de Finanzas, botón «Codex» con la cuenta de la terminal, llave de OpenRouter de la terminal en memoria 5 min, un arranque menos en Inicio de sesión y la espera de Antigravity sin amontonarse; 227 archivos de pruebas OK; sin probar en el móvil.
- 2026-12-30 · `79926dc`…`d1d1eaa` · Spec 003: revisión completa de las últimas 30 mejoras; 6 fallos reparados (lo compartido tras arrancar por un enlace, salto del chat a OpenCode local, OpenCode 404 al cambiar de cuenta, cupo de otra tarjeta, aviso de Codex, ESTADO contradictorio); datos reales: 0; 228 archivos de pruebas OK; sin probar en el móvil.
- 2026-12-30 · `937f071` · Relevo: Antigravity solo se elige si la cuenta elegida (app o terminal) tiene sesión de Google; prueba `relevo-agy-sesion`; sin probar en el móvil.
- 2026-12-30 · `937f071` · APK descargado por trozos de `actions/artifacts/18211972710/zip` a `APK IA/apk/PyroHorns-937f071.apk` (140 700 639 bytes, SHA-256 `8a7b3b03…c7f3`), zip y `check-apk.py --sha 937f0718b03ce1ed2c4e6b8e334689b0667a1f75` OK; CI, Android y Escritorio en verde; sin probar en el móvil.
- 2026-12-30 · (este commit) · «Salto de agente»: el botón flotante viene apagado; el salto se activa desde las opciones del agente del Taller y desde el panel «Esta conversación» del chat general, con un interruptor para volver a mostrarlo flotando; sin probar en el móvil.
- 2026-12-30 · (este commit) · Rueda de modelos: elige al girarla (franja del centro, como las fechas), ▲/▼ y buscador; aplicada también en el Taller, donde seguía la lista larga; cuentas en `lib/model-wheel.ts` con prueba; sin probar en el móvil.
- 2026-12-30 · (este commit) · Avisos rápidos: las confirmaciones («Copiado», «Guardado», «Listo»…) salen en una franja que se va sola, sin «Aceptar»; prueba `aviso-rapido`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Consumo por proyecto en el Taller (`projectLifetime`, `addProjectSpent`): leídos, escritos y US$ de cada proyecto desde que se usa; prueba en `claude-usage`; sin probar en el móvil.
- 2026-12-30 · (este commit) · P109: preguntas para tocar (bloque ```preguntas```), maqueta de vista previa (Plan y propuestas del Taller, pantalla `vista-previa`) e Idea/Plan sin avanzar si falta su archivo; prueba `bloques-chat`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Fila única sobre el cuadro de escribir (`ChatDock`): «Ir al final», «Salto de agente» y «Ver …» ya no se tapan; prueba en `boton-salto-integracion`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Revisión de los pedidos del 28 al 30/12 contra su texto original (registro en `APK IA/peticiones/`, regla en `AGENTS.md`): OpenCode muestra el nombre y el archivo de cada herramienta y todos los agentes cuentan sus pasos (P010), la cola espera las preguntas sin contestar (P015) y 10 fallos del código del día (fila de botones, rueda, «Otra…», avisos largos, guía una vez por sesión, opciones numeradas, saltos, pista de spec.md, vista previa); pruebas `trayecto-agentes` y `bloques-chat`; sin probar en el móvil.
- 2026-12-30 · (este commit) · P119 etapas 1 y 2: «Estilo de respuesta» (Adaptativo, Sencillo, Visual) y bloques ```tarjetas, ```comparar, ```lista y ```detalles dibujados en todo lo que usa Markdown; guía solo para la nube y versión corta en el Taller; prueba `bloques-ricos`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Mi PC: rueda «Tu Linux» con CachyOS primero (Arch, Kubuntu/Ubuntu, Debian, Fedora, openSUSE) y comandos por distribución; instalador que detecta la distribución (el AppImage en el flujo «Escritorio» queda sin subir: falta el permiso `workflow` de gh); prueba en `my-pc`; sin probar en el móvil ni en un PC.
- 2026-12-30 · (este commit) · Escritorio: el flujo publica también el AppImage (para CachyOS, Arch, Fedora y openSUSE) y comprueba que se desempaqueta; subido tras dar a gh el permiso `workflow`.
- 2026-12-30 · (este commit) · Windows: instalador .exe (NSIS) en el flujo «Escritorio», probado al instalarse y abrirse en el CI; `windows/instalar-app.ps1`; Mi PC con «Windows 10 / 11» y sus pasos en PowerShell; prueba en `my-pc`; sin probar en un PC.
- 2026-12-30 · (este commit) · Tailscale en la instalación de todos los sistemas: los instaladores lo instalan y encienden; Mi PC paso 1-C; prueba en `my-pc`; sin probar en un PC.
- 2026-12-30 · (este commit) · Modelos GGUF por pestañas y tarjetas (estilo OpenRouter) y, por defecto, el mejor de cada área según la RAM del equipo (P036); prueba `mejores-modelos`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Método de proyecto: «Siempre» solo con proyectos o funciones nuevas y parada tras Tareas (P038 6a y 6b); prueba `metodo-proyecto`.
- 2026-12-30 · (este commit) · Consumo de Claude Code desde el inicio de cada proyecto, recuperado de sus registros en Debian (P038 punto 3, P003/P025); prueba `consumo-pasado`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Presentación, etapa 3 (P119, aprobada en P038): gráfico, diagrama, línea de tiempo, mapa de OpenStreetMap en tarjetas y respuesta en PDF; prueba `bloques-visuales`; sin probar en el móvil.
- 2026-12-30 · (este commit) · Modelo por especialidad: cada modo del chat con su modelo elegido o automático (P036 C, aprobado en P038); prueba en `mejores-modelos`; sin probar en el móvil.
- 2026-12-30 · (este commit) · APK `PyroHorns-1fddb9c.apk` descargado y comprobado (P040).
- 2026-12-30 · (este commit) · Dos cuentas A, B y D (P026): «Cuenta 1/2» al escoger el agente, cuenta de la terminal a elección, Claude Code con la suscripción en el chat general y relevo entre las dos cuentas; 238 pruebas OK; sin probar en el móvil.
- 2026-12-30 · (este commit) · Descargar videos con yt-dlp, etapa 1 (P118) e icono «Dos cuernos y llama» en el mosaico, el atajo y las notificaciones (P039); 240 pruebas OK y bundle de Android; sin probar en el móvil.
- 2026-12-30 · (este commit) · Selector automático que manda en el orquestador y niveles 1–5 (P014, P036 B) y PDF de varios chats con «Apunte didáctico» o «Tal cual» (P041); 242 pruebas OK; sin probar en el móvil.
- 2026-12-30 · (este commit) · Descargar videos: formato y carpeta en cada descarga, la última elección marcada y rutas guardadas (P044); 243 pruebas OK y bundle de Android; sin probar en el móvil.
- 2026-12-30 · `db4edfc` · APK descargado por trozos de `actions/artifacts/18273896767/zip` a `APK IA/apk/PyroHorns-db4edfc.apk` (140 979 167 bytes, SHA-256 `e5244cb82751851692dea63bee5f6072b52273e329060104edb7c7da3c7d1db0`), zip y `check-apk.py --sha db4edfc36e0a404f82f6fe64729da4a1c6614c7a` OK; CI, Android y Escritorio en verde; sin probar en el móvil.
- 2026-12-30 · Inicio de sesión: si el programa termina sin error pero la cuenta no quedó iniciada, ahora avisa con su salida y lo anota en el informe (antes era silencioso); tipos OK, 242/243 archivos de pruebas (falla solo cloud-agent por BusyBox); sin probar en el móvil. Código 137 de Claude Code = SIGKILL externo (ver conversación); sin cambio de código.
- 2026-12-30 · APK efebf7c descargado (SHA-256 55b275ef…ae195). Plan de verificación por ADB con tablet y quitar el límite de procesos: docs/planes/verificacion-adb.md (propuesta, sin código; espera decisiones).
- 2026-12-30 · ADB etapa 1: scripts/verificar-adb.sh (ficha, preparar, limite, cierres; genérico para cualquier Android; pregunta y explica antes de cambiar ajustes); 15 pruebas con adb falso OK; sin probar en la MatePad 11.5S. Falta confirmar en el equipo los nombres de los ajustes y demostrar el efecto (escenario de 60 procesos, F3).
- 2026-12-30 · APK 58ed3ae descargado de actions/artifacts/18284834674 a APK IA/apk/PyroHorns-58ed3ae.apk (140 983 263 bytes, SHA-256 7b560489…c32d58); zip y check-apk.py --sha OK; CI y Android en verde; sin probar en el móvil. La app es la misma que efebf7c (después solo cambiaron scripts y pruebas).
- 2026-12-31 · Descartado por el usuario: ejecutar el script de ADB desde la app (Debian o Claude). Sigue solo en el computador; plan §8.
- 2026-12-31 · Causa raíz del inicio de sesión de Claude que no quedaba: desde el 16/12 el «EOF» final del bloque de enrutamiento llevaba pegado « && claude auth login…» y bash lo tomaba como parte del here-document, así que la orden de entrar nunca corría (aviso «here-document … wanted EOF» del informe). Ahora el bloque va entre llaves y con salto de línea; prueba nueva tests/inicio-sesion-heredoc.test.ts (falla sin el arreglo, 5 fallos; con él, 7 ok); 244/245 archivos OK (solo cloud-agent por BusyBox); sin probar en el móvil.
- 2026-12-31 · APK 9dc1fc8 descargado a APK IA/apk/PyroHorns-9dc1fc8.apk (run 52869802484; zip y check-apk.py --sha OK); trae el arreglo del inicio de sesión de Claude; sin probar en el móvil.
- 2026-12-31 · Inicio de sesión de Claude: la casilla para pegar el código no salía porque el aviso «Paste code here if prompted >» no acaba en salto de línea y la app lee por líneas (comprobado con la salida real de claude 2.1.358); ahora sale en cuanto aparece la dirección claude.ai/oauth/authorize. Prueba nueva en tests/inicio-sesion.test.ts; sin probar en el móvil.
- 2026-12-31 · APK 9c03b69 descargado a APK IA/apk/PyroHorns-9c03b69.apk (run 52877378793; zip y check-apk.py --sha OK); trae la casilla del código de Claude; sin probar en el móvil.
- 2026-12-31 · (este commit) · Imágenes que nombra el agente, dibujadas en el chat del Taller (P053); tres entradas del 27/12 de ESTADO pasan a su bitácora; 246 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Lecciones de «Aprender informática»: diagrama responsivo y sin etiquetas montadas, lección compacta (P054); 247 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Imágenes de la respuesta también en el chat general, con las de internet al tocarlas (P055); 247 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Estilo de la lección en los diagramas del chat y de los cuadernos y en las guías de pasos (Mi PC, Inicio de sesión) (P056); 248 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Eliminar un proyecto del Taller: papelera de 7 días y borrado en GitHub con copia .zip, nombre exacto, huella o PIN y 10 s (P057); 249 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Integraciones de P058: Arsenal OSINT con lista MIT de huella fijada y «A la terminal», tableros por proyecto con línea de tiempo y publicar en la web con GitHub Pages; 250 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Inicio de sesión: la tarjeta de OpenCode explica que la clave se crea con el correo en opencode.ai, con botón para abrirla, y la nota de la terminal nombra solo el botón de cada agente (P059); 251 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · CI en verde otra vez: la prueba del inicio de sesión de Claude ya no escribe en /root (el CI no corre como root); solo prueba.
- 2026-12-31 · (este commit) · APK `60c6dc7` descargado y comprobado (con todo hasta P059); CI arreglado (prueba sin /root).
- 2026-12-31 · (este commit) · Estudio mejorado (P061): modelo para estudiar con OpenCode → Claude Code → chat, chat del cuaderno con mínimo de parecido y citas con página, podcast guardado con voces propias y video con ilustraciones; Kotlin nuevo voiceToFile y pdfRenderPage; 252 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Nota: los botones de arriba (Fijar, Color, Hacer lista, Etiquetas…) van en filas que se acomodan en vez de una franja que se cortaba a la derecha (P062); 253 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Videos: guardar en una carpeta del teléfono fallaba con «Illegal character in path» por los corchetes del nombre de yt-dlp («[id]»); fileUri codifica esos caracteres (también en Archivos del proyecto y Nubes) (P063); 254 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Mi PC: paso 5 «Ver y manejar la pantalla del PC» con RustDesk (app oficial en PC y teléfono, por la IP de Tailscale, sin empaquetar nada AGPL) y atajo «Ver la pantalla del PC» en Explorar (P064); 255 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Probadores con IA (P065): pantalla en el Taller para lanzar agentes (Claude Code, OpenCode o Codex) que usan el APK de Actions en teléfonos virtuales de GitHub, con el repositorio JoytaHkN/pyrohorns-probadores (plantilla MIT) creado y preparado; probado de punta a punta sin modelo; 256 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Habilidades de animación y 3D (P068): teardown, anatomy, factory, seecode y anima en el catálogo (solo Taller, MIT, fijadas), sus páginas en la vista previa sin deformarse y con vista de escritorio; probadas aquí con Node; 257 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · APK `fb327b7` descargado y comprobado (con todo hasta P065) (P067).
- 2026-12-31 · (este commit) · Animación fuera del Taller (P068, etapa 2): diagramas del chat y de los cuadernos con seecode, «🎞 Explicación animada» en el Estudio y «🧩 Simulador 3D» en 7 lecciones, con el agente de «Estudia con…»; Chromium y ffmpeg al instalar la categoría; probado aquí con OpenCode; 258 pruebas OK; sin probar en el móvil.
- 2026-12-31 · (este commit) · Selector de modelos ordenado y OpenCode de pago (P069): la llave de opencode.ai se conecta como integración OpenCode Go y Zen (OpenCode 2.7 ya no leía auth.json); fichas arriba, suscripciones primero, rueda plegada, ventanas que se desplazan; 259 pruebas OK; sin probar en el móvil.
- 2026-12-31 · `03ea30c` · «✨ Explicar el informe» en Diagnóstico (P071, última de las 4 funciones de la parte 2): botón bajo «Generar informe completo» y solo activo con informe; tres apartados (En pocas palabras / Posibles problemas / Qué puedes hacer); si el informe lleva textos del usuario y lo lee Claude, pide confirmación antes de enviarlo. Prueba `explicar-informe` (27). Sin probar en el móvil.
- 2026-12-31 · `9c74d01` · Rueda de modelos: avisa cuando el buscador deja fuera el modelo elegido (P072; corrige el punto 11 de P028). La consulta del usuario sobre la rueda sigue abierta: propuesta con maqueta `selector-modelos.html`.
- 2026-12-31 · (este commit) · Selector de modelos por grupos (P072, decisión B del usuario): con 8 modelos o menos, la rueda de siempre; con más (los 42 de OpenCode), desplegable por grupos como el del chat general (⭐ OpenCode Go primero, proveedores plegables con ✓ y buscador). `lib/model-wheel.ts` (WHEEL_MAX, groupModels, defaultOpenGroup, filterOptions), `components/model-group-picker.tsx`, Taller (`agent-options.tsx`); en el chat general la rueda total solo con ≤ 8. Prueba `model-group-picker` (18); 269 archivos de pruebas OK. Sin probar en el móvil.
- 2026-12-31 · (este commit) · APK `79bbf48` descargado y comprobado (141 487 071 bytes, SHA-256 `64508f5b…94ae73db`; trae todo hasta P072, incluido el selector de modelos por grupos). CI, Android y Escritorio en verde.
- 2026-12-31 · (este commit) · «Ubicar foto» no mostraba el GPS de fotos que lo tenían (P073; captura del usuario): causa = el Selector de fotos de Android borra la ubicación de la copia. Decidido A: leer el archivo original (permiso `ACCESS_MEDIA_LOCATION`, `photoGps` nativo por MediaStore con lectura directa y respaldo `setRequireOriginal`; `recuperarGps`/`gpsDesdeJson` en `lib/photo-location.ts`). Kotlin nuevo: falta que compile el run de Android. Prueba `photo-location`; 269 archivos OK. Sin probar en el móvil.
- 2026-12-31 · (este commit) · El botón «Detener» del chat general no reaccionaba y seguía generando (P074; captura del usuario): causa = el bucle de streaming no cortaba al abortar y reponía «streaming». Arreglo: corte inmediato (`if (ctrl.signal.aborted) break;`) en el bucle del chat y el de visión, y aborto antes del volcado final (`lib/engine.ts`). Prueba en `logic`; 269 archivos OK. Sin probar en el móvil.
- 2026-12-31 · `cef96dc` · P075, etapa 2: herramienta «Sensores» con pestañas; acelerómetro y magnetómetro mediante expo-sensors, sonómetro dBFS y luz con módulo Kotlin; gráficas, pausa/continuar y CSV; 271 archivos y bundle Android OK. Android Actions `53016578578` en verde; sin probar en el móvil.
- 2026-12-31 · `e342f3e` · P076: WhatsOSINT queda anotada como integración futura propuesta en Arsenal OSINT; por decisión del usuario, solo planificada, sin integrar código ni dependencias.
- 2026-12-31 · `bf7474f` · P077: el Taller reconoce el límite gratuito de OpenCode y reintenta una vez con el modelo Go equilibrado de la fase antes del relevo, solo si aún no produjo salida; si era una selección manual gratis y Go responde, deja seleccionado ese Go. 271 archivos OK; CI `53022338040`, Android `53022338098` y Escritorio `53022338160` en verde; sin probar en el móvil.
- 2026-12-31 · `49d38a9` · P078: descripciones de modelos bajo los nombres en el Taller, chat general, rueda, grupos y Reparto; combinan usos P071 y datos publicados/declarados, con fallback explícito si no hay perfil. Tipos y 272 archivos de pruebas OK; CI `53030226081`, Android `53030226074` y Escritorio `53030226073` pendientes; sin prueba visual en móvil.
