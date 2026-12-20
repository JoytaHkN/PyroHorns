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

## Límites honestos
- Nada de esto está probado en el móvil. La planilla se prueba en `tests/assistant-extras.test.ts`.
- Una app no puede encender Bluetooth/wifi/datos sola en Android 10+: se abre el panel.
- «Hola Celia» y el gesto de Huawei pertenecen al sistema: solo se reemplazan eligiendo PyroHorns como asistente.
