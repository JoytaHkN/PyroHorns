# Compartir con dispositivos cercanos, al estilo Huawei Share (propuesta, 2026-12-21)

**Estado: propuesta; no se implementa nada hasta elegir.** Pedido: analizar Huawei Share y replicarlo en PyroHorns.

## Cómo funciona Huawei Share (fuentes: soporte de Huawei)
1. **Descubrimiento por Bluetooth:** el teléfono anuncia que admite Huawei Share y busca otros cercanos.
2. **Transferencia por Wi-Fi Direct** (sin datos móviles ni emparejar): por eso activarlo enciende Wi-Fi y Bluetooth. Comparte canal con Proyección, Multi-pantalla, Beam y VPN (conflictos conocidos).
3. **Aceptación en el receptor:** el otro dispositivo pregunta antes de aceptar.
4. **Portátiles Huawei (OneHop):** emparejado con NFC; otros equipos, por la misma red Wi-Fi.
5. **Huawei Share Engine (Share Kit):** SDK propio para Android/Linux/Windows (hasta 80 MB/s). Es de Huawei, con cuenta de desarrollador: licencia y condiciones sin verificar; **no se integra sin decisión del titular** (regla de código de terceros).
6. Google Quick Share no es compatible con Huawei Share; su SDK para apps de terceros se anuncia para la primera mitad de 2027 y exige servicios de Google.

## Lo que PyroHorns ya tiene
- «Compartir» de un archivo (`shareFile`) abre la hoja del sistema: **Huawei Share ya aparece ahí para enviar**.
- Descubrimiento en la red local (NSD) y servidor HTTP temporal, en `PyroHornsCast.kt`.
- Falta: **recibir** desde otras apps (PyroHorns no es destino de «Compartir») y enviar a otro dispositivo sin pasar por la hoja del sistema.

## Opciones (de menor a mayor)
- **A. PyroHorns como destino de «Compartir»** (`ACTION_SEND`/`SEND_MULTIPLE`): desde Huawei Share, la galería o cualquier app se manda un archivo o texto a PyroHorns (adjunto del chat/Taller, nota, material). Pequeño. Solo recibir.
- **B. LocalSend (protocolo abierto, Apache-2.0)**: descubrimiento por multicast en la misma Wi-Fi y transferencia HTTPS con aceptación del receptor. Funciona con Windows, Linux, macOS, iOS y Android (con su app LocalSend) y con otro PyroHorns. Es lo más parecido a Huawei Share con PCs y teléfonos sin depender de Huawei ni de Google. Mediano; misma red Wi-Fi (o punto de acceso del teléfono).
- **C. «PyroHorns Share» propio con Wi-Fi Direct + Bluetooth** (el mecanismo real de Huawei, sin red): solo entre dos PyroHorns. Grande: permisos `NEARBY_WIFI_DEVICES`, Bluetooth y ubicación; difícil de probar sin dos teléfonos.
- **D. Huawei Share Engine**: hablar el protocolo real de Huawei con sus dispositivos. Depende de licencia y de Huawei; descartada hasta decidir.

## Recomendación
A primero (rápido, útil ya) y B después. C solo si hay dos teléfonos con PyroHorns y se necesita funcionar sin Wi-Fi. D no.

## B elegida (2026-12-21): protocolo LocalSend v2 — decisiones abiertas antes de programar
- **Licencia (corrección):** la app LocalSend es Apache-2.0, pero el repositorio del protocolo (`localsend/protocol`) **no trae archivo de licencia**. Se implementaría de forma independiente desde la descripción del protocolo (sin copiar código ni texto), no se empaqueta nada suyo; avisado al titular.
- **Resumen del protocolo:** descubrimiento por multicast UDP `224.0.0.167:53317` (anuncio JSON), registro `POST /api/localsend/v2/register`; envío `prepare-upload` (metadatos, el receptor acepta o rechaza, PIN opcional) → `upload?sessionId&fileId&token` (binario, `sha256` opcional) → `cancel`. Huella = SHA-256 del certificado (HTTPS) o texto al azar (HTTP).
- **A decidir:** (1) HTTPS (recomendado; certificado propio con Bouncy Castle) o HTTP; (2) recibir solo con la pantalla «Compartir cerca» abierta (recomendado) o con servicio en segundo plano; (3) destino: `Documentos/PyroHorns/Recibidos` con abrir/compartir/adjuntar (recomendado) o solo la carpeta.
- Siempre: el receptor confirma cada envío; PIN opcional. Kotlin sin compilar aquí: se hará por fases (recibir → enviar → destino de «Compartir» (A)) con build de Actions entre cada una.

## Decidido el 2026-12-21: implementar LocalSend «sin importar su licencia» (titular)
- Se implementa el protocolo v2 desde cero (no se copió código ni texto de LocalSend). Con los valores recomendados mientras no se contestó otra cosa: **HTTPS** (certificado propio en el Android Keystore, huella = SHA-256 del certificado), **recibir solo con la pantalla «Compartir cerca» abierta**, destino `Documentos/PyroHorns/Recibidos` (o carpeta privada de la app sin acceso a todos los archivos). Siempre el receptor confirma.
- Piezas: `PyroHornsLocalSend.kt` (servidor HTTPS mínimo, multicast UDP 224.0.0.167:53317 y barrido de la red como respaldo, envío), `src/localsend*.ts`, `lib/compartir-cerca.ts`, pantalla `/compartir-cerca` (Explorar → Compartir cerca).
- Límites de esta primera versión: sin PIN; sin verificar el certificado del otro al enviar (igual que LocalSend); sin modo «descarga por navegador»; no adjunta aún lo recibido al chat/Taller (solo «Compartir»); peers en HTTP sin cifrar no se alcanzan (Android bloquea el tráfico sin cifrar). **Kotlin sin compilar aquí ni probado con otro dispositivo.**
