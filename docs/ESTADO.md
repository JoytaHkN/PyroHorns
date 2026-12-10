# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.

**Última actualización:** 2026-12-09 · Claude Sonnet 5.5 en and-code (auditoría de privacidad y más herramientas)

## Dónde estamos
- **2026-12-07, decidido por el usuario: la Autoprueba ya no existe.** Fuera la pantalla, las casillas, la guía con anillo, «Grabar
  frases», las capturas y la «Prueba de imágenes». El control de alarmas por accesibilidad pasa a Ajustes → «Alarmas sin tocar nada».
  Reglas nuevas en `AGENTS.md`: el agente verifica; el usuario usa la app y avisa de errores. Casillas antiguas: `docs/historial/pruebas-movil.md`.
- En el mismo APK: «léeme la página» abre la fuente de la respuesta anterior y la app contesta ella si puede llamar. Sin probar.
- Hecho y en el APK: chat local (GGUF), descargas, asistente y planilla, voz sin nube, orbe dentro y fuera, visión, generar imágenes,
  notas, agenda, archivos, VPN propia, aprendizaje. Detalle: `docs/historial/bitacora-p77-p103.md` y anteriores.
- **APK vigente:** última línea de `docs/historial/compilaciones.md`.

- **Imágenes (2026-12-07, sin probar en el móvil):** salían mujeres o bebés porque el texto llegaba mal traducido o en español (visto en
  «Texto usado»). Ahora: traducción literal; si queda en español se prueba con Qwen3/LFM3 y, si no, no se genera; el informe trae
  `imagen_traduccion`. Causa confirmada en el informe: Nemotron Bolt no cabía (`no_cabe`, 3,2 GB libres) y el error se callaba. Atención flash **quitada**: medida aquí,
  misma imagen y 43 % más lenta. Nemotron Bolt ya no razona con Profundo apagado.
  **SD 1.5 quitado** (pedido del usuario).
- **Más generadores (2026-12-08, probados en el PRoot con el motor del APK; sin probar en la app):** DreamShaper, Realistic Vision 6,
  AnimeMix LCM (a veces omite objetos) y SDXS (1 paso, ≈ 8× más rápido, menos detalle). Se eligen desde «@» o en Modelos.

- **Alias de contactos (2026-12-08, sin probar):** «mamá la tengo guardada como Ma» se aprende y «llama a mamá» busca «Ma».

## Siguiente paso (orden)
0. **Pedido del 2026-12-08:** cerrar pendientes cuidando la velocidad; orden en `PLAN.md` (final). Hecho: recorte del historial por bloques (simulado: 4394 → 423 tokens
   releídos por turno en 80 turnos; sin medir en el móvil) y 3,2 caracteres por token. Fórmulas legibles. Nombres largos: sin cambio (Canary, el
   dictado en uso, acertó en la Autoprueba 304). Accesibilidad recortada a confirmar alarmas (sin capturas ni gestos) y repuesta la
   medida de fluidez que se rompió al quitar la Autoprueba. Grupo 1 cerrado; sigue el grupo 2 (planes para aprobar).
   En el móvil (informe 2026-12-07 12:45): el traductor de reserva de imágenes funcionó.
1. Esperar los errores que el usuario encuentre usando la app y arreglarlos (causa primero).
2. Lo que falta de la v1 está abajo (depende de cuentas o equipo del usuario).

- **2026-12-09:** gesto «atrás» (cierra lo abierto → conversación anterior → pantalla anterior; en el inicio no sale), sin probar.
  Revisión con floorplan (MIT, mapa en `APK IA/mockups/floorplan/`): sin hallazgos graves; `engine.ts` pasa de 1.100 líneas.

- **2026-12-09:** PDF escaneados (reconocimiento de texto, español) y asistente «Crear biblioteca», sin probar en el móvil; falta un PDF real suyo para medir.

- **2026-12-09:** progreso global de descargas, selector con Drive, adjuntos/cámara, vista previa, opciones sobre la marcha, dictado en el Taller y lupa, lista de espera, bibliotecas a elegir, auditoría y menú A+, Idiomas (inglés, chino, ruso, alemán y francés): programados, sin probar.

- **2026-12-09 (noche):** Auditoría ampliada, sin probar en el móvil: «Privacidad de las apps» (permisos concedidos → qué datos ve cada una, nota de riesgo) y «Revisar un APK» (manifiesto, sin instalar), módulo nativo `PyroHornsAppAudit.kt` (idea de NOIR, MIT); herramientas nuevas OSV-Scanner (Apache-2.0, huella fijada), Lynis (GPL-3.0) y Nmap+Vulscan (`COPYING.TXT` GPL-3.0; GitHub no la detecta por una marca de fusión rota en el archivo), bajadas al Debian de la app, ninguna en el APK; informe → «Guardar como nota». Enlaces nuevos en Ciberseguridad.

- **2026-12-09 (noche), decidido «según la recomendación»:** (1) imágenes: botón «Rápido: 4 pasos» en Modelos (apagado por defecto); (2) **Modelo 3D** (menú → Trabajar): el modelo escribe OpenSCAD, se rechaza código que lee archivos y Debian genera STL + vista previa (`src/lib/scad.ts`, `src/app/modelo3d.tsx`); sin probar en el móvil ni con OpenSCAD real; (3) Estudio, notas A y calendario ya estaban programados. **Fuera de lo aprobado:** Qwen4-35B descartado, Ghidra/radare2 y Manim sin plan.

- **2026-12-09 (noche), «Nubes»** (menú → Trabajar): rclone 1.76.0 en Debian (huella fijada), Drive, OneDrive y Dropbox; inicio de sesión en el navegador del teléfono, ver carpetas y «traer a una biblioteca» (`src/lib/nubes.ts`, `src/app/nubes.tsx`). Órdenes probadas aquí con rclone real y una carpeta local; **sin probar con una cuenta ni en el móvil**. Solo lectura de Drive opcional (apagado). La llave queda sin cifrar dentro de Debian.

- **2026-12-09 (noche), notas estilo Notion:** tablero Pendiente/Haciendo/Hecho (por etiqueta), subpáginas (título «Padre / Hija»; renombrar la padre no renombra las hijas) y tablas Markdown en vista previa y chat. Arreglado: «Plantillas» solo ofrecía 3 de 5 (Android admite 3 botones por aviso). Sin probar en el móvil.

- **2026-12-09 (noche), tablets (pedido: MatePad 11.5 S y otras):** **solo giran las tablets** (lado corto ≥ 600 dp; teléfonos en vertical: `plugins/with-phone-portrait.js`, revisado con `expo prebuild`); desde 960 dp de ancho el menú queda fijo a la izquierda y el contenido se centra a 840 (terminal a todo el ancho); hojas de 640 como máximo. Reglas en `src/lib/layout.ts`. Arreglado el «Nubes pronto» duplicado del menú. **Sin ver en pantalla** (Chromium no arranca en este PRoot).

- **2026-12-09 (noche), «prosigue con todo»:** (1) **Transcribir audio** (menú → Organizar): audio o video → texto por tramos de 28 s con el modelo de dictado, guardar como nota (`PyroHornsAudioFile.kt`, `src/app/transcribir.tsx`); sin probar en el móvil. (2) **9 laboratorios** de Ciberseguridad (`src/data/labs.ts`), ejecutados aquí en Alpine, no en el Debian de la app. Sin plan aprobado: radare2, Manim.

- **2026-12-09 (noche), «si prosigue»:** (1) Estudio → **Material abierto** (`src/app/material.tsx`): cursos en español de commits fijos, se bajan al pedirlo y quedan como cuaderno; las 146 direcciones responden. (2) **Lecciones** de Conmutación de Redes (6) y TI (4) con preguntas al repaso (`src/data/lessons.ts`). Sin probar en el móvil. (3) **CalDAV, sin programar:** Google exige OAuth con un cliente registrado y Outlook no habla CalDAV; falta que el usuario elija vía (PLAN.md, final).

- **2026-12-10, inglés según dos videos del usuario** (transcritos aquí; no van al repo): inglés **sin audios** (pronunciación escrita en español de Chile con ↘↗; el micrófono califica), pestañas **Reglas** (-ción/-tion, -dad/-ity, -oso/-ous) y **Rutina 30 min** (escuchar → oraciones → conversar hablando). Causa de «los dos primeros suenan igual»: el botón del ejemplo y el primero del par eran la misma palabra; arreglado en los otros idiomas. Órdenes probadas con Qwen3 1.7B (corrige 5 de 6; con dos errores puede dejar uno; los significados no eran fiables → enlace al diccionario). LFM3 sin probar. Sin probar en el móvil.

- **2026-12-10, calendario (elegidas A y D):** `/calendario` (menú → Agenda): vista de mes, crear/cambiar/borrar en los calendarios de Android (series incluidas), aviso y repetición; interruptor «PyroHorns es mi calendario» (apagado): icono «Agenda», órdenes de otras apps y avisos (`PyroHornsCalendar.kt`, `plugins/with-calendar-alias.js`); acceso directo; `.ics` y enlaces siguen en `/events`. Arreglado: «crear nota» se declaraba con el prefijo duplicado. Sin probar en el móvil.
- **2026-12-10, material por asignatura:** «Subir mi material» (PDF, Word, PowerPoint, texto, audio/video transcritos, fotos con OCR, .zip) → biblioteca de la asignatura, unido a sus temas por similitud; `.pkt`/`.pka` **sí se abren** (confirmado que se refería a Packet Tracer): `src/lib/packet-tracer.ts` (método de pka2xml, BSD-2) saca enunciado, equipos, cableado y configuración inicial; **no lee la red de respuesta** de las actividades. Probado aquí con 9 `.pka` del usuario; en el teléfono sin probar (≈ 5 s por archivo en Node sin JIT). Compartir un audio/video a la app lo transcribe y «Sacar los pasos» lo resume (sin medir). Rutina de inglés con 4/3/2. Sin probar.

## Pendiente de decisión del usuario
- **Packet Tracer antes de publicar:** el formato es de Cisco y su licencia de uso puede no permitir abrirlo por fuera; para uso propio está activo, decidir antes de F-Droid.
- Auditoría: `docs/auditoria-2026-12-09.md`.
- **v1 = B (todo).** Etapas en `PLAN.md` P101. Hechas: 1 a 5 y, de la 6, Codex y OpenCode (en terminal). Comprobado en el móvil: Linux
  (Alpine y Debian), agente creando y ejecutando un archivo y Claude Code. **Sin probar en el móvil:** diseño A, bibliotecas, Taller
  (chat, clonar, subir, Codex, OpenCode), habilidades, enlaces, documentos, tareas, flotante y kit. Antigravity integrado en la terminal (modo plan), sin probar. Queda la etapa 7 (cuentas de nubes, Kaggle y export de ChatGPT, F-Droid, clave de v1 en un PC).
- Export de ChatGPT: el 2026-12-09 el enlace le salió inválido; debe pedirlo de nuevo.
- Tareas suyas: export de ChatGPT a `APK IA/datasets/`, sesión en Kaggle para el LoRA.
- Quedan en el módulo funciones nativas sin uso (`voiceSelfTest`, `recordSample`…): no se ejecutan ni piden permisos.

## Vistos en la última Autoprueba (304), sin confirmar si siguen
- Dictado del nombre largo de un contacto; transcripción floja si se habla bajo; el orbe o la franja «a veces se bugea»;
  respuestas largas que parecen congelar; cierres «señal 9» con poca memoria.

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
- ≈ 11 s de la carga de Nemotron que no son lectura.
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
