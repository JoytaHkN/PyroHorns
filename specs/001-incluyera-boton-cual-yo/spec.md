# Spec: Botón para generar el salto de agente, lista de modelos compacta, OpenRouter como agente, orden por capacidad y ventanas de preguntas

## Resumen

Se quiere incluir un botón con el cual el usuario pueda generar el salto de agente de forma automática a petición suya, para poder generar el cambio (el paso al siguiente agente) sin pérdida de información. Además, los modelos de los agentes podrían mostrarse de forma más compacta, para no alargar la vista y perder espacio visual de las demás cosas con las que cuenta el app. Y OpenRouter debería aparecer como agente al igual que OpenCode, para poder ir seleccionando sus modelos y utilizarlos tanto en el Taller como en el chat general. Por último, el selector automático de agentes y modelos debe priorizar la capacidad del modelo (los mejores preparados primero) y después reducirse por falta de disponibilidad (cuota no renovada o no disponibles). Y cuando un modelo o agente necesite plantear preguntas, ideas o aprobaciones, estas deben presentarse en una ventana con opciones seleccionables, como los planteamientos de ChatGPT o Claude, no escrita directamente en el chat.

El salto de agente es la transición en la que, cuando el agente actual del pedido ha llegado a su límite de uso o ha terminado su turno, el pedido continúa con el siguiente agente listo: el primero de la lista que esté listo y con cupo, sin repetir un agente que ya chocó con este pedido. El salto pasa el pedido pendiente y lo que el agente anterior alcanzó a hacer, y el nuevo agente toma sus propios permisos, modelo y opciones.

## Para quién

- Al usuario del Taller, que usa los agentes para trabajar en sus pedidos, y al usuario del chat general, que comparte el mismo mecanismo de agentes.
- Al usuario que elige el modelo/agente en los selectores de la app.

## Historias de usuario

- Como usuario del Taller, quiero poder pulsar un botón flotante que genere el salto al siguiente agente listo de forma automática, para que el pedido continúe sin que yo tenga que elegir el siguiente agente a mano ni perder información.
- Como usuario del chat general, quiero el mismo botón flotante para poder generar el salto desde ese chat también.
- Como usuario, quiero que el salto no pierda información: el pedido pendiente y lo que el agente anterior alcanzó a hacer (pasos, archivos modificados, último mensaje) se pasan al nuevo agente.
- Como usuario de los selectores de agentes/modelos, quiero que la lista de modelos se pueda mostrar de forma compacta, para no ocupar tanto espacio visual ni alargar la vista.
- Como usuario, quiero que OpenRouter aparezca como agente al igual que OpenCode, para poder seleccionar sus modelos y utilizarlos tanto en el Taller como en el chat general.
- Como usuario, quiero que el selector automático de agentes y modelos priorice la capacidad del modelo, para que se utilicen siempre los modelos mejores preparados y después se vayan reduciendo por falta de disponibilidad.
- Como usuario, quiero que las peticiones tipo pregunta, ideas o aprobaciones del modelo o agente aparezcan en una ventana con opciones seleccionables, para que no se mezclen con la cola de espera ni generen conflictos de interés.
- Como usuario, quiero que las preguntas del selector automático de agentes y modelos (cómo seleccionar los modelos y qué proveedores integrar) también se presenten en una ventana con opciones seleccionables, para que no se mezclen con la cola de espera ni generen conflictos de interés.

## Requisitos numerados (R1, R2…) que se puedan comprobar

- R1: El botón existe y está disponible también mientras el agente actual sigue trabajando, pero solo genera el salto cuando el salto está disponible (el agente actual ha llegado a su límite de uso o ha terminado su turno).
- R2: Al pulsar el botón (cuando el salto está disponible), el sistema elige automáticamente el siguiente agente del orden configurado que esté listo (no haya chocado con su límite para este pedido), sin repetir un agente que ya chocó con este pedido.
- R3: El salto pasa el pedido pendiente y lo que el agente anterior alcanzó a hacer, sin pérdida de información.
- R4: El nuevo agente toma sus propios permisos, modelo y proveedor; el cupo se transfiere entre agentes según las reglas de relevo existentes.
- R5: Un pedido se pasa como máximo a 3 agentes; el botón no genera un salto si ya se pasaron los 3.
- R6: La lista de modelos de los agentes se muestra de forma de rueda, de forma que la vista no se alarga y no se pierde espacio visual para las demás cosas del app.
- R7: En esa forma de mostrar la lista, se pueden cambiar las opciones moviéndolas para arriba o abajo, como se muestran las fechas.
- R8: OpenRouter aparece como agente (en la lista de agentes, al igual que OpenCode) con los permisos y cupos de los otros agentes en la nube, y sus modelos pueden seleccionarse y utilizarse tanto en el Taller como en el chat general.
- R9: El selector automático de agentes y modelos ordena primero por capacidad (el criterio de capacidad es la capacidad para programación, razonamiento y uso de herramientas) y después por disponibilidad (los que no tienen cupo renovado o no están disponibles).
- R10: Cuando un modelo o agente necesite plantear preguntas, ideas o aprobaciones, se presenta en una ventana con opciones seleccionables (como los planteamientos de ChatGPT o Claude), no escrita directamente en el chat.
- R11: Cuando el selector automático de agentes y modelos necesite preguntar al usuario cómo seleccionar los modelos y qué proveedores integrar, se presenta en una ventana con opciones seleccionables (por ejemplo: «Automáticamente según la dificultad de cada tarea», «Manualmente, seleccionando cada agente», «Híbrido: automático con posibilidad de intervención»; y las casillas de proveedores como OpenRouter, OpenCode Zen, Ollama y otros gratuitos), no en el chat.

## Criterios de aceptación

- Se puede comprobar con pruebas de las funciones de relevio existentes: la selección del siguiente agente (R2), el mensaje de transferencia con el pedido pendiente y el trabajo realizado (R3), y el cambio de agente con sus propios permisos y modelo (R4).
- Se puede comprobar con pruebas de la visualización de la lista de modelos: que la lista se muestra de forma de rueda (R6) y que las opciones se pueden cambiar moviéndolas para arriba o abajo (R7).
- Se puede comprobar con pruebas de los agentes: OpenRouter aparece como agente como OpenCode y sus modelos se pueden seleccionar y utilizar en el Taller y en el chat general (R8).
- Se puede comprobar con pruebas de la ordenación del selector automático: primero los modelos con mejor capacidad (capacidad para programación, razonamiento y uso de herramientas), después los que no estén disponibles (R9).
- Se puede comprobar con pruebas de las ventanas de preguntas: cuando un modelo o agente pida una pregunta, una idea o una aprobación, se muestra como una ventana con opciones seleccionables, no en el chat (R10).
- Se puede comprobar con pruebas de la ventana de preguntas del selector: cuando necesite preguntar cómo seleccionar los modelos y qué proveedores integrar, se muestra como una ventana con opciones seleccionables, no en el chat (R11).

## Fuera el alcance

- No fuerza el salto mientras el agente actual sigue trabajando (su turno no ha terminado ni ha llegado a su límite); el botón solo actúa cuando el salto está disponible (el agente actual ha llegado a su límite de uso o ha terminado su turno).
- No se añaden nuevos modos de pago ni de autorización.
- No se cambia el contenido de la lista de modelos (cada modelo sigue siendo seleccionable).

## Aclaraciones

- El botón aparece en el chat del Taller y en el chat general.
- El botón está disponible también mientras el agente actual sigue trabajando, pero solo genera el salto cuando el salto está disponible (el agente actual ha llegado a su límite de uso o ha terminado su turno).
- La lista de modelos se muestra de forma de rueda.
- El criterio de capacidad es la capacidad para programación, razonamiento y uso de herramientas.
- OpenRouter aparece con los permisos y cupos de los otros agentes en la nube.

## Dudas abiertas

Ninguna por ahora.
