# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-12-01 · Claude Sonnet 5.5 en and-code (P74)

## Dónde estamos
- F1, F1.1 y F1.5 cerradas. **v0.2 cerrada el 2026-12-02** por decisión del usuario, con deuda (`PLAN.md` §5). **v0.3 «Notas y archivos» cerrada en código el 2026-12-02** (falta probar 98–100 en el móvil). Antigravity queda al final (decisión del usuario).
- Hecho y en el APK: chat local (GGUF), descargas de modelos con versión sin restricciones (P44), asistente y planilla,
  voz sin nube, orbe de cristal color fuego dentro y fuera de la app (asistente del Huawei), segundo plano (P41), vidrio
  satinado sobrio en toda la app (claro y oscuro), Autoprueba con control por accesibilidad y capturas (P45).
- P47–P61 (voces, dictado, orbe, búsqueda, perfil, memoria del modelo, datos de contacto): `docs/historial/bitacora-p47-p61.md`.
  Visores fuera del repo en `APK IA/mockups/` (cómo abrirlos: `AGENTS.md`).
- **APK vigente:** ver la última línea de `docs/historial/compilaciones.md`.
- **P61–P65 (sin probar a mano: 89–95):** datos de contacto fuera de los modelos (los contesta la app); «guardada como X» y dos datos a
  la vez; Autoprueba → «Grabar frases» (usa la voz del usuario); la franja «A · Cintas fuego» (85) es el orbe por defecto fuera de la
  app y en el modo de voz (el botón del cuadro de texto sigue redondo; el orbe de fuera se veía cortado con ventanas flotantes:
  causa sin confirmar y la franja aún no figura dibujada en los registros). **Criterios de cierre de v0.2 aprobados** (2026-12-01).
- **Autoprueba 216 (con grabaciones del usuario, silencio y ruido):** 21 bien, 7 fallan. Canary acierta con la voz real (24, 49, 73,
  74 en silencio; en ruido 43 dice «realizó» por «realiza»). Siguen 3, 23 y 77 por falta de `pruebas/audio/contacto.txt` (el
  usuario no lo escribió) y la 2 (arreglada en P66). **Las grabaciones con motor tienen ruido 0,004: no reproducen el problema
  del fin de habla** (el umbral topó en 0,03 en el auto): hace falta una con ruido fuerte. `AudioTrack_Buffer_Timeout`: 0 en los
  dos últimos informes (pocas lecturas: sin evidencia suficiente).
- **Cierres por memoria (08:48, 12:05, 12:41, 15:03):** Nemotron Bolt (RSS hasta 6,1 GB) + and-code abierto (2,2–4,6 GB libres).
  Los modelos de siempre (Nano 4B, Dory: ≈ 5 GB) no cambiaron con P60. Chat de planificación de 11:57–12:41 sin respuesta guardada
  y plan a 2,7 tok/s con el teléfono a 40 °C. Evaluaciones: `docs/evaluaciones.md` (script 2/10, plan 4/10).
- **Autoprueba 218 (LFM3):** 21 bien, 4 fallan (3, 23, 77, 44). La **regla de memoria funcionó** (20:52: avisó dos veces de Bolt con
  3 GB libres) y **no hay cierres nuevos** desde las 17:45. La 2 ya pasa. Con la voz del usuario Canary acierta 24, 43, 49, 73 y 74
  también con ruido. 3/23/77 (nombre solo) y 44 con ruido no llevan al contacto aunque el contacto ya está guardado: P67 añade al
  informe el parecido (sin nombres) para ver si es oído o búsqueda. Fotogramas lentos: solo durante la Autoprueba. La franja sigue
  sin aparecer en los registros (no se abrió el orbe).
- **Autoprueba 220:** mismos 4 fallos (3, 23, 44, 77) y **0 marcas a mano**. Causa de los fallos: la prueba comparaba lo oído con el
  primer contacto que coincidía con lo escrito (6 palabras) y no con lo escrito (2–3): el dictado acertó. Y causa de las ≈ 70
  casillas «sin probar»: **la Autoprueba borraba las marcas a mano en cada compilación nueva** (6 hoy).
- **Autoprueba 222:** 54 bien, 4 fallan, **33 marcas a mano (todas ✓)**, entre ellas 89–96 (franja fuera y dentro de la app, regla de
  memoria, ventanas flotantes). Capturas del usuario: la franja se ve bien en el modo de voz (tema claro) y sobre otras apps.
  Siguen 3, 23, 44, 77: lo oído se parece solo un 54–57 % a lo escrito (2 palabras de un contacto de 6): **el dictado de ese nombre
  falla de verdad** (Canary y whisper base). Propuesta: búsqueda de contactos por sonido (fonética española), sin decidir.
- **Autoprueba 225:** 57 bien, 5 fallan (3, 23, 44, 77 y **65**), 36 marcas a mano ✓ (36, 88, 97 incluidas). **65 falla:** Android mató la
  app (señal 9, «visible», 3 GB libres, térmico 0) a mitad de una respuesta en el modo de voz (la franja ya se dibuja: 1276×298). No es
  memoria ni calor; varios cierres del día tienen la misma forma. Causa sin confirmar: sospecha del gestor de energía de Huawei.
  **P70:** registro cada 30 s (`latido`: memoria, térmico, batería, pantalla, servicio) para verlo la próxima vez.
- **Autoprueba 229 (el usuario marcó todo):** 84 bien, 9 fallan; 64 marcas ✓ y 8 ✗ (1, 2, 3, 23, 44, 77, 65, 68, 85 con las auto).
  **Lentitud y fallos de pantalla: el teléfono está sin memoria** (swap 4 de 6 GB, 0,5 GB libres; con la app abierta 3,4–3,9 GB, y
  la Autoprueba completa llega a 5 GB con Nemotron y Dory). La app en sí va bien: tok/s 15 (como siempre) y fotogramas con p90 de
  8–10 ms. Los cierres «señal 9» ocurren con la app visible y 3 GB libres (sigue sin causa; el `latido` ya lo registra).
- **P74 (v0.3, P29-F1 + P28-F5):** Ajustes → **Archivos** (carpetas del selector del sistema; leer, copiar y mover con confirmación) y
  Ajustes → **Apps predeterminadas**; «Compartir → PyroHorns» abre una nota nueva sin guardarla sola. Comprobación automática de
  archivos; a mano 99 y 100. Sin probar.
- **P73 (v0.3, F28-1 + P30-1):** notas propias (editor con título y Markdown, buscador, «busca en mis notas…» en el chat). Prueba
  automática incluida; a mano solo la 98 (ver las pantallas). Sin probar.
- **P72:** Autoprueba **rápida** por defecto (sin Nemotron ni Dory, que pasan desde hace 12 compilaciones) y completa a petición.
- **P69/P71:** «★ Pendientes prioritarios» arriba del todo en la Autoprueba (pedido del usuario): **toda casilla a mano sin marcar** sale
  ahí (lo nuevo o pedido de nuevo primero) y al marcarla pasa a su grupo; si cambio algo ya marcado, vuelve (`priority`).
- **P68:** juzga el nombre dictado contra lo que el usuario escribió; las marcas a mano se conservan entre compilaciones y el
  informe dice en cuál se pusieron. Sin probar.
- **P66:** regla de memoria al cargar (M6, opción a), prueba de la casilla 2 con filtro de voz, depuración (compilador estricto,
  `outlineStyle` solo en web). Sin probar (96). Plan de acción revisado en `PLAN.md` §5.
- La lentitud de las compilaciones 137–144 era **calor** (37–46 °C), no el diseño.

## Siguiente paso (orden)
1. **Usuario:** cerrar apps pesadas al probar (la memoria del teléfono está al límite); marcar los «Pendientes prioritarios» (las esenciales, ver `PLAN.md` §5); escribir el contacto en «Grabar frases» y grabar una frase con ruido fuerte.
2. Probar 98–100 (arriba en «Pendientes prioritarios»). Después, la lista de pendientes: F28-2 agenda propia · F28-3 enlaces · F29-2 nubes · P44 visión. **Al final:** P59 Antigravity (plan en `PLAN.md` §5).
3. P44: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, resto del núcleo** (la regla de memoria ya está, P66): salida restringida, plantillas Jinja, tokenizador real y compactado.
   Incluir P39-3. Fuera de v0.2 (decisión A = a, 2026-12-01).
5. M2 (10–20 pruebas en español por modo) y v0.3 (P28-F1 + P30-1, P29-F1, P28-F5).

**Límite de pruebas (M3-c, decidido el 2026-12-02):** **1 semana** con cambios del APK sin probar (ya no se cuentan bloques).
Lo de P61–P68 se instaló el 2026-12-01: plazo **hasta el 2026-12-08** para probarlo; pasado el plazo, no añadir más cambios al APK.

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
