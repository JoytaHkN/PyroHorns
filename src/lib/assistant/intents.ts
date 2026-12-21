/**
 * Planilla de intenciones del asistente (P24–P25): lo que el usuario dice a diario se traduce a una acción de la app
 * sin depender del modelo. Lo que no encaja vuelve al modelo. El prefijo «@comando» (menú del cuadro de texto) indica
 * la intención por adelantado.
 */
import { normalizeOrder, webAsk } from './normalize';
import { CATALOG, type Route } from './catalog';
import { RAW, RULES } from './rules';
import { matchTemplate } from './template';

export type { Route } from './catalog';
export { stripHonorifics } from './slots';

/** Comandos del menú «@» del cuadro de texto. */
export const COMMANDS: { id: string; hint: string }[] = [
  { id: 'dibuja', hint: 'Crear una imagen en el teléfono' },
  { id: 'llamar', hint: 'Llamar a un contacto (marcador)' },
  { id: 'whatsapp', hint: 'Abrir WhatsApp con un contacto' },
  { id: 'agendar', hint: 'Crear un evento en el calendario' },
  { id: 'correo', hint: 'Buscar el correo de un contacto' },
  { id: 'alarma', hint: 'Poner una alarma en el Reloj' },
  { id: 'temporizador', hint: 'Poner un temporizador' },
  { id: 'tarea', hint: 'Anotar una tarea' },
  { id: 'nota', hint: 'Tomar una nota' },
  { id: 'buscar', hint: 'Buscar en internet y responder' },
  { id: 'investiga', hint: 'Investigar un tema con varias fuentes citadas' },
];

/** «@llamar Ana» → «llama a Ana». `web` indica que hay que buscar en internet. */
export function rewriteCommand(input: string): { text: string; web: boolean; research?: boolean } {
  const m = input.trim().match(/^@(\w+)\s*([\s\S]*)$/);
  if (!m) {
    // P95: «busca en internet qué es…» funciona como el globo.
    // Fase 4d: «investiga el efecto del café» abre las primeras páginas y pide un informe con citas.
    const study = input.trim().match(/^(?:(?:oye|por favor)[,\s]+)?(?:investiga(?:me)?|haz (?:una )?investigaci[oó]n (?:sobre|de|acerca de))\s+(.{3,})$/i);
    if (study) return { text: study[1]!.trim(), web: true, research: true };
    const ask = webAsk(normalizeOrder(input));
    return ask ? { text: ask, web: true } : { text: input, web: false };
  }
  const rest = m[2]!.trim();
  switch (m[1]!.toLowerCase()) {
    case 'llamar':
      return { text: `llama a ${rest}`, web: false };
    case 'whatsapp':
      return { text: `llama por whatsapp a ${rest}`, web: false };
    case 'agendar':
      return { text: `agenda ${rest}`, web: false };
    case 'correo':
      return { text: `correo de ${rest}`, web: false };
    case 'alarma':
      return { text: `pon una alarma ${rest}`, web: false };
    case 'temporizador':
      return { text: `temporizador de ${rest}`, web: false };
    case 'tarea':
      return { text: `anota la tarea ${rest}`, web: false };
    case 'nota':
      return { text: `anota ${rest}`, web: false };
    case 'buscar':
      return { text: rest, web: true };
    case 'investiga':
      return rest ? { text: rest, web: true, research: true } : { text: input, web: false };
    default:
      return { text: input, web: false };
  }
}

/** Palabras de relleno que no cambian la intención. */
const FILLER = /\b(ahora( mismo)?|ya|por favor|porfa|porfavor)\b/gi;

/**
 * Formas largas de pedir una llamada, reducidas a «llama a X» (P37-2): «puedes llamar a…», «quiero llamar a…»,
 * «llama al teléfono de…», «llama(mos) al teléfono … que se llama X».
 */
export function simplifyCall(text: string): string {
  // Pedido con rodeos y con el nombre dicho al final: «… una llamada a uno de mis contactos que se llama X, muéstrame…».
  const request = text.match(
    /\b(?:(?:realices|realizar|hagas|hacer|haz|realiza)\s+una\s+llamada|(?:quiero|necesito|pido|pidiendo)\s+que\s+llames)\b[^.!?]*?\b(?:se llama|llamad[oa]|de nombre)\s+(.+)$/i,
  );
  const asked = request?.[1]?.split(/\s+y\s+|[,.;?!]/i)[0]?.trim();
  if (asked) return `llama a ${asked}`;
  const spoken = text
    // «Mi llama a…» (así oye la voz «llama a…»), «te digo que llames a…», «haz una llamada a…».
    .replace(/^[\s¿¡]*mi\s+llama\s+(?:a|al)\s+/i, 'llama a ')
    .replace(/^[\s¿¡]*(?:(?:te\s+(?:digo|pido|estoy\s+pidiendo)|quiero|necesito)\s+que\s+llames|(?:haz|realiza)\s+una\s+llamada)\s+(?:a|al)\s+/i, 'llama a ');
  const polite = spoken.replace(
    /^[\s¿¡]*(?:(?:oye|por favor)[,\s]+)?(?:(?:me\s+)?(?:puedes|podr[ií]as)|quiero|necesito|quisiera)\s+(?:llamar|marcar)\s+(?:a|al)\s+/i,
    'llama a ',
  );
  const named = polite.match(
    /^[\s¿¡]*(?:llama|llamar|llamamos|ll[aá]mame|marca)\b[^.!?]*?\b(?:tel[eé]fono|n[uú]mero|contacto)\b[^.!?]*?\b(?:se llama|llamad[oa]|de nombre)\s+(.+)$/i,
  );
  // El nombre termina en una pausa o en «y…» («… se llama Ana y es mi contacto»).
  const name = named?.[1]?.split(/\s+y\s+|[,.;?!]/i)[0]?.trim();
  if (name) return `llama a ${name}`;
  return polite.replace(/^([\s¿¡]*(?:llama|marca))\s+al\s+(?:tel[eé]fono|n[uú]mero|contacto)\s+(?:de|del|de la|de el)\s+(?:(?:el|la)\s+)?/i, '$1 a ');
}

/** «¿Me puedes agendar…?», «puedes abrir…»: el rodeo no cambia lo que se pide. */
const POLITE =
  /^[\s¿¡]*(?:(?:oye|hola|por favor)[,\s]+)*(?:(?:me\s+)?(?:puedes|podr[ií]as|podr[ií]a|puede)|quiero que|necesito que)\s+(?:me\s+)?(?!llamar(?:\s+por\s+tel[eé]fono)?[\s?!.]*$)(?=(?:agend|abr|pon|mostr|muestr|anot|llam|despert|despiert|recordar|recu[eé]rd|dej))/i;

/** Intención de una frase, o null si no es algo que la app haga (entonces decide el modelo). */
export function parseRoute(input: string, now: Date): Route | null {
  input = normalizeOrder(input);
  // «Agen de»: así llegó a oír la voz «agenda».
  const heard = input.replace(/^[\s¿¡]*ag[eé]n\s+de\b/i, 'agenda').replace(POLITE, '');
  const clean = simplifyCall(heard.replace(FILLER, ' ').replace(/\s+/g, ' ').trim());
  if (!clean) return null;
  for (const intent of CATALOG) {
    for (const template of intent.templates) {
      const slots = matchTemplate(template, clean, RULES, RAW);
      if (!slots) continue;
      const route = intent.build(slots, now);
      if (route) return route;
    }
  }
  return null;
}

/** Número de intenciones de la planilla (para pruebas y para documentar la cobertura). */
export const intentCount = () => CATALOG.length;
