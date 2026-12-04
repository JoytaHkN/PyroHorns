# Bitácora P61–P72 (movida de ESTADO.md el 2026-12-02)

- **P61–P65 (sin probar a mano: 89–95):** datos de contacto fuera de los modelos (los contesta la app); «guardada como X» y dos datos a
  la vez; Autoprueba → «Grabar frases» (usa la voz del usuario); la franja «A · Cintas fuego» (85) es el orbe por defecto fuera de la
  app y en el modo de voz (el botón del cuadro de texto sigue redondo; el orbe de fuera se veía cortado con ventanas flotantes:
  causa sin confirmar y la franja aún no figura dibujada en los registros). **Criterios de cierre de v0.2 aprobados** (2026-12-01).
- **Autoprueba 216 (con grabaciones del usuario, silencio y ruido):** 21 bien, 7 fallan. Canary acierta con la voz real (24, 49, 73,
  74 en silencio; en ruido 43 dice «realizó» por «realiza»). Siguen 3, 23 y 77 por falta de `pruebas/audio/contacto.txt` (el
  usuario no lo escribió) y la 2 (arreglada en P66). **Las grabaciones con motor tienen ruido 0,004: no reproducen el problema
  del fin de habla** (el umbral topó en 0,03 en el auto): hace falta una con ruido fuerte. `AudioTrack_Buffer_Timeout`: 0 en los
  dos últimos informes (pocas lecturas: sin evidencia suficiente).
- **Cierres por memoria (08:48, 12:05, 12:41, 15:03):** Nemotron Bolt (RSS hasta 6,1 GB) + and-code abierto (2,2–4,6 GB libres).
  Los modelos de siempre (Nano 4B, Dory: ≈ 5 GB) no cambiaron con P60. Chat de planificación de 11:57–12:41 sin respuesta guardada
  y plan a 2,7 tok/s con el teléfono a 40 °C. Evaluaciones: `docs/evaluaciones.md` (script 2/10, plan 4/10).
- **Autoprueba 218 (LFM3):** 21 bien, 4 fallan (3, 23, 77, 44). La **regla de memoria funcionó** (20:52: avisó dos veces de Bolt con
  3 GB libres) y **no hay cierres nuevos** desde las 17:45. La 2 ya pasa. Con la voz del usuario Canary acierta 24, 43, 49, 73 y 74
  también con ruido. 3/23/77 (nombre solo) y 44 con ruido no llevan al contacto aunque el contacto ya está guardado: P67 añade al
  informe el parecido (sin nombres) para ver si es oído o búsqueda. Fotogramas lentos: solo durante la Autoprueba. La franja sigue
  sin aparecer en los registros (no se abrió el orbe).
- **Autoprueba 220:** mismos 4 fallos (3, 23, 44, 77) y **0 marcas a mano**. Causa de los fallos: la prueba comparaba lo oído con el
  primer contacto que coincidía con lo escrito (6 palabras) y no con lo escrito (2–3): el dictado acertó. Y causa de las ≈ 70
  casillas «sin probar»: **la Autoprueba borraba las marcas a mano en cada compilación nueva** (6 hoy).
- **Autoprueba 222:** 54 bien, 4 fallan, **33 marcas a mano (todas ✓)**, entre ellas 89–96 (franja fuera y dentro de la app, regla de
  memoria, ventanas flotantes). Capturas del usuario: la franja se ve bien en el modo de voz (tema claro) y sobre otras apps.
  Siguen 3, 23, 44, 77: lo oído se parece solo un 54–57 % a lo escrito (2 palabras de un contacto de 6): **el dictado de ese nombre
  falla de verdad** (Canary y whisper base). Propuesta: búsqueda de contactos por sonido (fonética española), sin decidir.
- **Autoprueba 225:** 57 bien, 5 fallan (3, 23, 44, 77 y **65**), 36 marcas a mano ✓ (36, 88, 97 incluidas). **65 falla:** Android mató la
  app (señal 9, «visible», 3 GB libres, térmico 0) a mitad de una respuesta en el modo de voz (la franja ya se dibuja: 1276×298). No es
  memoria ni calor; varios cierres del día tienen la misma forma. Causa sin confirmar: sospecha del gestor de energía de Huawei.
  **P70:** registro cada 30 s (`latido`: memoria, térmico, batería, pantalla, servicio) para verlo la próxima vez.
- **Autoprueba 229 (el usuario marcó todo):** 84 bien, 9 fallan; 64 marcas ✓ y 8 ✗ (1, 2, 3, 23, 44, 77, 65, 68, 85 con las auto).
  **Lentitud y fallos de pantalla: el teléfono está sin memoria** (swap 4 de 6 GB, 0,5 GB libres; con la app abierta 3,4–3,9 GB, y
  la Autoprueba completa llega a 5 GB con Nemotron y Dory). La app en sí va bien: tok/s 15 (como siempre) y fotogramas con p90 de
  8–10 ms. Los cierres «señal 9» ocurren con la app visible y 3 GB libres (sigue sin causa; el `latido` ya lo registra).


## P73–P75 (movido de ESTADO.md el 2026-12-04)
- **P75 (v0.3):** **F28-2 agenda propia** (Ajustes → Agenda; el asistente la usa si se elige en Apps predeterminadas), **F28-3 enlaces** `[[Título]]`
  y «Mencionada en», arreglo del 99 y campo «¿Qué pasó?» al marcar ✗. Autoprueba automática de agenda y enlaces; a mano la 101. Sin probar.
- **P74 (v0.3, P29-F1 + P28-F5):** Ajustes → **Archivos** (carpetas del selector del sistema; leer, copiar y mover con confirmación) y
  Ajustes → **Apps predeterminadas**; «Compartir → PyroHorns» abre una nota nueva sin guardarla sola. Comprobación automática de
  archivos; a mano 99 y 100. Sin probar.
- **P73 (v0.3, F28-1 + P30-1):** notas propias (editor con título y Markdown, buscador, «busca en mis notas…» en el chat). Prueba
  automática incluida; a mano solo la 98 (ver las pantallas). Sin probar.

