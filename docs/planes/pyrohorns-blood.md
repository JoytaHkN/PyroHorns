# PyroHorns Blood — segunda APK escrita en Blood (P103)

> Pedido del usuario (2027-01-01): dos APK. La **principal** sigue como hasta ahora (Expo/React Native + Kotlin) y **no se toca**.
> La de **prueba** se escribe entera en Blood, sin pérdida de rendimiento ni de funciones, para ser la primera app completa en Blood
> y adaptarse a sus versiones nuevas sin empezar de cero. Base: `docs/investigacion/blood-lenguaje-2027-01-01.md`.
> **Estado: plan propuesto, sin construir. Necesita el visto bueno del usuario.**

## Lo que Blood da y lo que no (hechos del repo `anomalyco/blood`, MIT, pre-alfa)
| Necesidad de PyroHorns | Qué ofrece Blood hoy | Qué falta y cómo se cubre |
|---|---|---|
| Interfaz | `ui` GPU nativa + `ui.android` (NativeActivity en C23, Vulkan, JNI, accesibilidad opt-in) | Texto largo, teclado, IME y Markdown: se construyen encima; el teclado pasa por un `BloodView.java` mínimo |
| Servicios que Android exige en Java (accesibilidad, VPN, SMS, calendario, contactos, notificaciones, servicio en primer plano, widgets) | JNI | **Shims Java mínimos** (cada clase = reenvío de 1 línea a una función Blood por JNI). La lógica vive en Blood |
| Inferencia (llama.cpp, whisper, sherpa, stable-diffusion) | FFI a C y `c_sources` | Se compilan con el NDK como ahora y se enlazan; mismo rendimiento (es el mismo código C++) |
| Base de datos cifrada | SQLite propio **sin cifrado**; crypto AWS-LC | Enlazar SQLCipher por FFI (mismo formato que hoy: la copia de seguridad sigue valiendo) |
| WebView (vista previa, figuras, páginas HTML) | Ninguno | Un `WebView` de Android dentro de `BloodView.java`, controlado desde Blood |
| Red / HTTP / SSE (OpenCode, nubes) | Biblioteca estándar de red + AWS-LC | Cliente SSE propio (pequeño) |
| Compilar | Solo compilación cruzada a Android (NDK 28+) | **Todo en GitHub Actions** (Clang 16+, NDK, Blood); el teléfono no compila ni instala Blood |

## Fases (cada una termina en un APK instalable lado a lado con el principal: otro `applicationId`, `com.pyrohorns.blood`)
- **B0a · hecha (2027-01-01, run `53218366042`):** Blood 0.0.30 + NDK 28.2 en Actions, biblioteca arm64 con la función de Blood exportada, APK firmado de 70 KB (`blood-app/`, `.github/workflows/blood.yml`). Sin probar en el móvil (abre en negro; el «hola» va a logcat). **B0b · hecha (run `53221032130`):** `blood-app/main.blood` (contador) con el enlace `blood_android_open/event/close/snapshot`; el anfitrión C (`native_activity.c`, Vulkan, texto) se copia en el CI del repo de Blood en la etiqueta v0.0.30. Pasos que hicieron falta: `blood pkg lock`, `superficie.inner.window`. Blood no tiene globales: el estado se toma de `std.hot` y se devuelve tras el dibujo. **Probada por el usuario (2027-01-02): queda en negro y se cierra.** B0c (run `53225538346`) añade `android/diag.c`: escribe `/sdcard/Android/data/com.pyrohorns.blood/files/diagnostico.txt` con CPU, señales fatales y marcas de avance (1–4 al abrir, 100+evento, 200/201 al dibujar). `scripts/blood-ci.sh` lanza el flujo y muestra los errores del compilador.
- **B0 probada por el usuario (2027-01-02): abre y funciona** (dibuja el contador).
- **B1a · hecha (run `53228479229`, APK de 94 MB en `APK IA/apk/blood-b1a/`):** llama.cpp de la app principal (`modules/pyrohorns-llama/cpp`) compilado en el CI para arm64 con las 7 variantes de CPU (se elige la mejor al ejecutar, como en la app principal) y enlazado por FFI; `android/llm.c` corre el modelo en su propio hilo y la pantalla (`main.blood`) tiene «Probar modelo local» (pregunta fija, Qwen3-1.7B de «APK IA», hasta 160 tokens voraces) con estado y tokens/s. Necesita el permiso de «todos los archivos» (Ajustes → Apps → PyroHorns Blood). Pendiente: medir contra la app principal (criterio de paridad), escribir la pregunta (editor IME de `ui.android`), elegir modelo, historial y descarga.
- **B0 · Cadena de build (1 semana).** Actions instala Blood y el NDK, compila un «hola» con `ui.android` y lo firma con la clave de prelanzamiento. Criterio: APK que abre y dibuja en el teléfono. *Riesgo a resolver aquí:* la arquitectura (Blood pide arm64 Pi5+/Graviton2; el teléfono es arm64 pero hay que verificar que el código generado corra en su CPU).
- **B1 · Chat con un modelo local.** Pantalla de chat, llama.cpp por FFI, descarga de modelos, almacén de conversaciones. Medir tokens/s contra la APK principal: **no se acepta menos**.
- **B2 · Puente de servicios Android.** Los shims Java (notificaciones, servicio en primer plano, permisos, selector de archivos) con su lógica en Blood.
- **B3 · Datos.** SQLCipher por FFI y migración del esquema actual (v21).
- **B4 · Taller y agentes.** OpenCode por HTTP+SSE, aprobaciones, proyectos; Debian/proot como hoy (proceso externo).
- **B5 · El resto por familias** (Finanzas, Notas, Agenda, Aprender, Voz, Fotos, VPN…), cada una con paridad medida contra la principal.

## Cómo evitar la pérdida
1. **Paridad medida:** cada fase compara contra la APK principal (tokens/s, arranque, RAM, batería); si Blood queda por debajo, la pieza pesada sigue siendo C/C++ por FFI (no Blood).
2. **Aislamiento:** la APK de prueba no comparte código con la principal; las pruebas de `tests/` se traducen a pruebas de propiedades de Blood cuando exista el equivalente.
3. **Congelar la versión de Blood** (commit fijado, como hacemos con yt-dlp o sherpa) y subir de versión solo a propósito, con una rama por cada salto.
4. Blood no acepta PR externos y no promete compatibilidad hasta 1.0: cada salto de versión puede romper; por eso B0 deja el build reproducible y los shims mínimos.

## Límites honestos
- «Completamente en Blood» es posible para la lógica y la interfaz; **no para lo que Android obliga a ser Java** (clases de servicio, WebView, manifiesto): esas piezas son shims de pocas líneas.
- Llegar a la paridad con la principal (≈ 100 pantallas) es trabajo de meses; B0–B2 (una APK que chatea con un modelo local) es lo que se puede comprobar pronto.
- No se ha ejecutado nada de Blood en este teléfono; todo se compila en Actions (licencia MIT verificada).

## Pide al usuario
1. Aprobar el plan (o cambiar el orden de fases).
2. Confirmar que B0–B1 bastan como primera meta.
