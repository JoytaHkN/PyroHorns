/**
 * P95 (opción a, 2026-12-05): limpieza de órdenes a partir de las frases reales del usuario (`tests/data/ordenes-reales.tsv`,
 * etiquetadas a mano). Se aplica antes de la planilla y de abrir pantallas; el mensaje que se ve no cambia.
 * Solo toca el comienzo de la frase y las horas dichas con palabras: el resto (y los nombres) se respeta.
 */

const VERBS = String.raw`(?:llama|llamar|llames|marca|marcar|agenda|agendar|agendame|pon|poner|deja|dejame|anota|abre|abrir|busca|buscar|muestra|muestrame|despiertame|elimina|borra|deshace|deshaz)`;

/** Relleno al comienzo («Sí,», «Que», «Oye,», «Okay», «No gracias.», «Te digo que») si detrás viene una orden. */
const LEADING = new RegExp(
  String.raw`^[\s¿¡]*(?:(?:s[ií]|no gracias|ok(?:ay)?|oye|ya|bueno|que|y|mi|te digo que|te pido que)[\s,.;:!?]+)+(?=(?:me\s+)?${VERBS}\b)`,
  'iu',
);

/** Lo que la voz oye en lugar de «llama» al comienzo («Jama, Pao», «Clama por teléfono», «Lama uh…», «Podría chamar a…»). */
const MISHEARD_CALL = /^([\s¿¡]*(?:(?:me\s+)?(?:puedes|podr[ií]as?)\s+)?)(?:jamak|jamma|jama|clama|lama|yama|chama)\b/iu;
const MISHEARD_CALL_INF = /\b(?:chamar|jamar|clamar)\b/iu;

const NUMBERS: Record<string, number> = {
  una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
};
const MINUTES: Record<string, string> = { 'cero cero': '00', 'en punto': '00', treinta: '30', quince: '15', 'cuarenta y cinco': '45', veinte: '20', diez: '10', cuarenta: '40', cincuenta: '50' };

/** «a las doce treinta» → «a las 12:30»; «a las doce cero cero» → «a las 12:00». (Sin «y media»: eso ya lo entiende la planilla.) */
function spokenTimes(text: string): string {
  const hours = Object.keys(NUMBERS).join('|');
  const mins = Object.keys(MINUTES).sort((a, b) => b.length - a.length).join('|');
  return text.replace(new RegExp(String.raw`\b(las?)\s+(${hours})\s+(${mins})\b`, 'giu'), (_, las: string, h: string, m: string) =>
    `${las} ${NUMBERS[h.toLowerCase()]}:${MINUTES[m.toLowerCase()]}`,
  );
}

export function normalizeOrder(input: string): string {
  let t = input.replace(LEADING, '');
  t = t.replace(MISHEARD_CALL, '$1llama').replace(MISHEARD_CALL_INF, 'llamar');
  // «llama uh Flaca», «llama, Pao», «llama eh a Lu»: la pausa no es parte del nombre.
  // Solo con una pausa de verdad (coma o «uh/eh»): «marca la tarea…» o «llama ahora al…» no se tocan.
  t = t.replace(/^([\s¿¡]*(?:llama|llamar))(?:\s*,\s*|\s+(?:uh|eh|em)\b[\s,]*)+(?!a\b|al\b|por\b)(?=\p{L})/iu, '$1 a ');
  t = t.replace(/\bllames\b/iu, 'llama');
  // «ma ana», «maña na»: así oye a veces la voz «mañana».
  t = t.replace(/\bma\s+[ñn]?ana\b/giu, 'mañana');
  t = spokenTimes(t);
  return t.replace(/[\s,]+$/u, '').replace(/\s+/g, ' ').trim();
}

/** «Busca en internet qué es Linux», «busca qué es Linux»: búsqueda en internet (no en notas, contactos ni calendario). */
export function webAsk(text: string): string | null {
  const m = text.match(/^[\s¿¡]*(?:(?:me\s+)?(?:puedes|podr[ií]as)\s+)?busca(?:r|me)?\s+(?:en\s+(?:internet|la\s+web|google)\s+)?(.+)$/iu);
  if (!m) return null;
  const rest = m[1]!.trim();
  if (/^(?:en\s+)?(?:mis\s+)?(?:notas?|contactos?|calendario|agenda|archivos?)\b/iu.test(rest) || /\bcontacto\b/iu.test(rest)) return null;
  return rest;
}
