# Pruebas en el móvil

> Una casilla por comprobación, con el resultado esperado. Contesta al agente con los números que fallen
> («falla 3 y 7») y, si la app se cierra, con el informe de Ajustes → Diagnóstico del motor.
> **Para recorrerlas todas de una vez:** Ajustes → Autoprueba (P39): comprueba sola lo que puede y el resto lo marcas
> en la propia pantalla. Una casilla nueva aquí se añade también a `src/lib/selftest/checklist.ts` (una prueba lo exige).
> Todo está incluido en `APK IA/apk/PyroHorns-0.1.0-v0.2-p46-prueba.apk` (compilación 154 · 8f28a96); se instala encima de las
> anteriores desde la 97.

## Antes de instalar (una sola vez, P31-M8)
El APK nuevo lleva otra firma: **hay que desinstalar la app**, y se borra todo lo que guarda dentro: conversaciones,
notas y tareas, ajustes, claves de la nube, modelos importados a la carpeta de la app y el modelo de voz.
Copia antes lo que quieras conservar. Los GGUF de `APK IA/` no se tocan. Quien tenga `v0.1.0-alpha.1` no necesita desinstalar.

## Voz y acciones (P25, P26)
1. [ ] Con el micrófono, dictar una frase con una pausa de 1–2 s → no corta; corta a los 2,5 s de silencio o al tocar el micrófono.
2. [~] Dictar con música de fondo → no se envía «[Música]»; si no hay voz, avisa «No te escuché».
    - 2026-11-29 (autoprueba 131): a mano pasa; el modelo de voz grande escribió «R.I.P.» con música sintética (arreglado, sin probar).
3. [✗] Dictar un nombre de tus contactos → sale bien; si se corrigió, debajo aparece «Oí: …».
    - 2026-11-28: nombres cortos mal oídos (posiblemente «papá»); no apareció «Oí: …» (P32-3).
    - 2026-11-29: compilación 108: la corrección cambiaba palabras normales por contactos parecidos (arreglado en P35, casilla 43).
4. [~] «agenda dentista mañana a las 10» → «Evento guardado en «…»» y se ve en la app Calendario.
    - 2026-11-28: guardado en «Phone» y visible en Calendario, pero el título llevaba coma final (P32-4, arreglado: casilla 24).
5. [✓] «pon una alarma a las 7» → abre el Reloj con la hora para confirmar.
6. [ ] «abre el calendario del 17 de septiembre» → abre el Calendario en esa fecha y no crea nada.
7. [ ] En Automático, un evento propuesto por el modelo se crea solo y deja «Deshacer» (P89; la Autoprueba lo deshace al momento).
8. [ ] «Responder en voz alta» → lee en español.

## Asistente y planilla (P20, P24)
9. [ ] «anota comprar pan» → aparece en Ajustes → Notas y tareas.
    - 2026-11-28: salió la tarjeta «Nota guardada»; falta mirar la lista en Notas y tareas.
10. [~] «llama a <contacto>» → abre el marcador, sin llamar sola.
    - 2026-11-28: abre el marcador sin llamar; con nombres de 1–3 letras elige un contacto equivocado (P32-2).
11. [✓] Escribir «@» → sale el menú de comandos.

## Chat e internet (P15–P18)
12. [✓] Segundo mensaje con el mismo modelo → empieza sin volver a cargarlo.
    - 2026-11-28: el rastro muestra tokens «ya en memoria».
13. [ ] Respuesta con títulos y *cursiva* → se ven con formato.
14. [~] Globo + pregunta larga → «Se buscó en DuckDuckGo: «…»» y fuentes; el turno siguiente no cierra la app (LFM3 y Nemotron).
    - 2026-11-28: busca, pero LFM3 copia la lista de resultados en vez de responder (P32-6).
15. [ ] Bloque de código → «Copiar código» funciona.

## Modelos y nube (P19, P23)
16. [✗] Nemotron 3 Nano 4B → carga y responde.
    - 2026-11-28: carga, pero respondió con el ejemplo de la instrucción de sistema (P32-1).
17. [ ] Dory → carga y responde (anota si no).
    - 2026-11-28 (105): carga según el informe; falta ver una respuesta.
18. [ ] Selector de agente → agrupa por empresa; sin clave, avisa y lleva a Ajustes.
    - 2026-11-28: agrupa por empresa; falta comprobar el aviso sin clave.

## Versión instalada (P31, M4)
19. [✓] Ajustes, al final → «PyroHorns 0.1.0 (compilación 97 · c397791 · 2026-11-27) · GPL-3.0».
20. [✓] El APK se instala y abre; tras instalarlo, volver a importar un modelo y descargar el modelo de voz funciona.
    - 2026-11-28: instalado; modelos y dictado funcionan.

## Arreglos de P32 (APK posterior a la compilación 97)
Antes de la 23, marca como favorito en Contactos a quien vayas a nombrar.

21. [ ] Nemotron 3 Nano 4B: pídele un script → responde con texto, no con «Primera respuesta».
22. [✓] «llama a» y una sola letra → pregunta a quién; un nombre a medias → ofrece contactos para tocar; nombre completo → abre el marcador.
    - 2026-11-29 (autoprueba 121): en simulación: una letra pregunta, una parte ofrece candidatos, nombre completo marcaría directo.
23. [ ] Dictar el nombre de un favorito → sale bien (compáralo con la casilla 3).
24. [~] Dictar «agenda dentista mañana a las 10» → el título es «Dentista», sin coma.
    - 2026-11-29 (autoprueba 121): escrito, el título es «dentista»; la voz sintética se oyó «de entista» (P39-1).
25. [ ] Las acciones y opciones salen sin burbuja vacía; si genera sin texto visible, dice «Escribiendo…».
26. [✗] Globo con LFM3 → responde con sus palabras y cita [n], sin copiar la lista.
    - 2026-11-29 (autoprueba 131): seguía enumerando los resultados (arreglado quitando los títulos al modelo, sin probar).
    - 2026-11-29 (autoprueba 121): «qué es Linux» responde bien; «comandos más usados» enumera los resultados (P39-2).
27. [ ] Cerrar la app a mitad de una respuesta y volver → Diagnóstico no lo llama fallo del motor y las horas son las tuyas.
    - 2026-11-28 (105): las horas ya son las del teléfono; falta ver el título con un cierre nuevo (el rastro mostrado es el antiguo).
28. [ ] Ajustes → Agente en la nube → ya no aparece la frase sobre tu cuenta.
29. [ ] Chat nuevo con el teclado abierto → la mascota no tapa la barra superior.

## Pedido del 2026-11-28 (P33)
30. [ ] Selector de agente → la nube sale plegada («sin clave» y «con clave»); al tocar, empresas plegadas y al tocar una, sus modelos.
    - 2026-11-28 (105): las empresas salen plegadas con su número de modelos.
31. [ ] Ajustes → Agente en la nube → cada proveedor es una línea que se abre al tocar.
32. [ ] Menú lateral → «Notas», debajo de Termux, abre Notas y tareas.
    - 2026-11-28 (105): «Notas» aparece debajo de Termux; falta tocarla.
33. [–] (sin doble toque desde P35) Dictando, doble toque en la conversación → pone «Transcribiendo…» al instante (di si tarda en ponerlo).
34. [ ] El botón del micrófono empieza el dictado y otro toque lo termina; tocar el aviso «Escuchando…» también lo termina.

## Modo de voz (P34, compilación 108)
35. [ ] Con el cuadro vacío el botón muestra ondas y abre el modo voz; con texto, envía.
    - 2026-11-29: se ve el botón de ondas con el cuadro vacío.
36. [✗] En el modo voz, al hablar el círculo se mueve; pasa por «Transcribiendo», «Pensando» y «Respondiendo», y lee la respuesta.
    - 2026-11-28 (115): transcribe y responde, pero la respuesta no llega en directo (P37-1).
37. [ ] Al terminar de leer vuelve a escuchar solo; la pantalla no se apaga.
38. [–] (cambiado en P35: ver casilla 47) Tocar fuera mientras habla → calla y escucha; tocar el círculo o «atrás» → sale.
39. [✗] «llama a <nombre a medias>» → dice los contactos; di el nombre o «el segundo» → abre el marcador; al volver, sigue escuchando.
    - 2026-11-29 (autoprueba 131): a mano falla; falta saber qué se vio.
40. [~] «busca en internet …» → busca y lee la respuesta.
    - 2026-11-29 (autoprueba 121): en simulación busca; falta por voz real.
41. [ ] Con el asistente en «con un toque»: «agenda dentista mañana a las 10» → pregunta; «sí» lo guarda.
42. [ ] El botón del micrófono deja lo dictado en el cuadro, sin enviarlo.

## Dictado, espacio y voz (P35, APK posterior a la compilación 108)
43. [ ] Dicta en el cuadro tres frases normales con «para», «realiza», «pasado» → salen tal como las dijiste.
44. [✗] Dicta «llama a» y un contacto → el nombre sale bien o se ofrecen candidatos.
    - 2026-11-29 (autoprueba 131): falla a mano y con voz sintética; sin causa todavía.
45. [ ] El chat ocupa menos: copiar junto a tu mensaje; iconos y datos de la respuesta en una fila.
46. [ ] Doble toque en el chat → ya no hace nada.
47. [ ] Modo de voz: el círculo termina de escuchar o interrumpe; la ✕ abajo a la derecha sale.

## Fluidez y diagnóstico (P36)
48. [ ] Al terminar de dictar aparece al instante «Pasando tu voz a texto…» y luego tu frase, sin otra espera larga.
49. [ ] Dicta varias frases largas → la transcripción no es peor que antes (la ventana ahora se ajusta al audio).
50. [✗] Mientras espera: «Leyendo tu pregunta…» y frases que cambian, hasta que aparece la respuesta.
    - 2026-11-29 (autoprueba 131): a mano falla; falta saber qué se vio.
51. [✓] Diagnóstico → «Generar informe completo» → «Guardar en APK IA/diagnosticos» (con «Todo el almacenamiento») o «Copiar».
    - 2026-11-28 (115): informe guardado en `APK IA/diagnosticos/`.
52. [ ] En el modo de voz las esperas muestran los mismos mensajes y la ✕ sigue saliendo.

53. [~] Diagnóstico → «Incluir textos» encendido: al reproducir un fallo, el informe trae la sección «Textos»; al apagarlo, desaparece.
    - 2026-11-28 (115): la sección «Textos» aparece; falta comprobar que desaparece al apagarlo.

## Respuesta en directo y llamadas (P37)
54. [✓] La respuesta aparece palabra a palabra mientras se genera, no de golpe al final.
    - 2026-11-29 (autoprueba 121): primer fragmento a 335 ms.
55. [ ] En el modo de voz empieza a leer antes de que termine de escribir.
56. [✗] «Detener» a mitad de una respuesta → se queda lo escrito.
    - 2026-11-29 (autoprueba 131): la respuesta detenida quedaba como completa (arreglado, sin probar).
57. [✓] «puedes llamar a <nombre>» y «quiero llamar a <nombre>» → llaman o preguntan cuál.
    - 2026-11-29 (autoprueba 121): en simulación.
58. [~] Con solo una parte del nombre → lista los contactos parecidos y al tocar o decir uno, abre el marcador.
    - 2026-11-29 (autoprueba 121): en simulación pregunta entre candidatos; falta tocar o decir uno y ver el marcador.
59. [ ] Instalación nueva (o si nunca diste el permiso): al abrir, pide los contactos.
60. [✓] «¿Puedes llamar por teléfono?» → el modelo no dice que no tiene acceso.
    - 2026-11-29 (autoprueba 121): «Sí, puedo llamar por teléfono cuando me pidas como orden».

## Autoprueba y protección de datos (M7, M3-c, P38)
61. [✓] Ajustes → Autoprueba → Ejecutar: avanza sola, no llama ni abre nada y guarda `autoprueba-*.txt` en `APK IA/diagnosticos/`.
    - 2026-11-29 (autoprueba 121): avanzó sola y guardó el informe.
62. [ ] Al actualizar desde el APK anterior, conversaciones y notas siguen ahí.

## Voz grande e internet (P39)
63. [ ] Ajustes → Voz → «Modelo de voz grande» → se descarga, se activa y dictar sigue funcionando (compara con «base»).

## Orbe (P40)
64. [ ] El botón del modo de voz es un orbe de cristal oscuro con luz color fuego; en el modo de voz se mueve con tu voz al escuchar, al pensar gira
    parejo y al responder ondea sin brincos ni vueltas bruscas.

## Segundo plano (P41)
65. [✗] Pide una respuesta larga y bloquea el teléfono (o cambia de app) → al volver está completa; mientras trabaja hay un
    - 2026-11-29 (autoprueba 131): a mano falla; el aviso podía tardar 10 s (arreglado); falta saber si la respuesta quedó incompleta.
    aviso «PyroHorns» en la barra.
    - 2026-12-02 (autoprueba 225): a mano falla; Android cerró la app (señal 9) a mitad de una respuesta con 3 GB libres. Repetir tras
      permitir PyroHorns en «Inicio de aplicaciones» (Huawei) y quitar la optimización de batería. P70 registra el estado cada 30 s.

## Fuera de la app (P40)
66. [✓] Con el botón «PyroHorns» de los ajustes rápidos (o icono pulsado → «Hablar») y otra app abierta, el orbe baja sobre
    - 2026-11-29 (autoprueba 131): a mano pasa.
    lo que veías, escucha y responde; ✕, «atrás» o tocar fuera lo cierra.
67. [✓] Ajustes → «Asistente del teléfono»: se puede elegir PyroHorns y el gesto o botón del asistente abre el orbe
    - 2026-11-29 (autoprueba 131): PyroHorns se pudo elegir como asistente del teléfono (Huawei).
    (comprueba la viabilidad en Huawei; anota si no aparece).

## Vidrio satinado (P42)
68. [ ] Chat, menú y modo de voz se ven de vidrio con tonos fuego (oscuro y claro); deslizar y abrir el menú va fluido.

## Descargas (P44)
69. [ ] Modelos → «Descargar» en un modelo pequeño que falte → avanza, comprueba la huella y se puede usar; detener y volver a
    tocar continúa donde iba.

## Pedido del 2026-11-29 (19:16)
70. [ ] Escribir en el teclado sin hablar no produce texto; un «sí» corto sí se oye.

## Control automático (P45)
71. [ ] Autoprueba → «Control automático» → actívalo en Accesibilidad. Al ejecutar recorre las pantallas, guarda capturas en
    `APK IA/diagnosticos/capturas-…` y vuelve sola de Reloj, Calendario y marcador (no llama).

## Tipo de voz (P44)
72. [ ] Ajustes → Voz → «Tipo de voz»: davefx lee sin internet (modo avión); descarga sharvard (mujer) y daniela y suenan
    distintas; velocidad y tono cambian; el modo de voz usa la elegida, también al volver a abrir la app.
    - 2026-11-30 (compilación 164): ninguna voz propia cargó (paquetes fp16); se cambia a la variante normal.

## Dictado rápido (P48)
73. [ ] Con el modelo grande, una frase corta se transcribe claramente antes que en la compilación 164 (5–17 s). La
    Autoprueba indica «whisper rápido (dotprod)» bajo las casillas de dictado.

## Otros modelos de dictado (P48)
74. [ ] Ajustes → Voz → «Modelo de dictado»: Canary, Parakeet y Moonshine se descargan, se eligen y dictan. La Autoprueba
    (casillas 43 y 49) pasa la misma frase por cada modelo instalado: anota cuál acierta más y cuál tarda menos.

## Orbe C (P50)
75. [ ] El orbe nuevo (cintas de fuego con volumen, canto de color y halo) se ve entero en el cuadro de texto, sin corte
    abajo a la derecha, y el del modo de voz no desaparece al volver de otra app ni al cambiar de pantalla.

## Entorno del modelo (P55)
80. [ ] Pregunta «¿qué día y hora es?», «¿qué teléfono tengo?». Añade un dato en Ajustes → «Lo que el asistente sabe de ti» y pregunta «¿qué sabes de mí?».

## Alarmas, ciudad y perfil (P56)
81. [ ] Con el control automático encendido, «pon una alarma a las siete y media»: pulsa ✓ sola, dice «Puse la alarma…» y queda en el Reloj para una sola vez. Con el control apagado, pide tocar ✓.
82. [ ] «¿Dónde estoy?» pide permiso de ubicación; responde con la localidad más cercana, a cuántos km, y la siguiente.
83. [ ] Ajustes → «Lo que el asistente sabe de ti»: elige fecha (día, mes, año), género, país, idiomas e intereses; escribe un
    teléfono y un correo (se completan solos), pon una foto y pregunta «¿qué sabes de mí?».
    Al llamar a alguien con un nombre repetido, las opciones salen numeradas y no dice los nombres en voz alta.

## Globo en el orbe y contactos (P51)
76. [ ] Con el globo encendido en el modo de voz (o en el orbe de fuera), una pregunta busca en internet y responde claro, sin
    repetirse; «llama a …» y «agenda …» siguen haciéndose.
77. [ ] Con Canary, Parakeet o Moonshine elegido, dictar «llama a <contacto>» o solo un nombre encuentra a la persona.

## Preguntar por la agenda (P52)
78. [ ] «¿Qué tengo mañana?», «¿tengo reuniones el viernes?» y «¿qué tengo esta semana?», escritas y por voz: coinciden con
    tu calendario (horas y eventos de todo el día).

## Vías de búsqueda (P53)
79. [ ] Ajustes → «Búsqueda en internet»: «Probar todas» con la misma pregunta; anota cuál acierta y cuánto tarda
    (Gemini necesita la clave de Google en «Agente en la nube»). «Abrir en Google» abre el navegador. Con cada vía elegida,
    el globo del chat y del orbe responden y muestran sus fuentes.

## Otros fallos vistos el 2026-11-28 (compilación 97)
- Burbuja vacía encima de las tarjetas de acción y de las opciones (P32-5).
- Diagnóstico: llama «cierre del motor» a un cierre hecho por ti a mitad de respuesta, y muestra las horas en UTC (P32-7).
- Agente en la nube: un texto fijo habla del acceso de una cuenta concreta (P32-8).
- Pantalla de inicio con el teclado abierto: la mascota se monta sobre la barra superior (P32-9).

Leyenda: ✓ pasa · ✗ falla · ~ pasa con defectos · vacío: sin probar.

## Órdenes, abrir y rapidez (P58)
84. [ ] «¿Me puedes agendar una hora al dentista mañana a las tres pm?» la guarda a las 15:00 con título limpio; «muéstrame el
    calendario, ¿dónde quedó?» abre ese día; «abre mis alarmas» abre el Reloj; «¿qué hora es?» y «¿a dónde estoy?» contestan al
    momento, con «Chile».
85. [ ] Tres preguntas seguidas al modelo: la segunda y la tercera empiezan mucho antes. Una lista se lee mientras se escribe.
    En silencio o con ruido no envía frases inventadas.

## Dictado, voz y memoria del modelo (P60)
86. [ ] Dictar una frase que acabe en una palabra corta tras una pausa («pon una alarma a las… dos») y otra empezando a hablar
    nada más abrir el micrófono → no se pierde ninguna palabra. Con voz baja sigue entendiendo.
87. [ ] Modo de voz: la primera respuesta empieza a sonar antes; las frases cortas no se cortan al final ni quedan huecos largos.
88. [ ] Con LFM3, tres preguntas seguidas y luego otra conversación; enviar el informe (líneas «checkpoint» y «ya en memoria»).

## Datos de contacto y frases cortas (P61)
89. [ ] En una conversación nueva, con correo y teléfono escritos en el perfil: «¿cuál es mi correo?» y «dime mi número» los
    contesta la app al momento. «¿Qué sabes de mí?» y una frase sin sentido no dicen correo, teléfono ni dirección.
    «¿Puedes llamar por teléfono?» contesta que sí, sin preguntar a quién.
90. [ ] Dictar «el niño llega mañana» responde sin la pausa del repaso; «llama a <contacto>» y un nombre dicho solo siguen
    encontrando a la persona.

## Grabar frases, contacto guardado y dos datos (P62)
91. [ ] Autoprueba → «Grabar frases»: escribe el contacto, graba las frases en silencio y con el motor encendido (✓ en cada
    botón). Al volver a ejecutar, las casillas de voz dicen «tu voz en silencio» y «tu voz con ruido».
92. [ ] «Llama a mamá, la tengo guardada como Ma» busca «Ma»; «¿cuál es mi correo y mi número?» contesta los dos.

## Orbe de fuera con ventanas flotantes (P63)
93. [ ] Con otra app en ventana flotante, abre el orbe de fuera: sale más pequeño y arriba, junto a la barra de estado, y
    se ve entero. Si aún sale cortado, captura de pantalla y dónde estaba la ventana flotante.

## Franja de voz fuera de la app (P64)
94. [ ] Orbe de fuera: sale una franja de cintas a todo el ancho, pegada arriba; se mueve con tu voz, al pensar pasa un
    destello y al responder ondea. La hora y la batería se leen. Tocar la franja corta o interrumpe. Con otra app en
    ventana flotante se ve entera.

## Franja en el modo de voz de dentro (P65)
95. [ ] El modo de voz de la app muestra la misma franja arriba (no el orbe redondo), también con el tema claro, con la
    hora y la batería legibles. Se mueve al hablar; tocar la franja o el centro corta o interrumpe; la ✕ sale.

## Regla de memoria (P66)
96. [ ] Con LFM3 cargado y otras apps abiertas, elige «Nemotron 3.5 Bolt» y envía un mensaje: sale un aviso con lo que necesita y lo
    que hay libre. «Cancelar» deja LFM3 cargado y no pierdes nada; «Cargar de todos modos» lo carga (Android puede cerrar la app).
    Con LFM3, Qwen3 o Dory no sale aviso.

## Pendientes prioritarios (P69)
97. [ ] Autoprueba: arriba del todo sale «★ Pendientes prioritarios» con lo que falta marcar a mano. Al marcar una con «Pasa» o
    «Falla» desaparece de ahí y queda en su grupo. Lo que se pide de nuevo vuelve a salir arriba.

## Notas propias (F28-1, P30-1)
98. [ ] Notas y tareas → «Nueva nota»: escribe título y texto y sal (se guarda sola); aparece en la lista; búscala con el buscador;
    ábrela, edítala, mira la «Vista previa» y bórrala. En el chat: «busca en mis notas …» y «¿qué apunté sobre …?» las encuentran.
    (La Autoprueba ya comprueba sola crear, buscar, editar y borrar; a mano queda ver que las pantallas se ven bien.)

## Archivos con carpetas del sistema (P29-F1)
99. [ ] Ajustes → Archivos → «Elegir una carpeta» (selector de Android, sin «todo el almacenamiento»): entra, abre un texto o una
    imagen, y copia un archivo a otra carpeta aceptando el aviso: aparece allí; si ya había uno igual, queda «… (2)». Mover hace
    desaparecer el original. (La Autoprueba comprueba sola listar, leer, copiar sin pisar y mover con rutas normales.)

## Compartir a PyroHorns y apps predeterminadas (P28-F5)
100. [ ] En otra app comparte un texto y elige PyroHorns: se abre una nota nueva con ese texto; si sales sin «Guardar nota» no se
    guarda. Ajustes → Apps predeterminadas: al elegir PyroHorns para las notas sale el aviso de lo que se reemplaza (en Android 12
    explica que no se puede fijar como predeterminada y abre la pantalla del teléfono).

## Agenda propia y enlaces entre notas (F28-2, F28-3)
101. [ ] Ajustes → Agenda: «Nuevo evento», guárdalo, edítalo y bórralo. Apps predeterminadas → Agenda → PyroHorns: «agenda dentista
    mañana a las 10» lo crea en la agenda de PyroHorns (no en el Calendario del teléfono); «¿qué tengo mañana?» lo lee de ahí; vuelve
    a «Calendario del teléfono» al terminar. En una nota escribe [[Título de otra nota]]: sale el botón para abrirla o crearla y, en la
    otra, «Mencionada en». (La Autoprueba comprueba sola la agenda y los enlaces; a mano, ver las pantallas.)
102. [ ] Ajustes → Archivos abre «Gestor de archivos +» (o el explorador de PyroHorns si no está); Apps predeterminadas → Archivos permite cambiar. Notas, Agenda, nota, Eventos y explorador con vidrio satinado y botones de fuego (P76).
103. [ ] Ver una imagen (P77 V2): con Qwen3-VL 4B o MiniCPM-V 1B y su `mmproj` en `APK IA/` (o la carpeta de la app), el botón de imagen del chat adjunta una foto JPG/PNG y la describe en español; con texto en la foto, lo transcribe; con el botón «Texto» transcribe una foto con letras; «Describir» y «Transcribir texto» al abrir una imagen en Ajustes → Archivos; «Compartir» una foto de la galería a PyroHorns la deja adjunta en el chat; con un modelo sin visión avisa. La Autoprueba la lee sola si hay modelo y `mmproj`. Anota el tiempo y si se cierra la app.
104. [ ] Fuente nueva Sora (2026-12-03): chat, Ajustes, Notas y Autoprueba con la fuente nueva, en claro y oscuro, sin textos cortados ni desbordados.
105. [ ] Intro de arranque (P89/P91): una sola entrada (orbe de Android → intro → chat, sin «Continuar»); completa tras instalar, rápida después; un toque la salta.
106. [ ] Iconos 3D iguales en toda la app (P91): misma baldosa 3D en menú, chat, Agente (desplegables), Ajustes, Modelos y rendimiento; logos de los modelos.
107. [ ] Calor y memoria (P90): con el teléfono caliente la app sigue fluida (menos núcleos); tras 5 min sin usar se descarga el modelo y el siguiente mensaje lo recarga.
108. [ ] Ideas del día (P91): 3 noticias de hoy de programación/IA en el chat nuevo, en español cuando el modelo está listo; «Actualizar ideas»; sin internet, las de siempre.
109. [ ] Iconos legibles en oscuro (P92) y Ajustes → Apariencia → «Iconos de los modelos»: logos oficiales o iniciales.
110. [ ] M6-1/M6-2: plantilla oficial de cada modelo (Profundo apagado sin razonamiento a la vista; encendido razona) y bloques de acción siempre válidos.
111. [ ] P96/P70: aprende formas de decir (pregunta la primera vez), Ajustes → Aprendizaje (informe, sugerencias, olvidar, exportar) y atajos de segundo plano.
112. [ ] P97: leer la página del primer resultado solo si se pide («en detalle», «léeme la página»); 11, 29, 32, 45 y 46 ya son automáticas (con el control activado). (Compilación 308: «léeme la página» abre la fuente de la respuesta anterior, sin volver a tocar el globo.)
113. [ ] P94: VPN propia (WireGuard): importar .conf, alcance (solo PyroHorns / todo / todo menos), sigue con la app cerrada, mosaico de ajustes rápidos.
114. [ ] P85: generar imágenes (DreamShaper 8 LCM / SD 1.5 + LCM-LoRA, 6 pasos, traducción al inglés) y «Prueba de imágenes» en la Autoprueba (cada modelo, uno tras otro). (Compilación 306: DreamShaper en CFG 1 y «final rápido» (TAESD): comparar tiempo y calidad con los 442 s anteriores.)
115. [ ] P99: Autoprueba con pendientes arriba y «Ya marcadas antes» al final, guía de dónde tocar (anillo) y la misma frase de prueba en todas (favoritas).
116. [ ] Imágenes: «@dibuja» en el menú «@», elegir generador («Dibujar con:» y en Modelos), tocar la imagen para ampliarla, galería (álbum PyroHorns), compartir y descarga de complementos de visión dentro de la app.

### Cómo hablarle en las pruebas de dictado (guion único, 2026-12-03)
- Siempre el **mismo contacto**: el que escribiste en «Grabar frases». Nombre completo, como está guardado, despacio.
- **Sin música** salvo en la 2. Distancia normal del teléfono (30 cm).
- **1:** «Mañana tengo que ir al banco» … (pausa de 2 s) … «y después a la farmacia»; luego callar. Debe salir entera y cortar sola.
- **2:** música a volumen normal y no hablar 10 s: «No te escuché», nada escrito. Si escribe algo, anota qué.
- **3 / 23:** solo el nombre (sin «llama a»): debe salir igual que en tus contactos. Si no, anota qué escribió.
- **44:** «Llama a» + nombre completo: tarjeta para llamar a esa persona o 2-3 candidatos con ella.
- **77:** como la 44 con Canary o Parakeet elegido en Ajustes → Voz → Dictado.

