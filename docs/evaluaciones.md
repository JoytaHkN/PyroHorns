# Evaluación de tareas hechas por los modelos locales

> Plantilla de puntuación para M2 («10–20 pruebas en español por modo con resultados anotados») y primeras evaluaciones.
> Sin datos personales: el texto citado es solo el de la tarea.

## Rúbrica (0–10: cinco criterios de 0 a 2)
1. **Cumple lo pedido:** hace lo que se pidió, no una versión de juguete.
2. **Correcto:** funciona o es técnicamente cierto (el código se ejecuta con casos reales; el plan no afirma cosas falsas).
3. **Coherente con el contexto:** respeta la instrucción del sistema, el perfil («respuestas precisas y concisas») y las decisiones del proyecto.
4. **Completo:** casos límite, riesgos, criterios de aceptación, orden y plazos creíbles.
5. **Claro y conciso:** sin repeticiones ni texto inventado.

## 2026-12-01 · «Escribe un script para ordenar fotos por fecha» (modelo LFM3 1.7B) → **2 / 10**
| Criterio | Puntos | Por qué |
|---|---|---|
| Cumple | 1 | Ordena una lista de diccionarios en memoria; no lee carpetas, ni EXIF, ni fecha de archivo, ni mueve o renombra fotos. |
| Correcto | 0,5 | Probado: la versión que el propio modelo da por «correcta» **ignora la hora** (dos fotos del mismo día quedan en el orden de entrada: 18:00 antes que 08:15) y **falla con `TypeError`** si una foto no tiene fecha. Deja el comentario «Esto no funcionará correctamente» y una línea inalcanzable (`… if False else None`). |
| Coherente | 0,5 | Python válido y bloque de código, pero ignora «prefiero respuestas precisas y concisas». |
| Completo | 0 | Sin EXIF, sin zonas horarias, sin carpetas, sin pruebas. |
| Claro | 0 | 3 490 caracteres: tres funciones casi iguales (`obtener_fecha`, `obtener_fecha_solo`, `obtener_fecha_dict`) con un bucle de `strptime` sobre cortes arbitrarios que nunca llega a analizar la hora. `sorted(fotos, key=lambda f: f['fecha'])` hacía lo mismo en una línea. |

## 2026-12-01 · «Planifica la creación de una app de Android con las funciones de Notion y AppFlowy, instalable también en Kubuntu» → **4 / 10**
(Respuesta a «Continua con este proceso»; modelo probablemente Nemotron Bolt, el elegido ese día. Tardó 6 min 14 s: ≈ 2,7 tokens/s con el teléfono a más de 40 °C.)

| Criterio | Puntos | Por qué |
|---|---|---|
| Cumple | 1,5 | Da fases con duraciones (1 + 3 + 2 + 2 semanas) y elementos de interfaz. No profundiza en las funciones de Notion (bases de datos, relaciones, plantillas, sincronización). |
| Correcto | 0,5 | Propone **MySQL** en Android, un backend **Flask o Django** para una app que debe funcionar sin conexión, **Jupyter Notebook** para probar un backend y una herramienta «**buildo**» que no existe. |
| Coherente | 0,5 | Elige React Native para Android y luego **PyQt, QML o wxPython** para Kubuntu: no reutiliza nada. Presenta «elegir el framework» como paso futuro cuando el proyecto ya usa Expo y ya decidió (P28) hacer notas propias con AppFlowy externa por su licencia AGPL. |
| Completo | 0,5 | Sin riesgos, sin criterios de aceptación, sin licencias, sin sincronización ni modo sin conexión; 8 semanas para algo equivalente a Notion no es creíble. |
| Claro | 1 | Estructura legible, pero con palabras inventadas («inriquecesivos», «visualizado», «lista completa y funcionalidad»). |

**Lo que no llegó a producirse:** las dos primeras peticiones de planificación (11:57 y 12:02) y las tres de «Empieza a escribir el código» (12:15, 12:17 y 12:19) **no tienen respuesta guardada**: Android cerró la app por falta de memoria a las 12:05, 12:21 y 12:41 mientras el modelo, de unos 5–6 GB, generaba. Nota del código pedido: **sin entregar**.

## Qué cambia en el plan
- M2 mide por modo con esta rúbrica y con casos reales ejecutados (no solo leídos).
- Los modelos pequeños no deben planificar proyectos grandes sin contexto: para «Planificación» conviene una instrucción que cite las decisiones del proyecto, o la nube.
- La velocidad (≈ 2,7 tok/s) y los cierres hacen inviable Bolt para conversar: ver la regla de memoria (P66).
