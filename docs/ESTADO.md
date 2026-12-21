# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-21 · APK vigente p554

- **2026-12-21, Compartir cerca con el protocolo LocalSend v2 (pedido; plan `docs/planes/compartir-cercano.md`; tipos, 164 pruebas y bundle Android OK; **Kotlin sin compilar aquí y sin probar con otro dispositivo**):** Explorar → «Compartir cerca». Recibe y envía por la misma wifi con LocalSend (Android, iOS, PC) u otro PyroHorns; HTTPS con certificado del Keystore; solo visible con la pantalla abierta; el receptor confirma; recibidos en `Documentos/PyroHorns/Recibidos`. Sin PIN, sin adjuntar al chat todavía. Actions compila (p554); falta probarlo con LocalSend en otro aparato.
- **2026-12-21, muchos adjuntos en el Taller (pedido; tipos y 164 pruebas OK; sin probar en el móvil):** los adjuntos pendientes van en una sola fila deslizable de miniaturas (con contador, ✕ para quitar uno y «Quitar todos»), así la caja de escribir ya no desaparece. **El chat general también admite varias imágenes** (Archivo y Galería con selección múltiple; fila deslizable): la nube y Mi PC las miran juntas en un envío; un modelo local las responde una tras otra (`sendImages` en `lib/engine.ts`).
- **2026-12-21, avance al cargar fuentes en Cuadernos (pedido; tipos y 163 pruebas OK; sin probar en el móvil):** «Añadir archivos» muestra barra, porcentaje y «archivo k de N» (`lib/import-progress.ts`, `addMaterial` con `onProgress`): primera etapa = pasar a texto (audio por partes, fotos, zip, paquetes), segunda = guardar para buscar; una sola barra que no retrocede. Texto pegado, enlace y búsqueda web siguen con el indicador simple (son cortos). **La misma barra (`components/import-bar.tsx`) se aplicó también a Materia, Escáner (páginas, texto y «Agregar al material») y Mis documentos / Nueva biblioteca** (antes sin porcentaje).
- **2026-12-21, adjuntos como miniatura y zoom, igual en Taller y chat general (pedido; tipos, 162 pruebas y bundle Android OK; sin probar en el móvil):** el mensaje con adjuntos enseña miniaturas (112 px, `components/attachment-thumbs.tsx`) en vez de la ruta; al tocar una se abre en grande (`ImageViewer`) con **zoom de dos dedos, arrastre y doble toque**, guardar y compartir. Taller: separa el bloque de adjuntos (`splitAttachments`), también en mensajes viejos. Chat general: la foto que se manda al modelo de visión se guarda ahora una copia privada en `documentos/imagenes-chat/<id>` (`lib/chat-images.ts`, fuera de la base; se borra con la conversación); los mensajes anteriores a este cambio no tienen foto guardada y siguen como «📷 …».
- **2026-12-21, acceso «PyroHorns Voz» como mini-app (pedido; plan `docs/planes/acceso-voz.md`; tipos, 161 pruebas y bundle Android OK; Kotlin/Gradle sin compilar aquí; sin probar en el móvil):** Huawei no distingue dos iconos del mismo paquete (salían ambos marcados y abría la app completa), así que `companion/voz/` es otro paquete que solo abre el orbe; la CI lo firma y lo mete como recurso del APK, y la app lo instala con un toque (aviso a los 20 s y fila en Ajustes). Android no permite instalación silenciosa. Actions compila (0e… arreglo de versionCode) y `check-apk` confirma la mini-app dentro; **probado en el móvil con p553 (2026-12-21): funciona**, «PyroHorns Voz» en «Presionar dos veces» abre solo el orbe. Alias viejo «PyroHorns Voz» quitado de la app principal (pedido; sin compilar aún).
- **2026-12-20, conversaciones del Taller (pedido; tipos y 160 pruebas OK; sin probar en el móvil):** las conversaciones en paralelo se **apagaron** (`PARALLEL = false` en `lib/taller-conversaciones.ts`): se mezclaban y no se halló la causa leyendo el código; queda una sola en vivo, las guardadas siguen en «Conversaciones». Para no perder datos: al abrir el Taller se **recupera** la conversación activa guardada (antes, tras cerrar la app, el siguiente mensaje sobrescribía la guardada), el mensaje del usuario se guarda al instante, el resto a los 0,4 s y todo lo pendiente al pasar a segundo plano. Si se cerró a media respuesta se avisa con una nota. Reactivar el paralelo exige reproducir el fallo.
- **2026-12-21, reemplazo de Celia, cerrado (pedido; plan `docs/planes/reemplazo-celia.md`; tipos y 168 pruebas OK; Kotlin sin compilar aquí; sin probar en el móvil):** decidido: fase 4 completa, palabra «Hola Pyro» apagada por defecto, todas las apps, confirmar solo lo que envía/paga/borra/publica. Hecho: acciones de Maps, Gmail, WhatsApp, Telegram, Contactos y Reloj; preguntar por la pantalla (gesto de esquina, `onHandleAssist`); parte del día y resumen de notificaciones; **Rutinas** (`/rutinas`, con pasos dentro de otras apps por accesibilidad); palabra de activación (servicio de micrófono con aviso); «busca en todo X»; «investiga X» con citas. Falta: medir batería/RAM de la palabra, rutinas por lugar (no elegidas) y probarlo todo en el móvil.
- **2026-12-19, metodología común del Taller (pedido explícito; plan en `docs/planes/metodologia-agentes.md`; tipos OK, 152 pruebas: todas OK salvo `cloud-agent.test.ts` que aquí falla por `realpath -m` de BusyBox, ajeno al cambio; sin probar en el móvil):**
  Ajustes → «Metodología» (y fila 🧭 en el panel del Taller), todo **apagado por defecto**. Mapa siempre activo (Graphify 0.9.131 fijado): al abrir un
  proyecto con la opción activa se aplica una vez (`lib/metodologia.ts`): bloque con marcas en `AGENTS.md`, `CLAUDE.md` con `@AGENTS.md`, hook de git,
  `graphify claude install`, mapa inicial; `graphify-out/` y `.ua/` van a `.git/info/exclude`; «Quitar» lo deshace. Entender (Understand Anything, commit
  y huella fijados, botón 🧠): instalación bajo demanda. Nube (API): herramienta `graph_query` de solo lectura. Claude Code: proxy opcional
  (`ANTHROPIC_BASE_URL`, clave en el llavero). **2026-12-21:** F5 hecha (Ajustes → «Elegir agente», `lib/elegir-agente.ts`, 169 pruebas OK); F0 probada en el Alpine de desarrollo (hooks, install/uninstall, `.gitattributes` al `exclude`: `docs/historial/f0-metodologia-2026-12-21.md`). Pendiente: proxy para Codex/OpenCode/Antigravity (decisión abierta) y probar todo en el Debian del móvil. El catálogo de OpenCode Zen ya traía los modelos gratis.
- **2026-12-19, bloque C (conversaciones del Taller; tipos OK, 153 archivos de pruebas OK; sin probar en el móvil):** «Nueva conversación» ya no borra: guarda la actual
  (`store/taller-conversaciones.ts`, persistente) y, si no puede guardar, no toca mensajes ni ids de sesión. Guardado continuo con espera de 1,5 s. Panel del Taller →
  «Conversaciones» (`/taller-conversaciones`): Activas/Archivadas, búsqueda, abrir, renombrar, archivar y eliminar (solo con confirmación). Al abrir una se restauran
  mensajes e ids (Claude, OpenCode, Antigravity; Codex intenta `thread/resume`, **sin verificar**; Nube rehace su historial). Pendiente: H, auditoría/F0, L, F5.
- **2026-12-20, Agente local habilitado (pedido explícito; L0 cancelada; tipos OK, bundle Android OK, 155 archivos de pruebas OK; sin probar en el móvil):** «🧠 Agente local» en el selector del
  Taller, con «Este teléfono» (`lib/local-agent.ts`, protocolo en texto, modelos GGUF descargados) y «Mi PC» (bucle de la Nube contra el motor del PC). Mismas herramientas, accesos, permisos,
  `graph_query` y conversaciones. Limitaciones documentadas en `docs/planes/plan-unificado.md` (bloque L). Auditoría de `71e7051`: `docs/auditoria-metodologia-2026-12-19.md` (2 fallos que pierden datos
  en `AGENTS.md`, sin corregir: esperan decisión). L0 parcial solo como antecedente en `docs/mediciones.md`.
- **2026-12-20, reorganización de «Mi perfil» (aprobada; tipos OK, 159 archivos de pruebas OK, bundle Android OK; sin probar en el móvil):** `/mi-perfil` es un centro con 5 filas: Mi identidad (`/perfil-identidad`, 12 campos + foto), Lo que el asistente sabe de mí (`/perfil-asistente`, 4 campos de contexto + notas + aprendizaje), Preferencias (`/perfil-preferencias`: idioma, estilo, detalle, tratamiento; entran en `instructionFor`), Privacidad de mi información (`/perfil-privacidad`: interruptor por apartado, «lo que recibe el modelo» = el mismo texto de la instrucción, huella, borrado) y Configuración general (`/settings`). Mismo almacén `perfil` (nada se movió; `scope` en `data/profile.ts`); migración v19 aditiva `compartir` (solo notas). P61 intacta. Ajustes ya no enlaza «Mi perfil» ni lleva la huella (en Privacidad y datos queda solo un enlace a «Privacidad de mi información»); «Responder en voz alta» sigue en Ajustes → Voz. Falta: verlo en el móvil (Plasma, pantallas pequeñas) y comprobar que un modelo pequeño obedece idioma/estilo.
- **2026-12-20, conversaciones en paralelo en el Taller (bloque M; tipos OK, 157 archivos de pruebas OK; sin probar en el móvil):** hasta 3 conversaciones en vivo por proyecto (panel → «➕ Conversación en paralelo»; pestañas 1/2/3 con ● si trabaja; «✕ Cerrar esta» guarda y cierra). La 1 conserva la clave de siempre (la ruta); la 2 y 3 usan `ruta::c2`/`::c3` (`lib/taller-conversaciones.ts`), sin migrar nada. Decidido: solo una conversación edita a la vez, las demás quedan en «Solo plan» y lo dicen (`grantAccess`; el proceso de Claude Code se reabre si cambia su acceso); máximo 3; Codex con una sola conversación por proyecto. Abrir una guardada va a la conversación desde la que se llamó; si ya está abierta en otra, avisa. Pendiente: probar en el móvil (RAM, cuotas con 2 Claude a la vez); el agente y el modelo siguen siendo ajustes globales del Taller, no por conversación.
- **2026-12-20, auditoría de la metodología, corregida (156 pruebas OK, ahora sí se ejecutan las nuevas; sin probar en el móvil):** I1/I2 (no pierde texto de `AGENTS.md`), I4 (sin Graphify no se da por aplicada; «con avisos»), I5 (texto veraz), I6 («Quitar» borra el `CLAUDE.md` creado por la app), **I3 (decidido: con aviso)**: «Crear/Cancelar» antes de aplicar, también al abrir un proyecto. **I7**: en Metodología, por proyecto, estado (bloque, `CLAUDE.md`, hook, fecha del mapa), versiones fijadas y «Actualizar mapa». **I8**: catálogo de OpenCode Zen puesto al día contra el listado vivo (11 gratis; 46 ya no existían). **I9: se deja como está (decidido).** Proxy para Codex/OpenCode/Antigravity: no hecho; Codex ignora `OPENAI_BASE_URL` y solo acepta proveedor propio con API Responses (`-c model_providers…`, comprobado con un servidor falso).
- **2026-12-20, compositor como la captura (tipos OK, 159 pruebas OK; sin probar en el móvil):** la píldora de modelo lleva ▾ en el chat general y el Taller. Se quitó la píldora «Acceso total» bajo la caja (pedido del usuario: el acceso ya se elige desde la píldora «Claude Code»); el anillo de uso del plan queda junto al micrófono. Mensaje del usuario (Taller y chat general): la burbuja usa todo el ancho, con los mismos bordes que la respuesta; editar y copiar pasan debajo, a la derecha. Colores Plasma, no el fondo claro de la captura.
- **2026-12-20, avisos «terminó» (pedido explícito; siempre activos; tipos OK, 156 archivos de pruebas OK, bundle Android OK; Kotlin sin compilar aquí; sin probar en el móvil):** toda tarea que usa `keepWorking`
  (chat, turnos del Taller, descargas, instalaciones y trabajos de Debian, importaciones…) avisa al terminar con título y resumen si la app no está a la vista (`lib/done-notice.ts`, `background.ts`, canal «Tareas terminadas»
  en `PyroHornsNotices.done`). Se silencia desde los ajustes de Android. No avisa si la detuviste tú ni en voz, transmitir, vista previa, inicio de sesión y pruebas. Pide el permiso de avisos al abrir (Android 13+).
- **2026-12-20, red móvil (pedido explícito; tipos OK, 155 pruebas OK, bundle Android OK; Kotlin sin compilar aquí, lo compila Actions; sin probar en el móvil):** se quitó la opción «Descargas grandes con datos
  móviles» y toda decisión por red que cobra (descargas y materia de Drive): se usa la conexión que haya. Causa probable de que Debian/Taller parecieran bloqueados con datos: `resolv.conf` fijo en 1.1.1.1/8.8.8.8;
  ahora se rehace en cada sesión con las DNS de la red activa (+ públicas de respaldo) en `PyroHornsLinux.refreshDns`. Escritorio: `lib/pick.ts` cargaba el módulo nativo al abrir (fallaba el flujo desde 87c5d88); ahora lo carga solo en Android. Sin informe del teléfono que lo confirme; si sigue fallando, pedir informe con datos móviles.
- **2026-12-19, bloque H, solo parte visual (tipos OK, 154 archivos de pruebas OK; sin probar en el móvil):** `habilidades.tsx` muestra «Taller: N · Chat: M» (Taller «No disponible» si
  Debian no está o no responde en 15 s), una guía fija «Cómo se usan» y, en cada habilidad, a qué agentes llegó. Lectura de solo `ls` (`lib/skill-status.ts`). **La lógica de instalación
  («Al Taller», `installScript`) no se tocó**: espera el informe del APK p550 (`habilidades taller` / `taller_fin`). **2026-12-21, H cerrada** (informe del 2026-12-20: `taller_fin codigo=0`, la instalación funciona): instala también en `~/.agents/skills` (Codex/OpenCode), «Quitar del Taller», tiempo máximo de 90 s y `diag` de fallos; 169 pruebas OK, sin probar en el móvil.
- **APK vigente: p554** (`87a98b5`), SHA-256 `553c7788bfb9b1841ab5dee2bb9e1430831d1894f4d0423b14150ccb5b0fba93`, en `APK IA/apk/PyroHorns-p554.apk`. Compila en Actions (incluye Compartir cerca, miniaturas con zoom y barras de avance, sin probar en el móvil). Lleva además: skills tipo Celia, asistente digital, conversaciones del Taller (una en vivo, sin pérdidas) y la mini-app «PyroHorns Voz» (se instala desde Ajustes). Probado en el móvil con p551: el gesto de esquina del asistente funciona; mantener el botón de encendido no se puede (EMUI lo liga a Celia). Lo demás, sin probar.
- **2026-12-17 a 2026-12-19, visual (p546–p550, 151/151 OK, sin probar en el móvil):** reorganización de navegación («Explorar», «Perfil»), Plasma (Aurora, `accent2`,
  TileGrid 4 columnas), Glass y AttachMenu más legibles (`baseBg` semi-opaco por tema), AttachMenu con `keyboardH`. Commits `596732b`, `a6d22a3`, `e150f35`, `8e9a162`, `36e5111`.

- **2026-12-17, Plasma DS 3.0 (151/151 OK, sin probar en el móvil):** transformación visual premium sobre 9 archivos. Fondo `#101014` más profundo.
  Glass: bordes y brillo más definidos, sombra `0 16px 40px`, radio 22, Aurora reposicionada (magenta arriba-izq, violeta dcha, ámbar abajo). TabBar:
  fondo semiopaco, iconos 22 px, indicador activo 20 px con glow naranja. Títulos de pantalla 24 px. `Chip` compacto (chips de modelos en fila horizontal,
  sin salto de línea). `EmptyState` más proporcionado (padding 20, icono 44). Chat: cabecera con nombre de modelo+modo bajo el título y `Ring` integrado;
  `Mascot` 110 px; sugerencias compactas (padding 10, 3 líneas). «Nuevo proyecto» → `Pill primary` con degradado Plasma. `Card` con scale al presionar.

  - **Nube (API) trabaja en el repo** (`lib/cloud-agent.ts`): herramientas para listar, buscar, leer, editar, escribir y ejecutar, con
    los 4 niveles de acceso. El modelo debe admitir «tools»; lo que lee se envía al proveedor.
  - **Cuadro de escribir e iconos iguales** en chat y Taller (`composer-parts.tsx`, `message-actions.tsx`); opciones del Taller en
    lista con buscador y desplazamiento (`agent-options.tsx`).
  - **Habilidades:** se instalan dentro de la app con resultado; `queue()` de la terminal ya no descarta órdenes con la sesión abierta.
  - **OpenCode en el teléfono, causa sin confirmar** (el informe solo decía `error=Error`): arranque 35 → 120 s, `status` sin cerrojo,
    reintento si no hay modelos, error visible y en el informe (`opencode fallo`). Pedir informe si sigue.
  - Propuesto sin hacer: «Archivo» del chat general solo admite imágenes (el Taller, cualquiera); repasar el resto de pantallas.
## Dónde estamos
- **2026-12-16, adjuntos del Taller:** las imágenes y archivos se guardan en `.pyrohorns/adjuntos` con la API de almacenamiento que
  funciona en Android con acceso al proyecto, igual que Escáner y Firmas. Sin probar en el móvil; npm bloqueó la verificación local.
- **2026-12-16, brechas de Ajustes, menú y Cuadernos Premium (sin probar en el móvil):** `docs/historial/bitacora-2026-12-16b.md`.
- **2026-12-16, brechas del asistente (cámara, abrir apps, ajustes, SMS y notificaciones):** integrado el puente nativo y el
  enrutamiento del asistente; SMS de envío queda siempre pendiente de toque, cámara abre la cámara real, wifi abre el panel del
  sistema y el acceso de notificaciones se reutiliza. Typecheck, bundle Android y 148/148 pruebas OK; sin probar en el móvil.
- **2026-12-07, decidido por el usuario: la Autoprueba ya no existe.** Fuera la pantalla, las casillas, la guía con anillo, «Grabar
  frases», las capturas y la «Prueba de imágenes». El control de alarmas por accesibilidad pasa a Ajustes → «Alarmas sin tocar nada».
  Reglas nuevas en `AGENTS.md`: el agente verifica; el usuario usa la app y avisa de errores. Casillas antiguas: `docs/historial/pruebas-movil.md`.
- En el mismo APK: «léeme la página» abre la fuente de la respuesta anterior y la app contesta ella si puede llamar. Sin probar.
- Hecho y en el APK: chat local (GGUF), descargas, asistente y planilla, voz sin nube, orbe dentro y fuera, visión, generar imágenes,
  notas, agenda, archivos, VPN propia, aprendizaje. Detalle: `docs/historial/bitacora-p77-p103.md` y anteriores.
- **APK vigente:** p545 (`066f09b`), SHA-256 `5e14c469197fc271680f70e6101542ad6ca0bd127483e52d3061fdc79d66a9ba`, en `APK IA/apk/PyroHorns-p545.apk`. Lleva: Plasma DS 3.0 (chips adaptables). Sin probar en el móvil.
- **2026-12-07 a 2026-12-10:** imágenes (traducción, generadores nuevos), alias de contactos, arreglos tras el APK p141 (textos
  cortados, Claude en la nube, orbe pequeño, modelos): detalle en `docs/historial/bitacora-2026-12-07-10.md`.
- **2026-12-15 a 2026-12-16:** agentes locales sin terminal, correcciones del Taller, Mis repos en Ajustes, modelos recomendados
  por RAM, descargas GGUF simultáneas, Cuadernos/Bibliotecas separados, Mi PC en lenguaje simple: `docs/historial/bitacora-2026-12-15-16.md`.
- **2026-12-16, auditoría de mezclas, fix de OpenCode y Graphify:** `docs/historial/bitacora-2026-12-16a.md`.

## Siguiente paso (orden)
1. Probar en el móvil el APK que compile con la metodología: Ajustes → Metodología, activar «Mapa», abrir un proyecto del Taller y comprobar `AGENTS.md`, `graphify-out/` y el aviso en Claude Code.
2. Probar Entender (Understand Anything) en un repo pequeño y el proxy de Claude Code con FreeLLMAPI en Mi PC.
3. Pantalla «Elegir agente» (F5) y proxy para los otros agentes: `docs/planes/metodologia-agentes.md`. Además: menú de adjuntos y Glass (p550) en el móvil.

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
- **2026-12-16, enrutamiento de modelos de Claude:** subagentes nativos en Taller; chat «Claude · automático» vía `lib/claude-router.ts`.
- **Codex, error 400 de OAuth:** bug de la CLI (falta `response_type`); revisar si versión nueva lo resuelve (aviso en Ajustes → Taller).
## Avisos para el agente
- El 2026-11-29 hubo dos sesiones a la vez: revisar `git status`, `git log` y procesos antes de editar.
- Las capturas de `APK IA/diagnosticos/capturas-*` pueden llevar datos personales: leer solo lo necesario y nunca subirlas.
- El usuario escribe a menudo dictando; confirmar decisiones ambiguas.

## Abierto (sin decisión)
- **Propuesta visual p535:** no aprobada ni aplicada. Las capturas enviadas por el usuario son la referencia visual real del APK; conservar el inicio oscuro, Chat, Taller, Materia y navegación actuales. Evaluar una propuesta opcional en un único móvil legible antes de tocar código, CI o móvil. Detalle en `docs/ESTADO-PROPUESTA-VISUAL-P535.md`.
- F-Droid no admite la biblioteca de voz precompilada: antes de publicar allí hay que compilarla desde el código.
- 26 falla a veces: el modelo enumera los resultados. 40 mezcla a veces chino o inglés.
- Android cerró la app con 5,4 GB de RAM (2026-11-28 17:59). Es el caso de la regla de memoria de M6.
- Nemotron 3 Nano 4B: respuesta colgada (causa sin confirmar); plantilla de razonamiento no coincide. Pasa a M6.
- Qwen3 respondió en portugués con Profundo apagado; LFM3 mezcla a veces su razonamiento en la respuesta.
- 2026-12-17, diagnóstico de motor y agentes: el catálogo mostraba modelos aunque no estuvieran descargados; las descargas con «Todo el almacenamiento» quedaban fuera de la búsqueda del motor. Se corrigió la búsqueda compartida, el guardado del error real de carga, el intento de iniciar OpenCode sin instalar y el puerto OAuth huérfano de rclone. **Pendiente validar en APK/móvil**.
- NVIDIA bloqueó la cuenta (verificación del teléfono en build.nvidia.com); el usuario escribió a help@build.nvidia.com el 2026-12-13 y espera. Gemini (Google), OpenRouter y NVIDIA ya están en Ajustes → Agente en la nube: pegar la llave y tocar «Actualizar modelos» (`src/lib/cloud-models.ts`, `src/store/live-models.ts`) trae los que el proveedor ofrece hoy al selector.
- Dory (parche propio) sin probar en el móvil.
- Compilación 152: Android cerró la app estando visible (19:35, PSS 3,2 GB). Entra en la regla de memoria de M6.
- 44 con voz sintética sigue fallando (falta saber qué oye; a mano sí funcionó con otras frases).
- MiniCPM-V «sin restricciones» responde con errores de español; no sirve para conversar.

## Entorno y claves
- Verificar: `sh scripts/sync-build.sh`; APK solo en GitHub Actions y en `APK IA/apk/`; modelos y datos están fuera del repo. Clave de prelanzamiento: `APK IA/firma-prelanzamiento/` (fuera del repo).