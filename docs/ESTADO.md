# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-17 · popup de adjuntos con Glass (estilo vidrio satinado de la app)

- **2026-12-17, popup adjuntos con Glass (p540, 148/148 OK, sin probar en el móvil):** el popup usaba `pal.surface2` (crema en modo claro); ahora usa el componente `Glass unclipped` igual que el compositor y el resto de la app: vidrio satinado con borde brillante, coherente en claro y oscuro. Separador usa `look.border`.
- **2026-12-17, selector de archivos con gestor propio (p539, 148/148 OK, sin probar en el móvil):** `expo-document-picker` usaba `ACTION_OPEN_DOCUMENT` que no muestra gestores de terceros. Nuevo `AsyncFunction("pickFileChooser")` en el módulo nativo: `Intent.ACTION_GET_CONTENT` + `Intent.createChooser` → el sistema muestra todos los gestores instalados (incluido el del usuario terminado en «+»); `OnActivityResult` recoge los URIs con nombre, tamaño y MIME. `pick.ts` lo usa en Android; en web sigue con expo-document-picker.
- **2026-12-17, popup adjuntos (p538, 148/148 pruebas OK, sin probar en el móvil):** el menú del Taller tenía `elevation:8` que proyectaba sombra rectangular en Android; eliminado. El chat general tenía chips en línea sin cámara ni galería; ahora usa el mismo popup flotante (Modal transparente, sin elevation) con Archivo/Cámara/Galería y Dibujar/Documentos/Herramientas/Bibliotecas. Añadida `pickGallery()` en `vision-pick.ts`.
- **2026-12-17, imágenes en Mi PC y nube, modelos por tipo, Nube (API) previa al chat (compila, 148/148 pruebas OK, sin probar en el móvil):** causa de «Mi PC no lee imágenes»: el proveedor cloud descartaba los adjuntos y `desktop/main.js` arrancaba llama-server sin `--mmproj`. Ahora `sendImage` manda la imagen como `image_url` (data URI) a Mi PC y a cualquier API, y el escritorio empareja solo el `mmproj*.gguf` del modelo (el modelo del PC debe ser de visión; el PC carga uno a la vez). Modelos GGUF: sugerencias de HF separadas en «💬 Para conversar» y «👁️ Para ver imágenes» (baja también el mmproj). Taller → pantalla previa: chip «☁️ Nube (API)» con proveedor y modelo (antes solo existía dentro del chat); arreglado cierre al abrir el Taller con agente cloud. Adjuntos del Taller como AndCode: «+» abre un popup con Archivo, Cámara y Galería (varias imágenes a la vez); el chat general no se tocó. Pendiente: traducción de Supervivencia (30/34, el agente se cortó por límite de uso).
- **2026-12-16, Mi PC (→ p537, 148/148 pruebas OK, sin probar en el móvil):** pasos detallados en el flujo de instalación (paso 1-A: gh auth login; paso 1-B: curl al script sin clonar el repo); paso 2 explica cómo abrir y arrancar el motor; paso 3 avisa de mantener la terminal abierta y da mensajes de error concretos. `instalar-app.sh` verifica sesión de gh y la existencia del .deb antes de instalar. `desktop-engine.tsx`: todos los modelos con URL de descarga organizados en tres secciones (Chat, Visión, Imágenes) en vez de solo 2.
- **2026-12-17, Taller — Nube (API):** nuevo agente cloud con proveedor/modelo seleccionables, streaming SSE, historial de la conversación y claves desde Ajustes → Agente en la nube; sin terminal, permisos ni acceso al proyecto. CI Android `49950321345` correcto; APK p537 SHA-256 `5df99e1778215100635be70e9d5d9646f608ff555bedab9e13bef78f16816da1`; falta probarlo en el móvil.
- **2026-12-16, limpieza visual (→ p536):** sombra de color en la burbuja del usuario, sombra suave en el compositor, inner glow + scale en el botón enviar, apertura del menú con withSpring y fade+up al aparecer cada burbuja. 148/148 OK; sin probar en el móvil.
- **Progreso de trabajos largos:** aviso global con porcentaje/barra o indicador activo con última fase. Repositorios: `Pyrohorn` (singular) eliminado; la app usa `PyroHorns`.
## Dónde estamos
- **2026-12-16, lectura y consumo en los chats:** cada respuesta terminada del chat general y del Taller tiene «Escuchar»/«Detener»;
  el Taller muestra al pie el consumo del agente y permite «Copiar respuesta completa». Reutiliza la voz local y limpia el Markdown. Sin probar en el móvil; la verificación automática quedó bloqueada porque npm falla al reconstruir su caché con `ENOENT`.
- **2026-12-16, teclado:** el desplazamiento automático usa la posición real de la pantalla en Chat, Taller, Cuadernos y Terminal. Sin probar en el móvil.
- **2026-12-16, Finanzas:** pantalla principal y formularios de gastos, transferencias, ajustes, cuentas, préstamos y activos usan
  desplazamiento consciente del teclado; el único `ScrollView` restante es la fila horizontal de pestañas. Sin probar en el móvil.
- **2026-12-16, adjuntos del Taller:** las imágenes y archivos se guardan en `.pyrohorns/adjuntos` con la API de almacenamiento que
  funciona en Android con acceso al proyecto, igual que Escáner y Firmas. Sin probar en el móvil; npm bloqueó la verificación local.
- **2026-12-16, brechas de Ajustes vs and-code (auditoría pedida por el usuario sobre capturas de and-code; compila, 147/147
  pruebas OK, sin probar en el móvil):**
  - **Taller, bienvenida:** chat nuevo del Taller muestra avatar del agente, «¿En qué trabajamos?» y 4 ideas para tocar y mandar
    directo, en vez de una línea gris (`Welcome` en `taller-chat.tsx`).
  - **Proveedores de OpenCode:** pantalla nueva `/opencode-proveedores` (fila «🔑 Proveedores de OpenCode» en el panel del Taller,
    solo con OpenCode activo) conecta clave o inicia OAuth con cada proveedor; el backend (`listIntegrations`/`connectProviderKey`/
    `startProviderOAuth`/`completeProviderOAuth` en `opencode-local.ts`) ya existía sin ninguna pantalla que lo usara.
  - **Versión de los agentes del Taller:** pantalla nueva `/agentes-cli` (Ajustes → «Agentes del Taller») compara la versión fijada
    de Codex/OpenCode/Antigravity con la última de GitHub y muestra el changelog (`lib/agent-cli-updates.ts`); no instala sola una
    versión nueva (se mantiene el pin de huella S12-C, requiere revisión humana antes de subirlo). De paso, bug real corregido en
    `agent-clis.ts`: `installCli()` nunca reinstalaba si el binario ya existía, aunque la app subiera la versión fijada en un commit
    futuro; ahora guarda la versión instalada y reinstala si no coincide (`reinstallCli()` es el «revertir» real y seguro).
  - **Servidores MCP por proyecto:** pantalla nueva `/mcp-servidores` (fila «🧩 Servidores MCP» en el panel del Taller) lee y escribe
    el `.mcp.json` del proyecto sin tener que editarlo a mano en la terminal (`lib/mcp-config.ts`, `lib/mcp-servers.ts`); por ahora
    solo el formato de Claude Code (Codex usa TOML, OpenCode el suyo; quedan fuera de esta vuelta).
  - **Sesiones:** Ajustes → «Sesiones» — archivar chats inactivos solos (a los N días) y limitar cuántos quedan activos a la vez,
    archivando los más antiguos (`lib/chat-archive.ts`, se corre una vez al abrir el chat).
  - **Tamaño de letra:** Ajustes → Apariencia, interfaz y código por separado, con chips (Pequeña/Normal/Grande/Muy grande); aplica
    en el propio componente `T` según el peso «mono» sea código o no.
  - Descartado tras comparar con and-code (no aplica a la arquitectura de PyroHorns o choca con decisiones ya tomadas): voz en la
    nube (voz 100 % local a propósito), palabra de activación/wake word (escucha continua, pendiente de decidir si se quiere),
    navegador controlado por el agente (el WebView actual es solo vista previa).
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
- **2026-12-16, brechas del asistente (cámara, abrir apps, ajustes, SMS y notificaciones):** integrado el puente nativo y el
  enrutamiento del asistente; SMS de envío queda siempre pendiente de toque, cámara abre la cámara real, wifi abre el panel del
  sistema y el acceso de notificaciones se reutiliza. Typecheck, bundle Android y 148/148 pruebas OK; sin probar en el móvil.
- **2026-12-07, decidido por el usuario: la Autoprueba ya no existe.** Fuera la pantalla, las casillas, la guía con anillo, «Grabar
  frases», las capturas y la «Prueba de imágenes». El control de alarmas por accesibilidad pasa a Ajustes → «Alarmas sin tocar nada».
  Reglas nuevas en `AGENTS.md`: el agente verifica; el usuario usa la app y avisa de errores. Casillas antiguas: `docs/historial/pruebas-movil.md`.
- En el mismo APK: «léeme la página» abre la fuente de la respuesta anterior y la app contesta ella si puede llamar. Sin probar.
- Hecho y en el APK: chat local (GGUF), descargas, asistente y planilla, voz sin nube, orbe dentro y fuera, visión, generar imágenes,
  notas, agenda, archivos, VPN propia, aprendizaje. Detalle: `docs/historial/bitacora-p77-p103.md` y anteriores.
- **APK vigente:** p540 (`2d812db`), SHA-256 `f45b4d5c1994f911477ccdd78d52f00fcd78e7a3e41c06e47e2761e2d856e6af`, en `APK IA/apk/PyroHorns-p540.apk`. Lleva: popup adjuntos con Glass (estilo vidrio), chooser nativo de archivos, Cámara/Galería en chat general. Sin probar en el móvil.
- **2026-12-07 a 2026-12-10:** imágenes (traducción, generadores nuevos), alias de contactos, arreglos tras el APK p141 (textos
  cortados, Claude en la nube, orbe pequeño, modelos): detalle en `docs/historial/bitacora-2026-12-07-10.md`.
- **2026-12-15 a 2026-12-16:** agentes locales sin terminal, correcciones del Taller, Mis repos en Ajustes, modelos recomendados
  por RAM, descargas GGUF simultáneas, Cuadernos/Bibliotecas separados, Mi PC en lenguaje simple: `docs/historial/bitacora-2026-12-15-16.md`.
- **2026-12-16, auditoría de mezclas, fix de OpenCode y Graphify:** `docs/historial/bitacora-2026-12-16a.md`.

## Siguiente paso (orden)
1. Instalar el APK p540 y probar: popup con vidrio satinado en Chat y Taller, Cámara/Galería en chat general, y chooser de archivos con tu gestor preferido.
2. Probar Taller → Nube (API) con Pollinations y un proveedor con clave.
3. Probar Mi PC con Kubuntu y conservar como pendientes todas las validaciones que solo pueden hacerse en el móvil.
4. Lo que falta de la v1 está abajo (depende de cuentas o equipo del usuario).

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
- **2026-12-16, enrutamiento de modelos de Claude (pedido explícito, automático por defecto, elección manual intacta; compila, sin
  probar en el móvil):** Taller: subagentes nativos `investigador` (Haiku) y `arquitecto` (Opus) provistos en `$HOME/.claude` al
  iniciar sesión de Claude; por defecto programa Sonnet. Chat normal: «Claude · automático», primera opción de Anthropic, resuelta en
  `providers/cloud.ts` con `lib/claude-router.ts` (clasifica por señales del texto, sin llamada de red extra).
- **Codex, error 400 de OAuth:** parece un bug de la propia CLI (falta `response_type` en la URL que genera), no corregible desde la
  app. Revisar si una versión más nueva de Codex lo resuelve (ya hay aviso de actualización en Ajustes → «Agentes del Taller»).
## Avisos para el agente
- El 2026-11-29 hubo dos sesiones a la vez: revisar `git status`, `git log` y procesos antes de editar.
- Las capturas de `APK IA/diagnosticos/capturas-*` pueden llevar datos personales: leer solo lo necesario y nunca subirlas.
- El usuario escribe a menudo dictando; confirmar decisiones ambiguas.

## Abierto (sin decisión)
- **Propuesta visual p535:** no aprobada ni aplicada. Las capturas enviadas por el usuario son la referencia visual real del APK; conservar el inicio oscuro, Chat, Taller, Materia y navegación actuales. Evaluar una propuesta opcional en un único móvil legible antes de tocar código, CI o móvil. Detalle en `docs/ESTADO-PROPUESTA-VISUAL-P535.md`.
- F-Droid no admite la biblioteca de voz precompilada: antes de publicar allí hay que compilarla desde el código.
- 26 falla a veces: el modelo enumera los resultados. 40 mezcla a veces chino o inglés.
- Android cerró la app con 5,4 GB de RAM (2026-11-28 17:59). Es el caso de la regla de memoria de M6.
- Nemotron 3 Nano 4B: una respuesta pareció colgada (causa sin confirmar); su plantilla de razonamiento no coincide con la de
  la app. Pasa a M6.
- Qwen3 respondió en portugués con Profundo apagado; LFM3 mezcla a veces su razonamiento en la respuesta.
- 2026-12-17, diagnóstico de motor y agentes: el catálogo mostraba modelos aunque no estuvieran descargados; las descargas con «Todo el almacenamiento» quedaban fuera de la búsqueda del motor. Se corrigió la búsqueda compartida, el guardado del error real de carga, el intento de iniciar OpenCode sin instalar y el puerto OAuth huérfano de rclone. **Pendiente validar en APK/móvil**.
- NVIDIA bloqueó la cuenta (verificación del teléfono en build.nvidia.com); el usuario escribió a help@build.nvidia.com el 2026-12-13 y espera. Gemini (Google), OpenRouter y NVIDIA ya están en Ajustes → Agente en la nube: pegar la llave y tocar «Actualizar modelos» (`src/lib/cloud-models.ts`, `src/store/live-models.ts`) trae los que el proveedor ofrece hoy al selector.
- Dory (parche propio) sin probar en el móvil.
- Compilación 152: Android cerró la app estando visible (19:35, PSS 3,2 GB). Entra en la regla de memoria de M6.
- 44 con voz sintética sigue fallando (falta saber qué oye; a mano sí funcionó con otras frases).
- MiniCPM-V «sin restricciones» responde con errores de español; no sirve para conversar.

## Entorno y claves
- Verificar: `sh scripts/sync-build.sh`; APK solo en GitHub Actions y en `APK IA/apk/`; modelos y datos están fuera del repo. Clave de prelanzamiento: `APK IA/firma-prelanzamiento/` (fuera del repo).
