# Auditoría del 2026-12-11

Código en `ef1994f`, APK p458. Pedida por el usuario: seguridad, vista, rendimiento, uso y practicidad.

**Cómo se hizo:** lectura del código; manifiesto y reglas del APK (androguard); capturas de 40 pantallas con la versión web
(además, angosto, oscuro y tablet); búsqueda de claves en el historial; `npm audit`; informe técnico del teléfono del 10-12 (compilación 435).
**No cubierto:** pruebas en el teléfono, C++ de terceros, prueba de penetración. Las capturas son de la web, no de Android.

## Arreglado el 2026-12-11 (elegido: sí, B y «Deshacer»; sin probar en el móvil)
1 (elegir y compartir archivos copian fuera del hilo principal), 2 (opción B), 3 (nada de fuera elige pantalla), 4 («Deshacer»
en notas, tareas, proyectos, formas aprendidas y datos del perfil), 5 (queda la última copia), 6 y los códigos internos a la vista.
Hallado al arreglar: varias escrituras, copias y movimientos de archivos no se esperaban (exportar notas y agenda, importar un modelo,
la copia que lee Salud); corregido. La tabla describe el estado anterior.

## Primero (propuesto)
| # | Hallazgo | Gravedad | Estado | Arreglo propuesto |
|---|---|---|---|---|
| 1 | **La app se congela al elegir un archivo grande o de la nube** (ANR del 09-12 23:56). El selector lo copia en el hilo principal (traza: `onActivityResult → openInputStream`; `expo-document-picker`, `copyDocumentToCacheDirectory`) | Alta | Causa confirmada | Elegir sin copiar y copiar aparte, en todos los apartados |
| 2 | **Copias de Android.** Entran `files/linux` (con las sesiones de Claude, Codex, OpenCode y GitHub, sin cifrar) y los avisos del banco pendientes. La copia en la nube tiene tope de 25 MB: si se pasa, no se guarda nada | Alta | Reglas vistas en el APK; sin probar | Decide (abajo) |
| 3 | **S11 se puede saltar:** otra app instalada puede abrir cualquier pantalla con datos (p. ej. rellenar un movimiento o un evento, o ponerse a transcribir) con un enlace de otro esquema. Solo se filtra `pyrohorns://` (`links.ts`) | Media-baja | Visto en el código del router; sin probar | Tratar todo esquema que no sea archivo como enlace de fuera |
| 4 | Notas y tareas se borran al mantener pulsado, **sin confirmar ni deshacer** (dentro de la nota sí pregunta). Igual: proyectos (papelera), formas aprendidas y datos del perfil | Media | Visto en el código | Decide: «Deshacer», confirmar o dejar |
| 5 | Cada cambio de formato guarda una copia de la base y **nunca se borra**: lo borrado sigue ahí (cifrado) y ocupa espacio | Media | Visto en el código | Conservar solo la última |
| 6 | En Kubuntu y la web, **Documentos sale en blanco** (`validatePath is not a function`) | Media | Reproducido | Aviso «solo en el teléfono», como Salud |

### Copias (2): opciones
- **A.** Como ahora (S8: incluir todo). La copia en la nube probablemente no se guarda.
- **B (recomendada).** Dejar fuera Linux, material, OCR, copias de la base y avisos del banco: cabe, las conversaciones se restauran y no viajan sesiones.
- **C.** Sin copias.

## Seguridad: lo demás
- Los flujos de GitHub usan acciones por etiqueta (`@v7`, `softprops/action-gh-release@v3`) y manejan la clave de firma. Opción: fijarlas por huella.
- Alertas de Dependabot **desactivadas** en el repositorio y 6 propuestas sin revisar (la más antigua, del 23-11).
- `npm audit`: 8 avisos (1 crítico). Son de herramientas de compilación (`cross-spawn` solo en Windows, `minimatch`), salvo `css-what` (lo usa `react-native-svg`).
- El motor de Kubuntu escucha en `127.0.0.1` sin clave: una página abierta en el PC podría usar el modelo (no tus archivos). Opción: clave al azar.
- El servidor de Transmitir no limita el largo de las cabeceras (solo desde la wifi y mientras transmite). Menor.
- **Bien:** sin claves en el historial; tráfico sin cifrar solo a `127.0.0.1`; el correo comprueba el certificado; claves y contraseñas en el
  almacén de Android; perfil de VPN y textos de diagnóstico fuera de las copias; vistas previas solo en `127.0.0.1`; componentes expuestos protegidos
  o inofensivos; habilidades fijadas a un commit; los `.zip` no escriben fuera de su carpeta.

## Rendimiento y estabilidad
- **Cierres «señal 9»:** el informe (compilación 435) muestra cierres con 3,0–3,5 GB; Qwen3 con 8192 ocupaba 3,2 GB (896 MB de memoria de la
  conversación). Desde la 447 va 4096 por defecto. **Falta un informe nuevo** para saber si paró.
- El teléfono marcaba temperatura «grave» al sacar el informe (chip 60 °C, procesador limitado): frena las respuestas.
- Fluidez buena (p90 ≤ 16 ms), salvo Finanzas (p90 91 ms, muestra pequeña).
- El APK pesa 127 MB; **67 MB son la voz incluida** (P47). Opción: descargarla la primera vez.
- Salud pasa la base entera de Gadgetbridge por la memoria de JavaScript para copiarla: conviene copiarla en nativo.
- Se cargan todos los mensajes al abrir (164 hoy: sin problema; vigilar si crece).

## Vista y uso
- Códigos internos a la vista: «(F1.5)» en Ajustes, «F4 (RAG)» en Proyectos (además desfasado), «(P95-b)» en Aprendizaje, «F1.5/TTFT» en Prueba de rendimiento.
- Nombres confusos: «Agenda» abre «Calendario»; hay otra pantalla «Agenda» (enlaces `.ics`); la ruta de notas se llama agenda.
- «Hace falta Debian…» (Auditoría, Nubes, Modelo 3D) sin botón para instalarlo.
- Botones pequeños de unos 34 dp (Android recomienda 48).
- Tablet: los accesos del menú lateral ocupan la mayor parte del alto; «Ciberseguri…» cortado.
- Modo claro: el texto de ayuda del cuadro del chat se lee muy pálido.
- Modo oscuro, teléfono angosto (320) y contraste del texto secundario: sin problemas serios.
