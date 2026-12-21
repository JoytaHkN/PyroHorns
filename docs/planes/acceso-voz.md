# Acceso «PyroHorns Voz» para el botón de huella (2026-12-21)

**Problema.** El menú «Botón con sensor de huella» de Huawei identifica las apps por paquete: «PyroHorns» y el icono extra «PyroHorns Voz» (mismo paquete) salen las dos marcadas y se lanza la app completa.

**Decidido por el usuario (opción 1, «procede con todo»):** una mini-app aparte con otro paquete que solo abre el orbe, instalada desde la app principal.

## Piezas
- `companion/voz/`: proyecto Gradle mínimo (Java, sin dependencias). Paquete `io.github.joytahkn.pyrohorns.voz`, icono propio, actividad translúcida que lanza `PyroHornsAssistActivity` de la app principal y se cierra.
- CI (`android.yml` y `release.yml`): compila la mini-app (`gradle -p companion/voz assembleRelease`), la firma con la misma clave y la copia a `modules/pyrohorns-llama/android/src/main/assets/voz/pyrohorns-voz.apk` (ignorado por git). `check-apk.py` exige el recurso y el permiso.
- `PyroHornsVoiceAccess.kt` (módulo `PyroHornsVoiceAccess`): `voiceAccessStatus()` (unavailable/missing/outdated/installed, comparando `versionCode`) e `installVoiceAccess()` (permiso «instalar apps desconocidas» si falta; si no, instalador de Android por el proveedor de archivos que ya existe). Permiso `REQUEST_INSTALL_PACKAGES` y `<queries>` del paquete.
- App: aviso único a los 20 s de abrir (`voiceAccessAsked`) y fila en Ajustes → Asistente del teléfono.

## Límites
- Android no instala sin confirmación: un toque en «Instalar» y, la primera vez, permitir la fuente. Sin root/Shizuku no hay forma silenciosa.
- Para F-Droid, instalar APK desde la app puede no aceptarse: revisar antes de publicar.
- Sin compilar Kotlin ni Gradle aquí (lo hace Actions); sin probar en el móvil ni en el menú de Huawei.
- 2026-12-21: se quitó el alias viejo «PyroHorns Voz» de la app principal; solo queda la mini-app.
