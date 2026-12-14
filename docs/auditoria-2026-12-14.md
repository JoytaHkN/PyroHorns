# Auditoría del 2026-12-14

Pedida por el usuario: fallos y mejoras, distribución de botones y aplicaciones, seguridad, que las apps basadas en otras se parezcan a su origen y que cada cosa llame a la aplicación que corresponde. Sigue a `docs/auditoria-2026-12-11.md`. Revisado con lectura de código, comprobaciones automáticas (rutas, secretos, dependencias) y las pruebas (130 archivos). **Nada de esto se probó en el teléfono.**

## Arreglado en esta vuelta
1. **Los avisos no abrían su pantalla.** El aviso guarda una ruta (`/finanzas`, `/note?id=…`, `/materia-drive`) pero `parseRoute` solo entendía conversaciones, Taller y Transmitir: tocar el aviso de Finanzas (ya desde antes), de una nota con recordatorio o de la materia de Drive solo abría la app. Ahora entiende esas tres rutas y nada más (lista cerrada; un aviso manipulado no abre pantallas arbitrarias). `tests/notice-route.test.ts`.
2. **El asistente leía notas bloqueadas y de la papelera.** «Busca en mis notas», la herramienta `notas` y `list` no pasaban por el bloqueo. Ahora, con el bloqueo puesto y sin desbloquear, contestan «están bloqueadas», y la papelera nunca se lee (`notes-access.ts`).
3. **Un enlace magnet o `.torrent` que llegaba de otra app se bajaba solo.** Ahora se muestra y se confirma (misma regla S11 que las notas compartidas).
4. **El aviso de una nota** dejaba su título en la pantalla de bloqueo y en las copias de seguridad. Con el bloqueo de notas puesto el texto es genérico, y las preferencias de avisos quedan fuera de la copia (`with-backup-rules.js`).
5. **Marcar una casilla desde la tarjeta subía la nota al principio**; ahora conserva su fecha.
6. **El correo de Finanzas se leía en cada vuelta a la app**; ahora a lo sumo cada 5 minutos.
7. **Botones:** «Materia Drive» tiene su lugar en el menú (Aprender), además de los atajos en Cuadernos y Ciberseguridad.

## Seguridad: lo comprobado
- **Rutas:** las 48 que usa el código existen como pantalla (comprobado con un guion).
- **Secretos:** ningún archivo versionado trae llaves, claves privadas ni tokens (búsqueda por patrones); la firma y las contraseñas viven fuera del repo.
- **Órdenes que llevan texto del usuario:** torrents (`quote`), rclone (`quote`, lista de archivos aparte), SSH (`sshTarget` valida `usuario@equipo`; la llave pública se valida con expresión regular antes de ir a una orden), Finanzas (`agentCommand` con `quote`). Sin inyección encontrada.
- **Solo lectura en Drive:** `lsjson` y `copy` hacia la copia local; nunca `sync`, `move` ni `delete` (hay una prueba que lo exige).
- **Texto que sale del teléfono:** solo si eliges un modelo de la nube (materia de Drive y lectura de avisos del banco); «el del chat» nunca va a la nube.
- **Copias de seguridad:** Linux (donde viven sesiones y la copia de Drive), la clave del almacén seguro y los avisos quedan fuera.
- **Tráfico sin cifrar:** solo hacia 127.0.0.1 (vista previa del Taller y motor de Mi PC).
- **Dependencias** (`npm audit`, solo lo que va en la app): 1 crítica en `cross-spawn` y 7 moderadas. La crítica afecta solo a Windows y a herramientas de compilación (el servidor de desarrollo), no al APK. Las moderadas vienen de `minimatch` (herramientas de Expo) y `css-what` (dentro de `react-native-svg`, de HeroUI): sin arreglo disponible sin cambiar de versión mayor de Expo. Se vigilan; no se tocan.
- **SSH de Mi PC:** llave propia, solo 127.0.0.1, latido, sin terminal, huella del PC confirmada por ti, y pasos para cerrar el PC (`kubuntu/README.md`).
- **Pase de la app:** huella o clave del teléfono tras la pantalla de carga; vuelve a pedirse tras 1 minuto fuera.

## Seguridad: límites que quedan (sin decidir)
- El PIN de las notas protege la pantalla; la base ya está cifrada con la clave del teléfono. No hay un PIN que cifre la base como en Open Keep.
- `allowBackup` está activo (la base cifrada se copia; su clave no). Es lo elegido el 2026-12-04.
- El motor de Mi PC no pide llave de API (solo escucha en 127.0.0.1 del PC y viaja por el túnel).

## Parecido con las aplicaciones de origen
| App de origen | Qué trae PyroHorns | Qué falta |
|---|---|---|
| Tally (Finanzas) | cuentas con saldo, un toque por gasto, transferencias, ajustes, préstamos por persona, patrimonio, historial con filtros y deshacer, resumen día/semana/mes/año, ocultar saldos, calculadora, respaldo y CSV, widget | varias monedas (descartado), colores del fondo de pantalla (Material You), traer datos de la app original (descartado) |
| NotebookLM / SurfSense / open-notebook | fuentes, chat con citas, notas, informe, tabla, cuestionario, presentación, audio a 1–4 voces, nivel de contexto por fuente | video, infografías, compartir, fuentes de YouTube, investigación profunda |
| PlayBridge / Nova | cola, M3U/IPTV, calidades HLS, navegador con detección, escanear página, historial y favoritos, DLNA y Chromecast | receptor propio en la tele, subtítulos externos, mando táctil, servidores de red (SMB/UPnP), descargar HLS |
| Open Keep / Google Keep | tarjetas de color, fijar, etiquetas, listas con casillas, recordatorios, archivo, papelera de 7 días, orden propio, bloqueo con PIN y huella, importar Keep (Takeout) y `.md`, exportar | notas con imagen, dibujo o voz, PIN que cifra la base |
| Gadgetbridge (Salud) | lee su export | sincronizar en vivo, emparejar el reloj desde la app |
| Cliente de torrents | magnet, `.torrent`, búsqueda en páginas, con sesión, cola, a Descargas y a Transmitir | elegir archivos dentro de un torrent, límite de velocidad, sembrar, programar |
| Terminal (Termux) | Debian con pestañas, teclas especiales, flotante, kit de herramientas | múltiples sistemas (Alpine se quitó a pedido) |

## A qué aplicación llama cada cosa
- Magnet y `.torrent` → Torrents (filtros en `app.json`). `.ics` y enlaces de calendario → Agenda. Texto, imágenes, audio y video compartidos → Notas, chat y Transcribir. Los avisos abren Finanzas, la nota o la materia de Drive (corregido hoy).
- Notas: Menú → Notas abre `/agenda` (se llama «Notas y tareas»). Los ajustes de notas están en el engranaje de esa pantalla.

## Hecho después de la auditoría (mismo día)
- Sincronizar las notas con Drive, OneDrive o Dropbox (rclone), arrastrar tarjetas para reordenar, WebDAV (NAS, Nextcloud) y widget de notas.

## Propuestas (no hechas)
- Ninguna pendiente de esta auditoría.
- Pasar `/agenda` a llamarse «Notas» en el título para que coincida con el menú.
