# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.

**Última actualización:** 2026-12-16 · Menú en 5 grupos; Cuadernos Premium (PDF, mapas, línea de tiempo, diagramas, flashcards 3D, audio por capítulos, video) · and-code (sin probar en el móvil)

## Dónde estamos
- **2026-12-16, menú reorganizado (P142) y Cuadernos Premium (pedido explícito: superar a NotebookLM; compila, 143/143 pruebas OK, sin
  probar en el móvil):**
  - **Menú en 5 grupos parejos** (`src/components/menu.tsx`): nuevo grupo «Medios» (Escáner, Firmas y huellas, Transcribir, Transmitir,
    Torrents); Conectores y Nubes pasan a Sistema; Auditoría pasa a Ajustes → Privacidad y datos. El rail fijo de tablet (`Screen.tsx`)
    ya mostraba el menú completo; con grupos parejos se hojea sin desplazar tanto.
  - **Cuadernos — artefactos visuales nuevos**: `diagrama` (flujo, comparación, pirámide, ciclo, SVG real, nunca ASCII — nuevo tipo en
    `estudio.ts`), línea de tiempo visual (`cuaderno/timeline.tsx`, antes texto plano), mapa conceptual en red con zoom/pan
    (`cuaderno/mindmap-graph.tsx`, alternable con el árbol de siempre), tarjetas con volteo 3D (`cuaderno/flashcard-3d.tsx`, conectado en
    `deck-review.tsx`; la repetición espaciada SM-2 ya existía en `lib/srs.ts` y no se tocó).
  - **Exportación premium**: PDF editorial con portada y fuentes numeradas, PDF de diagramas/mapas/líneas de tiempo (captura con
    `react-native-view-shot` + `expo-print`), mazo de tarjetas imprimible 2×3 con líneas de corte (`lib/cuaderno-pdf.ts`). Audio con
    capítulos reales (ID3/FFMETADATA1) vía espeak-ng + ffmpeg en el Debian de la app (`lib/cuaderno-audio*.ts`; la síntesis propia no
    guarda a archivo). Presentación (`cuaderno/slides.tsx`) rediseñada con fondo degradado y animaciones de entrada; exportación a
    `.mp4` con ffmpeg (`lib/cuaderno-video*.ts`, sin sincronía palabra a palabra, puede tardar varios minutos en gama media).
  - Nuevas dependencias: `expo-print`, `react-native-view-shot`.
- **2026-12-07, decidido por el usuario: la Autoprueba ya no existe.** Fuera la pantalla, las casillas, la guía con anillo, «Grabar
  frases», las capturas y la «Prueba de imágenes». El control de alarmas por accesibilidad pasa a Ajustes → «Alarmas sin tocar nada».
  Reglas nuevas en `AGENTS.md`: el agente verifica; el usuario usa la app y avisa de errores. Casillas antiguas: `docs/historial/pruebas-movil.md`.
- En el mismo APK: «léeme la página» abre la fuente de la respuesta anterior y la app contesta ella si puede llamar. Sin probar.
- Hecho y en el APK: chat local (GGUF), descargas, asistente y planilla, voz sin nube, orbe dentro y fuera, visión, generar imágenes,
  notas, agenda, archivos, VPN propia, aprendizaje. Detalle: `docs/historial/bitacora-p77-p103.md` y anteriores.
- **APK vigente:** última línea de `docs/historial/compilaciones.md`.
- **2026-12-07 a 2026-12-10:** imágenes (traducción, generadores nuevos), alias de contactos, arreglos tras el APK p141 (textos
  cortados, Claude en la nube, orbe pequeño, modelos): detalle en `docs/historial/bitacora-2026-12-07-10.md`.

- **2026-12-15, agentes locales sin terminal (pedido «aplica todo lo recomendado»; compila y las pruebas pasan, sin probar en el móvil):** el selector nuevo (buscador, entorno, Favoritos, Recientes y «Conectar un proveedor») ofrece **OpenCode · Local** (servidor en Debian, solo 127.0.0.1, contraseña por arranque; gratis sin clave) y **Antigravity · Local** (Google, modo planificar); el chat descarga el GGUF antes de usarlos y Inicio de sesión instala las CLI, enciende OpenCode y entra con Google. **Taller (pedido después):** los 4 agentes (Claude Code, Codex, OpenCode y Antigravity) ya responden en su chat sin abrir la terminal, con tarjetas de herramientas y permisos. Detalle y pendientes (probar en el móvil): `PLAN.md` (final).
- **2026-12-15, correcciones del Taller (compila, sin probar en el móvil):** (1) el razonamiento de Codex/OpenCode se ignoraba; ahora aparece como bloque «✦ Razonó» plegado (igual que en el chat de Claude). (2) El botón «Terminal» del panel siempre lanzaba Claude Code; ahora usa `cliCommand` y lanza el agente activo (Codex/OpenCode/Antigravity). (3) Subtítulo corregido a «[Agente] en esta carpeta».
- **2026-12-16 (compila, sin probar en el móvil):** (1) **Mis repositorios de GitHub en Ajustes:** pantalla nueva (`/mis-repos`) accesible desde Ajustes → junto a «Inicio de sesión»; carga hasta 300 repos, filtra por nombre, clona uno o todos de una vez (los que ya existen se omiten sin detener el resto); `cloneAllScript` en `projects.ts`. (2) **Modelos recomendados por RAM:** sección «Recomendados para tu teléfono» en la pantalla de Modelos, antes de «Mis modelos»; lee la RAM total del dispositivo (`/proc/meminfo`) y muestra del catálogo los que caben (≤ 65 % de la RAM) y aún no están instalados, del más capaz al más ligero. (3) **Modelo 3D con imagen:** botón «Agregar imagen de referencia» en la pantalla del modelo 3D; si hay modelo de visión instalado, describe el objeto antes de generar el OpenSCAD (guía forma y proporciones). Prompt reescrito con 7 reglas explícitas (sin módulos con argumentos, sin for/if, máx. 60 líneas) para reducir errores de sintaxis en modelos pequeños; `scadFixPrompt` pasa la descripción de imagen al reintento. (2) **WRITE permission en Escáner y Firmas:** `Directory.create()` del nuevo API de expo-file-system fallaba incluso con `MANAGE_EXTERNAL_STORAGE`; reemplazado por `makeDirectoryAsync`/`copyAsync` del legacy API que sí respeta ese permiso en Android 12+.
- **2026-12-16, tres pedidos más (compila, 138/138 pruebas OK, sin probar en el móvil):** (1) **Descargas de modelos GGUF simultáneas:** antes una a la vez (`DownloadsState.active` era un solo objeto con un guard global); ahora `active` es un diccionario por id, con una cola propia (hasta 3 a la vez) para no saturar el ancho de banda del teléfono. `stopDownload(id)` cancela solo esa descarga. `models.tsx`, `chat.tsx`, `modelos-hf.tsx` y `transfer-banner.tsx` actualizados (este último ya muestra todas las descargas activas, no solo una). (2) **Cuadernos y Bibliotecas RAG separados** (pedido del usuario: «son aplicaciones independientes, no deben estar las 2 en 1»): antes ambos guardaban sus documentos en `useChat.docs` agrupados por `library`, así que una biblioteca creada en «Mis documentos» aparecía también como cuaderno en Cuadernos. Ahora `Doc` lleva `scope: 'library' | 'notebook'` (migración v18 en `schema.ts`, por defecto `'library'` para lo ya guardado); `searchLibrary`/`addFiles`/`docsInScope` filtran por `scope`; Cuadernos, Materia desde Drive y Ciberseguridad escriben con `scope: 'notebook'`; Mis documentos y Nueva biblioteca, con `'library'`. Cuadernos ya crea su propio cuaderno (nombre a mano) en vez de reusar la pantalla de «Nueva biblioteca». (3) **Mi PC, lenguaje simple:** paso a paso sin jerga técnica (SSH, túnel, depuración inalámbrica quedan en «Avanzado», plegado); se agregó el comando de instalación del `.deb` (clona el repo, `gh auth login`, `sh kubuntu/instalar-app.sh`) directo en la pantalla, con botón «Copiar», para que no haya que ir al README.
- **Barrido completo de la auditoría (2026-12-16):** revisado Torrents↔Transmitir y Escáner↔Cuadernos (los dos candidatos de arriba) y el resto de la app (Finanzas↔Notas, Agenda↔Notas, Supervivencia↔Materia, Habilidades↔Modos, Artefactos↔Taller, Conectores↔Nubes). **Sin mezclas reales que arreglar**: los dos candidatos eran atajos intencionales ya consistentes (Torrents→Transmitir solo corre al tocar el botón, no automático; Escáner→Cuadernos ya usa `scope:'notebook'` tras el cambio de arriba). Detalle: `docs/auditoria-2026-12-16.md`.
- **OpenCode, `LocationNotFoundError` (2026-12-16, compila, sin probar en el móvil):** al crear una sesión en una carpeta de proyecto nueva o recién clonada que OpenCode usa antes que los otros agentes, el servidor no la encontraba. `src/lib/opencode-local.ts`: `ensureDirectory()` hace `mkdir -p` en Debian antes de pedir la sesión.
- **Auditoría del APK con `content://` (revisado, sin bug):** ya estaba arreglado desde antes de esta sesión (`pickDocuments()` copia a la caché de la app antes de llamar al nativo); el error de la captura era de una versión anterior al commit que lo corrigió.
- **Codex, error 400 de OAuth:** parece un bug de la propia CLI de Codex (falta `response_type` en la URL que genera), no algo corregible desde la app. Queda abierto; revisar si una versión más nueva de Codex lo resuelve.
- **Graphify en el Taller (2026-12-16, pedido tras un reel; compila, 139/139 pruebas OK, sin probar en el móvil):** botón «🗺️ Mapear este proyecto» en el panel del Taller (`src/lib/graphify.ts`). Instala `graphifyy` con pipx (Apache-2.0, compatible con GPL-3.0-only) y manda `/graphify .` al chat del agente activo. El mapa del código (tree-sitter) es local y sin modelo; la parte semántica de documentos la hace el propio agente con lo que ya tenga configurado (local o en la nube), porque se pide dentro de su chat.

## Siguiente paso (orden)
0. **Pedido del 2026-12-08:** cerrar pendientes cuidando la velocidad; orden en `PLAN.md` (final). Hecho: recorte del historial por bloques (simulado: 4394 → 423 tokens
   releídos por turno en 80 turnos; sin medir en el móvil) y 3,2 caracteres por token. Fórmulas legibles. Nombres largos: sin cambio (Canary, el
   dictado en uso, acertó en la Autoprueba 304). Accesibilidad recortada a confirmar alarmas (sin capturas ni gestos) y repuesta la
   medida de fluidez que se rompió al quitar la Autoprueba. Grupo 1 cerrado; sigue el grupo 2 (planes para aprobar).
   En el móvil (informe 2026-12-07 12:45): el traductor de reserva de imágenes funcionó.
1. Esperar los errores que el usuario encuentre usando la app y arreglarlos (causa primero).
2. Lo que falta de la v1 está abajo (depende de cuentas o equipo del usuario).

- **2026-12-10 a 2026-12-13, lote grande de pedidos** (inglés sin audios, calendario, material por asignatura, Transmitir, Cuadernos,
  Supervivencia, Finanzas = Tally v1, Habilidades, Kubuntu, diseño del menú, anillo de uso del Taller, Salud/Gadgetbridge, auditoría
  2026-12-11, escenas de inglés, Terminal, Explorar Hugging Face): detalle completo en `docs/historial/bitacora-2026-12-10-13.md`.

## Pendiente de decisión del usuario
- **Packet Tracer antes de publicar:** el formato es de Cisco y su licencia de uso puede no permitir abrirlo por fuera; para uso propio está activo, decidir antes de F-Droid.
- Auditoría: `docs/auditoria-2026-12-09.md`.
- **v1 = B (todo).** Etapas en `PLAN.md` P101. Hechas: 1 a 5 y, de la 6, Codex y OpenCode (en terminal). Comprobado en el móvil: Linux
  (Alpine y Debian), agente creando y ejecutando un archivo y Claude Code. **Sin probar en el móvil:** diseño A, bibliotecas, Taller
  (chat, clonar, subir, Codex, OpenCode), habilidades, enlaces, documentos, tareas, flotante y kit. Antigravity integrado en la terminal (modo plan), sin probar. Queda la etapa 7 (cuentas de nubes, Kaggle y export de ChatGPT, F-Droid, clave de v1 en un PC).
- Export de ChatGPT: el 2026-12-09 el enlace le salió inválido; debe pedirlo de nuevo.
- Tareas suyas: export de ChatGPT a `APK IA/datasets/`, sesión en Kaggle para el LoRA.
- **2026-12-14, lote grande** (Torrents, Terminal en Debian sin Alpine, Materia desde Drive, contador de costo de API, Finanzas
  automática, Notas estilo Keep con PIN/huella/sincronía, huella para entrar a la app, Escáner y Firmas y huellas): detalle completo en
  `docs/historial/bitacora-2026-12-14.md`.
- **2026-12-16, enrutamiento de modelos de Claude (pedido explícito; compila, 144/144 pruebas OK, sin probar en el móvil):** (1)
  **Taller:** al iniciar sesión de Claude (`src/lib/inicio-sesion.ts`, `loginScript('claude')`) se provisionan en `$HOME/.claude` (del
  Debian de la app, vale para cualquier proyecto) dos subagentes nativos — `investigador` (Haiku, solo busca/resume, nunca programa) y
  `arquitecto` (Opus, arquitectura/refactors grandes/depuración difícil) — y una regla en el `CLAUDE.md` global: por defecto programa
  Sonnet, delega a esos dos según corresponda. (2) **Chat normal:** nueva entrada «Claude · automático (recomendado)» en el selector
  (primera de Anthropic, por lo tanto la opción por defecto al elegir ese proveedor; los niveles fijos Haiku/Sonnet/Opus se siguen
  pudiendo elegir a mano, igual que antes — `src/data/models.ts`). Se resuelve recién en `src/providers/cloud.ts` (cubre chat, resúmenes
  y Materia Drive) con `src/lib/claude-router.ts`: clasifica el pedido por señales del propio texto (sin llamada de red extra, para no
  duplicar la espera) en Haiku (investigar/resumir corto), Sonnet (lo normal, por defecto) u Opus (arquitectura, refactor grande,
  depuración difícil, texto muy largo). Decidido con el usuario: el enrutamiento es automático por defecto; la elección manual sigue
  disponible como antes.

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
- NVIDIA bloqueó la cuenta (verificación del teléfono en build.nvidia.com); el usuario escribió a help@build.nvidia.com el 2026-12-13 y espera. Gemini (Google), OpenRouter y NVIDIA ya están en Ajustes → Agente en la nube: pegar la llave y tocar «Actualizar modelos» (`src/lib/cloud-models.ts`, `src/store/live-models.ts`) trae los que el proveedor ofrece hoy al selector.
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
