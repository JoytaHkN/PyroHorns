# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md` · Pruebas en el móvil: `docs/pruebas-movil.md`.

**Última actualización:** 2026-12-01 · Claude Sonnet 5.5 en and-code (P65)

## Dónde estamos
- F1, F1.1 y F1.5 cerradas. **Hito en curso: v0.2 «Asistente local fiable»** (`PLAN.md` §5). Después, v0.3.
- Hecho y en el APK: chat local (GGUF), descargas de modelos con versión sin restricciones (P44), asistente y planilla,
  voz sin nube, orbe de cristal color fuego dentro y fuera de la app (asistente del Huawei), segundo plano (P41), vidrio
  satinado sobrio en toda la app (claro y oscuro), Autoprueba con control por accesibilidad y capturas (P45).
- P47–P61 (voces, dictado, orbe, búsqueda, perfil, memoria del modelo, datos de contacto): `docs/historial/bitacora-p47-p61.md`.
  Visores fuera del repo en `APK IA/mockups/` (cómo abrirlos: `AGENTS.md`).
- **APK vigente:** ver la última línea de `docs/historial/compilaciones.md`.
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
- **P64 y P65:** la franja «A · Cintas fuego» (85) sustituye al orbe redondo fuera de la app y en el modo de voz. El botón del
  cuadro de texto sigue redondo. En los registros aún no figura dibujada en el teléfono. Sin probar (94, 95).
- **Autoprueba 212:** 21 bien, 4 fallan: 3, 23, 77 (voz sintética: falta `pruebas/audio/contacto.txt`) y 2 (la prueba transcribe
  sin el filtro «hay voz» que sí aplica la app: fallo de la prueba, sin corregir). Con la voz del usuario, Canary pasa 24, 43, 49,
  73 y 74 (la ñ bien). Grabadas las 20 en silencio; **ninguna con ruido**.
- **Cierres por memoria (criterio 3, sin programar):** 08:48 (4,9 GB), 12:05 LOW_MEMORY (5,7 GB) y 12:41 (5,9 GB) con modelos
  grandes (Nemotron Bolt, Qwen3-VL); teléfono en térmico crítico (43 °C) con 11 % de batería.
- La lentitud de las compilaciones 137–144 era **calor** (37–46 °C), no el diseño.

## Siguiente paso (orden)
1. **Usuario:** instalar P65, probar 89–95, escribir el contacto en «Grabar frases» y grabar con el motor encendido.
2. Cerrar v0.2; después, **P59-AG-0** (Antigravity: prueba en el móvil).
3. P44: ver imágenes y OCR (llama.cpp multimodal con Qwen3-VL o MiniCPM-V + `mmproj`); después, generar imágenes
   (`stable-diffusion.cpp`, función grande). **Antes de programar: proponer el plan.**
4. **M6, núcleo del motor:** regla de memoria al cargar (con «Cargar de todos modos»), salida restringida, plantillas Jinja,
   tokenizador real. Incluir P39-3 (instrucciones del asistente en la preparación del modelo).
5. M2 (10–20 pruebas en español por modo) y v0.3 (P28-F1 + P30-1, P29-F1, P28-F5).

**Límite de pruebas (M3-c):** máximo 3 bloques que cambien el APK sin probar. **Superado** por pedido del usuario (P61–P65
sin marcar a mano): no añadir más hasta que pruebe.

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
