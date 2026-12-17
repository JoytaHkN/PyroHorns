# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-17 · APK p547 en compilación · Plasma Visual Enhancement + correcciones

- **2026-12-17, Plasma Visual Enhancement + correcciones (151/151 OK, sin probar en el móvil):** Aurora con 4 luces activas y más
  intensas; nuevo `accent2` por tema (magenta/cian/púrpura…). `TileGrid` 4 columnas responsivo (≥400 px). Explorar ampliado
  con Diagnóstico, Mis repos y Agentes CLI; columnas 3→4 según ancho. C3 Taller: chips en `ScrollView` horizontal.
  C7 Ajustes: `SectionLabel` entre secciones. Commit `a6d22a3` → APK p547 en compilación.
- **2026-12-17, Reorganización de navegación (151/151 OK, sin probar en el móvil):** «Herramientas»→«Explorar» (5 secciones + buscador;
  Auditoría en Group+Item prominente, resto en TileGrid); «Ajustes»→«Perfil» (Mi información, Memoria, Preferencias).
  Menú solo para historial. Commit `596732b`.
- **APK vigente:** p546 (`596732b`), SHA-256 `cdfd8e1520e3d8efa86f1e16da441f16500db8ecfff464b0766841dd0209e743`, en `APK IA/apk/PyroHorns-p546.apk`. Sin probar en el móvil.

- **2026-12-17, Plasma DS 3.0 (151/151 OK, sin probar en el móvil):** transformación visual premium sobre 9 archivos. Fondo `#101014` más profundo.
  Glass: bordes y brillo más definidos, sombra `0 16px 40px`, radio 22, Aurora reposicionada (magenta arriba-izq, violeta dcha, ámbar abajo). TabBar:
  fondo semiopaco, iconos 22 px, indicador activo 20 px con glow naranja. Títulos de pantalla 24 px. `Chip` compacto (chips de modelos en fila horizontal,
  sin salto de línea). `EmptyState` más proporcionado (padding 20, icono 44). Chat: cabecera con nombre de modelo+modo bajo el título y `Ring` integrado;
  `Mascot` 110 px; sugerencias compactas (padding 10, 3 líneas). «Nuevo proyecto» → `Pill primary` con degradado Plasma. `Card` con scale al presionar.
- **2026-12-17, Plasma DS 2.1 (151/151 OK, sin probar en el móvil):** rediseño visual de Modelos, Proyectos, Chat y Taller + 8.º tema «Firma
  Plasma» (`signature`). Modelos: `SearchBar` + chips de spec (`Chip soft`) + `Collapsible` HF + `EmptyState icon="chip"`. Proyectos: `Sheet` +
  `GlassInput` + `Pill` + `EmptyState icon="folder"`; sin dependencia de heroui-native. Chat: `RoundButton` menú, título 16 px, sugerencias
  compactas, `Pill` para acciones. Taller: chips de agente/proveedor bajo la cabecera, `GlassInput` en formularios, `Icon name="more"`, `Pill`
  en la barra inferior. `tokens.ts` + `theme.test.ts` actualizados para 8 temas (contraste verificado).
- **2026-12-17, Plasma DS 2.0–2.1 (ver historial):** TabBar de 5 accesos, Glass en 8+ pantallas, 8 temas + Firma Plasma, chips, SearchBar, EmptyState.
  Detalle completo en commits `848e5ed`–`ee3bc05`.
- **2026-12-17, Nube (API) con acceso al repo; chat y Taller iguales; habilidades y OpenCode**

- **2026-12-17, huella para entrar (elegido por el usuario):** por defecto solo al abrir la app desde cero; en Ajustes → Privacidad y
  datos se puede elegir desactivada o tras 15, 5 o 1 minuto fuera. Sin probar en el móvil.
- **2026-12-17, Node automático (sin probar en el móvil):** al preparar Debian, o al abrir la terminal si falta, se baja Node 24.24.0
  (huella fijada en `data/linux.ts`) y queda en `/usr/local`.
- **2026-12-17, repaso de pantallas (149/149 OK, bundle Android, sin probar en el móvil):** 18 pantallas con campos de texto se apartan
  del teclado (`Screen keyboard`); «Proveedores de OpenCode» y «Proyectos» se desplazan; el chat de Cuadernos usa la misma caja e
  iconos que los otros dos. Sin cambiar: botones con emoji y texto en Notas, Agenda, Escáner, etc. (pendiente de que el usuario decida).
- **2026-12-17, errores avisados desde el móvil (149/149 OK, bundle Android, sin probar en el móvil):**
  - **Nube (API) trabaja en el repo** (`lib/cloud-agent.ts`): herramientas para listar, buscar, leer, editar, escribir y ejecutar, con
    los 4 niveles de acceso. El modelo debe admitir «tools»; lo que lee se envía al proveedor.
  - **Cuadro de escribir e iconos iguales** en chat y Taller (`composer-parts.tsx`, `message-actions.tsx`); opciones del Taller en
    lista con buscador y desplazamiento (`agent-options.tsx`).
  - **Habilidades:** se instalan dentro de la app con resultado; `queue()` de la terminal ya no descarta órdenes con la sesión abierta.
  - **OpenCode en el teléfono, causa sin confirmar** (el informe solo decía `error=Error`): arranque 35 → 120 s, `status` sin cerrojo,
    reintento si no hay modelos, error visible y en el informe (`opencode fallo`). Pedir informe si sigue.
  - Propuesto sin hacer: «Archivo» del chat general solo admite imágenes (el Taller, cualquiera); repasar el resto de pantallas.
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
- **APK vigente:** p543 (`848e5ed`), SHA-256 `2de8e34680ed3e25d462ecc58ad106c5500c7f99d0a1115f56b1f772beee2c2b`, en `APK IA/apk/PyroHorns-p543.apk`. Lleva: Plasma DS 2.0 completo (fases 1–4). Sin probar en el móvil.
- **APK vigente:** p544 (`ee3bc05`), SHA-256 `52244d8d25af163d0135a4927015b707a6d76bb40e1c23dce766f67f36def9e6`, en `APK IA/apk/PyroHorns-p544.apk`. Lleva: Plasma DS 2.1 completo. Sin probar en el móvil.
- **APK vigente:** p545 (`066f09b`), SHA-256 `5e14c469197fc271680f70e6101542ad6ca0bd127483e52d3061fdc79d66a9ba`, en `APK IA/apk/PyroHorns-p545.apk`. Lleva: Plasma DS 3.0 (chips adaptables). Sin probar en el móvil.
- **2026-12-07 a 2026-12-10:** imágenes (traducción, generadores nuevos), alias de contactos, arreglos tras el APK p141 (textos
  cortados, Claude en la nube, orbe pequeño, modelos): detalle en `docs/historial/bitacora-2026-12-07-10.md`.
- **2026-12-15 a 2026-12-16:** agentes locales sin terminal, correcciones del Taller, Mis repos en Ajustes, modelos recomendados
  por RAM, descargas GGUF simultáneas, Cuadernos/Bibliotecas separados, Mi PC en lenguaje simple: `docs/historial/bitacora-2026-12-15-16.md`.
- **2026-12-16, auditoría de mezclas, fix de OpenCode y Graphify:** `docs/historial/bitacora-2026-12-16a.md`.

## Siguiente paso (orden)
1. ~~Compilar APK p545 (Plasma DS 3.0)~~ ✓ Disponible en `APK IA/apk/PyroHorns-p545.apk`
2. Descargar APK p547 cuando GitHub Actions termine.
3. Probar en el móvil: Aurora más intensa (4 luces activas), Explorar con columnas responsivas y nuevos accesos,
   Taller con chips horizontales, Ajustes con jerarquía de secciones, pestaña Perfil.
4. Revisar si queda pendiente alguna corrección visual tras las pruebas en el móvil.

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
