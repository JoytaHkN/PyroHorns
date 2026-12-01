/** ¿La pregunta pide la ubicación? Pura, sin el teléfono (P55-B). */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ASKS = /\b(donde estoy|donde me encuentro|donde (?:queda|esta) (?:mi|el|la) (?:ciudad|casa)|mi ubicacion|por aqui|aqui cerca|que hay cerca|cerca de mi|cerca de aqui|el clima aqui|clima de aqui|mi ciudad|en que (?:ciudad|lugar|localidad|comuna|parte) (?:estoy|me encuentro))\b/;

export const asksPlace = (question: string) => ASKS.test(fold(question));

/** Solo «¿dónde estoy?» y sus variantes (la pregunta entera): lo contesta la app. «¿Qué hay cerca?» va al modelo. */
const WHERE =
  /^(?:(?:oye|hola|y|dime|sabes|me puedes decir|puedes decirme) )*(?:donde estoy|donde me encuentro|(?:cual es )?mi ubicacion|en que (?:ciudad|lugar|localidad|comuna|parte) (?:estoy|me encuentro))(?: (?:ahora|en este momento))?$/;

export const asksWhereAmI = (question: string) => WHERE.test(fold(question).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim());
