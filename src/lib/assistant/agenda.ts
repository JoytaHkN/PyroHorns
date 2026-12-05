/**
 * Preguntar por la agenda (P52, pedido el 2026-11-30): «¿qué tengo mañana?», «¿tengo reuniones el viernes?». Solo lee el
 * calendario del teléfono; crear eventos sigue en la planilla. Lógica sin el móvil.
 */
import { dateFromText } from './slots';

export interface CalendarEvent {
  title: string;
  start: number;
  end: number;
  allDay: boolean;
}

export interface AgendaRange {
  from: number;
  /** Excluido. */
  to: number;
  label: string;
  /** Con muchos eventos, enseñar los últimos en vez de los primeros. */
  latest?: boolean;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const THINGS = '(?:eventos?|reunion(?:es)?|citas?|compromisos?|actividades)';

const ASKS = [
  // «qué tengo mañana», «qué hay para el viernes», «qué tengo en la agenda»
  /^(?:oye )?(?:dime |y )?(?:lo )?que (?:tengo|hay)\b(?=.*\b(?:agenda|calendario|hoy|manana|semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b)/,
  // «tengo alguna reunión mañana», «qué citas tengo», «cuáles son mis eventos»
  new RegExp(`^(?:oye )?(?:que |cuales |cuantos |cuantas )?(?:tengo (?:alguna? |algun )?${THINGS}|${THINGS} (?:tengo|hay)|(?:cuales son |dime |muestrame |lee(?:me)? )?mis ${THINGS})`),
  // «cuáles fueron mis últimos eventos o citas», «los próximos eventos que tengo»
  new RegExp(`^(?:oye )?(?:cuales (?:son|fueron|han sido) )?(?:mis|los|las) (?:ultimos?|ultimas?|proximos?|proximas?) ${THINGS}`),
  // «revisa mi agenda», «léeme la agenda de mañana», «cómo está mi agenda»
  /^(?:oye )?(?:revisa|dime|lee|leeme|muestrame|como esta|como viene)\b.*\b(?:mi|la) (?:agenda|calendario)\b/,
  // P95: «cuáles son (los) todos los eventos que tengo (en el calendario)»
  new RegExp(`^(?:oye )?(?:cuales (?:son|fueron) )?(?:(?:los|las|todos|todas|mis) )+${THINGS} (?:que )?(?:tengo|hay|agende|tuve)`),
];

/** «¿Me podrías decir…», «dime…», «quiero saber…»: el rodeo no cambia lo que se pide. */
const POLITE = /^(?:(?:oye|hey|hola|por favor|y|si) )*(?:(?:me )?(?:puedes|podrias|podria) (?:decir(?:me)?|dar(?:me)?|leer(?:me)?|mostrar(?:me)?|indicar(?:me)?) |puedes decirme |podrias decirme |(?:quiero|quisiera|necesito) saber |dime |me dices |cuentame |sabes )?/;

const at = (d: Date, days = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const dayText = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;

export function agendaQuery(text: string, now: Date): AgendaRange | null {
  const t = fold(text).replace(POLITE, '');
  if (!ASKS.some((re) => re.test(t))) return null;
  const today = at(now);
  if (/\b(?:ultim[oa]s?|anteriores|pasad[oa]s?|fueron|agende)\b/.test(t) && !/\bpasado manana\b/.test(t)) {
    // Lo ya agendado: el último mes y, si dijo «agendé», también lo que viene.
    const ahead = /\bagende\b/.test(t) ? 30 : 1;
    return { from: at(today, -30).getTime(), to: at(today, ahead).getTime(), label: ahead > 1 ? 'Entre hace un mes y el próximo' : 'En los últimos 30 días', latest: true };
  }
  if (/\bproxim[oa]s?\b/.test(t) && !/\bsemana\b/.test(t) && !dateFromText(text, now)) {
    return { from: today.getTime(), to: at(today, 30).getTime(), label: 'En los próximos 30 días' };
  }
  if (/\b(?:semana|proximos dias)\b/.test(t)) {
    const next = /\b(?:proxima semana|semana que viene|siguiente semana)\b/.test(t);
    // Esta semana: desde hoy hasta el domingo; la próxima: de lunes a domingo.
    const toMonday = (8 - today.getDay()) % 7 || 7;
    const from = next ? at(today, toMonday) : today;
    return { from: from.getTime(), to: at(from, next ? 7 : toMonday).getTime(), label: next ? 'La próxima semana' : 'Esta semana' };
  }
  const named = dateFromText(text, now);
  const day = named ?? today;
  const label = day.getTime() === today.getTime() ? 'Hoy' : day.getTime() === at(today, 1).getTime() ? 'Mañana' : null;
  // Sin día («qué tengo en la agenda»): los próximos 7 días.
  if (!named && !/\bhoy\b/.test(t)) return { from: today.getTime(), to: at(today, 7).getTime(), label: 'En los próximos 7 días' };
  return { from: day.getTime(), to: at(day, 1).getTime(), label: label ? `${label}, ${dayText(day)},` : `El ${dayText(day)}` };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Los eventos de «todo el día» vienen a medianoche UTC: se comparan por su fecha, no por la hora local. */
function startOf(e: CalendarEvent): Date {
  const d = new Date(e.start);
  return e.allDay ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) : d;
}

export function agendaAnswer(range: AgendaRange, events: CalendarEvent[]): string {
  const oneDay = range.to - range.from <= 36 * 3_600_000;
  const list = events
    .map((e) => ({ e, start: startOf(e) }))
    .filter(({ e, start }) => (e.allDay ? start.getTime() >= range.from && start.getTime() < range.to : e.start < range.to && e.end > range.from))
    .sort((a, b) => a.start.getTime() - b.start.getTime() || Number(b.e.allDay) - Number(a.e.allDay));
  if (!list.length) return `${range.label} no tienes eventos en el calendario.`;
  const lines = (range.latest ? list.slice(-15) : list.slice(0, 15)).map(({ e, start }) => {
    const hour = e.allDay ? 'todo el día' : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
    return `• ${oneDay ? '' : `${dayText(start)}, `}${hour}: ${e.title.trim() || 'Sin título'}.`;
  });
  const more = list.length > 15 ? `\n…y ${list.length - 15} más.` : '';
  return `${range.label} tienes ${list.length} ${list.length === 1 ? 'evento' : 'eventos'}:\n${lines.join('\n')}${more}`;
}
