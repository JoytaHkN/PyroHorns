/** Qué se lee en el modo de voz (P34): frases a medida que llegan, y lo que hay que preguntar o contar de las acciones. */
import { describeAction, extractActions, type Action } from '@/lib/assistant/actions';
import type { Message } from '@/types/chat';

/** Frases ya completas. Mientras el texto llega (`final` falso) la última solo vale si detrás ya hay un espacio. */
export function splitSentences(text: string, final: boolean): string[] {
  const out: string[] = [];
  // También cada línea: una lista sin puntos no se empezaba a leer hasta terminar de escribirse.
  const end = /[.!?…]+(?=\s|$)|\n+/g;
  let start = 0;
  for (let m = end.exec(text); m; m = end.exec(text)) {
    const stop = m.index + m[0].length;
    // «3.» puede ser el comienzo de «3.5».
    if (!final && stop === text.length && !m[0].startsWith('\n')) break;
    const sentence = text.slice(start, stop).trim();
    if (sentence) out.push(sentence);
    start = stop;
  }
  const rest = text.slice(start).trim();
  if (final && rest) out.push(rest);
  return out;
}

/** El texto de una respuesta sin bloques de acción ni de código (tampoco uno que aún se está escribiendo). */
export function speakableText(content: string): string {
  const text = extractActions(content).text.replace(/```[\s\S]*?```/g, ' ');
  const open = text.indexOf('```');
  // Sin marcas de negrita (se veían en crudo) ni una etiqueta cortada al final («</»).
  return (open >= 0 ? text.slice(0, open) : text).replace(/\*\*|__/g, '').replace(/<\/?[a-z_|]*$/i, '').trim();
}

/** «busca en internet …» activa la búsqueda para esa frase (P34-7). */
export function webRequest(text: string): { text: string; web: boolean } {
  const m = text.match(/^[\s¿¡]*(?:oye[,\s]+)?(?:busca|buscar|b[uú]scame)\s+en\s+(?:el\s+|la\s+)?(?:internet|web)(?:[\s,.:]+)([\s\S]+)$/i);
  const rest = m?.[1]?.trim();
  return rest ? { text: rest, web: true } : { text, web: false };
}

/** Lo que se dice de las acciones de un mensaje: la pregunta pendiente, los contactos a elegir o el resultado. */
export function callsToSay(m: Message): string {
  return (m.toolCalls ?? [])
    .map((c) => {
      if (!c.status) return '';
      if (c.status === 'pending') return `${describeAction(JSON.parse(c.args) as Action)}. ¿Lo hago? Di sí o no.`;
      // Con voz no se leen los nombres: se pide escoger (la lista sale en pantalla, numerada).
      if (c.status === 'choose') return `Hay ${(c.choices ?? []).length} personas con ese nombre. Escoge una tocándola o di su número.`;
      return c.result ?? '';
    })
    .filter(Boolean)
    .join(' ');
}

export interface VoiceReply {
  /** Texto de la respuesta, para leerlo por frases. */
  text: string;
  /** Lo que se dice al final: confirmación, contactos o resultado. */
  extra: string;
}

/** La respuesta a lo que se acaba de decir; `startCount` son los mensajes que había antes de enviarlo. */
export function replyFrom(messages: Message[], startCount: number): VoiceReply | null {
  const answers = (list: Message[]) => list.filter((m) => m.role === 'assistant');
  const fresh = answers(messages.slice(startCount)).pop();
  if (fresh) return { text: speakableText(fresh.content), extra: callsToSay(fresh) };
  if (messages.length <= startCount) return null;
  // «Sí», «no» o un nombre contestan a la respuesta anterior: se dice cómo quedó.
  const previous = answers(messages.slice(0, startCount)).pop();
  return previous ? { text: '', extra: callsToSay(previous) } : null;
}
