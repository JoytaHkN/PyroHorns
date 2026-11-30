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
| Fuentes Outfit y JetBrains Mono (@expo-google-fonts) | SIL Open Font License 1.1 |

## Herramientas de desarrollo (no van dentro de la app)

TypeScript (Apache-2.0), esbuild (MIT), Babel (MIT).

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
| sherpa-onnx v1.13.8 (`k2-fsa/sherpa-onnx`): biblioteca precompilada `libsherpa-onnx-jni.so` y `Tts.kt` sin cambios | Apache-2.0 | Lectura en voz alta. Código de esa versión: https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8 |
| ONNX Runtime (enlazado dentro de la biblioteca) | MIT | Ejecución de los modelos de voz. |
| eSpeak NG (`csukuangfj/espeak-ng`, commit `ed530aa`, enlazado dentro de la biblioteca, y `espeak-ng-data`) | GPL-3.0-or-later | Pronunciación. Código: https://github.com/csukuangfj/espeak-ng/tree/ed530aa113046142eb5115cf2fc9157854d0ffe1 |
| piper-phonemize (`csukuangfj/piper-phonemize`, enlazado dentro de la biblioteca) | GPL-3.0 (según GitHub) | Convierte la pronunciación a la entrada del modelo. |
| Apache Commons Compress 1.27.1 (y sus dependencias de Apache Commons) | Apache-2.0 | Descomprimir los paquetes de voz. |
| Voz `es_ES-davefx-medium` (Piper), incluida | Datos CC0 | Voz por defecto. Datos: https://github.com/OHF-Voice/voice-datasets |

Voces que el teléfono descarga si el usuario las pide (la app no las redistribuye), convertidas para sherpa-onnx a partir de
`rhasspy/piper-voices`; cada licencia es la que declara su ficha (`MODEL_CARD`):

| Voz | Datos | Licencia declarada |
|---|---|---|
| `es_ES-sharvard-medium` | https://datashare.ed.ac.uk/handle/10283/574 | CC BY 3.0 |
| `es_MX-ald-medium` | https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset | Unlicense |
| `es_ES-carlfm-x_low` | https://github.com/carlfm01/my-speech-datasets | Dominio público |
| `es_AR-daniela-high` | https://www.openslr.org/61/ | CC BY-SA 4.0 · afinada de «lessac», cuya licencia no se verificó |
| `es_ES-mls_10246-low` | http://www.openslr.org/94/ | CC BY 4.0 · afinada de «ryan», cuya licencia no se verificó |
| `es_MX-claude-high` | https://huggingface.co/spaces/HirCoir/Piper-TTS-Spanish | Apache-2.0 declarada; origen de los datos sin verificar |

Las tres últimas se incluyen por decisión del titular (2026-11-30).

## Modelos de lenguaje (no se distribuyen)

La app no incluye ni redistribuye modelos. Desde «Modelos», el teléfono puede descargarlos de Hugging Face, de los
repositorios listados en `src/data/downloads.ts`, cada uno con su licencia.

Las intenciones que no existen en Home Assistant (`Pyro…`) son propias de PyroHorns.

