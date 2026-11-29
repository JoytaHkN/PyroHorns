# Guion de prueba · v0.2

**Lo más cómodo: Ajustes → Autoprueba.** Recorre toda la lista de `pruebas-movil.md`: lo que puede lo comprueba sola
(sin llamar, crear ni abrir nada) y el resto lo marcas allí con «Pasa» o «Falla», saliendo a probar y volviendo cuando
haga falta. El resultado queda en `APK IA/diagnosticos/`: dile a tu agente «lee la autoprueba».
Para comparar los modelos de voz, descarga antes el grande en Ajustes → Voz. Este guion queda para hacerlo a mano.

Unos 25 minutos. Cada frase va en **un mensaje aparte** (la app atiende una petición por mensaje). Cambia `<contacto>` por
uno tuyo y `<parte>` por solo el comienzo de su nombre. Anota los códigos que fallen (por ejemplo «fallan A3 y C2»).
Entre paréntesis, las casillas de `pruebas-movil.md` que cubre cada paso.

## 0. Preparación
1. Instala la última compilación. En Modelos activa «Todo el almacenamiento».
2. Ajustes → Diagnóstico del motor → enciende **«Incluir textos»**.
3. Ajustes → Asistente: **Automático**. Usa el modo General (LFM3).
4. En Contactos, marca como favorito a quien vayas a nombrar.

## A. Escribiendo (chat nuevo)
- **A1** `Cuéntame con detalle la historia de la computación` → aparece palabra a palabra, no de golpe (54, 50).
- **A2** Mientras escribe, pulsa **Detener** → se queda lo escrito (56).
- **A3** `¿Puedes llamar por teléfono?` → no dice que no tiene acceso (60).
- **A4** `puedes llamar a <contacto>` → abre el marcador o pregunta cuál (57). No pulses llamar.
- **A5** `quiero llamar a <contacto>` → igual (57).
- **A6** `llama a <parte>` → lista los parecidos; toca uno → marcador (58, 22).
- **A7** `llama a P` → pregunta a quién (22).
- **A8** `anota comprar pan` → «Nota guardada»; menú → **Notas** la muestra; luego «Deshacer» (9, 32).
- **A9** `agenda dentista mañana a las 10` → título «dentista», sin burbuja vacía; luego «Deshacer» (25).
- **A10** `abre el calendario del 17 de septiembre` → abre Calendario en esa fecha y no crea nada (6).
- **A11** `qué hora es` → responde al instante.
- **A12** `Escribe un título y una palabra en cursiva sobre Linux` → se ven con formato (13).
- **A13** `dame un script en Python que ordene fotos por fecha` → «Copiar código» funciona (15).
- **A14** `necesito que organices una reunión con el equipo el viernes` → si el modelo propone un evento, espera tu toque (7).
- **A15** Activa el globo: `cuáles son los comandos más usados de Linux` → responde con sus palabras, con fuentes (14, 26).
- **A16** Mira cualquier respuesta: iconos y datos en una fila, copiar junto a tu mensaje (45). Doble toque no hace nada (46).

## B. Dictando (botón del micrófono)
- **B1** Dicta una frase con una pausa corta en medio → no se corta antes; se corta solo al callar o al tocar el micrófono (1, 34).
- **B2** Al terminar aparece enseguida «Pasando tu voz a texto…» y luego tu frase en el cuadro, sin enviarse (42, 48).
- **B3** Dicta `el niño realiza la tarea para el colegio` → tal como lo dijiste (43). Repite con dos frases largas (49).
- **B4** Dicta `llama a <contacto>` y envía → nombre bien o candidatos (44, 23).
- **B5** Con música de fondo y sin hablar → «No te escuché», no se escribe «[Música]» (2).
- **B6** Ajustes: «Responder en voz alta» activado; dicta una pregunta y envíala → la lee (8).
- **B7** Dicta `agenda dentista mañana a las 10` → el título es «dentista», sin coma (24). «Deshacer».

## C. Modo de voz (cuadro vacío → botón de ondas)
- **C1** Se abre; el círculo se mueve con tu voz (35, 36).
- **C2** Di `qué hora es` → la lee y vuelve a escuchar solo (37).
- **C3** Di `cuéntame un chiste largo` → empieza a leer antes de terminar de escribir (55, 52).
- **C4** Mientras habla, toca el círculo → se calla y escucha (47).
- **C5** Di `llama a <parte>` → dice los contactos; responde `el primero` → marcador; al volver sigue escuchando (39).
- **C6** Di `busca en internet qué es Linux` → busca y lee (40).
- **C7** Cambia el asistente a **con un toque**: di `agenda dentista mañana a las 10` → pregunta; di `sí` (41). Luego vuelve a Automático.
- **C8** Deja pasar un minuto sin hablar: la pantalla no se apaga (37). Sal con la **✕** (47).

## D. Pantallas
- **D1** Chat nuevo y abre el teclado → la mascota no tapa la barra (29).
- **D2** Selector de agente → nube plegada; abre una sección y una empresa; elige un modelo sin clave puesta → avisa (30, 18).
- **D3** Ajustes → Agente en la nube → cada proveedor es una línea; no hay texto sobre tu cuenta (31, 28).

## E. Otros modelos
- **E1** Nemotron 3 Nano 4B: `dame un script para renombrar archivos` → texto real, no «Primera respuesta» (21, 16).
- **E2** Dory: `hola, ¿qué puedes hacer?` → responde (17).
- **E3** Con una respuesta larga a medias, cierra la app desde recientes y vuelve → el Diagnóstico no lo llama fallo del motor (27).

## F. Informe
1. Diagnóstico → **Generar informe completo** → **Guardar en APK IA/diagnosticos**.
2. Apaga «Incluir textos» (se borran). Genera otra vez: ya no debe salir la sección «Textos» (53).
3. Dime «lee el informe» y los códigos que fallaron.
