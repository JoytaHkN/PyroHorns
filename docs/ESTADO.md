# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-27 (compras del banco a su tarjeta por los 4 dígitos, P106; favoritos en Explorar, P105; relevo de Claude Code al agotar su cupo, P104; OpenCode ya no duplica la respuesta) · APK vigente p396 (último descargado: `PyroHorns-089a544.apk`, SHA-256 `85725724…6d43`, con Fotos pro revisado, escrituras esperadas y «Consumo (CPU y calor)»; sin probar en el móvil)

- **APK vigente: p396** (`eff8a69`), SHA-256 `a261e18791c405c6010366a28d85a1f22927f7645556867e6143da4552d8b1a0`, en `APK IA/apk/PyroHorns-p396.apk`. Incluye reorganización integral, SMO, sidebar overlay y textos de navegación corregidos.

## Dónde estamos
- **2026-12-24, reorganización y SMO** (detalle en `docs/historial/bitacora-2026-12-24.md`): 4 pestañas, SMO completo, Metodología F0–F5.
  **Limitaciones Kotlin** (no editables aquí): huella y espera de LocalSend, certificado Chromecast, mosaico/monitor VPN, reinicio OpenCode,
  `<queries>` de Gadgetbridge. **Decisión pendiente:** cifras de gasto duplicadas en Finanzas (`finanzas.ts` vs `resumen.ts`).
  Ver en el móvil que aparece `.pyrohorns/continuity/`.
- **2026-12-25, palabra de activación eliminada; auditoría de rendimiento y memoria; servidor de modelos y modelo del chat ya no conviven** (detalle en `docs/historial/bitacora-2026-12-25.md`; sin probar en el móvil). El Kotlin de ese día ya compiló en verde en GitHub Actions.
- **2026-12-25, sondeos y servicios en primer plano** (0 errores de tipos, 192 pruebas OK, bundle OK; sin probar en el móvil): `useActivePoll` (pausa en segundo plano) en VPN, motor de escritorio y contadores de segundos; sondeo de Chromecast a 8 s en segundo plano; visor web: `scan` cada 4 s, sin recorrer todo `performance` y parado con la pestaña oculta; `keepWorking(..., {maxMs})` suelta sola voz (5 min), vista previa (10 min) e inicios de sesión (15 min); corregida la fuga del inicio de sesión de Antigravity si se cancela la espera. Aprobados después (2026-12-25): imágenes con 4 hilos (2 con calor); intro completa solo la primera vez; textos del entorno del prompt más cortos (≈ 25 tokens menos); `diag('datos','carga_historial')` mide la apertura del historial (carga parcial **aplazada**: hoy son 6 mensajes y tocaría búsqueda, resúmenes y persistencia). **Pendiente 9:** se medirá con Diagnóstico → «Consumo (CPU y calor)». La captura del 2026-12-26 (01:07) no sirve: coincidió con las pruebas de Fotos pro del agente (torch en Debian), `ps aux` se corta tras la primera fila (PRoot no da la hora de arranque) y Debian no ve el proceso de la app. Con el móvil caliente y sin agente trabajando: `ps -eo pid,pcpu,pmem,rss,stat,etimes,args --sort=-pcpu | head -8`. Tope de 3 h del servicio (`WAKE_LIMIT_MS`, Kotlin) sin tocar.
- **2026-12-25, «Pagos del mes» en Finanzas (P102, fases 1 y 2; 0 errores de tipos, 193 pruebas OK, bundle OK; sin probar en el móvil):** pestaña «Pagos»
  con el catastro mensual, ✓ para tickear, «por validar» automático desde el banco/correo, lupa con lo obtenido y el correo original
  (formato, imágenes de internet al tocar, adjuntos abrir/guardar). **Kotlin nuevo en `PyroHornsMailModule` (`PyroHornsLlamaModule` está al tope de tamaño: lo nativo nuevo va en módulos aparte).**
- **2026-12-26, «Aprender informática» (P103; 0 errores de tipos, 196 pruebas OK, bundle OK; sin probar en el móvil):** Explorar → Aprendizaje.
  A: las 6 webs del video se abren dentro de la app (sin copiar nada: no tienen licencia). B: 6 cursos propios × 8 lecciones con diagrama
  animado paso a paso, 18 simuladores, repaso y práctica en Debian (las 48 prácticas probadas aquí). Detalle en `PLAN.md` P103.
  Revisión posterior (mismo día): se cerraba la pantalla al pasar de una lección con 2 preguntas a una con 1; «Siguiente lección» abría en el
  paso de la anterior; el modo automático reiniciaba su espera con cada redibujo; «atrás» en el chat movía la web escondida; menos redibujos y
  escrituras en la web; Ciberseguridad ya no carga las 48 lecciones (`catalogo.ts`).
- **2026-12-26, Fotos pro revisado de punta a punta** (las 5 herramientas instaladas y usadas en un Debian trixie-slim limpio dentro del Debian de la
  app, en el teléfono; 0 errores de tipos, 196 pruebas OK, bundle OK). No funcionaba: en ARM `torch` bajaba CUDA (≈ 5,5 GB por herramienta), `uv` dejaba
  enlaces rotos bajo PRoot (ahora instala `pip`; uv solo trae Python 3.11), OpenCV de escritorio sin libGL/libxcb (se cambia por el sin pantalla), torch
  2.16 quitó `torch.jit.load` (LaMa; se fija < 2.16) y la salida de IOPaint en `/sdcard` exigía «Todo el almacenamiento». Ahora: fotos desde la galería
  en «Quitar marcas», «Ampliar» y «Mejorar» (carpeta propia `/workspace/fotos-pro`), resultados con guardar/compartir, «Guardadas desde IOPaint»,
  descargas de Image Extender a la galería, EXIF respetado, avance por foto, Real-ESRGAN compacto sin GPU (16× más rápido), tope de 2048 px sin GPU y
  «qué buscar» en Quitar marcas. Medido en el teléfono: Ampliar 640 px ≈ 30 s; Mejorar foto de cámara ≈ 10 min (4 pasos); Quitar marcas ≈ 45 s/foto;
  IOPaint ≈ 15 s. La instalación vieja (`/root/fotos-pro`, ≈ 17 GB con CUDA, y `~/.cache/uv`, 6,9 GB) se rehace sola al usar cada herramienta.
  **Sin probar en el móvil:** la interfaz (selector, WebView de IOPaint e Image Extender, guardar en galería).
- **2026-12-26, Fotos pro, segunda revisión** (0 errores de tipos, 197 pruebas OK, bundle OK): el trabajo vive en `store/fotos-pro.ts` (al salir de
  la pantalla ya no se suelta el servicio ni salta un «Terminó» falso; al volver se ven avance y resultado; «Detener» y los errores ya no avisan
  «Terminó»); IOPaint baja LaMa (196 MB) al instalar, no tras «listo» (la espera de 2 min se agotaba); aviso si otra herramienta está en marcha;
  el antes/después ya no salta al centro; resultados por herramienta; nombres seguros para lo guardado en IOPaint; descargas de la página en
  base64 nativo y sin copias sobrantes. Sin probar en el móvil.
- **2026-12-26, escrituras de archivos y consumo en Diagnóstico** (0 errores de tipos, 199 pruebas OK, bundle OK; sin probar en el móvil): las 17
  escrituras/copias de expo-file-system sin `await` ahora se esperan (la copia de Finanzas borraba su respaldo antes de escribirlo; las notas se
  podían subir a medias); `scripts/revisar-escrituras.mjs` y su prueba avisan si vuelve una. Diagnóstico → «Consumo (CPU y calor)»: CPU de la
  app por hilo y de sus procesos aparte (Linux, VPN) cada minuto con la app abierta y al pasar a segundo plano y volver, con estado térmico y
  batería; va también en el informe. **Kotlin nuevo: `PyroHornsSystemModule`** (comprobar que el run de Android sale verde).
- **2026-12-26, «Prompt del sistema» en el Taller, como en and-code** (0 errores de tipos, 200 pruebas OK, bundle OK; sin probar en el móvil):
  en las opciones del Taller, «Ninguno (predeterminado del agente)», Programación, Depuración, Investigación, Creatividad (textos propios, no
  copiados de and-code) o «Personalizado» (hasta 2000 caracteres). Se suma a lo del agente, sin reemplazarlo: Claude Code con `--append-system-prompt`
  (al cambiarlo se reabre y retoma la sesión), Codex con `developerInstructions` del hilo, Nube y Agente local al final de sus reglas; OpenCode,
  Antigravity y DeepSeek Harness no tienen opción propia y lo reciben delante de cada mensaje. «Pensamiento» pasa a «Nivel de razonamiento» (Bajo…Máximo).
  El chat general ya lo tenía: un prompt por modo, editable en Perfil → Preferencias → «Modos y habilidades».
- **2026-12-26, revisión visual de toda la app** (revisión del código, no en pantalla; 0 errores de tipos, 201 pruebas OK, bundle OK; sin probar en el móvil):
  modo claro (barra de pestañas siempre negra, separadores y anillo del SMO invisibles); selector Día/Mes/Año que no se desplazaba; interlineados
  fijos que se montaban al subir el tamaño de letra (`T` admite `leading`; afecta al chat, listas y Markdown); Permisos por agente sin tamaños
  fijos; contraste WCAG (`theme/contrast.ts`) en simuladores de Aprender, paneles y estados; ruedas de carga con el color del tema (`Spinner`);
  teclado sobre las claves de la Nube; detalle de Actividad con desplazamiento; toques que cerraban el teclado sin pulsar; estados del SMO en
  español; tildes que faltaban (Perfil, Explorar, Ajustes…).
  Después: texto de error con color propio por modo (`pal.error`, `<T tone="error">`: 5,4:1 en claro y 5,3:1 en oscuro; `COLOR_ERROR` queda
  para rellenos) y las filas horizontales de chips ya no piden dos toques con el teclado abierto.
- **2026-12-26, manual de Supervivencia entero en español** (autorizado por el usuario sin más preguntas; 201 pruebas OK, bundle OK): los 30 capítulos
  que seguían en inglés, traducidos a mano por agentes en paralelo (no con Opus-MT), con tuteo, palabras de Chile, coma decimal y Markdown intacto
  (`docs/manual-es/` → `scripts/build-manual-es.py` → `src/data/manual-es.json`). Corregidas erratas de nombres científicos del original (*Fagus*, *Rubus*,
  *Cocos nucifera*, *Loxosceles*…). `tests/manual-es.test.ts` exige ya los 34 capítulos, sin «usted» y con coma decimal. Aviso GPL-3.0 de la traducción
  en `THIRD_PARTY_NOTICES.md`. Sin revisar por una persona: nombres de nudos y algunas especies (ver commit).
- **2026-12-26, texto justificado en toda la app** (pedido; 202 pruebas OK, bundle OK; sin probar en el móvil): `T` justifica por defecto (chats, Markdown,
  listas, paneles y diálogos); el código y lo monoespaciado no (`theme/justify.ts`), y un `textAlign` propio (centrado) sigue mandando. Sin guiones de corte.
- **2026-12-26, capítulo propio «Pesca en río, lago y mar» en Supervivencia** (pedido; 203 pruebas OK, bundle OK; sin probar en el móvil): texto propio
  (≈ 47 000 caracteres) en `docs/manual-propio/Pesca.md` → `scripts/build-manual-propio.py` → `src/data/manual-propio.json`; va tras «Peces y moluscos»
  y entra en «Preguntarle al manual». Leer río, lago y mar; equipo y lienza; anzuelos y señuelos (también improvisados); pesca con mosca (tippet, lances,
  ninfas, tenkara, atar sin equipo); cebos, nudos, montajes, pesca sin anzuelo y seguridad (marea roja, parásitos, didymo, reglas de Chile).
  `tests/manual-propio.test.ts` lo exige al día con su fuente. Sin revisar por una persona que pesque.
- **2026-12-27, OpenCode ya no entrega la respuesta duplicada** (pedido; 0 errores de tipos, 203 archivos de pruebas OK; sin probar en el móvil): la clave de cada parte
  (`partKey`, `lib/local-agents.ts`) llevaba el nombre del evento, así que el final de OpenCode (`session.text.ended`) nunca coincidía con sus trocitos (`session.text.delta`):
  el Taller pintaba otra burbuja con el texto entero y el chat normal volvía a mandar el texto completo. Ahora comparten clave (mensaje + clase + orden), como el servidor.
  No se corrigen las respuestas que ya quedaron duplicadas en chats guardados.
- **2026-12-27, relevo de Claude Code al agotar su cupo (P104; 0 errores de tipos, todas las pruebas OK, bundle OK; sin probar en el móvil):**
  si su turno termina por el límite de 5 h/semanal (basta el texto) o sin crédito, sigue otro agente con el pedido y un traspaso visible
  (Codex → OpenCode → Nube por defecto; ajuste en Opciones del Taller → Claude Code). Gratis o suscripción entra solo; de pago, solo con
  autorización del SMO. Hasta 3 saltos; sin nadie, la tarjeta de espera, que ahora también sale con la hora del aviso. Detalle en `PLAN.md` P104.
- **2026-12-27, favoritos en Explorar y buscador junto al título (P105, pedido; 0 errores de tipos, 205 archivos de pruebas OK, bundle OK; sin probar en el móvil):**
  el buscador pasó a la fila del título («Buscar», compacto) y donde estaba quedan los favoritos: chips que abren la función y un «＋» con el selector
  de todas las funciones de Explorar (por categoría, con buscador, ⭐ para agregar o quitar). Sin límite; no entran las pestañas; se ocultan al buscar.
  `lib/favoritos.ts`, `store/favoritos.ts`, `components/favoritos.tsx`. Detalle en `PLAN.md` P105.
- **2026-12-27, Finanzas: cada compra del banco se descuenta de su tarjeta (P106, pedido; 0 errores de tipos, 205 archivos de pruebas OK, bundle OK; sin probar en el móvil):**
  la cuenta (tarjeta de crédito, banco o billetera) tiene «Últimos 4 dígitos de la tarjeta» (opcional; varios con coma) y la lista de cuentas los muestra. Un aviso que
  trae la tarjeta (`****1234`, «terminada en 1234»…) cae en esa cuenta y baja su saldo (la píldora de arriba). Si la notificación llega recortada y después el correo
  completo, el correo corrige la cuenta. Las compras ya anotadas no se vinculan solas. **No he visto un correo real de sus tarjetas** (las capturas no llegaron): lo probado
  es el formato del Banco de Chile. Detalle en `PLAN.md` P106.
- Historial anterior: `docs/historial/bitacora-2026-12-25.md`, `bitacora-2026-12-24.md` y `bitacora-2026-12-22-23.md`.

## Siguiente paso (orden)
1. Probar en el móvil: navegación (4 pestañas, sidebar, historial en Chat), SMO dashboard, Aprendizaje, Ubicar foto, Metodología, Pagos del mes, Aprender informática (diagramas, simuladores, webs), Fotos pro (elegir fotos, IOPaint, guardar en galería) los favoritos de Explorar (el «＋», el selector y el buscador junto al título con la letra «Enorme») y las tarjetas de Finanzas (registrar los 4 dígitos y ver bajar la píldora con una compra nueva).
2. Probar Entender y el proxy de Claude Code con FreeLLMAPI.
3. Etapa 7 de v1: cuentas de nubes, Kaggle, export de ChatGPT, F-Droid, clave de v1 en un PC.

## Pendiente de decisión del usuario
- **Reserva tras error en el chat** (`engine.ts`, fin de `reply`): las dos ramas hacen `settle(id, null)`, así que con un modelo de pago una
  respuesta fallida deja la reserva en `pending_reconciliation` y consume presupuesto. Decidir si se libera cuando el error ocurre antes de recibir nada.
- **Tarjeta de crédito: «cupo disponible» o «deuda» (P106):** el formulario pide «Lo que debes hoy (con signo menos)» y el usuario usa lo que le queda disponible (positivo).
  Las compras lo bajan igual en ambos casos, pero Patrimonio cuenta un saldo positivo de tarjeta como plata propia. Decidir si se agrega el «cupo total» para calcularlo bien.
- **Packet Tracer antes de publicar:** el formato es de Cisco y su licencia de uso puede no permitir abrirlo por fuera; para uso propio está activo, decidir antes de F-Droid.
- Auditoría: `docs/auditoria-2026-12-09.md`.
- **v1 = B (todo).** Etapas en `PLAN.md` P101. Hechas: 1 a 5 y, de la 6, Codex y OpenCode (en terminal). Comprobado en el móvil: Linux
  (Alpine y Debian), agente creando y ejecutando un archivo y Claude Code. **Sin probar en el móvil:** diseño A, bibliotecas, Taller
  (chat, clonar, subir, Codex, OpenCode), habilidades, enlaces, documentos, tareas, flotante y kit. Antigravity integrado en la terminal (modo plan), sin probar. Queda la etapa 7 (cuentas de nubes, Kaggle y export de ChatGPT, F-Droid, clave de v1 en un PC).
- Export de ChatGPT: el 2026-12-09 el enlace le salió inválido; debe pedirlo de nuevo.
- Tareas suyas: export de ChatGPT a `APK IA/datasets/`, sesión en Kaggle para el LoRA.
- **2026-12-14, lote grande** (Torrents, Terminal, Materia, Finanzas, Notas, Escáner…): `docs/historial/bitacora-2026-12-14.md`.
- **2026-12-16, enrutamiento de modelos de Claude:** subagentes nativos en Taller; chat «Claude · automático» vía `lib/claude-router.ts`.
## Avisos para el agente
- El 2026-11-29 hubo dos sesiones a la vez: revisar `git status`, `git log` y procesos antes de editar.
- Las capturas de `APK IA/diagnosticos/capturas-*` pueden llevar datos personales: leer solo lo necesario y nunca subirlas.
- El usuario escribe a menudo dictando; confirmar decisiones ambiguas.

## Abierto (sin decisión)
- **Propuesta visual p535:** no aprobada. Detalle en `docs/ESTADO-PROPUESTA-VISUAL-P535.md`.
- F-Droid: la biblioteca de voz precompilada no se admite; compilarla desde el código antes de publicar.
- 2026-12-17, diagnóstico de motor y agentes: corregido (búsqueda, error de carga, OpenCode sin instalar, puerto OAuth). **Pendiente validar en APK/móvil**.
- NVIDIA bloqueó la cuenta (esperan verificación). Gemini, OpenRouter y NVIDIA en Ajustes → Agente en la nube con «Actualizar modelos».
- Dory (parche propio) sin probar en el móvil.
## Entorno y claves
- Verificar: `sh scripts/sync-build.sh`; APK solo en GitHub Actions y en `APK IA/apk/`; modelos y datos están fuera del repo. Clave de prelanzamiento: `APK IA/firma-prelanzamiento/` (fuera del repo).