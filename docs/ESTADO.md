# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-27 (Terminal Debian: botón directo «Codex» junto a «Claude» y cabecera fija en dos filas sin desplazamiento lateral; Perfil simplificado: cada fila abre directo su página, sin «Configuración general»; imágenes adjuntas leídas con el OCR de la app para los agentes sin visión; método de proyecto en el Taller, P109 etapa 1; P108 hecho; pago de la tarjeta y favoritos como iconos; decisiones del usuario sobre lo pendiente: Packet Tracer retirado, reserva del chat devuelta si falla antes de recibir nada, «Gastado» con un solo cálculo, historial público reescrito, P108 y P109 aprobados; Bandit, P110; sin relevo y duplicadas, P107; tarjetas de Finanzas, P106; favoritos, P105; relevo de Claude Code, P104) · APK vigente p396 (último descargado: `PyroHorns-b41cfeb.apk`, commit `b41cfeb`, SHA-256 `f34a9c34…2601`, con todo lo de hoy: Bandit, el relevo de Claude Code, los favoritos como iconos, las tarjetas y el pago de la tarjeta de Finanzas, el cierre automático (P108), el método de proyecto (P109 etapa 1) y las imágenes leídas con el OCR; sin probar en el móvil)

- **APK vigente: p396** (`eff8a69`), SHA-256 `a261e18791c405c6010366a28d85a1f22927f7645556867e6143da4552d8b1a0`, en `APK IA/apk/PyroHorns-p396.apk`. Incluye reorganización integral, SMO, sidebar overlay y textos de navegación corregidos.

## Dónde estamos
- **2026-12-24, reorganización y SMO** (detalle en `docs/historial/bitacora-2026-12-24.md`): 4 pestañas, SMO completo, Metodología F0–F5.
  **Limitaciones Kotlin** (no editables aquí): huella y espera de LocalSend, certificado Chromecast, mosaico/monitor VPN, reinicio OpenCode,
  `<queries>` de Gadgetbridge. Ver en el móvil que aparece `.pyrohorns/continuity/`.
- **2026-12-26** (detalle en `docs/historial/bitacora-2026-12-26.md`; todo sin probar en el móvil): «Aprender informática» (P103), Fotos pro revisado de punta a punta (dos revisiones),
  escrituras de archivos sin `await` y consumo (CPU y calor) en Diagnóstico (**Kotlin nuevo: `PyroHornsSystemModule`**: comprobar que el run de Android sale verde), «Prompt del sistema» en el Taller y revisión visual de toda la app.
- **2026-12-27** (detalle en `docs/historial/bitacora-2026-12-27.md`; todo sin probar en el móvil): OpenCode sin la respuesta duplicada, relevo de Claude Code al agotar su cupo (P104), favoritos en Explorar (P105),
  compras del banco descontadas de su tarjeta o cuenta por los 4 dígitos y el cupo (P106), aviso cuando nadie puede relevar y limpieza de duplicadas (P107), Bandit de OverTheWire en Aprender (P110) y **las imágenes adjuntas en el Taller para los agentes que no las ven** (la app lee su texto con su OCR y lo da en el mensaje). **El Perfil simplificado** (pedido): el menú tiene 14 filas en 4 grupos y cada una abre directo lo que dice; `settings.tsx` ya no es un «Ajustes» general sino seis páginas por tema (Tema y letra, Voz y dictado, Asistente y automatización, Archivo de chats, Segundo plano y diagnóstico, Agentes del Taller); la contraseña de copia y «Borrar todas las conversaciones» pasaron a Privacidad de mi información; voz alta, bitácora de proceso y búsqueda en internet, a Preferencias; el cierre automático y la batería (una sola fila), a «Segundo plano y diagnóstico». El APK descargado `b41cfeb` aún no lo trae.
- **2026-12-27, terminal Debian:** se añadió el botón directo **Codex** (`CODEX_COMMAND`, reutiliza `installCli('codex')` con versión y huella fijadas, igual que Claude) y se quitó el desplazamiento lateral de los botones superiores: las pestañas pasan junto al título (`Debian`/`Taller`) y las acciones se reparten en dos filas equilibradas (`Flotar`, `Claude`, `Codex` y `Kit`, `Enlace`, `Reiniciar`; con `Repos`, 4 y 3), adaptables a letra grande (`minHeight: 32`). Sin probar en el móvil.
- **2026-12-27, decisiones del usuario sobre lo pendiente** (detalle en `PLAN.md`): **P108** (segundo plano y cierre automático a los 20 min; cuentan como «en marcha» los trabajos, servidores de modelos, terminal, LocalSend y
  transmisión; botón «Cerrar» en el aviso) **hecho y subido el mismo día** y **P109** (método de proyecto: propio, con las carpetas de Spec Kit, y el real instalable desde la Terminal; ajustes «Cuándo se usa» y «Paradas») **etapa 1 (el Taller) hecha, sin probar en el móvil**: franja 📐 sobre el chat con las 5 fases (Idea → Aclarar → Plan → Tareas → Hacer), la fase va en el mensaje de cada turno (Claude Code no se reinicia), el relevo la recibe y se avanza solo según «Paradas»; faltan la etapa 2 (chat general) y la 3 (un agente por fase).
  Hechos: **Packet Tracer retirado** (licencia de Cisco; los .pkt salen como «sin leer»); **reserva de un modelo de pago devuelta** si el chat falla antes de recibir nada (`lib/reserva-chat.ts`); **«Gastado» con un solo
  cálculo** (el de Resumen, con los cargos de transferencias en «Cargos»; `summarizeRange` ya lo usa); propuesta visual p535 archivada en `docs/historial/`; sin aviso por cada compra descontada; laboratorio propio de Bandit: no por ahora.
  **Historial público reescrito** para quitar datos reales de una prueba (5 commits con SHA nuevos desde `52286a7`; el APK `…09a0e56` corresponde ahora al commit `a2844d6`; el SHA viejo sigue accesible por su dirección exacta hasta
  que GitHub lo limpie; cualquier otro clon debe hacer `git fetch && git reset --hard origin/main`).
  **Pago de la tarjeta de crédito (P106, con el aviso de ejemplo del usuario):** ya no se anota como gasto; es una transferencia de la cuenta de origen a la tarjeta (sube el cupo, baja la cuenta, «Gastado» igual).
  **Favoritos como iconos** con su nombre debajo (P105; nombres cortos y ancho según el tamaño de letra; la prueba mide cada nombre).
- Historial anterior: `docs/historial/bitacora-2026-12-26.md` (manual de Supervivencia en español, texto justificado, capítulo de Pesca), `bitacora-2026-12-25.md`, `bitacora-2026-12-24.md` y `bitacora-2026-12-22-23.md`.

## Siguiente paso (orden)
1. **En obra (aprobado el 2026-12-27):** P109 etapas 2 (chat general) y 3 (un agente por fase) tras probar la 1 en el móvil; dos preguntas abiertas en `PLAN.md` (¿«Siempre» también con cambios medianos?, ¿parar tras Tareas?). P108 (segundo plano y cierre automático) está hecho y subido (`050a30f`): el run de Android compiló el Kotlin nuevo (verde); falta probarlo en el móvil.
2. Probar en el móvil: navegación (4 pestañas, sidebar, historial en Chat), la terminal Debian (botón «Codex» y cabecera fija en dos filas con pestañas junto al título), el Perfil nuevo (cada fila abre su página; la contraseña de copia y «Borrar todas las conversaciones» en Privacidad de mi información; el cierre automático y la batería en «Segundo plano y diagnóstico»), SMO dashboard, Aprendizaje, Ubicar foto, Metodología, Pagos del mes, Aprender informática (diagramas, simuladores, webs), Fotos pro (elegir fotos, IOPaint, guardar en galería) los favoritos de Explorar (el «＋», el selector y el buscador junto al título con la letra «Enorme») el pago de la tarjeta (el correo «Pago de Tarjeta de Crédito» sube el cupo y baja la cuenta, sin contar como gasto), los favoritos como iconos con su nombre, el cierre automático y el botón «Cerrar» del aviso, las tarjetas de Finanzas (registrar los 4 dígitos, poner el cupo disponible y ver bajar la píldora con una compra nueva), el aviso del relevo sin agente (chat y notificación) y abrir un chat viejo de OpenCode para ver que ya no sale duplicado, adjuntar una captura con texto a OpenCode (modelo de solo texto) y ver que contesta con lo que dice, pedir «crea una app…» en el Taller (franja 📐 con las fases, «Aprobar y seguir», el avance de tasks.md, «Saltar al código», los ajustes «Cuándo se usa» y «Paradas», «Instalar Spec Kit real»), y Bandit (Explorar → Aprendizaje: «Conectar» deja el ssh escrito en la terminal, las páginas del nivel en el visor, anotar la clave) y que un .pkt de Packet Tracer sale como «sin leer» con su motivo.
3. Probar Entender y el proxy de Claude Code con FreeLLMAPI.
4. Etapa 7 de v1: cuentas de nubes, Kaggle, export de ChatGPT, F-Droid, clave de v1 en un PC.

## Pendiente de decisión del usuario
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
- F-Droid: la biblioteca de voz precompilada no se admite; decidido el 2026-12-27: compilarla desde el código, en el CI, antes de publicar (etapa 7).
- 2026-12-17, diagnóstico de motor y agentes: corregido (búsqueda, error de carga, OpenCode sin instalar, puerto OAuth). **Pendiente validar en APK/móvil**.
- NVIDIA bloqueó la cuenta (esperan verificación). Gemini, OpenRouter y NVIDIA en Perfil → Agente en la nube con «Actualizar modelos».
- Dory (parche propio) sin probar en el móvil.
## Entorno y claves
- Verificar: `sh scripts/sync-build.sh`; APK solo en GitHub Actions y en `APK IA/apk/`; modelos y datos están fuera del repo. Clave de prelanzamiento: `APK IA/firma-prelanzamiento/` (fuera del repo).