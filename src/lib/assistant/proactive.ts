/**
 * Fase 4a (pedido el 2026-12-21): preguntar por lo que hay en la pantalla («¿qué es esto?», resumir, traducir) y el resumen
 * proactivo (parte del día, resumen de notificaciones). Aquí solo hay lógica pura: reconocer el pedido y armar el contexto
 * que acompaña al mensaje. Leer la pantalla y los datos lo hace `engine.ts`.
 */

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();

export type ScreenAsk = 'explain' | 'summarize' | 'translate' | 'read';

/** «¿Qué es esto?», «resume esta pantalla», «traduce lo que veo»… null si no habla de la pantalla. */
export function screenAsk(text: string): ScreenAsk | null {
  const t = fold(text).replace(/^(?:oye |hey |por favor |pyro )+/, '');
  const THIS = '(?:esta pantalla|la pantalla|esto|lo que (?:veo|hay en (?:la )?pantalla|tengo en (?:la )?pantalla|aparece)|este texto|esta pagina|esta imagen)';
  if (new RegExp(`^(?:traduce|traducir|traduceme)(?: me)? ${THIS}`).test(t)) return 'translate';
  if (new RegExp(`^(?:resume|resumir|resumeme|haz un resumen de) ${THIS}`).test(t)) return 'summarize';
  if (new RegExp(`^(?:lee|leeme|leer|dime) ${THIS.replace('esto|', '')}`).test(t) && /pantalla|veo|pagina/.test(t)) return 'read';
  if (/^(?:que|cual) (?:es|hay en|dice|significa) (?:esto|esta pantalla|la pantalla|lo que (?:veo|hay en pantalla))$/.test(t)) return 'explain';
  if (/^(?:que (?:hay|veo|tengo|aparece) en (?:la |esta |mi )?pantalla|que dice (?:esta pantalla|la pantalla)|de que (?:trata|va) (?:esto|esta pantalla|la pantalla)|explicame (?:esto|esta pantalla|la pantalla))$/.test(t)) return 'explain';
  return null;
}

const SCREEN_TASK: Record<ScreenAsk, string> = {
  explain: 'Explica de qué se trata lo que muestra la pantalla, en pocas frases.',
  summarize: 'Resume lo que muestra la pantalla en pocas frases.',
  translate: 'Traduce al español el texto de la pantalla (si ya está en español, tradúcelo al inglés).',
  read: 'Lee en voz natural lo más importante del texto de la pantalla, sin los botones ni los menús.',
};

/** Contexto que acompaña al mensaje. `raw` es el texto de la pantalla (ya recortado por la app nativa). */
export const screenContext = (kind: ScreenAsk, raw: string): string =>
  `[Pantalla del teléfono] ${SCREEN_TASK[kind]} Usa solo este contenido; si no alcanza, dilo.\n---\n${raw.trim().slice(0, 8000)}\n---`;

/** Qué hacer cuando no llegó texto de pantalla (no se inventa nada). */
export const NO_SCREEN =
  'No pude ver la pantalla. Llámame con el gesto del asistente (esquina) estando en la pantalla que quieres consultar. ' +
  'Si ya lo hiciste, activa «Usar texto de la pantalla» en Ajustes de Android → Apps predeterminadas → Asistente digital.';

export type BriefAsk = 'day' | 'notifications';

/** «Mi parte del día», «resumen de hoy», «resume mis notificaciones». */
export function briefAsk(text: string): BriefAsk | null {
  const t = fold(text).replace(/^(?:oye |hey |por favor |pyro |dime |dame |hazme |muestrame )+/, '');
  if (/^(?:resume|resumeme|resumir|haz un resumen de|que (?:me )?(?:llego|han llegado|tengo)(?: de)?|cuales son)\b.*\bnotificaciones\b/.test(t) || /^(?:resumen de )?mis notificaciones$/.test(t)) return 'notifications';
  if (/^(?:(?:mi|el|un) )?(?:parte|resumen|panorama|plan) (?:del dia|de hoy|de la manana|de manana|matutino)$/.test(t) || /^(?:que tal )?mi dia(?: de hoy)?$/.test(t) || /^(?:buenos dias|buen dia) (?:resumen|parte|que tengo)/.test(t) || /^resume (?:mi dia|el dia|mi manana)$/.test(t)) return 'day';
  return null;
}

export interface BriefData {
  now: Date;
  /** Texto ya redactado por `agendaAnswer` (puede decir que no hay eventos). */
  agenda: string;
  tasks: { text: string; due?: number }[];
  notifications: { appLabel: string; title: string; text: string }[];
}

const hhmm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

export function briefContext(kind: BriefAsk, d: BriefData): string {
  const lines: string[] = [];
  if (kind === 'notifications') {
    lines.push('[Notificaciones recientes] Resume en pocas frases lo importante y agrupa por app. No inventes nada fuera de esta lista.');
    lines.push(d.notifications.length ? d.notifications.map((n) => `- ${n.appLabel}${n.title ? ` · ${n.title}` : ''}: ${n.text}`).join('\n') : '(no hay notificaciones recientes)');
    return lines.join('\n');
  }
  lines.push('[Parte del día] Redacta un parte breve y amable con agenda, tareas y avisos pendientes. No inventes nada fuera de estos datos.');
  lines.push(`Agenda:\n${d.agenda}`);
  const open = d.tasks.slice(0, 12);
  lines.push(open.length ? `Tareas pendientes:\n${open.map((t) => `- ${t.text}${t.due ? ` (para las ${hhmm(t.due)} del ${new Date(t.due).toLocaleDateString('es')})` : ''}`).join('\n')}` : 'Tareas pendientes: ninguna.');
  if (d.notifications.length) lines.push(`Notificaciones recientes:\n${d.notifications.slice(0, 8).map((n) => `- ${n.appLabel}: ${n.title || n.text}`).join('\n')}`);
  return lines.join('\n');
}
