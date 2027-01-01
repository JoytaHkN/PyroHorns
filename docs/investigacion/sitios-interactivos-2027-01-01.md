# Tres sitios interactivos de estudio (P095, 2027-01-01)

Tres videos de Instagram mostraban sitios para aprender con simulaciones. Se pidió: integrarlos si se puede y, si no, extraer su método y su
materia para mejorar lo nuestro. Todo lo que sigue sale de las páginas públicas, de los videos y de la API de GitHub; no se copió código ni textos.

## 1. ¿Se pueden integrar? No (regla de AGENTS.md: sin licencia clara, no se integra)
| Sitio | Qué es | Repositorio y licencia | Veredicto |
|---|---|---|---|
| **SimuVeda** (simuveda.in, laboratorio de diseño de sistemas) | Servicio con simuladores («Interactive Simulators for Learning by Doing»), rutas de estudio y entrevistas | Sin repositorio público. El laboratorio responde 401 (acceso restringido) | No integrable |
| **OS Visualized** (os-visualized.vercel.app) | Curso de sistemas operativos: 10 módulos, 55 lecciones con animaciones | Sin repositorio público hallado (búsqueda en GitHub); sin licencia publicada. Ya constaba en `lib/aprender/tipos.ts` desde P103 | No integrable |
| **Protocol Explorer** (protocol-explorer-alpha.vercel.app, de Dilum Sanjaya según el video) | Protocolos de red con paquetes animados | El único repositorio hallado (`AliShafiee2003/protocol-explorer`, mejora de una copia del original) **no tiene licencia** (`gh api` → `license: null`) | No integrable |

Tampoco se enlazan desde la app: la regla pide verificar la licencia antes de «enlazar o empaquetar», y aquí no hay ninguna. Si el titular decide
otra cosa, basta una ficha en «Material abierto» que abra el sitio en el navegador (queda como decisión suya).

## 2. Su método de enseñanza (lo que sí se puede aprender)
1. **Predice, prueba, explica** (SimuVeda, «Guided experiment»): primero una pregunta («¿qué pasará si…?»), luego el simulador con controles
   (tráfico, servidores, capacidad) y al final una explicación de lo que se vio («What just happened»).
2. **«Prueba esto»**: retos cortos y concretos para el simulador («con 800 req/s y 3 servidores, compara turnos y menos conexiones; el servidor lento es el que se ahoga»).
3. **Resumen de tres líneas** en cada tema: *What* (qué es), *Why* (por qué importa) y *Trade-off* (a cambio de qué).
4. **Rutas y niveles** con tiempo estimado («Beginner · 7 min», «Intermediate · 5 min»), un contador de avance (9 de 149) y «sorpréndeme».
5. **Un tema = un simulador que se mueve con tus cambios**, no un diagrama fijo (OS Visualized: «Tutorial · Playground · Exercises · Reference»).
6. **Vista por capas y paquete a paquete** (Protocol Explorer): se elige un protocolo, se ve viajar cada paquete y se puede inspeccionar lo que lleva.

## 3. Su materia frente a la nuestra
| Tema de ellos | Nosotros (antes) | Ahora (P095) |
|---|---|---|
| OS: procesos, planificación, concurrencia, memoria, E/S y almacenamiento, archivos, seguridad, virtualización, «todo junto» (55 lecciones) | 8 lecciones | **14**: + candados y semáforos, interbloqueo, reemplazo de páginas, diario (*journaling*), máquinas virtuales y contenedores, qué pasa al pulsar una tecla |
| Protocolos: HTTP, HTTPS, TCP, WebSocket… | 8 lecciones | **11**: + WebSocket, ICMP (ping y traceroute), SSH |
| Diseño de sistemas: balanceo, caché, expulsión de caché, pool de conexiones, límites, colas, candados distribuidos | 8 lecciones | **11**: + expulsión de caché, pool de conexiones, candados distribuidos con arriendos y tokens de cierre |

Todas las lecciones nuevas son propias (texto, diagrama, preguntas y práctica en la terminal de Debian; cada práctica se probó). Se añadió un simulador nuevo,
**«Quién sale cuando no cabe todo»** (FIFO, LRU, LFU y el óptimo), que sirve a la vez para páginas de memoria y para cachés, y se comprueba con los resultados de los libros
(15, 12 y 9 fallos; anomalía de Belady 9 → 10). El método (1 a 3) ya está en las lecciones: «🔮 Primero, predice», «🎯 Prueba esto» y «📌 En pocas palabras»
(las lecciones nuevas con simulador y seis de las antiguas: planificación, hilos, memoria, caché, límites y percentiles).

## 4. Lo que queda (no se hizo; a decisión del usuario)
- De OS Visualized aún no están: TLB y segmentación, asignación de bloques (FAT, índices), discos y SSD, DMA, permisos y aislamiento, sincronización clásica (productor-consumidor, filósofos).
- De Protocol Explorer: una vista de «inspeccionar el paquete» con sus cabeceras, y más protocolos (QUIC/HTTP/3, SMTP, MQTT, gRPC).
- De SimuVeda: el contador de avance por ruta, el tiempo estimado por lección y «sorpréndeme».
- Un «Explicación animada» o «Simulador 3D» de las lecciones nuevas, con las habilidades de animación, se genera bajo demanda en cada lección.
