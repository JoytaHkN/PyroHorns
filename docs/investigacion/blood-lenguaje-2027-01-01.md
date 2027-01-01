# ¿Y si PyroHorns estuviera escrito en Blood? (P102, 2027-01-01)

Fuente: lectura de `github.com/anomalyco/blood` (README, AGENTS.md, `docs/targets.md`, `pkg/ui/`, `pkg/ui/android/`, `docs/windows-bootstrap.md`). **No se instaló ni se ejecutó nada**
(la instalación es `curl | sh` y el compilador pide Clang 16+ y CPUs x86 Haswell/Zen o arm64 Graviton2/Pi 5 o más nuevas). Todo lo de abajo es lectura, no medición.

## Qué es Blood (hechos)
- Lenguaje general que compila a código nativo y WebAssembly, con compilador autoalojado (3,6 millones de líneas en Blood). Licencia MIT.
- Creado el 2026-12-12; 35 mil estrellas y 3 810 incidencias abiertas al 2027-01-01. **«Pre-alfa temprano, cambiará mucho, sin compatibilidad hacia atrás antes de 1.0»**; no aceptan PR externos.
- Ideas centrales: servicios declarados en cada función (`needs`) y sustituibles en pruebas (`provide`); pruebas por propiedades y verificación de modelos finitos; propiedad de memoria comprobada al compilar, sin recolector;
  concurrencia estructurada (`race`, ámbitos que esperan a sus tareas); generación de código en compilación (`@derive` para JSON, HTTP, SQL); comprobación incremental muy rápida.
- Baterías incluidas: `ui` (ventanas nativas dibujadas en GPU, texto, animación, lector de pantalla), `sql` + SQLite propio, PostgreSQL, HTTP/gRPC, JSON/YAML/TOML, compresión, regex, imágenes y audio.
  Criptografía: AWS-LC para uso real; la propia «sin auditar».
- Destinos (`docs/targets.md`): macOS y Linux probados en CI; **Windows experimental**; WebAssembly probado; iOS solo compilación cruzada; **Android: compilación cruzada (NDK 28+)**, con `ui.android`
  (anfitrión `NativeActivity` en C, Vulkan, JNI y una vista Java pequeña; accesibilidad opcional).

## Lo que PyroHorns tiene hoy (medido)
≈ 100 mil líneas de TypeScript en 95 pantallas + 16 mil de pruebas (295 archivos), 11 mil de Kotlin (módulo nativo de Android, ~180 funciones), 3,2 mil de Rust (escritorio Tauri),
y el motor de IA en C/C++ de terceros (llama.cpp, sherpa-onnx, whisper.cpp, pdfium). El escritorio es interfaz web dentro de Tauri + núcleo Rust: **tres implementaciones del mismo puente** (Kotlin, Rust y piezas «solo Android» en web).

## Dónde ganaría (de más a menos)
1. **Un solo código para teléfono y PC.** Hoy cada función nativa se escribe dos o tres veces. En Blood sería un servicio con varias implementaciones y una prueba común. Es la mayor ganancia estructural.
2. **Fluidez y memoria de la interfaz.** Sin puente JavaScript ni webview: menos saltos por cuadro, arranque más corto y menos RAM. Es plausible, pero no medido; el motor de IA (lo que más pesa) no cambia porque ya es C++.
3. **Errores de hilos y cancelación** (P074 «Detener», hilo único de Expo, relevos, carreras de agentes): la concurrencia estructurada y `race` evitan esa clase de fallos por diseño.
4. **Pruebas.** Los servicios sustituibles reemplazan los `globalThis.__agentShim` y simulacros actuales; las pruebas por propiedades y la verificación de modelos encajan con el relevo de agentes, el presupuesto de Go y el reparto de cuotas.
5. **Escritorio sin webview:** adiós a los problemas de WebKitGTK (ventana en blanco con DMA-BUF); instaladores sin motor web. A cambio, en Linux pide Vulkan, wgpu-native y Wayland/XCB/FreeType/HarfBuzz.

## Dónde perdería o no ganaría
- **Reescribir ≈ 130 mil líneas** (TS + Kotlin + Rust) es trabajo de años de una persona; el producto estaría parado mientras tanto.
- **Android seguiría necesitando Java/Kotlin:** accesibilidad del sistema, VPN, SMS, calendario, contactos, notificaciones, widgets, mosaicos, servicio en primer plano, asistente de voz. Blood cubre pantalla y entrada, no esos servicios.
- **Ecosistema que hoy se usa y no tiene equivalente maduro:** WebView (webs de Aprender, vistas previas HTML), Expo (secure-store, sqlite con SQLCipher, cámara, sensores), HeroUI, render de Markdown. SQLite de Blood no trae cifrado como SQLCipher.
- **Motor de IA:** sin biblioteca de inferencia; habría que enlazar llama.cpp por FFI (se puede: admite fuentes C), sin ganar velocidad.
- **Madurez:** pre-alfa, Android y Windows sin «probado en CI». Cambios que rompen todo hasta 1.0; el lenguaje de tu app cambiaría debajo de ti.
- **Los agentes de IA (tu método de trabajo) conocen TypeScript, Kotlin y Rust a fondo y Blood casi nada**; dependerían de su archivo de habilidades. Más errores y más tiempo por tarea al inicio.
- **Tu flujo:** no hay `cargo` ni Android SDK en el teléfono y todo compila en GitHub Actions; habría que montar ahí la cadena de Blood (Clang, NDK, wgpu) y reescribir los flujos.

## Veredicto
Reescribir ahora: **no**. El valor real está en 1 a 4, pero Blood no lo entrega todavía en Android ni en Windows. Lo que sí conviene:
1. Copiar las ideas en el código actual (servicios inyectables, pruebas por propiedades con `fast-check`, cancelación estructurada con `AbortController`) — da una parte del beneficio sin reescribir.
2. Un piloto pequeño y aislado en Blood (una herramienta de terminal con `tui` o un ayudante de escritorio) para medir cuánto rinde un agente con su `SKILL.md`.
3. Revisar cuando se cumpla: Android y Windows «probados en CI», versión 1.0 o promesa de compatibilidad, accesibilidad estable, SQLite cifrado.
