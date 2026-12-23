# Estado de PyroHorns
> Documento vivo para retomar el trabajo. **Máximo 120 líneas** (P31, M9): aquí solo lo vigente.
> Historia: `docs/historial/` · Medidas: `docs/mediciones.md`.
**Última actualización:** 2026-12-23 · APK vigente p554

- **APK vigente: p554** (`87a98b5`), SHA-256 `553c7788bfb9b1841ab5dee2bb9e1430831d1894f4d0423b14150ccb5b0fba93`, en `APK IA/apk/PyroHorns-p554.apk`. Compila en Actions (incluye Compartir cerca, miniaturas con zoom y barras de avance, sin probar en el móvil). Lleva además: skills tipo Celia, asistente digital, conversaciones del Taller (una en vivo, sin pérdidas) y la mini-app «PyroHorns Voz» (se instala desde Ajustes). Probado en el móvil con p551: el gesto de esquina del asistente funciona; mantener el botón de encendido no se puede (EMUI lo liga a Celia). Lo demás, sin probar.

## Dónde estamos
- **2026-12-23, reorganización integral + SMO-9 (rama `reorganizacion-integral`; tipos, 188 pruebas y bundle Android OK; sin probar en el móvil):**
  SMO (Smart Model Orchestrator): CostGuard con serialización de pagados, orquestador como fachada real,
  failover de errores de ejecución, recuperación de tier gratuito, continuidad persistente con checkpoints,
  analítica con duración y resultado, notificaciones con deduplicación, modo degradado con transiciones reales,
  dashboard actualizado, permisos de agente integrados. 20 pruebas SMO nuevas. Shims de test para RN/Expo.
  Navegación: 5 pestañas (Chat, Proyectos, Modelos, Explorar, Perfil); Explorar con 9 categorías, búsqueda y todas las herramientas;
  `tabIdFor` completo; historial en Chat desde la cabecera; escritorio muestra todo (atenuado si es solo móvil); `DESKTOP_LABELS` eliminado.
  Títulos desambiguados: Agenda, Eventos de PyroHorns, Tableros, Privacidad de apps. Textos de rutas corregidos («Menú →» → «Explorar →»,
  «Ajustes → Voz» → «Perfil → Voz», etc.). `push('/chat')` → `navigate` en 9 sitios. Bug de `icons.tsx` (Tile3D oscuro). Color de error
  unificado (`COLOR_ERROR`). Alert nativo reemplazado. Seguridad TS: Escáner (PDF/OCR), Firmas (huérfanos), Imágenes (cookies/nombres),
  Torrents (cancelación/tracker), Transmitir (navegador/posición), Finanzas (UTC/CSV/cursor/confirmaciones/pruebas/widget), Salud
  (sondeo), VPN (TS), Vista local (whitelist), Fotos Pro (dedup/confirmación). Continuidad: `project-context.ts`, guarda de regreso en
  Taller, OpenCode (sesión 404, documentación), Habilidades (texto), HuggingFace (cliente único, idempotencia). Ajustes reorganizados,
  `defaults` honesto, confirmaciones de borrado en 11 pantallas, `refreshFinanceSurfaces` conectada al arranque.
  **Limitaciones Kotlin** (no editables aquí): huella de LocalSend, cancelar espera LocalSend, certificado Chromecast, mosaico/monitor VPN,
  reinicio OpenCode, `<queries>` de Gadgetbridge. **Decisión pendiente:** cifras de gasto duplicadas en Finanzas (`finanzas.ts` vs `resumen.ts`).
- Historial de entradas anteriores (2026-12-16 a 2026-12-22): `docs/historial/bitacora-2026-12-22-23.md`.

## Siguiente paso (orden)
1. Revisar y fusionar la rama `reorganizacion-integral` a `main`; probar la reorganización en el móvil (navegación, Explorar, historial en Chat).
2. Probar Metodología en el móvil, Entender y el proxy de Claude Code con FreeLLMAPI.
3. Pantalla «Elegir agente» (F5) y proxy para los otros agentes: `docs/planes/metodologia-agentes.md`.

## Pendiente de decisión del usuario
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