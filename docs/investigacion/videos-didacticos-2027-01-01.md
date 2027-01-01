# ¿Conviene generar videos didácticos en el apartado de aprendizaje? (P096, 2027-01-01)

**Respuesta corta: sí, pero como complemento corto y solo donde la materia ya viene ordenada en pasos.** Donde más rinde es «Aprender informática»
(60 lecciones). En Cuadernos ya existe un video, que se puede mejorar con la misma técnica. En Bandit, Material abierto y Mis documentos no conviene.

## 1. Lo que se tiene hoy
| Apartado | Materia | Video hoy |
|---|---|---|
| Aprender informática | 6 cursos, **60 lecciones** con diagrama paso a paso, simulador, repaso y práctica en la terminal | No |
| Cuadernos → Estudio | 16 herramientas sobre tus propias fuentes (guía, cuestionario, línea de tiempo, presentación…) | Sí: «🎬 Video con imágenes y voz» de una presentación (diapositivas de texto; ilustraciones opcionales, ≈ 3 min cada una) |
| Ciberseguridad | 20 bimestres, 49 asignaturas, 28 tarjetas de repaso en 3 mazos y lecciones enlazadas a los cursos | No |
| Bandit | 34 niveles de práctica en la terminal | No |
| Material abierto / Materia desde Drive / Mis documentos | Fuentes externas o propias, sin estructura fija | No |

## 2. Qué hace que el video de referencia enganche (y cómo se traduce)
Video de 35 s: el mismo juego de un caza al que cada «prompt» le suma una capa de realismo.
1. **Gancho**: arranca con una pregunta o un contraste («le pediste X y te dio esto») → en la lección, la pregunta de «predice».
2. **Un solo sujeto que no cambia** y al que cada paso le suma una capa, con **contador grande «1/6…6/6»** → el diagrama de la lección, que ya se revela por pasos.
3. **Titular corto** y **subtítulos que se encienden al ritmo de la voz** → primera idea de cada paso, palabra a palabra.
4. **Una barra de luz (wipe)** entre «antes» y «después» → entre el estado anterior y el nuevo del diagrama.
5. **«Antes y después»** al final y una **invitación** clara → el diagrama apagado contra el completo y «pruébalo en el simulador».
6. Cada escena dura pocos segundos y la barra de avance muestra cuánto falta.

## 3. Por qué sí (y por qué con cuidado)
- **A favor** (aprendizaje multimedia, Mayer): imagen que se construye por partes y narración a la vez rinden más que texto solo; partir en trozos cortos y señalar lo importante ayuda; los videos breves se miran hasta el final más que los largos.
- **En contra**: mirar sin hacer produce la «ilusión de saber». Por eso el video **no sustituye** al simulador ni a la práctica; termina empujando a ellos, y arranca con una pregunta para pensar (predecir).
- No se midió aquí si mejora el aprendizaje de este usuario: es una hipótesis razonable, no un dato. Conviene probarlo con unas pocas lecciones y ver si se usa.

## 4. Veredicto por apartado
| Apartado | ¿Video? | Qué clase |
|---|---|---|
| **Aprender informática** | **Sí** | Video de la lección (30–120 s) armado **sin modelo ni internet** con lo que ya tiene cada lección. Hecho el guion para las 60: mediana 64 s, 17 de ellas ≤ 60 s, ninguna pasa de 2 min |
| **Cuadernos → Estudio** | **Mejorar el que hay** | Aplicar al video de la presentación el contador, el titular, los subtítulos y el wipe; y «Explicación animada» (anatomy/seecode/teardown) a pedido |
| **Ciberseguridad** | **Sí, indirecto** | En cada asignatura, botón «Ver la lección en video» hacia los cursos de Aprender; y un «video de repaso» de las 28 tarjetas (pregunta, pausa, respuesta) |
| Bandit | No | Se aprende haciéndolo; a lo más un video de 40 s que explique cómo se juega |
| Material abierto, Drive, Mis documentos | No | Contenido ajeno o sin estructura; para eso ya está «Estudio» sobre tus fuentes |

## 5. Cómo se haría y cuánto cuesta (tres caminos)
Hecho y probado hoy: el **guion** (`src/lib/aprender/video.ts`, con prueba para las 60 lecciones) y un **reproductor de prueba** (`docs/videos-aprender/`) que dibuja las escenas con las técnicas de arriba.

| Camino | Qué es | Costo / límite |
|---|---|---|
| **A · Reproductor en la app** (recomendado para empezar) | «▶ Ver como video» en cada lección: el mismo reproductor dentro de la app, con la voz del teléfono leyendo cada escena | Instantáneo, sin archivos ni modelos, sin internet. No se guarda ni se comparte como `.mp4` |
| B · Exportar a `.mp4` | Cuadros con Chromium del Debian + voz del teléfono (`voiceToFile`) + ffmpeg, a Películas → PyroHorns → Aprender | Un cuadro tarda ≈ 1,4 s en un PC arrancando Chromium cada vez; un video de 90 s a 10 cuadros por segundo son ≈ 900 cuadros: **decenas de minutos en el teléfono**, en segundo plano. Hace falta instalar ffmpeg, Chromium y la fuente de emojis (`fonts-noto-color-emoji`, ≈ 10 MB, licencia libre) |
| C · Explicación animada con agente | Un agente (OpenCode o Claude Code) arma una página con `anatomy`, `teardown` o `seecode` para una lección | Ya existe en «Estudio»; tarda minutos y gasta cuota del agente; da figuras 3D y diagramas más ricos que el reproductor |

Recomendación: **A ahora** (es lo que da el beneficio con menos riesgo), **C** ya existente para lecciones de hardware o sistemas donde un 3D aporte, y **B** solo si se quiere compartir los videos.

## 6. Decisiones que quedan para el usuario
1. ¿Se hace el camino A en «Aprender informática»? ¿Con voz del teléfono siempre o con un interruptor?
2. ¿Se aplica la técnica también al video de Cuadernos?
3. ¿Se hace el «video de repaso» de las tarjetas de Ciberseguridad?
4. ¿Hace falta exportar a `.mp4` (camino B)?
