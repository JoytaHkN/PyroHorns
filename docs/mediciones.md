# Mediciones en el dispositivo (P13)

> Movido desde `docs/ESTADO.md` el 2026-11-26 (P31, M9). Texto original sin cambios.

   - **Resultados de P13 en el teléfono (HUAWEI LMR-LX9, compilación base armv8-a, preajuste Rápida, 2026-11-24 03:32):**

     | Modelo | mmap | Hilos | Prompt | Carga s | TTFT ms | Prefill tok/s | Gen tok/s | RAM pico MB | Objetivo |
     |---|---|---|---|---|---|---|---|---|---|
     | LFM3 1.7B | sí | 4 | 1024 | 4.4 | 48307 | 21.2 | 13.3 | 1611 | TTFT ✗ gen ✓ |
     | LFM3 1.7B | sí | 4 | 7616 | 4.4 | 449620 | 16.9 | 8.8 | 1623 | gen ✗ |
     | LFM3 1.7B | no | 4 | 1024 | 1.0 | 59188 | 17.3 | 11.2 | 1623 | TTFT ✗ gen ✓ |
     | LFM3 1.7B | no | 4 | 7616 | 1.0 | 448013 | 17.0 | 8.4 | 1623 | gen ✗ |

     **Lectura:** (1) el **prefill es el cuello de botella**: 17–21 tok/s → 48–59 s para un prompt de 1K (objetivo 1,5 s) y ≈ 7,5 min para
     7616 tokens; (2) la **generación cumple a 1K** (13,3 y 11,2 tok/s) pero **no a 7,6K** (8,8 y 8,4); (3) **RAM pico ≈ 1,6 GB**: sin
     problemas de memoria con LFM3 a 8K; (4) **mmap frente a sin mmap**: generación parecida (mmap algo más rápida); la carga (4,4 s frente a
     1,0 s) está **confundida por el orden** (la primera carga es con el archivo «frío» y la segunda con él ya en la caché de Android), así
     que no es concluyente; el 3,0 tok/s del primer mensaje del chat **no se reproduce** (la mediana de 3 repeticiones oculta la primera).
     **CPU del teléfono** (`/proc/cpuinfo`): HiSilicon, 8 núcleos desiguales (4 a 1,6 GHz parte 0xd23, 3 a 2,15 GHz parte 0xd46 y 1 a 2,15 GHz
     parte 0xd05); soporta **asimddp (dotprod), fp16, i8mm, bf16 y sve**. La compilación base no usa dotprod ni fp16: es la causa más probable del
     prefill lento. **Siguiente (decisión f-B, ya aprobada por el usuario):** compilar ggml-cpu con `armv8.2-a+dotprod+fp16`, añadir al informe
     la línea de CPU y de compilación, y comparar. Los datos de la tablet del usuario llegarán después (misma compilación base).
   - **Resultados de P13 en la tablet (HUAWEI TGR-W09, misma compilación base y preajuste Rápida, 2026-11-24 03:40):**

     | Modelo | mmap | Hilos | Prompt | Carga s | TTFT ms | Prefill tok/s | Gen tok/s | RAM pico MB | Objetivo |
     |---|---|---|---|---|---|---|---|---|---|
     | LFM3 1.7B | sí | 4 | 1024 | 6.0 | 49670 | 20.6 | 12.6 | 1550 | TTFT ✗ gen ✓ |
     | LFM3 1.7B | sí | 4 | 7616 | 6.0 | 409055 | 18.6 | 7.8 | 1557 | gen ✗ |
     | LFM3 1.7B | no | 4 | 1024 | 1.1 | 53687 | 19.1 | 11.4 | 1557 | TTFT ✗ gen ✓ |
     | LFM3 1.7B | no | 4 | 7616 | 1.1 | 422740 | 18.0 | 7.7 | 1557 | gen ✗ |

     **Comparación teléfono / tablet:** prácticamente iguales (prefill 17–21 y 18–21 tok/s; generación 13,3/11,2 frente a 12,6/11,4 a 1K y 8,8/8,4 frente
     a 7,8/7,7 a 7,6K; RAM pico ≈ 1,55–1,62 GB). Conclusiones: (1) el resultado es **reproducible**, no ruido de un dispositivo; (2) los dos Huawei rinden igual,
     probablemente con la misma familia de CPU; (3) en los dos, **con mmap la carga es la «fría» (4,4 y 6,0 s) y sin mmap la «caliente» (1,0 y 1,1 s)**: el
     orden de la prueba domina la comparación de carga, y para la generación mmap es 10–15 % más rápido. **Pendiente de saber si la tablet soporta dotprod/fp16**
     (este informe es del APK base y no trae la línea de CPU).
   - **Resultados con dotprod (2026-11-24, informes completos en el chat del usuario; resumen):**
     - **Teléfono LMR-LX9, 10:11 (cargando, 100 %, 20 °C), LFM3 4 hilos:** prefill **56,5 tok/s** (antes 17–21), generación **18,8** a 1K y 12,9 a 7,6K,
       TTFT 18 s con 1K y 154 s con 7,6K; RAM pico **2646 MB** (antes 1,6 GB).
     - **Teléfono 13:32 (sin cargador, 93 % → 10 %, 34 → 46 °C), preajuste completo:** LFM3: prefill 56,5 / 62,9 / 69,8 tok/s con 4 / 6 / 8 hilos (+24 % con 8),
       generación 18–18,6 a 1K y 12,8–13,2 a 7,6K, sin diferencia con o sin mmap. Qwen3: prefill 52–65, generación 13–14 a 1K y **4–5 a 7,6K**, RAM 3,4 GB.
       CyberSecQwen 4B: prefill 20–21, generación **5,2–5,5**, RAM **5,0 GB**; la prueba se cortó al 10 % de batería (7 de 12 filas del 4B). El estado térmico llegó a
       «crítico» desde ≈ 43 °C y **el rendimiento no bajó de forma visible** (las filas en caliente son iguales a las frías). Se gastó ≈ 83 % de batería.
     - **Tablet TGR-W09, APK base (11:00, completo con 4/6/8 hilos):** los hilos no cambian nada (LFM3 prefill 18–20, gen 11–12; Qwen3 gen 9,2–9,5 a 1K y 2,7–3,1 a 7,6K).
     - **Tablet con dotprod (11:32):** su CPU **sí** tiene dotprod, fp16, i8mm y sve (bf16 no): LFM3 4 hilos prefill **42,8** (antes 20), gen **16,3** a 1K y 9,1 a 7,6K, RAM 2615 MB.
       **Ese informe mezcla filas viejas:** las filas con «-» en temperatura y batería (6 y 8 hilos, Qwen3) son resultados guardados de la ejecución anterior con la compilación base,
       porque el almacén conserva los resultados entre ejecuciones y el informe los agrupa por combinación.
     **Lectura:** (1) dotprod da ≈ 2,5× en prefill y +35–45 % en generación, pero **el TTFT con 1K sigue en 15–32 s frente al objetivo de 1,5 s**: ese objetivo exigiría ≈ 700 tok/s de prefill y
     no es alcanzable con esta CPU; un prompt de chat real (≈ 100 tokens) tardaría ≈ 2 s. (2) La generación cumple ≥ 10 tok/s solo con LFM3 (y Qwen3 a 1K); a 7,6K de contexto Qwen3 cae a 4–5 y el 4B rinde 5.
     (3) La RAM pico subió ≈ 1 GB con dotprod (hipótesis: reempaquetado de pesos `GGML_CPU_REPACK`): el 4B llega a 5 GB. (4) Más hilos solo ayudan al prefill del teléfono.
     **Pendiente de decisión:** reformular el objetivo de TTFT (propuesta: < 2 s con un prompt de ≈ 100 tokens y prefill ≥ 50 tok/s) y arreglar el informe para que no mezcle ejecuciones (etiquetar por compilación y ejecución).
   - **Decisiones del usuario (2026-11-24, tras los resultados con dotprod):** (1) el objetivo de TTFT **se mantiene** en < 1,5 s con 1K (≈ 700 tok/s de prefill) «para probar»;
     la propuesta de reformularlo (< 2 s con ≈ 100 tokens) queda para después; (2) el informe **ya no mezcla ejecuciones** (cada «Empezar» tiene un `runId` y el informe resume solo la última);
     (3) **sin control térmico**: solo el aviso del informe. **Modelo nuevo:** `NVIDIA-Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf` (6,18 GB; el GGUF declara arquitectura **gemma4**,
     42 capas, ventana deslizante de 512, 2 cabezas KV; llama.cpp `dc33e61` la soporta) añadido a `LOCAL_MODELS` como opcional (id `nemotron-bolt-e4b`, contexto 4K, KV 172 KB/token = cota
     superior). Se importa con el selector (copia 6,2 GB) o con «Todo el almacenamiento». Sin probar: plantilla de chat y razonamiento (`thinking: false`). **Preajuste nuevo «Resumen»:**
     los 5 modelos, solo con mmap, 4 y 8 hilos, prompts corto y largo, 1 repetición = **20 ejecuciones** (la completa pasa a 180). CI Android en verde (`af00214`); APK: `APK IA/apk/PyroHorns-0.1.0-F1.5-resumen-prueba.apk` (+ `.sha256`). Pendiente: probar en el móvil.
   - **Nemotron 3.5 Bolt E4B (gemma4) medido en el teléfono (2026-11-24 17:13 y 17:28, dotprod, mmap):** **carga sin problemas** (41 s en frío, 32 s después; 6,2 GB); prefill **27 tok/s con 4 hilos y 34 con 8**;
     generación **5,7–5,9 tok/s** a 1K y 4,9–5,7 a 3,7K; TTFT 31–38 s con 1K; RAM pico **5,8–6,2 GB**. No cumple ningún objetivo y rinde como CyberSecQwen 4B (5,4 tok/s). El informe ya no mezcla ejecuciones
     (la primera dice «hay 99 guardadas»). El usuario cerró la prueba «por un error» (pendiente de saber cuál). Sin probar en el chat: plantilla y razonamiento.
   - **Resumen con «máximo rendimiento» desactivado (teléfono, 2026-11-24 18:36, hilos 6 y 8, 20 mediciones, batería 85 % → 59 %):** LFM3 prefill 63 / 70 tok/s y generación 18–19 (a 1K) y 13,6–13,8 (a 7,6K):
     **idéntico a las medidas anteriores**, así que ese ajuste del teléfono no cambió nada. Qwen3: prefill 58 / 68, gen 14,5 (1K) y 5,3–5,9 (7,6K). CyberSecQwen 4B: gen 6,5–6,8 (1K) y 4,0–4,1 (3,7K); con 6 hilos el prefill se hundió a 10,8 tok/s (TTFT 95 s)
     frente a 25 con 8. Phi-3.5: gen 5,2–6,3 (1K) y 2,1–3,9 (3,7K). Nemotron: prefill 30–33, gen 4,7–6,1 (1K) y 2,4–2,7 (3,7K). **Solo LFM3 (y Qwen3 a 1K) cumple ≥ 10 tok/s; ningún modelo cumple el TTFT.** 17 de 20 mediciones en caliente, sin caída visible.
     **La columna de RAM pico no es fiable en esta ejecución** (6395 MB en todos los modelos, 6720 en Nemotron): el proceso ya tenía memoria retenida de cargas anteriores (el asignador no la devuelve) y el pico se reinicia al valor actual.
     Para medir RAM hay que cerrar la app del todo antes de empezar. Propuesta pendiente: guardar la RSS base antes de cada prueba y mostrar el incremento.

## Chat en el teléfono, compilación 97 con variantes de CPU (2026-11-28, LMR-LX9, informe del Diagnóstico)
- Variante elegida en ejecución: `DOTPROD = 1`, `MATMUL_INT8 = 1` (i8mm), `FP16_VA = 1`. Confirma las variantes de ggml.
- **Nemotron 3 Nano 4B** (`nemotron_h`, 8K): carga ≈ 4–5 s (lectura en bloques 1,7–2,2 s); instrucción de sistema (119 tokens)
  en 9,0–11,7 s (≈ 10–13 tok/s de prefill); generación ≈ 4–5 tok/s; RAM del proceso hasta ≈ 3,9 GB (motivos de cierre de Android).
- **Qwen3 1.7B** (8K): carga ≈ 4,4 s; instrucción (124 tokens) en 3,2 s (≈ 38 tok/s).
- Una sola muestra por cifra, desde el chat; no son comparables con la prueba P13.

## Compilación 105 (2026-11-28, LMR-LX9, informe del Diagnóstico)
- **Android cerró la app** (señal 9, «proceso matado») a las 17:59 con **5451 MB** de RAM del proceso. El informe no dice qué modelo
  había cargado.
- Dory 1.0 4B (2,32 GiB, contexto 2048): lectura en bloques 1,06 s; modelo listo ≈ 4,3 s después de empezar a abrirlo.

## Compilación 108 (2026-11-28/29, LMR-LX9, informe del Diagnóstico)
- Reescritura del dictado o consulta de búsqueda con el modelo cargado (`complete`, ≈ 360 tokens): 2,6–3,6 s con modelos pequeños y
  6,6–7,3 s con LFM3.
- Android cerró otra vez la app (señal 9) a las 18:26 del 28, con 2929 MB de RAM.
- Dory 1.0 4B: modelo listo ≈ 15 s después de abrirlo; instrucción (82 tokens) en 9,8 s.

## Compilación 115 (2026-11-28 23:31–23:48, LMR-LX9, informe completo; LFM3, modo de voz)
- **La respuesta no llega en directo** (causa en `llama.ts`, P37): el motor da el primer token a 0,6–1,4 s del envío, pero la app
  lo procesa a 4,8–11,4 s, justo cuando termina de generar. Después gasta ≈ 55–60 ms por token en la pantalla (el motor genera
  uno cada ≈ 60 ms).
- **Transcripción** (whisper `base`, 6 hilos, ventana ajustada): 1,2 / 1,3 / 1,8 / 2,5 / 3,6 / 5,1 / 5,9 s para audios de 4–17 s.
  Muy variable; sin causa confirmada.
- **Prueba de rendimiento con variantes de CPU** (4 hilos, cargando, 42 °C): prefill 57,5 tok/s (1K) y 49–51 (7,6K); generación
  17–18 y 12–13 tok/s. **Igual que la compilación fija con dotprod** del 24-11 (56,5 · 18,8 · 12,9): i8mm no mejora LFM3 Q4_K_M.
- **Memoria:** primera carga de LFM3, 2525 MB; recarga en el mismo proceso, 4089 MB. Aviso de Android de nivel 15 (crítico) durante
  la recarga; tras descargar, 559 MB. Los tres cierres del sistema del día (17:59, 18:26, 22:54) fueron **en segundo plano**.

## Autoprueba, compilación 121 (2026-11-29, LMR-LX9, LFM3)
- **Respuesta en directo confirmada** (P37-1): primer fragmento a 335 ms; 24 en 1583 ms (≈ 19 tok/s).
- Frases sin añadidos: primer fragmento a 2,1–2,3 s (LFM3 no puede recortar su memoria: cada conversación nueva reprocesa la
  instrucción). Con las instrucciones del asistente (971 caracteres) o resultados de internet (≤ 1346): 7,2–7,4 s.
- Voz → texto con whisper `base`, 4 hilos: 2,3 s de audio en 874 ms. Oyó «de entista» por «dentista».

## Dictado y voces en el Huawei (Autoprueba de la compilación 170, 2026-11-30)

Mismo audio sintético por cada modelo (ms de transcripción; ✓/✗ según la casilla):

| Frase (audio) | base | small | Canary | Parakeet | Moonshine |
|---|---|---|---|---|---|
| contacto (1,9 s) | 1555 ✓ | 4863 ✓ | 1391 ✗ | 2478 ✗ | 1596 ✗ |
| «agenda dentista…» (2,2 s) | 1506 ✗ | 4681 ✓ | 1509 ✗ (escribe «diez») | 2536 ✓ | 1718 ✓ |
| 10 palabras (3,5 s) | 1520 ✓ | 4853 ✓ | 1565 ✓ | 2473 ✓ | 1943 ✗ (7/10) |
| frase larga (10 s) | 2073 (27/29) | 6397 ✓ | 2708 ✓ | 3116 ✓ | 4086 ✓ |
| música sin voz (4 s) | ✓ | ✓ | ✗ («um») | ✓ | ✓ |

Los nombres de contactos solo los aciertan los whisper (reciben la lista como pista). whisper con dotprod no mejoró de forma
clara frente a la compilación 164 (small 4,7–6,4 s frente a 4,6–9,3 s, con distinto calor).

Voces (frase de 2,3–2,6 s, incluida la carga): davefx 1,19 s · sharvard 1,12 s · daniela 3,79 s. Daniela medida en este
móvil (ONNX Runtime 1.24, 4,0 s de audio): 1 hilo 4,64 s · 2 hilos 4,45 s · 4 hilos 2,73 s · 6 hilos 2,55 s · 8 hilos 2,43 s.

## P95 — Órdenes entendidas sin el modelo (opción a, 2026-12-05)
Evaluador: `scripts/eval-ordenes.ts` (mismo orden que el motor). Criterio fijado antes de medir: éxito si los errores bajan más de un 70 %.
| Conjunto | Antes | Después | Reducción |
|---|---|---|---|
| `tests/data/ordenes-reales.tsv` (69 frases reales del usuario; con ellas se escribieron las reglas) | 25 errores (64 %) | 8 errores (88 %) | 68 % |
| `tests/data/ordenes-validacion.tsv` (20 órdenes de M2, no usadas para las reglas) | 9 errores (55 %) | 8 errores (60 %) | 11 % |
**Veredicto: no cumple.** Las reglas copian formas de decir concretas y no generalizan a frases nuevas (ver `PLAN.md` §P95).

## Imágenes en el teléfono (2026-12-06, Huawei kirin9020, 512 px)
- DreamShaper 8 LCM, 6 pasos, CFG 1,5, chat: **442 s** (térmico 2 al empezar, 4 desde el minuto 1; ≈ 1,5 min de decodificación final).
- SD 1.5 Q4_0, 20 pasos, CFG 7 (Prueba de imágenes): **853 s** (42,6 s/paso) y **1597 s** (79,8 s/paso) según el calor.
- Con CFG 1 + TAESD (compilación 307, DreamShaper): **137 s** (térmico 2→3, 6 núcleos) y **177 s** (térmico 3→4, 3 núcleos); memoria estable en ≈ 2,3 GB (antes subía a 3,5 al final).

## Traducción para generar imágenes (2026-12-11, motor de la app compilado en el PRoot, 12 frases)
| Modelo | Con ejemplos (antes) | En inglés sin ejemplos (ahora) |
|---|---|---|
| LFM3 1.7B | 3/12 | 12/12 |
| LFM3 1.7B sin restricciones | 3/12 | 12/12 |
| Qwen3 1.7B | 9/12 | 10/12 |
| Qwen3 1.7B sin restricciones | 9/12 | 10/12 |

## L0 parcial (2026-12-19/20) — solo antecedente; **cancelada por el usuario**, no se continúa
Qué es: el bucle real de la app (`lib/cloud-agent.ts`) contra un `llama-server` b13526 (MIT, aarch64, `--jinja`, 1 ranura, contexto 8 192, sin razonamiento) en un Debian 13 aarch64 de desarrollo (CPU, 8 hilos; **no** el teléfono). Proyecto de prueba de 4 archivos JS con una prueba que falla; 10 tareas (listar, buscar, leer, cambio de una línea, correr pruebas, arreglar una prueba, cambio en 2 archivos, quién llama, añadir función, quién usa). Tiempo máximo 420 s por tarea. Comprobación automática del resultado. Material en `/workspace/audit-f0/` (fuera del repo).
| Modelo | Mapa | Tareas | Llamadas (mal formadas / errores) | Generar | Leer prompt |
|---|---|---|---|---|---|
| Qwen3 1.7B Q4_K_M | con `graph_query` | 5/10 | 22 (0 / 1) | ≈ 10 tok/s | ≈ 29 tok/s |
| Qwen3 1.7B Q4_K_M | sin | 5/10 | 21 (0 / 1) | ≈ 12 tok/s | ≈ 31 tok/s |
| Qwen3.8 4B Q4_K_M | con | 6/7 (incompleta) | 21 (0 / 0) | ≈ 6 tok/s | ≈ 13 tok/s |
Fallos del 1.7B: cambios de archivo, tareas de varios pasos, una respuesta sin usar herramientas. Sin llamadas mal formadas en ningún caso. Límites: el comprobador de T4/T9 no se revisó; una sola pasada por tarea; sin repeticiones; RAM del servidor hasta 4,4 GB (1.7B) y 5,4 GB (4B) por el mapeo del modelo. No generalizar al teléfono.

## 2026-12-26 · Fotos pro en el teléfono (Debian de la app, 4 núcleos de 2,15 GHz + 4 de 1,6 GHz, solo CPU)
Debian trixie-slim limpio (el mismo `rootfs` de la app) dentro del Debian de la app, bajo PRoot `--link2symlink`.

| Medida | Valor |
|---|---|
| Real-ESRGAN x4plus, tesela de 288 px (8 hilos) | 42 s (28 s dentro del flujo) |
| Real-ESRGAN compacto `realesr-general-x4v3`, tesela de 288 px | 2,6 s (8 hilos) · 3,7–3,9 s (4 hilos) |
| SCUNet (quitar ruido), tesela de 288 px | 6,5 s (8 hilos) · 10,5 s (4 hilos) |
| torch de CPU (índice de PyTorch) vs. el de PyPI en ARM | 0,8 GB vs. 5,6 GB por entorno (el de PyPI trae CUDA 13, `nvidia` 3,5 GB y `triton` 0,9 GB) |
| Ampliar: instalación desde cero + 3 fotos (una omitida por grande) | 262 s; una de 640 px ≈ 30 s (antes, con x4plus, 4 min 16 s) |
| Mejorar (4 pasos): instalación ≈ 5,5 min; foto de cámara reducida a 2048 px | ≈ 10,5 min; 640 px: 84 s; 160 px: 32 s |
| Quitar marcas: instalación + 3 fotos | 503 s; ≈ 45 s por foto (también la de 12 MP) |
| IOPaint: borrar una zona en 640 px con LaMa | 15,4 s |
| Image Extender: `npm install` + `next build` | ≈ 2,5 min; arranca en 0,7 s |
