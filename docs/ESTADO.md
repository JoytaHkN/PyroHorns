# Estado de PyroHorns

> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.

**Última actualización:** 2026-12-11 · Claude Sonnet 5.5 en and-code (auditoría)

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

- **2026-12-09:** gesto atrás, PDF escaneados, Idiomas, auditoría, Modelo 3D, Nubes, notas, tablets, transcribir, laboratorios y material abierto: detalle en `docs/historial/bitacora-2026-12-09.md`.
- **2026-12-10, arreglos pedidos tras usar el APK p141 (programados; sin probar en el móvil):**
  - **Textos cortados en la primera línea** (`complete` nativo cortaba siempre): dejaba inservibles Estudio, Modelo 3D, «Sacar los pasos», tareas y resúmenes. Ahora solo corta si se pide `singleLine`; lo largo usa la generación en vivo (`longAnswer`).
  - **Claude en la nube:** se enviaba `temperature` y todos devolvían 400. **Orbe pequeño:** el Huawei lo componía a medias; ahora se dibuja como imagen.
  - **Modelos:** los GGUF están en `APK IA/GGUF/` y la app buscaba en `APK IA/`; se busca en ambos y en una carpeta a elegir (los desconocidos se leen de su cabecera).
  - Habilidades enteras (sin tope) y encendidas en todos los modos; avisos con el estilo de la app; 6 temas de color nuevos (también el orbe); Taller: botones en su fila; Idiomas en clases guiadas; Estudio explicado y con texto en vivo; Nubes con avance y registro; ANR con traza en el informe; «hoy» en hora local.
  - ANR del 2026-12-09 23:56: explicado en la auditoría del 11-12. Transmitir: programado después (abajo).

## Siguiente paso (orden)
0. **Pedido del 2026-12-08:** cerrar pendientes cuidando la velocidad; orden en `PLAN.md` (final). Hecho: recorte del historial por bloques (simulado: 4394 → 423 tokens
   releídos por turno en 80 turnos; sin medir en el móvil) y 3,2 caracteres por token. Fórmulas legibles. Nombres largos: sin cambio (Canary, el
   dictado en uso, acertó en la Autoprueba 304). Accesibilidad recortada a confirmar alarmas (sin capturas ni gestos) y repuesta la
   medida de fluidez que se rompió al quitar la Autoprueba. Grupo 1 cerrado; sigue el grupo 2 (planes para aprobar).
   En el móvil (informe 2026-12-07 12:45): el traductor de reserva de imágenes funcionó.
1. Esperar los errores que el usuario encuentre usando la app y arreglarlos (causa primero).
2. Lo que falta de la v1 está abajo (depende de cuentas o equipo del usuario).

- **2026-12-10, inglés según dos videos del usuario** (transcritos aquí; no van al repo): inglés **sin audios** (pronunciación escrita en español de Chile con ↘↗; el micrófono califica), pestañas **Reglas** (-ción/-tion, -dad/-ity, -oso/-ous) y **Rutina 30 min** (escuchar → oraciones → conversar hablando). Causa de «los dos primeros suenan igual»: el botón del ejemplo y el primero del par eran la misma palabra; arreglado en los otros idiomas. Órdenes probadas con Qwen3 1.7B (corrige 5 de 6; con dos errores puede dejar uno; los significados no eran fiables → enlace al diccionario). LFM3 sin probar. Sin probar en el móvil.

- **2026-12-10, calendario (elegidas A y D):** `/calendario` (menú → Agenda): vista de mes, crear/cambiar/borrar en los calendarios de Android (series incluidas), aviso y repetición; interruptor «PyroHorns es mi calendario» (apagado): icono «Agenda», órdenes de otras apps y avisos (`PyroHornsCalendar.kt`, `plugins/with-calendar-alias.js`); acceso directo; `.ics` y enlaces siguen en `/events`. Arreglado: «crear nota» se declaraba con el prefijo duplicado. Sin probar en el móvil.
- **2026-12-10, material por asignatura:** «Subir mi material» (PDF, Word, PowerPoint, texto, audio/video transcritos, fotos con OCR, .zip) → biblioteca de la asignatura, unido a sus temas por similitud; `.pkt`/`.pka` **sí se abren** (confirmado que se refería a Packet Tracer): `src/lib/packet-tracer.ts` (método de pka2xml, BSD-2) saca enunciado, equipos, cableado y configuración inicial; **no lee la red de respuesta** de las actividades. Probado aquí con 9 `.pka` del usuario; en el teléfono sin probar (≈ 5 s por archivo en Node sin JIT). Compartir un audio/video a la app lo transcribe y «Sacar los pasos» lo resume (sin medir). Rutina de inglés con 4/3/2. Sin probar.

- **2026-12-10, apartados nuevos pedidos (compilan; sin probar en el móvil):** Transmitir (A, B DLNA y C Chromecast sin SDK de Google), Cuadernos (tipo NotebookLM, con resumen en audio; absorbe «Estudio»), Supervivencia (teléfonos, guías, mochila y Survival Manual sin internet), Finanzas (idea de Tally; correos del banco pegados, compartidos o `.eml`; base cifrada, esquema v16), Habilidades (catálogo, `src/data/skill-catalog.ts`), Artefactos, Conectores, Mi PC y Kubuntu (`kubuntu/`, APK x86_64 con el flujo «Android PC»).
  - El lector de correos se hizo sin muestras reales de sus bancos: pedirle algunos (con números tapados) y ajustar.
- **2026-12-10, Finanzas solo:** elegidas A (notificaciones) y B (IMAP, solo lectura). Compilado, sin probar. Los correos del banco del usuario llegan a Outlook: B es para Gmail (redirigir allí).
- **2026-12-10, Kubuntu:** el usuario no quiere Waydroid. Paquete `.deb` (`desktop/`, flujo «Escritorio»): la app web en Electron con llama.cpp. Probado aquí con jsdom y un motor real (arranca, chatea, anota gastos, Ajustes). Faltan voz, documentos, agenda, archivos, imágenes y Taller. Sin probar en un Kubuntu real.
- **2026-12-10, arreglos tras usar p435 (sin probar en el móvil):** subir a leer mientras responde; traducción bajo el original; 3D sin «recomendados» (301 paquetes con systemd → 182), error visible y un reintento; artefactos ajustados a la pantalla; mapa mental visual.
  - Sin causa confirmada: la traducción que no salió (sin registro; ahora queda `texto_largo` en el informe).
- **2026-12-10, pedido y aprobado («opción C»):** las habilidades se eligen debajo del modo y valen para esa conversación (`src/data/mode-skills.ts`; se descargan solas; etiqueta con ✕). El Taller enciende solo la vista previa (`src/store/preview.ts`; probada la orden con Python y npm aquí). Sin probar en el móvil.
- **Cierres «señal 9»** (12-10, 3,0–3,5 GB, Qwen3 con 8192): el usuario eligió **memoria ligera 4096 por defecto**, alternable en el botón de modo (`shortContext`). Falta ver en el móvil si deja de cerrarse.

- **2026-12-10, calendario:** el usuario quiere elegir entre sus cuentas de Gmail → selector «Todas / cuenta» en `/calendario` (guardado en `calendarAccount`; lo nuevo va a la cuenta elegida). Sin probar en el móvil. No quiere crear claves en Google Cloud: si falta una cuenta, DAVx5 (GPL-3.0) la sincroniza con Android sin claves. La conexión directa con la API de Google (opción A) queda descartada por ahora.
- **2026-12-10, repaso de diseño (pedido):** menú en Crear / Aprender / Mi día / Sistema, todo visible; calendario (cuentas en una fila, color por evento, próximos días); cuadrículas en Cuaderno, Artefactos, Conectores y manual; habilidades en tarjetas. Arreglado: abrir el selector de modo en escritorio dejaba la app en blanco. Revisado con capturas de la versión web (Firefox sin pantalla en `/workspace/shot`); sin probar en el móvil.
- **2026-12-10, mejoras de and-code (aprobadas todas, A–F y 1–6; sin probar en el móvil):** Taller con anillo de uso (5 h y semana, de `rate_limit_event`), panel derecho, archivos del proyecto, modelos de la cuenta y subagentes en su tarjeta. Chat con panel derecho y anillo de memoria, aviso si la app se cerró a media respuesta, «Uso», archivar y bifurcar. Reintento en la nube, aviso con datos móviles, vibración y aviso que abre su chat.
- **2026-12-10, pedido:** en el Taller, si se agota el cupo (5 h o semana), botón «Autorizar que siga solo»: alarma a la hora de vuelta y reanuda (`src/lib/quota-*.ts`, `PyroHornsResume`). Una autorización por parada. Formas tomadas del esquema de la CLI; sin probar con un cupo agotado real.
- **2026-12-10, Salud (A, Gadgetbridge):** menú → Mi día → Salud. Esquema tomado del código de Gadgetbridge y probado con tablas de ejemplo; **sin probar con un export real ni con el reloj**. Reloj: **Huawei Watch Fit 4** (Gadgetbridge lo da por «Mostly supported», se empareja sin la app de Huawei). Teles: quiere que valga para todas las marcas.
- **2026-12-11, auditoría completa (pedida):** `docs/auditoria-2026-12-11.md`. Arreglados los puntos 1–6 y los códigos internos (elegido: B para las copias, «Deshacer»). Sin probar en el móvil: elegir/compartir archivos grandes, deshacer, abrir un `.ics`.
  - Quedan de la auditoría (sin decidir): acciones de GitHub por huella, alertas de Dependabot, clave para el motor de Kubuntu, voz fuera del APK, botones pequeños, menú en tablet, nombres de las pantallas de agenda. Falta un informe nuevo para los cierres «señal 9».
- **2026-12-11, imagen equivocada (avisado por el usuario; sin probar en el móvil):** la orden de traducción llevaba ejemplos y LFM3 copiaba «una casa azul junto al mar». Ahora va en inglés y sin ejemplos: 24/48 → 44/48 medido aquí con el motor de la app (LFM3 24/24). Detalle en `docs/mediciones.md`.
- **2026-12-11, texto en inglés siempre en español (pedido; elegidas A y C):** (1) **Ideas del día**: ahora del RSS de Xataka (ya en español; sin modelo ni traducción); `src/lib/daily-ideas.ts`. Sin probar en el móvil. (2) **Manual de Supervivencia**: traducido antes de publicar (no en el teléfono): `docs/manual-es/<capítulo>.md` → `python3 -I scripts/build-manual-es.py` → `src/data/manual-es.json`; prueba `tests/manual-es.test.ts`. 4 capítulos a mano y el resto con el traductor pequeño sin conexión Opus-MT en→es (`scripts/manual-mt/`; calidad media, sin revisar; mezcla «tú» y «usted»). Sin terminar: la traducción automática de los 30 restantes se corta al cerrarse la app (≈ 2 h); reanuda con `scripts/manual-mt/`. El traductor **dentro de la app** no se programó: con Xataka y el manual ya traducido no queda texto en inglés que lo necesite (si el usuario lo quiere igual, hace falta un módulo nativo; ver `PLAN.md`).
- **2026-12-12, idiomas «escuchar y luego hablar» (aprobado «aplica todo lo sugerido»; compila, sin probar en el móvil):** Idiomas → Inglés → «Escenas con misiones» (`src/components/english-scenes.tsx`, datos `src/data/escenas.ts`, lógica `src/lib/escenas.ts`). **42 escenas** escritas a mano (las 6 primeras: café, entrevista, aeropuerto, tienda de tecnología, conocer a alguien, gimnasio; 22 en `src/data/escenas-mas.ts` y 14 en `escenas-extra.ts`: restaurante, hotel, taxi, médico, banco, gasolinera, museo, fútbol, llamada de trabajo y más) y 11 temas de interés: el personaje habla (texto oculto), tú contestas con el micrófono o escribiendo, 3 intentos, sugerencias, traducir y «cómo se lee» con ↗↘; puntos, nivel, racha, meta semanal (3 escenas), récord por escena y temas de interés. `tests/escenas.test.ts` revisa a/an, entonación, concordancia y pronunciación escrita. **Ojo:** el 2026-12-09 se pidió inglés sin audios; las escenas sí usan la voz del teléfono (`hear`) y, si no hay voz en inglés, muestran el texto y «Léela así». Sin avatar 3D (no se propuso). Falta: ver en el móvil si Whisper acepta lo que se dice, y decidir si se quiere más escenas.
- **2026-12-12, Taller (avisado por el usuario; sin probar):** «Missing WRITE permission» salía en cada mensaje porque `store()` creaba la carpeta de adjuntos siempre; ahora solo con adjuntos. Compositor rehecho (cuadro a todo el ancho y botones debajo).

- **2026-12-12, Finanzas = Tally (aprobado: solo pesos chilenos, con widget, sin migrar lo viejo; compila, sin probar en el móvil):** `src/app/finanzas.tsx` con pestañas Inicio / Historial / Resumen / Patrimonio / Más (`src/components/finanzas/`, lógica en `src/lib/cuentas.ts`, `historial.ts`, `resumen.ts`, `calc.ts`, `respaldo.ts`, `finanzas-avisos.ts`; pruebas `cuentas.test.ts`, `finanzas-historial.test.ts`). Cuentas con saldo, un toque por gasto, «pagado a», cargos aparte, transferencias, ajuste de saldo, calculadora, historial con búsqueda/filtros/archivar/selección y deshacer, resumen día-semana-mes-año con dona y barras, préstamos por persona (entregas, pagos, perdonar, reabrir), patrimonio, ocultar saldos, avisos (anotar, revisar saldos, vencimientos), respaldo JSON, restaurar, CSV y copia diaria. **Nativo (solo compila en CI):** `PyroHornsNotices.kt` (avisos) y widget `PyroHornsFinanceWidget.kt`. Después se añadieron vibración con tres fuerzas, ajustes del inicio y la dona, y dos paneles en pantallas anchas. Sin hacer: colores según el fondo de pantalla (Material You, necesita código nativo) y varias monedas (descartado).
- **2026-12-12, Cuadernos = NotebookLM (pedido; solo ideas, es cerrado; sin probar en el móvil):** pestañas Fuentes / Chat / Notas / Estudio. Chat propio del cuaderno con citas [1] que abren el fragmento, estilo y largo, resumen con temas y preguntas, «preguntas siguientes», guardar en notas; fuentes por texto pegado y enlace web, guía de cada fuente; notas → fuente; estudio con informe ejecutivo, artículo, tabla, presentación, «pídele lo que quieras» y **audio a dos voces** (Ana y Luis, voces del teléfono). `src/lib/cuaderno.ts`, `src/components/cuaderno/`, `src/store/cuadernos.ts`; prueba `tests/cuaderno.test.ts`. **Segunda vuelta (pedido: «como SurfSense, open-notebook, better-vault e insights-lm»; licencias Apache-2.0/MIT, solo ideas; plan en `PLAN.md`):** estante con tarjetas (título, resumen, fecha); barra de escribir fija en el chat y modo «Con la web»; Estudio con resultados guardados, cuestionario de opción múltiple (pista, explicación, puntaje), tabla con CSV, presentación a pantalla completa con notas, informe, exportar a Markdown y audio de 1 a 4 voces con personalidades; por fuente: nivel de contexto (completa / solo la guía / apagada), «sacarle ideas» (5 transformaciones) y buscar y añadir páginas de la web; exportar el cuaderno entero. No se hace: infografía con IA en la nube, pizarra, video, compartir, YouTube, conectores MCP. Sigue: Transmitir, Salud, Supervivencia, escenas de idiomas, una por una.
- **2026-12-12, Transmitir como PlayBridge (MPL-2.0) y Nova/aos-AVP (Apache-2.0); solo ideas; compila, sin probar con ninguna tele:** pestañas Cola / Navegador / Historial. Cola con varios archivos, fotos (cada una 4–15 s) y enlaces https; listas M3U/IPTV (elegir canales) y calidades de un HLS; repetir lista o uno, al azar, anterior y siguiente, avance automático y barra de avance; navegador con detección de videos de la página (`DETECT_SCRIPT`) y «Enviar a la tele»; historial con «sigue donde lo dejaste» y favoritos. Nativo: `PyroHornsCast.play` acepta https y la tele lo baja sola. `src/lib/stream.ts`, `src/store/cast.ts` y `cast-library.ts`, `src/components/transmitir/`, `tests/stream.test.ts`. No se hace: receptores propios (app para la tele), mando táctil, subtítulos externos, descargar HLS, reproductor propio con ffmpeg (Nova), servidores de red (SMB/UPnP). Cuadernos: la presentación se lee en voz alta y pasa sola (el «video» de NotebookLM sin archivo de video).
- **2026-12-12/13, Terminal (avisado por el usuario; probado por él en p486):** se re-mide al abrir el teclado, letra por defecto 10 sp con A− A+, botón ⏎ Intro flotante y arrastrable (semitransparente). **Nuevo (sin probar):** botón «Enlace» que copia (y abre) la última dirección web que se ve en la terminal, con las líneas partidas ya unidas (`terminalLinks`). El usuario bajó la letra para poder copiar el enlace de inicio de sesión de Claude; ya no hace falta.
- **2026-12-13, pedidos tras usar p486 (compilan; sin probar):** (1) **Explorar Hugging Face** en Modelos (`/modelos-hf`, `src/lib/hf.ts`): categorías Chat / Imágenes→texto / Crear imágenes / Audio, Todos-Originales-Sin restricciones, orden más rápido primero (menos parámetros), solo Q4_K_M con su huella SHA-256 y el mmproj en visión; no se puede listar «todos» (millones): hay buscador y «ver más» (hasta 200). Modelos partidos en varias partes: aún no. (2) **Finanzas desde Claude, Codex, ChatGPT o Gemini** (`src/lib/finanzas-import.ts`, Más → «Desde Claude o la terminal»): «⚡ Obtener con Claude/Codex» corre el agente sin preguntar dentro del Debian de la app (`claude -p …` / `codex exec …`), lee los correos con su conector, deja `/workspace/finanzas/movimientos.json` y se importa solo; con la app de ChatGPT o Gemini se copia la orden, se pega allá y se importa la respuesta copiada. Cada movimiento puede traer comuna, hora y detalle de la compra (se ven en Inicio y en el historial). **Día de pago** (Más → Ajustes, `payDay`): «mi mes» empieza el día elegido (25, 30, 31, 19…; en meses cortos cuenta hasta su último día) y lo usan el resumen, el inicio, los avisos, los presupuestos, el asesor y «Obtener», que además elige período actual, anterior o ambos (`payMonth` en `src/lib/resumen.ts`). Sin probar: que `claude -p` use el conector de Microsoft 365/Gmail sin pedir permiso. (3) **Autocompletado de Bitwarden:** los campos de usuario y contraseña del correo y de claves de nube llevan `autoComplete`; Bitwarden hay que elegirlo en Ajustes de Android → Autocompletado. (4b) **Error 429 de Hugging Face (verificado):** era el límite de consultas por minuto de la API sin llave (3 búsquedas en paralelo y un toque por modelo). Ahora las consultas van de a una, con reintento esperando lo que pide el servidor, con memoria de lo ya visto y, si hay llave de Hugging Face en Ajustes → Nube, con ella. **Kit de la terminal:** herramientas que se habían excluido por necesitar root o la red (aircrack, tcpdump, hashcat, bettercap…) ya están, en una sección «Solo para PC» (`PC_GROUPS`). (4) **Error de correo:** el servidor rechazó el inicio de sesión (con Gmail también); ahora el aviso incluye lo que contestó el servidor. Outlook personal ya no admite contraseña de aplicación por IMAP; Gmail exige verificación en dos pasos y una contraseña de aplicación de 16 letras. (5) **Supervivencia:** 4 de 34 capítulos; traducción automática ≈ 16 % de las frases (≈ 830 de ≈ 5.100), se corta al cerrarse la app.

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
