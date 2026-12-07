# Copia de ESTADO.md antes de quitar la Autoprueba (2026-12-07)

# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-12-06 · Claude Sonnet 5.5 en and-code (P99, depuración, LoRA)

## Dónde estamos
- **⚠ 2026-12-07 (día antes del plazo del 08): dedicarse SOLO a comprobar las pruebas pendientes del APK** (pedido del usuario): leer
  la última Autoprueba, arreglar lo que falle y pedirle lo que falte, para que el 08 esté todo bien. Nada nuevo ese día. **07:** 114–116 ✓; 112 y 60 arreglados (compilación 308, sin probar). Quedan 110, 111, 2, 81, 90–92 y repetir las ✗ de la 264.
- **P83–P86 (2026-12-03, sin tocar el APK):** batería M2 escrita (`docs/m2-pruebas.md`, 100 casos); **intro P83 decidida** (visor
  `mockups/intro/`, se programa tras el 08); **P84: la copia de Android no funcionaría** (modelos en `filesDir` > 25 MB; opciones en
  `PLAN.md`); planes de V4 generar imágenes (P85) y F-Droid (P86). **Aprobado todo** (decisiones en `PLAN.md`, final): M2 + 40 casos chilenos, P84 = solo
  modelos. **P87: fuente Sora en toda la app** (aplicada a petición del usuario; casilla 104, sin probar). El resto del APK, tras el 08.
- **P89 (2026-12-03, pedido del usuario):** **intro P83** (sale tras cada actualización, espera el modelo ≤ 8 s, un toque la salta),
  **iconos de color A** en el menú y la barra del chat (`ColorTile`), alarmas/eventos/temporizadores del modelo **solos con «Deshacer»**
  (la alarma abre el Reloj), «abre el evento» abre su día, `</think>` suelto oculto, «Describir»/«Transcribir» en el adjunto. 105, 106 nuevas; 5, 24, 103 de nuevo. Sin probar.
- **P90 (2026-12-04, opción b):** los «congelados» (49, 85, 93–95) eran **calor crítico** (térmico 3–4 toda la tarde) con Nemotron 4B
  (3,5–4,4 GB): todas las pantallas a ~10 imágenes/s y 3 cierres «señal 9». Con térmico ≥ 3 el modelo usa 3 núcleos; se descarga tras 5 min sin usar. Casilla 107.
- **P91 (2026-12-04, decidido por el usuario, sin esperar al 08):** iconos **3D** únicos (`Tile3D`) en toda la app, Agente con
  desplegables, **logos de los modelos**, **ideas del día** (Hacker News, en español con el modelo), **un solo arranque** (la intro es el
  inicio, sin «Continuar»). Casillas 105, 106 de nuevo y 108 nueva. Sin probar. Detalle en `PLAN.md` §P91.
- **P84 + P92 (2026-12-04):** la copia de Android solo guardaba las preferencias (ni base ni sobre S8): ahora todo salvo modelos (y
  voces en la nube). Iconos legibles en oscuro; logos o iniciales en Ajustes → Apariencia (109). CMake de whisper sin carrera. Sin probar.
- **M6-1 + M6-2 (2026-12-04, opción b):** plantilla Jinja oficial de cada GGUF (`common/chat`; Profundo con `enable_thinking`, sin el
  parche `<think>`) y gramática perezosa para ```accion. **Autoprueba 274:** «plantilla jinja ok» en el móvil; 105–109 ✓; 110 sin probar.
- **P93 (2026-12-05):** alarma «configurada» sin ponerse (```json): gramática con cualquier ``` y listas JSON; razonamiento de Gemma 4
  separado. **P94 VPN propia: decidida** (aviso + bloqueo opcional si cae; `.conf` solo en el almacén
  seguro); sin programar (N0–N3 en `PLAN.md`).
- **P95 (opción a, 2026-12-05):** normalizador de órdenes + evaluador `scripts/eval-ordenes.ts`. Reales 25→8 errores (−68 %),
  validación 9→8 (−11 %): **no llega al 70 %**; propuesta la opción (b), LoRA para LFM3 (`PLAN.md` §P95). **P96** (aprender sola y
  autoevaluarse): propuesta con decisiones 1–4 en `PLAN.md`.
- F1, F1.1 y F1.5 cerradas. **v0.2 cerrada el 2026-12-02** por decisión del usuario, con deuda (`PLAN.md` §5). **v0.3 «Notas y archivos» cerrada en código el 2026-12-02** (falta probar 98–100 en el móvil). Antigravity queda al final (decisión del usuario).
- Hecho y en el APK: chat local (GGUF), descargas de modelos con versión sin restricciones (P44), asistente y planilla,
  voz sin nube, orbe de cristal color fuego dentro y fuera de la app (asistente del Huawei), segundo plano (P41), vidrio
  satinado sobrio en toda la app (claro y oscuro), Autoprueba con control por accesibilidad y capturas (P45).
- P47–P61 (voces, dictado, orbe, búsqueda, perfil, memoria del modelo, datos de contacto): `docs/historial/bitacora-p47-p61.md`.
  Visores fuera del repo en `APK IA/mockups/` (cómo abrirlos: `AGENTS.md`).
- **APK vigente:** ver la última línea de `docs/historial/compilaciones.md`.
- P61–P75 (v0.3, Autoprueba rápida, pendientes prioritarios, datos de contacto, franja del orbe, regla de memoria, Autoprueba rápida, pendientes prioritarios, cierres «señal 9»,
  lentitud por falta de memoria del teléfono): `docs/historial/bitacora-p61-p72.md`. Siguen abiertos: dictado del nombre de un
  contacto de 6 palabras (3, 23, 44, 77), cierres «señal 9» con la app visible (65; el `latido` de cada 30 s los registra),
  rendimiento con el teléfono sin memoria (68, 85) y 1 y 2 (sin detalle: ahora la Autoprueba pregunta «¿Qué pasó?» al marcar ✗).
- **P82 (2026-12-03):** **modelos de imágenes aparte** (decidido por el usuario): apartado «Imágenes» en Modelos y «Para imágenes» en el
  selector; se clasifican solos (tipo o nombre VL/Vision/MiniCPM-V/LLaVA); no conversan (si quedó uno fijado, el chat usa el del modo) y
  la foto la mira el elegido (o el primero listo). Guion único para las casillas de dictado 1, 2, 3, 23, 44 y 77 (`pruebas-movil.md`).
- **Autoprueba 252 + capturas (P80):** el cristal ya se nota, pero «no igual que el visor» y faltan los iconos de color del visor.
  **P81:** iconos de color (emoji del teléfono) en las baldosas, Notas 📝 y Agenda 📅 propios, sin duplicar en «Servicios» lo que ya está en
  los accesos rápidos, cristal claro más translúcido. En el modo de voz, Qwen3-VL mezcla chino («El元首») y oye mal: propuesta de un
  «modelo para imágenes» aparte del de conversar → **hecho en P82**.
- **P80 (2026-12-03):** vidrio B (claro) y D (oscuro) en toda la app (fondo con luces de color y tarjetas translúcidas); el complemento
  de visión se libera tras cada imagen. 65, 68 y 102 pedidas de nuevo. Sin probar.
- **Autoprueba 249 (P79):** 91 bien, 8 fallan. **102 y 68:** «no noto el cristal satinado, lo sigo viendo blanco» → visor con propuestas
  A–D en `mockups/vidrio/`; **elegido B (claro) y D (oscuro)**, aplicado en P80. **65:** no se corta la
  generación, pero no respondía un rato y luego todo de golpe: era el chat con Qwen3-VL 4B (proceso 4,5 GB, teléfono sin memoria) con el complemento de visión aún cargado; P80 lo libera tras cada imagen. **2 y 3:** con música fuerte se confunde; 2 no muestra el aviso.
- **P79 (2026-12-03):** toda casilla marcada ✗ sale en «Pendientes prioritarios» hasta marcarla ✓ (pedido del usuario). Vidrio más
  premium en toda la app (reflejo satinado, sombra, separadores y flecha como en Ajustes de Apple, trazo de fuego bajo el título) y
  Ajustes con tarjeta de PyroHorns y accesos rápidos. 102 pedida de nuevo. Sin probar.
- **Autoprueba 246 (P78, 2026-12-03):** 89 bien, 10 fallan. **99 ✓** (automática y a mano) y **103 ✓**: Qwen3-VL leyó «PYRO 2026» en
  **9,7 s** (antes 205 s) y a mano también. **102 ✗** sigue con la marca de la 244, sin detalle. El resto de ✗ son marcas antiguas (229):
  68, 1, 2, 65, 85 y los contactos dictados (3, 23, 44, 77).
- **Autoprueba 244 (P78):** 87 bien, 12 fallan. **99 ✗ de nuevo:** causa real hallada: en Expo 58 `File.write()` es asíncrona y no se
  esperaba (el destino medía 0 B); arreglado en Archivos, la Autoprueba y la copia de imágenes. **103:** la prueba automática no corría en la
  rápida (ahora sí, al final). A mano: «Detener» no respondía (la codificación de la imagen no se podía cortar y tardaba 3-4 min) y la
  imagen compartida desaparecía (la recogía el chat de debajo). MiniCPM-V devolvió 0 letras (`find_slot: non-consecutive token position`,
  posible fallo del motor con sus cortes de imagen); Qwen3-VL sí respondió (205 s). P78: Android reduce la foto a 896 px (y lee WebP/HEIC),
  `image_max_tokens` 512, «Detener» corta la codificación y marca al instante, y el adjunto compartido lo toma el chat visible. **102 ✗ sin detalle.**

## Siguiente paso (orden)
1. **Usuario:** cerrar apps pesadas al probar (la memoria del teléfono está al límite); marcar los «Pendientes prioritarios» (las esenciales, ver `PLAN.md` §5); escribir el contacto en «Grabar frases» y grabar una frase con ruido fuerte.
2. M6 (plan antes de programar); pasar M2 en el móvil. Probar 99 (arreglado) y 101 (arriba en «Pendientes prioritarios»). Después, lo pendiente: F29-2 nubes (necesita que registres cuentas de desarrollador) · P44 visión · M2 · fonética de contactos. **Al final:** P59 Antigravity (plan en `PLAN.md` §5).
3. **P44/P77 (decidido 2026-12-02: alcance c, ambos modelos, 3 orígenes):** V0 hecha (`mmproj` en `datasets/mmproj`) → V1 compilada en CI → V2 y V3 escritas (imagen en el chat, desde Archivos y Compartir, y «Texto» para transcribir; casilla 103 y prueba automática `vision`; sin probar) → `mtmd` nativo → V2 adjuntar imagen → V3 OCR → V4 generar imágenes (plan aparte). Ver `PLAN.md` §P77. Antes: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, resto del núcleo** (la regla de memoria ya está, P66): salida restringida, plantillas Jinja, tokenizador real y compactado.
   Incluir P39-3. Fuera de v0.2 (decisión A = a, 2026-12-01).
5. M2 (10–20 pruebas en español por modo).

**Límite de pruebas (M3-c, decidido el 2026-12-02):** **1 semana** con cambios del APK sin probar (ya no se cuentan bloques).
Lo de P61–P68 se instaló el 2026-12-01: plazo **hasta el 2026-12-08** para probarlo; pasado el plazo, no añadir más cambios al APK.

## Pendiente de decisión del usuario
- **P96 + P70 hechos (2026-12-05, sin probar):** diario de órdenes, memoria de formas de decir (tabla cifrada v10, pregunta la 1.ª vez),
  Ajustes → Aprendizaje (informe semanal, sugerencias, exportar) y atajos de segundo plano. Casilla 111.
- **P97–P98 y P94 (2026-12-05, sin probar):** fonética «gn», leer la página si se pide, casillas 11/29/32/45/46 automáticas, acción
  `llamar` del modelo, **VPN propia** (WireGuard, proceso «:vpn», mosaico; casilla 113; compiló a la primera) y datos/scripts del LoRA
  (`docs/lora-kaggle.md`). **P85 generar imágenes:** stable-diffusion.cpp (fijado, 28 MB, `scripts/vendor-sd.sh`) + SD 1.5 Q4_0 (casilla 114). **2026-12-06:** «Prueba de imágenes» arreglada (no podía crear su carpeta); imágenes a la galería y ampliables, «@dibuja», elegir generador y complementos descargables en la app (casilla 116, compilación 305). Velocidad (opción b): CFG 1 + TAESD; casilla 114: medido 137 y 177 s (antes 442); falta tu opinión sobre la calidad.
- Nada abierto: el 2026-12-05 aprobó todas las recomendaciones (`PLAN.md`, «Decisiones del 2026-12-05»). Tareas suyas: export de
  ChatGPT a `APK IA/datasets/`, sesión en Kaggle para el LoRA, casilla 110.

## Avisos para el agente
- El 2026-11-29 hubo **dos sesiones a la vez** sobre este repo: revisar `git status`, `git log` y procesos antes de editar.
- Las capturas de `APK IA/diagnosticos/capturas-*` pueden llevar el historial de llamadas y nombres: leer solo lo necesario,
  no repetir datos personales y nada de ello al repositorio.
- El usuario escribe a menudo dictando; confirmar decisiones ambiguas.

## Abierto (sin decisión)
- F-Droid no admite la biblioteca de voz precompilada: antes de publicar allí hay que compilarla desde el código.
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
