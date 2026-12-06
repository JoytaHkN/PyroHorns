/**
 * Todas las casillas de `docs/pruebas-movil.md`, de lo más básico a lo último (P39). `auto` lo hace la app (una revisión o
 * frases en simulación, con la sintaxis del guion); `manual` lo marca la persona. Una prueba falla si el documento tiene una
 * casilla vigente que no está aquí.
 */
export type CheckKey =
  | 'agendaOwn'
  | 'vision'
  | 'files'
  | 'notes'
  | 'version'
  | 'installed'
  | 'permissions'
  | 'data'
  | 'markdown'
  | 'stream'
  | 'reuse'
  | 'stop'
  | 'note'
  | 'proposalWaits'
  | 'webChat'
  | 'voiceLoop'
  | 'noVoice'
  | 'voiceLarge'
  | 'workService'
  | 'frames'
  | 'captures'
  | 'orb'
  | 'assistant'
  | 'ownWords'
  | 'cloudNoKey'
  | 'nemotron'
  | 'dory'
  | 'calendarEvent'
  | 'clock'
  | 'openCalendar'
  | 'dialer'
  | 'tts'
  | 'voiceName'
  | 'voiceCall'
  | 'voiceDentist'
  | 'voiceWords'
  | 'voiceLong'
  | 'toggleTexts'
  | 'fullReport'
  | 'selfTest'
  | 'atMenu'
  | 'keyboardBar'
  | 'notesInMenu'
  | 'compactChat'
  | 'noDoubleTap';

export interface Auto {
  check?: CheckKey;
  /** Frases como las del guion (`script.ts`). */
  steps?: string;
}

export type Screen = '/events' | '/chat' | '/models' | '/cloud' | '/agenda' | '/settings' | '/diagnostico' | '/search' | '/grabar' | '/autoprueba' | '/aprendizaje';

export interface Item {
  id: number;
  title: string;
  auto?: Auto;
  /** Qué hacer y qué debe pasar, cuando hace falta una persona. */
  manual?: string;
  go?: Screen;
  /**
   * Pedirla de nuevo (pedido del usuario, 2026-12-02): toda casilla manual sin marcar ya sale arriba del todo en la Autoprueba,
   * en «Pendientes prioritarios»; con `priority: n` sale primero y, aunque ya esté marcada, vuelve a salir hasta que se marque
   * en una compilación ≥ n. Toda casilla manual nueva o cambiada lleva el número de la compilación en que se pide.
   */
  priority?: number;
}

export const GROUPS: { title: string; ids: number[] }[] = [
  { title: 'Instalación y datos', ids: [19, 20, 62, 59, 61] },
  { title: 'Chat básico y modelos', ids: [54, 12, 56, 13, 15, 16, 17, 21, 69] },
  { title: 'Asistente y planilla', ids: [9, 98, 99, 100, 101, 102, 103, 4, 5, 6, 7, 10, 22, 57, 58, 60, 11, 25, 78, 80, 81, 82, 83, 84, 86, 87, 89, 90, 91, 92, 93, 94, 95, 96] },
  { title: 'Internet y nube', ids: [14, 26, 18, 28, 30, 31, 79] },
  { title: 'Pantallas', ids: [68, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 29, 32, 45, 46] },
  { title: 'Dictado', ids: [70, 1, 2, 34, 42, 48, 3, 23, 24, 43, 44, 49, 8, 72, 73, 74, 77, 63] },
  { title: 'Modo de voz', ids: [64, 75, 35, 36, 37, 55, 52, 47, 39, 40, 41, 76] },
  { title: 'Fuera de la app', ids: [66, 67, 71] },
  { title: 'Esperas y diagnóstico', ids: [65, 50, 27, 51, 53, 85, 88, 97] },
];

export const ITEMS: Item[] = [
  { id: 1, priority: 254, title: 'Dictado con pausa', manual: 'Sin música. En el chat toca el micrófono y di: «Mañana tengo que ir al banco» — calla contando «uno, dos» en tu mente — «y después a la farmacia». Luego quédate callado. ✓ si la frase sale entera en el cuadro (no cortó en la pausa) y el micrófono se apaga solo unos 2-3 s después de terminar.', go: '/chat' },
  { id: 2, priority: 254, title: 'Dictado con música', auto: { check: 'noVoice' }, manual: 'Pon música a volumen normal (como de fondo, no al máximo), toca el micrófono y NO hables durante 10 s. ✓ si sale «No te escuché» y no escribe nada. Si escribe palabras que no dijiste, márcala ✗ y anota cuáles.', go: '/chat' },
  { id: 3, priority: 261, title: 'Dictar un contacto', auto: { check: 'voiceName' }, manual: 'Sin música. Usa siempre el contacto que escribiste en «Grabar frases». Toca el micrófono y di SOLO su nombre completo, tal como está guardado, despacio y sin «llama a». ✓ si en el cuadro sale el nombre igual que en tus contactos. Si sale distinto, anota qué escribió.', go: '/chat' },
  { id: 4, title: 'Evento en el calendario', auto: { check: 'calendarEvent', steps: 'agenda dentista mañana a las 10 => evento' } },
  { id: 5, priority: 265, title: 'Alarma', auto: { check: 'clock', steps: 'pon una alarma a las 7 => alarma' }, manual: 'En el chat (asistente en Automático): una alarma, también la que propone el modelo («despiértame a las 22»), se pone sola sin «Hacer»; «Deshacer» abre el Reloj para quitarla. No debe verse «</think>» en la respuesta.', go: '/chat' },
  { id: 6, title: 'Abrir el calendario', auto: { check: 'openCalendar', steps: 'abre el calendario del 17 de septiembre => calendario' } },
  { id: 7, title: 'Evento que propone el modelo', auto: { check: 'proposalWaits', steps: 'necesito que organices una reunión con el equipo el viernes => modelo' } },
  { id: 8, title: 'Responder en voz alta', auto: { check: 'tts' }, manual: 'Dicta una pregunta y envíala: la lee en español.', go: '/chat' },
  { id: 9, title: 'Anotar', auto: { check: 'note', steps: 'anota comprar pan => nota' } },
  { id: 10, title: 'Llamar abre el marcador', auto: { check: 'dialer', steps: 'llama a <contacto> => llamada' } },
  { id: 11, auto: { check: 'atMenu' }, title: 'Menú «@»' },
  { id: 12, title: 'Segundo mensaje sin recargar', auto: { check: 'reuse' } },
  { id: 13, title: 'Títulos y cursiva', auto: { check: 'markdown' }, manual: 'Pide un título y una palabra en cursiva: se ven con formato.', go: '/chat' },
  { id: 14, title: 'Internet y turno siguiente', auto: { check: 'webChat' } },
  { id: 15, title: 'Copiar código', manual: 'Pide un script y toca «Copiar código».', go: '/chat' },
  { id: 16, title: 'Nemotron Nano carga y responde', auto: { check: 'nemotron' } },
  { id: 17, title: 'Dory carga y responde', auto: { check: 'dory' } },
  { id: 18, title: 'Nube sin clave avisa', auto: { check: 'cloudNoKey' }, manual: 'En el selector, la nube agrupa por empresa; al elegir sin clave, avisa.', go: '/chat' },
  { id: 19, title: 'Versión instalada', auto: { check: 'version' } },
  { id: 20, title: 'Modelo y voz instalados', auto: { check: 'installed' } },
  { id: 21, title: 'Nemotron no copia el ejemplo', auto: { check: 'nemotron' } },
  { id: 22, title: 'Llamar con una letra, una parte o el nombre', auto: { steps: 'llama a P => pregunta\nllama a <parte> => elegir\nllama a <contacto> => llamada' } },
  { id: 23, priority: 261, title: 'Dictar un favorito', auto: { check: 'voiceName' }, manual: 'Igual que la 3, pero con un contacto que tengas en favoritos: toca el micrófono y di solo su nombre completo. ✓ si sale escrito igual que en tus contactos.', go: '/chat' },
  { id: 24, priority: 265, title: 'Dictar «dentista»', auto: { check: 'voiceDentist' }, manual: 'Dicta «agenda dentista mañana a las 10»: título «dentista». Luego di «abre el evento en el calendario»: abre el día del evento (mañana), no hoy.', go: '/chat' },
  { id: 25, title: 'Sin burbujas vacías', manual: 'Las acciones y opciones salen sin burbuja vacía.', go: '/chat' },
  { id: 26, title: 'Internet con sus palabras', auto: { check: 'ownWords' } },
  { id: 27, title: 'Cierre a mitad de respuesta', manual: 'Cierra la app desde recientes mientras responde; al volver, el Diagnóstico no lo llama fallo del motor.', go: '/chat' },
  { id: 28, title: 'Nube sin texto sobre tu cuenta', manual: 'Agente en la nube: ningún texto habla de una cuenta concreta.', go: '/cloud' },
  { id: 29, auto: { check: 'keyboardBar' }, title: 'Teclado en chat nuevo' },
  { id: 30, title: 'Nube plegada en el selector', manual: 'Selector de agente: secciones y empresas plegadas.', go: '/chat' },
  { id: 31, title: 'Claves de nube plegadas', manual: 'Agente en la nube: cada proveedor es una línea que se abre.', go: '/cloud' },
  { id: 32, auto: { check: 'notesInMenu' }, title: '«Notas» en el menú' },
  { id: 34, title: 'Botón del micrófono', manual: 'Un toque empieza y otro termina; tocar «Escuchando…» también.', go: '/chat' },
  { id: 35, title: 'Botón de ondas', manual: 'Cuadro vacío: botón de ondas abre el modo voz; con texto, envía.', go: '/chat' },
  { id: 36, priority: 1, title: 'Modo voz completo', auto: { check: 'voiceLoop' }, manual: 'Habla: el orbe se mueve contigo, transcribe, piensa y lee.', go: '/chat' },
  { id: 37, title: 'Vuelve a escuchar', auto: { check: 'voiceLoop' }, manual: 'Al terminar de leer escucha solo y la pantalla no se apaga.', go: '/chat' },
  { id: 39, title: 'Contactos por voz', auto: { steps: 'voz: llama a <parte> => elegir' }, manual: 'En modo voz: «llama a <parte>», di «el primero»; al volver, sigue escuchando.', go: '/chat' },
  { id: 40, title: 'Internet por voz', auto: { steps: 'voz: busca en internet qué es Linux => internet' }, manual: 'En modo voz, la misma frase: busca y lee.', go: '/chat' },
  { id: 41, title: 'Confirmar por voz', auto: { steps: 'voz: agenda dentista mañana a las 10. => evento' }, manual: 'Con «un toque»: en modo voz, la frase pregunta; di «sí».', go: '/chat' },
  { id: 42, title: 'Dictado al cuadro', manual: 'El micrófono deja el texto en el cuadro sin enviarlo.', go: '/chat' },
  { id: 43, title: 'Palabras normales', auto: { check: 'voiceWords' }, manual: 'Dicta «el niño realiza la tarea para el colegio»: tal cual.', go: '/chat' },
  { id: 44, priority: 261, title: 'Dictar «llama a …»', auto: { check: 'voiceCall' }, manual: 'Sin música. Toca el micrófono y di «Llama a» y el nombre completo del contacto de «Grabar frases»; envía. ✓ si aparece la tarjeta para llamar a esa persona (o 2-3 candidatos donde está ella). No llama sola: espera tu toque.', go: '/chat' },
  { id: 45, auto: { check: 'compactChat' }, title: 'Chat compacto' },
  { id: 46, auto: { check: 'noDoubleTap' }, title: 'Sin doble toque' },
  { id: 47, title: 'Círculo y ✕', manual: 'En modo voz, el círculo termina o interrumpe; la ✕ sale.', go: '/chat' },
  { id: 48, title: '«Pasando tu voz a texto»', manual: 'Al dictar aparece enseguida y luego tu frase.', go: '/chat' },
  { id: 49, title: 'Frases largas', auto: { check: 'voiceLong' }, manual: 'Dicta dos frases largas: no peor que antes.', go: '/chat' },
  { id: 50, title: 'Mensajes de espera', manual: '«Leyendo tu pregunta…» y frases que cambian hasta la respuesta.', go: '/chat' },
  { id: 51, title: 'Informe completo', auto: { check: 'fullReport' } },
  { id: 52, title: 'Esperas en modo voz', manual: 'En modo voz las esperas muestran los mensajes y sigue la ✕.', go: '/chat' },
  { id: 53, title: '«Incluir textos»', auto: { check: 'toggleTexts' } },
  { id: 54, title: 'Respuesta en directo', auto: { check: 'stream' } },
  { id: 55, title: 'Modo voz lee mientras genera', auto: { check: 'voiceLoop' } },
  { id: 56, title: 'Detener conserva lo escrito', auto: { check: 'stop' } },
  { id: 57, title: '«Puedes llamar a…»', auto: { steps: 'puedes llamar a <contacto> => llamada\nquiero llamar a <contacto> => llamada' } },
  { id: 58, title: 'Una parte del nombre', auto: { steps: 'llama a <parte> => elegir' }, manual: 'Toca o di un candidato: abre el marcador.', go: '/chat' },
  { id: 59, title: 'Permiso de contactos', auto: { check: 'permissions' }, manual: 'En una instalación nueva, al abrir los pide.' },
  { id: 60, title: 'Dice que puede llamar', auto: { steps: '¿Puedes llamar por teléfono? => modelo !no tengo acceso' } },
  { id: 61, title: 'Autoprueba', auto: { check: 'selfTest' } },
  { id: 62, title: 'Datos tras actualizar', auto: { check: 'data' }, manual: 'Tus conversaciones y notas siguen ahí.', go: '/agenda' },
  { id: 63, title: 'Modelo de voz grande', auto: { check: 'voiceLarge' } },
  { id: 64, title: 'Orbe', auto: { check: 'orb' }, manual: 'Con el cuadro vacío se ve el orbe de cristal; en el modo de voz se mueve con tu voz, al pensar gira parejo y al responder ondea sin brincos.', go: '/chat' },
  { id: 65, priority: 250, title: 'Seguir al bloquear o cambiar de app', auto: { check: 'workService' }, manual: 'Primero, en Ajustes del teléfono → Batería → Inicio de aplicaciones → PyroHorns → «Gestionar manualmente»: activa las tres opciones (inicio automático, inicio secundario y segundo plano), y en Batería quita la optimización de PyroHorns. Después pide una respuesta larga, bloquea el teléfono un minuto y vuelve: está completa. Mientras tanto hay un aviso de PyroHorns.', go: '/chat' },
  { id: 66, title: 'Orbe desde fuera', manual: 'Añade el botón «PyroHorns» a los ajustes rápidos y tócalo con otra app abierta: el orbe baja sobre lo que veías y te escucha; ✕ o tocar fuera lo cierra. Prueba también el icono pulsado → «Hablar».', go: '/settings' },
  { id: 67, title: 'Asistente del teléfono', auto: { check: 'assistant' }, manual: 'Ajustes → «Asistente del teléfono»: ¿se puede elegir PyroHorns? Si lo eliges, prueba el gesto o botón del asistente. Pasa si funciona.', go: '/settings' },
  { id: 68, priority: 250, title: 'Vidrio satinado y fluidez', auto: { check: 'frames' }, manual: 'Chat, menú y modo de voz se ven de vidrio con tonos fuego; deslizar el chat y abrir el menú va fluido. Conviene usarlos un rato antes de la Autoprueba.', go: '/chat' },
  { id: 69, title: 'Descargar un modelo', manual: 'Modelos → «Descargar» en uno pequeño (MiniCPM o LFM3 sin restricciones): avanza, comprueba la huella y se puede usar. Prueba también detener y continuar.', go: '/models' },
  { id: 70, title: 'El teclado no se toma por voz', manual: 'Modo de voz o dictado: escribe en el teclado sin hablar; no debe salir texto. Un «sí» corto sí debe oírse.', go: '/chat' },
  { id: 71, title: 'Control automático y capturas', auto: { check: 'captures' }, manual: 'Con el control encendido, la Autoprueba recorre las pantallas y vuelve sola de Reloj, Calendario y marcador, sin pulsar llamar.', go: '/settings' },
  { id: 72, title: 'Tipo de voz', manual: 'Ajustes → Voz → «Tipo de voz»: davefx lee sin internet; descarga sharvard (mujer) y daniela y suenan distintas; velocidad y tono cambian; el modo de voz usa la elegida.', go: '/settings' },
  { id: 73, title: 'Dictado rápido', auto: { check: 'voiceWords' }, manual: 'Dicta una frase corta con el modelo grande: el texto llega claramente antes que en la compilación 164 (allí, 5–17 s).', go: '/chat' },
  { id: 74, title: 'Otros modelos de dictado', auto: { check: 'voiceWords' }, manual: 'Ajustes → Voz → «Modelo de dictado»: descarga Canary, elígelo y dicta: entiende y tarda menos que Whisper grande.', go: '/settings' },
  { id: 75, title: 'Orbe C sin recortes', auto: { check: 'orb' }, manual: 'El orbe del cuadro de texto se ve entero (sin corte abajo a la derecha) y el del modo de voz no desaparece al volver de otra app ni al cambiar de pantalla.', go: '/chat' },
  { id: 76, title: 'Globo en el orbe', auto: { steps: 'voz: busca en internet qué es Linux => internet' }, manual: 'Con el globo encendido en el modo de voz o en el orbe de fuera, una pregunta busca en internet y responde claro, sin repetirse; «llama a …» sigue llamando.', go: '/chat' },
  { id: 77, priority: 261, title: 'Contactos con cualquier dictado', auto: { check: 'voiceName' }, manual: 'En Ajustes → Voz → Dictado elige Canary (o Parakeet) y repite la 44: «Llama a» + nombre completo. ✓ si encuentra a la persona igual que con el dictado base.', go: '/chat' },
  { id: 78, title: 'Preguntar por la agenda', manual: 'Escribe o di «¿qué tengo mañana?» y «¿qué tengo esta semana?»: lee los eventos de tu calendario, con sus horas.', go: '/chat' },
  { id: 79, title: 'Vías de búsqueda', manual: 'Ajustes → «Búsqueda en internet»: escribe una pregunta y «Probar todas» (Exa, DuckDuckGo, Gemini con tu clave y Google en la app); anota cuál acierta y cuánto tarda. Deja «Automática» y pregunta con el globo.', go: '/search' },
  { id: 80, title: 'Fecha, teléfono y perfil', manual: 'Pregunta «¿qué día y hora es?» y «¿qué teléfono tengo?»: responde con la fecha y el equipo reales. En Ajustes → «Lo que el asistente sabe de ti», añade un dato y pregunta «¿qué sabes de mí?».', go: '/settings' },
  { id: 81, title: 'Alarma sin tocar nada', manual: 'Con el control automático encendido, di «pon una alarma a las siete y media»: se abre el Reloj, pulsa ✓ sola y dice «Puse la alarma para…». Compruébala en el Reloj (una sola vez) y bórrala. Con el control apagado, pide tocar ✓.', go: '/chat' },
  { id: 82, title: 'Dónde estoy', manual: 'Pregunta «¿dónde estoy?» (la primera vez pide permiso): dice la localidad más cercana, a cuántos km, y la siguiente.', go: '/chat' },
  { id: 83, title: 'Perfil y elegir contacto', manual: 'Ajustes → «Lo que el asistente sabe de ti»: elige fecha (día, mes, año), género, país, idiomas e intereses; escribe un teléfono y un correo (se completan solos), pon una foto y pregunta «¿qué sabes de mí?». Pide llamar a un nombre repetido: opciones numeradas, sin decir los nombres.', go: '/settings' },
  { id: 84, title: 'Órdenes con rodeos y abrir', manual: '«¿Me puedes agendar una hora al dentista mañana a las tres pm?» la guarda a las 15:00 con título limpio; «muéstrame el calendario, ¿dónde quedó?» abre ese día; «abre mis alarmas» abre el Reloj; «¿qué hora es?» y «¿a dónde estoy?» contestan al momento, con «Chile».', go: '/chat' },
  { id: 85, title: 'Rapidez al conversar', manual: 'Haz tres preguntas seguidas al modelo: la segunda y la tercera empiezan a contestar mucho antes que la primera. Una lista se empieza a leer mientras se escribe. En silencio o con ruido no envía frases inventadas.', go: '/chat' },
  { id: 86, title: 'Dictado sin perder palabras', manual: 'Dicta una frase que acabe en una palabra corta tras una pausa («pon una alarma a las… dos») y otra empezando a hablar nada más abrir el micrófono: no se pierde ninguna palabra. Con voz baja sigue entendiendo.', go: '/chat' },
  { id: 87, title: 'La voz empieza antes', manual: 'En el modo de voz, la primera respuesta empieza a sonar antes; las frases cortas no se cortan al final ni quedan huecos largos.', go: '/chat' },
  { id: 88, priority: 1, title: 'Memoria con LFM3', manual: 'Con LFM3 haz tres preguntas seguidas y luego otra conversación; envía el informe (líneas «checkpoint» y «ya en memoria»).', go: '/chat' },
  { id: 89, title: 'Datos de contacto', manual: 'En una conversación nueva, con correo y teléfono en el perfil: «¿cuál es mi correo?» y «dime mi número» los contesta la app al momento. «¿Qué sabes de mí?» no dice correo, teléfono ni dirección. «¿Puedes llamar por teléfono?» contesta que sí, sin preguntar a quién.', go: '/chat' },
  { id: 90, title: 'Frases cortas sin repaso', manual: 'Dicta «el niño llega mañana»: responde sin la pausa del repaso. «Llama a <contacto>» y un nombre dicho solo siguen encontrando a la persona.', go: '/chat' },
  { id: 91, title: 'Grabar frases', manual: 'Autoprueba → «Grabar frases»: escribe el contacto y graba las frases en silencio y con el motor encendido. Al volver a ejecutar, las casillas de voz dicen «tu voz en silencio» y «tu voz con ruido».', go: '/grabar' },
  { id: 92, title: 'Contacto guardado y dos datos', manual: '«Llama a mamá, la tengo guardada como Ma» busca «Ma»; «¿cuál es mi correo y mi número?» contesta los dos.', go: '/chat' },
  { id: 93, title: 'Orbe de fuera con ventanas flotantes', manual: 'Con otra app en ventana flotante, abre el orbe de fuera: sale más pequeño y arriba, y se ve entero. Si sale cortado, captura de pantalla y dónde estaba la ventana flotante.', go: '/chat' },
  { id: 94, title: 'Franja de voz fuera de la app', manual: 'Orbe de fuera: franja de cintas a todo el ancho, pegada arriba; se mueve con tu voz, al pensar pasa un destello y al responder ondea. La hora y la batería se leen. Tocar la franja corta o interrumpe. Con otra app en ventana flotante se ve entera.', go: '/chat' },
  { id: 95, title: 'Franja en el modo de voz', manual: 'El modo de voz de la app muestra la franja arriba, también en el tema claro, con la hora y la batería legibles. Se mueve al hablar; tocar la franja o el centro corta o interrumpe; la ✕ sale.', go: '/chat' },
  { id: 96, title: 'Regla de memoria', manual: 'Con LFM3 cargado y otras apps abiertas, elige «Nemotron 3.5 Bolt» y envía un mensaje: sale un aviso con lo que necesita y lo que hay libre. «Cancelar» deja LFM3 cargado; «Cargar de todos modos» lo carga (Android puede cerrar la app). Con LFM3, Qwen3 o Dory no sale aviso.', go: '/chat' },
  { id: 97, priority: 223, title: 'Pendientes prioritarios', manual: 'Arriba del todo de la Autoprueba sale «Pendientes prioritarios» con todo lo que falta marcar a mano (lo nuevo primero). Al marcar una con «Pasa» o «Falla» desaparece de ahí y queda en su grupo.', go: '/autoprueba' },
  { id: 98, priority: 232, title: 'Notas propias', auto: { check: 'notes' }, manual: 'En Notas y tareas: «Nueva nota», escribe título y texto y sal (se guarda sola); búscala con el buscador, ábrela, edítala, mira la «Vista previa» y bórrala. En el chat prueba «busca en mis notas …».', go: '/agenda' },
  { id: 99, priority: 245, title: 'Archivos con carpetas del sistema', auto: { check: 'files' }, manual: 'Ajustes → Archivos → «Elegir una carpeta»: elige una carpeta en el selector de Android. Entra, abre un texto o una imagen, y copia un archivo a otra carpeta (acepta el aviso): debe aparecer allí; si ya había uno igual, queda «… (2)».', go: '/settings' },
  { id: 100, priority: 235, title: 'Compartir a PyroHorns y apps predeterminadas', manual: 'En otra app (por ejemplo el navegador) comparte un texto y elige PyroHorns: se abre una nota nueva con ese texto y, si no tocas «Guardar nota», no se guarda. Después, Ajustes → Apps predeterminadas: elige PyroHorns para las notas y mira el aviso de lo que se reemplaza.', go: '/settings' },
  { id: 101, priority: 237, title: 'Agenda propia y enlaces entre notas', auto: { check: 'agendaOwn' }, manual: 'Ajustes → Agenda: «Nuevo evento» (título, día dd/mm/aaaa y hora hh:mm), guárdalo, ábrelo, edítalo y bórralo. Ajustes → Apps predeterminadas → Agenda: elige PyroHorns y en el chat di «agenda dentista mañana a las 10»: aparece en la agenda de PyroHorns y no en el Calendario del teléfono (vuelve a «Calendario del teléfono» al terminar). En una nota escribe [[Título de otra nota]]: abajo salen el botón para abrirla o crearla y, en la otra, «Mencionada en».', go: '/events' },
  { id: 102, priority: 250, title: 'Gestor de archivos + y estilo premium', manual: 'Ajustes → Archivos: se abre la app «Gestor de archivos +» (si no está instalada, el explorador de PyroHorns). En Apps predeterminadas → Archivos puedes cambiar a «Explorador de PyroHorns». Mira Ajustes (tarjeta de PyroHorns y accesos rápidos arriba), Notas, Agenda, una nota, Eventos y Archivos: fondo con luces suaves (claro: melocotón, lavanda, miel y cielo; oscuro: brasas y violeta) y tarjetas de cristal translúcido con reflejo y sombra, separadores como en los Ajustes de Apple, flecha en lo que se toca y trazo de fuego bajo el título. Si algo se ve simple o mal, di cuál en «¿Qué pasó?».', go: '/settings' },
  { id: 103, priority: 265, title: 'Ver una imagen (Qwen3-VL o MiniCPM-V)', auto: { check: 'vision' }, manual: 'Pon en APK IA (o en la carpeta de la app) el complemento de visión del modelo: mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf o mmproj-model-f16.gguf. Elige Qwen3-VL 4B o MiniCPM-V 1B en el selector de modelo, toca el botón de imagen junto al globo, elige una foto JPG o PNG y envíala sin texto: debe describirla en español. En el adjunto elige «Describir» o «Transcribir» (una foto con letras), «Describir» y «Transcribir texto» al abrir una imagen en Ajustes → Archivos, y «Compartir» una foto de la galería a PyroHorns (debe quedar adjunta en el chat). Con un modelo sin visión, que avise. Anota cuánto tarda y si la app se cierra.', go: '/chat' },
  { id: 104, priority: 255, title: 'Fuente nueva (Sora)', manual: 'Recorre el chat, Ajustes, Notas y la Autoprueba: todo el texto usa la fuente nueva Sora (letras más geométricas que antes), en claro y en oscuro, sin textos cortados ni que se salgan de los botones. Si algo se ve mal, di dónde en «¿Qué pasó?».', go: '/settings' },
  { id: 105, priority: 269, title: 'Intro de arranque', manual: 'Al abrir la app sale UNA sola entrada: el orbe de Android y enseguida la intro (orbe que late, «PyroHorns» letra a letra en color fuego, «Inteligente · Viva · Tuya» y la tarjeta de pasos) que pasa sola al chat, sin botón «Continuar». Tras instalar una versión nueva sale completa (con la broma de la nube); después, rápida. Un toque la salta. Anota si el chat respondió rápido al entrar.', go: '/chat' },
  { id: 106, priority: 269, title: 'Iconos 3D iguales en toda la app', manual: 'Menú de la izquierda, barra del chat, Agente, Ajustes, Modelos y Prueba de rendimiento: todos los iconos en la misma baldosa 3D (relieve, brillo arriba, icono que sale hacia fuera), sin fondos de color distintos; en claro y oscuro. Internet y Profundo encendidos: anillo de fuego. Agente: Modo, Profundo, Avanzado · modelo, Para imágenes y Nube son desplegables con filas grandes. Los modelos llevan su logo (Liquid, Qwen, NVIDIA, Microsoft, OpenBMB) o la inicial de su marca.', go: '/chat' },
  { id: 107, priority: 266, title: 'Calor y memoria', manual: 'Con el teléfono caliente (tras un rato conversando), la app sigue fluida: puedes ir a Ajustes y volver sin bloqueos, aunque el modelo responda más lento. Deja el chat 5 minutos sin usar: el siguiente mensaje tarda unos segundos más (vuelve a cargar el modelo) y la app no se cierra sola.', go: '/settings' },
  { id: 108, priority: 269, title: 'Ideas del día', manual: 'Chat nuevo: bajo «¿En qué trabajamos hoy?» salen 3 noticias de hoy de programación, informática o IA (📰), primero con el titular en inglés y, cuando el modelo está cargado, en español con una pregunta. Al tocar una, pregunta por la noticia y cómo replicarla. «🔄 Actualizar ideas» las vuelve a pedir. Sin internet, salen las 3 de siempre.', go: '/chat' },
  { id: 109, priority: 270, title: 'Iconos legibles y logos o iniciales', manual: 'Tema oscuro: los iconos oscuros (🖥️ Terminal, ⌨️ Termux, el logo de Liquid AI) se ven bien, con un halo claro detrás; los logos van sobre placa blanca. Ajustes → Apariencia → «Iconos de los modelos»: encendido = logos oficiales; apagado = iniciales en el color de la marca (en Agente, Modelos y Prueba de rendimiento).', go: '/settings' },
  { id: 110, priority: 271, title: 'Plantillas reales y acciones válidas (M6)', manual: 'Con Qwen3 1.7B y con Nemotron: pregunta algo con Profundo apagado (responde en español, sin razonamiento a la vista ni «</think>») y con Profundo encendido (razona y luego responde). Con LFM3 pide «despiértame a las 22» y «agenda una reunión el viernes a las 10»: la alarma y el evento salen bien formados y se hacen solos. Anota si algún modelo responde raro o se corta.', go: '/chat' },
  { id: 111, priority: 277, title: 'Aprende de lo que dices (P96)', manual: 'Di una orden que no entienda (p. ej. «Jama, Pao») y enseguida dila bien («llama a Pao»). Más tarde repite la primera: debe preguntar «¿Querías decir «llama a Pao»?»; di «sí» y la hace; la próxima vez la hace sola. Ajustes → Aprendizaje: informe semanal, sugerencias con «Aplicar», la frase aprendida con «Olvidar» y «Exportar el diario» (va a APK IA/datasets/frases-usuario/). También: Ajustes → «Seguir en segundo plano» y «Sin ahorro de batería» abren esas pantallas del teléfono (P70).', go: '/aprendizaje' },
  { id: 112, priority: 278, title: 'Leer la página solo si se pide (P97)', manual: 'Con el globo de internet encendido, pregunta algo normal («qué es la UF»): responde con el resumen del buscador. Luego pide «explícame en detalle la noticia de …» o «léeme la página»: tarda un poco más y responde con lo que dice la página. Activa el control automático y pasa la Autoprueba: las casillas 11, 29, 32, 45 y 46 se comprueban solas.', go: '/chat' },
  { id: 113, priority: 279, title: 'VPN propia (P94)', manual: 'Ajustes → VPN: importa un .conf de WireGuard (archivo o pegado). Elige «Solo PyroHorns» y conecta (la primera vez Android pide permiso): el estado pasa a «Conectada» con bytes y saludo del servidor. Cambia a «Todo el teléfono» y a «Todo menos…» (elige una app) y reconecta. Cierra PyroHorns desde recientes: la VPN sigue (notificación). Ajustes rápidos: añade el mosaico «VPN PyroHorns» y enciéndela/apágala desde ahí. Si no tienes servidor, basta con comprobar que un .conf mal escrito se rechaza.', go: '/settings' },
  { id: 114, priority: 306, title: 'Generar imágenes (P85)', manual: 'Modelos → «Generar imágenes»: descarga DreamShaper 8 LCM (1,6 GB) y, si quieres comparar, SD 1.5 y el LCM-LoRA. En el chat: «dibuja un gato astronauta»: primero «Traduciendo la descripción…», luego «Pintando… paso X de 6» y la imagen (debe ser mucho más rápida y mejor que la de 23 min). En la Autoprueba, «Prueba de imágenes»: la misma petición a cada modelo, uno tras otro; guarda las imágenes y el informe en APK IA/diagnosticos/. Di si la calidad mejoró. (Compilación 306: DreamShaper en CFG 1 y «final rápido»: debe tardar bastante menos y el mensaje dice «· final rápido».)', go: '/models' },
  { id: 115, priority: 299, title: 'Guía y frase de prueba (P99)', manual: 'En la Autoprueba: arriba «★ Pendientes» (lo nunca marcado y lo prioritario) y al final «Ya marcadas antes». Escribe una «Frase de prueba» y guárdala como favorita. Toca «Ir a probar» en una casilla del chat: la frase queda escrita en el mensaje y un anillo de fuego señala qué tocar («Siguiente» y «Terminar» abajo). En una casilla de voz sale «Di: …». Con la rápida y el control automático, el anillo enseña lo que toca la app.', go: '/autoprueba' },
  { id: 116, priority: 305, title: 'Imágenes: elegir, ampliar, galería y complementos', manual: 'Escribe «@» y elige «dibuja»: si tienes más de un generador sale «Dibujar con:» (también en Modelos → «Generar imágenes»). Pide «@dibuja un gato con botas». Al terminar, toca la imagen: se ve grande, con «Guardar en galería» y «Compartir»; además ya está en la galería, álbum PyroHorns. En Modelos, «Descargar complemento de visión» baja dentro de la app, con progreso (no abre el navegador).', go: '/chat' },
];

export const itemById = (id: number) => ITEMS.find((i) => i.id === id)!;
