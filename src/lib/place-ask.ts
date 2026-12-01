/** ¿La pregunta pide la ubicación? Pura, sin el teléfono (P55-B). */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ASKS = /\b(donde estoy|donde me encuentro|donde (?:queda|esta) (?:mi|el|la) (?:ciudad|casa)|mi ubicacion|por aqui|aqui cerca|que hay cerca|cerca de mi|cerca de aqui|el clima aqui|clima de aqui|mi ciudad)\b/;

export const asksPlace = (question: string) => ASKS.test(fold(question));
