# PLAN — PyroHorns

> **Versión 2.6** · 2026-11-26 (añade P31: evaluación del plan, hitos y acta de cierre de F1.5)
> Estado: F1 implementada (commit `c8234c0`). Decisiones D1–D9 y S1–S19 cerradas (las dos dudas de seguridad también). **F1 y F1.1 cerradas**: primer APK compilado por GitHub Actions y **probado por el usuario en el móvil: todo OK** (2026-11-23). Versión de prueba firmada `v0.1.0-alpha.1` publicada. **F1.5 cerrada** (acta del 2026-11-26, §5); hito en curso: v0.2. Siguen pendientes las propuestas de diseño (sección 7).
> Proyecto: `/sdcard/IA/Proyectos/APK IA/`. El código está en `PyroHorns/` (repo git). Este plan vive en el repo (`PyroHorns/PLAN.md`), con una copia idéntica en la carpeta del proyecto.

## 1. Decisiones tomadas

| # | Decisión (2026-11-23) |
|---|---|
| D1 | Nuevo reparto de modelos: LFM3 principal, Qwen3-1.7B para código, CyberSecQwen solo en los modos Cyber, Phi-3.5 opcional. Los niveles Fire Lite/Pro/Max se sustituyen por "el modo elige el modelo" + interruptor **Profundo** |
| D2 | Código propio escrito desde cero. Referencias principales: **and-code** y **LMPlayground** (ambos MIT). Nombre de la app: **PyroHorns** |
| D3 | Distribución: **GitHub Releases + F-Droid** |
| D4 | PWA: **visor online** |
| D5 | Compilación y publicación: **GitHub Actions** |
| D6 | Licencia: **GPL-3.0** |
| D7 | GitHub: usuario **JoytaHkN**, repo **PyroHorns** → identificador de app `io.github.joytahkn.pyrohorns` |
| D8 | Todo el desarrollo vive en el proyecto **APK IA** |
| D9 | Los permisos que declara el APK se mantienen todos, aunque algunos aún no se usen |

## 2. Contexto rector

| Aspecto | Decisión |
|---|---|
| Stack | React Native (Expo SDK 58, expo-router, TypeScript estricto) + heroui-native 1.1 + Uniwind/Tailwind v4 |
| Plataformas | Android arm64-v8a (principal) · PWA visor online |
| Identidad | PyroHorns · `io.github.joytahkn.pyrohorns` (en minúsculas: GitHub no distingue mayúsculas en los usuarios y es la convención de Android) · enlaces `pyrohorns://` |
| Repositorio | `https://github.com/JoytaHkN/PyroHorns` · PWA en `https://joytahkn.github.io/PyroHorns/` |
| Licencia | GPL-3.0 (SPDX `GPL-3.0-only`) |
| Diseño | Paleta Plasma, iconos de trazo redondeado, mascota Ibex (cuernos que terminan en chispa), temas oscuro y claro |
| Dispositivo de referencia | Tu móvil: 12 GB de RAM (≈ 4 GB libres con and-code abierto), 8 núcleos, arm64 |

### Entorno de trabajo (D8)
- **Código y git:** `APK IA/PyroHorns`. Git está configurado para `/sdcard` (`core.createObject = rename` y excepción de propietario), y una prueba de commits salió limpia.
- **Dependencias:** `node_modules` no puede vivir en `/sdcard`, porque ese almacenamiento no admite enlaces simbólicos. Por eso `/workspace/pyrohorns-build` se usa solo como caché: es una copia sincronizada desde APK IA para instalar dependencias, comprobar tipos y pasar pruebas. Nunca se edita ahí y se puede borrar.
- **APK:** se compila en GitHub Actions.
- **Modelos GGUF y mockup:** en la raíz de `APK IA`, fuera del repo.

### Cómo se usan las referencias (D2, D6)

| Repo | Licencia | Qué se toma |
|---|---|---|
| and-code | MIT | Runtime proot con su cargador y empaquetado de binarios (`useLegacyPackaging = true`, targetSdk 35); paquetes de Termux fijados por huella (`termux_assets.lock.json`); lanzamiento de CLIs (OpenCode, Claude Code, Codex, Antigravity); modos de permiso por sesión; skills `SKILL.md`; navegación (agentes, proyectos, recientes) |
| LMPlayground | MIT | Binding JNI de llama.cpp, descarga y generación en segundo plano, caché KV y sampler |
| termux-app | GPL-3 / Apache-2.0 | Terminal (`terminal-emulator`, `terminal-view`) y, con D6, partes de la app (sesiones, teclas extra), conservando su aviso de copyright |
| proot-distro | GPL-3 | Referencia para instalar y lanzar distros (Debian, Ubuntu, Alpine) |
| Agora | GPL-3 | Solo ideas de producto (ramas, compactado de contexto). No se copia código, assets ni servidores |

El código copiado de terceros conserva su aviso en `THIRD_PARTY_NOTICES.md`. El código de F1 ya está escrito desde cero (no copia nada de Agora): se conserva y solo se renombra.

## 3. Modelos (D1)

| Modelo | Rol | Modos | Contexto por defecto | RAM aprox. |
|---|---|---|---|---|
| LFM3-1.7B | **Principal** | General, Planificación, Investigación, Diversión, Automatización · títulos y resúmenes | 8K | 1,5 GB |
| Qwen3-1.7B | Código | Programación, Construcción, Depuración | 8K | 2,5 GB |
| CyberSecQwen-4B | Especialista | Red Cyber, Blue Cyber | 4K | 3,3 GB |
| Phi-3.5-mini | Opcional (no incluido por defecto) | Solo por elección manual | 4K, caché KV en q8_0 | ≈ 3,4 GB |

Reglas:
- **Profundo** (interruptor en el composer): activa el razonamiento (LFM3 y Qwen3) y amplía el contexto si cabe. La elección manual de modelo queda en "Avanzado".
- El modelo se elige al empezar la conversación según el modo; no se cambia de modelo en cada mensaje. Solo hay un modelo cargado a la vez.
- Memoria: un modelo se carga si `pesos + contexto × KB por token + 0,4 GB ≤ 80 % de la RAM libre`. KB por token: LFM3 12 · Qwen3-1.7B 112 · CyberSecQwen 144 · Phi-3.5 384. Si no cabe, se reduce el contexto; si aun así no cabe, se ofrece LFM3.
- Parámetros de generación por defecto: los del propio GGUF (`general.sampling.*`), ajustables por modo.
- El razonamiento se muestra plegado y no se reenvía en el historial.
- Al llegar al 80 % del contexto, LFM3 resume la conversación (compactado).
- CyberSecQwen trata las instrucciones de sistema como mensajes del usuario y no admite herramientas. Se probará la plantilla oficial de Qwen3-4B-Instruct-2507; si no funciona, irá sin herramientas. Solo declara inglés, así que hay que probar su calidad en español.
- F4 añadirá dos modelos: uno de embeddings multilingüe (RAG) y uno de visión pequeño.

## 4. Seguridad — definida contigo (2026-11-23)

Solo se aplican estas medidas. Ninguna otra.

| # | Decisión | Qué implica | Fase |
|---|---|---|---|
| S1 | **B** · Aceptar ediciones por defecto | El agente edita y ejecuta en su carpeta de trabajo sin preguntar. En cada conversación se puede elegir entre los 4 modos de and-code: Solo plan, Preguntar cada vez, Aceptar ediciones y Acceso total | F3 |
| S2 | **B** | Al crear cada automatización eliges qué herramientas puede usar | F6 |
| S3 | **A y B seleccionables** | En Ajustes, el acceso a archivos del agente puede ser "Todo el almacenamiento" (al elegirlo se pide el permiso de acceso a todos los archivos) o "Carpeta de trabajo + carpetas añadidas". **Por defecto B**, que no pide permisos (confirmado) | F2 / F5 |
| S4 | **A** | El contenido externo se trata como cualquier otro texto | — |
| S5 | **B** | Claves de API en el almacén seguro de Android (expo-secure-store) | F6 |
| S6 | **C** | PWA: casilla "recordar en este navegador" | F6 |
| S7 | **B** | Conversaciones en una base de datos cifrada (SQLCipher), con la clave en el almacén seguro | F1.1 |
| S8 | **B** (2026-12-11, antes A) + contraseña de copia | Las copias de Android dejan fuera Linux (sesiones de Claude, Codex y GitHub, y proyectos del Taller), material descargado, OCR, copias de la base y avisos del banco pendientes; además de modelos, voz en la nube e imágenes. Para que se puedan restaurar, la clave de la base de datos viaja protegida con tu contraseña de copia (ver abajo) | F1.1 |
| S9 | **B** | Registros técnicos sin conversaciones ni claves; sin telemetría. Excepción elegida el 2026-11-29 (versiones de prueba): interruptor «Incluir textos» en Diagnóstico, apagado por defecto; guarda lo dictado, los mensajes y las respuestas fuera de las copias de seguridad y los borra al apagarlo. Sin lista de contactos ni resultados de acciones | F1.1 / P36 |
| S10 | **B** | Imágenes remotas solo al tocarlas; enlaces directos; el HTML se muestra como texto. Los enlaces `javascript:` y `data:` también se muestran como texto (confirmado el 2026-11-23) | F1.1 |
| S11 | **B** | Lo que llega desde otras apps o por enlaces `pyrohorns://` aparece en el cuadro de texto y tú pulsas enviar | F3 |
| S12 | **B** modelos · **C** Linux y CLIs | Modelos: se comprueba su huella y, si no coincide, se cargan con la etiqueta "no verificado". Linux, Termux y CLIs: huellas fijadas en un archivo de bloqueo; lo que no coincida no se instala | F2 / F5 |
| S13 | **B** | Aceptación de uso responsable la primera vez que se abre un modo Red Cyber | F3 |
| S14 | **Termux integrado** | Termux forma parte del código de PyroHorns: no hace falta la app Termux ni permisos extra (detalle en F5) | F5 |
| S15 | **B** | Los botones de aprobación ignoran los toques cuando otra app los tapa | F3 |
| S16 | **A → B** | Clave de firma en los secretos de GitHub; compilación reproducible antes de entrar en F-Droid. Las versiones de prueba se firman con una clave de prelanzamiento generada en el móvil (`APK IA/firma-prelanzamiento/`, fuera del repo). Desde el 2026-11-26 (P31-M8-b) los APK de `android.yml` llevan esa misma firma. La **v1** usará una clave nueva creada en el PC: habrá que desinstalar la versión de prueba antes de instalarla | F1.1 / antes de F-Droid |
| S17 | **B** | Dependabot propone actualizaciones (npm, Gradle, Actions) y se revisan | F1.1 |
| S18 | **B** | Búsqueda en internet: se pide al modelo que trate los resultados como información y no siga instrucciones que vengan en ellos (elegido por el usuario el 2026-11-25; reduce el riesgo, no lo elimina) | F1.5 |
| S19 | **Elegible** | Acciones del asistente: automáticas (por defecto, elegido por el usuario el 2026-11-25) con «Deshacer», confirmadas con un toque, o apagadas. Voz: cuando haya reconocimiento (F4). Solo se ejecutan si el propio mensaje del usuario las pide | F1.5 |

**Dudas resueltas (2026-11-23)**
1. **Copias frente a cifrado → opción b.** Las claves del almacén seguro no salen del móvil, así que en la copia viaja la clave de la base de datos protegida con una **contraseña de copia** que tú defines en Ajustes. Solo se pide al restaurar (en otro móvil o tras reinstalar). Detalle técnico:
   - La base principal (SQLCipher) usa una clave aleatoria de 256 bits guardada en el almacén seguro.
   - Esa misma clave se guarda también en un pequeño "sobre" (otra base SQLCipher) cifrado con tu contraseña de copia. El sobre sí entra en la copia.
   - Al restaurar, si falta la clave en el almacén seguro, la app pide la contraseña, abre el sobre y vuelve a guardar la clave en el almacén seguro del móvil nuevo.
   - Sin contraseña de copia no hay sobre: al restaurar no se podrán leer las conversaciones y la app ofrecerá empezar de cero.
   - Las entradas del almacén seguro se excluyen de la copia porque no sirven fuera del móvil (es el comportamiento estándar de expo-secure-store). Las claves de API (F6) usarán el mismo sobre.
2. **S3 → por defecto B**, con A disponible en Ajustes.

## 5. Fases

### F1 — Fundaciones: diseño y chat simulado ✅
Implementada (commit `c8234c0`): Expo SDK 58 + heroui-native, tokens Plasma, componentes (orbe, burbujas, composer, menú lateral, iconos, mascota), pantallas (hero, chat, proyectos, modelos, ajustes, terminal y Termux de muestra), Zustand + AsyncStorage, proveedor simulado con streaming y cancelación, 13 pruebas de lógica, bundles web y Android sin errores.
✅ Revisión visual (CA2, CA5, CA6) hecha por el usuario con el primer APK (2026-11-23): todo OK.

### F1.1 — Cierre de F1
- Renombrar a PyroHorns: nombre visible, `slug` y `scheme` `pyrohorns`, identificador `io.github.joytahkn.pyrohorns`, README (unas 15 menciones en 10 archivos).
- Licencia: `LICENSE` (GPL-3.0) y `THIRD_PARTY_NOTICES.md`.
- Sustituir Fire Lite/Pro/Max por "modo → modelo" + interruptor Profundo; datos de modelos según la sección 3.
- Base de datos SQLite cifrada (S7) en lugar de AsyncStorage: expo-sqlite con SQLCipher y la clave en expo-secure-store. Una fila por mensaje, búsqueda de conversaciones y escritura agrupada durante el streaming (no en cada token). No hay datos que migrar: la app todavía no se ha instalado en el móvil.
- Copias de seguridad según S8: contraseña de copia en Ajustes (crear y cambiar), sobre con la clave y pantalla de restauración. Registros según S9; Markdown según S10.
- Ampliar el contrato con el motor: eventos de razonamiento, herramientas, uso (tiempo hasta el primer token, tok/s) y error; adjuntos; modelo usado en cada mensaje; política de contexto.
- GitHub Actions: `ci.yml` (tipos y pruebas en cada push), `android.yml` (APK arm64-v8a con prebuild + Gradle, descargable como artefacto), `release.yml` (al crear un tag `v*`: APK firmado con la clave guardada en los secretos de GitHub, S16-A), `pages.yml` (PWA en GitHub Pages) y `dependabot.yml` (S17).
- Repo `JoytaHkN/PyroHorns`: lo creas en GitHub (o lo creo yo con `gh` si me das acceso). Subo el código cuando me lo pidas.
- Script de sincronización entre `APK IA/PyroHorns` y la caché `/workspace/pyrohorns-build`.
- Metadatos para F-Droid (`fastlane/metadata/android/es-ES`).
- **CA:** CI en verde · el APK se instala y abre en tu móvil · revisión visual de F1 hecha.

**Estado F1.1 (2026-11-23): implementada y con commit.**
- Hecho: renombrado a PyroHorns, `LICENSE` (GPL-3.0) y `THIRD_PARTY_NOTICES.md`, "modo → modelo" + Profundo, SQLite cifrado con búsqueda FTS5 y escritura agrupada, contraseña de copia y pantalla de restauración, registros S9, Markdown S10, contrato ampliado, 4 workflows + Dependabot, metadatos de F-Droid, `scripts/sync-build.sh`.
- Verificado en el móvil: 0 errores de tipos · 83 pruebas (las consultas SQL se ejecutan de verdad con `node:sqlite`) · bundle web (5,9 MB) y bundle Android (3,8 MB): Android lleva el almacenamiento cifrado y la web el del navegador.
- S10: los enlaces `javascript:` y `data:` se muestran como texto, no como enlaces (confirmado por el usuario el 2026-11-23).
- APK compilado por GitHub Actions (`APK IA/apk/PyroHorns-0.1.0-F1.1-prueba.apk`). Comprobado por dentro: arm64-v8a y SQLCipher con FTS5. **Probado por el usuario en el móvil: todo OK.**

### F1.5 — Prueba de inferencia en el móvil
Objetivo: comprobar lo más arriesgado antes de construir F2.
- Módulo nativo propio (Expo Modules + JNI) basado en LMPlayground, con llama.cpp fijado en una versión que soporte las arquitecturas `lfm3` y `qwen3`. **Comprobado (2026-11-23):** el commit que fija LMPlayground (`dc33e61`, 2026-10-13) ya incluye `LLM_ARCH_LFM3`. **Implementado (2026-11-23):** `modules/pyrohorns-llama` con llama.cpp vendimizado por `scripts/vendor-llama.sh`; pendiente de compilar en CI y probar en el móvil.
- Cargar LFM3 y mostrar sus tokens en el chat real.
- Comparar abrir el GGUF desde `/sdcard` con copiarlo al almacenamiento de la app.
- Medir en tu móvil el tiempo hasta el primer token, los tok/s y el pico de RAM, con 1K y 8K de contexto.
- Plan B si el módulo propio se atasca: llama.rn (MIT).
- **Pasos 3 y 4 medidos (2026-11-24):** paso 3 (mmap frente a sin mmap) y paso 4 (1K y 7,6K) con la compilación base, en teléfono y tablet; ver `docs/mediciones.md`. Quedan por medir: compilación con dotprod y medición con batería.
- **Primeros resultados (2026-11-24, teléfono HUAWEI LMR-LX9, LFM3, compilación base armv8-a):** prefill 17–21 tok/s (TTFT 48–59 s con un prompt de 1K: no cumple),
  generación 13,3 tok/s con mmap y 11,2 sin mmap a 1K (cumple) y 8,8/8,4 a 7,6K (no cumple), RAM pico ≈ 1,6 GB (sin cierres). La CPU soporta dotprod/fp16/i8mm; se
  prueba `armv8.2-a+dotprod+fp16` (decisión f-B). Detalle y tabla en `docs/mediciones.md`.
- **Con dotprod (2026-11-24, teléfono y tablet):** prefill ≈ 2,5× (56 tok/s en el teléfono, 43 en la tablet), generación LFM3 16–19 tok/s a 1K y 9–13 a 7,6K; TTFT con 1K 15–32 s (objetivo no alcanzable con esta CPU); RAM pico +1 GB (LFM3 2,6 GB, Qwen3 3,4 GB, 4B 5,0 GB); Qwen3 4–5 tok/s a 7,6K y el 4B 5 tok/s. Propuesta pendiente: reformular el objetivo de TTFT (< 2 s con ≈ 100 tokens). Detalle en `docs/mediciones.md`.
- **Modelo en prueba (2026-11-24):** `NVIDIA-Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf` (6,18 GB, arquitectura gemma4), opcional y solo para medir; no cambia el reparto de modelos (D1). Preajuste «Resumen» de P13 (20 ejecuciones). Objetivo de TTFT sin cambios por ahora.
- **Objetivos iniciales** (se ajustan tras medir): primer token en < 1,5 s con un prompt de 1K · ≥ 10 tok/s · sin cierres por memoria a 8K.
- **Salida:** decidir entre módulo propio y llama.rn.

#### Acta de cierre de F1.5 (2026-11-26, P31-M1)
- **Salida:** módulo propio. llama.rn queda descartado.
- **Probado en el móvil:** carga y chat con LFM3, Qwen3 y Nemotron; memoria de conversación; internet.
- **Medidas:** `docs/mediciones.md`. Generación ≥ 10 tok/s solo con LFM3 (y Qwen3 a 1K).
- **TTFT < 1,5 s con 1K:** sigue como meta (decisión del 24-11), pero no condiciona el cierre de fases.
- **Pasa a v0.2 / F2:** medir con las variantes de CPU; comparar `/sdcard` con copia; control de memoria en el chat.

### Hitos (P31-M1)
El trabajo se planifica por hitos; las fases F2–F6 quedan como mapa de alcance. Una idea nueva va a la
«lista de pendientes» y no entra en el hito en curso salvo decisión del usuario.

**v0.2 «Asistente local fiable».** M4, M5, M7, M3 (autoprueba), M6 y M2. Criterios **aprobados el 2026-12-01**:
1. Las casillas de `docs/pruebas-movil.md` pasan en el móvil.
2. Actualizar la app conserva las conversaciones (probado desde cada versión del esquema).
3. Ningún cierre por memoria al cargar un modelo desde el chat: si no cabe, avisa.
4. Un juego de 10–20 pruebas en español por modo con resultados anotados.

**v0.2 CERRADA el 2026-12-02 por decisión del usuario** («estamos atrapados verificando»). Estado de los criterios: 2 ✓ (casilla 62),
3 ✓ (regla de memoria, casillas 88 y 96), 1 y 4 **pasan a deuda**: 64 casillas a mano ✓ y 8 ✗ (65 cierres «señal 9»; 68 y 85
lentitud con el teléfono sin memoria; 1 dictado con pausa; 2 música; 3/23/44/77 nombre de contacto de 6 palabras) y M2 (pruebas por
modo) sin hacer. Esa deuda va a «Lista de pendientes» y se retoma cuando estorbe, no antes de Antigravity.

**Orden decidido por el usuario el 2026-12-02: «Antigravity para el final, sigue con lo siguiente del plan».** **v0.3 «Notas y archivos»
cerrada en código** (P73 + P74). Lo siguiente según el plan: lista de pendientes (F28-2 agenda propia, F28-3 enlaces, F29-2 nubes,
P44 visión, resto de M6, M2) y, **al final, Antigravity** (AG-0…, con lo de abajo ya verificado).

**P59 Antigravity, AG-0 (prueba de viabilidad en el móvil; ahora al final).** Verificado el 2026-12-02:
- **Licencias:** `agy` **sin licencia** (no se empaqueta: se descarga en el teléfono, de la versión publicada, con su SHA-256);
  `proot` **GPL-2.0** (programa aparte, se ejecuta; hay que ofrecer su código y avisarlo en `THIRD_PARTY_NOTICES.md`);
  `libtalloc` LGPL-3.0; Debian bookworm-slim (varias licencias libres). Compatible con GPL-3.0-only al ser programas separados.
- **Piezas y tamaños:** `agy` 1.5.21 (arm64, ≈ 90 MB descarga, ≈ 225 MB en disco); Debian slim (≈ 30 MB descarga, ≈ 80 MB) + `bsdutils`
  para el `script` del terminal; `proot` 5.1.107.97 + `libtalloc` + `libandroid-shmem` de Termux fijados por huella (como and-code).
  Total ≈ 450 MB en disco: pedir ≥ 800 MB libres al instalar.
- **Pasos (cada uno se comprueba en el móvil):** 0 script de la CI que baja y fija `proot` en `jniLibs` · 1 descargar y extraer Debian ·
  2 descargar `agy` y comprobar la huella · 3 `agy --version` dentro de `proot` · 4 inicio de sesión (terminal con PTY, dirección de Google
  en el navegador, código pegado) · 5 `agy -p --output-format stream-json` con una pregunta · 6 medir disco, RAM y tiempo.
- **Hecho cuando:** `agy models` lista modelos y una pregunta vuelve con texto en el móvil, con las medidas anotadas.
- **Riesgo principal:** la RAM. El teléfono ya anda con 4 GB de swap; `agy` compite con el modelo local. Al usarlo se descarga el modelo
  local y se mide el pico. Si no cabe, AG se queda como opción para cuando haya memoria (decisión del usuario, no mía).
- **Elegido:** solo conversar y planificar (2c) · en todas las versiones (3a).

**Menos pruebas a mano (propuesta, sin decidir):** cada función nueva llega con su comprobación automática y como mucho una casilla
manual; pasar a la Autoprueba **rápida** por defecto (hecho en P72); convertir en automáticas las casillas de pantalla (11, 29, 32, 45,
46) con el control por accesibilidad, que ya recorre y fotografía pantallas.

**Plan de acción revisado (2026-12-01, propuesta; el orden de v0.2 y de Antigravity ya estaba decidido).**
Lo que lo cambia, con datos del día:
- **La memoria manda.** El teléfono tiene 11,6 GB pero con and-code y sus agentes abiertos quedan 2,2–4,6 GB libres; Nemotron Bolt (5,1–6,2 GB) llegó a 6,1 GB de proceso y Android cerró la app tres veces (a ≈ 5,7 GB). Los modelos de siempre (Nano 4B, Dory) llegan a ≈ 5 GB y no cambiaron con P60. → regla de memoria (P66) y **LFM3 por defecto**; Bolt y Qwen3-VL solo a mano.
- **Las marcas a mano son el cuello de botella del cierre:** cada Autoprueba deja ≈ 60 casillas «sin probar» (causa hallada el 2026-12-02: la Autoprueba **borraba las marcas en cada compilación nueva**; corregido en P68). Propuesta: **casillas esenciales** (≈ 15: 54, 12, 9, 4, 10, 22, 60, 89, 90, 91, 94, 95, 36, 65, 88) para cerrar v0.2; el resto pasa a regresión.
- **La voz ya se puede probar con la voz del usuario** (`APK IA/pruebas/audio`, 20 frases × silencio/ruido): ampliar la Autoprueba a las frases 06–19 y medir el fin de habla.
- **Los modelos locales fallan en tareas largas** (script 2/10, plan 4/10; `docs/evaluaciones.md`): M2 debe medirlo por modo y revisar D1 con datos.

Orden propuesto:
1. **Probar** P61–P66 en el móvil y marcar las esenciales *(usuario)*. Hecho cuando: Autoprueba con las esenciales en ✓ y sin cierres por memoria con LFM3.
2. **Cerrar v0.2:** criterio 3 (regla de memoria, hecha, falta probarla) · criterio 4 (M2: 10–20 preguntas por modo con la rúbrica) · **fin de habla con ruido fuerte** (necesita una grabación con el motor y el aire encendidos, o el auto en marcha: las actuales tienen ruido de 0,004, como el silencio).
3. **P59-AG-0 Antigravity** (después de cerrar v0.2): primero medir qué cuesta un Debian + `agy` en este teléfono (≈ 0,8 GB libres en disco y RAM que compite con el modelo local).
4. **v0.3 Notas y archivos** (P28-F1 + P30-1, P29-F1, P28-F5). El usuario ya pidió al chat un plan «como Notion y AppFlowy»: confirma la prioridad.
5. Después: resto de M6 (formato forzado, plantillas, tokenizador, compactado), P44 (visión) y F-Droid (la biblioteca de voz y `agy` no son libres).

Propuestas de mejora del propio plan (sin aprobar): (a) **aprobada el 2026-12-02:** M3-c pasa a «**1 semana** sin probar» (ya no 3 bloques), porque el límite se rebasó por falta de marcas, no por prisa; (b) partir §7 (≈ 670 líneas de propuestas) en `docs/propuestas.md` y dejar aquí solo decisiones y orden; (c) una casilla por cada decisión de seguridad (S1–S19) verificable en la Autoprueba.

**Antes de la v1:** dejar genérico el Diagnóstico (P36).

**v0.3 «Notas y archivos».** P28-F1 + P30-1, P29-F1 y P28-F5.

**Lista de pendientes (sin hito):** P17, P21 (accesos y «Hey JJ»), P22, P27-F2, P29-F2 y MEGA, P1–P12, y el resto de F2–F6.

**Idea guardada (2026-12-14): NVIDIA/skills (sin hito, sin aprobar).** Catálogo de ≈ 537 habilidades en formato abierto agentskills.io
(`SKILL.md`); licencia Apache-2.0 (código) y CC-BY-4.0 (docs), compatibles con GPL-3.0; la web `build.nvidia.com/agentic-tools/skills` es el
mismo catálogo con filtros. Casi todo exige GPU NVIDIA/CUDA/Docker: **no se integra**. Se retoma solo: (1) comparar el formato de
`src/data/skill-catalog.ts` con `SKILL.md`; (2) mirar *Skill Card Generator* y *SkillEvaluator* como ideas para validar habilidades propias;
(3) `nemotron-speech`/`nemotron-voice-agent` solo si se usa la nube de NVIDIA. Antes de copiar una habilidad, revisar su licencia.


### F2 — Runtime local y modelos
- Módulo completo: cargar, liberar, generar con eventos, parar, tokenizar; preparado para embeddings (F4).
- Gestor GGUF: importar según S3 (selector de archivos o acceso total), descargar de Hugging Face con reanudación (WorkManager + servicio en primer plano), verificar según S12-B y leer metadatos (arquitectura, contexto, plantilla, parámetros).
- Plantillas de chat: las del propio GGUF vía llama.cpp; plantilla sustituta para CyberSecQwen.
- Capacidad del dispositivo y regla de memoria de la sección 3.
- Servicio en primer plano para generaciones largas; ajuste de hilos; tok/s visible.
- `LlamaProvider` implementa el contrato ampliado en F1.1.
- **CA:** los tres modelos por defecto conversan en tu móvil · cambiar de modelo tarda < 10 s (objetivo) · ningún cierre por memoria con los contextos por defecto.

### F3 — Agente con modos
- 10 modos, cada uno con su modelo (sección 3), e interruptor Profundo.
- Bucle de herramientas con llamadas JSON (plantillas nativas de LFM3 y Qwen3; formato por prompt para CyberSecQwen).
- Modos de permiso por conversación, como en and-code; por defecto Aceptar ediciones (S1).
- Botones de aprobación protegidos frente a superposiciones (S15).
- Texto compartido y enlaces `pyrohorns://` al cuadro de texto (S11).
- Aceptación única de uso responsable en Red Cyber (S13).
- Skills por modo en formato `SKILL.md` (compatible con and-code).
- Ramas de mensajes (editar y reenviar, regenerar), compactado con LFM3 y registro del modelo de cada mensaje.
- **CA:** set de 10–20 pruebas en español por modo con resultados aceptables · herramientas funcionando con LFM3 y Qwen3.

### F4 — RAG, voz y multimodal
- RAG local: extracción (PDF, DOCX, EPUB, HTML, TXT, MD), troceado, **modelo de embeddings multilingüe** (nuevo), SQLite + sqlite-vec y respuestas con citas.
- Voz sin conexión: whisper.cpp (dictado) y TTS del sistema o Piper (voces en español).
- Multimodal: **modelo de visión pequeño con mmproj** (nuevo). OCR con Tesseract, no con ML Kit (es propietario y F-Droid no lo acepta).

### F5 — Linux, Termux integrado y ventana flotante
**Termux integrado (S14):**
- **Terminal:** `terminal-emulator` y `terminal-view` (Apache-2.0) y, gracias a D6, partes de termux-app (sesiones, teclas extra) con su aviso de copyright.
- **Paquetes:** el bootstrap y los paquetes oficiales de Termux, fijados por huella SHA-256 en un archivo de bloqueo (como `termux_assets.lock.json` de and-code) y verificados (S12-C).
- **Ejecución:** dentro del proot de PyroHorns. El proot hace falta de todos modos: con targetSdk 35, Android no deja ejecutar binarios desde la carpeta de datos de la app. proot redirige la ruta `/data/data/com.termux/files` a la carpeta de PyroHorns, así que `pkg install` funciona con los repositorios oficiales sin recompilar nada.
- **Sin permisos extra:** ni app Termux, ni `RUN_COMMAND`, ni `allow-external-apps`.
- **Pantalla "Termux" del mockup:** se mantiene, con sus pestañas de distros dentro de la app.
- **No incluido:** Termux:API, que necesita su propia app. Si hace falta alguna de sus funciones, se implementa de forma nativa.

**Resto de F5:**
- Distros (Debian, Ubuntu, Alpine) lanzadas directamente con el mismo proot, sin anidar, con proot-distro como referencia.
- Alpine como entorno del agente y de los CLIs, como en and-code.
- Archivos visibles para el agente según S3.
- Ventana flotante (servicio con overlay); el permiso se pide la primera vez que la usas.
- "Enviar a la terminal" desde los bloques de código del chat.
- Antes de empezar: revisar la política de F-Droid sobre descargar binarios en tiempo de ejecución.

### F6 — Online, automatización, GitHub y PWA visor
- Proveedores online con tus propias claves (S5): compatibles con OpenAI, Anthropic, Gemini, OpenRouter y servidores propios.
- Agentes CLI (OpenCode, Claude Code, Codex, Antigravity) dentro del Linux de F5, como en and-code.
- Automatizaciones programadas (WorkManager); al crear cada una eliges sus herramientas (S2).
- Clonar repositorios de GitHub en el espacio de trabajo.
- **PWA visor online** (GitHub Pages): chat con proveedores online, con la casilla "recordar en este navegador" para las claves (S6), y lectura de conversaciones exportadas desde el móvil (JSON). Sin modelos locales ni terminal.
- F-Droid: declarar la antifunción "NonFreeNet" (usa servicios de red no libres).

## 6. Distribución y CI
- **GitHub Releases:** APK arm64-v8a firmado con la clave guardada en los secretos de GitHub (S16-A).
- **F-Droid:** compila la app desde el código fuente. Requisitos: sin Google Play Services, Firebase, ML Kit ni actualizaciones automáticas fuera de F-Droid (no se usa `expo-updates`). Antes de enviarla: compilación reproducible para que F-Droid publique con tu firma (S16-B). En las dependencias de F1 no se detectó ninguna propietaria (las fuentes de `@expo-google-fonts` tienen licencia OFL).
- **GitHub Actions:** ver F1.1. No se puede compilar en el móvil: hermesc y el Android SDK solo existen para x86-64.

## 7. Propuestas pendientes de tu visto bueno

Diseño:
- P1. Degradado solo en el orbe, las respuestas de la IA y el botón enviar (el mockup lo usa en 21 iconos).
- P2. Variante del degradado para el tema claro: `#E0004D → #C25E00 → #A36F00` (el actual apenas se ve sobre blanco).
- P3. Texto secundario más legible: `#ABA7A2` (oscuro) y `#5E5A55` (claro).
- P4. Temas alternativos: que solo cambien el color de acento, o quitarlos.
- P5. Borde degradado y brillo solo en el último mensaje (rendimiento).
- P6. Assets en SVG/PNG (ahora son JPG), icono adaptativo y monocromo.
- P7. Ampliar los iconos a unos 40 (micrófono, parar, copiar, adjuntar, escudo, llave…).

Interacción:
- P8. Estados del orbe: inactivo, cargando, pensando, generando, error.
- P9. Primer uso sin modelos, permisos pedidos poco a poco y errores claros (memoria, archivo dañado, poco espacio).
- P10. Botón enviar de 48 dp y descripciones para el lector de pantalla.
- P11. Indicador "Local / Nube" en cada conversación (F6).

Rendimiento (F1.5, pasos 3 y 4):
- P13. **Pantalla de prueba de rendimiento** (Ajustes → Diagnóstico). Estado: **decisiones tomadas el 2026-11-24; implementada; medida en teléfono y tablet con la compilación base (2026-11-24); pendiente de medir con dotprod y con batería, y de decidir el control térmico**..
  - **Nativo (JNI):** `bench(handle, nPrompt, nGen)` estilo llama-bench: procesa `nPrompt` tokens sintéticos por lotes y genera `nGen`; devuelve por separado prompt tok/s (pp), generación tok/s (tg) y TTFT. Hoy `usage.tokPerSec` divide entre el tiempo total e incluye el prefill, así que subestima la generación. `memoryInfo()` lee `VmRSS`/`VmHWM` de `/proc/self/status` y `MemAvailable` de `/proc/meminfo` (sin permisos). `loadModel` ganaría el parámetro `useMmap` y usaría `threads`, que hoy ignora.
  - **Paso 3 (ruta del GGUF):** A) `/sdcard` con mmap · B) `/sdcard` sin mmap (una lectura secuencial) · C) copia en el almacenamiento de la app con mmap. Se mide tiempo de copia (una vez), de carga y tok/s. La caché de archivos de Android falsea las cargas repetidas: la primera es la fría y se anota el orden.
  - **Paso 4 (medidas):** LFM3 con contexto 8K; prompts de 1K y de ~7,5K tokens; 128 tokens generados; 3 repeticiones (mediana); pico de RAM por prueba. Hilos: 4 por defecto, con barrido opcional 4/6/8. Se contrastan los objetivos de §5 (TTFT < 1,5 s con 1K, ≥ 10 tok/s, sin cierres a 8K).
  - **Robustez:** se guarda una marca «prueba en curso» antes de cada ejecución; si Android cierra la app por memoria, al reabrir la pantalla indica qué prueba la mató. Pausa entre pruebas por temperatura.
  - **Resultados:** tabla en pantalla y botón «Copiar resultados» (JSON/Markdown). Requiere decidir cómo: `expo-clipboard` (dependencia nueva) o escribir un archivo en el almacenamiento de la app. Sin conversaciones ni claves (S9).
  - **Pruebas:** la lógica pura (matriz de pruebas, medianas, formato, lectura de `/proc`) con pruebas de Node; el JNI se valida por compilación en CI y la medición, en el móvil.
  - **Decisiones del usuario (2026-11-24):** (a) **B**: con y sin mmap (parámetro `useMmap` en `loadModel`; se observó 3,0 → 12,6 tok/s entre el primer y el segundo mensaje con LFM3); (b) **B**: barrido de 4, 6 y 8 hilos; (c) **C**: los cuatro modelos (Cyber y Phi con su contexto por defecto de 4K, LFM3 y Qwen3 con 8K; la pantalla debe permitir elegir un subconjunto porque la matriz completa es larga); (d) **B**: botón «Copiar» con `expo-clipboard` (dependencia nueva) y texto seleccionable como respaldo; (e) resuelta en P15 (tok/s del chat cuenta solo la generación); (f) **A ahora** (compilación base armv8-a) y **B después de medir** (probar `armv8.2-a+dotprod`).
  - **Resultados (2026-11-24):** Rápida con LFM3 en teléfono y tablet (compilación base): prefill 17–21 tok/s, TTFT 48–59 s con 1K, generación 11–13 tok/s a 1K y 8 tok/s a 7,6K, RAM pico ≈ 1,6 GB. Teléfono y tablet dan lo mismo. Compilación con dotprod: CI en verde (`6f481b0`), **pendiente de medir**. Informe con temperatura, batería, estado térmico y ahorro de energía: CI en verde (`38367c6`), **pendiente de medir con batería**. **Pendiente de decisión:** esperar a que el equipo baje de un umbral antes de cada prueba, y/o descartar o separar las pruebas en caliente.

Arquitectura:
- P12. Sustituir la "variante Compose completa" por piezas nativas solo donde React Native no llega (ventana flotante, terminal).

- **P16. Chat como LM Playground** — **aprobada por el usuario el 2026-11-24** e implementada (pendiente de móvil): instrucción de sistema breve, tope de 2048 tokens, carga del modelo al abrir el chat, compartir/copiar/👍/👎/⋮ y memoria de la conversación con reutilización de la caché KV. ssd-llm (streaming de capas desde SSD) descartado tras leer su código.

- **P17. Método Brasa: velocidad sin depender solo de la RAM** — propuesta del agente (2026-11-25), **pendiente de decisión**.
  - **Medido en el teléfono (LMR-LX9, 12 GB de RAM):** el almacenamiento lee a 1,1–1,4 GB/s en bloques grandes, pero solo a 0,19–0,24 GB/s por fallos de
    página de mmap, que es como carga hoy llama.cpp (`MADV_WILLNEED` no ayuda: 0,21; `MADV_SEQUENTIAL` sí: 1,37). Coincide con las cargas reales (LFM3 6,8 s y
    Nemotron 38 s ≈ 0,16 GB/s). Al generar, la RAM entrega ≈ 20 GB/s (P13), unas 15 veces más que el almacenamiento.
  - **Conclusión sobre ssd-llm y Colibrì:** traer pesos del almacenamiento no acelera modelos que caben en RAM; solo sirve para MoE que no caben. En un
    OnePlus 13 con 8 GB, Qwen3-30B-A3B cae de 20,2 a 0,18 tok/s; SmallThinker-21B-A3B, diseñado para ello (router antes de la atención), mantiene 15,5.
  - **Piezas:** (1) carga en bloques grandes (Nemotron ≈ 6–8 s, estimado); (2) memoria KV de cada conversación guardada en el almacenamiento (seguridad a
    elegir: A sin cifrar, B cifrada, C no guardar); (3) procesar el mensaje mientras se escribe; (4) decodificación especulativa (n-gramas y modelo borrador;
    `common/speculative.cpp` ya está en el llama.cpp vendimizado) y caché KV en q8_0 para chats largos; (5) MoE: LFM2.5-8B-A1B en RAM y después un MoE
    diseñado para leer del almacenamiento (p. ej. SmallThinker-21B-A3B) con precarga de expertos.
  - **El motor ya tiene:** arquitecturas `lfm2moe`, `smallthinker` y `qwen3moe`; `tensor_buft_overrides`, `use_extra_bufts`, `type_k` y
    `llama_state_seq_save_file`. Q4_K se reempaqueta en ARM, así que los expertos que se lean del almacenamiento deben quedar fuera del reempaquetado.
  - **(0) Tabla de Nemotron bajo demanda** (añadida el 2026-11-25 por otra sesión): `per_layer_token_embd` ocupa 2851 MiB de los 6,16 GB y solo se usan
    ≈ 11 KB por token. llama.cpp `dc33e61` sabe leerla bajo demanda, pero `LLAMA_LAZY_MODE_AUTO` exige más de 4 GiB: basta `modelParams.lazy_mode =
    LLAMA_LAZY_MODE_ON` (requiere mmap). Hipótesis sin medir: hasta ≈ 2,8 GiB menos de RAM y menos carga. Es compatible con la pieza 1 si la lectura en
    bloques grandes salta ese tramo del archivo.
  - **(0) implementada el 2026-11-25** (pedida por el usuario), pendiente de medir en el móvil. Solo Gemma 4 / Nemotron tiene tabla por capas; es una parte
    entrenada del modelo y no se puede añadir ni generar para los otros sin reentrenarlos. `token_embd` de Qwen3 1.7B (≈ 0,18 GB) y Phi-3.5 (≈ 0,06 GB) es solo de
    consulta (tienen `output.weight` aparte), pero habría que parchear llama.cpp y el ahorro es pequeño; en LFM3 y CyberSecQwen se usa entera en cada token.
  - Orden recomendado: 0 + 1 → 2 + 3 → 4 → 5. Las piezas 2 y 3 dependen de que la reutilización de memoria de P16 funcione con LFM3, que es híbrido.

- **P18. Internet para los modelos locales** — idea del usuario (2026-11-25). **Decidido: botón por mensaje y solo DuckDuckGo**; implementado, pendiente de móvil. No hace falta un servidor propio: la app consulta
  y añade el resultado al contexto. Cuándo se busca: (A) lo decide el modelo (necesita el bucle de herramientas de F3), (B) botón por mensaje (recomendada para
  empezar), (C) botón y confirmación del texto que sale del teléfono. Fuente: Wikipedia (sin clave, solo enciclopedia), un buscador con clave propia (S5) o un
  servidor SearXNG. Coste: el texto añadido se procesa antes de responder (≈ 1000 tokens: ≈ 35 s con Nemotron y ≈ 15 s con LFM3).
  - **Repositorios clonados revisados (2026-11-25):** LM Playground (MIT) trae `tools/WebSearchTool.kt` (DuckDuckGo sin clave) y `WebFetchTool.kt`; Agora (GPL-3, solo
    ideas, D2) admite Brave, Kagi, Serper, Tavily, Exa, SearXNG y DuckDuckGo; `public-apis` lista Wikipedia sin clave.
  - **Medido desde el teléfono (3 consultas con curl):** Wikipedia en español 0,6–0,7 s, resultados correctos; Exa sin clave (`mcp.exa.ai`) 0,5–0,75 s, web general;
    DuckDuckGo devolvió HTTP 202 con página antirrobots y ningún resultado.
  - **Implementación:** `src/lib/web-search.ts` (página sin JavaScript de DuckDuckGo, 4 resultados, plazo de 10 s, sin intentar esquivar bloqueos), botón de globo
    en el cuadro de texto que se apaga al enviar, resultados guardados con la pregunta (`web`, esquema v3) y fuentes pulsables bajo la respuesta. Del teléfono sale
    solo el texto del mensaje. **Riesgo:** desde este entorno DuckDuckGo respondió HTTP 202 (antirrobots), también su API de respuestas instantáneas.
  - **Protección frente a instrucciones escondidas en una página:** el usuario eligió **B** (S18).

- **P19. Pedido del 2026-11-25** — implementado (pendiente de móvil): los 12 GGUF nuevos en la app (chat, visión, complementos), enlaces de descarga de los
  `mmproj`, parche de Dory, respuestas que se tocan y **agente en la nube** (adelanta parte de F6: NVIDIA y OpenRouter con la clave del usuario, S5-B).
- **P20. Asistente tipo Jarvis** — **punto 1 aprobado e implementado el 2026-11-25** (pendiente de móvil): notas y tareas (base cifrada), eventos de calendario,
  alarmas y temporizadores; S19. El usuario quiere que tenga «acceso a todo lo posible»: cada acceso nuevo se le presenta y lo decide por separado. Siguientes:
  (2) dictado y voz (F4; el teléfono Huawei puede no tener el reconocimiento de Google); (3) asistente predeterminado de Android; después, según elija: abrir
  apps, contactos, llamadas, SMS, notificaciones, ubicación, cámara, ajustes del teléfono y control de pantalla (servicio de accesibilidad).

- **P21 — decisiones tomadas el 2026-11-25 (tarde):** (1) botón «Nube» junto al globo (opción a); (2) confirmación también por voz: **sí**; (3) control de pantalla con
  dos frases habladas **y huella** (opción ii); (4) orden de trabajo aprobado. **Bloqueo:** la cuenta del usuario en NVIDIA muestra «API Access Unavailable: contact
  support to verify your account» (`build.nvidia.com`); no hay acceso a la API gratuita hasta que NVIDIA verifique la cuenta. Alternativa: OpenRouter (Nemotron 3 Ultra
  gratis, 50 consultas al día sin créditos).
- **P21 (detalle previo).** — accesos del asistente **1–6 aprobados con la opción B** (lo irreversible, con un toque), activados con un
  comando de voz «tipo Alexa»; **7 (control de pantalla) aprobado con la opción B**, eligiendo antes las apps y con «doble seguro verbal» (por concretar). Sin código aún.
  - **Reutilizable de and-code (MIT, `/workspace/and-code`):** `feature/wakeword` (Vosk, sin conexión; su catálogo trae inglés y japonés, falta
    `vosk-model-small-es-0.42`, ≈ 39 MB, Apache-2.0), `VoiceInteractionService` (asistente predeterminado) y TTS.
  - **Pendiente de decidir:** confirmación por voz además del toque; forma del seguro del 7; cómo dejar NVIDIA «predefinido» (sin incluir claves: el repo es público).
- **P22. Conexiones con otros dispositivos** (pedido el 2026-11-25, sin código): SSH (con Linux/Termux de F5 o biblioteca), VPN (`VpnService` + WireGuard), visor VNC,
  KDE Connect (protocolo abierto; empezar apoyándose en su app). Huawei Share / Súper Dispositivo: no encontré SDK público; solo el menú «Compartir» del sistema.
- **Agente de respaldo en and-code:** no hace falta variante: and-code ya conecta proveedores en OpenCode y OpenCode 1.19.6 lista modelos de NVIDIA.

- **P25. Voz sin nube** — aprobada el 2026-11-25: **doble toque** en el chat para hablar (otro doble toque termina), **whisper.cpp** (modelo `base` multilingüe
  cuantizado, 60 MB, descarga única verificada), **voz del sistema** para responder, **sin nube** (el audio no sale del teléfono). Pendiente de medir: velocidad del
  dictado en el Huawei y voz en español. «Hey JJ» y el modo siempre escuchando quedan para después, si se decide.
- **P24. Planilla de intenciones y menú «@»** (pedido el 2026-11-25, tarde): `src/lib/assistant/intents.ts`. Frases de todos los días («llama», «marca», «agenda»,
  «correo de», «pon una alarma», «temporizador», «anota», «tarea») con sinónimos; lo que la app puede hacer se resuelve sin el modelo, lo demás va al modelo.
  Llamar abre el marcador y WhatsApp abre el chat (el usuario pulsa); buscar contactos usa el permiso de contactos. El menú «@» muestra los comandos y
  traduce «@llamar Ana» a «llama a Ana». **Pendiente:** voz «Hey JJ» o doble toque (requiere reconocimiento de voz y modelo Vosk en español) y la
  investigación de cómo lo hacen Alexa, Google y los modelos con herramientas (planilla de intenciones con ranuras; esquemas JSON de herramientas).
- **P23. Catálogo de la nube** (pedido el 2026-11-25): 29 empresas y 191 modelos, generados por `scripts/build-cloud-catalog.py` desde el registro público de OpenCode
  (`models.dev`). **Sin clave verificado en vivo:** solo Pollinations (`text.pollinations.ai/openai/chat/completions`, 1 respuesta cada 45 s por IP). **Con clave:**
  las demás; todas sus rutas de chat existen (401 sin clave). **Modelos verificados en vivo:** NVIDIA y OpenRouter (listas públicas). **OpenCode Zen** solo funciona
  con cuenta de OpenCode (429 sin ella); no se replica. ChatGPT, Claude y Grok: piden clave; no hay acceso gratuito sin ella. El selector agrupa por empresa:
  primero «sin clave», luego «con clave».

Bloqueo de F1.5 (2026-11-23; P14 decidida, P13 sigue pendiente):
- **P14. Cómo lee la app los GGUF** (bloquea P13 y la F1.5). **Decidido por el usuario el 2026-11-23: opción C** (A y B seleccionables, por defecto B); implementado en F1.5, pendiente de probar en el móvil. El APK de prueba falla con «No se encontró LFM3-1.7B-Q4_K_M.gguf en /sdcard ni en el
  almacenamiento de la app». Causa: el APK declara `READ/WRITE_EXTERNAL_STORAGE`, pero con targetSdk 35 no dan acceso a
  `/sdcard/IA/…`, y `MANAGE_EXTERNAL_STORAGE` no está declarado; `Paths.info` devuelve `exists:false`. Opciones (de la
  más libre a la más protegida; encajan con S3):
  - **A. Acceso a todos los archivos:** declarar `MANAGE_EXTERNAL_STORAGE` y un botón en Ajustes que abre la pantalla del
    sistema. El modelo se abre directo desde `/sdcard`, sin duplicarlo.
  - **B. Selector de archivos:** el GGUF se copia al almacenamiento de la app. Sin permisos nuevos; ocupa 1–2,5 GB más por modelo.
  - **C. A y B seleccionables (S3 ya decidido), por defecto B.** El paso 3 de F1.5 (comparar /sdcard con copia) necesita
    las dos. Recomendación del agente: C, y el permiso A solo se pide si eliges «Todo el almacenamiento».

Pulido del chat real (F1.5, 2026-11-24):
- **P15. Lo que muestran las capturas del primer chat real** — **Decidido por el usuario el 2026-11-24: opción 2**; implementada (pendiente de probar en el móvil); la opción 3 (modelo cargado entre mensajes) **hecha el 2026-11-24** (CI en verde `b962fbb`; pendiente de probar el chat en el móvil). (LFM3 y Qwen3 responden en el móvil: ≈ 11,1 y ≈ 10,5 tok/s en conjunto).
  Problemas vistos, todos de la integración TypeScript, no del motor:
  - a) El `<think>…</think>` sale dentro de la burbuja: `LlamaProvider` nunca emite `thinking_delta`, así que el razonamiento no
    se pliega (PLAN §3 dice que va plegado y no se reenvía).
  - b) «Pensó N s» mide hasta el primer token, que incluye **cargar el modelo en cada mensaje** (16 s con LFM3, 43 s con Qwen3
    con su razonamiento largo). No es tiempo de pensar.
  - c) `tok/s` se muestra sin formato (11.126495) y el motor lo calcula incluyendo el prefill.
  - d) La etiqueta «respuestas simuladas hasta F1.5» (`chat.tsx`, `index.tsx`) ya es falsa con el motor real.
  - e) Los dos modelos razonan aunque **Profundo esté apagado** (PLAN §3: Profundo activa el razonamiento).
  Opciones (de la más simple a la más completa):
  - **1. Solo mostrar bien:** separar `<think>` en el razonamiento plegado (analizador en TS con pruebas), formatear tok/s,
    cambiar la etiqueta y que «Pensó» mida solo el razonamiento. El modelo sigue pensando aunque Profundo esté apagado.
  - **2. 1 + respetar Profundo:** con Profundo apagado, pedir al modelo que no razone (Qwen3: `/no_think`; LFM3: según su plantilla;
    hay que probarlo en el móvil).
  - **3. 2 + mantener el modelo cargado entre mensajes:** quita 6–40 s por mensaje. Es trabajo de F2, pero falsea las
    medidas de P13 si no se hace antes.
  - Recomendación del agente: **2 ahora** y **3 antes de medir (P13)**.

- **P26. Voz fiable y acciones comprobadas** — **aprobada el 2026-11-26 con las opciones 1b, 2a, 3b y 4a**; implementada; CI en verde (`9f0844d`) y APK copiado. Pendiente: probarla en el móvil.
  - **Qué se ve en el código:**
    1. El dictado va tal cual de whisper a `send()` (`chat.tsx` → `listen()`): no hay corrección ni vocabulario. Lo que se transcribió como «misiones» llegó así al modelo.
    2. El corte: `listen.ts` termina tras 1,2 s de silencio y el umbral de voz es fijo (`SPEECH_RMS` = 0,02, `PyroHornsLlamaModule.kt`). Una pausa para pensar corta la frase, y el ruido por encima del umbral (música) impide el corte.
    3. «[Música]»: whisper convierte el ruido en una etiqueta; no hay filtro, así que se envía como mensaje tuyo. La respuesta vacía (0–42 tokens sin texto visible) deja la burbuja en blanco: `reply()` (`engine.ts`) no comprueba si el texto queda vacío.
    4. Acciones que se dan por hechas sin estar hechas:
       - **Evento:** `writableCalendar` toma un calendario escribible sin mirar si está oculto; `addEvent` no vuelve a leer el evento; `run.ts` responde «Evento creado» en cualquier caso.
       - **Alarma y temporizador:** `openClock` usa `EXTRA_SKIP_UI = true`, así que el Reloj las pone sin mostrar nada. La app responde «Alarma puesta» al abrir el Reloj, sin poder comprobar que quedó guardada.
       - **Automático:** `proposeActions` (`engine.ts`, línea ~308) ejecuta lo que propone el modelo sin validarlo. Así entraron la nota «Calendario» y el evento de las 00:00 del 17/09/2026 (fecha ya pasada y hora por defecto).
       - **«Abre el calendario en…»** no tiene intención propia: la frase fue al modelo.
  - **Propuesta por bloques:**
    - **A. Dictado.** A1: vocabulario para whisper (`initial_prompt`) con palabras de comandos y hasta 25 nombres de contactos (`contactNames`, nuevo); si whisper devuelve el vocabulario en silencio, se descarta. A2: filtro de no-voz (`[…]`, `(…)`, `*…*`, ♪ y frases típicas de silencio); si no queda texto, no se envía nada y se avisa «No te escuché». A3: corrección con contexto, según la decisión 1: primero determinista (palabras cercanas al vocabulario) y, si se elige, reescritura con el modelo local ya cargado (nunca en la nube; si no está cargado, se omite). Guardas: solo cambia palabras, no añade números ni palabras nuevas, con tope de tokens y de tiempo; si algo falla, usa el original. Si cambia algo, se muestra bajo tu mensaje «Oí: …».
    - **B. Escucha.** Corte tras 2,5 s de silencio (decisión 2); máximo 30 s (límite del búfer nativo); 8 s sin voz antes de cortar; umbral adaptativo (3 veces el ruido medido en los primeros 0,5 s, entre 0,006 y 0,03); normalización del pico a 0,9; el doble toque para terminar se ignora durante 1,5 s tras empezar.
    - **C. Acciones.** C1: `problemOf(action, now)` antes de ejecutar (planilla, modelo y al confirmar). Texto vacío o genérico (calendario, alarma, nota, tarea, evento, recordatorio, reloj, temporizador, agenda, eso, esto, algo, cosa) → pregunta. Evento en una fecha de más de 24 h atrás → pregunta si lo quieres en otro año. Hora 00:00 sin hora dicha → «¿A qué hora?». C2: política de Automático (decisión 3). C3: calendario visible y escribible (preferir el principal y el sincronizado); tras insertar, se relee el evento y se responde «Evento guardado en «<calendario>»»; si está oculto, se avisa. C4: alarma y temporizador según la decisión 4.
    - **D. Intención «abre el calendario».** `PyroOpenCalendar`, colocada antes de `PyroCalendar`: «abre/muéstrame el calendario (del) 17 de septiembre» abre la app Calendario en esa fecha (`ACTION_VIEW`, solo lectura: no crea nada). Fechas: día y mes (año opcional), dd/mm, hoy, mañana, pasado y días de la semana (`dateFromText` en `slots.ts`).
    - **E. Respuesta vacía.** Si el texto queda vacío al terminar: «No obtuve respuesta. Prueba otra vez o dímelo de otra forma.» (no burbuja en blanco).
    - **F. Técnico.** `maxTokens` pasa a `StreamOptions` (hoy fijo en 32 en `llama.ts`) y se añade `completeLocal` en el motor, para A3.
  - **Decisiones (aprobadas: 1b, 2a, 3b, 4a):**
    1. Corrección del dictado: **(a) vocabulario y reglas, sin modelo**; **(b) lo anterior y reescritura con el modelo local** (≈ 2–3 s más por frase con LFM3 y ≈ 4–5 s con Nemotron; estimación con las medidas de P13); (c) ninguna.
    2. Fin de la escucha: **(a) 2,5 s de silencio, o doble toque**; (b) 3,5 s de silencio, o doble toque; (c) solo doble toque, sin corte automático.
    3. Automático con lo que propone el modelo: (a) como ahora, se ejecuta solo; **(b) evento, alarma y temporizador piden un toque; notas, tareas y lo que la planilla resuelve y es válido siguen automáticos**; (c) todo lo que propone el modelo pide un toque.
    4. Alarma y temporizador: **(a) se abre el Reloj con los datos para que confirmes con un toque** («Abrí el Reloj con la alarma de las 07:00. Confirma que quedó guardada»); (b) se ponen en silencio, como ahora, sin poder comprobarlo.
  - **Pruebas.** Automáticas: `cleanTranscript`, guardas de A3 (con un `complete` falso), `problemOf`, `dateFromText`, intención de `PyroOpenCalendar`, flujos del asistente (un evento del modelo queda pendiente), JSON de `addEvent`; `sh scripts/sync-build.sh` y bundle Android. En el móvil: dictar con pausas; música de fondo sin «[Música]»; «abre el calendario del 17 de septiembre»; «agenda … mañana a las 10» y comprobarlo en Calendario; «pon una alarma a las 7»; respuesta vacía.
  - **Límites.** Aquí no se pueden probar el micrófono, el calendario ni el Reloj: eso se comprueba en el móvil.
  - **Implementación (2026-11-26) y elecciones propias:** la planilla entiende la frase → no se llama al modelo para corregirla (más rápido y sin inventar); la corrección del modelo solo si hay un modelo del teléfono ya cargado y no hay respuesta en curso; el dictado con menos de tres palabras no se corrige con el modelo; «Oí: …» se guarda con el mensaje (esquema v5, columna `heard`); los eventos y temporizadores que propone el modelo esperan un toque en Automático, y notas, tareas, listas, llamadas, correos y la planilla válida siguen automáticos; con voz se lee también la pregunta de confirmación pendiente; el calendario se elige visible > principal > sincronizado y, si no hay ninguno visible, se usa uno oculto avisando; el tope de ganancia del dictado es 20×.

- **P27. Datos de intenciones en español (MASSIVE, SNIPS, Mycroft, Leon)** — **aprobada el 2026-11-26 con las opciones recomendadas** (1a, 2a, 3a, 4a, 5a). Verificación completa en `docs/integraciones.md` §2. **F27-1 hecho** (§10): la planilla acierta el 8,7 % de lo que la app hace y solo intercepta el 0,3 % de lo demás. F27-2 (mejorar la planilla) cambia la app: necesita pasar P27-1 a (c).
  - **Qué se comprobó:**
    - MASSIVE 1.0: es-ES con **16.521** frases (train 11.514 · dev 2.033 · test 2.974); **60 intenciones** y 18 dominios. Datos CC BY 4.0 (atribución obligatoria); código Apache-2.0; descarga de **39,5 MB** desde S3. Las 33 intenciones que citaste existen; el ejemplo del texto omite tres campos (`worker_id`, `slot_method`, `judgments`).
    - SNIPS (CC0): las frases son **en inglés**; no hay traducción al español en esa fuente.
    - Mycroft: 11 de los 62 repositorios de habilidades tienen carpetas `es-*` (Apache-2.0), con ficheros `.voc`, `.dialog` y `.rx`, **no `.intent`**. Mycroft AI cerró en 2023 y el repositorio principal está archivado.
    - Leon (MIT): sus habilidades nativas no tienen español (locales en inglés y francés).
    - Dialogflow: la documentación no enumera agentes en español para domótica, alarmas ni navegación. Es un servicio de Google Cloud.
    - Gemini o GPT con las intenciones en el prompt: técnicamente posible, pero envía el texto a la nube (choca con P25).
  - **Propuesta por fases:**
    - F27-1 (sin tocar la app): descargar MASSIVE en `APK IA/datasets/` (fuera del repo), registrar su huella SHA-256 (como S12) y medir la planilla con el test es-ES: cobertura y falsos positivos por intención. Intenciones que la app ya puede hacer: `alarm_set`, `calendar_set`, `lists_createoradd`, `datetime_query` y, en parte, `email_query`. El resto (música, clima, tráfico, domótica, preguntas) va al modelo o a internet, nunca a una acción.
    - F27-2: completar la planilla con lo que muestra MASSIVE (horas dichas en palabras, como «nueve de la mañana»; sinónimos), con pruebas por cada cambio.
    - F27-3: usar MASSIVE como conjunto de regresión de la planilla, fuera del APK. Si algo derivado entra en la app, atribución CC BY 4.0 en `THIRD_PARTY_NOTICES.md`.
    - F27-4 (opcional): modelo local con las 60 intenciones en el prompt, precargado con `warm`. Medir el prefill antes de decidir.
  - **Decisiones** (la recomendada en negrita; qué cambia y cómo afecta cada opción: `docs/integraciones.md` §9):
    1. Uso de MASSIVE: **(a) solo evaluación interna**; (b) plantillas derivadas dentro del APK, con atribución; (c) ambas, por fases.
    2. SNIPS: **(a) no usar** (inglés); (b) solo como referencia.
    3. Mycroft y Leon: **(a) solo como referencia de formatos**; (b) copiar plantillas de las 11 habilidades `es-*` tras revisar cada repositorio; (c) no usar.
    4. NLU en la nube (Dialogflow, Gemini, GPT): **(a) no, por «sin nube» (P25)**; (b) opcional, con consentimiento explícito por uso.
    5. Descarga de 39,5 MB en `APK IA/datasets/`: **(a) sí, con huella registrada**.
  - **Riesgos:** atribución CC BY; las traducciones de MASSIVE no son habla espontánea; el modelo local inventa datos (P15, P17), así que toda acción se confirma (S19).
  - **Pruebas:** script de evaluación reproducible, fuera de la app, con tabla de resultados. Los criterios de aceptación los fija el usuario.
  - **F27-2 (pendiente de pasar P27-1 a (c)): cambios concretos según `docs/integraciones.md` §10.**
    - Horas dichas en palabras en `slots.ts` (`timeOf`): «a las siete», «siete y media», «menos cuarto», «de la mañana, tarde o noche», «p. m.» y «a. m.».
    - Verbos en `rules.ts` y `catalog.ts`. Alarma: «pon», «añade», «crea», «activa» o «enciende» una alarma; «despiértame» sin hora pregunta la hora. Recordatorios: «recuérdame …» o «añade un recordatorio …» (evento o tarea, a decidir). Reuniones: «pon», «crea» o «añade» una reunión o cita.
    - Preguntas: «cuál es la hora (actual)», «cuál es la fecha», «a qué fecha estamos». La hora de otra ciudad va al modelo con un aviso, porque la app solo sabe la hora local.
    - Listas: «qué hay en mi lista (de …)», «léeme mi lista»; borrar o vaciar elementos (acción nueva o completar, a decidir).
    - Contactos: «dame el teléfono de X», «la dirección de correo de X», «busca a X en los contactos» (ficha de contacto, a decidir).
    - **Falsos positivos que corregir en `callRoute`:** «llama a un taxi» o «a un uber» (nombre con artículo indefinido o un servicio) y «marcar … como …» no son llamadas.
    - **Criterio:** volver a medir con `scripts/eval-massive.mjs`, ajustando con la partición `dev` e informando con `test`, sin pasar del 0,3 % de intercepciones.
- **P28. Notas, bloc de notas y agenda: AppFlowy, versión propia y elección desde Ajustes** — **aprobada el 2026-11-26 con las opciones recomendadas** (1b, con AppFlowy externa como complemento; 2a, 3a, 4a, 5a). Verificación en `docs/integraciones.md` §3.
  - **Qué se comprobó:**
    - AppFlowy es **AGPL-3.0** (Dart/Flutter), está en Google Play para Android 10 o superior, y su paquete de editor tiene licencia dual **AGPL-3.0 o MPL-2.0**.
    - PyroHorns es **GPL-3.0-only**. Combinar código AGPL exige decidir la licencia del conjunto. ⚠️ El texto de la sección 13 de la GPLv3 no se pudo leer (gnu.org inaccesible).
    - Android define el rol **NOTES** desde la **API 34 (Android 14)**. El teléfono tiene Android 12: ahí no hay forma oficial de hacer predeterminada una app de notas. El rol, cuando existe, lo concede el usuario en un diálogo; no hay forma documentada de forzarlo.
  - **Opciones de integración:**
    - A. AppFlowy como app externa: el usuario la instala y PyroHorns le envía texto o la abre. No mezcla código, pero no queda dentro de la APK.
    - B. **Versión propia en React Native**: notas en bloques o Markdown sobre SQLCipher (S7), agenda local y exportación a Markdown. Inspirada en AppFlowy, Obsidian y Notion, sin copiar código.
    - C. Incrustar el editor Flutter de AppFlowy (add-to-app): motor Flutter dentro del APK y licencia AGPL o MPL. Complejidad alta.
    - D. Copiar código de AppFlowy o de su editor: solo tras revisión legal.
  - **Ajustes propuestos:** por categoría (agenda, notas, tareas), elegir «Sistema» o «PyroHorns». Al elegir PyroHorns, la app avisa qué se reemplaza y ofrece la pantalla de aplicaciones predeterminadas; en Android 14 o superior pide el rol NOTES.
  - **Decisiones** (qué cambia y cómo afecta cada opción: `docs/integraciones.md` §9):
    1. Camino: **(b) versión propia**; (a) como complemento; (c) y (d) no sin revisión legal.
    2. Almacenamiento: **(a) base cifrada SQLCipher (S7) con exportación Markdown**; (b) carpeta Markdown tipo Obsidian, sin cifrar, vía SAF; (c) ambas: cifrada por defecto y bóveda Markdown opcional.
    3. Alcance «como Obsidian o Notion» (interpretación por confirmar): **(a) enlaces entre notas (retroenlaces), bloques y tablas sencillas**; (b) además, tarjetas de estudio; (c) solo texto por ahora.
    4. Predeterminadas: **(a) ajustes, aviso, pantalla del sistema y rol NOTES en Android 14 o superior**; (b) solo ajustes.
    5. Licencia: **(a) mantener GPL-3.0-only y no mezclar AGPL**; (b) revisar la licencia, decisión del titular y con asesoría.
  - **Fases:** F28-1 notas (texto y bloques básicos) sobre SQLCipher; F28-2 agenda propia con opción de sincronizar con el calendario del sistema; F28-3 enlaces y retroenlaces; F28-4 exportación e importación Markdown; F28-5 selector de apps en Ajustes y avisos.
  - **Diseño para retomar F28-1 + P30-1** (propuesta del agente, sin código; siguiente bloque del orden aprobado):
    - **Datos** (`src/db/schema.ts`, migración v6): `items` gana `title TEXT` y `updated_at INTEGER`; el cuerpo de la nota sigue en `text`, en Markdown. Índice `items_fts` (FTS5 con `content='items'`, sin distinguir tildes, como `messages_fts`) en el bloque FTS aparte, con sus disparadores y un `rebuild` al crearlo para indexar las notas que ya existen.
    - **Tipos y almacén:** `AgendaItem` (`src/types/chat.ts`) con `title?` y `updatedAt?`. En `src/db/sql-repo.ts`: guardar y cargar los campos nuevos, y `searchItems(q)` con FTS y, si falta FTS5, con `LIKE` (como la búsqueda de conversaciones). `src/store/chat.ts` ya tiene `saveItem` y `removeItem`.
    - **Pantallas:** `src/app/agenda.tsx` (hoy, solo una lista de 51 líneas) gana «Nueva nota» y un buscador. Pantalla nueva `src/app/note.tsx`: título, cuerpo en Markdown (texto multilínea), vista previa con `src/components/markdown.tsx` y borrar con confirmación. Las notas que crea el asistente se abren y editan igual.
    - **Planilla e IA (P30-1):** intención `PyroSearchNotes` en `catalog.ts` («busca en mis notas …», «qué apunté sobre …»). Produce la acción `searchNotes` (`actions.ts`: tipo, `describeAction` y `problemOf` si la búsqueda es vaga), y `run.ts` devuelve las coincidencias con título y fragmento. Es de solo lectura, así que se ejecuta sola, como `list`, en `proposeActions` (`engine.ts`).
    - **Pruebas:** migración v6 y búsqueda sin tildes (`tests/db.test.ts`), frases de búsqueda (`tests/catalog.test.ts`) y acción `searchNotes` (`tests/assistant.test.ts`).
    - **Seguridad:** S7 (todo en la base cifrada), S9 (sin textos en los registros) y S19 (buscar no modifica nada). Hace falta un APK nuevo (CI) para probarlo en el móvil.
  - **Seguridad:** S7 (base cifrada), S9 (registros sin contenido), S10 (imágenes y enlaces), S11 (lo que llega de otras apps se revisa antes de guardarse), S19 (acciones confirmables).
- **P29. Explorador de archivos y nubes (AnExplorer, Gestor de archivos +, Drive, Dropbox, OneDrive, MEGA)** — **aprobada el 2026-11-26 con las opciones recomendadas** (1a, 2a, 3a, 4a, 5a). Verificación en `docs/integraciones.md` §4.
  - **Qué se comprobó:**
    - AnExplorer es **Apache-2.0**; su README describe almacenamiento local, SD, USB y FTP, y **no menciona ninguna nube**.
    - Gestor de archivos + es propietario. Sus nubes, según fichas de terceros, son Drive, OneDrive, Dropbox, Box y Yandex (**no Mega**).
    - MEGA SDK es **BSD-2-Clause** (C++, con ejemplo para Android).
    - SAF expone archivos mediante `DocumentsProvider`; que Drive, Dropbox y OneDrive lo hagan está por comprobar en el teléfono.
    - Dropbox recomienda PKCE para apps móviles. OneDrive usa `Files.ReadWrite` con MSAL. Drive tiene alcances restringidos que pueden tardar semanas en revisarse.
  - **Opciones:**
    - A. **SAF primero**: el usuario elige la carpeta o el archivo en el selector del sistema; la app no guarda credenciales (fase 1).
    - B. APIs directas con OAuth (Drive con `drive.file`, Dropbox con PKCE, OneDrive con Graph): fase 2. Tokens en el almacén seguro (S5); registro en Google Cloud (con la huella SHA-1 del firmante), en Dropbox y en Azure.
    - C. WebDAV (Nextcloud y similares): fase 2b, no verificado en esta sesión.
    - D. MEGA con su SDK por JNI: fase 3, la más costosa.
    - E. Código de AnExplorer (Apache-2.0, con su NOTICE) para la navegación local, o reimplementarla usando AnExplorer como referencia.
  - **Decisiones** (qué cambia y cómo afecta cada opción: `docs/integraciones.md` §9):
    1. Fase 1: **(a) SAF**; (b) OAuth directo desde el principio.
    2. Acceso a archivos: **(a) SAF, sin «todo el almacenamiento»**; (b) además, el modo «todo el almacenamiento» que ya existe (S3), solo si se elige en Ajustes.
    3. Código de AnExplorer: **(a) reimplementar, con AnExplorer como referencia**; (b) reutilizar con atribución Apache-2.0.
    4. MEGA: **(a) más adelante (fase 3)**; (b) ahora; (c) no.
    5. Nubes: **(a) lectura por defecto y escritura solo al confirmar**; (b) sincronización automática (más riesgo).
  - **Seguridad:** S3 (modo de acceso), S5 (tokens en el almacén seguro), S10 y S11 (contenido externo), S9 (los registros no incluyen nombres de archivos ni contenido).
  - **Fases:** F29-1 explorador local y SAF (leer, copiar y mover con confirmación); F29-2 Dropbox, OneDrive y Drive por OAuth; F29-3 WebDAV; F29-4 MEGA.
- **P30. Integración con nuestra IA: planilla, notas, agenda y archivos** — **aprobada el 2026-11-26 con las opciones recomendadas** (1a, 2a y 3a, esta con solo las unas 15 intenciones que la app ejecuta). Análisis en `docs/integraciones.md` §5.
  - **Arquitectura propuesta:**
    - La planilla sigue siendo la primera vía: «anota», «agenda», «abre el calendario» o «busca en mis notas» se resuelven sin modelo.
    - Las acciones de notas y agenda escriben en el almacén de P28 o en las apps del sistema, según Ajustes.
    - El modelo local responde o propone, pero no ejecuta: toda acción se confirma o se deshace (S19).
    - Búsqueda: FTS5 sobre las notas (como `messages_fts`), sin modelo; recuperación semántica con embeddings más adelante (F4).
    - Archivos (P29): indexar nombres y metadatos; el texto completo solo de los archivos que el usuario elija, con límite de tamaño. Memoria de referencia: LFM3 ≈ 2,6 GB y Nemotron ≈ 6 GB (P13).
  - **Riesgos y medidas:** el modelo local ha inventado datos (P15, P17). Con 60 intenciones en el prompt el prefill crece (estimación de 1.000 a 1.500 tokens; hay que medirlo). El contenido de notas y archivos se trata como datos, no como instrucciones (S4, S18).
  - **Decisiones** (qué cambia y cómo afecta cada opción: `docs/integraciones.md` §9):
    1. Búsqueda en notas: **(a) FTS5 ahora, sin modelo**; (b) embeddings en F4.
    2. Indexar archivos: **(a) solo nombres y metadatos**; (b) texto completo de los archivos elegidos, con límite; (c) no indexar.
    3. Intenciones fuera de la planilla: **(a) modelo local con la lista de intenciones, cacheada, tras medir**; (b) solo responder, sin acciones; (c) nube con consentimiento por uso.
  - **Evaluación:** MASSIVE (P27-F1) y pruebas propias en el teléfono: cobertura, falsos positivos y latencia.

- **P31. Evaluación del plan (2026-11-26)** — **aprobada («todo lo recomendado»)**, M8-b elegida aparte.
  - **Causas detectadas de corregir sobre la marcha:** F1.5 absorbió P16–P30 sin cerrarse; el móvil era la única prueba de
    integración; parches por modelo en vez de mecanismos generales; la regla de memoria no se aplica en el chat; sin pruebas de
    actualización de datos; documentación desfasada y muy larga.
  - **M1-b** acta de F1.5 e hitos (§5). **M2-b** juego de pruebas por modo antes de revisar D1.
  - **M3-c** lista de comprobación, pantalla «Autoprueba» (cargar y generar 16 tokens, audio de muestra por whisper, voz en
    español, permisos, leer calendario, internet) y máximo 3 bloques sin probar.
  - **M4-b** commit, número de compilación y fecha visibles; `versionCode` = número de commits (en vez del número de ejecución,
    porque cada workflow lleva un contador propio y el código podría retroceder).
  - **M5-b** CI que revisa el contenido del APK, ccache y no recompilar por `scripts/eval-*`. **M5-c** al empezar F2.
  - **M6-b** núcleo del motor **antes de P28** (cambia el orden aprobado): regla de memoria en el chat, GBNF/JSON, plantillas Jinja,
    tokenizador real y compactado.
    - **Excepciones a la regla de memoria (decidido el 2026-11-28, opción a):** si el modelo no cabe, la app avisa y ofrece
      «Cargar de todos modos», **cada vez** (sin recordar la elección ni listas de modelos exentos). Android puede cerrar la app
      al forzarlo.
  - **M7-b** probar la migración desde cada versión con datos y copiar la base antes de migrar. **Hecho el 2026-11-29**
    (`backupBeforeMigrate`; la copia queda en `SQLite/pyrohorns.db.copia-vN`, cifrada). **M3-c, autoprueba: hecha** con P38.
  - **M8-b** (elegida el 2026-11-26): los APK de la CI se firman con la clave de prelanzamiento (S16); exige desinstalar una vez.
  - **M9-b** ESTADO ≤ 120 líneas; historial y medidas aparte. **M10-b** Dependabot al día; sin versiones mayores de TypeScript y Babel.
  - **Excepción a M10:** `gradle/actions` se queda en v5; la v6 usa una caché propietaria bajo los términos de Gradle.

- **P32. Fallos de la primera prueba con la compilación 97 (2026-11-28)** — **aprobada el 2026-11-28 (alcance A; 1a, 2b, 3b) e implementada**; pendiente de probar en el móvil.
  1. **Respuesta copiada del ejemplo** («Primera respuesta / Segunda respuesta», Nemotron 3 Nano 4B). Causa: `system-prompt.ts` pone
     ese ejemplo literal. Opciones: **(a) quitar la instrucción de opciones en los modelos del teléfono** (la detección «pregunta +
     lista» de `options.ts` sigue); (b) redactar el ejemplo de otra forma; (c) descartar un bloque que sea igual al ejemplo.
  2. **Llamadas con nombres cortos o mal oídos** abren el marcador con otro contacto («llama a» + una letra busca por esa inicial).
     Causa: el filtro de contactos de Android busca por comienzo de palabra y se toma el primero con número (`device.ts`).
     Opciones: (a) como ahora; **(b) abrir directo solo si coincide una palabra completa; si no, mostrar los candidatos para tocar; con
     una sola letra, preguntar**; (c) confirmar siempre el contacto.
  3. **Dictado de nombres.** Los 25 nombres de pista se ordenan por `TIMES_CONTACTED`, que desde Android 10 ya no se registra
     ([cambios de privacidad](https://developer.android.com/about/versions/10/privacy/changes)). Opciones: (a) como ahora;
     **(b) primero los favoritos del teléfono**; (c) además, un modelo de whisper mayor (más lento; sin medir).
  4. **Título del evento** con coma final y «de» («Dentista,», «de Antista,», reproducido). Arreglo: limpiar puntuación y «de» inicial.
  5. **Burbuja vacía** cuando no hay texto (`message.tsx`). Arreglo: no dibujarla.
  6. **Búsqueda:** LFM3 pega la lista de resultados. Arreglo: pedir en `web-search.ts` una respuesta con sus palabras (hay que probarlo).
  7. **Diagnóstico:** cualquier sesión sin terminar en reposo se guarda como «cierre del motor». Arreglo: contrastar con el motivo
     de Android y mostrar hora local.
  8. **Texto fijo sobre el acceso de la cuenta** en la pantalla de la nube (`cloud-catalog.ts`, `build-cloud-catalog.py`). Arreglo: quitar la frase.
  9. **Inicio con teclado:** el contenido centrado no se desplaza (`chat.tsx`). Arreglo: hacerlo desplazable.
  - **Alcance:** **(A) los nueve en un bloque, antes de M7** (elegido); (B) solo 1, 2, 4, 5 y 8 ahora; (C) seguir con M7 y dejarlos anotados.
  - **Caso abierto (el usuario: «parecía colgada»).** Con Nemotron 3 Nano 4B, la respuesta a la opción tocada pasó de 128 tokens sin texto
    visible. Causa **sin confirmar** (no se guarda el texto en los registros, S9). Hecho en 5: mientras genera sin texto que mostrar se ve
    «Generando… N palabras». Diferencia comprobada en los metadatos del GGUF: su plantilla cierra el razonamiento con `<think></think>` y
    `llama-jni.cpp` añade `<think>\n\n</think>\n\n` (Profundo apagado). Se resuelve en M6 (plantillas Jinja), no con otro parche.

- **P33. Pedido del 2026-11-28** — implementado, pendiente de probar en el móvil.
  1. **Nube en menús desplegables:** en el selector de agente, «sin clave» y «con clave» plegados y dentro cada empresa; en
     Agente en la nube, cada proveedor plegado.
  2. **«Notas» en el menú lateral**, debajo de Termux (abre Notas y tareas).
  3. **Cortar el dictado:** «el doble toque no funciona; hay que esperar al corte automático». Causa **sin confirmar** (no se puede
     ejecutar la app aquí). La grabación revisa la orden cada 100 ms; lo que sí se ve en el código es que «Escuchando…» seguía en
     pantalla mientras transcribía. Hecho: orden de parar síncrona, «Transcribiendo…» en el acto, el aviso y el botón del micrófono
     también cortan. El botón del micrófono estaba sin conectar («Llega en la fase F4»): ahora empieza y termina el dictado.

- **P34. Modo de voz** (pedido el 2026-11-28, «el mismo método que ChatGPT») — **aprobada el 2026-11-28 («todo recomendado») e implementada**; pendiente de probar en el móvil.
  - **Pedido:** micrófono abajo a la derecha para enviar un mensaje; el botón de enviar con doble función (enviar, o abrir el modo
    asistente); en ese modo, un círculo con movimiento a pantalla completa que escucha; tocarlo lo desactiva; hace todas las funciones.
  - **Fijado por el pedido:** botón de enviar con el cuadro vacío → modo de voz; con texto → enviar. Estilo propio (Plasma).
  - **Decisiones** (recomendada en negrita):
    1. Micrófono: **(a) lo dictado queda en el cuadro para revisarlo y enviarlo**; (b) se envía solo, como ahora.
    2. Conversación: **(a) tras responder en voz alta vuelve a escuchar hasta que cierres**; (b) un turno y se cierra.
    3. Interrumpir mientras habla: (a) no; **(b) tocar fuera del círculo calla y vuelve a escuchar** (el círculo cierra).
    4. En pantalla: (a) solo el círculo y el estado; **(b) además lo que oyó, la respuesta en letra pequeña y los botones de
       confirmar o elegir contacto** (y poder decir el nombre).
    5. Movimiento: (a) según el estado; **(b) además según el volumen de tu voz** (nuevo evento nativo).
    6. Rapidez: (a) leer al terminar la respuesta; **(b) leer frase a frase mientras genera, y cortar la escucha a 1,5 s de silencio
       en este modo** (en el chat siguen los 2,5 s).
    7. Internet: (a) sin internet en este modo; **(b) solo si dices «busca en internet…»**.
    8. Cuándo: **(a) bloque siguiente, tras probar el APK actual y antes de M7**; (b) tras M7; (c) tras M6.
  - **Límites:** todo ocurre en el teléfono, así que habrá pausas (silencio de cierre, transcripción —sin medir— y generación:
    ≈ 16 tok/s con LFM3, ≈ 5 con Nemotron 3 Nano). No oye mientras habla (sin cancelación de eco). Usa la voz del sistema.
    La pantalla se mantiene encendida en este modo.
  - **Elecciones al programarla** (cambiables): el doble toque del chat sigue enviando directo (solo el botón del micrófono deja el
    texto en el cuadro); en el modo voz se lee siempre, aunque «Responder en voz alta» esté apagado; con silencio sigue escuchando
    hasta que cierres; con otra app delante (marcador, Reloj) deja de escuchar y sigue al volver; la corrección del dictado con el
    modelo se mantiene (P26-1b), así que suma unos segundos por frase.

- **P35. Pedido del 2026-11-29 (tras probar la compilación 108)** — implementado, pendiente de probar en el móvil.
  1. **Dictado poco fiel.** Causa reproducida: la corrección por vocabulario (`refine.ts`) cambiaba palabras normales por nombres de
     contactos u órdenes parecidos (por ejemplo, «para»). Ahora solo se corrige una **orden** (y, en llamadas y correos, el nombre);
     una frase libre se respeta, y la reescritura del modelo ya no recibe los contactos.
  2. **Espacio del chat:** copiar junto a tu mensaje, iconos y datos de la respuesta en una fila, menos márgenes (misma letra), sin
     línea de estado cuando no trabaja. Las listas informativas seguidas de una pregunta ya no salen también como botones.
  3. **Voz:** se quita el doble toque. El micrófono dicta al cuadro; el botón de ondas abre el modo de voz, donde el círculo
     termina de escuchar o interrumpe y una **✕ abajo a la derecha** sale.
  - **Pendiente de decisión** (recomendada en negrita):
    1. Reescritura del dictado con el modelo (P26-1b; hoy sumó 2,5–7 s por frase): (a) mantener; **(b) quitarla**.
    2. Modelo de voz más preciso: (a) seguir con `base` (60 MB); **(b) ofrecer también `small` (190 MB) en Ajustes → Voz**, más lento
       (sin medir en el móvil).
    3. «busca en internet …» en el chat, escrito o dictado (hoy solo en el modo de voz): **(a) sí**; (b) no.
  - Nota: whisper sigue recibiendo hasta 25 nombres de contactos como pista; si las frases libres siguen saliendo con nombres,
    se prueba sin ellos.

- **P36. Fluidez de la voz** (pedido el 2026-11-29: «tarda en aparecer el texto y luego otro rato la respuesta») — **aprobada (1a, 2a, 3a, 4a) e implementada**; pendiente de probar en el móvil.
  - **Qué hay entre «terminé de hablar» y el texto:** (1) whisper (sin medir; `whisper-jni.cpp` no limita `audio_ctx`, así que
    procesa una ventana de 30 s aunque la frase dure 3; usa 4 hilos); (2) reescritura con el modelo (2,6–7,3 s medidos, P35); (3) recién
    entonces aparece.
  - **Propuesta** (recomendada en negrita):
    1. Texto inmediato: **(a) mostrar lo que oyó whisper apenas termine y quitar la reescritura del modelo** (resuelve P35-1); (b) mostrarlo y
       reescribir después; (c) como ahora.
    2. Aviso al instante: **(a) al cortar, un texto animado «Pasando tu voz a texto…» donde irá la frase**; (b) como ahora.
    3. Mensajes mientras espera: **(a) etapas reales (cargando modelo, buscando, leyendo tu pregunta, escribiendo con n.º de palabras) y,
       entre medias, frases de la mascota que cambian y no afirman nada**; (b) solo etapas reales; (c) además, frases como «verificando con
       otras páginas» (**desaconsejada**: diría que comprueba cosas que no comprueba).
    4. Acelerar whisper: **(a) anotar en el Diagnóstico cuánto tarda, limitar la ventana al largo del audio y usar 6 hilos** (puede
       perder algo de precisión; se compara en el móvil); (b) solo medir; (c) nada.
  - Cambia la recomendación de P35-2: **no** añadir whisper `small` (más lento) hasta tener esa medida.
  - **Diagnóstico ampliado** (pedido junto con P36): informe completo con equipo, memoria, almacenamiento, ajustes, cantidades de
    datos, modelos, permisos, 16 cierres de Android (con memoria y si estaba en segundo plano), rastros del motor de esta sesión y
    la anterior (con avisos de llama.cpp y memoria), eventos de la app (envíos, acciones, modelo, internet, voz, avisos de memoria,
    errores de JavaScript) y el registro de Android de la app. Se puede copiar, compartir o guardar en `APK IA/diagnosticos/`.
    **Sin textos ni nombres (S9)**, salvo con el interruptor «Incluir textos» (elegido: opción b, apagado por defecto). Es para las versiones de prueba: **antes de la v1 se deja genérico**.

- **P37. Hallazgos del primer informe completo (compilación 115)** — **aprobada el 2026-11-29 («A»: 1a, 2a, 3a) e implementada**; pendiente de probar en el móvil.
  1. **La respuesta nunca se muestra en directo** (desde F1.5, `d10d93c`): `llama.ts` espera a `native.generate()` antes de repartir
     los tokens. Por eso la espera larga y el texto de golpe, la lectura «frase a frase» de P34 no ocurre y «Pensó N s» no mide el
     razonamiento. La prueba usaba un motor falso que emite todo antes de terminar. Opciones: **(a) repartir según llegan y agrupar
     las actualizaciones de pantalla cada ≈ 100 ms**; (b) solo repartir según llegan.
  2. **Llamadas dichas de forma natural** («puedes llamar a…», «quiero llamar a…», «llama al teléfono que se llama…») no se
     entienden o toman mal el nombre; el modelo, sin saber que la app puede llamar, dice que no tiene acceso. Opciones: **(a) ampliar
     la planilla y decirle al modelo lo que la app puede hacer**; (b) solo la planilla; (c) como ahora.
  3. **Nombres que se le enseñan a whisper:** favoritos y, para completar 25, los primeros por orden alfabético (primero los que
     empiezan por números). Hipótesis: de ahí salen transcripciones inventadas con audio corto. Opciones: **(a) solo favoritos**;
     (b) favoritos y nombres que empiecen por letra; (c) ninguno.
  4. **Whisper con 4 hilos** en vez de 6 y anotar el estado térmico en cada transcripción (hipótesis: los núcleos lentos frenan).
  5. **Fallos del propio Diagnóstico:** el registro de llama.cpp llena su tope con líneas repetidas y después perdería los errores;
     el rastro de «último cierre» es uno antiguo y no dice su fecha; al cerrar el modo de voz se transcribe lo descartado.
  - **Alcance:** **(A) 1–5 ahora, antes de M7**; (B) solo 1 y 5; (C) dejarlo anotado.
  - **6 (pedido al responder).** Contactos desde la primera apertura y búsqueda en **toda** la agenda por una parte del nombre o
    por sonido (b/v, s/c/z, ll/y, h muda), preguntando si hay duda (`contact-search.ts` + `pickContact`). El dictado ya no «corrige»
    nombres. Los nombres no salen del teléfono, no van a la nube ni al diagnóstico.
  - El usuario no tiene contactos que empiecen por número: **la hipótesis del «1ro» queda descartada** (probablemente whisper
    inventa con audio corto).
  - **Para M6:** liberar el modelo con la app en segundo plano o ante un aviso crítico de memoria.

- **P38. Que la app recorra sola las pruebas** (pedido el 2026-11-29) — hecho el guion manual (`docs/guion-prueba.md`); lo automático,
  **aprobada la opción (c) el 2026-11-29 e implementada** (Ajustes → Autoprueba; guion en `APK IA/pruebas/guion.txt` o el incluido; guarda en `APK IA/diagnosticos/autoprueba-*.txt`). Opciones: (a) solo el guion; (b) «Autoprueba» como se aprobó en M3-c (cargar y generar, audio de muestra,
  voz en español, permisos, leer calendario, internet); **(c) además, leer las frases del guion y ejecutarlas sola en modo
  simulación** (anota qué haría con llamadas, eventos, alarmas y notas sin hacerlo; mide la respuesta en directo) y dejar el
  resultado en el informe. La voz y lo visual siguen a mano. Va con M7.

- **P39. Resultados de la primera Autoprueba (compilación 121: 24 bien, 1 falla)** — **aprobada A el 2026-11-29**; 1, 2 y la lista completa implementadas; 3 va con M6.
  1. **«dentista» oído «de entista»** (también en voz real, 2026-11-28: «de Antista»): el evento se llamaría «entista». Opciones:
     **(a) descarga opcional de whisper `small` (190 MB) y que la Autoprueba compare `base` y `small` con el mismo audio**;
     (b) seguir con `base`.
  2. **Internet:** una pregunta se contesta enumerando los resultados (casilla 26). La Autoprueba no lo detectó. Opciones:
     **(a) instrucción más firme y que la Autoprueba falle si enumera**; (b) además, leer el contenido de la primera página
     (más lento); (c) dejarlo.
  3. **≈ 7 s hasta la primera palabra** con internet o al pedir una acción (2 s sin ello): son ≈ 280–370 tokens extra a
     ≈ 57 tok/s. Opciones: **(a) en M6, probar las instrucciones fijas del asistente dentro de la preparación del modelo (se
     calculan al cargar), vigilando que no invente acciones**; (b) acortar el texto; (c) dejarlo.
  - **Alcance:** **(A) 1 y 2 ahora, 3 con M6**; (B) todo con M6; (C) dejarlo anotado. **Elegida A** (1-a, 2-a, 3-a).
  - **Pedido junto con la aprobación:** la Autoprueba cubre **toda** la lista de `docs/pruebas-movil.md`, de lo más básico a lo
    último: lo medible lo hace sola y lo que necesita manos u ojos se muestra para marcar «pasa» o «falla».
  - El modelo grande es opcional: se descarga y se activa en Ajustes → Voz (por defecto se sigue dictando con `base`).
- **P40. Orbe con realismo y asistente fuera de la app** (pedido el 2026-11-29, con imagen de referencia de Siri) —
  **decidido el 2026-11-29: 1-a, 2-c y verificar la viabilidad de b**. Pedido al decidir: el movimiento nunca debe verse
  caótico; siempre contenido y bajo control. Vista previa animada en `APK IA/mockups/orbe/` (diseño propio; no se copian recursos de Apple).
  El móvil de pruebas es Android 12 (SDK 31): sin AGSL, el orbe nativo se haría con OpenGL ES.
  1. **Colores:** (a) multicolor (rec.); (b) Plasma PyroHorns.
  2. **Cómo se llama desde fuera** (de lo más libre a lo más protegido): (a) botón flotante siempre visible, con el permiso
     «Mostrar sobre otras apps»; (b) PyroHorns como asistente predeterminado (gesto o botón; en Huawei sin verificar);
     **(c) mosaico en ajustes rápidos y acceso directo del icono, con el orbe sobre una pantalla transparente, sin permisos
     nuevos (rec. para empezar)**. La palabra de activación (P21) queda para después. Con el móvil bloqueado: decisión aparte.
- **P41. Que nada se cancele al bloquear o cambiar de app** (pedido el 2026-11-29) — **aprobada la opción (b) el 2026-11-29 e implementada** (servicio
  `dataSync` + CPU despierta con tope de 30 min; permisos FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC y WAKE_LOCK). Antes, el código
  no cancela la respuesta ni la Autoprueba, pero sin servicio en primer plano Android puede frenarlas o cerrar la app.
  Opciones (de lo más libre a lo más protegido): (a) servicio en primer plano con aviso mientras haya trabajo (respuesta,
  Autoprueba, descargas, voz), CPU despierta con la pantalla apagada, **y micrófono también en segundo plano**; **(b) lo
  mismo, pero el micrófono solo con la app o el orbe a la vista (rec.)**; (c) dejarlo como está. En Huawei habrá además que
  permitirlo en los ajustes de batería. M6 («liberar el modelo en segundo plano») solo con la app sin trabajo.
  - **Orden:** orbe en la app → P41 → orbe fuera de la app → M6.
  - **Decidido el 2026-11-29:** Autoprueba **B** (crea y borra un evento real, abre Reloj, Calendario y marcador; el
    marcador solo con **000**, sin llamar; el Reloj en la lista de alarmas, sin crear ninguna) y quién abre el orbe **A**
    (se deja la actividad exportada). Pedido: vista previa de un nuevo aspecto de vidrio satinado y un orbe más realista.
  - **Bloque iii implementado:** `PyroHornsAssistActivity` transparente (componente `PyroHornsAssistant` en `index.js`), botón de
    ajustes rápidos, acceso del icono e intención `ASSIST` para probar si Huawei deja elegirla como asistente (casillas
    66 y 67). La actividad está **exportada** (la necesita el asistente): otra app podría abrir el orbe, a la vista. Si se
    quiere limitar a solo el sistema, se decide aparte.
  - **Pedido junto con las decisiones:** automatizar en la Autoprueba lo que hoy se marca a mano y no necesita al usuario.
    Hecho (bloque i): casillas 7, 9, 14, 55, 56 y 63 pasan a automáticas; 2, 36 y 37 se comprueban en parte, con
    conversaciones y una nota de prueba que se borran. Pendientes de decisión: 4 (crear y borrar un evento real en el
    calendario) y 5, 6, 10 (abrir Reloj, Calendario o marcador sacan de la app).
- **P42. Aspecto de vidrio satinado y orbe más realista** (pedido el 2026-11-29) — **decidido el 2026-11-29: paleta Fuego y alcance
  (b)**, e implementado (vidrio con degradados, sin desenfoque real; la Autoprueba mide la fluidez, casilla 68: medirla
  antes de llevar el aspecto al resto). El usuario pidió
  **sin colores tipo arcoíris**; después, que la mezcla azul-violeta-rosa no le convence y pidió otras paletas,
  incluida la de fuego de la app. La vista previa deja elegir **Fuego** (por defecto), Brasa, Oro y cobre, Hielo o Violeta
  (imagen fija en `mockups/orbe/paletas.png`). Vista previa en
  `APK IA/mockups/orbe/nuevo-look.html` (diseño propio): orbe de cristal oscuro con franja de espectro, lentes y reflejos, y la
  app en vidrio satinado (oscuro y claro). El orbe no puede deformar lo que hay detrás (la app no recibe la imagen de la
  pantalla), solo dejarlo ver. En la app, el desenfoque real cuesta rendimiento: se aplicaría a barras, cuadro de texto, menú y
  tarjetas fijas; en las listas, satinado sin desenfoque. Opciones de alcance: (a) solo el orbe; **(b) orbe y después el
  aspecto en chat, modo de voz y menú, midiendo la fluidez antes de llevarlo al resto (rec.)**; (c) todo de una vez.
- **P43. Fallos de las capturas del 2026-11-29 (compilación 131)** — arreglado: llamadas con rango y ordinal o pedidas con
  rodeos, «1ro» = «primero», «agen de» = «agenda», la repetición de la frase al responder, `**` en el modo de voz y el
  dibujo del orbe con el tamaño real de la superficie (la Autoprueba comprueba que se dibuja entero; causa del corte sin
  confirmar). Se pide al modelo no decir que hizo algo sin confirmación de la app. **Ingreso por voz** de Android (dictar en
  otras apps con PyroHorns) no está: sería una función nueva (sin decidir).
- **P44. Descargar los modelos desde la app** (pedido el 2026-11-29) — **decidido el 2026-11-29: descargas B (todas menos la
  Bolt normal) y orden: descargas → tipo de voz → imágenes y OCR → generar imágenes**. Descargas implementadas.
  Lista base: los GGUF del usuario. Fuentes halladas en Hugging Face por tamaño exacto (SHA-256 comprobado solo en Cosmos3):

  | Modelo | Versión normal (repo · licencia) | Sin restricciones (repo · licencia) |
  |---|---|---|
  | LFM3 1.7B | `bartowski/LFM3-1.7B-GGUF` · lfm1.0 | `AtomicChat/LFM3-1.7B-Uncensored-GGUF` · lfm1.0 |
  | Qwen3 1.7B | `lmstudio-community/Qwen3-1.7B-GGUF` · apache-2.0 (base) | `mradermacher/Qwen3-1.7B-abliterated-GGUF` · apache-2.0 |
  | CyberSecQwen 4B | `mradermacher/CyberSecQwen-4B-GGUF` · apache-2.0 | no hay |
  | Phi-3.5 mini | `bartowski/Phi-3.5-mini-instruct-GGUF` · mit | `mradermacher/Phi-3.5-mini-instruct_Uncensored-i1-GGUF` · apache-2.0 |
  | Nemotron 3.5 Bolt E4B | `lmstudio-community/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF` · **sin licencia declarada** | `AtomicChat/…-Bolt-E4B-Uncensored-GGUF` · openmdw-1.1 |
  | Nemotron Nano 8B | `unsloth/Llama-3.1-Nemotron-Nano-8B-v1-GGUF` · nvidia-open-model | `mradermacher/…-8B-v1-abliterated-Uncensored-Toxic-DPO-GGUF` · apache-2.0 declarado |
  | Nemotron 3 Nano 4B | `nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF` · nvidia-nemotron | `HauhauCS/…-Uncensored-HauhauCS-Aggressive` · nvidia-open-model |
  | Qwen3-VL 4B | `Qwen/Qwen3-VL-4B-Instruct-GGUF` · apache-2.0 | `mradermacher/Qwen3-VL-4B-Instruct-c_abliterated-v2-GGUF` · apache-2.0 |
  | MiniCPM-V 1B | `openbmb/MiniCPM-V-4.7-1B-gguf` · apache-2.0 | `webmp3/Sakura-MiniCPM-V-4.7-1B-Uncensored-GGUF` · apache-2.0 |
  | Dory 4B | `cloudnathan5/Dory1.0-4B-GGUF` · openmdw-1.1 | no hay en GGUF |
  | Cosmos3 Nano VLM | `Hob-forge/Cosmos3-Nano-GGUF` · openmdw-1.1 | no hay en GGUF |

  - La app no redistribuye nada: el teléfono descarga de Hugging Face. Verificar tamaño y SHA-256; servicio en primer plano
    (P41); guardar en `APK IA` o en la carpeta de la app según el acceso elegido.
  - **Otras peticiones, aparte:** imágenes (generar pide `stable-diffusion.cpp`, MIT: función grande y lenta en el móvil);
    ver imágenes y **OCR** (llama.cpp multimodal con Qwen3-VL o MiniCPM-V y su `mmproj`, F4); **tipo de voz** (elegir entre las
    voces en español del sistema, con velocidad y tono; voces descargables serían otro paso).
  - **Tipo de voz (2026-11-30), implementado, pendiente de móvil:** Ajustes → Voz → «Tipo de voz»: voces en español del
    teléfono, 4 velocidades y 3 tonos, con muestra al tocar. En la compilación 157 las 3 voces del Huawei sonaban igual.
  - **Decidido por el usuario el 2026-11-30: incluir las voces de red** (marcadas «usa internet»; al elegir una, el texto de
    las respuestas va a su proveedor; el dictado sigue en el teléfono). Además, la app muestra el motor de voz, abre «Texto a
    voz» y la Autoprueba compara el audio de las voces. Elegir motor dentro de la app (lectura nativa propia): sin decidir.
- **P47. Voces en español dentro de PyroHorns** (pedido el 2026-11-30: «descarga directa» o «integrada en la APK») —
  **propuesta, pendiente de decisión; sin código.**
  - **Motivo:** el Huawei ofrece una sola voz con tres nombres; RHVoice con Mateo da otra sola voz. La lectura actual
    (`expo-speech`) usa el motor preferido y puede seguir con el anterior hasta forzar el cierre de la app.
  - **Propuesta:** motor `sherpa-onnx` (Apache-2.0) + ONNX Runtime (MIT, según PyPI) + `espeak-ng` (GPL-3.0) en el APK y voces
    Piper descargadas desde la app, con huella SHA-256 y atribución. La voz del sistema queda como alternativa.
  - **Voces y licencia de sus datos (fichas de `rhasspy/piper-voices`):** `es_ES-davefx` CC0 · `es_ES-sharvard` CC BY 3.0
    (2 hablantes) · `es_MX-ald` Unlicense · `es_ES-carlfm` dominio público (calidad baja). **Dudosas:** `es_AR-daniela` (datos
    CC BY-SA 4.0, afinada de «lessac») y `es_ES-mls_10246` (CC BY 4.0, afinada de «ryan»): no he verificado la licencia de esas
    bases; `es_MX-claude` (declara apache-2.0 sin origen claro de los datos).
  - **Tamaños (paquetes de sherpa-onnx):** 13–35 MB reducidas, 26–115 MB completas. Aumento del APK sin medir.
  - **F-Droid (D3):** no admite binarios precompilados; antes de enviarlo habría que compilar el motor desde el código.
  - **Decidido por el usuario el 2026-11-30: 1b (motor y una voz dentro del APK, las demás por descarga) y 2b (también las
    dudosas).** Implementado, pendiente de móvil. Voz incluida: `es_ES-davefx` (CC0), la predeterminada.
  - **Causa verificada de las voces iguales:** (1) un motor que no declara sus voces recibe de Android una «voz» por idioma
    llamada `es`, `es-ES`, `es-MX` (`TextToSpeechService.onGetVoices`): son etiquetas de la misma voz. RHVoice añade además a
    Mateo un alias «Spanish». (2) `expo-speech` crea su lector una vez y la app siguió con el motor anterior tras cambiarlo
    (la Autoprueba vio dos listas distintas a la vez). Qué motor del Huawei daba las tres etiquetas no se pudo confirmar.
  - **Versión:** sherpa-onnx 1.13.8, porque la 2.0 quitó eSpeak NG, que las voces Piper necesitan.
  - Las voces se guardan fuera de las copias de seguridad (se pueden volver a descargar). Una descarga cuya huella no
    coincide se borra, como en la voz del dictado.
  - **Fallo en la compilación 164 (2026-11-30):** los paquetes `-fp16` de sherpa-onnx están mal convertidos y ONNX Runtime
    los rechaza («Type (tensor(float16)) of output arg (/enc_p/Cast_1) does not match expected type (tensor(float))»):
    `davefx` y `claude` no cargaron (204 intentos en la sesión, uno por frase). Comprobado aquí con ONNX Runtime 1.24.
    Variante normal (fp32): las 7 voces cargan; en este móvil generan 4,5–5,7 s de audio en 0,4–0,7 s (`daniela`: 4,1 s).
    La `int8` tarda el doble. **Arreglo pendiente:** usar la variante normal (APK ≈ +31 MB) y que una voz que no carga no
    se reintente en cada frase. Vista previa de las voces en `APK IA/voces-muestras/` (fuera del repo).
- **P47, decisión del 2026-11-30 (tras escuchar `APK IA/mockups/voces/`):** se quedan **davefx** (incluida), **sharvard solo
  mujer** y **daniela**, en la variante normal; una voz que falla no se reintenta en cada frase y al arrancar se borran las
  voces quitadas o de un paquete anterior. Implementado, pendiente de móvil.
- **P48. Dictado más rápido y fluidez** (pedido el 2026-11-30) — **decidido el 2026-11-30: «sí» a acelerar el dictado y a los
  arreglos de fluidez**; implementado, pendiente de móvil: whisper en dos versiones (genérica y armv8.2-a+dotprod+fp16, la app
  elige por la CPU; casilla 73), lista de voces del teléfono solo con el desplegable abierto y fluidez por pantalla en el
  Diagnóstico y en la casilla 68. **Canary, Parakeet y Moonshine español: presentados (`APK IA/mockups/dictado/`), sin decidir.**
  **Ampliación decidida el 2026-11-30:** Canary, Parakeet y Moonshine como descarga opcional en Ajustes → Voz → «Modelo de
  dictado» (casilla 74), leídos con el sherpa-onnx del APK; la Autoprueba pasa la misma frase por todos los instalados.
  Moonshine: licencia comunitaria (gratis por debajo de 1 M$ de ingresos), aceptada por el titular. Implementado, sin probar.
  Además (pedido el mismo día): el Diagnóstico guarda la información completa (datos de hasta 4000 caracteres, líneas de
  8000, errores con su causa, registros de hasta 3 MB y 3000 líneas de Android). **Antes de la v1 se reducen** (P36).
  - **Medido:** en el modo de voz, 16,7 s transcribiendo una frase de 4 s con `small` (térmico 2); 4,6–9,3 s en la Autoprueba.
    Es la demora del orbe: la respuesta y la lectura tardan ≈ 2 s más.
  - **Causa principal:** whisper se compila para armv8-a genérico (`GGML_NATIVE=OFF`, sin `GGML_CPU_ARM_ARCH`): sin
    dotprod ni fp16, que este móvil tiene. Con llama.cpp, dotprod dio ≈ 2,5× (P13). No se pudo medir aquí (PRoot rompió
    los enlaces de gcc y binutils). `flash_attn` ya está activo. Propuesta: dos versiones de la biblioteca (genérica y
    armv8.2-a+dotprod+fp16) y elegir al cargar según la CPU, para no cerrar la app en móviles sin esas instrucciones.
  - **Otros modelos (sherpa-onnx, ya en el APK con soporte para ellos):** Canary 180M flash int8 (153 MB, CC-BY-4.0, en-es-de-fr)
    y Parakeet TDT 0.6B v3 int8 (487 MB, CC-BY-4.0, 25 idiomas). Moonshine base es (50 MB) descartado: licencia no comercial.
    Whisper turbo (563 MB) es más lento que small.
  - **Tirones al abrir Ajustes:** al montar «Tipo de voz» se pide la lista de voces del teléfono aunque esté plegado, lo que
    arranca el motor de voz preferido (SherpaTTS carga su modelo); además, cada toque de muestra reintentaba la voz rota.
    La fluidez global medida es buena (0,7 % de imágenes lentas): falta medirla por pantalla para ver otros picos.
- **P47, decisión del 2026-11-30 (tarde):** fuera las voces del teléfono (SherpaTTS no gustó): «Tipo de voz» ofrece solo las
  de PyroHorns; la del teléfono queda como respaldo interno si una propia no puede leer. Daniela con 4 hilos (medido 1,6×
  más rápida) y las frases largas se leen por trozos (comas) para que empiece antes. La planilla entiende horas con letras
  («a las diez», «siete y media», «ocho menos cuarto»), como las escriben Canary y Parakeet.
- **P51. Internet en el orbe, contactos con cualquier dictado y respuestas claras** (pedido el 2026-11-30, compilación 173) —
  implementado, pendiente de móvil (casillas 76 y 77).
  - Botón de globo en el modo de voz y en el orbe de fuera (hereda el del cuadro de texto). Con él, las preguntas buscan en
    internet; las órdenes, «sí»/«no» y las preguntas sobre la app se siguen resolviendo en el teléfono.
  - Con Canary, Parakeet o Moonshine, lo que parece un nombre que no está en la agenda se repasa con whisper base (≈ 1,5 s
    más solo en esos casos); el audio del último dictado queda en memoria hasta ese repaso (S9: no se guarda).
  - Internet: «ayer»/«hoy» se buscan como fecha; cada resultado lleva su título; se pide el dato en la primera frase y no
    inventar; se quitan frases repetidas; al modelo solo va el turno anterior. Una respuesta repetida igual se saca del
    historial (el modelo repetía «¿Qué te gustaría que le pregunte?»).
  - Sin decidir: abrir las páginas de los resultados para leer más (saldrían peticiones del teléfono a esos sitios);
    consultar de viva voz la agenda del calendario («¿qué tengo mañana?»), que hoy la planilla no hace.
- **P52. Preguntar por la agenda** (decidido el 2026-11-30: «sí, añade») — implementado, pendiente de móvil (casilla 78):
  «¿qué tengo mañana?», reuniones de un día, esta semana o la próxima; lee los calendarios visibles, sin el modelo. No va al
  diagnóstico (S9). Ojo: la respuesta queda en la conversación; si después se usa la nube en esa misma conversación, viaja
  con el historial.
- **Temperatura (pregunta del 2026-11-30).** La app solo **anota** el estado térmico de Android; no reduce hilos ni
  velocidad por él (solo la prueba de rendimiento hace pausas y avisa). «Grave» es un nivel de Android, no grados; el 38 °C
  que acompaña es de la batería y se midió justo tras la Autoprueba. Huawei no publica umbrales por modelo (solo uso entre
  0 y 35 °C de ambiente y teléfono hasta 45 °C a temperatura ambiente). Desde ahora el Diagnóstico anota además los
  sensores del chip y la carcasa y el tope de frecuencia, si el teléfono deja leerlos, para contrastarlo.
- **P53. Internet: páginas completas, VPN y búsqueda con IA de Google** (pregunta del 2026-11-30) — investigado, **sin
  decidir ni programar.**
  - VPN: oculta la IP a las webs y el tráfico al operador; no protege de contenido engañoso (S18) ni de lo que haga quien da
    la VPN. Si el usuario tiene una VPN activa en Android, la app ya pasa por ella: no hay que hacer nada en la app.
    Leyendo solo el texto, sin JavaScript ni cookies, el riesgo de abrir páginas es sobre todo de privacidad.
  - Google (`udm=50`): sin un navegador con JavaScript no entrega respuesta (medido: 93 KB, pide JavaScript), `robots.txt`
    prohíbe `/search` y sus condiciones prohíben el acceso automatizado que lo ignore. Opciones: **A)** botón «Preguntar en
    Google» que abre el navegador con la pregunta (permitido; la app no lee la respuesta); **B)** Gemini API con búsqueda de
    Google, con clave propia del usuario (S5): oficial y con nivel gratuito cuyo cupo hay que confirmar; **C)** leer la
    página con un navegador oculto: no recomendada (va contra las condiciones y se rompe cuando Google cambia la página).
- **P53, decidido el 2026-11-30: A, B y C, para compararlas** — implementado, pendiente de móvil (casilla 79). Ajustes →
  «Búsqueda en internet»: elige con qué busca el globo (DuckDuckGo + modelo, como antes y por defecto; Gemini; Google
  dentro de la app; abrir Google en el navegador) y «Probar las tres» con la misma pregunta (texto histórico; ver P55).
  - A: solo se envía la pregunta en la dirección.
  - B: `generateContent` con `google_search`; clave de «Agente en la nube → Google» (S5). Gratis solo en modelos 2.5
    (`gemini-2.5-flash-lite` por defecto, editable; `gemini-2.5-flash` se retira el 2026-12-01).
  - C: WebView sin mostrar, con el agente de Android tal cual; no resuelve verificaciones ni cookies (avisa). Va contra las
    condiciones de Google: elegido por el usuario para comprobar. Si se publica la app, decidir si se quita.
  - **Añadidos el 2026-11-30 (pedidos por el usuario):** Exa sin clave y **«Automática»**, que queda como vía por defecto:
    Gemini si hay clave y funciona → Exa → DuckDuckGo → Wikipedia (estas tres resumidas por el modelo del teléfono).
    Clave de Gemini: Google indica que los 2.5 (únicos con búsqueda gratis) solo sirven a quien ya los usaba; con una clave
    nueva, la búsqueda de Gemini probablemente pida facturación. En ese caso «Automática» sigue con Exa.
  - **Propuestas anteriores:** (1) **Exa sin clave** (`mcp.exa.ai`): medido el 2026-11-30, 0,6 s y dio el resultado
    correcto de un partido del día anterior; cupo no publicado; la pregunta va a Exa. (2) **Wikipedia** (sin clave, 0,5 s),
    solo enciclopedia. (3) **Tavily** con clave propia (≈ 1000 al mes gratis, según terceros). (4) **«Automática»** como una
    sola opción: Exa → DuckDuckGo → Wikipedia, resumido por el modelo del teléfono, y Gemini si hay clave. Descartadas:
    RSS de Google Noticias y de Bing (sus `robots.txt` lo prohíben); Brave pide tarjeta para su crédito.
- **P54. Fallos de la compilación 178** (Autoprueba 19:07 y capturas del 2026-11-30) — arreglos, pendientes de móvil:
  - Agenda: «¿me podrías decir qué tengo para mañana?» y «mis últimos eventos que agendé» no encajaban; ahora sí.
  - Contactos: el repaso con whisper sí corría, pero un parecido de una errata contaba como acierto; ahora solo cuentan
    coincidencias fuertes. «llama uh tonta» no lo reconoció ninguno de los dos modelos.
  - Gemini: Google rechaza la clave guardada (error 400); la app muestra su motivo y en «Automática» no insiste.
  - Orbe grande invisible en el modo de voz: el registro decía que se dibujaba bien. Causa sin confirmar. Cambios: superficie
    nueva en cada paso, el orbe pequeño no se monta mientras está tapado y el Diagnóstico anota cuántas imágenes llegan.
  - Los resultados de internet ya no se reenvían en turnos siguientes.
- **P55. Búsqueda, dictado y entorno del modelo** (pedido el 2026-12-01) — implementado, pendiente de móvil.
  - Búsqueda: fuera Gemini y la ventana oculta de Google (C). Quedan Automática (Exa → DuckDuckGo → Wikipedia), Exa,
    DuckDuckGo y «Preguntar en Google» (A, abre el navegador).
  - Dictado: quedan **Canary** y el **Whisper de 190 MB** (y el base de 60 MB que trae la voz). Fuera Parakeet y Moonshine.
    Interpretación del usuario: «el NVIDIA que pesa parecido» = Canary (154 MB). El dictado por defecto sigue siendo lo que
    elija el usuario.
  - Entorno: el modelo recibe fecha y hora locales, el teléfono (fabricante, modelo, Android), la versión de la app y la
    voz en uso, y sabe qué no sabe (ubicación, nombre). El modelo del teléfono se entera del equipo por el sistema, no por
    texto escrito en el código (el repositorio es público).
  - **Decidido el 2026-12-01:** Wikipedia fuera de la búsqueda; **ubicación B** (aproximada, solo al preguntar «¿dónde
    estoy?», «¿qué hay cerca?», con permiso la primera vez, sin guardarla); **aprendizaje A** (perfil que escribe el
    usuario, en la base cifrada S7, editable y borrable en Ajustes → «Lo que el asistente sabe de ti»); **Canary por
    defecto** (si no está descargado, dicta con Whisper base hasta descargarlo).
    Limites: la ubicación son coordenadas a ~1 km, sin nombre de ciudad ni lugares cercanos: el nombre de la ciudad
    necesita un servicio de geocodificación que recibiría las coordenadas (decisión aparte). El aprendizaje automático
    (que el modelo proponga datos a guardar) no está; solo lo que escribe el usuario.
  - **Decisiones anteriores (ya resueltas arriba):**
    - **Ubicación.** (a) Ninguna; (b) ciudad aproximada, leída solo al preguntar «¿qué hay cerca?», sin guardarla;
      (c) ubicación precisa, con permiso, al preguntar. Requiere un permiso nuevo de Android.
    - **Aprendizaje por usuario** (que mejore con su uso). (a) Perfil local editable y borrable (nombre, preferencias,
      contactos frecuentes), cifrado como las conversaciones (S7); (b) solo preferencias resumidas, sin texto de
      conversaciones (S9); (c) ninguno: el modelo no recuerda nada entre conversaciones.
- **P56. Alarmas, ciudad, perfil y elección de contacto** (pedido el 2026-12-01) — implementado, pendiente de móvil.
  - Alarmas y temporizadores: se piden con EXTRA_SKIP_UI. **Comprobado el 2026-12-01: el Reloj de Huawei (14.0.1.285) lo
    ignora en las alarmas** (solo lo lee en el temporizador): abre el editor y no guarda hasta tocar ✓. Su servicio que sí
    crea sin pantalla exige un permiso de firma. **Elegida la opción A (2026-12-01):** el control por accesibilidad de la
    Autoprueba (P45) pulsa el ✓ (`android:id/icon2`) solo en el editor de alarmas de `com.huawei.deskclock` y solo justo
    después de pedir la alarma; comprueba que el editor se cierra y, si no, lo dice. Apagado, se confirma a mano.
    Descartadas: alarma propia de PyroHorns y dejarlo con confirmación. **Probada el 2026-12-01** dentro de la app y desde el orbe
    de fuera; sin probar con la pantalla bloqueada. Las alarmas que propone el modelo siguen esperando un toque (P26-C2). Dictado: Canary para todo (decidido). Lo que dice el asistente: la hora con
    «de la mañana/tarde/noche» y el día («hoy», «mañana» o la fecha). La app no puede comprobar que quedó guardada.
  - Ciudad (opción B, ampliada): al preguntar «¿dónde estoy?», la app dice la localidad más cercana, a cuántos km y la
    siguiente más cercana con su rumbo. Datos: GeoNames cities5000 (CC BY 4.0), preparados al compilar
    (`scripts/fetch-places.sh`, huella fijada), sin internet. Lo que no está en esa lista (aldeas pequeñas) no sale.
  - Perfil (A): formulario con los datos típicos de un registro (nombre, apellidos, apodo, nacimiento, género, correo,
    teléfono, país, ciudad, dirección, código postal, idiomas, ocupación, empresa, web, intereses), foto de perfil (en la
    carpeta de la app) y notas libres. Migración v7 de la base cifrada.
  - Elegir contacto: con voz no se leen los nombres; se pide «escoge una tocándola o di su número». En pantalla, la lista
    numerada; «2», «número 2» o el nombre sirven para elegir.
  - Por defecto: dictado **Canary**; voz **Sharvard mujer** (español; si no está descargada, usa davefx hasta que lo esté).
  - El botón del globo dice «Buscar en internet» (ya no DuckDuckGo).
  - Wikipedia fuera de la búsqueda.
- **P57. Formulario de perfil más fácil** (pedido el 2026-12-01) — implementado, pendiente de móvil. Fecha de nacimiento con
  listas de día, mes y año; género, país (con buscador), idiomas e intereses se eligen de listas, con opción de añadir otro;
  las comas, las barras y los espacios del teléfono se ponen solos; el correo se completa y al sitio web se le añade
  `https://`. Sin librerías nuevas (`src/components/select.tsx`, `src/lib/profile-format.ts`). Lo ya guardado se conserva.
- **P58. Fallos de la prueba del 2026-12-01 y rapidez** (aprobado: «los pendientes de respuesta están todos aprobados») —
  implementado, pendiente de móvil.
  - **Lentitud:** desde P55 la instrucción llevaba la hora con minutos; en LFM3 la memoria no se puede recortar y cada
    turno releía toda la conversación (hasta 3.413 tokens, 62 s). Ahora la instrucción solo cambia con el día, la ubicación
    va junto a la pregunta y la preparación previa usa el mismo texto. Falta medirlo en el móvil («ya en memoria»).
  - «¿Me puedes…?/puedes…» se reconoce como orden; abrir calendario (también «donde quedó») y alarmas sin el modelo; la hora
    y el día los contesta la app; «am/pm» se lee (antes «tres pm» se guardaba a las 03:00); título sin «en el calendario».
  - «A dónde estoy» y variantes; país en español; texto inventado por el dictado descartado (más de 30 letras por segundo
    con menos de 1,5 s de voz); las listas se leen por líneas; el repaso de nombres ya no corre en preguntas.
  - Límites: Android no deja leer ni borrar las alarmas del Reloj. Las alarmas y eventos que **propone el modelo** siguen
    esperando un toque (P26-C2): pendiente de confirmación expresa.
- **P49. Ajustes de voz como los de and-code** (planificación futura, pedida el 2026-11-30; sin código). Referencia: tres
  capturas en `APK IA/mockups/referencias/and-code-ajustes-voz-*.jpg`. Ideas que traen: proveedor de voz y motor de Android
  en desplegables; velocidad y tono con deslizadores y su valor; «Reproducción de prueba»; «Conversación continua» (volver a
  escuchar tras cada respuesta); **palabra de activación** propia (frase libre, sensibilidad, «Aplicar») con un modelo Vosk
  por idioma que se descarga aparte (≈ 40 MB); y **«Objetivo del asistente»**: qué agente, qué modelo y qué espacio de
  trabajo se activan. Encaja con P21 («Hey JJ») y P25. Se decide cuando se retome.
  **Decisión del 2026-12-25: la palabra de activación se descarta** (la «Hola Pyro» propia, fase 2b, se eliminó del código: escucha continua,
  CPU despierta y calor). El orbe se abre solo con las teclas definidas (acceso de voz/asistente). No se retoma sin decisión del usuario.
- **P50. Orbe más realista** (pedido el 2026-11-30) — **decidido el 2026-11-30: opción C**, implementada y sin probar (casilla 75):
  shader del visor «Orbe» con colores Fuego y cristal cálido; además, el orbe del cuadro de texto ya no se recorta (vivía
  en una caja de 40 dp siendo de 58) y el orbe se rehace solo si su imagen sale en blanco o Android invalida la superficie;
  esos sucesos van al Diagnóstico («orbe …»). Antes: El shader de la app es el mismo que el visor
  «paletas» (`mockups/orbe/nuevo-look.html`); allí parece más real porque detrás hay luces de color desenfocadas que se ven a
  través del borde translúcido, mientras que la app tiene fondo sobrio (P42). El visor «Orbe» (`mockups/orbe/index.html`)
  es otro dibujo, más realista: lente más fuerte, borde de color en todo el canto, cintas con volumen, brillos que llegan
  al blanco y halo exterior. Comparación en `mockups/orbe/comparar.html`: (A) el actual, (B) el actual con luz de color
  detrás, (C) el dibujo del visor «Orbe» con colores Fuego. Cualquiera se puede llevar a la app (es cambiar el shader de
  `PyroHornsOrbView.kt` y, para B, dibujar la luz en la misma textura). Elige el usuario.
- **P42, ampliación del 2026-11-29:** fondo **sobrio** (luces neutras) con el mismo detalle; el estilo de vidrio en **toda** la app;
  icono, arranque y mascota nuevos (`scripts/make-icon.py`); versiones original y sin restricciones en menús desplegables;
  el micrófono exige 0,3 s seguidos de sonido y descarta lo que whisper no cree habla (teclado).
- **P45. Autoprueba totalmente automática, con capturas** (pedido el 2026-11-29) — **el usuario eligió el 2026-11-29 el
  servicio de accesibilidad que además toca botones (opción (a) de esta lista)** y escribió las dos opciones de alcance:
  **seleccionables, por defecto «solo PyroHorns, Reloj, Calendario, Teléfono, Ajustes e inicio»**, con «cualquier app» como
  interruptor. Implementado: capturas, toques solo en PyroHorns (nunca llamar) y vuelta atrás; solo actúa en la Autoprueba. De lo más libre
  a lo más protegido: (a) servicio de accesibilidad que toca y lee cualquier pantalla (lo automatiza casi todo, pero puede
  ver y manejar todo el teléfono); (b) grabar la pantalla con el permiso de Android en cada ejecución (MediaProjection):
  recoge también Reloj, Calendario, marcador e inicio; los videos pueden llevar notificaciones y quedan en `APK IA/diagnosticos`;
  **(c) capturas automáticas solo de las pantallas de PyroHorns** (sin permisos), recorriendo la app sola (rec. para empezar).
- **P46. Fallos del informe de las 20:11 (compilación 152)** — arreglado: orbe grande desplazado/cortado (lo coloca React
  Native, sin la colocación de Android), cuadro alrededor en tema claro (la sombra se apaga antes del borde), capturas de
  Calendario (la transición de `systemui` contaba como la otra app) y respuestas de la app a «cuántos modelos tengo» y
  «puedes crear imágenes» (el modelo contestaba mal). Sin probar.

## 8. Riesgos

| Riesgo | Fase | Respuesta |
|---|---|---|
| ~~La versión de llama.cpp elegida no soporta `lfm3`~~ | F1.5 | Resuelto: el commit de LMPlayground (`dc33e61`, 2026-10-13) ya incluye `LLM_ARCH_LFM3` |
| RAM libre real ≈ 4 GB en tu móvil | F2 | Regla de memoria y contexto adaptable |
| Calidad de CyberSecQwen en español y con herramientas | F3 | Pruebas en F3; plantilla sustituta |
| Algunas órdenes de Termux dependen de su app (`termux-open`, `am`…) | F5 | Reimplementarlas en PyroHorns o documentar que no están |
| Política de F-Droid sobre binarios descargados | F5 | Revisarla antes de F5; alternativa: incluirlos en el APK |
| Olvidar la contraseña de copia | F1.1 | Sin ella la copia no se puede leer; la app ofrece empezar de cero sin borrar el archivo antiguo |
| Rendimiento de los degradados en listas largas | F1.1 | P5 |
| Versiones muy nuevas de Expo/RN frente a heroui-native | Todas | Versiones fijadas y CI |
| Git en `/sdcard` (sin enlaces ni bit de ejecución) | Todas | `core.createObject = rename`; dependencias en la caché de `/workspace` |

## 9. Continuidad entre entornos (2026-11-23)

El usuario cambia de agente cuando se le acaban los créditos (Claude Code ↔ Codex, OpenCode o
Antigravity dentro de and-code). El handoff de and-code solo pasa los últimos ~6000 caracteres de la
conversación, así que el contexto vive en el repo:
- `AGENTS.md`: reglas del usuario y del entorno para cualquier agente (`CLAUDE.md` y `GEMINI.md` lo
  importan). Hay accesos equivalentes en la raíz de `APK IA`.
- `docs/ESTADO.md`: estado, siguiente paso, decisiones pendientes y prompt para retomar.
- Al cerrar cada bloque de trabajo se actualiza `docs/ESTADO.md` y se hace commit y push, así que
  GitHub siempre tiene el último estado.
- Los cambios solo de documentación no recompilan el APK.

## 10. Preguntas abiertas
La lista vigente está en `docs/ESTADO.md`, «Pendiente de decisión del usuario».

- **P59. Antigravity como agente en la nube, con cuenta personal de Google** — pedido el 2026-12-01 («tal cual lo hace
  and-code»). **Decidido el 2026-12-01; sin código.**
  - **Cómo lo hace and-code** (MIT, revisado en `9d0141c`): descarga el CLI oficial `agy` desde las versiones de
    `google-antigravity/antigravity-cli` (huella SHA-256), en un Debian bookworm bajo proot (necesita glibc). Inicio de sesión:
    abre `agy`, elige «Google OAuth», abre la dirección en el navegador y se pega el código. La credencial la guarda `agy`; la
    app no la lee. Chat: `agy -p --output-format stream-json`, `--conversation` para seguir y `agy models` para la lista.
  - **Condiciones** (antigravity.google/terms §6 y FAQ, leídas el 2026-12-01): permitido usar `agy` sin modificar, en modo sin
    interfaz y con una interfaz de terceros. Prohibido usar su credencial fuera del programa oficial (o sea: nada de llamar a la
    API desde la app con ese acceso) y usarlo como simple proxy del modelo. La sanción es la suspensión de Antigravity.
  - **Licencia:** el repo de `agy` no tiene LICENSE: no se puede empaquetar en el APK; se descarga en el teléfono. Choca
    previsiblemente con F-Droid (D3). proot: verificar licencia antes de copiar o empaquetar.
  - **Coste:** adelanta la parte de Linux de F5. `agy` ≈ 92 MB de descarga y 225 MB en disco, más Debian; and-code pide
    800 MB libres para instalar o actualizar.
  - **Fases:** AG-0 prueba en el móvil (proot + Debian + `agy`, iniciar sesión y una respuesta, medir) · AG-1 proveedor en el
    chat (texto en directo, conversación, modelos, cancelar) · AG-2 cerrar sesión, actualizar, desinstalar y diagnóstico.
  - **Elegido:** se hace **después de cerrar v0.2** · `agy` **solo conversa y planifica**, sin ejecutar nada · se incluye en
    **todas las versiones** y F-Droid se revisa más adelante.
- **v0.2, decidido el 2026-12-01:** **A = a**, el resto de M6 (GBNF/JSON, plantillas Jinja, tokenizador, compactado) sale de
  v0.2 y queda pendiente (la regla de memoria sigue). **B = b**, las casillas de voz deben pasar en automático. El usuario
  propone grabar él los audios de prueba (lista en `APK IA/pruebas/frases-para-grabar.md`, fuera del repo).
- **P64. Orbe de fuera en franja superior** — pedido el 2026-12-01: no redondo, a todo el ancho de arriba, con efecto de
  habla. **Vista previa hecha, sin código**: A cintas fuego · B fuego líquido · C llamas (antes barras, descartadas) (`APK IA/mockups/orbe/barra.html`).
- **P75 — 2026-12-02 (pendientes de P28):** **F28-2 agenda propia**: migración v9 (`events`), pantalla `events.tsx` (eventos por día,
  alta, edición y borrado), y `withOwnAgenda` en `src/lib/events.ts`: con «PyroHorns» elegido en Apps predeterminadas el asistente
  crea, lee, deshace y abre eventos en la agenda propia y no en el calendario del teléfono (por defecto sigue «sistema»).
  **No hecho:** sincronizar con el calendario del sistema (la otra mitad de F28-2). **F28-3 enlaces**: `[[Título]]`, botones para
  abrir o crear la nota enlazada y «Mencionada en». Arreglo del 99 y «¿Qué pasó?» en las casillas ✗.
- **P74 — 2026-12-02 (v0.3 completa en código):** **P29-F1** archivos con el selector de carpetas del sistema (SAF, sin «todo el
  almacenamiento»): Ajustes → Archivos, carpetas añadidas, leer textos, ver imágenes, copiar y mover con confirmación sin pisar
  nada («nombre (2)»), mover borra el original solo si la copia quedó completa; los registros no llevan nombres (S9). **P28-F5**:
  «Compartir → PyroHorns» y «crear nota» del sistema abren una nota nueva que **no se guarda sola** (S11); Ajustes → Apps
  predeterminadas (notas: del teléfono o PyroHorns, con aviso de lo que se reemplaza; el rol «Notas» solo existe en Android 14 o
  superior: en este Android 12 se explica y se abre la pantalla del teléfono; agenda: Calendario del teléfono hasta F28-2; tareas:
  PyroHorns). Autoprueba: comprobación automática de archivos; a mano 99 y 100. **v0.3 cerrada en código el 2026-12-02**, a falta de
  probar 98–100 en el móvil. Siguen en la lista de pendientes: F28-2 agenda propia, F28-3 enlaces, F29-2 nubes, Antigravity al final.
- **P73 — 2026-12-02 (v0.3, F28-1 + P30-1 hechos):** notas propias: migración v8 (`items.title`, `items.updated_at`), `src/lib/notes.ts`
  (título, búsqueda sin tildes, fragmento), pantalla `note.tsx` (título, Markdown, vista previa, guardar al salir, borrar con
  confirmación), lista con buscador en `agenda.tsx`, y «busca en mis notas…» / «¿qué apunté sobre…?» contestadas por la app sin
  modelo (solo lectura, S19; nada al diagnóstico, S9). **Cambio respecto al diseño:** la búsqueda es en memoria sobre las notas
  cargadas, no una tabla FTS5 aparte (son pocas; sirve también en la web; evita tocar la base). Comprobación automática en la
  Autoprueba (crear, buscar, editar, borrar); a mano solo ver las pantallas (casilla 98). Sigue: F28-2 agenda propia, F28-3 enlaces.
- **P70 — 2026-12-02 (cierres «señal 9» con la app visible):** varios al día (22:08, 22:49, 23:40, 00:36…), con 2–4 GB de proceso,
  3 GB libres y térmico 0: no son memoria ni calor. Sospecha: gestor de energía de Huawei. Hecho: `latido` cada 30 s en el
  diagnóstico. Propuesta (sin decidir): Ajustes → «Segundo plano» con atajos a «Inicio de aplicaciones» y a la optimización de
  batería, y avisar la primera vez. Casilla 65 pedida de nuevo con los pasos del teléfono.
- **P69 — 2026-12-02:** «Pendientes prioritarios» en la Autoprueba (campo `priority` de cada casilla manual, ver `AGENTS.md`).
  **Propuesta sin decidir:** búsqueda de contactos por sonido (fonética del español) para nombres que el dictado escribe distinto:
  hoy compara letras y un contacto de 6 palabras dicho con 2 no se encuentra (casillas 3, 23, 44, 77).
- **P66 — 2026-12-01 (regla de memoria y depuración):** aplicada la opción a de M6 (aviso con cifras y «Cargar de todos modos» cada
  vez; la Autoprueba no pregunta); la prueba de la casilla 2 aplica el filtro «hay voz» a las grabaciones; comprobaciones
  estrictas del compilador activadas (`noUnusedLocals`, `noUnusedParameters`); limpiados 9 avisos. `npm audit`: 4 avisos solo de
  herramientas de compilación (no van en el APK); su arreglo automático bajaría Expo a la 52, **no aplicar**.
- **P65 — 2026-12-01:** la franja es el orbe por defecto en todas las invocaciones (fuera y modo de voz); el botón del cuadro de
  texto sigue redondo. P64 fusionado en `main`.
- **P64, elegido el 2026-12-01:** A · Cintas fuego, 85 de alto, solo el orbe de fuera. Programado y fusionado con P65.
- **P63. Orbe de fuera con ventanas flotantes** — 2026-12-01: falla en general con otras apps en ventana flotante (usuario).
  Causa sin confirmar (el registro lo da por bien dibujado). Aplicada la alternativa pedida: de 210 a 150 y pegado a la barra
  de estado.
- **P62. Grabaciones del usuario para las pruebas de audio** — 2026-12-01 (opción **b** elegida): pantalla «Grabar frases»
  (20 frases, en silencio y con ruido; mismo micrófono que el dictado), guardadas en `APK IA/pruebas/audio/`, fuera del repo;
  la Autoprueba las usa en las casillas de voz y exige las dos (B = b). En el mismo bloque: «guardada como X» al llamar y
  preguntar dos datos a la vez. **Después, con las grabaciones:** corregir la detección de fin de habla con ruido.
- **P61. Datos de contacto del perfil** — 2026-12-01 (opción **c** elegida; antes el modelo recibía todo el perfil y recitó
  correo y teléfono ante una frase mal oída): correo, teléfono, dirección y código postal no llegan a ningún modelo (tampoco
  desde las notas libres ni las respuestas anteriores); si se preguntan, contesta la app. En el mismo bloque: la casilla 60
  y el repaso de contactos solo en frases de hasta 3 palabras.
- **P60. Bloque nativo que quedó a medias** — terminado el 2026-12-01 (opción elegida): puntos de control para modelos
  híbridos, precalentado de dictado y voz, recorte del silencio (corregido: perdía palabras cortas) y final de frases leídas.

### P77 — P44 visión: ver imágenes y OCR (PROPUESTA, 2026-12-02; sin programar hasta el visto bueno del usuario)
**Hallazgos verificados**
- El `llama.cpp` vendido (`andriydruk/llama.cpp-android`, commit `dc33e61`, licencia MIT) **no copia `tools/mtmd`**, que es la parte multimodal. En ese mismo commit `tools/mtmd` existe (mtmd.cpp, mtmd-helper.cpp…), también MIT: hay que añadirla a `scripts/vendor-llama.sh` y a `CMakeLists.txt` y escribir el puente JNI (`loadVision`, `describeImage`).
- La app ya ofrece los complementos `mmproj` como **enlace de descarga** (`src/data/models.ts`: Qwen3-VL 4B, MiniCPM-V 1B, Gemma 4 E4B) y en la carpeta `APK IA/` hay GGUF de visión (Qwen3-VL 4B Q4/Q6, MiniCPM-V 1B, Sakura-MiniCPM-V 1B, Cosmos3-Nano). **No hay ningún `mmproj` descargado en `APK IA/`**: hace falta bajar y comprobar la huella SHA-256 de cada uno.
- Memoria: el teléfono está al límite (swap 4/6 GB). Modelo de visión + `mmproj` + imagen suman mucho; la regla de memoria (M6) debe incluir el `mmproj`.
- Dato conocido: MiniCPM-V «sin restricciones» responde con errores de español (ESTADO, «Abierto»).

**Fases propuestas (cada una cerrable por separado)**
- **V0 – Preparación (sin tocar la app):** bajar `mmproj` de Qwen3-VL 4B y MiniCPM-V 1B a `APK IA/datasets/`, huella SHA-256, licencia de cada uno (`THIRD_PARTY_NOTICES.md`), tamaño.
- **V1 – Núcleo nativo:** vendimizar `tools/mtmd`, compilar en CI, API `PyroHornsLlama.loadVision(modelo, mmproj)` y `describeImage(ruta, pregunta)`; prueba automática con una imagen incluida.
- **V2 – Uso en el chat:** botón «Adjuntar imagen» (selector de Android o desde Archivos → «Preguntar sobre esta imagen»); vista previa premium (vidrio satinado) en el mensaje; descarga del `mmproj` desde la app junto al modelo.
- **V3 – OCR:** leer el texto de la imagen con el mismo modelo de visión («transcribe el texto»); el texto se puede guardar como nota. Tesseract queda como alternativa si el modelo falla en español.
- **V4 (después, función grande):** generar imágenes con `stable-diffusion.cpp` (MIT). Va aparte y con su propio plan.

**Decisiones para el usuario (de la más simple a la más completa)**
1. Alcance: **(a)** solo V0+V1+V2 (ver imágenes); **(b)** V0–V3 (ver y OCR) ← recomendado; **(c)** hasta V4.
2. Modelo por defecto: **(a)** Qwen3-VL 4B (mejor, ≈2,5 GB + `mmproj`; pesado para el teléfono) ; **(b)** MiniCPM-V 1B (≈0,7 GB, rápido, español flojo en la versión sin restricciones); **(c)** ofrecer ambos y elegir en Modelos ← recomendado.
3. Origen de la imagen: **(a)** solo selector de Android; **(b)** además desde Archivos y «Compartir → PyroHorns» ← recomendado.
4. Casillas manuales nuevas (103+) con `priority`, como siempre; el límite de 1 semana sin probar sigue vigente.

**Decidido por el usuario el 2026-12-02 (P77):** 1 = **c** (hasta generar imágenes, V4, que tendrá su propio plan antes de programar); 2 = **c** (ofrecer Qwen3-VL 4B y MiniCPM-V 1B y elegir en Modelos); 3 = **b** (selector de Android, Archivos y «Compartir → PyroHorns»).
**V0 HECHA (2026-12-02, huellas SHA-256 verificadas contra Hugging Face):** `mmproj` en `APK IA/datasets/mmproj/` (Qwen3-VL 4B Q8_0, 454 MB, SHA-256 `30ba2c7d…bd06d`; MiniCPM-V 4.7 1B f16, 1110 MB, SHA-256 `fb9cc047…a900`; ambos Apache-2.0 según su ficha). Siguiente: V1 (vendimizar `tools/mtmd`, CI, API nativa).
**V1 escrita (2026-12-02), pendiente de que compile el CI:** `tools/mtmd` vendimizado (`vendor-llama.sh`, sin archivos de prueba, ≈2,6 MB), `libmtmd` enlazada en el CMake de la app (sin vídeo), JNI `describeImage` (una pregunta sobre una imagen, sin streaming; vacía la memoria del chat) y `unloadVision`, y su puente Kotlin/TS (`describeImage(handle, mmprojPath, imagePath, prompt, threads, maxTokens)`). Si el CI falla al compilar mtmd, se corrige ahí. La prueba en el móvil llega con V2 (necesita la interfaz para elegir imagen).
**V1 compiló en el CI (2026-12-02).** **V2a escrita (sin probar en el móvil):** botón de imagen en el compositor (junto al globo) → selector de Android (`File.pickFileAsync`) → copia en la caché → `sendImage` (`engine.ts`) → `describeWithLlama` (`providers/llama.ts`, con regla de memoria y cola) → `describeImage` nativo. El mensaje del usuario lleva «📷» y la pregunta; la imagen no se guarda en la base (S9). Sin pregunta, describe en español y transcribe el texto. Con un modelo sin visión o sin `mmproj`, la respuesta lo explica. El `mmproj` se busca con el nombre original de la descarga y, para MiniCPM-V, `mmproj-MiniCPM-V-4.7-1B-f16.gguf`; ambos están copiados en `APK IA/`. Formatos: JPG, PNG, BMP, GIF (WebP/HEIC no, lo avisa). Casilla a mano **103**.
**V2b hecha (sin probar):** Archivos → abrir una imagen → «Describir» / «Transcribir texto» (resultado en el chat); «Compartir → PyroHorns» con una imagen (el módulo nativo la copia a la caché y queda adjunta en el chat, sin enviarse sola). **V3 hecha (sin probar):** botón «Texto» en el adjunto y «Transcribir texto» en Archivos usan el mismo modelo de visión con una orden de transcripción literal (`OCR_QUESTION`); Tesseract queda como alternativa solo si el modelo falla en español. **Autoprueba automática** `vision` (casilla 103): lee una imagen incluida («PYRO 2026») con MiniCPM-V o Qwen3-VL si están con su `mmproj`; al final de la Autoprueba (cargan modelo). **Pendiente:** descargar el `mmproj` desde la app (hoy se abre el enlace), liberar `libmtmd` tras cada uso si la memoria aprieta, guardar la transcripción como nota con un toque. V4 (generar imágenes) con su propio plan.
**P78 (2026-12-03, arreglos tras la Autoprueba 244):** `await` en `File.write()` (causa de 99 y de copias de imágenes incompletas); visión: Android reduce la imagen a 896 px, la endereza (EXIF) y la pasa a JPEG (WebP/HEIC sirven), `image_max_tokens = 512`, «Detener» corta la codificación (`cb_eval`) y marca la respuesta al instante; imagen compartida: la recoge solo el chat visible (`router.navigate`); prueba `vision` también en la Autoprueba rápida y con Qwen3-VL primero. **Abierto:** MiniCPM-V devuelve 0 letras con este motor (`find_slot: non-consecutive token position 21 after 6`): investigar `mtmd` con sus cortes o dejar solo Qwen3-VL.


### P83 — Intro de arranque (DECIDIDA el 2026-12-03; se programa después del plazo de pruebas del 2026-12-08)
Inspirada en un vídeo de «capas de seguridad» de un login falso, pero **sin login, usuario ni clave**. Visor: `APK IA/mockups/intro/`.
- Tras la pantalla de arranque nativa (sin cambios), el logo del orbe con brillo, «PyroHorns» y una tarjeta de vidrio (B claro / D oscuro)
  con barra de fuego, líneas de terminal y «Paso X de N»; al final «✅ Listo» y fundido al inicio.
- Las líneas son **pasos reales** de `useBoot` (base cifrada, modelos, voz, notas/agenda) y **se precarga el GGUF del modo por defecto**
  (pedido del usuario) para que el chat responda al entrar. Si la regla de memoria (P66) no lo permite o tarda más de ~8 s, la intro
  termina y la carga sigue en segundo plano. Mínimo visible ~1,5 s.
- Decisiones: **A = b** (solo la primera vez y tras cada actualización); **B = b** (con algún guiño de humor: «Enviando tus datos a la
  nube… es broma»); **C = sí** (un toque la salta; la precarga sigue); **D = sí** (casilla a mano nueva con `priority`).

### P84 — S8: la copia de seguridad de Android no funcionaría (HALLAZGO, 2026-12-03; arreglo pendiente de visto bueno)
- `allowBackup: true` y `expo-secure-store` con `configureAndroidBackup` (excluye solo la clave del almacén seguro).
- Los modelos (`Paths.document/models`, GGUF de 1–5 GB) y los de voz (`Paths.document/voice`) están en `filesDir`, que entra en la copia
  automática. **La copia automática de Android tiene un límite de 25 MB por app: si se supera, no se hace ninguna copia** (se pierde también
  la base cifrada y el sobre de la clave de S8). Las copias de seguridad de base de datos `SQLite/*.copia-v*` y `*.ilegible-*` también suman.
- **Opciones** (de la más simple a la más completa): **(a)** excluir `models/`, `voice/` y las copias `SQLite/*.copia-*`/`*.ilegible-*`
  con reglas `fullBackupContent` + `dataExtractionRules` (plugin de configuración) ← recomendado; **(b)** además mover los modelos a
  `noBackupFilesDir`; **(c)** desactivar la copia automática y ofrecer solo exportar/importar a mano. Cambia el APK: después del 2026-12-08.

### P85 — P44 V4: generar imágenes (PROPUESTA, 2026-12-03; sin programar)
- Motor: `leejet/stable-diffusion.cpp` (**MIT**, verificado con `gh api`), ggml como llama.cpp; se vendimiza igual que `mtmd` y va en otra
  biblioteca nativa que se carga solo al generar (y se libera al terminar, regla de memoria).
- Modelos candidatos (licencia por verificar antes de empaquetar enlaces; ninguno se incluye en el APK): **SD 1.5 / derivados** (CreativeML
  OpenRAIL-M, ~1–2 GB en q4/q8, 512 px); **SD-Turbo / SDXL-Turbo** (1–4 pasos, pero licencia de Stability **no comercial** → decisión del
  titular); **modelos pequeños destilados** (p. ej. variantes «tiny»/LCM) para el teléfono. Tiempo por imagen en este teléfono: **a medir**
  (estimación sin comprobar: decenas de segundos a varios minutos en CPU).
- Fases: **G0** modelos fuera del repo con SHA-256 y licencia → **G1** núcleo nativo y CI → **G2** «Genera una imagen de…» en el chat (con
  «Detener» y progreso por pasos) y guardado en Archivos → **G3** imagen a imagen / retoque (opcional).
- Decisiones: modelo por defecto (a) SD 1.5 q4 / (b) uno Turbo si aceptas la licencia no comercial / (c) ofrecer varios; tamaño (512 o 768 px).

### P86 — F-Droid (PLAN, 2026-12-03)
- Bloqueos: `libsherpa-onnx-jni.so` precompilada (Apache-2.0, pero F-Droid exige compilar desde el código) y ONNX Runtime que arrastra;
  `agy`/Antigravity (no libre) y cualquier SDK de nube propietario (F29-2) deben quedar fuera de la variante F-Droid.
- Pasos: **1)** script `scripts/build-sherpa.sh` que compile sherpa-onnx v1.13.8 (+ onnxruntime) con el NDK desde su etiqueta, en CI
  (x86-64; no en el móvil); **2)** sabor `fdroid` sin lo no libre (variables de entorno en `app.config`); **3)** compilación
  reproducible (S16) y comparar huellas con la de CI; **4)** receta `metadata/com.….yml` para `fdroiddata` y la clave nueva de la v1.
- Antes: decidir el identificador definitivo y la clave de v1 (en el PC).

### Decisiones del usuario del 2026-12-03 (aprobó todo lo recomendado, con cambios)
- **M2:** batería ampliada con 40 casos en **español de Chile** (modismos y jerga) en `docs/m2-pruebas.md`.
- **P84 = solo los modelos** fuera de la copia (`models/`; las voces y la base sí entran, los modelos se vuelven a descargar). Tras el 08.
- **P83:** letras con más estilo (título con degradado de fuego animado y entrada letra a letra) y **fuente nueva para toda la app**:
  el visor compara Sora, Unbounded, Space Grotesk, Syne y Outfit (la actual); el usuario elige. **Elegida: Sora** (OFL-1.1, verificada en google/fonts;
  aplicada en P87 el 2026-12-03 con `@expo-google-fonts/sora`). Terminal en JetBrains Mono.
- **Alarmas y eventos del modelo:** se ponen solos y sale un aviso con «Deshacer». **P35:** buscar en internet solo si se pide
  expresamente. **PR #6 (uniwind):** aceptarlo tras el 08, con prueba. **gradle/actions:** se queda en v5. **P85:** SD 1.5 q4 a 512 px.
- Todo lo que cambia el APK se programa **después del 2026-12-08** (plazo de pruebas).

### P91 — Iconos 3D, Agente desplegable, logos, ideas del día y un solo arranque (DECIDIDO el 2026-12-04, sin esperar al plazo del 08)
- Iconos: **variante 2 (3D)** del visor `mockups/iconos/v2.html` → `Tile3D` única para toda la app (Ajustes, menú, chat, Agente, Modelos).
- Agente: Modo, Profundo, Avanzado · modelo, Para imágenes y Nube como desplegables con filas grandes.
- Logos de los modelos: **a + b** → logos oficiales (avatares de Hugging Face; marcas de sus dueños, aviso en THIRD_PARTY_NOTICES) y, sin logo, inicial en el color de la marca.
- «¿En qué trabajamos hoy?»: **a + c** → portada de Hacker News una vez al día al abrir y con «Actualizar ideas»; el modelo local las pasa a español si ya está cargado.
- Arranque: la intro sustituye a la pantalla de «Continuar» (una sola entrada); la de Android muestra el mismo orbe al mismo tamaño.

### P84 — corrección del hallazgo y arreglo (2026-12-04)
- **El hallazgo del 2026-12-03 era incompleto:** las reglas de `expo-secure-store` usan `<include domain="sharedpref">`, así que Android
  copiaba **solo las preferencias**: los modelos no superaban el límite, pero **tampoco entraban la base cifrada ni su sobre (S8)**.
- **Arreglo (plugin `plugins/with-backup-rules.js`):** se copia todo salvo la clave del almacén seguro y `files/models/` (decisión del
  usuario: solo los modelos fuera). En la copia en la nube quedan fuera también los modelos de voz (`files/voice/`, cientos de MB: con
  ellos se pasaría de 25 MB y no habría copia); en el paso directo a otro teléfono sí van. Comprobado el XML que genera; falta el móvil.
### P92 — iconos legibles en oscuro y logos o iniciales (2026-12-04, pedido del usuario)
- Baldosa 3D más clara en oscuro con halo detrás del icono; logos sobre placa blanca; Ajustes → Apariencia → «Iconos de los modelos».
- El CMake de whisper configura sus dos variantes una tras otra (chocaban al escribir en su carpeta: fallo al azar en CI).

### M6 — decidido el 2026-12-04: **(b) y después todo de golpe**
- Primero **M6-1** (plantillas Jinja reales de cada GGUF con `common/chat` de llama.cpp, Profundo con `enable_thinking`) y **M6-2**
  (gramática GBNF para los bloques de acción). Después, juntas, **M6-3** (tokenizador real), **M6-4** (compactado) y **M6-5** (P39-3).
- Medida: batería M2 antes y después; la Autoprueba comprueba sin `</think>`, en español y acción válida.

### P93 — Arreglos tras la Autoprueba 274 (2026-12-05)
- La alarma «configurada» que no se puso: LFM3 escribió `[{"tipo": "alarma", …}]` en un bloque ```json. La gramática (M6-2) solo saltaba
  con ```accion y `extractActions` no leía listas JSON. Ahora la gramática salta con cualquier ``` en modo asistente y se aceptan listas JSON.
- Nemotron 3.5 Bolt con Profundo mostraba «<|channel>thought …»: el formato de razonamiento de Gemma 4 se separa como `<think>`.
- Abierto: 60 (LFM3 dijo «no puedo llamar» aunque el sistema dice que la app sí); se mira con M6-3…M6-5.

### P94 — VPN propia (PROPUESTA, 2026-12-05; sin programar hasta el visto bueno)
**Pedido del usuario:** opción (c) — VPN solo para PyroHorns — y además poder llevarla **a todo el teléfono**, a elección, y que sea
**totalmente independiente** (que no dependa de la app ni del modelo).
**Verificado:** `WireGuard/wireguard-android` (biblioteca `tunnel`, Apache-2.0) y `wireguard-go` (MIT): compatibles con GPL-3.0.
**Límites de Android (no se pueden saltar):** una sola VPN activa en el teléfono a la vez; la primera vez Android pide permiso; la app no
trae servidor: el usuario importa un `.conf` de WireGuard (de su propio servidor o de un proveedor que lo dé, como Proton o Mullvad).
**Diseño propuesto**
- **Servicio aparte:** `VpnService` en su propio proceso (`:vpn`) y en primer plano. Si Android cierra la app por memoria (pasa a menudo),
  la VPN sigue. Mosaico en Ajustes rápidos para encenderla y apagarla sin abrir PyroHorns; compatible con «VPN siempre activa» de Android.
- **Alcance, a elección:** **(1)** solo PyroHorns (`addAllowedApplication` con la propia app); **(2)** todo el teléfono; **(3)** todo menos
  las apps que elijas (`addDisallowedApplication`).
- **Ajustes → VPN:** importar `.conf` (archivo o QR), varios perfiles, estado (conectada, bytes, último saludo), DNS del perfil.
- **Fases:** **N0** biblioteca y licencia en THIRD_PARTY_NOTICES · **N1** servicio y alcance (1) · **N2** alcances (2) y (3) + mosaico ·
  **N3** perfiles, QR y casillas de la Autoprueba.
**Decisiones para el usuario (de la más libre a la más protegida)**
1. Si se cae el túnel: **(a)** el tráfico sigue sin VPN; **(b)** aviso en la notificación; **(c)** bloquear el tráfico hasta que vuelva
   («kill switch»; en todo el teléfono, con la opción de Android «Bloquear conexiones sin VPN»).
2. Dónde se guarda el `.conf` (lleva la clave privada): **(a)** en la base cifrada (SQLCipher, entra en la copia S8); **(b)** solo en el
   almacén seguro de Android (no sale del teléfono ni en la copia).
3. F-Droid: la biblioteca trae código nativo precompilado (como la de voz): compilarla desde el código antes de publicar allí (P86).
**P94, decidido por el usuario el 2026-12-05:** 1 = **b y c** (si se cae el túnel: aviso en la notificación y, si el usuario lo
enciende, bloqueo del tráfico hasta que vuelva); 2 = **b** (el `.conf` con la clave privada solo en el almacén seguro de Android: no
entra en la copia ni sale del teléfono). Alcance: solo PyroHorns, todo el teléfono o todo menos las apps elegidas. Pendiente: programar
N0–N3 (lo indica el usuario).

### P95 — Entender las órdenes como ChatGPT: opción (a) hecha y medida (2026-12-05)
- Hecho: `normalizeOrder` (relleno inicial, «Jama/Clama/Lama/chamar» → «llama», «ma ana», horas con palabras), «busca en internet…»
  como el globo, «déjame una alarma», agenda con «indicar» y «todos los eventos», «al número del…». Sin regresiones (50 archivos OK).
- **Medida** (`docs/mediciones.md`): frases reales 25 → 8 errores (−68 %); validación 9 → 8 (−11 %). **No llega al 70 %.**
- **Por qué no funcionó:** una planilla de reglas solo reconoce las formas de decir que alguien escribió. Cada frase real arreglada
  enseña una forma más, pero las nuevas («Ponme una alarma», «Recuérdame…», «Abre la agenda», «pa' pasado mañana») caen fuera: la cola de
  formas de decir no se acaba. ChatGPT no tiene reglas: generaliza porque entiende el significado. El evaluador mide solo la planilla; lo
  que no entiende pasa al modelo del teléfono, que hoy (LFM3 1.7B) falla en las mismas frases.
- **Siguiente, propuesta: opción (b)** — adaptador LoRA para LFM3 (detalle en ESTADO/respuesta del 2026-12-05), pendiente de visto bueno.

### P96 — Que la app aprenda sola de lo que el usuario dice y se evalúe (PROPUESTA, 2026-12-05; sin programar)
**Pedido:** que se alimente de las frases de cada día, se mejore sola y evalúe sus mejoras (procesamiento, entendimiento, uso).
**Límite real:** reentrenar el modelo dentro del teléfono no es viable (RAM al límite y calor crítico medidos). Sí lo es aprender por
ejemplos en el teléfono y reentrenar fuera, de vez en cuando.
- **A1 Diario de órdenes (en el teléfono, cifrado):** cada orden con lo que hizo la app y señales de acierto o error sin preguntar:
  «Deshacer», repetir la orden con otras palabras en < 30 s, decir «no», «eso no», cancelar, ✗ en la Autoprueba.
- **A2 Memoria de ejemplos (aprende sola, sin entrenar):** cuando una frase falla y la siguiente forma de decirla funciona, guarda el
  par. La próxima vez que diga algo parecido, la app usa la acción aprendida (comparación por palabras y sonido, como los contactos).
  Con «Deshacer» o «olvida esto», el ejemplo se borra.
- **A3 Reentrenar fuera (P95-b):** exportar el diario anonimizado a `APK IA/datasets/` (opcional) para el LoRA; nueva versión del modelo
  cada cierto tiempo, medida con `scripts/eval-ordenes.ts` antes de publicarla.
- **A4 Autoevaluación:** informe semanal en Diagnóstico con tendencia por compilación: órdenes entendidas a la primera, tasa de «Deshacer»
  y de repetir, tiempo hasta la primera palabra, tok/s, calor, cierres de Android, aciertos del dictado. Compara con la semana anterior.
- **A5 Ajuste automático acotado:** con esos datos, la app prueba y se queda con lo que mejor va dentro de límites seguros (núcleos,
  contexto, modelo de dictado, silencio para cortar la voz). Cada cambio queda anotado y se puede deshacer.
**Fuentes externas de frases del propio usuario (descarga manual, él mismo):** export de ChatGPT (Ajustes → Controles de datos →
Exportar), Google Takeout («Mi actividad» → Asistente / Actividad de voz y audio, si estaban activadas), y Huawei (cuenta Huawei → Privacidad
→ solicitar copia de datos; no está claro que incluya lo dicho a Celia). Lo dicho a PyroHorns no pasa por Google ni Huawei (whisper local).
**Decisiones para el usuario (de la más libre a la más protegida):**
1. Diario: **(a)** guardar todas las frases; **(b)** solo las órdenes; **(c)** solo las órdenes y borrarlas a los 30 días.
2. Memoria de ejemplos (A2): **(a)** se aplica sola; **(b)** la primera vez pregunta «¿querías decir…?».
3. Ajuste automático (A5): **(a)** sí; **(b)** solo propone y el usuario acepta; **(c)** no.
4. Exportar para reentrenar (A3): **(a)** automático a `APK IA/datasets/`; **(b)** con un botón; **(c)** nunca.

### Decisiones del 2026-12-05 (el usuario aprobó todas las recomendaciones de una vez)
1. **P95-b (LoRA):** base **LFM3 1.7B**; entrenamiento en **Kaggle** (el usuario inicia sesión). F27-2 queda absorbida: MASSIVE pasa a datos de entrenamiento.
2. **P96:** diario **solo de órdenes** (b); memoria de ejemplos que **pregunta la primera vez** (b); ajuste automático que **propone y el
   usuario acepta** (b); exportar para reentrenar **con un botón** (b).
3. **M6-3…5:** esperar a la casilla 110 (mismo motor).
4. **Orden:** M6-3/5 → LoRA → VPN (P94) → generar imágenes (P85). Mientras M6 espera: P70, P96, preparación del LoRA.
5. **P17:** piezas **1 (carga en bloques) + 3 (procesar mientras se escribe)** primero; la pieza 2 (memoria de la conversación en disco), **cifrada**.
6. **P70:** sí, Ajustes → «Segundo plano» con atajos y aviso la primera vez.
7. **Fonética de contactos:** sí, ampliarla.
8. **Abrir páginas de resultados:** solo si la pregunta lo pide (b).
9. **Menos pruebas a mano:** sí, casillas de pantalla 11, 29, 32, 45, 46 automáticas.
10. **Ingreso por voz de Android:** en F5. 11. **P22 (SSH, VNC, KDE Connect):** en F5, con la VPN.
12. **P1–P8:** cerradas (hechas o superadas por el vidrio B/D, los iconos 3D y el orbe). **P9, P10, P11 (F6) y P12 (F5)** siguen.

### P97–P98 (2026-12-05, «termina todos los puntos»)
- **P97:** fonética de contactos («gn/ny» = «ñ»; lo demás ya lo hacía: «Ramire», «Dasa», «Himena»); leer la página del primer resultado
  solo si la pregunta lo pide (`src/lib/search/page.ts`); casillas 11, 29, 32, 45 y 46 automáticas (accesibilidad: leer la pantalla,
  escribir y tocar, solo dentro de PyroHorns; el servicio pide ahora «gestos»).
- **P17, evaluada:** la pieza 1 (carga en bloques) **ya existía** (`readAhead`; medido 2705 MiB en 1,1 s ≈ 2,5 GB/s). La pieza 3 (procesar
  mientras se escribe) **no se hace**: LFM3 es híbrido y no puede retroceder tokens en su memoria, así que preprocesar un mensaje a medias
  obliga a rehacerlo todo al enviar (más lento y más calor); en Qwen/Nemotron ahorraría ≈ 1 s por mensaje. La pieza 2 (memoria en disco,
  cifrada) queda para después del LoRA.
- **P98:** el bloque de acción admite `llamar` (nombre): así un modelo (y el LoRA de P95-b) puede arreglar llamadas mal oídas. Pedir una
  llamada activa ya las instrucciones del asistente.

### P85 — Generar imágenes: hecho (2026-12-05, sin probar)
- stable-diffusion.cpp fijado en `2759cb05` (API nueva por claves; `docs/guides/c_api.md` de ese commit) con su ggml `5db9ef67`, en
  `libpyrohorns_sd.so` aparte (símbolos ocultos, solo variante dotprod+fp16). Fuera ~140 MB de vocabularios que SD 1.5 no usa.
- SD 1.5 Q4_0 (1,57 GB, SHA-256 verificado) en Modelos → «Generar imágenes». En el chat: «dibuja…», «genera una imagen de…», «@imagen».
  El modelo del chat se libera antes; 512 px, 20 pasos, euler_a; progreso en el mensaje; «Detener» corta; 3 núcleos con calor.
  La descripción se pasa al inglés con el modelo del chat solo si ya estaba cargado.

### PWA descartada (decisión del usuario, 2026-12-05)
- Se quita `pages.yml` (ya no se publica el visor web en GitHub Pages); todo el foco en el APK. El código conserva los equivalentes
  web (`index.web.ts`) solo para las pruebas y la comprobación de tipos. El sitio publicado se borró el 2026-12-05 (GitHub Pages desactivado; la dirección da 404).
- **P9/P10 (2026-12-05):** el chat vacío avisa si falta el modelo del modo y deja descargarlo ahí; botón Enviar con 48 dp de zona táctil;
  etiquetas para el lector de pantalla en ideas, menú lateral, filas de ajustes y chips.
- **P85 (a+b+c), decidido el 2026-12-06** tras la primera imagen (23 min, «calidad pésima»: descripción en español, SD 1.5 Q4_0, 20 pasos
  con 3 núcleos por calor): (a) traducir siempre al inglés con el modelo del chat; (b) DreamShaper 8 LCM; (c) LCM-LoRA para SD 1.5
  (6 pasos, muestreador `lcm`, CFG 1,5). «Prueba de imágenes» en la Autoprueba: misma petición a cada perfil, uno tras otro.
- Arreglo: la 68 (fluidez) ya no cuenta la pantalla de la Autoprueba (sus tirones no son de la app).

### P85 — Uso de las imágenes (pedido del usuario, 2026-12-06)
- **Dónde verlas:** quedaban solo en la carpeta privada de la app. Ahora cada imagen del chat se copia a la galería (Imágenes/PyroHorns),
  y al tocarla se ve grande, con «Guardar en galería» y «Compartir». Las de la «Prueba de imágenes» siguen en `diagnosticos`.
- **Elegir generador:** siempre se usaba el mejor instalado. Ahora «Dibujar con:» junto a «@dibuja» y en Modelos → «Generar imágenes».
- **«@dibuja»** en el menú «@». «Créame una imagen pequeña de…» ya se reconoce (el adjetivo la mandaba al modelo de texto) y la respuesta
  fija «No crea imágenes todavía» estaba obsoleta.
- **Complementos de visión:** se descargan dentro de la app con progreso y huella (antes abrían el navegador). Nemotron Bolt con el de
  Gemma 4 se puede elegir para mirar fotos: **sin comprobar** que funcione.
- **Velocidad: decidida la opción (b)** (2026-12-06): CFG 1,0 en los perfiles LCM (una pasada por paso; comprobado en el código que no
  codifica el texto negativo) y TAESD (MIT, 9,8 MB, `taesd-sd15.safetensors`) como decodificador final si está instalado. SD 1.5 de
  20 pasos queda igual, de referencia. Antes: 442 s. Sin medir en el móvil.

### Pendiente de proponer (visto el 2026-12-06 en el móvil; no se programa antes del 08)
- Alias de contactos: el usuario intentó decir que «mamá» es un contacto guardado con otro nombre; la app no lo aprende y el modelo
  respondió que no tiene acceso a los contactos.

### P99 — Autoprueba guiada (decidido el 2026-12-06, «todo lo recomendado»)
- Orden: «★ Pendientes» (prioritarias, nunca marcadas y fallidas) arriba; grupos; «Ya marcadas antes» (✓ de otra compilación) al final.
- Guía: anillo de fuego sobre lo que hay que tocar (los «…» del texto de cada casilla, buscados por accesibilidad), con «Siguiente» y
  «Terminar»; avanza solo cuando aparece el botón del paso siguiente. También enseña lo que toca la Autoprueba automática.
- Frase de prueba única (y favoritas): «Ir a probar» la deja escrita en el chat; en las casillas de voz se muestra para decirla.

### Depuración del 2026-12-06 (a petición: «depura y optimiza ante posibles fallos»)
- **Copia de seguridad:** `files/imagenes/` (imágenes generadas) queda fuera de la copia en la nube: con unas 60 se pasaba de los 25 MB y
  Android no habría hecho ninguna copia (base cifrada incluida).
- **Ideas del día:** la petición a Hacker News tiene tiempo límite de 8 s.
- **VPN:** pide el permiso de notificaciones (Android 13+) al conectar; sin él no se ve la notificación ni el aviso si se cae.
- **Kaggle/LoRA:** `train.py` y `eval.py` adaptados a la `transformers` actual (`warmup_steps`, `apply_chat_template` devuelve un diccionario,
  `dtype`); LFM3 sin `kernels` descargables.
- Medido en la última sesión: LFM3 12 tok/s de mediana (mín 0,85 con calor), 26 de 30 mensajes van al modelo y no a la planilla.

### Autoprueba eliminada (decidido por el usuario, 2026-12-07)
- Se quita de la app la Autoprueba y todo lo que solo servía para ella. Verifica el agente; el usuario prueba usando la app y avisa de
  errores. Anula P38/P39/P99, la regla de casillas del 2026-12-02 y el límite de 1 semana (M3-c). Se conserva el control de accesibilidad
  para confirmar alarmas (P56), ahora en Ajustes.

### Stable Diffusion 1.5 quitado (decidido por el usuario, 2026-12-07)
- Fuera de la app el modelo SD 1.5, su LCM-LoRA y las dos opciones de dibujo (20 pasos: 853–1597 s en el móvil). Queda DreamShaper 8 LCM
  (6 pasos) como único generador. Anula esa parte de P85.

### P100 — Modelo grande del video: Qwen4-35B-A3B (analizado el 2026-12-08; sin implementar)
- **Método:** cuantización UD-IQ2_XXS (Unsloth) y la tabla «engram» (20,5 G valores) en un segundo GGUF que se lee del disco a demanda.
  Archivos: 11,88 GB + 11,52 GB (mínimo, UD-IQ1_S: 9,75 + 11,52). Apache-2.0. El motor vendorizado ya conoce `qwen4exp`.
- **Teléfono:** 11,6 GB en total y 4–6 libres: los pesos no caben, habría que releerlos del almacenamiento en cada respuesta. Estimación
  **sin medir**: 0,2–1,5 tok/s (LFM3: mediana 12). Pendiente de decisión: medirlo en el PRoot (descarga de 23 GB).
- La otra idea del video (agente «Pi»: 4 herramientas e instrucción corta) acelera el primer token; PyroHorns ya usa una instrucción corta.

### Pedido del 2026-12-08: cerrar los pendientes, cuidando la velocidad
Requisito en todo lo que se programe: velocidad adecuada; no afirmar que algo acelera sin medirlo.
1. Hecho: más generadores de imágenes (descarga en la app, elección desde «@»); alias de contactos.
2. Sigue (sin nada del usuario): compactado del contexto y tokenizador real (M6) · dictado de nombres largos de contacto · fórmulas `$…$` ·
   quitar el código nativo que solo usaba la Autoprueba.
3. Necesita decisión: modos de agente (F3), RAG (F4), Linux y ventana flotante (F5), automatización y GitHub (F6); F-Droid.
4. Necesita algo del usuario: cuentas de desarrollador (nubes), sesión de Kaggle y export de ChatGPT (LoRA), cuenta de Google (Antigravity).

### P101 — v1 completa (alcance B, elegido el 2026-12-08). Plan por etapas; cada una cierra con APK
Requisito en todas: velocidad (medir antes de afirmar). S1–S19 ya decididas; no se añade ninguna.
1. **Modos** (F3-a): instrucción corta propia por modo (≤ ~150 tokens, entra en lo que el motor reutiliza) · editar y reenviar ·
   resumen de chats largos al 80 % · S13 en Red Cyber. **PROPUESTA, espera visto bueno.**
2. **Herramientas y permisos** (F3-b): bucle con pocas vueltas (cada vuelta es otra pasada del modelo), 4 modos de permiso (S1), S15,
   enlaces `pyrohorns://` (S11), skills `SKILL.md`. Fiabilidad con modelos de 1,7B: a medir.
3. **Documentos** (F4): extraer PDF/DOCX/EPUB/HTML/TXT/MD, modelo de embeddings multilingüe (licencia a verificar), citas.
4. **Linux** (F5): terminal real, proot, paquetes con huellas (S12-C), distros, ventana flotante, «Enviar a la terminal».
5. **En línea** (F6): más proveedores (S5), automatizaciones (S2), clonar de GitHub. PWA descartada.
6. **Agentes CLI y Antigravity** (dependen de la 4; la memoria puede no alcanzar).
7. **Cierre:** nubes (cuentas del usuario), LoRA (Kaggle), M2, clave de v1 (PC), F-Droid.

**Etapa 1 aprobada («dale», 2026-12-08, opciones 1a y 2a) y programada:** instrucciones por modo (editables en Ajustes), editar y
reenviar (copia del chat; el original no se toca), resumen al 80 % en reposo con el modelo ya cargado (se cancela al escribir; esquema
v11) y S13. Con Qwen3 en el PRoot el resumen conserva lo central pero puede omitir detalles. Sin probar en el móvil.

**Etapa 2 aprobada («dale», 2026-12-08) y programada:** herramientas listar/leer/escribir (carpetas añadidas, SAF), notas, agenda e
internet; botón «Herramientas» (apagadas por defecto) con Solo plan, Preguntar, Aceptar ediciones y Acceso total (S1; en «Aceptar
ediciones» internet pregunta); máximo 3 vueltas; «Deshacer» al escribir; S15. Medido con Qwen3 en el PRoot: 11/11 casos (el primer
formato dio 7/11); LFM3 sin medir. **Sin hacer de la etapa 2:** enlaces `pyrohorns://` (S11) y skills `SKILL.md`. Sin probar en el móvil.

**Etapa 3 — propuesta (2026-12-08, espera visto bueno):** adjuntar un documento al chat y biblioteca «Mis documentos»; TXT, MD, HTML,
DOCX y EPUB sin dependencias nuevas, PDF con PdfBox-Android 2.0.27.0 (Apache-2.0, +3,3 MB). Búsqueda: (a) por palabras con FTS5, ya
incluido (recomendada), o (b) por significado con un modelo de embeddings. Respuestas citando el archivo. PDF escaneados: fuera.

**Etapa 3 aprobada (opción b, 2026-12-08) y programada:** «Mis documentos» (TXT/MD/HTML/DOCX/EPUB/PDF), búsqueda por significado con
Granite Embedding 278M multilingüe Q4_K_M (Apache-2.0, 219 MB; medido en el PRoot 12/12 en español, MiniLM 10/12, e5 no carga; umbral
0,54 medido), 3 fragmentos por pregunta, citas y botón «Documentos». Núcleo C++ (`embed.h`) probado en el PRoot con el motor vendorizado.
Sin probar en el móvil: lectura de PDF y DOCX (código de Android).

**Etapa 4 — propuesta (2026-12-08, espera visto bueno).** Entregas con APK: 4a Alpine y terminal real (proot en `jniLibs`, ya
extraídas; minirootfs 3.25.0 aarch64, 4 MB, huella fijada S12-C; `terminal-emulator`/`terminal-view` Apache-2.0) · 4b herramienta
«ejecutar» del agente (S1) y «Enviar a la terminal» · 4c Termux (`pkg`, S14) y distros Debian/Ubuntu · 4d ventana flotante. Opción a
(recomendada): este orden; b: Termux primero. Linux solo puede ver rutas reales: su carpeta de trabajo, o /sdcard con «Todo el
almacenamiento» (S3); las carpetas del selector (SAF) no. Revisar F-Droid (descarga de binarios) antes de publicar allí.

**Etapa 4 aprobada (opción a, 2026-12-08). 4a programada:** proot de Termux en `modules/pyrohorns-llama/proot/` (renombrado
`libtalloc.so.2` → `libtalloc.so`), Alpine 3.25.0 con huella fijada, módulo `PyroHornsTerminal` (terminal de Termux v0.118.3), pantalla
«Terminal Alpine». El arranque de proot **no se puede probar en el PRoot**: se ve en el móvil.

**4a comprobada en el móvil (captura del usuario, 2026-12-08):** Alpine arranca, `apk add` funciona, Python 3.14.10.
**4b programada:** herramienta «ejecutar» (solo con Linux instalado; 120 s, final de la salida), en «Aceptar ediciones» sin /sdcard
(S1), `workspace` como primera carpeta de las herramientas de archivos, «Enviar a la terminal» (sin Intro). Con Qwen3: 14/15 casos; el
fallo (ejecutar cuando se pedía explicar) se ataja en código (`asksHow`: espera el toque). Sin probar en el móvil.

**4b corregida (2026-12-08, capturas del usuario):** estaban las herramientas apagadas y el modelo fingió ejecutar; y con las
instrucciones completas de la app Qwen3 **tampoco** pide la herramienta (reproducido en el PRoot; las medidas 11/11 y 14/15 se
hicieron con una instrucción más corta: no son representativas). Ahora las órdenes claras las hace la app: «crea X.py…» guarda el
código de la respuesta; «ejecútalo» lo corre y muestra la salida real; apagadas, ofrece encenderlas. Las herramientas que pida el
modelo por su cuenta siguen, pero no son fiables con modelos de 1,7B.

**2026-12-08, informe 14:11 y captura:** 4b comprobada en el móvil (crear y ejecutar `saludo.py`, salida real). Cierre `LOW_MEMORY` a
las 13:22 mirando una imagen con Qwen3-VL **Q6** (RAM 5,3 GB): la regla no contaba el complemento de visión. Estimación corregida
(5,21 GiB frente a 5,18 medidos) y se registra `vision memoria`. No garantiza que no se cierre si otras apps piden memoria a la vez.

**4c programada (2026-12-08):** Termux (bootstrap 2026.12.06, sin `-0` porque `pkg` no corre como root; proot enlaza su ruta
`/data/data/com.termux/files`), Debian 13 slim y Ubuntu 26.04.1, huellas verificadas al fijarlas; pestañas en «Termux»; `workspace`
compartido. El agente sigue usando Alpine. Sin probar: el arranque solo se ve en el móvil (Termux es la parte más incierta).

**4c en el móvil (capturas, 2026-12-08):** Debian y Ubuntu funcionan. Termux: `apt` no enlazaba (`__hash_memory`) porque heredaba
`LD_LIBRARY_PATH` de proot con la `libc++_shared.so` de la app (comprobado con `llvm-readelf`: la de Termux tiene el símbolo, la de la
app no). Arreglo: `LD_LIBRARY_PATH` apunta a una carpeta con solo `libtalloc.so` y `libandroid-shmem.so`. Sin probar en el móvil.

**4d programada (2026-12-08):** «Flotar» en la terminal abre la misma sesión en una ventana sobre otras apps (`SYSTEM_ALERT_WINDOW`,
se pide la primera vez): arrastrar, reducir, agrandar, cerrar sin cortar lo que corre. Sin probar. Con esto la etapa 4 queda programada.

**Etapa 5 iniciada (2026-12-08):** modelos en la nube como agente (20 vueltas, 16 000 letras por resultado); botón «Claude Code» en
Debian/Ubuntu (repositorio apt firmado, huella de la clave fijada, S12-C; es adelanto de la etapa 6). Correcciones: «@dibuja naruto»
devolvía el ejemplo del traductor; no se generan imágenes sexuales de menores (ni sexuales con el estilo anime) y el anime pide siempre
adulto y vestido. GitHub: `git clone` ya funciona en la terminal y con «ejecutar». **Automatizaciones: propuesta, espera visto bueno.**

**«Taller» — propuesta (2026-12-08, espera visto bueno):** apartado propio para programar como en and-code, separado del chat general:
proyectos (carpetas/repos), conversaciones propias y Claude Code como agente. Opción b (recomendada primero): lista de proyectos que
abre Claude Code en su terminal y retoma la sesión; opción a: además, chat propio con tarjetas de herramientas y permisos
(`claude -p --output-format stream-json`). Requisito previo sin comprobar: que Claude Code arranque en el Debian de la app.

**Etapa 5, automatizaciones (opción a, 2026-12-08), programadas:** Ajustes → «Tareas programadas» (hora, lunes a viernes, internet,
herramientas por tarea S2; esquema v14); aviso con `setAndAllowWhileIdle` (se repone al reiniciar o actualizar), corre al tocarlo con
una marca propia; la conversación queda sin permisos. **Repositorios de and-code:** 36, empaquetados en `APK IA/repos-and-code/`
(3,1 GB; enlaces `.l2s` de PRoot materializados; 6 verificados con `git fsck`), botón «Mis repos» en la terminal. Sin probar en el móvil.

**«Taller», ampliación (2026-12-08, pregunta del usuario):** selectores de agente (Claude Code, Codex, OpenCode; Antigravity al final),
modelo, nivel de acceso (los 4 de S1 → `--permission-mode`) y nivel de pensamiento (`--effort`: low…max), como and-code. Cada CLI con
huella fijada antes de ofrecer su botón (S12-C). Respaldo local fijo propuesto: Qwen3 1.7B (código) / LFM3 (conversación); ninguno
sirve como agente. Terminal: cabecera de una línea y barra fija en dos filas (compilación 355).

**Taller aprobado (a y b, 2026-12-08). Parte b programada:** pantalla «Taller (programar)»: proyectos con git (teléfono y `workspace`),
acceso (4 niveles), modelo y pensamiento (`--permission-mode`, `--model`, `--effort`), una sesión de Debian por proyecto que retoma la
conversación (`--continue`). Parte a (chat con tarjetas y aprobaciones) pendiente. Sin probar en el móvil.

**2026-12-08:** Ubuntu quitado (se borran sus archivos al abrir la app; el borrado de sistemas ya no sigue enlaces simbólicos).
**Taller parte a programada:** chat por proyecto con Claude Code (`-p`, `stream-json`, `--permission-prompt-tool stdio`; protocolo de
aprobación comprobado con la CLI), tarjetas, Permitir/No, S15, retomar sesión. **Kit** de herramientas (Debian y Termux, solo repos
oficiales; fuera las que exigen root). Sin probar en el móvil.

**Modelos locales como agente (medido en el PRoot, 8 órdenes de un solo paso, instrucciones completas):** Qwen3-VL 4B 7/8 (8 s),
Nemotron Bolt 7/8 (13 s), Qwen3 1.7B 5/8 (3 s), Nemotron3 Nano 4B 5/8 (23 s), Phi-3.5 3/8; Qwen3.5 4B Draft no carga; LFM3 sin medir.
Varios pasos seguidos, sin medir.

**2026-12-08:** Termux quitado (pedido del usuario); quedan Alpine (agente del chat) y Debian (terminal, Taller, kit).

**Medición completa como agente (2026-12-08, 8 órdenes de un paso):** 7/8: Qwen3 1.7B abliterated (4 s), Qwen3-VL 4B Q4 (8 s) y Q6
(10 s), Nemotron Bolt sin filtros (13 s), CyberSecQwen 4B (16 s), Cosmos3 Nano VLM (16 s). 6/8: Nemotron3 Nano 4B sin filtros. 5/8:
Qwen3 1.7B, Nano 4B, Bolt original. 4/8 o menos: LFM3 (3 y 4), MiniCPM-V (2–4), Phi-3.5, Qwen3.5 drafts, Dory, Llama Nemotron 8B.
Sin medir tareas de varios pasos. Propuesto: Qwen3 1.7B abliterated como modelo local de Programación (espera visto bueno).

**Aprobado («si», 2026-12-08):** el modo Programación usa Qwen3 1.7B sin restricciones (Construcción y Depuración siguen con Qwen3).

**Aprobado (2026-12-08, «2-C»):** (a) bibliotecas en «Mis documentos»: varios archivos o carpetas, continuar y releer solo lo
cambiado, exportar, y cargar una ya hecha (de la app, o JSON/JSONL de otro programa, que se recalcula). (b) Taller como and-code:
clonar desde GitHub (con `gh` de Debian; el usuario inicia sesión), nuevo proyecto, importar carpeta, elegir carpeta existente,
traer los repos de and-code y subir a GitHub (repositorio privado si no existe).

**Diseño A aprobado e implementado (2026-12-09, «implementa A y sigue»):** menú que sube desde abajo, «volver» y «menú» abajo,
cuadro de escribir en una fila («+» para imagen, dibujar, documentos y herramientas), Ajustes en 6 grupos (fuera los 3 «pronto») y
Taller con proyectos primero. Etapa 2 completada: S11 (los enlaces `pyrohorns://` solo escriben en el cuadro) y `SKILL.md` por modo.
Etapa 6 (parte): Codex 0.175.0 y OpenCode 2.4.6 con huella fijada (S12-C), en la terminal del proyecto. Quedan Antigravity y la
etapa 7.

**3D «tipo Blender» — propuesta (2026-12-09, espera elección):** (A) el modelo escribe OpenSCAD y se genera STL + vista en el Debian
de la app, sin modelo nuevo (recomendada; calidad con 1,7B sin medir); (B) Blender en Debian con scripts `bpy` (pesado; mejor con
Claude Code); (C) foto → malla con TripoSR (MIT, 2024, ≈ 1,7 GB; habría que portarlo, memoria sin medir). BlenderLLM 7B (Apache-2.0,
GGUF ≥ 4,25 GB) no cabe. No se encontró un modelo de 2026 ultraligero.

**Antigravity integrado (2026-12-09, el usuario ya entró con su cuenta en la web):** `agy` 1.5.27 arm64 con huella fijada (S12-C),
en la terminal del Taller y en `--mode plan` (P59, 2c). Sin probar en el Debian del móvil (AG-0 sigue pendiente).

**Notas tipo Obsidian / Notion — propuesta (2026-12-09, espera elección):** (A) etiquetas, carpetas, mapa de enlaces, nota diaria y
plantillas sobre las notas cifradas, con importar y exportar bóvedas de Obsidian (recomendada); (B) trabajar directo sobre una carpeta
`.md` del teléfono (compatible con Obsidian en vivo; esas notas quedan sin cifrar); (C) estilo Notion: páginas dentro de páginas,
tablas y tablero. Se pueden combinar.

**PDF escaneados (2026-12-09, «dale»):** reconocimiento de texto con Tesseract4Android 4.9.0 (Apache-2.0, JitPack) y el idioma español
ligero (`tessdata_fast`, commit y huella fijados, 2,3 MB, descarga única en Mis documentos). Se activa solo con los PDF sin texto o
demasiado grandes para el lector normal; página a página (200 ppp), omite las de confianza < 40 y avisa. Medido en una página
deteriorada: ligero 308/310 palabras, pesado (13,6 MB) 183/310; ≈ 2–3 s por página aquí. Sin probar en el móvil ni con PDF reales.

**Asistente «Crear biblioteca» (2026-12-09, pedido del usuario):** pantalla propia dentro de Mis documentos, en 4 pasos: nombre → fuentes
(archivos y carpetas, varias veces) → revisión (conteo por tipo, MB, modelos que faltan) → creación con avance, detener y continuar, y una
prueba con preguntas que muestra los fragmentos con su parecido. Verificado el reconocimiento: el APK trae las librerías necesarias
(OpenMP incluido) y un PDF de solo imagen dio 308 y 310 de 310 palabras con el dibujado a 200 ppp; falta ver el dibujado de Android.

**Bloque del 2026-12-09 (pedido del usuario), programado y sin probar en el móvil:** (1) aviso global de progreso (barra y porcentaje) en
toda descarga: modelos, voz de dictado, reconocimiento de texto y Linux; (2) selector clásico de Android (`expo-document-picker`, MIT)
para todos los archivos pequeños, así aparecen Google Drive y los gestores de archivos de otras apps; los GGUF y las carpetas siguen con
el selector del sistema; (3) Taller: adjuntar archivos, imágenes y fotos (`expo-image-picker`, MIT), que se copian a
`.pyrohorns/adjuntos/` del proyecto, y vista previa dentro de la app (`react-native-webview`, MIT) con aviso cuando el agente levanta un
servidor. Para la vista previa, Android permite http solo hacia 127.0.0.1 y localhost.

**Propuesta del 2026-12-09 (espera visto bueno del usuario; orden sugerido):**
1. **Nubes con rclone** (MIT, v1.76.0 arm64, huella `ee169016…`, S12-C) en Debian: iniciar sesión una vez (Google Drive y otras); pantalla
   «Nubes» para ver carpetas y «Traer a una biblioteca». El selector clásico (ya hecho) cubre elegir archivos sueltos de Drive.
2. **Estudio** (apartado nuevo, estilo NotebookLM): cuaderno = biblioteca; resumen, guía de estudio, tarjetas con repaso espaciado,
   cuestionarios, glosario y audio con la voz propia; todo con el modelo local. SurfSense, open-notebook, notex y NotebookLM-Lite son
   servidores con base de datos: no corren dentro del teléfono; se toman como referencia de funciones (Apache-2.0 / MIT; pendiente leerlos).
   Contenido: generative-ai-for-beginners y AI-For-Beginners (MIT), coding-interview-university (CC-BY-SA-4.0, con atribución), app-ideas (MIT).
   Solo enlazar, sin copiar: YDKJS, awesome-design-patterns, system-design-interview, realworld, awesome-sysadmin (licencia ausente o sin
   verificar). Datos grandes fuera del repo, con huella y atribución.
3. **Ruta de Ciberseguridad** (carrera): malla por módulos con lecciones, laboratorios en Debian y tarjetas/cuestionarios; fuentes de
   licencia abierta (OWASP, NIST, MITRE) verificadas una a una. Falta saber su universidad o malla.
4. **Notas tipo Obsidian y Notion**: etiquetas, carpetas, mapa de enlaces, nota diaria, plantillas, importar/exportar bóvedas, y páginas
   con tablas y tablero.
5. **Calendario propio**: eventos locales con importar/exportar `.ics`, suscripción por enlace y CalDAV (Google, Outlook…), y abrirse como
   calendario predeterminado para archivos `.ics`.

**Chat del Taller (2026-12-09, pedido del usuario):** botón «Opciones» para cambiar sobre la marcha agente, acceso, modelo y pensamiento
(el proceso se reabre con lo nuevo y retoma la conversación; si está trabajando, se aplica al terminar); otros agentes abren la
terminal del proyecto. Micrófono: dictado sin conexión con whisper (el mismo del chat) que entra en el cuadro para revisarlo. Enviar un
archivo de audio para transcribirlo no está hecho. Sin probar en el móvil.

**Lupa en todos los chats (2026-12-09, pedido del usuario):** buscar texto dentro de la conversación (sin distinguir mayúsculas ni tildes),
con «2 de 3», flechas que saltan entre coincidencias y borde de fuego en el mensaje encontrado; en los chats con modelos y en el del
Taller. Sin probar en el móvil. **Orden visual A+ propuesto** (`APK IA/mockups/navegacion/v2.html`, espera elección): menú en 4 grupos
(Trabajar, Estudiar, Organizar, Sistema), Terminal en un solo icono y lo aún no hecho marcado «pronto».

**Qué se hizo con los enlaces del usuario del 2026-12-09:** usados para auditar (no integrados): TruffleHog (AGPL, solo herramienta) y
Trivy; usada y no integrada: floorplan. Copiadas a `APK IA/habilidades/`: no-ai-slop e i-have-adhd (para importar como habilidades).
Ya integrados antes: Codex, OpenCode y Antigravity (terminal del Taller). Sin integrar aún: los 4 repositorios de estudio y los 10 de
aprendizaje (solo revisados: licencias y plan arriba), rclone (propuesto), MobSF, APKHunt, Strix y el resto.

**Bloque del 2026-12-09 (tarde), programado y sin probar en el móvil:**
- **Orden visual A+ aprobado** («1. sí, 2. sí»): menú en 4 grupos (Trabajar, Estudiar, Organizar, Sistema), Terminal en un solo icono
  (Debian o Alpine al tocarlo) y lo aún no hecho como «pronto». La lupa del chat va en la barra de abajo, junto a Menú y Nueva; en el
  Taller queda arriba.
- **Lista de espera** en todos los chats: lo que se escribe mientras el agente trabaja queda en orden y sale solo al terminar; se edita o
  se quita antes de salir; «Detener» la pone en pausa hasta «Reanudar».
- **Bibliotecas a elegir** al preguntar: todas, una o varias (en el «+»); la búsqueda solo mira esas.
- **Auditoría** (menú → Trabajar): TruffleHog, Trivy y Floorplan se bajan al Debian de la app (versión y huella fijadas, S12-C) y se
  usan sobre cualquier proyecto. Ninguna viaja en el APK.
- **Gestor de archivos:** File Manager Plus (Alpha Inventor) sale en el selector clásico de Android; el sistema no deja fijarlo por código:
  se marca «Siempre» al elegirlo.

**Ruta de Ciberseguridad — malla del usuario (Iplacex, Ingeniería en Ciberseguridad, 20 bimestres; va en el 5.º):** el bimestre 5 trae
Conmutación de Redes (examen supervisado), Tecnología de la Información e Inglés Básico II. Siguientes: B6 Seguridad de Redes (examen) y
Redes Inalámbricas; B7 Taller de Programación y Seguridad y Hardening de SO; B8 Seguridad en Base de Datos (examen) y Virtualización (examen);
B9 Taller de Ciberseguridad (examen), Ética y Responsabilidad; B10 Emprendimiento y Proyecto de Titulación. Años 3 y 4: Arquitectura Cloud,
Redes WAN, Seguridad de Redes Inalámbricas, CCNA Security, IoT, IA, Programación Segura, Criptografía y Análisis de Vulnerabilidades,
Análisis Forense y Pentesting, CyberOps, Ethical Hacking, Seguridad en Aplicaciones Web, Normas y Legislación, gestión de proyectos. La
sección «Ciberseguridad» seguiría esta malla: un cuaderno por asignatura, empezando por el bimestre en curso, con material de licencia
abierta verificado (nada de contenido de Iplacex ni de Cisco sin permiso).

**Apartado «Idiomas» (2026-12-09, pedido del usuario):** inglés, chino, ruso, alemán y francés, para un hispanohablante de Chile. Menú →
Estudiar → Idiomas. Por idioma: **Hoy** (repaso espaciado SM-2 con «Otra vez/Difícil/Bien/Fácil», máx. 8 nuevas al día, recuerdo activo),
**Sonidos** (12 por idioma explicados desde el español de Chile —sin /θ/, «j» palatal ante e/i, «s» aspirada, «b»=«v»— con pares mínimos y voz),
**Frases** (14–15 con fonética, pinyin o transcripción y «lectura figurada» para un chileno), **Entonación** (ritmo y tonos) y tutor de IA.
Pronunciación: voz del teléfono (hay que tener instalada la del idioma) y calificación 0–5 palabra por palabra con Whisper multilingüe
(la idea de Mimora, MIT; el idioma ahora se pasa al motor; el dictado normal sigue en español). Contenido propio, no copiado de ningún
repositorio. De los cinco: las dos listas «awesome» (MIT y CC0) van como enlaces; Mimora (MIT) inspira la calificación; Dao (GPL-3.0,
mandarín con repaso espaciado) inspira el repaso; Mr-Russky no tiene licencia declarada y no se usa. Sin probar en el móvil; el contenido en
chino, ruso, alemán y francés conviene que lo revise alguien que hable el idioma.

**Repositorios vistos en capturas de Reels (2026-12-09, «Repos del futuro»), revisados:**
- **Hunyuan3D 2 / 2.1 (Tencent, foto → 3D):** licencia propia «Community License» que **excluye UE, Reino Unido y Corea del Sur** y exige
  avisos; además pide GPU CUDA (≥ 6 GB de VRAM). **No se integra** (licencia dudosa para la regla y no corre en el teléfono). Alternativa ya en la
  opción C de 3D (TripoSR, MIT).
- **ArduPilot (GPL-3.0, piloto automático de drones/aviones):** compatible en licencia, pero es firmware de 687 MB para controladoras de vuelo;
  sin relación con la app. Solo se menciona; no se integra.
- **Ghidra (NSA, Apache-2.0, 102 mil ★):** ingeniería inversa. Necesita Java, que no arranca en este PRoot ni en el Debian de la app (sin
  probar). Integrado como **enlace** en Ciberseguridad → Análisis Forense y Pentesting. Si el usuario quiere, alternativa ligera en Debian: radare2 (LGPL-3.0).
- **3Blue1Brown (canal) y Manim (MIT):** enlaces en Ciberseguridad → Inteligencia Artificial (y para el futuro Estudio). Manim sí correría en
  Debian (Python + ffmpeg + cairo; LaTeX es pesado): posible «explicar con animación», sin plan aprobado.

**Hecho el 2026-12-09 (noche), «procede con todo según la recomendación» (todo sin probar en el móvil):** imágenes en 4 pasos (opcional);
3D opción A (OpenSCAD en Debian); **Nubes** con rclone 1.76.0 (huella `ee169016…`; Drive, OneDrive, Dropbox; solo lectura de Drive opcional;
llave sin cifrar en Debian); notas opción C encima de A: tablero por etiquetas, subpáginas por título y tablas Markdown, sin cambiar el
formato guardado (compatibles con Obsidian). Estudio, notas A y calendario ya estaban programados.

**Tablets (2026-12-09, pedido del usuario: «responsiva, MatePad 11.5 S y muchas más»):** el reparto depende del tamaño de la ventana, no del
modelo del aparato (así vale también para pantalla dividida): ≥ 960 dp de ancho y ≥ 520 de alto → menú fijo; si no, la hoja de siempre.
Contenido máx. 840 dp; terminal sin tope. **Solo las tablets giran** (decidido por el usuario: lado corto ≥ 600 dp); los teléfonos, en vertical. Posible después si se pide: dos paneles (lista + detalle) en Notas y Taller.

**Cierre de huecos del plan (2026-12-09, «prosigue con todo»):** transcripción de archivos de audio (pendiente del chat del Taller) y
laboratorios en Debian de la ruta de Ciberseguridad (contenido propio; solo lo que PRoot permite: sin cortafuegos, redes virtuales ni
captura de paquetes). Siguen sin plan: radare2 (comprobar antes si Debian estable lo trae) y Manim.

**CalDAV (2026-12-09), corrección del punto 5:** el plan decía «CalDAV (Google, Outlook…)», y no es así: la API CalDAV de Google exige
OAuth 2.0 con un cliente registrado (developers.google.com/calendar/caldav/v2/guide) y Outlook.com/Microsoft 365 no habla CalDAV. Opciones
para crear y editar eventos de esas cuentas, **espera elección**: A) escribir en los calendarios que Android ya sincroniza (la app ya tiene
el permiso y el asistente ya escribe ahí; recomendada; en Huawei sin servicios de Google depende de qué app sincronice la cuenta);
B) CalDAV solo para Nextcloud, iCloud o Fastmail con contraseña de aplicación; C) API de Google Calendar con proyecto propio en Google
Cloud; D) quedarse con importar, exportar y suscripción `.ics`.

**Inglés según los videos del usuario (2026-12-10, pedido):** (1) sin voz sintética en inglés: se lee la pronunciación en letras del español
de Chile y el micrófono solo califica; (2) reglas de terminaciones; (3) rutina diaria de 3×10 min: palabras de canciones que escucha fuera
de la app (no se copian letras), oraciones corregidas y conversación por situaciones hablando. Se descartó pedir al modelo local que
explique errores o traduzca palabras sueltas (probado: falla); la corrección y la respuesta van en llamadas separadas. Los otros cuatro
idiomas conservan el audio.

**Calendario (2026-12-10, el usuario eligió A y D y quiere poder dejar solo este):** PyroHorns lee y escribe en el almacén de calendarios de
Android; la sincronización con cada cuenta la sigue haciendo la app de esa cuenta (si se desinstala, deja de sincronizar). El papel de app
de calendario es un interruptor, apagado de fábrica, para no duplicar iconos ni avisos sin pedirlo. No incluye invitados ni videollamadas.

**Material por asignatura (2026-12-10):** todo queda en el teléfono; la «unión» con los temas es por similitud de significado (Granite),
no texto inventado por un modelo. Formatos cifrados o antiguos se listan con la forma de convertirlos.

**Packet Tracer (2026-12-10, pedido del usuario: «me refería a los .pkt»):** se abren en el teléfono para estudiar (solo lectura). Método
documentado por pka2xml (BSD-2-Clause), código propio en TypeScript. De las actividades `.pka` se lee el enunciado y la primera red; la red
de respuesta (con la que Packet Tracer califica) queda fuera: si el usuario la quiere, es una decisión aparte. Antes de publicar en tiendas,
revisar la licencia de uso de Cisco (el formato es suyo).
**RETIRADO el 2026-12-27 por decisión del usuario** («8. B: quitarlo ya»): se borraron `lib/packet-tracer.ts` y su prueba, el aviso de pka2xml en
`THIRD_PARTY_NOTICES.md` y la rama «paquete» de Materia; los `.pkt/.pka/.pkz` ahora se listan como «sin leer» con el motivo. Lo ya convertido a texto
(`… (Packet Tracer).txt`) se conserva. Esto cierra el pendiente de la licencia de Cisco antes de F-Droid.

**Transmitir a la tele (2026-12-10, preguntado por el usuario, «como Castify»; espera elección):** A) botón que abre «Compartir pantalla
inalámbrica» de Android (muestra toda la app; mínimo trabajo; recomendado para empezar); B) enviar un archivo (video, audio, foto o imagen
generada) a una tele DLNA de la misma wifi, con código propio (descubrimiento SSDP, orden SOAP y un servidor local temporal; sin servicios de
Google); C) Chromecast: pide el SDK de Google Cast, que es cerrado, necesita servicios de Google (no los hay en este Huawei) y no cabe en una
app GPL para F-Droid. Detectar videos dentro de páginas web, como hace Castify, necesitaría además un navegador propio.

**Google Drive (2026-12-10):** rclone anuncia que su identificador compartido de Drive se retira durante 2026, sin fecha
(rclone.org/drive). Si deja de funcionar, habrá que pedir al usuario su propio identificador.

**Apartados del 2026-12-10 (pedido del usuario, «quiero a, b y c» y menú propio para cada cosa):** Transmitir (A+B+C; C se hizo con el
protocolo Cast propio, sin SDK de Google: corrige lo dicho arriba), Cuadernos, Supervivencia, Finanzas, Habilidades, Artefactos, Conectores y
Mi PC. Variante para Kubuntu: el mismo código compilado para x86_64 y usado en Waydroid, con el motor del PC por ADB o SSH (127.0.0.1, sin
abrir tráfico sin cifrar). No se integró código sin licencia (anthropics/claude-code, Offline-Survival-Project: solo enlace).

**Transmitir, fiabilidad (2026-12-10, pedido):** el archivo se sirve sin copiarlo; trozos también desde el final (índice de los `.mkv`);
cabeceras DLNA; se prueban los nombres de formato que declara cada tele y, si no lo abre, MKV/TS/3GP se pasan a MP4 sin recomprimir
(solo H.264/HEVC con AAC); pausa, salto y volumen; aviso en primer plano y wifi despierta; reconexión con Chromecast. Convertir audio
AC3/DTS o video antiguo (ffmpeg en el Linux de la app) no está: se decide si hace falta.

**Salud (2026-12-10, elegida A):** apartado `/salud` que lee el export automático de la base de Gadgetbridge (AGPL, app aparte: no se
copia ni enlaza código, solo se leen los datos del usuario) desde una carpeta elegida: pasos, distancia, sueño y fases, pulso y SpO2 de
relojes Huawei/Honor. La copia que se lee se borra al terminar; nada se guarda en la app ni pasa al chat. Los datos no llegan a Huawei
Health y las dos apps no se conectan al reloj a la vez.

**Texto en inglés siempre en español (2026-12-11, pedido; el usuario eligió A y C):** (1) Manual de Supervivencia: traducción hecha una vez y
guardada en el repo (sin modelo en el teléfono); el origen (ligi/SurvivalManual, GPL-3.0) no trae español. (2) A: «Ideas del día» desde
fuentes ya en español (por elegir; revisar licencia y RSS de cada una). (3) C: traductor pequeño sin conexión para lo que quede en inglés:
Opus-MT en→es (Helsinki-NLP, Apache-2.0, compatible con GPL-3.0). **Espera visto bueno del motor:** la app solo trae llama.cpp, whisper y
sherpa-onnx (voz), ninguno decodifica Marian. Opciones: a) módulo nativo con ONNX Runtime + SentencePiece (modelo ≈ 100–300 MB convertido
a ONNX; no se compila ni prueba en el móvil, solo en CI); b) CTranslate2 (más ligero, pero otra biblioteca nativa que empaquetar). Hay que
convertir el modelo y medir calidad antes de elegir.

**Idiomas: método «escuchar y luego hablar» con escenas (2026-12-11, pedido del usuario a partir de tres capturas de un video: Krashen
—entrada comprensible— y una app de escenas con un personaje 3D que habla y sugiere respuestas). PROPUESTA, espera visto bueno.** Al usuario le
sirve aprender practicando y viviéndolo, replicar lo que ve, competir y lo que le interesa. Ya existe: rutina de 30 min, situaciones para
conversar (`src/data/ingles.ts`), corrección por turno (`src/lib/rutina.ts`). Falta: (1) **Escenas**: la conversación como una escena
(café, aeropuerto, entrevista…) con personaje que habla en voz alta (voz de la app), primero **escuchar** y luego responder hablando; botones
«Sugerencias» (2 frases posibles), «Traducir» y «Repetir lento»; (2) **Retos y competencia**: puntos por escena, racha diaria, nivel y
metas semanales; el reto contra «tu récord» (sin cuentas ni internet); marcador solo en el teléfono; (3) **Intereses**: elegir temas (tecnología,
música, viajes) para que las escenas y las palabras sean de lo que le gusta; (4) **Misiones** con objetivo («pide una hamburguesa vegetariana
sin papas»), que se cumplen o no. Personaje: ilustración 2D animada con el orbe (un avatar 3D como el del video pesa y necesita motor propio;
no se propone ahora). Orden sugerido: 1 → 2 → 4 → 3. Medir antes con el modelo local si mantiene el hilo y la misión.

**Apartados «como la app original» (2026-12-12, pedido del usuario; PROPUESTA, espera visto bueno).** El usuario quiere que cada apartado
inspirado en una app tenga **todo lo que tiene la original** y se parezca mucho a ella. Primero **Finanzas = Tally**
(`IamAndelib/Tally-android`, **MIT**: se puede reutilizar su código citando la licencia y el aviso; compatible con GPL-3.0; es una app web
dentro de un WebView, así que su lógica en JS se puede adaptar casi directa). Hoy Finanzas tiene: anotar gasto/ingreso, categorías,
presupuestos por categoría, resumen del mes, correos del banco, asesor. **Falta de Tally:** (1) **cuentas** (banco, billetera, efectivo,
tarjeta de crédito…) cada una con saldo y moneda; (2) **transferencias** entre cuentas y **ajuste de saldo**; (3) **«pagado a / recibido de»**
con autocompletar y **cargos extra** (IVA, propina, comisión); (4) **historial** con filtros, búsqueda, archivar y selección múltiple;
(5) **resumen** por día, semana, mes y año con comparación y dona; (6) **préstamos y deudas** por persona (cuotas, vencimientos, pagos, perdonar);
(7) **patrimonio** (activos y pasivos por moneda); (8) **calculadora** en los montos, **ocultar saldos**, aviso de sobregiro, **deshacer**;
(9) **recordatorios** (revisión de saldos, anotar al final del día, vencimientos); (10) **respaldo JSON, CSV y copia automática diaria**;
(11) **widget** de la pantalla de inicio (módulo nativo; solo compila en CI); (12) tema por colores, tablet, vibración y varias monedas.
**Orden propuesto:** A cuentas+transferencias+ajustes → B historial/búsqueda/archivar → C resumen y dona → D préstamos y patrimonio →
E recordatorios+respaldos+CSV → F widget y detalles. **Decisiones que pide:** ¿varias monedas o solo pesos chilenos?; ¿el widget entra?;
¿se migran los movimientos actuales a una cuenta «Sin asignar»?
**Las demás apps:** misma regla, una por una y cada una con su lista de faltantes y su licencia: Cuadernos (NotebookLM, cerrado: solo ideas),
Transmitir (Castify, cerrado), Salud (Gadgetbridge, AGPL: solo leer datos), Supervivencia (Survival Manual, GPL-3.0), Idiomas/escenas
(app de escenas con personaje del video). Para cada una hace falta confirmar cuál es la app original exacta antes de listar funciones.

**Cuadernos = NotebookLM (2026-12-12, pedido «empieza con los cuadernos»; NotebookLM es de Google y cerrado: solo se toman ideas, sin código).**
Hoy: fuentes (añadir, encender/apagar, quitar), búsqueda con citas, 9 materiales de estudio, mazo de repaso, audio de un solo locutor.
**Falta de NotebookLM y se hace:** (1) **chat propio del cuaderno** con citas numeradas [1] que abren el fragmento, estilo y largo de la respuesta
configurables, historial y «guardar en notas»; (2) **resumen del cuaderno** con temas y preguntas sugeridas, y **guía de cada fuente**;
(3) **Notas del cuaderno** (guardar respuestas, convertir una nota en fuente); (4) **fuentes** nuevas: texto pegado y enlace web;
(5) **informes** (informe ejecutivo, artículo, tabla de datos, presentación), «pídele lo que quieras» y **audio a dos voces** (un diálogo
de dos presentadores, con enfoque y largo a elegir). **No se hace:** descubrir fuentes en la web, video, infografía, compartir el cuaderno,
unirse al audio en vivo y YouTube (necesitan nube o servicios cerrados).

**Cuadernos como SurfSense, open-notebook, better-vault e insights-lm (2026-12-12, pedido: estética y funcionamiento).** Licencias revisadas
(`gh api` y LICENSE): SurfSense **Apache-2.0**, open-notebook **MIT**, better-vault **MIT** (GitHub lo marca «NOASSERTION» por el formato del
archivo; el texto es MIT), insights-lm **MIT**: todas compatibles con GPL-3.0. Son aplicaciones web con servidor: no corren dentro del teléfono;
se rehace en TypeScript lo que sirve (ideas, flujos y textos de órdenes propios; si se copia texto, con aviso).
**Lo que aportan y se hace:** (better-vault) Estudio con opciones y **resultados guardados**, informe con fuentes, **cuestionario de opción
múltiple** con pista, explicación y puntaje, **tabla** con descarga CSV, **presentación** a pantalla completa con notas, exportar el cuaderno;
(open-notebook) **transformaciones** por fuente (resumen denso, ideas clave, citas…) guardadas como «ideas», **nivel de contexto por fuente**
(apagada / guía / completa), **podcast de 1 a 4 voces con perfiles**, citas que incluyen notas e ideas; (SurfSense) **añadir desde la web**
(buscar y elegir páginas) y **modo Web** en el chat; (insights-lm) estante con tarjetas, título y descripción del cuaderno, citas que saltan a
la fuente y barra de escribir fija abajo. **No se hace:** infografía por modelo de imágenes en la nube, pizarra, editar tus archivos Word/Excel,
conectores MCP, API REST, varios idiomas de la interfaz.

**Transmitir como PlayBridge y Nova (2026-12-12, pedido «video e imagen»).** Licencias: playbridge **MPL-2.0** (compatible con GPL-3.0; solo ideas
y protocolo estándar, código propio), aos-AVP/Nova **Apache-2.0**. Se hace: cola con varios archivos, fotos con pase automático, enlaces https y
listas M3U, calidades HLS, navegador con detección, historial con reanudar y favoritos. **No se hace:** las apps receptoras (Android TV, Apple TV,
escritorio) con emparejamiento por PIN, mando táctil, subtítulos externos, descargar HLS a MP4 (necesita ffmpeg), el reproductor propio de Nova
(códecs con ffmpeg) y examinar servidores SMB/UPnP. **Video en Cuadernos:** NotebookLM crea un video con imágenes generadas en la nube; aquí la
presentación se lee en voz alta y avanza sola. Un archivo de video (imágenes de cada diapositiva + voz unidas con ffmpeg en Debian) queda como opción
si se quiere, con voz propia y sin audio sincronizado por tiempo exacto.

**Agentes locales sin terminal: OpenCode y Antigravity en el chat (2026-12-15, pedido «aplica todo lo recomendado»; compila y las pruebas pasan, sin probar en el móvil).**
Se elige en el selector nuevo (**Seleccionar modelo y entorno de ejecución**: buscador, desplegable de entorno, Favoritos ⭐, Recientes y la lista por proveedor con su id técnico y el icono de razonamiento; «Conectar un proveedor» al pie).
- **OpenCode · Local:** se enciende su servidor oficial dentro de Debian (`opencode serve --hostname 127.0.0.1`), enlazado solo a localhost y con **contraseña aleatoria por arranque** (`OPENCODE_SERVER_PASSWORD`, solo en memoria; usuario `opencode`). Sus modelos se piden al servidor (`api/provider` y `api/model`) y se conversa por su API (`api/session`, `api/session/{id}/model`, `/prompt`, flujo de eventos `api/event`). Los modelos gratis no piden clave; las cuentas o claves de otras empresas se conectan desde el mismo selector (`api/integration/...`). El servidor se apaga solo al cerrar la app o con «Apagar el servidor» en Inicio de sesión.
- **Antigravity · Local:** `agy` se conduce sin terminal: PTY (`script` + `stty rows 24 cols 1000`) con variables de sesión remota (`SSH_CONNECTION`, `SSH_CLIENT`, `SSH_TTY`) para que guarde el token de Google en un archivo, `settings.json` reparado (`altScreenMode: "never"`, `toolPermission: "always-proceed"`), modelos reales con `agy models` y cada turno con `agy --output-format stream-json --conversation … --model … --effort … --mode plan --print …`. Un solo proceso de Antigravity a la vez (dos en PRoot se cuelgan). El chat conserva el id de conversación que imprime la CLI.
- **Memoria:** al usar uno de estos entornos se descarga el modelo GGUF cargado. El inicio de sesión con Google se hace en Ajustes → Inicio de sesión, que también instala las CLI comprobando su huella y enciende el servidor de OpenCode.
- **Antigravity sigue solo en modo planificar** (P59, 2c) en el chat principal; en el Taller decide el nivel de acceso (`--mode plan`, `accept-edits` o acceso total), con su `settings.json` ya preparado.

**Taller con los cuatro agentes en el chat (2026-12-15, pedido «igual que and-code: siempre desde el chat, sin terminal»; compila y las pruebas pasan, sin probar en el móvil).**
Al elegir agente ya no se abre la terminal: Claude Code, Codex, OpenCode y Antigravity responden en el mismo chat del Taller, con tarjetas de herramientas y permisos.
- **Claude Code:** como antes (proceso interactivo por proyecto, `--resume`).
- **Codex:** su servidor `codex app-server` (JSON-RPC por líneas) con un hilo por proyecto; los elementos se pintan como mensajes y tarjetas; los permisos se contestan en el chat (en «Solo plan» se rechazan, en «Acceso total» se aceptan solos); los modelos se piden con `model/list`.
- **OpenCode:** sesión por proyecto en el servidor local; los permisos salen como tarjetas para aceptar o rechazar; en «Solo plan» se pide su agente de planificación; las preguntas de formulario se cancelan (este chat no las muestra).
- **Antigravity:** un turno por mensaje (`agy --print`), con la conversación guardada por proyecto; las herramientas salen como tarjetas y el texto final sustituye a los pedazos.
- **Interfaz:** la pantalla del Taller abre siempre el chat; agente, acceso y modelo (de cada agente) se eligen allí; la terminal queda como botón extra.

**Pendiente de este bloque (2026-12-15, para retomarlo en otro agente).**
- **Probar en el móvil** (lo único que falta para darlo por cerrado): el selector nuevo (buscar, entorno, Favoritos, Recientes), «Conectar un proveedor» de OpenCode, encender el servidor y ver sus modelos, un turno por SSE, la entrada con Google (PTY y código), `agy models` y sus turnos, y en el Taller los cuatro agentes con sus permisos.
- **Decisión abierta:** los permisos de Antigravity quedaron en «solo planificar» (P59, 2c). En el Taller el nivel de acceso puede abrir más; en el chat principal sigue fijo en plan.
- **Límites conocidos (a propósito o por ahora):** el servidor de OpenCode y el de Codex viven mientras viva la app (se apagan al cerrarla, sin servicio en primer plano); los hilos de Codex no se guardan entre arranques; los formularios (preguntas) de OpenCode se cancelan en vez de mostrarse; un solo proceso de Antigravity a la vez (dos dentro de PRoot se cuelgan); los modelos de Codex y Antigravity necesitan la cuenta ya iniciada en Ajustes → Inicio de sesión.
- **Archivos:** `src/lib/local-agents.ts` (lecturas puras de agy, OpenCode y la pantalla de Google), `src/lib/workshop-agents.ts` (Codex/OpenCode/agy al chat del Taller), `src/lib/agy-local.ts`, `src/lib/opencode-local.ts`, `src/store/local-agents.ts`, `src/store/agent.ts`, `src/providers/local-agents.ts`, `src/components/agent-picker.tsx`, `src/app/inicio-sesion.tsx` y el Taller (`src/app/taller.tsx`, `src/app/taller-chat.tsx`); nativo: `PyroHornsAgy.kt`, `PyroHornsOpenCode.kt`, `PyroHornsAgent.kt` y `PyroHornsTerminal.kt` en `modules/pyrohorns-llama`.
- **Comprobado aquí:** `sh scripts/sync-build.sh` (tipos y 138 archivos de pruebas), bundle Android (`expo export`) y APK compilado en GitHub Actions (CI, Android y Escritorio en verde).

### P102 — «Pagos del mes» en Finanzas (pedido y aprobado el 2026-12-25, «procede con lo recomendado»)
Catastro de lo que se paga cada mes para tickearlo y ver qué falta; la sincronización del banco deja «por validar» lo que calza y la
lupa muestra lo obtenido. Decisiones (todas las recomendadas): nombre **Pagos del mes**; correo en la lupa **con su formato e imágenes de
internet solo al tocarlas** (como S10); adjuntos **bajados del correo al abrir la lupa**, con «Guardar copia» (nada extra guardado);
**mes del calendario**; **sin conector de Gmail por API** (sigue el IMAP con contraseña de aplicación: la API pide cliente OAuth atado a la
firma y, sin la verificación de Google, la sesión caduca cada 7 días). Sin permisos nuevos de Android.
- Fase 1 (hecha): registros `pago-fijo` y `pago-mes` en la base cifrada (`lib/pagos.ts`), pestaña «Pagos», tarjeta en Inicio, tickets
  por validar desde notificaciones, correo y modelo (`lib/pagos-sync.ts`), lupa con el texto del aviso o correo, avisos de vencimiento
  (interruptor «Vencimientos»), respaldo.
- Fase 2 (hecha): `bankMailFetch` (Kotlin: busca por Message-ID en la bandeja y en «Todos») y `viewFile`, en su propio módulo `PyroHornsMailModule` (el de PyroHornsLlamaModule ya está al tope de tamaño de método de Java: las funciones nativas nuevas van a módulos aparte); lector MIME propio
  (`lib/mime.ts`); el correo se ve en un WebView sin JavaScript con política de contenido; adjuntos abrir/guardar copia.
- Fase 3 (opcional, sin hacer): leer las boletas que llegan por correo (Enel, VTR…) para tener el monto y el vencimiento antes de pagar.
  Ojo: un correo de «gracias por tu pago» de la empresa también parece un gasto y se anotaría dos veces; hay que separarlo antes.

### P103 — «Aprender informática» (pedido el 2026-12-26: «A y B completa… según tu recomendación»)
El usuario mostró un video con seis webs de aprendizaje visual y pidió replicarlas o copiarlas. **Copiar quedó descartado**: ninguna
publica su código ni da licencia de reutilización (y designedtoscale.app es de pago y lo prohíbe en sus términos). Se hizo lo recomendado:
- **A, webs para practicar** (`app/aprender-web.tsx`, `data/aprender/webs.ts`): se abren tal cual en un WebView, con su autor a la vista;
  solo se navega dentro de la misma web (lo demás va al navegador), recuerda la última página («seguir donde quedaste»), notas propias por
  web y «Preguntar a PyroHorns» (deja la duda escrita en el chat, sin enviarla). Si queda 20 s fuera de la vista se descarga para no gastar
  batería. Nada de la web se guarda salvo su dirección. Sitios: Well-Kept Secrets, OS Visualized, AI Atlas, Protocol Explorer y Designed to
  Scale (vista previa y curso; este último con parte de pago).
- **B, seis cursos propios** de 8 lecciones (48 en total), escritos desde cero sobre los mismos temas: criptografía, sistema operativo, redes,
  IA, diseño de sistemas y arquitectura. Cada lección: diagrama que se recorre paso a paso con lo que viaja animado (Reanimated, se detiene
  tras 3 vueltas; quieto y numerado con «reducir movimiento»), un simulador (18 en total, lógica pura en `lib/aprender/simuladores.ts`, SHA-256
  propio incluido), preguntas de repaso y una práctica en el Debian de la app (bloque «Enviar a la terminal»; instala con `apt-get` lo que
  falte). Progreso en `store/aprender.ts`. Enlazado desde Explorar → Aprendizaje y desde cada asignatura de Ciberseguridad.
- **Comprobado aquí:** las 48 prácticas se ejecutaron en Debian (arm64): todas funcionan (la de AES falla a propósito con la clave equivocada).
  Pruebas: `aprender-simuladores`, `aprender-datos` (coherencia de las 48 lecciones) y `aprender-leccion`.

### P104 — Relevo de Claude Code al agotar su cupo (pedido y aprobado el 2026-12-27)
«Que Claude Code también sea incluido en el cambio automático del proveedor.» Cuando un turno de Claude Code termina por su límite del
plan (5 h o semanal; basta el texto del aviso, con o sin 429, o un `rate_limit_event` rechazado) o por falta de crédito, otro agente sigue
con el pedido en un **turno nuevo** del mismo proyecto (la sesión de Claude no se puede mover):
- **Elección:** lista ordenada en Opciones del Taller → Claude Code («Si Claude Code llega a su límite, seguir con otro agente», activado
  por defecto; Codex → OpenCode → Nube; Antigravity y DeepSeek Harness se pueden añadir). Se usa el primero listo y con cupo; lo gratis o
  de suscripción entra solo, lo de pago solo con la autorización que ya exige el SMO (CostGuard en la Nube; los demás se saltan).
- **Traspaso:** mensaje visible en el chat (≤ 1500 caracteres, sin claves): pedido pendiente, lo que alcanzó a hacer Claude y que revise
  `git status`/`git diff` antes de seguir. El relevo usa sus propios permisos. Aviso en el chat y del SMO; el selector pasa al relevo y no
  vuelve solo a Claude.
- **Protección:** un relevo por pedido, hasta 3 saltos si el relevo también choca con un límite; sin nadie, lo de siempre (tarjeta de
  espera, que ahora también sale leyendo la hora del propio aviso). Diseño en `docs/planes/smo-diseno-tecnico.md` §2.12.

### P105 — Favoritos en Explorar y buscador junto al título (pedido el 2026-12-27)
«Que el buscador esté al lado del Explorar y, en el lugar del buscador, uno pueda agregar los favoritos, que se podrán escoger desde todas las
funciones que tiene la app.»
- **Buscador:** compacto, en la fila del título (ocupa lo que sobra y no le quita sitio a «Explorar» ni con la letra en «Enorme»). Busca igual
  que antes en todo el registro (`lib/herramientas.ts`, título o id, sin tildes). Mientras hay una búsqueda se ven solo los resultados.
- **Favoritos:** donde estaba el buscador, una fila de accesos (el icono y su nombre debajo, como la pantalla de inicio; saltan de línea si son muchos) que
  abren la función como en la lista, y un «＋». El «＋» abre un selector con todas las funciones de Explorar (hoy 59) por categoría y con buscador; cada toque agrega o
  quita (⭐). Sin favoritos, la fila ofrece «Agregar». Sin límite de cantidad; el orden es el de elección.
- **Como iconos (2026-12-27, «más como iconos, con su nombre debajito, que no ocupe tanto, que se lea todo»):** antes eran píldoras (7 favoritos ocupaban 4 filas); ahora
  cada acceso es un cuadro de 52 con el icono y el nombre debajo (hasta 2 líneas, centrado), 4 por fila en un teléfono (hoy 5, ver el punto de abajo). Las funciones con título largo traen un nombre
  corto (`Herramienta.corto`: «Bandit», «Ciber», «Superviv.», «Apps por defecto»; el lector de pantalla sigue leyendo el título entero). El ancho de cada acceso sigue al tamaño de
  letra de Ajustes (`anchoDeAtajo`, hoy 62 / 68 / 82 / 89 px con chica / normal / grande / enorme) para que no se parta ninguna palabra. `tests/favoritos.test.ts` mide los nombres con
  el ancho real de cada letra de Sora Medium y exige que todos quepan en dos líneas sin partir palabras: una función nueva con un título largo hace fallar la prueba hasta que
  se le ponga un `corto`. (El primer borrador de los iconos lo dejó otro agente, OpenCode, durante el relevo del 2026-12-27; se rehízo con estas medidas.)
- **Más compactos y categorías plegadas (2026-12-27, noche; «reduce el espacio entre los favoritos ya que desperdician mucho espacio y los menús desplegables solo se desplegarán cuando uno los presione»):**
  la captura del teléfono (letra normal, sin escalado del sistema: «Aprendizaje» medía 67,8 dp = 6,16 em × 11 sp) mostraba cada acceso en 76 dp para un icono de 52: ≈ 28 dp de hueco entre iconos, solo
  4 por fila y 3 filas con 9 favoritos y «Editar» (≈ 256 dp). El primer arreglo (`441f0d6`, otro agente) solo quitó 1 o 2 dp de separación. **Decisión:** la fila se mide con `onLayout`, se sale `SALIDA_FILA` = 10 dp hacia cada lado
  del relleno de la pantalla y reparte su ancho entero entre los accesos (`rejillaDeAtajos`: columnas = ancho de la fila ÷ ancho mínimo, celda = el ancho repartido, sin hueco a la derecha); el nombre baja de 11 a 10 sp y
  `ANCHO_ROTULO_EM` de 6,9 a 6,8 (la palabra más ancha mide 6,59 em; la prueba exige 0,15 em de holgura). Resultado en un teléfono de 362 dp: 5 por fila de 70 dp, dos filas (≈ 180 dp, −30 %), primer icono a ras
  de «Favoritos»; con letra «Grande» o «Enorme» caben 4 o 3 por fila. El icono sigue en 52. Separaciones: entre filas 4, icono–nombre 2, título–fila 4. **Categorías de Explorar:** ninguna arranca desplegada, ni en la pantalla ni en el
  panel lateral (antes se abría «Inteligencia artificial»); se abren solo al tocarlas. Los plegados del selector de agente (P91) no se tocaron. Sin probar en el móvil.
- **Datos:** `store/favoritos.ts` (solo los `id`, guardado como `pyrohorns-favoritos`; un `id` que una versión futura quite se ignora),
  lógica pura en `lib/favoritos.ts`, interfaz en `components/favoritos.tsx` y prueba `tests/favoritos.test.ts`.
- **Decisiones que tomé sin preguntar (cambiables):** el selector ofrece solo lo que lista Explorar (no las pestañas Chat, Proyectos y
  Perfil, que ya están en la barra de abajo); quitar un favorito se hace en el selector (sin pulsación larga ni reordenar); el placeholder
  del buscador es «Buscar» (más corto para caber junto al título; el lector de pantalla sigue leyendo «Buscar funciones»).

### P106 — Compras del banco descontadas de su tarjeta o cuenta, por los 4 últimos dígitos (pedido el 2026-12-27)
«Que cada compra que llega con los 4 dígitos de mi tarjeta de crédito se descuente del total de arriba (lo que me queda disponible), y que en este
apartado pueda registrar los 4 últimos dígitos de mi tarjeta.» Contestó: el total que baja es la píldora de la tarjeta (no el «Gastado» del donut) y los
dígitos vienen en los avisos del banco. Al ver los correos reales y decir «ese valor es el cupo de mi tarjeta», se ajustó lo siguiente (los ejemplos y las
pruebas usan cifras y nombres inventados: aquí no va ningún dato real):
- **Dónde se registra:** Finanzas → Patrimonio → cuenta (nueva o al editar): «Últimos 4 dígitos (opcional)». Valen los de la tarjeta («Tarjeta de
  Crédito ****1234») y los de la cuenta («con cargo a Cuenta ****5678», que es como llegan las compras con débito). Admite varios separados por coma
  y un grupo de dígitos solo puede estar en una cuenta. La lista muestra «Tarjeta terminada en 1234» («Terminada en 5678» en una cuenta de banco). Se
  guarda en la cuenta (`Account.cards`); sin migración (los registros son JSON).
- **Cupo de la tarjeta de crédito:** su número es **lo disponible** (positivo): una compra lo baja y un abono lo sube, como cualquier saldo. «Cupo total»
  (opcional, `Account.limit`) deja que Patrimonio calcule la deuda (`cupo − disponible`) en Pasivos. Sin él, una tarjeta con saldo positivo ni suma ni
  resta (antes se contaba como plata propia) y una anotada a la antigua, con la deuda en negativo, sigue contando como deuda. El ajuste de saldo
  habla de «cupo disponible».
- **Cómo se leen** (`cardsOf` en `lib/finanzas.ts`; `parseBankMail` devuelve `cards`): vale lo pegado a «tarjeta», «cuenta», Visa, Mastercard, Amex, CMR o
  TC y enmascarado (`****1234`, `xxxx-1234`, `•••• 1234`) o con «terminada en», «terminación» o «últimos 4 dígitos». Un año, un folio o un número de
  operación no cuentan: se prefiere no descontar a descontar de la cuenta equivocada. Un aviso puede traer varios grupos: vale el primero registrado.
- **Adónde va** (`accountForNotice`, `lib/cuentas.ts`): 1) la cuenta que tiene esos dígitos; 2) si no, la que se llama como el banco (como antes), salvo
  que esa cuenta haya declarado otros dígitos: entonces queda sin cuenta, para no bajarle el saldo por una tarjeta ajena.
- **Pago de la tarjeta** (resuelto el 2026-12-27, con un aviso de ejemplo del usuario; `parsePayment` en `lib/finanzas.ts`, `planCardPayment` en `lib/cuentas.ts`):
  el aviso «Pago de Tarjeta de Crédito Nacional» (Origen: tipo y N.º de cuenta entero con guiones; Destino: tarjeta enmascarada y «Utilizado»; «Monto»; fecha larga) ya **no se
  anota como gasto**: es una **transferencia de la cuenta de origen a la tarjeta** (`Transfer.cardPayment`), así el cupo disponible de la tarjeta sube, la cuenta baja y
  «Gastado» no cambia (las compras ya contaron cuando se hicieron). El monto es el de «Monto» (lo «Utilizado», el saldo y el cupo son de la tarjeta, no del pago). La tarjeta se
  busca por sus 4 dígitos; la cuenta de origen, por los 4 últimos dígitos de su número (con o sin máscara) o, si no, por el nombre del banco (nunca una tarjeta de crédito).
  Una punta que no esté registrada queda vacía y el pago se anota igual («Pago de tarjeta» en el Historial): se abre y se eligen las cuentas que falten. La hora es la de
  llegada (la del aviso trae solo el día); lo que se pega o se importa a mano usa el día que dice el aviso. Notificación y correo del mismo pago (mismo monto, media hora o el
  mismo día) no se repiten: el segundo completa la cuenta que al primero le faltaba y corrige la que se había supuesto por el nombre del banco; un pago anotado a mano ese día a la
  misma tarjeta tampoco se repite. Lo que ya no es pago: «pago con tarjeta» y «pago de servicios con cargo a tarjeta» (compras; antes el «pago» suelto les quitaba los dígitos).
  Encaja con «Pagos del mes»: un pago llamado «Tarjeta de crédito» lo toma como «por validar». Pegar o importar el aviso a mano abre el formulario de transferencia ya llenado.
  Límite: dos pagos del mismo monto a la misma tarjeta el mismo día se toman por uno.
- **Notificación y correo** (`relinkToCard`): la notificación suele llegar recortada antes de los dígitos; cuando llega el correo completo de la misma
  compra, corrige la cuenta del movimiento si estaba sin cuenta o con la que adivinó el nombre del banco. Nunca cambia una cuenta elegida por el usuario.
- **Canales:** notificaciones, correo por IMAP, correo pegado o compartido, archivos .eml, el modelo de respaldo (los dígitos salen del texto del aviso, no
  de lo que conteste el modelo) y la importación de Claude, Codex y chats (campo `tarjeta`, que las órdenes ya piden).
- **A propósito no se hace:** vincular las compras ya anotadas (la cuenta no guarda su fecha de creación: se restarían compras anteriores a su saldo
  inicial); tocar el «Gastado» del donut (cuenta todo gasto, de la cuenta que sea).
- **Decidido el 2026-12-27 («4. A»):** no se avisa en el celular cada vez que se descuenta una compra (el banco ya avisa).
- **Cerrado el 2026-12-27:** la duda sobre si el pago debía subir el cupo la resolvió con el aviso de ejemplo (ver «Pago de la tarjeta»).

### P107 — Aviso cuando nadie puede relevar y limpieza de respuestas duplicadas (pedido el 2026-12-27)
Respuestas del usuario a lo que quedó abierto en P104 y en el fallo de OpenCode: «sí quiero aviso en el chat y en modo notificación en el celular» y «sí,
limpia las respuestas duplicadas de los chat guardados».
- **Aviso sin relevo** (`noReliefNote` y `noReliefAlert` en `lib/smo/agent-relief.ts`; `giveUp` en `store/agent.ts`): si Claude Code (o un relevo) llega a su límite
  y nadie de la lista puede seguir, el chat lo dice con cada agente y su motivo («Ningún otro agente puede seguir ahora: Codex (sin sesión iniciada), OpenCode (no
  está instalado)»), con la hora del reinicio si se sabe, y «Vuelvo a …» si ya se había pasado a un relevo. Antes, sin relevo probado, no se decía nada. Solo cuando el
  relevo está activado.
- **Notificación en el celular** (`lib/phone-notice.ts`): la misma información, con el canal «Tareas terminadas» (se silencia en los ajustes de Android); tocarla
  abre el Taller en ese proyecto. Sale aunque la app esté abierta (lo pidió así). Fuera de Android no hace nada y, si no se puede mostrar, el aviso del chat ya está.
- **Limpieza de lo guardado** (`lib/respuestas-duplicadas.ts`), una sola vez y solo con texto **idéntico** repetido:
  - *Taller:* dos burbujas seguidas de texto (o de razonamiento) iguales (sin contar espacios del borde, 8 caracteres o más) quedan en una. Se hace al subir el almacén de
    conversaciones a la versión 2 (`migrate`; si algo no tiene la forma esperada, se deja como está).
  - *Chat normal:* en las respuestas de los modelos locales de OpenCode (`opencode-local:`) cuyo texto es cada parte dos veces seguidas («PP», «P1P1P2P2»; la segunda copia
    puede venir sin los saltos de línea del final), queda cada parte una vez. Al abrir el historial en el arranque (`store/boot.ts`), con una marca para no repetirlo; no
    cambia las fechas de las conversaciones. Partes de menos de 6 caracteres, con menos de 3 letras o textos de más de 100 000 caracteres no se tocan; la búsqueda tiene tope de trabajo.
  - **A propósito no se hace:** tocar respuestas de otros modelos, ni dos copias separadas por un texto distinto, ni tres seguidas; los resúmenes que se hicieron con texto duplicado quedan como están.

### P108 — Procesos largos en segundo plano y cierre por inactividad (pedido el 2026-12-27; decidido el mismo día, ver el final)
«Cada vez que se esté generando algún proceso a través del Taller, la biblioteca RAG, el procesamiento de imágenes pro, etc., que el celular pueda quedar bloqueado y la
app siga procesando sin importar qué, a menos que yo cierre la app. Y si no tiene ningún proceso gestionado o pedido por mí, que la app se cierre a los 15 o 20 minutos
aunque esté en segunda pantalla.» **Hecho el 2026-12-27 (sin probar en el móvil; Kotlin nuevo: comprobar que el run de Android sale verde)**, ver «Implementado» al final. Lo que se comprobó antes:
- **Hoy:** `lib/background.ts` lleva el registro de trabajos y avisa al servicio nativo `PyroHornsWorkService` (en primer plano, tipo `dataSync`, con un `PARTIAL_WAKE_LOCK` de
  tope 3 h que se renueva en cada arranque; Android 12+ puede negarse a arrancarlo desde segundo plano y se captura). Cubre los 33 puntos con `keepWorking` (Taller, RAG, Fotos pro,
  imágenes, descargas, `runJob`, que incluye los torrents…). **Huecos:** los servidores de modelos sueltan su protección al salir de la pantalla; la terminal interactiva y LocalSend no
  tienen servicio; un trabajo encadenado desde segundo plano (relevo, cola) puede no lograr arrancar el servicio; el tope de 3 h; y los temporizadores de JavaScript (los `maxMs` de
  voz, vista previa y acceso) **se pausan con la pantalla apagada** (React Native detiene `JavaTimerManager` con la actividad en pausa), así que no sirven para cerrar la app.
- **Cierre automático:** no existe nada. Tiene que ser nativo (un temporizador de Kotlin que mire primer plano/segundo plano y si hay trabajo), no de JavaScript.
- **Evidencia en el teléfono** (informe del 2026-12-24): 3 cierres por «excessive cpu … en segundo plano» de procesos hijos y 1 por poca memoria; no se puede prometer «nunca»:
  Android y Huawei pueden matar la app con poca memoria (en Huawei hace falta «Administrar manualmente» en el arranque; ya hay accesos en Ajustes).
- **Diseño propuesto (sin aprobar):** quitar el tope del wake lock mientras haya trabajo; pasar el servicio a `specialUse`; 15 s de gracia nativa antes de pararlo; registrar servidores de
  modelos, terminal y LocalSend; vencimientos `maxMs` nativos; un controlador nativo de inactividad (`ActivityLifecycleCallbacks`, también para la ventana del orbe) que arma el plazo
  solo al pasar a segundo plano y, si no hay nada en marcha, cierra con `finishAndRemoveTask()`; ajuste 15 / 20 / 30 / Nunca; quizá un botón «Cerrar» en el aviso de trabajo.
  Hace falta compilación de Android (Kotlin no se compila aquí) y probar en el teléfono.
- **Decisiones del usuario (2026-12-27):** (1) «algo en marcha» = **B**: los trabajos del aviso y también lo que se deja encendido (servidores de modelos, terminal abierta,
  LocalSend, transmisión); (2) minutos por defecto = **B**: 20, con selector 15 / 20 / 30 / Nunca; (3) botón «Cerrar» en el aviso de trabajo (detiene todo y cierra) = **A**: sí.
- **Implementado (2026-12-27):**
  - *Qué cuenta como «en marcha»:* un registro nativo (`PyroHornsKeep`, en `PyroHornsWorkService.kt`) con cada trabajo del aviso (JavaScript los manda uno por uno con `workHold`/`workRelease`
    de `PyroHornsSystemModule`; `lib/background.ts`), la terminal (cualquier sesión abierta, «Terminal abierta», desde `PyroHornsTerminal.kt`), los servidores de modelos («Servidor de modelos
    encendido»: ya no se suelta al salir de su pantalla, solo cuando el proceso termina), LocalSend («LocalSend recibiendo», mientras su pantalla recibe) y la transmisión («Transmitiendo a la tele»,
    rótulo fijo sin el nombre del televisor). Mientras haya algo, el servicio sigue en primer plano y no hay cierre automático.
  - *Servicio:* pasa a `specialUse` (sin el tope diario de `dataSync` en Android 15); al acabarse lo último espera **15 s** antes de pararse (una tarea encadenada en segundo plano lo encuentra
    encendido y no tiene que arrancarlo de nuevo); se actualiza el aviso en vez de rearrancarlo; botón **«Cerrar»** en el aviso.
  - *Topes (nativos, con el reloj que sigue con la pantalla apagada):* cada trabajo con `maxMs` vence a su hora aunque JavaScript esté detenido; uno que pide la CPU y no trae tope vence a las
    **24 h** (al volver a la app, `renewWork` renueva lo que sigue en marcha); esperar el cupo no pide CPU y no tiene tope; la terminal renueva sus 24 h al abrirla y, cada 10 min como mucho,
    cuando escribe algo (una sesión olvidada y quieta suelta la CPU al día). El bloqueo de CPU se pide por tramos de 30 min, renovados cada 10 min mientras haya trabajo: si la app se congela, vence solo.
    Al arrancar JavaScript se sueltan los trabajos que hubiera dejado una ejecución anterior.
  - *Cierre automático* (`PyroHornsIdle.kt`; misma lógica pura en `lib/inactividad.ts`, con prueba): `ActivityLifecycleCallbacks` (cuenta todas las pantallas, también el orbe); al pasar a segundo
    plano, una alarma `ELAPSED_REALTIME_WAKEUP` con `setAndAllowWhileIdle` (inexacta, sin permisos nuevos; puede llegar unos minutos tarde) revisa: si se cumplió el plazo y no hay nada en marcha,
    cierra. El plazo cuenta desde lo último: salir de la app o que termine lo que estaba en marcha. Perfil → Segundo plano y diagnóstico (junto a «Que la batería no lo cierre») **«Cierre automático»: 15 / 20 / 30 / Nunca,
    20 por defecto**; el valor se guarda también del lado nativo (SharedPreferences) al arrancar y al cambiarlo.
  - *Cerrar (botón o inactividad):* para terminal, agentes y servidores de Debian, OpenCode, LocalSend, la terminal flotante y el servicio; cierra las pantallas (`finishAndRemoveTask`) y termina el
    proceso a los 1,5 s. La VPN vive en su propio proceso y no se toca. El diagnóstico anota `cierre_anterior` (inactividad o botón) al abrir de nuevo.
  - *Límites (dichos en Ajustes):* no se puede prometer «nunca se corta»: Android o Huawei pueden cerrarla por memoria o ahorro de batería (en Huawei, «Inicio de aplicaciones» → gestionar a mano).
    Una terminal abierta mantiene la app viva y la CPU despierta hasta 24 h aunque no haga nada (así lo decidió el usuario; el aviso lo muestra y tiene «Cerrar»).

### P109 — Método de proyecto tipo Spec Kit en el Taller y el chat (pedido el 2026-12-27; decidido el mismo día, ver el final)
«Verifica si se puede integrar al Taller y al chat general para que esté siempre activo y sea la guía principal cada vez que pida crear algo, y así lleve el proyecto y trabaje junto a los
modelos de IA» (video sobre GitHub Spec Kit). **Etapa 1 (Taller) hecha el 2026-12-27, sin probar en el móvil** (detalle al final); etapas 2 (chat) y 3 (un agente por fase), pendientes. Lo comprobado el 2026-12-27:
- **Spec Kit** (`github/spec-kit`): licencia **MIT** (compatible con GPL-3.0; si se copia texto, aviso en `THIRD_PARTY_NOTICES.md`), v1.5.1 (2026-12-15), activo. Flujo: constitución → specify →
  clarify → plan → tasks → implement (analyze, checklist y converge opcionales); deja `specs/NNN-nombre/{spec,plan,tasks}.md` y `.specify/`.
- **Probado aquí** (Debian de la app, Python 3.13, arm64; carpeta temporal ya borrada): `pip install specify-cli==1.5.1` tarda 55 s y trae 87 MB de dependencias; `specify init --integration
  claude|codex|opencode` funciona **sin red** en ≈ 6 s y deja 30 archivos (≈ 250 KB): `.specify/` y 9 comandos de 8 a 23 mil caracteres, en inglés (136 KB), en `.claude/skills/`,
  `.agents/skills/` o `.opencode/commands/`; no crea repo git.
- **Por qué no tal cual:** un solo comando pesa ≈ 5 mil tokens y los modelos locales de la app tienen 8 192 (16 384 en profundo) y el agente local 16 000 caracteres; la app no expande comandos
  con barra (solo manda `/understand` literal a Claude Code, sin probar); el chat no puede crear proyectos del Taller (sus herramientas: leer, listar, escribir, notas, agenda, internet,
  ejecutar); llenaría cada proyecto de archivos ajenos y en inglés.
- **Piezas que ya existen:** `currentInstruction()` (el «Prompt del sistema» llega a todos los agentes: Claude `--append-system-prompt`, Codex `developerInstructions`, OpenCode, Antigravity
  y DeepSeek Harness como prefijo, Nube y local al final de sus reglas); el bloque con marcas de `lib/metodologia.ts` en `AGENTS.md`; los modos `plan` y `build` del chat; el relevo (P104) y los
  traspasos del SMO, que con `tasks.md` retomarían en la primera tarea sin marcar; `smo/collaboration.ts` (roles) sin conectar.
- **Diseño propuesto (sin aprobar):** «Método de proyecto» propio con las mismas carpetas; fases Idea → Aclarar → Plan → Tareas → Hacer; la app lleva la fase y arma el mensaje con textos propios en
  español (completos para modelos fuertes, ≈ 1 KB para los locales) por los canales de siempre; franja de fases con «Aprobar y seguir», «Volver» y «Saltar al código» y avance «3/12 tareas»; el chat
  hace Idea y Aclarar y pasa al Taller con un botón; después, un agente distinto por fase. Ajuste «siempre activo»: Apagado / Cuando pido crear algo / Siempre (lo pequeño va directo).
  Solo TypeScript y texto (sin Kotlin).
- **Decisiones del usuario (2026-12-27):** (1) enfoque = **C**: método propio con las mismas carpetas que Spec Kit y, además, poder instalar el Spec Kit real desde la Terminal (un botón que deja
  el comando escrito, como en Bandit); (2) cuándo actúa = **A, B y C** (contestó las tres): se hace un ajuste «Cuándo se usa» con «Al pedir crear algo nuevo» (predeterminado, con «Saltar»), «Siempre» y
  «Solo donde lo active» (un interruptor por proyecto del Taller y por chat), y «Apagado»; (3) paradas = **A y C** (las dos): ajuste «Paradas» con «Esperar mi aprobación» (tras Aclarar y tras Plan;
  predeterminado) y «Seguido y avisar»; (4) archivos en **español**; (5) orden = **A**: primero el Taller, luego el chat, luego un agente distinto por fase. Lo de (2) y (3) como ajustes
  con valor predeterminado es interpretación mía de que marcó varias letras: si quería otra cosa, se cambia.
- **Etapa 1 hecha (2026-12-27; sin probar en el móvil).** `lib/metodo-proyecto.ts` (puro: fases, criterio de inicio, textos completos y compactos, avance de `tasks.md`, transiciones, comando de
  Spec Kit), `store/metodo-proyecto.ts` (ajustes y estado por proyecto), `components/metodo-proyecto.tsx` (franja, panel y ajustes), enganche en `store/agent.ts` (`send` con `via`, relevo y fin de
  turno) y `tests/metodo-proyecto.test.ts` (110 comprobaciones). Dónde se ve: franja 📐 sobre el chat del Taller con las 5 fases, «3/12 tareas», «Aprobar y seguir», «Volver» y «Saltar al código»;
  ☰ Herramientas → «📐 Método de proyecto» (interruptor del proyecto, «Empezar con mi próximo mensaje», archivos, «Dejar el método», ajustes e «Instalar Spec Kit real»); Taller → «📐 Método de proyecto»
  (ajustes). Se distingue de la «🧭 Metodología» (mapa, Understand y proxy para todos los agentes) por el icono y el texto.
- **Decisiones que tomé sin preguntar (cambiables):** (a) la fase va **en el mensaje de cada turno** (como el prompt de los agentes sin opción propia), nunca en el prompt del sistema: Claude Code no se
  reinicia al cambiar de fase y en el chat solo se ve tu texto; (b) el estado vive **en el teléfono** (almacén propio `pyrohorns-metodo-proyecto`, por ruta del proyecto), no en un archivo del proyecto:
  la app no escribe nada allí ni toca `settings` ni el bloque de `AGENTS.md`; «Nueva conversación» no reinicia el método; (c) «Al pedir crear algo nuevo» = verbo de crear + «un/una» + algo que se
  construye (lista fija: app, pantalla, juego, web, función, bot…), sin modelo; «Siempre» = todo salvo lo pequeño (preguntas, revisar, arreglos cortos, menos de 4 palabras); «Solo donde lo active» = como
  «Siempre» en los proyectos con el interruptor encendido; (d) el «Saltar» es «Saltar al código» en la franja (no se pregunta antes de enviar) y, para lo que el criterio no detecte, «Empezar con mi
  próximo mensaje»; (e) la app elige la carpeta `specs/NNN-nombre` (número siguiente y 4 palabras del pedido); (f) con «Esperar»: Idea escribe `spec.md` y hace hasta 5 preguntas → Aclarar espera tus
  respuestas (parada) → Plan (parada) → Tareas pasa sola a Hacer → Hacer sigue solo mientras marque tareas (como mucho 8 turnos seguidos sin un mensaje tuyo); con «Seguido»: el agente no pregunta
  (anota suposiciones), todo corre seguido y avisa al celular al terminar o si se detiene; (g) no avanza solo si el turno acabó con un aviso o error, «Detenido», sin respuesta o con mensajes tuyos en la
  lista de espera; (h) texto compacto (≤ 1000 caracteres, probado) solo para el Agente local (teléfono y Mi PC); DeepSeek Harness con un modelo local recibe el completo; (i) el relevo (P104) y la vuelta del
  cupo llevan la fase en curso (en Hacer, desde la primera tarea sin marcar) pero nunca empiezan un método; «/understand» y Graphify van tal cual; (j) Spec Kit real: deja escrito
  `pipx install specify-cli==1.5.1` (si falta) y `specify init --here --integration <agente>` (claude, codex, opencode, agy o dsh, comprobados en la 1.5.1; Nube y local: `none`), sin `--force`.
- **Para las etapas 2 y 3:** `metodoEnvio(clave, texto, agente, via)` y `metodoTrasTurno` no dependen del Taller; el chat general podrá usar la clave `chat:<id>` (falta decidir de qué carpeta lee
  `specs/` un chat sin proyecto). Un agente por fase: cambiar `workshop.agent` al pasar de fase en `metodoAccion`/`metodoTrasTurno`.
- **Preguntas resueltas (2026-12-30, P038 6a y 6b):** «Siempre» ya no empieza con cambios medianos: solo con proyectos o funciones nuevas («agrega una pantalla…», «implementa un módulo…»); y «Esperar mi aprobación» se detiene también tras Tareas, antes de Hacer.

- **2026-12-30, revisión y mejoras (decidido por el usuario: «1A 2A 3A»):** (1) **preguntas para tocar** en el Método (Idea y Aclarar) y en cualquier pregunta de los agentes del Taller y de los modelos de la nube del chat general: el agente escribe un bloque ```preguntas``` y la app lo muestra como tarjeta (opciones, la recomendada ya marcada, «Otra respuesta…» y «Enviar respuestas»; solo en la última respuesta, sin empezar un método); (2) **vista previa como maqueta visual**: en el Plan el agente crea `specs/NNN/vista-previa.html` y la franja muestra «👁 Vista previa»; (3) **también al proponer** un cambio visible en el Taller (`.pyrohorns/vista-previa/<nombre>.html` y bloque ```vista-previa```). Arreglo: Idea y Plan ya no avanzan si el agente no escribió `spec.md` o `plan.md`. `lib/bloques-chat.ts`, `components/bloques-chat.tsx`, `app/vista-previa.tsx`; prueba `tests/bloques-chat.test.ts`. Sin probar en el móvil.
### P110 — Bandit (OverTheWire) en Aprender (pedido el 2026-12-27: «quiero que incluyas este juego, investiga cuál es e inclúyelo»)
El video (cuenta «Ciber Simple») anuncia «un juego gratis para aprender a hackear, desde el nivel 0» y **no dice el nombre**: lo reserva a quien comenta «JUEGO». Por lo que muestra —empiezas en el nivel 0, cada
nivel deja una clave para el siguiente, `cat readme` en la primera pantalla, «comandos reales de Linux», «los servidores están hechos para que los practiques»— es **Bandit, de OverTheWire**
(confirmado contra su sitio; la cuenta no lo confirma). 34 niveles (0 a 33; la página del 34 dice que aún no existe), por SSH en `bandit.labs.overthewire.org`, puerto 2220.
- **Licencia: no se copia nada.** Sus reglas (https://overthewire.org/rules/) dicen «todos los derechos reservados… no se permite redistribuir ni reutilizar sin permiso escrito», piden **no publicar
  credenciales**, no estropear el juego a otros y mencionar a la comunidad con un enlace. Se hizo como P103-A: su sitio se abre tal cual dentro de la app (autor a la vista) y el juego corre en su servidor.
  En el repo no va ninguna clave (ni la del nivel 0), ni textos de niveles, ni pistas ni soluciones; `tests/bandit.test.ts` falla si aparece una clave de 32 caracteres en esos archivos.
- **Qué hay** (`app/bandit.tsx`, `lib/bandit.ts`, `store/bandit.ts`): progreso de 34 niveles; «Conectar» deja escrito **sin Intro** en la terminal de Debian el comando (instala `openssh-client` si falta) y,
  si ya guardaste la clave de ese nivel, la copia al portapapeles para pegarla cuando SSH la pida; «Cómo entrar» y «Objetivo» abren la página oficial del nivel en el visor de la app (`aprender-web` ahora
  acepta `u`, una página de la misma web, validada con `startUrl`); «Pedir una pista» deja en el chat, sin enviar, un pedido de pista sin solución ni clave; «Anota la clave» (guarda la del siguiente nivel y da
  por superado el actual) y notas por nivel, solo en el teléfono. Entradas: Explorar → Aprendizaje, Aprender informática y Ciberseguridad. Se mencionó a OverTheWire en `THIRD_PARTY_NOTICES.md`.
- **Aparte:** `hostOf` ya no confunde `https://sitio.cl:clave@otro.cl` con `sitio.cl` (lo de antes de la «@» es usuario y clave); `startUrl` además rechaza `\`, espacios y direcciones sin https.
- **A propósito no se hace:** guardar el texto de los niveles ni traducirlo (necesitaría permiso escrito de OverTheWire); entrar solo con la clave en la línea de comandos (`sshpass`: quedaría en el historial);
  una copia sin conexión de los niveles. **Decidido el 2026-12-27 («3. C»):** no se hace por ahora el «laboratorio» propio sin conexión (niveles inventados desde cero para practicar lo mismo en el Debian de la
  app, como los cursos de P103-B; sería trabajo grande); primero se prueba Bandit en el móvil.

### P111 — Metodología de respuesta del chat general (pedida el 2026-12-27 con un video de 54 s; hecha el mismo día en su versión de texto)
«Quisiera que el chat general tuviera la siguiente metodología cuando uno le pregunte cosas y deba entregarme información o entregarme indicaciones.» El video es una grabación de ChatGPT contestando por una farmacia de turno:
sitúa la fecha de hoy, da primero lo directo, lista opciones con sus datos (foto, estado, dirección, teléfono, «Cómo llegar»), muestra un mapa, cierra con la fuente y su fecha y recomienda confirmar por teléfono antes de ir.
- **Hecho (solo texto):** `METHOD` en `lib/system-prompt.ts` para todos los modelos (fecha y lugar primero, y si falta el lugar lo pregunta; respuesta directa y corta; opciones en lista numerada con nombre, horario o estado, dirección y teléfono;
  «Fuente:» con fecha; confirmar lo que cambia; pasos numerados con aviso de riesgo y comprobación final para las indicaciones; nunca inventar teléfonos, direcciones ni horarios; sin datos actuales, sugerir el globo de búsqueda). Solo la nube
  lleva `METHOD_LINKS`: enlaces `[Llamar](tel:…)` y `[Cómo llegar](https://www.google.com/maps/dir/?api=1&destination=…)` que la app ya abre con un toque. `webContext` deja de pedir «1 a 3 frases» cuando piden varias opciones.
- **No hecho, a propósito:** tarjetas con foto, insignias y mapa dentro del chat (serían pantallas nuevas). **Decisión abierta del usuario:** ¿tarjetas de lugares con «Llamar» y «Cómo llegar» como botones (sin fotos ni mapa), o también mapa?
  Propuesta antes de tocar nada, de lo más simple a lo más completo: (A) solo texto (hecho); (B) tarjeta por opción con nombre, estado, dirección y dos botones; (C) B más un mapa pequeño (necesita una fuente de mapas con licencia compatible).
- Pruebas: `tests/metodo-respuesta.test.ts` (19) y `tests/web-search.test.ts`. Sin probar con modelos reales ni en el móvil.

### P112 — Texto del chat: a la izquierda por defecto y Markdown que cabe en pantalla (pedido el 2026-12-27, «corregir definitivamente la presentación y distribución del texto»)
- **Causa raíz:** `T` justificaba todo por defecto. En Android 8 a 14 el `TextView` de React Native dibuja con `DynamicLayout` (todo texto con estilos y siempre el `selectable`): corta las líneas como si estuvieran justificadas (cada espacio puede
  encoger hasta 1/3) pero las dibuja sin justificar, así que las líneas llenas se salen de la caja y, con `selectable`, el `TextView` las recorta en el borde derecho. Android 15 ya pasa el modo al dibujo.
- **Hecho:** `T` va a la izquierda por defecto y tiene la prop `justify`; `justified()` (`theme/justify.ts`) solo la admite en Android 15 o posterior y nunca con letra monoespaciada. Markdown con listas de verdad (sangría francesa, anidadas, casillas),
  citas con barra, rayas, tablas con columnas a su medida y desplazamiento lateral propio, y bloques de código que se desplazan de lado en vez de partirse; los botones del bloque de código bajan de fila con letra grande.
  **Consecuencia:** en el teléfono del usuario (Android 12) nada queda justificado, ni el manual de Supervivencia que se justificó el 2026-12-26 (pedido de entonces); el pedido de hoy manda («izquierda por defecto, justificar solo cuando corresponda»).
- Pruebas: `tests/markdown-layout.test.ts`, `tests/justify.test.ts` reescrita y `tests/markdown.test.ts`. Sin probar en el móvil.

### P113 — Pedidos que atendió Antigravity el 2026-12-27 (revisados y completados por Claude Code)
Pedidos textuales: «incluye igualmente la opción de instalar directamente codex de chatgpt tal cual lo hace claude… que esas opciones no sean movibles hacia el lado» (terminal Debian); «que la conexión ssh que se genera entre mi pc y el celular pueda ser con todo tipo de red…
y seguir utilizando mi pc con el gguf de mi preferencia» (Mi PC); «¿por qué me arrojó estos errores y se pueden solucionar en los agentes de la nube API?» (413 de Pollinations); «el consumo del agente deberá ser el total y considerará el total general y no solo lo del chat».
- **Hecho y subido** (CI, Escritorio y Android en verde): `ae5e281` (botón «Codex» con versión y huella fijadas, cabecera en dos filas), `d827d63` (Tailscale + OpenSSH, sin abrir puertos; el túnel sigue con la llave restringida (solo reenvía el puerto del motor), así que no se usa `tailscale up --ssh`),
  `e374668` (presupuesto de Pollinations sin clave de 14 500 caracteres, corte previo con error legible, failover del Taller sin Pollinations, solo a modelos de nube y con contexto suficiente, 413 = `payload_too_large`, sin mensaje repetido en los reintentos), `b285988` (consumo total en el pie del Taller y `codex-code-mode-host`).
- **Medidas de seguridad:** no se añadió ninguna restricción nueva; la descarga de `codex-code-mode-host` usa la verificación SHA-256 que ya exige S12-C.
- **Quedó pendiente de Antigravity y se hizo después:** la metodología del chat general (P111). **También se hizo después:** el formato de cifras grandes del consumo (`175984,9 mil` → `176 M`, `f4893ab`). Sin probar en el móvil: botón Codex, cabecera, Tailscale (PC y celular), consumo total, failover real contra un proveedor.

### P114 — Leer y copiar otras conversaciones del Taller aunque el agente esté trabajando (pedido el 2026-12-27, con la captura del aviso «No se pudo abrir: el agente está trabajando, detenlo primero»)
«Quisiera poder ver y copiar texto desde las demás conversaciones aun cuando se esté trabajando en otra sesión.»
- **Causa:** abrir una conversación cambia lo que el agente tiene delante, así que exige al agente quieto; la lista aplicaba esa misma regla a *verla* y solo avisaba «detenlo primero». Leer no cambia nada y no la necesita.
- **Hecho:** pantalla de solo lectura `taller-leer` (`app/taller-leer.tsx` y `components/conversation-readonly.tsx`): mensajes del usuario con sus fotos y archivos, respuestas en Markdown seleccionables con los iconos del chat (compartir, copiar, escuchar,
  seleccionar), razonamiento y herramientas plegados (al tocar, detalle y salida seleccionables y «Copiar salida»), «Copiar toda la conversación» en la cabecera (`conversationText`: lo dicho por ambos en orden, sin razonamiento, sin herramientas y sin el texto que la app
  leyó de las imágenes) e «Ir al principio» / «Ir al final» cuando es larga. Lee del almacén, así que se actualiza sola si el agente sigue escribiendo en esa conversación. **Entradas:** tocar una conversación con el agente trabajando (o abierta en otro chat) la abre para leer
  en vez del aviso, sin preguntar por su sesión; el menú de pulsación larga trae «Leer y copiar» siempre (también en archivadas). Abrirla en el chat sigue exigiendo el agente quieto.
- **Medidas de seguridad:** ninguna nueva; la pantalla solo lee el almacén (la prueba lo vigila). **No hecho, a propósito:** buscar dentro de la conversación abierta (la lista ya busca en todas por título y mensajes); si lo quieres, es un pendiente aparte.
- Pruebas: `tests/taller-leer.test.ts` (nueva) y `tests/taller-conversaciones.test.ts`. Sin probar en el móvil.

### P115 — Que los agentes puedan «ver» un video adjunto (pedido el 2026-12-27: «cómo se subsana el hecho que no sea capaz de revisar el video y darme una respuesta satisfactoria, ya que los demás ocupan sus recursos o los de la app para lograrlo»)
- **Causa:** ningún agente de línea de comandos abre un video (Claude Code tampoco: solo imágenes), y a Codex ni le llegaba el archivo (carpeta equivocada, `c4d1a88`). Los demás «ocupaban sus recursos o los de la app» (ffmpeg, OCR, dictado) a mano.
- **Hecho (sin Kotlin nuevo):** al enviar un video desde el Taller, la app lo lee antes y deja el resultado en el mensaje (apartado oculto en la burbuja, como el OCR de las imágenes), así que **cualquier agente** responde con él:
  (1) ffprobe y ffmpeg en el Debian de la app sacan hasta 12 fotogramas (16 si pasa de 10 min; uno cada `max(2 s, duración/12)`, a mitad de cada tramo, 960 px de lado largo) y hojas de contacto 2×2 con los segundos de cada fotograma (el agente que ve imágenes las abre);
  (2) el OCR de la app sobre cada fotograma: «Texto en pantalla por tiempo», solo con las líneas nuevas respecto al fotograma anterior;
  (3) el audio: se mide el volumen (por debajo de −41 dB es silencio y no se transcribe) y, si hay voz y el modelo de dictado está instalado, se transcribe con el dictado de la app;
  (4) tiempo: 120 s por mensaje (instalar ffmpeg no cuenta); luego sale con lo que haya y dice qué faltó. «Enviar ya» (o salir de la pantalla) corta la lectura. Lo leído entero se guarda en `lectura.json` (mismo nombre y tamaño) y se reutiliza, también en el relevo.
  La galería del Taller ahora deja elegir videos. El relevo de un agente a otro lleva lo leído del video, pero nunca instala ffmpeg (haría esperar minutos).
- **ffmpeg:** paquete oficial de Debian (firmado por apt). Se instala solo con el primer video (≈ 115 MB de descarga y ≈ 400 MB en disco, medido en este Debian; la franja de adjuntos lo avisa) y también entra en «Instalar todo» (lote básico).
- **Probado aquí:** los scripts reales de ffprobe y ffmpeg con el video del 2026-12-27 (54 s, 572×1280): 11 fotogramas y 3 hojas en 3 s; volumen −91 dB (silencio). **Sin probar en el móvil:** el OCR de los fotogramas, el dictado del audio, la instalación de ffmpeg desde la app, la franja de progreso y «Enviar ya».
- **Medidas de seguridad:** ninguna nueva; ffmpeg viene de apt (paquetes firmados), los nombres van entrecomillados en el script y todo corre dentro de Debian. Pruebas: `tests/video-texto.test.ts` (84).

### P116 — Antigravity (y los demás) en el relevo automático, y cambiar antes de agotarse (pedido el 2026-12-27: «Antigravity igual debe estar incluido en el cambio automático entre agentes antes de que se ocupe todo su cupo o tiempo de uso y así mantener la operatividad del app»)
- **Hallazgo:** el relevo (P104) solo salía de Claude Code y solo con el turno ya terminado por el límite. Antigravity (captura del mismo día) avisa «Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 166h56m21s» (`RESOURCE_EXHAUSTED`: una semana) y nadie lo reconocía.
- **Hecho:**
  - Cualquier agente del Taller (Claude Code, Codex, Antigravity, OpenCode, DeepSeek Harness y la Nube; el Agente local no) puede ser el que se releva y el que releva. `turnLimit` mira solo los avisos de error que quedan tras la última respuesta (nunca lo que el agente escribe como respuesta) y entiende los plazos «Resets in 166h56m21s» y «try again in 2 days 3 hours».
  - Hasta cuándo no tiene cupo cada agente queda anotado (`store/agent-cupo.ts`, persistente; al abrir la app se vuelve a anotar en el SMO). Mientras tanto, el siguiente mensaje va **directo** al relevo, sin gastar un turno en un error seguro, con una nota en el chat («… no tiene cupo. Se reinicia … Tu mensaje va directo a Codex …»). Si nadie más puede, se intenta igual con el elegido. «Intentar igual con X» en las opciones borra el aviso.
  - **Cambiar antes de agotarse** (activo, 95 %; pasos 80/90/95/98 %): los que publican su uso (Claude Code, con su ventana de 5 h y la semanal, y Codex, con `account/rateLimits/updated`) pasan al relevo cuando una ventana pasa del umbral: el turno en curso termina y el siguiente mensaje ya va al relevo.
    **Antigravity no publica su uso:** con él no se puede cambiar «antes»; se cambia en cuanto avisa que se agotó y, desde entonces, sus mensajes van directo al relevo hasta que vuelva su cupo.
  - Orden por defecto del relevo: Codex, Antigravity, OpenCode, Nube (quien tenía el orden anterior sin tocar recibe el nuevo; quien lo cambió conserva el suyo). Codex y Antigravity llevan su propio cupo (ya no comparten el de la API de OpenAI ni el de Gemini). Las opciones del relevo salen con cualquier agente del Taller menos el local.
- **Decisión tomada sin consultarte (reversible, no es de seguridad):** «Cambiar antes de agotarse» viene activado al 95 %. Si prefieres que solo cambie al agotarse, se apaga en las opciones del agente.
- Pruebas: `tests/agent-relief.test.ts`, `tests/agent-relief-agy.test.ts` y `tests/agent-relief-taller.test.ts`. Sin probar en el móvil con un agente real que llegue a su límite.

### P117 — Un solo inicio de Codex y su círculo de uso en el Taller (preguntado el 2026-12-28: «el inicio que se genere en Perfil → Inicio de sesión y el de la terminal Debian, ¿existe opción de que se unifiquen en uno solo…?» y «¿Codex no cuenta con el círculo del % de uso?»; las dos propuestas de Codex, aprobadas con «2 sí»)
- **Causa de los problemas:** la terminal, Perfil y el Taller ya compartían la instalación y la cuenta (el mismo Debian, `/root/.codex`), pero cada uno hacía algo distinto. El botón «Codex» de la terminal abría Codex sin mirar la cuenta (con su propia pantalla de entrada) y el Taller mandaba el mensaje igual: sin cuenta, Codex reintenta 10 veces (≈ 30 s) y termina con «401 Unauthorized» en inglés (reproducido con la CLI 0.175 y una carpeta de Codex vacía, sin tocar la cuenta real).
- **Hecho:**
  - Una sola preparación (`codexPreparar` en `data/agent-clis.ts`): instala o actualiza Codex y `codex-code-mode-host` solo si falta o cambió la versión fijada (huella, S12-C) y comprueba que el ejecutor arranca. La usan la terminal, Perfil y la terminal del proyecto.
  - Perfil → Inicio de sesión: con Codex ya instalado (allí o desde la terminal) ofrece solo «Asociar cuenta» (`codex login --device-auth`); sin instalar, «Instalar y asociar cuenta»; con cuenta, «Asociar otra cuenta».
  - Terminal: el botón «Codex» mira `codex login status`; sin cuenta, avisa y ofrece «Asociar cuenta» (abre Perfil → Inicio de sesión). La orden escrita lo vuelve a mirar y, sin cuenta, dice dónde asociarla en vez de abrir Codex. Lo mismo la terminal del proyecto del Taller.
  - Taller: al encender Codex se pregunta su cuenta (`account/read`, al instante); sin ella, el chat lo dice («Codex no tiene una cuenta asociada. Asóciala una vez en Perfil → Inicio de sesión → ChatGPT (Codex)…») y se cierra el servidor, para que al volver a intentarlo lea la cuenta recién asociada.
  - Círculo de uso de Codex junto al cuadro de escribir, como el de Claude Code: marca su ventana principal (5 horas) y va lleno si consta sin cupo. Al tocarlo pide la cifra de ahora (`account/rateLimits/read`) y muestra las dos ventanas (5 horas y semana) con lo usado y cuándo se reinician, y «Sin cupo por ahora» con la hora de vuelta. También se lee al encender Codex, así que no espera al primer turno.
- **Medidas de seguridad:** ninguna nueva; la instalación sigue con versión y huella fijadas (S12-C).
- Pruebas: `tests/codex-unificado.test.ts` (39; corre las órdenes de verdad con un `codex` y un ejecutor de mentira) y `tests/agent-clis.test.ts`. Sin probar en el móvil.

### P118 — Descargar videos de cualquier sitio (pedido el 2026-12-28: «poder guardar el link del vídeo como lo hace hasta ahora y también que dé la opción de descargar dicho vídeo sea de donde sea, al igual y mejor que Snaptube»; decidido el 2026-12-29; **para después** de P109 etapas 2 y 3)
- **Cómo:** al compartir un enlace se abre la nota como hoy, con «Descargar video» junto a «Guardar nota». Antes de bajar se ven miniatura, título, autor y duración, y se elige Mejor · 1080p · 720p · 480p · Solo audio (MP3 con portada). Baja en segundo plano con progreso y «Detener», guarda en la galería (Películas/Música → PyroHorns) y ofrece Abrir, Compartir y Transcribir. Pantalla «Descargar videos» en Explorar → Multimedia con historial; listas y carruseles preguntan si bajar todo. Etapa 2: cola, subtítulos y navegador con detector de videos para sitios que yt-dlp no conoce (p. ej., Threads).
- **Motor:** yt-dlp 2026.12.12 (Unlicense), binario oficial `yt-dlp_linux_aarch64` (≈ 41 MB, trae curl_cffi y yt-dlp-ejs) instalado en el Debian de la app; ffmpeg para unir y sacar MP3; Node (`--js-runtimes node`) para YouTube. Probado en el teléfono el 2026-12-28 sin sesión: reel público de Instagram en 4 s y YouTube en 5 s (enlaces públicos de las pruebas de yt-dlp).
- **Decisiones:** A2: versión y huella fijadas en la app (S12-C tal cual); se actualiza con cada versión de PyroHorns. B1: para lo que pide sesión, se inicia una vez en el navegador de la app y las cookies se guardan cifradas para las próximas descargas. C: después de P109 etapas 2 y 3.
- **Etapa 1 (adelantada el 2026-12-30 en P038; hecha, sin probar en el móvil):** «Descargar video» en la nota al compartir un enlace, pantalla «Descargar videos» en Explorar → Multimedia (calidades, listas, segundo plano en Transferencias, galería, Abrir/Compartir/Transcribir, historial) y sesión B1 con cookies cifradas. Un video bajado otra vez se guarda como copia «(1)».

### P119 — Estilos de presentación adaptativos en toda la app (pedido el 2026-12-30 con la «Guía integral de estilos de presentación de ChatGPT»: «analiza todo lo expuesto y cómo se podría integrar para su funcionamiento o empleo en toda la app según cuando corresponda»; «Continua» tomado como visto bueno a lo recomendado: 1B, 2A, 4A, y ahora)
- **Idea de la guía:** el formato se elige por su utilidad (texto para explicar, tabla para comparar, tarjetas para opciones con datos, listas para pasos, interacción cuando el usuario decide), con un nivel automático: esencial, estructurado, visual, interactivo, integral.
- **Etapa 1 (hecha, sin probar en el móvil):** «Estilo de respuesta» en Mi perfil → Preferencias (Adaptativo por defecto, Sencillo, Visual); la guía va solo a los modelos de la nube (el del teléfono copia ejemplos y tiene poco contexto) y una versión corta al Taller (comparar alternativas y resumir lo cambiado como lista).
- **Etapa 2 (hecha, sin probar en el móvil):** bloques que dibuja todo lo que usa Markdown (chat, Taller, notas, estudio): ```tarjetas (estado, dirección, teléfono, web y botones «Llamar», «Cómo llegar», «Abrir»; sin fotos: 4A), ```comparar (recomendada destacada y conclusión), ```lista (casillas con avance; lo marcado no se guarda) y ```detalles (plegado). Si no se leen, salen como código. `lib/bloques-ricos.ts`, `components/bloques-ricos.tsx`; prueba `tests/bloques-ricos.test.ts`.
- **Etapa 3 (aprobada el 2026-12-30 en P038; hecha, sin probar en el móvil):** ```grafico (barras o líneas, de «- etiqueta: número» o una tabla), ```diagrama (flechas o árbol, por capas), ```linea-tiempo, mapa de OpenStreetMap en las tarjetas con «coordenadas» y «Guardar en PDF» bajo cada respuesta (`lib/bloques-visuales.ts`, `components/bloques-visuales.tsx`, `lib/respuesta-pdf.ts`; prueba `bloques-visuales`). **Etapa 4 (después de probar la 3):** usarlos en el Método, Estudio, Finanzas y Uso.
- **Propuesta original de las etapas 3 y 4:** gráfico de barras o líneas, diagrama (flujo, árbol, arquitectura), línea de tiempo, mapa en las tarjetas y exportar una respuesta a PDF; después, usarlos en el Método (diagrama en el Plan, informe al terminar), Estudio, Finanzas y Uso.

### P061 — Estudio mejorado frente a NotebookLM (pedido el 2026-12-31: «¿qué sucede con la materia que cargo a los cuadernos y al estudio de ciberseguridad…? ¿genera diagramas, imágenes, videos? ¿calidad frente a NotebookLM?»; decidido A + B + C + D en un bloque)
- **D (hecho, sin probar en el móvil):** «Modelo para estudiar» por cuaderno o asignatura. Automático = OpenCode (suscripción) → Claude Code → el modelo del chat, con relevo; uno elegido a mano va solo. Sin interruptor de «materia de trabajo» (decisión: cada cuaderno usa el modelo elegido; para lo privado se elige un modelo del teléfono o del PC).
- **A (hecho):** mínimo de parecido 0,5 en el chat del cuaderno, «no está en tus fuentes» con respuesta general a petición, página de cada fragmento de PDF (esquema v21) y «Ver la página» (Kotlin `pdfRenderPage`).
- **B (hecho):** podcast a varias voces guardado (.m4a con capítulos) con las voces propias (Kotlin `voiceToFile`) y ffmpeg en Debian.
- **C (hecho):** video de la presentación con una ilustración por diapositiva (todas, decisión del usuario; ≈ 3 min cada una) y su narración; «Ilustrar» en los diagramas. Las ilustraciones no van a la galería; el audio y el video sí (Música/Películas → PyroHorns → Cuadernos).
- **Fuera por ahora:** video generado por IA (no hay modelo que quepa en el teléfono) y preguntar en vivo al podcast.

### P064 — Ver la pantalla del PC con RustDesk (pedido el 2026-12-31 con una captura de Instagram: «Creo que esto tiene futuro en el apartado de mi pc»; decidido A, F-Droid y Play Store, atajo en Explorar)
- **Licencia:** `rustdesk/rustdesk` y `rustdesk/rustdesk-server` son AGPL-3.0: no se copia, enlaza ni empaqueta nada suyo. PyroHorns solo da los comandos de instalación oficiales y abre la app con su enlace `rustdesk://connection/new/<dirección>`.
- **Hecho:** paso 5 opcional de Mi PC (5-A instalar en el PC según la rueda, acceso directo por IP en el puerto 21118 y contraseña permanente; 5-B instalar en el teléfono desde F-Droid o Play Store; 5-C dirección de Tailscale y «Abrir RustDesk con mi PC»), atajo «Ver la pantalla del PC» en Explorar → Conectividad y el esquema `rustdesk` en `<queries>`. Datos en `src/data/my-pc.ts`, apertura en `src/lib/pantalla-pc.ts`; prueba `tests/mi-pc-rustdesk.test.ts`.
- **No entra:** servidor propio de RustDesk (B): Tailscale ya hace de red privada.

### P065 — Probadores con IA (pedido el 2026-12-31 con un video: «Integra esto y me indicad como probarlo que tan eficiente podría ser, etc»; decidido B, Claude + OpenCode + Codex, APK de Actions sin publicar, 7 teléfonos, crear el repositorio)
- **Origen y licencia:** `pierridotite/mobile-agent-testers` (MIT). No se copia nada a PyroHorns: se usa como plantilla del repositorio público `JoytaHkN/pyrohorns-probadores` (runners gratis), que conserva su LICENSE.
- **Hecho:** `src/lib/probadores.ts` (guiones de preparar, lanzar, seguir y recoger; personas; motores), `src/store/probadores.ts`, `src/app/probadores.tsx` (menú «⋮» del proyecto), `prefill` en el chat del Taller para «🛠 Al Taller». En el repositorio de probadores: clave propia (privada en `~/.mobile-agent-testers/` del Debian de la app), `pyrohorns/bajar-apk.sh` (APK del último run correcto de main), `briefs/pyrohorns.md` y `GH_TOKEN` en el paso del APK (`APK_TOKEN` opcional de solo lectura si el token propio dejara de servir).
- **Medido el 2026-12-31 (run sin modelo):** el token propio de GitHub sí baja el artefacto de otro repositorio público; emulador, APK e informe cifrado funcionan. Falta medir costo y hallazgos con una llave.
- **Límites:** Codex en GitHub solo con clave de API de OpenAI (no con la sesión de ChatGPT); el APK es arm64 y corre por traducción en emuladores x86-64 (Android 11+); los agentes no prueban Debian ni modelos.

### P068 — Habilidades de animación y 3D (pedido el 2026-12-31 con un video: «Todo esto debera integrarse ya que estoy seguro que son mejores que los actuales que tiene la app y los que falta lo integras»)
- **Licencias:** las cinco MIT (factory-skill sale «NOASSERTION» en GitHub, pero su LICENSE es MIT). Nada viaja en el APK: se bajan al instalarlas, fijadas a su commit.
- **Hecho (etapa 1):** categoría «🎬 Animación, 3D y diagramas» en Habilidades (solo Taller, con pedido de ejemplo); instalación del repositorio entero sin `.git`; guía de los agentes para dejar la página en un bloque ```vista-previa```; la vista previa abre las páginas interactivas sin `fitPage` y con vista de escritorio (1280 px) y zoom.
- **Etapa 2 (decidida el 2026-12-31: «Cuadernos, chat general y Aprender informática; el mismo "Estudia con…"; Chromium al instalar la categoría»), hecha:**
  - **Chat general:** el bloque ```diagrama``` se dibuja con seecode (sin modelo, siempre igual; árbol → `tree`, flechas → `flowchart`), animado y explorable dentro de la tarjeta, con «⛶ Ampliar» y «Ver simple». Espera 1,5 s a que el texto deje de cambiar y queda en caché por su contenido (`/workspace/animaciones/diagramas/<huella>.html`). Sin Debian o sin seecode, el dibujo propio de siempre.
  - **Cuadernos:** el diagrama del Estudio (flujo, comparación, pirámide, ciclo) se ve animado con seecode en lugar de «🖼 Ilustrar» (el PDF captura el dibujo propio). Nueva tarjeta «🎞 Explicación animada»: qué ver (opcional) y la habilidad (o que elija el agente); el agente de «Estudia con…» (OpenCode, luego Claude Code; el modelo del teléfono no sirve) la hace en `/workspace/animaciones/<tema>-<n>/` con `fuentes.md` y deja una página .html sin internet, que queda en el material del cuaderno.
  - **Aprender informática:** «🧩 Simulador 3D» con teardown en las 7 lecciones con piezas físicas (CPU, memoria, interrupciones, discos, arranque, switch y router); se hace una vez por lección y queda guardado.
  - **Instalar la categoría** trae también Chromium y ffmpeg (≈ 300 MB) y las dependencias de teardown y anima (sin el navegador de Playwright); si faltan, se instalan solas la primera vez que se pide una animación.
  - Código: `lib/animacion.ts` (puro), `lib/animacion-run.ts`, `components/pagina-animada.tsx`, `components/aprender/simulador-3d.tsx`; prueba `tests/animacion-etapa2.test.ts`.

### P026 · Búsqueda web de Claude Code en el chat general (decidida el 2026-12-31, punto abierto de P026/P038)
- Cuando **Claude Code con suscripción** responde en el chat general (`claude -p`), solo lleva sus herramientas de web (`WebSearch` y `WebFetch`) **si el globo de búsqueda en internet del chat está encendido** en ese mensaje (`question.web`). Con el globo apagado sigue con `--tools ""` (sin herramientas), igual que antes; la app ya le pasa los resultados de su propia búsqueda cuando corresponde.
- Sigue fuera del SMO y del relevo automático (no entra solo). OpenRouter en la terminal sigue usando **solo la Cuenta 2** (decisión 6 de P066). Esta parte ya está implementada en el chat general; solo queda abierta de P026 la opción C (cuenta por proyecto), sin decidir.

### P066 — Laboratorio de ciberseguridad en casa (pedido el 2026-12-31: «Esto igual debería integrarse de la mejor manera y nivel premium»)
- **Decisiones del usuario (2026-12-31):**
  1. **Alcance B:** guía premium + **panel para manejar las máquinas desde el teléfono** (Proxmox).
  2. **Objetivos:** Metasploitable 2, DVWA y una web vulnerable moderna (OWASP Juice Shop, MIT).
  3. **Ejercicios:** prueba guiada contra tu propio objetivo y su detección con Wazuh (como en el video).
  4. **Llave Proxmox:** cifrada en el teléfono (`expo-secure-store`, S5), con un usuario/rol de Proxmox limitado a ver, encender/apagar e instantáneas (sin contraseña de root ni permisos de crear/borrar máquinas).
  5. **Entradas:** en Ciberseguridad y también en Explorar → Seguridad.
  6. OpenRouter en la terminal: solo Cuenta 2 (ya estaba así).
  7. Búsqueda web de Claude Code en el chat general: ver P026 arriba.
  8. P070 se hace en este mismo bloque.
- **Licencias (regla de terceros):** Proxmox VE es AGPL-3.0 y Wazuh GPL-2.0: solo guía, comandos oficiales y enlaces; nada se empaqueta. Metasploitable 2 (Rapid7, sin licencia clara): solo enlace oficial y guía. DVWA (GPL-3.0) y OWASP Juice Shop (MIT): guía y enlace oficial (se instalan en el PC del laboratorio, no en el APK). Regla `<rule>` de Wazuh y textos de ejercicios propios.
- **Red aislada:** puente Linux `vmbr1` sin puerto físico asociado ni IP en el host (sin salida a internet una vez terminada la instalación). Máquinas de referencia de la guía: Kali `10.10.0.10`, objetivo `10.10.0.20`, Wazuh `10.10.0.30` (todos datos inventados de documentación/laboratorio local). Uso responsable: S13 (mismo aviso de uso responsable de Red Cyber, aceptado la primera vez desde la pantalla del laboratorio; solo máquinas propias en red aislada).
- **Panel Proxmox:** API oficial HTTPS `:8006/api2/json` con token `PVEAPIToken=usuario@realm!id=secreto` (guardado en SecureStore, nunca en logs/diagnóstico). Como Proxmox usa certificado autofirmado y Android bloquea HTTP fuera de loopback (`with-loopback-http.js`), las llamadas al panel van **desde el Debian de la app con Node `https` (`rejectUnauthorized: false` solo hacia la IP del Proxmox configurada por el usuario en su red local/Tailscale)**; el token viaja por entorno del proceso (`PYRO_CMD` o archivo temporal con permisos 600 borrado al terminar), nunca en argumentos visibles de `ps` ni en `diag`. Encender (`status/start`), apagar (`status/shutdown`, con parada forzada opcional solo si el usuario la elige), instantánea (`POST snapshot`), volver a la instantánea (`POST rollback`, aviso claro si el rol no tiene `VM.Snapshot.Rollback`) y abrir el tablero de Wazuh (`https://<ip>:8443`) en el navegador.

### P070 — Integrar los proyectos de 20 capturas de Instagram (pedido el 2026-12-31: «Estos quiero que lo integres y si ya tengo una función parecida comparalos, dime que mejoras se le podrían aplicar y siempre tratando de implemtar los repositorios. En caso de no poderse aplica ingeniería inversa y dime que se podría inventar o crear a partir de cada uno o en conjunto.»)
- **Comparación previa y licencias verificadas (2026-12-31, `gh api`/npm):**
  - **Integrados usando su repo / paquete oficial (fijados, sin copiar código al APK salvo aviso MIT):**
    - **geo-sleuth** (`Oldcircle/geo-sleuth`, MIT, commit `4f62919e0df45241148ccdd681bf51521a644534`): ya está en `instalar-todo.ts` como skill; se añade `uv` (con versión fijada, S12-C) y la deducción de ubicación para **fotos sin GPS** en «Ubicar foto» (agente de «Estudia con…» en Debian: OpenCode → Claude Code, con `SKILL.md` y `intake.py`/`board.py`).
    - **chrome-devtools-mcp** (`ChromeDevTools/chrome-devtools-mcp`, BSD-3-Clause, npm `1.17.0`): botón «Navegador para agentes» en Servidores MCP del proyecto (`.mcp.json`) con versión fijada, Chromium del Debian de la app y `--headless --no-sandbox` (PRoot).
    - **oh-my-claudecode** (`Yeachan-Heo/oh-my-claudecode`, MIT, tag `v5.31.1`, commit pelado `f9a1e580ad6085ad5171edb34e7748930c2be923`): sirve de base para la **etapa 3 de P109 (un agente por fase)** del Método en el Taller (perfiles de subagentes por fase con aviso MIT en `THIRD_PARTY_NOTICES.md` y opción de instalar el plugin oficial fijado en `v5.31.1` en Claude Code) y perfiles de «Preparar el proyecto para agentes».
  - **Ideas de interfaz reimplementadas con código propio (sin repo público de donde salen):**
    - Taller: **«✨ Mejorar mi pedido»** (reescribe el borrador sin enviarlo, con deshacer), **barra de contexto de la conversación** (% del contexto, aviso recomendado al 85 %) y **ventana de 5 h** (de Claude Code / Codex cuando lo informan), panel **«Agentes en marcha»** (procesos reales del Taller en marcha, su tarea, tiempo y salto al chat; además trabajos en segundo plano y Probadores en curso) y **«🎓 Modo aprendiz»** (interruptor en el Taller: explica en línea un concepto por turno en bloque ```` ```concepto ````, caja azul con «Llevas X de 30 conceptos» y catálogo de 30 conceptos de referencia).
    - **«Preparar el proyecto para agentes»** (infografía de estructura de Claude Code): genera en la carpeta del proyecto `AGENTS.md` (con bloque marcado de estructura detectada, sin pisar lo del usuario), `CLAUDE.md` que lo importa, `.claude/rules/`, `.claude/commands/`, `.claude/skills/`, `.claude/agents/`, `.mcp.json` base y Graphify (ya fijado en `lib/graphify.ts`).
    - **«Modo servidor» del teléfono** (idea de homedroid, GPL-3.0 → solo idea, **código 100 % propio** sobre el Debian de la app, sin Termux): servidor de archivos/web en puerto local (copyparty MIT fijado con huella o `python3` estándar), SSH en Debian (puerto alto), enlace local/Tailscale y aviso honesto de límites de segundo plano (P108). Entrada en Explorar → Conectividad.
  - **Guías por distro en Mi PC** (patrón de la rueda «Tu computador»): **Hermes Agent** (`NousResearch/hermes-agent`, LICENSE MIT — GitHub API da NOASSERTION pero el fichero es MIT; se enlaza su instalador oficial, nada empaquetado), **Frigate** (MIT, imagen oficial `ghcr.io/blakeblackshear/frigate` fijada, acceso desde el teléfono por IP de Tailscale y `config.yml` de ejemplo inventado; ya hay un paso `pcOnly` básico en Instalar todo, se mejora/complementa sin duplicar) y **kiri** (`libracoder/kiri`, Apache-2.0: qué aporta frente a Docker/Podman ya incluidos en Mi PC, instalación oficial fijada con huella verificada).
  - **Asistente de borrado de datos:** se **mejora `/borrar-datos`** (no se duplica): además de redactar, busca el contacto oficial de privacidad de la empresa con búsqueda web/agente cuando el usuario lo pida, guarda las solicitudes enviadas con su plazo según `REGIONS`, semáforo de vencimiento y correo de insistencia. Se mantiene la decisión previa (`docs/planes/instalacion-por-lotes.md`): la app prepara y abre el correo (`mailto:`) y **el usuario confirma cada envío**; ningún agente rellena formularios ajenos en su nombre.
  - **Descartados con motivo (documentados en `P070.md`, no integrados):** OpenHaystack (AGPL-3.0, incompatible con GPL-3.0-only al enlazar/empaquetar y depende de Apple Find My); GHunt (licencia dudosa/README AGPL: ya está como enlace externo en Instalar, no se automatiza); Super-Agent de DeepSeek, Creator Mode, MailerFind (servicio de pago sin repo), «Modo aprendiz» como producto (sin repo, pero su idea sí entra reimplementada arriba).
  - **Seguridad y datos:** solo S1–S19; sin avisos ni bloqueos nuevos. Ningún dato real del usuario ni de sus capturas va al repo (IPs de documentación `10.10.0.x` / `192.0.2.x`, tokens falsos de ejemplo).

### P071 — Reparto de los modelos de OpenCode Go (y los gratis) por actividad (pedido el 2026-12-31: «debería analizarse los modelos que mantiene opencode go de mi cuenta de pago e ir saltando o utilizando los modelos según la actividad… además de buscarles un lugar adecuado a los modelos gratis»)
- **Decisión del usuario (2026-12-31):** 1) sí, con pantalla **«⚖️ Reparto de modelos»** donde se ve y se cambia cada uno; 2) Automático = **Equilibrado** (capaz pero cuidando el costo, la tabla de la recomendación); 3) al acabarse el saldo de Go o elegir «barato», **baja al gratis equivalente sin preguntar**; 4) el **Taller elige según la fase del Método** (Plan→arquitectura, Hacer→desarrollo).
- **Actividades (8):** arquitectura/plan, desarrollo general, refactor, depuración compleja, investigar/explorar, ver fotos y capturas (visión), documentos enormes (contexto), tareas simples y rápidas. Cada una declara qué necesita (razona, visión, contexto, barato).
- **Criterios:** Automático (equilibrado, por defecto), El más capaz, El más barato, Manual (se elige el modelo de cada actividad con la rueda). «Equilibrado» usa una **tabla curada aprobada** (modelos de pago preferidos por actividad); si ninguno de esos está en la cuenta, cae al puntuador (`puntuar`). «Capaz»/«barato» usan el puntuador.
- **Lugar de los gratis:** respaldo de cada actividad (cuando falta saldo de Go) y modelo principal del criterio «barato». Un modelo que no sirve para una actividad (p. ej. sin visión) no se usa en ella.
- **Código:** `lib/smo/reparto.ts` (puro; `ACTIVIDADES`, `CriterioReparto`, `repartir`, `modeloDeActividad`, `FASE_A_ACTIVIDAD`, `MODO_A_ACTIVIDAD`), `lib/reparto-run.ts` (`refParaActividad/refParaFase/refParaModo`, `sinSaldoOpenCode`), `store/settings.ts` (`repartoCriterio`, `repartoManual`), cableado en `store/agent.ts: openCodeSend` (el Taller elige por fase; si el de pago se queda sin saldo, reintenta una vez con el gratis equivalente sin preguntar), `app/reparto-modelos.tsx` (pantalla; acceso en el selector de agente), `lib/local-agents.ts` (el catálogo de OpenCode ahora trae contexto, visión y costo por modelo). Prueba `tests/reparto-modelos.test.ts`.
- **Chat general por modo (decidido el 2026-12-31: «sí, con el mismo reparto»):** `currentAgent` (en `lib/engine.ts`) elige el modelo del reparto según el modo (`idRepartoPorModo`, con `MODO_A_ACTIVIDAD`) **solo** cuando el chat ya va por OpenCode y no hay un modelo fijado a mano (`modelOverride` ni `modeloPorModo[modo]`) ni el criterio es «manual»; así no secuestra un chat puesto en un modelo de la nube o del teléfono.
- **Modelos sobrantes en otras funciones (decidido el 2026-12-31 «Go como de pago; Claude solo a mi elección; catastro dentro de Uso; una a una»):** cada «función» (`Funcion` en `lib/smo/reparto.ts`) usa el modelo de pago de Go de su especialidad (`modeloGoDeFuncion`; sin plan/saldo, el gratis equivalente); Claude solo si el usuario lo elige (`settings.funcionClaude`, para las funciones nuevas). Se lleva un **catastro** (`store/catastro.ts`, resumen en `lib/catastro-vista.ts`) de cuántos usos, letras y US$ por función y por modelo, visible dentro de «Uso». Mapeo: estudio→arquitectura, ubicar-foto→visión, titulo→rápido, resumen-doc→contexto, describir-foto→visión, explicar-diagnostico→depuración.
  - **Hecho (etapa 1, sin probar en el móvil):** base (`modeloDeFuncion`, `apuntarCatastro`), catastro en «Uso», y **reconectadas** las dos que ya usan modelo: Estudio y Ubicar foto (ambas pasan por la cadena de «Estudia con…»; en «Automático» el paso de OpenCode usa el modelo del reparto por especialidad, `cadenaEstudio(..., repartoOcId)`; un modelo elegido a mano manda). El catastro se apunta al resolver cada turno con un agente.
  - **Realidad encontrada:** 4 de las 6 no llaman hoy a ningún modelo, así que son funciones nuevas (título con IA, «Resumir documento», «Describir la foto», «Explicar el informe»). Se crean **una a una con su propuesta** (decisión del usuario). «Mejorar mi pedido» ya está en P070; el OCR sigue nativo (el modelo de visión va a las funciones de foto).
  - **Hecho (función nueva 1 — título con IA, sin probar en el móvil):** al abrir una conversación nueva, si el chat va por OpenCode, la app pone un título corto con IA en segundo plano (función «titulo» → modelo de pago de Go por el reparto, o Claude si el usuario lo eligió en `funcionClaude.titulo`), sin pisar un cambio manual y dejándose el título de las primeras palabras si el modelo falla. `lib/titulo-ia.ts` (puro), orquestado en `engine.ts: tituloIa`. Apunta el catastro. Prueba `tests/titulo-ia.test.ts`.
  - **Hecho (función nueva 2 — resumir documento; decidido «hoja inferior; Breve/Detallado; un documento a la vez»; sin probar en el móvil):** en «Mis documentos», cada documento tiene «Resumir»; la app rearma el texto desde los fragmentos (tope 120 000 letras, avisa si recorta), lo resume con el modelo de la función «resumen-doc» (contexto de Go por el reparto, o Claude si `funcionClaude['resumen-doc']`) y lo muestra en una hoja con interruptor Breve/Detallado y botones Copiar / Guardar en PDF / Guardar como nota. Apunta el catastro. `lib/resumir-doc.ts` (puro) + `lib/resumir-doc-run.ts` + `app/documentos.tsx`. Prueba `tests/resumir-doc.test.ts`.
  - **Hecho (función nueva 3 — describir la foto; decidido «en Ubicar foto y Fotos pro; general; Copiar/Nota/PDF»; sin probar en el móvil):** «✨ Describir la foto» en Ubicar foto (junto a cada foto) y en Fotos pro (tarjeta propia). La foto se copia a Debian y el modelo de visión de Go (o Claude) la lee con su herramienta Read y deja la descripción (## Qué se ve / ## Detalles) en `descripcion.md`; no sale a internet. Hoja con Copiar / Guardar como nota / Guardar en PDF. Usa la cadena de «Estudia con…» (función «describir-foto»), que apunta el catastro. `lib/describir-foto.ts` (puro) + `lib/describir-foto-run.ts` + `components/describir-foto-sheet.tsx`. Prueba `tests/describir-foto.test.ts`.
  - **Hecho (función nueva 4 — explicar el informe de Diagnóstico; decididas las tres preguntas: botón bajo «Generar informe completo» y solo activo con informe / tres apartados / aviso antes de enviarlo a Claude; sin probar en el móvil):** «✨ Explicar el informe» toma el informe completo (`collectFullReport()`) y lo explica con el modelo de la función «explicar-diagnostico» (razonamiento de Go por el reparto, o Claude si `funcionClaude['explicar-diagnostico']`) en tres apartados: «En pocas palabras», «Posibles problemas» y «Qué puedes hacer». Hoja con Copiar / Guardar como nota / Guardar en PDF. Con OpenCode Go el informe se lee en el teléfono; si lleva textos del usuario y lo va a leer Claude (sale a internet), pide confirmación antes de enviarlo. El informe largo se recorta por secciones. Apunta el catastro. `lib/explicar-informe.ts` (puro) + `lib/explicar-informe-run.ts` + `components/explicar-informe-sheet.tsx`. Prueba `tests/explicar-informe.test.ts`. **Con ella quedan hechas las 4 funciones nuevas.**

### P072 — La selección de modelos con la rueda se sentía rara (pregunta del usuario el 2026-12-31: «Se siente algo extraño la selección de los modelos con este nuevo metodo, sera debido a un problema o sera mejor el menú desplegable?»)
- **Respuesta:** no es un fallo. La rueda es el diseño que pidió el usuario (P012, afinado en P021, «como la de las fechas»). Se siente rara **solo con OpenCode** porque hay 42 modelos, casi todos «OpenCode Go», por orden alfabético, y la rueda enseña 5: hay que girar mucho. Con pocos modelos (Claude, Codex) va bien.
- **Defecto menor corregido** (`9c74d01`, P028 punto 11): al filtrar con el buscador, la franja del centro mostraba otro modelo sin avisar que el elegido quedaba fuera; ahora lo avisa y no cambia la elección.
- **Decisión del usuario: B** (desplegable por grupos; maqueta `selector-modelos.html`). Con **8 modelos o menos se mantiene la rueda**; con más, un **desplegable por grupos** como el del chat general: ⭐ «OpenCode Go» (tu plan) primero, cada proveedor plegable con un ✓ en el elegido y un buscador que lista todo. Lógica pura en `lib/model-wheel.ts` (`WHEEL_MAX`, `groupModels`, `defaultOpenGroup`, `filterOptions`), componente `components/model-group-picker.tsx`, cableado en el Taller (`agent-options.tsx`); en el chat general (`agent-picker.tsx`) la «Rueda de todos los modelos» se muestra solo con ≤ 8. Prueba `tests/model-group-picker.test.ts`. Sin probar en el móvil.

### P073 — «Ubicar foto» dice «sin GPS» en fotos que tenían ubicación (pedido el 2026-12-31 con dos capturas: «Entiendo que no me muestra la ubicación de estas fotos que tome y que se que tenían la ubicación, adonde se sincronizaron con google fotos y ahí se elimino el registro»)
- **Causa raíz hallada:** «Ubicar foto» leía el EXIF con `expo-image-picker` (`exif:true`), que por defecto usa el **Selector de fotos de Android** (`PickVisualMedia`). Ese selector **borra la ubicación** de la copia que entrega a la app, por privacidad, aunque la foto sí tenga GPS; además Android 10+ redacta el GPS para apps sin `ACCESS_MEDIA_LOCATION` (la app solo tenía `MANAGE_EXTERNAL_STORAGE`). O sea, con el selector actual casi nunca podía leer el GPS de la galería. La teoría de Google Fotos puede sumarse (una copia re-descargada puede perder el EXIF), pero el lado de la app ya lo impedía.
- **Decisión del usuario: A.** Que la app lea el **archivo original** (añadiendo el permiso de ubicación de medios) para recuperar el GPS de las fotos que aún lo tengan.
- **Hecho (sin probar en el móvil):** permiso `ACCESS_MEDIA_LOCATION` en `app.json`; función nativa `photoGps(fileName, uri)` que busca la foto en MediaStore por su nombre y lee el GPS del archivo original (lectura directa del path con acceso total, sin redacción; respaldo `MediaStore.setRequireOriginal` en Android 10+); `requestMediaLocationPermission`. En `lib/photo-location.ts`, si una foto llega sin GPS se intenta recuperar con `recuperarGps` (`gpsDesdeJson` parsea el JSON nativo). Si el archivo tampoco lo trae (foto descargada, re-sincronizada por Google Fotos o captura), sigue «Deducir ubicación con IA». Kotlin nuevo: falta que compile el run de Android. Pruebas: `photo-location` (incluye `gpsDesdeJson`).

### P074 — El botón «Detener» del chat general no reaccionaba y la app iba más lenta (pedido el 2026-12-31 con captura: «cuando pido algo y quiero anular la petición, al presionar el botón este no reacciona y sigue generando la respuesta y se nota algo mas lenta la app»)
- **Causa raíz:** al pulsar «Detener», `stop()` aborta el `AbortController` y pone el estado en «detenida», pero el bucle de streaming (`engine.ts`, tanto el chat general como el de visión) **seguía procesando eventos** y el siguiente volcado reponía el estado en «streaming» y añadía más texto. Resultado: parecía que el botón no reaccionaba y la respuesta seguía creciendo; además el hilo de JS seguía ocupado redibujando (de ahí «algo más lenta»). El proveedor de nube sí respeta la señal (`providers/cloud.ts`), pero el bucle no cortaba en el acto.
- **Arreglo (sin probar en el móvil):** en los dos bucles de `engine.ts` se corta al instante cuando la señal está abortada (`if (ctrl.signal.aborted) break;`), y en el chat general la comprobación de aborto se hace **antes** del volcado final para no reponer «streaming». Así, al pulsar «Detener», el estado queda «detenida» y no se añade nada más, y el hilo se libera enseguida. Prueba en `tests/logic.test.ts` (tras parar, los tokens que siguen llegando no se añaden).

### P075 — Medición: conversor y sensores del dispositivo
- **Decisiones del usuario (2026-12-31):** etapa 1 y etapa 2; categoría «Medición» en Explorar con favoritos; divisas con tasas guardadas y fecha; sin talla de calzado aproximada. Para la etapa 2: acelerómetro y magnetómetro con `expo-sensors`, sonómetro y luz con Kotlin; una pantalla «Sensores» con pestañas superiores; id `sensores`, ruta `/sensores`, icono 📡. Espectrograma y ruta GPS quedan fuera.
- **Hecho, etapa 1:** «Conversor» (`app/conversor.tsx`) con 19 magnitudes y divisas; `lib/conversor.ts`, `lib/divisas.ts`.
- **Hecho en código, etapa 2:** `app/sensores.tsx`; sensores Expo con muestreo en vivo para movimiento y campo magnético; módulo Android `PyroHornsSensorsModule.kt` para luz ambiental y nivel RMS de audio. Pestañas, historial acotado a 300 muestras, gráfica, pausa/continuar y CSV compartible de la sesión. La lectura de sonido se expresa en dBFS relativo (el micrófono no está calibrado para dB SPL). Pide el permiso de micrófono solo al abrir el sonómetro; las lecturas paran al pausar, cambiar de pestaña, salir o dejar la app en segundo plano.
- **Verificación:** `expo-sensors` 58.0.5; `tests/sensores.test.ts` (magnitudes, CSV y nombres), prueba de colas en `tests/hilos-propios.test.ts`; 271 archivos de pruebas, bundle Android exportado y Actions Android `53016578578` en verde (APK compilado). **Pendiente:** probar en el móvil.

### P076 — WhatsOSINT (planificada; no integrada)
- **Pedido y decisión del usuario (2026-12-31):** incluir WhatsOSINT a partir de la captura de Instagram; dejar planificada la integración «tal cual en el papel», pero **no integrarla ahora**.
- **Referencia/licencia:** `HackUnderway/WhatsOSINT`; GitHub declara MIT. La captura presenta el concepto de OSINT aplicado a WhatsApp mediante una consulta basada en número telefónico.
- **Destino propuesto:** Arsenal OSINT, que ya vive en Explorar → Seguridad y cataloga herramientas de fuentes abiertas, incluidas las categorías de teléfonos/correos. Registrar como futura entrada/función del catálogo, sin incorporarla al APK en este bloque.
- **Estado:** solo planificación. No se añadió paquete, dependencia, comando, enlace ejecutable ni código; la maqueta de la alternativa de autoauditoría no fue elegida. No integrar hasta que el usuario retome este pendiente.


### P077 — OpenCode gratis alcanzó el límite aunque hay OpenCode Go
- **Pedido (2026-12-31):** ante «Free usage limit reached… This workspace has OpenCode Go», el usuario esperaba que el Taller cambiara al mejor modelo Go disponible en vez de dejar el turno en error y pasar al relevo.
- **Causa:** el detector `sinSaldoOpenCode` solo reconocía falta de saldo/cuota del modelo de pago y el único reintento era pago→gratis. No reconocía «Free usage limit reached»; además, si había un modelo gratis fijado en `workshop.model`, `porReparto` era falso y no intentaba otra selección.
- **Arreglo:** reconocer aparte el límite gratis; si ocurre antes de producir texto, razonamiento o herramientas, resolver el mejor Go equilibrado de la fase y reintentar una sola vez. Si el Go funciona y el usuario tenía fijado el modelo gratis, dejar el Go seleccionado para «Continua». Conservar sin cambios el fallback pago→gratis ante falta de saldo Go y no reintentar después de actividad parcial.
- **Verificación:** pruebas en `tests/reparto-modelos.test.ts` para el mensaje exacto, selección Go por fase, ausencia de modelos pagados y persistencia/ruta; 271 archivos y tipos OK. CI `53022338040`, Android `53022338098` y Escritorio `53022338160` en verde. Sin probar en el móvil.

### P078 — Describir para qué sirve cada modelo de agente
- **Pedido (2026-12-31):** poner bajo cada modelo de agente (OpenCode y los demás) una descripción breve: si sirve para construir, planificar, etc.
- **Hecho en código:** los selectores del Taller, chat general (grupos OpenCode Go, proveedores cloud, Claude Code, Codex y Antigravity), rueda de modelos y «Reparto de modelos» muestran una línea de propósito bajo el nombre y conservan el id técnico como detalle pequeño cuando cabe. `lib/model-purpose.ts` combina las actividades curadas P071, una descripción del proveedor cuando existe, las capacidades declaradas (razonamiento, herramientas, visión, contexto) y los roles conocidos de Claude/Codex/Antigravity/modelos GGUF. Si no hay datos de especialidad, lo dice en vez de inventar.
- **Metadatos:** `AgentModelEntry` conserva descripción y herramientas del catálogo de OpenCode; el listado de Codex conserva la descripción si su API la ofrece. Los catálogos cloud generados no se editan.
- **Verificación:** `tests/model-purpose.test.ts` y `tests/model-group-picker.test.ts`; tipos y 272 archivos de pruebas OK. Sin probar visualmente en el móvil.

### P087 — Escritorio en Tauri con el núcleo en Rust, por fases (pedido el 2027-01-01; decidido «B»)
Hoy el escritorio es Electron con el export web de Expo y llama.cpp; le faltan las funciones que en Android hace Kotlin (~66 del puente marcadas «no disponible»). Decisión del usuario: **Tauri + núcleo Rust por fases** (no reescribir todo de golpe).
- **Fase 0 (auditoría):** lista de las ~185 funciones del puente `modules/pyrohorns-llama/src/index.web.ts` con su estado (hecha, falta, no aplica en escritorio) y orden por uso. Sin código nuevo.
- **Fase 1 (cáscara):** proyecto Tauri que carga el mismo export web, sustituye a Electron en `desktop.yml` (.deb, AppImage, .exe) y conserva llama.cpp y Tailscale/instaladores. Núcleo Rust con archivos, ajustes y llamadas al sistema.
- **Fase 2+:** pasar al núcleo Rust, por familias y por orden de uso, lo que falta (archivos, procesos/terminal, voz, OCR, notificaciones…). Cada fase con pruebas y CI verde.
- No hay `cargo` en el teléfono: solo compila GitHub Actions; lo que no se vea ahí se dice «sin probar en un PC».
- Abierto: licencias de cada crate (no AGPL) y si se conserva Electron hasta que Tauri iguale sus funciones.
