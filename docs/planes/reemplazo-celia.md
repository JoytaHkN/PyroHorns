# PyroHorns como asistente del Huawei (reemplazo de Celia)
Pedido y aprobado por el usuario el 2026-12-20: opción **B** de activación (con palabra propia), **todas** las skills de Celia y más apps (el teléfono tiene servicios de Google).
Referencia: capturas del «Centro de skills» de Celia (Medios, Herramientas, Comunicación, Viajes, Estilo de vida) en `.pyrohorns/adjuntos/` (no se suben).

## Skills de Celia → cómo las cubre PyroHorns
| Skill de Celia | Estado | Cómo |
|---|---|---|
| Alarma, Temporizador, Calendario, Teléfono, Mensajes, Bloc de notas, Abrir aplicación | ya estaban | planilla de intenciones (`catalog.ts`) |
| Música / Vídeo (Huawei Music/Video) | **hecho** (sin probar en el móvil) | `MEDIA_PLAY_FROM_SEARCH` y respaldo web; nombra la app («en Spotify») |
| Viajes: «Llevarme a casa» + navegar | **hecho** (sin probar) | `google.navigation:` → `geo:` → web; «casa» sale de Mi perfil → Dirección y no se escribe en el chat (P61) |
| Clima, Deportes, Buscar productos, Buscar | **hecho** (sin probar) | búsqueda web con el navegador/Google del teléfono |
| Linterna | **hecho** (sin probar) | `CameraManager.setTorchMode` (sin permisos) |
| Captura | **hecho** (sin probar) | accesibilidad `GLOBAL_ACTION_TAKE_SCREENSHOT` (exige activar el servicio) |
| Ajustes: Bluetooth, ubicación, avión, NFC, sonido, pantalla, batería | **hecho** (sin probar) | abre el panel: Android 12 no deja a una app encender Bluetooth; se dice claro |
| Cámara (foto, selfie, vídeo) | **hecho** (sin probar) | intents `STILL_IMAGE_CAMERA` / `VIDEO_CAMERA` |
| Traducir | ya lo hace el modelo | sin orden directa; falta atajo en el orbe |
| AI Lens (códigos, texto) y AI Touch | pendiente (fase 2) | Escáner/OCR de la app, desde el orbe |
Añadidas fuera de Celia: notas, tareas, correo, SMS, notificaciones, volumen, brillo, wifi, WhatsApp. Pendiente: más apps (Maps de Google, Gmail, Drive, Fotos, Relojes, Contactos, WhatsApp, Telegram) como «abrir X» con acciones propias (fase 3).

## Activación (opción B)
Fase 2 — rol de asistente real (Kotlin, **no se puede compilar aquí**; lo compila Actions):
1. `PyroHornsVoiceInteractionService` + `SessionService` + `Session` (`BIND_VOICE_INTERACTION`) y `recognition-service` mínimo; enlazados a `PyroHornsAssistActivity`. Con esto PyroHorns sale en Ajustes → Apps → Apps predeterminadas → **Asistente digital** y recibe el botón de encendido mantenido y el gesto de esquina si se elige allí.
2. En el Huawei, desasignar Celia del botón de encendido (Ajustes → Asistencia inteligente / Accesibilidad) — **hay que verlo en el teléfono**: EMUI puede mantener el atajo de Celia aparte del rol.
3. Otras entradas: botón de volumen (accesibilidad `onKeyEvent`, ya hay servicio), mosaico (existe), widget y atajo de la pantalla de bloqueo.

Fase 2b — palabra de activación propia («Hola Pyro», no se puede usar «Hola Celia»):
- Escucha continua con servicio en primer plano (micrófono) y detector ligero local (el modelo de voz de la app); no hay nube.
- Costos reales a medir antes de dejarlo encendido: batería, RAM (Android ya cerró la app a 5,4 GB) y la restricción de micrófono en segundo plano de Android 12. **Apagado por defecto**, con interruptor en Ajustes → Asistente.
- S1–S19: no se añade ninguna restricción nueva sin elegirla.

## Cómo sobrevive Celia al ahorro de batería (investigado el 2026-12-20)
Celia es app de sistema: Huawei la tiene en sus listas internas de protección, algo que una app instalada no puede copiar ni pedir. Lo que sí hace una app instalada:
1. **Ser el asistente elegido.** El sistema enlaza el `VoiceInteractionService` desde el arranque y lo mantiene vivo mientras sea el asistente (documentación de AOSP: «bound from system service on boot, always running»). No encontré una fuente que diga que además lo exime de Doze/ahorro; no se da por hecho.
2. **Optimización de batería: «No optimizar»** (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, diálogo del sistema, lo acepta el usuario).
3. **Huawei, «Inicio de aplicaciones»:** desactivar «Gestionar automáticamente» y activar «Inicio automático», «Inicio secundario» y «Ejecutar en segundo plano» (guía de Huawei; HarmonyOS 5 cambia los textos). Candado en recientes.
4. Servicio en primer plano con micrófono: solo para la palabra de activación (fase 2b), con su aviso permanente.
Fuentes: consumer.huawei.com/en/support/content/en-us00428704, en-us15850069; source.android.com/docs/core/power/platform_mgmt.

## Fase 2a (hecha, sin compilar el Kotlin aquí ni probar)
`PyroHornsVoiceInteraction.kt` (servicio, sesión y reconocedor mínimo), manifiesto y `pyrohorns_voice_interaction.xml`; Ajustes → Asistente: estado del rol y de la batería con diálogo de un toque (`AssistantControl`).

## Resultado de la prueba en el Huawei (2026-12-20, p551)
- PyroHorns quedó como «Aplicación de asistencia» e «Ingreso por voz». **El gesto de esquina del asistente funciona.**
- **Mantener el botón de encendido NO se puede:** EMUI lo liga al interruptor «Activar con el botón de encendido/apagado» de Celia (AI Voice), no al rol de Android. Se descarta.
- La doble pulsación del botón de huella con «PyroHorns» asignado siguió abriendo Celia (el lanzador normal no basta). Se añade el icono «PyroHorns Voz» (`activity-alias` al orbe) para asignarlo ahí; sin probar.

## Límites honestos
- Nada de esto está probado en el móvil. La planilla se prueba en `tests/assistant-extras.test.ts`.
- Una app no puede encender Bluetooth/wifi/datos sola en Android 10+: se abre el panel.
- «Hola Celia» y el gesto de Huawei pertenecen al sistema: solo se reemplazan eligiendo PyroHorns como asistente.

## Fase 4 — lo que aportan el Asistente de Google, Gemini y Gemini Enterprise (investigado el 2026-12-20)
Estado: **propuesta, pendiente del visto bueno del usuario** (no se implementa nada sin elegir qué ideas). Las fuentes son blogs y prensa, no documentación oficial: fechas y nombres por confirmar.

**Qué hacen los tres**
- **Asistente de Google (clásico):** órdenes cortas por voz («Hey Google», botón de encendido), acciones del sistema y de apps (App Actions), rutinas. Sin conversación real.
- **Gemini (móvil):** lo sustituye en Android (según las fuentes, desde el 3–4 de septiembre de 2026, sin vuelta atrás). Conversación abierta, Gemini Live (voz continua), entiende la pantalla, Circle to Search ampliado, Gmail/Drive/Calendar/Maps/Keep, lanza rutinas del Asistente (no por hora ni lugar) y desde febrero de 2026 automatiza tareas de varios pasos en apps.
- **Gemini Business / Enterprise (antes Agentspace; de pago, empresas):** búsqueda unificada con conectores (Drive, SharePoint, Jira, Slack…; algunos escriben), creador de agentes sin código (Workflow Builder), agentes hechos (Deep Research, NotebookLM Enterprise), permisos y cumplimiento. No es un asistente de teléfono.

**Ideas, por provecho frente a esfuerzo**
| # | Idea | Origen | Encaje en PyroHorns |
|---|---|---|---|
| 1 | Rutinas propias: una frase dispara varias acciones; también por hora, lugar y alarma | Asistente / Gemini | planilla (`catalog.ts`); Gemini lo hace mal |
| 2 | Preguntar por la pantalla («¿qué es esto?», resumir, traducir) | Circle to Search / Gemini | cubre AI Lens y AI Touch (pendientes); OCR y Escáner de la app, desde el orbe |
| 3 | Conversación de voz continua tipo Live | Gemini Live | junto a la fase 2b; voz local sin nube |
| 4 | Tareas de varios pasos dentro de apps | Gemini (feb. 2026) | servicio de accesibilidad existente; **decidir permisos antes (S1–S19)** |
| 5 | Conectores de lectura/escritura a Drive, Calendar, Gmail, Keep con consulta natural | Gemini / Enterprise | ya hay Drive y agenda; falta la consulta unificada |
| 6 | Búsqueda unificada sobre notas, archivos, agenda y conversaciones | Enterprise | en local |
| 7 | Automatizaciones sin código (disparador → pasos → acciones) | Workflow Builder | Taller y habilidades |
| 8 | Agente de investigación con salida citada; cuaderno de estudio sobre tus fuentes | Enterprise | Cuadernos y Bibliotecas existentes |
| 9 | Resumen proactivo: parte matutino, «resume mis notificaciones» | Gemini | acceso a notificaciones y agenda |
Descartado por ser de organización: permisos corporativos, marketplace de agentes, ADK/A2A, cumplimiento.

**Orden recomendado**
- **4a:** 1, 2 y 9 (mayor valor, menor riesgo).
- **4b:** 3, junto con la fase 2b.
- **4c:** 5 y 6.
- **4d:** 4, 7 y 8 (segunda etapa; 4 exige decidir permisos).
Primer paso al retomar: que el usuario confirme qué ideas entran; después, plan detallado de 4a antes de escribir código.

Fuentes: 9to5google.com/2025/12/19/google-assistant-gemini-2026/, androidheadlines.com/2026/09/google-assistant-killed-android-gemini.html, techcrunch.com/2026/02/25/gemini-can-now-automate-some-multi-step-tasks-on-android, 9to5google.com/2024/08/14/gemini-google-assistant-routines/, cloud.google.com/gemini-enterprise/faq, atlan.com/know/ai-agent/ai-agent-applications/google-agentspace/.

## Decisiones del 2026-12-21 y estado de cierre
Elegidas por el usuario: fase 4 **completa (4a–4d)**; palabra de activación **hecha, apagada por defecto**; apps de la fase 3 **todas**; tareas de varios pasos en apps **confirmando solo lo que envía, paga, borra o publica**.
Todo sin probar en el móvil; el Kotlin lo compila Actions.

| Pieza | Estado | Dónde |
|---|---|---|
| Fase 3: Maps (buscar, «cerca de mí»), Gmail (redactar), WhatsApp/Telegram (mensaje sin destinatario), Contactos (nuevo), Reloj (cronómetro) | hecho | `extras.ts` (`appIntents`), `catalog.ts` (`PyroApp…`), acción `appTask`. Gmail/Drive/Fotos: «buscar» solo abre la app (Android no da búsqueda pública) y lo dice |
| 4a Preguntar por la pantalla (cubre AI Lens/Touch) | hecho | `PyroHornsScreen.kt` (`onHandleAssist`: solo texto, en memoria, sin contraseñas) + `assistant/proactive.ts`. Exige llamar al asistente con el gesto de esquina y «Usar texto de la pantalla» activo en Android |
| 4a Parte del día y resumen de notificaciones | hecho | `proactive.ts`, `gatherBrief` en `run.ts` |
| 4a Rutinas propias (frase → varias órdenes) | hecho | `rutinas-propias.ts`, `store/rutinas.ts`, pantalla `/rutinas`. Por hora: se programa la frase en «Tareas programadas». **Por lugar: no hecho** (exige ubicación permanente en segundo plano; no elegida) |
| 2b Palabra «Hola Pyro» | hecho, apagada | `PyroHornsWake.kt` (servicio de micrófono con aviso), `lib/wake-word*.ts`. Escucha en tramos de 4 s con el dictado del teléfono; solo con la app fuera de pantalla. Abrir el orbe desde segundo plano depende del permiso de ventanas flotantes. **Costo en batería y RAM sin medir** |
| 4b Conversación continua tipo Live | ya existía | modo de voz (`lib/voice/session.ts`: escuchar → pensar → hablar → escuchar, local). Falta solo la entrada por la palabra, ya hecha |
| 4c Búsqueda unificada | hecho (local, sin modelo) | `assistant/busqueda-total.ts`: «busca en todo X» sobre notas, tareas, agenda propia y conversaciones. Drive y archivos: no incluidos |
| 4d Pasos dentro de apps | hecho (solo desde rutinas) | `PyroHornsAccessibilityService` (`tapByText`, `typeText`, `goBack`), líneas «toca «X»», «escribe «X»», «atrás», «espera N». Botones con enviar/pagar/borrar/publicar piden confirmación con la app a la vista; si no, no se tocan |
| 4d Automatizaciones sin código | cubierto | Rutinas + Tareas programadas |
| 4d Agente de investigación con citas | hecho | `investiga X` / `@investiga X`: lee las 3 primeras páginas y pide informe con [n] |

Pendiente real: medir la palabra de activación (batería/RAM), probar todo en el móvil, rutinas por lugar (si se decide), el modelo local no compara varias imágenes.
