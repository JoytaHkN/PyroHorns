# P087 · Fase 0: qué se pierde en el escritorio (auditoría, 2027-01-01)

Fuente: `modules/pyrohorns-llama/src/index.web.ts` (lo que la app recibe en escritorio; en Android lo hace Kotlin, ~11 000 líneas)
y `desktop/main.js` (Electron, 216 líneas). **180 funciones** en el puente web, **ninguna implementada**: todas devuelven vacío,
`false` o «solo Android». Lo poco que el escritorio sí hace va por otro camino (`src/lib/desktop.ts` y `window.pyrohornsDesktop`):
lista de modelos, elegir carpeta, descargar con huella, guardar ajustes cifrados (`safeStorage`) y arrancar/parar `llama-server`.

## Lo que ya funciona en escritorio (no pasa por el puente)
Motor de chat con llama.cpp (proceso `llama-server` por HTTP), descarga de modelos con SHA-256, ajustes cifrados, Mi PC y los instaladores.

## Por familia (funciones del puente → qué hace falta en Rust)
| Familia | Funciones | Aplica en escritorio | Trabajo en Rust |
|---|---|---|---|
| Archivos y documentos (texto, SHA, PDF, OCR, zip, descargas) | 22 | Sí | `std::fs`, `sha2`, `zip`, PDF (pdfium-render o `lopdf`), OCR con Tesseract, descargas con `reqwest` |
| Motor de IA (cargar, generar, visión, embeddings) | 13 | Sí | hoy por HTTP a `llama-server`; pasar a llamarlo desde Rust (mismo motor) |
| Voz y dictado | 28 | Sí (sherpa/whisper por CLI) | micrófono con `cpal`, reproducción con `rodio`, motores como proceso |
| Diagnóstico y sistema | 22 | Parcial | `sysinfo` (CPU, RAM, batería, red medida), archivo de registro |
| Escáner de documentos | 6 | Sí | `image`/`imageproc`: bordes, perspectiva, sello, PDF |
| Generación de imágenes | 4 | Sí | stable-diffusion.cpp como proceso |
| Agenda, calendario, alarmas | 18 | Parcial | calendario propio (SQLite) y avisos del sistema; sin alarmas de Android |
| Contactos, SMS, llamadas, notificaciones, banco | 21 | Parcial | notificaciones con `notify-rust`; correo del banco por IMAP (`async-imap`); contactos/SMS/llamadas no existen en PC |
| Asistente Android (apps, volumen, brillo, accesibilidad…) | 22 | Casi nada | lanzar programas y volumen/brillo del sistema; el resto queda «solo teléfono» |
| Ubicación y fotos con GPS | 5 | Parcial | GPS de la foto con `kamadak-exif`; ubicación por IP |
| VPN | 11 | No (usan Tailscale) | quedan «solo teléfono» |
| Transmitir a TV (Chromecast) | 8 | Sí, opcional | descubrimiento mDNS y protocolo Cast, al final |

## Orden propuesto de las fases (por cuánta función devuelven al usuario)
1. **Cáscara Tauri** + lo que ya hace Electron (modelos, descarga, ajustes cifrados, `llama-server`). Electron se sigue publicando
   hasta que Tauri lo iguale (decidido 2027-01-01).
2. **Archivos y documentos** (22): es lo que más funciones desbloquea (Mis documentos, Estudio, Escáner, Notas).
3. **Diagnóstico y sistema** (22) y **motor de IA** (13) llamados desde Rust.
4. **Voz y dictado** (28).
5. **Escáner** (6), **imágenes** (4), **agenda y avisos** (18 + parte de 21).
6. **Ubicación/fotos** (5), **TV** (8).
7. **VPN y asistente Android** (33): se marcan «solo en el teléfono» con un mensaje claro, no se reescriben.

## Números
- Se pueden hacer en PC: ≈ 120 de 180; parcial: ≈ 25; solo teléfono: ≈ 35.
- Sin `cargo` aquí, todo se compila y prueba en GitHub Actions: lo de Rust queda «sin probar en un PC» hasta instalarlo.
- Licencias a verificar antes de cada crate (no AGPL; `cargo deny`), y Tesseract/pdfium en `THIRD_PARTY_NOTICES.md`.

## Decisiones que el usuario debe tomar para la fase 1
- Carpeta del proyecto Tauri (`desktop-tauri/`, junto a `desktop/`).
- Si la ventana sigue cargando el export web de Expo (recomendado: así la interfaz es la misma) o se reescribe la interfaz.

## Corrección de la fase 2 (2027-01-01): el trabajo real de «Archivos» es mayor que las 22 funciones
`expo-file-system` (su `File`, `Directory` y `Paths`) **no funciona en la versión web**: `ExpoFileSystem.web.ts` solo avisa «not supported on web».
76 archivos de la app lo usan (modelos, Mis documentos, Estudio, Notas, Escáner, descargas…), así que hoy en escritorio no leen ni guardan archivos
aunque se implementen las 22 funciones del puente. Además, su API y `fileSize`/`hasAllFilesAccess` son **síncronas**, y las órdenes de Tauri son asíncronas.
- **Lo que hay que hacer (A, recomendado):** un reemplazo de `expo-file-system` para escritorio (alias de Metro solo en web) con la misma API, apoyado en
  una dirección propia de Tauri que la interfaz puede llamar de forma síncrona (XHR síncrono a un protocolo propio `pyrohorns-sync://`), más las 22
  funciones del puente (hash, descargas con progreso, abrir/compartir, guardar en «galería» = `~/Imágenes/PyroHorns`, descomprimir).
- B: volver asíncronas las llamadas de los 76 archivos (cambia también Android; muy invasivo).
- C: guardar en el navegador (OPFS/IndexedDB): no necesita Rust, pero los archivos no son archivos reales (el motor llama.cpp no los ve).
- PDF y OCR (pdfium, Tesseract) van aparte, en la fase 2b, con su licencia verificada.
