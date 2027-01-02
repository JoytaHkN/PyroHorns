# Avisos de terceros

PyroHorns se distribuye bajo la licencia **GPL-3.0-only** (ver `LICENSE`). Incluye o usa los
siguientes componentes de terceros, cada uno con su propia licencia.

## Código copiado de otros proyectos

| Proyecto | Licencia | Uso |
|---|---|---|
| llama.cpp, fork `andriydruk/llama.cpp-android` fijado en `dc33e6131e3f93ed388bc1132780d5728f3ad857` | MIT | Código fuente vendimizado en `modules/pyrohorns-llama/cpp/llama.cpp`, con su `LICENSE` y `AUTHORS`. Se compila en el APK para la inferencia local. |
| LMPlayground (`andriydruk/LMPlayground`, MIT) | MIT | Referencia para el diseño del binding JNI, la configuración CMake/NDK y la búsqueda con DuckDuckGo; no se copia código de ella. |
| and-code (MIT) | MIT | Referencia de producto y entorno; no se copia código. |

De Agora (GPL-3.0) no se copia nada.

## Componentes incluidos en la app

| Componente | Licencia |
|---|---|
| React, React DOM, React Native, react-native-web | MIT |
| Expo y sus módulos (expo-router, expo-sqlite, expo-secure-store, expo-crypto, expo-file-system, expo-font, expo-blur, expo-haptics, expo-linear-gradient, expo-linking, expo-splash-screen, expo-status-bar, expo-constants, @expo/metro-runtime) | MIT |
| heroui-native | Apache-2.0 |
| Uniwind, Tailwind CSS, tailwind-merge, tailwind-variants | MIT |
| react-native-reanimated, react-native-worklets, react-native-gesture-handler, react-native-screens, react-native-safe-area-context, react-native-svg, react-native-keyboard-controller | MIT |
| @lodev09/react-native-true-sheet, @radix-ui/react-dialog, @radix-ui/react-presence | MIT |
| @react-native-async-storage/async-storage, zustand | MIT |
| SQLCipher Community Edition (vía expo-sqlite) | BSD (Zetetic LLC) |
| SQLite (vía SQLCipher) | Dominio público |
| OpenSSL 3.3 (vía expo-sqlite, para SQLCipher) | Apache-2.0 |
| Fuentes Sora y JetBrains Mono (@expo-google-fonts) | SIL Open Font License 1.1 |

## Herramientas de desarrollo (no van dentro de la app)

TypeScript (Apache-2.0), esbuild (MIT), Babel (MIT), Spec Kit 1.5.1 (`github/spec-kit`, MIT; comandos, plantillas y scripts de `.opencode/commands/` y `.specify/`).

llama.cpp lleva además `modules/pyrohorns-llama/cpp/patches/dory.patch`: soporte de la arquitectura Dory tomado de la propuesta
ggml-org/llama.cpp#30306 (MIT), aún no aceptada en el proyecto original, adaptado a la versión vendimizada.

## Voz (P25)

| Componente | Licencia | Uso |
|---|---|---|
| whisper.cpp v1.9.6 (`ggml-org/whisper.cpp`, `modules/pyrohorns-llama/cpp/whisper.cpp`) | MIT | Voz a texto en el teléfono, sin conexión. Se compila con su propio ggml, aislado del de llama.cpp. |
| Modelos `ggml-base-q5_1.bin` y, opcional, `ggml-small-q5_1.bin` (OpenAI Whisper, en formato ggml de `ggerganov/whisper.cpp`) | MIT | Descarga única desde Hugging Face, verificada por tamaño y SHA-256. |
| Plantillas de intenciones de OHF-Voice/intents (Home Assistant) | CC-BY-4.0 | Nombres y frases de `Hass…` en `src/lib/assistant/catalog.ts`, adaptadas al español y a la sintaxis de las plantillas. Cambios: se conservan solo las frases que aplican a un teléfono. |
| expo-speech (voz del sistema) | MIT | Lectura en voz alta con la voz del sistema. |

## Voces de PyroHorns (P47)

Dentro del APK (`scripts/fetch-voice-engine.sh` las descarga al compilar, con huella fijada):

| Componente | Licencia | Uso y origen |
|---|---|---|
| sherpa-onnx v1.13.8 (`k2-fsa/sherpa-onnx`): biblioteca precompilada `libsherpa-onnx-jni.so` y, sin cambios, `Tts.kt`, `OfflineRecognizer.kt` (solo las clases), `OfflineStream.kt`, `FeatureConfig.kt`, `HomophoneReplacerConfig.kt` y `QnnConfig.kt` | Apache-2.0 | Lectura en voz alta y, desde P48, dictado con otros modelos. Código de esa versión: https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8 |
| ONNX Runtime (enlazado dentro de la biblioteca) | MIT | Ejecución de los modelos de voz. |
| eSpeak NG (`csukuangfj/espeak-ng`, commit `ed530aa`, enlazado dentro de la biblioteca, y `espeak-ng-data`) | GPL-3.0-or-later | Pronunciación. Código: https://github.com/csukuangfj/espeak-ng/tree/ed530aa113046142eb5115cf2fc9157854d0ffe1 |
| piper-phonemize (`csukuangfj/piper-phonemize`, enlazado dentro de la biblioteca) | GPL-3.0 (según GitHub) | Convierte la pronunciación a la entrada del modelo. |
| Apache Commons Compress 1.27.1 (y sus dependencias de Apache Commons) | Apache-2.0 | Descomprimir los paquetes de voz. |
| Voz `es_ES-davefx-medium` (Piper), incluida | Datos CC0 | Voz por defecto. Datos: https://github.com/OHF-Voice/voice-datasets |

Voces que el teléfono descarga si el usuario las pide (la app no las redistribuye), convertidas para sherpa-onnx a partir de
`rhasspy/piper-voices`; cada licencia es la que declara su ficha (`MODEL_CARD`):

| Voz | Datos | Licencia declarada |
|---|---|---|
| `es_ES-sharvard-medium` (solo la voz de mujer) | https://datashare.ed.ac.uk/handle/10283/574 | CC BY 3.0 |
| `es_AR-daniela-high` | https://www.openslr.org/61/ | CC BY-SA 4.0 · afinada de «lessac», cuya licencia no se verificó (incluida por decisión del titular, 2026-11-30) |

## Localidades para la ubicación (P55-E)

`scripts/fetch-places.sh` descarga una copia fija y sin modificar de GeoNames `cities5000` (todas las localidades de más
de 5000 habitantes), publicada en este repositorio (`datos-geonames-2026-12-01`), con su huella SHA-256, y la convierte a un listado compacto dentro del APK: nombre, país, coordenadas y población.

| Datos | Licencia | Origen |
|---|---|---|
| GeoNames `cities5000` | CC BY 4.0 (atribución: «Datos de GeoNames, geonames.org, CC BY 4.0») | https://download.geonames.org/export/dump/cities5000.zip |

## Modelos de dictado opcionales (P48, no se distribuyen)

El teléfono los descarga solo si el usuario los pide, desde la publicación `asr-models` de sherpa-onnx, y comprueba tamaño y
SHA-256 (`src/data/dictation.ts`):

| Modelo | Licencia |
|---|---|
| NVIDIA Canary 180M flash (`nvidia/canary-180m-flash`), int8 | CC-BY-4.0 |
| NVIDIA Parakeet TDT 0.6B v3 (`nvidia/parakeet-tdt-0.6b-v3`), int8 | CC-BY-4.0 |
| Moonshine base español (Useful Sensors / Moonshine AI), cuantizado | Moonshine AI Community License: uso gratuito, también comercial, por debajo de 1 millón de dólares de ingresos anuales; no es una licencia OSI. Incluido por decisión del titular (2026-11-30) |

## Modelos de lenguaje (no se distribuyen)

La app no incluye ni redistribuye modelos. Desde «Modelos», el teléfono puede descargarlos de Hugging Face, de los
repositorios listados en `src/data/downloads.ts`, cada uno con su licencia.

Las intenciones que no existen en Home Assistant (`Pyro…`) son propias de PyroHorns.


## Logos de los modelos (P91)

Los logos de `assets/brand/models/` (Liquid AI, Qwen, NVIDIA, Microsoft y OpenBMB) son los avatares públicos de cada organización en
Hugging Face y son **marcas de sus dueños**. PyroHorns solo los usa para indicar de quién es cada modelo; no implica relación ni
respaldo. Decisión del titular del proyecto (2026-12-04). Los modelos sin logo llevan la inicial de la marca en su color.

## Ideas del día (P91)

La pantalla inicial del chat lee el RSS público de Xataka (`www.xataka.com/feedburner.xml`) una vez al día o al
tocar «Actualizar ideas». Solo se descargan titulares y enlaces (los titulares son de Xataka/Webedia; se muestran con su enlace); no se envía nada del usuario.

## Descargar videos (P118)

| Componente | Licencia | Uso |
|---|---|---|
| yt-dlp 2026.12.12 (`yt-dlp/yt-dlp`), binario oficial `yt-dlp_linux_aarch64` | Unlicense (dominio público); el binario empaqueta Python y bibliotecas con sus licencias (lista en su publicación) | Lo descarga el teléfono al Linux de la app la primera vez que se baja un video, verificado por SHA-256 fijado (S12-C). No se distribuye con la app |
| webtorrent-cli 6.0.1 (`webtorrent/webtorrent-cli`) y webtorrent 3.x | MIT | «Ver mientras baja» (experimental): se instala con npm en el Linux de la app la primera vez que se usa, versión fija; no se distribuye con la app |
| ffmpeg de Debian (`apt`) | LGPL-2.1+/GPL-2.0+ | Unir video y audio y sacar el MP3. Lo instala apt en el Linux de la app; no se distribuye con la app |

## VPN (P94)

| Componente | Licencia | Uso |
|---|---|---|
| WireGuard para Android, biblioteca `com.wireguard.android:tunnel` 1.0.20260102 (`WireGuard/wireguard-android`) | Apache-2.0 | Túnel WireGuard de la VPN propia (Ajustes → VPN) |
| `wireguard-go` (incluido en la biblioteca anterior, código nativo precompilado) | MIT | Motor del túnel. Para F-Droid habrá que compilarlo desde el código (P86) |

## Generar imágenes (P85)

| Componente | Licencia | Uso |
|---|---|---|
| stable-diffusion.cpp `2759cb05` (`leejet/stable-diffusion.cpp`), en `modules/pyrohorns-llama/cpp/stable-diffusion.cpp` | MIT | Motor de imágenes (biblioteca `libpyrohorns_sd.so`). Se quitaron los vocabularios que no usan los modelos de la familia SD 1.5 como DreamShaper (`scripts/vendor-sd.sh`) |
| ggml `5db9ef67` (`leejet/ggml`, submódulo de stable-diffusion.cpp) | MIT | Cálculo de la red, oculto dentro de `libpyrohorns_sd.so` |
| oniguruma, utf8proc, miniz, nlohmann/json, stb, cpp-httplib (`thirdparty/` de stable-diffusion.cpp) | BSD-2-Clause, MIT, MIT, MIT, dominio público/MIT, MIT | Dependencias de stable-diffusion.cpp |
| DreamShaper 8 LCM en GGUF (`stduhpf/dreamshaper-8LCM-im-GGUF-sdcpp`, IQ4_NL), descargado por el usuario desde la app | CreativeML OpenRAIL-M | Modelo de imágenes (6 pasos). No se distribuye con la app; su licencia prohíbe ciertos usos (contenido ilegal, dañino o que suplante a personas) |
| Realistic Vision 6.0 B1 (de SG161222), GGUF Q4_0 de `second-state/Realistic_Vision_V6.0_B1-GGUF`, descargado por el usuario | CreativeML OpenRAIL-M (la del autor; el repositorio GGUF declara otra) | Imágenes fotorrealistas. No se distribuye con la app |
| AAM AnyLoRA AnimeMix LCM (`Lykon/AAM_AnyLora_AnimeMix-LCM`), descargado por el usuario | CreativeML OpenRAIL-M | Imágenes de anime. No se distribuye con la app |
| SDXS-512 (de `IDKiro/sdxs-512-dreamshaper`), GGUF de `concedo/sdxs-512-tinySDdistilled-GGUF`, descargado por el usuario | OpenRAIL++ | Imágenes en un paso. No se distribuye con la app |
| PdfBox-Android 2.0.27.0 (`TomRoush/PdfBox-Android`), en el APK | Apache-2.0 | Leer el texto de los PDF |
| Tesseract4Android 4.9.0 (`adaptech-cz/Tesseract4Android`, desde JitPack), en el APK; incluye Tesseract (Apache-2.0) y Leptonica (BSD-2-Clause) | Apache-2.0 | Reconocer el texto de los PDF escaneados |
| Idioma español de Tesseract, versión ligera (`tesseract-ocr/tessdata_fast`, commit fijado), descargado por el usuario | Apache-2.0 | Datos del reconocimiento de texto. No se distribuye con la app |
| expo-document-picker, expo-image-picker y react-native-webview 14.0.1, en el APK | MIT | Elegir archivos (con Google Drive), fotos y la vista previa del Taller |
| Granite Embedding 278M multilingual (IBM), GGUF de `lmstudio-community`, descargado por el usuario | Apache-2.0 | Búsqueda por significado en los documentos. No se distribuye con la app |
| proot 5.1.107.104 (paquete de Termux, `termux/proot`), en el APK como programa aparte | GPL-2.0 | Ejecutar Linux sin ser root. Código: https://github.com/termux/proot; detalle en `modules/pyrohorns-llama/proot/README.md` |
| libtalloc 2.5.0 y libandroid-shmem 0.7 (paquetes de Termux), en el APK | LGPL-3.0 y BSD-3-Clause | Librerías de proot |
| terminal-view y terminal-emulator de Termux v0.118.3, en el APK | Apache-2.0 | La pantalla de la terminal |
| Alpine Linux 3.25.0 (minirootfs), descargado por el usuario | Varias licencias libres | El sistema Linux. No se distribuye con la app |
| Debian 13 slim (`debuerreotype/docker-debian-artifacts`), descargados por el usuario | Varias licencias libres | Sistemas Linux opcionales. No se distribuyen con la app |
| Node.js 24.24.0 (`nodejs.org/dist`), descargado al preparar Debian | MIT (e incluye componentes con sus licencias) | Entorno de JavaScript dentro del Linux de la app. No se distribuye con la app |
| TAESD, Tiny AutoEncoder for Stable Diffusion (`madebyollin/taesd`, de Ollin Boer Bohan), descargado por el usuario | MIT | Decodificador rápido para DreamShaper LCM. No se distribuye con la app |
| Lecciones en español de `microsoft/generative-ai-for-beginners` y `microsoft/AI-For-Beginners` (commits fijados), descargadas por el usuario | MIT | Material de estudio. No se distribuye con la app |
| `jwasham/coding-interview-university`, traducción al español (commit fijado), de John Washam y colaboradores, descargada por el usuario | CC-BY-SA-4.0 | Material de estudio. No se distribuye con la app |
| `florinpop17/app-ideas` (commit fijado), descargado por el usuario | MIT | Ideas de proyectos. No se distribuye con la app |

## Survival Manual
Texto (sin imágenes) de la wiki de https://github.com/ligi/SurvivalManual (commit d20b022), GPL-3.0, basado en el manual FM 21-76 del Ejército de EE. UU. (dominio público). En `src/data/manual.json`.
La traducción al español (`docs/manual-es/`, reunida en `src/data/manual-es.json`) es obra derivada y se distribuye con la misma licencia, GPL-3.0.

## Tally (idea de la sección Finanzas)
Inspirada en https://github.com/IamAndelib/Tally-android (MIT). Hecha de nuevo en `src/lib/finanzas.ts` y `src/app/finanzas.tsx`; no se copió código.

## Catálogo de habilidades
`src/data/skill-catalog.ts` solo guarda direcciones; los archivos se descargan al pedirlos desde: obra/superpowers (MIT), mattpocock/skills (MIT), nextlevelbuilder/ui-ux-pro-max-skill (MIT), anthropics/skills (Apache-2.0, solo las carpetas con esa licencia), coreyhaines31/marketingskills (MIT), wshobson/agents (MIT).

## Paquete de escritorio
Electron (MIT) y el motor llama.cpp b13132 (MIT, binarios oficiales de https://github.com/ggml-org/llama.cpp con huella fijada).

## Cuadernos (ideas de proyectos abiertos)
La sección Cuadernos toma ideas de funciones de https://github.com/MODSetter/SurfSense (Apache-2.0), https://github.com/lfnovo/open-notebook (MIT),
https://github.com/better-vault/better-vault (MIT) y https://github.com/theaiautomators/insights-lm-public (MIT), y de Google NotebookLM (cerrado: solo ideas).
Todo está hecho de nuevo en TypeScript (`src/lib/cuaderno.ts`, `src/components/cuaderno/`); no se copió código.

## Transmitir (ideas de proyectos abiertos)
Transmitir toma ideas de funciones de https://github.com/playbridgeapp/playbridge (MPL-2.0) y https://github.com/nova-video-player/aos-AVP (Apache-2.0).
Usa protocolos estándar (DLNA/UPnP y Cast) con código propio en `PyroHornsCast.kt` y TypeScript; no se copió código.

## aria2 (herramienta instalada por el usuario en el Linux de la app)
GPL-2.0-or-later. No se empaqueta en el APK: «Torrents» la instala con `apt` dentro del Debian de la app y la ejecuta como programa aparte.

## Open Keep (HotshotJacko1/Open-Keep) — solo ideas
AGPL-3.0. No se copió código ni recursos: las notas «tipo Keep» de PyroHorns (tarjetas de color, fijar, etiquetas, listas con casillas, archivo, papelera, orden propio) se escribieron desde cero a partir de su lista pública de funciones.

## Herramientas externas de «Fotos pro» (se descargan al usarlas; no se empaquetan en el APK)

Decisión expresa del titular (2026-12-21): integradas sin comprobar la licencia visible. Versiones fijadas en `src/lib/fotos-pro.ts` y `kubuntu/fotos-pro.sh`.

| Proyecto | Licencia declarada | Uso |
|---|---|---|
| IOPaint (`Sanster/IOPaint` 1.6.0, archivado) | Apache-2.0 | «Todo en uno»: editor con LaMa. |
| WatermarkRemover-AI (`D-Ogi`, commit `127108a`) | MIT | «Quitar marcas»: Florence-2 + LaMa. |
| Image Extender (`boona13`, commit `4a8d674`) | MIT | «Cambiar orientación»: Gemini vía OpenRouter (las fotos salen del equipo, con llave del usuario). |
| Real-ESRGAN (`xinntao`, pesos `RealESRGAN_x4plus.pth` v0.1.0, SHA-256 `4fa0d389…`, con GPU; sin ella, `realesr-general-x4v3.pth` v0.2.5.0, SHA-256 `8dc7edb9…`) | BSD-3-Clause | «Ampliar» y «Más nitidez» en Fotos pro, cargado con Spandrel 0.4.2 (MIT). |
| SCUNet (`cszn`, pesos `scunet_color_real_psnr.pth` de KAIR v1.0, SHA-256 `fa78899b…`) | Apache-2.0 (SCUNet) / MIT (KAIR) | «Mejorar fotos»: quitar ruido, cargado con Spandrel. |
| GFPGAN (`TencentARC`, pesos `GFPGANv1.4.pth` v1.3.0, SHA-256 `e2cd4703…`) | Apache-2.0 con componentes de terceros (LICENSE del repo; GitHub lo marca NOASSERTION) | «Mejorar fotos»: restaurar caras. **Integrado por decisión del titular (2026-12-22)**; no se usa CodeFormer (licencia no comercial). |
| facexlib 0.3.0 (`xinntao`) | MIT | Detecta y alinea caras; descarga solo sus pesos de detección desde sus releases de GitHub la primera vez (sin huella fijada). |
| DeepSeek Harness 0.3.0-rc.4 (`deepseek-ai/deepseek-harness`, paquete npm `@deepseek-ai/dsh`, integridad fijada) | MIT | Agente del Taller; se instala con npm en el Debian de la app. Con su ruta oficial envía a DeepSeek datos de uso que su documentación describe. |
| llama.cpp b13604 (`ggml-org`, `llama-b13604-bin-ubuntu-arm64.tar.gz`, SHA-256 `caa9179d…`) | MIT | «Servidores de modelos»: `llama-server` en 127.0.0.1. |
| Ollama v0.40.25 (`ollama-linux-arm64.tar.zst`, SHA-256 `cdc2e8b7…`) | MIT | «Servidores de modelos»: opcional, instalación de ≈ 1,8 GB. |
| Syncthing 2.2.0 | MPL-2.0 | Se descarga al instalar el lote Completo (con su huella). |
| copyparty 1.20.29 | MIT | Se descarga con pipx al instalar el lote Completo. |
| geo-sleuth (`Oldcircle/geo-sleuth`, commit `4f62919e0df45241148ccdd681bf51521a644534`) | MIT | Habilidad de agente; se clona al instalar el lote Intermedio o bajo demanda desde «Ubicar foto → Deducir ubicación con IA» (P070). Corre en Debian como proceso aparte, invocado por OpenCode o Claude Code; no se copia código suyo al APK. |
| uv (`astral-sh/uv` 0.14.0, binarios `uv-aarch64-unknown-linux-gnu.tar.gz` y `uv-x86_64-unknown-linux-gnu.tar.gz` con SHA-256 fijado) | MIT / Apache-2.0 | Gestor de paquetes Python que usa `uv run` de geo-sleuth; se descarga a `~/.local/bin` en Debian solo si falta y tras comprobar su huella. |
| gallery-dl 1.32.22 (`mikf`) | GPL-2.0 | Programa externo: se instala con pipx (lote Intermedio) y se ejecuta aparte para «Descargar imágenes → Sitios de galerías»; no se copia ni se enlaza en la app. |
| GHunt 2.3.4 (`mxrch`) | AGPL-3.0 | Programa externo: se descarga con pipx al instalar el lote Completo; no se copia ni se enlaza en la app. Para revisar tu propia cuenta. |
| Frigate 0.18.x (imagen `ghcr.io/blakeblackshear/frigate`) | MIT | Solo PC: se prepara un `compose.yml`; la imagen la baja Podman/Docker al encenderlo. |

Descartados por licencia (2026-12-22): koboldcpp (AGPL-3.0) y llamafile (licencia sin declarar en GitHub).

## OverTheWire — Bandit (servicio externo; no se copia ni se empaqueta nada)
Bandit es un juego de la comunidad OverTheWire (https://overthewire.org/wargames/bandit/), gratis y sostenido con donaciones. Sus reglas (https://overthewire.org/rules/) reservan todos los derechos
sobre sus textos, niveles y archivos y piden no publicar credenciales, así que PyroHorns **no incluye nada suyo**: ni textos de niveles, ni pistas, ni soluciones, ni claves. La app solo abre su sitio en un
visor (como las webs de «Aprender informática»), deja escrito en la terminal del usuario el comando `ssh` hacia su servidor y guarda en el teléfono lo que el propio usuario anota (progreso, claves que
va encontrando, notas). Se menciona a la comunidad y se enlaza su sitio, como piden. Revisado el 2026-12-27.

## OpenStreetMap — mapas de las tarjetas (servicio externo; no se empaqueta nada)
Cuando una respuesta trae una tarjeta con «coordenadas», la app pide al momento 4 teselas del servidor público de OpenStreetMap
(`tile.openstreetmap.org`) para dibujar el lugar. Los datos son © colaboradores de OpenStreetMap, con licencia ODbL, y las teselas
CC BY-SA 2.0; el mapa muestra «© OpenStreetMap» como pide su política de uso (https://operations.osmfoundation.org/policies/tiles/).
Solo se piden las teselas de las tarjetas que se ven (sin descargas masivas ni copias guardadas por la app). Revisado el 2026-12-30.

## Awesome OSINT Arsenal — lista de herramientas (datos MIT; se descargan, no se empaquetan)
«Arsenal OSINT» (Explorar → Seguridad y Ciberseguridad) usa el archivo `tools.json` de https://github.com/rawfilejson/awesome-osint-arsenal
(licencia MIT, © sus autores). No va dentro del APK: se descarga la primera vez desde el commit `2c6475a` con su huella SHA-256 fijada
(`8ef97220…afc98a`) y, si el usuario toca «Actualizar lista», desde la última versión del repositorio (solo se usa si tiene la forma
esperada). Las herramientas de la lista son de terceros, cada una con su licencia; la app no instala ninguna por su cuenta: «A la terminal»
deja escrito su comando y el usuario decide si lo ejecuta. Revisado el 2026-12-31.

## Escritorio con Tauri: PDF y OCR (P087, fase 2b; revisado el 2027-01-01)
El paquete de escritorio en Tauri (`desktop-tauri/`) usa, con estas licencias verificadas:
- **pdfium** (dibujar páginas de PDF), en las compilaciones de https://github.com/bblanchon/pdfium-binaries (MIT; pdfium es BSD-3-Clause
  / Apache-2.0, © The PDFium Authors). Se baja en el CI, versión `chromium/8244`, con su huella SHA-256 fijada, y va junto al motor.
- **pdfium-render** (MIT o Apache-2.0) y **lopdf** (MIT), crates de Rust para dibujar y leer PDF. **zip**, **sha2**, **sha1**, **md-5**,
  **reqwest**, **serde**, **aes-gcm**, **keyring**, **tauri** y sus plugins: MIT o Apache-2.0.
- **sherpa-onnx v1.13.8** (Apache-2.0, `k2-fsa/sherpa-onnx`): en el escritorio se empaquetan, sin cambios, `sherpa-onnx-offline-tts` y `sherpa-onnx-offline`
  con sus bibliotecas (ONNX Runtime, MIT), bajados en el CI de la publicación oficial con su huella SHA-256 fijada. Leen las mismas voces y modelos de dictado que el teléfono.
- **rodio** (MIT o Apache-2.0, reproducir sonido), **tar** y **bzip2** (MIT o Apache-2.0, descomprimir los paquetes `.tar.bz2`): crates de Rust del escritorio.
- **portable-pty 0.9** (MIT, © Wez Furlong; licencia verificada en crates.io y en `wezterm/wezterm`): terminales reales (PTY) del escritorio (P108).
- **Claude Code 2.1.358** (licencia de Anthropic, no libre) y **Codex 0.175.0** (Apache-2.0, `openai/codex`) en el escritorio (P108): no se empaquetan ni van al repositorio; la app los baja en el equipo del usuario, Claude Code del paquete oficial de npm por plataforma y Codex de la publicación de GitHub, con su huella fijada (`src/data/agentes-pc.ts`).
- **Tesseract** (Apache-2.0): no se empaqueta; el escritorio usa el que tenga instalado el sistema (`tesseract-ocr` en Linux, UB Mannheim
  en Windows). Los datos del idioma son los mismos `tessdata_fast` (Apache-2.0) que ya usa la app del teléfono.

## anatomy — figuras isométricas interactivas (habilidad de Claude Code; MIT; revisado el 2027-01-01)
`docs/figuras/materia/` se genera con la habilidad «anatomy» (https://github.com/wheresryan22/anatomy, licencia MIT, © 2026 Ryan). Las
páginas `materia-de-estudio*.html` llevan dentro, tal cual, el código de su `kit/iso-kit.mjs` y su hoja de estilos (MIT), y no piden nada a
internet. En la app se instala con «Habilidades → Animación, 3D y diagramas» (commit fijado en `src/data/skill-catalog.ts`).

## Videos didácticos: programas que instala el Debian de la app (P096; revisado el 2027-01-01)
Para grabar un video (lecciones, repasos, presentaciones de Cuadernos), la app instala en su Debian, desde los repositorios oficiales y solo cuando
hace falta, **ffmpeg** (LGPL/GPL según la compilación de Debian), **Chromium** (BSD-3-Clause y otras licencias de sus componentes) y la fuente
**Noto Color Emoji** (SIL Open Font License 1.1). No se empaquetan con PyroHorns ni se redistribuyen desde este repositorio.
